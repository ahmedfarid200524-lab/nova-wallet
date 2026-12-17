import { z } from "zod";
import { json, query, route } from "@/server/http";
import { pageQuery } from "@/server/lib/pagination";
import { listUsers } from "@/server/services/admin";

const q = pageQuery.extend({
  q: z.string().trim().max(60).optional(),
  status: z.enum(["active", "suspended"]).optional(),
});

/** FR-18: find accounts by name, email, phone or wallet id. */
export const GET = route("admin", async ({ req }) => json(await listUsers(query(req, q))));
