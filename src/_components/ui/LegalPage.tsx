import Link from "next/link";
import React from "react";
import { GRADIENT_BG } from "./index";

export type LegalSection = { heading: string; body: string[] };

/** Static document layout for Terms and Privacy. Readable width, large type, no navigation chrome. */
export default function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}) {
  return (
    <div className="min-h-screen bg-[#F3F4FA] text-[#0B1030]">
      <div className={`${GRADIENT_BG} px-5 pb-10 pt-7`}>
        <div className="mx-auto max-w-3xl">
          <Link href="/register" className="inline-flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-lg font-extrabold text-white">N</span>
            <span className="text-lg font-extrabold tracking-[0.14em] text-white">NOVA</span>
          </Link>
          <h1 className="mt-8 text-3xl font-bold text-white md:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-gray-300">Last updated {updated}</p>
        </div>
      </div>
      <main className="mx-auto -mt-4 max-w-3xl rounded-t-3xl bg-white px-5 py-8 sm:px-10">
        <p className="text-lg leading-relaxed text-slate-700">{intro}</p>
        <nav aria-label="Contents" className="mt-6 rounded-2xl bg-[#F3F4FA] p-4">
          <p className="text-sm font-bold">On this page</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-indigo-700">
            {sections.map((s, i) => (
              <li key={s.heading}>
                <a href={`#s${i + 1}`} className="hover:underline">{s.heading}</a>
              </li>
            ))}
          </ol>
        </nav>
        {sections.map((s, i) => (
          <section key={s.heading} id={`s${i + 1}`} className="mt-8 scroll-mt-6">
            <h2 className="text-xl font-bold">{i + 1}. {s.heading}</h2>
            {s.body.map((p) => (
              <p key={p} className="mt-3 leading-relaxed text-slate-700">{p}</p>
            ))}
          </section>
        ))}
        <div className="mt-10 flex flex-wrap gap-4 border-t border-gray-200 pt-6 text-sm font-bold text-purple-600">
          <Link href="/register">Back to sign up</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </main>
    </div>
  );
}
