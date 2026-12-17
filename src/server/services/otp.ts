import type { DB } from "../db";
import { db, tx } from "../db";
import { env } from "../env";
import { hmac, randomId, randomOtp, safeEqual } from "../lib/crypto";
import { ApiError, E } from "../lib/errors";
import { addMs, nowIso, T } from "../lib/time";
import { OTP } from "../policy";
import { getOtpSender } from "../providers";

/**
 * One-time passcodes (class diagram: OTP { code, expiresAt, generate(), verify() }).
 * Codes are 6 digits, expire after 5 minutes, allow 5 attempts, and only a
 * keyed hash is stored, so a database leak doesn't expose live codes.
 */
export type OtpPurpose = "signup" | "login" | "transfer" | "reset";

export type OtpRow = {
  id: string;
  user_id: string;
  purpose: OtpPurpose;
  context: string | null;
  code_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  consumed_at: string | null;
  created_at: string;
};

const codeHash = (id: string, code: string) => hmac(`${id}:${code}`, "otp");

export async function issueOtp(args: {
  userId: string;
  phone: string;
  purpose: OtpPurpose;
  context?: string | null;
}): Promise<{ id: string; code: string; expiresAt: string }> {
  const context = args.context ?? null;
  const id = randomId("otp");
  const code = randomOtp();
  const now = Date.now();
  const expiresAt = addMs(OTP.ttlMs, now);

  await tx(async (d) => {
    // Cooldown between sends for the same challenge, and an hourly cap per user+purpose.
    const last = await d
      .prepare(
        `SELECT created_at FROM otps WHERE user_id = ? AND purpose = ? AND context IS NOT DISTINCT FROM ?
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(args.userId, args.purpose, context) as { created_at: string } | undefined;
    if (last) {
      const wait = Date.parse(last.created_at) + OTP.resendCooldownMs - now;
      if (wait > 0) throw E.tooMany("Please wait a moment before requesting another code.", Math.ceil(wait / 1000));
    }
    const hourly = await d
      .prepare(`SELECT COUNT(*) AS n FROM otps WHERE user_id = ? AND purpose = ? AND created_at > ?`)
      .get(args.userId, args.purpose, addMs(-T.HOUR, now)) as { n: number };
    if (hourly.n >= OTP.maxPerHour[args.purpose]) throw E.tooMany("Too many codes requested. Try again later.", 3600);

    // Only the newest code for a challenge is valid.
    await d.prepare(
      `UPDATE otps SET consumed_at = ? WHERE user_id = ? AND purpose = ? AND context IS NOT DISTINCT FROM ? AND consumed_at IS NULL`,
    ).run(nowIso(), args.userId, args.purpose, context);

    await d.prepare(
      `INSERT INTO otps (id, user_id, purpose, context, code_hash, max_attempts, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, args.userId, args.purpose, context, codeHash(id, code), OTP.maxAttempts, expiresAt, nowIso());
  });

  try {
    await getOtpSender().send({ phone: args.phone, code, purpose: args.purpose });
  } catch (e) {
    // Delivery failed: the code can never be used, so retire it.
    await db().prepare("UPDATE otps SET consumed_at = ? WHERE id = ?").run(nowIso(), id);
    if (e instanceof ApiError) throw e;
    console.error("OTP delivery failed", e);
    throw E.unavailable("otp_delivery_failed", "We couldn't send the code. Please try again.");
  }
  return { id, code, expiresAt };
}

export type OtpCheck =
  | { ok: true; otp: OtpRow }
  | { ok: false; reason: "invalid"; attemptsLeft: number }
  | { ok: false; reason: "expired" | "locked" | "not_found" };

/**
 * Verify a code. MUST run inside a write transaction (the caller's `tx`) so
 * the attempt counter and the "consumed" mark are atomic: a code can only be
 * accepted once, even with concurrent requests.
 *
 * Look up either by `otpId` (sign-up / login challenge) or by
 * (userId, purpose, context) (transfer: the latest code for that transfer).
 */
export async function checkOtp(
  d: DB,
  args: {
    purpose: OtpPurpose;
    code: string;
    otpId?: string;
    userId?: string;
    context?: string | null;
  },
): Promise<OtpCheck> {
  let row: OtpRow | undefined;
  if (args.otpId) {
    row = await d.prepare("SELECT * FROM otps WHERE id = ?").get(args.otpId) as OtpRow | undefined;
  } else if (args.userId) {
    row = await d
      .prepare(
        `SELECT * FROM otps WHERE user_id = ? AND purpose = ? AND context IS NOT DISTINCT FROM ?
         ORDER BY created_at DESC LIMIT 1`,
      )
      .get(args.userId, args.purpose, args.context ?? null) as OtpRow | undefined;
  }
  if (!row || row.purpose !== args.purpose || row.consumed_at) {
    return { ok: false, reason: "not_found" };
  }
  if (args.userId && row.user_id !== args.userId) return { ok: false, reason: "not_found" };
  if (Date.parse(row.expires_at) <= Date.now()) return { ok: false, reason: "expired" };
  if (row.attempts >= row.max_attempts) return { ok: false, reason: "locked" };

  if (!safeEqual(row.code_hash, codeHash(row.id, args.code))) {
    await d.prepare("UPDATE otps SET attempts = attempts + 1 WHERE id = ?").run(row.id);
    return { ok: false, reason: "invalid", attemptsLeft: row.max_attempts - row.attempts - 1 };
  }
  await d.prepare("UPDATE otps SET consumed_at = ?, attempts = attempts + 1 WHERE id = ?").run(
    nowIso(),
    row.id,
  );
  return { ok: true, otp: row };
}

export function otpError(c: Exclude<OtpCheck, { ok: true }>): ApiError {
  switch (c.reason) {
    case "invalid":
      return E.unprocessable("invalid_otp", "That code is incorrect.", {
        attemptsLeft: c.attemptsLeft,
      });
    case "expired":
      return E.unprocessable("otp_expired", "That code has expired. Request a new one.");
    case "locked":
      return E.tooMany("Too many wrong attempts. Request a new code.");
    default:
      return E.unprocessable("otp_not_found", "This verification is no longer valid. Please start again.");
  }
}

/** Verify in its own transaction and throw a client-safe error on failure. */
export async function verifyOtpOrThrow(args: Parameters<typeof checkOtp>[1]): Promise<OtpRow> {
  const result = await tx((d) => checkOtp(d, args));
  if (!result.ok) throw otpError(result);
  return result.otp;
}

/** In development only, echo the code so the flow can be tested without SMS. */
export function devCode(code: string): { devCode?: string } {
  return env().otpDevEcho ? { devCode: code } : {};
}
