import { json, route } from "@/server/http";
import { removeCard } from "@/server/services/cards";

export const DELETE = route("user", ({ actor, user, params }) => {
  removeCard(actor, user.id, params.id);
  return json({ ok: true });
});
