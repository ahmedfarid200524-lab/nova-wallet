import { body, json, route } from "@/server/http";
import { adminStatusSchema } from "@/server/schemas";
import { setUserStatus } from "@/server/services/admin";

/** Suspend (reason required, all sessions revoked) or reactivate an account. */
export const POST = route("admin", async ({ req, actor, user, params }) =>
  json(await setUserStatus(actor, user, params.id, await body(req, adminStatusSchema))),
);
