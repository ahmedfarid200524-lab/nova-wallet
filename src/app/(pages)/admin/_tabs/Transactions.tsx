"use client";

import React, { useState } from "react";
import { Alert, Button, Card, StatusBadge, TextInput } from "@/_components/ui";
import { api, messageOf } from "@/lib/api";
import { dateTime, egp } from "@/lib/format";
import { ListFooter, SELECT, TableWrap, Td, Th, usePaged, type AdminTx } from "./shared";

type Detail = AdminTx & { ledger: { walletId: string; delta: number; balanceAfter: number; createdAt: string }[]; riskFlags: unknown[]; complaints: { id: string; kind: string; status: string }[] };

export default function Transactions() {
  const [f, setF] = useState({ status: "", type: "", minAmount: "", userId: "" });
  const [applied, setApplied] = useState(f);
  const params = new URLSearchParams();
  Object.entries(applied).forEach(([k, v]) => v && params.set(k, v.trim()));
  const list = usePaged<AdminTx>(`/admin/transactions${params.size ? `?${params}` : ""}`);

  const [detail, setDetail] = useState<Detail | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [ok, setOk] = useState("");

  const open = async (id: string) => {
    setErr(""); setOk(""); setReason("");
    try { setDetail(await api<Detail>(`/admin/transactions/${id}`)); } catch (e) { setErr(messageOf(e)); }
  };

  const reverse = async () => {
    if (!detail) return;
    setBusy(true); setErr("");
    try {
      await api(`/admin/transactions/${detail.id}/reverse`, { body: { reason: reason.trim() } });
      setOk("Transaction reversed. The money is back with the sender.");
      await Promise.all([list.reload(), open(detail.id)]);
    } catch (e) { setErr(messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(f); }}>
        <select aria-label="Status" className={`${SELECT} w-36`} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
          <option value="">Any status</option><option value="pending">Pending</option><option value="completed">Completed</option><option value="failed">Failed</option><option value="reversed">Reversed</option>
        </select>
        <select aria-label="Type" className={`${SELECT} w-36`} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
          <option value="">Any type</option><option value="transfer">Transfer</option><option value="add_money">Top up</option><option value="withdraw">Withdrawal</option><option value="reversal">Reversal</option>
        </select>
        <div className="w-36"><TextInput aria-label="Minimum amount" inputMode="decimal" placeholder="Min EGP" value={f.minAmount} onChange={(e) => setF({ ...f, minAmount: e.target.value })} /></div>
        <div className="min-w-40 flex-1"><TextInput aria-label="User ID" placeholder="User ID" value={f.userId} onChange={(e) => setF({ ...f, userId: e.target.value })} /></div>
        <Button type="submit">Filter</Button>
      </form>

      {err && !detail && <Alert>{err}</Alert>}
      {detail && (
        <Card className="ring-2 ring-indigo-200">
          <div className="flex items-start justify-between gap-3">
            <div><h3 className="font-bold">{detail.type.replace("_", " ")} · {egp(detail.amount)}</h3><p className="text-xs text-slate-500">{detail.id}</p></div>
            <button aria-label="Close" onClick={() => setDetail(null)} className="text-slate-500"><i className="fa-solid fa-xmark" /></button>
          </div>
          <dl className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            <div>From: {detail.sender?.name ?? "-"} <span className="text-xs text-slate-500">{detail.sender?.walletId}</span></div>
            <div>To: {detail.recipient?.name ?? detail.counterpartyName ?? "-"} <span className="text-xs text-slate-500">{detail.recipient?.walletId}</span></div>
            <div>Status: <StatusBadge status={detail.status} /></div>
            <div>Created: {dateTime(detail.createdAt)}</div>
            {detail.failureReason && <div className="sm:col-span-2">Failure: {detail.failureReason}</div>}
            {detail.note && <div className="sm:col-span-2">Note: {detail.note}</div>}
          </dl>
          {detail.ledger.length > 0 && (
            <ul className="mt-3 text-xs text-slate-600">
              {detail.ledger.map((l, i) => <li key={i}>{l.walletId}: {l.delta > 0 ? "+" : ""}{l.delta} → {l.balanceAfter}</li>)}
            </ul>
          )}
          {detail.complaints.length > 0 && <p className="mt-2 text-xs text-slate-600">Linked requests: {detail.complaints.map((c) => `${c.kind} (${c.status})`).join(", ")}</p>}
          {err && <div className="mt-3"><Alert>{err}</Alert></div>}
          {ok && <div className="mt-3"><Alert kind="success">{ok}</Alert></div>}
          {detail.type === "transfer" && detail.status === "completed" && (
            <div className="mt-4 flex flex-wrap gap-3">
              <div className="min-w-48 flex-1"><TextInput aria-label="Reversal reason" placeholder="Reason for reversal" value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              <Button variant="danger" loading={busy} disabled={reason.trim().length < 5} onClick={reverse}>Reverse transfer</Button>
            </div>
          )}
        </Card>
      )}

      <TableWrap>
        <thead><tr><Th>When</Th><Th>Type</Th><Th>Parties</Th><Th>Amount</Th><Th>Status</Th><Th /></tr></thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {list.items.map((t) => (
            <tr key={t.id}>
              <Td className="whitespace-nowrap">{dateTime(t.createdAt)}</Td>
              <Td className="capitalize">{t.type.replace("_", " ")}</Td>
              <Td>{t.sender?.name ?? "-"} → {t.recipient?.name ?? t.counterpartyName ?? "-"}</Td>
              <Td className="whitespace-nowrap font-semibold">{egp(t.amount)}</Td>
              <Td><StatusBadge status={t.status} /></Td>
              <Td><Button variant="ghost" className="!min-h-9 !px-3" onClick={() => open(t.id)}>Details</Button></Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <ListFooter list={list} />
    </div>
  );
}
