import { NextResponse, type NextRequest } from "next/server";

/**
 * Sign-in gate. Without a session cookie, every page except the public ones
 * (login, register, password reset, legal pages) redirects to /login, so the
 * first page a visitor sees is the login. This only checks that a cookie is
 * present; the API still validates the session on every request, and
 * <AuthGate /> sends people with an expired session back to /login.
 */
const PUBLIC = ["/login", "/register", "/forgot-password", "/terms", "/privacy"];

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return NextResponse.next();
  if (req.cookies.get("nova_session")?.value) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = pathname + search;
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Skip the API (it answers 401 itself), Next internals and static files.
  matcher: ["/((?!api/|_next/|favicon\\.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
