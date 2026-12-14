// (Dec 7, seen = edited) his part by colour / by lines is cut into the mask itself, so the outline shows exactly what changes.
import test from "node:test";
import assert from "node:assert/strict";
import { colourPart, linePart, onOtherInk, piecesTouched } from "./thingTrack.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 40, H = 30;
const half = (f: (x: number, y: number) => [number, number, number]): Half => { const rgb = new Uint8Array(W * H * 3); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) rgb.set(f(x, y), 3 * (y * W + x)); return { w: W, h: H, rgb }; };
const box = (x0: number, y0: number, w: number, h: number): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h });
const at = (m: HalfMask, X: number, Y: number) => m.m[(Y - m.y0) * m.w + (X - m.x0)] === 1;

test("a tree with red apples: only the apples' half pixels are the part, the green and a small shade inside an apple too", () => {
  const h = half((x, y) => { if (x < 5 || x >= 35 || y < 5 || y >= 25) return [255, 255, 255]; const apple = (x >= 10 && x < 16 && y >= 10 && y < 16) || (x >= 25 && x < 30 && y >= 8 && y < 12); if (x === 12 && y === 12) return [120, 20, 20]; return apple ? [220, 30, 30] : [40, 160, 40]; });
  const p = colourPart(h, box(5, 5, 30, 20), [216, 24, 24]);
  assert.equal(p.count, 36 + 20);
  assert.ok(at(p, 12, 12), "the small shade inside the apple is part of it");
  assert.ok(!at(p, 20, 20), "the green is not");
});

test("a part with none of its colours on a picture is empty (not there)", () => {
  const h = half(() => [40, 160, 40]);
  assert.equal(colourPart(h, box(5, 5, 10, 10), [216, 24, 24]).count, 0);
});

test("a tank box's dark lines: only the line ink is the part, the soft line edge too, the face is not", () => {
  const h = half((x, y) => (x === 20 ? [10, 10, 10] : x === 21 ? [120, 130, 90] : [190, 200, 150]));
  const p = linePart(h, box(5, 5, 30, 20), { dark: 30, light: 540 });
  for (let y = 5; y < 25; y += 1) { assert.ok(at(p, 20, y)); assert.ok(at(p, 21, y)); assert.ok(!at(p, 25, y)); }
  assert.equal(p.count, 48, "the line, and where it runs on up to 2 half pixels past the outline (its border line)");
});

test("his colour mixed with a dark line, next to his part, is his part (no ring of the old colour); the line itself and other colours are not", () => {
  const h = half((x) => (x < 20 ? [100, 160, 70] : x === 20 ? [50, 80, 35] : x === 21 ? [0, 0, 0] : [200, 0, 40]));
  const p = colourPart(h, box(5, 5, 30, 20), [100, 160, 70]);
  for (let y = 5; y < 25; y += 1) { assert.ok(at(p, 19, y)); assert.ok(at(p, 20, y), "the mixed edge"); assert.ok(!at(p, 21, y), "the black line"); assert.ok(!at(p, 25, y), "the red apple"); }
});

test("a speck of his colour that Meta's outline left out, closed all round by the thing, is his part; his colour outside the thing is not", () => {
  const h = half((x) => (x >= 30 ? [100, 160, 70] : [100, 160, 70]));
  const m = box(5, 5, 20, 20); m.m[10 * 20 + 10] = 0; m.count -= 1;   // (a hole in Meta's outline at 15,15)
  const p = colourPart(h, m, [100, 160, 70]);
  assert.ok(at(p, 15, 15), "the speck is filled");
  assert.equal(p.w, 20, "nothing outside the thing's box");
  assert.equal(p.count, 400);
});

test("his part on his picture: a piece of Meta's part that his paint does not touch (a hat Meta lumped in) is dropped; a piece he touched stays whole", () => {
  const part = box(0, 0, 30, 20); for (let y = 0; y < 20; y += 1) part.m[y * 30 + 15] = 0; part.count -= 20;   // (two pieces: x 0-14 and x 16-29)
  const paint = box(2, 2, 3, 3);   // (he painted a little of the left piece only)
  const p = piecesTouched(part, paint);
  assert.equal(p.count, 15 * 20, "the whole left piece, not only where he painted");
  assert.ok(at(p, 14, 19) && !at(p, 16, 0), "the right piece is gone");
  assert.equal(piecesTouched(part, box(50, 50, 2, 2)).count, part.count, "his paint touches nothing: the part as it is");
});

test("(Dec 7, his kneeling man + his red axe) a thin bit lying along other ink (a sliver down a shin) is not the thing; a thin handle joined to it with paper round it is", () => {
  const h = half((x, y) => (y === 20 && x >= 5 && x < 36 ? [0, 0, 0] : [255, 255, 255]));   // (a black leg line)
  const m = box(0, 5, 32, 16); m.m.fill(0); m.count = 0; const on = (x: number, y: number) => { m.m[(y - 5) * 32 + x] = 1; m.count += 1; };
  for (let y = 5; y < 15; y += 1) for (let x = 0; x < 10; x += 1) on(x, y);   // (the thing)
  for (let x = 10; x < 31; x += 1) on(x, 19);   // (a sliver along the leg line)
  for (let x = 10; x < 31; x += 1) on(x, 10);   // (its handle, paper all round)
  const t = box(0, 5, 10, 10);   // (what trimThin kept: the thing's body)
  const k = onOtherInk(m, t, h);
  assert.ok(at(k, 20, 10), "the handle stays");
  assert.ok(!at(k, 20, 19), "the sliver along the leg goes");
  assert.equal(k.count, 100 + 21);
});
