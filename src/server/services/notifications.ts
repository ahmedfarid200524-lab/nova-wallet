import type { DB } from "../db";
import { db } from "../db";
import { randomId } from "../lib/crypto";
import { E } from "../lib/errors";
import { decodeCursor, pageResult } from "../lib/pagination";
import { nowIso } from "../lib/time";

/**
 * FR-11. Notifications are in-app records. Call `notify` inside the DB
 * transaction of the event it describes. `users.payment_alerts` is stored so
 * a push/SMS channel can honour it later; hook that channel in here.
 */
export type NotificationType =
  | "money_received"
  | "money_sent"
  | "money_added"
  | "money_withdrawn"
  | "withdrawal_failed"
  | "transfer_reversed"
  | "security"
  | "identity"
  | "complaint_update"
  | "account";

export async function notify(
  d: DB,
  userId: string,
  n: { type: NotificationType; title: string; message: string; data?: Record<string, unknown> },
): Promise<void> {
  await d.prepare(
    `INSERT INTO notifications (id, user_id, type, title, message, data_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    randomId("ntf"),
    userId,
    n.type,
    n.title,
    n.message,
    n.data ? JSON.stringify(n.data) : null,
    nowIso(),
  );
}

type Row = {
  id: string;
  type: string;
  title: string;
  message: string;
  data_json: string | null;
  read_at: string | null;
  created_at: string;
};

const view = (r: Row) => ({
  id: r.id,
  type: r.type,
  title: r.title,
  message: r.message,
  data: r.data_json ? (JSON.parse(r.data_json) as unknown) : null,
  read: r.read_at !== null,
  createdAt: r.created_at,
});

export async function listNotifications(
  userId: string,
  f: { unreadOnly?: boolean; limit: number; cursor?: string },
) {
  const cur = decodeCursor(f.cursor);
  const where = ["user_id = ?"];
  const args: unknown[] = [userId];
  if (f.unreadOnly) where.push("read_at IS NULL");
  if (cur) {
    where.push("(created_at < ? OR (created_at = ? AND id < ?))");
    args.push(cur.createdAt, cur.createdAt, cur.id);
  }
  const rows = await db()
    .prepare(
      `SELECT id, type, title, message, data_json, read_at, created_at FROM notifications
       WHERE ${where.join(" AND ")} ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(...args, f.limit + 1) as Row[];
  const page = pageResult(rows.map(view), f.limit);
  const unread = await db()
    .prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL")
    .get(userId) as { n: number };
  return { ...page, unreadCount: unread.n };
}

export async function markRead(userId: string, ids: string[] | "all"): Promise<{ updated: number }> {
  const now = nowIso();
  if (ids === "all") {
    const r = await db()
      .prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL")
      .run(now, userId);
    return { updated: r.changes };
  }
  if (ids.length === 0) throw E.badRequest("No notification ids provided.");
  const marks = ids.map(() => "?").join(",");
  const r = await db()
    .prepare(
      `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (${marks})`,
    )
    .run(now, userId, ...ids);
  return { updated: r.changes };
}
