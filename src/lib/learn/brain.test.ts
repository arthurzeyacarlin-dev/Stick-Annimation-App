// The teaching brain, story by story (docs/TEACHING_REBUILD_PLAN_DEC4.md 2.9). Run: node --test src/lib/learn/brain.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { Brain, TIP_IDS, WORDS, faded, readRecord, startRecord, teachAgain, wordCount, type Note, type View } from "./brain.ts";

const setup = (projects = 0) => {
  let t = 1_000_000;
  const record = startRecord({ projects, now: t });
  const brain = new Brain(record, () => t);
  const saved: unknown[] = []; brain.onRecord = (r) => saved.push(r);
  const go = (ms: number) => { t += ms; };
  const base: View = { place: "home", phone: false, hasAnimation: false, aiOpen: false, aiMaking: false, aiTalking: false, planCard: false, playing: false, busy: false,
    writing: false, multiFrame: false, mfWaiting: false, emailConfirmNeeded: false, projects, visible: () => true };
  let view: View = { ...base };
  // (the tip card asks the brain all the time: a change on the screen is seen at once)
  const at = (patch: Partial<View>) => { view = { ...view, ...patch }; brain.pick(view); };
  const say = (...notes: Note[]) => { for (const n of notes) brain.note(n); };
  const pick = () => brain.pick(view)?.id ?? null;
  /** look around for ms (pointer moving, nothing pressed), picking every second; returns the first tip that showed */
  const wait = (ms: number) => { let got: string | null = null; for (let s = 0; s < ms; s += 1000) { go(1000); brain.note({ kind: "move" }); got ??= pick(); } return got; };
  return { brain, go, at, say, pick, wait, saved, now: () => t };
};

test("word limits: Next tips and Stuck help 18 words at most, must-reads 25", () => {
  for (const [id, text] of Object.entries(WORDS)) {
    const must = id === "gate-price" || id === "two-ways" || id === "mf-step1";
    assert.ok(wordCount(text) <= (must ? 25 : 18), `${id}: ${wordCount(text)} words`);
  }
  for (const id of TIP_IDS) assert.ok(id in WORDS, `${id} has words`);
});

test("who is new: no record and no projects = full; an older account = only stuck help; a chosen Off stays off", () => {
  assert.equal(startRecord({ projects: 0, now: 1 }).level, "full");
  const older = startRecord({ projects: 3, now: 1 });
  assert.equal(older.level, "less"); assert.deepEqual(older.learned, ["all-basics"]);
  assert.equal(startRecord({ projects: 0, oldLevel: "off", now: 1 }).level, "off");
  assert.equal(readRecord({ schema: "guidance/v1" }), null);
  assert.equal(readRecord(startRecord({ projects: 0, now: 5 }))?.startedAt, 5);
});

test("it fades: after 10 animations or 30 days only stuck help; Teach me again brings it all back", () => {
  const r = startRecord({ projects: 0, now: 0 });
  assert.equal(faded(r, 1000), false);
  assert.equal(faded({ ...r, made: 10 }, 1000), true);
  assert.equal(faded(r, 31 * 24 * 3600_000), true);
  const again = teachAgain({ ...r, made: 12, learned: ["play"], level: "less" }, 99);
  assert.equal(again.level, "full"); assert.deepEqual(again.learned, []); assert.equal(faded(again, 100), false);
});

test("Story A: animate right away - quiet on Home, must-read on the first plan card, gone on Animate", () => {
  const s = setup();
  assert.equal(s.pick(), null, "Home: quiet at first");
  s.go(2000); s.say({ kind: "press" }, { kind: "animate", from: "home" });   // typed in Home's box, pressed Animate
  s.at({ place: "editor", aiOpen: true }); s.say({ kind: "ai-open" });
  s.go(500); assert.equal(s.pick(), null, "the first 3 s on a new screen: let him look");
  s.at({ writing: true }); s.go(4000); assert.equal(s.pick(), null, "never while he writes");
  s.at({ writing: false, aiTalking: true }); s.go(3000); assert.equal(s.pick(), null, "the AI is talking: its words are the tip");
  s.at({ aiTalking: false, planCard: true }); s.go(1000);
  assert.equal(s.pick(), "gate-price", "Must-read #1 on the first plan card");
  assert.equal(s.brain.pick({ ...viewOf(s), planCard: true })?.kind, "must");
  s.say({ kind: "press" }, { kind: "animate", from: "plan" });
  s.at({ planCard: false, aiOpen: false, aiMaking: true }); s.say({ kind: "ai-close", typed: true });
  s.go(1000); assert.equal(s.pick(), "ai-making", "closed the window while it makes: told once");
  s.at({ aiMaking: false, hasAnimation: true }); s.say({ kind: "landed" }, { kind: "card-up", id: "its-yours" });
  s.go(30_000); assert.equal(s.pick(), null, "the It's yours card is up: no second card");
  s.say({ kind: "card-down", id: "its-yours" }, { kind: "played" }, { kind: "watched" });
  s.go(1000); assert.equal(s.pick(), "two-ways", "Must-read #2 after the card is gone and he watched");
  s.say({ kind: "press" }, { kind: "mf-on" });
  s.at({ multiFrame: true }); s.go(1000);
  assert.equal(s.pick(), "mf-step1", "Must-read #3: Multi-Frame's first time");
  s.say({ kind: "fill", onAi: true }, { kind: "mf-change-waiting" }); s.at({ mfWaiting: true }); s.go(500);
  assert.equal(s.pick(), "mf-step2", "the blue button, at once (not 20-45 s later)");
  s.say({ kind: "mf-go" }); s.at({ mfWaiting: false }); s.go(400);
  s.say({ kind: "mf-done" }); s.go(400);
  assert.equal(s.pick(), "mf-check");
  s.say({ kind: "frame-click" }); s.go(400);
  assert.notEqual(s.pick(), "mf-check", "slid through the frames: the tip is gone (the snap)");
  assert.ok(s.brain.learned("two-ways") && s.brain.learned("mf-step1") && s.brain.learned("mf-check"));
});

const viewOf = (s: ReturnType<typeof setup>): View => ({ place: "editor", phone: false, hasAnimation: false, aiOpen: true, aiMaking: false, aiTalking: false, planCard: true, playing: false, busy: false, writing: false, multiFrame: false, mfWaiting: false, emailConfirmNeeded: false, projects: 0, visible: () => true });

test("Story A, later: the second plan card has no must-read (learned)", () => {
  const s = setup();
  s.at({ place: "editor", aiOpen: true, planCard: true }); s.go(4000);
  assert.equal(s.pick(), "gate-price");
  s.say({ kind: "animate", from: "plan" }); s.go(1000); assert.equal(s.pick(), null);
  s.go(60_000); assert.notEqual(s.pick(), "gate-price");
});

test("Story B: look around first - credits on the Dashboard, plans on Plans, Home after 6 s of looking, tools after closing the AI empty", () => {
  const s = setup();
  s.at({ place: "dashboard" }); s.go(1000); assert.equal(s.pick(), null);
  s.go(3000); assert.equal(s.pick(), "credits-first");
  s.at({ place: "plans" }); s.go(3500);
  assert.equal(s.pick(), null, "45 s between two Next tips");
  s.go(45_000); assert.equal(s.pick(), "plans-first");
  s.at({ place: "home" });
  s.say({ kind: "press" });
  assert.equal(s.wait(8_000), null, "45 s between two Next tips");
  assert.equal(s.wait(40_000), "home-animate", "6 s of looking around with no press");
  s.say({ kind: "closed", id: "home-animate", how: "x" });
  s.go(30_000); s.say({ kind: "press" });
  s.at({ place: "editor", aiOpen: true }); s.say({ kind: "ai-open" });
  s.go(2000); s.say({ kind: "ai-close", typed: false }); s.at({ aiOpen: false });
  assert.equal(s.wait(8000), null, "8 s first");
  assert.equal(s.wait(46_000), "tools", "closed the AI window without typing = wants to draw");
  s.say({ kind: "stroke", onAi: false }); s.go(500); assert.notEqual(s.pick(), "tools");
  assert.equal(s.wait(50_000), "new-frame");
  s.say({ kind: "frame-add" }); s.go(500); assert.equal(s.pick(), null);
});

test("closing: X hides it for this visit; two closes = never again", () => {
  const s = setup();
  s.at({ place: "dashboard" }); s.go(4000);
  assert.equal(s.pick(), "credits-first");
  s.say({ kind: "closed", id: "credits-first", how: "x" });
  s.go(100_000); assert.equal(s.pick(), null);
  assert.equal(s.brain.record.closes["credits-first"], 1);
  s.say({ kind: "closed", id: "credits-first", how: "x" });
  assert.equal(s.brain.record.closes["credits-first"], 1, "closing a tip that is not up changes nothing");
});

test("Story C: stuck in the editor - pointing at 6 tools, nothing pressed, 20 s -> stuck help by what he touched last", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.say({ kind: "tool", tool: "fill" }, { kind: "press" });
  let lostAt = 0;
  for (let i = 1; i <= 25 && !lostAt; i += 1) {
    s.go(1000); s.say({ kind: "hover", key: `b${i % 6}` });
    const got = s.pick();
    if (got === "lost-draw") lostAt = i; else if (got) { assert.equal(got, "play"); s.say({ kind: "closed", id: got, how: "x" }); }
  }
  assert.ok(lostAt >= 19 && lostAt <= 21, `lost after ${lostAt} s`);
});

test("Story C: Fill spilling (stuckSigns) arrives as a stuck note and shows at once", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.go(4000);
  s.say({ kind: "played" }); s.go(1000); s.pick();
  s.say({ kind: "stuck", id: "stuck-fill-spills", text: "Fill spilling out? Close the gap with the Pencil first, then fill." });
  s.go(500); assert.equal(s.pick(), "stuck-fill-spills");
});

test("Story D: the AI can't change a look -> Multi-Frame, with Show me", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true, aiOpen: true }); s.go(4000);
  s.say({ kind: "ai-sent", text: "make his shirt blue" }, { kind: "ai-cant", fromFrame: 3, toFrame: 9 });
  s.go(500);
  const tip = s.brain.pick({ ...viewOf(s), planCard: false, hasAnimation: true });
  assert.equal(tip?.id, "ai-cant"); assert.equal(tip?.actions?.[0].do, "show-mf");
  assert.deepEqual(tip?.actions?.[0].detail, { fromFrame: 3, toFrame: 9 });
});

test("Story E: not enough credits -> at once, with the number", () => {
  const s = setup();
  s.at({ place: "editor", aiOpen: true }); s.go(4000);
  s.say({ kind: "credits-short", need: 36 }); s.go(100);
  const tip = s.brain.pick({ ...viewOf(s), planCard: false });
  assert.equal(tip?.id, "credits-short"); assert.match(tip?.text ?? "", /You need 36 more credits/);
});

test("Story F: phone - tools tab after 3 taps with no tool; no new-frame (F7) tip on a phone", () => {
  const s = setup();
  s.at({ place: "editor", phone: true }); s.go(4000);
  s.say({ kind: "canvas-tap-no-tool" }, { kind: "canvas-tap-no-tool" }); s.go(500); assert.equal(s.pick(), null);
  s.say({ kind: "canvas-tap-no-tool" }); s.go(500); assert.equal(s.pick(), "phone-tools");
  s.say({ kind: "tool", tool: "brush" }); s.go(500); assert.equal(s.pick(), null);
  s.say({ kind: "stroke", onAi: false }); assert.notEqual(s.wait(60_000), "new-frame");
});

test("Story G: email not confirmed - the code box, once he tries the AI", () => {
  const s = setup();
  s.at({ place: "home", emailConfirmNeeded: true }); s.go(4000); s.say({ kind: "press" });
  s.say({ kind: "confirm-email" }); s.go(500);
  assert.equal(s.pick(), "confirm-email");
  s.at({ emailConfirmNeeded: false }); s.go(500); assert.notEqual(s.pick(), "confirm-email");
});

test("Story H: never two at once, nothing while a clip plays, a menu is open or a card is up", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.go(15_000);
  s.at({ playing: true }); assert.equal(s.pick(), null);
  s.at({ playing: false, busy: true }); assert.equal(s.pick(), null);
  s.at({ busy: false }); s.say({ kind: "card-up", id: "trial" }); assert.equal(s.pick(), null);
  s.say({ kind: "card-down", id: "trial" }); assert.equal(s.pick(), "play");
  s.say({ kind: "stuck", id: "x", text: "Looks like it." }); s.go(500);
  assert.equal(s.pick(), "x", "a stuck moment replaces a Next tip (one card at a time)");
});

test("What do I do now?: the next step at once, even one already learned; gone when done", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.go(3000);
  s.say({ kind: "played" }); s.say({ kind: "asked" });
  assert.equal(s.pick(), "two-ways", "played, never changed: the two ways");
  s.say({ kind: "mf-on" }); s.at({ multiFrame: true }); s.go(300);
  assert.equal(s.pick(), "mf-step1", "the snap took the answer away; Multi-Frame's must-read is next");
  const home = setup(2);
  home.at({ place: "home" }); home.say({ kind: "asked" });
  assert.equal(home.pick(), "home-open", "an older account may ask too (it has projects: open one)");
  home.go(2000); home.say({ kind: "press" }, { kind: "project-open" }); home.go(300);
  assert.equal(home.pick(), null);
});

test("an older account (it has projects): no Next tips, but stuck help still comes", () => {
  const s = setup(4);
  s.at({ place: "dashboard" }); s.go(10_000); assert.equal(s.pick(), null);
  s.at({ place: "editor", hasAnimation: true }); s.go(20_000); assert.equal(s.pick(), null);
  s.say({ kind: "stuck", id: "stuck-fill-gap", text: "Fill doing nothing?" }); s.go(100);
  assert.equal(s.pick(), "stuck-fill-gap");
});

test("learned by doing: he played before any tip, so the Play tip never shows; it is saved on the record", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.say({ kind: "played" });
  s.go(30_000); assert.notEqual(s.pick(), "play");
  assert.ok((s.saved.at(-1) as { learned: string[] }).learned.includes("play"));
});

test("Off: no tips and no stuck help, but \"What do I do now?\" is still answered", () => {
  const s = setup();
  s.brain.record = { ...s.brain.record, level: "off" };
  s.at({ place: "dashboard" }); s.go(10_000); assert.equal(s.pick(), null);
  s.say({ kind: "stuck", id: "x", text: "Looks like it." }); s.go(100); assert.equal(s.pick(), null);
  s.say({ kind: "asked" }); assert.equal(s.pick(), "credits-first");
});

test("after pressing a tip's own button, the next must-read comes at once (no 20-s wait)", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.go(3000);
  s.say({ kind: "played" }, { kind: "asked" });
  assert.equal(s.pick(), "two-ways");
  s.say({ kind: "closed", id: "two-ways", how: "action" }, { kind: "mf-on" });
  s.at({ multiFrame: true }); s.go(500);
  assert.equal(s.pick(), "mf-step1");
});

test("(Dec 4, PM's test) no tip while a clip plays, even a looping one; the two ways still come once he has watched it", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true }); s.go(3000);
  s.say({ kind: "landed" }, { kind: "card-up", id: "its-yours" }); s.go(2000);
  s.say({ kind: "card-down", id: "its-yours" });   // closed "It's yours" quickly
  s.say({ kind: "press" }, { kind: "played" }); s.at({ playing: true });
  for (let i = 0; i < 9; i += 1) { s.go(1000); assert.equal(s.pick(), null, `${i + 1} s into the first play: quiet`); }
  s.say({ kind: "watched" }); s.go(500);
  assert.equal(s.pick(), "two-ways", "watched once (it loops on): the two ways, once");
  s.say({ kind: "closed", id: "two-ways", how: "got-it" });
  for (let i = 0; i < 60; i += 1) { s.go(1000); const got = s.pick(); assert.equal(got, null, `looping, ${i} s: ${got}`); }
  s.at({ playing: false }); s.go(30_000); assert.equal(s.pick(), "timeline", "after he stops it, the next tip may come");
});

test("asking the AI again after the first clip does not skip the two ways; reopening that project later still gets them", () => {
  const s = setup();
  s.at({ place: "editor", hasAnimation: true, aiOpen: true }); s.go(3000);
  s.say({ kind: "landed" }, { kind: "ai-sent", text: "make him jump higher" });
  assert.equal(s.brain.learned("two-ways"), false);
  const later = new Brain({ ...s.brain.record }, () => s.now());
  later.pick({ ...viewOf(s), aiOpen: false, planCard: false, hasAnimation: true });
  s.go(4000); later.note({ kind: "watched" });
  assert.equal(later.pick({ ...viewOf(s), aiOpen: false, planCard: false, hasAnimation: true })?.id, "two-ways");
});
