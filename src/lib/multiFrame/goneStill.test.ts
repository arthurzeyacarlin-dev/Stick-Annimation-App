// (Dec 3, big objects) a big thing that he rubbed out goes, the place behind it goes on, who passes in front stays
import assert from "node:assert/strict";
import test from "node:test";
import { goneStill, trimRub } from "./goneStill.ts";
import { fillHole } from "./fillHole.ts";
import { applyTracked, type Half } from "./pieceTrack.ts";

const W = 480, H = 300, hw = W / 2, hh = H / 2;
type C = readonly [number, number, number];
const pic = (draw: (box: (x: number, y: number, w: number, h: number, c: C) => void) => void) => { const data = new Uint8ClampedArray(W * H * 4).fill(255); const box = (x: number, y: number, w: number, h: number, c: C) => { for (let b = Math.max(0, y); b < Math.min(H, y + h); b += 1) for (let a = Math.max(0, x); a < Math.min(W, x + w); a += 1) { const i = (b * W + a) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; } }; draw(box); return { width: W, height: H, data }; };
const half = (p: { data: Uint8ClampedArray }): Half => { const rgb = new Uint8Array(hw * hh * 3); for (let y = 0; y < hh; y += 1) for (let x = 0; x < hw; x += 1) for (let c = 0; c < 3; c += 1) { let v = 0; for (let k = 0; k < 4; k += 1) v += p.data[((2 * y + (k >> 1)) * W + 2 * x + (k & 1)) * 4 + c]; rgb[3 * (y * hw + x) + c] = v / 4; } return { w: hw, h: hh, rgb }; };
const SKY: C = [120, 190, 240], SAND: C = [235, 205, 110], RED: C = [210, 40, 40], BLACK: C = [0, 0, 0];
const N = 24, shot = (i: number, dx = 0) => pic((box) => { box(0, 0, W, 200, SKY); box(0, 200, W, 100, SAND); box(260 + dx, 60, 120, 180, RED); box(10 + 18 * i, 130, 12, 150, BLACK); });
const at = (p: { data: Uint8ClampedArray }, x: number, y: number) => [...p.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)], near = (a: number[], b: C) => a.every((v, i) => Math.abs(v - b[i]) < 14);

test("a big thing that stands still goes on every picture, the post that passes in front of it stays", async () => {
  const P = Array.from({ length: N }, (_, i) => shot(i)), g = await goneStill(async (i) => half(P[i]), async (i) => P[i], N, 0, (x, y) => x >= 120 && y >= 22 && x < 200 && y < 126, null);
  assert.ok(g); assert.equal(g.masks.size, N);
  for (const i of [0, 12, 16, 18, 23]) { const p = { ...P[i], data: P[i].data.slice() }; applyTracked(p, g.masks.get(i)!, { to: null, mid: 0 }, false, g.still); const post = 10 + 18 * i;
    for (const [x, y, c] of [[300, 100, SKY], [350, 180, SKY], [300, 225, SAND], [360, 235, SAND]] as const) if (Math.abs(x - post - 6) > 16) assert.ok(near(at(p, x, y), c), `picture ${i} at ${x},${y}: ${at(p, x, y)}`);
    assert.ok(near(at(p, post + 6, 160), BLACK), `the post on picture ${i}`); }
});
test("a big thing that sways is found on every picture", async () => {
  const sway = (i: number) => Math.round(16 * Math.sin(i / 2)), P = Array.from({ length: N }, (_, i) => shot(i, sway(i))), g = await goneStill(async (i) => half(P[i]), async (i) => P[i], N, 0, (x, y) => x >= 120 && y >= 22 && x < 200 && y < 126, null);
  assert.ok(g); for (const i of [2, 3, 9, 10]) { const p = { ...P[i], data: P[i].data.slice() }; applyTracked(p, g.masks.get(i)!, { to: null, mid: 0 }, false, g.still); let red = 0; for (let q = 0; q < W * H; q += 1) if (p.data[4 * q] > 170 && p.data[4 * q + 1] < 90) red += 1; assert.ok(red < 60, `picture ${i}: ${red} red left`); }
});
test("a small thing that moves is left to the trackers", async () => {
  const P = Array.from({ length: N }, (_, i) => pic((box) => { box(40 + 12 * i, 100, 40, 40, RED); })); assert.equal(await goneStill(async (i) => half(P[i]), async (i) => P[i], N, 0, (x, y) => x >= 18 && y >= 48 && x < 42 && y < 72, null), null);
});
test("a rough rub-out leaves the sky and the sand beside the thing alone", () => {
  const O = half(shot(0)), R = new Uint8Array(hw * hh); for (let y = 20; y < 130; y += 1) for (let x = 110; x < 210; x += 1) R[y * hw + x] = 1; const T = trimRub(O, R);
  assert.equal(T[60 * hw + 115], 0); assert.equal(T[125 * hw + 115], 0); assert.equal(T[60 * hw + 160], 1); assert.equal(T[110 * hw + 160], 1);
});
test("a hole over the horizon: sky above, sand below, always the same", () => {
  const O = half(pic((box) => { box(0, 0, W, 200, SKY); box(0, 200, W, 100, SAND); })), hole = new Uint8Array(hw * hh), src = new Uint8Array(hw * hh).fill(1); for (let y = 40; y < 130; y += 1) for (let x = 90; x < 150; x += 1) { hole[y * hw + x] = 1; src[y * hw + x] = 0; for (let c = 0; c < 3; c += 1) O.rgb[3 * (y * hw + x) + c] = 0; }
  const f = fillHole(O.rgb, hw, hh, hole, src); assert.ok(f); for (const [x, y, c] of [[120, 60, SKY], [120, 90, SKY], [120, 110, SAND], [120, 125, SAND]] as const) assert.ok(near([...O.rgb.slice(3 * f[y * hw + x], 3 * f[y * hw + x] + 3)], c), `${x},${y}`);
  const g = fillHole(O.rgb, hw, hh, hole, src)!; assert.ok(f.every((v, i) => v === g[i]));
});
test("a big rub-out of something else than what is round it is a thing that goes", async () => {
  const { meansAdd } = await import("./meansAdd.ts"), { pieceRecipe } = await import("./teachFromBox.ts");
  const big = (draw: Parameters<typeof pic>[0]) => { const p = pic(draw); return { width: p.width, height: p.height, data: p.data }; };
  const GREY: C = [70, 70, 70], mark = { x: 150, y: 60, w: 180, h: 160, m: new Uint8Array(180 * 160).fill(1) };
  const crystal = big((box) => { box(0, 0, W, H, GREY); box(160, 70, 160, 140, [60, 200, 200]); });
  assert.equal(meansAdd(crystal, null, [mark]), false);
  const springs = big((box) => { for (let x = 140; x < 340; x += 10) box(x, 60, 6, 170, BLACK); }), u = pieceRecipe(springs, 7, null, [mark], null);
  assert.ok(u); assert.equal(u.kind, "remove"); assert.equal(u.recolor.to, null); assert.equal(u.recolor.track?.own, 7);
});
