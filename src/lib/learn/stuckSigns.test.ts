import { test } from "node:test";
import assert from "node:assert/strict";
import { StuckSigns } from "./stuckSigns.ts";

const clock = () => { let t = 1_000_000; return { now: () => t, go: (ms: number) => { t += ms; } }; };

test("stuck: the same fix by hand on 4 frames of the AI's animation -> Multi-Frame (and only then)", () => {
  const c = clock(), s = new StuckSigns(c.now);
  assert.equal(s.drawnOn(3, true, "off"), null);
  c.go(10_000); assert.equal(s.drawnOn(3, true, "off"), null, "the same frame again is one frame");
  c.go(10_000); assert.equal(s.drawnOn(4, true, "off"), null);
  c.go(10_000); assert.equal(s.drawnOn(5, true, "off"), null);
  c.go(10_000); assert.equal(s.drawnOn(6, true, "off")?.lesson.id, "stuck-same-fix-many-frames");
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
test("stuck: Fill taken back right away, twice -> the gap tip; one Undo, or Undo of a stroke, says nothing", () => {
  const c = clock(), s = new StuckSigns(c.now);
  s.action("fill"); c.go(2_000); assert.equal(s.undo(), null);
  c.go(20_000); s.action("stroke"); c.go(1_000); assert.equal(s.undo(), null, "a stroke taken back is ordinary");
  c.go(5_000); s.action("fill"); c.go(3_000); assert.equal(s.undo()?.lesson.id, "stuck-fill-spills");
});
test("stuck: a button that is off, pressed twice -> it says why; once says nothing", () => {
  const c = clock(), s = new StuckSigns(c.now);
  assert.equal(s.pressedOff("k", "First make an animation"), null);
  c.go(1_500); assert.match(s.pressedOff("k", "First make an animation")?.lesson.text ?? "", /off right now: First make an animation\./);
  c.go(60_000); assert.equal(s.pressedOff("k", "First make an animation"), null, "a long time later counts from one again");
});
test("stuck: an empty editor, looking around 45 s without doing anything -> where to start; doing things = quiet", () => {
  const c = clock(), s = new StuckSigns(c.now);
  c.go(30_000); assert.equal(s.lookingAround(true, true), null);
  c.go(20_000); assert.equal(s.lookingAround(true, false), null, "not looking around (the pointer is still)");
  assert.equal(s.lookingAround(true, true)?.lesson.id, "stuck-where-to-start");
  c.go(10_000); assert.equal(s.lookingAround(true, true), null, "asked once");
  const s2 = new StuckSigns(c.now); c.go(40_000); s2.action("stroke"); c.go(20_000); assert.equal(s2.lookingAround(true, true), null);
});
test("stuck: Fill doing nothing twice (a gap in the outline) -> the gap tip; once says nothing", () => {
  const c = clock(), s = new StuckSigns(c.now);
  assert.equal(s.fillLeaked(), null);
  c.go(3_000); assert.equal(s.fillLeaked()?.lesson.id, "stuck-fill-gap");
  c.go(3_000); assert.equal(s.fillLeaked(), null, "starts counting again");
});
