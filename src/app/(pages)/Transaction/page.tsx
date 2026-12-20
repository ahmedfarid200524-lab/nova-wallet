"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api, ApiClientError, messageOf, type Tx, type WalletView } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useIntentKey } from "@/lib/useIntentKey";

/* NOVA "Send money" page. Tailwind CSS v3+.
   Four steps, as in the design:
   1 Recipient -> 2 Amount (keypad) -> 3 Review (+ note) -> 4 Success
   Phones: one step at a time with a full-width action button.
   lg+: the same steps beside a sticky transfer summary. */

type Contact = { id: string; name: string; handle: string; initials: string; tint: string };

type Method = "nova" | "bank";
type Step = 1 | 2 | 3 | 4;

const FEE = 0;
const STEPS = ["Recipient", "Amount", "Review"];
const TITLES: Record<Step, string> = {
  1: "Who are you paying?",
  2: "How much?",
  3: "Review your transfer",
  4: "Money sent",
};
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "del"];
const QUICK = [100, 500];

const fmt = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Icon = ({ d, className = "h-5 w-5", stroke = 2 }: { d: string; className?: string; stroke?: number }) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className={`${className} shrink-0 fill-none stroke-current`}
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const P = {
  check: "m5 12.5 4.5 4.5L19 7.5",
  back: "m15 6-6 6 6 6",
  chevron: "m9 6 6 6-6 6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  del: "M21 6H9l-6 6 6 6h12zM13 10l4 4M17 10l-4 4",
  share: "M12 3v12M8 7l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7",
};

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

const Transaction = () => {
  const wallet = useApi<WalletView>("/wallet");
  const BALANCE = wallet.data?.balance ?? 0;
  const perTx = wallet.data?.limits.perTransaction ?? Infinity;
  const [step, setStep] = useState<Step>(1);
  const [method, setMethod] = useState<Method>("nova");
    const [query, setQuery] = useState("");
  const [found, setFound] = useState<Contact | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupErr, setLookupErr] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ id: string; phoneHint?: string; devCode?: string } | null>(null);
  const [code, setCode] = useState("");
  const [sentTx, setSentTx] = useState<Tx | null>(null);
  const [newBalance, setNewBalance] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [shareMsg, setShareMsg] = useState("");

  const recipient: Contact | null = method === "nova" ? found : null;

  const value = parseFloat(amount) || 0;
  const overBalance = value + FEE > BALANCE;
  const overLimit = value > perTx;
  const amountOk = value > 0 && !overBalance && !overLimit && !!wallet.data;

  const key = useIntentKey(`${found?.id}|${value}|${note}`);

  const find = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = query.trim();
    if (q.length < 3 || lookupBusy) return;
    setLookupBusy(true);
    setLookupErr("");
    setFound(null);
    try {
      const r = await api<{ walletId: string; name: string; phoneHint: string }>("/transfers/lookup", { body: { to: q } });
      setFound({ id: r.walletId, name: r.name, handle: r.phoneHint, initials: initialsOf(r.name), tint: "bg-indigo-100 text-indigo-700" });
    } catch (err) {
      setLookupErr(messageOf(err));
    } finally {
      setLookupBusy(false);
    }
  };

  const onAmount = (v: string) => {
    if (/^\d{0,8}(\.\d{0,2})?$/.test(v)) setAmount(v);
  };

  const press = (k: string) => {
    if (k === "del") return setAmount((a) => a.slice(0, -1));
    if (k === ".") return setAmount((a) => (a.includes(".") ? a : (a || "0") + "."));
    setAmount((a) => {
      const next = (a === "0" ? "" : a) + k;
      return /^\d{0,8}(\.\d{0,2})?$/.test(next) ? next : a;
    });
  };

  const canContinue = step === 1 ? !!recipient : step === 2 ? amountOk : step === 3 ? !!recipient && amountOk : true;

  const start = async () => {
    if (!found || !amountOk || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ transaction: Tx; challenge: { phoneHint?: string; devCode?: string } | null }>("/transfers", {
        body: { to: query.trim() || found.handle, amount: value, ...(note.trim() ? { note: note.trim() } : {}) },
        idempotencyKey: key.get(),
      });
      if (r.transaction.status === "completed") {
        finish(r.transaction);
      } else {
        setPending({ id: r.transaction.id, phoneHint: r.challenge?.phoneHint, devCode: r.challenge?.devCode });
        setCode("");
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status !== 0 && err.status < 500) key.reset();
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const finish = (t: Tx) => {
    key.reset();
    setSentTx(t);
    setPending(null);
    setStep(4);
    void wallet.reload().then(() => undefined);
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pending || code.length !== 6 || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ transaction: Tx; balance: number }>(`/transfers/${pending.id}/confirm`, { body: { code } });
      setNewBalance(r.balance);
      finish(r.transaction);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (!pending) return;
    setError("");
    try {
      const r = await api<{ phoneHint?: string; devCode?: string }>(`/transfers/${pending.id}/resend-otp`, { method: "POST" });
      setPending({ ...pending, phoneHint: r.phoneHint, devCode: r.devCode });
      setCode("");
    } catch (err) {
      setError(messageOf(err));
    }
  };

  const cancelPending = async () => {
    if (pending) await api(`/transfers/${pending.id}/cancel`, { method: "POST" }).catch(() => undefined);
    key.reset();
    setPending(null);
    setCode("");
    setError("");
  };

  const next = () => {
    if (!canContinue) return;
    if (step === 3) return void start();
    if (step < 4) setStep((s) => (s + 1) as Step);
  };

  const back = () => setStep((s) => (s > 1 ? ((s - 1) as Step) : s));

  const pickContact = () => {
    setStep(2);
  };

  const restart = () => {
    setStep(1);
    setFound(null);
    setLookupErr("");
    setError("");
    setPending(null);
    setSentTx(null);
    setNewBalance(null);
    void wallet.reload();
    setAmount("");
    setNote("");
    setShareMsg("");
  };

  const shareReceipt = async () => {
    const text = `NOVA receipt: EGP ${fmt(value)} sent to ${recipient?.name}${sentTx ? ` (ref ${sentTx.id})` : ""}.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "NOVA receipt", text });
      } else {
        await navigator.clipboard.writeText(text);
        setShareMsg("Receipt copied to clipboard.");
      }
    } catch {
      /* user cancelled */
    }
  };

  const actionLabel = step === 1 ? "Continue" : step === 2 ? "Review transfer" : "Confirm and send";

  /* ---------- Step 4: success ---------- */
  if (step === 4) {
    return (
      <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-16 text-[#0B1030] sm:px-8 lg:pb-10">
        <section className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-3xl bg-white p-6 text-center shadow-sm sm:p-8">
          <span className="grid h-24 w-24 place-items-center rounded-full bg-emerald-100 text-emerald-700 ring-[14px] ring-emerald-50">
            <Icon d={P.check} className="h-11 w-11" stroke={2.6} />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">Money sent</h1>
          <p className="text-[#575E80]">
            <b className="tabular-nums text-[#0B1030]">EGP {fmt(value)}</b> has been sent to
            <br />
            {recipient?.name}.
          </p>
          {newBalance !== null && (
            <p className="text-sm font-semibold text-[#575E80]">
              New balance: <b className="tabular-nums text-[#0B1030]">EGP {fmt(newBalance)}</b>
            </p>
          )}
          <div className="mt-4 flex w-full flex-col gap-3">
            <button
              onClick={shareReceipt}
              className="flex h-14 items-center justify-center gap-2 rounded-2xl border-[1.5px] border-[#E1E4F0] bg-white font-bold text-[#2A3FD6] hover:bg-[#F7F8FD]"
            >
              <Icon d={P.share} />
              Share receipt
            </button>
            <Link
              href="/"
              onClick={restart}
              className="flex h-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3D5AFE] to-[#6E45FF] font-bold text-white shadow-[0_10px_24px_rgba(61,90,254,0.35)]"
            >
              Back to home
            </Link>
            <button onClick={restart} className="h-11 text-sm font-bold text-[#2A3FD6]">
              Send another
            </button>
          </div>
          <p role="status" aria-live="polite" className="min-h-5 text-sm font-semibold text-[#575E80]">
            {shareMsg}
          </p>
        </section>
      </div>
    );
  }

  /* ---------- Steps 1 to 3 ---------- */
  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10">
      <div className="mx-auto max-w-[1280px]">
        <header className="flex items-start gap-3">
          {step > 1 && (
            <button
              onClick={back}
              aria-label="Back"
              className="mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white shadow-sm hover:bg-[#F7F8FD]"
            >
              <Icon d={P.back} />
            </button>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#575E80]">Send money</p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">{TITLES[step]}</h1>
          </div>
        </header>

        {/* Stepper */}
        <ol className="mt-6 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-sm font-bold" aria-label="Progress">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const state = n < step ? "done" : n === step ? "current" : "todo";
            return (
              <React.Fragment key={label}>
                <li aria-current={state === "current" ? "step" : undefined} className="flex items-center gap-2">
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-full text-[13px] ${
                      state === "todo" ? "bg-[#E1E4F0] text-[#575E80]" : "bg-[#3D5AFE] text-white"
                    }`}
                  >
                    {state === "done" ? <Icon d={P.check} className="h-4 w-4" stroke={2.6} /> : n}
                  </span>
                  <span className={state === "current" ? "text-[#2A3FD6]" : state === "done" ? "text-[#0B1030]" : "text-[#575E80]"}>
                    {label}
                  </span>
                </li>
                {i < STEPS.length - 1 && (
                  <li aria-hidden="true" className={`h-0.5 w-8 sm:w-10 ${n < step ? "bg-[#3D5AFE]" : "bg-[#C9CEEA]"}`} />
                )}
              </React.Fragment>
            );
          })}
        </ol>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
          {/* ---------- Main card ---------- */}
          <section className="flex min-w-0 flex-col gap-6 rounded-3xl bg-white p-5 shadow-sm sm:p-7">
            {/* STEP 1: recipient */}
            {step === 1 && (
              <>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  {(["nova", "bank"] as Method[]).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMethod(m)}
                      aria-pressed={method === m}
                      className={`h-12 rounded-[14px] px-4 text-sm font-bold sm:h-11 ${
                        method === m ? "bg-[#0B1030] text-white" : "bg-[#F3F4FA] text-[#3C4268] hover:bg-[#E9EBF6]"
                      }`}
                    >
                      {m === "nova" ? "NOVA contact" : "Bank account"}
                    </button>
                  ))}
                </div>

                {method === "nova" ? (
                  <form onSubmit={find} className="flex flex-col gap-4">
                    <div>
                      <label htmlFor="recipient-search" className="mb-2 block text-[13px] font-bold text-[#3C4268]">
                        Phone number, NOVA ID or wallet ID
                      </label>
                      <div className="flex h-14 items-center gap-2.5 rounded-2xl border-[1.5px] border-[#E1E4F0] bg-[#F3F4FA] px-4 text-[#575E80] focus-within:border-[#3D5AFE] focus-within:bg-white">
                        <Icon d={P.search} />
                        <input
                          id="recipient-search"
                          value={query}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setFound(null);
                            setLookupErr("");
                          }}
                          placeholder="01012345678 or nova.me/sara"
                          className="min-w-0 flex-1 bg-transparent font-semibold text-[#0B1030] outline-none placeholder:text-[#575E80]"
                        />
                      </div>
                    </div>
                    <button type="submit" disabled={query.trim().length < 3 || lookupBusy} className={primaryBtn}>
                      {lookupBusy ? "Searching…" : "Find recipient"}
                    </button>
                    {lookupErr && (
                      <p role="alert" className="text-sm font-bold text-[#B3263F]">
                        {lookupErr}
                      </p>
                    )}
                    {found && (
                      <button
                        type="button"
                        onClick={pickContact}
                        className="flex min-h-[68px] w-full items-center gap-3.5 rounded-[20px] border-[1.5px] border-[#3D5AFE] bg-[#EEF1FF] px-3.5 py-2.5 text-left"
                      >
                        <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-full font-extrabold ${found.tint}`}>{found.initials}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-bold">{found.name}</span>
                          <span className="block truncate text-[13px] font-medium text-[#575E80]">{found.handle}</span>
                        </span>
                        <Icon d={P.chevron} className="h-5 w-5 text-[#8A90B2]" />
                      </button>
                    )}
                  </form>
                ) : (
                  <div className="flex flex-col items-start gap-3">
                    <p className="text-[15px] font-medium text-[#575E80]">
                      To send money to a bank account, withdraw it to the account&apos;s IBAN.
                    </p>
                    <Link href="/Withdraw" className="flex h-12 items-center rounded-2xl bg-[#0B1030] px-5 text-sm font-bold text-white">
                      Go to Withdraw
                    </Link>
                  </div>
                )}
              </>
            )}

            {/* STEP 2: amount */}
            {step === 2 && recipient && (
              <>
                <div className="flex items-center gap-3 rounded-[20px] bg-[#F7F8FD] px-3.5 py-2.5">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-extrabold ${recipient.tint}`}>
                    {recipient.initials}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-bold">To {recipient.name}</span>
                  <span className="text-xs font-bold text-emerald-700">Instant</span>
                </div>

                <div className="text-center">
                  <p className="break-all text-5xl font-extrabold leading-tight tracking-tight tabular-nums sm:text-6xl">
                    <span className="mr-1.5 text-xl font-bold text-[#575E80] sm:text-2xl">EGP</span>
                    <span className={overBalance ? "text-[#B3263F]" : ""}>{amount === "" ? "0" : amount}</span>
                  </p>
                  <p className="mt-1.5 text-[13px] font-semibold text-[#575E80]">
                    Available EGP {fmt(BALANCE)} · Fee EGP {fmt(FEE)}
                  </p>
                  {overLimit && !overBalance && (
                    <p role="alert" className="mt-2 text-[13px] font-bold text-[#B3263F]">
                      The most you can send at once is EGP {fmt(perTx)}.
                    </p>
                  )}
                  {overBalance && (
                    <p role="alert" className="mt-2 text-[13px] font-bold text-[#B3263F]">
                      That&apos;s more than your available balance.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  {QUICK.map((q) => (
                    <button
                      key={q}
                      onClick={() => onAmount(String(Math.round(((parseFloat(amount) || 0) + q) * 100) / 100))}
                      className="h-11 rounded-full border-[1.5px] border-[#E1E4F0] bg-white px-4 text-sm font-bold text-[#3C4268] hover:bg-[#F7F8FD]"
                    >
                      +{q}
                    </button>
                  ))}
                  <button
                    onClick={() => onAmount(String(BALANCE))}
                    className="h-11 rounded-full border-[1.5px] border-[#E1E4F0] bg-white px-4 text-sm font-bold text-[#3C4268] hover:bg-[#F7F8FD]"
                  >
                    Max
                  </button>
                </div>

                {/* Keypad (touch screens) */}
                <div className="mx-auto grid w-full max-w-sm grid-cols-3 gap-2.5 lg:hidden">
                  {KEYS.map((k) => (
                    <button
                      key={k}
                      onClick={() => press(k)}
                      aria-label={k === "del" ? "Delete" : k}
                      className="grid h-[60px] place-items-center rounded-[18px] bg-[#F3F4FA] text-2xl font-bold shadow-sm active:bg-[#E3E8FF]"
                    >
                      {k === "del" ? <Icon d={P.del} /> : k}
                    </button>
                  ))}
                </div>

                {/* Typed input (desktop) */}
                <div className="hidden lg:block">
                  <label htmlFor="amount" className="mb-2 block text-[13px] font-bold text-[#3C4268]">Amount (EGP)</label>
                  <input
                    id="amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => onAmount(e.target.value)}
                    placeholder="0.00"
                    aria-invalid={overBalance}
                    className={`${inputCls} text-[22px] font-extrabold tabular-nums ${overBalance ? "!border-[#E5484D]" : ""}`}
                  />
                </div>
              </>
            )}

            {/* STEP 3: review */}
            {step === 3 && recipient && (
              <>
                <div className="rounded-2xl bg-[#F3F4FA] p-4 text-center sm:p-6">
                  <span className={`mx-auto grid h-16 w-16 place-items-center rounded-full text-xl font-extrabold ${recipient.tint}`}>
                    {recipient.initials}
                  </span>
                  <p className="mt-3 text-sm font-semibold text-[#575E80]">You are sending</p>
                  <p className="mt-1 break-words text-3xl font-extrabold tracking-tight tabular-nums sm:text-5xl">EGP {fmt(value)}</p>
                  <p className="mt-1 text-sm font-semibold text-[#575E80]">
                    to <b className="text-[#0B1030]">{recipient.name}</b>
                  </p>
                </div>

                <div>
                  <Row label="Transfer fee" value={`EGP ${fmt(FEE)}`} />
                  <Row label="Arrives" value="Instantly" accent />
                  <Row label="From" value="Your NOVA wallet" />
                  <Row label="Total" value={`EGP ${fmt(value + FEE)}`} />
                </div>

                <div>
                  <label htmlFor="note" className="mb-2 block text-[13px] font-bold text-[#3C4268]">Note (optional)</label>
                  <input
                    id="note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={60}
                    placeholder="What's it for?"
                    className={inputCls}
                    disabled={!!pending}
                  />
                </div>

                {pending && (
                  <form onSubmit={confirm} className="flex flex-col gap-3 rounded-2xl bg-[#F3F4FA] p-4">
                    <p className="text-sm font-semibold text-[#3C4268]">
                      Enter the 6-digit code we sent{pending.phoneHint ? ` to ${pending.phoneHint}` : ""} to approve this transfer.
                    </p>
                    <input
                      aria-label="6-digit code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="000000"
                      className={`${inputCls} text-center text-2xl tracking-[0.4em]`}
                    />
                    {pending.devCode && (
                      <p className="text-center text-xs font-semibold text-[#8A4B00]">Development only: your code is {pending.devCode}</p>
                    )}
                    <button type="submit" disabled={code.length !== 6 || busy} className={primaryBtn}>
                      {busy ? "Sending…" : "Verify and send"}
                    </button>
                    <div className="flex justify-between text-sm font-bold text-[#2A3FD6]">
                      <button type="button" onClick={resend}>Resend code</button>
                      <button type="button" onClick={cancelPending}>Cancel transfer</button>
                    </div>
                  </form>
                )}
              </>
            )}

            {error && (
              <p role="alert" className="rounded-xl bg-[#FDECEF] px-3 py-2 text-sm font-bold text-[#B3263F]">
                {error}
              </p>
            )}

            {/* Action button (phones; the summary has its own on lg) */}
            <button
              disabled={!canContinue || busy || !!pending}
              onClick={next}
              className={`${primaryBtn} lg:hidden`}
            >
              {actionLabel}
            </button>
          </section>

          {/* ---------- Summary (lg+) ---------- */}
          <aside className="hidden min-w-0 rounded-3xl bg-white p-6 shadow-sm lg:sticky lg:top-6 lg:block">
            <h2 className="mb-3 text-lg font-extrabold">Transfer summary</h2>
            {recipient ? (
              <div className="flex items-center gap-3 pb-3.5">
                <span className={`grid h-12 w-12 place-items-center rounded-full font-extrabold ${recipient.tint}`}>{recipient.initials}</span>
                <div className="min-w-0">
                  <p className="truncate font-extrabold">{recipient.name}</p>
                  <p className="truncate text-[13px] font-medium text-[#575E80]">{recipient.handle}</p>
                </div>
              </div>
            ) : (
              <p className="pb-3.5 text-sm font-semibold text-[#575E80]">Choose a recipient to continue.</p>
            )}
            <Row label="From" value="Your NOVA wallet" />
            {value > 0 && <Row label="Amount" value={`EGP ${fmt(value)}`} />}
            <Row label="Fee" value={`EGP ${fmt(FEE)}`} />
            <Row label="Arrives" value="Instantly" accent />
            <Row label="Available" value={`EGP ${fmt(BALANCE)}`} />
            <button disabled={!canContinue || busy || !!pending} onClick={next} className={`${primaryBtn} mt-4`}>
              {actionLabel}
            </button>
          </aside>
        </div>
      </div>
    </div>
     
  );
};

const inputCls =
  "h-14 w-full rounded-2xl border-[1.5px] border-[#E1E4F0] bg-[#F3F4FA] px-4 font-semibold text-[#0B1030] outline-none placeholder:text-[#575E80] focus:border-[#3D5AFE] focus:bg-white";

const primaryBtn =
  "flex h-14 w-full items-center justify-center rounded-2xl bg-gradient-to-br from-[#3D5AFE] to-[#6E45FF] font-bold text-white shadow-[0_10px_24px_rgba(61,90,254,0.35)] transition disabled:cursor-not-allowed disabled:bg-none disabled:bg-[#C9CEEA] disabled:text-[#3C4268] disabled:shadow-none";

const Row = ({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) => (
  <div className="flex items-center justify-between gap-3 border-t border-[#EEF0F8] py-3.5 text-[15px]">
    <span className="font-semibold text-[#575E80]">{label}</span>
    <b className={`text-right tabular-nums ${accent ? "text-emerald-700" : ""}`}>{value}</b>
  </div>
);

export default Transaction;