"use client";

import React, { useState } from "react";

/* NOVA "Statements" page. Tailwind CSS v3+.
   - Monthly overview + 6-month chart
   - Downloadable statements (CSV works client-side; PDF is wired to onDownloadPdf)
   - Custom date range export
   Phones: stacked. lg+: overview on the left, statements on the right. */

type Statement = {
  id: string;
  year: number;
  month: string;
  count: number;
  range: string;
  moneyIn: number;
  moneyOut: number;
};

const statements: Statement[] = [
  { id: "2026-12", year: 2026, month: "December 2026", count: 12, range: "Current month", moneyIn: 32400, moneyOut: 8240 },
  { id: "2026-11", year: 2026, month: "November 2026", count: 38, range: "01–30 Nov", moneyIn: 28900, moneyOut: 9100 },
  { id: "2026-10", year: 2026, month: "October 2026", count: 42, range: "01–31 Oct", moneyIn: 31200, moneyOut: 10400 },
  { id: "2026-09", year: 2026, month: "September 2026", count: 35, range: "01–30 Sep", moneyIn: 25000, moneyOut: 8700 },
  { id: "2026-08", year: 2026, month: "August 2026", count: 40, range: "01–31 Aug", moneyIn: 29800, moneyOut: 9600 },
  { id: "2026-07", year: 2026, month: "July 2026", count: 33, range: "01–31 Jul", moneyIn: 27500, moneyOut: 7900 },
  { id: "2025-12", year: 2025, month: "December 2025", count: 36, range: "01–31 Dec", moneyIn: 24000, moneyOut: 8800 },
  { id: "2025-11", year: 2025, month: "November 2025", count: 31, range: "01–30 Nov", moneyIn: 22500, moneyOut: 7600 },
];

const chartMonths = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const chart = [...statements.filter((s) => s.year === 2026)].reverse();

type Format = "pdf" | "csv";

const fmt = (n: number) => n.toLocaleString("en-US");

const Icon = ({ d, className = "h-5 w-5" }: { d: string; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`${className} shrink-0 fill-none stroke-current`}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const DOWNLOAD = "M12 4v11M7 11l5 5 5-5M5 20h14";

const toCsv = (s: Statement) =>
  [
    "Statement,Period,Transactions,Money in (EGP),Money out (EGP)",
    `"${s.month}","${s.range}",${s.count},${s.moneyIn},${s.moneyOut}`,
  ].join("\n");

const saveFile = (name: string, content: string, type: string) => {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

const Statements = () => {
  const [year, setYear] = useState<number>(2026);
  const [format, setFormat] = useState<Format>("pdf");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");

  const years = Array.from(new Set(statements.map((s) => s.year)));
  const list = statements.filter((s) => s.year === year);
  const current = statements[0];
  const maxVal = Math.max(...chart.flatMap((s) => [s.moneyIn, s.moneyOut]));
  const badRange = !!from && !!to && from > to;

  // TODO: replace with a real call to your statements API / PDF generator.
  const onDownloadPdf = (s: Statement) => {
    setMessage(`Preparing PDF for ${s.month}…`);
  };

  const download = (s: Statement) => {
    if (format === "csv") {
      saveFile(`nova-statement-${s.id}.csv`, toCsv(s), "text/csv");
      setMessage(`${s.month} downloaded as CSV.`);
    } else {
      onDownloadPdf(s);
    }
  };

  const requestRange = () => {
    if (!from || !to || badRange) return;
    setMessage(`Statement for ${from} to ${to} requested. We'll notify you when it's ready.`);
  };

  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10 lg:pt-7">
      <div className="mx-auto max-w-[1200px]">
        <header>
          <p className="text-sm font-semibold text-[#575E80]">Track patterns and export a statement whenever you need</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Your financial history</h1>
        </header>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start">
          {/* Left: overview */}
          <div className="flex min-w-0 flex-col gap-5">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-3xl bg-white p-4 shadow-sm sm:p-5">
                <p className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-emerald-700">
                  <Icon d="M17 7 7 17M16 17H7V8" className="h-4 w-4" />
                  MONEY IN
                </p>
                <p className="mt-2 text-xl font-extrabold tabular-nums tracking-tight sm:text-2xl">EGP {fmt(current.moneyIn)}</p>
                <p className="text-xs font-semibold text-[#575E80]">December 2026</p>
              </div>
              <div className="rounded-3xl bg-white p-4 shadow-sm sm:p-5">
                <p className="flex items-center gap-1.5 text-xs font-extrabold tracking-wider text-rose-700">
                  <Icon d="M7 17 17 7M8 7h9v9" className="h-4 w-4" />
                  MONEY OUT
                </p>
                <p className="mt-2 text-xl font-extrabold tabular-nums tracking-tight sm:text-2xl">EGP {fmt(current.moneyOut)}</p>
                <p className="text-xs font-semibold text-[#575E80]">December 2026</p>
              </div>
            </div>

            {/* Chart */}
            <section className="rounded-3xl bg-white p-5 shadow-sm" aria-labelledby="chart-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="chart-title" className="font-extrabold">Last 6 months</h2>
                <p className="flex items-center gap-3 text-xs font-bold text-[#575E80]">
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#3D5AFE]" />In</span>
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-sm bg-[#C9CEEA]" />Out</span>
                </p>
              </div>
              <div className="mt-4 flex h-32 items-end gap-2 sm:gap-3" role="img" aria-label="Money in and out for the last six months">
                {chart.map((s, i) => (
                  <div key={s.id} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                    <div className="flex h-full w-full items-end gap-[3px]">
                      <div className="w-full rounded-t-md bg-[#3D5AFE]" style={{ height: `${(s.moneyIn / maxVal) * 100}%` }} title={`In: EGP ${fmt(s.moneyIn)}`} />
                      <div className="w-full rounded-t-md bg-[#C9CEEA]" style={{ height: `${(s.moneyOut / maxVal) * 100}%` }} title={`Out: EGP ${fmt(s.moneyOut)}`} />
                    </div>
                    <span className={`text-[11px] font-bold ${i === chart.length - 1 ? "text-[#0B1030]" : "text-[#575E80]"}`}>
                      {chartMonths[i]}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Custom range */}
            <section className="rounded-3xl bg-white p-5 shadow-sm" aria-labelledby="range-title">
              <h2 id="range-title" className="font-extrabold">Custom date range</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="from" className="mb-1.5 block text-[13px] font-bold text-[#3C4268]">From</label>
                  <input id="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label htmlFor="to" className="mb-1.5 block text-[13px] font-bold text-[#3C4268]">To</label>
                  <input id="to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={inputCls} />
                </div>
              </div>
              {badRange && (
                <p role="alert" className="mt-2 text-[13px] font-bold text-[#B3263F]">The end date must be after the start date.</p>
              )}
              <button
                onClick={requestRange}
                disabled={!from || !to || badRange}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-br from-[#3D5AFE] to-[#6E45FF] font-bold text-white shadow-[0_10px_24px_rgba(61,90,254,0.3)] transition disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#C9CEEA] disabled:text-[#3C4268] disabled:shadow-none"
              >
                <Icon d={DOWNLOAD} />
                Request statement
              </button>
            </section>
          </div>

          {/* Right: monthly statements */}
          <section className="min-w-0 rounded-3xl bg-white p-4 shadow-sm sm:p-6" aria-labelledby="stmts-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="stmts-title" className="text-xs font-extrabold tracking-[0.08em] text-[#575E80]">MONTHLY STATEMENTS</h2>
              <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="File format" className="flex rounded-full bg-[#F3F4FA] p-1">
                  {(["pdf", "csv"] as Format[]).map((f) => (
                    <button
                      key={f}
                      onClick={() => setFormat(f)}
                      aria-pressed={format === f}
                      className={`h-9 rounded-full px-4 text-xs font-extrabold uppercase transition-colors ${
                        format === f ? "bg-[#0B1030] text-white" : "text-[#3C4268]"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <label className="sr-only" htmlFor="year">Year</label>
                <select
                  id="year"
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="h-11 rounded-full border-[1.5px] border-[#E1E4F0] bg-white px-4 text-sm font-bold outline-none focus:border-[#3D5AFE]"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </div>

            <ul className="mt-2">
              {list.map((s) => (
                <li key={s.id} className="flex min-h-[76px] items-center gap-3 border-b border-[#EEF0F8] last:border-b-0 sm:gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#E3E8FF] text-[#2A3FD6]">
                    <Icon d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{s.month}</p>
                    <p className="truncate text-[13px] font-medium text-[#575E80]">
                      {s.count} transactions · {s.range}
                    </p>
                  </div>
                  <button
                    onClick={() => download(s)}
                    aria-label={`Download ${s.month} statement as ${format.toUpperCase()}`}
                    className="flex h-11 shrink-0 items-center gap-2 rounded-2xl bg-[#E3E8FF] px-3.5 text-sm font-bold text-[#2A3FD6] hover:bg-[#D6DDFF] sm:px-4"
                  >
                    <Icon d={DOWNLOAD} />
                    <span className="hidden sm:inline">Download {format.toUpperCase()}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <p role="status" aria-live="polite" className={`mt-4 text-sm font-bold text-[#2A3FD6] ${message ? "" : "sr-only"}`}>
          {message}
        </p>
      </div>
    </div>
  );
};

const inputCls =
  "h-12 w-full rounded-2xl border-[1.5px] border-[#E1E4F0] bg-[#F3F4FA] px-4 font-semibold text-[#0B1030] outline-none focus:border-[#3D5AFE] focus:bg-white";

export default Statements;