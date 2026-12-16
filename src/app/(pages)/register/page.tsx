"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import OtpStep, { type Challenge } from "@/_components/ui/OtpStep";
import { api, ApiClientError } from "@/lib/api";
import { tokenizeCard } from "@/lib/cards";

const GRADIENT =
  "bg-[#0F1850] bg-[radial-gradient(circle_at_95%_0%,rgba(138,92,255,0.9),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(61,90,254,0.8),transparent_60%)]";

const INPUT =
  "w-full rounded-xl border-2 border-gray-300 bg-gray-200 p-3 outline-none transition focus:border-purple-600";

const CheckIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
    strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const BackIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
    strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

const STRENGTH = [
  { label: "", color: "bg-gray-300" },
  { label: "weak", color: "bg-red-500" },
  { label: "okay", color: "bg-orange-500" },
  { label: "good", color: "bg-emerald-500" },
  { label: "strong", color: "bg-emerald-500" },
];

const TITLES = [
  {
    title: "Create your account",
    sub: "Set up in about two minutes. No fees to get started.",
  },
  {
    title: "Verify your identity",
    sub: "We need this to keep your wallet safe and meet regulations.",
  },
  {
    title: "Add your card",
    sub: "Link a card to fund your wallet. You can change it anytime.",
  },
];

/* ---------- helpers ---------- */
const digitsOnly = (v: string) => v.replace(/\D/g, "");

const formatCard = (v: string) =>
  digitsOnly(v).slice(0, 16).replace(/(.{4})/g, "$1 ").trim();

const formatExpiry = (v: string) => {
  const d = digitsOnly(v).slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

// Luhn check for card numbers
const luhn = (num: string) => {
  let sum = 0;
  let alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let n = Number(num[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return num.length >= 13 && sum % 10 === 0;
};

const isExpiryValid = (v: string) => {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  // card is valid through the end of its expiry month
  return new Date(year, month, 0, 23, 59, 59) >= now;
};

const Register = () => {
  const router = useRouter();
  const [step, setStep] = useState(1);

  // Step 1
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Step 2
  const [phone, setPhone] = useState("");
  const [nationalId, setNationalId] = useState("");

  // Step 3
  const [cardName, setCardName] = useState("");
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvv, setCvv] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [challenge, setChallenge] = useState<Challenge | null>(null);

  /* ---------- step 1 validation ---------- */
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

  const checks = useMemo(
    () => ({
      length: password.length >= 8,
      lettersNumbers: /[A-Za-z]/.test(password) && /\d/.test(password),
      symbol: /[^A-Za-z0-9]/.test(password),
    }),
    [password]
  );

  const score = useMemo(() => {
    if (!password) return 0;
    return [password.length >= 6, checks.length, checks.lettersNumbers, checks.symbol]
      .filter(Boolean).length;
  }, [password, checks]);

  const hint = useMemo(() => {
    if (!password) return "Use at least 8 characters.";
    if (score >= 4) return "Great password.";
    if (!checks.length) return "Keep going. Use at least 8 characters.";
    if (!checks.lettersNumbers) return "Mix letters and numbers.";
    return "Add a symbol to make it";
  }, [password, score, checks]);

  const step1Valid =
    name.trim() !== "" && isEmailValid && checks.length && checks.lettersNumbers;

  /* ---------- step 2 validation ---------- */
  // Egyptian mobile: 01X XXXX XXXX (11 digits). Adjust if you support other countries.
  const phoneDigits = digitsOnly(phone);
  const isPhoneValid = /^01[0125]\d{8}$/.test(phoneDigits);

  // Egyptian national ID is 14 digits
  const idDigits = digitsOnly(nationalId);
  const isIdValid = idDigits.length === 14;

  const step2Valid = isPhoneValid && isIdValid;

  /* ---------- step 3 validation ---------- */
  const cardDigits = digitsOnly(cardNumber);
  const isCardValid = luhn(cardDigits);
  const isExpValid = isExpiryValid(expiry);
  const isCvvValid = /^\d{3,4}$/.test(cvv);
  const step3Valid = cardName.trim() !== "" && isCardValid && isExpValid && isCvvValid;

  const canContinue = step === 1 ? step1Valid : step === 2 ? step2Valid : step3Valid;

  /* ---------- navigation ---------- */
  const goBack = () => (step === 1 ? router.back() : setStep((s) => s - 1));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canContinue || submitting) return;

    if (step < 3) {
      setStep((s) => s + 1);
      return;
    }

    setSubmitting(true);
    setFormError("");
    try {
      const card = await tokenizeCard({ number: cardNumber, expiry, holder: cardName.trim() });
      const r = await api<Challenge>("/auth/register", {
        body: { name: name.trim(), email: email.trim(), phone: phoneDigits, password, nationalId: idDigits, card },
      });
      setChallenge(r);
    } catch (err) {
      if (err instanceof ApiClientError && Object.keys(err.fields).length) {
        const f = err.fields;
        setFormError(Object.values(f).join(" "));
        if (f.name || f.email || f.password) setStep(1);
        else if (f.phone || f.nationalId) setStep(2);
      } else {
        setFormError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const { title, sub } = TITLES[step - 1];

  return (
    <div className={`flex min-h-screen flex-col ${GRADIENT}`}>
      {/* Header */}
      <header className="mx-auto w-full max-w-md px-5 pb-6 pt-7">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={goBack}
            aria-label="Go back"
            className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-white transition hover:bg-white/20"
          >
            <BackIcon />
          </button>
          <span className="text-sm font-semibold text-gray-300">Step {step} of 3</span>
        </div>

        <div className="mt-5 flex gap-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className={`h-1.5 flex-1 rounded-full transition-colors ${
                i <= step ? "bg-lime-400" : "bg-white/20"
              }`}
            />
          ))}
        </div>

        <div className="mt-6 flex items-center gap-2.5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-[#5B7CFF] to-[#8A5CFF] text-lg font-extrabold text-white">
            N
          </div>
          <span className="text-lg font-extrabold tracking-[0.14em] text-white">NOVA</span>
        </div>
      </header>

      {/* White sheet */}
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col rounded-t-3xl bg-white p-6">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-2 text-gray-600">{sub}</p>
        </div>

        {challenge ? (
          <div className="mt-5">
            <OtpStep
              challenge={challenge}
              verifyPath="/auth/register/verify"
              onChallenge={setChallenge}
              onDone={() => { router.replace("/"); router.refresh(); }}
            />
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="mt-5 flex flex-1 flex-col">
          <div className="flex flex-col gap-4">
            {/* ================= STEP 1 ================= */}
            {step === 1 && (
              <>
                <div className="flex flex-col gap-2">
                  <label htmlFor="name" className="text-sm font-bold">Full name</label>
                  <input
                    id="name" name="name" type="text" autoComplete="name"
                    value={name} onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan" className={INPUT}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="email" className="text-sm font-bold">Email address</label>
                  <div className="relative">
                    <input
                      id="email" name="email" type="email" autoComplete="email"
                      value={email} onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@email.com"
                      className={`${INPUT} pr-12 ${
                        isEmailValid ? "!border-emerald-600" : ""
                      }`}
                    />
                    {isEmailValid && (
                      <CheckIcon className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="password" className="text-sm font-bold">Create password</label>
                  <input
                    id="password" name="password" type="password" autoComplete="new-password"
                    value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••" className={INPUT}
                  />

                  <div className="mt-1 flex gap-2">
                    {[1, 2, 3, 4].map((i) => (
                      <div
                        key={i}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          i <= score ? STRENGTH[score].color : "bg-gray-300"
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-sm text-gray-600">
                    {score > 0 && score < 4 && (
                      <span className="font-bold capitalize text-emerald-700">
                        {STRENGTH[score].label}.{" "}
                      </span>
                    )}
                    {hint}
                    {hint === "Add a symbol to make it" && (
                      <>
                        <span className="font-bold text-emerald-700"> strong</span>.
                      </>
                    )}
                  </p>

                  <ul className="mt-1 flex flex-col gap-2 text-sm">
                    {[
                      { ok: checks.length, text: "8 or more characters" },
                      { ok: checks.lettersNumbers, text: "Letters and numbers" },
                    ].map(({ ok, text }) => (
                      <li
                        key={text}
                        className={`flex items-center gap-3 ${ok ? "text-gray-700" : "text-gray-400"}`}
                      >
                        <CheckIcon className={`h-4 w-4 ${ok ? "text-emerald-600" : "text-gray-300"}`} />
                        {text}
                      </li>
                    ))}
                  </ul>
                </div>
              </>
            )}

            {/* ================= STEP 2 ================= */}
            {step === 2 && (
              <>
                <div className="flex flex-col gap-2">
                  <label htmlFor="phone" className="text-sm font-bold">Phone number</label>
                  <div className="relative">
                    <input
                      id="phone" name="phone" type="tel" inputMode="numeric" autoComplete="tel"
                      value={phone}
                      onChange={(e) => setPhone(digitsOnly(e.target.value).slice(0, 11))}
                      placeholder="01012345678"
                      className={`${INPUT} pr-12 ${isPhoneValid ? "!border-emerald-600" : ""}`}
                    />
                    {isPhoneValid && (
                      <CheckIcon className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
                    )}
                  </div>
                  {phone && !isPhoneValid && (
                    <p className="text-sm text-gray-500">Enter an 11-digit mobile number starting with 01.</p>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="nationalId" className="text-sm font-bold">National ID number</label>
                  <div className="relative">
                    <input
                      id="nationalId" name="nationalId" type="text" inputMode="numeric"
                      autoComplete="off"
                      value={nationalId}
                      onChange={(e) => setNationalId(digitsOnly(e.target.value).slice(0, 14))}
                      placeholder="14-digit ID number"
                      className={`${INPUT} pr-12 ${isIdValid ? "!border-emerald-600" : ""}`}
                    />
                    {isIdValid && (
                      <CheckIcon className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
                    )}
                  </div>
                  <p className="text-sm text-gray-500">
                    {idDigits.length}/14 digits
                  </p>
                </div>
              </>
            )}

            {/* ================= STEP 3 ================= */}
            {step === 3 && (
              <>
                <div className="flex flex-col gap-2">
                  <label htmlFor="cardName" className="text-sm font-bold">Name on card</label>
                  <input
                    id="cardName" name="cardName" type="text" autoComplete="cc-name"
                    value={cardName} onChange={(e) => setCardName(e.target.value)}
                    placeholder="Alex Morgan" className={INPUT}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <label htmlFor="cardNumber" className="text-sm font-bold">Card number</label>
                  <div className="relative">
                    <input
                      id="cardNumber" name="cardNumber" type="text" inputMode="numeric"
                      autoComplete="cc-number"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCard(e.target.value))}
                      placeholder="1234 5678 9012 3456"
                      className={`${INPUT} pr-12 ${isCardValid ? "!border-emerald-600" : ""}`}
                    />
                    {isCardValid && (
                      <CheckIcon className="absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-emerald-600" />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <label htmlFor="expiry" className="text-sm font-bold">Expiry date</label>
                    <input
                      id="expiry" name="expiry" type="text" inputMode="numeric"
                      autoComplete="cc-exp"
                      value={expiry}
                      onChange={(e) => setExpiry(formatExpiry(e.target.value))}
                      placeholder="MM/YY"
                      className={`${INPUT} ${isExpValid ? "!border-emerald-600" : ""}`}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label htmlFor="cvv" className="text-sm font-bold">CVV</label>
                    <input
                      id="cvv" name="cvv" type="password" inputMode="numeric"
                      autoComplete="cc-csc"
                      value={cvv}
                      onChange={(e) => setCvv(digitsOnly(e.target.value).slice(0, 4))}
                      placeholder="•••"
                      className={INPUT}
                    />
                  </div>
                </div>

                <p className="flex items-center gap-1.5 text-sm text-gray-400">
                  <i className="fa-solid fa-lock" /> Protected with 256-bit encryption
                </p>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="mt-auto pt-8">
            {formError && <p role="alert" className="mb-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">{formError}</p>}
            <button
              type="submit"
              disabled={!canContinue || submitting}
              className={`w-full rounded-2xl p-4 font-medium text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60 ${GRADIENT}`}
            >
              {step === 1 && "Continue"}
              {step === 2 && "Continue"}
              {step === 3 && (submitting ? "Creating account..." : "Create account")}
            </button>

            {step === 1 && (
              <p className="mt-4 text-center text-sm text-gray-400">
                By continuing, you agree to our{" "}
                <Link href="/terms" className="font-bold text-purple-600">Terms</Link> and{" "}
                <Link href="/privacy" className="font-bold text-purple-600">Privacy Policy</Link>.
              </p>
            )}

            <p className="mt-4 text-center text-sm text-gray-600">
              Already a member?{" "}
              <Link href="/login" className="font-bold text-purple-600">Sign in</Link>
            </p>
          </div>
        </form>
        )}
      </section>
    </div>
  );
};

export default Register;