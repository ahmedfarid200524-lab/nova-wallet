"use client";

import React, { useState } from "react";
import { Alert, Button, Card, StatusBadge } from "@/_components/ui";
import { api, messageOf, type Complaint } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { ListFooter, SELECT, usePaged } from "./shared";

export default function Complaints() {
  const [status, setStatus] = useState("open");
  const list = usePaged<Complaint>(`/admin/complaints${status ? `?status=${status}` : ""}`);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [refund, setRefund] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const review = async (c: Complaint, next: "in_review" | "resolved" | "rejected") => {
    setBusy(true); setErr("");
    try {
      await api(`/admin/complaints/${c.id}`, {
        method: "PATCH",
        body: { status: next, resolutionNote: note.trim() || undefined, reverseTransaction: next === "resolved" && refund ? true : undefined },
      });
      setOpenId(null); setNote(""); setRefund(false);
      await list.reload();
    } catch (e) { setErr(messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <select aria-label="Status" className={`${SELECT} w-44`} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="open">Open</option><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option><option value="">All</option>
      </select>
      {list.items.map((c) => {
        const closed = c.status === "resolved" || c.status === "rejected";
        return (
          <Card key={c.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">{c.userName} <span className="text-xs font-medium capitalize text-slate-500">· {c.kind.replace("_", " ")}</span></p>
              <StatusBadge status={c.status} />
            </div>
            <p className="mt-1 text-xs text-slate-500">{dateTime(c.createdAt)}{c.transactionId && ` · transaction ${c.transactionId}`}</p>
            <p className="mt-3 whitespace-pre-wrap text-sm">{c.description}</p>
            {c.resolutionNote && <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">Decision: {c.resolutionNote}</p>}
            {!closed && openId !== c.id && <div className="mt-3"><Button variant="secondary" onClick={() => { setOpenId(c.id); setErr(""); setNote(""); setRefund(false); }}>Review</Button></div>}
            {openId === c.id && (
              <div className="mt-4 flex flex-col gap-3">
                <textarea aria-label="Decision note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note to the customer (required to resolve or reject)" className="w-full rounded-xl border-2 border-gray-300 bg-gray-200 p-3 text-sm outline-none focus:border-purple-600" />
                {c.kind === "refund_request" && c.transactionId && (
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} /> Refund the transaction when resolving</label>
                )}
                {err && <Alert>{err}</Alert>}
                <div className="flex flex-wrap gap-3">
                  <Button loading={busy} disabled={!note.trim()} onClick={() => review(c, "resolved")}>Resolve</Button>
                  <Button variant="danger" loading={busy} disabled={!note.trim()} onClick={() => review(c, "rejected")}>Reject</Button>
                  {c.status === "open" && <Button variant="secondary" loading={busy} onClick={() => review(c, "in_review")}>Mark in review</Button>}
                  <Button variant="ghost" onClick={() => setOpenId(null)}>Cancel</Button>
                </div>
              </div>
            )}
          </Card>
        );
      })}
      <ListFooter list={list} />
    </div>
  );
}
