"use client";

import React, { useEffect, useState } from "react";
import NewCardForm from "@/_components/NewCardForm";
import { Alert, Button, EmptyState, LoadError, LoadingCards } from "@/_components/ui";
import { api, messageOf, type CardView, type Me } from "@/lib/api";
import { useApi } from "@/lib/useApi";

/* NOVA "Cards" page: the signed-in user's saved cards. Small screens: stacked,
   with padding so a fixed bottom nav never covers content. lg and up: card +
   controls on the left, settings on the right. */

const GRADIENTS = [
  "bg-[radial-gradient(circle_at_95%_0%,rgba(138,92,255,0.9),transparent_55%),radial-gradient(circle_at_0%_100%,rgba(61,90,254,0.8),transparent_60%)] bg-[#0F1850]",
  "bg-[radial-gradient(circle_at_95%_0%,rgba(198,244,50,0.45),transparent_50%),radial-gradient(circle_at_0%_100%,rgba(18,160,107,0.6),transparent_60%)] bg-[#0B2A3A]",
];

type CardState = { frozen: boolean; online: boolean; international: boolean; limit: number };
const DEFAULT_STATE: CardState = { frozen: false, online: true, international: false, limit: 15000 };
const MAX_LIMIT = 50000;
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

const icons = {
  plus: "M12 5v14M5 12h14",
  freeze: "M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3",
  star: "M12 3l2.7 5.6 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeOff: "M3 3l18 18M10.6 6.2A9.600 9.600 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.200 3.800M6.600 7.600C3.800 9.400 2 12 2 12s4 7 10 7c1.600 0 3-.4 4.300-1M9.900 9.900a3 3 0 0 0 4.200 4.200",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1z",
  wave: "M8 8a6 6 0 0 1 0 8M12 5.500a10 10 0 0 1 0 13M16 3a14 14 0 0 1 0 18",
};

const Cards = () => {
  const cardsApi = useApi<{ cards: CardView[] }>("/cards");
  const me = useApi<Me>("/me");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [states, setStates] = useState<Record<string, CardState>>({});
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const cards = cardsApi.data?.cards ?? [];
  const card = cards.find((c) => c.id === activeId) ?? cards.find((c) => c.isDefault) ?? cards[0];
  const index = card ? cards.indexOf(card) : 0;
  const st = (card && states[card.id]) || DEFAULT_STATE;

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  const update = (patch: Partial<CardState>) => {
    if (!card) return;
    setStates((s) => ({ ...s, [card.id]: { ...(s[card.id] ?? DEFAULT_STATE), ...patch } }));
  };

  const onAdded = (c: CardView) => {
    cardsApi.reload();
    setActiveId(c.id);
    setAdding(false);
    setNotice(`Card ending ${c.last4} added.`);
  };

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setError("");
    try {
      await fn();
      cardsApi.reload();
      setNotice(done);
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const makeDefault = () => card && run(() => api(`/cards/${card.id}/default`, { method: "POST" }), "Default card updated.");
  const remove = () => {
    if (!card || !window.confirm(`Remove the card ending ${card.last4}?`)) return;
    setActiveId(null);
    return run(() => api(`/cards/${card.id}`, { method: "DELETE" }), "Card removed.");
  };

  const holder = (card?.holderName || me.data?.name || "").toUpperCase();
  const expiry = card ? `${String(card.expMonth).padStart(2, "0")}/${String(card.expYear).slice(-2)}` : "";

  return (
    <div className="min-h-screen bg-[#F3F4FA] px-4 pb-32 pt-8 text-[#0B1030] sm:px-8 lg:px-9 lg:pb-10 lg:pt-7">
      <div className="mx-auto max-w-[1200px]">
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#575E80]">
              {me.data ? `${me.data.name}'s cards and payment methods` : "Cards and payment methods"}
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Your cards</h1>
          </div>
          <button
            type="button"
            onClick={() => setAdding((a) => !a)}
            aria-expanded={adding}
            className="flex h-12 items-center gap-2 rounded-2xl bg-white px-4 text-sm font-bold text-[#2A3FD6] shadow-sm hover:bg-[#F7F8FD]"
          >
            <Icon d={icons.plus} />
            <span className="hidden sm:inline">{adding ? "Close" : "Add a card"}</span>
            <span className="sr-only sm:hidden">{adding ? "Close" : "Add a card"}</span>
          </button>
        </header>

        {notice && (
          <p role="status" className="mt-4 rounded-xl bg-[#E8F8EF] px-3 py-2 text-sm font-semibold text-[#0F6B3E]">
            {notice}
          </p>
        )}
        {error && (
          <div className="mt-4">
            <Alert>{error}</Alert>
          </div>
        )}

        {adding && (
          <section className="mt-6 max-w-[560px] rounded-3xl bg-white p-5 shadow-sm sm:p-6" aria-labelledby="add-title">
            <h2 id="add-title" className="mb-4 text-lg font-extrabold">
              Add a card
            </h2>
            <NewCardForm onAdded={onAdded} onCancel={() => setAdding(false)} />
          </section>
        )}

        {cardsApi.loading && !cardsApi.data ? (
          <div className="mt-6">
            <LoadingCards />
          </div>
        ) : cardsApi.error && !cardsApi.data ? (
          <div className="mt-6">
            <LoadError message={cardsApi.error.message} onRetry={cardsApi.reload} />
          </div>
        ) : !card ? (
          !adding && (
            <div className="mt-6">
              <EmptyState title="No cards yet">
                <p className="mb-4 text-sm text-[#575E80]">Add a debit or credit card to top up your wallet.</p>
                <Button type="button" onClick={() => setAdding(true)}>
                  Add a card
                </Button>
              </EmptyState>
            </div>
          )
        ) : (
          <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
            <div className="flex min-w-0 flex-col gap-5">
              {cards.length > 1 && (
                <div role="tablist" aria-label="Choose card" className="flex gap-2 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {cards.map((c) => (
                    <button
                      key={c.id}
                      role="tab"
                      aria-selected={c.id === card.id}
                      onClick={() => setActiveId(c.id)}
                      className={`h-11 shrink-0 rounded-full px-4 text-sm font-bold transition-colors ${
                        c.id === card.id ? "bg-[#0B1030] text-white" : "bg-white text-[#3C4268] hover:bg-[#E9EBF6]"
                      }`}
                    >
                      {c.brand} · {c.last4}
                    </button>
                  ))}
                </div>
              )}

              <div
                data-testid="card-visual"
                className={`relative flex aspect-[1.586/1] w-full max-w-[460px] flex-col justify-between overflow-hidden rounded-[28px] p-5 text-white shadow-[0_20px_40px_rgba(31,45,160,0.4)] transition sm:p-7 ${GRADIENTS[index % GRADIENTS.length]} ${
                  st.frozen || card.expired ? "grayscale" : ""
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-base font-extrabold tracking-[0.16em]">NOVA</span>
                  <span className="flex items-center gap-2 text-xs font-bold text-white/80">
                    {card.isDefault ? "Default" : card.brand}
                    <Icon d={icons.wave} className="h-7 w-7 text-white" />
                  </span>
                </div>
                <div className="h-8 w-11 rounded-lg bg-gradient-to-br from-[#F5D98A] to-[#C9A24A]" />
                <div>
                  <p className="text-lg font-bold tabular-nums tracking-[0.1em] sm:text-xl">{`•••• •••• •••• ${card.last4}`}</p>
                  <div className="mt-2.5 flex items-end justify-between gap-3 text-[13px] font-bold text-[#C9CEEA]">
                    <span className="min-w-0 truncate">{holder}</span>
                    <span className="tabular-nums">{expiry}</span>
                  </div>
                </div>
                {(st.frozen || card.expired) && (
                  <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[#0B1030]/60 text-lg font-extrabold">
                    <Icon d={icons.freeze} />
                    {card.expired ? "Card expired" : "Card frozen"}
                  </div>
                )}
              </div>

              <div className="grid max-w-[460px] grid-cols-3 gap-2.5">
                <ActionButton icon={icons.freeze} label={st.frozen ? "Unfreeze" : "Freeze"} pressed={st.frozen} onClick={() => update({ frozen: !st.frozen })} />
                <ActionButton icon={icons.star} label={card.isDefault ? "Default" : "Make default"} pressed={card.isDefault} onClick={() => !card.isDefault && !busy && makeDefault()} />
                <ActionButton icon={icons.trash} label="Remove" onClick={() => !busy && remove()} />
              </div>
              <p className="max-w-[460px] text-xs font-medium text-[#575E80]">
                For your safety NOVA never stores your full card number or CVV, so only the last 4 digits are shown.
              </p>
            </div>

            <section className="min-w-0 rounded-3xl bg-white p-5 shadow-sm sm:p-6" aria-labelledby="settings-title">
              <h2 id="settings-title" className="text-xs font-extrabold tracking-[0.08em] text-[#575E80]">
                CARD SETTINGS
              </h2>
              <SettingRow title="Online payments" hint="Shops and subscriptions" checked={st.online} disabled={st.frozen} onChange={() => update({ online: !st.online })} />
              <SettingRow title="International payments" hint="Pay in other countries" checked={st.international} disabled={st.frozen} onChange={() => update({ international: !st.international })} />

              <div className="border-t border-[#EEF0F8] pt-4">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <label htmlFor="limit" className="font-bold">
                    Daily spending limit
                  </label>
                  <span className="text-sm font-bold tabular-nums text-[#575E80]">EGP {fmt(st.limit)}</span>
                </div>
                <input
                  id="limit"
                  type="range"
                  min={1000}
                  max={MAX_LIMIT}
                  step={500}
                  value={st.limit}
                  disabled={st.frozen}
                  onChange={(e) => update({ limit: Number(e.target.value) })}
                  className="mt-5 h-2 w-full cursor-pointer accent-[#3D5AFE] disabled:cursor-not-allowed disabled:opacity-50"
                />
                <p className="mt-1.5 text-xs font-semibold text-[#575E80]">Limit: EGP {fmt(st.limit)} (max {fmt(MAX_LIMIT)})</p>
              </div>

              <p className="mt-4 rounded-xl bg-[#F3F4FA] px-3 py-2 text-[13px] font-semibold text-[#575E80]">
                These controls are preferences on this device for now. They are not yet connected to a card issuer.
              </p>
              {st.frozen && (
                <p className="mt-3 rounded-xl bg-[#FFF4E5] px-3 py-2 text-[13px] font-semibold text-[#8A4B00]">
                  This card is frozen. Unfreeze it to change its settings.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

type ActionProps = { icon: string; label: string; onClick: () => void; pressed?: boolean };

const ActionButton = ({ icon, label, onClick, pressed }: ActionProps) => (
  <button
    onClick={onClick}
    aria-pressed={pressed}
    className={`flex h-[84px] flex-col items-center justify-center gap-2 rounded-2xl text-[13px] font-bold shadow-sm transition-colors ${
      pressed ? "bg-[#EEF1FF] text-[#2A3FD6] ring-1 ring-[#3D5AFE]" : "bg-white text-[#2A3FD6] hover:bg-[#F7F8FD]"
    }`}
  >
    <Icon d={icon} />
    {label}
  </button>
);

type SettingProps = {
  title: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
};

const SettingRow = ({ title, hint, checked, disabled, onChange }: SettingProps) => (
  <div className="flex min-h-[68px] items-center justify-between gap-4 border-b border-[#EEF0F8] py-2 first-of-type:mt-1">
    <div className="min-w-0">
      <p className="font-bold">{title}</p>
      <p className="text-[13px] font-medium text-[#575E80]">{hint}</p>
    </div>
    <button
      role="switch"
      aria-checked={checked}
      aria-label={title}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-8 w-[52px] shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-[#3D5AFE]" : "bg-[#C9CEEA]"
      }`}
    >
      <span
        className={`absolute left-[3px] top-[3px] h-[26px] w-[26px] rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5" : ""
        }`}
      />
    </button>
  </div>
);

export default Cards;
