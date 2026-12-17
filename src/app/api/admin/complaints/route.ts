import { z } from "zod";
import { json, query, route } from "@/server/http";
import { pageQuery } from "@/server/lib/pagination";
import { listComplaints } from "@/server/services/complaints";

const q = pageQuery.extend({
  status: z.enum(["open", "in_review", "resolved", "rejected"]).optional(),
  kind: z.enum(["complaint", "refund_request"]).optional(),
});

export const GET = route("admin", async ({ req }) => json(await listComplaints(query(req, q))));
