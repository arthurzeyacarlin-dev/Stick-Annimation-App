// (Dec 7 10:20, Arthur's kneeling man: the shoes rubbed out and the shins came out in dashes; black crumbs of the shoes stayed.)
// Taking off a thick thing on a thin line: the line going on is never touched, crumbs of the thing that Meta's outline left out go too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { putThing } from "./putThing.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 80, H = 60;
const blank = () => { const d = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i += 1) { d[4 * i] = 255; d[4 * i + 1] = 255; d[4 * i + 2] = 255; d[4 * i + 3] = 0; } return { width: W, height: H, data: d }; };
const ink = (p: ReturnType<typeof blank>, x: number, y: number) => { const i = 4 * (y * W + x); p.data[i] = 0; p.data[i + 1] = 0; p.data[i + 2] = 0; p.data[i + 3] = 255; };
const isInk = (p: ReturnType<typeof blank>, x: number, y: number) => p.data[4 * (y * W + x) + 3] > 128;
const maskOf = (x0: number, y0: number, x1: number, y1: number): HalfMask => { const hx0 = x0 >> 1, hy0 = y0 >> 1, w = (x1 >> 1) - hx0 + 1, h = (y1 >> 1) - hy0 + 1, m = new Uint8Array(w * h).fill(1); return { x0: hx0, y0: hy0, w, h, m, count: w * h }; };

test("a shoe on a leg taken off: the shoe goes, the leg going on from it stays whole (no rim eaten along it)", () => {
  const p = blank();
  for (let y = 30; y < 44; y += 1) for (let x = 30; x < 50; x += 1) ink(p, x, y);   // (the shoe)
  for (let x = 4; x < 30; x += 1) for (let y = 35; y < 38; y += 1) ink(p, x, y);   // (the leg, 3 px thick, running into it)
  putThing(p, maskOf(30, 30, 49, 43), null, false, null);
  for (let y = 30; y < 44; y += 1) for (let x = 30; x < 50; x += 1) assert.ok(!isInk(p, x, y), `shoe ${x},${y} left`);
  // (Dec 7 16:42, the fill rule: the edit reaches 2 px into the blue line - the leg loses those 2 px where it meets the shoe, never more)
  for (let x = 4; x < 28; x += 1) for (let y = 35; y < 38; y += 1) assert.ok(isInk(p, x, y), `leg ${x},${y} rubbed out`);
});


// (Dec 7, Arthur on his erased smoke: "you can still see the outline of it ... I don't like it")
