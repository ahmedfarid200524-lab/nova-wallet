import { body, json, route } from "@/server/http";
import { adminIdentitySchema } from "@/server/schemas";
import { setIdentity } from "@/server/services/admin";

/** Manual identity decision (e.g. after reviewing documents the provider rejected). */
export const POST = route("admin", async ({ req, actor, params }) => {
  const { approved, note } = await body(req, adminIdentitySchema);
  return json(await setIdentity(actor, params.id, approved, note));
});
