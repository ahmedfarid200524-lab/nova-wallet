import { NextResponse, type NextRequest } from "next/server";
import { z, ZodError, type ZodType } from "zod";
import { env } from "./env";
import { ApiError, E } from "./lib/errors";
import { resolveSession, SESSION_COOKIE } from "./services/sessions";
import type { Actor, Role, SessionUser, UserRow, WalletRow } from "./services/types";
import { getWalletByUser } from "./services/users";

/**
 * Thin wrapper every route handler goes through. It gives each endpoint:
 *  - a uniform JSON envelope: { data } or { error: { code, message, details? } }
 *  - safe errors (NFR-15): internal failures never leak details to the client
 *  - session auth + role checks, and CSRF protection for cookie auth
 *  - no-store caching so financial data is never cached
 */

export type Ctx = {
  req: NextRequest;
  actor: Actor;
  /** Present when `auth` is "user" or "admin". */
  session: SessionUser;
  user: UserRow;
  wallet: WalletRow;
  params: Record<string, string>;
};

type PublicCtx = Pick<Ctx, "req" | "actor" | "params">;

export const clientIp = (req: NextRequest): string | null => {
  const xf = req.headers.get("x-forwarded-for");
  return (xf?.split(",")[0].trim() || req.headers.get("x-real-ip")) ?? null;
};

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF: browsers always send Origin on cross-site POST/PUT/PATCH/DELETE. A
 * state-changing request whose Origin isn't this app (or an allowed origin)
 * is rejected. Combined with SameSite=Lax cookies this blocks cross-site forgery.
 */
function assertSameOrigin(req: NextRequest) {
  if (SAFE.has(req.method)) return;
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser client (curl, mobile app): no ambient cookies to abuse
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let o: URL;
  try {
    o = new URL(origin);
  } catch {
    throw E.forbidden("Request origin not allowed.");
  }
  if (o.host === host || env().allowedOrigins.includes(origin)) return;
  throw E.forbidden("Request origin not allowed.");
}

export function json<T>(data: T, init?: { status?: number; headers?: HeadersInit }) {
  return NextResponse.json({ data }, {
    status: init?.status ?? 200,
    headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function errorResponse(e: unknown) {
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of e.issues) {
      const key = issue.path.join(".") || "_";
      fields[key] ??= issue.message;
    }
    e = E.validation(fields);
  }
  if (e instanceof ApiError) {
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    const retry = (e.details as { retryAfterSec?: number } | undefined)?.retryAfterSec;
    if (e.status === 429 && retry) headers["Retry-After"] = String(retry);
    return NextResponse.json(
      { error: { code: e.code, message: e.message, ...(e.details !== undefined ? { details: e.details } : {}) } },
      { status: e.status, headers },
    );
  }
  console.error("Unhandled API error:", e);
  return NextResponse.json(
    { error: { code: "internal_error", message: "Something went wrong on our side. Please try again." } },
    { status: 500, headers: { "Cache-Control": "no-store" } },
  );
}

type RouteContext = { params: Promise<Record<string, string | string[]>> };
type Auth = "none" | "user" | "admin";

async function baseActor(req: NextRequest, session?: SessionUser): Promise<Actor> {
  return { userId: session?.user.id ?? null, role: (session?.user.role as Role) ?? null, ip: clientIp(req) };
}

/** Public endpoint (register, login, ...). */
export function publicRoute(handler: (ctx: PublicCtx) => Promise<Response> | Response) {
  return async (req: NextRequest, rc: RouteContext) => {
    try {
      assertSameOrigin(req);
      const params = Object.fromEntries(Object.entries((await rc?.params) ?? {}).map(([k, v]) => [k, String(v)]));
      return await handler({ req, actor: await baseActor(req), params });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Signed-in endpoint. `admin` additionally requires the admin role. */
export function route(auth: Exclude<Auth, "none">, handler: (ctx: Ctx) => Promise<Response> | Response) {
  return async (req: NextRequest, rc: RouteContext) => {
    try {
      assertSameOrigin(req);
      const session = await resolveSession(req.cookies.get(SESSION_COOKIE)?.value);
      if (!session) throw E.unauthorized();
      if (auth === "admin" && session.user.role !== "admin") throw E.forbidden();
      const wallet = await getWalletByUser(session.user.id);
      if (!wallet && session.user.role === "customer") throw E.notFound("Wallet not found.");
      const params = Object.fromEntries(Object.entries((await rc?.params) ?? {}).map(([k, v]) => [k, String(v)]));
      return await handler({
        req,
        actor: await baseActor(req, session),
        session,
        user: session.user,
        wallet: wallet as WalletRow,
        params,
      });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/* ------------------------------ input helpers ------------------------------ */

const MAX_BODY = 32 * 1024;

export async function body<T extends ZodType>(req: NextRequest, schema: T): Promise<z.output<T>> {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new ApiError(413, "payload_too_large", "Request body is too large.");
  let raw: unknown;
  try {
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw E.badRequest("Request body must be valid JSON.");
  }
  return schema.parse(raw);
}

export function query<T extends ZodType>(req: NextRequest, schema: T): z.output<T> {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}

/** Required on every money-moving request (NFR-03). */
export function idempotencyKey(req: NextRequest): string {
  const k = req.headers.get("idempotency-key")?.trim();
  if (!k || k.length < 8 || k.length > 100 || !/^[A-Za-z0-9._:-]+$/.test(k)) {
    throw E.badRequest("Send an Idempotency-Key header (8-100 letters, digits, - _ . :), reused only when retrying the same request.");
  }
  return k;
}

/* -------------------------------- cookies --------------------------------- */

export function withSessionCookie(res: NextResponse, token: string, maxAgeSec: number) {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env().isProd,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSec,
  });
  return res;
}

export function clearSessionCookie(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, secure: env().isProd, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
