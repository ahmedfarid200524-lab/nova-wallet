"use client";

import React, { useState } from "react";
import { Alert, Button, Card, DetailRow, Field, LoadError, LoadingCards, PageShell, StatusBadge, TextInput } from "@/_components/ui";
import { api, ApiClientError, messageOf, type Me } from "@/lib/api";
import { useApi } from "@/lib/useApi";

const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

function Form({ me, onSaved }: { me: Me; onSaved: (m: Me) => void }) {
  const [name, setName] = useState(me.name);
  const [email, setEmail] = useState(me.email);
  const [handle, setHandle] = useState(me.handle ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const emailChanged = email.trim().toLowerCase() !== me.email;
  const dirty = name.trim() !== me.name || emailChanged || handle.trim().toLowerCase() !== (me.handle ?? "");
  const valid = name.trim().length >= 2 && emailOk(email) && (!emailChanged || password.length > 0) && (handle === "" || /^[A-Za-z0-9._]{3,20}$/.test(handle));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !dirty || busy) return;
    setBusy(true);
    setError("");
    setFields({});
    setSaved(false);
    try {
      const patch: Record<string, unknown> = {};
      if (name.trim() !== me.name) patch.name = name.trim();
      if (emailChanged) {
        patch.email = email.trim();
        patch.currentPassword = password;
      }
      if (handle.trim().toLowerCase() !== (me.handle ?? "")) patch.handle = handle.trim() === "" ? null : handle.trim();
      const updated = await api<Me>("/me", { method: "PATCH", body: patch });
      setPassword("");
      setSaved(true);
      onSaved(updated);
    } catch (err) {
      setError(messageOf(err));
      if (err instanceof ApiClientError) setFields(err.fields);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card as="form" className="flex flex-col gap-5">
      <Field label="Full name" id="name" error={fields.name}>
        <TextInput id="name" autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setSaved(false); }} />
      </Field>
      <Field label="Email address" id="email" error={fields.email}>
        <TextInput id="email" type="email" autoComplete="email" value={email} onChange={(e) => { setEmail(e.target.value); setSaved(false); }} />
      </Field>
      {emailChanged && (
        <Field label="Current password" id="pw" hint="Needed to change your email.">
          <TextInput id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      )}
      <Field label="nova.me handle" id="handle" error={fields.handle} hint="Friends can pay you at nova.me/handle. 3-20 letters, numbers, dots or underscores.">
        <TextInput id="handle" autoComplete="off" value={handle} onChange={(e) => { setHandle(e.target.value); setSaved(false); }} placeholder="alex" />
      </Field>
      {error && <Alert>{error}</Alert>}
      {saved && <Alert kind="success">Your details were updated.</Alert>}
      <Button type="submit" onClick={submit} loading={busy} disabled={!valid || !dirty}>Save changes</Button>
    </Card>
  );
}

const Details = () => {
  const { data: me, loading, error, reload, setData } = useApi<Me>("/me");

  return (
    <PageShell title="Personal details" back={{ href: "/Profile", label: "Profile" }}>
      {loading ? (
        <LoadingCards />
      ) : error ? (
        <LoadError message={error.message} onRetry={reload} />
      ) : me ? (
        <div className="flex flex-col gap-4">
          <Form me={me} onSaved={(m) => setData(m)} />
          <Card>
            <h2 className="text-lg font-bold">Locked details</h2>
            <p className="text-sm text-slate-500">These are tied to your identity check. To change them, contact support.</p>
            <dl className="mt-2">
              <DetailRow label="Phone">{me.phone}</DetailRow>
              <DetailRow label="National ID">{me.nationalIdLast4 ? `•••••••••••${me.nationalIdLast4}` : "Not provided"}</DetailRow>
              <DetailRow label="Identity check"><StatusBadge status={me.identityStatus === "none" ? "pending" : me.identityStatus} /></DetailRow>
              <DetailRow label="Wallet ID">{me.wallet?.id ?? "-"}</DetailRow>
            </dl>
          </Card>
        </div>
      ) : null}
    </PageShell>
  );
};

export default Details;
