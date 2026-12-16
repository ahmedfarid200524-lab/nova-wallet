import { env } from "@/server/env";
import { json, route } from "@/server/http";
import { resendTransferOtp } from "@/server/services/transfers";

export const POST = route("user", async ({ user, params }) => {
  const c = await resendTransferOtp(user, params.id);
  return json({ phoneHint: c.phoneHint, expiresAt: c.expiresAt, ...(env().otpDevEcho ? { devCode: c.code } : {}) });
});
