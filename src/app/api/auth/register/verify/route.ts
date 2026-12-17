import { body, json, publicRoute, withSessionCookie } from "@/server/http";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { otpVerifySchema } from "@/server/schemas";
import { verifyRegistration } from "@/server/services/auth";
import { createSession } from "@/server/services/sessions";
import { profileView } from "@/server/services/users";
import { db } from "@/server/db";
import { audit } from "@/server/services/audit";

/** FR-01/FR-04. Step 2: verify the OTP, create the account + wallet, and sign the user in. */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`register-verify:${actor.ip ?? "?"}`, 20, 10 * T.MIN);
  const input = await body(req, otpVerifySchema);
  const { user, wallet } = await verifyRegistration(actor, input);

  const s = await createSession(user.id, actor.ip, req.headers.get("user-agent"));
  await audit(db(), { ...actor, userId: user.id, role: user.role }, "auth.login", { type: "user", id: user.id }, { via: "signup" });
  return withSessionCookie(json({ user: profileView(user, wallet) }, { status: 201 }), s.token, s.maxAgeSec);
});
