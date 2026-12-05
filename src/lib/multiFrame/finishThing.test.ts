// (Dec 5) the thin end of a thing that Meta's coarse mask cut off is added back; the ground line it stands on, never.
import { test } from "node:test";
import assert from "node:assert/strict";
import { finishThing, inkUnder, thingColour } from "./finishThing.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 300, H = 200;
const pic = (ink: (x: number, y: number) => boolean): Half => { const rgb = new Uint8Array(W * H * 3).fill(255); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (ink(x, y)) rgb.fill(0, 3 * (y * W + x), 3 * (y * W + x) + 3); return { w: W, h: H, rgb }; };
const box = (x0: number, y0: number, w: number, h: number): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h });
// a body (a thick vertical bar) with a thin arm going up-left from its top; a ground line under it, the whole picture wide
const body = (x: number, y: number) => x >= 140 && x < 150 && y >= 60 && y < 170;
const arm = (x: number, y: number) => x >= 110 && x < 140 && Math.abs(y - (60 - (140 - x))) <= 1;
const ground = (x: number, y: number) => y >= 170 && y < 173;

test("the arm tip Meta cut off is added back, the ground line is not", () => {
  const p = pic((x, y) => body(x, y) || arm(x, y) || ground(x, y));
  const cut = box(122, 28, 30, 145);   // (Meta's answer: the body and most of the arm, its tip x < 122 left out; reaches down to the ground)
  const c = thingColour(p, cut)!; assert.deepEqual(c, [0, 0, 0]);
  const before = inkUnder(p, cut, c);
  const r = finishThing(p, cut, c, 400, 4);
  assert.ok(r.added >= 15, `the tip is added (${r.added})`);
  for (let x = 110; x < 122; x += 1) { const y = 60 - (140 - x); const X = x - r.mask.x0, Y = y - r.mask.y0; assert.ok(r.mask.m[Y * r.mask.w + X], `tip pixel ${x},${y} in the mask`); }
  // (the ground line runs on out of the area round the thing: it stays out)
  const g = (x: number) => { const X = x - r.mask.x0, Y = 171 - r.mask.y0; return X >= 0 && X < r.mask.w && Y >= 0 && Y < r.mask.h && r.mask.m[Y * r.mask.w + X] === 1; };
  assert.equal(g(100), false); assert.equal(g(200), false);
  assert.ok(inkUnder(p, r.mask, c) > before);
});

test("no budget left (the thing is already as big as before): nothing is added", () => {
  const p = pic((x, y) => body(x, y) || arm(x, y));
  const r = finishThing(p, box(122, 28, 30, 145), [0, 0, 0], 0, 4);
  assert.equal(r.added, 0);
});
