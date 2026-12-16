import { body, json, publicRoute } from "@/server/http";
import { env } from "@/server/env";
import { register } from "@/server/services/auth";
import { registerSchema } from "@/server/schemas";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";

/** FR-01. Step 1 of sign-up: validates details, sends an OTP to the phone. */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`register-ip:${actor.ip ?? "?"}`, 10, T.HOUR);
  const input = await body(req, registerSchema);
  const r = await register(actor, input);
  return json(
    {
      challengeId: r.challengeId,
      phoneHint: r.phoneHint,
      expiresAt: r.expiresAt,
      ...(env().otpDevEcho ? { devCode: r.code } : {}),
    },
    { status: 202 },
  );
});
