import { test } from "node:test";
import assert from "node:assert/strict";
import { cutCopy, placeMask, stillBackground } from "./h3Background.ts";

const W = 40, H = 20;
// a blue sky with a black figure that moves left to right
const frame = (x0: number) => {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let q = 0; q < W * H; q += 1) { d[q * 4] = 90; d[q * 4 + 1] = 170; d[q * 4 + 2] = 230; d[q * 4 + 3] = 255; }
  for (let y = 5; y < 15; y += 1) for (let x = x0; x < x0 + 4; x += 1) { const i = (y * W + x) * 4; d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; }
  return { width: W, height: H, data: d };
};

test("background: the still place is found behind a moving figure", () => {
  const frames = [frame(2), frame(10), frame(18), frame(26), frame(34)];
  const still = stillBackground(frames)!;
  assert.ok(still, "a place was found");
  const i = (10 * W + 11) * 4;   // (where the figure is on ONE frame)
  assert.deepEqual([still[i], still[i + 1], still[i + 2]], [90, 170, 230], "the sky, not the figure");
});

test("background: a frame is drawn see-through only where it is the place; the frame itself is not changed", () => {
  const frames = [frame(2), frame(10), frame(18), frame(26), frame(34)];
  const still = stillBackground(frames)!, f = frames[1], before = new Uint8ClampedArray(f.data);
  const copy = cutCopy(f, placeMask(f, still));
  const sky = (2 * W + 2) * 4, body = (10 * W + 11) * 4;
  assert.equal(copy[sky + 3], 0, "the sky lets the Background layer through");
  assert.equal(copy[body + 3], 255, "the figure stays solid");
  assert.deepEqual([copy[body], copy[body + 1], copy[body + 2]], [0, 0, 0]);
  assert.deepEqual(f.data, before, "the AI's picture is untouched");
});

test("background: frames on the plain white page get no Background layer", () => {
  // (a figure and a ground line across the page, on the empty white page)
  const white = () => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 5; y < 15; y += 1) for (let x = 5; x < 9; x += 1) d[(y * W + x) * 4 + 3] = 255; for (let x = 0; x < W; x += 1) { d[(18 * W + x) * 4 + 3] = 255; d[(1 * W + x) * 4 + 3] = 255; } return { width: W, height: H, data: d }; };
  assert.equal(stillBackground([white(), white(), white()]), null);
});

test("background: in a dark cave the wall is the place, not the figure (it was painted over with streaks)", () => {
  const cave = (x0: number) => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = (y * W + x) * 4, v = 50 + ((x * 7 + y * 13) % 5) * 4; d[i] = v; d[i + 1] = v; d[i + 2] = v + 4; d[i + 3] = 255; } for (let y = 5; y < 15; y += 1) for (let x = x0; x < x0 + 4; x += 1) { const i = (y * W + x) * 4; d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; } return { width: W, height: H, data: d }; };
  const frames = [cave(2), cave(10), cave(18), cave(26), cave(34)], still = stillBackground(frames)!; assert.ok(still);
  for (const [x, y] of [[1, 1], [11, 10], [20, 18], [30, 3]]) { const i = (y * W + x) * 4, v = 50 + ((x * 7 + y * 13) % 5) * 4; assert.deepEqual([still[i], still[i + 1], still[i + 2]], [v, v, v + 4], `the wall at ${x}, ${y}`); }
});
