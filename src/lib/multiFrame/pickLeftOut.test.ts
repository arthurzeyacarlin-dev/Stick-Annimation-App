// (Dec 7 20:10) his text: Meta's surest answer held only the right half of the letters he painted over. A pick that leaves out a quarter
// or more of the INK he painted over on his own picture is not what he picked; paper under his stroke does not count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftOut } from "./thingTrack.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 60, H = 20;
const own = () => { const rgb = new Uint8Array(W * H * 3).fill(255); for (let y = 5; y < 15; y += 1) for (let x = 10; x < 50; x += 1) if (x % 4 < 2) rgb.set([0, 0, 0], 3 * (y * W + x)); return { w: W, h: H, rgb }; };
const box = (x0: number, y0: number, w: number, h: number): HalfMask => { const m = new Uint8Array(w * h).fill(1); return { x0, y0, w, h, m, count: w * h }; };

test("a pick holding half the letters he painted over leaves out half his ink; the whole word leaves out none", () => {
  const p = own(), stroke = box(0, 0, W, H);
  assert.ok(Math.abs(leftOut(box(30, 0, 30, H), p, stroke) - 0.5) < 0.05);
  assert.equal(leftOut(box(0, 0, W, H), p, stroke), 0);
});
test("paper under his stroke does not count: a pick round all the ink leaves out nothing", () => {
  assert.equal(leftOut(box(10, 5, 40, 10), own(), box(0, 0, W, H)), 0);
});
