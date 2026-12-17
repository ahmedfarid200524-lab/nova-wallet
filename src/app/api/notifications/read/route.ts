import { body, json, route } from "@/server/http";
import { markReadSchema } from "@/server/schemas";
import { markRead } from "@/server/services/notifications";

export const POST = route("user", async ({ req, user }) => {
  const { ids } = await body(req, markReadSchema);
  return json(await markRead(user.id, ids));
});
