import { z } from "zod";
import { json, query, route } from "@/server/http";
import { pageQuery } from "@/server/lib/pagination";
import { listAudit } from "@/server/services/audit";

const q = pageQuery.extend({
  actorUserId: z.string().max(80).optional(),
  action: z.string().max(80).optional(),
  entityType: z.string().max(40).optional(),
  entityId: z.string().max(80).optional(),
});

/** NFR-12: the audit trail of financial and administrative actions. */
export const GET = route("admin", async ({ req }) => json(await listAudit(query(req, q))));
