"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiClientError } from "./api";

/**
 * Loads `path` on mount. A 401 sends the visitor to /login and brings them
 * back afterwards. Call `reload()` after a change.
 */
export function useApi<T>(path: string | null) {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiClientError | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    if (path === null) return;
    setLoading(true);
    try {
      const d = await api<T>(path);
      if (!alive.current) return;
      setData(d);
      setError(null);
    } catch (e) {
      if (!alive.current || (e as Error).name === "AbortError") return;
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      setError(e as ApiClientError);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [path, router, pathname]);

  useEffect(() => {
    alive.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);

  return { data, error, loading, reload: load, setData };
}
