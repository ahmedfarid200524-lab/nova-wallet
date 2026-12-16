"use client";

import Link from "next/link";
import React, { useState } from "react";
import AuthShell from "@/_components/ui/AuthShell";
import { Alert, Button, Field, TextInput } from "@/_components/ui";
import { api, ApiClientError, messageOf } from "@/lib/api";

type Step = "identify" | "reset" | "done";

const ForgotPassword = () => {
  const [step, setStep] = useState<Step>("identify");
  const [identifier, setIdentifier] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setFields({});
    try {
      const r = await api<{ challengeId: string; devCode?: string }>("/auth/forgot-password", { body: { identifier } });
      setChallengeId(r.challengeId);
      setDevCode(r.devCode);
      setStep("reset");
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiClientError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setFields({});
    try {
      await api("/auth/reset-password", { body: { challengeId, code, newPassword: password } });
      setStep("done");
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiClientError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  };

  if (step === "done") {
    return (
      <AuthShell title="Password updated" subtitle="You were signed out on every device. Sign in with your new password.">
        <Link href="/login" className="rounded-2xl bg-gradient-to-r from-[#405CF5] to-[#7541F5] p-4 text-center font-bold text-white hover:opacity-90">
          Go to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle={step === "identify" ? "Enter your email or phone number and we'll text you a code." : "If an account exists, a 6-digit code was sent to its phone."}
      footer={
        <Link href="/login" className="font-bold text-purple-600">
          Back to sign in
        </Link>
      }
    >
      {step === "identify" ? (
        <form onSubmit={request} className="flex flex-col gap-4" noValidate>
          <Field label="Email or phone" id="identifier" error={fields.identifier}>
            <TextInput id="identifier" autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} placeholder="alex@email.com or 01012345678" />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" loading={busy} disabled={identifier.trim().length < 3}>
            Send code
          </Button>
        </form>
      ) : (
        <form onSubmit={reset} className="flex flex-col gap-4" noValidate>
          {devCode && <Alert kind="info">Development only: your code is {devCode}</Alert>}
          <Field label="6-digit code" id="code" error={fields.code}>
            <TextInput id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" />
          </Field>
          <Field label="New password" id="password" error={fields.newPassword} hint="At least 8 characters, with letters and numbers.">
            <TextInput id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </Field>
          {error && <Alert>{error}</Alert>}
          <Button type="submit" loading={busy} disabled={code.length !== 6 || password.length < 8}>
            Set new password
          </Button>
          <button type="button" onClick={() => { setStep("identify"); setCode(""); setError(""); }} className="text-sm font-bold text-purple-600">
            Use a different email or phone
          </button>
        </form>
      )}
    </AuthShell>
  );
};

export default ForgotPassword;
