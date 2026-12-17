import path from "node:path";
import fs from "node:fs";
import pg from "pg";
import { env } from "../env";
import { MIGRATIONS } from "./schema";

/**
 * Postgres access. Production and preview use Neon through `pg`
 * (DATABASE_URL). Local development without DATABASE_URL uses PGlite, an
 * embedded Postgres, so `npm run dev` still works with zero setup.
 *
 * The services write `db().prepare(sql).get/all/run(...)` with `?` or `@name`
 * placeholders; this module turns those into Postgres `$n` parameters.
 */

// bigint (int8) and numeric come back as strings by default. Our values (money in
// piasters, counts, ids) are far below 2^53, so plain numbers are safe.
pg.types.setTypeParser(20, (v) => Number(v));
pg.types.setTypeParser(1700, (v) => Number(v));

type QueryResult = { rows: unknown[]; rowCount: number };
type Runner = (sql: string, params: unknown[]) => Promise<QueryResult>;

interface Driver {
  run: Runner;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (run: Runner, exec: (sql: string) => Promise<void>) => Promise<T>): Promise<T>;
}

export type Stmt = {
  get(...args: unknown[]): Promise<unknown>;
  all(...args: unknown[]): Promise<unknown[]>;
  run(...args: unknown[]): Promise<{ changes: number }>;
};
export type DB = {
  prepare(sql: string): Stmt;
  exec(sql: string): Promise<void>;
};

/* ------------------------------ placeholders ------------------------------- */

/** `?` -> `$1..n`, skipping quoted strings. `@name` -> positional from an object argument. */
function translate(sql: string, args: unknown[]): { text: string; params: unknown[] } {
  const named = args.length === 1 && args[0] !== null && typeof args[0] === "object" && !Array.isArray(args[0]);
  const obj = named ? (args[0] as Record<string, unknown>) : null;
  const params: unknown[] = [];
  const index = new Map<string, number>();
  let out = "";
  let quote = false;
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (c === "'") {
      quote = !quote;
      out += c;
    } else if (!quote && c === "?") {
      params.push(args[params.length]);
      out += `$${params.length}`;
    } else if (!quote && obj && c === "@" && /[A-Za-z_]/.test(sql[i + 1] ?? "")) {
      let j = i + 1;
      while (j < sql.length && /\w/.test(sql[j])) j++;
      const name = sql.slice(i + 1, j);
      if (!(name in obj)) throw new Error(`Missing SQL parameter @${name}`);
      if (!index.has(name)) {
        params.push(obj[name]);
        index.set(name, params.length);
      }
      out += `$${index.get(name)}`;
      i = j - 1;
    } else {
      out += c;
    }
  }
  return { text: out, params };
}

function wrap(run: Runner, ready?: () => Promise<void>, raw?: (sql: string) => Promise<void>): DB {
  return {
    prepare(sql: string): Stmt {
      const exec = async (args: unknown[]) => {
        if (ready) await ready();
        const { text, params } = translate(sql, args);
        return run(text, params);
      };
      return {
        get: async (...a) => (await exec(a)).rows[0],
        all: async (...a) => (await exec(a)).rows,
        run: async (...a) => ({ changes: (await exec(a)).rowCount }),
      };
    },
    async exec(sql: string) {
      if (ready) await ready();
      if (raw) await raw(sql);
      else await run(sql, []);
    },
  };
}

/* -------------------------------- drivers ---------------------------------- */

function pgDriver(url: string): Driver {
  // channel_binding is a libpq option the `pg` client doesn't implement.
  const u = new URL(url);
  u.searchParams.delete("channel_binding");
  const pool = new pg.Pool({
    connectionString: u.toString(),
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  const run: Runner = async (sql, params) => {
    const r = await pool.query(sql, params as unknown[]);
    return { rows: r.rows, rowCount: r.rowCount ?? 0 };
  };
  return {
    run,
    async exec(sql) {
      await pool.query(sql);
    },
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const r = await fn(
          async (sql, params) => {
            const x = await client.query(sql, params as unknown[]);
            return { rows: x.rows, rowCount: x.rowCount ?? 0 };
          },
          async (sql) => {
            await client.query(sql); // simple protocol: allows several statements
          },
        );
        await client.query("COMMIT");
        return r;
      } catch (e) {
        await client.query("ROLLBACK").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}

async function pgliteDriver(dir: string): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const memory = dir === ":memory:";
  if (!memory) fs.mkdirSync(path.dirname(dir), { recursive: true });
  // Same number handling as the pg driver above (PGlite returns numeric as a string).
  const lite = new PGlite(memory ? undefined : dir, { parsers: { 20: (v: string) => Number(v), 1700: (v: string) => Number(v) } });
  await lite.waitReady;
  const run: Runner = async (sql, params) => {
    const r = await lite.query(sql, params as unknown[]);
    return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
  };
  return {
    run,
    async exec(sql) {
      await lite.exec(sql);
    },
    async transaction(fn) {
      return lite.transaction(async (t) =>
        fn(
          async (sql, params) => {
            const r = await t.query(sql, params as unknown[]);
            return { rows: r.rows, rowCount: r.affectedRows ?? r.rows.length };
          },
          async (sql) => {
            await t.exec(sql);
          },
        ),
      );
    },
  };
}

/* --------------------------- connection + migrate --------------------------- */

type State = { driver: Promise<Driver>; ready: Promise<void> };
const g = globalThis as unknown as { __novaDb?: State };

// One global lock id: serialises money-moving transactions (see tx()) and migrations.
const LOCK_ID = 7_251_988;

async function open(): Promise<State> {
  const e = env();
  const driver = e.databaseUrl ? pgDriver(e.databaseUrl) : await pgliteDriver(e.localDbDir);
  return {
    driver: Promise.resolve(driver),
    ready: migrate(driver),
  };
}

async function migrate(d: Driver): Promise<void> {
  await d.transaction(async (run, exec) => {
    await run("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
    await run(
      "CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)",
      [],
    );
    const applied = new Set(
      (await run("SELECT version FROM schema_migrations", [])).rows.map((r) => (r as { version: number }).version),
    );
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      await exec(m.sql); // multi-statement DDL
      await run("INSERT INTO schema_migrations (version, name, applied_at) VALUES ($1, $2, $3)", [
        m.version,
        m.name,
        new Date().toISOString(),
      ]);
    }
  });
}

async function state(): Promise<State> {
  if (!g.__novaDb) {
    const p = open();
    // If opening fails, don't cache the failure forever.
    p.catch(() => {
      g.__novaDb = undefined;
    });
    g.__novaDb = { driver: p.then((s) => s.driver), ready: p.then((s) => s.ready) };
  }
  return g.__novaDb;
}

/** Awaits the connection and any pending migration. */
async function ready(): Promise<void> {
  await (await state()).ready;
}

const autocommit: Runner = async (sql, params) => (await (await (await state()).driver).run(sql, params));

/** Auto-commit access (each statement on its own). */
export function db(): DB {
  return wrap(autocommit, ready, async (sql) => {
    await (await (await state()).driver).exec(sql);
  });
}

/**
 * Run `fn` in a transaction that first takes a global advisory lock. That gives
 * the same guarantee SQLite's BEGIN IMMEDIATE did: a read-check-write sequence
 * such as "is the balance enough? then debit" can't interleave with another
 * one, even across serverless instances. The CHECK (balance_minor >= 0)
 * constraint is the second line of defence.
 *
 * Throwing inside `fn` rolls everything back. Do NOT call external services
 * (SMS, payment gateway, bank) inside `fn`: it holds the lock.
 */
export async function tx<T>(fn: (db: DB) => Promise<T>): Promise<T> {
  await ready();
  const driver = await (await state()).driver;
  return driver.transaction(async (run) => {
    await run("SELECT pg_advisory_xact_lock($1)", [LOCK_ID]);
    return fn(wrap(run));
  });
}

/** A UNIQUE violation (Postgres SQLSTATE 23505). */
export function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && "code" in e && (e as { code: string }).code === "23505";
}
