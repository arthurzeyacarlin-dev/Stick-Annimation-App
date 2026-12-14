// (Dec 9 night) a piece of the thing that Meta's answer lost for a few pictures is put back only where the picture itself still shows it
import { test } from "node:test";
import assert from "node:assert/strict";
import { steadyMasks } from "./steadyMasks.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 80, H = 40;
/** a picture: white paper, an olive bar from x=10 to x1 (y 18..23) */
const picture = (x1: number): Half => { const rgb = new Uint8Array(W * H * 3).fill(255); for (let y = 18; y <= 23; y += 1) for (let x = 10; x <= x1; x += 1) { const k = 3 * (y * W + x); rgb[k] = 90; rgb[k + 1] = 100; rgb[k + 2] = 60; } return { w: W, h: H, rgb }; };
/** Meta's answer: the bar from x=10 to x1 */
const answer = (x1: number): HalfMask => { const w = x1 - 9, m = new Uint8Array(w * 6).fill(1); return { x0: 10, y0: 18, w, h: 6, m, count: w * 6 } as HalfMask; };

test("a piece lost for three pictures, still drawn on them, is put back", async () => {
  const st = new Map<number, HalfMask>(); for (let i = 0; i < 20; i += 1) st.set(i, answer(i < 3 ? 44 : 59));
  const r = await steadyMasks(st, 10, async () => picture(59));
  assert.deepEqual(r.changed, [0, 1, 2]);
  for (const i of r.changed) assert.equal(r.st.get(i)!.count, 300);
  assert.equal(r.st.get(5), st.get(5));   // (a whole answer is not touched)
});

test("a piece that the picture does not show (it really is shorter there) is not put back", async () => {
  const st = new Map<number, HalfMask>(); for (let i = 0; i < 20; i += 1) st.set(i, answer(i < 3 ? 44 : 59));
  const r = await steadyMasks(st, 10, async (i) => picture(i < 3 ? 44 : 59));
  assert.deepEqual(r.changed, []);
});

test("his own picture is never changed", async () => {
  const st = new Map<number, HalfMask>(); for (let i = 0; i < 20; i += 1) st.set(i, answer(i === 1 ? 44 : 59));
  const r = await steadyMasks(st, 1, async () => picture(59));
  assert.deepEqual(r.changed, []);
});
