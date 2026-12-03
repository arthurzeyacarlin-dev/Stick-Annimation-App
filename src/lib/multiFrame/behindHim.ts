// (Dec 3 night, row 6b) A DRAWING ON THE SCENERY LIES BEHIND WHO WALKS IN FRONT OF IT. Where his drawing goes the scenery is known without the man: the middle
// of several pictures, each slid to its place, those parts left out where he is read. On every picture what differs from that and hangs on him is him: there
// the drawing is left out. He drew it over the man on his own picture = he wants it on top, then nothing is left out.
import { keep } from "./keep.ts";
import type { Him } from "./sceneGuide.ts";
type Pic = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
type Box = { x: number; y: number; w: number; h: number };
const BONES = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]], M = 44;
export type OnScenery = { own: number; box: Box; places: readonly (readonly number[])[]; him: Him | null; plate?: Promise<Plate | null> };
type Plate = { x: number; y: number; w: number; h: number; rgb: Uint8Array; ok: Uint8Array; top?: boolean };

/** the places found for a mark that stays with the scenery (told to the page, which says it again with the change itself: nothing hangs on what the server remembers) */
const known = keep("marks on scenery", () => new WeakSet<object>());
export const onScenery = <T extends object>(places: T): T => { known.add(places); return places; };
export const isOnScenery = (places: object): boolean => known.has(places);

/** how far (in head radii) that place is from him: his bones' lines, his head's rim. 0 or less = on him */
export function farFromHim(him: Him, i: number, wide: number): ((x: number, y: number) => number) | null {
  const J = him.J(i); if (!J) return null; const f = wide / him.wide, R = him.R * f, S = BONES.map(([p, q]) => [J[2 * p] * f, J[2 * p + 1] * f, J[2 * q] * f, J[2 * q + 1] * f]);
  return (x, y) => { let b = Math.hypot(x - J[0] * f, y - J[1] * f) - R; for (const [x0, y0, x1, y1] of S) { const ux = x1 - x0, uy = y1 - y0, t = Math.max(0, Math.min(1, ((x - x0) * ux + (y - y0) * uy) / (ux * ux + uy * uy || 1))); b = Math.min(b, Math.hypot(x - x0 - t * ux, y - y0 - t * uy)); } return b / R; };
}
const onWhite = (d: ArrayLike<number>, i: number, c: number) => (d[i + c] * d[i + 3]) / 255 + 255 - d[i + 3];

/** the scenery under the drawing, as it is on his own picture's place, without him */
export async function plateOf(m: OnScenery, read: (i: number) => Promise<Pic>, drawn: Pic & { x: number; y: number }): Promise<Plate | null> {
  const x = drawn.x - M, y = drawn.y - M, w = drawn.width + 2 * M, h = drawn.height + 2 * M, own = await read(m.own), W = own.width;
  const man = m.him; if (!man) return null; { const far = farFromHim(man, m.own, W); if (far) { let all = 0, on = 0; for (let v = 0; v < drawn.height; v += 1) for (let u = 0; u < drawn.width; u += 1) if (drawn.data[4 * (v * drawn.width + u) + 3] > 60) { all += 1; if (far(drawn.x + u, drawn.y + v) < 0.12) on += 1; } if (on > 0.15 * all) return { x, y, w, h, rgb: new Uint8Array(0), ok: new Uint8Array(0), top: true }; } }
  const at: number[][] = [[m.own, 0, 0], ...m.places.filter((q) => q[4] > 0 && q[0] !== m.own).map((q) => [q[0], q[1], q[2]])], near = at.slice(1).sort((a, b) => Math.abs(a[0] - m.own) - Math.abs(b[0] - m.own)), pick = [at[0], ...[...near.slice(0, 4), ...Array.from({ length: 10 }, (_, k) => near[Math.floor(((k + 0.5) * near.length) / 10)])].filter((q, k, a) => q && a.indexOf(q) === k)];
  const seen: { d: Pic; dx: number; dy: number; far: ReturnType<typeof farFromHim> }[] = []; for (const [i, dx, dy] of pick) seen.push({ d: i === m.own ? own : await read(i), dx, dy, far: farFromHim(man, i, W) });
  const rgb = new Uint8Array(3 * w * h), ok = new Uint8Array(w * h);
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { const c: number[][] = [[], [], []]; for (const s of seen) { const X = x + u + s.dx, Y = y + v + s.dy; if (X < 0 || Y < 0 || X >= W || Y >= s.d.height || !s.far || s.far(X, Y) < 0.6) continue; const i = 4 * (Y * W + X); for (let k = 0; k < 3; k += 1) c[k].push(onWhite(s.d.data, i, k)); } if (c[0].length < 3) continue; ok[v * w + u] = 1; for (let k = 0; k < 3; k += 1) rgb[3 * (v * w + u) + k] = c[k].sort((a, b) => a - b)[c[k].length >> 1]; }
  return { x, y, w, h, rgb, ok };
}

/** his drawing as it is seen on that picture: without what lies behind the man there. The same object = nothing of him is in front of it */
export async function behindHim<D extends Pic & { x: number; y: number }>(m: OnScenery, drawn: D, pic: Pic, picture: number, move: { dx: number; dy: number }, read: (i: number) => Promise<Pic>): Promise<D> {
  const man = m.him, at0 = m.places.find((q) => q[0] === picture), at = at0 && at0[4] > 0 && Math.abs(at0[1] - move.dx) < M - 4 && Math.abs(at0[2] - move.dy) < M - 4 ? at0 : null, far = man && at ? farFromHim(man, picture, pic.width) : null; if (!man || !far || !at) return drawn; const sx = Math.round(move.dx - at[1]), sy = Math.round(move.dy - at[2]), ax = at[1], ay = at[2]; m.plate ??= plateOf(m, read, drawn).catch((e) => { console.error("[fix] the scenery under the drawing:", e); return null; }); const P = await m.plate; if (!P || P.top) return drawn;
  const { w, h } = P, e = new Float32Array(w * h), him = new Uint8Array(w * h), st: number[] = [], W = pic.width, dist = new Float32Array(w * h).fill(99), R = (man.R * W) / man.wide, his = new Uint8Array(w * h);
  // (his own colour: the middle of his head here)
  const J = man.J(picture)!, col: number[][] = [[], [], []]; for (let v = -2; v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) { const X = Math.round((J[0] * W) / man.wide + 0.3 * u * R), Y = Math.round((J[1] * W) / man.wide + 0.3 * v * R); if (X >= 0 && Y >= 0 && X < W && Y < pic.height) for (let k = 0; k < 3; k += 1) col[k].push(onWhite(pic.data, 4 * (Y * W + X), k)); } const c0 = col[0].length > 8 ? col.map((c) => c.sort((a, b) => a - b)[c.length >> 1]) : null;
  const like = (g: (k: number) => number) => c0 !== null && Math.max(Math.abs(g(0) - c0[0]), Math.abs(g(1) - c0[1]), Math.abs(g(2) - c0[2])) < 40, rgb = (z: number) => (k: number) => P.rgb[3 * z + k];
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { const q = v * w + u, X = P.x + u + ax, Y = P.y + v + ay; if (X < 0 || Y < 0 || X >= W || Y >= pic.height) continue; const d = (dist[q] = far(X, Y)), i = 4 * (Y * W + X); if (like((k) => onWhite(pic.data, i, k))) his[q] = 1;
    if (!P.ok[q]) { if (d < 0.12 && his[q]) { him[q] = 1; st.push(q); } continue; } let best = 999;   // (a line of the scenery may be a little beside its place)
    for (let b = -2; b <= 2 && best > 9; b += 1) for (let a = -2; a <= 2; a += 1) { const z = q + b * w + a; if (u + a < 0 || u + a >= w || v + b < 0 || v + b >= h || !P.ok[z]) continue; let t = 0; for (let k = 0; k < 3; k += 1) t = Math.max(t, Math.abs(onWhite(pic.data, i, k) - P.rgb[3 * z + k])); best = Math.min(best, t); }
    // (a line beside him where the scenery has the same a little higher or lower: the mat bends under him. That is no leg)
    if (best > 36 && d > (his[q] ? 0.14 : 0.04)) for (let b = -24; b <= 24; b += 1) { const z = q + b * w; if (v + b < 0 || v + b >= h || !P.ok[z]) continue; if (his[q] ? like(rgb(z)) : Math.max(Math.abs(onWhite(pic.data, i, 0) - P.rgb[3 * z]), Math.abs(onWhite(pic.data, i, 1) - P.rgb[3 * z + 1]), Math.abs(onWhite(pic.data, i, 2) - P.rgb[3 * z + 2])) < 26) { best = 0; break; } }
    e[q] = best; if ((best > 36 && d < 0.22) || (best > 9 && his[q] && d < 0.06)) { him[q] = 1; st.push(q); } }
  // (a ball, a bag: anything solid that isn't scenery and passes there lies in front as well, held by him or not)
  const r = Math.max(3, Math.round(0.14 * R)), sum = new Int32Array((w + 1) * (h + 1)); for (let v = 0; v < h; v += 1) for (let u = 0, t = 0; u < w; u += 1) { t += e[v * w + u] > 50 ? 1 : 0; sum[(v + 1) * (w + 1) + u + 1] = sum[v * (w + 1) + u + 1] + t; }
  for (let v = r; v < h - r; v += 1) for (let u = r; u < w - r; u += 1) { const n = sum[(v + r + 1) * (w + 1) + u + r + 1] - sum[(v - r) * (w + 1) + u + r + 1] - sum[(v + r + 1) * (w + 1) + u - r] + sum[(v - r) * (w + 1) + u - r], q = v * w + u; if (n > 0.92 * (2 * r + 1) ** 2 && !him[q]) { him[q] = 1; st.push(q); dist[q] = Math.min(dist[q], 0.5); } }
  while (st.length) { const q = st.pop()!, u = q % w; for (const z of [u ? q - 1 : -1, u < w - 1 ? q + 1 : -1, q - w, q + w]) if (z >= 0 && z < him.length && !him[z] && (e[z] > 50 || (e[z] > 36 && dist[z] < 0.9))) { him[z] = 1; st.push(z); } }
  let n = 0; const data = new Uint8ClampedArray(drawn.data);
  for (let v = 0; v < drawn.height; v += 1) for (let u = 0; u < drawn.width; u += 1) { const i = 4 * (v * drawn.width + u); if (!data[i + 3]) continue; const q = (v + M + sy) * w + u + M + sx; let part = him[q] ? 1 : 0; if (!part) { let t = 0, c = 0; for (const z of [q - 1, q + 1, q - w, q + w]) { c += 1; t += him[z]; } if (t) part = Math.min(0.6, (t / c) * 0.8 + Math.min(0.3, e[q] / 120)); } if (!part) continue;
    // (his soft edge: half his line, half what was behind it. Behind it lies the drawing now, not the paper)
    if (c0 && P.ok[q] && dist[q] < 0.3 && data[i + 3] > 200) { const X = P.x + M + u + sx + ax, Y = P.y + M + v + sy + ay, p = 4 * (Y * W + X); let dot = 0, len = 0, off = 0; for (let k = 0; k < 3; k += 1) { const g = P.rgb[3 * q + k], d1 = onWhite(pic.data, p, k) - g, d2 = c0[k] - g; dot += d1 * d2; len += d2 * d2; } const a = len > 9000 ? dot / len : -1; for (let k = 0; k < 3; k += 1) off = Math.max(off, Math.abs(onWhite(pic.data, p, k) - P.rgb[3 * q + k] - a * (c0[k] - P.rgb[3 * q + k]))); if (a > 0.03 && a < 0.97 && off < 22) { for (let k = 0; k < 3; k += 1) data[i + k] = Math.round(c0[k] * a + data[i + k] * (1 - a)); data[i + 3] = 255; n += 1; continue; } }
    data[i + 3] = Math.round(data[i + 3] * (1 - part)); n += 1; }
  return n ? { ...drawn, data } : drawn;
}
