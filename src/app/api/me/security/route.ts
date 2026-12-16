import { body, json, route } from "@/server/http";
import { securityPatchSchema } from "@/server/schemas";
import { securityView, updateSecurity } from "@/server/services/users";

/** Security page: password age, 2FA, biometric and alert toggles, verification state. */
export const GET = route("user", ({ user }) => json(securityView(user)));

export const PATCH = route("user", async ({ req, actor, user }) => {
  const patch = await body(req, securityPatchSchema);
  return json(securityView(await updateSecurity(actor, user, patch)));
});
