import { db, tx } from "../db";
import { E } from "../lib/errors";
import { decodeCursor, pageResult } from "../lib/pagination";
import { nowIso } from "../lib/time";
import { audit } from "./audit";
import { notify } from "./notifications";
import { destroyAllSessions } from "./sessions";
import { adminTxView, getJoinedTx, parseDateBound, TX_SELECT, type JoinedTx } from "./transactions";
import type { Actor, UserRow } from "./types";

/* FR-18: administrators manage accounts, review suspicious activity, investigate transactions. */

type UserWithBalance = UserRow & { wallet_id: string | null; balance_minor: number | null };

const adminUserView = (u: UserWithBalance) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  phone: u.phone,
  role: u.role,
  status: u.status,
  verificationLevel: u.verification_level,
  identityStatus: u.identity_status,
  nationalIdLast4: u.national_id_last4,
  suspendedReason: u.suspended_reason,
  wallet: u.wallet_id ? { id: u.wallet_id, balance: (u.balance_minor ?? 0) / 100 } : null,
  createdAt: u.created_at,
});

export async function listUsers(f: { q?: string; status?: string; limit: number; cursor?: string }) {
  const cur = decodeCursor(f.cursor);
  const where = ["u.status <> 'pending'"];
  const args: unknown[] = [];
  if (f.status) { where.push("u.status = ?"); args.push(f.status); }
  if (f.q?.trim()) {
    const like = `%${f.q.trim().replace(/[\\%_]/g, (c) => "\\" + c)}%`;
    where.push(`(u.name ILIKE ? ESCAPE '\\' OR u.email ILIKE ? ESCAPE '\\' OR u.phone ILIKE ? ESCAPE '\\' OR w.id = ?)`);
    args.push(like, like, like, f.q.trim().toUpperCase());
  }
  if (cur) {
    where.push("(u.created_at < ? OR (u.created_at = ? AND u.id < ?))");
    args.push(cur.createdAt, cur.createdAt, cur.id);
  }
  const rows = await db()
    .prepare(
      `SELECT u.*, w.id AS wallet_id, w.balance_minor FROM users u LEFT JOIN wallets w ON w.user_id = u.id
       WHERE ${where.join(" AND ")} ORDER BY u.created_at DESC, u.id DESC LIMIT ?`,
    )
    .all(...args, f.limit + 1) as UserWithBalance[];
  return pageResult(rows.map((r) => ({ ...adminUserView(r), createdAt: r.created_at })), f.limit);
}

export async function getUserDetail(id: string) {
  const u = await db()
    .prepare(`SELECT u.*, w.id AS wallet_id, w.balance_minor FROM users u LEFT JOIN wallets w ON w.user_id = u.id WHERE u.id = ?`)
    .get(id) as UserWithBalance | undefined;
  if (!u) throw E.notFound("User not found.");
  const flags = await db()
    .prepare("SELECT COUNT(*) AS n FROM risk_flags WHERE user_id = ? AND status = 'open'")
    .get(id) as { n: number };
  return { ...adminUserView(u), openRiskFlags: flags.n };
}

export async function setUserStatus(
  actor: Actor,
  admin: UserRow,
  userId: string,
  a: { status: "active" | "suspended"; reason?: string },
) {
  if (userId === admin.id) throw E.unprocessable("self_action", "You can't change your own account status.");
  await tx(async (d) => {
    const u = await d.prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
    if (!u || u.status === "pending") throw E.notFound("User not found.");
    if (u.role === "admin") throw E.forbidden("Administrator accounts can't be changed here.");
    if (u.status === a.status) throw E.conflict("no_change", `The account is already ${a.status}.`);
    if (a.status === "suspended" && !a.reason?.trim()) {
      throw E.validation({ reason: "Give a reason for suspending the account." });
    }
    await d.prepare("UPDATE users SET status = ?, suspended_reason = ?, updated_at = ? WHERE id = ?").run(
      a.status,
      a.status === "suspended" ? a.reason!.trim() : null,
      nowIso(),
      userId,
    );
    if (a.status === "suspended") await d.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    await audit(d, actor, `user.${a.status === "suspended" ? "suspend" : "reactivate"}`, { type: "user", id: userId }, { reason: a.reason });
    await notify(d, userId, {
      type: "account",
      title: a.status === "suspended" ? "Account suspended" : "Account reactivated",
      message: a.status === "suspended" ? "Your account was suspended. Contact support for help." : "Your account is active again.",
    });
  });
  if (a.status === "suspended") await destroyAllSessions(userId);
  return getUserDetail(userId);
}

/** Grant or remove administrator access. Admins can't change their own role, so one admin always remains. */
export async function setUserRole(actor: Actor, admin: UserRow, userId: string, a: { role: "admin" | "customer" }) {
  if (userId === admin.id) throw E.unprocessable("self_action", "You can't change your own role.");
  await tx(async (d) => {
    const u = await d.prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
    if (!u || u.status === "pending") throw E.notFound("User not found.");
    if (u.role === a.role) throw E.conflict("no_change", `This account is already ${a.role === "admin" ? "an administrator" : "a customer"}.`);
    if (a.role === "admin" && u.status !== "active") throw E.unprocessable("not_active", "Reactivate the account before making it an administrator.");
    await d.prepare("UPDATE users SET role = ?, updated_at = ? WHERE id = ?").run(a.role, nowIso(), userId);
    await audit(d, actor, a.role === "admin" ? "user.make_admin" : "user.remove_admin", { type: "user", id: userId });
    await notify(d, userId, {
      type: "account",
      title: a.role === "admin" ? "You are now an administrator" : "Administrator access removed",
      message: a.role === "admin" ? "You can open the Admin console from the menu." : "Your account is a regular customer account again.",
    });
  });
  return getUserDetail(userId);
}

/** Admin override for identity review (e.g. manual KYC after provider rejection). */
export async function setIdentity(actor: Actor, userId: string, approved: boolean, note?: string) {
  await tx(async (d) => {
    const u = await d.prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | undefined;
    if (!u || u.status === "pending") throw E.notFound("User not found.");
    await d.prepare(`UPDATE users SET identity_status = ?, verification_level = ?, updated_at = ? WHERE id = ?`).run(
      approved ? "approved" : "rejected",
      approved ? "verified" : "basic",
      nowIso(),
      userId,
    );
    await audit(d, actor, approved ? "identity.admin_approve" : "identity.admin_reject", { type: "user", id: userId }, { note });
    await notify(d, userId, {
      type: "identity",
      title: approved ? "Identity verified" : "Identity check failed",
      message: approved ? "You can now send money and withdraw." : "We couldn't verify your identity. Contact support.",
    });
  });
  return getUserDetail(userId);
}

/* transactions --------------------------------------------------------------- */

export async function listAllTransactions(f: {
  status?: string;
  type?: string;
  userId?: string;
  minAmountMinor?: number;
  from?: string;
  to?: string;
  limit: number;
  cursor?: string;
}) {
  const cur = decodeCursor(f.cursor);
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.status) { where.push("t.status = ?"); args.push(f.status); }
  if (f.type) { where.push("t.type = ?"); args.push(f.type); }
  if (f.userId) { where.push("(sw.user_id = ? OR rw.user_id = ?)"); args.push(f.userId, f.userId); }
  if (f.minAmountMinor) { where.push("t.amount_minor >= ?"); args.push(f.minAmountMinor); }
  if (f.from) { where.push("t.created_at >= ?"); args.push(parseDateBound(f.from, false)); }
  if (f.to) { where.push("t.created_at < ?"); args.push(parseDateBound(f.to, true)); }
  if (cur) {
    where.push("(t.created_at < ? OR (t.created_at = ? AND t.id < ?))");
    args.push(cur.createdAt, cur.createdAt, cur.id);
  }
  const rows = await db()
    .prepare(
      `${TX_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY t.created_at DESC, t.id DESC LIMIT ?`,
    )
    .all(...args, f.limit + 1) as JoinedTx[];
  return pageResult(rows.map(adminTxView), f.limit);
}

export async function getTransactionDetail(id: string) {
  const d = db();
  const t = await getJoinedTx(d, id);
  if (!t) throw E.notFound("Transaction not found.");
  const ledger = await d
    .prepare(
      `SELECT wallet_id, delta_minor, balance_after_minor, created_at FROM ledger_entries WHERE transaction_id = ? ORDER BY id`,
    )
    .all(id) as { wallet_id: string; delta_minor: number; balance_after_minor: number; created_at: string }[];
  const flags = await d.prepare("SELECT * FROM risk_flags WHERE transaction_id = ?").all(id);
  const complaints = await d
    .prepare("SELECT id, kind, status, created_at FROM complaints WHERE transaction_id = ?")
    .all(id);
  return {
    ...adminTxView(t),
    ledger: ledger.map((l) => ({
      walletId: l.wallet_id,
      delta: l.delta_minor / 100,
      balanceAfter: l.balance_after_minor / 100,
      createdAt: l.created_at,
    })),
    riskFlags: flags,
    complaints,
  };
}

/* risk flags (FR-18 "review suspicious activity") ------------------------------- */

type FlagRow = {
  id: string;
  user_id: string;
  transaction_id: string | null;
  rule: string;
  details: string;
  status: string;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
  user_name: string;
};

export async function listRiskFlags(f: { status?: string; limit: number; cursor?: string }) {
  const cur = decodeCursor(f.cursor);
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.status) { where.push("r.status = ?"); args.push(f.status); }
  if (cur) {
    where.push("(r.created_at < ? OR (r.created_at = ? AND r.id < ?))");
    args.push(cur.createdAt, cur.createdAt, cur.id);
  }
  const rows = await db()
    .prepare(
      `SELECT r.*, u.name AS user_name FROM risk_flags r JOIN users u ON u.id = r.user_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY r.created_at DESC, r.id DESC LIMIT ?`,
    )
    .all(...args, f.limit + 1) as FlagRow[];
  return pageResult(
    rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      transactionId: r.transaction_id,
      rule: r.rule,
      details: r.details,
      status: r.status,
      reviewNote: r.review_note,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at,
    })),
    f.limit,
  );
}

export async function reviewRiskFlag(
  actor: Actor,
  admin: UserRow,
  id: string,
  a: { status: "dismissed" | "confirmed"; note?: string },
) {
  await tx(async (d) => {
    const f = await d.prepare("SELECT status FROM risk_flags WHERE id = ?").get(id) as { status: string } | undefined;
    if (!f) throw E.notFound("Flag not found.");
    if (f.status !== "open") throw E.conflict("already_reviewed", "This flag was already reviewed.");
    await d.prepare(`UPDATE risk_flags SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?`).run(
      a.status,
      a.note?.trim() ?? null,
      admin.id,
      nowIso(),
      id,
    );
    await audit(d, actor, "risk_flag.review", { type: "risk_flag", id }, { status: a.status });
  });
  return { id, status: a.status };
}

/* integrity check (NFR-07) ------------------------------------------------------ */

/** Every wallet's balance must equal the sum of its ledger entries. Any mismatch is a serious bug. */
export async function reconcile() {
  const bad = await db()
    .prepare(
      `SELECT w.id AS wallet_id, w.balance_minor AS balance,
              COALESCE((SELECT SUM(delta_minor) FROM ledger_entries l WHERE l.wallet_id = w.id), 0) AS ledger_sum
       FROM wallets w
       WHERE w.balance_minor <> COALESCE((SELECT SUM(delta_minor) FROM ledger_entries l WHERE l.wallet_id = w.id), 0)`,
    )
    .all() as { wallet_id: string; balance: number; ledger_sum: number }[];
  const total = await db()
    .prepare("SELECT COUNT(*) AS n, COALESCE(SUM(balance_minor),0) AS sum FROM wallets")
    .get() as { n: number; sum: number };
  return { ok: bad.length === 0, wallets: total.n, totalBalance: total.sum / 100, mismatches: bad };
}

export async function dashboardStats() {
  const d = db();
  const one = async <T>(sql: string) => await d.prepare(sql).get() as T;
  return {
    users: (await one<{ n: number }>("SELECT COUNT(*) n FROM users WHERE status='active' AND role='customer'")).n,
    suspended: (await one<{ n: number }>("SELECT COUNT(*) n FROM users WHERE status='suspended'")).n,
    openComplaints: (await one<{ n: number }>("SELECT COUNT(*) n FROM complaints WHERE status IN ('open','in_review')")).n,
    openRiskFlags: (await one<{ n: number }>("SELECT COUNT(*) n FROM risk_flags WHERE status='open'")).n,
    pendingTransactions: (await one<{ n: number }>("SELECT COUNT(*) n FROM transactions WHERE status='pending'")).n,
  };
}
