import assert from "node:assert/strict";
import { test } from "node:test";
import { sceneGuide, slidesOf } from "./sceneGuide.ts";

// a made clip: a wall of boxes on paper, the camera slides 6 pixels a picture from picture 10 on, a ball rolls by itself; picture 20 is another scene
const W = 992, H = 558, N = 30, cam = (i: number) => (i < 10 ? 0 : -6 * (i - 10)), ball = (i: number) => 100 + 25 * i;
const picture = (i: number) => {
  const p = new Uint8Array(3 * W * H).fill(255), box = (x: number, y: number, w: number, h: number, c: number[]) => { for (let Y = Math.max(0, y); Y < Math.min(H, y + h); Y += 1) for (let X = Math.max(0, x); X < Math.min(W, x + w); X += 1) p.set(c, 3 * (Y * W + X)); };
  if (i === 20) { p.fill(40); box(300, 100, 300, 350, [200, 200, 240]); return p; }
  for (let k = 0; k < 7; k += 1) box(60 + 170 * k + cam(i), 250 + 14 * ((3 * k) % 5), 60 + 9 * k, 150, [60 + 25 * k, 120, 40]); box(0, 470, W, 4, [0, 0, 0]); box(ball(i), 430, 36, 36, [230, 60, 20]); return p;
};
const resize = (p: Uint8Array, w: number, h: number) => { const o = new Uint8Array(3 * w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const k = 3 * (Math.floor((y * H) / h) * W + Math.floor((x * W) / w)); o.set(p.subarray(k, k + 3), 3 * (y * w + x)); } return o; };
const sharp = ((file: string) => ({ metadata: async () => ({ width: W, height: H }), flatten: () => ({ resize: (w: number, h: number) => ({ removeAlpha: () => ({ raw: () => ({ toBuffer: async () => Buffer.from(resize(picture(Number(file)), w, h)) }) }) }) }) })) as never;

test("the camera's slide is measured on every picture, and the other scene is not there", async () => {
  const s = await slidesOf(sharp, String, N, 0); assert.equal(s[20], null);
  s.forEach((q, i) => { if (i !== 20) assert.ok(q && Math.abs(q.x - cam(i)) <= 4 && Math.abs(q.y) <= 2, `${i}: ${q?.x} for ${cam(i)}`); });
});
test("a mark on the wall stays on the wall, also asked from a later picture", async () => {
  for (const own of [3, 25]) { const g = await sceneGuide(sharp, String, N, own, { x: 430 + cam(own), y: 300, w: 60, h: 30 }); assert.ok(g && g.length === N - 1 && g.find((q) => q[0] === 20)![4] === 0); for (const q of g) if (q[4]) assert.ok(Math.abs(q[1] - (cam(q[0]) - cam(own))) <= 4 && Math.abs(q[2]) <= 3, `${own} to ${q}`); }
});
test("a mark on the ball that rolls is no scenery", async () => {
  assert.equal(await sceneGuide(sharp, String, N, 14, { x: ball(14) + 4, y: 434, w: 28, h: 28 }), null);
});
