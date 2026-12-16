import type { DB } from "../db";
import { randomId } from "../lib/crypto";
import { addMs, nowIso } from "../lib/time";
import { RISK } from "../policy";

/**
 * FR-18: simple rule-based flagging of suspicious activity. A flag never
 * blocks a transaction; it queues it for an admin to review
 * (GET /api/admin/risk-flags). Call inside the transaction that completed it.
 */
export function evaluateOutgoing(
  d: DB,
  args: { userId: string; walletId: string; transactionId: string; amountMinor: number; kind: "transfer" | "withdraw" },
): void {
  const flag = (rule: string, details: string) =>
    d
      .prepare(
        `INSERT INTO risk_flags (id, user_id, transaction_id, rule, details, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(randomId("flg"), args.userId, args.transactionId, rule, details, nowIso());

  if (args.amountMinor >= RISK.highValueMinor) {
    flag("HIGH_VALUE", `${args.kind} of EGP ${(args.amountMinor / 100).toFixed(2)} is at or above the review threshold.`);
  }

  const recent = d
    .prepare(
      `SELECT COUNT(*) AS n FROM transactions
       WHERE sender_wallet_id = ? AND type = 'transfer' AND status = 'completed' AND created_at >= ?`,
    )
    .get(args.walletId, addMs(-RISK.velocityWindowMs)) as { n: number };
  if (args.kind === "transfer" && recent.n >= RISK.velocityCount) {
    flag(
      "VELOCITY",
      `${recent.n} outgoing transfers within ${RISK.velocityWindowMs / 60_000} minutes.`,
    );
  }
}
