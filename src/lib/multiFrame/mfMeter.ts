// (Arthur, Dec 6 13:16 + 13:33) THE CHANGES METER: counts every run of the rented card per account, so Multi-Frame (and the motion editor to
// come) can stay free and still never cost more than was planned. The numbers and the words are mfPool.ts; this file counts, checks, records.
//   - Its own small store (.local/spec0015-phase3/mf-meter.sqlite, like the trial store): one row per card run. It survives restarts.
//   - It only READS the plan (aiCredits.getAccountPlanStatus). No credits are charged; nothing of the credit records is touched.
//   - check: may this account start a card run now?   start/end: one card run (a run that started may always finish; a second run at the
//     same time holds one change, so the last change can never be used twice).
//   - Behind it, the budget switch: all card seconds of the calendar month in dollars against MF_META_BUDGET_USD.
// The tracker itself is not in here: samTrack.ts asks `mfCardStart` before it calls the card and tells `mfCardEnd` when the card answered.
import type { AccountPlanId, AccountPlanStatus } from "../account/plans.ts";
import { MF_BUDGET_ALERT_SHARE, MF_BUDGET_TRIAL_SHARE, MF_BUSY_WORDS, MF_META_BUDGET_USD, MF_POOL, MF_STILL, mfBudgetUsd, mfCardSeconds, mfChangesFor, mfUsedUpWords, type MfScope, type MfTool } from "./mfPool.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

/** What the meter needs to know of an account's plan. */
export type MfPlan = { plan: AccountPlanId; trial: boolean; cycleStart: number; cycleEnd: number; /** why this account gets no changes at all (plain words), else null */ blocked: string | null };
const still = ` Your projects are safe. ${MF_STILL}`;
/** The plan as the meter sees it: an ended trial or plan, an unconfirmed email, an unpaid month or a disputed payment = no changes. */
export function mfPlanOf(status: AccountPlanStatus): MfPlan {
  const blocked = status.lockReason === "trial_ended" ? `Your free trial has ended. Choose a plan to keep using Multi-Frame.${still}`
    : status.lockReason === "plan_ended" ? `Your plan has ended. Choose a plan to keep using Multi-Frame.${still}`
      : status.lockReason === "no_trial" ? `This email address already had its free trial. Choose a plan to use Multi-Frame.${still}`
        : status.emailConfirmNeeded ? `Confirm your email address to use Multi-Frame: open the link in the email we sent you, or type its 6-digit code in the "Confirm your email" box on Home.${still}`
          : status.aiLocked ? `A payment on your account is being checked by your bank, so Multi-Frame waits until that's settled.${still}`
            : status.waitingForPayment ? `Multi-Frame comes back the moment your payment goes through.${still}` : null;
  return { plan: status.plan, trial: status.plan === "trial", cycleStart: status.windowStart, cycleEnd: status.windowEnd, blocked };
}

export type MfState = { ok: boolean; /** changes left (the tighter of today and the month / trial) */ left: number; limit: number; scope: MfScope; /** why not, in plain words (only when !ok) */ message?: string; code?: "blocked" | "used_up" | "busy" };
export type MfTicket = { ownerId: string; tool: MfTool; job: string; trial: boolean };
type Statement = { get(...a: unknown[]): unknown; run(...a: unknown[]): { changes: number | bigint } };
export type MfDb = { exec(sql: string): unknown; prepare(sql: string): Statement };
export type MfDeps = { db: MfDb; plan: (ownerId: string, now: number) => MfPlan; alert: (key: string, text: string, now: number) => void; budgetUsd?: () => number; refillDay?: (at: number) => string };

const monthStart = (now: number) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };
const dayText = (at: number) => new Date(at).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });

export function makeMfMeter(deps: MfDeps) {
  const { db } = deps;
  db.exec(`
    CREATE TABLE IF NOT EXISTS mf_use_v1 (id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL, tool TEXT NOT NULL, job TEXT NOT NULL, at INTEGER NOT NULL, seconds REAL NOT NULL, changes INTEGER NOT NULL, trial INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX IF NOT EXISTS mf_use_v1_owner ON mf_use_v1(owner_id, at);
    CREATE INDEX IF NOT EXISTS mf_use_v1_at ON mf_use_v1(at);
    CREATE TABLE IF NOT EXISTS mf_told_v1 (key TEXT PRIMARY KEY, at INTEGER NOT NULL);
  `);
  const running = new Map<string, number>();   // (card runs going on right now, per account: each holds one change)
  const refused = new Map<string, { at: number; message: string }>();
  const sum = (sql: string, ...a: unknown[]) => (db.prepare(sql).get(...a) as { n: number }).n;
  const budget = () => { const v = deps.budgetUsd?.() ?? Number(process.env.MF_META_BUDGET_USD); return Number.isFinite(v) && v > 0 ? v : MF_META_BUDGET_USD; };
  /** this calendar month's card money, everyone and the free trials alone, as the budget switch counts it */
  const spent = (now: number) => { const from = monthStart(now); return {
    all: mfBudgetUsd(sum("SELECT COALESCE(SUM(seconds), 0) AS n FROM mf_use_v1 WHERE at >= ?", from)),
    trials: mfBudgetUsd(sum("SELECT COALESCE(SUM(seconds), 0) AS n FROM mf_use_v1 WHERE at >= ? AND trial = 1", from)) }; };

  /** May this account start a card run now, and how many changes has it left? (both tools draw on the one pool) */
  function check(ownerId: string, now = Date.now()): MfState {
    const plan = deps.plan(ownerId, now), pool = MF_POOL[plan.plan], cycleScope: MfScope = plan.trial ? "trial" : "month";
    if (plan.blocked) return { ok: false, left: 0, limit: 0, scope: cycleScope, message: plan.blocked, code: "blocked" };
    const held = running.get(ownerId) ?? 0;
    const dayLeft = pool.day - held - sum("SELECT COALESCE(SUM(changes), 0) AS n FROM mf_use_v1 WHERE owner_id = ? AND at >= ?", ownerId, now - DAY_MS);
    const cycleLeft = pool.cycle - held - sum("SELECT COALESCE(SUM(changes), 0) AS n FROM mf_use_v1 WHERE owner_id = ? AND at >= ? AND at < ?", ownerId, plan.cycleStart, plan.cycleEnd);
    const scope: MfScope = cycleLeft <= dayLeft ? cycleScope : "day", left = Math.max(0, Math.min(dayLeft, cycleLeft)), limit = scope === "day" ? pool.day : pool.cycle;
    if (left <= 0) return { ok: false, left: 0, limit, scope, code: "used_up", message: mfUsedUpWords(scope, limit, scope === "month" ? (deps.refillDay ?? dayText)(plan.cycleEnd) : undefined) };
    const s = spent(now), cap = budget();
    if (s.all >= cap || (plan.trial && s.trials >= MF_BUDGET_TRIAL_SHARE * cap)) return { ok: false, left, limit, scope, code: "busy", message: MF_BUSY_WORDS };
    return { ok: true, left, limit, scope };
  }

  /** A card run is about to start: null = not allowed (nothing may reach the card); else it holds one change until `end`. */
  function start(ownerId: string, tool: MfTool, job: string, now = Date.now()): MfTicket | null {
    const state = check(ownerId, now);
    if (!state.ok) { refused.set(ownerId, { at: now, message: state.message ?? MF_BUSY_WORDS }); return null; }
    running.set(ownerId, (running.get(ownerId) ?? 0) + 1);
    return { ownerId, tool, job, trial: deps.plan(ownerId, now).trial };
  }

  /** The card answered (or failed, or was stopped: it was used all the same). wallSeconds = the run as the app saw it. */
  function end(ticket: MfTicket, wallSeconds: number, now = Date.now()): number {
    const held = (running.get(ticket.ownerId) ?? 1) - 1; if (held > 0) running.set(ticket.ownerId, held); else running.delete(ticket.ownerId);
    const count = mfChangesFor(wallSeconds);
    db.prepare("INSERT INTO mf_use_v1 (owner_id, tool, job, at, seconds, changes, trial) VALUES (?, ?, ?, ?, ?, ?, ?)").run(ticket.ownerId, ticket.tool, ticket.job, now, mfCardSeconds(wallSeconds), count, ticket.trial ? 1 : 0);
    tell(now);
    return count;
  }

  /** (Dec 11 16:18, measured: 4 strokes on a head = 2 runs; the first was stopped by his newer stroke before the card ever ran, and still
   *  counted 22.8 "card" seconds and 1 change) A RUN HIS NEWER MARK REPLACED counts no change - it is the same change. Its real card seconds
   *  (0 when the card was never called) go into the month's money all the same. The change it held is let go. */
  function replaced(ticket: MfTicket, cardSeconds: number, now = Date.now()): void {
    const held = (running.get(ticket.ownerId) ?? 1) - 1; if (held > 0) running.set(ticket.ownerId, held); else running.delete(ticket.ownerId);
    if (cardSeconds > 0) db.prepare("INSERT INTO mf_use_v1 (owner_id, tool, job, at, seconds, changes, trial) VALUES (?, ?, ?, ?, ?, ?, ?)").run(ticket.ownerId, ticket.tool, ticket.job, now, mfCardSeconds(cardSeconds), 0, ticket.trial ? 1 : 0);
    tell(now);
  }

  /** (Dec 7, the editor) the point tracker's seconds for a part or a drawing (samSurface): the SAME change, so no change is counted - its card
   *  seconds go into the month's money (the budget switch) all the same */
  function extra(ticket: MfTicket, wallSeconds: number, now = Date.now()): void {
    db.prepare("INSERT INTO mf_use_v1 (owner_id, tool, job, at, seconds, changes, trial) VALUES (?, ?, ?, ?, ?, ?, ?)").run(ticket.ownerId, ticket.tool, ticket.job, now, mfCardSeconds(wallSeconds), 0, ticket.trial ? 1 : 0);
    tell(now);
  }

  /** the owner is told once a month at each line of the budget */
  function tell(now: number) {
    try {
      const s = spent(now), cap = budget(), month = new Date(now).toISOString().slice(0, 7), money = (v: number) => `$${v.toFixed(2)}`;
      const once = (key: string, text: string) => { if (Number(db.prepare("INSERT OR IGNORE INTO mf_told_v1 (key, at) VALUES (?, ?)").run(`${key}:${month}`, now).changes) > 0) deps.alert(`${key}:${month}`, text, now); };
      if (s.all >= cap) once("mf-budget-full", `Multi-Frame's card budget for this month is used up (${money(s.all)} of ${money(cap)}). Multi-Frame now says "busy, try later" to everyone until next month, or until MF_META_BUDGET_USD is raised.`);
      else if (s.all >= MF_BUDGET_ALERT_SHARE * cap) once("mf-budget-70", `Multi-Frame's card spending passed ${Math.round(MF_BUDGET_ALERT_SHARE * 100)}% of this month's budget (${money(s.all)} of ${money(cap)}). At 100% Multi-Frame says "busy" to everyone. Check the Modal dashboard.`);
      if (s.trials >= MF_BUDGET_TRIAL_SHARE * cap) once("mf-budget-trials", `Free trials used their share of Multi-Frame's card budget this month (${money(s.trials)} of ${money(MF_BUDGET_TRIAL_SHARE * cap)}). Trials now see "busy"; members are not affected.`);
    } catch { /* an alert must never break a change */ }
  }

  /** the words of a refusal for this account since `since` (a card run was not allowed to start), else null */
  const refusedSince = (ownerId: string, since: number) => { const r = refused.get(ownerId); return r && r.at >= since ? r.message : null; };
  return { check, start, end, extra, replaced, refusedSince, spent };
}
export type MfMeter = ReturnType<typeof makeMfMeter>;

// ---- the app's own meter (made on first use; kept on the server itself, like the tracker's runs: Next loads the code again, it stays)
type Holder = { meter?: Promise<MfMeter>; claims?: Map<string, { ownerId: string; tool: MfTool }> };
const holder = ((globalThis as { diamondMfMeter?: Holder }).diamondMfMeter ??= {});
const claims = (holder.claims ??= new Map());

function meter(): Promise<MfMeter> {
  { const h = holder as Holder & { pool?: unknown }; if (h.pool !== MF_POOL) { h.pool = MF_POOL; h.meter = undefined; } }   // (TEST ONLY Dec 11 17:38: the new limit counts at once; remove after the Chrome test)
  return (holder.meter ??= (async () => {
    const [{ default: Database }, fs, path, credits, alerts] = await Promise.all([import("better-sqlite3"), import("node:fs"), import("node:path"), import("../account/aiCredits.ts"), import("../account/ownerAlerts.ts")]);
    const root = path.resolve(process.cwd(), ".local/spec0015-phase3"), file = path.join(root, "mf-meter.sqlite");
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    const db = new Database(file); db.pragma("journal_mode = WAL"); db.pragma("busy_timeout = 5000");
    try { fs.chmodSync(file, 0o600); } catch { /* already private */ }
    return makeMfMeter({ db, plan: (ownerId, now) => mfPlanOf(credits.getAccountPlanStatus(ownerId, now)), alert: alerts.ownerAlert });
  })().catch((error) => { holder.meter = undefined; throw error; }));
}
const closed: MfState = { ok: false, left: 0, limit: 0, scope: "day", code: "busy", message: MF_BUSY_WORDS };

/** fix() says whose animation folder this is: every card run on pictures inside it counts for that account. */
export function mfClaim(dir: string, ownerId: string, tool: MfTool = "mf") {
  claims.delete(dir); claims.set(dir, { ownerId, tool });
  while (claims.size > 2000) claims.delete(claims.keys().next().value as string);
}
const ownerOf = (clip: string) => { let best: { ownerId: string; tool: MfTool } | null = null, n = 0; for (const [dir, who] of claims) if (clip.startsWith(dir) && dir.length > n) { best = who; n = dir.length; } return best; };

/** May this account start a change now, and how many has it left? (When the meter itself cannot be read: no, "busy" - never unmetered.) */
export async function mfCheck(ownerId: string): Promise<MfState> {
  try { return (await meter()).check(ownerId); } catch (error) { console.error("[multi-frame] the changes meter could not be read:", error); return closed; }
}
/** A refusal of a card run for this account since `since` (its plain words), else null. */
export async function mfRefusedSince(ownerId: string, since: number): Promise<string | null> {
  try { return (await meter()).refusedSince(ownerId, since); } catch { return MF_BUSY_WORDS; }
}
/** samTrack.ts, before the card is called. "free" = pictures nobody claimed (the exam tools, not the app): not counted.
 *  null = not allowed: the card must not be called. */
export async function mfCardStart(clip: string, job: string): Promise<MfTicket | "free" | null> {
  const who = ownerOf(clip); if (!who) return "free";
  try { return (await meter()).start(who.ownerId, who.tool, job); } catch (error) { console.error("[multi-frame] the changes meter could not be read:", error); return null; }
}
/** samTrack.ts, when the card answered, failed or was stopped. */
export async function mfCardEnd(ticket: MfTicket | "free" | null, wallSeconds: number): Promise<void> {
  if (!ticket || ticket === "free") return;
  try { const n = (await meter()).end(ticket, wallSeconds); console.log(`[multi-frame] changes meter: ${n} change${n === 1 ? "" : "s"} (${mfCardSeconds(wallSeconds).toFixed(1)} card s) for ${ticket.tool}`); }
  catch (error) { console.error("[multi-frame] the changes meter could not write:", error); }
}

/** (Dec 7, the editor) samSurface: may the point tracker run for this clip (the money budget is not used up)? -> a ticket that counts NO change */
export async function mfCarryStart(clip: string, job: string): Promise<MfTicket | "free" | null> {
  const who = ownerOf(clip); if (!who) return "free";
  try { const m = await meter(), st = m.check(who.ownerId); if (!st.ok && st.code !== "used_up") return null; return { ownerId: who.ownerId, tool: who.tool, job, trial: mfPlanOf((await import("../account/aiCredits.ts")).getAccountPlanStatus(who.ownerId, Date.now())).trial }; }
  catch (error) { console.error("[multi-frame] the changes meter could not be read:", error); return null; }
}
/** samTrack.ts: the run was replaced by his newer mark - no change counted, its real card seconds go into the month's money */
export async function mfCardReplaced(ticket: MfTicket | "free" | null, cardSeconds: number): Promise<void> {
  if (!ticket || ticket === "free") return;
  try { (await meter()).replaced(ticket, cardSeconds); console.log(`[multi-frame] changes meter: a run his newer mark replaced - ${cardSeconds > 0 ? `${mfCardSeconds(cardSeconds).toFixed(1)} card s` : "the card was never called"}, no change counted`); }
  catch (error) { console.error("[multi-frame] the changes meter could not write:", error); }
}
/** samSurface, when the card answered: its seconds go into the month's money, no change is counted */
export async function mfCarryEnd(ticket: MfTicket | "free" | null, wallSeconds: number): Promise<void> {
  if (!ticket || ticket === "free") return;
  try { (await meter()).extra(ticket, wallSeconds); console.log(`[multi-frame] changes meter: the point tracker ${mfCardSeconds(wallSeconds).toFixed(1)} card s (same change, not counted again)`); }
  catch (error) { console.error("[multi-frame] the changes meter could not write:", error); }
}
