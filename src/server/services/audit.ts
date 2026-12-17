import type { DB } from "../db";
import { db } from "../db";
import { nowIso } from "../lib/time";
import { decodeCursor, pageResult } from "../lib/pagination";
import type { Actor } from "./types";

/**
 * NFR-12: record important financial operations and administrative actions.
 * Call this INSIDE the same DB transaction as the change it describes so the
 * two can't diverge. Never put secrets (passwords, OTP codes, full IDs) in metadata.
 */
export async function audit(
  d: DB,
  actor: Actor,
  action: string,
  entity?: { type: string; id: string },
  metadata?: Record<string, unknown>,
): Promise<void> {
  await d.prepare(
    `INSERT INTO audit_log (actor_user_id, actor_role, action, entity_type, entity_id, metadata_json, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    actor.userId,
    actor.role,
    action,
    entity?.type ?? null,
    entity?.id ?? null,
    metadata ? JSON.stringify(metadata) : null,
    actor.ip,
    nowIso(),
  );
}

type AuditRow = {
  id: number;
  actor_user_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  metadata_json: string | null;
  ip: string | null;
  created_at: string;
};

export async function listAudit(f: {
  actorUserId?: string;
  action?: string;
  entityType?: string;
  entityId?: string;
  limit: number;
  cursor?: string;
}) {
  const cur = decodeCursor(f.cursor);
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.actorUserId) { where.push("actor_user_id = ?"); args.push(f.actorUserId); }
  if (f.action) { where.push("action = ?"); args.push(f.action); }
  if (f.entityType) { where.push("entity_type = ?"); args.push(f.entityType); }
  if (f.entityId) { where.push("entity_id = ?"); args.push(f.entityId); }
  if (cur) {
    where.push("(created_at < ? OR (created_at = ? AND id < ?))");
    args.push(cur.createdAt, cur.createdAt, Number(cur.id));
  }
  const rows = await db()
    .prepare(
      `SELECT * FROM audit_log ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY created_at DESC, id DESC LIMIT ?`,
    )
    .all(...args, f.limit + 1) as AuditRow[];

  return pageResult(
    rows.map((r) => ({
      id: String(r.id),
      actorUserId: r.actor_user_id,
      actorRole: r.actor_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      metadata: r.metadata_json ? (JSON.parse(r.metadata_json) as unknown) : null,
      ip: r.ip,
      createdAt: r.created_at,
    })),
    f.limit,
  );
}
