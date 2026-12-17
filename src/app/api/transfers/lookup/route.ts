import { body, json, route } from "@/server/http";
import { lookupSchema } from "@/server/schemas";
import { lookupRecipient } from "@/server/services/transfers";

/** Confirm who a phone / wallet id / nova.me handle belongs to (masked) before sending. */
export const POST = route("user", async ({ req, user }) => {
  const { to } = await body(req, lookupSchema);
  return json(await lookupRecipient(user, to));
});
