"use client";

import { usePathname, useRouter } from "next/navigation";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Button, LoadingCards } from "@/_components/ui";
import { api, ApiClientError, type Page } from "@/lib/api";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "customer" | "admin";
  status: "active" | "suspended";
  verificationLevel: string;
  identityStatus: string;
  nationalIdLast4: string | null;
  suspendedReason: string | null;
  wallet: { id: string; balance: number } | null;
  createdAt: string;
};

export type AdminTx = {
  id: string;
  type: string;
  status: string;
  amount: number;
  sender: { userId: string | null; name: string | null; walletId: string } | null;
  recipient: { userId: string | null; name: string | null; walletId: string } | null;
  method: string;
  counterpartyName: string | null;
  note: string | null;
  failureReason: string | null;
  createdAt: string;
};

export const SELECT = "w-full rounded-xl border-2 border-gray-300 bg-gray-200 p-2.5 text-sm outline-none focus:border-purple-600";

/** Cursor-paginated admin list. `path` carries the filters; it reloads from page 1 when it changes. */
export function usePaged<T>(path: string) {
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const seq = useRef(0);

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiClientError && e.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else setError(e instanceof ApiClientError ? e.message : "Something went wrong. Please try again.");
  }, [router, pathname]);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setLoading(true);
    setError("");
    try {
      const sep = path.includes("?") ? "&" : "?";
      const page = await api<Page<T>>(`${path}${sep}limit=25`);
      if (mine !== seq.current) return;
      setItems(page.items);
      setCursor(page.nextCursor);
    } catch (e) {
      if (mine === seq.current) fail(e);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, [path, fail]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor) return;
    setMore(true);
    try {
      const sep = path.includes("?") ? "&" : "?";
      const page = await api<Page<T>>(`${path}${sep}limit=25&cursor=${encodeURIComponent(cursor)}`);
      setItems((p) => [...p, ...page.items]);
      setCursor(page.nextCursor);
    } catch (e) {
      fail(e);
    } finally {
      setMore(false);
    }
  };

  return { items, loading, error, hasMore: !!cursor, more, loadMore, reload: load };
}

type ListState = { loading: boolean; error: string; items: unknown[]; hasMore: boolean; more: boolean; loadMore: () => void };

export function ListFooter({ list }: { list: ListState }) {
  if (list.loading) return <LoadingCards rows={3} />;
  return (
    <>
      {list.error && <Alert>{list.error}</Alert>}
      {!list.error && list.items.length === 0 && <p className="py-8 text-center text-sm text-slate-500">Nothing here.</p>}
      {list.hasMore && (
        <div className="mt-3 text-center">
          <Button variant="secondary" onClick={list.loadMore} loading={list.more}>Load more</Button>
        </div>
      )}
    </>
  );
}

export const Th = ({ children }: { children?: React.ReactNode }) => (
  <th scope="col" className="whitespace-nowrap px-3 py-2 text-left text-xs font-bold uppercase tracking-wide text-slate-500">{children}</th>
);
export const Td = ({ children, className = "" }: { children?: React.ReactNode; className?: string }) => (
  <td className={`px-3 py-3 align-top text-sm ${className}`}>{children}</td>
);
export const TableWrap = ({ children }: { children: React.ReactNode }) => (
  <div className="overflow-x-auto rounded-2xl ring-1 ring-gray-100"><table className="w-full min-w-[640px] divide-y divide-gray-100">{children}</table></div>
);
