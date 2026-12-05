// (Dec 5, found in Chrome) "Take the whole thing off" on a solid head left a thick ring: Meta's mask lies inside the drawn edge
import { test } from "node:test";
import assert from "node:assert/strict";
import { rimOf } from "./finishThing.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 300, H = 220;
const pic = (ink: (x: number, y: number) => boolean): Half => { const rgb = new Uint8Array(W * H * 3).fill(255); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (ink(x, y)) rgb.fill(0, 3 * (y * W + x), 3 * (y * W + x) + 3); return { w: W, h: H, rgb }; };
const disc = (cx: number, cy: number, r: number): HalfMask => { const x0 = cx - r, y0 = cy - r, w = 2 * r + 1, m = new Uint8Array(w * w); let count = 0; for (let y = 0; y < w; y += 1) for (let x = 0; x < w; x += 1) if (Math.hypot(x - r, y - r) <= r) { m[y * w + x] = 1; count += 1; } return { x0, y0, w, h: w, m, count }; };
// a solid head r=48 at (150,80), a neck down from it, an arm passing just under it, the whole picture wide
const head = (x: number, y: number) => Math.hypot(x - 150, y - 80) <= 48, neck = (x: number, y: number) => Math.abs(x - 150) <= 2 && y > 80 && y < 200, arm = (x: number, y: number) => Math.abs(y - 130) <= 2 && x > 20 && x < 280;

test("a solid head whose mask lies 6 px inside its edge: the rim is added, the neck and the arm are not", () => {
  const p = pic((x, y) => head(x, y) || neck(x, y) || arm(x, y)), r = rimOf(p, disc(150, 80, 42), [0, 0, 0], 4);
  const has = (x: number, y: number) => { const X = x - r.mask.x0, Y = y - r.mask.y0; return X >= 0 && Y >= 0 && X < r.mask.w && Y < r.mask.h && r.mask.m[Y * r.mask.w + X] === 1; };
  assert.ok(r.added > 1000, `rim added ${r.added}`);
  for (const [x, y] of [[150, 33], [150, 127], [103, 80], [197, 80], [117, 47]]) assert.ok(has(x, y), `rim at ${x},${y}`);
  assert.ok(!has(150, 150) && !has(60, 130) && !has(240, 130), "neck and arm stay out");
});
test("a thin arm line: nothing goes round it, nothing is added", () => {
  const line = (x: number, y: number) => Math.abs(y - 100) <= 2 && x > 50 && x < 250;
  const m: HalfMask = { x0: 60, y0: 98, w: 180, h: 5, m: new Uint8Array(900).fill(1), count: 900 };
  assert.equal(rimOf(pic(line), m, [0, 0, 0], 4).added, 0);
});
test("Meta kept the head's own rim apart as 'the thing next door': it goes round, so it is the head's - a hat on one side stays apart", () => {
  const p = pic((x, y) => head(x, y) || neck(x, y)), inner = disc(150, 80, 42);
  const rim = disc(150, 80, 48); for (let y = 0; y < rim.h; y += 1) for (let x = 0; x < rim.w; x += 1) if (Math.hypot(x - 48, y - 48) <= 42) rim.m[y * rim.w + x] = 0;
  assert.ok(rimOf(p, inner, [0, 0, 0], 4, rim).added > 1000, "the rim is the head's");
  const hatP = pic((x, y) => head(x, y) || (y >= 20 && y < 38 && Math.abs(x - 150) <= 30)), hat: HalfMask = { x0: 120, y0: 20, w: 61, h: 18, m: new Uint8Array(61 * 18).fill(1), count: 61 * 18 };
  const r = rimOf(hatP, disc(150, 80, 47), [0, 0, 0], 4, hat), X = 150 - r.mask.x0, Y = 30 - r.mask.y0;
  assert.ok(!(X >= 0 && Y >= 0 && X < r.mask.w && Y < r.mask.h && r.mask.m[Y * r.mask.w + X]), "the hat stays apart");
});
