// (Dec 8, Arthur: "the edits need to actually look good") the recolour keeps the thing's lines; the edge is the drawing's own line
import { test } from "node:test";
import assert from "node:assert/strict";
import { lookColour } from "./putThing.ts";

const px = (rgba: number[][]) => { const d = new Uint8Array(4 * rgba.length); rgba.forEach((c, k) => d.set(c, 4 * k)); return d; };
const at = (out: [number, number, number, number][], i: number) => out.find((o) => o[0] === 4 * i)?.slice(1) ?? null;

test("a blue cap goes yellow: its fill gets the colour, its black line and the black head beside it stay, the soft step stays soft", () => {
  const blue = [0, 120, 215, 255], line = [10, 15, 30, 255], head = [0, 0, 0, 255], soft = [5, 68, 122, 255], red = [240, 20, 20, 255];
  const d = px([...Array(30).fill(blue), ...Array(10).fill(line), ...Array(10).fill(head), soft, red, [0, 0, 0, 0]]);
  const out = lookColour(d, Array.from({ length: 53 }, (_, k) => 4 * k), [255, 210, 0]);
  assert.deepEqual(at(out, 0), [255, 210, 0], "the fill is his colour");
  assert.equal(at(out, 35), null, "the cap's line stays its line");
  assert.equal(at(out, 45), null, "the black head beside it stays black");
  const s = at(out, 50)!; assert.ok(s[0] > 100 && s[0] < 200 && s[2] < 30, `the soft step is between line and yellow: ${s}`);
  assert.equal(at(out, 51), null, "another thing's colour in the squares stays");
  assert.equal(at(out, 52), null, "an empty pixel stays empty");
});

test("a thing that is all dark ink (a stick figure's arm) is its lines: all of it gets the colour", () => {
  const d = px(Array(40).fill([12, 12, 12, 255]));
  const out = lookColour(d, Array.from({ length: 40 }, (_, k) => 4 * k), [230, 20, 20]);
  assert.equal(out.length, 40); assert.deepEqual(out[0].slice(1), [230, 20, 20]);
});

// (a picture: W x H, empty paper; a black round head; a blue cap with a dark line on its top half)
const W = 200, H = 200, cx = 100, cy = 120, r = 50;
const capPic = () => { const d = new Uint8Array(4 * W * H), cap: number[] = [];
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x), e = Math.hypot(x - cx, y - cy);
    if (y < 112 && e < 58) { d.set(e > 54 || (y > 108) ? [10, 15, 30, 255] : [0, 120, 215, 255], i); if (x < 150) cap.push(i); }   // (the outline misses the cap's right tip)
    else if (e < r) d.set([0, 0, 0, 255], i); }
  return { d, cap }; };

test("taking a cap off: no bit of it is left (its line, its tip the outline missed), and the head under it is round again, not cut flat", async () => {
  const { lookErase, lookUnder } = await import("./putThing.ts");
  const { d, cap } = capPic(), gone = lookErase(d, cap, W, 24), under = lookUnder(d, gone, W);
  for (const i of gone) d.fill(0, i, i + 4); for (const [i, R, G, B, A] of under) d.set([R, G, B, A], i);
  let blue = 0, round = 0, roundAll = 0, outside = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x), e = Math.hypot(x - cx, y - cy);
    if (d[i + 3] > 0 && d[i + 2] > 100) blue += 1;
    if (e < r - 3) { roundAll += 1; if (d[i + 3] > 200 && d[i] + d[i + 1] + d[i + 2] < 60) round += 1; }
    if (e > r + 3 && d[i + 3] > 40) outside += 1; }
  assert.equal(blue, 0, "no blue left");
  assert.ok(round / roundAll > 0.98, `the head is whole and round: ${round} of ${roundAll}`);
  assert.ok(outside < 30, `nothing left round the head where the cap was: ${outside} pixels`);
});

test("recolour: a pocket of the thing's colour the outline missed (a long bit of a leg) gets the colour too; a much bigger same-colour thing joined to it does not", () => {
  // (a red leg 400 px long: the outline has its two ends, not its middle 120 px. Joined to it all along, a red block 60 px tall and 700 wide.)
  const w = 700, h = 63, d = new Uint8Array(4 * w * h), set: number[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = 4 * (y * w + x); if (x < 400 || y >= 3) d.set([230, 20, 20, 255], i); if (x < 400 && y < 3 && (x < 140 || x >= 260)) set.push(i); }
  const got = new Set(lookColour(d, set, [20, 200, 60], w, 24).map((o) => o[0]));
  let far = 0; for (let x = 0; x < w; x += 1) for (let y = 30; y < h; y += 1) if (got.has(4 * (y * w + x))) far += 1;
  assert.equal(far, 0, "the big joined block stays its colour past the 24 px edge");
  const d2 = new Uint8Array(4 * w * 3), set2: number[] = []; for (let x = 0; x < 400; x += 1) for (let y = 0; y < 3; y += 1) { const i = 4 * (y * w + x); d2.set([230, 20, 20, 255], i); if (x < 140 || x >= 260) set2.push(i); }
  const got2 = new Set(lookColour(d2, set2, [20, 200, 60], w, 24).map((o) => o[0])); let mid2 = 0; for (let x = 140; x < 260; x += 1) for (let y = 0; y < 3; y += 1) if (got2.has(4 * (y * w + x))) mid2 += 1;
  assert.equal(mid2, 360, "the missed middle of the leg is coloured whole");
});

test("recolour: the bag's faint pink blur just past its dark line gets the colour too; a solid same-colour block past the line does not", () => {
  // (a red bag x 0..59, its dark line x 60..62; past it: a faint pink smudge x 63..66 rows 0..9 (small), and a solid red block x 63..120 rows 20..59)
  const w = 130, h = 60, d = new Uint8Array(4 * w * h), set: number[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = 4 * (y * w + x);
    if (x < 60) { d.set([230, 20, 20, 255], i); set.push(i); } else if (x < 63) { d.set([20, 10, 10, 255], i); set.push(i); }
    else if (x < 67 && y < 10) d.set([245, 190, 190, 255], i); else if (y >= 20 && x <= 120) d.set([230, 20, 20, 255], i); }
  const got = new Set(lookColour(d, set, [30, 170, 75], w, 24).map((o) => o[0]));
  assert.ok(got.has(4 * (5 * w + 64)), "the pink smudge is coloured");
  let block = 0; for (let y = 20; y < h; y += 1) for (let x = 63; x <= 120; x += 1) if (got.has(4 * (y * w + x))) block += 1;
  assert.equal(block, 0, "the solid red block past the line stays red");
});
