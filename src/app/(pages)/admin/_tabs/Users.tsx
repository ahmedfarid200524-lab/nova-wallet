"use client";

import React, { useState } from "react";
import { Alert, Button, Card, StatusBadge, TextInput } from "@/_components/ui";
import { api, messageOf, type Me } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { dateTime, egp } from "@/lib/format";
import { ListFooter, SELECT, TableWrap, Td, Th, usePaged, type AdminUser } from "./shared";

export default function Users() {
  const meId = useApi<Me>("/me").data?.id;
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState("");
  const [status, setStatus] = useState("");
  const params = new URLSearchParams();
  if (applied) params.set("q", applied);
  if (status) params.set("status", status);
  const list = usePaged<AdminUser>(`/admin/users${params.size ? `?${params}` : ""}`);

  const [target, setTarget] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const act = async (path: string, body: unknown) => {
    setBusy(true);
    setErr("");
    try {
      await api(path, { body });
      setTarget(null);
      setReason("");
      await list.reload();
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-wrap gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(q.trim()); }}>
        <div className="min-w-48 flex-1"><TextInput aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, email, phone or wallet ID" /></div>
        <select aria-label="Status" className={`${SELECT} w-40`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option><option value="active">Active</option><option value="suspended">Suspended</option>
        </select>
        <Button type="submit">Search</Button>
      </form>

      {target && (
        <Card className="ring-2 ring-indigo-200">
          <h3 className="font-bold">{target.status === "active" ? "Suspend" : "Reactivate"} {target.name}</h3>
          {target.status === "active" ? (
            <>
              <p className="mt-1 text-sm text-slate-500">They will be signed out everywhere and blocked from sending or receiving money.</p>
              <div className="mt-3"><TextInput aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required)" /></div>
            </>
          ) : <p className="mt-1 text-sm text-slate-500">The account will be able to sign in again.</p>}
          {err && <div className="mt-3"><Alert>{err}</Alert></div>}
          <div className="mt-3 flex gap-3">
            <Button variant={target.status === "active" ? "danger" : "primary"} loading={busy} disabled={target.status === "active" && reason.trim().length < 3}
              onClick={() => act(`/admin/users/${target.id}/status`, target.status === "active" ? { status: "suspended", reason: reason.trim() } : { status: "active" })}>
              Confirm
            </Button>
            <Button variant="secondary" onClick={() => { setTarget(null); setErr(""); }}>Cancel</Button>
          </div>
        </Card>
      )}

      {!target && err && <Alert>{err}</Alert>}

      <TableWrap>
        <thead><tr><Th>User</Th><Th>Wallet</Th><Th>Identity</Th><Th>Status</Th><Th /></tr></thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {list.items.map((u) => (
            <tr key={u.id}>
              <Td><p className="font-semibold">{u.name}{u.role === "admin" && <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-700">Admin</span>}</p><p className="text-xs text-slate-500">{u.email}</p><p className="text-xs text-slate-500">{u.phone} · joined {dateTime(u.createdAt)}</p></Td>
              <Td>{u.wallet ? <><p>{egp(u.wallet.balance)}</p><p className="text-xs text-slate-500">{u.wallet.id}</p></> : "-"}</Td>
              <Td>
                <StatusBadge status={u.identityStatus === "none" ? "pending" : u.identityStatus} />
                {u.identityStatus !== "approved" && <button className="mt-1 block text-xs font-bold text-indigo-700" onClick={() => act(`/admin/users/${u.id}/identity`, { approved: true, note: "Approved manually" })}>Approve manually</button>}
              </Td>
              <Td><StatusBadge status={u.status} />{u.suspendedReason && <p className="mt-1 max-w-40 text-xs text-slate-500">{u.suspendedReason}</p>}</Td>
              <Td>
                {u.role !== "admin" && <Button variant="ghost" className="!min-h-9 !px-3" onClick={() => { setTarget(u); setErr(""); }}>{u.status === "active" ? "Suspend" : "Reactivate"}</Button>}
                {u.id !== meId && u.status === "active" && (
                  <Button variant="ghost" className="!min-h-9 !px-3" disabled={busy}
                    onClick={() => { if (window.confirm(u.role === "admin" ? `Remove admin access from ${u.name}?` : `Make ${u.name} an administrator? They will be able to manage all users and transactions.`)) void act(`/admin/users/${u.id}/role`, { role: u.role === "admin" ? "customer" : "admin" }); }}>
                    {u.role === "admin" ? "Remove admin" : "Make admin"}
                  </Button>
                )}
              </Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <ListFooter list={list} />
    </div>
  );
}
