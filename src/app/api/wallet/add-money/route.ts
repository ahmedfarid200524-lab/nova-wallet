import { body, idempotencyKey, json, route } from "@/server/http";
import { addMoneySchema } from "@/server/schemas";
import { addMoney } from "@/server/services/wallet";

/** FR-06. Requires an `Idempotency-Key` header. */
export const POST = route("user", async ({ req, actor, user }) => {
  const key = idempotencyKey(req);
  const input = await body(req, addMoneySchema);
  const r = await addMoney(actor, user, { amountMinor: input.amount, cardId: input.cardId, idempotencyKey: key });
  return json(r, { status: r.replay ? 200 : r.transaction.status === "completed" ? 201 : 202 });
});
