import type { DB } from "../db";
import { sha256 } from "../lib/crypto";
import { E } from "../lib/errors";
import { nowIso } from "../lib/time";
import type { TransactionRow } from "./types";

/**
 * NFR-03: repeated requests must not move money twice. Money-moving endpoints
 * require an `Idempotency-Key` header (any unique string the client generates,
 * reused when retrying the SAME request). Same key + same request returns the
 * original transaction; same key + different request is rejected.
 */
export const requestHash = (payload: unknown) => sha256(JSON.stringify(payload));

export async function findIdempotent(
  d: DB,
  userId: string,
  key: string,
  hash: string,
): Promise<TransactionRow | null> {
  const row = await d
    .prepare(
      `SELECT k.request_hash, t.* FROM idempotency_keys k
       JOIN transactions t ON t.id = k.transaction_id
       WHERE k.user_id = ? AND k.key = ?`,
    )
    .get(userId, key) as (TransactionRow & { request_hash: string }) | undefined;
  if (!row) return null;
  if (row.request_hash !== hash) {
    throw E.unprocessable(
      "idempotency_key_reused",
      "This Idempotency-Key was already used for a different request.",
    );
  }
  const { request_hash: _h, ...tx } = row;
  void _h;
  return tx;
}

export async function recordIdempotent(
  d: DB,
  userId: string,
  key: string,
  hash: string,
  transactionId: string,
): Promise<void> {
  await d.prepare(
    `INSERT INTO idempotency_keys (user_id, key, request_hash, transaction_id, created_at) VALUES (?, ?, ?, ?, ?)`,
  ).run(userId, key, hash, transactionId, nowIso());
}
