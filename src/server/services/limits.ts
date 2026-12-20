import type { DB } from "../db";
import { ApiError } from "../lib/errors";
import { formatMoney } from "../lib/money";
import { addMs } from "../lib/time";
import { LIMIT_WINDOW_MS, LIMITS, type VerificationLevel } from "../policy";

/**
 * FR-14: daily and per-transaction limits by verification level.
 * "Daily" is a rolling 24 hours (no time-zone/DST edge cases).
 */

export async function usage(d: DB, walletId: string, now = Date.now()) {
  const since = addMs(-LIMIT_WINDOW_MS, now);
  // Outgoing counts completed transfers/withdrawals, plus withdrawals still
  // being paid out. A transfer waiting for its OTP hasn't moved money yet.
  const out = await d
    .prepare(
      `SELECT COALESCE(SUM(amount_minor), 0) AS n FROM transactions
       WHERE sender_wallet_id = ? AND type IN ('transfer','withdraw') AND created_at >= ?
         AND (status = 'completed' OR (status = 'pending' AND type = 'withdraw'))`,
    )
    .get(walletId, since) as { n: number };
  const add = await d
    .prepare(
      `SELECT COALESCE(SUM(amount_minor), 0) AS n FROM transactions
       WHERE recipient_wallet_id = ? AND type = 'add_money' AND method <> 'wallet' AND created_at >= ?
         AND status IN ('completed','pending')`,
    )
    .get(walletId, since) as { n: number };
  return { outgoing: out.n, addMoney: add.n };
}

export async function limitsView(d: DB, level: VerificationLevel, walletId: string) {
  const l = LIMITS[level];
  const u = await usage(d, walletId);
  return {
    verificationLevel: level,
    perTransaction: l.perTransaction / 100,
    dailyOutgoing: {
      limit: l.dailyOutgoing / 100,
      used: u.outgoing / 100,
      remaining: Math.max(0, l.dailyOutgoing - u.outgoing) / 100,
    },
    dailyAddMoney: {
      limit: l.dailyAddMoney / 100,
      used: u.addMoney / 100,
      remaining: Math.max(0, l.dailyAddMoney - u.addMoney) / 100,
    },
  };
}

function perTx(level: VerificationLevel, amount: number) {
  const max = LIMITS[level].perTransaction;
  if (amount > max) {
    throw new ApiError(
      422,
      "per_transaction_limit",
      `The most you can move in one transaction is EGP ${formatMoney(max)}.`,
      { limit: max / 100 },
    );
  }
}

/** Sending money or withdrawing: needs a verified identity (use cases: "include Verify Identity"). */
export async function checkOutgoing(
  d: DB,
  level: VerificationLevel,
  walletId: string,
  amount: number,
): Promise<void> {
  if (level !== "verified") {
    throw new ApiError(
      403,
      "identity_required",
      "Verify your identity to send money or withdraw.",
    );
  }
  perTx(level, amount);
  const used = (await usage(d, walletId)).outgoing;
  const cap = LIMITS[level].dailyOutgoing;
  if (used + amount > cap) {
    throw new ApiError(
      422,
      "daily_limit",
      `This would exceed your daily limit. You can still send EGP ${formatMoney(Math.max(0, cap - used))} today.`,
      { limit: cap / 100, remaining: Math.max(0, cap - used) / 100 },
    );
  }
}

export async function checkAddMoney(d: DB, level: VerificationLevel, walletId: string, amount: number): Promise<void> {
  perTx(level, amount);
  const used = (await usage(d, walletId)).addMoney;
  const cap = LIMITS[level].dailyAddMoney;
  if (used + amount > cap) {
    throw new ApiError(
      422,
      "daily_limit",
      `This would exceed your daily top-up limit. You can still add EGP ${formatMoney(Math.max(0, cap - used))} today.`,
      { limit: cap / 100, remaining: Math.max(0, cap - used) / 100 },
    );
  }
}
