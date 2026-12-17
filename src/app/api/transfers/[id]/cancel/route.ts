import { json, route } from "@/server/http";
import { cancelTransfer } from "@/server/services/transfers";

export const POST = route("user", async ({ actor, wallet, params }) => {
  await cancelTransfer(actor, wallet, params.id);
  return json({ ok: true });
});
