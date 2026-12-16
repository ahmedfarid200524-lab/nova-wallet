/**
 * Versioned SQL migrations. Never edit an applied migration; add a new one.
 *
 * Integrity (NFR-07) is enforced by the database itself, not just app code:
 *  - wallets.balance_minor can never go below 0
 *  - ledger_entries and audit_log are append-only (UPDATE/DELETE are blocked)
 *  - transaction shape is constrained per type
 */
export const MIGRATIONS: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: "initial",
    sql: /* sql */ `
CREATE TABLE users (
  id                   TEXT PRIMARY KEY,
  role                 TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('customer','admin')),
  status               TEXT NOT NULL DEFAULT 'pending'  CHECK (status IN ('pending','active','suspended')),
  name                 TEXT NOT NULL,
  email                TEXT NOT NULL,
  phone                TEXT NOT NULL,
  handle               TEXT,
  password_hash        TEXT NOT NULL,
  password_changed_at  TEXT NOT NULL,
  phone_verified_at    TEXT,
  verification_level   TEXT NOT NULL DEFAULT 'basic'    CHECK (verification_level IN ('basic','verified')),
  identity_status      TEXT NOT NULL DEFAULT 'none'     CHECK (identity_status IN ('none','pending','approved','rejected')),
  national_id_enc      TEXT,
  national_id_hash     TEXT,
  national_id_last4    TEXT,
  two_factor_enabled   INTEGER NOT NULL DEFAULT 1,
  biometric_enabled    INTEGER NOT NULL DEFAULT 0,
  payment_alerts       INTEGER NOT NULL DEFAULT 1,
  failed_login_count   INTEGER NOT NULL DEFAULT 0,
  locked_until         TEXT,
  pending_card_json    TEXT,
  suspended_reason     TEXT,
  created_at           TEXT NOT NULL,
  updated_at           TEXT NOT NULL
);
-- Unverified ("pending") sign-ups don't own their email/phone yet, so they
-- are excluded from uniqueness and can be replaced by a fresh sign-up.
CREATE UNIQUE INDEX ux_users_email  ON users(email)            WHERE status <> 'pending';
CREATE UNIQUE INDEX ux_users_phone  ON users(phone)            WHERE status <> 'pending';
CREATE UNIQUE INDEX ux_users_nid    ON users(national_id_hash) WHERE national_id_hash IS NOT NULL AND status <> 'pending';
CREATE UNIQUE INDEX ux_users_handle ON users(handle)           WHERE handle IS NOT NULL;
CREATE INDEX ix_users_status_created ON users(status, created_at);

CREATE TABLE wallets (
  id            TEXT PRIMARY KEY,            -- public wallet id, e.g. NW4821903377
  user_id       TEXT NOT NULL UNIQUE REFERENCES users(id),
  balance_minor INTEGER NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  currency      TEXT NOT NULL DEFAULT 'EGP',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE transactions (
  id                     TEXT PRIMARY KEY,
  type                   TEXT NOT NULL CHECK (type IN ('add_money','withdraw','transfer','reversal')),
  status                 TEXT NOT NULL CHECK (status IN ('pending','completed','failed','reversed')),
  amount_minor           INTEGER NOT NULL CHECK (amount_minor > 0),
  currency               TEXT NOT NULL DEFAULT 'EGP',
  sender_wallet_id       TEXT REFERENCES wallets(id),
  recipient_wallet_id    TEXT REFERENCES wallets(id),
  method                 TEXT NOT NULL CHECK (method IN ('wallet','card','bank')),
  counterparty_name      TEXT,
  counterparty_ref       TEXT,
  note                   TEXT,
  failure_reason         TEXT,
  related_transaction_id TEXT REFERENCES transactions(id),
  provider_ref           TEXT,
  created_by             TEXT NOT NULL REFERENCES users(id),
  created_at             TEXT NOT NULL,
  updated_at             TEXT NOT NULL,
  completed_at           TEXT,
  CHECK (
    (type = 'transfer' AND sender_wallet_id IS NOT NULL AND recipient_wallet_id IS NOT NULL AND sender_wallet_id <> recipient_wallet_id) OR
    (type = 'add_money' AND recipient_wallet_id IS NOT NULL AND sender_wallet_id IS NULL) OR
    (type = 'withdraw' AND sender_wallet_id IS NOT NULL AND recipient_wallet_id IS NULL) OR
    (type = 'reversal' AND sender_wallet_id IS NOT NULL AND recipient_wallet_id IS NOT NULL)
  )
);
CREATE INDEX ix_tx_sender    ON transactions(sender_wallet_id, created_at DESC);
CREATE INDEX ix_tx_recipient ON transactions(recipient_wallet_id, created_at DESC);
CREATE INDEX ix_tx_created   ON transactions(created_at DESC, id DESC);
CREATE INDEX ix_tx_status    ON transactions(status, created_at);
CREATE INDEX ix_tx_related   ON transactions(related_transaction_id);

-- Every balance change is recorded here. balance == SUM(delta) per wallet,
-- which the admin reconcile endpoint verifies.
CREATE TABLE ledger_entries (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id      TEXT NOT NULL REFERENCES transactions(id),
  wallet_id           TEXT NOT NULL REFERENCES wallets(id),
  delta_minor         INTEGER NOT NULL CHECK (delta_minor <> 0),
  balance_after_minor INTEGER NOT NULL CHECK (balance_after_minor >= 0),
  created_at          TEXT NOT NULL
);
CREATE INDEX ix_ledger_wallet ON ledger_entries(wallet_id, id);
CREATE INDEX ix_ledger_tx     ON ledger_entries(transaction_id);
CREATE TRIGGER ledger_no_update BEFORE UPDATE ON ledger_entries
BEGIN SELECT RAISE(ABORT, 'ledger_entries is append-only'); END;
CREATE TRIGGER ledger_no_delete BEFORE DELETE ON ledger_entries
BEGIN SELECT RAISE(ABORT, 'ledger_entries is append-only'); END;

CREATE TABLE otps (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose      TEXT NOT NULL CHECK (purpose IN ('signup','login','transfer')),
  context      TEXT,                       -- e.g. the transfer's transaction id
  code_hash    TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at   TEXT NOT NULL,
  consumed_at  TEXT,
  created_at   TEXT NOT NULL
);
CREATE INDEX ix_otps_lookup ON otps(user_id, purpose, context, created_at DESC);

CREATE TABLE sessions (
  id           TEXT PRIMARY KEY,           -- sha256 of the cookie token
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  ip           TEXT,
  user_agent   TEXT
);
CREATE INDEX ix_sessions_user ON sessions(user_id);

CREATE TABLE cards (
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL REFERENCES users(id),
  token       TEXT NOT NULL,               -- payment-provider token. Never a raw card number.
  brand       TEXT NOT NULL,
  last4       TEXT NOT NULL,
  exp_month   INTEGER NOT NULL,
  exp_year    INTEGER NOT NULL,
  holder_name TEXT NOT NULL,
  is_default  INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  deleted_at  TEXT
);
CREATE INDEX ix_cards_user ON cards(user_id) WHERE deleted_at IS NULL;

CREATE TABLE notifications (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  message    TEXT NOT NULL,
  data_json  TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX ix_notif_user ON notifications(user_id, created_at DESC, id DESC);

CREATE TABLE complaints (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id),
  kind            TEXT NOT NULL CHECK (kind IN ('complaint','refund_request')),
  transaction_id  TEXT REFERENCES transactions(id),
  description     TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','resolved','rejected')),
  resolution_note TEXT,
  reviewed_by     TEXT REFERENCES users(id),
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  resolved_at     TEXT
);
CREATE INDEX ix_complaints_user   ON complaints(user_id, created_at DESC);
CREATE INDEX ix_complaints_status ON complaints(status, created_at DESC);
CREATE INDEX ix_complaints_tx     ON complaints(transaction_id);

CREATE TABLE risk_flags (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id),
  transaction_id TEXT REFERENCES transactions(id),
  rule           TEXT NOT NULL,
  details        TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','confirmed')),
  review_note    TEXT,
  reviewed_by    TEXT REFERENCES users(id),
  created_at     TEXT NOT NULL,
  reviewed_at    TEXT
);
CREATE INDEX ix_flags_status ON risk_flags(status, created_at DESC);

-- Replay protection (NFR-03). The same key + same request returns the same
-- transaction instead of moving money twice.
CREATE TABLE idempotency_keys (
  user_id        TEXT NOT NULL REFERENCES users(id),
  key            TEXT NOT NULL,
  request_hash   TEXT NOT NULL,
  transaction_id TEXT NOT NULL REFERENCES transactions(id),
  created_at     TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE audit_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id TEXT,
  actor_role    TEXT,
  action        TEXT NOT NULL,
  entity_type   TEXT,
  entity_id     TEXT,
  metadata_json TEXT,
  ip            TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX ix_audit_created ON audit_log(created_at DESC, id DESC);
CREATE INDEX ix_audit_actor   ON audit_log(actor_user_id, created_at DESC);
CREATE INDEX ix_audit_entity  ON audit_log(entity_type, entity_id);
CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'audit_log is append-only'); END;
`,
  },
  {
    version: 2,
    name: "otp_reset_purpose",
    // SQLite can't alter a CHECK constraint, so rebuild the table.
    sql: /* sql */ `
CREATE TABLE otps_new (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose      TEXT NOT NULL CHECK (purpose IN ('signup','login','transfer','reset')),
  context      TEXT,
  code_hash    TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at   TEXT NOT NULL,
  consumed_at  TEXT,
  created_at   TEXT NOT NULL
);
INSERT INTO otps_new SELECT id, user_id, purpose, context, code_hash, attempts, max_attempts, expires_at, consumed_at, created_at FROM otps;
DROP TABLE otps;
ALTER TABLE otps_new RENAME TO otps;
CREATE INDEX ix_otps_lookup ON otps(user_id, purpose, context, created_at DESC);
`,
  },
];
