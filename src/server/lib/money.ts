import { z } from "zod";

/**
 * Money is stored as INTEGER minor units (piasters). Floats never touch a
 * balance. 1 EGP = 100 piasters.
 */

const AMOUNT_RE = /^\d{1,9}(\.\d{1,2})?$/;

export function isValidAmountInput(v: unknown): v is number | string {
  if (typeof v !== "number" && typeof v !== "string") return false;
  if (typeof v === "number" && !Number.isFinite(v)) return false;
  const s = String(v).trim();
  if (!AMOUNT_RE.test(s)) return false;
  return toMinor(s) > 0;
}

/** "12.5" | 12.5 -> 1250. Throws on anything that isn't a clean amount. */
export function toMinor(v: number | string): number {
  const s = String(v).trim();
  if (!AMOUNT_RE.test(s)) throw new Error("Invalid amount");
  const [whole, frac = ""] = s.split(".");
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
}

export function fromMinor(minor: number): number {
  return minor / 100;
}

/** Zod schema: accepts 12.5 or "12.50", outputs integer minor units (> 0). */
export const amountSchema = z
  .union([z.number(), z.string()])
  .refine(isValidAmountInput, {
    message: "Enter an amount greater than 0 with at most 2 decimals.",
  })
  .transform((v) => toMinor(v));

export function formatMoney(minor: number): string {
  return (minor / 100).toFixed(2);
}
