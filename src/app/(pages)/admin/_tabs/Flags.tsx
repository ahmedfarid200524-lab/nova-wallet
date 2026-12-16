"use client";

import React, { useState } from "react";
import { Alert, Button, Card, StatusBadge } from "@/_components/ui";
import { api, messageOf } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { ListFooter, SELECT, usePaged } from "./shared";

type Flag = { id: string; userId: string; userName: string; transactionId: string | null; rule: string; details: string; status: string; reviewNote: string | null; createdAt: string };

export default function Flags() {
  const [status, setStatus] = useState("open");
  const list = usePaged<Flag>(`/admin/risk-flags${status ? `?status=${status}` : ""}`);
  const [note, setNote] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const review = async (id: string, next: "dismissed" | "confirmed") => {
    setBusy(id + next); setErr("");
    try {
      await api(`/admin/risk-flags/${id}`, { method: "PATCH", body: { status: next, note: note[id]?.trim() || undefined } });
      await list.reload();
    } catch (e) { setErr(messageOf(e)); } finally { setBusy(""); }
  };

  return (
    <div className="flex flex-col gap-4">
      <select aria-label="Status" className={`${SELECT} w-44`} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="open">Open</option><option value="confirmed">Confirmed</option><option value="dismissed">Dismissed</option><option value="">All</option>
      </select>
      {err && <Alert>{err}</Alert>}
      {list.items.map((f) => (
        <Card key={f.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold">{f.userName} <span className="text-xs font-medium text-slate-500">· {f.rule.replace(/_/g, " ")}</span></p>
            <StatusBadge status={f.status} />
          </div>
          <p className="mt-1 text-xs text-slate-500">{dateTime(f.createdAt)}{f.transactionId && ` · transaction ${f.transactionId}`}</p>
          <p className="mt-2 text-sm">{f.details}</p>
          {f.reviewNote && <p className="mt-2 text-sm text-slate-600">Note: {f.reviewNote}</p>}
          {f.status === "open" && (
            <div className="mt-3 flex flex-wrap gap-3">
              <input aria-label="Review note" placeholder="Note (optional)" value={note[f.id] ?? ""} onChange={(e) => setNote({ ...note, [f.id]: e.target.value })} className="min-w-48 flex-1 rounded-xl border-2 border-gray-300 bg-gray-200 p-2.5 text-sm outline-none focus:border-purple-600" />
              <Button variant="danger" loading={busy === f.id + "confirmed"} onClick={() => review(f.id, "confirmed")}>Confirm risk</Button>
              <Button variant="secondary" loading={busy === f.id + "dismissed"} onClick={() => review(f.id, "dismissed")}>Dismiss</Button>
            </div>
          )}
        </Card>
      ))}
      <ListFooter list={list} />
    </div>
  );
}
