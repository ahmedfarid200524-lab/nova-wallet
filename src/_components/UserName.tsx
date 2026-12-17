"use client";

import { useSyncExternalStore } from "react";
import type { Me } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { initials } from "@/lib/format";

/** Small client pieces so server-rendered pages can show the signed-in user. */
export function UserField({ field }: { field: "name" | "firstName" | "email" | "initials" }) {
  const { data } = useApi<Me>("/me");
  if (!data) return <span className="inline-block h-[1em] w-24 animate-pulse rounded bg-slate-200 align-middle" aria-hidden="true" />;
  if (field === "email") return <>{data.email}</>;
  if (field === "initials") return <>{initials(data.name)}</>;
  if (field === "firstName") return <>{data.name.trim().split(/\s+/)[0]}</>;
  return <>{data.name}</>;
}

const noop = () => () => {};
const useClientValue = (get: () => string) => useSyncExternalStore(noop, get, () => "");

export function Greeting() {
  const part = useClientValue(() => {
    const h = new Date().getHours();
    return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  });
  return (
    <>
      {part || "Hello"}, <UserField field="firstName" />
    </>
  );
}

export function TodayLabel() {
  const text = useClientValue(() => new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }));
  return <span suppressHydrationWarning>{text || "\u00A0"}</span>;
}
