import { json, route } from "@/server/http";
import { recentContacts } from "@/server/services/transactions";

/** "Recent" people on the Send page: those you have successfully paid before. */
export const GET = route("user", ({ wallet }) => json({ contacts: recentContacts(wallet.id) }));
