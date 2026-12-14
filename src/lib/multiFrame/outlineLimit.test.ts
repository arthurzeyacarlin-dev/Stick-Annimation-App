// (Dec 6 night, Arthur: "It made an outline. Everything in that outline, something is going to change. Not outside.")
// The outline is the limit, and (Dec 7) seen = edited: everything in it changes, nothing outside. Meta's loose specks are dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { putThing } from "./putThing.ts";
import { despeck, onePiece } from "./thingTrack.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 80, H = 60;
const blank = () => { const d = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i += 1) { d[4 * i] = 255; d[4 * i + 1] = 255; d[4 * i + 2] = 255; d[4 * i + 3] = 0; } return { width: W, height: H, data: d }; };
const put = (p: ReturnType<typeof blank>, x: number, y: number, c: number[], a = 255) => { const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = a; };
/** a half-size mask of the full-size box x0..x1, y0..y1 */
const maskOf = (x0: number, y0: number, x1: number, y1: number): HalfMask => { const hx0 = x0 >> 1, hy0 = y0 >> 1, w = (x1 >> 1) - hx0 + 1, h = (y1 >> 1) - hy0 + 1, m = new Uint8Array(w * h).fill(1); return { x0: hx0, y0: hy0, w, h, m, count: w * h }; };
const farFrom = (x: number, y: number, x0: number, y0: number, x1: number, y1: number) => Math.max(x0 - x, x - x1, y0 - y, y - y1, 0);

test("nothing farther than 2 px from Meta's outline changes, even where the soft rim runs on (the Dec 7 edit, MF_PUT_LOOK=0; the Dec 8 look also colours the thing's own soft blur just past it)", () => {
  process.env.MF_PUT_LOOK = "0"; const p = blank();
  for (let y = 20; y < 40; y += 1) for (let x = 20; x < 40; x += 1) put(p, x, y, [200, 30, 30]);
  // a see-through rim that gets weaker going right, 8 px long (the old put followed it up to 3 px past the mask's edge, then more)
  for (let y = 20; y < 40; y += 1) for (let k = 0; k < 8; k += 1) put(p, 40 + k, y, [200, 30, 30], 120 - 12 * k);
  const before = new Uint8Array(p.data);
  putThing(p, maskOf(20, 20, 39, 39), [20, 40, 220], false, null);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x); const same = [0, 1, 2, 3].every((j) => p.data[i + j] === before[i + j]); if (!same) assert.ok(farFrom(x, y, 20, 20, 39, 39) <= 2, `pixel ${x},${y} changed`); }
  assert.deepEqual([...p.data.slice(4 * (30 * W + 30), 4 * (30 * W + 30) + 3)], [20, 40, 220]);
  delete process.env.MF_PUT_LOOK;
});

// (Dec 7, Arthur: "everything in that pixel outline, something is going to happen... not outside, not affecting anything else") SEEN = EDITED
test("the empty paper Meta's coarse grid catches at a thin line's edge stays paper; the line's own soft edge gets the colour", () => {
  const p = blank(); for (let x = 10; x < 70; x += 1) { put(p, x, 31, [0, 0, 0]); put(p, x, 32, [0, 0, 0]); put(p, x, 30, [0, 0, 0], 90); }
  const before = new Uint8Array(p.data);
  putThing(p, maskOf(10, 28, 69, 35), [0, 160, 0], false, null);   // (the mask is 8 px tall round a 3 px line)
  const at = (x: number, y: number) => [...p.data.slice(4 * (y * W + x), 4 * (y * W + x) + 4)];
  assert.deepEqual(at(40, 31), [0, 160, 0, 255]);
  assert.deepEqual(at(40, 30), [0, 160, 0, 90]);                    // (its soft edge: the colour at the strength it had)
  for (const y of [28, 29, 33, 34, 35]) { const i = 4 * (y * W + 40); assert.deepEqual([...p.data.slice(i, i + 4)], [...before.slice(i, i + 4)], `paper at y ${y} changed`); }
});

test("Meta's loose specks are dropped from a one-piece thing; a thing in pieces stays as it is", () => {
  const w = 30, h = 20, m = new Uint8Array(w * h); for (let y = 2; y < 18; y += 1) for (let x = 2; x < 18; x += 1) m[y * w + x] = 1; m[5 * w + 27] = 1; m[6 * w + 27] = 1;
  const hm: HalfMask = { x0: 0, y0: 0, w, h, m, count: 258 };
  assert.equal(onePiece(hm), true);
  const c = despeck(hm); assert.equal(c.count, 256); assert.equal(c.m[5 * w + 27], 0);
  const two = new Uint8Array(m); for (let y = 2; y < 18; y += 1) for (let x = 21; x < 29; x += 1) two[y * w + x] = 1;
  const hm2: HalfMask = { x0: 0, y0: 0, w, h, m: two, count: 256 + 128 }; assert.equal(onePiece(hm2), false); assert.equal(despeck(hm2), hm2);
});


test("a coloured mark lying on a black thing just takes his colour (only grey or white shine stays lighter)", () => {
  const p = blank(); for (let y = 10; y < 40; y += 1) for (let x = 10; x < 40; x += 1) put(p, x, y, x >= 20 && x < 30 && y >= 15 && y < 18 ? [230, 30, 30] : [10, 10, 10]);
  putThing(p, maskOf(10, 10, 39, 39), [220, 20, 20], false, null);
  assert.deepEqual([...p.data.slice(4 * (16 * W + 25), 4 * (16 * W + 25) + 3)], [220, 20, 20]);
});
