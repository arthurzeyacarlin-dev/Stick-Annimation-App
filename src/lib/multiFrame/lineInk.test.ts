// (Dec 8 night, Arthur's ground line rubbed out under the apple halves lying on it: their bottoms were bitten off) A part that is LINES
// of one plain ink: in its place, what is plainly drawn in another colour is not the line - it stays whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { otherThanInk } from "./putThing.ts";
import { plainInk } from "./thingTrack.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const px = (...c: number[][]): Uint8ClampedArray => new Uint8ClampedArray(c.flat());

test("otherThanInk: the ink and its soft edge on the paper are the line; an apple's cream, its red skin, its green leaf are something else", () => {
  const d = px([0, 0, 0, 255], [128, 128, 128, 255], [235, 235, 235, 255], [245, 240, 180, 255], [200, 30, 40, 255], [60, 170, 60, 255], [0, 0, 0, 120], [245, 240, 180, 60]);
  const other = otherThanInk(d, [0, 0, 0]);
  assert.equal(other(0), false);    // the ink
  assert.equal(other(4), false);    // its soft edge, half way to the paper
  assert.equal(other(8), false);    // nearly paper
  assert.equal(other(12), true);    // the apple's cream
  assert.equal(other(16), true);    // its red skin
  assert.equal(other(20), true);    // a green leaf
  assert.equal(other(24), false);   // the ink, half see-through (a soft edge on an empty layer)
  assert.equal(other(28), false);   // hardly there at all: nothing solid to keep
});

test("otherThanInk: on a BLUE line a black thing that crosses it is something else; a pale ink cannot be told (nothing is other)", () => {
  const d = px([40, 40, 220, 255], [150, 150, 238, 255], [0, 0, 0, 255], [245, 240, 180, 255]);
  const blue = otherThanInk(d, [40, 40, 220]);
  assert.equal(blue(0), false); assert.equal(blue(4), false); assert.equal(blue(8), true); assert.equal(blue(12), true);
  const pale = otherThanInk(d, [250, 245, 200]);
  assert.equal(pale(0), false); assert.equal(pale(8), false);
});

test("plainInk: a black line's ink is black (its soft edge counts as it); a part in two colours has no one ink", () => {
  const w = 40, h = 12, rgb = new Uint8Array(3 * w * h).fill(255), m = new Uint8Array(w * h);
  for (let y = 3; y < 9; y += 1) for (let x = 2; x < 38; x += 1) { m[y * w + x] = 1; const v = y === 3 || y === 8 ? 150 : 8; rgb.set([v, v, v], 3 * (y * w + x)); }
  const half: Half = { w, h, rgb }, line: HalfMask = { x0: 0, y0: 0, w, h, m, count: m.reduce((a, v) => a + v, 0) };
  const ink = plainInk(half, line); assert.ok(ink && ink[0] < 20 && ink[1] < 20 && ink[2] < 20);
  const two = new Uint8Array(rgb); for (let y = 3; y < 9; y += 1) for (let x = 20; x < 38; x += 1) two.set([220, 30, 30], 3 * (y * w + x));
  assert.equal(plainInk({ w, h, rgb: two }, line), null);
});
