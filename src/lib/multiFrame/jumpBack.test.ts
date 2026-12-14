// (Dec 10) Meta's answer that jumps onto another thing for a few pictures and comes back is not edited there
import { test } from "node:test";
import assert from "node:assert/strict";
import { jumpsAway } from "./jumpBack.ts";
import type { HalfMask } from "./pieceTrack.ts";

const box = (x0: number, y0: number, w: number, h: number): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h }) as HalfMask;
const head = (i: number) => box(100 + i, 50, 20, 20), hand = () => box(300, 200, 8, 8);

test("the head, then the hand for three pictures, then the head again: the three are not sure", () => {
  const m = new Map<number, HalfMask>(); for (let i = 0; i < 12; i += 1) m.set(i, i >= 5 && i <= 7 ? hand() : head(i));
  assert.deepEqual(jumpsAway(m, 0), [5, 6, 7]);
});
test("a fist that punches far out and back keeps its size and Meta's score: every picture is taken", () => {
  const m = new Map<number, HalfMask>(), s = new Map<number, number>(); for (let i = 0; i < 12; i += 1) { m.set(i, i >= 5 && i <= 7 ? box(300, 50, 20, 20) : box(100, 50, 20, 20)); s.set(i, 6); }
  assert.deepEqual(jumpsAway(m, 0, s), []);
});
test("the same size but Meta itself is not sure there (its score far under the pictures round it): not sure", () => {
  const m = new Map<number, HalfMask>(), s = new Map<number, number>(); for (let i = 0; i < 12; i += 1) { const away = i === 6; m.set(i, away ? box(300, 200, 20, 20) : box(100, 50, 20, 20)); s.set(i, away ? 0.3 : 6); }
  assert.deepEqual(jumpsAway(m, 0, s), [6]);
});
test("a thing that moves away and stays there, a thing that moves a little, his own picture, and switched off: nothing", () => {
  const stays = new Map<number, HalfMask>(); for (let i = 0; i < 14; i += 1) stays.set(i, i >= 5 ? hand() : head(i));
  assert.deepEqual(jumpsAway(stays, 0), []);
  const near = new Map<number, HalfMask>(); for (let i = 0; i < 12; i += 1) near.set(i, i === 6 ? box(130, 60, 6, 6) : head(i));
  assert.deepEqual(jumpsAway(near, 0), []);
  const m = new Map<number, HalfMask>(); for (let i = 0; i < 12; i += 1) m.set(i, i >= 5 && i <= 7 ? hand() : head(i));
  assert.deepEqual(jumpsAway(m, 6), []);
  process.env.MF_JUMP = "0"; assert.deepEqual(jumpsAway(m, 0), []); delete process.env.MF_JUMP;
});
