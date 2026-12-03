// (Dec 2, "arms and legs") PAINT AN ARM, RUB OUT A LEG: his stroke is on a PART of a body. The body is read on every picture (bodyRead.ts), and the
// ink of exactly that part is the thing there: every pixel of his colour belongs to the part of the body it lies nearest to. Arms that cross stay two
// arms. Pure pixel math, free, no AI.
import type { SharpLike } from "./headGuide.ts";
import { bodyOf, figuresOn, seenOn, type BodyRead } from "./bodyGuide.ts";
import { darkOf, bodyStory, goesOn } from "./bodyRead.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 992, PARTS: readonly (readonly [number, number])[] = [[1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]], TIPS = new Set([5, 7, 9, 11]);
/** a stretch of a part of the body: from t0 to t1 of the way along it */
type Cover = { part: number; t0: number; t1: number };
export type BodyThing = { read: BodyRead; own: number; cover: Cover[]; /** how far his stroke went past the end of the line - a hand, a foot (head sizes) */ hand: number; mine: Float64Array; st: (Float64Array | null)[]; pins: Map<number, ((J: Float64Array) => number) | null>; hw: number; hh: number; load: (i: number) => Promise<Half>; /** the pictures as they are now (null = nothing was edited before) */ now: ((i: number) => Promise<Half>) | null };

/** his colour's ink on a picture: which part of the body every pixel belongs to (part + 1; 0 = none of his, 99 = his colour but not this body), and how far along it */
export type Inked = { x0: number; y0: number; w: number; h: number; own: Uint8Array; t: Float32Array; /** his colour, near no part of the body and no scenery (manPart.ts); 2 = surely his */ loose: Uint8Array; /** (manPart.ts) surely not his: the ground's line, something thick past his foot */ not: Uint8Array };
export function inkParts(b: BodyRead, i: number, J: ArrayLike<number>, f: Half, hand = 1.35, stood: ReadonlySet<number> | null = null, whole = false): Inked | null {
  const s = f.w / W, R = b.R * s, hd = b.story.at[i]; if (!hd) return null; const hx = 2 * hd.x * s, hy = 2 * hd.y * s, hr = 2 * hd.r * s, P = Array.from({ length: 24 }, (_, k) => J[k] * s);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let j = 0; j < 12; j += 1) { x0 = Math.min(x0, P[2 * j]); x1 = Math.max(x1, P[2 * j]); y0 = Math.min(y0, P[2 * j + 1]); y1 = Math.max(y1, P[2 * j + 1]); }
  x0 = Math.max(0, Math.floor(x0 - 1.6 * R)); y0 = Math.max(0, Math.floor(y0 - 1.6 * R)); x1 = Math.min(f.w - 1, Math.ceil(x1 + 1.6 * R)); y1 = Math.min(f.h - 1, Math.ceil(y1 + 1.6 * R)); if (x1 - x0 < 4 || y1 - y0 < 4) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, own = new Uint8Array(w * h), loose = new Uint8Array(w * h), not = new Uint8Array(w * h), t = new Float32Array(w * h), c = b.colour, black = c[0] + c[1] + c[2] < 150, plain = !black && Math.max(...c) - Math.min(...c) < 16, tol = Math.max(...c) - Math.min(...c) < 40 ? 75 : 130, PW = W >> 2;
  const dark = black ? darkOf(f.rgb) : 330, his = (q: number) => { const r = f.rgb[3 * q], g = f.rgb[3 * q + 1], e = f.rgb[3 * q + 2]; return black ? r + g + e < dark && Math.max(r, g, e) - Math.min(r, g, e) < 60 : Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(e - c[2]) < tol && (!plain || Math.max(r, g, e) - Math.min(r, g, e) < 20); };
  const sx = b.slid[2 * i], sy = b.slid[2 * i + 1], cell = (x: number, y: number, n: number) => { const X = Math.min(PW - 1, (x / s) >> 2) - sx, Y = Math.min(n, (y / s) >> 2) - sy; return X < 0 || Y < 0 || X >= PW || Y > n ? -1 : Y * PW + X; };   // (where that is in the scenery's own picture: the camera may have slid)
  const scenery = (x: number, y: number) => { const c0 = cell(x, y, (b.H >> 2) - 1), e = 3 * c0, p = b.plates[b.of[i]]; if (c0 < 0) return false; return black ? p[e] + p[e + 1] + p[e + 2] < (dark < 330 ? dark : 420) : Math.abs(p[e] - c[0]) + Math.abs(p[e + 1] - c[1]) + Math.abs(p[e + 2] - c[2]) < tol; };
  // (a solid thing in his colour - a dark mat, a car - is not his: thicker than any line or hand of his)
  const mass = new Uint8Array(w * h), T = Math.max(5 * s, 0.5 * R); { const d = new Float32Array(w * h), g = new Float32Array(w * h).fill(1e6); let any = false;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const k = y * w + x; if (!his((y0 + y) * f.w + x0 + x)) continue; const X = x0 + x, Y = y0 + y; if ((X - hx) ** 2 + (Y - hy) ** 2 < (1.15 * hr) ** 2) continue; d[k] = Math.min(x ? d[k - 1] : T, y ? d[k - w] : T, x && y ? d[k - w - 1] + 0.41 : T, y && x < w - 1 ? d[k - w + 1] + 0.41 : T) + 1; }
    for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const k = y * w + x; if (!d[k]) continue; d[k] = Math.min(d[k], (x < w - 1 ? d[k + 1] : T) + 1, (y < h - 1 ? d[k + w] : T) + 1, x < w - 1 && y < h - 1 ? d[k + w + 1] + 1.41 : 1e6, y < h - 1 && x ? d[k + w - 1] + 1.41 : 1e6); if (d[k] > T) { g[k] = 0; any = true; } }
    if (any) { for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const k = y * w + x; g[k] = Math.min(g[k], x ? g[k - 1] + 1 : 1e6, y ? g[k - w] + 1 : 1e6, x && y ? g[k - w - 1] + 1.41 : 1e6, y && x < w - 1 ? g[k - w + 1] + 1.41 : 1e6); } for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const k = y * w + x; g[k] = Math.min(g[k], x < w - 1 ? g[k + 1] + 1 : 1e6, y < h - 1 ? g[k + w] + 1 : 1e6, x < w - 1 && y < h - 1 ? g[k + w + 1] + 1.41 : 1e6, y < h - 1 && x ? g[k + w - 1] + 1.41 : 1e6); if (g[k] < T + 3) mass[k] = 1; }
      // (inside something dark, what is clearly darker still is his line)
      if (black) { const at = (k: number) => { const q = 3 * ((y0 + ((k / w) | 0)) * f.w + x0 + (k % w)); return f.rgb[q] + f.rgb[q + 1] + f.rgb[q + 2]; }, sums: number[] = []; for (let k = 0; k < mass.length; k += 5) if (mass[k] && d[k]) sums.push(at(k)); sums.sort((a, e) => a - e); const mid = sums[sums.length >> 1] ?? 0; if (mid > 95) for (let k = 0; k < mass.length; k += 1) if (mass[k] && at(k) < mid - 65) mass[k] = 0; } } }
  // (a shin read on the rim of a trampoline, far below his head: never painted)
  const L = b.lines[i], rim = [7, 9].map((p) => { const [a, e] = PARTS[p]; return L && J[2 * e + 1] > 2 * hd.y + 3 * b.R && goesOn(L, b.R, J[2 * a], J[2 * a + 1], J[2 * e], J[2 * e + 1]) ? p : -1; });
  const near = (0.33 * R) ** 2, far: number[] = [];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const q = y * f.w + x; if (!his(q)) continue; const k = (y - y0) * w + x - x0; if (mass[k] || b.stills[b.of[i]][cell(x, y, (b.H - 1) >> 2)] === 2 || (x - hx) ** 2 + (y - hy) ** 2 < (1.05 * hr + 1.5) ** 2) { own[k] = 99; continue; }
    let bd = Infinity, bp = -1, bt = 0; for (let p = 0; p < PARTS.length; p += 1) { const [a, e] = PARTS[p], ax = P[2 * a], ay = P[2 * a + 1], dx = P[2 * e] - ax, dy = P[2 * e + 1] - ay, u = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-6), v = u < 0 ? 0 : u > 1 ? 1 : u, d = (ax + v * dx - x) ** 2 + (ay + v * dy - y) ** 2; if (d < bd - 0.2) { bd = d; bp = p; bt = u; } }
    if (bd < near && !rim.includes(bp)) { own[k] = bp + 1; t[k] = bt; } else { own[k] = 99; far.push(k); if (!rim.includes(bp) && !scenery(x, y)) loose[k] = 1; }
  }
  // (a hand or a foot goes on past the end of its line: the ink that hangs on it, never the ground or other scenery)
  let edge = far.filter((k) => k % w > 0 && k % w < w - 1 && k >= w && k < w * (h - 1));
  for (let step = 0; step < 1.3 * R && edge.length; step += 1) { const next: number[] = [], set: [number, number][] = []; for (const k of edge) { let p = 0; for (const e of [k - 1, k + 1, k - w, k + w]) if (own[e] && own[e] < 99 && TIPS.has(PARTS[own[e] - 1][1]) && t[e] > 0.85) { p = own[e]; break; } if (!p) { next.push(k); continue; } const tip = PARTS[p - 1][1], x = x0 + (k % w), y = y0 + ((k / w) | 0); if ((x - P[2 * tip]) ** 2 + (y - P[2 * tip + 1]) ** 2 < (hand * R) ** 2 && !scenery(x, y)) set.push([k, p]); } if (!set.length) break; for (const [k, p] of set) { own[k] = p; t[k] = 1.2; } edge = next; }
  const was = own.slice(); ribbon(P, { x0, y0, w, h, own, t });
  if (whole) looseOf();   // (an arm or a leg needs none of this: not slower than before)
  return { x0, y0, w, h, own, t, loose, not };
  /** the ground's line, followed along from where it is surely scenery: a thin line that goes on nearly level, also past the place the camera first saw. Where he stands on it, it is his */
  function groundLine(rims: [number, number, number][]): [number, number, number][] {
    const most = 1.7 * (L?.lw ?? 4) * s + 2, out: [number, number, number][] = [], runs = new Map<number, [number, number][]>(), seen = new Set<number>();
    const at = (X: number) => { let r = runs.get(X); if (r) return r; r = []; let a = -1; for (let y = y0; y <= y1 + 1; y += 1) { const on1 = y <= y1 && his(y * f.w + X); if (on1 && a < 0) a = y; if (!on1 && a >= 0) { r.push([a, y - 1]); a = -1; } } runs.set(X, r); return r; };
    const thin = (X: number, Y: number, r = 1.6) => { if (X < 0 || X >= f.w) return null; let b1: [number, number] | null = null, bd = r; for (const q of at(X)) { const e = Math.abs((q[0] + q[1]) / 2 - Y); if (e <= bd && q[1] - q[0] + 1 <= most) { bd = e; b1 = q; } } return b1; };
    for (let X = 4; X < f.w - 4; X += 7) for (const q of at(X)) { const Y = (q[0] + q[1]) / 2; if (q[1] - q[0] + 1 > most || seen.has(X * 4096 + q[0]) || !scenery(X, Math.round(Y)) || (stood !== null && stood.has(cell(X, Math.round(Y), (b.H >> 2) - 1))) || !thin(X - 4, Y) || !thin(X + 4, Y)) continue;
      const line: [number, number, number][] = [[X, q[0], q[1]]]; for (const d of [-1, 1]) { let y = Y, m = 0, gap = 0; const hist: number[] = [Y]; for (let x = X + d; x >= 0 && x < f.w && gap < 3 * R; x += d) { const r = thin(x, y + m, gap ? 2.2 + 0.03 * gap : 1.6); if (!r) { gap += 1; y += m; continue; } gap = 0; const c = (r[0] + r[1]) / 2; hist.push(c); y = c; const k = Math.min(24, hist.length - 1); m = k > 8 ? Math.max(-0.2, Math.min(0.2, (c - hist[hist.length - 1 - k]) / k)) : 0; line.push([x, r[0], r[1]]); } }
      for (const l of line) seen.add(l[0] * 4096 + l[1]); if (line.length < 6 * R) continue; rims.push(...line); line.sort((u, v) => u[0] - v[0]);
      // (an arm of a man lying there is no ground: a piece counts when it goes on past him, or lies on the straight way between two such pieces)
      const pieces: [number, number, number][][] = []; for (const l of line) { const p = pieces[pieces.length - 1]; if (p && l[0] - p[p.length - 1][0] <= 2) p.push(l); else pieces.push([l]); }
      const past = (p: [number, number, number][]) => p[0][0] < x0 + 0.6 * R || p[p.length - 1][0] > x1 - 0.6 * R, sure1 = pieces.filter((p) => past(p) && p.length > 0.5 * R), mid1 = (l: [number, number, number]) => (l[1] + l[2]) / 2; if (!sure1.length) continue;
      for (const p of pieces) { if (sure1.includes(p)) { out.push(...p); continue; } const m1 = p[p.length >> 1], L1 = sure1.filter((q) => q[q.length - 1][0] < p[0][0]).pop(), R1 = sure1.find((q) => q[0][0] > p[p.length - 1][0]), u = L1?.[L1.length - 1], v = R1?.[0], want = u && v ? mid1(u) + ((mid1(v) - mid1(u)) * (m1[0] - u[0])) / (v[0] - u[0]) : mid1((u ?? v)!); if (Math.abs(mid1(m1) - want) <= 2.5) out.push(...p); } }   // (an arm of a man lying there ends where he ends)
    return out;
  }
  /** (for the whole man, manPart.ts) which other ink of his colour may be his: another arm of his that lies close, never the ground, the scenery or something thick */
  function looseOf(): void {
    const ground = new Uint8Array(w * h), lw = (L?.lw ?? 4) * s, gr = Math.ceil(lw / 2 + 1);
    const rims: [number, number, number][] = [], line = groundLine(rims), traced = new Uint8Array(w * h), rimmed = new Uint8Array(w * h); for (const [X, Y0, Y1] of rims) for (let y = Y0; y <= Y1; y += 1) if (X >= x0 && X <= x1 && y >= y0 && y <= y1) rimmed[(y - y0) * w + X - x0] = 1; if (L) for (let k = 0; k < L.odd.length; k += 1) if (L.odd[k] === 1) { const X = Math.round(L.pts[2 * k] * s) - x0, Y = Math.round(L.pts[2 * k + 1] * s) - y0; for (let b1 = -gr; b1 <= gr; b1 += 1) for (let a = -gr; a <= gr; a += 1) if (X + a >= 0 && Y + b1 >= 0 && X + a < w && Y + b1 < h) ground[(Y + b1) * w + X + a] = 1; }
    for (const [X, Y0, Y1] of line) for (let y = Y0; y <= Y1; y += 1) if (X >= x0 && X <= x1 && y >= y0 && y <= y1) { traced[(y - y0) * w + X - x0] = 1; not[(y - y0) * w + X - x0] = 1; }
    // (a dark cave wall is "his colour", too: where it is dark all round and he is clearly darker still, that is him)
    const darker = (x: number, y: number) => { if (!black) return false; const p = b.plates[b.of[i]], X = ((x / s) >> 2) - sx, Y = ((y / s) >> 2) - sy; let lo = 999, hi = 0; for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) { if (X + u < 0 || Y + v < 0 || X + u >= PW) return false; const e = 3 * ((Y + v) * PW + X + u); if (e + 2 >= p.length) return false; const z = p[e] + p[e + 1] + p[e + 2]; lo = Math.min(lo, z); hi = Math.max(hi, z); } const q = 3 * (y * f.w + x); return hi < 420 && lo - (f.rgb[q] + f.rgb[q + 1] + f.rgb[q + 2]) > 60; };
    // (his leg goes through the ground's line: that little bit of him is in the scenery's place, too)
    const tip = Math.fround(1.2), back: number[] = [], byGround = (x: number, y: number) => { let near1 = false; for (let b1 = -8; b1 <= 8 && !near1; b1 += 2) for (let a = -8; a <= 8; a += 4) if (x + a >= 0 && y + b1 >= 0 && x + a < w && y + b1 < h && rimmed[(y + b1) * w + x + a]) { near1 = true; break; } if (!near1) return false;
      for (const [a, e] of PARTS) { const ax = P[2 * a] - x0, ay = P[2 * a + 1] - y0, dx = P[2 * e] - P[2 * a], dy = P[2 * e + 1] - P[2 * a + 1]; let u = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-6); u = u < 0 ? 0 : u > 1 ? 1 : u; if (Math.hypot(ax + u * dx - x, ay + u * dy - y) < 0.2 * R + 1) return true; } return false; };
    for (let k = 0; k < own.length; k += 1) { if (own[k] !== 99 || mass[k] || traced[k]) { loose[k] = 0; continue; } const x = k % w, y = (k / w) | 0, by = (stood !== null && stood.has(cell(x + x0, y + y0, (b.H >> 2) - 1))) || ((was[k] === 99 || ground[k]) && byGround(x, y)); if (ground[k] && !by) { loose[k] = 0; continue; } if (loose[k] || (x + x0 - hx) ** 2 + (y + y0 - hy) ** 2 < (1.05 * hr + 1.5) ** 2) { loose[k] = 1; continue; } if (darker(x + x0, y + y0) || (was[k] !== 99 ? !scenery(x + x0, y + y0) : by)) { loose[k] = 1; if (was[k] === 99) back.push(k); } }
    // (a leg that stands on one spot through the clip looks like scenery: when most of that part of him lies there, along the whole of it, it is his leg)
    const along: { k: number; b: number }[][] = PARTS.map(() => []); for (let k = 0; k < own.length; k += 1) { if (own[k] !== 99 || mass[k] || traced[k]) continue; const x = k % w, y = (k / w) | 0; if (stood !== null && stood.has(1e7 + cell(x + x0, y + y0, (b.H >> 2) - 1))) continue; let bd = 0.2 * R + 1, bp = -1, bu = 0; for (let p = 0; p < PARTS.length; p += 1) { const [a, e] = PARTS[p], ax = P[2 * a] - x0, ay = P[2 * a + 1] - y0, dx = P[2 * e] - P[2 * a], dy = P[2 * e + 1] - P[2 * a + 1], u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-6))), q = Math.hypot(ax + u * dx - x, ay + u * dy - y); if (q < bd) { bd = q; bp = p; bu = u; } } if (bp >= 0 && bu > 0 && bu < 1) along[bp].push({ k, b: Math.floor(10 * bu) }); }
    const sure: number[] = []; along.forEach((l, p) => { const [a, e] = PARTS[p]; if (Math.hypot(P[2 * e] - P[2 * a], P[2 * e + 1] - P[2 * a + 1]) < 0.8 * R) return; const full = new Set(l.map((q) => q.b)).size, thin = l.length < 1.9 * (lw + 1) * Math.hypot(P[2 * e] - P[2 * a], P[2 * e + 1] - P[2 * a + 1]); if (full >= 5 && thin) for (const q of l) sure.push(q.k); });
    const T2 = 0.5 * lw + 2, d = new Float32Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const k = y * w + x; if (own[k] !== 99 && t[k] !== tip) continue; d[k] = Math.min(x ? d[k - 1] : 0, y ? d[k - w] : 0, x && y ? d[k - w - 1] + 0.41 : 0, y && x < w - 1 ? d[k - w + 1] + 0.41 : 0) + 1; }
    for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const k = y * w + x; if (!d[k]) continue; d[k] = Math.min(d[k], (x < w - 1 ? d[k + 1] : 0) + 1, (y < h - 1 ? d[k + w] : 0) + 1, x < w - 1 && y < h - 1 ? d[k + w + 1] + 1.41 : 1.41, y < h - 1 && x ? d[k + w - 1] + 1.41 : 1.41); }
    // (a shoe, a glove, a fist is thick, too: as small as that it may be his)
    const small = new Uint8Array(w * h); { const seen = new Uint8Array(w * h); for (let k0 = 0; k0 < d.length; k0 += 1) { if (seen[k0] || d[k0] <= T2) continue; const all = [k0]; seen[k0] = 1; let a0 = w, a1 = 0, b0 = h, b2 = 0; for (let n = 0; n < all.length; n += 1) { const k = all[n], x = k % w, y = (k / w) | 0; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b2 = Math.max(b2, y); for (const z of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (z >= 0 && z < d.length && !seen[z] && d[z] > T2) { seen[z] = 1; all.push(z); } } if (Math.max(a1 - a0, b2 - b0) < 1.5 * R) for (const k of all) small[k] = 1; } }
    const B = Math.ceil(T2) + 1; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (d[y * w + x] > T2 && !small[y * w + x] && (x + x0 - hx) ** 2 + (y + y0 - hy) ** 2 > (1.2 * hr + 2) ** 2) for (let b1 = -B; b1 <= B; b1 += 1) for (let a = -B; a <= B; a += 1) if (x + a >= 0 && y + b1 >= 0 && x + a < w && y + b1 < h) { const k = (y + b1) * w + x + a; loose[k] = 0; if (t[k] === tip && own[k] !== 99) not[k] = 1; }
    for (const k of back) loose[k] = 1;
    for (const k of sure) loose[k] = 2;
  }
}
/** A limb is a line of ONE thickness: where another line crosses it (the rim of a trampoline, a rope), what sticks out at the sides is that other line's. */
function ribbon(P: readonly number[], g: { x0: number; y0: number; w: number; h: number; own: Uint8Array; t: Float32Array }): void {
  for (const limb of [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]]) {
    const A = limb.map((p) => { const [a, e] = PARTS[p], l = Math.hypot(P[2 * e] - P[2 * a], P[2 * e + 1] - P[2 * a + 1]) + 1e-6; return { p, l, n: Math.max(1, Math.round(l / 2)), ax: P[2 * a], ay: P[2 * a + 1], dx: (P[2 * e] - P[2 * a]) / l, dy: (P[2 * e + 1] - P[2 * a + 1]) / l, bins: [] as number[][], mid: [] as number[] }; });
    for (const q of A) q.bins = Array.from({ length: q.n }, () => []);
    const side = (q: (typeof A)[number], k: number) => -q.dy * (g.x0 + (k % g.w) - q.ax) + q.dx * (g.y0 + ((k / g.w) | 0) - q.ay), cell = (q: (typeof A)[number], k: number) => Math.min(q.n - 1, Math.max(0, Math.floor(g.t[k] * q.n)));
    for (let k = 0; k < g.own.length; k += 1) for (const q of A) if (g.own[k] === q.p + 1 && g.t[k] <= 1) q.bins[cell(q, k)].push(side(q, k));
    // each slice across the limb: the stretches of ink in it; most slices have just the limb
    const runs = (v: number[]) => { v.sort((x, y) => x - y); const o: [number, number][] = []; for (const x of v) { const z = o[o.length - 1]; if (z && x - z[1] < 2.2) z[1] = x; else o.push([x, x]); } return o; }, all = A.map((q) => q.bins.map(runs)), wide = all.flat().map((r) => (r.length === 1 ? r[0][1] - r[0][0] : -1)).filter((x) => x >= 0).sort((x, y) => x - y); if (wide.length < 0.35 * all.flat().length || wide.length < 8) continue;
    const lw = wide[Math.floor(0.4 * wide.length)], most = 1.5 * lw + 1.5;
    A.forEach((q, i) => { const c = all[i].map((r) => (r.length === 1 && r[0][1] - r[0][0] <= most ? (r[0][0] + r[0][1]) / 2 : NaN)), last = (b: number, d: number) => { for (let k = b; k >= 0 && k < c.length; k += d) if (!Number.isNaN(c[k])) return k; return -1; };
      q.mid = c.map((v, b) => { if (!Number.isNaN(v)) return v; const lo = last(b, -1), hi = last(b, 1); return lo < 0 && hi < 0 ? NaN : lo < 0 ? c[hi] : hi < 0 ? c[lo] : c[lo] + ((c[hi] - c[lo]) * (b - lo)) / (hi - lo); }); });
    for (let k = 0; k < g.own.length; k += 1) for (const q of A) if (g.own[k] === q.p + 1 && g.t[k] <= 1) { const m = q.mid[cell(q, k)]; if (!Number.isNaN(m) && Math.abs(side(q, k) - m) > lw / 2 + 1.6) g.own[k] = 99; }
  }
}
const on = (cover: readonly Cover[], part: number, t: number) => cover.some((c) => c.part === part && (c.t0 <= 0 || t >= c.t0) && (c.t1 >= 1 || t <= c.t1));

function maskOn(b: BodyThing, i: number, f: Half, now: Half | null): HalfMask | null {
  const J = b.st[i]; if (!J) return null; const g = inkParts(b.read, i, J, f, b.hand); if (!g) return null;
  const part = new Uint8Array(g.w * g.h);
  for (let k = 0; k < part.length; k += 1) if (g.own[k] && g.own[k] < 99 && on(b.cover, g.own[k] - 1, g.t[k])) part[k] = 1;
  return cutOut(b, g, part, f, now);
}
/** the thing's pixels -> its mask: with its soft edge, and what lies round it and must stay */
export function cutOut(b: { read: BodyRead }, g: Inked, part: Uint8Array, f: Half, now: Half | null): HalfMask | null {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1, n = 0;
  // (its soft edge, a pixel or two round it: the grey of the line, not another line)
  const c = b.read.colour, black = c[0] + c[1] + c[2] < 150, soft = part.slice();
  for (let y = 2; y < g.h - 2; y += 1) for (let x = 2; x < g.w - 2; x += 1) { const k = y * g.w + x; if (g.own[k]) continue; const q = 3 * ((g.y0 + y) * f.w + g.x0 + x), r = f.rgb[q], e = f.rgb[q + 1], u = f.rgb[q + 2]; if (black ? r + e + u > 690 : Math.abs(r - c[0]) + Math.abs(e - c[1]) + Math.abs(u - c[2]) > 420) continue; let mine = 0, his = 0; for (let b1 = -2; b1 <= 2; b1 += 1) for (let a = -2; a <= 2; a += 1) { const o = k + b1 * g.w + a; if (part[o]) mine += 1; else if (g.own[o]) his += 1; } if (mine > his && mine > 0) soft[k] = 1; }
  for (let k = 0; k < soft.length; k += 1) if (soft[k]) { n += 1; const x = k % g.w, y = (k / g.w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (n < 6) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h), E = 8, kx0 = Math.max(0, x0 - E), ky0 = Math.max(0, y0 - E), kw = Math.min(g.w - 1, x1 + E) - kx0 + 1, kh = Math.min(g.h - 1, y1 + E) - ky0 + 1, km = new Uint8Array(kw * kh); let any = false;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) m[y * w + x] = soft[(y0 + y) * g.w + x0 + x];
  for (let y = 0; y < kh; y += 1) for (let x = 0; x < kw; x += 1) { const k = (ky0 + y) * g.w + kx0 + x; if (soft[k]) continue; let keep = g.own[k] > 0;
    // (what is there NOW and was not in the clip as it was made - a glove he added, a belt - is his own earlier drawing: never touched)
    if (!keep && now) { const q = 3 * ((g.y0 + ky0 + y) * f.w + g.x0 + kx0 + x); keep = Math.abs(now.rgb[q] - f.rgb[q]) + Math.abs(now.rgb[q + 1] - f.rgb[q + 1]) + Math.abs(now.rgb[q + 2] - f.rgb[q + 2]) > 110 && now.rgb[q] + now.rgb[q + 1] + now.rgb[q + 2] < 700; }
    if (keep) { km[y * kw + x] = 1; any = true; } }
  return { x0: g.x0 + x0, y0: g.y0 + y0, w, h, m, count: n, tight: true, ...(any ? { keep: { x0: g.x0 + kx0, y0: g.y0 + ky0, w: kw, h: kh, m: km } } : {}) };
}

/** HIS STROKE on his picture (inStroke, half-size pixels; box = picture pixels): is it on a part of a body? -> that part, ready to be found on every picture */
export async function bodyThing(sharp: SharpLike, file: (i: number) => string, count: number, own: number, inStroke: (x: number, y: number) => boolean, box: { x: number; y: number; w: number; h: number }, hw: number, hh: number, load: (i: number) => Promise<Half>, key: string, now: ((i: number) => Promise<Half>) | null = null): Promise<BodyThing | null> {
  const { all } = await figuresOn(sharp, file, own, box), f = await load(own); let who: (typeof all)[number] | null = null, top = 0.6;
  // (whose body is it on? the one whose arms, legs and body line hold the most of his stroke's ink)
  const tie = (J: ArrayLike<number>, R: number) => { const s = hw / W; let n = 0, on1 = 0; for (let y = Math.floor(box.y / 2); y < (box.y + box.h) / 2; y += 1) for (let x = Math.floor(box.x / 2); x < (box.x + box.w) / 2; x += 1) { if (x < 0 || y < 0 || x >= hw || y >= hh || !inStroke(x, y)) continue; n += 1; for (const [a, e] of PARTS) { const ax = J[2 * a] * s, ay = J[2 * a + 1] * s, dx = J[2 * e] * s - ax, dy = J[2 * e + 1] * s - ay; let u = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-6); u = u < 0 ? 0 : u > 1 ? 1 : u; if ((ax + u * dx - x) ** 2 + (ay + u * dy - y) ** 2 < (0.5 * R * s) ** 2) { on1 += 1; break; } } } return n ? on1 / n : 0; };
  for (const g of all) { if (!g.J) continue; const v = tie(g.J, 2 * g.head.r); if (v > top) { top = v; who = g; } }
  if (!who) return null;
  const read = await bodyOf(sharp, file, count, own, { head: who.head, colour: who.colour }, key); if (!read || !read.poses[own]?.length) return null;
  const st0 = bodyStory(read.poses, read.R); let best: { J: Float64Array; cover: Cover[]; share: number } | null = null;
  // which parts of him his stroke covers (a brush never covers a line exactly: nearly all of a part = all of it)
  const coverOf = (J: Float64Array): { cover: Cover[]; share: number } => {
    const g = inkParts(read, own, J, f); if (!g) return { cover: [], share: 0 }; const all1 = new Array(10).fill(0), got: number[][] = Array.from({ length: 10 }, () => []); let ink = 0, body = 0;
    for (let k = 0; k < g.own.length; k += 1) { const o = g.own[k]; if (!o) continue; const hit = inStroke(g.x0 + (k % g.w), g.y0 + ((k / g.w) | 0)); if (hit) ink += 1; if (o === 99) continue; all1[o - 1] += 1; if (hit) { body += 1; got[o - 1].push(g.t[k]); } }
    // (the limb - or the body line - that holds the most of his stroke is the one he means. Another one counts only where his brush went to it on
    // purpose, not where it lay under the brush anyway: right beside the first, or crossing it)
    const CH = [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]], many = CH.map((c) => c.reduce((x, p) => x + got[p].length, 0)), main = many.indexOf(Math.max(...many)), z = f.w / W, wide = (0.42 * read.R) ** 2, meant = new Array(5).fill(0);
    for (let k = 0; k < g.own.length; k += 1) { const o = g.own[k]; if (!o || o === 99) continue; const c = (o - 1) >> 1; if (c === main) continue; const X = g.x0 + (k % g.w), Y = g.y0 + ((k / g.w) | 0); if (!inStroke(X, Y)) continue; const x = X / z, y = Y / z; if (CH[main].every((p) => { const [q, e] = PARTS[p], dx = J[2 * e] - J[2 * q], dy = J[2 * e + 1] - J[2 * q + 1]; let u = ((x - J[2 * q]) * dx + (y - J[2 * q + 1]) * dy) / (dx * dx + dy * dy + 1e-6); u = u < 0 ? 0 : u > 1 ? 1 : u; return (J[2 * q] + u * dx - x) ** 2 + (J[2 * q + 1] + u * dy - y) ** 2 > wide; })) meant[c] += 1; }
    const cover: Cover[] = []; let held = 0; for (let p = 0; p < 10; p += 1) { const c = p >> 1, v = got[p], n = v.length, whole = CH[c].reduce((x, q) => x + all1[q], 0); if (c !== main && meant[c] < 0.4 * whole) continue; if (n < 5 || n < 0.2 * all1[p]) continue; v.sort((x, y) => x - y); let t0 = v[Math.floor(0.06 * n)], t1 = v[Math.floor(0.94 * (n - 1))]; if (n > 0.6 * all1[p]) { if (t0 < (PARTS[p][0] < 4 ? 0.2 : 0.3)) t0 = 0; if (t1 > 0.7) t1 = 1; } if (t0 < 0.16) t0 = 0; if (t1 > 0.84) t1 = 1; if (t1 - t0 < 0.12) continue; cover.push({ part: p, t0, t1 }); held += n; }
    void body; return { cover, share: ink ? Math.min(1, (held + many.reduce((x, n, c) => x + (c !== main && !cover.some((q) => q.part >> 1 === c) ? n : 0), 0)) / ink) : 0 };
  };
  // (his line is ONE thing. Where the body was read with two things on the very line he painted - an arm and the body line - that reading is the wrong one of them)
  const twice = (J: ArrayLike<number>, cover: readonly Cover[]): number => { let n = 0, on = 0; for (const c of cover) for (const t of [0.3, 0.5, 0.7, 0.9]) { if (t < c.t0 || t > c.t1) continue; const [a, e] = PARTS[c.part], x = J[2 * a] + (J[2 * e] - J[2 * a]) * t, y = J[2 * a + 1] + (J[2 * e + 1] - J[2 * a + 1]) * t; n += 1; if (PARTS.some(([q, r], k) => { if (k >> 1 === c.part >> 1) return false; const dx = J[2 * r] - J[2 * q], dy = J[2 * r + 1] - J[2 * q + 1]; let u = ((x - J[2 * q]) * dx + (y - J[2 * q + 1]) * dy) / (dx * dx + dy * dy + 1e-6); u = u < 0 ? 0 : u > 1 ? 1 : u; return (J[2 * q] + u * dx - x) ** 2 + (J[2 * q + 1] + u * dy - y) ** 2 < (0.2 * read.R) ** 2; })) on += 1; } return n ? on / n : 0; };
  let top1 = -1; for (const J of [st0[own], ...read.poses[own].map((p) => p.J)]) { if (!J) continue; const c = coverOf(J); if (!c.cover.length) continue; const v = c.share - 0.35 * twice(J, c.cover); if (!best || v > top1 + 0.12) { best = { J, ...c }; top1 = v; } if (top1 > 0.88) break; }
  if (!best || best.share < 0.6 || best.cover.length > 6) return null;   // (not on a body, or the whole man: the other ways are right for that)
  // (a hand or a foot past the end of the line: as far as his stroke took it on his picture - never what the hand holds)
  let hand = 0.15; { const g = inkParts(read, own, best.J, f), s = hw / W; if (g) for (let k = 0; k < g.own.length; k += 1) { if (g.t[k] !== Math.fround(1.2) || !best.cover.some((c) => c.part === g.own[k] - 1 && c.t1 >= 1)) continue; const x = g.x0 + (k % g.w), y = g.y0 + ((k / g.w) | 0); if (!inStroke(x, y)) continue; const tip = PARTS[g.own[k] - 1][1]; hand = Math.max(hand, 1.1 * Math.hypot(x - best.J[2 * tip] * s, y - best.J[2 * tip + 1] * s) / (read.R * s)); } }
  const b: BodyThing = { read, own, cover: best.cover, hand: Math.min(1.35, hand), mine: best.J, st: [], pins: new Map(), hw, hh, load, now };
  if (now) await byColour(b, now).catch(() => undefined);
  tell(b); return b;
}
/** AN EARLIER EDIT IS PROOF: one leg was made blue before - then the black one and the blue one can never be mixed up, on any picture */
async function byColour(b: BodyThing, now: (i: number) => Promise<Half>): Promise<void> {
  const main = b.cover.reduce((x, c) => (c.t1 - c.t0 > x.t1 - x.t0 ? c : x)).part >> 1; if (main < 1) return; const twin = main % 2 ? main + 1 : main - 1, s = b.hw / W;
  // (the colour along a limb: the most different from paper within a few pixels of it, at places along its two parts)
  const along = (J: ArrayLike<number>, limb: number, h: Half): number[][] => { const out: number[][] = []; for (const p of [2 * limb, 2 * limb + 1]) { const [a, e] = PARTS[p]; for (const t of [0.25, 0.45, 0.65, 0.85]) { const x = (J[2 * a] + (J[2 * e] - J[2 * a]) * t) * s, y = (J[2 * a + 1] + (J[2 * e + 1] - J[2 * a + 1]) * t) * s; let best: number[] | null = null, far = 90; for (let v = -4; v <= 4; v += 1) for (let u = -4; u <= 4; u += 1) { const X = Math.round(x + u), Y = Math.round(y + v); if (X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue; const q = 3 * (Y * h.w + X), d = 765 - h.rgb[q] - h.rgb[q + 1] - h.rgb[q + 2]; if (d > far) { far = d; best = [h.rgb[q], h.rgb[q + 1], h.rgb[q + 2]]; } } if (best) out.push(best); } } return out; };
  const mid = (g: number[][]) => [0, 1, 2].map((e) => g.map((v) => v[e]).sort((x, y) => x - y)[g.length >> 1]), off = (x: readonly number[], y: readonly number[]) => Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]), A: number[][] = [], B: number[][] = [];
  // (their colours: on his picture AND on the ones around it - he may be repairing just the one picture where the arm is not red yet)
  tell(b); await Promise.all([0, -2, 2, -4, 4, -7, 7, -10, 10].map(async (d) => { const i = b.own + d, J = b.st[i]; if (!J) return; const h = await now(i); A.push(...along(J, main, h)); B.push(...along(J, twin, h)); })); if (A.length < 4 || B.length < 4) return; const ca = mid(A), cb = mid(B); if (off(ca, cb) < 130) return;
  // (which of the two colours is the rare one - the one that is not his own lines' colour: that one is looked for. His own colour is everywhere)
  const mine = off(ca, b.read.colour) > off(cb, b.read.colour), rare = mine ? ca : cb;
  const st = bodyStory(b.read.poses, b.read.R), n = st.length; let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= n) return; const J = st[i]; if (!J || i === b.own) continue; const h = await now(i), like = (limb: number) => { let n = 0, on = 0; for (const p of [2 * limb, 2 * limb + 1]) { const [q, e] = PARTS[p]; for (const u0 of [0.3, 0.5, 0.7, 0.9]) { const x = (J[2 * q] + (J[2 * e] - J[2 * q]) * u0) * s, y = (J[2 * q + 1] + (J[2 * e + 1] - J[2 * q + 1]) * u0) * s; let hit = false; for (let v = -3; v <= 3 && !hit; v += 1) for (let u = -3; u <= 3; u += 1) { const X = Math.round(x + u), Y = Math.round(y + v); if (X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue; const k = 3 * (Y * h.w + X); if (off([h.rgb[k], h.rgb[k + 1], h.rgb[k + 2]], rare) < 140) { hit = true; break; } } n += 1; if (hit) on += 1; } } return on / n; }, a = like(main), t = like(twin); if (Math.abs(a - t) < 0.35) continue;
    // (which of the two, as they lie there, has HIS limb's colour: that one is it)
    const his = (a > t) === mine ? main : twin, [p0, p1] = [PARTS[2 * his], PARTS[2 * his + 1]], kx = J[2 * p0[1]], ky = J[2 * p0[1] + 1], tx = J[2 * p1[1]], ty = J[2 * p1[1] + 1], [m0, m1] = [PARTS[2 * main], PARTS[2 * main + 1]];
    b.pins.set(i, (K) => 3 * Math.min(4, ((K[2 * m0[1]] - kx) ** 2 + (K[2 * m0[1] + 1] - ky) ** 2 + (K[2 * m1[1]] - tx) ** 2 + (K[2 * m1[1] + 1] - ty) ** 2) / (b.read.R * b.read.R))); } }));
}
/** the story told with his own picture and everything he set */
function tell(b: BodyThing): void {
  const { R } = b.read, pins = new Map<number, (J: Float64Array) => number>(), m = b.mine; pins.set(b.own, (J) => { let d = 0; for (let j = 2; j < 24; j += 2) d = Math.max(d, Math.hypot(J[j] - m[j], J[j + 1] - m[j + 1])); return 12 * Math.min(9, (4 * d * d) / (R * R)); });
  for (const [i, p] of b.pins) if (p && i !== b.own) pins.set(i, p); b.st = bodyStory(b.read.poses, R, pins); b.st[b.own] = m;
}
/** the thing's own pixels on every picture (not there / not surely seen = left out) */
export async function bodyMasks(b: BodyThing): Promise<{ masks: Map<number, HalfMask>; lost: Set<number> }> {
  const masks = new Map<number, HalfMask>(), lost = new Set<number>(), chain = new Map<string, readonly [number, number]>(); for (const c of b.cover) { const [a, e] = PARTS[c.part]; chain.set(`${a}-${e}`, [a, e]); if (a >= 4) chain.set(`${a < 8 ? 1 : 3}-${a}`, [a < 8 ? 1 : 3, a]); }
  const parts = [...chain.values()], n = b.st.length; let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= n) return; const J = b.st[i]; if (!J || b.pins.get(i) === null || (i !== b.own && seenOn(b.read, i, J, parts) < 0.5)) { lost.add(i); continue; } const m = maskOn(b, i, await b.load(i), b.now ? await b.now(i) : null); if (m) masks.set(i, m); else lost.add(i); } }));
  return { masks, lost };
}
/** HE SHOWED where it is on a picture (a half-size place: the middle of it), or that it is not there (null): the story is told again */
export function bodySet(b: BodyThing, i: number, at: [number, number] | null): void {
  const s = b.hw / W, { R } = b.read;
  b.pins.set(i, at ? (J) => { let x = 0, y = 0, w = 0; for (const c of b.cover) { const [a, e] = PARTS[c.part], l = (c.t1 - c.t0) * Math.hypot(J[2 * e] - J[2 * a], J[2 * e + 1] - J[2 * a + 1]), t = (c.t0 + c.t1) / 2; x += l * (J[2 * a] + (J[2 * e] - J[2 * a]) * t); y += l * (J[2 * a + 1] + (J[2 * e + 1] - J[2 * a + 1]) * t); w += l; } return 12 * Math.min(9, (4 * ((x / w - at[0] / s) ** 2 + (y / w - at[1] / s) ** 2)) / (R * R)); } : null);
  tell(b);
}
