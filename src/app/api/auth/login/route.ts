import { body, json, publicRoute, withSessionCookie } from "@/server/http";
import { env } from "@/server/env";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { loginSchema } from "@/server/schemas";
import { login } from "@/server/services/auth";
import { getWalletByUser, profileView } from "@/server/services/users";

/**
 * FR-02. Checks credentials. With two-factor on (the default) it returns an
 * OTP challenge to complete at /api/auth/login/verify; otherwise it signs in.
 */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`login-ip:${actor.ip ?? "?"}`, 30, 10 * T.MIN);
  const input = await body(req, loginSchema);
  const r = await login(actor, req.headers.get("user-agent"), input);

  if (r.kind === "otp") {
    return json({
      twoFactorRequired: true,
      challengeId: r.challengeId,
      phoneHint: r.phoneHint,
      expiresAt: r.expiresAt,
      ...(env().otpDevEcho ? { devCode: r.code } : {}),
    });
  }
  return withSessionCookie(
    json({ twoFactorRequired: false, user: profileView(r.user, await getWalletByUser(r.user.id)) }),
    r.token,
    r.maxAgeSec,
  );
});
