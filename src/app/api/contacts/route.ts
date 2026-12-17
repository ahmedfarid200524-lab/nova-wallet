import { json, route } from "@/server/http";
import { recentContacts } from "@/server/services/transactions";

/** "Recent" people on the Send page: those you have successfully paid before. */
export const GET = route("user", async ({ wallet }) => json({ contacts: await recentContacts(wallet.id) }));
