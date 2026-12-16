"use client";

import { useSearchParams } from "next/navigation";
import React, { Suspense, useState } from "react";
import { Alert, Button, Card, EmptyState, Field, LoadingCards, PageShell, StatusBadge } from "@/_components/ui";
import { api, ApiClientError, messageOf, type Complaint, type Page, type Tx } from "@/lib/api";
import { dateTime, egp, INPUT_PLACEHOLDER } from "@/lib/format";
import { useApi } from "@/lib/useApi";

const FAQ = [
  ["How do I send money?", "Open Send, choose who to pay, enter the amount and confirm with the 6-digit code we text you. You can pay a phone number, a NOVA wallet ID (NW…) or a nova.me handle."],
  ["Why can't I send or withdraw yet?", "You need a verified identity first. Check Profile to see your verification status. Until then you can add money and receive transfers."],
  ["I sent money to the wrong person. What now?", "Open the transaction from Activity and choose Request a refund, or use the form below. We review it and can return the money if the recipient still has it."],
  ["Why is my transaction pending?", "Top-ups and withdrawals can take a moment to confirm. A transfer stays pending until you enter its code, and expires after 15 minutes if you don't."],
  ["What are my limits?", "They depend on your verification level and are shown on Add money and Withdraw."],
] as const;

function HelpInner() {
  const params = useSearchParams();
  const preTx = params.get("tx") ?? "";
  const preKind = params.get("kind") === "refund_request" ? "refund_request" : "complaint";

  const txs = useApi<Page<Tx>>("/transactions?limit=50");
  const mine = useApi<Page<Complaint>>("/complaints?limit=20");

  const [kind, setKind] = useState<"complaint" | "refund_request">(preKind);
  const [txId, setTxId] = useState(preTx);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const refundable = (txs.data?.items ?? []).filter((t) => t.type === "transfer" && t.direction === "out" && t.status === "completed");
  const options = kind === "refund_request" ? refundable : txs.data?.items ?? [];
  const valid = text.trim().length >= 10 && (kind !== "refund_request" || !!txId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    setFields({});
    try {
      await api("/complaints", { body: { kind, description: text.trim(), ...(txId ? { transactionId: txId } : {}) } });
      setText("");
      setSent(true);
      void mine.reload();
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiClientError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <Card as="form" className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-bold">Contact support</h2>
          <p className="text-sm text-slate-500">Tell us what happened and we&apos;ll reply here.</p>
        </div>
        <div role="radiogroup" aria-label="Type of request" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
          {([["complaint", "Report a problem"], ["refund_request", "Request a refund"]] as const).map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setSent(false); if (k === "refund_request" && txId && !refundable.some((t) => t.id === txId)) setTxId(""); }}
              className={`rounded-xl py-2.5 text-sm font-bold transition ${kind === k ? "bg-white shadow-sm" : "text-slate-500"}`}>
              {label}
            </button>
          ))}
        </div>

        <Field label={kind === "refund_request" ? "Which transfer?" : "Related transaction (optional)"} id="tx" error={fields.transactionId}
          hint={kind === "refund_request" && !txs.loading && refundable.length === 0 ? "You don't have any completed transfers to refund." : undefined}>
          <select id="tx" value={txId} onChange={(e) => setTxId(e.target.value)} disabled={txs.loading}
            className="w-full rounded-xl border-2 border-gray-300 bg-gray-200 p-3 outline-none focus:border-purple-600">
            <option value="">{kind === "refund_request" ? "Choose a transfer" : "None"}</option>
            {options.map((t) => (
              <option key={t.id} value={t.id}>{`${dateTime(t.createdAt)} · ${t.name} · ${egp(t.amount)}`}</option>
            ))}
            {txId && !options.some((t) => t.id === txId) && <option value={txId}>{txId}</option>}
          </select>
        </Field>

        <Field label="What happened?" id="text" error={fields.description} hint={`${text.trim().length}/2000 · at least 10 characters`}>
          <textarea id="text" rows={5} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); setSent(false); }} placeholder={INPUT_PLACEHOLDER}
            className="w-full resize-y rounded-xl border-2 border-gray-300 bg-gray-200 p-3 outline-none focus:border-purple-600" />
        </Field>
        {error && <Alert>{error}</Alert>}
        {sent && <Alert kind="success">Thanks, we received your request. You can follow it below.</Alert>}
        <Button type="submit" onClick={submit} loading={busy} disabled={!valid}>Send to support</Button>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-bold">Your requests</h2>
        {mine.loading ? (
          <LoadingCards rows={2} />
        ) : mine.error ? (
          <Alert>{mine.error.message}</Alert>
        ) : mine.data && mine.data.items.length === 0 ? (
          <EmptyState icon="fa-headset" title="No requests yet">Anything you send to support will show up here with its status.</EmptyState>
        ) : (
          <ul className="flex flex-col divide-y divide-gray-100">
            {mine.data!.items.map((c) => (
              <li key={c.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">{c.kind === "refund_request" ? "Refund request" : "Problem report"}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-1 text-sm text-slate-600">{c.description}</p>
                {c.resolutionNote && <p className="mt-2 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900"><b>Reply:</b> {c.resolutionNote}</p>}
                <p className="mt-1 text-xs text-slate-400">{dateTime(c.createdAt)}{c.transactionId ? " · " : ""}{c.transactionId && <a className="text-indigo-700 hover:underline" href={`/Activity/${c.transactionId}`}>View transaction</a>}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-2 text-lg font-bold">Common questions</h2>
        <div className="divide-y divide-gray-100">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
                {q}
                <i className="fa-solid fa-chevron-down text-xs text-slate-400 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <p className="mt-2 text-sm text-slate-600">{a}</p>
            </details>
          ))}
        </div>
      </Card>
    </div>
  );
}

const Help = () => (
  <PageShell title="Help and support" subtitle="Report a problem, ask for a refund or find quick answers." back={{ href: "/Profile", label: "Profile" }}>
    <Suspense fallback={<LoadingCards />}>
      <HelpInner />
    </Suspense>
  </PageShell>
);

export default Help;
