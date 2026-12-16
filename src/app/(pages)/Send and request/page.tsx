"use client";

import React, { useMemo, useState } from "react";

/* NOVA "Send and request" page. Tailwind CSS v3+.
   < lg : stacked layout + floating bottom nav
   >= lg: sidebar + form card with a sticky summary panel */

const paths = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  activity: "M4 7h16M4 12h16M4 17h10",
  send: "M7 17 17 7M8 7h9v9",
  request: "M17 7 7 17M16 17H7V8",
  card: "M3 8a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 10h18",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  statements: "M12 4v11M7 11l5 5 5-5M5 20h14",
  shield: "M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z",
  check: "m5 12.5 4.5 4.5L19 7.5",
  alert: "M12 9v4M12 17h.01M10.3 3.9 2.4 17.5A2 2 0 0 0 4.1 20.500h15.800a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z",
} as const;

type IconName = keyof typeof paths;

const Icon = ({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`${className} shrink-0 fill-none stroke-current`}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={paths[name]} />
  </svg>
);

const NAV_HREF: Record<string, string> = {"Home": "/", "Activity": "/Activity", "Send and request": "/Transaction", "Cards": "/Cards", "Statements": "/Statements", "Profile": "/Profile", "Security": "/Security"};

type NavItem = { label: string; icon: IconName; active?: boolean };

const sideItems: NavItem[] = [
  { label: "Home", icon: "home" },
  { label: "Activity", icon: "activity" },
  { label: "Send and request", icon: "send", active: true },
  { label: "Cards", icon: "card" },
  { label: "Statements", icon: "statements" },
  { label: "Profile", icon: "user" },
  { label: "Security", icon: "shield" },
];

type Contact = { id: number; name: string; handle: string; initials: string; tint: string };

const contacts: Contact[] = [
  { id: 1, name: "Sara Ali", handle: "nova.me/sara", initials: "SA", tint: "bg-indigo-100 text-indigo-700" },
  { id: 2, name: "Omar Hassan", handle: "+20 111 234 5678", initials: "OH", tint: "bg-emerald-100 text-emerald-700" },
  { id: 3, name: "Mona Samir", handle: "nova.me/mona", initials: "MS", tint: "bg-orange-100 text-orange-800" },
  { id: 4, name: "Youssef Nabil", handle: "+20 122 987 6543", initials: "YN", tint: "bg-purple-100 text-purple-700" },
];

type Mode = "send" | "request";
type Method = "nova" | "bank";

const BALANCE = 24580.75;
const FEE = 0;
const QUICK = [100, 500, 1000];

const fmt = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Transaction = () => {
  const [mode, setMode] = useState<Mode>("send");
  const [method, setMethod] = useState<Method>("nova");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(1);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const recipient = contacts.find((c) => c.id === selectedId) ?? null;
  const value = parseFloat(amount) || 0;
  const total = value + (mode === "send" ? FEE : 0);
  const overBalance = mode === "send" && total > BALANCE;
  const canContinue = !!recipient && value > 0 && !overBalance;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? contacts.filter((c) => c.name.toLowerCase().includes(q) || c.handle.toLowerCase().includes(q))
      : contacts;
  }, [query]);

  const onAmount = (v: string) => {
    if (/^\d{0,8}(\.\d{0,2})?$/.test(v)) setAmount(v);
  };

  const reset = () => {
    setDone(false);
    setAmount("");
    setNote("");
  };

  const verb = mode === "send" ? "Send" : "Request";

  return (
    <div className="min-h-screen bg-[#F3F4FA] text-[#0B1030] lg:flex">
      {/* Mobile top bar + drawer (below lg) */}
      <div className="sticky top-0 z-20 lg:hidden">
        <div className="flex h-16 items-center justify-between bg-[#0B1030] px-5 text-white">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] font-extrabold">
              N
            </div>
            <span className="font-extrabold tracking-[0.14em]">NOVA</span>
          </div>
          <button
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            className="grid h-11 w-11 place-items-center rounded-xl bg-white/10"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-none stroke-current" strokeWidth={2} strokeLinecap="round">
              <path d={menuOpen ? "M6 6l12 12M18 6 6 18" : "M4 7h16M4 12h16M4 17h16"} />
            </svg>
          </button>
        </div>
        {menuOpen && (
          <nav id="mobile-menu" aria-label="Main" className="absolute inset-x-0 top-16 flex flex-col gap-1 bg-[#0B1030] px-4 pb-4 shadow-xl">
            {sideItems.map((item) => (
              <a
                key={item.label}
                href={NAV_HREF[item.label]}
                aria-current={item.active ? "page" : undefined}
                onClick={() => setMenuOpen(false)}
                className={`flex h-12 items-center gap-3 rounded-2xl px-3.5 text-[15px] font-bold ${
                  item.active ? "bg-white/15 text-white" : "text-[#B6BCE0]"
                }`}
              >
                <Icon name={item.icon} />
                {item.label}
              </a>
            ))}
          </nav>
        )}
      </div>

      {/* Sidebar (desktop) */}
      <aside className="hidden w-64 shrink-0 flex-col gap-1.5 bg-[#0B1030] p-5 lg:flex">
        <div className="flex items-center gap-2.5 px-2 pb-7">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-lg font-extrabold text-white">
            N
          </div>
          <span className="text-lg font-extrabold tracking-[0.14em] text-white">NOVA</span>
        </div>
        {sideItems.map((item) => (
          <a
            key={item.label}
            href={NAV_HREF[item.label]}
            aria-current={item.active ? "page" : undefined}
            className={`flex h-12 items-center gap-3 rounded-2xl px-3.5 text-[15px] font-bold transition-colors ${
              item.active ? "bg-white/15 text-white" : "text-[#B6BCE0] hover:bg-white/10"
            }`}
          >
            <Icon name={item.icon} />
            {item.label}
          </a>
        ))}
      </aside>

      <main className="min-w-0 flex-1 px-4 pb-10 pt-6 sm:px-8 lg:px-9 lg:pt-7">
        <header>
          <p className="text-sm font-semibold text-[#575E80]">Send and request</p>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {mode === "send" ? "Who are you paying?" : "Who owes you?"}
          </h1>
        </header>

        {done ? (
          <section className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-3xl bg-white p-8 text-center shadow-sm">
            <span className="grid h-24 w-24 place-items-center rounded-full bg-emerald-100 text-emerald-700 ring-[14px] ring-emerald-50">
              <Icon name="check" className="h-11 w-11" />
            </span>
            <h2 className="mt-4 text-2xl font-extrabold tracking-tight">
              {mode === "send" ? "Money sent" : "Request sent"}
            </h2>
            <p className="text-[#575E80]">
              <b className="text-[#0B1030] tabular-nums">EGP {fmt(value)}</b>{" "}
              {mode === "send" ? "is on its way to" : "was requested from"} {recipient?.name}.
            </p>
            <button
              onClick={reset}
              className="mt-4 h-14 w-full rounded-2xl bg-gradient-to-br from-[#3D5AFE] to-[#6E45FF] font-bold text-white shadow-[0_10px_24px_rgba(61,90,254,0.35)]"
            >
              Make another
            </button>
          </section>
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
            {/* Form */}
            <section className="flex min-w-0 flex-col gap-6 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
              {/* Send / Request */}
              <div role="tablist" aria-label="Transaction type" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F3F4FA] p-1.5">
                {(["send", "request"] as Mode[]).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    aria-selected={mode === m}
                    onClick={() => setMode(m)}
                    className={`flex h-12 items-center justify-center gap-2 rounded-xl text-[15px] font-bold transition-colors ${
                      mode === m ? "bg-[#0B1030] text-white shadow-sm" : "text-[#3C4268] hover:bg-white"
                    }`}
                  >
                    <Icon name={m === "send" ? "send" : "request"} />
                    {m === "send" ? "Send" : "Request"}
                  </button>
                ))}
              </div>

              {/* Method */}
              <div className="flex gap-2">
                {(["nova", "bank"] as Method[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMethod(m)}
                    aria-pressed={method === m}
                    className={`h-11 rounded-[14px] px-4 text-sm font-bold ${
                      method === m ? "bg-[#EEF1FF] text-[#2A3FD6]" : "bg-[#F3F4FA] text-[#3C4268]"
                    }`}
                  >
                    {m === "nova" ? "NOVA contact" : "Bank account"}
                  </button>
                ))}
              </div>

              {method === "nova" ? (
                <div>
                  <label htmlFor="search" className="mb-2 block text-[13px] font-bold text-[#3C4268]">
                    Recipient
                  </label>
                  <div className="flex h-14 items-center gap-2.5 rounded-2xl border-[1.5px] border-[#E1E4F0] bg-[#F3F4FA] px-4 text-[#575E80] focus-within:border-[#3D5AFE] focus-within:bg-white">
                    <Icon name="search" />
                    <input
                      id="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search by name, phone or NOVA ID"
                      className="min-w-0 flex-1 bg-transparent font-semibold text-[#0B1030] outline-none placeholder:text-[#575E80]"
                    />
                  </div>
                  <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
                    {filtered.map((c) => {
                      const on = c.id === selectedId;
                      return (
                        <li key={c.id}>
                          <button
                            onClick={() => setSelectedId(c.id)}
                            aria-pressed={on}
                            className={`flex w-full items-center gap-3 rounded-2xl border-[1.5px] p-2.5 pr-4 text-left transition-colors ${
                              on ? "border-[#3D5AFE] bg-[#EEF1FF]" : "border-[#E1E4F0] bg-white hover:bg-[#F7F8FD]"
                            }`}
                          >
                            <span className={`grid h-11 w-11 place-items-center rounded-full text-sm font-extrabold ${c.tint}`}>
                              {c.initials}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-bold">{c.name}</span>
                              <span className="block truncate text-[13px] font-medium text-[#575E80]">{c.handle}</span>
                            </span>
                            {on && <Icon name="check" className="h-5 w-5 text-[#2A3FD6]" />}
                          </button>
                        </li>
                      );
                    })}
                    {filtered.length === 0 && (
                      <li className="text-sm font-semibold text-[#575E80]">No contacts match “{query}”.</li>
                    )}
                  </ul>
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field id="iban" label="IBAN or account number" placeholder="EG00 0000 0000 0000" />
                  <Field id="holder" label="Account holder" placeholder="Full name" />
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="amount" className="mb-2 block text-[13px] font-bold text-[#3C4268]">
                    Amount (EGP)
                  </label>
                  <input
                    id="amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => onAmount(e.target.value)}
                    placeholder="0.00"
                    aria-invalid={overBalance}
                    className={`h-14 w-full rounded-2xl border-[1.5px] bg-[#F3F4FA] px-4 text-[22px] font-extrabold tabular-nums outline-none focus:bg-white ${
                      overBalance ? "border-[#E5484D]" : "border-[#E1E4F0] focus:border-[#3D5AFE]"
                    }`}
                  />
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {QUICK.map((q) => (
                      <button
                        key={q}
                        onClick={() => onAmount(String((value || 0) + q))}
                        className="h-10 rounded-full border-[1.5px] border-[#E1E4F0] bg-white px-4 text-sm font-bold text-[#3C4268] hover:bg-[#F7F8FD]"
                      >
                        +{q.toLocaleString("en-US")}
                      </button>
                    ))}
                    {mode === "send" && (
                      <button
                        onClick={() => onAmount(String(BALANCE))}
                        className="h-10 rounded-full border-[1.5px] border-[#E1E4F0] bg-white px-4 text-sm font-bold text-[#3C4268] hover:bg-[#F7F8FD]"
                      >
                        Max
                      </button>
                    )}
                  </div>
                  {overBalance && (
                    <p role="alert" className="mt-2 flex items-center gap-1.5 text-[13px] font-bold text-[#B3263F]">
                      <Icon name="alert" className="h-4 w-4" />
                      That&apos;s more than your available balance.
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="note" className="mb-2 block text-[13px] font-bold text-[#3C4268]">
                    Note (optional)
                  </label>
                  <input
                    id="note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={60}
                    placeholder="What's it for?"
                    className="h-14 w-full rounded-2xl border-[1.5px] border-[#E1E4F0] bg-[#F3F4FA] px-4 font-semibold outline-none focus:border-[#3D5AFE] focus:bg-white"
                  />
                </div>
              </div>
            </section>

            {/* Summary */}
            <aside className="rounded-3xl bg-white p-5 shadow-sm sm:p-6 lg:sticky lg:top-7">
              <h2 className="mb-3 text-lg font-extrabold">{verb} summary</h2>
              {recipient ? (
                <div className="flex items-center gap-3 pb-3.5">
                  <span className={`grid h-12 w-12 place-items-center rounded-full font-extrabold ${recipient.tint}`}>
                    {recipient.initials}
                  </span>
                  <div>
                    <p className="font-extrabold">{recipient.name}</p>
                    <p className="text-[13px] font-medium text-[#575E80]">{recipient.handle}</p>
                  </div>
                </div>
              ) : (
                <p className="pb-3.5 text-sm font-semibold text-[#575E80]">Choose a recipient to continue.</p>
              )}
              <Row label={mode === "send" ? "From" : "Into"} value="Wallet •••• 4821" />
              <Row label="Amount" value={`EGP ${fmt(value)}`} />
              <Row label="Fee" value={`EGP ${fmt(FEE)}`} />
              <Row label="Arrives" value="Instantly" accent />
              {mode === "send" && <Row label="Available" value={`EGP ${fmt(BALANCE)}`} />}
              <button
                disabled={!canContinue}
                onClick={() => setDone(true)}
                className="mt-4 flex h-14 w-full items-center justify-center rounded-2xl bg-gradient-to-br from-[#3D5AFE] to-[#6E45FF] font-bold text-white shadow-[0_10px_24px_rgba(61,90,254,0.35)] transition disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#C9CEEA] disabled:text-[#3C4268] disabled:shadow-none"
              >
                {mode === "send" ? "Review and send" : "Send request"}
              </button>
            </aside>
          </div>
        )}
      </main>

    </div>
  );
};

type FieldProps = { id: string; label: string; placeholder: string };

const Field = ({ id, label, placeholder }: FieldProps) => (
  <div>
    <label htmlFor={id} className="mb-2 block text-[13px] font-bold text-[#3C4268]">
      {label}
    </label>
    <input
      id={id}
      placeholder={placeholder}
      className="h-14 w-full rounded-2xl border-[1.5px] border-[#E1E4F0] bg-[#F3F4FA] px-4 font-semibold outline-none focus:border-[#3D5AFE] focus:bg-white"
    />
  </div>
);

const Row = ({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) => (
  <div className="flex items-center justify-between border-t border-[#EEF0F8] py-3.5 text-[15px]">
    <span className="font-semibold text-[#575E80]">{label}</span>
    <b className={`tabular-nums ${accent ? "text-emerald-700" : ""}`}>{value}</b>
  </div>
);

export default Transaction;