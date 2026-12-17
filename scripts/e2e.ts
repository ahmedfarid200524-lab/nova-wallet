/**
 * End-to-end API check against a RUNNING dev server (OTP_DEV_ECHO must be on).
 *
 *   LOCAL_DB_DIR=/some/scratch-dir npx next dev -p 3100        (embedded Postgres, no DATABASE_URL)
 *   ADMIN_PASSWORD='Admin-passphrase-2026' LOCAL_DB_DIR=/some/scratch-dir npx tsx scripts/create-admin.ts "Root Admin" admin@nova.test 01099998888
 *   BASE=http://localhost:3100 npx tsx scripts/e2e.ts
 *
 * Stop the dev server before running create-admin (the embedded database allows one process).
 * Use a throwaway database: it creates users and moves (fake) money. Never point it at Neon production.
 */
const BASE = process.env.BASE ?? "http://localhost:3100";
let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, extra?: unknown) {
  if (ok) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.log(`  ✗ ${name}`, extra !== undefined ? JSON.stringify(extra) : "");
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any; // API bodies are asserted on at runtime
type Res = { status: number; body: Json; headers: Headers };
class Client {
  cookie = "";
  async call(method: string, path: string, opts: { body?: unknown; key?: string; headers?: Record<string, string> } = {}): Promise<Res> {
    const headers: Record<string, string> = { "content-type": "application/json", ...(opts.headers ?? {}) };
    if (this.cookie) headers.cookie = this.cookie;
    if (opts.key) headers["idempotency-key"] = opts.key;
    const r = await fetch(BASE + path, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
    const set = r.headers.get("set-cookie");
    if (set) {
      const c = set.split(";")[0];
      this.cookie = c.endsWith("=") ? "" : c;
    }
    const text = await r.text();
    let body: Json = text;
    try { body = JSON.parse(text); } catch {}
    return { status: r.status, body, headers: r.headers };
  }
  get = (p: string) => this.call("GET", p);
  post = (p: string, body?: unknown, key?: string) => this.call("POST", p, { body: body ?? {}, key });
}

const uid = () => Math.random().toString(36).slice(2, 12);
const rnd = () => Math.floor(Math.random() * 1e8).toString().padStart(8, "0");

function ibanEG(endsWith?: string): string {
  const bban = (rnd() + rnd() + rnd() + "0").slice(0, 25 - (endsWith?.length ?? 0)) + (endsWith ?? "");
  const num = bban + "1416" + "00";
  let rem = 0;
  for (const ch of num) rem = (rem * 10 + Number(ch)) % 97;
  return "EG" + String(98 - rem).padStart(2, "0") + bban;
}

async function signUp(c: Client, o: { name: string; email: string; phone: string; nationalId: string; password: string }) {
  const card = { token: "tok_" + uid(), brand: "Visa", last4: "4242", expMonth: 12, expYear: 2030, holderName: o.name.toUpperCase() };
  const r1 = await c.post("/api/auth/register", { ...o, card });
  if (r1.status !== 202) throw new Error("register failed " + JSON.stringify(r1.body));
  const r2 = await c.post("/api/auth/register/verify", { challengeId: r1.body.data.challengeId, code: r1.body.data.devCode });
  if (r2.status !== 201) throw new Error("verify failed " + JSON.stringify(r2.body));
  return { r1, r2 };
}

async function main() {
  const run = uid();
  const A = new Client(), B = new Client(), ADMIN = new Client(), ANON = new Client();
  const pw = "Passw0rd-" + run;
  const aPhone = "010" + rnd(), bPhone = "011" + rnd();
  const aEmail = `a_${run}@nova.test`, bEmail = `b_${run}@nova.test`;
  const nidA = "29501011" + "2" + String(Math.floor(Math.random() * 1e4)).padStart(4, "0") + "7"; // gov 12, last digit 7 => approved
  const nidB = "29902151" + "2" + String(Math.floor(Math.random() * 1e4)).padStart(4, "0") + "5";

  console.log("\n[1] Validation & sign-up (FR-01, FR-03, FR-04)");
  const bad = await ANON.post("/api/auth/register", { name: "X", email: "nope", phone: "123", password: "short", nationalId: "1" });
  check("invalid sign-up rejected with field errors", bad.status === 400 && bad.body.error.code === "validation_error" && !!bad.body.error.details.email, bad.body);
  const su = await signUp(A, { name: "Alex Morgan", email: aEmail, phone: aPhone, nationalId: nidA, password: pw });
  check("sign-up verified, session cookie set", !!A.cookie.startsWith("nova_session="));
  check("wallet auto-created with id NW...", /^NW\d{10}$/.test(su.r2.body.data.user.wallet.id));
  check("identity auto-approved => verified level", su.r2.body.data.user.verificationLevel === "verified", su.r2.body.data.user);
  check("raw national ID never returned (last4 only)", !JSON.stringify(su.r2.body).includes(nidA) && su.r2.body.data.user.nationalIdLast4 === nidA.slice(-4));
  check("password hash never returned", !JSON.stringify(su.r2.body).includes("scrypt"));
  const dup = await ANON.post("/api/auth/register", { name: "Alex", email: aEmail, phone: aPhone, password: pw, nationalId: nidA });
  check("duplicate registration rejected (409, no field leak)", dup.status === 409 && dup.body.error.code === "already_registered", dup.body);
  await signUp(B, { name: "Sara Ali", email: bEmail, phone: bPhone, nationalId: nidB, password: pw });
  const bWallet = (await B.get("/api/me")).body.data.wallet.id as string;

  console.log("\n[2] Wrong OTP at sign-up never creates an account");
  const c = new Client();
  const r1 = await c.post("/api/auth/register", { name: "Ghost User", email: `g_${run}@nova.test`, phone: "012" + rnd(), password: pw, nationalId: "29701011" + "2" + "1111" + "3" });
  const wrong = r1.body.data.devCode === "000000" ? "111111" : "000000";
  const rv = await c.post("/api/auth/register/verify", { challengeId: r1.body.data.challengeId, code: wrong });
  check("wrong sign-up OTP => 422 invalid_otp with attemptsLeft", rv.status === 422 && rv.body.error.code === "invalid_otp" && rv.body.error.details.attemptsLeft === 4, rv.body);
  check("no session issued", c.cookie === "");

  console.log("\n[3] Login with 2FA (FR-02, FR-17)");
  const l1 = await ANON.post("/api/auth/login", { identifier: aEmail, password: "Wrong-pass-1" });
  check("wrong password => generic 401", l1.status === 401 && l1.body.error.code === "invalid_credentials");
  const l1b = await ANON.post("/api/auth/login", { identifier: "nobody@nova.test", password: "Wrong-pass-1" });
  check("unknown user => identical error (no enumeration)", l1b.status === 401 && l1b.body.error.message === l1.body.error.message);
  const L = new Client();
  const l2 = await L.post("/api/auth/login", { identifier: aPhone, password: pw }); // login by phone
  check("login by phone => OTP challenge, no session yet", l2.status === 200 && l2.body.data.twoFactorRequired === true && L.cookie === "", l2.body);
  const l3 = await L.post("/api/auth/login/verify", { challengeId: l2.body.data.challengeId, code: l2.body.data.devCode });
  check("OTP verified => session", l3.status === 200 && L.cookie.startsWith("nova_session="), l3.body);
  const lo = await L.post("/api/auth/logout");
  check("logout clears cookie", lo.status === 200 && L.cookie === "");
  const afterLogout = await L.get("/api/me");
  check("after logout => 401", afterLogout.status === 401);

  console.log("\n[4] Auth, CSRF & input hardening");
  check("unauthenticated /api/wallet => 401", (await ANON.get("/api/wallet")).status === 401);
  const csrf = await A.call("POST", "/api/auth/change-password", { body: { currentPassword: pw, newPassword: "Another-pass-9" }, headers: { origin: "https://evil.example" } });
  check("cross-origin state change blocked (403)", csrf.status === 403, csrf.body);
  check("non-admin blocked from /api/admin (403)", (await A.get("/api/admin/stats")).status === 403);
  const big = await A.call("POST", "/api/cards", { body: { token: "x".repeat(40000) } });
  check("oversized body rejected", big.status === 413 || big.status === 400, big.status);
  check("responses are no-store", (await A.get("/api/wallet")).headers.get("cache-control") === "no-store");

  console.log("\n[5] Add money (FR-06) + idempotency (NFR-03)");
  const cards = (await A.get("/api/cards")).body.data.cards;
  check("card from sign-up is linked, token not exposed", cards.length === 1 && !("token" in cards[0]));
  const k1 = "add-" + uid();
  const am1 = await A.call("POST", "/api/wallet/add-money", { body: { amount: 1000, cardId: cards[0].id }, key: k1 });
  check("add 1000 => completed, balance 1000", am1.status === 201 && am1.body.data.balance === 1000, am1.body);
  const am2 = await A.call("POST", "/api/wallet/add-money", { body: { amount: 1000, cardId: cards[0].id }, key: k1 });
  check("same Idempotency-Key replays, balance still 1000", am2.status === 200 && am2.body.data.replay === true && am2.body.data.balance === 1000, am2.body);
  const am3 = await A.call("POST", "/api/wallet/add-money", { body: { amount: 5, cardId: cards[0].id }, key: k1 });
  check("same key + different body => 422", am3.status === 422 && am3.body.error.code === "idempotency_key_reused");
  check("missing Idempotency-Key => 400", (await A.post("/api/wallet/add-money", { amount: 5, cardId: cards[0].id })).status === 400);
  check("0.001 / negative / 1e3 amounts rejected", (await Promise.all([0.001, -5, "1e3", 0].map((amount) => A.call("POST", "/api/wallet/add-money", { body: { amount, cardId: cards[0].id }, key: "bad-" + uid() })))).every((r) => r.status === 400));
  const decl = await A.post("/api/cards", { token: "tok_decline_" + uid(), brand: "Visa", last4: "0002", expMonth: 1, expYear: 2031, holderName: "ALEX MORGAN" });
  const dr = await A.call("POST", "/api/wallet/add-money", { body: { amount: 50, cardId: decl.body.data.id }, key: "d-" + uid() });
  check("declined card => failed tx, balance unchanged", dr.body.data?.transaction?.status === "failed" && dr.body.data.balance === 1000, dr.body);
  const over = await A.call("POST", "/api/wallet/add-money", { body: { amount: 999999, cardId: cards[0].id }, key: "o-" + uid() });
  check("top-up over per-transaction limit blocked", over.status === 422 && over.body.error.code === "per_transaction_limit", over.body);

  console.log("\n[6] Transfer: details -> OTP -> balances (sequence diagram)");
  const lk = await A.post("/api/transfers/lookup", { to: bPhone });
  check("recipient lookup returns masked name", lk.status === 200 && lk.body.data.name === "Sara A." && lk.body.data.walletId === bWallet, lk.body);
  check("lookup of unknown number => 404", (await A.post("/api/transfers/lookup", { to: "01055555555" })).status === 404);
  check("self transfer blocked", (await A.call("POST", "/api/transfers", { body: { to: su.r2.body.data.user.wallet.id, amount: 5 }, key: "s-" + uid() })).body.error?.code === "self_transfer");
  const poor = await A.call("POST", "/api/transfers", { body: { to: bPhone, amount: 5000 }, key: "p-" + uid() });
  check("insufficient funds => 422 before any OTP", poor.status === 422 && poor.body.error.code === "insufficient_funds", poor.body);

  const tk = "tr-" + uid();
  const t1 = await A.call("POST", "/api/transfers", { body: { to: bPhone, amount: 250.5, note: "lunch" }, key: tk });
  check("transfer initiated => pending + OTP challenge", t1.status === 202 && t1.body.data.transaction.status === "pending" && !!t1.body.data.challenge.devCode, t1.body);
  const tid = t1.body.data.transaction.id;
  check("balance untouched while pending", (await A.get("/api/wallet")).body.data.balance === 1000);
  check("recipient can't see a pending transfer", (await B.get(`/api/transactions/${tid}`)).status === 404);
  const wrongT = t1.body.data.challenge.devCode === "000000" ? "111111" : "000000";
  const cw = await A.post(`/api/transfers/${tid}/confirm`, { code: wrongT });
  check("wrong OTP => 422, NO money moved", cw.status === 422 && (await A.get("/api/wallet")).body.data.balance === 1000, cw.body);
  const t1r = await A.call("POST", "/api/transfers", { body: { to: bPhone, amount: 250.5, note: "lunch" }, key: tk });
  check("re-sent initiate with same key doesn't create a second transfer", t1r.body.data.replay === true && t1r.body.data.transaction.id === tid);
  const ok = await A.post(`/api/transfers/${tid}/confirm`, { code: t1.body.data.challenge.devCode });
  check("correct OTP => completed, A=749.50", ok.status === 200 && ok.body.data.transaction.status === "completed" && ok.body.data.balance === 749.5, ok.body);
  const again = await A.post(`/api/transfers/${tid}/confirm`, { code: t1.body.data.challenge.devCode });
  check("confirming twice is a no-op replay, not a second debit", again.status === 200 && again.body.data.replay === true && again.body.data.balance === 749.5, again.body);
  check("recipient credited exactly once (B=250.50)", (await B.get("/api/wallet")).body.data.balance === 250.5);
  const bSees = await B.get(`/api/transactions/${tid}`);
  check("recipient sees it as incoming from Alex", bSees.body.data.direction === "in" && bSees.body.data.name === "Alex Morgan" && bSees.body.data.signedAmount === 250.5, bSees.body);
  const bn = await B.get("/api/notifications");
  check("recipient notified (FR-11)", bn.body.data.items.some((n: Json) => n.type === "money_received") && bn.body.data.unreadCount >= 1);
  const an = await A.get("/api/notifications");
  check("sender notified", an.body.data.items.some((n: Json) => n.type === "money_sent"));
  const mr = await B.post("/api/notifications/read", { ids: "all" });
  check("mark all read", mr.status === 200 && (await B.get("/api/notifications?unread=true")).body.data.items.length === 0);

  console.log("\n[7] History, filters, statements (FR-09, FR-10)");
  const hist = await A.get("/api/transactions?limit=2");
  check("history paginates with cursor", hist.body.data.items.length === 2 && !!hist.body.data.nextCursor, hist.body);
  const page2 = await A.get(`/api/transactions?limit=50&cursor=${encodeURIComponent(hist.body.data.nextCursor)}`);
  check("page 2 doesn't repeat page 1", page2.body.data.items.every((i: Json) => !hist.body.data.items.some((j: Json) => j.id === i.id)));
  check("filter direction=out&q=sara", (await A.get("/api/transactions?direction=out&q=sara")).body.data.items.every((i: Json) => i.direction === "out"));
  check("LIKE wildcard in search is escaped", (await A.get("/api/transactions?q=%25")).body.data.items.length === 0);
  const csv = await A.call("GET", `/api/statements/export?month=${new Date().toISOString().slice(0, 7)}`);
  check("CSV statement downloads", csv.status === 200 && typeof csv.body === "string" && csv.body.includes("Net"), String(csv.body).slice(0, 80));
  const stmts = await A.get("/api/statements");
  check("statements list has current month totals", stmts.body.data.statements[0].current === true && stmts.body.data.statements[0].moneyOut === 250.5, stmts.body.data.statements[0]);

  console.log("\n[8] Double-spend race (NFR-07): 5 x EGP 300 against EGP 749.50 balance");
  const pend: { id: string; code: string }[] = [];
  for (let i = 0; i < 5; i++) {
    const r = await A.call("POST", "/api/transfers", { body: { to: bPhone, amount: 300 }, key: `race-${run}-${i}` });
    pend.push({ id: r.body.data.transaction.id, code: r.body.data.challenge.devCode });
  }
  const results = await Promise.all(pend.map((p) => A.post(`/api/transfers/${p.id}/confirm`, { code: p.code })));
  const okCount = results.filter((r) => r.status === 200).length;
  const aBal = (await A.get("/api/wallet")).body.data.balance;
  const bBal = (await B.get("/api/wallet")).body.data.balance;
  check("exactly 2 of 5 succeed", okCount === 2, results.map((r) => r.status));
  check("sender never negative, money conserved", aBal === 149.5 && aBal + bBal === 1000, { aBal, bBal });

  console.log("\n[9] Withdraw (FR-07)");
  const goodIban = ibanEG(), badIban = ibanEG("0000");
  check("invalid IBAN rejected", (await A.call("POST", "/api/wallet/withdraw", { body: { amount: 10, iban: "EG00123", holderName: "Alex" }, key: "w-" + uid() })).status === 400);
  const w1 = await A.call("POST", "/api/wallet/withdraw", { body: { amount: 49.5, iban: goodIban, holderName: "Alex Morgan" }, key: "w-" + uid() });
  check("withdrawal completes, balance 100", w1.status === 201 && w1.body.data.transaction.status === "completed" && w1.body.data.balance === 100, w1.body);
  check("IBAN masked in history", !JSON.stringify(w1.body).includes(goodIban));
  const w2 = await A.call("POST", "/api/wallet/withdraw", { body: { amount: 40, iban: badIban, holderName: "Alex Morgan" }, key: "w-" + uid() });
  check("bank rejects => failed AND money returned", w2.body.data.transaction.status === "failed" && w2.body.data.balance === 100, w2.body);
  check("overdraw withdrawal blocked", (await A.call("POST", "/api/wallet/withdraw", { body: { amount: 500, iban: goodIban, holderName: "Alex Morgan" }, key: "w-" + uid() })).body.error?.code === "insufficient_funds");

  console.log("\n[10] Complaint + refund by admin (FR-15, FR-16, FR-18)");
  const cp = await A.post("/api/complaints", { kind: "complaint", description: "The app showed an error twice during a top-up." });
  check("complaint submitted", cp.status === 201 && cp.body.data.status === "open", cp.body);
  check("refund of someone else's tx blocked", (await B.post("/api/complaints", { kind: "refund_request", transactionId: tid, description: "Please refund this transfer, it was a mistake." })).status === 422);
  const rf = await A.post("/api/complaints", { kind: "refund_request", transactionId: tid, description: "I sent this to the wrong person by mistake." });
  check("refund request on own transfer accepted", rf.status === 201, rf.body);
  check("duplicate open refund blocked", (await A.post("/api/complaints", { kind: "refund_request", transactionId: tid, description: "Sending the same request again." })).status === 409);
  const al = await ADMIN.post("/api/auth/login", { identifier: "admin@nova.test", password: "Admin-passphrase-2026" });
  const av = await ADMIN.post("/api/auth/login/verify", { challengeId: al.body.data.challengeId, code: al.body.data.devCode });
  check("admin signs in via OTP", av.status === 200 && av.body.data.user.role === "admin", av.body);
  const q = await ADMIN.get("/api/admin/complaints?status=open&kind=refund_request");
  check("admin sees the refund request queue", q.body.data.items.some((i: Json) => i.id === rf.body.data.id));
  const noNote = await ADMIN.call("PATCH", `/api/admin/complaints/${rf.body.data.id}`, { body: { status: "resolved", reverseTransaction: true } });
  check("closing needs a resolution note", noNote.status === 400);
  const beforeA = (await A.get("/api/wallet")).body.data.balance, beforeB = (await B.get("/api/wallet")).body.data.balance;
  const rv2 = await ADMIN.call("PATCH", `/api/admin/complaints/${rf.body.data.id}`, { body: { status: "resolved", resolutionNote: "Verified with both parties.", reverseTransaction: true } });
  check("refund resolved + money reversed", rv2.status === 200 && rv2.body.data.status === "resolved", rv2.body);
  check("A got 250.50 back, B lost 250.50", (await A.get("/api/wallet")).body.data.balance === beforeA + 250.5 && (await B.get("/api/wallet")).body.data.balance === beforeB - 250.5);
  check("original now marked reversed", (await A.get(`/api/transactions/${tid}`)).body.data.status === "reversed");
  check("reversing twice is refused", (await ADMIN.post(`/api/admin/transactions/${tid}/reverse`, { reason: "second attempt" })).status === 409);

  console.log("\n[11] Admin: suspend, risk flags, audit, reconcile");
  const reco = await ADMIN.get("/api/admin/reconcile");
  check("ledger reconciles with all wallet balances (NFR-07)", reco.body.data.ok === true && reco.body.data.mismatches.length === 0, reco.body);
  const bId = (await B.get("/api/me")).body.data.id;
  check("suspend requires a reason", (await ADMIN.post(`/api/admin/users/${bId}/status`, { status: "suspended" })).status === 400);
  const sus = await ADMIN.post(`/api/admin/users/${bId}/status`, { status: "suspended", reason: "Investigation" });
  check("user suspended", sus.status === 200 && sus.body.data.status === "suspended", sus.body);
  check("suspended user's live session is dead", (await B.get("/api/wallet")).status === 401);
  const bl = await new Client().post("/api/auth/login", { identifier: bEmail, password: pw });
  check("suspended user can't log in (403)", bl.status === 403 && bl.body.error.code === "account_suspended", bl.body);
  const toB = await A.call("POST", "/api/transfers", { body: { to: bPhone, amount: 1 }, key: "sb-" + uid() });
  check("can't send to a suspended account", toB.status === 404, toB.body);
  const audit = await ADMIN.get("/api/admin/audit?limit=100");
  const actions = new Set(audit.body.data.items.map((i: Json) => i.action));
  check("audit trail covers money + admin actions", ["transfer.completed", "transfer.reversed", "user.suspend", "complaint.review", "wallet.withdraw.completed"].every((a) => actions.has(a)), [...actions]);
  check("audit log has no secrets", !JSON.stringify(audit.body).match(/scrypt|nova_session|\b\d{14}\b/));
  const stats = await ADMIN.get("/api/admin/stats");
  check("admin stats respond", stats.status === 200 && typeof stats.body.data.users === "number");

  console.log("\n[12] Password change (FR-13) & lockout");
  const cp1 = await A.post("/api/auth/change-password", { currentPassword: "nope-nope-1", newPassword: "Brand-new-pw-1" });
  check("wrong current password refused", cp1.status === 422 && cp1.body.error.code === "wrong_password");
  const cp2 = await A.post("/api/auth/change-password", { currentPassword: pw, newPassword: "Brand-new-pw-1" });
  check("password changed", cp2.status === 200);
  const lockC = new Client();
  let last: Res | null = null;
  for (let i = 0; i < 6; i++) last = await lockC.post("/api/auth/login", { identifier: aEmail, password: "bad-password-" + i });
  check("account locks after repeated failures (429 + Retry-After)", last!.status === 429 && !!last!.headers.get("retry-after"), last!.body);

  console.log("\n[13] Forgot / reset password");
  const R = new Client();
  const rPhone = "015" + rnd(), rEmail = `r_${run}@nova.test`;
  await signUp(R, { name: "Reset Person", email: rEmail, phone: rPhone, nationalId: "29601011" + "2" + "2222" + "3", password: pw });
  const fUnknown = await ANON.post("/api/auth/forgot-password", { identifier: `nobody_${run}@nova.test` });
  const fKnown = await ANON.post("/api/auth/forgot-password", { identifier: rEmail });
  check("unknown and known accounts get the same response shape", fUnknown.status === 200 && fKnown.status === 200 && !!fUnknown.body.data.challengeId && !!fKnown.body.data.challengeId);
  check("no code issued for unknown account", !fUnknown.body.data.devCode && !!fKnown.body.data.devCode);
  const badReset = await ANON.post("/api/auth/reset-password", { challengeId: fKnown.body.data.challengeId, code: fKnown.body.data.devCode === "000000" ? "111111" : "000000", newPassword: "Reset-pass-123" });
  check("wrong reset code refused", badReset.status === 422 && badReset.body.error.code === "invalid_otp");
  const fakeReset = await ANON.post("/api/auth/reset-password", { challengeId: fUnknown.body.data.challengeId, code: "123456", newPassword: "Reset-pass-123" });
  check("reset with the fake challenge refused", fakeReset.status === 422);
  const goodReset = await ANON.post("/api/auth/reset-password", { challengeId: fKnown.body.data.challengeId, code: fKnown.body.data.devCode, newPassword: "Reset-pass-123" });
  check("correct code resets the password", goodReset.status === 200, goodReset.body);
  check("old session is signed out", (await R.get("/api/me")).status === 401);
  check("old password no longer works", (await new Client().post("/api/auth/login", { identifier: rEmail, password: pw })).status === 401);
  check("new password works", (await new Client().post("/api/auth/login", { identifier: rEmail, password: "Reset-pass-123" })).status === 200);
  check("reset code can't be reused", (await ANON.post("/api/auth/reset-password", { challengeId: fKnown.body.data.challengeId, code: fKnown.body.data.devCode, newPassword: "Another-pass-456" })).status === 422);

  console.log(`\n${failed === 0 ? "ALL PASSED" : "FAILURES"}: ${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error("\nTEST CRASHED:", e);
  process.exit(2);
});
