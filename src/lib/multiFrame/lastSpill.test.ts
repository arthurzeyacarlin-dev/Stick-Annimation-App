import assert from "node:assert/strict";
import test from "node:test";
import { cutLastSpill } from "./lastSpill.ts";
import { seenAgain } from "./seenAgain.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 120, H = 120, PINK = [255, 0, 136];
type Box = [number, number, number, number];
const pic = (...boxes: Box[]): Half => { const rgb = new Uint8Array(W * H * 3).fill(255); for (const [x0, y0, w, h] of boxes) for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) rgb.set(PINK, 3 * (y * W + x)); return { w: W, h: H, rgb } as Half; };
const mask = ([x0, y0, w, h]: Box): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h });
const LEG: Box = [50, 40, 6, 70];
// the arm (pictures 0-5) sinks into the leg; on 6 and 7 the answer runs down the leg; from 8 on: gone
const arm = (i: number): Box => [56, 30, 20 - 3 * i, 6];
const clip = (n: number) => Array.from({ length: n }, (_, i) => (i < 6 ? pic(LEG, arm(i)) : pic(LEG)));

test("the answer that ran down the leg just before the arm was gone is cut; the leg is never the arm", async () => {
  const p = clip(20), st = new Map<number, HalfMask>(); for (let i = 0; i < 6; i += 1) st.set(i, mask(arm(i))); for (const i of [6, 7]) st.set(i, mask([50, 40, 6, 60]));
  assert.deepEqual(await cutLastSpill(st, 0, 20, async (i) => p[i]), [6, 7]);
  for (const i of [6, 7]) assert.ok((st.get(i)?.count ?? 0) < 30, `${i}: ${st.get(i)?.count}`);
  await seenAgain(st, 0, 20, async (i) => p[i]);
  for (let i = 8; i < 20; i += 1) assert.equal(st.has(i), false, `the leg on ${i}`);
});

test("a thing that really grows before it leaves is not cut", async () => {
  const size = [10, 10, 10, 10, 30, 40], p = Array.from({ length: 10 }, (_, i) => (i < 6 ? pic([10, 10, size[i], size[i]]) : pic()));
  const st = new Map<number, HalfMask>(size.map((s, i) => [i, mask([10, 10, s, s])]));
  assert.deepEqual(await cutLastSpill(st, 0, 10, async (i) => p[i]), []); assert.equal(st.get(5)!.count, 1600);
});

test("his own picture and a steady thing that goes are left alone", async () => {
  const p = Array.from({ length: 10 }, (_, i) => (i < 6 ? pic(LEG, arm(0)) : pic(LEG))), st = new Map<number, HalfMask>(); for (let i = 0; i < 6; i += 1) st.set(i, mask(arm(0)));
  assert.deepEqual(await cutLastSpill(st, 2, 10, async (i) => p[i]), []);
});
