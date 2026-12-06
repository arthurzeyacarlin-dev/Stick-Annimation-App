// (Dec 6 night, found in the real app: red paint over the black punching bag was taken as "a drawing ADDED to a thing", because the
// bag is a big patch and big patches counted as background. The preview showed the whole bag red; the result kept only his stripes.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { attachRecipe } from "./teachFromBox.ts";
// (the page looks at the picture as it was BEFORE his paint; his paint comes separately)

const W = 320, H = 180;
const paper = () => { const d = new Uint8ClampedArray(W * H * 4).fill(255); return { width: W, height: H, data: d }; };
const fill = (p: { data: Uint8ClampedArray }, x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; } };
const stroke = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { const w = x1 - x0, h = y1 - y0, data = new Uint8ClampedArray(w * h * 4); for (let q = 0; q < w * h; q += 1) { data[4 * q] = c[0]; data[4 * q + 1] = c[1]; data[4 * q + 2] = c[2]; data[4 * q + 3] = 255; } return { x: x0, y: y0, w, h, data }; };

test("paint over a big black thing is not 'a drawing added to it' (the thing is not background)", () => {
  const p = paper();
  fill(p, 130, 40, 190, 140, [10, 10, 10]);      // (the bag: 60 x 100, far from the picture's edge)
  fill(p, 200, 20, 206, 160, [10, 10, 10]);      // (its stand)
  const red = stroke(150, 60, 158, 120, [224, 32, 32]);
  assert.equal(attachRecipe(p, 0, red), null);
});

test("paint on the white paper touching a thing is still a drawing added to it", () => {
  const p = paper();
  fill(p, 130, 40, 190, 140, [10, 10, 10]);
  const red = stroke(190, 70, 240, 80, [224, 32, 32]);
  const u = attachRecipe(p, 0, red);
  assert.ok(u && u !== "floating" && u.recolor.attach === true);
});
