# NOVA backend

The backend lives inside the Next.js app: HTTP routes in `src/app/api/**`, all logic in `src/server/**`. One `npm run dev` runs both. Storage is PostgreSQL: Neon in production (`DATABASE_URL`), or an embedded Postgres (PGlite) in `data/pglite` for local development. The schema is applied automatically on first start.

## Run it

```bash
npm install
npm run dev                      # API at http://localhost:3000/api/...
ADMIN_PASSWORD='a-long-passphrase1' npm run create-admin -- "Your Name" you@example.com 01012345678
npm run test:e2e                 # needs the dev server running, on a THROWAWAY database
```

In development the OTP code is echoed in API responses as `devCode` and printed in the server log (`[sim-sms]`). External systems are simulated (see "Going live").

## Conventions

- Success: `{ "data": ... }`. Failure: `{ "error": { "code", "message", "details?" } }`. Internal errors never leak details.
- Auth is an HttpOnly, SameSite=Lax session cookie (`nova_session`). Browsers on another origin must be listed in `ALLOWED_ORIGINS`.
- Amounts are plain numbers in EGP in requests/responses (`250.5`), stored as integer piasters.
- **Money-moving requests** (`add-money`, `withdraw`, `POST /transfers`) require an `Idempotency-Key` header: any unique string (8-100 chars) the client generates and reuses only when retrying the same request.
- Lists are cursor-paginated: `?limit=20&cursor=...` -> `{ items, nextCursor }`.

## Flows (from your diagrams)

**Sign up** `POST /auth/register` -> `{challengeId, devCode}` -> `POST /auth/register/verify {challengeId, code}` -> account + wallet created, signed in. Identity verification starts automatically with the ID given at sign-up.

**Login (2FA)** `POST /auth/login {identifier: email|phone, password}` -> `{twoFactorRequired, challengeId}` -> `POST /auth/login/verify {challengeId, code}` -> session cookie.

**Transfer** `POST /transfers {to, amount, note?}` checks balance and limits, records a *pending* transfer and sends an OTP. `POST /transfers/{id}/confirm {code}` verifies the OTP and, in one database transaction, debits the sender, credits the recipient, saves the transaction, notifies both sides and audits. `to` can be a phone number, wallet id (`NW1234567890`) or `nova.me/handle`. Use `POST /transfers/lookup` first to show who will be paid.

## Endpoints

| Area | Endpoint | Requirement |
|---|---|---|
| Auth | `POST /auth/register`, `/auth/register/verify`, `/auth/login`, `/auth/login/verify`, `/auth/otp/resend`, `/auth/logout`, `/auth/change-password`, `/auth/forgot-password`, `/auth/reset-password` | FR-01, 02, 13, 17 |
| Profile | `GET/PATCH /me`, `GET/PATCH /me/security`, `POST /me/identity` | FR-03, 12 |
| Wallet | `GET /wallet` (balance + limit usage), `POST /wallet/add-money`, `POST /wallet/withdraw` | FR-04-07, 14 |
| Cards | `GET/POST /cards`, `DELETE /cards/{id}`, `POST /cards/{id}/default` | FR-06 |
| Transfers | `POST /transfers/lookup`, `POST /transfers`, `POST /transfers/{id}/confirm`, `/resend-otp`, `/cancel`, `GET /contacts` | FR-08 |
| History | `GET /transactions` (`direction,type,status,q,from,to`), `GET /transactions/{id}` | FR-09, 10 |
| Notifications | `GET /notifications`, `POST /notifications/read {ids: "all" or [..]}` | FR-11 |
| Support | `GET/POST /complaints` (`kind: complaint or refund_request`), `GET /complaints/{id}` | FR-15, 16 |
| Statements | `GET /statements`, `GET /statements/export?month=2026-12` (CSV) | Statements page |
| Admin | `GET /admin/stats`, `/admin/users`, `/admin/users/{id}`, `POST /admin/users/{id}/status`, `/identity`, `GET /admin/transactions`, `/admin/transactions/{id}`, `POST .../reverse`, `GET /admin/complaints`, `PATCH /admin/complaints/{id}`, `GET /admin/risk-flags`, `PATCH /admin/risk-flags/{id}`, `GET /admin/audit`, `GET /admin/reconcile` | FR-15, 18, NFR-07, 12 |
| Ops | `GET /health` | NFR-04 |

## Pages that use the API

Wired to the backend: `/login`, `/register`, `/forgot-password`, `/AddMoney`, `/Withdraw`, `/Request`, `/Activity/[id]`, `/Notifications`, `/Profile/Details`, `/Security/Password`, `/Help`, `/admin` (admin role only), plus sign-out on `/Profile`. `/terms` and `/privacy` are drafts that need legal review.

Still using sample data (not yet connected): Home, the Activity list, Transaction (send), Cards, Statements, and the Security toggles. `tokenizeCard()` in `src/lib/cards.ts` is a development placeholder: swap in your payment provider's SDK before going live.

## How the non-functional requirements are met

- **NFR-01/08 security & privacy:** scrypt password hashing; national IDs AES-256-GCM encrypted (API only ever returns the last 4); OTPs stored as keyed hashes; sessions stored hashed; CSRF origin check; rate limits and account lockout; recipient lookups return masked names.
- **NFR-03 duplicates:** `Idempotency-Key`, plus confirming an already-completed transfer is a no-op replay.
- **NFR-07 integrity:** balances never go below 0 (DB `CHECK`), every balance change writes an append-only ledger row, transfers are a single atomic transaction, and `GET /admin/reconcile` proves balance == sum of ledger.
- **NFR-12 auditability:** `audit_log` is append-only (DB triggers block update/delete) and written in the same transaction as the action.
- **NFR-15 errors:** client-safe messages only.

## Limits and rules

All business numbers are in `src/server/policy.ts` (per-transaction and daily limits by verification level, OTP expiry/attempts, refund window, risk thresholds). They are **placeholders**: set them to your real rules and to what applicable regulations require (NFR-14).

## Going live: what you still have to supply

External systems in your context diagram are interfaces with simulated versions in `src/server/providers/index.ts`. The simulations refuse to run in production, so the app will fail loudly rather than pretend:

| Interface | Replace with | Simulation test hooks |
|---|---|---|
| `OtpSender` | SMS provider (Twilio, Vonage, local gateway) | prints the code to the server log |
| `PaymentGateway` | Paymob / Fawry / Stripe | token starting `tok_decline` is declined |
| `BankingGateway` | your bank's payout API | IBAN ending `0000` is rejected |
| `IdVerificationProvider` | eKYC vendor | national ID ending `0` is rejected |

Also before production: set `APP_SECRET` and `DATA_ENCRYPTION_KEY`; set `DATABASE_URL` (Neon has point-in-time restore for backups, NFR-11); the rate limiter is still in-memory per server instance, so move it to Redis/Upstash before running many instances; serve over HTTPS.

## Not built

- Money **requests** (the "Request" tab): not defined in the requirements or diagrams.
- **Issued-card controls** (freeze, limits, virtual cards on the Cards page): the requirements only cover *funding* cards, which are implemented.
- The frontend pages still use hard-coded sample data; they have not been wired to these endpoints.
