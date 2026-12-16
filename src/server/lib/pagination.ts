import { z } from "zod";
import { E } from "./errors";

/**
 * Keyset pagination over (created_at DESC, id DESC). The cursor is opaque to
 * clients. Keyset (rather than OFFSET) keeps history fast as it grows (NFR-02/06).
 */
export const pageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

export type Cursor = { createdAt: string; id: string };

export function encodeCursor(c: Cursor): string {
  return Buffer.from(`${c.createdAt}|${c.id}`).toString("base64url");
}

export function decodeCursor(raw: string | undefined): Cursor | null {
  if (!raw) return null;
  const [createdAt, id] = Buffer.from(raw, "base64url").toString().split("|");
  if (!createdAt || !id || Number.isNaN(Date.parse(createdAt))) {
    throw E.badRequest("Invalid cursor.");
  }
  return { createdAt, id };
}

export function pageResult<T extends { createdAt: string; id: string }>(
  rows: T[],
  limit: number,
) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const last = items[items.length - 1];
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ createdAt: last.createdAt, id: last.id }) : null,
  };
}
