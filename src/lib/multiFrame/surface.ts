// (Dec 8, Arthur OK 10:24: "Go program it, but get to my goal" - docs/PLAN_MF_GOAL_DEC8.md) THE SURFACE: the edit gets real tracking, not guesses.
// Meta says WHERE the thing is on every picture (its outline - frozen, never changed here). The card's point tracker (serve2.surface_here:
// a cut-out that follows the thing, spots inside it and on its lines, from his picture and from pictures where it looks most different) says
// where each SPOT of the thing goes and whether it is seen there. From that, for every pixel of the thing on picture k: the spot of the thing
// on HIS picture it comes from. Then ONE rule for every edit: a pixel gets what he did to its spot on his picture.
//   - his part (a leg, a cap, a stripe): the pixels whose spot on his picture is his part;
//   - his drawing: it moves, turns and squashes with the spots under it, and hides when they are hidden (turned away / something in front).
// Nothing outside Meta's outline is ever touched: the outline stays the cage. Half pixels throughout (as the masks).
import type { HalfMask } from "./pieceTrack.ts";
import type { Lay } from "./carry.ts";

/** the card's answer: n spots; qk = the picture each was taken on; q = where it is there; xy = where on every picture (spot i on picture k at
 *  2 * (i * of + k)); v = how sure it is seen there (0-255) */
export type Surface = { n: number; of: number; own: number; qk: Int16Array; q: Float32Array; xy: Float32Array; v: Uint8Array };
export function surfaceOf(c: { n: number; of: number; own: number; qk: string; q: string; xy: string; v: string }): Surface {
  const raw = (b64: string) => { const b = Buffer.from(b64, "base64"); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const i16 = (b64: string) => { const a = new Int16Array(raw(b64)); const f = new Float32Array(a.length); for (let i = 0; i < a.length; i += 1) f[i] = a[i] / 4; return f; };
  return { n: c.n, of: c.of, own: c.own, qk: new Int16Array(raw(c.qk)), q: i16(c.q), xy: i16(c.xy), v: new Uint8Array(raw(c.v)) };
}

/** a picture is decided by the surface only with this many pairs, covering this share of the thing (else: nothing said there) */
const SURE_PAIRS = Number((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.MF_SURE_PAIRS ?? 12), SURE_SHARE = Number((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.MF_SURE_SHARE ?? 0.5);
const SEEN = Number((globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.MF_SEEN ?? 128);   // (seen there: the tracker is at least half sure)
const inM = (m: HalfMask, x: number, y: number): boolean => { const u = Math.floor(x) - m.x0, v = Math.floor(y) - m.y0; return u >= 0 && v >= 0 && u < m.w && v < m.h && m.m[v * m.w + u] === 1; };
/** on m or within `r` half pixels of it */
function nearM(m: HalfMask, x: number, y: number, r: number): boolean {
  if (inM(m, x, y)) return true; for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) if (inM(m, x + dx, y + dy)) return true; return false;
}
const sizeOf = (m: HalfMask): number => Math.sqrt(Math.max(1, m.count));

/** a spot seen on picture k and on his picture: where it is on k (x, y) and where on his (ox, oy) */
type Pair = { x: number; y: number; ox: number; oy: number };

/** the pairs on picture k (spots seen on both pictures, on Meta's thing there and on his picture, within 3 half pixels), the ones that
 *  disagree with their neighbours taken out (a spot that slid along a plain colour or jumped onto something else) */
export function pairsAt(s: Surface, k: number, m: HalfMask | undefined, m0: HalfMask | undefined): Pair[] {
  const out: Pair[] = [], own = s.own;
  for (let i = 0; i < s.n; i += 1) { const j = i * s.of + k, o = i * s.of + own; if (s.v[j] < SEEN || s.v[o] < SEEN) continue;
    const x = s.xy[2 * j], y = s.xy[2 * j + 1], ox = s.xy[2 * o], oy = s.xy[2 * o + 1];
    if (m && !nearM(m, x, y, 3)) continue; if (m0 && !nearM(m0, ox, oy, 3)) continue; out.push({ x, y, ox, oy }); }
  if (out.length < 8) return out;
  // (each pair checked against its 8 nearest neighbours on his picture: where they say it should be on k vs where it is)
  const tol = Math.max(3, 0.08 * (m ? sizeOf(m) : 40)), keep: Pair[] = [];
  const find = bucketsOf(out, (q) => q.ox, (q) => q.oy);
  for (let a = 0; a < out.length; a += 1) { const p = out[a], near = find(p.ox, p.oy, 9).filter((q) => q !== p).slice(0, 8);
    if (near.length < 3) { keep.push(p); continue; } const T = fitAffine(near.map((q) => [q.ox, q.oy, q.x, q.y]), p.ox, p.oy); if (!T) { keep.push(p); continue; }
    const X = T[0] * p.ox + T[1] * p.oy + T[2], Y = T[3] * p.ox + T[4] * p.oy + T[5]; if (Math.hypot(X - p.x, Y - p.y) <= tol) keep.push(p); }
  return keep.length >= 0.5 * out.length ? keep : out;
}
/** items in buckets of B half pixels -> (x, y, K): the K items nearest (x, y), nearest first (fast: a ring of buckets at a time) */
function bucketsOf<T>(list: T[], gx: (t: T) => number, gy: (t: T) => number, B = 6): (x: number, y: number, K: number) => T[] {
  if (!list.length) return () => [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const t of list) { x0 = Math.min(x0, gx(t)); y0 = Math.min(y0, gy(t)); x1 = Math.max(x1, gx(t)); y1 = Math.max(y1, gy(t)); }
  const bw = Math.floor((x1 - x0) / B) + 1, bh = Math.floor((y1 - y0) / B) + 1, cells: T[][] = Array.from({ length: bw * bh }, () => []);
  for (const t of list) cells[Math.floor((gy(t) - y0) / B) * bw + Math.floor((gx(t) - x0) / B)].push(t);
  return (x, y, K) => { const ci = Math.max(0, Math.min(bw - 1, Math.floor((x - x0) / B))), cj = Math.max(0, Math.min(bh - 1, Math.floor((y - y0) / B))); const got: T[] = [];
    for (let r = 0; r < Math.max(bw, bh); r += 1) { for (let j = cj - r; j <= cj + r; j += 1) for (let i = ci - r; i <= ci + r; i += 1) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= bw || j >= bh) continue; for (const t of cells[j * bw + i]) got.push(t); }
      if (got.length >= K) { const lim = r * B; if (got.filter((t) => Math.hypot(gx(t) - x, gy(t) - y) <= lim).length >= K) break; } }
    return got.map((t) => [Math.hypot(gx(t) - x, gy(t) - y), t] as [number, T]).sort((a, b) => a[0] - b[0]).slice(0, K).map((a) => a[1]); };
}
/** the `K` items nearest (x, y) */
function nearest<T>(list: T[], x: number, y: number, K: number, gx: (t: T) => number, gy: (t: T) => number): T[] {
  const best: [number, T][] = [];
  for (const t of list) { const d = (gx(t) - x) ** 2 + (gy(t) - y) ** 2; if (best.length < K) { best.push([d, t]); best.sort((a, b) => a[0] - b[0]); } else if (d < best[K - 1][0]) { best[K - 1] = [d, t]; best.sort((a, b) => a[0] - b[0]); } }
  return best.map((b) => b[1]);
}
/** a weighted affine from rows [x, y, X, Y] (weights fall off with the distance to (px, py)); falls back to a move + size + turn when the
 *  points lie on a line, and to a plain move with fewer than 3. [a, b, c, d, e, f]: X = a x + b y + c, Y = d x + e y + f */
export function fitAffine(rows: number[][], px: number, py: number): number[] | null {
  const n = rows.length; if (!n) return null; let W = 0, mx = 0, my = 0, MX = 0, MY = 0; const w = rows.map(([x, y]) => 1 / ((x - px) ** 2 + (y - py) ** 2 + 4));
  for (let i = 0; i < n; i += 1) { W += w[i]; mx += w[i] * rows[i][0]; my += w[i] * rows[i][1]; MX += w[i] * rows[i][2]; MY += w[i] * rows[i][3]; }
  mx /= W; my /= W; MX /= W; MY /= W; if (n < 3) return [1, 0, MX - mx, 0, 1, MY - my];
  let sxx = 0, sxy = 0, syy = 0, aX = 0, bX = 0, aY = 0, bY = 0;
  for (let i = 0; i < n; i += 1) { const u = rows[i][0] - mx, v = rows[i][1] - my, U = rows[i][2] - MX, V = rows[i][3] - MY, wi = w[i]; sxx += wi * u * u; sxy += wi * u * v; syy += wi * v * v; aX += wi * u * U; bX += wi * v * U; aY += wi * u * V; bY += wi * v * V; }
  const det = sxx * syy - sxy * sxy, tr = sxx + syy;
  if (det > 0.02 * tr * tr && det > 1e-9) { const i00 = syy / det, i01 = -sxy / det, i11 = sxx / det, a = i00 * aX + i01 * bX, b = i01 * aX + i11 * bX, d = i00 * aY + i01 * bY, e = i01 * aY + i11 * bY;
    return [a, b, MX - a * mx - b * my, d, e, MY - d * mx - e * my]; }
  if (tr < 1e-9) return [1, 0, MX - mx, 0, 1, MY - my];
  const c = (aX + bY) / tr, s = (aY - bX) / tr; return [c, -s, MX - c * mx + s * my, s, c, MY - s * mx - c * my];   // (move + size + turn)
}

/** for every pixel of the thing on picture k (Meta's mask m): the spot on his picture it comes from - from the K nearest pairs, a local
 *  affine. far = no pair within reach (the tracker has nothing near it there). */
export type Field = { m: HalfMask; sx: Float32Array; sy: Float32Array; far: Uint8Array; pairs: number };
export function fieldAt(s: Surface, k: number, m: HalfMask, m0: HalfMask, pairs = pairsAt(s, k, m, m0)): Field | null {
  if (pairs.length < 4) return null;
  const N = m.w * m.h, sx = new Float32Array(N), sy = new Float32Array(N), far = new Uint8Array(N), reach = Math.max(8, 0.25 * sizeOf(m)), K = Math.min(10, pairs.length);
  // (pairs in buckets of 8 half pixels, so the nearest are found fast)
  const B = 8, bx0 = m.x0 - 64, by0 = m.y0 - 64, bw = Math.ceil((m.w + 128) / B) + 1, bh = Math.ceil((m.h + 128) / B) + 1, bucket: Pair[][] = Array.from({ length: bw * bh }, () => []);
  for (const p of pairs) { const i = Math.floor((p.x - bx0) / B), j = Math.floor((p.y - by0) / B); bucket[Math.max(0, Math.min(bh - 1, j)) * bw + Math.max(0, Math.min(bw - 1, i))].push(p); }
  const knn = (x: number, y: number): Pair[] => { const ci = Math.floor((x - bx0) / B), cj = Math.floor((y - by0) / B); let got: Pair[] = [];
    for (let r = 0; r < Math.max(bw, bh); r += 1) { for (let j = cj - r; j <= cj + r; j += 1) for (let i = ci - r; i <= ci + r; i += 1) { if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= bw || j >= bh) continue; for (const p of bucket[j * bw + i]) got.push(p); }
      if (got.length >= K && r >= 1) { const lim = (r - 0.5) * B; const sure = got.filter((p) => Math.hypot(p.x - x, p.y - y) <= lim); if (sure.length >= K) break; } }
    got = got.map((p) => [Math.hypot(p.x - x, p.y - y), p] as [number, Pair]).sort((a, b) => a[0] - b[0]).slice(0, K).map((a) => a[1]); return got; };
  // (worked out on a grid - every 2 half pixels on a small thing, up to 8 on a big one - and read in between from the 4 grid points round
  // a pixel: the map is smooth, and a big thing on 300 pictures took a minute pixel by pixel)
  const G = Math.max(2, Math.min(8, Math.round(sizeOf(m) / 45))), gw = Math.ceil(m.w / G) + 2, gh = Math.ceil(m.h / G) + 2, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh), gf = new Uint8Array(gw * gh), need = new Uint8Array(gw * gh);
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { const i = Math.floor(u / G), j = Math.floor(v / G); need[j * gw + i] = need[j * gw + i + 1] = need[(j + 1) * gw + i] = need[(j + 1) * gw + i + 1] = 1; }
  for (let j = 0; j < gh; j += 1) for (let i = 0; i < gw; i += 1) { if (!need[j * gw + i]) continue; const x = m.x0 + i * G + 0.5, y = m.y0 + j * G + 0.5, nb = knn(x, y);
    if (!nb.length) { gf[j * gw + i] = 1; continue; } const d1 = Math.hypot(nb[0].x - x, nb[0].y - y); if (d1 > reach) gf[j * gw + i] = 1;
    const T = fitAffine(nb.map((p) => [p.x, p.y, p.ox, p.oy]), x, y)!; gx[j * gw + i] = T[0] * x + T[1] * y + T[2]; gy[j * gw + i] = T[3] * x + T[4] * y + T[5]; }
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const q = v * m.w + u; if (!m.m[q]) continue; const i = Math.floor(u / G), j = Math.floor(v / G), a = (u - i * G) / G, b = (v - j * G) / G, k = j * gw + i;
    sx[q] = (1 - b) * ((1 - a) * gx[k] + a * gx[k + 1]) + b * ((1 - a) * gx[k + gw] + a * gx[k + gw + 1]); sy[q] = (1 - b) * ((1 - a) * gy[k] + a * gy[k + 1]) + b * ((1 - a) * gy[k + gw] + a * gy[k + gw + 1]);
    far[q] = gf[Math.round(b) * gw + Math.round(a) + k]; }
  return { m, sx, sy, far, pairs: pairs.length };
}

/** the per-pixel map on picture k only when it is sure there (enough pairs, covering enough of the thing) - else null */
export function fieldSure(s: Surface, k: number, m: HalfMask, m0: HalfMask): Field | null {
  const f = fieldAt(s, k, m, m0); if (!f || f.pairs < SURE_PAIRS) return null;
  let near = 0; for (let q = 0; q < f.far.length; q += 1) if (m.m[q] && !f.far[q]) near += 1; return near >= SURE_SHARE * m.count ? f : null;
}
/** HIS PART on every picture: the pixels of Meta's thing whose spot on his picture is his part. A pixel the tracker has nothing near (far)
 *  gets what the nearest pixel that has an answer got. Picture with too few pairs: left out (the caller keeps what it had there).
 *  masks = Meta's thing per picture (his own included); part0 = his part on his picture (half pixels). */
export function partsBySurface(masks: ReadonlyMap<number, HalfMask>, own: number, part0: HalfMask, s: Surface): Map<number, HalfMask> {
  const out = new Map<number, HalfMask>(), m0 = masks.get(own); if (!m0) return out; out.set(own, part0);
  // (on his picture, every place near the thing says "part" or "not part" - the label of the nearest pixel of the thing there, so a spot that
  // lands a little off the thing's edge still gets the right answer)
  const lab = labelField(m0, part0, Math.max(6, Math.round(0.15 * sizeOf(m0))));
  for (const [k, m] of masks) { if (k === own || m.count < 4) continue; const f = fieldAt(s, k, m, m0); if (!f || f.pairs < SURE_PAIRS) continue;
    const N = m.w * m.h, isPart = new Int8Array(N).fill(-1);   // (-1 = not decided yet)
    let near = 0; for (let q = 0; q < N; q += 1) { if (!m.m[q] || f.far[q]) continue; isPart[q] = lab.at(f.sx[q], f.sy[q]); near += 1; }
    // (Dec 8, his ground line with apples falling onto it later: a big piece of Meta's thing that NO spot comes from was not on his picture -
    // something new joined the thing - so it is not his part. Small far gaps between spots are filled from their neighbours as before.)
    bigFarIsNot(m, f.far, isPart, Math.max(12, Math.round(0.04 * m.count)));
    // (the tracker followed too little of the thing here - a plain one-colour thing turning fast: it says nothing, the caller keeps its answer)
    if (near < SURE_SHARE * m.count) continue;
    fillFromNearest(m, isPart);
    const pm = new Uint8Array(N); for (let q = 0; q < N; q += 1) if (isPart[q] === 1) pm[q] = 1;
    // (specks: a few pixels on their own - his part's spot was missed by a hair at a border inside the thing - go to what is round them)
    const tiny = Math.max(4, Math.round(0.02 * part0.count)); flipSmall(m, pm, 1, tiny); flipSmall(m, pm, 0, tiny);
    let count = 0; for (let q = 0; q < N; q += 1) count += pm[q];
    out.set(k, { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: pm, count }); }
  return out;
}
/** far pixels of m (no spot near) joined into pieces: a piece bigger than `big` is not his part (0) */
function bigFarIsNot(m: HalfMask, far: Uint8Array, isPart: Int8Array, big: number): void {
  const seen = new Uint8Array(far.length), st: number[] = [], got: number[] = [];
  for (let s0 = 0; s0 < far.length; s0 += 1) { if (!m.m[s0] || !far[s0] || seen[s0]) continue; st.length = 0; got.length = 0; st.push(s0); seen[s0] = 1;
    while (st.length) { const i = st.pop()!, x = i % m.w, y = (i / m.w) | 0; got.push(i);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue; const j = Y * m.w + X; if (seen[j] || !m.m[j] || !far[j]) continue; seen[j] = 1; st.push(j); } }
    if (got.length > big) for (const i of got) isPart[i] = 0; }
}
/** inside the thing m: every patch of value `val` (8 ways joined) smaller than `tiny` pixels takes the other value */
function flipSmall(m: HalfMask, pm: Uint8Array, val: number, tiny: number): void {
  const seen = new Uint8Array(pm.length), st: number[] = [], got: number[] = [];
  for (let s0 = 0; s0 < pm.length; s0 += 1) { if (!m.m[s0] || seen[s0] || pm[s0] !== val) continue; st.length = 0; got.length = 0; st.push(s0); seen[s0] = 1;
    while (st.length) { const i = st.pop()!, x = i % m.w, y = (i / m.w) | 0; got.push(i);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue; const j = Y * m.w + X; if (seen[j] || !m.m[j] || pm[j] !== val) continue; seen[j] = 1; st.push(j); } }
    if (got.length < tiny) for (const i of got) pm[i] = 1 - val; }
}
/** for any point near the thing on his picture: 1 = its nearest pixel of the thing is his part, 0 = it is not, -1 = too far from the thing */
function labelField(m0: HalfMask, part0: HalfMask, pad: number): { at: (x: number, y: number) => number } {
  const x0 = m0.x0 - pad, y0 = m0.y0 - pad, W = m0.w + 2 * pad, H = m0.h + 2 * pad, lab = new Int8Array(W * H).fill(-1), q: number[] = [], dist = new Uint16Array(W * H).fill(65535);
  for (let v = 0; v < m0.h; v += 1) for (let u = 0; u < m0.w; u += 1) { if (!m0.m[v * m0.w + u]) continue; const i = (v + pad) * W + u + pad; lab[i] = inM(part0, m0.x0 + u + 0.5, m0.y0 + v + 0.5) ? 1 : 0; dist[i] = 0; q.push(i); }
  for (let h = 0; h < q.length; h += 1) { const i = q[h], x = i % W, y = (i / W) | 0; if (dist[i] >= pad) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = Y * W + X; if (dist[j] !== 65535) continue; dist[j] = dist[i] + 1; lab[j] = lab[i]; q.push(j); } }
  return { at: (x, y) => { const u = Math.floor(x) - x0, v = Math.floor(y) - y0; return u < 0 || v < 0 || u >= W || v >= H ? -1 : lab[v * W + u]; } };
}
/** undecided pixels of m (-1) take the answer of the nearest decided pixel of m (walking inside m); none decided at all: all stay -1 */
function fillFromNearest(m: HalfMask, a: Int8Array): void {
  const q: number[] = []; for (let i = 0; i < a.length; i += 1) if (m.m[i] && a[i] >= 0) q.push(i);
  for (let h = 0; h < q.length; h += 1) { const i = q[h], x = i % m.w, y = (i / m.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue; const j = Y * m.w + X; if (!m.m[j] || a[j] >= 0) continue; a[j] = a[i]; q.push(j); } }
}

/** HIS DRAWING on every picture: it rides on the bit of the thing under it (and round it). On picture k the per-pixel map (fieldAt - the same
 *  one his part edits use) says, for every pixel of Meta's thing there, which spot of the thing on his picture it is; the pixels whose spot is
 *  under or near his drawing give one move + turn + size + squash (smoothed over neighbouring pictures). Hidden ONLY when that bit of the
 *  thing is really not seen there (Meta's thing is there, but under 15% of the bit under the drawing is - something in front / turned away),
 *  two pictures in a row at least; never just because the tracker lost its spots. box in half pixels on his picture.
 *  -> per picture: the lay (handle pairs for carry.drawOn), null = hidden; a picture not in the map = nothing to go by (the caller places it). */
export function drawLays(s: Surface, masks: ReadonlyMap<number, HalfMask>, box: { x: number; y: number; w: number; h: number }): Map<number, { lay: Lay; seen: number } | null> {
  const own = s.own, m0 = masks.get(own), out = new Map<number, { lay: Lay; seen: number } | null>(); if (!m0) return out;
  const size = sizeOf(m0), cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  const inB = (x: number, y: number, p: number) => x >= box.x - p && x <= box.x + box.w + p && y >= box.y - p && y <= box.y + box.h + p;
  let a0 = 0; for (let v = 0; v < m0.h; v += 1) for (let u = 0; u < m0.w; u += 1) if (m0.m[v * m0.w + u] && inB(m0.x0 + u + 0.5, m0.y0 + v + 0.5, 0)) a0 += 1;
  // (Dec 10 22:24, Arthur's hat on the tank driver: its brim touched the top of his head by a few pixels, so it counted as drawn ON the head -
  // and on 6 pictures where the point tracker lost the head's top spots the hat was hidden, the head plainly there) ON the thing = a real
  // share of the drawing lies on it (a quarter of its box at least): a patch, a glove. A hat whose brim touches the head is BESIDE it - never hidden by the thing.
  const onThing = a0 >= 4 && (process.env.MF_ON_THING === "old" || a0 >= 0.25 * box.w * box.h);
  const raw = new Map<number, { T: number[]; n: number; hid: boolean }>();
  for (const [k, m] of masks) { if (k === own || m.count < 4) continue; const f = fieldAt(s, k, m, m0); if (!f || f.pairs < SURE_PAIRS) continue;
    const step = Math.max(1, Math.round(Math.sqrt(m.count) / 70)); let rows: number[][] = [], ak = 0;
    for (let p = Math.max(6, 0.3 * Math.max(box.w, box.h)), t = 0; t < 5; t += 1, p *= 1.7) { rows = []; ak = 0;
      for (let v = 0; v < m.h; v += step) for (let u = 0; u < m.w; u += step) { const q = v * m.w + u; if (!m.m[q] || f.far[q]) continue; const sx = f.sx[q], sy = f.sy[q];
        if (inB(sx, sy, p)) rows.push([sx, sy, m.x0 + u + 0.5, m.y0 + v + 0.5]); if (inB(sx, sy, 0)) ak += step * step; }
      if (rows.length >= 12 || (onThing && t >= 1)) break; }
    // (the bit bends - a leg at the knee: no one move fits most of it; then the best one for all of it)
    let T = rows.length >= 6 ? robustFit(rows, Math.max(3, 0.05 * size)) : null;
    if (!T && rows.length >= 6) { let mx = 0, my = 0; for (const r of rows) { mx += r[0]; my += r[1]; } const A = fitAffine(rows, mx / rows.length + 1e6, my / rows.length + 1e6); if (A) T = { T: A, n: Math.max(1, rows.length >> 2) }; }
    const det = T ? Math.abs(T.T[0] * T.T[4] - T.T[1] * T.T[3]) : 1, hid = onThing && ak < 0.15 * a0 * det;
    if (!T) { if (hid) raw.set(k, { T: [], n: 0, hid: true }); continue; }
    raw.set(k, { T: T.T, n: T.n, hid }); }
  const at = (k: number) => (k === own ? { T: [1, 0, 0, 0, 1, 0], n: 1e3, hid: false } : raw.get(k));
  for (const k of masks.keys()) { if (k === own) continue; const c = raw.get(k);
    // (hidden: this picture and one next to it)
    if (c?.hid && (at(k - 1)?.hid || at(k + 1)?.hid)) { out.set(k, null); continue; }
    let T: number[] | null = null;
    if (c?.n) { const acc = [0, 0, 0, 0, 0, 0]; let W = 0;
      for (let d = -2; d <= 2; d += 1) { const e = at(k + d); if (!e || !e.n) continue; const w = Math.min(e.n, 200) * (d === 0 ? 2 : 1); W += w; for (let i = 0; i < 6; i += 1) acc[i] += w * e.T[i]; }
      T = acc.map((v) => v / W); }
    else { let a = k - 1, b = k + 1; while (a >= 0 && !at(a)?.n && k - a <= 6) a -= 1; while (b < s.of && !at(b)?.n && b - k <= 6) b += 1;
      const ea = at(a), eb = at(b); if (ea?.n && eb?.n) { const w = (k - a) / (b - a); T = ea.T.map((v, i) => v * (1 - w) + eb.T[i] * w); } else if (ea?.n && k - a <= 3) T = ea.T; else if (eb?.n && b - k <= 3) T = eb.T; }
    if (!T) continue;
    const pa: number[] = [], pb: number[] = [];
    for (const [x, y] of [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h], [cx, cy]]) { pa.push(x, y); pb.push(T[0] * x + T[1] * y + T[2], T[3] * x + T[4] * y + T[5]); }
    out.set(k, { lay: { a: Float32Array.from(pa), b: Float32Array.from(pb) }, seen: 1 }); }
  return out;
}
/** the affine most rows agree with (within tol): rows [x, y, X, Y]; tries move + size + turn from pairs of rows, keeps the best, refits on
 *  the ones that agree (affine when they spread both ways) */
function robustFit(rows: number[][], tol: number): { T: number[]; n: number } | null {
  const n = rows.length; let best: number[] = [];
  for (let it = 0; it < Math.min(150, n * n); it += 1) { const i = (it * 7919) % n, j = (it * 104729 + 1 + Math.floor(it / n)) % n; if (i === j) continue;
    const T = fitAffine([rows[i], rows[j]], (rows[i][0] + rows[j][0]) / 2, (rows[i][1] + rows[j][1]) / 2); if (!T) continue;
    const keep: number[] = []; for (let q = 0; q < n; q += 1) { const [x, y, X, Y] = rows[q]; if (Math.hypot(T[0] * x + T[1] * y + T[2] - X, T[3] * x + T[4] * y + T[5] - Y) <= tol) keep.push(q); } if (keep.length > best.length) best = keep; }
  if (best.length < Math.max(4, 0.5 * n)) return null;
  const sel = best.map((q) => rows[q]); let mx = 0, my = 0; for (const r of sel) { mx += r[0]; my += r[1]; } mx /= sel.length; my /= sel.length;
  // (one fit for the whole bit: equal weights - the centre is only where the weights would be measured from, so put it far away)
  const T = fitAffine(sel, mx + 1e6, my + 1e6); if (!T) return null;
  const sc = Math.sqrt(Math.abs(T[0] * T[4] - T[1] * T[3])); if (sc < 0.4 || sc > 2.5) return null;   // (a jump onto something else, not the same bit)
  return { T, n: best.length };
}

/** the boxes and the seed pictures the card needs: Meta's box per picture (null where it has no thing) and, besides his picture, up to 3
 *  pictures where the thing's outline is least like on his (so a side he never saw gets spots too), spread over the clip */
export function surfaceAsk(masks: ReadonlyMap<number, HalfMask>, own: number, count: number): { boxes: ([number, number, number, number] | null)[]; seeds: { k: number; mask: HalfMask; n: number }[] } {
  const boxes: ([number, number, number, number] | null)[] = []; for (let k = 0; k < count; k += 1) { const m = masks.get(k); boxes.push(m && m.count >= 4 ? [m.x0, m.y0, m.w, m.h] : null); }
  const m0 = masks.get(own)!, seeds = [{ k: own, mask: m0, n: 300 }], s0 = shapeSig(m0), cand: [number, number][] = [];
  for (const [k, m] of masks) { if (k === own || m.count < 0.3 * m0.count) continue; cand.push([sigDiff(s0, shapeSig(m)), k]); }
  cand.sort((a, b) => b[0] - a[0]);
  for (const [d, k] of cand) { if (seeds.length >= 4 || d < 0.25) break; if (seeds.some((s) => Math.abs(s.k - k) < Math.max(8, count / 8))) continue; seeds.push({ k, mask: masks.get(k)!, n: 80 }); }
  return { boxes, seeds };
}
/** the outline's shape, size and place taken out: a 12x12 grid of how much of each cell is the thing */
function shapeSig(m: HalfMask): Float32Array {
  const g = new Float32Array(144), c = new Float32Array(144); for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const i = Math.min(11, Math.floor((12 * v) / m.h)) * 12 + Math.min(11, Math.floor((12 * u) / m.w)); c[i] += 1; if (m.m[v * m.w + u]) g[i] += 1; }
  for (let i = 0; i < 144; i += 1) g[i] = c[i] ? g[i] / c[i] : 0; return g;
}
const sigDiff = (a: Float32Array, b: Float32Array): number => { let d = 0; for (let i = 0; i < 144; i += 1) d += Math.abs(a[i] - b[i]); return d / 144 / 0.5; };
