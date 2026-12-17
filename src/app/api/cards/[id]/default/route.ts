import { json, route } from "@/server/http";
import { setDefaultCard } from "@/server/services/cards";

export const POST = route("user", async ({ actor, user, params }) =>
  json({ cards: await setDefaultCard(actor, user.id, params.id) }),
);
