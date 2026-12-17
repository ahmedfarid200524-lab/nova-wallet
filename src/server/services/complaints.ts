import { db, tx } from "../db";
import { randomId } from "../lib/crypto";
import { ApiError, E } from "../lib/errors";
import { decodeCursor, pageResult } from "../lib/pagination";
import { nowIso } from "../lib/time";
import { COMPLAINT_MAX_OPEN_PER_USER, REFUND_POLICY } from "../policy";
import { audit } from "./audit";
import { credit, debit } from "./ledger";
import { notify } from "./notifications";
import { getJoinedTx } from "./transactions";
import type { Actor, UserRow, WalletRow } from "./types";

type ComplaintRow = {
  id: string;
  user_id: string;
  kind: "complaint" | "refund_request";
  transaction_id: string | null;
  description: string;
  status: "open" | "in_review" | "resolved" | "rejected";
  resolution_note: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  user_name?: string;
};

const view = (c: ComplaintRow) => ({
  id: c.id,
  userId: c.user_id,
  userName: c.user_name,
  kind: c.kind,
  transactionId: c.transaction_id,
  description: c.description,
  status: c.status,
  resolutionNote: c.resolution_note,
  createdAt: c.created_at,
  updatedAt: c.updated_at,
  resolvedAt: c.resolved_at,
});

/* FR-16 / FR-15: customer side ---------------------------------------------- */

export async function submitComplaint(
  actor: Actor,
  user: UserRow,
  wallet: WalletRow,
  a: { kind: "complaint" | "refund_request"; transactionId?: string; description: string },
) {
  const id = randomId("cmp");
  await tx(async (d) => {
    const open = await d
      .prepare("SELECT COUNT(*) AS n FROM complaints WHERE user_id = ? AND status IN ('open','in_review')")
      .get(user.id) as { n: number };
    if (open.n >= COMPLAINT_MAX_OPEN_PER_USER) {
      throw E.tooMany("You have too many open requests. Please wait for some to be resolved.");
    }

    if (a.kind === "refund_request" && !a.transactionId) {
      throw E.validation({ transactionId: "Choose the transaction you want refunded." });
    }
    if (a.transactionId) {
      const t = await getJoinedTx(d, a.transactionId);
      // You can only raise a case about your own transactions.
      if (!t || (t.sender_wallet_id !== wallet.id && t.recipient_wallet_id !== wallet.id)) {
        throw E.notFound("Transaction not found.");
      }
      if (a.kind === "refund_request") {
        // Only the SENDER of an eligible transfer can ask for money back.
        if (t.sender_wallet_id !== wallet.id || !REFUND_POLICY.eligibleTypes.includes(t.type as "transfer")) {
          throw E.unprocessable("not_refundable", "This transaction can't be refunded.");
        }
        if (t.status !== "completed") {
          throw E.unprocessable("not_refundable", "Only completed transfers can be refunded.");
        }
        if (Date.parse(t.created_at) < Date.now() - REFUND_POLICY.windowMs) {
          throw E.unprocessable("refund_window_closed", "The refund window for this transfer has closed.");
        }
        const dup = await d
          .prepare(
            `SELECT 1 FROM complaints WHERE user_id = ? AND transaction_id = ? AND kind = 'refund_request' AND status IN ('open','in_review')`,
          )
          .get(user.id, a.transactionId);
        if (dup) throw E.conflict("already_requested", "You already have an open refund request for this transfer.");
      }
    }

    const now = nowIso();
    await d.prepare(
      `INSERT INTO complaints (id, user_id, kind, transaction_id, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, user.id, a.kind, a.transactionId ?? null, a.description.trim(), now, now);
    await audit(d, actor, "complaint.submit", { type: "complaint", id }, { kind: a.kind, transactionId: a.transactionId });
  });
  return (await getComplaint(id))!;
}

async function getComplaint(id: string) {
  const c = await db()
    .prepare(`SELECT c.*, u.name AS user_name FROM complaints c JOIN users u ON u.id = c.user_id WHERE c.id = ?`)
    .get(id) as ComplaintRow | undefined;
  return c ? view(c) : undefined;
}

export async function getComplaintForUser(userId: string, id: string) {
  const c = await getComplaint(id);
  if (!c || c.userId !== userId) throw E.notFound("Request not found.");
  return c;
}

export async function listComplaints(f: {
  userId?: string;
  status?: string;
  kind?: string;
  limit: number;
  cursor?: string;
}) {
  const cur = decodeCursor(f.cursor);
  const where: string[] = [];
  const args: unknown[] = [];
  if (f.userId) { where.push("c.user_id = ?"); args.push(f.userId); }
  if (f.status) { where.push("c.status = ?"); args.push(f.status); }
  if (f.kind) { where.push("c.kind = ?"); args.push(f.kind); }
  if (cur) {
    where.push("(c.created_at < ? OR (c.created_at = ? AND c.id < ?))");
    args.push(cur.createdAt, cur.createdAt, cur.id);
  }
  const rows = await db()
    .prepare(
      `SELECT c.*, u.name AS user_name FROM complaints c JOIN users u ON u.id = c.user_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY c.created_at DESC, c.id DESC LIMIT ?`,
    )
    .all(...args, f.limit + 1) as ComplaintRow[];
  return pageResult(rows.map(view), f.limit);
}

/* Reversal (FR-15) ----------------------------------------------------------- */

/**
 * Move a completed transfer's money back from the recipient to the sender.
 * Writes a linked `reversal` transaction and marks the original `reversed`.
 * Throws (changing nothing) if the recipient no longer has the funds; an
 * admin then handles that case manually.
 *
 * Must run inside a `tx()`.
 */
async function reverseInTx(d: ReturnType<typeof db>, actor: Actor, transactionId: string, reason: string) {
  const orig = await getJoinedTx(d, transactionId);
  if (!orig || orig.type !== "transfer") throw E.notFound("Transfer not found.");
  if (orig.status === "reversed") throw E.conflict("already_reversed", "This transfer was already reversed.");
  if (orig.status !== "completed") {
    throw E.unprocessable("not_reversible", "Only completed transfers can be reversed.");
  }
  const already = await d
    .prepare(`SELECT 1 FROM transactions WHERE related_transaction_id = ? AND type = 'reversal'`)
    .get(orig.id);
  if (already) throw E.conflict("already_reversed", "This transfer was already reversed.");

  const id = randomId("txn");
  const now = nowIso();
  await d.prepare(
    `INSERT INTO transactions (id, type, status, amount_minor, sender_wallet_id, recipient_wallet_id, method,
       counterparty_name, note, related_transaction_id, created_by, created_at, updated_at, completed_at)
     VALUES (?, 'reversal', 'completed', ?, ?, ?, 'wallet', 'Refund', ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    orig.amount_minor,
    orig.recipient_wallet_id,
    orig.sender_wallet_id,
    reason,
    orig.id,
    actor.userId,
    now,
    now,
    now,
  );
  if (await debit(d, orig.recipient_wallet_id!, orig.amount_minor, id, now) === null) {
    throw new ApiError(
      422,
      "recipient_insufficient_funds",
      "The recipient no longer has enough balance to reverse this transfer.",
    );
  }
  await credit(d, orig.sender_wallet_id!, orig.amount_minor, id, now);
  await d.prepare(`UPDATE transactions SET status = 'reversed', updated_at = ? WHERE id = ?`).run(now, orig.id);

  const amountText = `EGP ${(orig.amount_minor / 100).toFixed(2)}`;
  if (orig.sender_user_id) {
    await notify(d, orig.sender_user_id, {
      type: "transfer_reversed",
      title: "Transfer refunded",
      message: `${amountText} was returned to your wallet.`,
      data: { transactionId: id, originalTransactionId: orig.id },
    });
  }
  if (orig.recipient_user_id) {
    await notify(d, orig.recipient_user_id, {
      type: "transfer_reversed",
      title: "Transfer reversed",
      message: `A transfer of ${amountText} you received was reversed.`,
      data: { transactionId: id, originalTransactionId: orig.id },
    });
  }
  await audit(d, actor, "transfer.reversed", { type: "transaction", id: orig.id }, { reversalId: id, reason });
  return id;
}

/* Admin side (FR-15, FR-18) ---------------------------------------------------- */

export async function reviewComplaint(
  actor: Actor,
  admin: UserRow,
  id: string,
  a: { status: "in_review" | "resolved" | "rejected"; resolutionNote?: string; reverseTransaction?: boolean },
) {
  await tx(async (d) => {
    const c = await d.prepare("SELECT * FROM complaints WHERE id = ?").get(id) as ComplaintRow | undefined;
    if (!c) throw E.notFound("Request not found.");
    if (c.status === "resolved" || c.status === "rejected") {
      throw E.conflict("already_closed", "This request is already closed.");
    }
    if ((a.status === "resolved" || a.status === "rejected") && !a.resolutionNote?.trim()) {
      throw E.validation({ resolutionNote: "Add a note explaining the decision." });
    }

    let reversalId: string | null = null;
    if (a.reverseTransaction) {
      if (a.status !== "resolved") {
        throw E.unprocessable("invalid_review", "A refund can only be issued when resolving the request.");
      }
      if (c.kind !== "refund_request" || !c.transaction_id) {
        throw E.unprocessable("invalid_review", "Only refund requests linked to a transaction can be refunded.");
      }
      reversalId = await reverseInTx(d, actor, c.transaction_id, `Refund for request ${c.id}`);
    }

    const now = nowIso();
    const closing = a.status !== "in_review";
    await d.prepare(
      `UPDATE complaints SET status = ?, resolution_note = COALESCE(?, resolution_note), reviewed_by = ?,
         updated_at = ?, resolved_at = ? WHERE id = ?`,
    ).run(a.status, a.resolutionNote?.trim() ?? null, admin.id, now, closing ? now : null, id);

    await notify(d, c.user_id, {
      type: "complaint_update",
      title: closing ? (a.status === "resolved" ? "Request resolved" : "Request closed") : "Request in review",
      message: a.resolutionNote?.trim() || "Our team is looking into your request.",
      data: { complaintId: id },
    });
    await audit(d, actor, "complaint.review", { type: "complaint", id }, { status: a.status, reversalId });
  });
  return (await getComplaint(id))!;
}

/** Direct reversal by an admin, e.g. fraud found while investigating (FR-18). */
export function adminReverseTransaction(actor: Actor, transactionId: string, reason: string) {
  return tx((d) => reverseInTx(d, actor, transactionId, reason));
}
