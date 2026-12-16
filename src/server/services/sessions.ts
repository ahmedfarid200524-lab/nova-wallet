import { db } from "../db";
import { env } from "../env";
import { randomToken, sha256 } from "../lib/crypto";
import { addMs, nowIso, T } from "../lib/time";
import type { SessionUser, UserRow } from "./types";

/**
 * Server-side sessions. The cookie holds a random 256-bit token; only its
 * SHA-256 is stored, so a database leak can't be replayed as live sessions.
 */
export const SESSION_COOKIE = "nova_session";

export function createSession(userId: string, ip: string | null, userAgent: string | null) {
  const token = randomToken(32);
  const now = nowIso();
  const maxAgeMs = env().sessionTtlDays * T.DAY;
  const expiresAt = addMs(maxAgeMs);
  db()
    .prepare(
      `INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(sha256(token), userId, now, expiresAt, now, ip, userAgent?.slice(0, 300) ?? null);
  return { token, expiresAt, maxAgeSec: Math.floor(maxAgeMs / 1000) };
}

export function resolveSession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const sessionId = sha256(token);
  const row = db()
    .prepare(
      `SELECT s.expires_at, s.last_seen_at, u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(sessionId) as (UserRow & { expires_at: string; last_seen_at: string }) | undefined;
  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    destroySessionById(sessionId);
    return null;
  }
  if (row.status !== "active") return null; // suspended/pending accounts can't use a session
  if (Date.now() - Date.parse(row.last_seen_at) > T.MIN) {
    db().prepare("UPDATE sessions SET last_seen_at = ? WHERE id = ?").run(nowIso(), sessionId);
  }
  const { expires_at: _e, last_seen_at: _l, ...user } = row;
  void _e;
  void _l;
  return { user: user as UserRow, sessionId };
}

export function destroySessionById(sessionId: string): void {
  db().prepare("DELETE FROM sessions WHERE id = ?").run(sessionId);
}

export function destroySessionByToken(token: string): void {
  destroySessionById(sha256(token));
}

export function destroyOtherSessions(userId: string, keepSessionId: string): void {
  db().prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").run(userId, keepSessionId);
}

export function destroyAllSessions(userId: string): void {
  db().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}
