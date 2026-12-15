"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";

/* NOVA "Activity" page. Tailwind CSS v3+.
   Searchable, filterable feed grouped by day.
   Phones: name + time + amount. md+: adds method and status columns. */

type Filter = "all" | "in" | "out";
type Kind = "coffee" | "salary" | "ride" | "bag" | "metro" | "food" | "transfer";

type Tx = {
  id: number;
  day: string;
  name: string;
  method: string;
  time: string;
  amount: number;
  kind: Kind;
  status: "Completed" | "Pending";
};

const transactions: Tx[] = [
  { id: 1, day: "Today", name: "Coffee House", method: "Card", time: "10:24 AM", amount: -95, kind: "coffee", status: "Completed" },
  { id: 2, day: "Today", name: "Salary", method: "Bank transfer", time: "08:00 AM", amount: 18000, kind: "salary", status: "Completed" },
  { id: 3, day: "Today", name: "Ride app", method: "Wallet", time: "07:42 AM", amount: -62, kind: "ride", status: "Completed" },
  { id: 4, day: "Today", name: "Online Store", method: "Card", time: "07:10 AM", amount: -740, kind: "bag", status: "Pending" },
  { id: 5, day: "Yesterday", name: "Metro", method: "Wallet", time: "06:50 PM", amount: -18, kind: "metro", status: "Completed" },
  { id: 6, day: "Yesterday", name: "Sara Ali", method: "NOVA transfer", time: "02:15 PM", amount: 450, kind: "transfer", status: "Completed" },
  { id: 7, day: "Yesterday", name: "Burger Spot", method: "Card", time: "01:05 PM", amount: -210, kind: "food", status: "Completed" },
  { id: 8, day: "11 December", name: "Omar Hassan", method: "NOVA transfer", time: "09:30 PM", amount: -300, kind: "transfer", status: "Completed" },
  { id: 9, day: "11 December", name: "Coffee House", method: "Card", time: "09:12 AM", amount: -85, kind: "coffee", status: "Completed" },
];

const kindStyle: Record<Kind, { tint: string; d: string }> = {
  coffee: { tint: "bg-orange-100 text-orange-800", d: "M5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5zM17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v3M12 3v3" },
  salary: { tint: "bg-emerald-100 text-emerald-700", d: "M4 8h16v11H4zM9 8V5h6v3M4 13h16" },
  ride: { tint: "bg-indigo-100 text-indigo-700", d: "M5 16V11l2-5h10l2 5v5M5 16h14M7 19v-3M17 19v-3" },
  bag: { tint: "bg-purple-100 text-purple-700", d: "M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0" },
  metro: { tint: "bg-rose-100 text-rose-700", d: "M6 4h12v12H6zM6 11h12M9 20l-2 1M15 20l2 1M9 16v2M15 16v2" },
  food: { tint: "bg-amber-100 text-amber-800", d: "M6 3v8a2 2 0 0 0 2 2v8M10 3v6M14 21V3c3 1 4 4 4 8h-4" },
  transfer: { tint: "bg-sky-100 text-sky-700", d: "M7 17 17 7M8 7h9v9" },
};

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

const fmt = (n: number) => n.toLocaleString("en-US");
const signed = (n: number) => `${n < 0 ? "-" : "+"}EGP ${fmt(Math.abs(n))}`;

const filters: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "in", label: "Money in" },
  { id: "out", label: "Money out" },
];

const Activity = () => {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filter === "in" && t.amount < 0) return false;
      if (filter === "out" && t.amount > 0) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.method.toLowerCase().includes(q) ||
        String(Math.abs(t.amount)).includes(q.replace(/,/g, ""))
      );
    });
  }, [filter, query]);

  const groups = useMemo(() => {
    const map = new Map<string, Tx[]>();
    visible.forEach((t) => map.set(t.day, [...(map.get(t.day) ?? []), t]));
    return Array.from(map.entries());
  }, [visible]);

  const moneyIn = visible.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const moneyOut = visible.filter((t) => t.amount < 0).reduce((s, t) => s + Math.abs(t.amount), 0);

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
          {groups.length === 0 && (
            <div className="rounded-3xl bg-white p-8 text-center shadow-sm">
              <p className="font-extrabold">No transactions found</p>
              <p className="mt-1 text-sm font-medium text-[#575E80]">Try a different search or filter.</p>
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
                    className="grid min-h-[68px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3.5 border-b border-[#EEF0F8] last:border-b-0 md:grid-cols-[auto_minmax(0,2fr)_1fr_1fr_auto]"
                  >
                    <span className={`grid h-11 w-11 place-items-center rounded-2xl ${kindStyle[t.kind].tint}`}>
                      <Icon d={kindStyle[t.kind].d} />
                    </span>
                    <div className="min-w-0 py-3">
                      <p className="truncate font-bold">{t.name}</p>
                      <p className="truncate text-[13px] font-medium text-[#575E80]">
                        <span className="md:hidden">{t.method} · </span>
                        {t.time}
                      </p>
                    </div>
                    <span className="hidden text-sm font-semibold text-[#575E80] md:block">{t.method}</span>
                    <span className="hidden md:block">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${
                          t.status === "Completed" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {t.status}
                      </span>
                    </span>
                    <div className="text-right">
                      <p className={`whitespace-nowrap font-extrabold tabular-nums ${t.amount > 0 ? "text-emerald-700" : ""}`}>
                        {signed(t.amount)}
                      </p>
                      {t.status === "Pending" && (
                        <p className="text-xs font-bold text-amber-700 md:hidden">Pending</p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Activity;