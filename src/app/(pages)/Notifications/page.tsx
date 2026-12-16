"use client";

import { useRouter } from "next/navigation";
import React, { useState } from "react";
import { Alert, Button, Card, EmptyState, LoadError, LoadingCards, PageShell } from "@/_components/ui";
import { api, messageOf, type NotificationView, type Page } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useApi } from "@/lib/useApi";

type Result = Page<NotificationView> & { unreadCount: number };

const ICON: Record<string, { icon: string; tint: string }> = {
  money_received: { icon: "fa-arrow-down", tint: "bg-emerald-100 text-emerald-700" },
  money_sent: { icon: "fa-arrow-up", tint: "bg-indigo-100 text-indigo-700" },
  money_added: { icon: "fa-plus", tint: "bg-emerald-100 text-emerald-700" },
  money_withdrawn: { icon: "fa-building-columns", tint: "bg-sky-100 text-sky-700" },
  withdrawal_failed: { icon: "fa-triangle-exclamation", tint: "bg-red-100 text-red-700" },
  transfer_reversed: { icon: "fa-rotate-left", tint: "bg-amber-100 text-amber-800" },
  security: { icon: "fa-shield-halved", tint: "bg-purple-100 text-purple-700" },
  identity: { icon: "fa-id-card", tint: "bg-orange-100 text-orange-700" },
  complaint_update: { icon: "fa-headset", tint: "bg-sky-100 text-sky-700" },
  account: { icon: "fa-user", tint: "bg-slate-200 text-slate-700" },
};

const Notifications = () => {
  const router = useRouter();
  const { data, loading, error, reload, setData } = useApi<Result>("/notifications?limit=30");
  const [more, setMore] = useState(false);
  const [err, setErr] = useState("");

  const markAll = async () => {
    setErr("");
    try {
      await api("/notifications/read", { body: { ids: "all" } });
      setData((d) => d && { ...d, unreadCount: 0, items: d.items.map((n) => ({ ...n, read: true })) });
    } catch (e) {
      setErr(messageOf(e));
    }
  };

  const open = async (n: NotificationView) => {
    if (!n.read) {
      void api("/notifications/read", { body: { ids: [n.id] } }).catch(() => {});
      setData((d) => d && { ...d, unreadCount: Math.max(0, d.unreadCount - 1), items: d.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)) });
    }
    if (n.data?.transactionId) router.push(`/Activity/${n.data.transactionId}`);
  };

  const loadMore = async () => {
    if (!data?.nextCursor) return;
    setMore(true);
    try {
      const next = await api<Result>(`/notifications?limit=30&cursor=${encodeURIComponent(data.nextCursor)}`);
      setData({ ...next, items: [...data.items, ...next.items] });
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setMore(false);
    }
  };

  return (
    <PageShell
      title="Notifications"
      subtitle={data ? (data.unreadCount > 0 ? `${data.unreadCount} unread` : "You're all caught up") : undefined}
      actions={data && data.unreadCount > 0 ? <Button variant="secondary" onClick={markAll}>Mark all as read</Button> : undefined}
    >
      {loading ? (
        <LoadingCards rows={4} />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : data && data.items.length === 0 ? (
        <Card><EmptyState icon="fa-bell" title="No notifications yet">You&apos;ll see money received, sent, added and withdrawn here.</EmptyState></Card>
      ) : (
        <div className="flex flex-col gap-3">
          {err && <Alert>{err}</Alert>}
          <ul className="flex flex-col gap-2">
            {data!.items.map((n) => {
              const s = ICON[n.type] ?? ICON.account;
              return (
                <li key={n.id}>
                  <button
                    onClick={() => open(n)}
                    className={`flex w-full items-start gap-3 rounded-3xl p-4 text-left shadow-sm transition hover:shadow ${n.read ? "bg-white" : "bg-white ring-2 ring-indigo-200"}`}
                  >
                    <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${s.tint}`}>
                      <i className={`fa-solid ${s.icon}`} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="font-bold">{n.title}</span>
                        {!n.read && <span className="h-2 w-2 rounded-full bg-red-500" aria-label="Unread" />}
                      </span>
                      <span className="block text-sm text-slate-600">{n.message}</span>
                      <span className="mt-1 block text-xs text-slate-400">{dateTime(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {data!.nextCursor && (
            <Button variant="secondary" onClick={loadMore} loading={more} className="self-center">Load older</Button>
          )}
        </div>
      )}
    </PageShell>
  );
};

export default Notifications;
