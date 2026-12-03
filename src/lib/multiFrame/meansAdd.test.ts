// (Dec 3, Arthur painted a head orange: "it almost added like a paint on top of it")
import assert from "node:assert/strict";
import test from "node:test";
import { meansAdd } from "./meansAdd.ts";

const W = 600, H = 400, figure = () => { const data = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (Math.hypot(x - 300, y - 100) <= 60 || (Math.abs(x - 300) < 5 && y > 100 && y < 300) || (Math.abs(y - 180 - Math.abs(x - 300) * 0.5) < 5 && Math.abs(x - 300) < 110)) data[4 * (y * W + x) + 3] = 255; return { width: W, height: H, data }; };
const paint = (on: (x: number, y: number) => boolean) => { let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (on(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8ClampedArray(4 * w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (on(x + x0, y + y0)) data.set([255, 115, 0, 255], 4 * (y * w + x)); return { x: x0, y: y0, w, h, data }; };

test("most of a black head painted over = the head gets the colour, also when it hangs on black lines", () => {
  assert.equal(meansAdd(figure(), paint((x, y) => Math.hypot(x - 300, y - 100) <= 50), []), false);
  assert.equal(meansAdd(figure(), paint((x, y) => Math.hypot(x - 296, y - 104) <= 46), []), false);
});
test("eyes, a stripe, a badge on it = a drawing added to it", () => {
  assert.equal(meansAdd(figure(), paint((x, y) => Math.hypot(x - 280, y - 95) <= 12 || Math.hypot(x - 320, y - 95) <= 12), []), true);
  assert.equal(meansAdd(figure(), paint((x, y) => Math.abs(y - 80) < 7 && Math.abs(x - 300) < 52), []), true);
  assert.equal(meansAdd(figure(), paint((x, y) => Math.hypot(x - 300, y - 100) <= 30), []), true);
});
