"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, ApiClientError, type Me } from "@/lib/api";

const PUBLIC = ["/login", "/register", "/forgot-password", "/terms", "/privacy"];

/**
 * Makes sure the session behind the cookie is still valid. An expired or
 * revoked session goes back to /login instead of showing the app.
 */
export default function AuthGate() {
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (PUBLIC.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return;
    let alive = true;
    api<Me>("/me").catch((e) => {
      if (alive && e instanceof ApiClientError && e.status === 401) {
        router.replace(pathname === "/" ? "/login" : `/login?next=${encodeURIComponent(pathname)}`);
      }
    });
    return () => {
      alive = false;
    };
  }, [pathname, router]);

  return null;
}
