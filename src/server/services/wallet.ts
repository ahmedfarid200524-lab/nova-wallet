import { db, tx } from "../db";
import { randomId } from "../lib/crypto";
import { ApiError, E } from "../lib/errors";
import { maskIban } from "../lib/identifiers";
import { nowIso } from "../lib/time";
import { getBankingGateway, getPaymentGateway } from "../providers";
import { audit } from "./audit";
import { isCardExpired } from "./cards";
import { findIdempotent, recordIdempotent, requestHash } from "./idempotency";
import { credit, debit } from "./ledger";
import { checkAddMoney, checkOutgoing, limitsView } from "./limits";
import { notify } from "./notifications";
import { evaluateOutgoing } from "./risk";
import { expireStalePending, getJoinedTx, userTxView } from "./transactions";
import type { Actor, UserRow, WalletRow } from "./types";

/* FR-05 -------------------------------------------------------------------- */

async function walletOrThrow(userId: string): Promise<WalletRow> {
  const w = await db().prepare("SELECT * FROM wallets WHERE user_id = ?").get(userId) as WalletRow | undefined;
  if (!w) throw E.notFound("Wallet not found.");
  return w;
}

export async function getWalletView(user: UserRow) {
  const w = await walletOrThrow(user.id);
  await expireStalePending(db(), w.id);
  return {
    id: w.id,
    balance: w.balance_minor / 100,
    currency: w.currency,
    limits: await limitsView(db(), user.verification_level, w.id),
  };
}

const requireActive = (u: UserRow) => {
  if (u.status !== "active") throw new ApiError(403, "account_suspended", "Your account is suspended.");
};

/* FR-06 Add money ---------------------------------------------------------- */

/**
 * Two short DB transactions around ONE external call:
 *   A) validate, check limits, record a PENDING top-up (+ idempotency key)
 *   -- charge the card via the payment gateway (no DB lock held) --
 *   B) credit the wallet and complete it, or mark it failed.
 * The wallet is only credited after the gateway approves.
 */
export async function addMoney(
  actor: Actor,
  user: UserRow,
  a: { amountMinor: number; cardId: string; idempotencyKey: string },
) {
  requireActive(user);
  const wallet = await walletOrThrow(user.id);
  const hash = requestHash({ t: "add", amount: a.amountMinor, card: a.cardId });

  const step = await tx(async (d) => {
    const existing = await findIdempotent(d, user.id, a.idempotencyKey, hash);
    if (existing) return { replay: true as const, id: existing.id };

    const fresh = await d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    requireActive(fresh);
    await checkAddMoney(d, fresh.verification_level, wallet.id, a.amountMinor);

    const card = await d
      .prepare("SELECT * FROM cards WHERE id = ? AND user_id = ? AND deleted_at IS NULL")
      .get(a.cardId, user.id) as
      | { token: string; brand: string; last4: string; exp_month: number; exp_year: number }
      | undefined;
    if (!card) throw E.notFound("Card not found.");
    if (isCardExpired(card.exp_month, card.exp_year)) {
      throw E.unprocessable("card_expired", "This card has expired. Choose another card.");
    }

    const id = randomId("txn");
    const now = nowIso();
    await d.prepare(
      `INSERT INTO transactions (id, type, status, amount_minor, recipient_wallet_id, method,
         counterparty_name, counterparty_ref, created_by, created_at, updated_at)
       VALUES (?, 'add_money', 'pending', ?, ?, 'card', ?, ?, ?, ?, ?)`,
    ).run(id, a.amountMinor, wallet.id, `${card.brand} •••• ${card.last4}`, card.last4, user.id, now, now);
    await recordIdempotent(d, user.id, a.idempotencyKey, hash, id);
    await audit(d, actor, "wallet.add_money.initiated", { type: "transaction", id }, { amountMinor: a.amountMinor });
    return { replay: false as const, id, cardToken: card.token };
  });

  if (!step.replay) {
    let outcome;
    try {
      outcome = await getPaymentGateway().charge({
        cardToken: step.cardToken,
        amountMinor: a.amountMinor,
        currency: wallet.currency,
        reference: step.id,
      });
    } catch (e) {
      // Unknown outcome (timeout, network). Leave it PENDING and do NOT credit:
      // safe for the wallet, and an operator can reconcile with the gateway.
      console.error("Payment gateway error", e);
      throw E.unavailable("payment_unavailable", "We couldn't reach the payment provider. Check your history before retrying.");
    }

    await tx(async (d) => {
      const row = (await getJoinedTx(d, step.id))!;
      if (row.status !== "pending") return;
      const now = nowIso();
      if (outcome.status === "approved") {
        await credit(d, wallet.id, a.amountMinor, step.id, now);
        await d.prepare(
          `UPDATE transactions SET status = 'completed', provider_ref = ?, completed_at = ?, updated_at = ? WHERE id = ?`,
        ).run(outcome.providerRef, now, now, step.id);
        await notify(d, user.id, {
          type: "money_added",
          title: "Money added",
          message: `EGP ${(a.amountMinor / 100).toFixed(2)} was added to your wallet.`,
          data: { transactionId: step.id },
        });
        await audit(d, actor, "wallet.add_money.completed", { type: "transaction", id: step.id });
      } else {
        await d.prepare(
          `UPDATE transactions SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ?`,
        ).run(outcome.reason, now, step.id);
        await audit(d, actor, "wallet.add_money.declined", { type: "transaction", id: step.id }, { reason: outcome.reason });
      }
    });
  }

  const row = (await getJoinedTx(db(), step.id))!;
  const w = await walletOrThrow(user.id);
  return { replay: step.replay, transaction: userTxView(row, wallet.id), balance: w.balance_minor / 100 };
}

/* FR-07 Withdraw ----------------------------------------------------------- */

/**
 * The wallet is debited FIRST (so the money can't be spent twice while the
 * bank transfer is in flight). If the bank then rejects the payout, the money
 * is put back automatically.
 */
export async function withdraw(
  actor: Actor,
  user: UserRow,
  a: { amountMinor: number; iban: string; holderName: string; idempotencyKey: string },
) {
  requireActive(user);
  const wallet = await walletOrThrow(user.id);
  const iban = a.iban.replace(/\s+/g, "").toUpperCase();
  const hash = requestHash({ t: "wd", amount: a.amountMinor, iban, holder: a.holderName.trim() });

  const step = await tx(async (d) => {
    const existing = await findIdempotent(d, user.id, a.idempotencyKey, hash);
    if (existing) return { replay: true as const, id: existing.id };

    const fresh = await d.prepare("SELECT * FROM users WHERE id = ?").get(user.id) as UserRow;
    requireActive(fresh);
    await checkOutgoing(d, fresh.verification_level, wallet.id, a.amountMinor);

    const id = randomId("txn");
    const now = nowIso();
    await d.prepare(
      `INSERT INTO transactions (id, type, status, amount_minor, sender_wallet_id, method,
         counterparty_name, counterparty_ref, created_by, created_at, updated_at)
       VALUES (?, 'withdraw', 'pending', ?, ?, 'bank', ?, ?, ?, ?, ?)`,
    ).run(id, a.amountMinor, wallet.id, a.holderName.trim(), maskIban(iban), user.id, now, now);

    if (await debit(d, wallet.id, a.amountMinor, id, now) === null) {
      throw new ApiError(422, "insufficient_funds", "You don't have enough money for this withdrawal.");
    }
    await recordIdempotent(d, user.id, a.idempotencyKey, hash, id);
    await audit(d, actor, "wallet.withdraw.initiated", { type: "transaction", id }, { amountMinor: a.amountMinor });
    return { replay: false as const, id };
  });

  if (!step.replay) {
    let outcome;
    try {
      outcome = await getBankingGateway().payout({
        iban,
        holderName: a.holderName.trim(),
        amountMinor: a.amountMinor,
        currency: wallet.currency,
        reference: step.id,
      });
    } catch (e) {
      // Unknown outcome: keep the withdrawal PENDING with the money held.
      console.error("Banking gateway error", e);
      throw E.unavailable("bank_unavailable", "We couldn't reach the bank. Your withdrawal is pending; check your history.");
    }

    await tx(async (d) => {
      const row = (await getJoinedTx(d, step.id))!;
      if (row.status !== "pending") return;
      const now = nowIso();
      if (outcome.status === "sent") {
        await d.prepare(
          `UPDATE transactions SET status = 'completed', provider_ref = ?, completed_at = ?, updated_at = ? WHERE id = ?`,
        ).run(outcome.providerRef, now, now, step.id);
        await notify(d, user.id, {
          type: "money_withdrawn",
          title: "Withdrawal sent",
          message: `EGP ${(a.amountMinor / 100).toFixed(2)} is on its way to ${row.counterparty_name}.`,
          data: { transactionId: step.id },
        });
        await evaluateOutgoing(d, { userId: user.id, walletId: wallet.id, transactionId: step.id, amountMinor: a.amountMinor, kind: "withdraw" });
        await audit(d, actor, "wallet.withdraw.completed", { type: "transaction", id: step.id });
      } else {
        await credit(d, wallet.id, a.amountMinor, step.id, now); // give the money back
        await d.prepare(
          `UPDATE transactions SET status = 'failed', failure_reason = ?, updated_at = ? WHERE id = ?`,
        ).run(outcome.reason, now, step.id);
        await notify(d, user.id, {
          type: "withdrawal_failed",
          title: "Withdrawal failed",
          message: `Your withdrawal of EGP ${(a.amountMinor / 100).toFixed(2)} failed and the money is back in your wallet.`,
          data: { transactionId: step.id },
        });
        await audit(d, actor, "wallet.withdraw.failed", { type: "transaction", id: step.id }, { reason: outcome.reason });
      }
    });
  }

  const row = (await getJoinedTx(db(), step.id))!;
  const w = await walletOrThrow(user.id);
  return { replay: step.replay, transaction: userTxView(row, wallet.id), balance: w.balance_minor / 100 };
}
