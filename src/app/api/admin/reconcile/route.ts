import { json, route } from "@/server/http";
import { reconcile } from "@/server/services/admin";

/** NFR-07: verifies every wallet balance equals the sum of its ledger entries. */
export const GET = route("admin", async () => json(await reconcile()));
