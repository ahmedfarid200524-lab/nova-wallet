"use client";

import Link from "next/link";
import React, { useState } from "react";
import { Alert, Button, Card, Field, LoadError, LoadingCards, PageShell, TextInput } from "@/_components/ui";
import type { Me } from "@/lib/api";
import { amountInput, egp } from "@/lib/format";
import { useApi } from "@/lib/useApi";

/**
 * Request money. NOVA has no in-app payment-request inbox yet, so this builds a
 * message with the user's NOVA details and amount to share anywhere. The payer
 * pastes the wallet ID, phone or handle into Send.
 */
const Request = () => {
  const { data: me, loading, error, reload } = useApi<Me>("/me");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [status, setStatus] = useState("");

  const value = parseFloat(amount) || 0;
  const handleText = me?.handle ? `nova.me/${me.handle}` : null;

  const message = me?.wallet
    ? [
        value > 0 ? `Hi! Could you send me ${egp(value)} on NOVA?` : "Hi! You can send me money on NOVA.",
        note.trim() ? `For: ${note.trim()}` : null,
        `Wallet ID: ${me.wallet.id}`,
        handleText ? `Handle: ${handleText}` : null,
        `Name: ${me.name}`,
      ].filter(Boolean).join("\n")
    : "";

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(done);
    } catch {
      setStatus("Couldn't copy. Select the text and copy it manually.");
    }
  };

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: "NOVA payment request", text: message });
      else await copy(message, "Request copied. Paste it into a chat.");
    } catch {
      /* closed share sheet */
    }
  };

  return (
    <PageShell title="Request money" subtitle="Share your NOVA details so someone can pay you." back={{ href: "/", label: "Home" }}>
      {loading ? (
        <LoadingCards />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : me?.wallet ? (
        <div className="flex flex-col gap-4">
          <Card className="text-white">
            <div className="rounded-2xl bg-[#0F1850] bg-[radial-gradient(circle_at_95%_0%,rgba(138,92,255,0.9),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(61,90,254,0.8),transparent_60%)] p-5">
              <p className="text-sm text-gray-300">Your NOVA ID</p>
              <p className="mt-1 break-all text-2xl font-bold tracking-wider">{me.wallet.id}</p>
              <p className="mt-3 text-sm text-gray-300">{handleText ?? "No handle yet"}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => copy(me.wallet!.id, "Wallet ID copied.")} className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25">
                  <i className="fa-regular fa-copy mr-2" aria-hidden="true" />Copy ID
                </button>
                {!handleText && (
                  <Link href="/Profile/Details" className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25">Choose a handle</Link>
                )}
              </div>
            </div>
          </Card>

          <Card className="flex flex-col gap-5">
            <Field label="Amount (optional)" id="amount">
              <TextInput id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount((p) => amountInput(e.target.value, p))} placeholder="0.00" />
            </Field>
            <Field label="What's it for? (optional)" id="note">
              <TextInput id="note" maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dinner on Friday" />
            </Field>
            <div>
              <p className="mb-2 text-sm font-bold">Your message</p>
              <pre className="whitespace-pre-wrap rounded-2xl bg-slate-100 p-4 font-sans text-sm" aria-label="Request message preview">{message}</pre>
            </div>
            {status && <Alert kind="success">{status}</Alert>}
            <div className="flex flex-wrap gap-3">
              <Button onClick={share}><i className="fa-solid fa-share-nodes" aria-hidden="true" /> Share request</Button>
              <Button variant="secondary" onClick={() => copy(message, "Request copied. Paste it into a chat.")}>Copy message</Button>
            </div>
          </Card>
          <p className="text-center text-sm text-slate-500">The payer can use your wallet ID, phone number or handle in Send.</p>
        </div>
      ) : (
        <Alert>Your wallet isn&apos;t available right now.</Alert>
      )}
    </PageShell>
  );
};

export default Request;
