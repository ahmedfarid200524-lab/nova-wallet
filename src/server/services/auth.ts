import { db, isUniqueViolation, tx } from "../db";
import {
  burnPasswordCheck,
  encrypt,
  hashPassword,
  hmac,
  randomId,
  verifyPassword,
} from "../lib/crypto";
import { env } from "../env";
import { credit } from "./ledger";
import { ApiError, E } from "../lib/errors";
import { maskPhone, normalizeEmail } from "../lib/identifiers";
import { hit } from "../lib/rate-limit";
import { addMs, nowIso, T } from "../lib/time";
import { LOGIN } from "../policy";

/** Test money given to each new wallet in demo mode: EGP 20,000. */
const DEMO_CREDIT_MINOR = 20_000 * 100;
import { audit } from "./audit";
import { submitIdentity } from "./identity";
import { notify } from "./notifications";
import { checkOtp, issueOtp, otpError, type OtpRow } from "./otp";
import {
  createSession,
  destroyOtherSessions,
  destroySessionByToken,
} from "./sessions";
import type { Actor, UserRow } from "./types";
import { findUserForLogin, getWalletByUser, newWalletId, requirePassword } from "./users";

export type CardToken = {
  token: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
};

/* ----------------------------------------------------------------------------
 * Sign up (FR-01, FR-04). Sequence: validateDetails -> requestOTP(phone) ->
 * verifyOTP -> createAccount (+ wallet).
 * ------------------------------------------------------------------------- */

export async function register(
  actor: Actor,
  input: {
    name: string;
    email: string;
    phone: string; // already normalised to E.164
    password: string;
    nationalId: string;
    card?: CardToken;
  },
) {
  const email = normalizeEmail(input.email);
  const phone = input.phone;
  // Stops someone using sign-up to spam a victim's phone with codes.
  hit(`register-phone:${phone}`, 3, T.HOUR);

  const userId = randomId("usr");
  const passwordHash = await hashPassword(input.password);
  const nidHash = hmac(input.nationalId, "nid");
  const now = nowIso();

  try {
    await tx(async (d) => {
      const clash = await d
        .prepare(
          `SELECT 1 FROM users WHERE status <> 'pending' AND (email = ? OR phone = ? OR national_id_hash = ?) LIMIT 1`,
        )
        .get(email, phone, nidHash);
      if (clash) {
        // Deliberately doesn't say which field clashed.
        throw E.conflict("already_registered", "These details are already registered.");
      }
      // An unverified earlier attempt doesn't own the email/phone: replace it.
      await d.prepare(`DELETE FROM users WHERE status = 'pending' AND (email = ? OR phone = ?)`).run(email, phone);
      await d.prepare(
        `INSERT INTO users (id, role, status, name, email, phone, password_hash, password_changed_at,
           national_id_enc, national_id_hash, national_id_last4, identity_status, pending_card_json, created_at, updated_at)
         VALUES (?, 'customer', 'pending', ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`,
      ).run(
        userId,
        input.name.trim(),
        email,
        phone,
        passwordHash,
        now,
        encrypt(input.nationalId),
        nidHash,
        input.nationalId.slice(-4),
        input.card ? JSON.stringify(input.card) : null,
        now,
        now,
      );
      await audit(d, { ...actor, userId: userId, role: "customer" }, "auth.register_started", {
        type: "user",
        id: userId,
      });
    });
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw E.conflict("already_registered", "These details are already registered.");
    }
    throw e;
  }

  const otp = await issueOtp({ userId, phone, purpose: "signup" });
  return {
    challengeId: otp.id,
    code: otp.code,
    expiresAt: otp.expiresAt,
    phoneHint: maskPhone(phone),
  };
}

export async function verifyRegistration(actor: Actor, args: { challengeId: string; code: string }) {
  let activated: UserRow;
  try {
    const res = await tx(async (d) => {
      const chk = await checkOtp(d, { purpose: "signup", code: args.code, otpId: args.challengeId });
      if (!chk.ok) return chk;

      const user = await d.prepare("SELECT * FROM users WHERE id = ?").get(chk.otp.user_id) as UserRow | undefined;
      if (!user || user.status !== "pending") return { ok: false as const, reason: "not_found" as const };

      const now = nowIso();
      await d.prepare(
        `UPDATE users SET status = 'active', phone_verified_at = ?, pending_card_json = NULL, updated_at = ? WHERE id = ?`,
      ).run(now, now, user.id);

      // FR-04: a wallet is created automatically for every registered user.
      const walletId = await newWalletId(d);
      await d.prepare(`INSERT INTO wallets (id, user_id, created_at, updated_at) VALUES (?, ?, ?, ?)`).run(
        walletId,
        user.id,
        now,
        now,
      );

      // Demo mode only: every new wallet starts with test money so the app can be tried.
      if (env().demoMode) {
        const gift = randomId("txn");
        await d.prepare(
          `INSERT INTO transactions (id, type, status, amount_minor, recipient_wallet_id, method,
             counterparty_name, created_by, created_at, updated_at, completed_at)
           VALUES (?, 'add_money', 'completed', ?, ?, 'wallet', 'NOVA demo credit', ?, ?, ?, ?)`,
        ).run(gift, DEMO_CREDIT_MINOR, walletId, user.id, now, now, now);
        await credit(d, walletId, DEMO_CREDIT_MINOR, gift, now);
      }

      if (user.pending_card_json) {
        const c = JSON.parse(user.pending_card_json) as CardToken;
        await d.prepare(
          `INSERT INTO cards (id, user_id, token, brand, last4, exp_month, exp_year, holder_name, is_default, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        ).run(randomId("card"), user.id, c.token, c.brand, c.last4, c.expMonth, c.expYear, c.holderName, now);
      }

      await notify(d, user.id, {
        type: "account",
        title: "Welcome to NOVA",
        message: "Your account and wallet are ready.",
      });
      await audit(d, { ...actor, userId: user.id, role: "customer" }, "auth.register", { type: "user", id: user.id });
      return { ok: true as const, user: { ...user, status: "active" as const } };
    });
    if (!res.ok) throw otpError(res);
    activated = res.user;
  } catch (e) {
    if (isUniqueViolation(e)) {
      throw E.conflict("already_registered", "These details are already registered.");
    }
    throw e;
  }

  // FR-03: start identity verification with the ID given at sign-up. A provider
  // outage must not undo the registration; the user can retry from their profile.
  try {
    await submitIdentity({ userId: activated.id, role: "customer", ip: actor.ip }, activated.id);
  } catch (e) {
    console.error("Identity verification failed after sign-up", e);
  }

  const user = await db().prepare("SELECT * FROM users WHERE id = ?").get(activated.id) as UserRow;
  return { user, wallet: (await getWalletByUser(user.id))! };
}

/* ----------------------------------------------------------------------------
 * Login with 2FA (FR-02, FR-17). Sequence: validateCredentials -> requestOTP ->
 * verifyOTP -> createSession.
 * ------------------------------------------------------------------------- */

export type LoginResult =
  | { kind: "otp"; challengeId: string; code: string; expiresAt: string; phoneHint: string }
  | { kind: "session"; token: string; maxAgeSec: number; user: UserRow };

export async function login(
  actor: Actor,
  userAgent: string | null,
  input: { identifier: string; password: string },
): Promise<LoginResult> {
  const user = await findUserForLogin(input.identifier);

  if (!user) {
    await burnPasswordCheck(input.password); // same cost as a real check
    throw E.invalidCredentials();
  }

  if (user.locked_until && Date.parse(user.locked_until) > Date.now()) {
    const wait = Math.ceil((Date.parse(user.locked_until) - Date.now()) / 1000);
    throw E.tooMany("Too many failed attempts. Try again in a few minutes.", wait);
  }

  const ok = await verifyPassword(input.password, user.password_hash);
  if (!ok) {
    await tx(async (d) => {
      const fails = user.failed_login_count + 1;
      const lock = fails >= LOGIN.maxFailures;
      await d.prepare("UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?").run(
        lock ? 0 : fails,
        lock ? addMs(LOGIN.lockMs) : null,
        user.id,
      );
      await audit(d, { ...actor, userId: user.id, role: user.role }, "auth.login_failed", { type: "user", id: user.id }, {
        locked: lock,
      });
    });
    throw E.invalidCredentials();
  }

  if (user.status === "suspended") {
    throw new ApiError(403, "account_suspended", "Your account is suspended. Please contact support.");
  }
  if (user.failed_login_count > 0 || user.locked_until) {
    await db().prepare("UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?").run(user.id);
  }

  if (user.two_factor_enabled === 1) {
    const otp = await issueOtp({ userId: user.id, phone: user.phone, purpose: "login" });
    return {
      kind: "otp",
      challengeId: otp.id,
      code: otp.code,
      expiresAt: otp.expiresAt,
      phoneHint: maskPhone(user.phone),
    };
  }
  return finishLogin(actor, user, userAgent);
}

export async function verifyLogin(
  actor: Actor,
  userAgent: string | null,
  args: { challengeId: string; code: string },
) {
  const res = await tx(async (d) => {
    const chk = await checkOtp(d, { purpose: "login", code: args.code, otpId: args.challengeId });
    if (!chk.ok) return chk;
    const user = await d.prepare("SELECT * FROM users WHERE id = ?").get(chk.otp.user_id) as UserRow | undefined;
    if (!user) return { ok: false as const, reason: "not_found" as const };
    return { ok: true as const, user, otp: chk.otp as OtpRow };
  });
  if (!res.ok) {
    if (res.reason === "invalid") {
      await audit(db(), { ...actor, userId: null, role: null }, "auth.otp_failed", { type: "otp", id: args.challengeId });
    }
    throw otpError(res);
  }
  if (res.user.status === "suspended") {
    throw new ApiError(403, "account_suspended", "Your account is suspended. Please contact support.");
  }
  if (res.user.status !== "active") throw E.invalidCredentials();
  return finishLogin(actor, res.user, userAgent);
}

async function finishLogin(actor: Actor, user: UserRow, userAgent: string | null): Promise<LoginResult> {
  const s = await createSession(user.id, actor.ip, userAgent);
  await audit(db(), { ...actor, userId: user.id, role: user.role }, "auth.login", { type: "user", id: user.id });
  return { kind: "session", token: s.token, maxAgeSec: s.maxAgeSec, user };
}

/** Re-send a sign-up or login code. Returns a fresh challenge id. */
export async function resendChallenge(challengeId: string) {
  const row = await db().prepare("SELECT * FROM otps WHERE id = ?").get(challengeId) as OtpRow | undefined;
  if (!row || (row.purpose !== "signup" && row.purpose !== "login") || row.consumed_at) {
    throw E.unprocessable("otp_not_found", "This verification is no longer valid. Please start again.");
  }
  const user = await db().prepare("SELECT * FROM users WHERE id = ?").get(row.user_id) as UserRow | undefined;
  if (!user) throw E.unprocessable("otp_not_found", "This verification is no longer valid. Please start again.");
  if (row.purpose === "signup" ? user.status !== "pending" : user.status !== "active") {
    throw E.unprocessable("otp_not_found", "This verification is no longer valid. Please start again.");
  }
  const otp = await issueOtp({ userId: user.id, phone: user.phone, purpose: row.purpose });
  return { challengeId: otp.id, code: otp.code, expiresAt: otp.expiresAt, phoneHint: maskPhone(user.phone) };
}

export async function logout(actor: Actor, token: string | undefined) {
  if (token) await destroySessionByToken(token);
  if (actor.userId) await audit(db(), actor, "auth.logout", { type: "user", id: actor.userId });
}

/* ----------------------------------------------------------------------------
 * Change password (FR-13)
 * ------------------------------------------------------------------------- */

export async function changePassword(
  actor: Actor,
  user: UserRow,
  sessionId: string,
  args: { currentPassword: string; newPassword: string },
) {
  await requirePassword(user, args.currentPassword);
  if (await verifyPassword(args.newPassword, user.password_hash)) {
    throw E.unprocessable("password_reused", "Choose a password different from your current one.");
  }
  const hash = await hashPassword(args.newPassword);
  await tx(async (d) => {
    const now = nowIso();
    await d.prepare("UPDATE users SET password_hash = ?, password_changed_at = ?, updated_at = ? WHERE id = ?").run(
      hash,
      now,
      now,
      user.id,
    );
    await audit(d, actor, "auth.password_change", { type: "user", id: user.id });
    await notify(d, user.id, {
      type: "security",
      title: "Password changed",
      message: "Your password was changed. If this wasn't you, contact support right away.",
    });
  });
  // Anyone else signed in with the old password is signed out.
  await destroyOtherSessions(user.id, sessionId);
}

/* ----------------------------------------------------------------------------
 * Forgot / reset password. Always answers the same way whether or not the
 * account exists, so it can't be used to discover who has an account.
 * ------------------------------------------------------------------------- */

export async function forgotPassword(identifier: string) {
  hit(`forgot:${identifier.trim().toLowerCase()}`, 5, T.HOUR);
  const user = await findUserForLogin(identifier);
  let challengeId = randomId("otp"); // looks real for unknown accounts, but matches nothing
  let code: string | undefined;
  let expiresAt = addMs(5 * T.MIN);
  if (user && user.status === "active") {
    try {
      const otp = await issueOtp({ userId: user.id, phone: user.phone, purpose: "reset" });
      challengeId = otp.id;
      code = otp.code;
      expiresAt = otp.expiresAt;
    } catch (e) {
      // Cooldown / hourly cap: answer identically instead of revealing the account exists.
      if (!(e instanceof ApiError)) throw e;
    }
  }
  return { challengeId, expiresAt, code };
}

export async function resetPassword(
  actor: Actor,
  args: { challengeId: string; code: string; newPassword: string },
) {
  const hash = await hashPassword(args.newPassword);
  const res = await tx(async (d) => {
    const chk = await checkOtp(d, { purpose: "reset", code: args.code, otpId: args.challengeId });
    if (!chk.ok) return chk;
    const user = await d.prepare("SELECT * FROM users WHERE id = ?").get(chk.otp.user_id) as UserRow | undefined;
    if (!user || user.status !== "active") return { ok: false as const, reason: "not_found" as const };

    const now = nowIso();
    await d.prepare(
      `UPDATE users SET password_hash = ?, password_changed_at = ?, failed_login_count = 0, locked_until = NULL,
         updated_at = ? WHERE id = ?`,
    ).run(hash, now, now, user.id);
    await d.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id); // sign out everywhere
    await audit(d, { ...actor, userId: user.id, role: user.role }, "auth.password_reset", { type: "user", id: user.id });
    await notify(d, user.id, {
      type: "security",
      title: "Password reset",
      message: "Your password was reset and you were signed out everywhere. If this wasn't you, contact support.",
    });
    return { ok: true as const };
  });
  if (!res.ok) throw otpError(res);
}
