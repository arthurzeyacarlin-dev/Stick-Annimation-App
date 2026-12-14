// (Dec 9 night, Arthur's red leg at the hip: "no rough outlines, nothing pixelated") THE CUT AT A JOINT OF THE SAME INK: where his line runs on
// into the rest of the thing, the cut is halfway between his ink and the rest's, soft, at full size - not the outline's 4 x 4 squares.
import { test } from "node:test";
import assert from "node:assert/strict";
import { putThing } from "./putThing.ts";
import type { HalfMask } from "./pieceTrack.ts";

// a black leg (10 wide, x 55..64, y 40..139) running up into a black body (a bar, x 30..89, y 30..39): one ink, nothing says where the leg ends
const w = 120, h = 160;
const mk = () => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const leg = x >= 55 && x <= 64 && y >= 40 && y <= 139, body = x >= 30 && x <= 89 && y >= 30 && y <= 39; d.set(leg || body ? [0, 0, 0, 255] : [255, 255, 255, 0], 4 * (y * w + x)); } return { width: w, height: h, data: d }; };
// his part at half size: the leg (cells 27..32 x 20..69); the rest of the thing beside it: the body (cells 15..44 x 15..19)
const leg = { x0: 27, y0: 20, w: 6, h: 50, m: new Uint8Array(6 * 50).fill(1), count: 300, isPart: true, ink: [0, 0, 0] as const } as HalfMask;
const withRest = { ...leg, rest: { dx: -12, dy: -5, w: 30, h: 5, m: new Uint8Array(30 * 5).fill(1), of: [6, 50, 300] } } as HalfMask;
const red = (p: { data: Uint8Array }, x: number, y: number) => p.data[4 * (y * w + x)] > 150 && p.data[4 * (y * w + x) + 1] < 90;
const redIn = (p: { data: Uint8Array }, x0: number, y0: number, x1: number, y1: number) => { let n = 0; for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (red(p, x, y)) n += 1; return n; };

test("without the rest of the thing the cut is the squares: his colour runs up into the body and out to both sides of the leg", () => {
  const a = mk(); putThing(a, leg, [230, 0, 0], false, null);
  assert.equal(redIn(a, 55, 44, 64, 135), 10 * 92, "the leg is his colour");
  assert.ok(redIn(a, 30, 30, 89, 39) >= 20, `the body got his colour too (${redIn(a, 30, 30, 89, 39)} pixels)`);
});

test("with the rest of the thing beside it: the leg is his colour up to the body, the body keeps every pixel - a straight soft cut, no steps, no hook", () => {
  const a = mk(); putThing(a, withRest, [230, 0, 0], false, null);
  assert.equal(redIn(a, 55, 42, 64, 135), 10 * 94, "the leg is his colour, right up to the joint");
  assert.equal(redIn(a, 30, 30, 89, 39), 0, "nothing of the body");
  for (let x = 30; x <= 89; x += 1) for (let y = 30; y <= 37; y += 1) assert.deepEqual([...a.data.subarray(4 * (y * w + x), 4 * (y * w + x) + 4)], [0, 0, 0, 255], `the body at ${x},${y} is untouched`);
  // (the cut runs straight across the leg - the same on its left half as on its right, strongest in the middle: a clean, slightly rounded end, no steps)
  for (let y = 38; y <= 42; y += 1) { const at = (x: number) => a.data[4 * (y * w + x)]; for (let k = 0; k < 5; k += 1) { assert.ok(Math.abs(at(55 + k) - at(64 - k)) <= 40, `row ${y}: left and right alike (${at(55 + k)} / ${at(64 - k)})`); if (k) assert.ok(at(55 + k) >= at(55 + k - 1) - 1, `row ${y}: his colour grows towards the middle`); } }
  // (and it is soft: his colour grows from the body's side to the leg's over a pixel or two, never back)
  const col = [38, 39, 40, 41, 42].map((y) => a.data[4 * (y * w + 60)]); for (let k = 1; k < col.length; k += 1) assert.ok(col[k] >= col[k - 1], `his colour only grows down the joint (${col})`);
  assert.equal(col[0], 0); assert.equal(col[4], 230);
});

test("a take-off ends the same way: the leg goes, the body keeps every pixel", () => {
  const a = mk(); putThing(a, withRest, null, false, null);
  let left = 0; for (let y = 44; y <= 135; y += 1) for (let x = 55; x <= 64; x += 1) if (a.data[4 * (y * w + x) + 3] > 0) left += 1; assert.equal(left, 0, "the leg is gone");
  for (let x = 30; x <= 89; x += 1) for (let y = 30; y <= 37; y += 1) assert.equal(a.data[4 * (y * w + x) + 3], 255, `the body at ${x},${y} is whole`);
});

test("MF_JOINT_CUT=off, and a mask changed since its rest was read: the squares, exactly as before", () => {
  const plain = mk(); putThing(plain, leg, [230, 0, 0], false, null);
  process.env.MF_JOINT_CUT = "off"; try { const a = mk(); putThing(a, withRest, [230, 0, 0], false, null); assert.deepEqual(a.data, plain.data); } finally { delete process.env.MF_JOINT_CUT; }
  const fewer = new Uint8Array(leg.m); fewer[299] = 0; const b = mk(), c = mk();
  putThing(b, { ...withRest, m: fewer, count: 299 } as HalfMask, [230, 0, 0], false, null); putThing(c, { ...leg, m: fewer, count: 299 } as HalfMask, [230, 0, 0], false, null);
  assert.deepEqual(b.data, c.data, "a changed mask has no rest");
});

test("a mask MOVED (his drag) takes the rest along: the same picture 8 to the right, the same cut 8 to the right", () => {
  const right = (p: { data: Uint8Array }) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) d.set(x >= 8 ? p.data.subarray(4 * (y * w + x - 8), 4 * (y * w + x - 8) + 4) : [255, 255, 255, 0], 4 * (y * w + x)); return { width: w, height: h, data: d }; };
  const a = mk(); putThing(a, withRest, [230, 0, 0], false, null);
  const g = right(mk()); putThing(g, { ...withRest, x0: withRest.x0 + 4 } as HalfMask, [230, 0, 0], false, null);
  assert.deepEqual(g.data, right(a).data);
});
