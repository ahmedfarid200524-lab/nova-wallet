import Link from "next/link";
import React from "react";
import { GRADIENT_BG } from "./index";

/** Navy gradient header + white sheet, matching the register page. Used by pages shown before sign-in. */
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className={`flex min-h-screen flex-col ${GRADIENT_BG}`}>
      <header className="mx-auto w-full max-w-md px-5 pb-6 pt-7">
        <Link href="/login" className="inline-flex items-center gap-2.5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-lg font-extrabold text-white">
            N
          </span>
          <span className="text-lg font-extrabold tracking-[0.14em] text-white">NOVA</span>
        </Link>
      </header>
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col rounded-t-3xl bg-white p-6 text-[#0B1030]">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="mt-2 text-gray-600">{subtitle}</p>}
        <div className="mt-5 flex flex-1 flex-col">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-gray-600">{footer}</div>}
      </section>
    </div>
  );
}
