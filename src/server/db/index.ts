import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { env } from "../env";
import { MIGRATIONS } from "./schema";

export type DB = Database.Database;

// Keep one connection per process, even across Next.js dev hot reloads.
const g = globalThis as unknown as { __novaDb?: DB };

function open(): DB {
  const file = env().databasePath;
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("synchronous = FULL"); // money: don't trade durability for speed
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  return db;
}

function migrate(db: DB) {
  db.exec(
    "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
  );
  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map(
      (r) => r.version,
    ),
  );
  for (const m of MIGRATIONS) {
    if (applied.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(
        m.version,
        m.name,
        new Date().toISOString(),
      );
    })();
  }
}

export function db(): DB {
  return (g.__novaDb ??= open());
}

/**
 * Run `fn` in a write transaction that takes the write lock up front
 * (BEGIN IMMEDIATE). Read-check-write sequences such as "is the balance
 * enough? then debit" are therefore atomic even with several processes.
 *
 * Throwing inside `fn` rolls everything back. Do NOT call external services
 * (SMS, payment gateway, bank) inside `fn`: it holds the database write lock.
 */
export function tx<T>(fn: (db: DB) => T): T {
  const d = db();
  return d.transaction(() => fn(d)).immediate();
}

/** Convert a SQLite UNIQUE violation into a boolean check. */
export function isUniqueViolation(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "code" in e &&
    (e as { code: string }).code === "SQLITE_CONSTRAINT_UNIQUE"
  );
}
