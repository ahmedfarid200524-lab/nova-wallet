import { json, route } from "@/server/http";
import { dashboardStats } from "@/server/services/admin";

export const GET = route("admin", async () => json(await dashboardStats()));
