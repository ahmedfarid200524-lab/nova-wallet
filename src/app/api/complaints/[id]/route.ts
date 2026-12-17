import { json, route } from "@/server/http";
import { getComplaintForUser } from "@/server/services/complaints";

export const GET = route("user", async ({ user, params }) => json(await getComplaintForUser(user.id, params.id)));
