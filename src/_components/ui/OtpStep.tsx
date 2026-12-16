"use client";

import React, { useState } from "react";
import { api, messageOf } from "@/lib/api";
import { Alert, Button, INPUT } from "./index";

export type Challenge = { challengeId: string; phoneHint?: string; devCode?: string };

/** Enter the 6-digit code sent by SMS. `verifyPath` is the API route that checks it; onDone runs after success. */
export default function OtpStep({
  challenge,
  verifyPath,
  onChallenge,
  onDone,
}: {
  challenge: Challenge;
  verifyPath: string;
  onChallenge: (c: Challenge) => void;
  onDone: () => void;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setErr("");
    try {
      await api(verifyPath, { body: { challengeId: challenge.challengeId, code } });
      onDone();
    } catch (e2) {
      setErr(messageOf(e2));
      setBusy(false);
    }
  };

  const resend = async () => {
    setErr("");
    setInfo("");
    try {
      onChallenge(await api<Challenge>("/auth/otp/resend", { body: { challengeId: challenge.challengeId } }));
      setCode("");
      setInfo("We sent you a new code.");
    } catch (e2) {
      setErr(messageOf(e2));
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <p className="text-sm text-gray-600">
        Enter the 6-digit code we sent{challenge.phoneHint ? ` to ${challenge.phoneHint}` : ""}.
      </p>
      <input
        aria-label="6-digit code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className={`${INPUT} text-center text-2xl tracking-[0.5em]`}
        placeholder="000000"
      />
      {challenge.devCode && <Alert kind="info">Development only: your code is {challenge.devCode}</Alert>}
      {err && <Alert>{err}</Alert>}
      {info && <Alert kind="success">{info}</Alert>}
      <Button type="submit" loading={busy} disabled={code.length !== 6}>Verify</Button>
      <button type="button" onClick={resend} className="text-sm font-bold text-purple-600">Send a new code</button>
    </form>
  );
}
