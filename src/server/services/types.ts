export type Role = "customer" | "admin";
export type UserStatus = "pending" | "active" | "suspended";

export type UserRow = {
  id: string;
  role: Role;
  status: UserStatus;
  name: string;
  email: string;
  phone: string;
  handle: string | null;
  password_hash: string;
  password_changed_at: string;
  phone_verified_at: string | null;
  verification_level: "basic" | "verified";
  identity_status: "none" | "pending" | "approved" | "rejected";
  national_id_enc: string | null;
  national_id_hash: string | null;
  national_id_last4: string | null;
  two_factor_enabled: number;
  biometric_enabled: number;
  payment_alerts: number;
  failed_login_count: number;
  locked_until: string | null;
  pending_card_json: string | null;
  suspended_reason: string | null;
  created_at: string;
  updated_at: string;
};

export type WalletRow = {
  id: string;
  user_id: string;
  balance_minor: number;
  currency: string;
  created_at: string;
  updated_at: string;
};

export type TxType = "add_money" | "withdraw" | "transfer" | "reversal";
export type TxStatus = "pending" | "completed" | "failed" | "reversed";

export type TransactionRow = {
  id: string;
  type: TxType;
  status: TxStatus;
  amount_minor: number;
  currency: string;
  sender_wallet_id: string | null;
  recipient_wallet_id: string | null;
  method: "wallet" | "card" | "bank";
  counterparty_name: string | null;
  counterparty_ref: string | null;
  note: string | null;
  failure_reason: string | null;
  related_transaction_id: string | null;
  provider_ref: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

/** Who is performing an action. Recorded in the audit log. */
export type Actor = {
  userId: string | null;
  role: Role | null;
  ip: string | null;
};

/** The authenticated caller, as resolved from the session cookie. */
export type SessionUser = {
  user: UserRow;
  sessionId: string;
};
