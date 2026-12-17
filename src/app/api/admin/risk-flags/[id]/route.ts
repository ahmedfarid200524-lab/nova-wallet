import { body, json, route } from "@/server/http";
import { adminFlagReviewSchema } from "@/server/schemas";
import { reviewRiskFlag } from "@/server/services/admin";

export const PATCH = route("admin", async ({ req, actor, user, params }) =>
  json(await reviewRiskFlag(actor, user, params.id, await body(req, adminFlagReviewSchema))),
);
