import { NextResponse } from "next/server";
import { clearSessionCookie, errorResponse } from "@/server/http";
import { logout } from "@/server/services/auth";
import { resolveSession, SESSION_COOKIE } from "@/server/services/sessions";
import { clientIp } from "@/server/http";
import type { NextRequest } from "next/server";

/** FR-17. Always succeeds from the client's point of view and clears the cookie. */
export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    const s = await resolveSession(token);
    await logout({ userId: s?.user.id ?? null, role: s?.user.role ?? null, ip: clientIp(req) }, token);
    return clearSessionCookie(
      NextResponse.json({ data: { ok: true } }, { headers: { "Cache-Control": "no-store" } }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
