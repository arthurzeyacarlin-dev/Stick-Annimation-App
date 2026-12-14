// (Dec 8, Arthur's cyan hand over his black arm) his exact shape, carried onto another picture.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clipOn, inside, shapeFrom } from "./shapeClip.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 200, H = 160;
/** an oval hand (rx 14, ry 22) at (cx, cy), turned by r */
const inHand = (x: number, y: number, cx: number, cy: number, r: number) => { const dx = x - cx, dy = y - cy, u = Math.cos(-r) * dx - Math.sin(-r) * dy, v = Math.sin(-r) * dx + Math.cos(-r) * dy; return (u / 14) ** 2 + (v / 22) ** 2 <= 1; };
function pic(cx: number, cy: number, r: number, colour: number[] | null, arm: boolean) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x); let c = [255, 255, 255, 0];
    if (arm && Math.abs(x - (cx - 12)) <= 2) c = [0, 0, 0, 255];
    if (inHand(x, y, cx, cy, r)) c = colour ? [...colour, 255] : [0, 0, 0, 255];
    d.set(c, i); }
  return { width: W, height: H, data: d };
}
/** Meta's coarse answer: the hand at half size, a step too big all round (its 5-pixel steps) */
function meta(cx: number, cy: number, r: number): HalfMask { const x0 = Math.floor(cx / 2) - 16, y0 = Math.floor(cy / 2) - 16, w = 32, h = 32, m = new Uint8Array(w * h); let count = 0;
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { let on = false; for (let k = 0; k < 4 && !on; k += 1) on = inHand(2 * (x0 + u) + (k & 1), 2 * (y0 + v) + (k >> 1), cx, cy, r); if (on) { m[v * w + u] = 1; count += 1; } }
  return { x0, y0, w, h, m, count } as HalfMask; }

test("his hand's shape is laid onto the moved, turned hand; the arm running past it stays outside", () => {
  const before = pic(60, 60, 0, null, false), after = pic(60, 60, 0, [0, 189, 176], false);
  const sh = shapeFrom(before, after, meta(60, 60, 0)); assert.ok(sh);
  const cx = 120, cy = 90, r = 0.5, c = clipOn(sh, meta(cx, cy, r)); assert.ok(c, "it sits");
  let inHandOk = 0, hand = 0, armIn = 0; const near = (x: number, y: number) => { for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (inHand(x + dx, y + dy, cx, cy, r)) return true; return false; };
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const v = inside(c, x, y);
    if (inHand(x, y, cx, cy, r)) { hand += 1; if (v > 0.5) inHandOk += 1; }
    else if (Math.abs(x - (cx - 12)) <= 2 && !near(x, y) && v > 0.5) armIn += 1; }   // (the arm more than 2 pixels from the hand: the shape's soft edge is a pixel)
  assert.ok(inHandOk > 0.97 * hand, `hand inside ${inHandOk}/${hand}`);
  assert.equal(armIn, 0);
});

test("a shape that does not sit (the thing changed shape) is not laid on", () => {
  const before = pic(60, 60, 0, null, false), after = pic(60, 60, 0, [0, 189, 176], false);
  const sh = shapeFrom(before, after, meta(60, 60, 0)); assert.ok(sh);
  const x0 = 40, y0 = 40, w = 40, h = 6, m = new Uint8Array(w * h).fill(1);
  assert.equal(clipOn(sh, { x0, y0, w, h, m, count: w * h } as HalfMask), null);
});

// (Dec 9 night, Arthur's red leg, picture 35: the stiff shape sat on the bent leg just well enough and cut the foot off)
test("a part that is LINES: where it is sure (far from the rest of the thing) the carried shape takes nothing out; at the joint it still shapes the end", async () => {
  const { putThing } = await import("./putThing.ts");
  // a black leg (10 wide, y 20..119) under a black body; beside and under its lowest fifth more black ink (another line, the ground); the leg's half-size mask
  const w = 120, h = 160, mk = () => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const leg = x >= 55 && x <= 64 && y >= 20 && y <= 119, body = x >= 40 && x <= 80 && y >= 5 && y <= 19, other = (x >= 65 && x <= 80 && y >= 92 && y <= 125) || (x >= 45 && x <= 80 && y >= 120 && y <= 125); d.set(leg || body || other ? [0, 0, 0, 255] : [255, 255, 255, 0], 4 * (y * w + x)); } return { width: w, height: h, data: d }; };
  const m = new Uint8Array(5 * 50).fill(1), leg = { x0: 27, y0: 10, w: 5, h: 50, m, count: 250, isPart: true, ink: [0, 0, 0] as const } as HalfMask;
  // (sure: the leg from the middle down - far from the body)
  const line = { ...leg, sure: { dx: 0, dy: 25, w: 5, h: 25, m: new Uint8Array(5 * 25).fill(1), of: [5, 50, 250] } } as HalfMask;
  // the shape: the leg without its top 3 rows and without its lowest sixth (as if it lay a little differently on his own picture), laid on exactly where it is
  const before = mk(), after = mk(); for (let y = 23; y <= 103; y += 1) for (let x = 55; x <= 64; x += 1) after.data.set([230, 0, 0, 255], 4 * (y * w + x));
  const sh = shapeFrom(before, after, leg); assert.ok(sh); const clip = { shape: sh, s: 1, r: 0, e: 1, tx: sh.cx, ty: sh.cy, fit: 0.75 };
  const red = (p: { data: Uint8Array }, y0: number, y1: number) => { let n = 0; for (let y = y0; y <= y1; y += 1) for (let x = 57; x <= 62; x += 1) if (p.data[4 * (y * w + x)] > 150 && p.data[4 * (y * w + x) + 1] < 90) n += 1; return n; };
  const foot = (p: { data: Uint8Array }) => red(p, 107, 117), top = (p: { data: Uint8Array }) => red(p, 20, 21), F = 11 * 6, T = 2 * 6;
  const plain = mk(); putThing(plain, line, [230, 0, 0], false, null); assert.equal(foot(plain), F); assert.equal(top(plain), T);
  const a = mk(); putThing(a, line, [230, 0, 0], false, null, undefined, undefined, null, clip);
  assert.equal(foot(a), F, "the leg's free end is coloured, whatever the shape says"); assert.ok(top(a) < 0.2 * T, `at the body the shape still cuts (${top(a)}/${T})`);
  // (without the sure place - a thing that is no line part, or MF_CLIP_KEEP=0 - the shape cuts the end off, as it did)
  const b = mk(); putThing(b, leg, [230, 0, 0], false, null, undefined, undefined, null, clip); assert.ok(foot(b) < 0.2 * F, `no sure place: the shape cuts the end (${foot(b)}/${F})`);
  process.env.MF_CLIP_KEEP = "0"; try { const c = mk(); putThing(c, line, [230, 0, 0], false, null, undefined, undefined, null, clip); assert.deepEqual(c.data, b.data, "as before with MF_CLIP_KEEP=0"); } finally { delete process.env.MF_CLIP_KEEP; }
  // (the sure place holds only for the very mask it was made for: a mask changed since then - one pixel fewer - has none, as with no sure place)
  const fewer = new Uint8Array(m); fewer[0] = 0; const e = mk(), f = mk();
  putThing(e, { ...line, m: fewer, count: 249 } as HalfMask, [230, 0, 0], false, null, undefined, undefined, null, clip); putThing(f, { ...leg, m: fewer, count: 249 } as HalfMask, [230, 0, 0], false, null, undefined, undefined, null, clip);
  assert.deepEqual(e.data, f.data, "a changed mask has no sure place");
  // (a mask MOVED - his drag - takes its sure place along: the same picture 8 to the right, the leg's free end is coloured there too)
  const right = (p: { data: Uint8Array }) => { const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) d.set(x >= 8 ? p.data.subarray(4 * (y * w + x - 8), 4 * (y * w + x - 8) + 4) : [255, 255, 255, 0], 4 * (y * w + x)); return { width: w, height: h, data: d }; };
  const footR = (p: { data: Uint8Array }) => { let n = 0; for (let y = 107; y <= 117; y += 1) for (let x = 65; x <= 70; x += 1) if (p.data[4 * (y * w + x)] > 150 && p.data[4 * (y * w + x) + 1] < 90) n += 1; return n; }, clipR = { ...clip, tx: sh.cx + 4 };   // (the shape is laid in half pixels)
  const g = right(mk()); putThing(g, { ...line, x0: line.x0 + 4 } as HalfMask, [230, 0, 0], false, null, undefined, undefined, null, clipR); assert.equal(footR(g), F, "a moved mask takes its sure place along");
  const g0 = right(mk()); putThing(g0, { ...leg, x0: leg.x0 + 4 } as HalfMask, [230, 0, 0], false, null, undefined, undefined, null, clipR); assert.ok(footR(g0) < 0.2 * F, `(there too the shape alone cuts the end: ${footR(g0)}/${F})`);
});
