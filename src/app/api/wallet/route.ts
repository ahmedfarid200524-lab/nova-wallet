import { json, route } from "@/server/http";
import { getWalletView } from "@/server/services/wallet";

/** FR-05 + FR-14: balance and current limit usage. */
export const GET = route("user", async ({ user }) => json(await getWalletView(user)));
