import type { DB } from "../db";

/**
 * The ONLY place balances change. Both functions must be called inside a
 * `tx()` write transaction and write a ledger entry for every movement, so
 * balance == SUM(ledger deltas) always holds (NFR-07, checked by /admin/reconcile).
 */

/**
 * Subtract from a wallet. The `balance_minor >= ?` guard is part of the UPDATE
 * itself, so the check and the debit can't be separated by another writer.
 * Returns the new balance, or null if funds are insufficient (nothing changed).
 */
export async function debit(
  d: DB,
  walletId: string,
  amountMinor: number,
  transactionId: string,
  now: string,
): Promise<number | null> {
  const r = await d
    .prepare(
      `UPDATE wallets SET balance_minor = balance_minor - ?, updated_at = ?
       WHERE id = ? AND balance_minor >= ?`,
    )
    .run(amountMinor, now, walletId, amountMinor);
  if (r.changes !== 1) return null;
  return recordEntry(d, walletId, -amountMinor, transactionId, now);
}

export async function credit(
  d: DB,
  walletId: string,
  amountMinor: number,
  transactionId: string,
  now: string,
): Promise<number> {
  const r = await d
    .prepare(`UPDATE wallets SET balance_minor = balance_minor + ?, updated_at = ? WHERE id = ?`)
    .run(amountMinor, now, walletId);
  if (r.changes !== 1) throw new Error(`Wallet ${walletId} not found`);
  return recordEntry(d, walletId, amountMinor, transactionId, now);
}

async function recordEntry(d: DB, walletId: string, delta: number, transactionId: string, now: string): Promise<number> {
  const { balance_minor } = await d
    .prepare("SELECT balance_minor FROM wallets WHERE id = ?")
    .get(walletId) as { balance_minor: number };
  await d.prepare(
    `INSERT INTO ledger_entries (transaction_id, wallet_id, delta_minor, balance_after_minor, created_at)
     VALUES (?, ?, ?, ?, ?)`,
  ).run(transactionId, walletId, delta, balance_minor, now);
  return balance_minor;
}
