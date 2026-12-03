// (Nov 28 night) Multi-Frame draws the change itself: black / grey things are found by what they are (greyThing.ts), and his paint
// is read as a message (v1FixFrames.understand). Synthetic pictures: a black "glove" on a thin black "arm" beside a big black
// "head", a grey band on a black bag.
import assert from "node:assert/strict";
import { test } from "node:test";
import { clearGrey, followGrey, greyBoxAt, greyThing, learnGrey, paintGrey } from "./greyThing.ts";
import { understand } from "../ai/v1Animator/v1FixFrames.ts";
import { applyRecolor } from "../ai/v1Animator/v1FixVersion.ts";

const W = 400, H = 300;
type Pic = { width: number; height: number; data: Uint8ClampedArray };
const blank = (): Pic => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) });
const dot = (p: Pic, x: number, y: number, c: readonly number[]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; };
const disc = (p: Pic, cx: number, cy: number, r: number, c: readonly number[] = [0, 0, 0]) => { for (let y = cy - r; y <= cy + r; y += 1) for (let x = cx - r; x <= cx + r; x += 1) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) dot(p, x, y, c); };
const rect = (p: Pic, x0: number, y0: number, w: number, h: number, c: readonly number[] = [0, 0, 0]) => { for (let y = y0; y < y0 + h; y += 1) for (let x = x0; x < x0 + w; x += 1) dot(p, x, y, c); };
const at = (p: Pic, x: number, y: number) => { const i = (y * W + x) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2], p.data[i + 3]]; };
// a figure: head (big), an arm (a thin line) and a glove at its end - at (gx, gy)
const figure = (gx: number, gy: number): Pic => { const p = blank(); disc(p, 80, 80, 45); rect(p, 80, 120, 4, 100); rect(p, 82, 150, Math.max(4, gx - 82), 4); if (gy !== 152) rect(p, gx, Math.min(gy, 152), 4, Math.abs(gy - 152) + 4); disc(p, gx, gy, 22); return p; };
const blob = (cx: number, cy: number, r: number) => { const w = 2 * r + 1, m = new Uint8Array(w * w); for (let y = 0; y < w; y += 1) for (let x = 0; x < w; x += 1) if ((x - r) ** 2 + (y - r) ** 2 <= r * r) m[y * w + x] = 1; return { m, x: cx - r, y: cy - r, w, h: w }; };

test("a black thing he painted over is learned as THAT thing: the glove, not the arm it sits on, not the head", () => {
  const pic = figure(250, 152), b = blob(250, 152, 20);
  const got = learnGrey(pic, b.m, b.x, b.y, b.w, b.h);
  assert.ok(got, "understood"); assert.equal(got!.rule.many, undefined, "one thing");
  assert.ok(got!.rule.hi < 64, "a black thing"); assert.ok(got!.count > 1200 && got!.count < 1900, `about the glove's size (${got!.count})`);
  assert.ok(got!.box[0] >= 222 && got!.box[0] + got!.box[2] <= 278, "its box is the glove, without the arm");
  // a few strokes ON something bigger (a dab on the head) are a drawing, not a thing
  const dab = blob(80, 80, 12);
  assert.equal(learnGrey(pic, dab.m, dab.x, dab.y, dab.w, dab.h), null, "a dab on the head is not 'the head'");
});

test("the thing gets its colour in ITS OWN shape where it is on another picture; a black thing keeps a black outline", () => {
  const own = figure(250, 152), b = blob(250, 152, 20), got = learnGrey(own, b.m, b.x, b.y, b.w, b.h)!;
  const other = figure(300, 100);                                  // the glove is somewhere else, the arm is bent
  const found = greyThing(other, greyBoxAt(got.box, { dx: 50, dy: -52 }), got.rule);
  assert.ok(found && found.count > 0.8 * got.count && found.count < 1.2 * got.count, "the whole glove is found there");
  paintGrey(other, found!, got.rule, [220, 30, 40]);
  assert.deepEqual(at(other, 300, 100).slice(0, 3), [220, 30, 40], "its middle is red");
  assert.deepEqual(at(other, 300, 79).slice(0, 3), [0, 0, 0], "its rim stays black: an outline");
  assert.deepEqual(at(other, 200, 151).slice(0, 3), [0, 0, 0], "the arm is not painted");
  assert.deepEqual(at(other, 80, 80).slice(0, 3), [0, 0, 0], "the head is not painted");
  // looked for where it is NOT: nothing is painted
  assert.equal(greyThing(figure(300, 100), greyBoxAt(got.box, { dx: -150, dy: 60 }), got.rule), null, "not there: left alone");
});

test("a grey band on a black bag: painted nearly black = exactly the bag's black (a solid bag), its soft edge too", () => {
  const p = blank(); rect(p, 150, 40, 80, 220, [0, 0, 0]); rect(p, 150, 110, 80, 60, [91, 91, 91]);
  for (let x = 150; x < 230; x += 1) { dot(p, x, 109, [45, 45, 45]); dot(p, x, 170, [45, 45, 45]); }   // a soft edge
  const w = 70, h = 50, data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i += 1) { data[i * 4] = 17; data[i * 4 + 1] = 17; data[i * 4 + 2] = 17; data[i * 4 + 3] = 255; }
  const u = understand(p, { x: 155, y: 115, w, h, data });
  // (Nov 29: a grey that only this thing has is found by ITS PIXELS on every picture - that holds when it bends or breaks)
  assert.ok(u && u.kind === "recolour" && !u.recolor.grey && u.recolor.from.some((c) => c >= 4096), "understood as: this thing gets a colour, found by its own grey");
  assert.deepEqual(u!.recolor.to, [0, 0, 0], "his near-black is taken as the bag's own black");
  assert.ok(applyRecolor(p, u!.recolor, false) > 0, "found and painted");
  for (const y of [109, 110, 140, 169, 170]) assert.deepEqual(at(p, 190, y).slice(0, 3), [0, 0, 0], `row ${y} is the bag's black`);
});

test("two of a kind painted = both are meant; they are followed without ever being mixed up, and found when apart", async () => {
  const two = (ax: number, ay: number, bx: number, by: number): Pic => { const p = blank(); disc(p, ax, ay, 22); disc(p, bx, by, 22); rect(p, 10, 280, 380, 3); return p; };
  const own = two(120, 150, 200, 150), w = 150, h = 60, m = new Uint8Array(w * h).fill(1);
  const got = learnGrey(own, m, 90, 120, w, h);
  assert.ok(got && got.rule.many === 2, "both things");
  const pics = [own, two(125, 150, 230, 140), two(130, 150, 290, 120), two(135, 150, 330, 110)];   // one shoots away
  const f = await followGrey(async (i) => pics[i], 0, got!.box, got!.rule, 0, 3);
  assert.equal(f.unseen.size, 0, "seen on every picture");
  const last = f.moves.get(3)!, found = greyThing(pics[3], greyBoxAt(got!.box, { dx: last[0], dy: last[1], scale: last[2] }), got!.rule);
  assert.ok(found && found.count > 1.7 * (got!.count / 2), "both are found on the last picture");
  paintGrey(pics[3], found!, got!.rule, [30, 90, 220]);
  assert.deepEqual(at(pics[3], 135, 150).slice(0, 3), [30, 90, 220]); assert.deepEqual(at(pics[3], 330, 110).slice(0, 3), [30, 90, 220]);
});

test("rubbing a thing out = that thing goes, on its own pixels; ONE thing among look-alikes stops at a crossing instead of guessing", async () => {
  const pic = figure(250, 152), b = blob(250, 152, 20);
  const u = understand(pic, null, [b]);
  assert.ok(u && u.kind === "remove" && u.recolor.to === null && u.recolor.grey, "understood as: this thing goes");
  const found = greyThing(pic, u!.recolor.box, u!.recolor.grey!); clearGrey(pic, found!);
  assert.equal(at(pic, 250, 152)[3], 0, "the glove is gone"); assert.equal(at(pic, 150, 151)[3], 255, "the arm stays"); assert.equal(at(pic, 80, 80)[3], 255, "the head stays");
  // one of two look-alikes: followed while it is clearly itself, stopped where the two come together
  const two = (ax: number, bx: number): Pic => { const p = blank(); disc(p, ax, 150, 22); if (bx >= 0) disc(p, bx, 150, 22); return p; };
  const own = two(100, 300), bb = blob(100, 150, 20), got = learnGrey(own, bb.m, bb.x, bb.y, bb.w, bb.h)!;
  const pics = [own, two(130, 270), two(160, 240), two(200, -1), two(240, 160)];   // they meet (one patch), then part again
  const f = await followGrey(async (i) => pics[i], 0, got.box, got.rule, 0, 4);
  assert.ok(f.moves.has(1) && f.moves.has(2), "followed while they are apart");
  assert.ok(f.unseen.has(3) && f.unseen.has(4), "after they met it is not guessed which is which");
});

test("a dull but COLOURED thing (a dark green car) is understood by its colour, not as a grey thing; a colourless one stays grey", () => {
  // a dark green "car" (dull: its channels are only 16 apart) on a light ground, with a black outline
  const p = blank(); rect(p, 20, 20, 360, 260, [230, 225, 215]); rect(p, 98, 98, 204, 104, [0, 0, 0]); rect(p, 102, 102, 196, 96, [62, 78, 66]);
  const w = 180, h = 84, data = new Uint8ClampedArray(w * h * 4); for (let q = 0; q < data.length; q += 4) { data[q] = 30; data[q + 1] = 90; data[q + 2] = 220; data[q + 3] = 255; }
  const u = understand(p, { x: 110, y: 108, w, h, data });
  assert.ok(u, "understood"); assert.equal(u!.kind, "recolour");
  assert.equal(u!.recolor.grey, undefined, "found by its colour (the cleaner, quicker way for it)");
  assert.ok(u!.recolor.from.length >= 1, "it has hues of its own");
  // the same shape with NO colour at all (a stick figure's grey): by what it is
  const g = blank(); rect(g, 98, 98, 204, 104, [0, 0, 0]); rect(g, 102, 102, 196, 96, [91, 91, 91]);
  const v = understand(g, { x: 110, y: 108, w, h, data });
  assert.ok(v && !v.recolor.grey && v.recolor.from.some((c) => c >= 4096), "a grey thing with a grey of its own is found by that grey");
  // ... and a BLACK one (the stick figure's own black: no grey of its own) by what it is
  const k = blank(); rect(k, 40, 40, 20, 220, [0, 0, 0]); rect(k, 100, 100, 200, 100, [0, 0, 0]);
  const b = understand(k, { x: 110, y: 108, w, h, data });
  assert.ok(b?.recolor.grey, "a black thing is still found as a grey thing");
});
