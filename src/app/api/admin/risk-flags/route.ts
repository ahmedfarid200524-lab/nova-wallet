import { z } from "zod";
import { json, query, route } from "@/server/http";
import { pageQuery } from "@/server/lib/pagination";
import { listRiskFlags } from "@/server/services/admin";

const q = pageQuery.extend({ status: z.enum(["open", "dismissed", "confirmed"]).optional() });

/** FR-18: suspicious-activity queue (high-value and rapid-fire transfers). */
export const GET = route("admin", async ({ req }) => json(await listRiskFlags(query(req, q))));
