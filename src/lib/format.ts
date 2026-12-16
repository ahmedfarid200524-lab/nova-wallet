export const egp = (n: number) =>
  `EGP ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const signedEgp = (n: number) => `${n < 0 ? "-" : "+"}${egp(Math.abs(n))}`;

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";

/** Keep only a valid amount while typing: up to 8 digits and 2 decimals. */
export const amountInput = (v: string, prev: string) => (/^\d{0,8}(\.\d{0,2})?$/.test(v) ? v : prev);

export const STATUS_STYLE: Record<string, string> = {
  completed: "bg-emerald-100 text-emerald-800",
  resolved: "bg-emerald-100 text-emerald-800",
  active: "bg-emerald-100 text-emerald-800",
  approved: "bg-emerald-100 text-emerald-800",
  pending: "bg-amber-100 text-amber-800",
  open: "bg-amber-100 text-amber-800",
  in_review: "bg-sky-100 text-sky-800",
  failed: "bg-red-100 text-red-700",
  rejected: "bg-red-100 text-red-700",
  suspended: "bg-red-100 text-red-700",
  reversed: "bg-slate-200 text-slate-700",
  dismissed: "bg-slate-200 text-slate-700",
  confirmed: "bg-red-100 text-red-700",
};

export const INPUT_PLACEHOLDER = "Describe what happened, including amounts and who was involved.";
