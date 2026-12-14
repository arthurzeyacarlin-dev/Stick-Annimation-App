// (Dec 8, Arthur's head rubbed out in front of the vending machine) what is behind the thing comes from the pictures nearest in time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { behindOn, readCrops } from "./fillBehind.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 240, H = 140, N = 24, R = 16;
const headX = (t: number) => 40 + 7 * t, headY = (t: number) => 50 + (t % 2);   // (he walks across; his head bobs a pixel)
/** grey block (the machine: solid) from x 90 to 170; a black head; a thin black neck under it */
function frame(t: number, block = true): { width: number; height: number; data: Uint8Array } {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x);
    let c = [255, 255, 255, 0];
    if (block && x >= 90 && x < 170 && y >= 20 && y < 130) c = [60, 70, 80, 255];
    const hx = headX(t), hy = headY(t);
    if (Math.abs(x - hx) <= 1 && y > hy + R - 2 && y < hy + R + 30) c = [0, 0, 0, 255];
    if ((x - hx) ** 2 + (y - hy) ** 2 <= R * R) c = [0, 0, 0, 255];
    d.set(c, i); }
  return { width: W, height: H, data: d };
}
function headMask(t: number): HalfMask {
  const hx = headX(t) / 2, hy = headY(t) / 2, r = R / 2 + 0.5, x0 = Math.floor(hx - r), y0 = Math.floor(hy - r), w = Math.ceil(2 * r) + 1, h = w, m = new Uint8Array(w * h); let count = 0;
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) if ((x0 + u + 0.5 - hx) ** 2 + (y0 + v + 0.5 - hy) ** 2 <= r * r) { m[v * w + u] = 1; count += 1; }
  return { x0, y0, w, h, m, count } as HalfMask;
}

test("the block behind his head comes back from the pictures next to it; the paper beside it stays paper", async () => {
  const masks = new Map<number, HalfMask>(); for (let t = 0; t < N; t += 1) masks.set(t, headMask(t));
  const crops = await readCrops(N, masks, async (t) => frame(t));
  const t = 10, b = behindOn(t, N, masks, crops); assert.ok(b);
  const hx = headX(t), hy = headY(t); let block = 0, wrong = 0, inside = 0;
  for (let y = hy - R + 2; y <= hy + R - 2; y += 1) for (let x = hx - R + 2; x <= hx + R - 2; x += 1) { if ((x - hx) ** 2 + (y - hy) ** 2 > (R - 2) ** 2) continue; inside += 1;
    const u = x - b.x0, v = y - b.y0, q = v * b.w + u; if (!b.ok[q]) continue; const r = b.data[4 * q], a = b.data[4 * q + 3];
    const want = x >= 90 && x < 170 && y >= 20 && y < 130; if (want && r === 60 && a === 255) block += 1; else if (want || (a > 0 && r < 200)) wrong += 1; }
  assert.ok(block > 0.6 * inside, `the block came back on ${block} of ${inside}`);
  assert.equal(wrong, 0);
});

test("his own neck is not grown up into the hole (a thin bit that only comes in from one side is him)", async () => {
  const masks = new Map<number, HalfMask>(); for (let t = 0; t < N; t += 1) masks.set(t, headMask(t));
  const crops = await readCrops(N, masks, async (t) => frame(t, false));
  const t = 3, b = behindOn(t, N, masks, crops); assert.ok(b);
  const hx = headX(t), hy = headY(t); let dark = 0;
  for (let y = hy - R; y <= hy + R; y += 1) for (let x = hx - R; x <= hx + R; x += 1) { if ((x - hx) ** 2 + (y - hy) ** 2 > R * R) continue; const u = x - b.x0, v = y - b.y0, q = v * b.w + u;
    if (u < 0 || v < 0 || u >= b.w || v >= b.h || !b.ok[q]) continue; if (b.data[4 * q + 3] > 0 && b.data[4 * q] < 128) dark += 1; }
  assert.equal(dark, 0);
});
