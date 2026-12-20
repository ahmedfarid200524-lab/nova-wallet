import { body, json, route } from "@/server/http";
import { adminRoleSchema } from "@/server/schemas";
import { setUserRole } from "@/server/services/admin";

/** Make an account an administrator, or return it to a normal customer account. Admin only. */
export const POST = route("admin", async ({ req, actor, user, params }) =>
  json(await setUserRole(actor, user, params.id, await body(req, adminRoleSchema))),
);
