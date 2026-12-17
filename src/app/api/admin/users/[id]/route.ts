import { json, route } from "@/server/http";
import { getUserDetail } from "@/server/services/admin";

export const GET = route("admin", async ({ params }) => json(await getUserDetail(params.id)));
