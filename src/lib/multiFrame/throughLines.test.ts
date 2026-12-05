// (Dec 5 night) lines of the same ink that run through the thing stay; hair-thin lines hanging off the thing are not the thing
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Half, HalfMask } from "./pieceTrack.ts";
import { halfThick, throughLines, trimThin } from "./throughLines.ts";

const W = 200, H = 160;
function scene(draw: (x: number, y: number) => "bar" | "ink" | null): { pic: Half; bar: HalfMask } {
  const rgb = new Uint8Array(3 * W * H).fill(255), m = new Uint8Array(W * H); let n = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const k = draw(x, y); if (!k) continue; rgb[3 * (y * W + x)] = rgb[3 * (y * W + x) + 1] = rgb[3 * (y * W + x) + 2] = 0; if (k === "bar") { m[y * W + x] = 1; n += 1; } }
  return { pic: { w: W, h: H, rgb }, bar: { x0: 0, y0: 0, w: W, h: H, m, count: n } };
}
const inBar = (x: number, y: number) => x >= 40 && x < 160 && y >= 70 && y < 82;   // (the thing: a black bar, 120 x 12)

test("a leg that crosses the bar stays black; the bar is cut only where the leg runs", () => {
  const leg = (x: number, y: number) => Math.abs(x - (100 + (y - 76) * 0.3)) <= 1.6 && y >= 20 && y < 140;
  const { pic, bar } = scene((x, y) => (inBar(x, y) ? "bar" : leg(x, y) ? "ink" : null));
  const got = throughLines(pic, bar); let cutOnLeg = 0, cut = 0;
  for (let y = 70; y < 82; y += 1) for (let x = 40; x < 160; x += 1) if (!got.m[y * W + x]) { cut += 1; if (Math.abs(x - (100 + (y - 76) * 0.3)) <= 4) cutOnLeg += 1; }
  assert.ok(cut >= 30 && cut <= 110, `a strip of the bar is left as it is (${cut} px)`);
  assert.equal(cutOnLeg, cut, "only where the leg runs");
});

test("an arm that only ENDS at the bar changes nothing", () => {
  const arm = (x: number, y: number) => Math.abs(x - 60) <= 1.6 && y >= 20 && y < 70;
  const { pic, bar } = scene((x, y) => (inBar(x, y) ? "bar" : arm(x, y) ? "ink" : null));
  assert.equal(throughLines(pic, bar), bar);
});

test("a red bar: black lines over it are not its ink, nothing is cut", () => {
  const { pic, bar } = scene((x, y) => (inBar(x, y) ? "bar" : Math.abs(x - 100) <= 1.6 ? "ink" : null));
  for (let i = 0; i < W * H; i += 1) if (bar.m[i]) { pic.rgb[3 * i] = 230; pic.rgb[3 * i + 1] = 30; pic.rgb[3 * i + 2] = 30; }
  assert.equal(throughLines(pic, bar), bar);
});

test("a hair-thin line hanging off the thing goes, the thing stays", () => {
  const m = new Uint8Array(W * H); let n = 0, armN = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const arm = Math.abs(y - 76) <= 1 && x >= 160 && x < 196; if (inBar(x, y) || arm) { m[y * W + x] = 1; n += 1; if (arm) armN += 1; } }
  const thing: HalfMask = { x0: 0, y0: 0, w: W, h: H, m, count: n }, r = Math.floor(0.6 * halfThick({ ...thing, m: m.map((v, i) => (inBar(i % W, (i / W) | 0) ? v : 0)) as Uint8Array, count: n - armN }));
  const got = trimThin(thing, r); let left = 0; for (let y = 74; y <= 78; y += 1) for (let x = 166; x < 196; x += 1) if (got.m[y * W + x]) left += 1;
  assert.equal(left, 0, "the arm is gone"); assert.ok(got.count >= 0.97 * (n - armN), "the bar is whole");
});
