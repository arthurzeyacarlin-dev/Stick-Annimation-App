// (Dec 9 night) a followed line that is taken off: where it ends on the wider thing it stands on, and what lies in front of it
import { test } from "node:test";
import assert from "node:assert/strict";
import { steadyLine, inkWidth } from "./lineEnd.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 120, H = 120, INK = [150, 150, 150] as const;
/** white paper; a grey pole (x 59..62, y 10..89) standing on a grey block (x 40..80, y 90..110); `bar`: a thin black bar across the pole (y 40..43) */
const picture = (bar = false): Half => { const rgb = new Uint8Array(W * H * 3).fill(255), set = (x: number, y: number, v: number) => { const k = 3 * (y * W + x); rgb[k] = v; rgb[k + 1] = v; rgb[k + 2] = v; };
  for (let y = 10; y <= 89; y += 1) for (let x = 59; x <= 62; x += 1) set(x, y, 150);
  for (let y = 90; y <= 110; y += 1) for (let x = 40; x <= 80; x += 1) set(x, y, 150);
  if (bar) for (let y = 40; y <= 43; y += 1) for (let x = 30; x <= 90; x += 1) set(x, y, 0);
  return { w: W, h: H, rgb }; };
/** the follower's answer: the pole, and with `bite` a piece of the block under it */
const answer = (bite = false): HalfMask => { const x0 = 52, y0 = 10, w = 18, h = 90, m = new Uint8Array(w * h); let count = 0;
  for (let y = 10; y <= 89; y += 1) for (let x = 59; x <= 62; x += 1) { m[(y - y0) * w + x - x0] = 1; count += 1; }
  if (bite) for (let y = 90; y <= 95; y += 1) for (let x = 55; x <= 66; x += 1) { m[(y - y0) * w + x - x0] = 1; count += 1; }
  return { x0, y0, w, h, m, count } as HalfMask; };
const rows = (p: HalfMask): number[] => { const ys: number[] = []; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { ys.push(p.y0 + v); break; } return ys; };

test("the pole's width is read from his picture", () => { assert.ok(inkWidth(picture(), answer(), INK) >= 1 && inkWidth(picture(), answer(), INK) <= 3); });

test("a bite into the block the pole stands on is taken out: the pole ends at the same place on every picture", async () => {
  const st = new Map<number, HalfMask>(); for (let i = 0; i < 20; i += 1) st.set(i, answer(i >= 5 && i <= 8));
  const r = await steadyLine(st, 0, async () => picture(), INK);
  const ends = [...r.st.values()].map((p) => Math.max(...rows(p)));
  assert.ok(Math.max(...ends) - Math.min(...ends) <= 1, `the pole's foot: ${ends.join(",")}`);
  assert.ok(Math.max(...ends) <= 90);
});

test("a black bar in front of the pole is not the pole: it stays out of the part", async () => {
  const st = new Map<number, HalfMask>(); for (let i = 0; i < 20; i += 1) st.set(i, answer());
  const r = await steadyLine(st, 0, async (i) => picture(i === 12 || i === 13), INK);
  for (const i of [12, 13]) { const ys = new Set(rows(r.st.get(i)!)); for (let y = 40; y <= 43; y += 1) assert.ok(!ys.has(y), `picture ${i}, row ${y}`); assert.ok(ys.has(20) && ys.has(70)); }
  assert.equal(r.st.get(3)!.count, r.st.get(4)!.count); assert.ok(r.st.get(3)!.count > r.st.get(12)!.count);   // (pictures with nothing in front of the pole keep all of it)
  assert.equal(r.front, 2);
});
