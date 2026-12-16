import { body, json, publicRoute } from "@/server/http";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { resetPasswordSchema } from "@/server/schemas";
import { resetPassword } from "@/server/services/auth";

/** Step 2: verify the code and set a new password. Signs the user out everywhere. */
export const POST = publicRoute(async ({ req, actor }) => {
  hit(`reset-ip:${actor.ip ?? "?"}`, 20, T.HOUR);
  await resetPassword(actor, await body(req, resetPasswordSchema));
  return json({ ok: true });
});
