// (Arthur, Dec 6 13:16 + 13:33: "I can't be losing money off of my app" / "a limit on how many changes") THE CHANGES POOL: the numbers and the
// words, in one place (pure: no network, no database; the page reads it too). The counting itself is mfMeter.ts.
//   - Multi-Frame stays FREE (no credits). Every account has a number of CHANGES: per 24 hours and per month (the plan's own refill cycle;
//     the free trial: for the whole trial). People see changes, never seconds.
//   - ONE pool for two tools: Multi-Frame ("mf") and the motion editor to come ("motion"). A change on one leaves one less for the other.
//   - The money is truly capped: 1 change = up to 41 seconds of the rented card. A run that keeps the card longer counts more changes
//     (ceil(seconds / 41)). Card seconds = the run's time as the app saw it (queue and wake-up included) + the 15 s the card stays awake after.
//     Worst cost of a change = 41 s x 0.0232 cent = 0.95 cent, always under a penny (the app's time holds waiting that is not all billed: the
//     real cost is below it). (Arthur, Dec 13 14:16, "a card that's always awake... Go do the fix": the card stays awake 15 s after a run - it
//     was 4 s with 30 s a change; 15 + 41 keeps the same count for a normal run: up to 26 s is 1 change, as before.)
//     The math per plan: docs/PLAN_MF_MONEY_SAFETY_DEC6.md, "Final numbers". A normal clip is 1 change, a 467-picture clip 2.
import type { AccountPlanId } from "../account/plans.ts";

export type MfTool = "mf" | "motion";
export const MF_TOOLS: readonly MfTool[] = ["mf", "motion"];

/** One change pays for up to this many seconds of the card. */
export const MF_CHANGE_SECONDS = 41;
/** The card stays awake (and is paid) this long after a run. */
export const MF_SLEEP_AFTER_SECONDS = 15;
/** Modal L4 + 1 processor + 6 GB, in US cents a second (Modal's price list, Dec 6). */
export const MF_CARD_CENTS_PER_SECOND = 0.0232;
/** The budget switch counts the card's money a little high, never low. */
export const MF_BUDGET_SAFETY = 1.15;
/** All card spending of a calendar month together, in dollars (the server setting MF_META_BUDGET_USD changes it). */
export const MF_META_BUDGET_USD = 100000;   // (Arthur Dec 14 13:43: no shared limit, "only when your monthly subscription ... ran out"; each account's own changes per day and month are the limit)
/** The owner hears about it at this share of the budget; all free trials together may use this share; at 1 everyone waits. */
export const MF_BUDGET_ALERT_SHARE = 0.7;
export const MF_BUDGET_TRIAL_SHARE = 0.4;

/** THE NUMBERS (shared by both tools, per account). cycle = per month for a plan, the whole trial for a free trial. */
export const MF_POOL: Record<AccountPlanId, { day: number; cycle: number }> = {
  trial: { day: 30, cycle: 100 },   // (back to the real 30: Arthur Dec 13 21:13 "keep 30 changes" before dad's review)
  starter: { day: 40, cycle: 100 },
  creator: { day: 80, cycle: 250 },
  studio: { day: 150, cycle: 600 },
};

/** The card seconds of a run that the app saw take `wallSeconds`. */
export const mfCardSeconds = (wallSeconds: number) => Math.max(0, Number.isFinite(wallSeconds) ? wallSeconds : 0) + MF_SLEEP_AFTER_SECONDS;
/** How many changes a run counts: 1 for up to 41 card seconds, 2 for up to 82, ... */
export const mfChangesFor = (wallSeconds: number) => Math.max(1, Math.ceil(mfCardSeconds(wallSeconds) / MF_CHANGE_SECONDS - 1e-9));
/** What card seconds cost, in dollars, as the budget switch counts them. */
export const mfBudgetUsd = (cardSeconds: number) => (cardSeconds * MF_CARD_CENTS_PER_SECOND * MF_BUDGET_SAFETY) / 100;

/** Which limit is the tighter one right now: today's, the month's, or the free trial's. */
export type MfScope = "day" | "month" | "trial";
export const MF_SCOPES: readonly MfScope[] = ["day", "month", "trial"];
/** Every "no" of the meter ends with these words: the page knows a refusal by them (and shows only the refusal, not an old finding). */
export const MF_STILL = "Your drawing tools still work.";
export const isMfRefusal = (text: unknown): text is string => typeof text === "string" && text.endsWith(MF_STILL);
const changes = (n: number) => `${n} change${n === 1 ? "" : "s"}`;

/** The small line near the Multi-Frame button. */
export const mfLeftLine = (left: number, scope: MfScope) =>
  left > 0 ? `${changes(left)} left ${scope === "day" ? "today" : scope === "month" ? "this month" : "in your free trial"}`
    : scope === "day" ? "No changes left today. More tomorrow." : scope === "month" ? "No changes left this month." : "No changes left in your free trial.";

/** The plain words when the pool is used up. `back` = the day the month's changes come back ("December 14"). */
export const mfUsedUpWords = (scope: MfScope, limit: number, back?: string) =>
  (scope === "day" ? `You've used today's ${limit} free changes. More tomorrow.`
    : scope === "month" ? `You've used this month's ${limit} free changes.${back ? ` They come back on ${back}.` : ""}`
      : `You've used your free trial's ${limit} free changes. Choose a plan for more.`) + ` Nothing was changed. ${MF_STILL}`;
export const MF_BUSY_WORDS = `Multi-Frame is busy right now. Please try again later. Nothing was changed. ${MF_STILL}`;
