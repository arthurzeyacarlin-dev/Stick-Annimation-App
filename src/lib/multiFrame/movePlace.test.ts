// (Dec 3, move / resize / turn) the thing is put back moved, bigger or turned on every frame, the place it stood on is closed
import assert from "node:assert/strict";
import test from "node:test";
import { afterAnother, besides, isMoved, landed, liftSeed, placeOfLift, saidOf, type Lifted } from "./liftedThing.ts";
import { liftOff, middles, placedBox, placeMatrix, placeThing, thingColours } from "./movePlace.ts";
import type { HalfMask, Still } from "./pieceTrack.ts";

const W = 200, H = 120, page = () => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) });
const box = (p: { data: Uint8ClampedArray }, x: number, y: number, w: number, h: number, c: number[]) => { for (let b = y; b < y + h; b += 1) for (let a = x; a < x + w; a += 1) p.data.set([...c, 255], (b * W + a) * 4); };
const at = (p: { data: Uint8ClampedArray }, x: number, y: number) => [...p.data.slice((y * W + x) * 4, (y * W + x) * 4 + 4)];
const maskOf = (x0: number, y0: number, w: number, h: number): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h, all: true });
const clean = (draw: (p: ReturnType<typeof page>) => void): Still => { const p = page(); draw(p); return { width: W, height: H, data: p.data, ok: new Uint8Array(W * H).fill(1) }; };
const put = (p: ReturnType<typeof page>, hm: HalfMask, still: Still, place: Parameters<typeof placeThing>[2], flip = false) => placeThing(p, hm, place, flip, still, null, () => { let n = 0; for (let y = 0; y < hm.h * 2; y += 1) for (let x = 0; x < hm.w * 2; x += 1) { const X = hm.x0 * 2 + x, i = ((hm.y0 * 2 + y) * W + (flip ? W - 1 - X : X)) * 4, k = ((hm.y0 * 2 + y) * W + X) * 4; for (let c = 0; c < 4; c += 1) p.data[i + c] = still.data[k + c]; n += 1; } return n; });
const GREEN = [40, 160, 60], SKY = [120, 190, 240];

test("moved over a coloured place: gone there, whole here", () => {
  const p = page(); box(p, 0, 0, W, H, SKY); box(p, 40, 40, 20, 20, GREEN); put(p, maskOf(18, 18, 14, 14), clean((q) => box(q, 0, 0, W, H, SKY)), { m: [1, 0, 0, 1], t: [60, 10], at: [50, 50] });
  assert.deepEqual(at(p, 50, 50).slice(0, 3), SKY); assert.deepEqual(at(p, 110, 60).slice(0, 3), GREEN); assert.deepEqual(at(p, 101, 51).slice(0, 3), GREEN); assert.deepEqual(at(p, 125, 60).slice(0, 3), SKY);
});
test("twice as big, and on the see-through page; the ground line stays where it is", () => {
  const p = page(); box(p, 0, 70, W, 3, [0, 0, 0]); box(p, 40, 40, 20, 30, GREEN); put(p, maskOf(18, 18, 14, 18), clean((q) => box(q, 0, 70, W, 3, [0, 0, 0])), { m: [2, 0, 0, 2], t: [40, -20], at: [50, 55] });
  assert.equal(at(p, 50, 50)[3], 0); assert.deepEqual(at(p, 75, 10), [...GREEN, 255]); assert.deepEqual(at(p, 105, 60), [...GREEN, 255]); assert.equal(at(p, 50, 71)[3], 255); assert.equal(at(p, 90, 68)[3], 0, "no bit of the ground line came along");
});
test("a copy leaves the first one; a mirrored picture is the mirror image", () => {
  const p = page(); box(p, 40, 40, 20, 20, GREEN); put(p, maskOf(18, 18, 14, 14), clean(() => undefined), { m: [1, 0, 0, 1], t: [60, 0], at: [50, 50], copy: true }); assert.equal(at(p, 50, 50)[3], 255); assert.equal(at(p, 110, 50)[3], 255);
  const f = page(); box(f, W - 60, 40, 20, 20, GREEN); put(f, maskOf(18, 18, 14, 14), clean(() => undefined), { m: [1, 0, 0, 1], t: [60, 0], at: [50, 50] }, true); assert.equal(at(f, W - 1 - 50, 50)[3], 0); assert.equal(at(f, W - 1 - 110, 50)[3], 255);
});
test("who stands in front stays in front", () => {
  const p = page(); box(p, 0, 0, W, H, SKY); box(p, 40, 40, 20, 20, GREEN); box(p, 105, 0, 6, H, [0, 0, 0]); const still = clean((q) => box(q, 0, 0, W, H, SKY)); put(p, maskOf(18, 18, 14, 14), still, { m: [1, 0, 0, 1], t: [60, 0], at: [50, 50], under: true });
  assert.deepEqual(at(p, 108, 50).slice(0, 3), [0, 0, 0]); assert.deepEqual(at(p, 116, 50).slice(0, 3), GREEN);
});
test("turned with the head: up on his frame is where his crown is on another", () => {
  const k = placeMatrix({ m: [1, 0, 0, 1], t: [0, -10], at: [50, 50], turn: Math.PI / 2 }); assert.ok(Math.abs(k.a * 50 + k.b * 50 + k.e - 60) < 1e-6 && Math.abs(k.c * 50 + k.d * 50 + k.f - 50) < 1e-6);
  assert.deepEqual(placedBox({ x0: 10, y0: 10, w: 10, h: 10 }, { m: [1, 0, 0, 1], t: [5, 5], at: [30, 30] }), [23, 23, 47, 47]);
  const m = middles(new Map([[0, { x0: 10, y0: 10, w: 10, h: 10 }], [1, { x0: 10, y0: 10, w: 10, h: 10 }], [2, { x0: 25, y0: 10, w: 10, h: 10 }], [3, { x0: 10, y0: 10, w: 10, h: 10 }]]), 0); assert.deepEqual(m.get(2), [30, 30], "a one-frame jump of the box is no move");
});
const R = (cx: number, cy: number, w: number, h: number) => ({ cx, cy, w, h }), L = (o: Partial<Lifted>): Lifted => ({ id: "1", from: R(50, 50, 20, 20), to: R(50, 50, 20, 20), turned: 0, flipX: false, flipY: false, copy: false, ...o });
test("what the Lasso did, and twice in a row", () => {
  assert.equal(isMoved(placeOfLift(L({})), 20, 20), false); const a = placeOfLift(L({ to: R(80, 50, 40, 40) })), b = placeOfLift(L({ from: R(80, 50, 44, 44), to: R(80, 90, 44, 44) })), c = afterAnother(a, b); assert.deepEqual({ ...c, m: c.m.map((v) => v + 0) }, { m: [2, 0, 0, 2], t: [30, 40], from: [50, 50] }); assert.equal(isMoved(c, 20, 20), true);
  assert.match(saidOf(a).does, /100% bigger/); assert.match(saidOf(placeOfLift(L({ to: R(90, 50, 20, 20) }))).verb, /Move it/); assert.match(saidOf(placeOfLift(L({ turned: 30 }))).does, /turns 30/); assert.match(saidOf(placeOfLift(L({ flipX: true }))).does, /mirrored/);
});
test("the piece is its own drawn pixels, and it must lie where he put it", () => {
  const p = page(); box(p, 40, 40, 20, 20, GREEN); const s = liftSeed(7, R(50, 50, 40, 40), () => true, p)!; assert.deepEqual([s.own, s.x, s.y, s.w, s.h], [7, 40, 40, 20, 20]);
  const mv = placeOfLift(L({ to: R(110, 50, 20, 20) })), q = page(); box(q, 100, 40, 20, 20, GREEN); const like = (z: ReturnType<typeof page>) => (sx: number, sy: number, x: number, y: number) => { const a = at(z, Math.floor(x), Math.floor(y)), b = at(p, Math.floor(sx), Math.floor(sy)); return Math.abs(a[3] - b[3]) + Math.abs(a[0] - b[0]) < 100; };
  assert.equal(landed(s, mv, like(q), [W, H]), true); assert.equal(landed(s, mv, like(page()), [W, H]), false, "deleted"); assert.equal(landed(s, mv, like(p), [W, H]), false, "undone");
  const near = placeOfLift(L({ to: R(56, 50, 20, 20) })), q2 = page(); box(q2, 46, 40, 20, 20, GREEN); assert.equal(landed(s, near, like(q2), [W, H]), true, "a bit to the side"); assert.equal(landed(s, near, like(p), [W, H]), false, "a bit to the side, undone");
  const big = placeOfLift(L({ to: R(50, 50, 30, 30) })), q3 = page(); box(q3, 35, 35, 30, 30, GREEN); assert.equal(landed(s, big, like(q3), [W, H]), true, "bigger"); assert.equal(landed(s, big, like(p), [W, H]), false, "bigger, undone");
});
test("half of it lies outside the picture there: the rest comes from his frame", () => {
  const draw = (p: ReturnType<typeof page>, x: number) => { const a = Math.max(0, x); for (let k = 0; k < 50; k += 10) { const l = Math.max(0, x + k), r = x + k + 10; if (r > l) box(p, l, 30, r - l, 40, [k * 5, 160 - k * 2, 60]); } return a; };
  const his = page(), there = page(), still = clean(() => undefined), mine = maskOf(38, 13, 29, 24); draw(his, 80); draw(there, -20); const whole = liftOff(his, mine, { m: [1, 0, 0, 1], t: [0, 0], at: [105, 50] }, false, still, null)!; assert.ok(whole);
  put(there, maskOf(0, 13, 17, 24), still, { m: [1, 0, 0, 1], t: [60, 0], at: [15, 50], home: [105, 50], whole });
  assert.deepEqual(at(there, 45, 50), [0, 160, 60, 255]); assert.deepEqual(at(there, 85, 50), [200, 80, 60, 255]); assert.equal(at(there, 35, 50)[3], 0); assert.equal(at(there, 95, 50)[3], 0);
});
test("something else besides the move is noticed", () => {
  const mark = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, m: new Uint8Array(w * h).fill(1) }), seed = { x: 40, y: 40, w: 20, h: 20 }, mv = placeOfLift(L({ to: R(110, 50, 20, 20) }));
  assert.equal(besides([mark(40, 40, 20, 20), mark(100, 40, 20, 20), null], seed, mv), 0); assert.equal(besides([mark(160, 10, 20, 10)], seed, mv), 200);
});
test("a full-colour scene: what crosses the loop's edge is what lies round it", () => {
  const p = page(); box(p, 0, 0, W, H, [70, 70, 75]); box(p, 100, 0, 100, H, [150, 150, 150]); box(p, 88, 40, 24, 24, [20, 180, 170]); const w = 48, h = 48, f = thingColours(p, { x: 76, y: 28, w, h, bits: Buffer.alloc((w * h) / 8, 255).toString("base64") })!; assert.ok(f);
  const of = (r: number, g: number, b: number) => f[((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)]; assert.ok(of(20, 180, 170) > 0.9 && of(70, 70, 75) < 0.1 && of(150, 150, 150) < 0.1);
  const white = page(); box(white, 88, 40, 24, 24, GREEN); assert.equal(thingColours(white, { x: 76, y: 28, w, h, bits: Buffer.alloc((w * h) / 8, 255).toString("base64") }), null, "on the white page: not by colour");
});
