import { body, json, route } from "@/server/http";
import { transferConfirmSchema } from "@/server/schemas";
import { confirmTransfer } from "@/server/services/transfers";

/** FR-08, step 2. Verifies the OTP and moves the money atomically. Safe to retry. */
export const POST = route("user", async ({ req, actor, user, wallet, params }) => {
  const { code } = await body(req, transferConfirmSchema);
  return json(await confirmTransfer(actor, user, wallet, { transactionId: params.id, code }));
});
