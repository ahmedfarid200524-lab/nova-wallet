import { body, idempotencyKey, json, route } from "@/server/http";
import { env } from "@/server/env";
import { transferSchema } from "@/server/schemas";
import { initiateTransfer } from "@/server/services/transfers";

/**
 * FR-08, step 1. Checks balance and limits, records a PENDING transfer and
 * sends an OTP. No money moves until POST /api/transfers/{id}/confirm.
 * Requires an `Idempotency-Key` header.
 */
export const POST = route("user", async ({ req, actor, user, wallet }) => {
  const key = idempotencyKey(req);
  const input = await body(req, transferSchema);
  const r = await initiateTransfer(actor, user, wallet, {
    to: input.to,
    amountMinor: input.amount,
    note: input.note,
    idempotencyKey: key,
  });
  const challenge = r.challenge
    ? { phoneHint: r.challenge.phoneHint, expiresAt: r.challenge.expiresAt, ...(env().otpDevEcho ? { devCode: r.challenge.code } : {}) }
    : null;
  return json(
    { replay: r.replay, transaction: r.transaction, recipient: "recipient" in r ? r.recipient : undefined, challenge },
    { status: r.replay ? 200 : 202 },
  );
});
