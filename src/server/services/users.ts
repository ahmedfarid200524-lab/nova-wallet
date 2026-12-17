import crypto from "node:crypto";
import type { DB } from "../db";
import { db, isUniqueViolation, tx } from "../db";
import { verifyPassword } from "../lib/crypto";
import { E } from "../lib/errors";
import { HANDLE_RE, normalizeEmail, normalizePhone } from "../lib/identifiers";
import { hit } from "../lib/rate-limit";
import { nowIso, T } from "../lib/time";
import { audit } from "./audit";
import { notify } from "./notifications";
import type { Actor, UserRow, WalletRow } from "./types";

export async function getUserById(id: string): Promise<UserRow | undefined> {
  return await db().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
}

/** Login accepts an email or a phone number (sequence diagram: "email or phone"). */
export async function findUserForLogin(identifier: string): Promise<UserRow | undefined> {
  const id = identifier.trim();
  const phone = normalizePhone(id);
  return await db()
    .prepare(
      `SELECT * FROM users WHERE status <> 'pending' AND (email = ? ${phone ? "OR phone = ?" : ""}) LIMIT 1`,
    )
    .get(...(phone ? [normalizeEmail(id), phone] : [normalizeEmail(id)])) as UserRow | undefined;
}

export async function getWalletByUser(userId: string): Promise<WalletRow | undefined> {
  return await db().prepare("SELECT * FROM wallets WHERE user_id = ?").get(userId) as WalletRow | undefined;
}

/** Public wallet ids look like NW4821903377. */
export async function newWalletId(d: DB): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const id = "NW" + crypto.randomInt(0, 10_000_000_000).toString().padStart(10, "0");
    if (!await d.prepare("SELECT 1 FROM wallets WHERE id = ?").get(id)) return id;
  }
  throw new Error("Could not allocate a wallet id");
}

export function profileView(u: UserRow, w?: WalletRow) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    handle: u.handle,
    role: u.role,
    status: u.status,
    verificationLevel: u.verification_level,
    identityStatus: u.identity_status,
    nationalIdLast4: u.national_id_last4,
    createdAt: u.created_at,
    wallet: w
      ? { id: w.id, balance: w.balance_minor / 100, currency: w.currency }
      : null,
  };
}

export function securityView(u: UserRow) {
  return {
    twoFactorEnabled: u.two_factor_enabled === 1,
    biometricEnabled: u.biometric_enabled === 1,
    paymentAlerts: u.payment_alerts === 1,
    passwordChangedAt: u.password_changed_at,
    verificationLevel: u.verification_level,
    identityStatus: u.identity_status,
  };
}

/** Confirm the caller knows the current password before a sensitive change. */
export async function requirePassword(user: UserRow, password: string | undefined): Promise<void> {
  if (!password) throw E.unprocessable("password_required", "Enter your current password to continue.");
  hit(`pw-check:${user.id}`, 5, 15 * T.MIN);
  if (!(await verifyPassword(password, user.password_hash))) {
    throw E.unprocessable("wrong_password", "That password is incorrect.");
  }
}

/** FR-12: only permitted fields. Phone and national ID are intentionally not editable here. */
export async function updateProfile(
  actor: Actor,
  user: UserRow,
  patch: { name?: string; email?: string; handle?: string | null; currentPassword?: string },
) {
  const emailChanged = patch.email !== undefined && normalizeEmail(patch.email) !== user.email;
  if (emailChanged) await requirePassword(user, patch.currentPassword);

  if (patch.handle) {
    const h = patch.handle.trim().toLowerCase();
    if (!HANDLE_RE.test(h)) {
      throw E.validation({ handle: "Use 3-20 letters, numbers, dots or underscores." });
    }
    patch = { ...patch, handle: h };
  }

  try {
    await tx(async (d) => {
      const fresh = await d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
      const next = {
        name: patch.name?.trim() ?? fresh.name,
        email: patch.email !== undefined ? normalizeEmail(patch.email) : fresh.email,
        handle: patch.handle === undefined ? fresh.handle : patch.handle,
      };
      await d.prepare("UPDATE users SET name = ?, email = ?, handle = ?, updated_at = ? WHERE id = ?").run(
        next.name,
        next.email,
        next.handle,
        nowIso(),
        user.id,
      );
      await audit(d, actor, "profile.update", { type: "user", id: user.id }, {
        fields: Object.keys(patch).filter((k) => k !== "currentPassword"),
      });
      if (emailChanged) {
        await notify(d, user.id, {
          type: "security",
          title: "Email changed",
          message: "The email on your account was updated. If this wasn't you, contact support.",
        });
      }
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw E.conflict("already_taken", "That email or handle is already taken.");
    }
    throw e;
  }
  return (await getUserById(user.id))!;
}

export async function updateSecurity(
  actor: Actor,
  user: UserRow,
  patch: {
    twoFactorEnabled?: boolean;
    biometricEnabled?: boolean;
    paymentAlerts?: boolean;
    currentPassword?: string;
  },
) {
  // Weakening the account's protection needs the password.
  if (patch.twoFactorEnabled === false && user.two_factor_enabled === 1) {
    await requirePassword(user, patch.currentPassword);
  }
  await tx(async (d) => {
    const f = await d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    await d.prepare(
      `UPDATE users SET two_factor_enabled = ?, biometric_enabled = ?, payment_alerts = ?, updated_at = ? WHERE id = ?`,
    ).run(
      patch.twoFactorEnabled === undefined ? f.two_factor_enabled : patch.twoFactorEnabled ? 1 : 0,
      patch.biometricEnabled === undefined ? f.biometric_enabled : patch.biometricEnabled ? 1 : 0,
      patch.paymentAlerts === undefined ? f.payment_alerts : patch.paymentAlerts ? 1 : 0,
      nowIso(),
      user.id,
    );
    await audit(d, actor, "security.update", { type: "user", id: user.id }, {
      twoFactorEnabled: patch.twoFactorEnabled,
      biometricEnabled: patch.biometricEnabled,
      paymentAlerts: patch.paymentAlerts,
    });
    if (patch.twoFactorEnabled !== undefined && (patch.twoFactorEnabled ? 1 : 0) !== f.two_factor_enabled) {
      await notify(d, user.id, {
        type: "security",
        title: patch.twoFactorEnabled ? "Two-factor turned on" : "Two-factor turned off",
        message: patch.twoFactorEnabled
          ? "You'll be asked for a code when you sign in."
          : "You will no longer be asked for a code when you sign in.",
      });
    }
  });
  return (await getUserById(user.id))!;
}
