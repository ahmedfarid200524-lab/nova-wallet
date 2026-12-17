import { json, route } from "@/server/http";
import { listStatements } from "@/server/services/statements";

/** Statements page: month cards with money in / out totals, newest first. */
export const GET = route("user", async ({ user, wallet }) =>
  json({ statements: await listStatements(wallet.id, user.created_at) }),
);
