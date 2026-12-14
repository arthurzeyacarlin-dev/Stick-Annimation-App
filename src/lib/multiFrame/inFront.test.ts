// (Dec 7 13:14, Arthur erased two spikes: "It turned from a wheel to a mirror of its surroundings ... It's only changing what I wanted";
// the stick figure's legs that crossed IN FRONT of the spikes were rubbed out and the ground line under them got gaps.)
// Erase: only the thing goes. Something in front of it stays, a line running behind it stays, the hole is never a mirror of what is round it.
process.env.MF_PUT_LOOK = "0";   // (these check the Dec 7 every-pixel edit, kept as the switch MF_PUT_LOOK=0; the new look (Dec 8) is checked in lookColour/fillAround tests)
import { test } from "node:test";
import assert from "node:assert/strict";
import { putThing } from "./putThing.ts";
import type { HalfMask, Look } from "./pieceTrack.ts";

const W = 160, H = 120, INK = [10, 10, 10], FACE = [140, 140, 140];
const pic = () => { const d = new Uint8Array(W * H * 4); return { width: W, height: H, data: d }; };   // (an empty layer: see-through)
const put = (p: ReturnType<typeof pic>, x: number, y: number, c: readonly number[]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; };
const ground = (p: ReturnType<typeof pic>) => { for (let y = 100; y < 104; y += 1) for (let x = 0; x < W; x += 1) put(p, x, y, INK); };
// (the spike: a triangle, x 60-100 at the base y 99, tip at 80,40; black edge 3 px, grey face)
const inSpike = (x: number, y: number) => y >= 40 && y <= 99 && Math.abs(x - 80) <= ((y - 40) / 59) * 20;
const edge = (x: number, y: number) => inSpike(x, y) && !(inSpike(x - 3, y) && inSpike(x + 3, y) && inSpike(x, y - 3));
const spike = (p: ReturnType<typeof pic>) => { for (let y = 40; y < 100; y += 1) for (let x = 55; x <= 105; x += 1) if (inSpike(x, y)) put(p, x, y, edge(x, y) ? INK : FACE); };
// (a leg: a black line 4 px wide from (40, 60) to (120, 99) - over the spike's face, on past it both sides)
const onLeg = (x: number, y: number) => { const t = ((x - 40) * 80 + (y - 60) * 39) / (80 * 80 + 39 * 39); if (t < 0 || t > 1) return false; const px = 40 + 80 * t, py = 60 + 39 * t; return Math.hypot(x - px, y - py) <= 2; };
const leg = (p: ReturnType<typeof pic>) => { for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (onLeg(x, y)) put(p, x, y, INK); };
// (Meta's outline: the spike's whole shape at half size, ground under its base too - as Meta gave it on his clip)
const mask = (): HalfMask => { const x0 = 26, y0 = 19, w = 28, h = 33, m = new Uint8Array(w * h); let c = 0;
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { const X = 2 * (x0 + u), Y = 2 * (y0 + v); if (inSpike(X, Y) || inSpike(X + 1, Y + 1) || (Y >= 98 && Y <= 101 && X >= 60 && X <= 100)) { m[v * w + u] = 1; c += 1; } }
  return { x0, y0, w, h, m, count: c }; };
// (how the spike looked on his picture, where nothing crossed it)
const lookOf = (p: ReturnType<typeof pic>, hm: HalfMask): Look => { const x0 = 2 * hm.x0, y0 = 2 * hm.y0, w = 2 * hm.w, h = 2 * hm.h, n = w * h, r = new Uint8Array(n), g = new Uint8Array(n), b = new Uint8Array(n), m = new Uint8Array(n), near = new Uint8Array(n); let cx = 0, cy = 0, c = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x, i = 4 * ((y0 + y) * W + x0 + x), a = p.data[i + 3]; r[q] = Math.round((p.data[i] * a) / 255 + 255 - a); g[q] = Math.round((p.data[i + 1] * a) / 255 + 255 - a); b[q] = Math.round((p.data[i + 2] * a) / 255 + 255 - a);
    if (hm.m[(y >> 1) * hm.w + (x >> 1)]) { m[q] = 1; cx += x0 + x; cy += y0 + y; c += 1; } }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (m[y * w + x]) for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; }
  return { x0, y0, w, h, r, g, b, m, near, cx: cx / c, cy: cy / c }; };


test("(his ground line erased end to end; Meta's outline on another frame ran up a leg) the ground goes, though it runs on into his shoe; the leg stays", () => {
  const his = pic(); ground(his);   // (his frame: the ground line alone; his outline = all of it)
  const hmHis: HalfMask = { x0: 0, y0: 50, w: 80, h: 2, m: new Uint8Array(160).fill(1), count: 160 }, look = lookOf(his, hmHis);
  const p = pic(); ground(p);
  for (let y = 94; y < 104; y += 1) for (let x = 90; x <= 110; x += 1) if (((x - 100) / 10) ** 2 + ((y - 99) / 5) ** 2 <= 1) put(p, x, y, INK);   // (his shoe on the ground)
  for (let y = 20; y < 96; y += 1) for (let x = 98; x <= 101; x += 1) put(p, x, y, INK);   // (his leg)
  const before = new Uint8Array(p.data);
  // (Meta's outline here: the ground from x 10 to 91 - and, wrongly, the leg from y 60 to 95)
  const x0 = 5, y0 = 30, w = 46, h = 22, m = new Uint8Array(w * h); for (let u = 0; u < 41; u += 1) { m[20 * w + u] = 1; m[21 * w + u] = 1; } for (let v = 0; v < 18; v += 1) { m[v * w + 44] = 1; m[v * w + 45] = 1; }
  putThing(p, { x0, y0, w, h, m, count: m.reduce((a, b) => a + b, 0), look }, null, false, null);
  let left = 0; for (let y = 100; y < 104; y += 1) for (let x = 12; x <= 86; x += 1) if (p.data[4 * (y * W + x) + 3] > 24) left += 1;
  assert.ok(left <= 8, `${left} pixels of the ground line he erased are left`);
  // (the leg above Meta's outline, the shoe and the ground past it: not touched)
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x); if ((y < 56 || x > 112) && p.data[i + 3] !== before[i + 3]) assert.fail(`${x},${y} outside the outline was touched`); }
});

test("no mirror: a thing erased in front of a striped wall leaves the empty layer, never the stripes smeared into the hole", () => {
  const p = pic(); for (let y = 20; y < 100; y += 1) for (let x = 20; x < 140; x += 1) put(p, x, y, (x >> 3) % 2 ? [200, 40, 40] : [40, 40, 200]);   // (red and blue stripes)
  for (let y = 40; y < 80; y += 1) for (let x = 60; x < 100; x += 1) put(p, x, y, [30, 160, 30]);   // (a green box in front)
  const m = new Uint8Array(20 * 20).fill(1);
  putThing(p, { x0: 30, y0: 20, w: 20, h: 20, m, count: 400 }, null, false, null);
  for (let y = 42; y < 78; y += 1) for (let x = 62; x < 98; x += 1) assert.equal(p.data[4 * (y * W + x) + 3], 0, `the hole at ${x},${y} was painted`);
});

test("nothing is guessed behind it: a thing erased in front of a grey wall leaves the empty layer (the background layer shows), no colour made up", () => {
  const p = pic(); for (let y = 10; y < 110; y += 1) for (let x = 10; x < 150; x += 1) put(p, x, y, [150, 150, 150]);
  for (let y = 40; y < 80; y += 1) for (let x = 60; x < 100; x += 1) put(p, x, y, [30, 160, 30]);
  const m = new Uint8Array(20 * 20).fill(1);
  putThing(p, { x0: 30, y0: 20, w: 20, h: 20, m, count: 400 }, null, false, null);
  for (let y = 42; y < 78; y += 1) for (let x = 62; x < 98; x += 1) assert.equal(p.data[4 * (y * W + x) + 3], 0, `${x},${y} was painted`);
  for (let y = 10; y < 110; y += 1) for (let x = 10; x < 150; x += 1) if (x < 56 || x > 103 || y < 36 || y > 83) { const i = 4 * (y * W + x); assert.ok(p.data[i] === 150 && p.data[i + 3] === 255, `the wall at ${x},${y} was touched`); }
});

test("(his swinging bag, erased) where the bag turns and shows its darker red top under its black ropes, that is the bag: it goes too", () => {
  const RED = [225, 30, 30], DARK = [58, 8, 8];
  const box = (p: ReturnType<typeof pic>, top: boolean) => { for (let y = 30; y <= 110; y += 1) for (let x = 40; x <= 120; x += 1) put(p, x, y, top && y < 42 ? DARK : RED); };
  const ropes = (p: ReturnType<typeof pic>) => { for (let y = 0; y < 34; y += 1) for (const x0 of [50, 108]) for (let x = x0; x < x0 + 4; x += 1) put(p, x, y, INK); };
  const his = pic(); box(his, false); ropes(his);   // (his frame: the bag all red)
  const hm: HalfMask = { x0: 20, y0: 15, w: 41, h: 41, m: new Uint8Array(41 * 41).fill(1), count: 41 * 41 }, look = lookOf(his, hm);
  const p = pic(); box(p, true); ropes(p); const before = new Uint8Array(p.data);
  putThing(p, { ...hm, look }, null, false, null);
  let left = 0, all = 0; for (let y = 32; y < 42; y += 1) for (let x = 42; x <= 118; x += 1) { all += 1; if (p.data[4 * (y * W + x) + 3] > 24) left += 1; }
  assert.ok(left <= 0.05 * all, `${left} of ${all} pixels of the bag's dark top are left`);
  for (let y = 0; y < 26; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x); assert.equal(p.data[i + 3], before[i + 3], `the rope at ${x},${y} was touched`); }
});
