// (Dec 5, the PM's own test in the app: a stick figure's SOLID BLACK head painted red stayed black on all 118 pictures -
// "couldn't make it out". Dark pixels were taken as the outline, so a thing that IS black had nothing left to paint.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyTracked, type HalfMask } from "./pieceTrack.ts";

const W = 200, H = 120;
const page = (ink: (x: number, y: number) => [number, number, number] | null) => {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const c = ink(x, y); if (c) { const i = 4 * (y * W + x); data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; } }
  return { width: W, height: H, data };
};
// the found thing, at half size (as the tracker gives it): a disc of radius r/2 round (cx, cy)/2
const halfDisc = (cx: number, cy: number, r: number): HalfMask => {
  const x0 = (cx - r) >> 1, y0 = (cy - r) >> 1, w = r + 1, h = r + 1, m = new Uint8Array(w * h); let count = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (Math.hypot(2 * (x0 + x) - cx, 2 * (y0 + y) - cy) <= r) { m[y * w + x] = 1; count += 1; }
  return { x0, y0, w, h, m, count } as HalfMask;
};
const count = (p: ReturnType<typeof page>, ok: (r: number, g: number, b: number) => boolean) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (ok(p.data[i], p.data[i + 1], p.data[i + 2])) n += 1; return n; };
const red = (r: number, g: number, b: number) => r > 150 && g < 90 && b < 90;

test("a solid black thing (a stick figure's head) gets its new colour", () => {
  const p = page((x, y) => (Math.hypot(x - 100, y - 60) <= 24 ? [0, 0, 0] : null));
  const n = applyTracked(p, halfDisc(100, 60, 24), { to: [224, 32, 32], mid: 128 }, false, null);
  assert.ok(n > 0, "something was painted");
  assert.ok(count(p, red) > 0.8 * Math.PI * 24 * 24, `most of the head is red (${count(p, red)})`);
});

test("a coloured thing keeps its black outline dark (unchanged rule)", () => {
  const p = page((x, y) => { const d = Math.hypot(x - 100, y - 60); return d <= 20 ? [40, 90, 220] : d <= 24 ? [0, 0, 0] : null; });
  applyTracked(p, halfDisc(100, 60, 24), { to: [224, 32, 32], mid: 128 }, false, null);
  const ring = count(p, (r, g, b) => r < 60 && g < 60 && b < 60);
  assert.ok(ring > 0.6 * Math.PI * (24 * 24 - 20 * 20), `the outline stays black (${ring})`);
  assert.ok(count(p, red) > 0.8 * Math.PI * 20 * 20, "the blue inside is red");
});
