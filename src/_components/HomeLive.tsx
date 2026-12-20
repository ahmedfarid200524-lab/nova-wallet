"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { Page, Tx, WalletView } from "@/lib/api";
import { useApi } from "@/lib/useApi";

const parts = (n: number) => {
  const [whole, cents] = Math.abs(n).toFixed(2).split(".");
  return { whole: Number(whole).toLocaleString("en-US"), cents };
};

/** Live wallet balance. Refetches whenever the tab regains focus. */
export function BalanceAmount() {
  const w = useApi<WalletView>("/wallet");
  const { reload } = w;
  useEffect(() => {
    const on = () => void reload();
    window.addEventListener("focus", on);
    return () => window.removeEventListener("focus", on);
  }, [reload]);

  if (!w.data) {
    return <div className="mt-3 h-14 w-56 animate-pulse rounded-xl bg-white/20" aria-label="Loading balance" />;
  }
  const { whole, cents } = parts(w.data.balance);
  return (
    <div className="mt-3 flex items-baseline gap-2" aria-live="polite">
      <span className="text-lg font-medium text-white/70">{w.data.currency || "EGP"}</span>
      <span className="text-4xl font-extrabold tracking-tight sm:text-5xl xl:text-6xl">{whole}</span>
      <span className="text-2xl font-bold text-white/60 sm:text-3xl">.{cents}</span>
    </div>
  );
}

const STATUS: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  failed: "bg-rose-100 text-rose-800",
  reversed: "bg-slate-200 text-slate-700",
};

export function RecentTransactions() {
  const t = useApi<Page<Tx>>("/transactions?limit=5");
  if (!t.data) return <div className="h-40 animate-pulse rounded-2xl bg-slate-100" aria-label="Loading transactions" />;
  const items = t.data.items.slice(0, 5);
  if (items.length === 0) {
    return (
      <p className="py-8 text-center text-sm font-semibold text-slate-500">
        No transactions yet. <Link href="/AddMoney" className="text-indigo-700">Add money</Link> to get started.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((x) => (
        <li key={x.id}>
          <Link href={`/Activity/${x.id}`} className="flex items-center gap-3 py-4">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-extrabold ${x.direction === "in" ? "bg-emerald-100 text-emerald-700" : "bg-indigo-100 text-indigo-700"}`}>
              {x.direction === "in" ? "↓" : "↑"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-700">{x.name}</span>
              <span className="block text-xs text-slate-500">
                {x.method} · {new Date(x.createdAt).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
              </span>
            </span>
            <span className={`hidden rounded-full px-3 py-1 text-xs font-bold capitalize sm:inline ${STATUS[x.status] ?? STATUS.completed}`}>{x.status}</span>
            <span className={`whitespace-nowrap text-sm font-bold sm:text-base ${x.signedAmount > 0 ? "text-emerald-700" : "text-[#0f1233]"}`}>
              {x.signedAmount > 0 ? "+" : "-"}EGP {Math.abs(x.signedAmount).toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
