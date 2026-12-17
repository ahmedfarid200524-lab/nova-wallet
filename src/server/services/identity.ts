import { db, isUniqueViolation, tx } from "../db";
import { decrypt, encrypt, hmac } from "../lib/crypto";
import { E } from "../lib/errors";
import { validateNationalId } from "../lib/identifiers";
import { nowIso } from "../lib/time";
import { getIdVerification } from "../providers";
import { audit } from "./audit";
import { notify } from "./notifications";
import type { Actor, UserRow } from "./types";

/**
 * FR-03: identity verification. The national ID is stored encrypted
 * (AES-256-GCM) with a keyed hash for duplicate detection; only the last 4
 * digits are ever returned by the API.
 *
 * Pass `nationalId` to (re)submit a new number; omit it to retry with the one
 * already on file (e.g. the provider was down during sign-up).
 */
export async function submitIdentity(actor: Actor, userId: string, nationalId?: string) {
  const user = await db().prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
  if (!user) throw E.notFound();
  if (user.identity_status === "approved") {
    throw E.conflict("already_verified", "Your identity is already verified.");
  }

  let nid: string;
  if (nationalId) {
    if (!validateNationalId(nationalId)) {
      throw E.validation({ nationalId: "Enter a valid 14-digit national ID." });
    }
    nid = nationalId;
    try {
      await tx(async (d) => {
        await d.prepare(
          `UPDATE users SET national_id_enc = ?, national_id_hash = ?, national_id_last4 = ?,
             identity_status = 'pending', updated_at = ? WHERE id = ?`,
        ).run(encrypt(nid), hmac(nid, "nid"), nid.slice(-4), nowIso(), userId);
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        throw E.conflict("already_registered", "These details are already registered.");
      }
      throw e;
    }
  } else {
    if (!user.national_id_enc) {
      throw E.unprocessable("no_national_id", "Provide your national ID to verify your identity.");
    }
    nid = decrypt(user.national_id_enc);
  }

  const result = await getIdVerification().verify({ nationalId: nid, fullName: user.name });

  await tx(async (d) => {
    const now = nowIso();
    if (result.status === "approved") {
      await d.prepare(
        `UPDATE users SET identity_status = 'approved', verification_level = 'verified', updated_at = ? WHERE id = ?`,
      ).run(now, userId);
      await notify(d, userId, {
        type: "identity",
        title: "Identity verified",
        message: "You can now send money and withdraw to your bank.",
      });
    } else if (result.status === "rejected") {
      await d.prepare(`UPDATE users SET identity_status = 'rejected', updated_at = ? WHERE id = ?`).run(now, userId);
      await notify(d, userId, {
        type: "identity",
        title: "Identity check failed",
        message: "We couldn't verify your ID. Check the number and try again, or contact support.",
      });
    } else {
      await d.prepare(`UPDATE users SET identity_status = 'pending', updated_at = ? WHERE id = ?`).run(now, userId);
    }
    await audit(d, actor, "identity.submit", { type: "user", id: userId }, { result: result.status });
  });

  return await db().prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow;
}
