// (Dec 7 16:42, Arthur, with his crazy pencil shape filled by the fill tool and a blue pixel outline filled black: "Anything in a pixel
// outline, I want to change ... Everything in there, pixel by pixel, right, gets changed, erased, colored ... my goal is simplicity.")
// THE EDIT = THE FILL TOOL: inside the blue pixel outline (Meta's answer in 4 x 4 squares, as V1FixBar draws it) every pixel changes;
// outside it nothing does. These tests fail the moment any extra rule keeps a pixel inside, or touches one outside.
process.env.MF_PUT_LOOK = "0";   // (these check the Dec 7 every-pixel edit, kept as the switch MF_PUT_LOOK=0; the new look (Dec 8) is checked in lookColour/fillAround tests)
import { test } from "node:test";
import assert from "node:assert/strict";
import { putThing } from "./putThing.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 200, H = 160;
const pic = () => ({ width: W, height: H, data: new Uint8Array(W * H * 4) });
const put = (p: ReturnType<typeof pic>, x: number, y: number, c: readonly number[], a = 255) => { const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = a; };
// (a crazy shape: a wobbly blob with arms and a hook, like his pencil drawing)
const crazy = (x: number, y: number) => { const dx = x - 100, dy = y - 80, r = Math.hypot(dx, dy), t = Math.atan2(dy, dx);
  return r < 38 + 14 * Math.sin(5 * t) + 6 * Math.cos(3 * t) || (Math.abs(y - 30) < 5 && x > 100 && x < 170) || (Math.abs(x - 165) < 5 && y > 30 && y < 70); };
// (Meta's answer for it, half size, x0 y0 = 10 20 - put on odd places so the squares do not line up with the shape)
const maskOf = (inside: (x: number, y: number) => boolean): HalfMask => { const x0 = 11, y0 = 5, w = 80, h = 70, m = new Uint8Array(w * h); let c = 0;
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) if (inside(2 * (x0 + u), 2 * (y0 + v))) { m[v * w + u] = 1; c += 1; }
  return { x0, y0, w, h, m, count: c }; };
// (inside the blue outline: the 4 x 4 square of the picture pixel has one of Meta's cells on - the outline is drawn round exactly these)
// (the edit reaches 2 px into the blue line, which is drawn on the squares just outside: the thing's soft edge under it goes too, no ghost ring)
const inOutline = (hm: HalfMask, x: number, y: number) => { for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (inSquare(hm, x + dx, y + dy)) return true; return false; };
const inSquare = (hm: HalfMask, x: number, y: number) => { const cu = (x - 2 * hm.x0) >> 2, cv = (y - 2 * hm.y0) >> 2; if (x < 2 * hm.x0 || y < 2 * hm.y0) return false;
  for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const u = 2 * cu + a, v = 2 * cv + b; if (u < hm.w && v < hm.h && hm.m[v * hm.w + u]) return true; } return false; };
// (a busy picture: stripes everywhere, the crazy shape in green with a black line round it, a black leg crossing it)
const scene = () => { const p = pic();
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) put(p, x, y, (x >> 3) % 2 ? [200, 60, 60] : [60, 60, 200]);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (crazy(x, y)) put(p, x, y, crazy(x - 3, y) && crazy(x + 3, y) && crazy(x, y - 3) && crazy(x, y + 3) ? [60, 160, 60] : [10, 10, 10]);
  for (let y = 0; y < H; y += 1) for (let x = 40; x < 44; x += 1) put(p, x + (y >> 2), y, [10, 10, 10]);
  return p; };

test("his crazy shape erased: every pixel inside the blue outline goes - the shape, its line, the leg across it, what is behind it - and not one pixel outside changes", () => {
  const p = scene(), hm = maskOf(crazy), before = new Uint8Array(p.data);
  putThing(p, hm, null, false, null);
  let inside = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x);
    if (inOutline(hm, x, y)) { inside += 1; assert.equal(p.data[i + 3], 0, `${x},${y} inside the outline was not erased`); }
    else assert.deepEqual([...p.data.slice(i, i + 4)], [...before.slice(i, i + 4)], `${x},${y} outside the outline changed`); }
  assert.ok(inside > 3000, `only ${inside} pixels inside`);
});

test("his crazy shape recoloured red: EVERY drawn pixel inside the outline is exactly his red - its black line too - and not one pixel outside changes", () => {
  const p = pic(); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (crazy(x, y)) put(p, x, y, crazy(x - 3, y) && crazy(x + 3, y) && crazy(x, y - 3) && crazy(x, y + 3) ? [60, 160, 60] : [10, 10, 10], 255);
  for (let x = 20; x < 180; x += 1) put(p, x, 150, [10, 10, 10], 120);   // (a soft line below it, outside)
  const hm = maskOf(crazy), before = new Uint8Array(p.data);
  putThing(p, hm, [200, 30, 30], false, null);
  let red = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x);
    if (!inOutline(hm, x, y)) { assert.deepEqual([...p.data.slice(i, i + 4)], [...before.slice(i, i + 4)], `${x},${y} outside the outline changed`); continue; }
    if (before[i + 3] === 0) { assert.equal(p.data[i + 3], 0, `empty ${x},${y} was painted`); continue; }
    assert.deepEqual([...p.data.slice(i, i + 4)], [200, 30, 30, before[i + 3]], `${x},${y} is not his red`); red += 1; }
  assert.ok(red > 3000, `only ${red} pixels coloured`);
});

test("a thing in several pieces (more than one circle): all of every piece inside its outline goes", () => {
  const two = (x: number, y: number) => Math.hypot(x - 60, y - 60) < 20 || Math.hypot(x - 140, y - 100) < 25;
  const p = pic(); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) put(p, x, y, two(x, y) ? [240, 200, 0] : [255, 255, 255]);
  const hm = maskOf(two); putThing(p, hm, null, false, null);
  let both = [0, 0]; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (inOutline(hm, x, y)) { assert.equal(p.data[4 * (y * W + x) + 3], 0, `${x},${y} inside the outline is left`); both[x < 100 ? 0 : 1] += 1; }
  assert.ok(both[0] > 1000 && both[1] > 1500, `both pieces are inside the outline: ${both}`);
});

test("mirrored picture: the same squares, mirrored - still nothing outside them", () => {
  const p = scene(), hm = maskOf(crazy), before = new Uint8Array(p.data);
  putThing(p, hm, null, true, null);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const i = 4 * (y * W + x), inside = inOutline(hm, W - 1 - x, y);
    if (inside) assert.equal(p.data[i + 3], 0, `${x},${y} inside was not erased`); else assert.deepEqual([...p.data.slice(i, i + 4)], [...before.slice(i, i + 4)], `${x},${y} outside changed`); }
});
