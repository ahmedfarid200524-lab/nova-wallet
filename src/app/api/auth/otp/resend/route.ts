import { body, json, publicRoute } from "@/server/http";
import { env } from "@/server/env";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { challengeSchema } from "@/server/schemas";
import { resendChallenge } from "@/server/services/auth";

/** Re-send a sign-up or login code. Returns a NEW challengeId to use from now on. */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`otp-resend:${actor.ip ?? "?"}`, 15, 10 * T.MIN);
  const { challengeId } = await body(req, challengeSchema);
  const r = await resendChallenge(challengeId);
  return json({
    challengeId: r.challengeId,
    phoneHint: r.phoneHint,
    expiresAt: r.expiresAt,
    ...(env().otpDevEcho ? { devCode: r.code } : {}),
  });
});
