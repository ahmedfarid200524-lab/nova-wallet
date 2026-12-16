import { env } from "../env";

export const nowIso = () => new Date().toISOString();
export const addMs = (ms: number, from = Date.now()) =>
  new Date(from + ms).toISOString();

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
export const T = { MIN, HOUR, DAY };

/* ------------------------- time zone helpers (no deps) ------------------------- */

function tzParts(ms: number, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return {
    y: get("year"),
    m: get("month"),
    d: get("day"),
    h: get("hour"),
    mi: get("minute"),
    s: get("second"),
  };
}

/** Offset (ms) of `tz` from UTC at instant `ms`. */
function tzOffset(ms: number, tz: string): number {
  const p = tzParts(ms, tz);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
}

/** Midnight at the start of local date y-m-d in the app time zone, as a UTC instant. */
export function localMidnightUtc(y: number, m: number, d: number, tz = env().timezone): Date {
  const guess = Date.UTC(y, m - 1, d);
  let utc = guess - tzOffset(guess, tz);
  utc = guess - tzOffset(utc, tz); // second pass handles DST boundaries
  return new Date(utc);
}

/** "2026-12" in the app time zone for an ISO instant. */
export function monthKey(iso: string, tz = env().timezone): string {
  const p = tzParts(new Date(iso).getTime(), tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}`;
}

/** [start, end) UTC instants for a "YYYY-MM" month in the app time zone. */
export function monthRange(key: string): { from: string; to: string } | null {
  const m = /^(\d{4})-(\d{2})$/.exec(key);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  const from = localMidnightUtc(y, mo, 1);
  const to = mo === 12 ? localMidnightUtc(y + 1, 1, 1) : localMidnightUtc(y, mo + 1, 1);
  return { from: from.toISOString(), to: to.toISOString() };
}

/** Parse "YYYY-MM-DD" as a local date in the app time zone -> UTC instant of its midnight. */
export function localDateStartUtc(date: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return localMidnightUtc(y, mo, d);
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}
