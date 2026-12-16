import { z } from "zod";
import { json, query, route } from "@/server/http";
import { pageQuery } from "@/server/lib/pagination";
import { listNotifications } from "@/server/services/notifications";

const q = pageQuery.extend({ unread: z.enum(["true", "false"]).optional() });

/** FR-11. */
export const GET = route("user", ({ req, user }) => {
  const f = query(req, q);
  return json(listNotifications(user.id, { limit: f.limit, cursor: f.cursor, unreadOnly: f.unread === "true" }));
});
