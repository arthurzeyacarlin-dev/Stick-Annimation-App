// The changes meter, simulated with a clock of its own and a store in memory: no card, no network, $0.
//   node --test src/lib/multiFrame/mfMeter.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import Database from "better-sqlite3";
import { accountPlanStatus, addCycles, DAY_MS, TRIAL_DAYS, type AccountPlanId, type AccountPlanRecord } from "../account/plans.ts";
import { makeMfMeter, mfPlanOf, type MfTicket } from "./mfMeter.ts";
import { MF_BUSY_WORDS, MF_CARD_CENTS_PER_SECOND, MF_CHANGE_SECONDS, MF_POOL, mfBudgetUsd, mfChangesFor, mfLeftLine } from "./mfPool.ts";

const T0 = Date.UTC(2026, 11, 6, 12, 0, 0);
const record = (plan: AccountPlanId, extra: Partial<AccountPlanRecord> = {}): AccountPlanRecord => ({ plan, trialStartedAt: T0, periodStartedAt: T0, testUsedExtra: 0, paidPlan: plan === "trial" ? null : plan, paidFrom: T0, paidUntil: T0 + 400 * DAY_MS, ...extra });
function world(accounts: Record<string, AccountPlanRecord>, budgetUsd = 25) {
  const alerts: string[] = [];
  const meter = makeMfMeter({ db: new Database(":memory:"), plan: (id, now) => mfPlanOf(accountPlanStatus(accounts[id], 0, now)), alert: (key) => { alerts.push(key); }, budgetUsd: () => budgetUsd });
  /** one whole card run that the app saw take `wall` seconds; false = it was refused before the card */
  const run = (id: string, now: number, wall = 10, tool: "mf" | "motion" = "mf") => { const t = meter.start(id, tool, `job${now}`, now); if (!t) return false; meter.end(t, wall, now + wall * 1000); return true; };
  return { meter, run, alerts };
}

test("how many changes a run counts: 1 change = up to 41 card seconds, the card's 15 s awake after included", () => {
  assert.equal(mfChangesFor(0), 1); assert.equal(mfChangesFor(18), 1, "the real run of Dec 6: 18.0 s"); assert.equal(mfChangesFor(26), 1); assert.equal(mfChangesFor(26.1), 2);
  assert.equal(mfChangesFor(56), 2); assert.equal(mfChangesFor(67), 2); assert.equal(mfChangesFor(67.1), 3); assert.equal(mfChangesFor(150), 5);
  assert.ok(MF_CHANGE_SECONDS * MF_CARD_CENTS_PER_SECOND < 1, "a change never costs a penny or more (Arthur: always under a penny)");
});

test("a free trial: 29 changes, the 30th, then refused until tomorrow", () => {
  const w = world({ a: record("trial") });
  for (let i = 0; i < 29; i += 1) assert.ok(w.run("a", T0 + i * 60_000));
  assert.deepEqual({ ...w.meter.check("a", T0 + 30 * 60_000) }, { ok: true, left: 1, limit: 30, scope: "day" });
  assert.equal(mfLeftLine(1, "day"), "1 change left today");
  assert.ok(w.run("a", T0 + 30 * 60_000));
  const no = w.meter.check("a", T0 + 31 * 60_000);
  assert.equal(no.ok, false); assert.equal(no.code, "used_up"); assert.match(no.message!, /^You've used today's 30 free changes\. More tomorrow\./);
  assert.equal(w.run("a", T0 + 31 * 60_000), false, "the card is not called");
  assert.match(w.meter.refusedSince("a", T0 + 31 * 60_000)!, /today's 30 free changes/);
  assert.equal(w.meter.refusedSince("a", T0 + 32 * 60_000), null);
  assert.equal(w.meter.check("a", T0 + DAY_MS + 31 * 60_000).left, 30, "24 hours later the day is fresh");
});

test("a long clip counts 2, a loop (re-teach) is a card run and counts too, a failed run was still the card", () => {
  const w = world({ a: record("trial") });
  assert.ok(w.run("a", T0, 52)); assert.equal(w.meter.check("a", T0 + 60_000).left, 28, "52 s + 4 s = 2 changes");
  assert.ok(w.run("a", T0 + 120_000, 9)); assert.equal(w.meter.check("a", T0 + 180_000).left, 27, "the loop: 1 more");
  const t = w.meter.start("a", "mf", "failed", T0 + 200_000) as MfTicket; w.meter.end(t, 3, T0 + 203_000);
  assert.equal(w.meter.check("a", T0 + 240_000).left, 26);
});

test("a run that started holds one change: the last change cannot be used twice at the same time", () => {
  const w = world({ a: record("trial") });
  for (let i = 0; i < 29; i += 1) w.run("a", T0 + i * 1000);
  const t = w.meter.start("a", "mf", "last", T0 + 60_000); assert.ok(t);
  assert.equal(w.meter.start("a", "mf", "second", T0 + 61_000), null);
  w.meter.end(t!, 12, T0 + 72_000);
  assert.equal(w.meter.check("a", T0 + 80_000).ok, false);
});

test("the whole trial has 100; an ended trial, an ended plan and an unconfirmed email get none", () => {
  const w = world({ a: record("trial"), ended: record("trial", { trialStartedAt: T0 - (TRIAL_DAYS + 1) * DAY_MS }), gone: record("starter", { planEnded: true }), unpaid: record("starter", { paidFrom: null, paidUntil: null }) });
  let made = 0; for (let day = 0; day < 5; day += 1) for (let i = 0; i < 30; i += 1) if (w.run("a", T0 + day * (DAY_MS + 60_000) + i * 1000)) made += 1;
  assert.equal(made, 100);
  const no = w.meter.check("a", T0 + 6 * DAY_MS); assert.equal(no.scope, "trial"); assert.match(no.message!, /^You've used your free trial's 100 free changes\. Choose a plan for more\./);
  for (const id of ["ended", "gone", "unpaid"]) { const s = w.meter.check(id, T0); assert.equal(s.ok, false, id); assert.equal(s.code, "blocked"); assert.equal(w.run(id, T0), false); }
  assert.match(w.meter.check("ended", T0).message!, /^Your free trial has ended\./);
  const prod = mfPlanOf({ ...accountPlanStatus(record("trial"), 0, T0), emailConfirmNeeded: true });
  assert.match(prod.blocked!, /^Confirm your email address/);
});

test("a plan: the month's number, then it comes back on the refill day", () => {
  const w = world({ b: record("starter") }), pool = MF_POOL.starter;
  let made = 0; for (let day = 0; day < 10 && made < pool.cycle; day += 1) for (let i = 0; i < pool.day; i += 1) if (w.run("b", T0 + day * (DAY_MS + 60_000) + i * 1000)) made += 1;
  assert.equal(made, pool.cycle);
  const no = w.meter.check("b", T0 + 12 * DAY_MS);
  assert.equal(no.ok, false); assert.equal(no.scope, "month"); assert.match(no.message!, new RegExp(`^You've used this month's ${pool.cycle} free changes\\. They come back on January 6\\.`));
  const next = addCycles(T0, 1) + 1000, s = w.meter.check("b", next);
  assert.equal(s.ok, true); assert.equal(s.left, pool.day, "the new month is fresh (today's number is the tighter one again)");
});

test("two tools drain the one pool", () => {
  const w = world({ a: record("trial") });
  for (let i = 0; i < 15; i += 1) { assert.ok(w.run("a", T0 + i * 2000, 10, "mf")); assert.ok(w.run("a", T0 + i * 2000 + 1000, 10, "motion")); }
  assert.equal(w.meter.check("a", T0 + 60_000).ok, false);
  assert.equal(w.run("a", T0 + 60_000, 10, "motion"), false); assert.equal(w.run("a", T0 + 60_000, 10, "mf"), false);
});

test("the budget switch: trials wait at 40%, the owner hears at 70%, everyone waits at 100%", () => {
  // a 1-dollar budget: one 150 s job counts 154 s x 0.0232 c x 1.15 = 4.1 cents
  const accounts: Record<string, AccountPlanRecord> = { member: record("studio") }; for (let i = 0; i < 40; i += 1) accounts[`t${i}`] = record("trial");
  const w = world(accounts, 1), job = mfBudgetUsd(154);
  let n = 0; while (w.meter.spent(T0).trials < 0.4) { assert.ok(w.run(`t${n}`, T0 + n * 1000, 150), `trial job ${n}`); n += 1; }
  assert.equal(n, Math.ceil(0.4 / job));
  const t = w.meter.check(`t${n}`, T0 + 100_000); assert.equal(t.ok, false); assert.equal(t.code, "busy"); assert.equal(t.message, MF_BUSY_WORDS);
  assert.equal(w.run(`t${n}`, T0 + 100_000), false);
  assert.ok(w.alerts.some((k) => k.startsWith("mf-budget-trials")));
  assert.equal(w.meter.check("member", T0 + 100_000).ok, true, "members are not held up by the trials");
  let m = 0; while (w.meter.spent(T0).all < 1) { assert.ok(w.run("member", T0 + 200_000 + m * 1000, 150)); m += 1; if (w.meter.spent(T0).all >= 0.7 && w.meter.spent(T0).all < 1) assert.ok(w.alerts.some((k) => k.startsWith("mf-budget-70"))); }
  const all = w.meter.check("member", T0 + 900_000); assert.equal(all.ok, false); assert.equal(all.message, MF_BUSY_WORDS);
  assert.ok(w.alerts.some((k) => k.startsWith("mf-budget-full")));
  assert.equal(w.alerts.filter((k) => k.startsWith("mf-budget-70")).length, 1, "told once a month");
  assert.equal(w.meter.check("member", Date.UTC(2027, 0, 1, 0, 0, 1)).ok, true, "a new calendar month: open again");
});
