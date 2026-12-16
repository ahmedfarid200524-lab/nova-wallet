import { body, idempotencyKey, json, route } from "@/server/http";
import { withdrawSchema } from "@/server/schemas";
import { withdraw } from "@/server/services/wallet";

/** FR-07. Verified identity required. Requires an `Idempotency-Key` header. */
export const POST = route("user", async ({ req, actor, user }) => {
  const key = idempotencyKey(req);
  const input = await body(req, withdrawSchema);
  const r = await withdraw(actor, user, {
    amountMinor: input.amount,
    iban: input.iban,
    holderName: input.holderName,
    idempotencyKey: key,
  });
  return json(r, { status: r.replay ? 200 : 201 });
});
