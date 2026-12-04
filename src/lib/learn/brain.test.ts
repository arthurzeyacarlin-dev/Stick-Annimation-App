// The struggle detector, proved on Fable's 38 scenarios (docs/TEACHING_STRUGGLE_DETECTOR_DESIGN_DEC4.md part 4) and the hard rules.
//   node --test src/lib/learn/brain.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { Brain, HELP_IDS, MUST, MUST_READS, RULES, helpCard, mergeRecords, readRecord, showAgain, startRecord, type Note, type TeachRecord, type View } from "./brain.ts";
import { DailyCount, HELP_ASK, helpMessage } from "./helpAsk.ts";

const V = (o: Partial<View> = {}): View => ({ place: "home", phone: false, hasAnimation: false, frames: 0, aiOpen: false, aiMaking: false, planCard: false, playing: false, busy: false, writing: false, multiFrame: false, mfWaiting: false, tool: "", projects: 0, ...o });
const ED = (o: Partial<View> = {}) => V({ place: "editor", frames: 1, ...o });
const CLIP = (o: Partial<View> = {}) => ED({ hasAnimation: true, frames: 145, ...o });

/** a visit: a clock, the brain, and every card that came up (in order) */
function visit(record: TeachRecord = startRecord({ projects: 0, now: 0 })) {
  let t = 1_000_000_000;
  const b = new Brain(record, () => t);
  const saves: { r: TeachRecord; urgent: boolean }[] = [];
  b.onRecord = (r, urgent) => saves.push({ r, urgent });
  const shown: string[] = []; let up: string | null = null;
  let view = V();
  const tick = (v: View = view) => { view = v; const c = b.tick(v); if (c && c.id !== up) shown.push(c.id); up = c?.id ?? null; return c; };
  return {
    b, shown, saves, get record() { return b.record; },
    /** time goes by (one look a second), on this screen */
    wait(ms: number, v: View = view) { for (let i = 0; i < ms; i += 1000) { t += 1000; tick(v); } },
    /** he does something (and a moment later the card looks) */
    say(n: Note | Note[], v: View = view) { for (const x of Array.isArray(n) ? n : [n]) { t += 300; b.note(x); } tick(v); },
    close(how: "x" | "not-now" | "action" | "got-it" = "x") { const c = b.showing(); assert.ok(c, "a card is up to close"); b.note({ kind: "closed", id: c.id, how }); up = null; },
    step(ms: number) { t += ms; },
    tick,
  };
}
const fills = (n: number): Note[] => Array.from({ length: n }, () => [{ kind: "fill", onAi: false } as Note, { kind: "undo" } as Note]).flat();

// ---- the scenarios ----
test("1-2. a new user on Home reads, then sits 60 s without a click: nothing (time is worth 0)", () => {
  const s = visit(); s.wait(60_000, V()); assert.deepEqual(s.shown, []); assert.equal(s.b.hasDot(), false);
});
test("3. Help me on Home: the next real step, and Show me rings the box", () => {
  const a = visit().b.answer(V());
  assert.equal(a.title, "Make your first animation"); assert.equal(a.showMe, "home-box"); assert.match(a.text, /Animate/);
});
test("4-5. an explorer opens every page, menu and tool once, hovers everything: nothing, not even a dot (50 events)", () => {
  const s = visit();
  const places = ["home", "dashboard", "plans", "settings", "home", "editor"] as const;
  for (const p of places) { s.say({ kind: "place", place: p }, V({ place: p })); s.wait(8_000); }
  for (const key of ["File", "Edit", "View", "Window", "Help", "Layers"]) s.say({ kind: "menu-closed", key, chose: false }, ED());
  for (const tool of ["pencil", "eraser", "fill", "text"]) s.say({ kind: "tool", tool }, ED());
  s.say([{ kind: "stroke", onAi: false }, { kind: "frame-click" }, { kind: "ai-open" }, { kind: "ai-close", typed: false }], ED());
  for (let i = 0; i < 25; i++) s.say({ kind: "press" }, ED());
  s.wait(60_000, ED());
  assert.deepEqual(s.shown, []); assert.equal(s.b.hasDot(), false);
});
test("6. impatient: Animate, cancel, clicks around fast: nothing unless something fails or repeats", () => {
  const s = visit();
  s.say([{ kind: "animate", from: "home" }, { kind: "ai-close", typed: true }], ED());
  for (let i = 0; i < 12; i++) s.say({ kind: "press" }, ED());
  s.say([{ kind: "place", place: "home" }, { kind: "place", place: "editor" }], ED());
  s.wait(30_000, ED());
  assert.deepEqual(s.shown, []);
});
test("7. a switched-off button pressed twice: the card says its own reason", () => {
  const s = visit();
  s.say({ kind: "pressed-off", key: "export", why: "Draw something first" }, ED());
  assert.deepEqual(s.shown, [], "once is no struggle");
  s.say({ kind: "pressed-off", key: "export", why: "Draw something first" }, ED());
  assert.deepEqual(s.shown, ["off:export"]); assert.match(s.b.showing()!.text, /Draw something first\./);
});
test("8. (Dec 4, 18:57, Arthur) Export on an empty project: the card the FIRST time", () => {
  const s = visit();
  s.say({ kind: "export-open", empty: true }, V({ place: "export" }));
  assert.deepEqual(s.shown, ["export-empty"]);
  assert.equal(s.b.showing()!.steps!.length, 3); assert.equal(s.b.showing()!.actions![0].do, "open-ai");
});
test("9. a phone: 3 taps on the canvas with no drawing tool: 'Your tools are in Tools'", () => {
  const s = visit(); const v = ED({ phone: true });
  s.say([{ kind: "canvas-tap-no-tool" }, { kind: "canvas-tap-no-tool" }], v); assert.deepEqual(s.shown, []);
  s.say({ kind: "canvas-tap-no-tool" }, v); assert.deepEqual(s.shown, ["phone-tools"]);
});
test("10. Fill, Undo three times: the Fill card (two tries is trying colours, not stuck)", () => {
  const s = visit();
  s.say(fills(2), ED()); assert.deepEqual(s.shown, []);
  s.say(fills(1), ED()); assert.deepEqual(s.shown, ["fill-spills"]);
});
test("11. the first plan card with a price: the must-read glow, once ever, saved as seen BEFORE it shows", () => {
  const s = visit();
  const c = s.tick(ED({ aiOpen: true, planCard: true }));
  assert.equal(c?.id, "gate-price"); assert.equal(c?.kind, "must");
  assert.ok(s.saves.some((x) => x.urgent && x.r.seen.includes("gate-price")), "saved at once");
  s.close("got-it"); s.wait(5_000, ED({ aiOpen: true, planCard: true }));
  assert.deepEqual(s.shown, ["gate-price"]);
  const next = visit(s.record); next.wait(5_000, ED({ aiOpen: true, planCard: true })); assert.deepEqual(next.shown, []);
});
test("12. first animation lands, he watches it (even while it loops): the two ways, once ever", () => {
  const s = visit();
  s.say({ kind: "landed" }, CLIP()); s.wait(5_000, CLIP({ playing: true }));
  assert.deepEqual(s.shown, [], "not before he watched");
  s.say({ kind: "watched" }, CLIP({ playing: true }));
  assert.deepEqual(s.shown, ["two-ways"]);
  assert.deepEqual(s.b.showing()!.actions!.map((a) => a.label), ["Ask the AI", "Try Multi-Frame"]);
  assert.equal(s.b.showing()!.title, "Nice, you made your animation!");
});
test("13. he closes the two ways with X: never again by itself; Help me can still say it", () => {
  const s = visit();
  s.say([{ kind: "landed" }, { kind: "watched" }], CLIP()); s.close("x");
  s.say([{ kind: "landed" }, { kind: "watched" }], CLIP()); s.wait(30_000, CLIP());
  assert.deepEqual(s.shown, ["two-ways"]);
  const again = visit(readRecord(JSON.parse(JSON.stringify(s.record)))!);
  again.say([{ kind: "landed" }, { kind: "watched" }], CLIP()); again.wait(30_000, CLIP());
  assert.deepEqual(again.shown, []);
  again.say({ kind: "played", frames: 145 }, CLIP());
  assert.match(again.b.answer(CLIP()).text, /Multi-Frame/);
});
test("14. out of credits, presses Animate: one card with the real number", () => {
  const s = visit(); s.say({ kind: "credits-short", need: 39.2 }, ED({ aiOpen: true }));
  assert.deepEqual(s.shown, ["credits-short"]); assert.match(s.b.showing()!.text, /You need 40 more credits/);
});
test("15. out of credits again after closing: no card, the dot", () => {
  const s = visit(); s.say({ kind: "credits-short", need: 40 }, ED({ aiOpen: true })); s.close("x");
  s.step(RULES.betweenCards); s.say({ kind: "credits-short", need: 40 }, ED({ aiOpen: true }));
  assert.deepEqual(s.shown, ["credits-short"]); assert.equal(s.b.hasDot(), true);
});
test("16. asks the AI to change a colour, it can't: the Multi-Frame card with Show me", () => {
  const s = visit(); s.say({ kind: "ai-cant", fromFrame: 1, toFrame: 40 }, CLIP({ aiOpen: true }));
  assert.deepEqual(s.shown, ["ai-cant"]);
  assert.deepEqual(s.b.showing()!.actions![0], { label: "Show me", do: "show-mf", detail: { fromFrame: 1, toFrame: 40 } });
});
test("17. says the same thing to the AI again: no second card, a dot, and Help me gives the Multi-Frame steps", () => {
  const s = visit(); s.say({ kind: "ai-cant" }, CLIP({ aiOpen: true })); s.close("x");
  s.say([{ kind: "ai-sent", text: "make his shirt red" }, { kind: "ai-sent", text: "red shirt please" }], CLIP({ aiOpen: true }));
  assert.deepEqual(s.shown, ["ai-cant"]); assert.equal(s.b.hasDot(), true);
  const a = s.b.answer(CLIP()); assert.match(a.steps!.join(" "), /Multi-Frame/); assert.equal(a.showMe, "mf-toggle");
});
test("18. turns on Multi-Frame and looks at the panel for a minute: nothing (the panel shows its own steps)", () => {
  const s = visit(); s.say({ kind: "mf-on" }, CLIP({ multiFrame: true })); s.wait(60_000, CLIP({ multiFrame: true }));
  assert.deepEqual(s.shown, []);
});
test("19. Multi-Frame can't tell which thing he means, twice: the 3 Multi-Frame steps (the blue button only appears after a change)", () => {
  const s = visit(); const v = CLIP({ multiFrame: true });
  s.say({ kind: "mf-cant" }, v); assert.deepEqual(s.shown, [], "the panel says it the first time");
  s.say({ kind: "mf-cant" }, v); assert.deepEqual(s.shown, ["mf-cant"]); assert.equal(s.b.showing()!.steps!.length, 3);
});
test("20. Multi-Frame result wrong: put on, Undo, again, Undo: one card about a wrong result", () => {
  const s = visit(); const v = CLIP({ multiFrame: true });
  s.say([{ kind: "mf-done" }, { kind: "undo" }], v); assert.deepEqual(s.shown, []);
  s.say([{ kind: "mf-done" }, { kind: "undo" }], v); assert.deepEqual(s.shown, ["mf-wrong"]);
});
test("20b. (found in Chrome) each Multi-Frame try starts with a rub-out that stays: still one card on the second Undo", () => {
  const s = visit(); const v = CLIP({ multiFrame: true });
  for (let round = 0; round < 2; round++) {
    s.say([{ kind: "stroke", onAi: false }, { kind: "drawn", frame: 10 + round, onAi: true, multiFrame: "on" }], v);
    s.wait(25_000, v);   // (finding the thing, then he presses the blue button)
    s.say([{ kind: "mf-change-waiting" }, { kind: "mf-go" }, { kind: "mf-done" }, { kind: "undo" }], v);
  }
  assert.deepEqual(s.shown, ["mf-wrong"]);
});
test("21. Multi-Frame box in the wrong place: Help me says to drag the blue box onto the thing", () => {
  const a = visit().b.answer(CLIP({ multiFrame: true, mfWaiting: true }));
  assert.match(a.steps![0], /blue box/); assert.equal(a.showMe, "mf-go");
});
test("22. fixes the same thing by hand on 6 frames of the AI's animation: Multi-Frame does every frame at once", () => {
  const s = visit();
  for (let f = 1; f <= 5; f++) s.say({ kind: "drawn", frame: f, onAi: true, multiFrame: "off" }, CLIP());
  assert.deepEqual(s.shown, []);
  s.say({ kind: "drawn", frame: 6, onAi: true, multiFrame: "off" }, CLIP());
  assert.deepEqual(s.shown, ["mf-suggest"]); assert.equal(s.b.showing()!.actions![0].do, "mf-on");
});
test("23. wants to change the motion, tries a few tools: no sign fires; a typed question carries the screen", () => {
  const s = visit();
  s.say([{ kind: "tool", tool: "pencil" }, { kind: "tool", tool: "select" }, { kind: "tool", tool: "eraser" }, { kind: "stroke", onAi: true }, { kind: "undo" }], CLIP());
  s.wait(20_000, CLIP()); assert.deepEqual(s.shown, []);
  const note = s.b.stateNote(CLIP());
  assert.match(note, /editor \(an animation the AI made, 145 frames/); assert.doesNotMatch(note, /jump/);
  const msg = helpMessage("how do I make him jump higher", note);
  assert.match(msg, /jump higher/); assert.match(msg, /at most 3 short numbered steps/);
});
test("24. (Dec 4, 18:57) opens and closes Layers 3 times without choosing: 'Looking for something?' with where things are", () => {
  const s = visit();
  for (let i = 0; i < 3; i++) s.say({ kind: "menu-closed", key: "Layers", chose: false }, CLIP());
  s.wait(1_000, CLIP()); assert.deepEqual(s.shown, ["lost"]); assert.match(s.b.showing()!.text, /^Where things are/);
});
test("25. (Dec 4, 18:57) Home → editor → Home → editor → Export → editor: 'Looking for something?' once; closed = never again", () => {
  const s = visit();
  for (const p of ["home", "editor", "home", "editor", "export", "editor"] as const) s.say({ kind: "place", place: p }, p === "editor" ? ED() : V({ place: p }));
  s.wait(1_000, ED()); assert.deepEqual(s.shown, ["lost"]);
  s.say({ kind: "closed", id: "lost", how: "x" }, ED());
  s.wait(4 * 60_000, ED());
  for (const p of ["home", "editor", "home", "editor", "export", "editor"] as const) s.say({ kind: "place", place: p }, p === "editor" ? ED() : V({ place: p }));
  s.wait(10_000, ED()); assert.deepEqual(s.shown, ["lost"], "closed once = never again");
});
test("26. drawing on a layer twice with nothing failing: nothing (this app has no locked layers, so there is no lock card)", () => {
  const s = visit(); s.say([{ kind: "stroke", onAi: false }, { kind: "stroke", onAi: false }], ED()); s.wait(15_000, ED());
  assert.deepEqual(s.shown, []);
});
test("27. X on two cards within 10 minutes: silent for the rest of the visit (a dot at most)", () => {
  const s = visit();
  s.say({ kind: "credits-short", need: 5 }, ED({ aiOpen: true })); s.close("x");
  s.step(RULES.betweenCards); s.say(fills(3), ED()); s.close("x");
  s.step(RULES.betweenCards); s.say({ kind: "ai-cant" }, CLIP({ aiOpen: true })); assert.equal(s.b.hasDot(), true);
  s.step(RULES.betweenCards); s.say({ kind: "landed" }, CLIP()); s.say({ kind: "watched" }, CLIP());
  assert.deepEqual(s.shown, ["credits-short", "fill-spills"], "no help card and no must-read for the rest of the visit");
});
test("28. closes every card on three visits, never a card's button: cards stop for the account; Help me stays", () => {
  let rec = startRecord({ projects: 0, now: 0 });
  for (const n of [{ kind: "credits-short", need: 5 }, { kind: "ai-cant" }, { kind: "fill-leaked" }] as Note[]) {
    const s = visit(rec); s.say(n.kind === "fill-leaked" ? [n, n] : n, CLIP({ aiOpen: n.kind !== "fill-leaked" })); s.close("x"); rec = s.record;
  }
  assert.equal(rec.cards, "off"); assert.equal(rec.streak, 3);
  const s = visit(rec); s.say({ kind: "export-open", empty: true }); s.say({ kind: "export-open", empty: true }, V({ place: "export" }));
  assert.deepEqual(s.shown, []); assert.equal(s.b.hasDot(), false);
  assert.equal(s.b.answer(V({ place: "export" })).title, "Export");
  // a card's own button breaks the streak
  const t = visit(startRecord({ projects: 0, now: 0 })); t.say({ kind: "ai-cant" }, CLIP()); t.close("x"); t.step(RULES.betweenCards); t.say(fills(3), ED()); t.close("action");
  assert.equal(t.record.streak, 0);
});
test("29. a phone: watches his clip for 2 minutes, no tap: nothing", () => {
  const s = visit(startRecord({ projects: 3, now: 0 })); s.wait(120_000, CLIP({ phone: true, playing: true })); assert.deepEqual(s.shown, []);
});
test("30. a phone needs a card: the same card (HelpCard shows it as a strip above the bottom bar)", () => {
  const s = visit(); s.say(fills(3), ED({ phone: true })); assert.deepEqual(s.shown, ["fill-spills"]);
  assert.match(visit().b.answer(ED({ phone: true })).showMe!, /tools-tab/);
});
test("31. while he writes or dictates: never; a card waits at most 30 s, then only the dot", () => {
  const s = visit(); const writing = ED({ aiOpen: true, writing: true });
  s.say({ kind: "credits-short", need: 5 }, writing); s.wait(29_000, writing); assert.deepEqual(s.shown, []);
  s.wait(3_000, writing); s.wait(5_000, ED()); assert.deepEqual(s.shown, []); assert.equal(s.b.hasDot(), true);
  const t = visit(); t.say({ kind: "credits-short", need: 5 }, writing); t.wait(10_000, writing); t.wait(1_000, ED());
  assert.deepEqual(t.shown, ["credits-short"], "comes when he is free");
});
test("32. a year-long user on a new device: no must-reads (they are on the account); hard signs still help", () => {
  const s = visit(startRecord({ projects: 12, now: 0 }));
  s.say([{ kind: "landed" }, { kind: "watched" }], CLIP()); s.wait(30_000, CLIP({ aiOpen: true, planCard: true }));
  assert.deepEqual(s.shown, []);
  s.say([{ kind: "export-open", empty: true }, { kind: "export-open", empty: true }], V({ place: "export" }));
  assert.deepEqual(s.shown, ["export-empty"]);
});
test("33. reloads right after closing a card: it stays closed (saved at once, the browser's copy merged in)", () => {
  const s = visit(); s.say(fills(3), ED()); s.close("x");
  const urgent = s.saves.at(-1)!; assert.equal(urgent.urgent, true); assert.ok(urgent.r.closed.includes("fill-spills"));
  // the account still has the old record (the save didn't land yet), the browser's copy has the close: merged
  const merged = mergeRecords(startRecord({ projects: 0, now: 0 }), readRecord(JSON.parse(JSON.stringify(urgent.r)))!);
  const after = visit(merged); after.say(fills(9), ED()); after.wait(5_000, ED());
  assert.deepEqual(after.shown, []); assert.equal(after.b.hasDot(), true);
});
test("34. (Dec 4, 18:57) Arthur confused on purpose: wandering = 'Looking for something?'; then the first thing that can't work = the exact card", () => {
  const s = visit();
  for (const p of ["home", "editor", "settings", "editor", "home", "editor"] as const) s.say({ kind: "place", place: p }, p === "editor" ? ED() : V({ place: p }));
  for (let i = 0; i < 10; i++) s.say({ kind: "press" }, ED());
  assert.deepEqual(s.shown, ["lost"]);
  s.say([{ kind: "pressed-off", key: "go", why: "Change one thing on the frame first" }, { kind: "pressed-off", key: "go", why: "Change one thing on the frame first" }], ED());
  assert.deepEqual(s.shown, ["lost", "off:go"]);
});
test("35. idle 25 s right after 'That didn't work': the card; any action in between: nothing", () => {
  const s = visit(); s.say({ kind: "ai-failed" }, ED({ aiOpen: true })); s.wait(20_000); assert.deepEqual(s.shown, []);
  s.wait(6_000); assert.deepEqual(s.shown, ["ai-failed"]); assert.match(s.b.showing()!.text, /No credits were used/);
  const t = visit(); t.say({ kind: "ai-failed" }, ED({ aiOpen: true })); t.wait(10_000); t.say({ kind: "press" }); t.wait(30_000);
  assert.deepEqual(t.shown, []);
});
test("36. Help me in Settings: what this page is, and the way to animate", () => {
  const a = visit().b.answer(V({ place: "settings" })); assert.match(a.text, /account/); assert.match(a.steps!.join(" "), /go Home/);
});
test("37. a question the app can't answer: the assistant is told never to invent a button and to offer Talk to a person", () => {
  const msg = helpMessage("can I export to 4K 120fps?", visit().b.stateNote(V({ place: "export" })));
  assert.match(msg, /never invent a button/); assert.match(msg, /Talk to a person/); assert.match(msg, /export screen/);
});
test("38. help cards off in Settings: no cards, no dot; Help me still answers", () => {
  const s = visit({ ...startRecord({ projects: 0, now: 0 }), cards: "off" });
  s.say({ kind: "credits-short", need: 5 }, ED({ aiOpen: true })); s.say(fills(3), ED()); s.say([{ kind: "landed" }, { kind: "watched" }], CLIP());
  s.wait(30_000, CLIP({ planCard: true, aiOpen: true }));
  assert.deepEqual(s.shown, []); assert.equal(s.b.hasDot(), false);
  assert.equal(s.b.answer(V()).showMe, "home-box");
});

// ---- the hard rules ----
test("a card left alone goes after 20 s; it may come once more, then it counts as closed", () => {
  const s = visit(); s.say(fills(3), ED()); s.wait(RULES.leaveAfter + 1_000, ED());
  assert.equal(s.b.showing(), null); assert.equal(s.record.left["fill-spills"], 1);
  s.step(RULES.betweenCards); s.say(fills(3), ED()); s.wait(RULES.leaveAfter + 1_000, ED());
  assert.ok(s.record.closed.includes("fill-spills"));
  s.step(RULES.betweenCards); s.say(fills(3), ED());
  assert.deepEqual(s.shown, ["fill-spills", "fill-spills"]);
});
test("at most one help card in 3 minutes (the other trouble gets the dot)", () => {
  const s = visit(); s.say(fills(3), ED()); s.close("action");
  s.say({ kind: "credits-short", need: 5 }, ED({ aiOpen: true }));
  assert.deepEqual(s.shown, ["fill-spills"]); assert.equal(s.b.hasDot(), true);
});
test("the snap: a card goes the moment he does its step 1", () => {
  const s = visit(); s.say(fills(3), ED()); assert.ok(s.b.showing());
  s.say({ kind: "tool", tool: "pencil" }, ED()); assert.equal(s.b.showing(), null);
});
test("any success wipes the counts: two fill tries, a line that stays, one more fill try = no card", () => {
  const s = visit(); s.say(fills(2), ED());
  s.say({ kind: "stroke", onAi: false }, ED()); s.wait(11_000, ED());
  s.say(fills(1), ED()); assert.deepEqual(s.shown, []);
});
test("a card never comes over another card (It's yours, the trial card) or while a menu is open", () => {
  const s = visit(); s.say({ kind: "card-up", id: "its-yours" }, ED()); s.say(fills(3), ED()); s.wait(5_000, ED());
  assert.deepEqual(s.shown, []); s.say({ kind: "card-down", id: "its-yours" }, ED()); assert.deepEqual(s.shown, ["fill-spills"]);
  const t = visit(); t.say(fills(3), ED({ busy: true })); t.wait(5_000, ED({ busy: true })); assert.deepEqual(t.shown, []);
});
test("the Dec 4 record (teach/v1) is read once: Off stays off, older accounts have seen the must-reads", () => {
  assert.equal(readRecord({ schema: "teach/v1", startedAt: 5, level: "off", learned: [], made: 0, closes: {} })!.cards, "off");
  assert.deepEqual(readRecord({ schema: "teach/v1", startedAt: 5, level: "less", learned: ["all-basics"], made: 3, closes: {} })!.seen, [...MUST_READS]);
  assert.deepEqual(readRecord({ schema: "teach/v1", startedAt: 5, level: "full", learned: ["two-ways"], made: 1, closes: {} })!.seen, ["two-ways"]);
  assert.equal(readRecord({ schema: "nope" }), null);
  const back = showAgain({ ...startRecord({ projects: 4, now: 0 }), closed: ["fill-gap"], cards: "off", streak: 3 }, 9);
  assert.deepEqual([back.seen, back.closed, back.cards, back.streak], [[], [], "on", 0]);
});
test("every card's words: a title, a short sentence, at most 3 steps, real buttons only", () => {
  for (const id of HELP_IDS) {
    const c = helpCard(id, { why: "Draw something first", need: 4 })!;
    assert.ok(c, id); assert.ok(c.title.length > 3 && c.title.split(" ").length <= 7, id);
    assert.ok(c.text.split(/\s+/).length <= 18, `${id}: ${c.text}`); assert.ok((c.steps?.length ?? 0) <= 3, id);
    assert.ok((c.actions?.length ?? 0) <= 1, `${id}: one button that does step 1`);
  }
  for (const id of MUST_READS) assert.ok(MUST[id].text.split(/\s+/).length <= 25, id);
});
test("Help me's free questions: 20 a day, a failed one is given back, a new day starts again", () => {
  let day = "2026-12-04"; const c = new DailyCount(HELP_ASK.perDay, () => day);
  for (let i = 0; i < 20; i++) assert.equal(c.take("a"), true);
  assert.equal(c.take("a"), false); assert.equal(c.left("a"), 0); assert.equal(c.left("b"), 20);
  c.giveBack("a"); assert.equal(c.left("a"), 1);
  day = "2026-12-05"; assert.equal(c.left("a"), 20); assert.equal(c.take("a"), true);
});
