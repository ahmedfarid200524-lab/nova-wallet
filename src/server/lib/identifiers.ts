/**
 * Normalisation + validation for user-facing identifiers.
 * Egypt-only for now (matches the frontend). Extend `normalizePhone` to
 * support other countries.
 */

/** "010 1234 5678" | "+201012345678" | "201012345678" -> "+201012345678" */
export function normalizePhone(input: string): string | null {
  let d = input.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("20") && d.length === 12) d = "0" + d.slice(2);
  if (!/^01[0125]\d{8}$/.test(d)) return null;
  return "+20" + d.slice(1);
}

export function maskPhone(e164: string): string {
  return e164.slice(0, 5) + "•••••" + e164.slice(-3);
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!domain) return "•••";
  return `${local.slice(0, 1)}•••@${domain}`;
}

/** First name + last initial: "Sara Ali" -> "Sara A." */
export function maskName(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export const HANDLE_RE = /^[a-z0-9._]{3,20}$/;

/* ----------------------------- recipient input ----------------------------- */

export type RecipientRef =
  | { kind: "wallet"; value: string }
  | { kind: "handle"; value: string }
  | { kind: "phone"; value: string };

/**
 * FR-08: a transfer target can be a phone number, wallet ID, or another
 * identifier (here: a nova.me handle).
 *   "NW1234567890"        -> wallet id
 *   "nova.me/sara", "@sara" -> handle
 *   "01012345678", "+20 101 234 5678" -> phone
 */
export function parseRecipient(input: string): RecipientRef | null {
  const s = input.trim();
  if (/^NW\d{10}$/i.test(s)) return { kind: "wallet", value: s.toUpperCase() };

  const handleMatch = /^(?:https?:\/\/)?(?:nova\.me\/|@)([A-Za-z0-9._]{3,20})$/.exec(s);
  if (handleMatch) return { kind: "handle", value: handleMatch[1].toLowerCase() };

  const phone = normalizePhone(s);
  if (phone) return { kind: "phone", value: phone };
  return null;
}

/* ------------------------------- national ID ------------------------------- */

/**
 * Structural check of an Egyptian national ID (14 digits):
 *  C YYMMDD GG SSSS V
 *  C = century (2 => 1900s, 3 => 2000s), date of birth must be a real date,
 *  GG = governorate code. The final check digit algorithm is not public, so
 *  that part is left to the ID verification provider.
 */
const GOVERNORATES = new Set([
  "01", "02", "03", "04", "11", "12", "13", "14", "15", "16", "17", "18", "19",
  "21", "22", "23", "24", "25", "26", "27", "28", "29", "31", "32", "33", "34",
  "35", "88",
]);

export function validateNationalId(id: string): boolean {
  if (!/^\d{14}$/.test(id)) return false;
  const century = id[0];
  if (century !== "2" && century !== "3") return false;
  const year = (century === "2" ? 1900 : 2000) + Number(id.slice(1, 3));
  const month = Number(id.slice(3, 5));
  const day = Number(id.slice(5, 7));
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) {
    return false;
  }
  if (dob.getTime() > Date.now()) return false;
  // must be an adult (18+)
  const eighteen = new Date(Date.UTC(year + 18, month - 1, day));
  if (eighteen.getTime() > Date.now()) return false;
  return GOVERNORATES.has(id.slice(7, 9));
}

/* ----------------------------------- IBAN ---------------------------------- */

/** ISO 13616 mod-97 check. Egyptian IBANs are 29 characters ("EG" + 27). */
export function validateIban(input: string): boolean {
  const iban = input.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  if (iban.startsWith("EG") && iban.length !== 29) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

export function maskIban(input: string): string {
  const iban = input.replace(/\s+/g, "").toUpperCase();
  return iban.slice(0, 4) + "•".repeat(Math.max(0, iban.length - 8)) + iban.slice(-4);
}
