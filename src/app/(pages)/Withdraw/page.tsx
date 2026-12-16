"use client";

import React, { useState } from "react";
import { Alert, Button, Card, DetailRow, Field, LinkButton, LoadError, LoadingCards, PageShell, TabLinks, TextInput } from "@/_components/ui";
import { api, ApiClientError, messageOf, type Me, type Tx, type WalletView } from "@/lib/api";
import { amountInput, egp } from "@/lib/format";
import { useApi } from "@/lib/useApi";
import { useIntentKey } from "@/lib/useIntentKey";

const TABS = [
  { href: "/AddMoney", label: "Add money" },
  { href: "/Withdraw", label: "Withdraw" },
];

const formatIban = (v: string) => v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 29).replace(/(.{4})/g, "$1 ").trim();

/** ISO 13616 mod-97 check, so typos are caught before the request. */
const ibanOk = (v: string) => {
  const s = v.replace(/\s/g, "");
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  if (s.startsWith("EG") && s.length !== 29) return false;
  const n = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of n) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
};

const Withdraw = () => {
  const me = useApi<Me>("/me");
  const wallet = useApi<WalletView>("/wallet");
  const [amount, setAmount] = useState("");
  const [iban, setIban] = useState("");
  const [holder, setHolder] = useState("");
  const [review, setReview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ tx: Tx; balance: number } | null>(null);

  const value = parseFloat(amount) || 0;
  const w = wallet.data;
  const overBalance = !!w && value > w.balance;
  const overLimit = !!w && (value > w.limits.perTransaction || value > w.limits.dailyOutgoing.remaining);
  const ibanValid = ibanOk(iban);
  const canReview = value > 0 && !overBalance && !overLimit && ibanValid && holder.trim().length > 1;

  const key = useIntentKey(`${value}|${iban}|${holder.trim()}`);

  const recheckIdentity = async () => {
    setChecking(true);
    setError("");
    try {
      await api("/me/identity", { body: {} });
      await Promise.all([me.reload(), wallet.reload()]);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setChecking(false);
    }
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ transaction: Tx; balance: number }>("/wallet/withdraw", {
        body: { amount: value, iban: iban.replace(/\s/g, ""), holderName: holder.trim() },
        idempotencyKey: key.get(),
      });
      key.reset();
      setResult({ tx: r.transaction, balance: r.balance });
      void wallet.reload();
    } catch (err) {
      if (err instanceof ApiClientError && err.status !== 0 && err.status < 500) key.reset();
      setReview(false);
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const failed = result.tx.status === "failed";
    return (
      <PageShell title={failed ? "Withdrawal failed" : "Withdrawal sent"}>
        <Card className="text-center">
          <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full text-2xl ${failed ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
            <i className={`fa-solid ${failed ? "fa-xmark" : "fa-check"}`} aria-hidden="true" />
          </span>
          <p className="mt-4 text-3xl font-bold">{egp(result.tx.amount)}</p>
          <p className="mt-1 text-slate-500">
            {failed ? "The bank rejected this payout. Your money is back in your wallet." : `is on its way to ${result.tx.name}`}
          </p>
          <p className="mt-4 text-sm text-slate-500">Balance</p>
          <p className="text-xl font-bold">{egp(result.balance)}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <LinkButton href={`/Activity/${result.tx.id}`} variant="secondary">View receipt</LinkButton>
            <LinkButton href="/">Done</LinkButton>
          </div>
        </Card>
      </PageShell>
    );
  }

  const loading = me.loading || wallet.loading;
  const loadErr = me.error ?? wallet.error;
  const verified = me.data?.verificationLevel === "verified";

  return (
    <PageShell title="Withdraw" subtitle="Send money from your wallet to your bank account.">
      <TabLinks tabs={TABS} current="/Withdraw" />
      {loading ? (
        <LoadingCards />
      ) : loadErr ? (
        <LoadError message={loadErr.message} onRetry={() => { void me.reload(); void wallet.reload(); }} />
      ) : !verified ? (
        <Card className="flex flex-col items-start gap-4">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-xl text-amber-700">
            <i className="fa-solid fa-id-card" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-lg font-bold">Verify your identity first</h2>
            <p className="mt-1 text-sm text-slate-600">
              {me.data!.identityStatus === "rejected"
                ? "We couldn't verify your ID. If the number on file is wrong, contact support."
                : "We need to confirm who you are before you can withdraw or send money."}
            </p>
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex flex-wrap gap-3">
            {me.data!.identityStatus !== "rejected" && (
              <Button onClick={recheckIdentity} loading={checking}>Check my verification</Button>
            )}
            <LinkButton href="/Help" variant="secondary">Contact support</LinkButton>
          </div>
        </Card>
      ) : review ? (
        <Card>
          <h2 className="text-lg font-bold">Review your withdrawal</h2>
          <dl className="mt-3">
            <DetailRow label="Amount">{egp(value)}</DetailRow>
            <DetailRow label="To">{holder.trim()}</DetailRow>
            <DetailRow label="IBAN">{iban}</DetailRow>
            <DetailRow label="Fee">EGP 0.00</DetailRow>
          </dl>
          {error && <div className="mt-3"><Alert>{error}</Alert></div>}
          <div className="mt-5 flex gap-3">
            <Button onClick={confirm} loading={busy}>Confirm withdrawal</Button>
            <Button variant="secondary" onClick={() => setReview(false)} disabled={busy}>Edit</Button>
          </div>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <p className="text-sm text-slate-500">Available to withdraw</p>
            <p className="text-3xl font-bold">{egp(w!.balance)}</p>
            <p className="mt-2 text-sm text-slate-500">
              Daily limit left: {egp(w!.limits.dailyOutgoing.remaining)} · Per transaction: {egp(w!.limits.perTransaction)}
            </p>
          </Card>
          <Card as="form" className="flex flex-col gap-5">
            <Field label="Amount (EGP)" id="amount" error={overBalance ? "That's more than your balance." : overLimit ? "That's over your withdrawal limit." : undefined}>
              <TextInput id="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount((p) => amountInput(e.target.value, p))} placeholder="0.00" invalid={overBalance || overLimit} />
            </Field>
            <Field label="Account holder name" id="holder">
              <TextInput id="holder" autoComplete="name" value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Alex Morgan" />
            </Field>
            <Field label="IBAN" id="iban" error={iban.replace(/\s/g, "").length >= 29 && !ibanValid ? "That IBAN doesn't look right. Check it and try again." : undefined} hint="Egyptian IBANs start with EG and have 29 characters.">
              <TextInput id="iban" autoComplete="off" value={iban} onChange={(e) => setIban(formatIban(e.target.value))} placeholder="EG00 0000 0000 0000 0000 0000 0000 0" />
            </Field>
            {error && <Alert>{error}</Alert>}
            <Button type="submit" onClick={(e) => { e.preventDefault(); if (canReview) setReview(true); }} disabled={!canReview}>
              Review withdrawal
            </Button>
          </Card>
        </div>
      )}
    </PageShell>
  );
};

export default Withdraw;
