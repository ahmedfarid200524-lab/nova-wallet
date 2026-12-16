import { body, json, route } from "@/server/http";
import { changePasswordSchema } from "@/server/schemas";
import { changePassword } from "@/server/services/auth";

/** FR-13. Requires the current password; signs out every other device. */
export const POST = route("user", async ({ req, actor, user, session }) => {
  const input = await body(req, changePasswordSchema);
  await changePassword(actor, user, session.sessionId, input);
  return json({ ok: true });
});
