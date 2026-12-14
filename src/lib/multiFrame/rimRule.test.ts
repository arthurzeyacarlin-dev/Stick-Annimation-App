// (Dec 9 night) putThing's rim rule for a part that is LINES of one plain ink: a soft pixel is the rim of the solid line it lies nearest to
import { test } from "node:test";
import assert from "node:assert/strict";
import type { HalfMask } from "./pieceTrack.ts";

// two upright black lines 8 wide with 6 pixels between them (solid x 20..27 and 34..41), each with a soft edge pixel on both sides and a faint haze in the gap
const w = 80, h = 100, INK = [27, 27, 31, 255], SOFT = [60, 63, 69, 136], HAZE = [0, 0, 30, 20];
const mk = () => { const d = new Uint8Array(w * h * 4); for (let y = 10; y < 90; y += 1) { for (let x = 20; x <= 27; x += 1) d.set(INK, 4 * (y * w + x)); for (let x = 34; x <= 41; x += 1) d.set(INK, 4 * (y * w + x));
  for (const x of [19, 28, 33, 42]) d.set(SOFT, 4 * (y * w + x)); for (const x of [29, 30, 31, 32]) d.set(HAZE, 4 * (y * w + x)); } return { width: w, height: h, data: d }; };
// Meta's coarse answer for the LEFT line: it reaches over the gap to the other line's edge (half pixels 9..16 = picture x 18..33)
const left = (): HalfMask => ({ x0: 9, y0: 5, w: 8, h: 40, m: new Uint8Array(8 * 40).fill(1), count: 320, isPart: true, ink: [27, 27, 31] }) as HalfMask;
const px = (p: { data: Uint8Array }, x: number, y: number) => Array.from(p.data.slice(4 * (y * w + x), 4 * (y * w + x) + 4));
const reddish = (c: number[]) => c[0] > 150 && c[1] < 90 && c[2] < 90;

test("recolour: the other line's soft edge, a few pixels beside his line, keeps its colour; his own line and its soft edges get his colour", async () => {
  const { putThing } = await import("./putThing.ts");
  const a = mk(); putThing(a, left(), [230, 0, 0], false, null);
  for (const y of [20, 50, 80]) { for (let x = 20; x <= 27; x += 1) assert.ok(reddish(px(a, x, y)), `his line is red at ${x},${y}`); assert.ok(reddish(px(a, 19, y)) && reddish(px(a, 28, y)), "his own soft edges are red");
    assert.deepEqual(px(a, 33, y), SOFT, "the other line's soft edge is untouched"); for (let x = 34; x <= 42; x += 1) assert.deepEqual(px(a, x, y), x === 42 ? SOFT : INK, "the other line is untouched"); }
  // (before the rule - MF_RIM=0 - that edge pixel took his colour: the dots along the other leg)
  process.env.MF_RIM = "0"; try { const b = mk(); putThing(b, left(), [230, 0, 0], false, null); assert.ok(reddish(px(b, 33, 50)), "MF_RIM=0: as before"); } finally { delete process.env.MF_RIM; }
});

test("take-off: the other line keeps its soft edge; his line and its own soft edges go", async () => {
  const { putThing } = await import("./putThing.ts");
  const a = mk(); putThing(a, left(), null, false, null);
  for (const y of [20, 50, 80]) { for (let x = 19; x <= 28; x += 1) assert.equal(px(a, x, y)[3], 0, `his line is gone at ${x},${y}`); assert.deepEqual(px(a, 33, y), SOFT, "the other line's soft edge stays"); assert.deepEqual(px(a, 34, y), INK); }
});

test("a line with nothing of its ink beside it: every pixel as before (the rule only ever leaves a pixel alone next to OTHER ink that stays)", async () => {
  const { putThing } = await import("./putThing.ts");
  const one = () => { const p = mk(); for (let y = 0; y < h; y += 1) for (let x = 30; x < w; x += 1) p.data.set([0, 0, 0, 0], 4 * (y * w + x)); return p; };
  const a = one(), b = one(); putThing(a, left(), [230, 0, 0], false, null); process.env.MF_RIM = "0"; try { putThing(b, left(), [230, 0, 0], false, null); } finally { delete process.env.MF_RIM; }
  assert.deepEqual(a.data, b.data);
});
