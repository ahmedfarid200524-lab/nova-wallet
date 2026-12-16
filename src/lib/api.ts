/**
 * Browser-side client for the NOVA API (src/app/api). Every response is
 * `{ data }` or `{ error: { code, message, details? } }`; this unwraps it.
 */
export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
  /** Field-level messages from a 400 validation_error, e.g. { email: "Enter a valid email." } */
  get fields(): Record<string, string> {
    return this.code === "validation_error" && this.details && typeof this.details === "object"
      ? (this.details as Record<string, string>)
      : {};
  }
}

type Opts = { method?: string; body?: unknown; idempotencyKey?: string; signal?: AbortSignal };

export async function api<T>(path: string, opts: Opts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  if (opts.idempotencyKey) headers["idempotency-key"] = opts.idempotencyKey;

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: "same-origin",
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiClientError(0, "network_error", "Can't reach the server. Check your connection and try again.");
  }
  let json: { data?: T; error?: { code: string; message: string; details?: unknown } } | null = null;
  try {
    json = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok || json?.error) {
    const e = json?.error;
    throw new ApiClientError(res.status, e?.code ?? "unknown_error", e?.message ?? "Something went wrong. Please try again.", e?.details);
  }
  return json?.data as T;
}

/** A fresh key for ONE user intent. Reuse it only when retrying that same request. */
export const newIdempotencyKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const messageOf = (e: unknown) =>
  e instanceof ApiClientError ? e.message : "Something went wrong. Please try again.";

/* ---------------- shapes returned by the API (only what the UI reads) ---------------- */

export type Money = number;

export type Me = {
  id: string;
  name: string;
  email: string;
  phone: string;
  handle: string | null;
  role: "customer" | "admin";
  status: string;
  verificationLevel: "basic" | "verified";
  identityStatus: "none" | "pending" | "approved" | "rejected";
  nationalIdLast4: string | null;
  createdAt: string;
  wallet: { id: string; balance: Money; currency: string } | null;
};

export type LimitView = { limit: Money; used: Money; remaining: Money };
export type WalletView = {
  id: string;
  balance: Money;
  currency: string;
  limits: { verificationLevel: string; perTransaction: Money; dailyOutgoing: LimitView; dailyAddMoney: LimitView };
};

export type Tx = {
  id: string;
  type: "add_money" | "withdraw" | "transfer" | "reversal";
  status: "pending" | "completed" | "failed" | "reversed";
  direction: "in" | "out";
  amount: Money;
  signedAmount: Money;
  currency: string;
  name: string;
  method: string;
  counterpartyRef: string | null;
  note: string | null;
  failureReason: string | null;
  relatedTransactionId: string | null;
  createdAt: string;
  completedAt: string | null;
};

export type Page<T> = { items: T[]; nextCursor: string | null };

export type CardView = {
  id: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  holderName: string;
  isDefault: boolean;
  expired: boolean;
};

export type NotificationView = {
  id: string;
  type: string;
  title: string;
  message: string;
  data: { transactionId?: string } | null;
  read: boolean;
  createdAt: string;
};

export type Complaint = {
  id: string;
  userId: string;
  userName?: string;
  kind: "complaint" | "refund_request";
  transactionId: string | null;
  description: string;
  status: "open" | "in_review" | "resolved" | "rejected";
  resolutionNote: string | null;
  createdAt: string;
  resolvedAt: string | null;
};
