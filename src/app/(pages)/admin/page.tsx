"use client";

import React, { useState } from "react";
import { Card, LoadError, LoadingCards, LinkButton, PageShell } from "@/_components/ui";
import type { Me } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import Audit from "./_tabs/Audit";
import Complaints from "./_tabs/Complaints";
import Flags from "./_tabs/Flags";
import Overview from "./_tabs/Overview";
import Transactions from "./_tabs/Transactions";
import Users from "./_tabs/Users";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Users" },
  { id: "transactions", label: "Transactions" },
  { id: "complaints", label: "Support" },
  { id: "flags", label: "Risk flags" },
  { id: "audit", label: "Audit log" },
] as const;

export default function AdminPage() {
  const me = useApi<Me>("/me");
  const [tab, setTab] = useState<string>("overview");

  if (me.loading) return <PageShell title="Admin" narrow={false}><LoadingCards rows={2} /></PageShell>;
  if (me.error) return <PageShell title="Admin" narrow={false}><LoadError message={me.error.message} onRetry={me.reload} /></PageShell>;
  if (me.data?.role !== "admin") {
    return (
      <PageShell title="Admin only">
        <Card>
          <p className="text-sm text-slate-600">This area is for NOVA administrators. Your account doesn&apos;t have access.</p>
          <div className="mt-4"><LinkButton href="/">Back to home</LinkButton></div>
        </Card>
      </PageShell>
    );
  }

  return (
    <PageShell title="Admin console" subtitle="Accounts, transactions, support and risk." narrow={false}>
      <div role="tablist" aria-label="Admin sections" className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${tab === t.id ? "bg-[#0B1030] text-white" : "bg-white text-slate-600 hover:bg-indigo-50"}`}>
            {t.label}
          </button>
        ))}
      </div>
      {tab === "overview" && <Overview go={setTab} />}
      {tab === "users" && <Users />}
      {tab === "transactions" && <Transactions />}
      {tab === "complaints" && <Complaints />}
      {tab === "flags" && <Flags />}
      {tab === "audit" && <Audit />}
    </PageShell>
  );
}
