"use client";

import React, { useState } from "react";
import { Alert, Button, Card, LoadError, LoadingCards } from "@/_components/ui";
import { api, messageOf } from "@/lib/api";
import { egp } from "@/lib/format";
import { useApi } from "@/lib/useApi";

type Stats = { users: number; suspended: number; openComplaints: number; openRiskFlags: number; pendingTransactions: number };
type Reconcile = { ok: boolean; wallets: number; totalBalance: number; mismatches: { wallet_id: string; balance: number; ledger_sum: number }[] };

export default function Overview({ go }: { go: (tab: string) => void }) {
  const { data, loading, error, reload } = useApi<Stats>("/admin/stats");
  const [rec, setRec] = useState<Reconcile | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const check = async () => {
    setBusy(true);
    setErr("");
    try {
      setRec(await api<Reconcile>("/admin/reconcile"));
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingCards rows={2} />;
  if (error) return <LoadError message={error.message} onRetry={reload} />;
  const s = data!;
  const tiles: { label: string; value: number; tab: string; warn?: boolean }[] = [
    { label: "Active customers", value: s.users, tab: "users" },
    { label: "Suspended accounts", value: s.suspended, tab: "users" },
    { label: "Open support requests", value: s.openComplaints, tab: "complaints", warn: s.openComplaints > 0 },
    { label: "Open risk flags", value: s.openRiskFlags, tab: "flags", warn: s.openRiskFlags > 0 },
    { label: "Pending transactions", value: s.pendingTransactions, tab: "transactions" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <button key={t.label} onClick={() => go(t.tab)} className="rounded-3xl bg-white p-4 text-left shadow-sm transition hover:shadow">
            <p className={`text-3xl font-bold ${t.warn ? "text-amber-600" : ""}`}>{t.value}</p>
            <p className="mt-1 text-sm text-slate-500">{t.label}</p>
          </button>
        ))}
      </div>
      <Card>
        <h2 className="text-lg font-bold">Ledger integrity</h2>
        <p className="mt-1 text-sm text-slate-500">Checks that every wallet balance equals the sum of its ledger entries.</p>
        <div className="mt-4"><Button onClick={check} loading={busy}>Run check</Button></div>
        {err && <div className="mt-3"><Alert>{err}</Alert></div>}
        {rec && (
          <div className="mt-4">
            <Alert kind={rec.ok ? "success" : "error"}>
              {rec.ok ? `All ${rec.wallets} wallets reconcile. Total held: ${egp(rec.totalBalance)}.` : `${rec.mismatches.length} wallet(s) don't reconcile. Investigate immediately.`}
            </Alert>
            {!rec.ok && (
              <ul className="mt-3 text-sm">
                {rec.mismatches.map((m) => <li key={m.wallet_id}>{m.wallet_id}: balance {m.balance / 100} vs ledger {m.ledger_sum / 100}</li>)}
              </ul>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
