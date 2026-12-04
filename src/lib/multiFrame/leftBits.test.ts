import { test } from "node:test";
import assert from "node:assert/strict";
import { closeSpecks, leftBits } from "./pieceTrack.ts";

// a white page 200 x 120 with black drawn by `ink`
const page = (ink: (x: number, y: number) => boolean) => {
  const W = 200, H = 120, data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (ink(x, y)) { const i = 4 * (y * W + x); data[i] = data[i + 1] = data[i + 2] = 0; }
  return { width: W, height: H, data };
};
const box = (x0: number, y0: number, w: number, h: number) => { const mask = new Uint8Array(w * h).fill(1); return { x0, y0, w, h, mask, count: w * h, box: [x0, y0, w, h] as [number, number, number, number] }; };
const has = (g: ReturnType<typeof leftBits>, X: number, Y: number) => { const x = X - g.x0, y = Y - g.y0; return x >= 0 && y >= 0 && x < g.w && y < g.h && g.mask[y * g.w + x] === 1; };

test("(Dec 4, Arthur's rubbed-out text) a thin bit of it just outside the mask, and the dot of an i, go with it", () => {
  // the thing: a black block 60..100 x 40..70 the mask holds; a 2-pixel sliver of it at its right edge the mask missed; a dot 18 px off
  const pic = page((x, y) => (x >= 60 && x < 103 && y >= 40 && y < 70) || (x >= 80 && x < 84 && y >= 18 && y < 22));
  const g = leftBits(pic, box(60, 40, 41, 30));
  assert.ok(has(g, 101, 50) && has(g, 102, 60), "the sliver goes");
  assert.ok(has(g, 82, 20), "the dot goes");
});

test("(Dec 4) a stick figure's black line that runs past it and goes on further is not a speck: it stays", () => {
  // the thing (black block) and a long black line 4 px to its right, from the top of the page to the bottom
  const pic = page((x, y) => (x >= 60 && x < 100 && y >= 40 && y < 70) || (x >= 104 && x < 106));
  const g = leftBits(pic, box(60, 40, 40, 30));
  for (let y = 0; y < 120; y += 7) assert.ok(!has(g, 104, y), `the line stays at y=${y}`);
});

test("(Dec 4) after it went: a speck still in its colour is closed; the figure's line beside it is left alone", () => {
  const pic = page((x, y) => (x >= 60 && x < 100 && y >= 40 && y < 70) || (x >= 104 && x < 106));
  const g = leftBits(pic, box(60, 40, 40, 30));
  // it went (white), but a 3 x 3 speck of it stayed in the middle
  for (let y = 40; y < 70; y += 1) for (let x = 60; x < 100; x += 1) { const i = 4 * (y * 200 + x), k = x >= 79 && x < 82 && y >= 54 && y < 57 ? 0 : 255; pic.data[i] = pic.data[i + 1] = pic.data[i + 2] = k; }
  closeSpecks(pic, g);
  assert.equal(pic.data[4 * (55 * 200 + 80)], 255, "the speck is closed");
  assert.equal(pic.data[4 * (55 * 200 + 104)], 0, "the line is still there");
});

import { snapToLines } from "./pieceTrack.ts";
test("(Dec 4, Arthur's robot neck) a coarse mask that spills past the thing's black outline is snapped back to the line", () => {
  // a grey box 40..100 x 30..80 with a black outline (2 px), and a grey neck above it 60..80 x 10..30; the mask spills 3 px into the neck
  const pic = page((x, y) => false);
  for (let y = 0; y < 120; y += 1) for (let x = 0; x < 200; x += 1) { const i = 4 * (y * 200 + x);
    const inBox = x >= 40 && x < 100 && y >= 30 && y < 80, edge = inBox && (x < 42 || x >= 98 || y < 32 || y >= 78), neck = x >= 60 && x < 80 && y >= 10 && y < 30;
    const v = edge ? 0 : inBox || neck ? 150 : 255; pic.data[i] = pic.data[i + 1] = pic.data[i + 2] = v; }
  const w = 60, h = 53, mask = new Uint8Array(w * h).fill(1);   // x 40..99, y 27..79: 3 rows of neck inside the mask
  const f = snapToLines(pic, { x0: 40, y0: 27, w, h, mask, count: w * h });
  const at = (X: number, Y: number) => f.mask[(Y - 27) * w + (X - 40)];
  assert.equal(at(70, 28), 0, "the neck above the outline is left out");
  assert.equal(at(70, 50), 1, "the box inside stays");
});
