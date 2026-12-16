import { body, json, publicRoute } from "@/server/http";
import { env } from "@/server/env";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { forgotPasswordSchema } from "@/server/schemas";
import { forgotPassword } from "@/server/services/auth";

/**
 * Step 1 of password reset. Same response whether or not the account exists:
 * "if it exists, a code was sent". `devCode` is only echoed in development.
 */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`forgot-ip:${actor.ip ?? "?"}`, 15, T.HOUR);
  const { identifier } = await body(req, forgotPasswordSchema);
  const r = await forgotPassword(identifier);
  return json({
    challengeId: r.challengeId,
    expiresAt: r.expiresAt,
    ...(env().otpDevEcho && r.code ? { devCode: r.code } : {}),
  });
});
