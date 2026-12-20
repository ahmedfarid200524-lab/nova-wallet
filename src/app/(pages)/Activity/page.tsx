"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Alert, Button } from "@/_components/ui";
import { api, messageOf, type Page, type Tx } from "@/lib/api";
import { useApi } from "@/lib/useApi";

/* NOVA "Activity" page. Tailwind CSS v3+.
   Searchable, filterable feed grouped by day.
   Phones: name + time + amount. md+: adds method and status columns. */

type Filter = "all" | "in" | "out";

const KIND_STYLE: Record<string, { tint: string; d: string }> = {
  add_money: { tint: "bg-emerald-100 text-emerald-700", d: "M12 5v14M5 12h14" },
  withdraw: { tint: "bg-rose-100 text-rose-700", d: "M5 12h14M13 6l6 6-6 6" },
  transfer: { tint: "bg-sky-100 text-sky-700", d: "M7 17 17 7M8 7h9v9" },
  reversal: { tint: "bg-slate-200 text-slate-700", d: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3" },
};

const dayLabel = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date();
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
};
const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

const Icon = ({ d, className = "h-5 w-5" }: { d: string; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`${className} shrink-0 fill-none stroke-current`}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const fmt = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const signed = (n: number) => `${n < 0 ? "-" : "+"}EGP ${fmt(Math.abs(n))}`;

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "in", label: "Money in" },
  { id: "out", label: "Money out" },
];

const Activity = () => {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [extra, setExtra] = useState<Tx[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreErr, setMoreErr] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const qs = new URLSearchParams({ limit: "30" });
  if (filter !== "all") qs.set("direction", filter);
  if (debounced) qs.set("q", debounced);
  const path = `/transactions?${qs}`;
  const feed = useApi<Page<Tx>>(path);

  const first = feed.data?.items ?? [];
  const next = cursor === undefined ? feed.data?.nextCursor ?? null : cursor;
  const visible = useMemo(() => (cursor === undefined ? first : [...first, ...extra]), [cursor, first, extra]);

  // A new filter/search/refresh starts the list again from the first page.
  const key = path;
  const [lastKey, setLastKey] = useState(key);
  if (lastKey !== key) {
    setLastKey(key);
    setExtra([]);
    setCursor(undefined);
  }

  const more = async () => {
    if (!next || moreBusy) return;
    setMoreBusy(true);
    setMoreErr("");
    try {
      const r = await api<Page<Tx>>(`${path}&cursor=${encodeURIComponent(next)}`);
      setExtra((e) => [...(cursor === undefined ? [] : e), ...r.items]);
      setCursor(r.nextCursor);
    } catch (e) {
      setMoreErr(messageOf(e));
    } finally {
      setMoreBusy(false);
    }
  };

  const groups = useMemo(() => {
    const map = new Map<string, Tx[]>();
    visible.forEach((t) => {
      const d = dayLabel(t.createdAt);
      map.set(d, [...(map.get(d) ?? []), t]);
    });
    return Array.from(map.entries());
  }, [visible]);

  const done = visible.filter((t) => t.status === "completed");
  const moneyIn = done.filter((t) => t.signedAmount > 0).reduce((s, t) => s + t.signedAmount, 0);
  const moneyOut = done.filter((t) => t.signedAmount < 0).reduce((s, t) => s + Math.abs(t.signedAmount), 0);

  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10 lg:pt-7">
      <div className="mx-auto max-w-[1000px]">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#575E80]">Review payments, transfers and wallet activity</p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">All activity</h1>
          </div>
          <Link
            href="/Statements"
            className="flex h-12 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-[#2A3FD6] shadow-sm hover:bg-[#F7F8FD]"
          >
            <Icon d="M12 4v11M7 11l5 5 5-5M5 20h14" className="h-[18px] w-[18px]" />
            Statements
          </Link>
        </header>

        {/* Search + filters */}
        <div className="mt-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <label className="flex h-[54px] min-w-0 items-center gap-2.5 rounded-2xl bg-white px-4 text-[#575E80] shadow-sm focus-within:ring-2 focus-within:ring-[#3D5AFE] md:w-96">
            <Icon d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search transactions"
              placeholder="Search by name, method or amount"
              className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-[#0B1030] outline-none placeholder:text-[#575E80]"
            />
          </label>
          <div role="group" aria-label="Filter by type" className="flex gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filters.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                aria-pressed={filter === f.id}
                className={`h-11 shrink-0 rounded-full border-[1.5px] px-[18px] text-sm font-bold transition-colors ${
                  filter === f.id
                    ? "border-[#0B1030] bg-[#0B1030] text-white"
                    : "border-[#E1E4F0] bg-white text-[#3C4268] hover:bg-[#F7F8FD]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Totals */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs font-extrabold tracking-wider text-emerald-700">MONEY IN</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums sm:text-2xl">EGP {fmt(moneyIn)}</p>
          </div>
          <div className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs font-extrabold tracking-wider text-rose-700">MONEY OUT</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums sm:text-2xl">EGP {fmt(moneyOut)}</p>
          </div>
        </div>

        {/* Feed */}
        <div className="mt-4 flex flex-col gap-4">
          {feed.error && !feed.data && <Alert>{feed.error.message}</Alert>}
          {feed.loading && !feed.data && <div className="h-40 animate-pulse rounded-3xl bg-white" aria-label="Loading activity" />}
          {feed.data && groups.length === 0 && (
            <div className="rounded-3xl bg-white p-8 text-center shadow-sm">
              <p className="font-extrabold">No transactions found</p>
              <p className="mt-1 text-sm font-medium text-[#575E80]">{query || filter !== "all" ? "Try a different search or filter." : "Your transfers, top-ups and withdrawals will appear here."}</p>
              <button
                onClick={() => {
                  setQuery("");
                  setFilter("all");
                }}
                className="mt-4 h-11 rounded-full bg-[#EEF1FF] px-5 text-sm font-bold text-[#2A3FD6]"
              >
                Clear filters
              </button>
            </div>
          )}

          {groups.map(([day, items]) => (
            <section key={day} className="rounded-3xl bg-white px-4 pb-1 pt-4 shadow-sm sm:px-6" aria-label={day}>
              <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#575E80]">{day}</h2>
              <ul>
                {items.map((t) => (
                  <li
                    key={t.id}
                  >
                  <Link
                    href={`/Activity/${t.id}`}
                    className="grid min-h-[68px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 border-b border-[#EEF0F8] last:border-b-0 md:grid-cols-[auto_minmax(0,2fr)_1fr_1fr_auto]"
                  >
                    <span className={`grid h-11 w-11 place-items-center rounded-2xl ${(KIND_STYLE[t.type] ?? KIND_STYLE.transfer).tint}`}>
                      <Icon d={(KIND_STYLE[t.type] ?? KIND_STYLE.transfer).d} />
                    </span>
                    <div className="min-w-0 py-3">
                      <p className="truncate font-bold">{t.name}</p>
                      <p className="truncate text-[13px] font-medium text-[#575E80]">
                        <span className="md:hidden">{t.method} · </span>
                        {timeLabel(t.createdAt)}
                      </p>
                    </div>
                    <span className="hidden text-sm font-semibold text-[#575E80] md:block">{t.method}</span>
                    <span className="hidden md:block">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          t.status === "completed" ? "bg-emerald-100 text-emerald-800" : t.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        <span className="capitalize">{t.status}</span>
                      </span>
                    </span>
                    <div className="text-right">
                      <p className={`whitespace-nowrap font-extrabold tabular-nums ${t.signedAmount > 0 ? "text-emerald-700" : ""}`}>
                        {signed(t.signedAmount)}
                      </p>
                      {t.status !== "completed" && (
                        <p className="text-xs font-bold capitalize text-amber-700 md:hidden">{t.status}</p>
                      )}
                    </div>
                  </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {next && (
            <div className="flex flex-col items-center gap-2">
              {moreErr && <Alert>{moreErr}</Alert>}
              <Button type="button" variant="secondary" loading={moreBusy} onClick={more}>
                Load more
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Activity;