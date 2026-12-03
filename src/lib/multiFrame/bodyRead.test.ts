// The body reader on drawn stick figures (no pictures, no AI): the hands and feet are where they were drawn, and an arm stays the same arm.
import test from "node:test";
import assert from "node:assert/strict";
import { bodyStory, lensOf, linesOf, posesOn, type Pose } from "./bodyRead.ts";
import { meansAdd } from "./meansAdd.ts";

const W = 992, H = 560, R = 34;
type P = readonly [number, number];
const paper = () => new Uint8Array(W * H * 3).fill(255);
const line = (g: Uint8Array, a: P, b: P, w: number, c: readonly number[]) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])); for (let k = 0; k <= n; k += 1) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; for (let v = -w; v <= w; v += 1) for (let u = -w; u <= w; u += 1) if (u * u + v * v <= w * w) { const X = Math.round(x + u), Y = Math.round(y + v); if (X >= 0 && Y >= 0 && X < W && Y < H) for (let e = 0; e < 3; e += 1) g[3 * (Y * W + X) + e] = c[e]; } } };
/** head, hips, then elbow + hand twice, knee + foot twice; swing = -1..1 */
const man = (x: number, swing: number) => { const head: P = [x, 130], neck: P = [x, 130 + 1.3 * R], hips: P = [x, 130 + 4.6 * R], at = (p: P, turn: number, l: number): P => [p[0] + Math.sin(turn) * l * R, p[1] + Math.cos(turn) * l * R];
  const e1 = at(neck, -0.5 - 0.5 * swing, 1.9), h1 = at(e1, -0.1 - 0.5 * swing, 2), e2 = at(neck, 0.6 + 0.3 * swing, 1.9), h2 = at(e2, 1.2 + 0.3 * swing, 2), k1 = at(hips, 0.5 * swing, 2.4), f1 = at(k1, 0.5 * swing - 0.2, 2.5), k2 = at(hips, -0.5 * swing, 2.4), f2 = at(k2, -0.5 * swing - 0.2, 2.5); return { head, neck, hips, e1, h1, e2, h2, k1, f1, k2, f2 }; };
const draw = (m: ReturnType<typeof man>, c: readonly number[], more?: (g: Uint8Array) => void) => { const g = paper(); line(g, [10, 520], [980, 518], 3, c); more?.(g); line(g, m.head, m.head, R, c); for (const [a, b] of [[m.head, m.neck], [m.neck, m.hips], [m.neck, m.e1], [m.e1, m.h1], [m.neck, m.e2], [m.e2, m.h2], [m.hips, m.k1], [m.k1, m.f1], [m.hips, m.k2], [m.k2, m.f2]] as [P, P][]) line(g, a, b, 3, c); return g; };
const read = (g: Uint8Array, m: ReturnType<typeof man>, c: readonly number[]): Pose[] => { const hd = [m.head[0], m.head[1], R] as const; return posesOn(linesOf(g, H, [c], R, hd), hd, lensOf(1.3, 3.3, 1.95, 2.45), null); };
const off = (J: Float64Array, j: number, p: P) => Math.hypot(J[2 * j] - p[0], J[2 * j + 1] - p[1]) / R;

test("hands and feet are found on one picture, in black and in grey", () => {
  for (const c of [[0, 0, 0], [124, 124, 124]]) { const m = man(400, 0.8), J = read(draw(m, c), m, c)[0]?.J; assert.ok(J); for (const p of [m.h1, m.h2]) assert.ok(Math.min(off(J, 5, p), off(J, 7, p)) < 0.5, "hand"); for (const p of [m.f1, m.f2]) assert.ok(Math.min(off(J, 9, p), off(J, 11, p)) < 0.5, "foot"); }
});
test("a grey man in front of a blue-grey machine with black outlines: his legs, not the machine's", () => {
  const c = [124, 124, 124], m = man(400, 0.6), g = draw(m, c, (o) => { for (const x of [250, 560]) { line(o, [x, 300], [x + 20, 510], 14, [0, 0, 0]); line(o, [x, 300], [x + 20, 510], 10, [96, 122, 138]); } }), J = read(g, m, c)[0]?.J; assert.ok(J); for (const p of [m.f1, m.f2]) assert.ok(Math.min(off(J, 9, p), off(J, 11, p)) < 0.6, "foot");
});
test("legs that swing past each other keep their names through the clip", () => {
  const c = [0, 0, 0], ms = Array.from({ length: 16 }, (_, i) => man(300 + 9 * i, Math.cos(i / 2.6))), st = bodyStory(ms.map((m) => read(draw(m, c), m, c)), R); let same = 0, other = 0;
  ms.forEach((m, i) => { const J = st[i]; assert.ok(J); if (Math.hypot(m.f1[0] - m.f2[0], m.f1[1] - m.f2[1]) < 1.2 * R) return; if (off(J, 9, m.f1) < off(J, 9, m.f2)) same += 1; else other += 1; }); assert.ok(same === 0 || other === 0, `${same} / ${other}`);
});
test("drawing always adds (paint along a leg is told by the server: alongLimb.test.ts); Fill poured into him is him", () => {
  const m = man(400, 0.5), g = draw(m, [0, 0, 0]), seen = { width: W, height: H, data: new Uint8ClampedArray(W * H * 4) }; for (let q = 0; q < W * H; q += 1) { for (let e = 0; e < 3; e += 1) seen.data[4 * q + e] = g[3 * q + e]; seen.data[4 * q + 3] = 255; }
  const paint = (...l: [P, P, number][]) => { const o = paper(); for (const [a, b, w] of l) line(o, a, b, w, [0, 0, 255]); let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (o[3 * (y * W + x)] < 9) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8ClampedArray(4 * w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (o[3 * ((y + y0) * W + x + x0)] < 9) data.set([0, 0, 255, 255], 4 * (y * w + x)); return { x: x0, y: y0, w, h, data }; };
  assert.equal(meansAdd(seen, paint([m.hips, m.k1, 6], [m.k1, m.f1, 6]), []), true);
  { const k = seen.width, data = new Uint8ClampedArray(4 * k * H); const st = [Math.round(m.head[1]) * W + Math.round(m.head[0])], got = new Uint8Array(W * H); while (st.length) { const q = st.pop()!; if (got[q] || seen.data[4 * q] > 100) continue; got[q] = 1; data[4 * q + 3] = 255; st.push(q - 1, q + 1, q - W, q + W); } assert.equal(meansAdd(seen, { x: 0, y: 0, w: W, h: H, data }, []), false); }
  const f: P = [m.f1[0], 512]; assert.equal(meansAdd(seen, paint([f, [f[0] - 34, 514], 7], [[f[0], 502], [f[0] - 26, 506], 7]), []), true);
});
