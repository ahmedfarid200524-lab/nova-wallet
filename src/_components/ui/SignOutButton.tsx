"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";

export default function SignOutButton({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const out = async () => {
    setBusy(true);
    try {
      await api("/auth/logout", { method: "POST", body: {} });
    } catch {
      /* the cookie may already be gone; go to login either way */
    }
    router.replace("/login");
    router.refresh();
  };
  return (
    <button type="button" onClick={out} disabled={busy} className={className}>
      {children}
    </button>
  );
}
