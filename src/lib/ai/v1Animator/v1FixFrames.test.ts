import assert from "node:assert/strict";
import { test } from "node:test";
import { applyExample, eraseToMark, exampleDiff, fixFrameCount, fixPictureOfFrame, fixPicturesOfFrames, markToErase, type ExampleStep, type FixPicture, type PageInk } from "./v1FixFrames.ts";

// (Nov 28) the human manual editor: what he changed on a frame is read from the frame itself (the frame now, next to the AI's picture of
// it) - an erase, a drawing, a line gone over in another colour - and once that fix is kept, the same frame shows nothing new to keep.
const W = 192, H = 108;
const blank = (): FixPicture & { data: Uint8ClampedArray } => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) });
const box = (p: { data: Uint8ClampedArray | Uint8Array }, x0: number, y0: number, x1: number, y1: number, rgb: [number, number, number], a = 255) => {
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const o = (y * W + x) * 4; p.data[o] = rgb[0]; p.data[o + 1] = rgb[1]; p.data[o + 2] = rgb[2]; p.data[o + 3] = a; }
};
// the canvas's own picture of a frame that maps 1 : 1 onto the AI's picture (page units are 10 x the picture's pixels here)
const ink = (p: FixPicture): PageInk => ({ width: W, height: H, data: new Uint8ClampedArray(p.data), x0: 0, y0: 0, scale: 0.1 });
const stepOf = (d: ReturnType<typeof exampleDiff>): ExampleStep => ({ erase: d.erased ? [d.erased] : [], draw: d.added });
const BLACK: [number, number, number] = [17, 17, 17], RED: [number, number, number] = [220, 30, 30];

test("an erase, a drawing and a line gone over in another colour are each seen as his fix; an untouched frame is nothing", () => {
  const was = blank(); box(was, 40, 30, 60, 90, BLACK); box(was, 100, 30, 120, 90, BLACK);
  assert.equal(exampleDiff(was, ink(was)).changed, 0, "nothing changed: nothing to keep");

  const erased = ink(was); box(erased, 40, 30, 60, 60, [0, 0, 0], 0);
  const e = exampleDiff(was, erased);
  assert.ok(e.erased && !e.added, "an erase");
  assert.ok(e.erased!.x >= 38 && e.erased!.x + e.erased!.w <= 62 && e.erased!.y + e.erased!.h <= 63, "only where he erased (the other line is not in it)");

  const drawn = ink(was); box(drawn, 140, 40, 160, 50, BLACK);
  const d = exampleDiff(was, drawn);
  assert.ok(d.added && !d.erased, "a drawing");
  assert.equal(d.added!.data[3], 255);

  const recoloured = ink(was); box(recoloured, 100, 30, 120, 90, RED);
  const r = exampleDiff(was, recoloured);
  assert.ok(r.added && !r.erased, "a black line gone over in red is a change too");
  const mid = ((45 - r.added!.y) * r.added!.w + (110 - r.added!.x)) * 4;
  assert.deepEqual([...r.added!.data.slice(mid, mid + 3)], RED, "and it carries his colour");
});

test("once a fix is kept, the same frame shows nothing new - and a second fix on it is only the new part", () => {
  const was = blank(); box(was, 40, 30, 60, 90, BLACK);
  const now = ink(was); box(now, 40, 30, 60, 55, [0, 0, 0], 0); box(now, 140, 40, 160, 52, RED);
  const first = stepOf(exampleDiff(was, now));
  applyExample(was, first);                                  // the AI's picture as the server keeps it
  assert.equal(exampleDiff(was, now).changed, 0, "kept: nothing new on this frame");
  box(now, 80, 70, 95, 85, BLACK);                           // he draws once more on the same frame
  const second = exampleDiff(was, now);
  assert.ok(second.added && !second.erased);
  assert.ok(second.added!.x >= 78 && second.added!.x + second.added!.w <= 97, "only the new drawing");
});

test("a stroke drawn across ink that was already there is whole: the part over the old ink is his drawing too", () => {
  const was = blank(); box(was, 80, 20, 110, 90, BLACK);                 // a fat black thing (his head)
  const now = ink(was); box(now, 50, 50, 140, 56, BLACK);                  // a black line drawn right across it (a hat's brim)
  const plain = exampleDiff(was, now);
  const holeAt = (d: ReturnType<typeof exampleDiff>, x: number, y: number) => !d.addedMask || x < d.addedMask.x || y < d.addedMask.y || x >= d.addedMask.x + d.addedMask.w || y >= d.addedMask.y + d.addedMask.h || !d.addedMask.m[(y - d.addedMask.y) * d.addedMask.w + x - d.addedMask.x];
  assert.ok(holeAt(plain, 95, 53), "the picture alone can't tell: black over black changed nothing there");
  const whole = exampleDiff(was, now, [[50, 53, 140, 53]]);
  assert.ok(!holeAt(whole, 95, 53) && !holeAt(whole, 60, 53) && !holeAt(whole, 130, 53), "with his stroke's path the line is whole");
  assert.ok(holeAt(whole, 95, 30) && holeAt(whole, 95, 80), "and nothing else of the old ink is taken");
  const undone = exampleDiff(was, ink(was), [[50, 53, 140, 53]]);
  assert.equal(undone.changed, 0, "a stroke that was taken back counts for nothing");
});

test("a shoe of two strokes over a grey foot and the grey ground is only the shoe: nothing of the old ink travels along", () => {
  const was = blank(), GREY: [number, number, number] = [125, 125, 125]; box(was, 0, 80, 192, 86, GREY); box(was, 90, 20, 96, 80, GREY);   // the ground and a leg
  const now = ink(was); box(now, 70, 73, 93, 79, [32, 96, 224]); box(now, 70, 62, 93, 68, [32, 96, 224]);
  const d = exampleDiff(was, now, [[70, 76, 90, 76], [70, 65, 90, 65]]); assert.ok(d.added);
  let blue = 0, grey = 0; for (let k = 0; k < d.added!.data.length; k += 4) { if (!d.added!.data[k + 3]) continue; if (d.added!.data[k + 2] > 180) blue += 1; else grey += 1; }
  assert.ok(blue > 200 && grey <= 12, `${blue} blue, ${grey} grey`);
});

test("a mark travels to the server and back unchanged; a timeline frame names the AI's picture it shows", () => {
  const mark = { x: 7, y: 9, w: 5, h: 3, m: Uint8Array.from([1, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 0, 1]) };
  assert.deepEqual(eraseToMark(markToErase(mark)), mark);
  const same = { pictures: 120, madeFps: 24, shownFps: 24, speed: 1 };
  assert.equal(fixFrameCount(same), 120);
  assert.equal(fixPictureOfFrame(30, same), 30);
  assert.deepEqual(fixPicturesOfFrames(10, 20, same), [10, 20]);
});

// (Nov 29, his tank) the AI's pictures keep LIGHT colours as see-through dark ink: what changed is told from how a pixel LOOKS
test("paint on a light see-through wall is seen as his change; rubbing the wall out too", () => {
  const was = blank(); box(was, 60, 20, 140, 90, [20, 20, 20], 91);   // a light-grey wall, the way the AI keeps it
  const painted = ink(was); box(painted, 70, 30, 130, 80, RED);
  const p = exampleDiff(was, painted);
  assert.ok(p.added && !p.erased && p.changed > 2000, "painted over: a change (it was not noticed at all before)");
  const rubbed = ink(was); box(rubbed, 70, 30, 130, 80, [0, 0, 0], 0);
  const r = exampleDiff(was, rubbed);
  assert.ok(r.erased && !r.added, "rubbed out: an erase");
});

test("a frame nobody touched is never 'changed': faint dust that is a little fainter or stronger on the canvas is the same dust", () => {
  const was = blank(); box(was, 20, 20, 170, 90, [0, 0, 0], 26);   // faint dust: black ink at a tenth strength
  box(was, 60, 40, 120, 80, [0, 0, 0], 67);                          // a thicker puff in it
  const shown = ink(was);
  // the canvas shows the picture a touch differently (resized): the dust's strength wobbles around what it was
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const o = (y * W + x) * 4; if (shown.data[o + 3]) shown.data[o + 3] = Math.max(1, shown.data[o + 3] + ((x * 7 + y * 13) % 9) - 4); }
  assert.equal(exampleDiff(was, shown).changed, 0, "nothing changed");
});
