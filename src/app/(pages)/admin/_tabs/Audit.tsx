"use client";

import React, { useState } from "react";
import { Button, TextInput } from "@/_components/ui";
import { dateTime } from "@/lib/format";
import { ListFooter, TableWrap, Td, Th, usePaged } from "./shared";

type Row = { id: string; actorUserId: string | null; actorRole: string | null; action: string; entityType: string | null; entityId: string | null; metadata: unknown; ip: string | null; createdAt: string };

export default function Audit() {
  const [action, setAction] = useState("");
  const [applied, setApplied] = useState("");
  const list = usePaged<Row>(`/admin/audit${applied ? `?action=${encodeURIComponent(applied)}` : ""}`);
  return (
    <div className="flex flex-col gap-4">
      <form className="flex gap-3" onSubmit={(e) => { e.preventDefault(); setApplied(action.trim()); }}>
        <div className="flex-1"><TextInput aria-label="Action" placeholder="Filter by action, e.g. user.suspend" value={action} onChange={(e) => setAction(e.target.value)} /></div>
        <Button type="submit">Filter</Button>
      </form>
      <TableWrap>
        <thead><tr><Th>When</Th><Th>Actor</Th><Th>Action</Th><Th>Entity</Th><Th>Details</Th></tr></thead>
        <tbody className="divide-y divide-gray-100 bg-white">
          {list.items.map((r) => (
            <tr key={r.id}>
              <Td className="whitespace-nowrap">{dateTime(r.createdAt)}</Td>
              <Td><span className="text-xs">{r.actorRole ?? "system"}</span><br /><span className="text-xs text-slate-500">{r.actorUserId ?? ""}</span></Td>
              <Td className="font-semibold">{r.action}</Td>
              <Td className="text-xs">{r.entityType} {r.entityId}</Td>
              <Td className="max-w-64 break-words text-xs text-slate-600">{r.metadata ? JSON.stringify(r.metadata) : ""}</Td>
            </tr>
          ))}
        </tbody>
      </TableWrap>
      <ListFooter list={list} />
    </div>
  );
}
