import { test } from "node:test"; import assert from "node:assert/strict"; import { sameSpot } from "./sameSpot.ts"; import type { HalfMask } from "./pieceTrack.ts";
const at = (x: number, y = 10, w = 20, h = 6): HalfMask => ({ x0: x, y0: y, w, h, m: new Uint8Array(w * h).fill(1), count: w * h });
const M = (o: Record<number, HalfMask>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
test("two feet land on one spot and stay there: from there on the one that is seen stays", () => {
  assert.deepEqual(sameSpot(M({ 0: at(0), 1: at(20), 2: at(30), 3: at(31), 4: at(31) }), M({ 0: at(60), 1: at(45), 2: at(31) }), 0, 5), [2, 3, 4]); });
test("the look-alike comes out again: his thing goes again", () => {
  assert.deepEqual(sameSpot(M({ 0: at(0), 1: at(30), 2: at(30), 3: at(30) }), M({ 0: at(60), 1: at(31), 3: at(60) }), 0, 4), [1, 2]); });
test("his thing leaves the spot: it goes again", () => {
  assert.deepEqual(sameSpot(M({ 0: at(0), 1: at(30), 2: at(32), 3: at(70) }), M({ 0: at(60), 1: at(31) }), 0, 4), [1, 2]); });
test("the look-alike leaves the picture without ever standing on his thing: nothing", () => {
  assert.deepEqual(sameSpot(M({ 0: at(0), 1: at(5), 2: at(9) }), M({ 0: at(60), 1: at(22) }), 0, 3), []); });
test("no look-alike, and his own picture: never", () => {
  assert.deepEqual(sameSpot(M({ 0: at(0), 1: at(5) }), new Map(), 0, 2), []); assert.deepEqual(sameSpot(M({ 0: at(0) }), M({ 0: at(0) }), 0, 1), []); });
