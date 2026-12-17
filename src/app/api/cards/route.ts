import { z } from "zod";
import { body, json, route } from "@/server/http";
import { cardTokenSchema } from "@/server/schemas";
import { addCard, listCards } from "@/server/services/cards";

export const GET = route("user", async ({ user }) => json({ cards: await listCards(user.id) }));

/** Link a funding card. Send the provider TOKEN, never the card number or CVV. */
export const POST = route("user", async ({ req, actor, user }) => {
  const input = await body(req, cardTokenSchema.extend({ makeDefault: z.boolean().optional() }));
  const { makeDefault, ...card } = input;
  return json(await addCard(actor, user.id, card, makeDefault ?? false), { status: 201 });
});
