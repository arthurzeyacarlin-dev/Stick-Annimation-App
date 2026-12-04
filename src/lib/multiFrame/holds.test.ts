import { test } from "node:test";
import assert from "node:assert/strict";
import { grown, holdsOf } from "./trackServer.ts";
import type { HalfMask } from "./pieceTrack.ts";

// (Dec 4, 20:30 review, Part 2) what Meta hands back on his own picture: his mark squashed to the model's size (a square kept when at least
// half covered), then to its grid (size / 4, kept when more than half covered), then stretched back to half size
const area = (m: Uint8Array, W: number, H: number, w2: number, h2: number, keep: (v: number) => boolean): Uint8Array => {
  const out = new Uint8Array(w2 * h2), f = 8;
  for (let j = 0; j < h2; j += 1) for (let i = 0; i < w2; i += 1) { let on = 0, n = 0;
    for (let b = 0; b < f; b += 1) for (let a = 0; a < f; a += 1) { const x = Math.floor(((i + (a + 0.5) / f) * W) / w2), y = Math.floor(((j + (b + 0.5) / f) * H) / h2); n += 1; on += m[y * W + x]; }
    if (keep(on / n)) out[j * w2 + i] = 1; }
  return out;
};
const metaEcho = (mark: HalfMask, W: number, H: number, size: number): HalfMask => {
  const full = new Uint8Array(W * H); for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) if (mark.m[y * mark.w + x]) full[(mark.y0 + y) * W + mark.x0 + x] = 1;
  const s = area(full, W, H, size, size, (v) => v >= 0.5), g = size / 4, grid = area(s, size, size, g, g, (v) => v > 0.5), back = new Uint8Array(W * H); let count = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (grid[Math.floor((y * g) / H) * g + Math.floor((x * g) / W)]) { back[y * W + x] = 1; count += 1; }
  return { x0: 0, y0: 0, w: W, h: H, m: back, count };
};
const line = (x0: number, y0: number, w: number, h: number): HalfMask => ({ x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h });
const W = 992, H = 558;   // (the pictures Meta reads: 992 wide, as in the review's table)

test("(Dec 4, step 3) a 4-pixel standing line holds at every model size, judged at Meta's own grain", () => {
  for (const size of [384, 512, 768, 1024]) {
    const grain = Math.ceil(Math.max(W, H) / (size / 4));
    // (where Meta's grid keeps the line at all on his picture)
    for (const x of [200, 201]) { const mark = line(x, 60, 4, 140), echo = metaEcho(mark, W, H, size);
      if (!echo.count) continue;
      assert.ok(holdsOf(mark, echo, grain) >= 0.5, `size ${size}, x ${x}: holds ${holdsOf(mark, echo, grain)}`); }
    // (where the line vanished on his picture: Meta's band on the picture next to it, one grid square wide)
    const mark = line(202, 60, 4, 140), next = line(200, 62, grain, 140);
    assert.ok(holdsOf(mark, metaEcho(mark, W, H, size).count ? metaEcho(mark, W, H, size) : undefined, grain, [next]) >= 0.5, `size ${size}: holds on the next picture`);
  }
});
test("(Dec 4, step 3) at 384 the old test threw a thin line away (the log's 'holds 0.04'); the new one keeps it", () => {
  const mark = line(400, 60, 4, 140), echo = metaEcho(mark, W, H, 384), grain = Math.ceil(W / 96);
  assert.ok(holdsOf(mark, echo, 0) < 0.5 || !echo.count, "old: thrown away");
  assert.ok(holdsOf(mark, echo.count ? echo : undefined, grain, [line(397, 60, grain, 140)]) >= 0.5, "new: kept");
});
test("(Dec 4, step 3) a thick thing behaves exactly as before; something else is still refused", () => {
  const box = line(300, 100, 120, 100), echo = metaEcho(box, W, H, 384), grain = Math.ceil(W / 96);
  assert.ok(holdsOf(box, echo, 0) >= 0.7 && holdsOf(box, echo, grain) >= holdsOf(box, echo, 0) && holdsOf(box, echo, grain) >= 0.99, `${holdsOf(box, echo, 0)} ${holdsOf(box, echo, grain)}`);
  assert.ok(holdsOf(box, line(600, 100, 120, 100), grain) < 0.5, "Meta on another thing: not held");
  assert.equal(holdsOf(box, undefined, grain), 0);
});
test("grown: a pixel grows into a square of 2r+1", () => {
  const g = grown(line(10, 10, 1, 1), 2); assert.equal(g.count, 25); assert.equal(g.x0, 8); assert.equal(g.w, 5);
});
