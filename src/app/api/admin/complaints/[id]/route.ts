import { body, json, route } from "@/server/http";
import { adminComplaintReviewSchema } from "@/server/schemas";
import { reviewComplaint } from "@/server/services/complaints";

/** Move a request to in_review, or resolve/reject it (optionally issuing the refund). */
export const PATCH = route("admin", async ({ req, actor, user, params }) =>
  json(await reviewComplaint(actor, user, params.id, await body(req, adminComplaintReviewSchema))),
);
