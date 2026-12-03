import assert from "node:assert/strict";
import { test } from "node:test";
import { applyOwnStep, ownDiff, ownStepBox, type OwnPic } from "./ownFrames.ts";

// (Nov 28) Multi-Frame on the person's OWN drawings: a drawing is a box of pixels centred in a big space. These tests use a small
// space (200 x 120) with the page's corner at (20, 10).
const SPACE = { width: 200, height: 120 }, ORIGIN: [number, number] = [20, 10];
const pic = (w: number, h: number): OwnPic => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
const left = (p: OwnPic) => Math.floor(SPACE.width / 2) - Math.floor(p.width / 2), top = (p: OwnPic) => Math.floor(SPACE.height / 2) - Math.floor(p.height / 2);
// (x, y are the SPACE's own pixels: the same point whatever box the drawing is kept in)
const put = (p: OwnPic, x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number] = [17, 17, 17], a = 255) => {
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const lx = x - left(p), ly = y - top(p); if (lx < 0 || ly < 0 || lx >= p.width || ly >= p.height) throw new Error("outside the box"); const i = (ly * p.width + lx) * 4; p.data[i] = rgb[0]; p.data[i + 1] = rgb[1]; p.data[i + 2] = rgb[2]; p.data[i + 3] = a; }
};
const at = (p: OwnPic | null, x: number, y: number): number[] => { if (!p) return [0, 0, 0, 0]; const lx = x - left(p), ly = y - top(p); if (lx < 0 || ly < 0 || lx >= p.width || ly >= p.height) return [0, 0, 0, 0]; const i = (ly * p.width + lx) * 4; return [...p.data.slice(i, i + 4)]; };

test("what he changed on his own frame is read exactly: an erase, a drawing, a line gone over in another colour, a bigger box", () => {
  const before = pic(40, 40); put(before, 90, 50, 100, 70);                       // a black bar in the middle
  assert.equal(ownDiff(before, { ...before, data: new Uint8ClampedArray(before.data) }, SPACE, ORIGIN), null, "nothing changed: nothing to repeat");
  const after = pic(120, 60); put(after, 90, 60, 100, 70);                         // the top half rubbed out; the drawing's box grew
  put(after, 140, 40, 150, 46, [220, 30, 30]);                                     // a red bar drawn far to the right
  const d = ownDiff(before, after, SPACE, ORIGIN)!;
  assert.equal(d.changed, 10 * 10 + 10 * 6);
  assert.deepEqual([d.step.erase[0].x, d.step.erase[0].y, d.step.erase[0].w, d.step.erase[0].h], [90 - 20, 50 - 10, 10, 10], "the rubbed-out part, in page pixels");
  assert.deepEqual([d.step.draw!.x, d.step.draw!.y, d.step.draw!.w, d.step.draw!.h], [140 - 20, 40 - 10, 10, 6], "the drawn part");
  assert.deepEqual([...d.step.draw!.data.slice(0, 4)], [220, 30, 30, 255], "with his colour");
  assert.deepEqual(ownStepBox(d.step), { x0: 70, y0: 30, x1: 130, y1: 50 });
  const red = { ...before, data: new Uint8ClampedArray(before.data) }; put(red, 90, 50, 100, 55, [220, 30, 30]);
  assert.equal(ownDiff(before, red, SPACE, ORIGIN)!.step.erase.length, 0, "black gone over in red is a drawing, not an erase");
  assert.equal(ownDiff(null, null, SPACE, ORIGIN), null);
  assert.ok(ownDiff(null, before, SPACE, ORIGIN)!.step.draw, "a drawing on an empty frame");
});

test("the same change goes on another drawing exactly: same place, moved, on an empty frame - and the drawing given is never touched", () => {
  const before = pic(40, 40); put(before, 90, 50, 100, 70);
  const after = pic(120, 60); put(after, 90, 60, 100, 70); put(after, 140, 40, 150, 46, [220, 30, 30]);
  const step = ownDiff(before, after, SPACE, ORIGIN)!.step;
  const other = pic(40, 40); put(other, 88, 48, 104, 72, [0, 90, 200]);            // another frame: a blue block there
  const keep = new Uint8ClampedArray(other.data);
  const same = applyOwnStep(other, step, [0, 0, 0, 1], SPACE, ORIGIN)!;
  assert.deepEqual([...other.data], [...keep], "the drawing given is not touched");
  assert.deepEqual(at(same, 95, 55), [0, 0, 0, 0], "rubbed out in the same place");
  assert.deepEqual(at(same, 95, 65), [0, 90, 200, 255], "the rest of that drawing stays");
  assert.deepEqual(at(same, 145, 43), [220, 30, 30, 255], "the red bar is there (the box grew to hold it)");
  assert.equal(same.width % 2, 0);
  const moved = applyOwnStep(other, step, [-30, 20, 0, 1], SPACE, ORIGIN)!;
  assert.deepEqual(at(moved, 115, 63), [220, 30, 30, 255], "moved 30 left and 20 down");
  assert.deepEqual(at(moved, 145, 43), [0, 0, 0, 0]);
  assert.deepEqual(at(moved, 95, 55), [0, 90, 200, 255], "the erase moved too: nothing rubbed out here any more");
  const onEmpty = applyOwnStep(null, step, [0, 0, 0, 1], SPACE, ORIGIN)!;
  assert.deepEqual(at(onEmpty, 145, 43), [220, 30, 30, 255], "on an empty frame the drawn part appears");
  assert.equal(applyOwnStep(null, { erase: step.erase, draw: null }, [0, 0, 0, 1], SPACE, ORIGIN), null, "only an erase on an empty frame: still empty");
});

test("turned and sized around its own middle, with no holes", () => {
  const before = pic(2, 2);
  const after = pic(60, 20); put(after, 94, 59, 106, 61);                          // a flat bar 12 x 2, middle at (100, 60)
  const step = ownDiff(before, after, SPACE, ORIGIN)!.step;
  const up = applyOwnStep(null, step, [10, 5, 90, 1], SPACE, ORIGIN)!;
  let n = 0; for (let i = 3; i < up.data.length; i += 4) if (up.data[i] > 128) n += 1;
  assert.ok(at(up, 110, 60)[3] > 128 && at(up, 110, 65)[3] > 128 && at(up, 110, 70)[3] > 128, "a quarter turn: upright around (110, 65)");
  assert.ok(at(up, 105, 65)[3] === 0 && at(up, 115, 65)[3] === 0, "nothing of the flat bar is left");
  assert.ok(n >= 20 && n <= 28, `the same size, no holes (${n} of 24)`);
  const big = applyOwnStep(null, step, [0, 0, 0, 2], SPACE, ORIGIN)!;
  assert.ok(at(big, 89, 60)[3] > 128 && at(big, 111, 60)[3] > 128 && at(big, 100, 58)[3] > 128 && at(big, 100, 61)[3] > 128, "twice as big around the same middle");
});
