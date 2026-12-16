import { json, route } from "@/server/http";
import { getUserDetail } from "@/server/services/admin";

export const GET = route("admin", ({ params }) => json(getUserDetail(params.id)));
