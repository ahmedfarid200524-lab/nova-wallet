import { json, query, route } from "@/server/http";
import { historyQuerySchema } from "@/server/schemas";
import { listTransactions } from "@/server/services/transactions";

/** FR-09. History with filters (Activity page: All / Money in / Money out + search). Keyset-paginated. */
export const GET = route("user", async ({ req, wallet }) => json(await listTransactions(wallet.id, query(req, historyQuerySchema))));
