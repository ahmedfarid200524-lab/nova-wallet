/**
 * Card entry helpers. The raw card number and CVV stay in the browser and are
 * never sent to the NOVA API: only a provider token plus brand/last4/expiry.
 */
export const digitsOnly = (v: string) => v.replace(/\D/g, "");

export const formatCard = (v: string) => digitsOnly(v).slice(0, 16).replace(/(.{4})/g, "$1 ").trim();

export const formatExpiry = (v: string) => {
  const d = digitsOnly(v).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export const luhn = (num: string) => {
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = Number(num[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return num.length >= 13 && sum % 10 === 0;
};

export const parseExpiry = (v: string) => {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return null;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return null;
  if (new Date(year, month, 0, 23, 59, 59) < new Date()) return null; // valid through the end of its month
  return { month, year };
};

export const brandOf = (pan: string) =>
  /^4/.test(pan) ? "Visa" : /^(5[1-5]|2[2-7])/.test(pan) ? "Mastercard" : /^(5078|6)/.test(pan) ? "Meeza" : "Card";

export type CardToken = { token: string; brand: string; last4: string; expMonth: number; expYear: number; holderName: string };

/**
 * TODO(production): replace the body with your payment provider's browser SDK
 * (Paymob, Stripe Elements, ...) so the provider issues the token and the card
 * number never touches our code. This placeholder only works with the
 * development simulation, which accepts any "tok_" string.
 */
export async function tokenizeCard(input: { number: string; expiry: string; holder: string }): Promise<CardToken> {
  const pan = digitsOnly(input.number);
  const exp = parseExpiry(input.expiry);
  if (!luhn(pan) || !exp) throw new Error("Check the card number and expiry date.");
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
  return {
    token: `tok_sim_${rand}`,
    brand: brandOf(pan),
    last4: pan.slice(-4),
    expMonth: exp.month,
    expYear: exp.year,
    holderName: input.holder.trim(),
  };
}
