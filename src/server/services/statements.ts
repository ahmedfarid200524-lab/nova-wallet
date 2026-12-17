import { db } from "../db";
import { E } from "../lib/errors";
import { monthKey, monthLabel, monthRange } from "../lib/time";
import { parseDateBound, TX_SELECT, userTxView, type JoinedTx } from "./transactions";

/**
 * Monthly statements and CSV export for the Statements page. Money in/out
 * only counts COMPLETED movements (a reversed transfer nets out through its
 * linked reversal entry).
 */

type Totals = { moneyIn: number; moneyOut: number; count: number };

async function totalsBetween(walletId: string, from: string, to: string): Promise<Totals> {
  const r = await db()
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN recipient_wallet_id = @w THEN amount_minor END), 0) AS "moneyIn",
         COALESCE(SUM(CASE WHEN sender_wallet_id    = @w THEN amount_minor END), 0) AS "moneyOut",
         COUNT(*) AS count
       FROM transactions
       WHERE (sender_wallet_id = @w OR recipient_wallet_id = @w)
         AND status IN ('completed','reversed') AND created_at >= @from AND created_at < @to`,
    )
    .get({ w: walletId, from, to }) as Totals;
  return { moneyIn: r.moneyIn / 100, moneyOut: r.moneyOut / 100, count: r.count };
}

export async function listStatements(walletId: string, accountCreatedAt: string, months = 12) {
  const now = new Date().toISOString();
  const first = monthKey(accountCreatedAt);
  let key = monthKey(now);
  const out: {
    id: string;
    month: string;
    current: boolean;
    moneyIn: number;
    moneyOut: number;
    count: number;
  }[] = [];
  const currentKey = key;
  for (let i = 0; i < months && key >= first; i++) {
    const range = monthRange(key)!;
    out.push({ id: key, month: monthLabel(key), current: key === currentKey, ...await totalsBetween(walletId, range.from, range.to) });
    const [y, m] = key.split("-").map(Number);
    key = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  }
  return out;
}

const csvCell = (v: unknown): string => {
  let s = v === null || v === undefined ? "" : String(v);
  // Stop spreadsheet formula injection from user-controlled text (names, notes).
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function statementCsv(walletId: string, a: { month?: string; from?: string; to?: string }) {
  let from: string;
  let to: string;
  let label: string;
  if (a.month) {
    const r = monthRange(a.month);
    if (!r) throw E.badRequest("Month must look like 2026-12.");
    ({ from, to } = r);
    label = a.month;
  } else if (a.from && a.to) {
    from = parseDateBound(a.from, false);
    to = parseDateBound(a.to, true);
    if (from >= to) throw E.badRequest("The start date must be before the end date.");
    label = `${a.from}_to_${a.to}`;
  } else {
    throw E.badRequest("Provide month, or both from and to.");
  }

  const rows = await db()
    .prepare(
      `${TX_SELECT} WHERE (t.sender_wallet_id = ? OR t.recipient_wallet_id = ?)
         AND t.status IN ('completed','reversed') AND t.created_at >= ? AND t.created_at < ?
       ORDER BY t.created_at ASC, t.id ASC LIMIT 20000`,
    )
    .all(walletId, walletId, from, to) as JoinedTx[];

  const lines = ["Date,Reference,Description,Method,Type,Status,Amount (EGP)"];
  let net = 0;
  for (const r of rows) {
    const v = userTxView(r, walletId);
    net += v.signedAmount;
    lines.push(
      [v.createdAt, v.id, v.name, v.method, v.type, v.status, v.signedAmount.toFixed(2)].map(csvCell).join(","),
    );
  }
  lines.push(["", "", "Net", "", "", "", net.toFixed(2)].map(csvCell).join(","));
  return { filename: `nova-statement-${label}.csv`, csv: lines.join("\r\n") + "\r\n" };
}
