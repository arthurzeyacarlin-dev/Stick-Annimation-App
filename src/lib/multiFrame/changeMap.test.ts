// (Dec 10) THE CHANGE MAP (changeMap.ts): only the thing's own pixels change, never his body, never another colour; the erase lays in
// only scenery seen on most pictures; where nothing was seen, the spot is empty - nothing is invented.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bridgeLines, changeMap, eraseCrumbs, figureSeed, fillHidden, mapErase, mapRecolour, ownColours, partOfHim, sceneryOf } from "./changeMap.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 120, H = 80;
type P = { width: number; height: number; data: Uint8Array };
const pic = (): P => ({ width: W, height: H, data: new Uint8Array(W * H * 4) });   // (see-through everywhere: his background layer)
const rect = (p: P, x0: number, y0: number, x1: number, y1: number, c: readonly number[]) => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; } };
/** a half-size mask over picture pixels x0..x1, y0..y1 */
const half = (x0: number, y0: number, x1: number, y1: number): HalfMask => { const u0 = x0 >> 1, v0 = y0 >> 1, w = (x1 >> 1) - u0 + 1, h = (y1 >> 1) - v0 + 1; return { x0: u0, y0: v0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h } as HalfMask; };
const GREEN = [70, 150, 40], BLACK = [0, 0, 0], SOIL = [101, 67, 31];
const px = (p: P, x: number, y: number) => Array.from(p.data.subarray(4 * (y * W + x), 4 * (y * W + x) + 4));

test("a black leg running through the leaves is never blue - with or without Meta's body outline", () => {
  const p = pic(); rect(p, 40, 20, 79, 59, GREEN); rect(p, 58, 10, 61, 70, BLACK);   // (leaves, his leg straight through them)
  const thing = half(40, 20, 79, 59), body = half(58, 10, 61, 70), own = ownColours(p, thing, body);
  const set = new Set(changeMap(p, thing, { own, body: null }).at);
  assert.ok(set.has(4 * (30 * W + 45)), "a leaf pixel is blue");
  assert.ok(!set.has(4 * (30 * W + 59)), "his leg is not blue (not a colour of the thing)");
  const set2 = new Set(changeMap(p, thing, { own, body }).at);
  assert.ok(!set2.has(4 * (30 * W + 58)) && !set2.has(4 * (30 * W + 61)) && set2.has(4 * (30 * W + 57)), "his body, as Meta follows it, is never blue");
});

test("a black thing: its own ink IS its colour, so it goes", () => {
  const p = pic(); rect(p, 40, 20, 59, 39, BLACK); const thing = half(40, 20, 59, 39), own = ownColours(p, thing, null);
  assert.equal(changeMap(p, thing, { own, body: null }).at.length, 20 * 20);
});

test("the erase: see-through where nothing solid was ever seen, scenery (soil) where it was, his leg untouched", () => {
  const frames = [] as { k: number; pic: P; ox: number; oy: number; thing: HalfMask | null; body: HalfMask | null }[];
  for (let k = 0; k < 20; k += 1) { const p = pic(); rect(p, 0, 60, W - 1, 79, SOIL); const x = 4 * k; rect(p, x, 40, x + 19, 69, GREEN); frames.push({ k, pic: p, ox: 0, oy: 0, thing: half(x, 40, x + 19, 69), body: null }); }
  const own = ownColours(frames[0].pic, frames[0].thing!, null), sc = sceneryOf(frames, own, { x0: 0, y0: 0, w: W, h: H });
  const p = frames[5].pic; rect(p, 29, 30, 30, 75, BLACK);   // (his leg through the leaves on this picture)
  const n = mapErase(p, frames[5].thing!, { own, body: half(29, 30, 30, 75) }, sc);
  assert.ok(n > 0);
  assert.deepEqual(px(p, 25, 45), [0, 0, 0, 0], "above the soil: empty (his background shows)");
  assert.deepEqual(px(p, 25, 65), [...SOIL, 255], "on the soil: the soil seen on most pictures");
  assert.deepEqual(px(p, 29, 50), [...BLACK, 255], "his leg stays");
});

// (Dec 10 21:58, Arthur: a white hole where the tank's barrel was "looked really horrible") a spot no picture ever showed continues what
// surrounds it: the soil round the hidden part, the paper round the part on the paper - never a hole in the soil
test("a spot nothing ever showed continues what surrounds it - soil in the soil, paper on the paper", () => {
  const frames = [] as { k: number; pic: P; ox: number; oy: number; thing: HalfMask | null; body: HalfMask | null }[];
  for (let k = 0; k < 10; k += 1) { const p = pic(); rect(p, 0, 60, W - 1, 79, SOIL); rect(p, 40, 50, 59, 69, GREEN); frames.push({ k, pic: p, ox: 0, oy: 0, thing: half(40, 50, 59, 69), body: null }); }
  const own = ownColours(frames[0].pic, frames[0].thing!, null), sc = sceneryOf(frames, own, { x0: 0, y0: 0, w: W, h: H });
  mapErase(frames[0].pic, frames[0].thing!, { own, body: null }, sc);
  assert.deepEqual(px(frames[0].pic, 50, 66), [...SOIL, 255], "in the soil: soil");
  assert.equal(px(frames[0].pic, 50, 53)[3], 0, "on the paper: see-through paper");
});

test("his figure on his picture: the biggest black piece, never the long ground line, never a black thing", () => {
  const p = pic(); rect(p, 0, 75, W - 1, 76, BLACK); rect(p, 16, 10, 27, 70, BLACK); rect(p, 6, 30, 45, 35, BLACK); rect(p, 80, 20, 99, 39, BLACK);
  const seed = figureSeed(p, half(80, 20, 99, 39));
  assert.ok(seed, "found him");
  assert.ok(seed!.x0 * 2 <= 16 && (seed!.x0 + seed!.w) * 2 <= 50 && seed!.y0 * 2 >= 4, "it is his body, not the ground or the black thing");
});

test("the thing's soft edge on white paper goes too; a leaf edge that is mostly his ink becomes his ink", () => {
  const p = pic(); rect(p, 40, 20, 63, 39, GREEN); const thing = half(40, 20, 63, 39), own = ownColours(p, thing, null);   // (his picture: the leaf alone)
  rect(p, 60, 20, 61, 39, [180, 218, 168]); rect(p, 62, 20, 62, 39, [35, 75, 20]); rect(p, 63, 30, 66, 39, BLACK);   // (his real line beside the lower half)
  mapErase(p, thing, { own, body: null }, null);
  assert.equal(px(p, 60, 30)[3], 0, "the light edge is gone");
  const e = px(p, 62, 34); assert.deepEqual(e, [0, 0, 0, 255], "a leaf edge that is mostly his ink, at his line: his ink, crisp");
  assert.notDeepEqual(px(p, 62, 22), [0, 0, 0, 255], "the same dark edge with no line of his beside it: no black scrap");
});

test("his line seen in two pieces with a leaf between: joined; a corner between two lines: never filled", () => {
  const p = pic(); rect(p, 20, 38, 99, 41, BLACK); rect(p, 50, 30, 69, 49, GREEN);   // (his straight line, a leaf over its middle)
  const thing = half(50, 30, 69, 49), own = ownColours(p, thing, null);
  mapErase(p, thing, { own, body: null }, null);
  assert.deepEqual(px(p, 60, 40), [0, 0, 0, 255], "the hidden middle of his straight line");
  assert.deepEqual(px(p, 60, 32), [0, 0, 0, 0], "above his line: empty");
});

test("a recolour: the thing's pixels take his colour with their own shade, the soft edge stays soft, his leg keeps black", () => {
  const p = pic(); rect(p, 40, 20, 59, 39, GREEN); rect(p, 44, 24, 47, 27, [90, 170, 60]); rect(p, 50, 10, 51, 50, BLACK);
  const thing = half(40, 20, 59, 39), own = ownColours(p, thing, half(50, 10, 51, 50));
  rect(p, 60, 20, 60, 39, [162, 202, 147]);   // (the leaf's soft edge on the paper, after his colours were read)
  mapRecolour(p, half(40, 20, 61, 39), { own, body: half(50, 10, 51, 50) }, [200, 30, 30]);
  assert.deepEqual(px(p, 42, 30), [200, 30, 30, 255], "the main colour becomes his");
  const sh = px(p, 45, 25); assert.ok(sh[0] > 200 && sh[1] > 30, `the lighter shade stays lighter: ${sh}`);
  assert.deepEqual(px(p, 50, 30), [0, 0, 0, 255], "his leg");
  const e = px(p, 60, 30); assert.ok(e[0] > e[1] + 40 && e[0] > 200, `the soft edge: a light red now: ${e}`);
  assert.ok(partOfHim(half(50, 20, 51, 30), half(50, 10, 51, 50)) && !partOfHim(thing, half(50, 10, 51, 50)));
});

test("the thing's own colour just past Meta's outline changes too - never another colour, never far", () => {
  const p = pic(); rect(p, 40, 20, 59, 39, GREEN); rect(p, 60, 28, 65, 30, GREEN); rect(p, 66, 28, 70, 30, [230, 120, 30]); rect(p, 90, 28, 95, 30, GREEN);
  const own = ownColours(p, half(40, 20, 59, 39), null), { at } = changeMap(p, half(40, 20, 59, 39), { own, body: null });
  const has = (x: number, y: number) => at.includes(4 * (y * p.width + x));
  assert.ok(has(64, 29), "the leaf tip past the outline"); assert.ok(!has(67, 29), "the orange beside it"); assert.ok(!has(92, 29), "a green thing far away");
});

test("where Meta saw the thing on the pictures round this one, its own colour is the thing - not another colour, not his line", () => {
  const p = pic(); rect(p, 40, 20, 59, 39, GREEN); rect(p, 80, 20, 85, 25, GREEN); rect(p, 86, 20, 88, 25, BLACK); rect(p, 120, 20, 125, 25, GREEN);
  const own = ownColours(p, half(40, 20, 59, 39), null), { at } = changeMap(p, half(40, 20, 59, 39), { own, body: null, seen: half(78, 18, 90, 27) });
  const has = (x: number, y: number) => at.includes(4 * (y * p.width + x));
  assert.ok(has(82, 22), "the piece Meta saw next door"); assert.ok(!has(87, 22), "his line there"); assert.ok(!has(122, 22), "green Meta never saw");
});

test("(Dec 10 19:47) soil beside his carrot is never the carrot - brown is not 'orange mixed with ink' unless his line is there", () => {
  const ORANGE = [226, 116, 9], DARK = [184, 104, 40], BROWN = [118, 73, 38];
  const p = pic(); rect(p, 40, 20, 59, 39, ORANGE); rect(p, 40, 36, 59, 39, DARK); rect(p, 30, 40, 69, 55, BROWN);   // (the root, its dark tip, the soil under it)
  rect(p, 60, 20, 60, 30, [120, 64, 5]); rect(p, 61, 20, 63, 30, BLACK);   // (its edge on his line: half orange, half his ink)
  const thing = half(40, 20, 59, 39), own = ownColours(p, thing, null), { at } = changeMap(p, thing, { own, body: null });
  const has = (x: number, y: number) => at.includes(4 * (y * p.width + x));
  assert.ok(has(50, 30), "the root");
  assert.ok(!has(50, 41) && !has(50, 44) && !has(45, 46), "the soil under it - beside it, under Meta's rim, and further");
  assert.ok(has(60, 25), "the root's edge on his line");
  assert.ok(!has(62, 25), "his line");
});

test("(Dec 10 23:05) crumbs of an erased thing go with it; a piece joined to other ink, or a big one, stays", () => {
  const W = 40, H = 20, d = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number) => { const o = 4 * (y * W + x); d[o + 3] = 255; };
  const set: number[] = [];
  for (let y = 5; y < 15; y += 1) for (let x = 5; x < 20; x += 1) set.push(4 * (y * W + x));   // what was taken off: now empty
  put(21, 8); put(22, 8);                                   // a crumb right beside it, alone: goes
  for (let y = 2; y < 18; y += 1) { put(24, y); put(25, y); }   // a long line beside it (32 pixels, more than a crumb): stays
  put(21, 14); put(22, 14); put(23, 14);                    // joined to the long line: stays
  put(35, 3);                                               // a dot far from it: stays
  const n = eraseCrumbs(d, W, H, set);
  const on = (x: number, y: number) => d[4 * (y * W + x) + 3] > 0;
  assert.equal(n, 2); assert.ok(!on(21, 8) && !on(22, 8)); assert.ok(on(24, 10) && on(21, 14) && on(35, 3));
});

test("(Dec 10 23:28) a hole ringed by his line takes the colour past the line when it lies inside the drawing; on paper it stays empty", () => {
  const W = 60, H = 40;
  const run = (body: boolean) => {
    const d = new Uint8ClampedArray(W * H * 4), gone = new Uint8Array(W * H), set: number[] = [];
    const paint = (x: number, y: number, c: readonly number[]) => { const o = 4 * (y * W + x); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
    if (body) for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) paint(x, y, [110, 120, 60]);   // the turret: olive
    for (let y = 12; y <= 28; y += 1) for (let x = 20; x <= 40; x += 1) { const ring = y < 14 || y > 26 || x < 22 || x > 38; if (ring) paint(x, y, [10, 10, 10]); else { const o = 4 * (y * W + x); d[o + 3] = 0; gone[y * W + x] = 1; set.push(o); } }
    fillHidden(d, W, H, set, gone);
    const o = 4 * (20 * W + 30); return [d[o], d[o + 1], d[o + 2], d[o + 3]];
  };
  assert.deepEqual(run(true), [110, 120, 60, 255]);
  assert.equal(run(false)[3], 0);
});

test("(Dec 11 06:20) a line that runs into what was taken and comes out the far side is drawn through it; a line with no partner just ends", () => {
  const W = 200, H = 60;
  const run = (partner: boolean) => {
    const d = new Uint8ClampedArray(W * H * 4), gone = new Uint8Array(W * H), set: number[] = [];
    const ink = (x: number, y: number) => { const o = 4 * (y * W + x); d[o] = 10; d[o + 1] = 10; d[o + 2] = 10; d[o + 3] = 255; };
    for (let y = 28; y <= 32; y += 1) { for (let x = 0; x < 60; x += 1) ink(x, y); if (partner) for (let x = 140; x < W; x += 1) ink(x, y); }   // the ground line, cut by the head
    for (let y = 5; y < 55; y += 1) for (let x = 60; x < 140; x += 1) { const o = 4 * (y * W + x); gone[y * W + x] = 1; set.push(o); }   // the head taken off: empty
    const soft = bridgeLines(d, W, H, set, gone); for (const { p, a } of soft) d[4 * p + 3] = Math.round(255 * a);
    return [d[4 * (30 * W + 100) + 3], d[4 * (15 * W + 100) + 3]];
  };
  const [line, above] = run(true); assert.equal(line, 255, "the line goes on through"); assert.equal(above, 0, "nothing else is drawn");
  assert.equal(run(false)[0], 0, "no partner on the far side: nothing invented");
});

test("(Dec 11 06:40) a cannon sticking out into the air leaves paper, never a wedge of the mount's colour; a bite in the drawing is closed", () => {
  const W = 160, H = 80;
  const d = new Uint8ClampedArray(W * H * 4), gone = new Uint8Array(W * H), set: number[] = [];
  const paint = (x: number, y: number, c: readonly number[]) => { const o = 4 * (y * W + x); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
  for (let y = 10; y < 70; y += 1) for (let x = 0; x < 60; x += 1) paint(x, y, [110, 120, 60]);   // the turret
  const take = (x: number, y: number) => { const o = 4 * (y * W + x); d[o + 3] = 0; gone[y * W + x] = 1; set.push(o); };
  for (let y = 30; y < 46; y += 1) for (let x = 50; x < 150; x += 1) take(x, y);   // the cannon: its root 10 px into the turret, the rest in the air
  for (let y = 15; y < 25; y += 1) for (let x = 20; x < 30; x += 1) take(x, y);   // a bite Meta took out of the turret
  fillHidden(d, W, H, set, gone, () => false, false, 15);
  const a = (x: number, y: number) => d[4 * (y * W + x) + 3];
  assert.equal(a(100, 38), 0, "the air where the cannon was stays paper");
  assert.equal(a(80, 38), 0, "no wedge out of the mount");
  assert.equal(a(25, 20), 255, "the bite inside the turret is filled");
  assert.ok(Math.abs(d[4 * (20 * W + 25)] - 110) < 6, "with the turret's own colour");
});

test("(Dec 11 07:15) a deep bite the gun mount left in the turret front is closed straight across its mouth; the gun in the air stays paper", () => {
  const W = 200, H = 120;
  const d = new Uint8ClampedArray(W * H * 4), gone = new Uint8Array(W * H), set: number[] = [];
  const paint = (x: number, y: number, c: readonly number[]) => { const o = 4 * (y * W + x); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; };
  for (let y = 20; y < 100; y += 1) for (let x = 0; x < 100; x += 1) paint(x, y, [110, 120, 60]);   // the turret, its front at x = 99
  const take = (x: number, y: number) => { const o = 4 * (y * W + x); d[o + 3] = 0; gone[y * W + x] = 1; set.push(o); };
  for (let y = 35; y < 85; y += 1) for (let x = 55; x < 100; x += 1) take(x, y);    // the mount: a bite 50 high, 45 deep - far past any closing
  for (let y = 52; y < 68; y += 1) for (let x = 100; x < 190; x += 1) take(x, y);   // the barrel out in the air
  fillHidden(d, W, H, set, gone, () => false, false, 15);
  const a = (x: number, y: number) => d[4 * (y * W + x) + 3];
  assert.equal(a(75, 60), 255, "the bite is the turret again");
  assert.equal(a(75, 40), 255, "all of it");
  assert.equal(a(150, 60), 0, "the air where the barrel was stays paper");
});

test("(Dec 11 07:30) a loose piece of the thing's own colour left beside it goes with it; a second thing as big as it stays", () => {
  const W = 120, H = 60, OLIVE = [110, 120, 60];
  const run = (size: number) => {
    const d = new Uint8ClampedArray(W * H * 4), set: number[] = [];
    for (let y = 10; y < 50; y += 1) for (let x = 10; x < 90; x += 1) set.push(4 * (y * W + x));   // what was taken (3200 px): empty now
    for (let y = 15; y < 15 + size; y += 1) for (let x = 20; x < 20 + size; x += 1)   // (left inside where it was)
      { const o = 4 * (y * W + x); d[o] = OLIVE[0]; d[o + 1] = OLIVE[1]; d[o + 2] = OLIVE[2]; d[o + 3] = 255; }
    eraseCrumbs(d, W, H, set, 0, (o) => d[o] === OLIVE[0] && d[o + 1] === OLIVE[1]);
    return d[4 * (16 * W + 21) + 3];
  };
  assert.equal(run(8), 0, "an olive scrap of 64 px goes");
  assert.equal(run(30), 255, "a thing of 900 px stays");
});
