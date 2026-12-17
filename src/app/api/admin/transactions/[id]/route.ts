import { json, route } from "@/server/http";
import { getTransactionDetail } from "@/server/services/admin";

/** Investigate one transaction: parties, ledger entries, risk flags and related complaints. */
export const GET = route("admin", async ({ params }) => json(await getTransactionDetail(params.id)));
