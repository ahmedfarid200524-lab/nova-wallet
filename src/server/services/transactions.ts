import type { DB } from "../db";
import { db } from "../db";
import { E } from "../lib/errors";
import { decodeCursor, pageResult } from "../lib/pagination";
import { addMs, localDateStartUtc } from "../lib/time";
import { PENDING_TRANSFER_TTL_MS } from "../policy";
import type { TransactionRow, TxStatus, TxType } from "./types";

export type JoinedTx = TransactionRow & {
  sender_user_id: string | null;
  sender_name: string | null;
  recipient_user_id: string | null;
  recipient_name: string | null;
};

export const TX_SELECT = `
  SELECT t.*, sw.user_id AS sender_user_id, su.name AS sender_name,
         rw.user_id AS recipient_user_id, ru.name AS recipient_name
  FROM transactions t
  LEFT JOIN wallets sw ON sw.id = t.sender_wallet_id
  LEFT JOIN users su ON su.id = sw.user_id
  LEFT JOIN wallets rw ON rw.id = t.recipient_wallet_id
  LEFT JOIN users ru ON ru.id = rw.user_id`;

export async function getJoinedTx(d: DB, id: string): Promise<JoinedTx | undefined> {
  return await d.prepare(`${TX_SELECT} WHERE t.id = ?`).get(id) as JoinedTx | undefined;
}

const METHOD_LABEL = { wallet: "NOVA transfer", card: "Card", bank: "Bank transfer" } as const;

/**
 * FR-10: a transaction as the signed-in user sees it. `direction` and
 * `signedAmount` are from their point of view; `counterparty` is the other side.
 */
export function userTxView(r: JoinedTx, myWalletId: string) {
  const incoming = r.recipient_wallet_id === myWalletId;
  const counterpartyName = incoming
    ? (r.sender_name ?? r.counterparty_name)
    : (r.recipient_name ?? r.counterparty_name);
  const amount = r.amount_minor / 100;
  return {
    id: r.id,
    type: r.type,
    status: r.status,
    direction: incoming ? ("in" as const) : ("out" as const),
    amount,
    signedAmount: incoming ? amount : -amount,
    currency: r.currency,
    name: counterpartyName ?? (r.type === "add_money" ? "Wallet top-up" : "Unknown"),
    method: METHOD_LABEL[r.method],
    counterpartyRef: r.counterparty_ref,
    note: r.note,
    failureReason: r.failure_reason,
    relatedTransactionId: r.related_transaction_id,
    createdAt: r.created_at,
    completedAt: r.completed_at,
  };
}

export function adminTxView(r: JoinedTx) {
  return {
    id: r.id,
    type: r.type,
    status: r.status,
    amount: r.amount_minor / 100,
    currency: r.currency,
    sender: r.sender_wallet_id
      ? { userId: r.sender_user_id, name: r.sender_name, walletId: r.sender_wallet_id }
      : null,
    recipient: r.recipient_wallet_id
      ? { userId: r.recipient_user_id, name: r.recipient_name, walletId: r.recipient_wallet_id }
      : null,
    method: r.method,
    counterpartyName: r.counterparty_name,
    counterpartyRef: r.counterparty_ref,
    note: r.note,
    failureReason: r.failure_reason,
    relatedTransactionId: r.related_transaction_id,
    createdAt: r.created_at,
    completedAt: r.completed_at,
  };
}

/** A transfer whose OTP was never entered is abandoned after a while. */
export async function expireStalePending(d: DB, walletId: string): Promise<void> {
  await d.prepare(
    `UPDATE transactions SET status = 'failed', failure_reason = 'expired', updated_at = ?
     WHERE sender_wallet_id = ? AND type = 'transfer' AND status = 'pending' AND created_at < ?`,
  ).run(new Date().toISOString(), walletId, addMs(-PENDING_TRANSFER_TTL_MS));
}

/** Sender sees everything of theirs. A recipient only sees money that actually arrived (a top-up is always the owner's own). */
const VISIBLE_TO_RECIPIENT = "(t.status IN ('completed','reversed') OR t.type = 'add_money')";

/* date-only "2026-12-15" is a local calendar day; anything else is an ISO instant. */
export function parseDateBound(s: string, endExclusive: boolean): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    let day = s;
    if (endExclusive) {
      const [y, m, d] = s.split("-").map(Number);
      const next = new Date(Date.UTC(y, m - 1, d + 1));
      day = next.toISOString().slice(0, 10);
    }
    const start = localDateStartUtc(day);
    if (!start) throw E.badRequest(`Invalid date: ${s}`);
    return start.toISOString();
  }
  const t = Date.parse(s);
  if (Number.isNaN(t)) throw E.badRequest(`Invalid date: ${s}`);
  return new Date(t).toISOString();
}

export type HistoryFilters = {
  direction?: "in" | "out";
  type?: TxType;
  status?: TxStatus;
  q?: string;
  from?: string;
  to?: string;
  limit: number;
  cursor?: string;
};

export async function listTransactions(walletId: string, f: HistoryFilters) {
  const d = db();
  await expireStalePending(d, walletId);

  const p: Record<string, unknown> = { w: walletId, lim: f.limit + 1 };
  const where: string[] = [];

  if (f.direction === "in") where.push(`(t.recipient_wallet_id = @w AND ${VISIBLE_TO_RECIPIENT})`);
  else if (f.direction === "out") where.push("t.sender_wallet_id = @w");
  else where.push(`(t.sender_wallet_id = @w OR (t.recipient_wallet_id = @w AND ${VISIBLE_TO_RECIPIENT}))`);

  if (f.type) { where.push("t.type = @type"); p.type = f.type; }
  if (f.status) { where.push("t.status = @status"); p.status = f.status; }
  if (f.from) { where.push("t.created_at >= @from"); p.from = parseDateBound(f.from, false); }
  if (f.to) { where.push("t.created_at < @to"); p.to = parseDateBound(f.to, true); }
  if (f.q?.trim()) {
    p.q = `%${f.q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    p.qExact = f.q.trim();
    where.push(
      `(su.name ILIKE @q ESCAPE '\\' OR ru.name ILIKE @q ESCAPE '\\' OR t.counterparty_name ILIKE @q ESCAPE '\\'
        OR t.note ILIKE @q ESCAPE '\\' OR t.id = @qExact)`,
    );
  }
  const cur = decodeCursor(f.cursor);
  if (cur) {
    where.push("(t.created_at < @cAt OR (t.created_at = @cAt AND t.id < @cId))");
    p.cAt = cur.createdAt;
    p.cId = cur.id;
  }

  const rows = await d
    .prepare(`${TX_SELECT} WHERE ${where.join(" AND ")} ORDER BY t.created_at DESC, t.id DESC LIMIT @lim`)
    .all(p) as JoinedTx[];

  const views = rows.map((r) => ({ ...userTxView(r, walletId), createdAt: r.created_at }));
  return pageResult(views, f.limit);
}

export async function getTransactionForUser(walletId: string, id: string) {
  const d = db();
  await expireStalePending(d, walletId);
  const r = await getJoinedTx(d, id);
  const visible =
    r &&
    (r.sender_wallet_id === walletId ||
      (r.recipient_wallet_id === walletId &&
        (r.status === "completed" || r.status === "reversed" || r.type === "add_money")));
  if (!r || !visible) throw E.notFound("Transaction not found.");
  return userTxView(r, walletId);
}

/** People the user has sent money to before (powers the "recent contacts" row). */
export async function recentContacts(walletId: string, limit = 8) {
  const rows = await db()
    .prepare(
      `SELECT w.id AS wallet_id, u.name, u.handle, u.phone, MAX(t.created_at) AS last_at
       FROM transactions t
       JOIN wallets w ON w.id = t.recipient_wallet_id
       JOIN users u ON u.id = w.user_id
       WHERE t.sender_wallet_id = ? AND t.type = 'transfer' AND t.status IN ('completed','reversed')
         AND u.status = 'active'
       GROUP BY w.id, u.name, u.handle, u.phone ORDER BY last_at DESC LIMIT ?`,
    )
    .all(walletId, limit) as {
    wallet_id: string;
    name: string;
    handle: string | null;
    phone: string;
    last_at: string;
  }[];
  return rows.map((r) => ({
    walletId: r.wallet_id,
    name: r.name,
    handle: r.handle ? `nova.me/${r.handle}` : null,
    phoneHint: r.phone.slice(0, 5) + "•••••" + r.phone.slice(-3),
    lastTransferAt: r.last_at,
  }));
}
