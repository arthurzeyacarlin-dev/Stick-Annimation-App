// (Dec 5 night, Arthur: "if the user only colored in the handle ... he wanted the handle changed"; a third of a ball = stripes)
// A PART OF A THING, ON EVERY PICTURE. Measured on his all-black hammer: Meta cannot follow a part that has no line round it (given the
// handle it gave the whole hammer on 40 pictures and only the head on 60), but it follows the WHOLE hammer on all 208, to the pixel. So
// Meta finds the thing, and his part of it is kept by the thing's own shape. The thing is read along its long way as a row of slices, each
// with its width; the slices of a picture are matched to the slices of his picture, narrow to narrow and wide to wide, in order (so a
// handle that looks shorter because the hammer turned in 3D is still the handle, and the cut stays exactly where the head begins); inside a
// slice a pixel keeps its place from side to side. A pixel of the thing is his part where it lands on his part on his picture. Which end
// is which is decided by which way the widths fit better, and by the picture before (a ball has no ends: it keeps the turn it had).
// Only pixels Meta gave to the thing can ever change.
import type { HalfMask } from "./pieceTrack.ts";

type Lay = { cx: number; cy: number; ax: number; ay: number; bx: number; by: number; round: boolean };
/** the middle, the long way (a) and the short way (b) of a thing */
function layOf(m: HalfMask): Lay | null {
  let n = 0, sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { n += 1; sx += x; sy += y; }
  if (n < 6) return null; const mx = sx / n, my = sy / n; let a = 0, b = 0, c = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const u = x - mx, v = y - my; a += u * u; b += u * v; c += v * v; }
  const th = 0.5 * Math.atan2(2 * b, a - c), ax = Math.cos(th), ay = Math.sin(th), l1 = a * ax * ax + 2 * b * ax * ay + c * ay * ay, l2 = a + c - l1;
  return { cx: m.x0 + mx, cy: m.y0 + my, ax, ay, bx: -ay, by: ax, round: l1 < 1.5 * l2 };
}
type Way = { ax: number; ay: number; bx: number; by: number };
type Slices = { n: number; t0: number; len: number; lo: Float32Array; hi: Float32Array; wn: Float32Array; mid: Float32Array };
/** the thing cut into slices across its long way (one per pixel of its length, 96 at most): where each slice starts and ends from side
 *  to side, its width and how far its middle is off the long line (both as a share of the widest slice) */
function slicesOf(m: HalfMask, L: Lay, w: Way): Slices | null {
  let tMin = Infinity, tMax = -Infinity;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const t = (m.x0 + x - L.cx) * w.ax + (m.y0 + y - L.cy) * w.ay; if (t < tMin) tMin = t; if (t > tMax) tMax = t; }
  if (!(tMax > tMin)) return null; const len = tMax - tMin + 1e-3, n = Math.max(4, Math.min(96, Math.round(len))), lo = new Float32Array(n).fill(Infinity), hi = new Float32Array(n).fill(-Infinity);
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const dx = m.x0 + x - L.cx, dy = m.y0 + y - L.cy, i = Math.min(n - 1, Math.floor(((dx * w.ax + dy * w.ay - tMin) / len) * n)), v = dx * w.bx + dy * w.by; if (v < lo[i]) lo[i] = v; if (v > hi[i]) hi[i] = v; }
  // (a slice no pixel fell into - a thin slanted line: as the slice before it)
  for (let i = 0; i < n; i += 1) if (lo[i] === Infinity) { let j = i - 1; while (j >= 0 && lo[j] === Infinity) j -= 1; if (j < 0) { j = i + 1; while (j < n && lo[j] === Infinity) j += 1; } if (j >= 0 && j < n) { lo[i] = lo[j]; hi[i] = hi[j]; } else { lo[i] = 0; hi[i] = 0; } }
  let wMax = 1; for (let i = 0; i < n; i += 1) wMax = Math.max(wMax, hi[i] - lo[i] + 1);
  const wn = new Float32Array(n), mid = new Float32Array(n); for (let i = 0; i < n; i += 1) { wn[i] = (hi[i] - lo[i] + 1) / wMax; mid[i] = (hi[i] + lo[i]) / 2 / wMax; }
  return { n, t0: tMin, len, lo, hi, wn, mid };
}
/** the slices of a matched to the slices of b, in order, narrow to narrow and wide to wide -> (how badly they fit, for every slice of a its slice of b) */
function matchSlices(a: Float32Array, b: Float32Array): { cost: number; to: Float32Array } {
  const n = a.length, m = b.length, D = new Float32Array((n + 1) * (m + 1)).fill(Infinity), from = new Uint8Array((n + 1) * (m + 1)); D[0] = 0;
  for (let i = 1; i <= n; i += 1) for (let j = 1; j <= m; j += 1) { const c = Math.abs(a[i - 1] - b[j - 1]), d = D[(i - 1) * (m + 1) + j - 1], u = D[(i - 1) * (m + 1) + j] + 0.004, l = D[i * (m + 1) + j - 1] + 0.004;   // (a small price for stretching: a plain rod is laid end to end, evenly)
    let best = d, f = 0; if (u < best) { best = u; f = 1; } if (l < best) { best = l; f = 2; } D[i * (m + 1) + j] = best + c; from[i * (m + 1) + j] = f; }
  const sum = new Float32Array(n), cnt = new Float32Array(n); let i = n, j = m, steps = 0;
  while (i > 0 && j > 0) { sum[i - 1] += j - 1; cnt[i - 1] += 1; steps += 1; const f = from[i * (m + 1) + j]; if (f === 0) { i -= 1; j -= 1; } else if (f === 1) i -= 1; else j -= 1; }
  const to = new Float32Array(n); for (let k = 0; k < n; k += 1) to[k] = cnt[k] ? sum[k] / cnt[k] : 0;
  return { cost: D[n * (m + 1) + m] / Math.max(1, steps), to };
}
/** (the picture right before or after, where the part is known) the same thing a moment later: laid the same way round, and his part is
 *  as long as it was there, measured from the end of the thing it lies at (a handle is as long as a moment ago - also when the head is
 *  edge-on, or half hidden behind the bike). null = the thing is too short here to hold the part (it is mostly hidden) */
function fromEnd(R: Ref, m: HalfMask, L: Lay, prev: Way): { mask: HalfMask; way: Way; cost: number } | null {
  const p = L.ax * prev.ax + L.ay * prev.ay >= 0 ? 1 : -1, r = L.bx * prev.bx + L.by * prev.by >= 0 ? 1 : -1, w: Way = L.round ? prev : { ax: p * L.ax, ay: p * L.ay, bx: r * L.bx, by: r * L.by };
  const S = slicesOf(m, L, w), S0 = R.S; if (!S || S.len < 0.8 * R.pl) return null;
  const a = S.len / S.n, a0 = S0.len / S0.n, atEnd = R.pt > 0.5, mm = new Uint8Array(m.w * m.h); let c = 0;
  // (where his part ends the thing's width changes - a handle meets a head: on this picture the cut is put where the width changes the same
  // way, within a third of the part's length of where it should be. A part with no such step at its end - a stripe of a ball - is not moved.)
  const wide = (S1: Slices, d: number, n: number) => { const i = atEnd ? n - 1 - d : d; return i >= 0 && i < n ? S1.hi[i] - S1.lo[i] + 1 : 0; }, mid3 = (S1: Slices, d: number, n: number) => [wide(S1, d, n), wide(S1, d + 1, n), wide(S1, d + 2, n)].sort((x, y) => x - y)[1];
  let d0 = 0; while (d0 < S0.n && R.ps[atEnd ? S0.n - 1 - d0 : d0]) d0 += 1;
  let shift = 0; if (d0 >= 4 && d0 + 3 <= S0.n) { const step0 = mid3(S0, d0, S0.n) / Math.max(1, mid3(S0, d0 - 3, S0.n));
    if (step0 >= 1.4 || step0 <= 1 / 1.4) { const want = (d0 * a0) / a; let best = -1, top = 1.25;
      for (let e = Math.max(3, Math.round(0.65 * want)); e <= Math.min(S.n - 3, Math.round(1.35 * want)); e += 1) { const r0 = mid3(S, e, S.n) / Math.max(1, mid3(S, e - 3, S.n)), r = step0 >= 1 ? r0 : 1 / Math.max(r0, 1e-3); if (r > top) { top = r; best = e; } }
      if (best >= 0) shift = best - want; } }
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue;
    const dx = m.x0 + x - L.cx, dy = m.y0 + y - L.cy, k = Math.min(S.n - 1, Math.floor(((dx * w.ax + dy * w.ay - S.t0) / S.len) * S.n)), v = dx * w.bx + dy * w.by, span = S.hi[k] - S.lo[k], f = span > 0 ? (v - S.lo[k]) / span : 0.5;
    const j = Math.min(S0.n - 1, Math.max(0, Math.round(atEnd ? S0.n - 1 - ((S.n - 1 - k - shift) * a) / a0 : ((k - shift) * a) / a0))), t0 = S0.t0 + ((j + 0.5) / S0.n) * S0.len, v0 = S0.lo[j] + f * (S0.hi[j] - S0.lo[j]);
    if (R.labAt(R.L.cx + t0 * R.w.ax + v0 * R.w.bx, R.L.cy + t0 * R.w.ay + v0 * R.w.by) === 1) { mm[y * m.w + x] = 1; c += 1; } }
  return { mask: { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: mm, count: c }, way: w, cost: 0 };
}
/** his part as "the thing from one of its ends up to a cut" - a handle: which end, how far (pixels), and how the thing's width steps there
 *  (wider beyond the cut = above 1). null = his part is not of that kind (a stripe in the middle, one side of the thing) */
type Cut = { atEnd: boolean; px: number; step: number; /** how wide his part is (the middle one of its slices), pixels */ wd: number };
function cutOf(R: Ref): Cut | null {
  const S = R.S, atEnd = R.pt > 0.5, at = (d: number) => (atEnd ? S.n - 1 - d : d); let d0 = 0; while (d0 < S.n && R.ps[at(d0)]) d0 += 1;
  if (d0 < 2 || d0 >= S.n) return null; for (let d = d0; d < S.n; d += 1) if (R.ps[at(d)]) return null;
  const wide = (d: number) => (d >= 0 && d < S.n ? S.hi[at(d)] - S.lo[at(d)] + 1 : 0), mid3 = (d: number) => [wide(d), wide(d + 1), wide(d + 2)].sort((x, y) => x - y)[1];
  const ws: number[] = []; for (let d = 0; d < d0; d += 1) ws.push(wide(d)); ws.sort((x, y) => x - y);
  return { atEnd, px: (d0 * S.len) / S.n, step: d0 >= 4 && d0 + 3 <= S.n ? mid3(d0) / Math.max(1, mid3(d0 - 3)) : 1, wd: ws[ws.length >> 1] };
}
/** (a picture that does not fit his picture, next to one where the part is known) the same thing a moment later, laid the same way round:
 *  his part is as long as it was a moment ago, from the same end (a handle stays as long - also when the head is edge-on, or behind the
 *  bike), and the cut is put where the thing's width steps as it does at the cut (within a third of that length). null = the thing is
 *  too short here to hold half the part: it is mostly hidden, nothing can be said */
function endCut(m: HalfMask, prev: Way, cut: Cut): { mask: HalfMask; way: Way; cut: Cut; /** the cut was put where the width steps (not only "as long as before") */ snapped: boolean } | null {
  const L = layOf(m); if (!L) return null;
  const p = L.ax * prev.ax + L.ay * prev.ay >= 0 ? 1 : -1, r = L.bx * prev.bx + L.by * prev.by >= 0 ? 1 : -1, w: Way = L.round ? prev : { ax: p * L.ax, ay: p * L.ay, bx: r * L.bx, by: r * L.by };
  const S = slicesOf(m, L, w); if (!S || S.len < 0.5 * cut.px) return null;
  const a = S.len / S.n, at = (d: number) => (cut.atEnd ? S.n - 1 - d : d), wide = (d: number) => (d >= 0 && d < S.n ? S.hi[at(d)] - S.lo[at(d)] + 1 : 0), mid3 = (d: number) => [wide(d), wide(d + 1), wide(d + 2)].sort((x, y) => x - y)[1];
  let end = cut.px / a, px = cut.px, snapped = false;
  // (walking from his part's end of the thing: the FIRST place where the width steps as it does at the cut - 1.4 times - between a third
  // of and one and a half times the length it had; a thing turning in 3D shows its part much shorter. None that clear: the biggest step there.)
  if (cut.step >= 1.4 || cut.step <= 1 / 1.4) { let best = -1, top = 1.25, first = -1; const stepAt = (e: number) => { const r0 = mid3(e) / Math.max(1, mid3(e - 3)); return cut.step >= 1 ? r0 : 1 / Math.max(r0, 1e-3); };
    for (let e = Math.max(3, Math.round(0.35 * end)); e <= Math.min(S.n - 3, Math.round(1.5 * end)); e += 1) { const q = stepAt(e); if (q > top) { top = q; best = e; } if (first < 0 && q >= 1.4) first = e; }
    if (first >= 0) { let e = first; while (e + 1 <= Math.min(S.n - 3, first + 3) && stepAt(e + 1) > stepAt(e)) e += 1; best = e; }   // (the top of that first step)
    if (best >= 0) { end = best; px = best * a; snapped = true; } }
  // (what shows at that end must be about as wide as his part was: only the hammer's HEAD showing, in the bike, is not its handle)
  { const ws: number[] = []; for (let d = 0; d < Math.min(S.n, end); d += 1) ws.push(wide(d)); ws.sort((x, y) => x - y); const now = ws[ws.length >> 1] ?? 0; if (now < 0.5 * cut.wd || now > 2 * cut.wd) return null; }
  const mm = new Uint8Array(m.w * m.h); let c = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; const k = Math.min(S.n - 1, Math.floor((((m.x0 + x - L.cx) * w.ax + (m.y0 + y - L.cy) * w.ay - S.t0) / S.len) * S.n)); if ((cut.atEnd ? S.n - 1 - k : k) < end) { mm[y * m.w + x] = 1; c += 1; } }
  return { mask: { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: mm, count: c }, way: w, cut: { ...cut, px }, snapped };
}
/** (Dec 6, measured on his hammer from another start picture: on 6 pictures Meta's hammer had the bike's seat post in it, on 12 it lay
 *  in the wrecked bike with bits of it - the thing's outline was not the hammer's any more, and the part was put on the post or nowhere.)
 *  HIS PART AS IT LOOKED A MOMENT AGO, FOUND AGAIN INSIDE THE THING: the part of the picture before (where it is known) is slid and turned
 *  a little until it lies inside the thing again AND its own free edge - where it bordered on paper, not on the rest of the thing - borders
 *  on paper again. Whatever else Meta's mask holds there (a post across the handle) is not under it and does not change.
 *  null = it does not fit anywhere near (under 85 in 100 points right), or the part has no free edge to hold on to. */
function refind(ref: { whole: HalfMask; part: HalfMask }, m: HalfMask): { mask: HalfMask; fit: number } | null {
  const P = ref.part, ins: number[] = [], out: number[] = []; let cx = 0, cy = 0, n = 0;
  for (let y = 0; y < P.h; y += 1) for (let x = 0; x < P.w; x += 1) if (P.m[y * P.w + x]) { cx += P.x0 + x; cy += P.y0 + y; n += 1; }
  if (n < 30) return null; cx /= n; cy /= n; const stepIn = Math.max(1, Math.round(Math.sqrt(n / 260)));
  for (let y = 0; y < P.h; y += stepIn) for (let x = 0; x < P.w; x += stepIn) if (P.m[y * P.w + x]) ins.push(P.x0 + x - cx, P.y0 + y - cy);
  // (its free edge: the pixels 2-3 steps outside the part that were not the thing either)
  for (let y = -3; y < P.h + 3; y += 1) for (let x = -3; x < P.w + 3; x += 1) { const X = P.x0 + x, Y = P.y0 + y; if (has(P, X, Y) || has(ref.whole, X, Y)) continue;
    if (((x + 3 * y) & 1) === 0 && (has(P, X - 2, Y) || has(P, X + 2, Y) || has(P, X, Y - 2) || has(P, X, Y + 2) || has(P, X - 3, Y) || has(P, X + 3, Y) || has(P, X, Y - 3) || has(P, X, Y + 3))) out.push(X - cx, Y - cy); }
  if (out.length < 0.4 * ins.length) return null;
  const cen = (w: HalfMask) => { let X = 0, Y = 0, k = 0; for (let y = 0; y < w.h; y += 2) for (let x = 0; x < w.w; x += 2) if (w.m[y * w.w + x]) { X += w.x0 + x; Y += w.y0 + y; k += 1; } return [X / Math.max(1, k), Y / Math.max(1, k)]; };
  const [ax, ay] = cen(ref.whole), [bx, by] = cen(m), tot = ins.length / 2 + out.length / 2;
  const score = (dx: number, dy: number, a: number) => { const c = Math.cos(a), sn = Math.sin(a); let ok = 0;
    for (let i = 0; i < ins.length; i += 2) if (has(m, Math.round(cx + dx + c * ins[i] - sn * ins[i + 1]), Math.round(cy + dy + sn * ins[i] + c * ins[i + 1]))) ok += 1;
    for (let i = 0; i < out.length; i += 2) if (!has(m, Math.round(cx + dx + c * out[i] - sn * out[i + 1]), Math.round(cy + dy + sn * out[i] + c * out[i + 1]))) ok += 1;
    return ok / tot; };
  let best = { v: -1, dx: 0, dy: 0, a: 0 }; const D = Math.PI / 180, t0x = bx - ax, t0y = by - ay;
  for (let a = -30; a <= 30; a += 5) for (let dy = -36; dy <= 36; dy += 3) for (let dx = -36; dx <= 36; dx += 3) { const v = score(t0x + dx, t0y + dy, a * D); if (v > best.v) best = { v, dx: t0x + dx, dy: t0y + dy, a: a * D }; }
  for (let round = 0; round < 2; round += 1) { const b0 = best; for (let a = -4; a <= 4; a += 1) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const v = score(b0.dx + dx, b0.dy + dy, b0.a + a * D); if (v > best.v) best = { v, dx: b0.dx + dx, dy: b0.dy + dy, a: b0.a + a * D }; } }
  if (best.v < 0.85) return null;
  // (the pixels of the thing that lie under the part so placed)
  const c = Math.cos(-best.a), sn = Math.sin(-best.a), mm = new Uint8Array(m.w * m.h); let k = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; const u = m.x0 + x - cx - best.dx, v = m.y0 + y - cy - best.dy, X = cx + c * u - sn * v, Y = cy + sn * u + c * v;
    if (has(P, Math.round(X), Math.round(Y))) { mm[y * m.w + x] = 1; k += 1; } }
  return k >= 0.7 * n ? { mask: { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: mm, count: k }, fit: best.v } : null;
}
/** HOW THICK THE THING IS AT EVERY PIXEL: the half-width of the fattest square that fits inside the thing and covers that pixel. A handle
 *  is "5" all over, a head "14" all over - also at its very rim, which is what tells a rim of the head from a handle. (on m's own box) */
export function thickAt(m: HalfMask): Uint8Array {
  const w = m.w + 2, h = m.h + 2, d = new Uint16Array(w * h);
  for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) if (m.m[(y - 1) * m.w + x - 1]) d[y * w + x] = Math.min(d[y * w + x - 1], d[(y - 1) * w + x], d[(y - 1) * w + x - 1], d[(y - 1) * w + x + 1]) + 1;
  for (let y = m.h; y >= 1; y -= 1) for (let x = m.w; x >= 1; x -= 1) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x], d[y * w + x + 1] + 1, d[(y + 1) * w + x] + 1, d[(y + 1) * w + x + 1] + 1, d[(y + 1) * w + x - 1] + 1);
  // (the middles: pixels no neighbour lies deeper than; the fattest first, each paints its square)
  const mids: number[] = []; for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) { const v = d[y * w + x]; if (!v) continue; if (d[y * w + x - 1] <= v && d[y * w + x + 1] <= v && d[(y - 1) * w + x] <= v && d[(y + 1) * w + x] <= v && d[(y - 1) * w + x - 1] <= v && d[(y - 1) * w + x + 1] <= v && d[(y + 1) * w + x - 1] <= v && d[(y + 1) * w + x + 1] <= v) mids.push(y * w + x); }
  mids.sort((a, b) => d[b] - d[a]); const t = new Uint8Array(m.w * m.h);
  for (const k of mids) { const r = d[k], x = (k % w) - 1, y = ((k / w) | 0) - 1, v = Math.min(255, r); for (let yy = Math.max(0, y - r + 1); yy <= Math.min(m.h - 1, y + r - 1); yy += 1) for (let xx = Math.max(0, x - r + 1); xx <= Math.min(m.w - 1, x + r - 1); xx += 1) { const q = yy * m.w + xx; if (m.m[q] && t[q] < v) t[q] = v; } }
  // (a fat thing's rounded rim is not covered by the fattest SQUARE - the head's curved edge came out "thin" and went green on the smeared
  // picture: every pixel is as thick as the thickest of the thing within 3 pixels of it)
  const u = new Uint8Array(m.w * m.h), R = 3;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { const q = y * m.w + x; if (!m.m[q]) continue; let v = t[q];
    for (let yy = Math.max(0, y - R); yy <= Math.min(m.h - 1, y + R); yy += 1) for (let xx = Math.max(0, x - R); xx <= Math.min(m.w - 1, x + R); xx += 1) { const w2 = t[yy * m.w + xx]; if (w2 > v) v = w2; } u[q] = v; }
  return u;
}
/** (Dec 6, 02:45, the PM: "each start picture finds a new place where the part leaks ... a general rule, not a per-case cut")
 *  THE THICKNESS RULE. On his picture his part and the rest of the thing are each about one thickness (a handle 5, a head 14). When those two
 *  are clearly apart (1.5 times), a pixel can be his part on another picture only if the thing is, right there, in his part's thickness
 *  class and not in the rest's - whatever laid the part there. It works both ways (he coloured the head: the handle stays). A thing whose
 *  part and rest are equally thick (a stripe of a ball) has no such rule. -> null, or what tells "the rest's class" on a picture */
function thicknessRule(whole0: HalfMask, part0: HalfMask): { thin: boolean; apart: number; mine: number; rest: number } | null {
  const t = thickAt(whole0), a: number[] = [], b: number[] = [];
  for (let y = 0; y < whole0.h; y += 1) for (let x = 0; x < whole0.w; x += 1) { const q = y * whole0.w + x; if (!whole0.m[q]) continue; (has(part0, whole0.x0 + x, whole0.y0 + y) ? a : b).push(t[q]); }
  if (a.length < 12 || b.length < 12) return null; a.sort((x, y) => x - y); b.sort((x, y) => x - y); const ta = a[a.length >> 1], tb = b[b.length >> 1];
  if (Math.max(ta, tb) < 1.5 * Math.min(ta, tb)) return null;
  return { thin: ta < tb, apart: Math.max(ta, tb) / Math.min(ta, tb), mine: ta, rest: tb };
}
/** the part without the pixels where the thing is in the rest's thickness class. The line between the two classes is drawn on THIS picture,
 *  from the part itself: a thing comes nearer and turns, so "5" on his picture can be "8" here (measured: with his picture's own line the
 *  handle itself was taken away on 162-163). His part's thickness here = what the thinner quarter of the laid part has (the thicker quarter
 *  when his part is the thick one); the line lies half-way (in ratio) to where the rest would be. */
function byThickness(part: HalfMask, whole: HalfMask, rule: { thin: boolean; apart: number; mine: number; rest: number }): HalfMask {
  const t = thickAt(whole), vals: number[] = [], at = (x: number, y: number) => { const X = part.x0 + x - whole.x0, Y = part.y0 + y - whole.y0; return X < 0 || Y < 0 || X >= whole.w || Y >= whole.h ? 0 : t[Y * whole.w + X]; };
  for (let y = 0; y < part.h; y += 1) for (let x = 0; x < part.w; x += 1) if (part.m[y * part.w + x]) { const v = at(x, y); if (v) vals.push(v); }
  if (vals.length < 12) return part; vals.sort((a, b) => a - b); const own = vals[Math.floor((rule.thin ? 0.25 : 0.75) * (vals.length - 1))]; let line = rule.thin ? own * Math.sqrt(rule.apart) : own / Math.sqrt(rule.apart);
  // (two more lines, the strictest counts. (1) When the thing shows BOTH thicknesses on this picture - its thin tenth and its thick tenth are as
  // far apart as the two classes were - the line lies between those two. (2) Never as thick (as thin) as the REST was on his own picture:
  // measured where Meta has only the hammer's head - everything laid on it is "the part itself" by the line above, and the head went green.)
  { const two = twoClasses(t, rule.apart); if (two) line = rule.thin ? Math.min(line, two) : Math.max(line, two);
    line = rule.thin ? Math.min(line, rule.rest - 0.5) : Math.max(line, rule.rest + 0.5); }
  const mm = new Uint8Array(part.w * part.h); let c = 0;
  for (let y = 0; y < part.h; y += 1) for (let x = 0; x < part.w; x += 1) { if (!part.m[y * part.w + x]) continue; const v = at(x, y); if (v && (rule.thin ? v <= line : v >= line)) { mm[y * part.w + x] = 1; c += 1; } }
  return c === part.count ? part : { ...part, m: mm, count: c };
}
/** does the thing show BOTH thicknesses on this picture (its thin tenth and its thick tenth as far apart as the two classes were on his
 *  picture)? -> the line between them, or 0 (only one of them shows: the head alone, the hammer edge-on, a smear) */
function twoClasses(t: Uint8Array, apart: number): number {
  const all: number[] = []; for (let i = 0; i < t.length; i += 1) if (t[i]) all.push(t[i]); if (all.length < 12) return 0; all.sort((a, b) => a - b);
  const lo = all[Math.floor(0.1 * (all.length - 1))], hi = all[Math.floor(0.9 * (all.length - 1))]; return hi >= lo * Math.pow(apart, 0.75) ? Math.sqrt(lo * hi) : 0;
}
/** (the last resort, where a picture neither fits his picture nor can be guided by its neighbours) when the thing plainly shows both
 *  thicknesses there, his part is the part of the thing in HIS thickness class - its biggest piece. null = it does not show both. */
function byClass(whole: HalfMask, rule: { thin: boolean; apart: number }): HalfMask | null {
  const t = thickAt(whole), line = twoClasses(t, rule.apart); if (!line) return null;
  const keep = new Uint8Array(whole.w * whole.h), lab = new Int32Array(whole.w * whole.h); for (let i = 0; i < keep.length; i += 1) if (t[i] && (rule.thin ? t[i] <= line : t[i] >= line)) keep[i] = 1;
  let top = 0, topId = 0, id = 0;
  for (let i0 = 0; i0 < keep.length; i0 += 1) { if (!keep[i0] || lab[i0]) continue; id += 1; lab[i0] = id; const st = [i0]; let n = 0;
    while (st.length) { const k = st.pop()!, x = k % whole.w, y = (k / whole.w) | 0; n += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= whole.w || Y >= whole.h) continue; const j = Y * whole.w + X; if (keep[j] && !lab[j]) { lab[j] = id; st.push(j); } } }
    if (n > top) { top = n; topId = id; } }
  if (top < 12) return null; const mm = new Uint8Array(keep.length); for (let i = 0; i < mm.length; i += 1) if (lab[i] === topId) mm[i] = 1;
  return { x0: whole.x0, y0: whole.y0, w: whole.w, h: whole.h, m: mm, count: top };
}
const has = (m: HalfMask, X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };

type Ref = { L: Lay; w: Way; S: Slices; labAt: (X: number, Y: number) => number; /** where his part lies along the thing (0 = its start, 1 = its end) and how long it is, pixels */ pt: number; pl: number; /** for every slice: is it (mostly) his part */ ps: Uint8Array };
/** a picture where the part is known (his own, or the picture before): every place near the thing is "his part" or "the rest", by the nearest pixel of the thing */
function refOf(whole: HalfMask, part: HalfMask, way?: Way, his = false): Ref | null {
  const L = layOf(whole); if (!L) return null; const w = way ?? { ax: L.ax, ay: L.ay, bx: L.bx, by: L.by }, S = slicesOf(whole, L, w); if (!S) return null;
  const pad = 6, gw = whole.w + 2 * pad, gh = whole.h + 2 * pad, gx0 = whole.x0 - pad, gy0 = whole.y0 - pad, lab = new Int8Array(gw * gh).fill(-1), q: number[] = [];
  for (let y = 0; y < whole.h; y += 1) for (let x = 0; x < whole.w; x += 1) if (whole.m[y * whole.w + x]) { const k = (y + pad) * gw + x + pad; lab[k] = has(part, whole.x0 + x, whole.y0 + y) ? 1 : 0; q.push(k); }
  // (his picture: Meta's thing is a hair wider than his paint, and may reach past it at the handle's very end. "The rest" is only what lies
  // beyond the cut - the big pieces of the thing outside his paint; a rim or sliver of it, next to his paint, is his part too)
  if (his) { for (const k of q) if (lab[k] === 0 && [k - 1, k + 1, k - gw, k + gw].some((j) => lab[j] === 1)) lab[k] = 2; for (const k of q) if (lab[k] === 2) lab[k] = 1;
    const comp = new Int32Array(gw * gh), sizes: number[] = [0]; for (const k0 of q) { if (lab[k0] !== 0 || comp[k0]) continue; const id = sizes.length, st = [k0]; comp[k0] = id; let n = 0; while (st.length) { const k = st.pop()!; n += 1; for (const j of [k - 1, k + 1, k - gw, k + gw]) if (lab[j] === 0 && !comp[j]) { comp[j] = id; st.push(j); } } sizes.push(n); }
    const top = Math.max(...sizes); for (const k of q) if (lab[k] === 0 && sizes[comp[k]] < 0.2 * top) lab[k] = 1; }
  let tLo = Infinity, tHi = -Infinity, tSum = 0, tN = 0; for (const k of q) if (lab[k] === 1) { const t = (gx0 + (k % gw) - L.cx) * w.ax + (gy0 + ((k / gw) | 0) - L.cy) * w.ay; tLo = Math.min(tLo, t); tHi = Math.max(tHi, t); tSum += t; tN += 1; }
  const pt = tN ? (tSum / tN - S.t0) / S.len : 0.5, pl = tN ? tHi - tLo + 1 : 0, pn = new Float32Array(S.n), an = new Float32Array(S.n), ps = new Uint8Array(S.n);
  for (const k of q) { const j = Math.min(S.n - 1, Math.max(0, Math.floor((((gx0 + (k % gw) - L.cx) * w.ax + (gy0 + ((k / gw) | 0) - L.cy) * w.ay - S.t0) / S.len) * S.n))); an[j] += 1; if (lab[k] === 1) pn[j] += 1; }
  for (let j = 0; j < S.n; j += 1) ps[j] = pn[j] > 0.5 * an[j] ? 1 : 0;
  for (let i = 0; i < q.length; i += 1) { const k = q[i], x = k % gw, y = (k / gw) | 0;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const j = ny * gw + nx; if (lab[j] >= 0) continue; lab[j] = lab[k]; q.push(j); } }
  return { L, w, S, pt, pl, ps, labAt: (X, Y) => lab[Math.min(gh - 1, Math.max(0, Math.round(Y) - gy0)) * gw + Math.min(gw - 1, Math.max(0, Math.round(X) - gx0))] };
}
/** the thing on a picture (m) laid over the thing on a picture where the part is known (R) -> his part of m, and the way m was laid */
function layOver(R: Ref, m: HalfMask, prev: Way, byEnd = false): { mask: HalfMask; way: Way; cost: number } | null {
  const L = layOf(m); if (!L) return null;
  if (byEnd) return fromEnd(R, m, L, prev);
  // (which end is which, and which side is which: the 4 ways to lay it; a round thing keeps the way of the picture before)
  const ways: Way[] = L.round ? [prev] : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([p, r]) => ({ ax: p * L.ax, ay: p * L.ay, bx: r * L.bx, by: r * L.by }));
  let best: { w: Way; S: Slices; to: Float32Array } | null = null, low = Infinity; const S0 = R.S;
  for (const w of ways) { const S = slicesOf(m, L, w); if (!S) continue; const f = matchSlices(S.wn, S0.wn); let side = 0; for (let k = 0; k < S.n; k += 1) side += Math.abs(S.mid[k] - S0.mid[Math.round(f.to[k])]); side /= S.n;
    const far = (w.ax * prev.ax + w.ay * prev.ay > 0 ? 0 : 0.5) + (w.bx * prev.bx + w.by * prev.by > 0 ? 0 : 0.5), v = f.cost + 0.5 * side + 0.03 * far;
    if (v < low) { low = v; best = { w, S, to: f.to }; } }
  if (!best) return null; const { w, S, to } = best, mm = new Uint8Array(m.w * m.h); let c = 0;
  // (Dec 6, measured: on 3 pictures Meta's hammer had the bike's seat post in it, standing across the handle - those slices were "the
  // handle, only wider" and the post went green.) Where a slice of his part is much wider than his part usually is
  // (1.6 times its middle width), only the band his part runs in there is his part: what sticks out sideways is something else.
  const isP = (k: number) => R.ps[Math.min(S0.n - 1, Math.max(0, Math.round(to[k])))] === 1, band = new Map<number, [number, number]>();
  { const all: number[] = []; for (let k = 0; k < S.n; k += 1) if (isP(k)) all.push(S.hi[k] - S.lo[k] + 1); all.sort((a, b) => a - b); const wl = all[all.length >> 1] ?? 0;
    const wide = (k: number) => S.hi[k] - S.lo[k] + 1 > 1.6 * wl;
    for (let k = 0; k < S.n && all.length >= 8; k += 1) { if (!isP(k) || !wide(k)) continue; const ms: number[] = [];
      // (where his part runs there: the middle of the 6 nearest slices of it that are not too wide)
      for (let d = 1; d < S.n && ms.length < 6; d += 1) for (const j of [k - d, k + d]) if (j >= 0 && j < S.n && isP(j) && !wide(j)) ms.push((S.hi[j] + S.lo[j]) / 2);
      if (ms.length < 3) continue; ms.sort((a, b) => a - b); const ml = ms[ms.length >> 1]; band.set(k, [ml - wl / 2 - 1, ml + wl / 2 + 1]); } }
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue;
    const dx = m.x0 + x - L.cx, dy = m.y0 + y - L.cy, k = Math.min(S.n - 1, Math.floor(((dx * w.ax + dy * w.ay - S.t0) / S.len) * S.n)), v = dx * w.bx + dy * w.by, span = S.hi[k] - S.lo[k], f = span > 0 ? (v - S.lo[k]) / span : 0.5;
    const bd = band.get(k); if (bd) { if (v >= bd[0] && v <= bd[1]) { mm[y * m.w + x] = 1; c += 1; } continue; }
    const j = Math.min(S0.n - 1, Math.max(0, Math.round(to[k]))), t0 = S0.t0 + ((j + 0.5) / S0.n) * S0.len, v0 = S0.lo[j] + f * (S0.hi[j] - S0.lo[j]);
    if (R.labAt(R.L.cx + t0 * R.w.ax + v0 * R.w.bx, R.L.cy + t0 * R.w.ay + v0 * R.w.by) === 1) { mm[y * m.w + x] = 1; c += 1; } }
  return { mask: { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: mm, count: c }, way: w, cost: low };
}

/** whole0 / part0 = the thing and his part of it on his picture; wholes = the thing on every picture (Meta's). -> his part on every picture.
 *  Every picture is laid over HIS picture (no drift, however long the clip); only where it does not fit his picture the picture before is the guide. */
export function partInThing(whole0: HalfMask, part0: HalfMask, wholes: ReadonlyMap<number, HalfMask>, own: number, count: number): Map<number, HalfMask> {
  const out = new Map<number, HalfMask>(), R0 = refOf(whole0, part0, undefined, true); if (!R0) return out;
  type Known = { whole: HalfMask; part: HalfMask; way: Way; hops: number; cut?: Cut | null; /** how well the weakest step of the way from the sure picture fitted (1 = the sure picture itself) */ fit?: number };
  // 1. every picture laid over his picture, walking out from it both ways (the way it was laid on the last sure picture breaks ties)
  // (how well a picture fits his picture is judged against this clip's own usual fit: "sure" = no worse than 1.3 times the middle one.
  // Measured on his hammer: 0.06-0.10 where it is seen whole, 0.11-0.25 where it is edge-on, half hidden or smeared.)
  const sure = new Map<number, Known>([[own, { whole: whole0, part: part0, way: R0.w, hops: 0 }]]), rough = new Map<number, HalfMask>(), laid = new Map<number, { m: HalfMask; a: NonNullable<ReturnType<typeof layOver>> }>();
  for (const dir of [1, -1]) { let way0: Way = R0.w, usual = Infinity; const seen: number[] = [];
    for (let i = own + dir; i >= 0 && i < count; i += dir) { const m = wholes.get(i); if (!m) continue; const a = layOver(R0, m, way0); if (!a) continue;
      laid.set(i, { m, a });
      seen.push(a.cost); if (a.cost <= usual) way0 = a.way; if (seen.length >= 5) { const v = [...seen].sort((x, y) => x - y); usual = Math.max(0.06, 1.3 * v[v.length >> 1]); } } }
  { const v = [...laid.values()].map((x) => x.a.cost).sort((x, y) => x - y), fits = v.length ? Math.max(0.06, 1.3 * v[v.length >> 1]) : 0;   // (under 6 hundredths of the thing's width off, slice by slice, is a fit on any clip)
    for (const [i, { m, a }] of laid) if (a.cost <= fits) sure.set(i, { whole: m, part: a.mask, way: a.way, hops: 0 }); else rough.set(i, a.mask); }
  // (a picture can fit his picture and still be wrong - only the hammer's head showing, laid over the whole hammer: his part must be about
  // as much of the thing as on the other sure pictures, half to one and a half times the middle share; else that picture is not sure)
  const shareOf = (k: Known) => k.part.count / Math.max(1, k.whole.count), shares = [...sure.values()].map(shareOf).sort((a, b) => a - b), share = shares[shares.length >> 1];
  for (const [i, k] of [...sure]) if (i !== own && (shareOf(k) < 0.5 * share || shareOf(k) > 1.5 * share)) { sure.delete(i); rough.set(i, k.part); }
  // 2. a picture that does not fit his picture (the hammer seen edge-on: its head no wider than its handle; its head behind the bike): the
  // sure picture nearest to it is the guide, handed on from picture to picture (fromEnd) - from before it and from after it, the shorter
  // way wins, 24 pictures (a second) at most. No such guide: as it lies over his picture - when that gives about as much of the thing as his part
  // is on the sure pictures; else the part cannot be made out there (the thing is mostly hidden) and that picture is left alone.
  // (the thickness rule, on every sure picture: where it takes more than three tenths of the part away, that picture was not laid right -
  // it is not sure any more and the pictures next to it guide it)
  const rule = thicknessRule(whole0, part0);
  if (rule) for (const [i, k] of [...sure]) { if (i === own) continue; const f = byThickness(k.part, k.whole, rule); if (f.count < 0.7 * k.part.count) { sure.delete(i); rough.set(i, f); } else if (f !== k.part) sure.set(i, { ...k, part: f }); }
  // (Dec 6, 03:40, the sweep: started on picture 120 - the hammer in the wrecked bike, seen short - almost no picture "fits his picture"
  // and 182 pictures got nothing.) A picture that does not fit his picture, but where the thing plainly shows both thicknesses: his part is
  // the thing's own piece of his thickness there - as sure as a fit, and a guide for its neighbours. (About as much of the thing as a part
  // can be: from a fifth of the usual share to two and a half times - his own picture may show the part short.)
  // Only where the thing is as big as it usually is (within a tenth of its usual size over the clip): bigger, and Meta has something else
  // in it there (the bike's post the hammer lies on) whose thickness says nothing - the pictures next to it guide that one.
  const sizes = [...wholes.values()].map((w) => w.count).sort((a, b) => a - b), usual = sizes[sizes.length >> 1] ?? 0;
  if (rule) for (let i = 0; i < count; i += 1) { if (i === own || sure.has(i)) continue; const w = wholes.get(i); if (!w || w.count > 1.1 * usual || w.count < 0.85 * usual) continue; const c = byClass(w, rule);
    if (c && c.count >= 0.2 * share * w.count && c.count <= 2.5 * share * w.count && c.count <= 0.8 * w.count) { const L = layOf(w); sure.set(i, { whole: w, part: c, way: L ? { ax: L.ax, ay: L.ay, bx: L.bx, by: L.by } : R0.w, hops: 0 }); rough.delete(i); } }
  const chained = new Map<number, Known>(), cuts = new Map<number, Cut | null>();
  const cutAt = (i: number, k: Known): Cut | null => { if (!cuts.has(i)) { const R = i === own ? R0 : refOf(k.whole, k.part, k.way); cuts.set(i, R ? cutOf(R) : null); } return cuts.get(i)!; };
  for (const dir of [1, -1]) { let last: Known | null = null;
    for (let i = dir > 0 ? 0 : count - 1; i >= 0 && i < count; i += dir) { const m = wholes.get(i); if (!m) continue;
      const s = sure.get(i); if (s) { last = { ...s, cut: cutAt(i, s) }; continue; }
      if (!last || last.hops >= 24) { last = null; continue; }
      let next: Known | null = null; const again = refind(last, m);
      const lf: number = last.fit ?? 1;
      // (the handle found again by sliding is as long as it was on the sure picture; where the hammer is seen shorter it reaches into the
      // head - the thickness rule below takes that away again, as it does for every way a part was laid)
      if (again) next = { whole: m, part: again.mask, way: last.way, hops: last.hops + 1, cut: last.cut, fit: Math.min(lf, again.fit) };
      // (from before and from after: the way whose weakest step fitted better wins - a smeared picture is a poor guide; then the shorter way)
      last = next; if (next) { const had = chained.get(i), q = (k: Known) => Math.round((k.fit ?? 1) * 20); if (!had || q(next) > q(had) || (q(next) === q(had) && next.hops < had.hops)) chained.set(i, next); } } }
  for (let i = 0; i < count; i += 1) { let p = i === own ? part0 : sure.get(i)?.part ?? chained.get(i)?.part;
    // (neither sure nor guided. With a thickness rule: only where the thing shows both thicknesses on this picture - as it lies over his
    // picture, what is his thickness; nothing left of that: the thing's own piece of his thickness. Where it shows only one thickness - Meta
    // has only the hammer's head there, or a smear - nothing can be said and the picture is left alone. Without a rule: as before.)
    if (!p) { const r = rough.get(i), w = wholes.get(i), okSize = (q: HalfMask | null | undefined) => q && w && q.count >= (rule ? 0.2 : 0.5) * share * w.count && q.count <= (rule ? 2.5 : 1.5) * share * w.count && q.count <= 0.8 * w.count;
      if (w && rule) { if (twoClasses(thickAt(w), rule.apart)) { const f = r ? byThickness(r, w, rule) : null; p = okSize(f) ? f! : undefined; if (!p) { const c = byClass(w, rule); if (okSize(c)) p = c!; } } }
      else if (okSize(r)) p = r; }
    if (p && rule && i !== own) { const w = wholes.get(i); if (w) p = byThickness(p, w, rule); }   // (whatever laid it there: never the rest's thickness)
    if (p && p.count >= 4) out.set(i, p); }
  return out;
}
