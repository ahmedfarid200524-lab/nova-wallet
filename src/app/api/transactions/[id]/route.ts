import { json, route } from "@/server/http";
import { getTransactionForUser } from "@/server/services/transactions";

/** FR-10. */
export const GET = route("user", async ({ wallet, params }) => json(await getTransactionForUser(wallet.id, params.id)));
