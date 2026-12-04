import { test } from "node:test";
import assert from "node:assert/strict";
import { StuckSigns } from "./stuckSigns.ts";

const clock = () => { let t = 1_000_000; return { now: () => t, go: (ms: number) => { t += ms; } }; };

test("(Dec 4) stuck: the same fix by hand on 6 frames of the AI's animation -> Multi-Frame; 4 or 5 frames one by one is normal", () => {
  const c = clock(), s = new StuckSigns(c.now);
  assert.equal(s.drawnOn(3, true, "off"), null);
  c.go(10_000); assert.equal(s.drawnOn(3, true, "off"), null, "the same frame again is one frame");
  for (const f of [4, 5, 6, 7]) { c.go(10_000); assert.equal(s.drawnOn(f, true, "off"), null, `frame ${f}: not yet`); }
  c.go(10_000); assert.equal(s.drawnOn(8, true, "off")?.lesson.id, "stuck-same-fix-many-frames");
});
test("not stuck: drawing frame by frame on his OWN layer is normal animating; Multi-Frame already on = nothing to say", () => {
  const c = clock(), s = new StuckSigns(c.now);
  for (let f = 0; f < 8; f += 1) { c.go(5_000); assert.equal(s.drawnOn(f, false, "off"), null); }
  for (let f = 0; f < 8; f += 1) { c.go(5_000); assert.equal(s.drawnOn(f, true, "on"), null); }
});
test("not stuck: four frames spread over a long time", () => {
  const c = clock(), s = new StuckSigns(c.now);
  for (let f = 0; f < 4; f += 1) { assert.equal(s.drawnOn(f, true, "off"), null); c.go(100_000); }
});
test("(Dec 4) stuck: Fill taken back right away, three times -> the gap tip; trying two colours, or Undo of a stroke, says nothing", () => {
  const c = clock(), s = new StuckSigns(c.now);
  s.action("fill"); c.go(2_000); assert.equal(s.undo(), null);
  c.go(20_000); s.action("stroke"); c.go(1_000); assert.equal(s.undo(), null, "a stroke taken back is ordinary");
  c.go(5_000); s.action("fill"); c.go(3_000); assert.equal(s.undo(), null, "two colours tried is no struggle");
  c.go(5_000); s.action("fill"); c.go(3_000); assert.equal(s.undo()?.lesson.id, "stuck-fill-spills");
});
test("(Dec 4) stuck: a button that is off, pressed three times -> it says why; a double-click says nothing", () => {
  const c = clock(), s = new StuckSigns(c.now);
  assert.equal(s.pressedOff("k", "First make an animation"), null);
  c.go(1_500); assert.equal(s.pressedOff("k", "First make an animation"), null);
  c.go(1_500); assert.match(s.pressedOff("k", "First make an animation")?.lesson.text ?? "", /off right now: First make an animation\./);
  c.go(60_000); assert.equal(s.pressedOff("k", "First make an animation"), null, "a long time later counts from one again");
});
test("(Dec 4) stuck: an empty editor, looking around 90 s without doing anything -> where to start; thinking for 50 s is not stuck", () => {
  const c = clock(), s = new StuckSigns(c.now);
  c.go(50_000); assert.equal(s.lookingAround(true, true), null);
  c.go(45_000); assert.equal(s.lookingAround(true, false), null, "not looking around (the pointer is still)");
  assert.equal(s.lookingAround(true, true)?.lesson.id, "stuck-where-to-start");
  c.go(10_000); assert.equal(s.lookingAround(true, true), null, "asked once");
  const s2 = new StuckSigns(c.now); c.go(80_000); s2.action("stroke"); c.go(50_000); assert.equal(s2.lookingAround(true, true), null);
});
test("stuck: Fill doing nothing twice (a gap in the outline) -> the gap tip; once says nothing", () => {
  const c = clock(), s = new StuckSigns(c.now);
  assert.equal(s.fillLeaked(), null);
  c.go(3_000); assert.equal(s.fillLeaked()?.lesson.id, "stuck-fill-gap");
  c.go(3_000); assert.equal(s.fillLeaked(), null, "starts counting again");
});
