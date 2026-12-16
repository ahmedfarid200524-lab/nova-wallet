"use client";

import React, { useState } from "react";
import { Alert, Button, Card, Field, LinkButton, LoadError, LoadingCards, PageShell, TabLinks, TextInput } from "@/_components/ui";
import { api, ApiClientError, messageOf, type CardView, type Tx, type WalletView } from "@/lib/api";
import { brandOf, digitsOnly, formatCard, formatExpiry, luhn, parseExpiry, tokenizeCard } from "@/lib/cards";
import { amountInput, egp } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { useIntentKey } from "@/lib/useIntentKey";

const QUICK = [100, 500, 1000, 5000];
const TABS = [
  { href: "/AddMoney", label: "Add money" },
  { href: "/Withdraw", label: "Withdraw" },
];

function NewCardForm({ onAdded, onCancel }: { onAdded: (c: CardView) => void; onCancel?: () => void }) {
  const [holder, setHolder] = useState("");
  const [number, setNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pan = digitsOnly(number);
  const valid = holder.trim().length > 1 && luhn(pan) && !!parseExpiry(expiry) && /^\d{3,4}$/.test(cvv);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      const token = await tokenizeCard({ number, expiry, holder });
      const card = await api<CardView>("/cards", { body: token });
      setCvv("");
      onAdded(card);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Name on card" id="holder">
        <TextInput id="holder" autoComplete="cc-name" value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Alex Morgan" />
      </Field>
      <Field label="Card number" id="number" hint={pan.length >= 4 ? brandOf(pan) : undefined}>
        <TextInput id="number" inputMode="numeric" autoComplete="cc-number" value={number} onChange={(e) => setNumber(formatCard(e.target.value))} placeholder="1234 5678 9012 3456" />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Expiry" id="expiry">
          <TextInput id="expiry" inputMode="numeric" autoComplete="cc-exp" value={expiry} onChange={(e) => setExpiry(formatExpiry(e.target.value))} placeholder="MM/YY" />
        </Field>
        <Field label="CVV" id="cvv">
          <TextInput id="cvv" type="password" inputMode="numeric" autoComplete="cc-csc" value={cvv} onChange={(e) => setCvv(digitsOnly(e.target.value).slice(0, 4))} placeholder="•••" />
        </Field>
      </div>
      <p className="flex items-center gap-1.5 text-sm text-slate-500">
        <i className="fa-solid fa-lock" aria-hidden="true" /> Your card number and CVV never reach NOVA&apos;s servers.
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="flex gap-3">
        <Button type="submit" loading={busy} disabled={!valid}>
          Save card
        </Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

const AddMoney = () => {
  const wallet = useApi<WalletView>("/wallet");
  const cards = useApi<{ cards: CardView[] }>("/cards");
  const [cardId, setCardId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ tx: Tx; balance: number } | null>(null);

  const list = cards.data?.cards ?? [];
  const selected = cardId ?? list.find((c) => c.isDefault && !c.expired)?.id ?? list.find((c) => !c.expired)?.id ?? null;
  const value = parseFloat(amount) || 0;
  const remaining = wallet.data?.limits.dailyAddMoney.remaining ?? Infinity;
  const perTx = wallet.data?.limits.perTransaction ?? Infinity;
  const overLimit = value > remaining || value > perTx;
  const canSubmit = !!selected && value > 0 && !overLimit && !busy;

  const key = useIntentKey(`${selected}|${value}`);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selected) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ transaction: Tx; balance: number }>("/wallet/add-money", {
        body: { amount: value, cardId: selected },
        idempotencyKey: key.get(),
      });
      if (r.transaction.status === "completed") key.reset();
      else if (r.transaction.status === "failed") {
        key.reset();
        setError(r.transaction.failureReason === "insufficient_funds" ? "The card was declined: insufficient funds." : "The card was declined. Try another card.");
        return;
      }
      setResult({ tx: r.transaction, balance: r.balance });
      void wallet.reload();
    } catch (err) {
      // Keep the same key after a network error so a retry can't charge twice.
      if (err instanceof ApiClientError && err.status !== 0 && err.status < 500) key.reset();
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    return (
      <PageShell title="Money added" subtitle={result.tx.status === "pending" ? "Your top-up is processing." : undefined}>
        <Card className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-2xl text-emerald-700">
            <i className="fa-solid fa-check" aria-hidden="true" />
          </span>
          <p className="mt-4 text-3xl font-bold">{egp(result.tx.amount)}</p>
          <p className="mt-1 text-slate-500">added from {result.tx.name}</p>
          <p className="mt-4 text-sm text-slate-500">New balance</p>
          <p className="text-xl font-bold">{egp(result.balance)}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <LinkButton href={`/Activity/${result.tx.id}`} variant="secondary">View receipt</LinkButton>
            <LinkButton href="/">Done</LinkButton>
          </div>
        </Card>
      </PageShell>
    );
  }

  return (
    <PageShell title="Add money" subtitle="Top up your wallet from a card.">
      <TabLinks tabs={TABS} current="/AddMoney" />
      {wallet.loading || cards.loading ? (
        <LoadingCards />
      ) : wallet.error || cards.error ? (
        <LoadError message={(wallet.error ?? cards.error)!.message} onRetry={() => { void wallet.reload(); void cards.reload(); }} />
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <p className="text-sm text-slate-500">Current balance</p>
            <p className="text-3xl font-bold">{egp(wallet.data!.balance)}</p>
            <p className="mt-2 text-sm text-slate-500">
              You can still add {egp(wallet.data!.limits.dailyAddMoney.remaining)} today (up to {egp(wallet.data!.limits.perTransaction)} at a time).
            </p>
          </Card>

          {list.length === 0 || adding ? (
            <Card>
              <h2 className="mb-4 text-lg font-bold">{list.length === 0 ? "Add a card to continue" : "New card"}</h2>
              <NewCardForm
                onCancel={list.length > 0 ? () => setAdding(false) : undefined}
                onAdded={(c) => {
                  setCardId(c.id);
                  setAdding(false);
                  void cards.reload();
                }}
              />
            </Card>
          ) : (
            <Card as="form" className="flex flex-col gap-5">
              <fieldset>
                <legend className="mb-2 text-sm font-bold">Pay with</legend>
                <div className="flex flex-col gap-2">
                  {list.map((c) => (
                    <label key={c.id} className={`flex cursor-pointer items-center gap-3 rounded-2xl border-2 p-3 ${selected === c.id ? "border-purple-600 bg-indigo-50" : "border-gray-200"} ${c.expired ? "opacity-50" : ""}`}>
                      <input type="radio" name="card" className="accent-purple-600" checked={selected === c.id} disabled={c.expired} onChange={() => setCardId(c.id)} />
                      <span className="flex-1 font-semibold">{c.brand} •••• {c.last4}</span>
                      <span className="text-sm text-slate-500">{c.expired ? "Expired" : `${String(c.expMonth).padStart(2, "0")}/${String(c.expYear).slice(-2)}`}</span>
                    </label>
                  ))}
                </div>
                <button type="button" onClick={() => setAdding(true)} className="mt-3 text-sm font-bold text-indigo-700">
                  + Add another card
                </button>
              </fieldset>

              <Field label="Amount (EGP)" id="amount" error={overLimit ? `That is more than you can add right now (max ${egp(Math.min(remaining, perTx))}).` : undefined}>
                <TextInput id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount((p) => amountInput(e.target.value, p))} placeholder="0.00" invalid={overLimit} />
              </Field>
              <div className="flex flex-wrap gap-2">
                {QUICK.map((q) => (
                  <button key={q} type="button" onClick={() => setAmount(String(q))} className="rounded-full bg-indigo-50 px-4 py-2 text-sm font-bold text-indigo-700 hover:bg-indigo-100">
                    {q.toLocaleString("en-US")}
                  </button>
                ))}
              </div>

              {error && <Alert>{error}</Alert>}
              <Button type="submit" onClick={submit} loading={busy} disabled={!canSubmit}>
                {value > 0 ? `Add ${egp(value)}` : "Add money"}
              </Button>
            </Card>
          )}
        </div>
      )}
    </PageShell>
  );
};

export default AddMoney;
