import { db, tx } from "../db";
import { randomId } from "../lib/crypto";
import { ApiError, E } from "../lib/errors";
import { maskName, maskPhone, parseRecipient } from "../lib/identifiers";
import { hit } from "../lib/rate-limit";
import { nowIso, T } from "../lib/time";
import { PENDING_TRANSFER_TTL_MS } from "../policy";
import { audit } from "./audit";
import { findIdempotent, recordIdempotent, requestHash } from "./idempotency";
import { credit, debit } from "./ledger";
import { checkOutgoing } from "./limits";
import { notify } from "./notifications";
import { checkOtp, issueOtp, otpError } from "./otp";
import { evaluateOutgoing } from "./risk";
import { getJoinedTx, userTxView } from "./transactions";
import type { Actor, UserRow, WalletRow } from "./types";

type Target = { userId: string; walletId: string; name: string; phone: string; status: string };

/** Resolve a phone / wallet id / nova.me handle to an active wallet (FR-08). */
function resolveTarget(raw: string): Target | null {
  const ref = parseRecipient(raw);
  if (!ref) return null;
  const col = ref.kind === "wallet" ? "w.id" : ref.kind === "handle" ? "u.handle" : "u.phone";
  return (
    (db()
      .prepare(
        `SELECT u.id AS userId, w.id AS walletId, u.name, u.phone, u.status
         FROM wallets w JOIN users u ON u.id = w.user_id
         WHERE ${col} = ? AND u.status = 'active' AND u.role = 'customer'`,
      )
      .get(ref.value) as Target | undefined) ?? null
  );
}

/**
 * Lets the UI confirm WHO is about to be paid before sending. Returns a
 * deliberately limited, masked view and is rate-limited so it can't be used
 * to enumerate users.
 */
export function lookupRecipient(user: UserRow, raw: string) {
  hit(`lookup:${user.id}`, 30, 10 * T.MIN);
  const t = resolveTarget(raw);
  if (!t || t.userId === user.id) throw E.notFound("We couldn't find a NOVA wallet for that.");
  return { walletId: t.walletId, name: maskName(t.name), phoneHint: maskPhone(t.phone) };
}

/* ----------------------------------------------------------------------------
 * Step 1: enterTransferDetails -> checkBalanceAndLimits -> requestOTP
 * ------------------------------------------------------------------------- */

export async function initiateTransfer(
  actor: Actor,
  user: UserRow,
  wallet: WalletRow,
  a: { to: string; amountMinor: number; note?: string; idempotencyKey: string },
) {
  if (user.status !== "active") throw new ApiError(403, "account_suspended", "Your account is suspended.");
  hit(`transfer-init:${user.id}`, 20, 10 * T.MIN);

  const target = resolveTarget(a.to);
  if (!target) throw E.notFound("We couldn't find a NOVA wallet for that recipient.");
  if (target.walletId === wallet.id) {
    throw E.unprocessable("self_transfer", "You can't send money to yourself.");
  }
  const hash = requestHash({ t: "tr", to: target.walletId, amount: a.amountMinor, note: a.note ?? "" });

  const res = tx((d) => {
    const existing = findIdempotent(d, user.id, a.idempotencyKey, hash);
    if (existing) return { replay: true as const, id: existing.id };

    const fresh = d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    if (fresh.status !== "active") throw new ApiError(403, "account_suspended", "Your account is suspended.");

    // checkBalanceAndLimits()
    const w = d.prepare("SELECT balance_minor FROM wallets WHERE id = ?").get(wallet.id) as { balance_minor: number };
    if (w.balance_minor < a.amountMinor) {
      throw new ApiError(422, "insufficient_funds", "You don't have enough money for this transfer.", {
        balance: w.balance_minor / 100,
      });
    }
    checkOutgoing(d, fresh.verification_level, wallet.id, a.amountMinor);

    const id = randomId("txn");
    const now = nowIso();
    d.prepare(
      `INSERT INTO transactions (id, type, status, amount_minor, sender_wallet_id, recipient_wallet_id, method,
         counterparty_name, counterparty_ref, note, created_by, created_at, updated_at)
       VALUES (?, 'transfer', 'pending', ?, ?, ?, 'wallet', ?, ?, ?, ?, ?, ?)`,
    ).run(id, a.amountMinor, wallet.id, target.walletId, target.name, target.walletId, a.note?.trim() || null, user.id, now, now);
    recordIdempotent(d, user.id, a.idempotencyKey, hash, id);
    audit(d, actor, "transfer.initiated", { type: "transaction", id }, { amountMinor: a.amountMinor, to: target.walletId });
    return { replay: false as const, id };
  });

  const row = getJoinedTx(db(), res.id)!;
  if (res.replay) {
    return { replay: true, transaction: userTxView(row, wallet.id), challenge: null };
  }

  // requestOTP(customerId): the code is tied to THIS transfer.
  const otp = await issueOtp({ userId: user.id, phone: user.phone, purpose: "transfer", context: res.id });
  return {
    replay: false,
    transaction: userTxView(row, wallet.id),
    challenge: { code: otp.code, expiresAt: otp.expiresAt, phoneHint: maskPhone(user.phone) },
    recipient: { name: maskName(target.name) },
  };
}

export async function resendTransferOtp(user: UserRow, transactionId: string) {
  const wallet = db().prepare("SELECT * FROM wallets WHERE user_id = ?").get(user.id) as WalletRow;
  const row = getJoinedTx(db(), transactionId);
  if (!row || row.sender_wallet_id !== wallet.id || row.type !== "transfer") throw E.notFound("Transfer not found.");
  if (row.status !== "pending") throw E.conflict("not_pending", "This transfer is no longer waiting for a code.");
  if (Date.parse(row.created_at) < Date.now() - PENDING_TRANSFER_TTL_MS) {
    throw E.unprocessable("transfer_expired", "This transfer expired. Please start again.");
  }
  const otp = await issueOtp({ userId: user.id, phone: user.phone, purpose: "transfer", context: transactionId });
  return { code: otp.code, expiresAt: otp.expiresAt, phoneHint: maskPhone(user.phone) };
}

/* ----------------------------------------------------------------------------
 * Step 2: enterOTP -> verifyOTP -> updateBalances -> saveTransaction -> notify
 *
 * Everything below happens in ONE database transaction: either all of it
 * (debit sender, credit recipient, mark completed, notify both, audit) or
 * none of it. A wrong code never moves money. (NFR-07)
 * ------------------------------------------------------------------------- */

type ConfirmOutcome =
  | { kind: "done"; replay: boolean }
  | { kind: "otp"; error: ApiError }
  | { kind: "failed"; error: ApiError };

export function confirmTransfer(
  actor: Actor,
  user: UserRow,
  wallet: WalletRow,
  a: { transactionId: string; code: string },
) {
  hit(`transfer-confirm:${user.id}`, 30, 10 * T.MIN);

  const outcome = tx((d): ConfirmOutcome => {
    const row = getJoinedTx(d, a.transactionId);
    if (!row || row.sender_wallet_id !== wallet.id || row.type !== "transfer") {
      throw E.notFound("Transfer not found.");
    }
    // Already confirmed (e.g. double-tap, retry after a lost response): return it, don't redo it.
    if (row.status === "completed" || row.status === "reversed") return { kind: "done", replay: true };
    if (row.status === "failed") {
      throw E.unprocessable("transfer_failed", "This transfer did not go through. Please start again.");
    }
    if (Date.parse(row.created_at) < Date.now() - PENDING_TRANSFER_TTL_MS) {
      d.prepare(`UPDATE transactions SET status='failed', failure_reason='expired', updated_at=? WHERE id=?`).run(nowIso(), row.id);
      return { kind: "failed", error: E.unprocessable("transfer_expired", "This transfer expired. Please start again.") };
    }

    // verifyOTP(code)
    const chk = checkOtp(d, { purpose: "transfer", code: a.code, userId: user.id, context: row.id });
    if (!chk.ok) return { kind: "otp", error: otpError(chk) };

    const now = nowIso();
    const fail = (reason: string, err: ApiError): ConfirmOutcome => {
      d.prepare(`UPDATE transactions SET status='failed', failure_reason=?, updated_at=? WHERE id=?`).run(reason, now, row.id);
      audit(d, actor, "transfer.failed", { type: "transaction", id: row.id }, { reason });
      return { kind: "failed", error: err };
    };

    // The world may have changed since step 1, so re-check everything that matters.
    const sender = d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    if (sender.status !== "active") {
      return fail("account_suspended", new ApiError(403, "account_suspended", "Your account is suspended."));
    }
    const recipientUser = d
      .prepare("SELECT u.id, u.status, u.name FROM wallets w JOIN users u ON u.id = w.user_id WHERE w.id = ?")
      .get(row.recipient_wallet_id) as { id: string; status: string; name: string } | undefined;
    if (!recipientUser || recipientUser.status !== "active") {
      return fail("recipient_unavailable", E.unprocessable("recipient_unavailable", "The recipient can't receive money right now."));
    }
    try {
      checkOutgoing(d, sender.verification_level, wallet.id, row.amount_minor);
    } catch (e) {
      if (e instanceof ApiError) return fail(e.code, e);
      throw e;
    }

    // updateBalances(): the debit only succeeds if funds are sufficient.
    if (debit(d, wallet.id, row.amount_minor, row.id, now) === null) {
      return fail("insufficient_funds", new ApiError(422, "insufficient_funds", "You don't have enough money for this transfer."));
    }
    credit(d, row.recipient_wallet_id!, row.amount_minor, row.id, now);

    // saveTransaction()
    d.prepare(`UPDATE transactions SET status='completed', completed_at=?, updated_at=? WHERE id=?`).run(now, now, row.id);

    // notifyReceived(amount, sender) + confirmation for the sender
    const amountText = `EGP ${(row.amount_minor / 100).toFixed(2)}`;
    notify(d, recipientUser.id, {
      type: "money_received",
      title: "Money received",
      message: `${sender.name} sent you ${amountText}.`,
      data: { transactionId: row.id },
    });
    notify(d, user.id, {
      type: "money_sent",
      title: "Money sent",
      message: `You sent ${amountText} to ${recipientUser.name}.`,
      data: { transactionId: row.id },
    });
    evaluateOutgoing(d, { userId: user.id, walletId: wallet.id, transactionId: row.id, amountMinor: row.amount_minor, kind: "transfer" });
    audit(d, actor, "transfer.completed", { type: "transaction", id: row.id }, { amountMinor: row.amount_minor, to: row.recipient_wallet_id });
    return { kind: "done", replay: false };
  });

  if (outcome.kind !== "done") throw outcome.error;

  const row = getJoinedTx(db(), a.transactionId)!;
  const w = db().prepare("SELECT balance_minor FROM wallets WHERE id = ?").get(wallet.id) as { balance_minor: number };
  return { replay: outcome.replay, transaction: userTxView(row, wallet.id), balance: w.balance_minor / 100 };
}

/** The sender can abandon a transfer that is still waiting for its code. */
export function cancelTransfer(actor: Actor, wallet: WalletRow, transactionId: string) {
  tx((d) => {
    const row = getJoinedTx(d, transactionId);
    if (!row || row.sender_wallet_id !== wallet.id || row.type !== "transfer") throw E.notFound("Transfer not found.");
    if (row.status !== "pending") throw E.conflict("not_pending", "This transfer can no longer be cancelled.");
    d.prepare(`UPDATE transactions SET status='failed', failure_reason='cancelled', updated_at=? WHERE id=?`).run(nowIso(), row.id);
    d.prepare(`UPDATE otps SET consumed_at = ? WHERE purpose='transfer' AND context = ? AND consumed_at IS NULL`).run(nowIso(), row.id);
    audit(d, actor, "transfer.cancelled", { type: "transaction", id: row.id });
  });
}
