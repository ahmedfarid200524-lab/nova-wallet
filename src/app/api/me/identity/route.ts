import { body, json, route } from "@/server/http";
import { hit } from "@/server/lib/rate-limit";
import { T } from "@/server/lib/time";
import { identitySchema } from "@/server/schemas";
import { submitIdentity } from "@/server/services/identity";
import { profileView } from "@/server/services/users";

/** FR-03. Retry (no body) or resubmit identity verification with a corrected ID. */
export const POST = route("user", async ({ req, actor, user, wallet }) => {
  hit(`identity:${user.id}`, 5, T.HOUR);
  const { nationalId } = await body(req, identitySchema);
  const updated = await submitIdentity(actor, user.id, nationalId);
  return json(profileView(updated, wallet));
});
