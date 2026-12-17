"use client";

import React, { useState } from "react";
import { Alert, Button, Field, TextInput } from "@/_components/ui";
import { api, ApiClientError, messageOf, type CardView } from "@/lib/api";
import { brandOf, digitsOnly, formatCard, formatExpiry, luhn, parseExpiry, tokenizeCard } from "@/lib/cards";

export default function NewCardForm({ onAdded, onCancel }: { onAdded: (c: CardView) => void; onCancel?: () => void }) {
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
        <TextInput id="holder" autoComplete="cc-name" value={holder} onChange={(e) => setHolder(e.target.value)} placeholder="Full name" />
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
