// (Dec 9 night) putThing: what a part that is LINES of one plain DARK ink is made of is decided ONCE, on his own picture (HalfMask.ink) -
// never read again from the pixels that happen to lie in the squares on another picture (his red leg, picture 184: both legs stayed black)
import { test } from "node:test";
import assert from "node:assert/strict";
import type { HalfMask } from "./pieceTrack.ts";

// two upright black lines 4 wide lying side by side with a hair of light paper-grey between them (solid x 20..23 and 27..30, the hair x 24..26),
// a soft edge pixel outside each. Over a fifth of what is drawn here is "not dark": read on this picture alone it looks like a thing with a
// light fill and dark lines.
const w = 80, h = 100, INK = [12, 12, 14, 255], SOFT = [60, 63, 69, 136], HAIR = [205, 205, 208, 255], BLUE = [30, 110, 255, 255];
const mk = (blue = false) => { const d = new Uint8Array(w * h * 4); for (let y = 10; y < 90; y += 1) { for (let x = 20; x <= 23; x += 1) d.set(INK, 4 * (y * w + x)); for (let x = 27; x <= 30; x += 1) d.set(INK, 4 * (y * w + x));
  for (const x of [19, 31]) d.set(SOFT, 4 * (y * w + x)); for (const x of [24, 25, 26]) d.set(HAIR, 4 * (y * w + x)); }
  // (something plainly of another colour lying across the lines' place: a blue bar)
  if (blue) for (let y = 40; y < 52; y += 1) for (let x = 14; x <= 36; x += 1) d.set(BLUE, 4 * (y * w + x));
  return { width: w, height: h, data: d }; };
// Meta's answer holds both lines there (half pixels 9..16 = picture x 18..33) - they lie together
const both = (ink: readonly [number, number, number] | null): HalfMask => ({ x0: 9, y0: 5, w: 8, h: 40, m: new Uint8Array(8 * 40).fill(1), count: 320, isPart: true, ...(ink ? { ink } : {}) }) as HalfMask;
const px = (p: { data: Uint8Array }, x: number, y: number) => Array.from(p.data.slice(4 * (y * w + x), 4 * (y * w + x) + 4));
const reddish = (c: number[]) => c[0] > 150 && c[1] < 90 && c[2] < 90;

test("a part that is lines of one dark ink: two of its lines side by side with a hair of paper between them both get his colour", async () => {
  const { putThing } = await import("./putThing.ts");
  const a = mk(); putThing(a, both([12, 12, 14]), [230, 0, 0], false, null);
  for (const y of [20, 50, 80]) for (const x of [20, 21, 22, 23, 27, 28, 29, 30]) assert.ok(reddish(px(a, x, y)), `the line is red at ${x},${y}: ${px(a, x, y)}`);
  // (read on this picture alone - MF_INK_ONCE=off - the hair turned red and the lines stayed black: the one black picture, the flash)
  process.env.MF_INK_ONCE = "off"; try { const b = mk(); putThing(b, both([12, 12, 14]), [230, 0, 0], false, null); assert.deepEqual(px(b, 21, 50), INK, "MF_INK_ONCE=off: the line stays black, as before"); assert.notDeepEqual(px(b, 25, 50), HAIR, "MF_INK_ONCE=off: the hair is coloured, as before"); } finally { delete process.env.MF_INK_ONCE; }
});

test("what is plainly another colour inside the lines' place stays as drawn", async () => {
  const { putThing } = await import("./putThing.ts");
  const a = mk(true); putThing(a, both([12, 12, 14]), [230, 0, 0], false, null);
  for (const x of [15, 20, 25, 30, 35]) assert.deepEqual(px(a, x, 46), BLUE, `the blue bar is untouched at ${x},46`);
  for (const x of [20, 23, 27, 30]) { assert.ok(reddish(px(a, x, 20)), `the line is red above the bar at ${x}`); assert.ok(reddish(px(a, x, 80)), `the line is red below the bar at ${x}`); }
});

test("a take-off of such a part: both lines go on that picture too, the blue bar stays", async () => {
  const { putThing } = await import("./putThing.ts");
  const a = mk(true); putThing(a, both([12, 12, 14]), null, false, null);
  for (const x of [20, 23, 27, 30]) { assert.equal(px(a, x, 20)[3], 0, `the line is gone at ${x},20`); assert.equal(px(a, x, 80)[3], 0, `the line is gone at ${x},80`); }
  for (const x of [15, 25, 35]) assert.deepEqual(px(a, x, 46), BLUE, "the blue bar stays");
});

test("no plain ink known (not a line part), or a grey one: read on each picture, exactly as before", async () => {
  const { putThing } = await import("./putThing.ts");
  const off = mk(); process.env.MF_INK_ONCE = "off"; try { putThing(off, both(null), [230, 0, 0], false, null); } finally { delete process.env.MF_INK_ONCE; }
  const a = mk(); putThing(a, both(null), [230, 0, 0], false, null); assert.deepEqual(Array.from(a.data), Array.from(off.data), "no ink: the same picture with the rule on or off");
  const offG = mk(); process.env.MF_INK_ONCE = "off"; try { putThing(offG, both([128, 128, 130]), [230, 0, 0], false, null); } finally { delete process.env.MF_INK_ONCE; }
  const g = mk(); putThing(g, both([128, 128, 130]), [230, 0, 0], false, null); assert.deepEqual(Array.from(g.data), Array.from(offG.data), "a grey ink: the same picture with the rule on or off");
});
