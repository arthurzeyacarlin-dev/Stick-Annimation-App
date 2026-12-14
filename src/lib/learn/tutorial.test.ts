import { test } from "node:test";
import assert from "node:assert/strict";
import { HOW, ORDER, readTutorial, startTutorial, STEPS, Tutorial, type TutorialRecord } from "./tutorial.ts";

const V = { place: "home" as const, phone: false, aiOpen: false, planCard: false, hasAnimation: false };
const E = { ...V, place: "editor" as const };
const fresh = () => { const saved: TutorialRecord[] = []; const t = new Tutorial(startTutorial({ hadRecord: false, projects: 0, now: 1 })); t.onRecord = (r) => saved.push(r); return { t, saved }; };

test("a NEW account gets the welcome by itself; an older account never does", () => {
  assert.equal(startTutorial({ hadRecord: false, projects: 0, now: 1 }).state, "new");
  assert.equal(startTutorial({ hadRecord: true, projects: 0, now: 1 }).state, "done");
  assert.equal(startTutorial({ hadRecord: false, projects: 3, now: 1 }).state, "done");
  const { t } = fresh(); assert.equal(t.welcome, true); assert.equal(t.coach(V), null, "the welcome card is drawn by the screen");
});

test("the whole guide: type it, say yes, press Play, change one thing, done", () => {
  const { t, saved } = fresh(); t.start(); t.press("try");
  assert.equal(t.coach(V)!.title, "What should happen?"); assert.deepEqual(t.coach(V)!.lit, ['[data-tour="animate-home"]']); assert.equal(t.number, 1);
  t.note({ kind: "press" }); t.note({ kind: "place", place: "dashboard" }); assert.equal(t.record.step, "ask", "clicking elsewhere never moves it on");
  t.note({ kind: "animate", from: "home" }); assert.equal(t.record.step, "plan"); assert.equal(t.number, 2);
  assert.equal(t.coach({ ...E, aiOpen: true })!.title, "The AI is making your plan");
  assert.equal(t.coach({ ...E, aiOpen: true, planCard: true })!.title, "This is your plan");
  t.note({ kind: "animate", from: "plan" }); assert.equal(t.record.step, "making");
  t.note({ kind: "landed" }); assert.equal(t.coach(E)!.text, "Press Play."); assert.equal(t.number, 3);
  t.note({ kind: "watched" }); assert.equal(t.coach({ ...E, playing: true })!.title, "You made this!", "never pushed while he watches"); assert.equal(t.coach(E)!.text, "Use Multi-Frame with any drawing tool, or ask the AI."); assert.equal(t.number, STEPS);
  t.note({ kind: "mf-on" }); assert.equal(t.record.step, "mf-change");
  t.note({ kind: "mf-change-waiting" }); assert.equal(t.coach(E)!.title, "Press the blue button");
  assert.equal(t.coach({ ...E, mfBusy: true })!.title, "It does every frame for you");
  t.note({ kind: "mf-done" }); assert.equal(t.record.step, "end"); assert.equal(t.coach(E)!.buttons[0].label, "Done");
  t.press("done"); assert.equal(t.record.state, "done"); assert.equal(t.coach(E), null);
  assert.ok(saved.length >= 8 && saved.at(-1)!.state === "done", "every step is saved on the account at once");
});

test("(Arthur, Dec 12) once and never again: closed at ANY step = gone for good; only Settings brings it back", () => {
  for (const step of ORDER) {
    const { t, saved } = fresh(); t.start(); t.press("try"); t.record.step = step; t.close();
    assert.equal(t.record.state, "done"); assert.equal(saved.at(-1)!.state, "done", "saved on the account");
    for (const n of [{ kind: "animate", from: "home" }, { kind: "landed" }, { kind: "watched" }, { kind: "mf-on" }, { kind: "place", place: "home" }] as const) t.note(n);
    assert.equal(t.record.state, "done"); assert.equal(t.welcome, false); assert.equal(t.coach(V), null); assert.equal(t.coach(E), null);
  }
  const { t } = fresh(); t.close(); assert.equal(t.record.state, "done", "No thanks on the welcome too");
  t.restart(5); assert.equal(t.active, true); assert.equal(t.record.step, "how");
});

test("the last card goes away by itself when he goes on working", () => {
  for (const n of [{ kind: "ai-sent", text: "then he bows" }, { kind: "exported" }, { kind: "place", place: "export" }] as const) {
    const { t } = fresh(); t.start(); t.press("try"); t.record.step = "end"; t.note(n); assert.equal(t.record.state, "done");
  }
  const { t } = fresh(); t.start(); t.press("try"); t.record.step = "end"; t.note({ kind: "place", place: "editor" }); assert.equal(t.record.state, "active");
});

test("typing in the editor's AI box counts too; a failure says no credits were used and the next send goes on", () => {
  const { t } = fresh(); t.start(); t.press("try");
  assert.equal(t.coach({ ...E, aiOpen: true })!.lit[0], 'form[aria-label="AI Animator message composer"]');
  t.note({ kind: "ai-sent", text: "x" }); assert.equal(t.record.step, "plan");
  t.note({ kind: "ai-failed" }); assert.match(t.coach(E)!.text, /No credits were used/);
  t.note({ kind: "ai-sent", text: "y" }); assert.equal(t.coach({ ...E, planCard: true })!.title, "This is your plan");
});

test("he turns Multi-Frame on before pressing Play: the guide follows him", () => {
  const { t } = fresh(); t.start(); t.press("try"); t.record.step = "watch"; t.note({ kind: "mf-on" }); assert.equal(t.record.step, "mf-change");
});

test("never a dead end: every step waits for something he can do, has a Skip, or works by itself; not understood twice = Skip is the main button", () => {
  const { t } = fresh(); t.start(); t.press("try");
  for (const s of ["mf-on", "mf-change", "mf-go"] as const) { t.record.step = s; assert.ok(t.coach(E)!.buttons.some((b) => b.do === "skip"), s); t.press("skip"); assert.equal(t.record.step, "end"); }
  t.record.step = "mf-change"; t.note({ kind: "mf-cant" }); assert.notEqual(t.coach(E)!.buttons[0].main, true);
  t.note({ kind: "mf-cant" }); assert.equal(t.coach(E)!.title, "Just one thing"); assert.equal(t.coach(E)!.buttons[0].main, true);
});

test("plain and short: no card says more than 25 words", () => {
  const { t } = fresh(); t.start(); t.press("try");
  assert.equal((() => { t.record.step = "how"; return t.coach(V); })(), null, "the workflow has its own card");
  for (const h of HOW) assert.ok(h.text.split(/\s+/).length <= 20, h.text);
  for (const s of ORDER.filter((x) => x !== "how")) for (const v of [V, E, { ...E, aiOpen: true }, { ...E, aiOpen: true, planCard: true }, { ...E, mfBusy: true }]) {
    t.record.step = s; const c = t.coach(v)!; assert.ok(`${c.title} ${c.text}`.split(/\s+/).length <= 25, `${s}: ${c.title} ${c.text}`);
  }
});

test("a saved record is read back the same; one of the longer guide before Dec 12 is understood; 'left' is closed for good; junk is ignored", () => {
  assert.deepEqual(readTutorial({ state: "active", step: "mf-go", startedAt: 7 }), { state: "active", step: "mf-go", startedAt: 7 });
  assert.deepEqual(readTutorial({ state: "active", step: "edit-pick", startedAt: 7 }), { state: "active", step: "mf-on", startedAt: 7 });
  assert.equal(readTutorial({ state: "left", step: "home" })!.state, "done"); assert.equal(readTutorial({ state: "done", step: "end" })!.state, "done");
  assert.equal(readTutorial({ state: "weird", step: "ask" }), null); assert.equal(readTutorial(null), null);
});

test("(Dec 13) the tour opens with the whole workflow, and nobody has to make an animation", () => {
  const { t } = fresh(); t.start(); assert.equal(t.record.step, "how"); assert.equal(HOW.length, 4);
  assert.match(HOW.map((h) => h.text).join(" "), /Multi-Frame/); t.close(); assert.equal(t.record.state, "done");
  const b = fresh().t; b.start(); b.note({ kind: "ai-sent" } as never); assert.equal(b.record.step, "plan", "he just went ahead");
});
