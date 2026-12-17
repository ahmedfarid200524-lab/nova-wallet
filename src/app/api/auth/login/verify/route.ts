import { body, json, publicRoute, withSessionCookie } from "@/server/http";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { otpVerifySchema } from "@/server/schemas";
import { verifyLogin } from "@/server/services/auth";
import { getWalletByUser, profileView } from "@/server/services/users";

/** Second step of login: verify the OTP, then create the session cookie. */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`login-verify:${actor.ip ?? "?"}`, 30, 10 * T.MIN);
  const input = await body(req, otpVerifySchema);
  const r = await verifyLogin(actor, req.headers.get("user-agent"), input);
  if (r.kind !== "session") throw new Error("unexpected login state");
  return withSessionCookie(json({ user: profileView(r.user, await getWalletByUser(r.user.id)) }), r.token, r.maxAgeSec);
});
