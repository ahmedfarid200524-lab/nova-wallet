"use client";

import React, { useMemo, useState } from "react";
import { Alert, Button, Card, Field, PageShell, TextInput } from "@/_components/ui";
import { api, ApiClientError, messageOf } from "@/lib/api";

const BAR = ["bg-gray-300", "bg-red-500", "bg-orange-500", "bg-emerald-500", "bg-emerald-500"];
const LABEL = ["", "Weak", "Okay", "Good", "Strong"];

const ChangePassword = () => {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);

  const checks = useMemo(() => ({ length: next.length >= 8, mix: /[A-Za-z]/.test(next) && /\d/.test(next), symbol: /[^A-Za-z0-9]/.test(next) }), [next]);
  const score = !next ? 0 : [next.length >= 6, checks.length, checks.mix, checks.symbol].filter(Boolean).length;
  const mismatch = confirm.length > 0 && confirm !== next;
  const valid = current.length > 0 && checks.length && checks.mix && confirm === next;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    setFields({});
    try {
      await api("/auth/change-password", { body: { currentPassword: current, newPassword: next } });
      setCurrent("");
      setNext("");
      setConfirm("");
      setDone(true);
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiClientError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PageShell title="Change password" subtitle="You'll stay signed in here and be signed out on your other devices." back={{ href: "/Security", label: "Security" }}>
      <Card as="form" className="flex flex-col gap-5">
        <Field label="Current password" id="current" error={fields.currentPassword}>
          <TextInput id="current" type="password" autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); setDone(false); }} />
        </Field>
        <Field label="New password" id="next" error={fields.newPassword}>
          <TextInput id="next" type="password" autoComplete="new-password" value={next} onChange={(e) => { setNext(e.target.value); setDone(false); }} />
          <div className="mt-1 flex gap-2" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= score ? BAR[score] : "bg-gray-300"}`} />
            ))}
          </div>
          <p className="text-sm text-slate-500" aria-live="polite">
            {score ? `${LABEL[score]}. ` : ""}Use 8+ characters with letters and numbers{checks.symbol ? "" : "; a symbol makes it stronger"}.
          </p>
        </Field>
        <Field label="Confirm new password" id="confirm" error={mismatch ? "The passwords don't match." : undefined}>
          <TextInput id="confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} invalid={mismatch} />
        </Field>
        {error && <Alert>{error}</Alert>}
        {done && <Alert kind="success">Your password was changed.</Alert>}
        <Button type="submit" onClick={submit} loading={busy} disabled={!valid}>Update password</Button>
      </Card>
    </PageShell>
  );
};

export default ChangePassword;
