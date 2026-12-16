import { body, json, query, route } from "@/server/http";
import { hit } from "@/server/lib/rate-limit";
import { pageQuery } from "@/server/lib/pagination";
import { T } from "@/server/lib/time";
import { complaintSchema } from "@/server/schemas";
import { listComplaints, submitComplaint } from "@/server/services/complaints";

export const GET = route("user", ({ req, user }) => {
  const f = query(req, pageQuery);
  return json(listComplaints({ userId: user.id, ...f }));
});

/** FR-16 (complaint) and FR-15 (refund_request about one of your transfers). */
export const POST = route("user", async ({ req, actor, user, wallet }) => {
  hit(`complaint:${user.id}`, 10, T.HOUR);
  const input = await body(req, complaintSchema);
  return json(submitComplaint(actor, user, wallet, input), { status: 201 });
});
