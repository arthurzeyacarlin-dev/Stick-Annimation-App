// (Nov 29) Multi-Frame works on what he SEES, and a thing is found by its own pixels - also when it is dimmed or in pieces.
import assert from "node:assert/strict";
import { test } from "node:test";
import { seenBacking, seenCopy, seenOnPage } from "./seenOnPage.ts";
import { understand } from "../ai/v1Animator/v1FixFrames.ts";
import { applyRecolor, rubPart } from "../ai/v1Animator/v1FixVersion.ts";

type Pic = { width: number; height: number; data: Uint8ClampedArray };
const W = 240, H = 160;
const blank = (): Pic => ({ width: W, height: H, data: new Uint8ClampedArray(W * H * 4) });
const rect = (p: Pic, x: number, y: number, w: number, h: number, c: readonly number[]) => { for (let Y = y; Y < y + h; Y += 1) for (let X = x; X < x + w; X += 1) { const i = (Y * W + X) * 4; p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = c[3] ?? 255; } };
const at = (p: Pic, x: number, y: number) => Array.from(p.data.slice((y * W + x) * 4, (y * W + x) * 4 + 4));
const paint = (x: number, y: number, w: number, h: number, c: readonly number[]) => { const data = new Uint8ClampedArray(w * h * 4); for (let q = 0; q < data.length; q += 4) { data[q] = c[0]; data[q + 1] = c[1]; data[q + 2] = c[2]; data[q + 3] = 255; } return { x, y, w, h, data }; };
// (a box with a black outline, 3 thick)
const boxed = (p: Pic, x: number, y: number, w: number, h: number, c: readonly number[]) => { rect(p, x - 3, y - 3, w + 6, h + 6, [0, 0, 0]); rect(p, x, y, w, h, c); };

test("a light colour kept as see-through dark ink is read as the light colour; only what was changed is written back", () => {
  const p = blank(); rect(p, 40, 40, 100, 60, [0, 0, 0, 64]);   // light grey, the way the AI's pictures keep it
  const s = seenOnPage(p);
  assert.deepEqual(at(s.pic, 90, 70), [191, 191, 191, 255], "inside: what he sees on the white page");
  assert.deepEqual(at(s.pic, 40, 70), [0, 0, 0, 64], "its rim is left as it is");
  s.pic.data.set([200, 30, 30, 255], (70 * W + 90) * 4);
  assert.equal(s.back(), 1, "one pixel was changed");
  assert.deepEqual(at(p, 90, 70), [200, 30, 30, 255]); assert.deepEqual(at(p, 91, 70), [0, 0, 0, 64], "the rest keeps its bytes");
});

test("a light-grey wall kept as see-through ink is understood and gets exactly his colour", () => {
  const p = blank(); boxed(p, 60, 30, 120, 100, [0, 0, 0, 91]);   // seen: 164 grey
  const u = understand(seenCopy(p), paint(70, 40, 100, 80, [220, 30, 30]));
  assert.ok(u && u.kind === "recolour", "understood: this thing gets a colour");
  const s = seenOnPage(p); assert.ok(applyRecolor(s.pic, u!.recolor, false) > 0); s.back();
  assert.deepEqual(at(p, 120, 80), [220, 30, 30, 255], "its flat fill is his red, solid");
  assert.deepEqual(at(p, 58, 80).slice(0, 3), [0, 0, 0], "the outline stays black");
});

test("a coloured thing under dust is still the thing: it gets his colour as much as it shows through, the dust stays", () => {
  const a = blank(); boxed(a, 60, 40, 120, 80, [70, 120, 50]);
  const u = understand(a, paint(70, 50, 100, 60, [30, 90, 230]));
  assert.ok(u && u.kind === "recolour" && !u.recolor.grey, "understood by its colour");
  // the same thing, all of it dimmed: its green washed out towards grey (none of its own colours is on this picture)
  const b = blank(); rect(b, 20, 10, 200, 140, [150, 150, 150]); boxed(b, 60, 40, 120, 80, [118, 132, 112]);
  assert.ok(applyRecolor(b, u!.recolor, false) > 0, "found although it is dimmed");
  const [r, g, bl] = at(b, 120, 80);
  assert.ok(bl > g && bl > r, `bluish now (${r}, ${g}, ${bl})`);
  assert.ok(Math.abs(r + g + bl - (118 + 132 + 112)) < 40, "about as light as it was: the dust is still on it");
  assert.deepEqual(at(b, 30, 20).slice(0, 3), [150, 150, 150], "the dust beside it is untouched");
});

test("a grey thing blown to pieces: its pieces in other greys are the thing too; a patch with no outline (smoke) is not", () => {
  const a = blank(); boxed(a, 80, 30, 80, 100, [130, 130, 130]);
  const u = understand(a, paint(88, 38, 64, 84, [220, 30, 30]));
  assert.ok(u && u.kind === "recolour" && u.recolor.lined, "understood, and it is a thing drawn in outlines");
  // what is left of it, and rubble right beside it in a lighter and a darker grey; smoke of the wall's own grey further off
  const b = blank(); boxed(b, 100, 80, 60, 50, [130, 130, 130]); boxed(b, 70, 100, 24, 30, [165, 165, 165]); boxed(b, 166, 104, 24, 26, [104, 104, 104]);
  rect(b, 20, 20, 50, 40, [130, 130, 130]);
  assert.ok(applyRecolor(b, u!.recolor, false, { dx: 20, dy: 50 }) > 0);
  for (const [x, y] of [[130, 105], [82, 115], [178, 117]]) { const [r, g] = at(b, x, y); assert.ok(r > g + 60, `the piece at ${x}, ${y} is red (${at(b, x, y)})`); }
  assert.deepEqual(at(b, 45, 40).slice(0, 3), [130, 130, 130], "the smoke keeps its grey");
});

test("a part he rubbed out goes; where it lay on something the hole is closed with that, where it stuck out it is just gone", () => {
  // a brown door ON a grey wall
  const p = blank(); boxed(p, 60, 20, 120, 120, [150, 150, 150]); rect(p, 100, 80, 30, 60, [120, 70, 30]);
  const m = new Uint8Array(34 * 64).fill(1);
  assert.ok(rubPart(p, { x: 98, y: 78, w: 34, h: 60, m: m.subarray(0, 34 * 60) }, false, { dx: 0, dy: 0 }) > 0);
  const [r, g, b, al] = at(p, 115, 105);
  assert.ok(al === 255 && Math.abs(r - 150) < 12 && Math.abs(g - 150) < 12 && Math.abs(b - 150) < 12, `the door's place is wall now (${[r, g, b, al]})`);
  // a tip sticking out into the empty page
  const q = blank(); rect(q, 40, 70, 160, 16, [70, 90, 50]);
  assert.ok(rubPart(q, { x: 170, y: 64, w: 34, h: 28, m: new Uint8Array(34 * 28).fill(1) }, false, { dx: 0, dy: 0 }) > 0);
  assert.equal(at(q, 185, 78)[3], 0, "the tip is gone: empty page"); assert.deepEqual(at(q, 120, 78), [70, 90, 50, 255], "the rest of it is as it was");
});

test("over a background: the picture drawn on its white backing looks exactly as it does on the white page", () => {
  const p = blank(); boxed(p, 60, 30, 120, 100, [0, 0, 0, 91]);   // a light-grey wall, kept as see-through ink
  const backing = seenBacking(p), seen = seenCopy(p);
  const i = (80 * W + 120) * 4, a = p.data[i + 3] / 255;
  assert.equal(backing[i + 3], 255, "solid white under the wall");
  assert.equal(Math.round(p.data[i] * a + backing[i] * (1 - a)), seen.data[i], "ink over the backing = what he sees");
  assert.equal(backing[(10 * W + 10) * 4 + 3], 0, "nothing under the empty page");
  assert.equal(backing[(80 * W + 58) * 4 + 3], 0, "nothing under a solid line (it needs none)");
});

test("the background only comes through the open page around the drawing - like the Fill tool on the white page", async () => {
  const { pageCutout } = await import("./seenOnPage.ts");
  const p = blank();
  boxed(p, 40, 30, 60, 60, [0, 0, 0, 0]);         // a white thing (a shirt): its inside is empty page, closed by its outline
  boxed(p, 140, 30, 60, 60, [0, 0, 0, 91]);        // a light-grey wall (see-through ink)
  rect(p, 0, 120, W, 6, [0, 0, 0, 255]);          // the ground line
  const onWhite = (q: Pic, x: number, y: number, c: number) => { const i = (y * W + x) * 4, a = q.data[i + 3] / 255; return q.data[i + c] * a + 255 * (1 - a); };
  const before = [[70, 60], [170, 60], [36, 50], [10, 10], [100, 123]].map(([x, y]) => [0, 1, 2].map((c) => onWhite(p, x, y, c)));
  assert.ok(pageCutout(p) > 0);
  assert.deepEqual(at(p, 70, 60), [255, 255, 255, 255], "the white thing stays white: solid");
  assert.deepEqual(at(p, 170, 60), [164, 164, 164, 255], "the light wall is solid light grey");
  assert.equal(at(p, 10, 10)[3], 0, "the open page lets the background through");
  assert.equal(at(p, 120, 60)[3], 0, "between the two things too");
  // on the white page it looks exactly as before
  [[70, 60], [170, 60], [36, 50], [10, 10], [100, 123]].forEach(([x, y], k) => { for (let c = 0; c < 3; c += 1) assert.ok(Math.abs(onWhite(p, x, y, c) - before[k][c]) <= 2, `same look at ${x}, ${y}`); });
});

test("a one-pixel gap in an outline does not let the background in", async () => {
  const { pageCutout } = await import("./seenOnPage.ts");
  const p = blank(); boxed(p, 60, 30, 80, 60, [0, 0, 0, 0]);
  rect(p, 99, 27, 1, 3, [0, 0, 0, 0]);   // a 1-pixel gap in the top line
  pageCutout(p);
  assert.deepEqual(at(p, 100, 60), [255, 255, 255, 255], "still white inside");
});

test("a rubbed-out line is taken off by ITS OWN pixels on another picture - also where it bent outside his stroke", async () => {
  const { rubPart } = await import("../ai/v1Animator/v1FixVersion.ts");
  // his frame: a black line from x 60 to 140 at y 80; he rubbed out x 60..140, y 76..84
  const m = new Uint8Array(84 * 12).fill(1);
  // another picture: the same line has bent - its right end goes down to y 96, outside where he rubbed
  const p = blank(); rect(p, 60, 79, 60, 3, [0, 0, 0]); rect(p, 118, 79, 3, 18, [0, 0, 0]);
  rect(p, 150, 79, 30, 3, [200, 30, 30]);   // something else next to it (a red line): stays
  assert.ok(rubPart(p, { x: 58, y: 74, w: 84, h: 12, m }, false, { dx: 0, dy: 0 }, [0, 40]) > 0);
  assert.equal(at(p, 90, 80)[3], 0, "the line is gone");
  assert.equal(at(p, 119, 94)[3], 0, "where it bent too (outside his stroke)");
  assert.deepEqual(at(p, 160, 80), [200, 30, 30, 255], "the red line next to it stays");
});

test("rubbing out a foot never runs on into the whole body of the same colour", async () => {
  const { rubPart } = await import("../ai/v1Animator/v1FixVersion.ts");
  const p = blank(); rect(p, 100, 20, 4, 100, [0, 0, 0]); rect(p, 100, 118, 24, 4, [0, 0, 0]);   // a leg and its foot, one black line
  const m = new Uint8Array(30 * 12).fill(1);
  rubPart(p, { x: 98, y: 114, w: 30, h: 12, m }, false, { dx: 0, dy: 0 }, [0, 40]);
  assert.equal(at(p, 115, 119)[3], 0, "the foot is gone");
  assert.equal(at(p, 101, 40)[3], 255, "the leg well above it stays");
});

test("the editor's way (the picture never changed): a copy, and a white backing for the frame on the canvas, look the same", async () => {
  const { pageOutside, cutoutCopy, cutoutBacking } = await import("./seenOnPage.ts");
  const p = blank(); boxed(p, 40, 30, 60, 60, [0, 0, 0, 0]); boxed(p, 140, 30, 60, 60, [0, 0, 0, 91]);
  const before = new Uint8ClampedArray(p.data);
  const bits = pageOutside(p), copy = cutoutCopy(p.data, W, H, bits), backing = cutoutBacking(p.data, W, H, bits);
  assert.deepEqual(p.data, before, "the picture itself is not changed");
  const pix = (d: Uint8ClampedArray, x: number, y: number) => Array.from(d.slice((y * W + x) * 4, (y * W + x) * 4 + 4));
  assert.deepEqual(pix(copy, 70, 60), [255, 255, 255, 255], "white thing: solid white");
  assert.deepEqual(pix(copy, 170, 60), [164, 164, 164, 255], "light wall: solid");
  assert.equal(pix(copy, 10, 10)[3], 0, "open page: see-through");
  assert.deepEqual(pix(backing, 170, 60), [255, 255, 255, 255], "backing under the wall"); assert.equal(pix(backing, 10, 10)[3], 0, "none on the open page");
});
