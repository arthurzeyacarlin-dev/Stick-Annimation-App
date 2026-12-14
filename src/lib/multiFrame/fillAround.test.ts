// (Dec 8) an erased thing's hole gets what was behind it, from around it
import { test } from "node:test";
import assert from "node:assert/strict";
import { fillAround } from "./fillAround.ts";

const W = 120, H = 120;
const pic = (f: (x: number, y: number) => number[]) => { const d = new Uint8Array(4 * W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) d.set(f(x, y), 4 * (y * W + x)); return d; };
const box = (xa: number, xb: number, ya: number, yb: number) => { const h: number[] = []; for (let y = ya; y <= yb; y += 1) for (let x = xa; x <= xb; x += 1) h.push(4 * (y * W + x)); return h; };
const apply = (d: Uint8Array, out: [number, number, number, number, number][]) => { for (const [i, r, g, b, a] of out) d.set([r, g, b, a], i); return d; };
const mat = [200, 200, 200, 255], bar = [10, 10, 10, 255], floor = [250, 250, 250, 255];

test("a leg erased off a trampoline: the bar behind it runs on through, the mat and floor fill the rest", () => {
  // the mat above y=80, the floor below; a black bar across at y 40..45; the leg (hole) x 50..60, y 30..100
  const d = pic((x, y) => (y >= 40 && y <= 45 ? bar : y < 80 ? mat : floor)), hole = box(50, 60, 30, 100);
  for (const i of hole) d.set([0, 0, 0, 0], i);
  apply(d, fillAround(d, hole, W));
  const at = (x: number, y: number) => [...d.slice(4 * (y * W + x), 4 * (y * W + x) + 4)];
  assert.deepEqual(at(55, 42), bar, "the bar goes on behind the leg");
  assert.deepEqual(at(55, 60), mat, "mat under the leg");
  assert.deepEqual(at(55, 90), floor, "floor under the foot");
  assert.deepEqual(at(55, 35), mat);
});

test("on a see-through layer nothing is painted in", () => {
  const d = pic((x, y) => (x === 30 ? bar : [0, 0, 0, 0])), hole = box(50, 60, 30, 100);
  assert.equal(fillAround(d, hole, W).filter((o) => o[4] > 0).length, 0);
});

test("a ball held between two black hands becomes the background, not a black bar", () => {
  // white paper; two black hands left and right of the ball (x 40..44 and 76..80, y 50..70); the ball (hole) x 45..75, y 45..75
  const paper = [255, 255, 255, 255], d = pic((x, y) => ((x >= 40 && x <= 44) || (x >= 76 && x <= 80)) && y >= 50 && y <= 70 ? bar : paper), hole = box(45, 75, 45, 75);
  apply(d, fillAround(d, hole, W));
  assert.deepEqual([...d.slice(4 * (60 * W + 60), 4 * (60 * W + 60) + 4)], paper);
});

test("an arm erased across a stick figure's body line: the body line comes back where the arm crossed it", () => {
  const d = pic((x, y) => (x >= 58 && x <= 61 ? bar : [0, 0, 0, 0])), hole = box(20, 100, 55, 62);  // a long thin arm, see-through layer
  apply(d, fillAround(d, hole, W));
  assert.deepEqual([...d.slice(4 * (58 * W + 59), 4 * (58 * W + 59) + 4)], bar);
  assert.equal(d[4 * (58 * W + 30) + 3], 0, "beside the body it stays see-through");
});
