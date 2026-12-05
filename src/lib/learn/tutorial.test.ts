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

test("(Arthur, 20:39) the flow: the main interface -> make it -> the editor -> edit it (Multi-Frame) -> make it longer -> export when it is done", () => {
  const { t, saved } = fresh(); t.start();
  assert.equal(t.coach(V)!.title, "This is Home"); assert.equal(t.number, 1);
  t.press("next"); assert.equal(t.coach(V)!.title, "Your first animation: what should happen?"); assert.deepEqual(t.coach(V)!.lit, ['[data-tour="animate-home"]']);
  t.note({ kind: "press" }); t.note({ kind: "place", place: "dashboard" }); assert.equal(t.record.step, "ask", "clicking elsewhere never moves it on");
  t.note({ kind: "animate", from: "home" }); assert.equal(t.record.step, "plan");
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: true })!.title, "Waiting for your plan…");
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: true, planCard: true })!.title, "This is the plan and its price");
  t.note({ kind: "animate", from: "plan" }); assert.equal(t.record.step, "making");
  t.note({ kind: "landed" }); assert.equal(t.coach(V)!.title, "This is the editor"); assert.equal(t.number, 3);
  t.press("next"); assert.equal(t.record.step, "watch");
  t.note({ kind: "watched" }); assert.equal(t.coach(V)!.title, "Now edit your video"); assert.equal(t.number, 4);
  assert.deepEqual(t.coach(V)!.buttons.map((b) => b.label), ["Multi-Frame", "Ask the AI", "Skip this step"]);
  t.press("mf"); assert.equal(t.record.step, "mf-on");
  t.note({ kind: "mf-on" }); t.note({ kind: "mf-change-waiting" }); t.note({ kind: "mf-done" }); assert.equal(t.record.step, "longer"); assert.equal(t.number, 5);
  t.press("skip"); assert.equal(t.coach(V)!.title, "Your video is done: export it"); assert.equal(t.number, 6);
  t.note({ kind: "place", place: "export" }); t.note({ kind: "exported" }); assert.equal(t.record.step, "end"); assert.equal(t.coach(V), null);
  t.press("done"); assert.equal(t.record.state, "done");
  assert.ok(saved.length > 10 && saved.at(-1)!.state === "done", "every step is saved on the account at once");
});

test("edit it with the AI instead: send it, wait for it to land, then make it longer", () => {
  const { t } = fresh(); t.start(); t.record.step = "edit-pick";
  t.press("ai"); assert.equal(t.coach(V)!.title, "Ask the AI to change it");
  t.note({ kind: "ai-sent", text: "make him jump higher" }); assert.equal(t.record.step, "ai-edit-wait");
  t.note({ kind: "landed" }); assert.equal(t.record.step, "longer");
  const b = fresh().t; b.start(); b.record.step = "edit-pick"; b.note({ kind: "mf-on" }); assert.equal(b.record.step, "mf-change", "turning Multi-Frame on by itself counts too");
});

test("asking from the editor's AI box counts for 'tell the AI' too; a failure says no credits were used and the next send goes on", () => {
  const { t } = fresh(); t.start(); t.press("next");
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: true })!.lit[0], 'form[aria-label="AI Animator message composer"]');
  t.note({ kind: "ai-sent", text: "x" }); assert.equal(t.record.step, "plan");
  t.note({ kind: "ai-failed" }); assert.match(t.coach(V)!.title, /no credits were used/);
  t.note({ kind: "ai-sent", text: "y" }); assert.equal(t.coach({ ...V, planCard: true })!.title, "This is the plan and its price");
});

test("Multi-Frame can't tell what he means twice: Skip becomes the main button (a tutorial never ends in a dead end)", () => {
  const { t } = fresh(); t.start(); t.record.step = "mf-change";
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

test("(Arthur, 20:39: never pops up again and again) left = no card at all, only Home's button; closed = gone for good; nothing brings it back by itself", () => {
  const { t } = fresh(); t.leave(); assert.equal(t.canContinue, true); assert.equal(t.welcome, false); assert.equal(t.coach(V), null);
  for (const n of [{ kind: "animate", from: "home" }, { kind: "landed" }, { kind: "watched" }, { kind: "place", place: "home" }] as const) t.note(n);
  assert.equal(t.record.state, "left", "no note ever re-opens a left tutorial"); assert.equal(t.coach(V), null);
  t.continue(false); assert.equal(t.active, true);
  t.record.step = "watch"; t.leave(); t.continue(false); assert.equal(t.record.step, "ask");
  t.record.step = "watch"; t.leave(); t.continue(true); assert.equal(t.record.step, "watch");
  t.leave(); t.close(); assert.equal(t.record.state, "done"); assert.equal(t.canContinue, false);
  t.note({ kind: "animate", from: "home" }); assert.equal(t.record.state, "done", "a closed tutorial hears nothing");
  t.restart(5); assert.equal(t.record.step, "home"); assert.equal(t.active, true, "only Settings → Start the tutorial brings it back");
});

test("a saved record is read back the same (reload, another tab, the phone); junk is ignored", () => {
  assert.deepEqual(readTutorial({ state: "active", step: "mf-go", startedAt: 7 }), { state: "active", step: "mf-go", startedAt: 7 });
  assert.equal(readTutorial({ state: "weird", step: "ask" }), null); assert.equal(readTutorial(null), null);
});

test("(Dec 4, 21:41) the AI changes it at once with no plan and nothing lands: 'It's done' moves on, the tutorial never gets stuck", () => {
  const { t } = fresh(); t.start(); t.record.step = "ai-edit-wait";
  const c = t.coach({ ...V, place: "editor", aiOpen: true })!; assert.equal(c.buttons[0].label, "It's done");
  assert.equal(t.coach({ ...V, place: "editor", aiOpen: false })!.title, "The AI's answer is in the AI box");
  t.press("next"); assert.equal(t.record.step, "longer");
  t.record.step = "longer-wait"; t.press("next"); assert.equal(t.record.step, "export-open");
});
