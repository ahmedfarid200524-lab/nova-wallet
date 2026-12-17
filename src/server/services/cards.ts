import { db, tx } from "../db";
import { randomId } from "../lib/crypto";
import { E } from "../lib/errors";
import { nowIso } from "../lib/time";
import { audit } from "./audit";
import type { CardToken } from "./auth";
import type { Actor } from "./types";

/**
 * Funding cards for "Add money" (FR-06). The server only ever holds the
 * payment provider's TOKEN plus brand/last4/expiry for display. The browser
 * must tokenise the card with the provider (Stripe, Paymob, ...) and send the
 * token; raw card numbers and CVVs never reach this API.
 */
const MAX_CARDS = 5;

type CardRow = {
  id: string;
  user_id: string;
  token: string;
  brand: string;
  last4: string;
  exp_month: number;
  exp_year: number;
  holder_name: string;
  is_default: number;
  created_at: string;
};

export const isCardExpired = (month: number, year: number, now = new Date()) =>
  new Date(year, month, 0, 23, 59, 59) < now; // valid through the end of its expiry month

const view = (c: CardRow) => ({
  id: c.id,
  brand: c.brand,
  last4: c.last4,
  expMonth: c.exp_month,
  expYear: c.exp_year,
  holderName: c.holder_name,
  isDefault: c.is_default === 1,
  expired: isCardExpired(c.exp_month, c.exp_year),
});

export async function listCards(userId: string) {
  const rows = await db()
    .prepare(
      `SELECT * FROM cards WHERE user_id = ? AND deleted_at IS NULL ORDER BY is_default DESC, created_at DESC`,
    )
    .all(userId) as CardRow[];
  return rows.map(view);
}

export async function addCard(actor: Actor, userId: string, card: CardToken, makeDefault: boolean) {
  const id = randomId("card");
  await tx(async (d) => {
    const existing = await d
      .prepare("SELECT token, is_default FROM cards WHERE user_id = ? AND deleted_at IS NULL")
      .all(userId) as { token: string; is_default: number }[];
    if (existing.length >= MAX_CARDS) {
      throw E.unprocessable("card_limit", `You can link up to ${MAX_CARDS} cards.`);
    }
    if (existing.some((c) => c.token === card.token)) {
      throw E.conflict("card_exists", "This card is already linked.");
    }
    const isDefault = makeDefault || existing.length === 0;
    if (isDefault) await d.prepare("UPDATE cards SET is_default = 0 WHERE user_id = ?").run(userId);
    await d.prepare(
      `INSERT INTO cards (id, user_id, token, brand, last4, exp_month, exp_year, holder_name, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, userId, card.token, card.brand, card.last4, card.expMonth, card.expYear, card.holderName, isDefault ? 1 : 0, nowIso());
    await audit(d, actor, "card.add", { type: "card", id }, { brand: card.brand, last4: card.last4 });
  });
  return (await listCards(userId)).find((c) => c.id === id)!;
}

export async function setDefaultCard(actor: Actor, userId: string, cardId: string) {
  await tx(async (d) => {
    const c = await d
      .prepare("SELECT id FROM cards WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
      .get(cardId, userId);
    if (!c) throw E.notFound("Card not found.");
    await d.prepare("UPDATE cards SET is_default = 0 WHERE user_id = ?").run(userId);
    await d.prepare("UPDATE cards SET is_default = 1 WHERE id = ?").run(cardId);
    await audit(d, actor, "card.set_default", { type: "card", id: cardId });
  });
  return listCards(userId);
}

export async function removeCard(actor: Actor, userId: string, cardId: string) {
  await tx(async (d) => {
    const c = await d
      .prepare("SELECT is_default FROM cards WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
      .get(cardId, userId) as { is_default: number } | undefined;
    if (!c) throw E.notFound("Card not found.");
    await d.prepare("UPDATE cards SET deleted_at = ?, is_default = 0 WHERE id = ?").run(nowIso(), cardId);
    if (c.is_default === 1) {
      const next = await d
        .prepare("SELECT id FROM cards WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1")
        .get(userId) as { id: string } | undefined;
      if (next) await d.prepare("UPDATE cards SET is_default = 1 WHERE id = ?").run(next.id);
    }
    await audit(d, actor, "card.remove", { type: "card", id: cardId });
  });
}
