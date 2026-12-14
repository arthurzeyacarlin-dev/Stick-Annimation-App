import { test } from "node:test";
import assert from "node:assert/strict";
import { seenAgain } from "./seenAgain.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

// a grey plate (20 x 12) on white that slides 2 px a picture; Meta held it on 0-4 and let go of it
const W = 120, H = 60, at = (i: number) => 10 + 2 * i;
function picture(i: number, o: { goneFrom?: number; cover?: number } = {}): Half {
  const rgb = new Uint8Array(W * H * 3).fill(255);
  if (o.goneFrom === undefined || i < o.goneFrom) for (let y = 20; y < 32; y += 1) for (let x = at(i); x < at(i) + 20; x += 1) { const q = 3 * (y * W + x); rgb[q] = 120 + ((x - at(i)) % 5) * 10; rgb[q + 1] = 120; rgb[q + 2] = 130; }
  if (o.cover === i) for (let y = 0; y < H; y += 1) for (let x = at(i); x < at(i) + 6; x += 1) { const q = 3 * (y * W + x); rgb[q] = rgb[q + 1] = rgb[q + 2] = 0; }
  return { w: W, h: H, rgb };
}
const plate = (i: number): HalfMask => ({ x0: at(i), y0: 20, w: 20, h: 12, m: new Uint8Array(240).fill(1), count: 240 });
const held = () => new Map([0, 1, 2, 3, 4].map((i) => [i, plate(i)]));

test("(Dec 8, his bulldozer blade) where Meta let go of a thing that is still there, its own pixels find it again - in its place", async () => {
  const st = held(), got = await seenAgain(st, 2, 15, async (i) => picture(i));
  assert.deepEqual([...got.keys()].sort((a, b) => a - b), [5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
  for (let i = 5; i < 15; i += 1) { assert.equal(st.get(i)!.x0, at(i)); assert.equal(st.get(i)!.count, 240); }
});

test("gone = gone: where its pixels are no longer there, nothing is added", async () => {
  const st = held(), got = await seenAgain(st, 2, 15, async (i) => picture(i, { goneFrom: 9 }));
  assert.deepEqual([...got.keys()].sort((a, b) => a - b), [5, 6, 7, 8]);
});

test("something in front of it: only the pixels that still look the same are it", async () => {
  const st = held(); await seenAgain(st, 2, 15, async (i) => picture(i, { cover: 7 }));
  const m = st.get(7)!; assert.equal(m.count, 240 - 6 * 12); assert.equal(m.x0, at(7) + 6);
  assert.equal(st.get(8)!.count, 240);
});

test("a picture Meta answered is never touched, and nothing starts from a lone answer", async () => {
  const st = new Map([[2, plate(2)]]); const lone = plate(9); st.set(9, lone);
  const got = await seenAgain(st, 2, 15, async (i) => picture(i));
  assert.equal(st.get(9), lone); assert.ok(!got.has(9));
  assert.ok(got.has(3) && got.has(1) && !got.has(10), "his own picture is held; the lone answer on 9 is not a start");
});

test("a still thing wholly hidden for a few pictures is found again when it shows; a moving one that vanishes is not looked for long", async () => {
  const still = (i: number, gone: boolean): Half => { const rgb = new Uint8Array(W * H * 3).fill(255); if (!gone) for (let y = 20; y < 32; y += 1) for (let x = 30; x < 50; x += 1) { const q = 3 * (y * W + x); rgb[q] = 120 + ((x - 30) % 5) * 10; rgb[q + 1] = 120; rgb[q + 2] = 130; } return { w: W, h: H, rgb }; };
  const box = (): HalfMask => ({ x0: 30, y0: 20, w: 20, h: 12, m: new Uint8Array(240).fill(1), count: 240 });
  const st = new Map([0, 1, 2].map((i) => [i, box()])); const got = await seenAgain(st, 1, 20, async (i) => still(i, i >= 6 && i <= 12));
  assert.deepEqual([...got.keys()].sort((a, b) => a - b), [3, 4, 5, 13, 14, 15, 16, 17, 18, 19]);
});
