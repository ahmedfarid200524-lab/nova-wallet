import { json, route } from "@/server/http";
import { getTransactionForUser } from "@/server/services/transactions";

/** FR-10. */
export const GET = route("user", ({ wallet, params }) => json(getTransactionForUser(wallet.id, params.id)));
