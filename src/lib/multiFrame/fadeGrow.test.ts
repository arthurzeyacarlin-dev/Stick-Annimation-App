import assert from "node:assert/strict";
import test from "node:test";
import { fadeOf, growRecipe } from "./teachFromBox.ts";
import { fadeShape, growShape } from "./shapeFollow.ts";

// a green ball with a dark-green outline on a blue sky
const W = 200, H = 160;
function sky(): { width: number; height: number; data: Uint8ClampedArray } {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let q = 0; q < W * H; q += 1) { data[q * 4] = 150; data[q * 4 + 1] = 200; data[q * 4 + 2] = 240; data[q * 4 + 3] = 255; }
  return { width: W, height: H, data };
}
function ball(pic: { data: Uint8ClampedArray }, cx: number, cy: number, r: number) {
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const dd = Math.hypot(x - cx, y - cy), i = (y * W + x) * 4; if (dd > r) continue;
    const c = dd > r - 3 ? [0, 40, 0] : [80, 160, 60]; pic.data[i] = c[0]; pic.data[i + 1] = c[1]; pic.data[i + 2] = c[2];
  }
}
const found = (pic: { data: Uint8ClampedArray }, cx: number, cy: number, r: number) => {
  const x0 = cx - r - 2, y0 = cy - r - 2, w = 2 * r + 5, h = w, mask = new Uint8Array(w * h); let count = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (Math.hypot(x0 + x - cx, y0 + y - cy) <= r) { mask[y * w + x] = 1; count += 1; }
  return { x0, y0, w, h, mask, count, box: [cx - r, cy - r, 2 * r + 1, 2 * r + 1] as [number, number, number, number] };
};

test("see-through: a paint that is a mix of the thing and what is around it is learned as how see-through; a new colour is not", () => {
  assert.equal(fadeOf([80, 160, 60], [115, 180, 150], [150, 200, 240]), 0.5);
  assert.equal(fadeOf([80, 160, 60], [220, 40, 40], [150, 200, 240]), null);
});

test("see-through: the thing is mixed with what is behind it; the sky around stays as it was", () => {
  const pic = sky(); ball(pic, 100, 80, 30); const before = new Uint8ClampedArray(pic.data);
  fadeShape(pic, found(pic, 100, 80, 30), 0.5);
  const mid = (80 * W + 100) * 4, far = (10 * W + 10) * 4;
  assert.ok(Math.abs(pic.data[mid] - 115) <= 6 && Math.abs(pic.data[mid + 2] - 150) <= 8, `half way to the sky: ${pic.data.slice(mid, mid + 3)}`);
  assert.deepEqual(pic.data.slice(far, far + 4), before.slice(far, far + 4));
});

test("bigger: a Lasso that made the ball 1.3x bigger is learned, and the ball is made bigger on another frame", () => {
  const raw = sky(); ball(raw, 100, 80, 30);
  const after = sky(); ball(after, 100, 80, 39);   // (1.3x around its middle)
  const added = { x: 0, y: 0, w: W, h: H, data: after.data };
  const u = growRecipe(raw, added);
  assert.ok(u && u.recolor.grow, "learned as bigger");
  assert.ok(Math.abs(u!.recolor.grow![0] - 1.3) <= 0.04, `about 1.3x: ${u!.recolor.grow![0]}`);
  // another frame: the ball elsewhere
  const pic = sky(); ball(pic, 60, 70, 30);
  growShape(pic, found(pic, 60, 70, 30), u!.recolor.grow![0], 0.5, 0.5);
  const edge = (70 * W + 60 + 36) * 4;   // (sky before, ball now)
  assert.ok(pic.data[edge + 1] < 190 && pic.data[edge + 2] < 120, `ball reaches further: ${pic.data.slice(edge, edge + 3)}`);
});

test("bigger: plain paint is never taken for making something bigger", () => {
  const raw = sky(); ball(raw, 100, 80, 30);
  const data = new Uint8ClampedArray(W * H * 4); for (let y = 60; y < 100; y += 1) for (let x = 80; x < 120; x += 1) { const i = (y * W + x) * 4; data[i] = 220; data[i + 1] = 30; data[i + 2] = 30; data[i + 3] = 255; }
  assert.equal(growRecipe(raw, { x: 0, y: 0, w: W, h: H, data }), null);
});
