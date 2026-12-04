import { test } from "node:test";
import assert from "node:assert/strict";
import { readTutorial, startTutorial, Tutorial, type TutorialRecord } from "./tutorial.ts";

const V = { place: "home" as const, phone: false, aiOpen: false, planCard: false, hasAnimation: false };
const fresh = () => { const saved: TutorialRecord[] = []; const t = new Tutorial(startTutorial({ hadRecord: false, projects: 0, now: 1 })); t.onRecord = (r) => saved.push(r); return { t, saved }; };

test("a NEW account gets the welcome by itself; an older account never does", () => {
  assert.equal(startTutorial({ hadRecord: false, projects: 0, now: 1 }).state, "new");
  assert.equal(startTutorial({ hadRecord: true, projects: 0, now: 1 }).state, "done");
  assert.equal(startTutorial({ hadRecord: false, projects: 3, now: 1 }).state, "done");
  const { t } = fresh(); assert.equal(t.welcome, true); assert.equal(t.coach(V), null, "the welcome card is drawn by the screen");
});

test("the whole way, each step ends on the REAL button: ask -> plan -> making -> watch -> Multi-Frame -> the AI way -> longer -> export -> end", () => {
  const { t, saved } = fresh(); t.start();
  assert.equal(t.coach(V)!.title, "Tell the AI what happens"); assert.deepEqual(t.coach(V)!.lit, ['[data-tour="animate-home"]']);
  t.note({ kind: "press" }); t.note({ kind: "place", place: "dashboard" }); assert.equal(t.record.step, "ask", "clicking elsewhere never moves it on");
  t.note({ kind: "animate", from: "home" }); assert.equal(t.record.step, "plan"); assert.equal(t.number, 2);
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: true })!.title, "The AI is writing your plan…");
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: true, planCard: true })!.title, "This is the plan and its price");
  t.note({ kind: "animate", from: "plan" }); assert.equal(t.record.step, "making");
  assert.match(t.coach(V)!.text, /Animate → Watch → Change it → Make it longer → Export/);
  t.note({ kind: "landed" }); assert.equal(t.record.step, "watch");
  t.note({ kind: "watched" }); assert.equal(t.record.step, "mf-on"); assert.equal(t.number, 5);
  t.note({ kind: "mf-on" }); t.note({ kind: "mf-change-waiting" }); t.note({ kind: "mf-done" }); assert.equal(t.record.step, "ai-way");
  t.press("next"); assert.equal(t.record.step, "longer"); assert.equal(t.number, 6);
  t.press("skip"); assert.equal(t.record.step, "export-open"); assert.equal(t.number, 7);
  t.note({ kind: "place", place: "export" }); t.note({ kind: "exported" }); assert.equal(t.record.step, "end"); assert.equal(t.coach(V), null);
  t.press("done"); assert.equal(t.record.state, "done");
  assert.ok(saved.length > 10 && saved.at(-1)!.state === "done", "every step is saved on the account at once");
});

test("asking from the editor's AI box counts for step 1 too; a failure says no credits were used and the next send goes on", () => {
  const { t } = fresh(); t.start();
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: true })!.lit[0], 'form[aria-label="AI Animator message composer"]');
  t.note({ kind: "ai-sent", text: "x" }); assert.equal(t.record.step, "plan");
  t.note({ kind: "ai-failed" }); assert.match(t.coach(V)!.title, /no credits were used/);
  t.note({ kind: "ai-sent", text: "y" }); assert.equal(t.coach({ ...V, planCard: true })!.title, "This is the plan and its price");
});

test("Multi-Frame can't tell what he means twice: Skip becomes the main button (a tutorial never ends in a dead end)", () => {
  const { t } = fresh(); t.start(); for (const n of ["landed", "watched"] as const) void n;
  t.record.step = "mf-change";
  t.note({ kind: "mf-cant" }); assert.notEqual(t.coach(V)!.buttons[0].main, true);
  t.note({ kind: "mf-cant" }); assert.equal(t.coach(V)!.title, "Multi-Frame needs ONE change"); assert.equal(t.coach(V)!.buttons[0].main, true);
  t.press("skip"); assert.equal(t.record.step, "longer");
});

test("making it longer: he sends it, the tutorial waits quietly until it lands, then export", () => {
  const { t } = fresh(); t.start(); t.record.step = "longer";
  t.note({ kind: "ai-sent", text: "then he bows" }); assert.equal(t.record.step, "longer-wait");
  t.note({ kind: "animate", from: "plan" }); assert.equal(t.record.step, "longer-wait");
  t.note({ kind: "landed" }); assert.equal(t.record.step, "export-open");
});

test("leave, continue, close: leaving keeps the step; continue without an animation starts at step 1; closed = done for good", () => {
  const { t } = fresh(); t.leave(); assert.equal(t.canContinue, true); assert.equal(t.coach(V), null, "a left tutorial shows nothing but Home's Continue button");
  t.continue(false); assert.equal(t.active, true);
  t.record.step = "watch"; t.leave(); t.continue(false); assert.equal(t.record.step, "ask");
  t.record.step = "watch"; t.leave(); t.continue(true); assert.equal(t.record.step, "watch");
  t.leave(); t.close(); assert.equal(t.record.state, "done"); t.note({ kind: "animate", from: "home" }); assert.equal(t.record.step, "watch", "a closed tutorial hears nothing");
  t.restart(5); assert.equal(t.record.step, "ask"); assert.equal(t.active, true);
});

test("a saved record is read back the same (reload, another tab, the phone); junk is ignored", () => {
  assert.deepEqual(readTutorial({ state: "active", step: "mf-go", startedAt: 7 }), { state: "active", step: "mf-go", startedAt: 7 });
  assert.equal(readTutorial({ state: "weird", step: "ask" }), null); assert.equal(readTutorial(null), null);
});
