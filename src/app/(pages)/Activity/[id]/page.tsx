"use client";

import { useParams } from "next/navigation";
import React, { useState } from "react";
import { Card, DetailRow, LinkButton, LoadError, LoadingCards, PageShell, StatusBadge, Button, Alert } from "@/_components/ui";
import type { Tx } from "@/lib/api";
import { dateTime, egp, initials, signedEgp } from "@/lib/format";
import { useApi } from "@/lib/useApi";

const TITLE: Record<Tx["type"], string> = {
  transfer: "Transfer",
  add_money: "Top-up",
  withdraw: "Withdrawal",
  reversal: "Refund",
};

const FAIL_TEXT: Record<string, string> = {
  insufficient_funds: "There wasn't enough money in the wallet.",
  card_declined: "The card was declined.",
  bank_rejected: "The bank rejected the payout. The money was returned to the wallet.",
  expired: "The transfer wasn't confirmed in time.",
  cancelled: "The transfer was cancelled.",
  recipient_unavailable: "The recipient couldn't receive money.",
};

const TransactionDetails = () => {
  const { id } = useParams<{ id: string }>();
  const { data: tx, loading, error, reload } = useApi<Tx>(`/transactions/${encodeURIComponent(id)}`);
  const [msg, setMsg] = useState("");

  const share = async () => {
    if (!tx) return;
    const text = `NOVA receipt ${tx.id}: ${egp(tx.amount)} ${tx.direction === "out" ? "to" : "from"} ${tx.name} on ${dateTime(tx.createdAt)} (${tx.status}).`;
    try {
      if (navigator.share) await navigator.share({ title: "NOVA receipt", text });
      else {
        await navigator.clipboard.writeText(text);
        setMsg("Receipt copied to clipboard.");
      }
    } catch {
      /* the user closed the share sheet */
    }
  };

  const refundable = tx && tx.type === "transfer" && tx.direction === "out" && tx.status === "completed";

  return (
    <PageShell title="Transaction details" back={{ href: "/Activity", label: "Activity" }}>
      {loading ? (
        <LoadingCards rows={2} />
      ) : error ? (
        <LoadError message={error.status === 404 ? "We couldn't find that transaction." : error.message} onRetry={error.status === 404 ? undefined : reload} />
      ) : tx ? (
        <div className="flex flex-col gap-4">
          <Card className="text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-indigo-100 text-lg font-bold text-indigo-700" aria-hidden="true">
              {initials(tx.name)}
            </span>
            <p className="mt-3 text-sm text-slate-500">{TITLE[tx.type]} · {tx.name}</p>
            <p className={`mt-1 text-4xl font-bold ${tx.direction === "in" ? "text-emerald-600" : ""}`}>{signedEgp(tx.signedAmount)}</p>
            <div className="mt-3"><StatusBadge status={tx.status} /></div>
            {tx.failureReason && <p className="mt-3 text-sm text-slate-600">{FAIL_TEXT[tx.failureReason] ?? "This transaction didn't go through."}</p>}
          </Card>

          <Card>
            <dl>
              <DetailRow label="Date">{dateTime(tx.createdAt)}</DetailRow>
              {tx.completedAt && <DetailRow label="Completed">{dateTime(tx.completedAt)}</DetailRow>}
              <DetailRow label={tx.direction === "out" ? "To" : "From"}>{tx.name}</DetailRow>
              <DetailRow label="Method">{tx.method}</DetailRow>
              {tx.counterpartyRef && <DetailRow label="Reference">{tx.counterpartyRef}</DetailRow>}
              {tx.note && <DetailRow label="Note">{tx.note}</DetailRow>}
              <DetailRow label="Fee">EGP 0.00</DetailRow>
              <DetailRow label="Transaction ID">{tx.id}</DetailRow>
            </dl>
            {tx.relatedTransactionId && (
              <p className="mt-3 text-sm">
                <a className="font-bold text-indigo-700 hover:underline" href={`/Activity/${tx.relatedTransactionId}`}>
                  {tx.type === "reversal" ? "See the original transfer" : "See related transaction"}
                </a>
              </p>
            )}
          </Card>

          {msg && <Alert kind="success">{msg}</Alert>}
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={share}><i className="fa-solid fa-share-nodes" aria-hidden="true" /> Share receipt</Button>
            {refundable && <LinkButton href={`/Help?tx=${tx.id}&kind=refund_request`} variant="secondary">Request a refund</LinkButton>}
            <LinkButton href={`/Help?tx=${tx.id}`} variant="secondary">Report a problem</LinkButton>
          </div>
        </div>
      ) : null}
    </PageShell>
  );
};

export default TransactionDetails;
