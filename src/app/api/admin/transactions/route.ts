import { z } from "zod";
import { json, query, route } from "@/server/http";
import { pageQuery } from "@/server/lib/pagination";
import { toMinor } from "@/server/lib/money";
import { listAllTransactions } from "@/server/services/admin";

const q = pageQuery.extend({
  status: z.enum(["pending", "completed", "failed", "reversed"]).optional(),
  type: z.enum(["add_money", "withdraw", "transfer", "reversal"]).optional(),
  userId: z.string().max(80).optional(),
  minAmount: z.string().regex(/^\d{1,9}(\.\d{1,2})?$/).optional(),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
});

/** FR-18: monitor every transaction on the platform. */
export const GET = route("admin", async ({ req }) => {
  const { minAmount, ...f } = query(req, q);
  return json(await listAllTransactions({ ...f, minAmountMinor: minAmount ? toMinor(minAmount) : undefined }));
});
