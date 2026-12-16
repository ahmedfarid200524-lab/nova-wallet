import { T } from "./lib/time";

/**
 * Business rules in one place. The numbers below are PLACEHOLDERS: set them
 * according to your actual product rules and applicable regulations (NFR-14).
 * All amounts are in minor units (piasters).
 */

const egp = (n: number) => n * 100;

export type VerificationLevel = "basic" | "verified";

export const LIMITS: Record<
  VerificationLevel,
  { perTransaction: number; dailyOutgoing: number; dailyAddMoney: number }
> = {
  // Phone verified only. Can top up and receive, but can't send or withdraw (FR-03).
  basic: { perTransaction: egp(2_000), dailyOutgoing: 0, dailyAddMoney: egp(5_000) },
  // Identity verified.
  verified: { perTransaction: egp(50_000), dailyOutgoing: egp(100_000), dailyAddMoney: egp(100_000) },
};

/** FR-14: limits are measured over a rolling 24 hours. */
export const LIMIT_WINDOW_MS = T.DAY;

export const OTP = {
  ttlMs: 5 * T.MIN,
  maxAttempts: 5,
  resendCooldownMs: 30_000,
  /** Codes a user may request per hour, per purpose. Transfers need one code each. */
  maxPerHour: { signup: 5, login: 8, transfer: 40, reset: 5 } as const,
};

/** A transfer waiting for its OTP is abandoned after this long. */
export const PENDING_TRANSFER_TTL_MS = 15 * T.MIN;

export const LOGIN = {
  maxFailures: 5,
  lockMs: 15 * T.MIN,
};

/** FR-15: which transactions can be refunded/reversed, and for how long. */
export const REFUND_POLICY = {
  eligibleTypes: ["transfer"] as const,
  windowMs: 30 * T.DAY,
};

/** Rules that raise a flag for admin review (FR-18). */
export const RISK = {
  highValueMinor: egp(20_000),
  velocityCount: 5, // this many outgoing transfers...
  velocityWindowMs: 10 * T.MIN, // ...inside this window
};

export const COMPLAINT_MAX_OPEN_PER_USER = 20;
