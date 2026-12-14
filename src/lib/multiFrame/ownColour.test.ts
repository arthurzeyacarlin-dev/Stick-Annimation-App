// (Dec 10) a piece of the thing that is still there, in colours nothing else has, is still the thing (ownColour.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { ownColourPieces, ownColours } from "./ownColour.ts";

const W = 200, H = 120;
const pic = () => ({ w: W, h: H, rgb: new Uint8Array(W * H * 3).fill(255) });
const rect = (p: { rgb: Uint8Array }, x0: number, y0: number, x1: number, y1: number, c: readonly [number, number, number]) => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const k = 3 * (y * W + x); p.rgb[k] = c[0]; p.rgb[k + 1] = c[1]; p.rgb[k + 2] = c[2]; } };
const mask = (x0: number, y0: number, x1: number, y1: number) => { const w = x1 - x0 + 1, h = y1 - y0 + 1; return { x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h }; };
const GREEN = [80, 160, 50] as const, BLACK = [0, 0, 0] as const;
const has = (m: { x0: number; y0: number; w: number; h: number; m: Uint8Array }, X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };

/** two green bunches; from picture 3 on the right one is carried away - and Meta's answer holds the left one only */
const clip = () => { const pics = [0, 1, 2, 3, 4, 5].map((i) => { const p = pic(); rect(p, 20, 40, 49, 79, GREEN); const dx = i >= 3 ? 6 * (i - 2) : 0; rect(p, 120 + dx, 40, 149 + dx, 79, GREEN); rect(p, 90, 10, 93, 110, BLACK); return p; });
  const st = new Map(pics.map((_, i) => { if (i < 3) { const m = mask(20, 40, 149, 79); for (let y = 0; y < m.h; y += 1) for (let x = 30; x < 100; x += 1) m.m[y * m.w + x] = 0; m.count = 2400; return [i, m] as const; } return [i, mask(20, 40, 49, 79)] as const; }));
  return { pics, st }; };

test("the piece Meta let go of is taken with the thing again, where it is now", async () => {
  const { pics, st } = clip(), ch = await ownColourPieces(st, 0, 6, async (i) => pics[i]);
  assert.deepEqual(ch, [3, 4, 5]);
  assert.ok(has(st.get(5)!, 140 + 18, 60), "the carried bunch, where it is on picture 5"); assert.ok(has(st.get(5)!, 30, 60), "Meta's own answer stays");
  assert.ok(!has(st.get(5)!, 91, 60), "the black line is not the thing");
});

test("a thing without colours of its own is left exactly as it is", async () => {
  const { pics, st } = clip(); for (const p of pics) rect(p, 160, 90, 199, 119, GREEN);   // (the same green stands elsewhere on his picture too)
  const before = new Map(st); assert.equal(ownColours(pics[0], st.get(0)!), null);
  assert.deepEqual(await ownColourPieces(st, 0, 6, async (i) => pics[i]), []); for (const [i, m] of before) assert.equal(st.get(i), m);
});

test("a picture Meta has no answer for gets none", async () => {
  const { pics, st } = clip(); st.delete(4); await ownColourPieces(st, 0, 6, async (i) => pics[i]); assert.equal(st.has(4), false);
});

test("a crumb at the edge: only a rub-out takes it", async () => {
  const mk = () => { const pics = [0, 1].map(() => { const p = pic(); rect(p, 20, 40, 49, 79, GREEN); return p; }); rect(pics[1], 50, 50, 53, 55, GREEN);   // (24 px that Meta's outline left out on picture 1)
    return { pics, st: new Map([[0, mask(20, 40, 49, 79)], [1, mask(20, 40, 49, 79)]]) }; };
  const a = mk(); assert.deepEqual(await ownColourPieces(a.st, 0, 2, async (i) => a.pics[i], false), []);
  const b = mk(); assert.deepEqual(await ownColourPieces(b.st, 0, 2, async (i) => b.pics[i], true), [1]); assert.ok(has(b.st.get(1)!, 52, 52));
});
