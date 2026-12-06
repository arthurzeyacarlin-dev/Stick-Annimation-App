// (Dec 6 night, Arthur's punching bag with the black glove touching it: his part was laid on every picture by the thing's SHAPE, and on
// 44 and 46 only the top half of the bag turned red.) When the card follows his part and the rest of the joined thing as two things of
// Meta's ("mine"), his part on every picture is Meta's own answer - never a shape cut.
import { test } from "node:test";
import assert from "node:assert/strict";
import { partFromMeta } from "./thingTrack.ts";
import type { HalfMask } from "./pieceTrack.ts";

const box = (x0: number, y0: number, w: number, h: number): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h });

test("his part on each picture is Meta's own answer, where Meta found the thing", () => {
  const whole = new Map<number, HalfMask>([[0, box(0, 0, 40, 40)], [1, box(2, 0, 40, 40)], [2, box(4, 0, 40, 40)]]);
  const mine = new Map<number, HalfMask>([[1, box(2, 0, 20, 40)], [2, box(4, 0, 20, 40)]]);
  const out = partFromMeta(whole, mine, 0, box(0, 0, 20, 40));
  assert.equal(out.get(0)!.count, 800);
  assert.deepEqual([out.get(1)!.x0, out.get(1)!.count], [2, 800]);
  assert.deepEqual([out.get(2)!.x0, out.get(2)!.count], [4, 800]);
});

test("where Meta's pair has no answer for his part, what the shape cut made stands (exam 34f6475b: the pair lost it after picture 1)", () => {
  const whole = new Map<number, HalfMask>([[0, box(0, 0, 40, 40)], [1, box(0, 0, 40, 40)], [2, box(0, 0, 40, 40)]]);
  const cut = new Map<number, HalfMask>([[1, box(0, 0, 18, 40)], [2, box(0, 0, 18, 40)]]);
  const out = partFromMeta(whole, new Map([[2, box(30, 50, 10, 10)]]), 0, box(0, 0, 20, 40), cut);
  assert.equal(out.get(1)!.count, 720);   // (no answer: the cut)
  assert.equal(out.get(2)!.count, 720);   // (an answer outside the thing: the cut)
  assert.equal(out.has(0), true);
});

test("a picture where Meta did not find the thing gets nothing, even if a part answer is there", () => {
  const whole = new Map<number, HalfMask>([[0, box(0, 0, 40, 40)]]);
  const out = partFromMeta(whole, new Map([[5, box(0, 0, 20, 40)]]), 0, box(0, 0, 20, 40));
  assert.deepEqual([...out.keys()], [0]);
});

test("loose specks of his part are dropped, on his own picture too", () => {
  const w = 30, h = 20, m = new Uint8Array(w * h); for (let y = 2; y < 18; y += 1) for (let x = 2; x < 18; x += 1) m[y * w + x] = 1; m[5 * w + 27] = 1; m[6 * w + 27] = 1;
  const specky: HalfMask = { x0: 0, y0: 0, w, h, m, count: 258 };
  const out = partFromMeta(new Map([[0, box(0, 0, 30, 20)], [1, box(0, 0, 30, 20)]]), new Map([[1, specky]]), 0, specky);
  assert.equal(out.get(0)!.count, 256);
  assert.equal(out.get(1)!.count, 256);
});

// (same night, his black hammer head joined to its handle: Meta's thing grew to head + handle; the pair beside it held the head alone)
import { narrowByPair } from "./thingTrack.ts";
test("the pair narrows the thing only where it lies inside it and is smaller", () => {
  const found = new Map<number, HalfMask>([[0, box(0, 0, 20, 20)], [1, box(0, 0, 40, 20)], [2, box(0, 0, 20, 20)], [3, box(0, 0, 20, 20)]]);
  const pair = new Map<number, HalfMask>([[1, box(0, 0, 20, 20)], [2, box(30, 0, 10, 20)], [3, box(0, 0, 30, 20)]]);
  const out = narrowByPair(found, pair, 0);
  assert.equal(out.get(1)!.count, 400);   // (grown to head + handle: narrowed to the head)
  assert.equal(out.get(2)!.count, 400);   // (the pair went somewhere else: the thing stands)
  assert.equal(out.get(3)!.count, 400);   // (the pair is bigger: the thing stands)
  assert.equal(out.get(0)!.count, 400);   // (his own picture: never touched)
});
test("the pair never adds a pixel outside the thing", () => {
  const out = narrowByPair(new Map([[1, box(0, 0, 40, 20)]]), new Map([[1, box(0, 0, 22, 20)]]), 0);
  const m = out.get(1)!; assert.ok(m.x0 >= 0 && m.x0 + m.w <= 40 && m.count <= 440);
});
test("Meta's part is kept whole, not trimmed to the thing (trimming left a black rim on the bag's edge)", () => {
  const whole = new Map<number, HalfMask>([[0, box(1, 0, 40, 40)], [1, box(1, 0, 40, 40)]]);
  const out = partFromMeta(whole, new Map([[1, box(0, 0, 21, 40)]]), 0, box(1, 0, 20, 40));
  assert.equal(out.get(1)!.count, 21 * 40);   // (one column outside the thing kept)
});
test("a part answer under a quarter of his part is a lost pair: the cut stands (his trampoline leg: 37 px of 369); a turned-away part is kept", () => {
  const whole = new Map<number, HalfMask>([[0, box(0, 0, 40, 40)], [1, box(0, 0, 40, 40)], [2, box(0, 0, 40, 40)]]);
  const cut = new Map<number, HalfMask>([[1, box(0, 0, 20, 40)], [2, box(0, 0, 20, 40)]]);
  const out = partFromMeta(whole, new Map([[1, box(0, 0, 4, 10)], [2, box(0, 0, 10, 24)]]), 0, box(0, 0, 20, 30), cut);
  assert.equal(out.get(1)!.count, 800);   // (40 of 600: lost)
  assert.equal(out.get(2)!.count, 240);   // (240 of 600: turned away, Meta's answer)
});
test("where the pair's answer does not overlap the old one at all (his hammer: the pair swapped to the head), the old one stands", () => {
  const whole = new Map<number, HalfMask>([[0, box(0, 0, 40, 40)], [1, box(0, 0, 40, 40)]]);
  const cut = new Map<number, HalfMask>([[1, box(0, 0, 20, 40)]]);
  const out = partFromMeta(whole, new Map([[1, box(20, 0, 20, 40)]]), 0, box(0, 0, 20, 40), cut);
  assert.equal(out.get(1)!.x0, 0);
});
test("a pair answer grown into the rest of the thing (his hammer handle: the whole hammer) is not used; the old one stands", () => {
  const whole = new Map<number, HalfMask>([[0, box(0, 0, 40, 40)], [1, box(0, 0, 40, 40)]]);
  const cut = new Map<number, HalfMask>([[1, box(0, 0, 20, 40)]]);
  const out = partFromMeta(whole, new Map([[1, box(0, 0, 40, 40)]]), 0, box(0, 0, 20, 40), cut);
  assert.equal(out.get(1)!.count, 800);
});
