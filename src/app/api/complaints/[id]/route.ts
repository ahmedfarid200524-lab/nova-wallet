import { json, route } from "@/server/http";
import { getComplaintForUser } from "@/server/services/complaints";

export const GET = route("user", ({ user, params }) => json(getComplaintForUser(user.id, params.id)));
