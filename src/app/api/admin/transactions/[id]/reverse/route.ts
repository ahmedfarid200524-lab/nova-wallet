import { body, json, route } from "@/server/http";
import { adminReverseSchema } from "@/server/schemas";
import { adminReverseTransaction } from "@/server/services/complaints";

/** FR-15/FR-18: reverse a completed transfer (money goes back to the sender). */
export const POST = route("admin", async ({ req, actor, params }) => {
  const { reason } = await body(req, adminReverseSchema);
  return json({ reversalTransactionId: await adminReverseTransaction(actor, params.id, reason) }, { status: 201 });
});
