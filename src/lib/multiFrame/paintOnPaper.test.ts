// (Dec 5, Arthur: "my drawing was just an example of what I want to change") paint ON a thing = about the thing; on the paper = a drawing
import { test } from "node:test";
import assert from "node:assert/strict";
import { paintOnPaper } from "./meansAdd.ts";

const W = 200, H = 160;
// a white page with a solid black head (a disc) in the middle
const page = () => { const data = new Uint8ClampedArray(W * H * 4).fill(255); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (Math.hypot(x - 100, y - 80) <= 30) { const i = 4 * (y * W + x); data[i] = data[i + 1] = data[i + 2] = 0; } return { width: W, height: H, data } as never; };
const strokes = (x: number, y: number, w: number, h: number, on: (x: number, y: number) => boolean) => { const data = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) if (on(i, j)) data[4 * (j * w + i) + 3] = 255; return { x, y, w, h, data } as never; };

test("four stripes painted over the head: it is about the head (recolour it), not a drawing", () => {
  assert.equal(paintOnPaper(page(), strokes(76, 60, 48, 40, (i, j) => j % 10 < 5), []), false);
});
test("a thin line across the head: about the head too", () => {
  assert.equal(paintOnPaper(page(), strokes(78, 78, 44, 4, () => true), []), false);
});
test("a hat drawn on the paper above the head: a new drawing", () => {
  assert.equal(paintOnPaper(page(), strokes(70, 20, 60, 22, () => true), []), true);
});
test("the eraser rubbed on the head: take the head off (about the thing)", () => {
  const m = new Uint8Array(30 * 20).fill(1);
  assert.equal(paintOnPaper(page(), null, [{ x: 85, y: 70, w: 30, h: 20, m } as never]), false);
});
