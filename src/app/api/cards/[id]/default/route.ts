import { json, route } from "@/server/http";
import { setDefaultCard } from "@/server/services/cards";

export const POST = route("user", ({ actor, user, params }) =>
  json({ cards: setDefaultCard(actor, user.id, params.id) }),
);
