import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTracked, isInk, makeupOf, segment, stillBehind, type Half, type HalfMask } from "./pieceTrack.ts";

// white sky, a sloping black ground line, a grey shadow under it, and a blue pole standing in front of both
const W = 320, H = 240, lineAt = (x: number) => 110 - x * 0.04;
const scene = (shift: number, pole: boolean, sky = 255) => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    const d = y + shift - lineAt(x), v = d < -4 ? sky : d < 4 ? 8 : 225, i = (y * W + x) * 4, on = pole && x >= 150 && x < 174 && y > 50 && y < 190;
    data[i] = on ? 0 : v; data[i + 1] = on ? 119 : v; data[i + 2] = on ? 255 : v; data[i + 3] = 255;
  }
  return { width: W, height: H, data };
};
const half = (p: { data: Uint8ClampedArray }): Half => { const w = W / 2, h = H / 2, rgb = new Uint8Array(w * h * 3); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) for (let c = 0; c < 3; c += 1) rgb[(y * w + x) * 3 + c] = p.data[(2 * y * W + 2 * x) * 4 + c]; return { w, h, rgb } as Half; };
const pole: HalfMask = { x0: 75, y0: 25, w: 12, h: 70, m: new Uint8Array(12 * 70).fill(1) } as HalfMask;

test("(Dec 3, Arthur's trampoline leg) a thing taken off scenery: the shadow closes, the ground line runs through - also when the still place was made after the camera moved", () => {
  const own = half(scene(0, true)), mk = makeupOf(own, segment(own), pole);
  const other = scene(60, false), wrong = { data: other.data, ok: new Uint8Array(W * H).fill(1), width: W, height: H };   // (another spot lies there: grey where the sky is)
  for (const still of [null, wrong]) {
    const pic = scene(0, true); assert.ok(applyTracked(pic, pole, { to: null, mid: 120, mk }, false, still) > 2000);
    const at = (x: number, y: number) => pic.data[(y * W + x) * 4], mid = Math.round(lineAt(162));
    for (const [x, y, want] of [[162, 70, 255], [160, 90, 255], [162, 140, 225], [165, 170, 225]]) assert.ok(Math.abs(at(x, y) - want) < 16, `${x},${y} is ${at(x, y)}, should be ${want} (still ${still ? "wrong" : "none"})`);
    for (const x of [154, 162, 170]) assert.ok(at(x, Math.round(lineAt(x))) < 70, `the ground line at ${x} is ${at(x, Math.round(lineAt(x)))}, row ${mid}`);
    assert.ok(pic.data[(140 * W + 162) * 4 + 2] < 245, "no blue left");
  }
});

test("(Dec 3) the still place is only made of pictures that show the same spot", () => {
  const same = stillBehind([0, 0, 0, 60, 60].map((s) => ({ pic: scene(s, false), hm: null })))!;
  assert.ok(Math.abs(same.data[(150 * W + 20) * 4] - 225) < 5 && same.data[(60 * W + 20) * 4] === 255);
  assert.ok(!stillBehind([0, 90].map((s) => ({ pic: scene(s, false, 90), hm: null }))), "two other spots: nothing is known about what is behind");
});

test("(Dec 3, Arthur's claw joint) a thick grey area is no grey line", () => {
  const disc = (r: number): HalfMask => { const n = 2 * r + 1, m = new Uint8Array(n * n); for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) m[y * n + x] = (x - r) ** 2 + (y - r) ** 2 <= r * r ? 1 : 0; return { x0: 0, y0: 0, w: n, h: n, m } as HalfMask; };
  const stick = { x0: 0, y0: 0, w: 40, h: 6, m: new Uint8Array(240).fill(1) } as HalfMask;
  assert.equal(isInk({ label: { dark: true }, mid: 133 }, disc(6)), false);
  assert.equal(isInk({ label: { dark: true }, mid: 133 }, stick), true, "a grey arm is");
  assert.equal(isInk({ label: { dark: true }, mid: 20 }, disc(6)), true, "black stays as it was");
  assert.equal(isInk({ body: {}, mid: 133 }, disc(6)), true); assert.equal(isInk({ label: { dark: false }, mid: 133 }, stick), false);
});
