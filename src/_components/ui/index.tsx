"use client";

import Link from "next/link";
import React from "react";
import { STATUS_STYLE } from "@/lib/format";

/** Shared building blocks for the NOVA pages. They follow the existing design: navy #0B1030, page #F3F4FA, rounded white cards. */

export const GRADIENT_BG =
  "bg-[#0F1850] bg-[radial-gradient(circle_at_95%_0%,rgba(138,92,255,0.9),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(61,90,254,0.8),transparent_60%)]";

export const INPUT =
  "w-full rounded-xl border-2 border-gray-300 bg-gray-200 p-3 outline-none transition focus:border-purple-600 disabled:opacity-60";

export function PageShell({
  title,
  subtitle,
  back,
  actions,
  children,
  narrow = true,
}: {
  title: string;
  subtitle?: string;
  back?: { href: string; label?: string };
  actions?: React.ReactNode;
  children: React.ReactNode;
  narrow?: boolean;
}) {
  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10 lg:pt-7">
      <div className={`mx-auto w-full ${narrow ? "max-w-2xl" : "max-w-6xl"}`}>
        {back && (
          <Link
            href={back.href}
            className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-indigo-700 hover:underline"
          >
            <i className="fa-solid fa-chevron-left text-xs" aria-hidden="true" />
            {back.label ?? "Back"}
          </Link>
        )}
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
          {actions}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Card({
  children,
  className = "",
  as: Tag = "section",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "section" | "div" | "form";
}) {
  return <Tag className={`rounded-3xl bg-white p-5 shadow-sm sm:p-6 ${className}`}>{children}</Tag>;
}

export function Field({
  label,
  id,
  error,
  hint,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-sm font-medium text-red-600">
          {error}
        </p>
      ) : (
        hint && <p className="text-sm text-slate-500">{hint}</p>
      )}
    </div>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement> & { invalid?: boolean }) {
  const { invalid, className = "", ...rest } = props;
  return <input {...rest} aria-invalid={invalid || undefined} className={`${INPUT} ${invalid ? "!border-red-500" : ""} ${className}`} />;
}

export function Button({
  children,
  variant = "primary",
  loading,
  className = "",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; loading?: boolean }) {
  const styles = {
    primary: `${GRADIENT_BG} text-white hover:brightness-110`,
    secondary: "bg-white text-[#2A3FD6] ring-1 ring-gray-200 hover:bg-[#F7F8FD]",
    danger: "bg-red-600 text-white hover:bg-red-700",
    ghost: "bg-transparent text-indigo-700 hover:bg-indigo-50",
  }[variant];
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-60 ${styles} ${className}`}
    >
      {loading && <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function LinkButton({
  href,
  children,
  variant = "primary",
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
}) {
  const styles = variant === "primary" ? `${GRADIENT_BG} text-white hover:brightness-110` : "bg-white text-[#2A3FD6] ring-1 ring-gray-200 hover:bg-[#F7F8FD]";
  return (
    <Link href={href} className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-5 py-3 text-sm font-bold transition ${styles} ${className}`}>
      {children}
    </Link>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "success" | "info"; children: React.ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-700 ring-red-200",
    success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    info: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  }[kind];
  return (
    <div role={kind === "error" ? "alert" : "status"} className={`rounded-2xl px-4 py-3 text-sm font-medium ring-1 ${styles}`}>
      {children}
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold capitalize ${STATUS_STYLE[status] ?? "bg-slate-200 text-slate-700"}`}>
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-2xl bg-slate-200 ${className}`} />;
}

export function LoadingCards({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading" className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-20" />
      ))}
    </div>
  );
}

export function EmptyState({ icon = "fa-inbox", title, children }: { icon?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-indigo-50 text-xl text-indigo-600">
        <i className={`fa-solid ${icon}`} aria-hidden="true" />
      </span>
      <p className="font-bold">{title}</p>
      {children && <div className="max-w-sm text-sm text-slate-500">{children}</div>}
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card>
      <div className="flex flex-col items-start gap-3">
        <Alert>{message}</Alert>
        {onRetry && (
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
    </Card>
  );
}

export function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-gray-100 py-3 last:border-0">
      <dt className="text-sm text-slate-500">{label}</dt>
      <dd className="text-right text-sm font-semibold break-all">{children}</dd>
    </div>
  );
}

/** Two-tab switch used by Add money / Withdraw. */
export function TabLinks({ tabs, current }: { tabs: { href: string; label: string }[]; current: string }) {
  return (
    <div role="tablist" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-white p-1 shadow-sm">
      {tabs.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          role="tab"
          aria-selected={t.href === current}
          className={`rounded-xl py-3 text-center text-sm font-bold transition ${t.href === current ? `${GRADIENT_BG} text-white` : "text-slate-600 hover:bg-slate-100"}`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}
