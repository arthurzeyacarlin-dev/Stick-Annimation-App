// (Dec 10) a thin line whose answer suddenly more than doubles has something joined to it: not sure there
import { test } from "node:test";
import assert from "node:assert/strict";
import { lineGrew, loneIslands } from "./lineStays.ts";
import type { HalfMask } from "./pieceTrack.ts";

const mask = (count: number): HalfMask => ({ x0: 0, y0: 0, w: count, h: 1, m: new Uint8Array(count).fill(1), count }) as HalfMask;
const clip = (counts: number[]) => new Map(counts.map((c, i) => [i, mask(c)] as const));

test("the hammer in the hand: the pictures where the line is five times as much are not sure, before and after it is taken as ever", () => {
  const counts = [300, 310, 320, 300, 1500, 1400, 1600, 330, 310];
  assert.deepEqual(lineGrew(clip(counts), 0, 300), [4, 5, 6]);
});
test("a line that grows slowly (the camera comes closer) is taken on every picture", () => {
  const counts = Array.from({ length: 18 }, (_, i) => Math.round(300 * 1.08 ** i));   // (300 ... 1110)
  assert.deepEqual(lineGrew(clip(counts), 0, 300), []);
});
test("a line partly hidden for a while and back at its size is taken on every picture", () => {
  const counts = [300, 300, 80, 60, 70, 90, 60, 300, 310];
  assert.deepEqual(lineGrew(clip(counts), 0, 300), []);
});
test("both ways from his picture, and switched off it finds nothing", () => {
  const counts = [1500, 320, 300, 310, 1500];
  assert.deepEqual(lineGrew(clip(counts), 2, 300), [0, 4]);
  process.env.MF_LINE_STAYS = "0"; assert.deepEqual(lineGrew(clip(counts), 2, 300), []); delete process.env.MF_LINE_STAYS;
});

test("one or two pictures left standing alone between pictures without an answer are not sure; longer runs, his own picture and the clip's ends stay", () => {
  const on = new Set([0, 1, 2, 3, 10, 20, 21, 30, 31, 32, 40, 42, 58, 59]);
  assert.deepEqual(loneIslands((i) => on.has(i), 60, 0), [10, 20, 21]);
  assert.deepEqual(loneIslands((i) => on.has(i), 60, 10), [20, 21]);
});
