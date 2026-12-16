import { E } from "./errors";

/**
 * Small in-memory fixed-window rate limiter. Good enough for a single Node
 * process. If you deploy several instances, swap the Map for Redis (the
 * `hit` signature can stay the same).
 */
type Bucket = { count: number; resetAt: number };

const g = globalThis as unknown as { __novaRateLimits?: Map<string, Bucket> };
const buckets = (g.__novaRateLimits ??= new Map<string, Bucket>());

let lastSweep = Date.now();
function sweep(now: number) {
  if (now - lastSweep < 60_000) return;
  lastSweep = now;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
}

export function hit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  sweep(now);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  b.count += 1;
  if (b.count > limit) {
    throw E.tooMany(undefined, Math.ceil((b.resetAt - now) / 1000));
  }
}
