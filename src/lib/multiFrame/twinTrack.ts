// (Dec 2 2026, Arthur's own test: a ball under 3 identical cups, shuffled like crazy) LOOK-ALIKES. A thing that has twins in the picture
// can't be told by its look, only by how it MOVES. So all of them are followed together: on every frame their places are peeled off front
// to back (what a nearer one covers is ignored), then one story over the whole animation says who is who: smooth movement, and one that is
// not seen must be behind another. Where two stories are about as good, the frame is NOT SURE.
import type { HalfMask } from "./pieceTrack.ts";
import type { JumpMap, JumpResult } from "./jumpTrack.ts";
import { maskBy } from "./jumpTrack.ts";

type Spot = { x: number; y: number; s: number; v: number };
type Pat = { p: Float32Array; c: Uint8Array; out: Float32Array; cx: number; cy: number; size: number; n: number; /** which colours (cells of 16) are the thing's own */ pal: Uint8Array };
const SC = [1, 0.91, 1.1, 0.82, 1.22, 0.74, 1.35];

function patOf(M: JumpMap, own: number, m: HalfMask): Pat | null {
  const all: number[] = []; let sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { all.push((m.x0 + x) / 2, (m.y0 + y) / 2); sx += (m.x0 + x) / 2; sy += (m.y0 + y) / 2; } const N = all.length / 2; if (N < 60) return null; const cx = sx / N, cy = sy / N, n = Math.min(72, N), p = new Float32Array(2 * n), c = new Uint8Array(3 * n), S = M.small[own];
  for (let k = 0; k < n; k += 1) { const q = Math.floor(((k + 0.5) * N) / n); p[2 * k] = all[2 * q] - cx; p[2 * k + 1] = all[2 * q + 1] - cy; const o = (Math.min(M.h - 1, Math.round(all[2 * q + 1])) * M.w + Math.min(M.w - 1, Math.round(all[2 * q]))) * 3; c[3 * k] = S.rgb[o]; c[3 * k + 1] = S.rgb[o + 1]; c[3 * k + 2] = S.rgb[o + 2]; }
  const w = m.w / 2, h = m.h / 2, out: number[] = []; for (let a = 0; a < 16; a += 1) { const u = Math.cos((a * Math.PI) / 8), v = Math.sin((a * Math.PI) / 8); for (let r = 0; r < 60; r += 1) { const X = cx + u * r, Y = cy + v * r, i = Math.round(2 * X) - m.x0, j = Math.round(2 * Y) - m.y0; if (i >= 0 && j >= 0 && i < m.w && j < m.h && m.m[j * m.w + i]) continue; if (Math.abs(X - cx) > 0.2 * w || Math.abs(Y - cy) > 0.2 * h) { out.push(u * (r + 3), v * (r + 3)); break; } } }
  const pal = new Uint8Array(4096); for (let k = 0; k < n; k += 1) { let same = 0; for (let j = 0; j < n; j += 1) if (Math.abs(c[3 * k] - c[3 * j]) + Math.abs(c[3 * k + 1] - c[3 * j + 1]) + Math.abs(c[3 * k + 2] - c[3 * j + 2]) <= 45) same += 1; if (same < Math.max(3, 0.06 * n)) continue; const a = c[3 * k], b = c[3 * k + 1], d = c[3 * k + 2]; for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (let l = -1; l <= 1; l += 1) { const A = (a >> 4) + i, B = (b >> 4) + j, D = (d >> 4) + l; if (A >= 0 && B >= 0 && D >= 0 && A < 16 && B < 16 && D < 16) pal[(A << 8) | (B << 4) | D] = 1; } }
  return { p, c, out: new Float32Array(out), cx, cy, size: Math.sqrt(w * h), n, pal };
}
/** how well the thing fits with its middle at x, y: share of its seen points with its colours, and how much of it is seen */
function fit(M: JumpMap, i: number, P: Pat, x: number, y: number, s: number, used: Uint8Array | null, stop: number): [number, number] {
  const S = M.small[i].rgb, { w, h } = M; let good = 0, bad = 0; for (let k0 = 0; k0 < P.n; k0 += 1) { const k = (k0 * 29) % P.n, X = Math.round(x + P.p[2 * k] * s), Y = Math.round(y + P.p[2 * k + 1] * s); if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (used && used[q]) continue; const r = q * 3, d = Math.abs(S[r] - P.c[3 * k]) + Math.abs(S[r + 1] - P.c[3 * k + 1]) + Math.abs(S[r + 2] - P.c[3 * k + 2]); if (d < 110) good += 1; else bad += 1; if (bad > stop) return [0, 0]; }
  const seen = (good + bad) / P.n; return [good + bad ? good / (good + bad) : 0, seen];
}
function spots(M: JumpMap, i: number, P: Pat, most: number, scales: number[]): Spot[] {
  const used = new Uint8Array(M.w * M.h), out: Spot[] = [], st = Math.max(2, Math.round(P.size / 7));
  for (let t = 0; t < most; t += 1) { let best: { x: number; y: number; s: number; g: number; v: number; z: number } | null = null; const val = (x: number, y: number, s: number, stop: number) => { const [g, v] = fit(M, i, P, x, y, s, used, stop); if (v < 0.14 || g < 0.6) return;
      // (just outside it must be something else: so a smaller one INSIDE the thing never fits as well as the thing itself)
      let o = 0, n = 0; for (let k = 0; k < P.out.length; k += 2) { const X = Math.round(x + P.out[k] * s), Y = Math.round(y + P.out[k + 1] * s); if (X < 0 || Y < 0 || X >= M.w || Y >= M.h || used[Y * M.w + X]) continue; const r = (Y * M.w + X) * 3; n += 1; if (!P.pal[((M.small[i].rgb[r] >> 4) << 8) | ((M.small[i].rgb[r + 1] >> 4) << 4) | (M.small[i].rgb[r + 2] >> 4)]) o += 1; }
      const z = (g - 0.55) * Math.min(1, v * 1.15) * Math.sqrt(s) * (n > 3 ? 0.35 + (0.65 * o) / n : 0.8); if (!best || z > best.z) best = { x, y, s, g, v, z }; };
    // (every size is lined up properly before the sizes are compared: a rough place makes a smaller one look better than the true one)
    let top: typeof best = null; type B = { x: number; y: number; s: number; g: number; v: number; z: number }; for (const s of scales) { best = null; for (let y = 0.3 * P.size; y < M.h - 0.2 * P.size; y += st) for (let x = 0.3 * P.size; x < M.w - 0.2 * P.size; x += st) val(x, y, s, 0.45 * P.n); if (!best || (top && (best as B).z < 0.6 * (top as B).z)) continue;
      for (const d of [st / 2, 1.2, 0.6]) for (let r = 0; r < 2; r += 1) { const b = best as B; for (const s1 of [b.s, b.s * 0.96, b.s * 1.04]) for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) val(b.x + u * d, b.y + v * d, s1, 0.45 * P.n); } if (!top || (best as B).z > (top as B).z) top = best; }
    best = top; if (!best) break;
    const b = best as { x: number; y: number; s: number; g: number; v: number }; if (b.g < 0.72) break; out.push({ x: b.x, y: b.y, s: b.s, v: b.v });
    for (let k = 0; k < P.n; k += 1) { const r = Math.ceil((1.1 * P.size * b.s) / Math.sqrt(P.n)) + 1, X = Math.round(b.x + P.p[2 * k] * b.s), Y = Math.round(b.y + P.p[2 * k + 1] * b.s); for (let v = -r; v <= r; v += 1) for (let u = -r; u <= r; u += 1) { const a = X + u, c = Y + v; if (a >= 0 && c >= 0 && a < M.w && c < M.h) used[c * M.w + a] = 1; } } }
  return out;
}

/** has the thing twins on his frame? (the thing itself is the first) */
export function twinsOf(M: JumpMap, own: number, m: HalfMask): { P: Pat; at: Spot[] } | null {
  let a = 0; for (const v of m.m) a += v; if (a / (m.w * m.h) < 0.42 || Math.min(m.w, m.h) < 14 || Math.max(m.w, m.h) > 5 * Math.min(m.w, m.h)) return null; const P = patOf(M, own, m); if (!P) return null;
  // (a TWIN is a thing of its own with nearly the very same look: what is just outside it is something else - for his thing too. An ear on
  // a brown dog has no twin in every other brown patch)
  const apart = (s: Spot): boolean => { let o = 0, n = 0; const S = M.small[own].rgb; for (let k = 0; k < P.out.length; k += 2) { const X = Math.round(s.x + P.out[k] * s.s), Y = Math.round(s.y + P.out[k + 1] * s.s); if (X < 0 || Y < 0 || X >= M.w || Y >= M.h) continue; n += 1; const q = (Y * M.w + X) * 3; let c = 0; for (let k2 = 0; k2 < P.n; k2 += 1) if (Math.abs(S[q] - P.c[3 * k2]) + Math.abs(S[q + 1] - P.c[3 * k2 + 1]) + Math.abs(S[q + 2] - P.c[3 * k2 + 2]) <= 45) c += 1; if (c < Math.max(3, 0.06 * P.n)) o += 1; } return n >= 8 && o / n > 0.7; };
  if (!apart({ x: P.cx, y: P.cy, s: 1, v: 1 })) return null;
  const close = (s: Spot): boolean => { const S = M.small[own].rgb; let g = 0; for (let k = 0; k < P.n; k += 1) { const X = Math.round(s.x + P.p[2 * k] * s.s), Y = Math.round(s.y + P.p[2 * k + 1] * s.s); let d = 999; for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) { const a = X + u, b = Y + v; if (a < 0 || b < 0 || a >= M.w || b >= M.h) continue; const r = (b * M.w + a) * 3; d = Math.min(d, Math.abs(S[r] - P.c[3 * k]) + Math.abs(S[r + 1] - P.c[3 * k + 1]) + Math.abs(S[r + 2] - P.c[3 * k + 2])); } if (d < 60) g += 1; } return g / P.n > 0.86; };
  const l = spots(M, own, P, 5, [1, 0.85, 1.17]).filter((s) => s.v > 0.7 && close(s) && apart(s));
  const me = l.findIndex((s) => Math.hypot(s.x - P.cx, s.y - P.cy) < 0.4 * P.size); if (me < 0 || l.length < 2 || l.length > 4) return null; return { P, at: [{ x: P.cx, y: P.cy, s: 1, v: 1 }, ...l.filter((_, k) => k !== me)] };
}

const perms = (n: number): number[][] => (n === 1 ? [[0]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, k) => [...p.slice(0, k), n - 1, ...p.slice(k)])));
type Place = { x: number; y: number; s: number; hid: number; gap: number };
function story(M: JumpMap, own: number, P: Pat, at: Spot[]): Map<number, Place> {
  const K = at.length, n = M.small.length, PS = perms(K), U = P.size, got = new Map<number, Place>();
  type Hy = { c: number; x: Float64Array; v: Float64Array; hid: Uint8Array; back: number };
  for (const dir of [1, -1]) {
    let B: Hy[] = [{ c: 0, x: Float64Array.from(at.flatMap((s) => [s.x, s.y, s.s * U])), v: new Float64Array(3 * K), hid: new Uint8Array(K), back: -1 }]; const hist: Hy[][] = [], seenN: number[] = []; let i = own + dir;
    for (; i >= 0 && i < n && !M.cuts.has(dir > 0 ? i : i + 1); i += dir) {
      const D = spots(M, i, P, K, SC), nx: Hy[] = []; seenN.push(D.length);
      B.forEach((b, bi) => { for (const pm of PS) { const x = new Float64Array(3 * K), v = new Float64Array(3 * K), hid = b.hid.slice(); let c = b.c; for (let k = 0; k < K; k += 1) { const px = b.x[3 * k] + b.v[3 * k], py = b.x[3 * k + 1] + b.v[3 * k + 1], ps = b.x[3 * k + 2] + 0.5 * b.v[3 * k + 2], d = D[pm[k]]; if (d) { x[3 * k] = d.x; x[3 * k + 1] = d.y; x[3 * k + 2] = d.s * U; const ax = (d.x - px) / U, ay = (d.y - py) / U, as = (d.s * U - ps) / U; c += ((ax * ax + ay * ay + 0.4 * as * as) * 100 * (0.35 + 0.65 * Math.min(1, 1.3 * d.v))) / (1 + 0.6 * hid[k]); hid[k] = 0; } else { x[3 * k] = px; x[3 * k + 1] = py; x[3 * k + 2] = ps; hid[k] += 1; let near = 99; for (const e of D) near = Math.min(near, Math.hypot(e.x - px, e.y - py) / U); c += 4 + Math.max(0, near - 0.45) ** 2 * 160; } for (let z = 0; z < 3; z += 1) v[3 * k + z] = (x[3 * k + z] - b.x[3 * k + z]) * (hid[k] ? 0.97 : 1); } nx.push({ c, x, v, hid, back: bi }); } });
      nx.sort((p, q) => p.c - q.c); const keep: Hy[] = []; for (const h of nx) { if (keep.some((q) => { for (let z = 0; z < 3 * K; z += 1) if (Math.abs(q.x[z] - h.x[z]) > 0.08 * U || Math.abs(q.v[z] - h.v[z]) > 0.12 * U) return false; return true; })) continue; keep.push(h); if (keep.length >= 36) break; } B = keep; hist.push(B);
    }
    // (the best story; and for every frame, how much better it is than the best story that puts HIS thing somewhere else there)
    const L = hist.length; if (!L) continue; const last = hist[L - 1], way = (e: number) => { const o: number[] = new Array(L); let k = e; for (let t = L - 1; t >= 0; t -= 1) { o[t] = k; k = hist[t][k].back; } return o; }, best = way(0), gap = new Float64Array(L).fill(1e9); for (let e = 1; e < last.length; e += 1) { const w = way(e); for (let t = 0; t < L; t += 1) { const a = hist[t][best[t]], b = hist[t][w[t]]; if (Math.hypot(a.x[0] - b.x[0], a.x[1] - b.x[1]) > 0.4 * U) gap[t] = Math.min(gap[t], last[e].c - last[0].c); } }
    for (let t = 0; t < L; t += 1) { const h = hist[t][best[t]]; got.set(own + dir * (t + 1), { x: h.x[0], y: h.x[1], s: h.x[2] / U, hid: h.hid[0], gap: gap[t] }); }
  }
  return got;
}

/** who is who, worked out three times with three different cut-outs (his thing's own and its twins'): all must agree on a frame, or it is not sure */
export function twinRun(M: JumpMap, own: number, m: HalfMask, tw: { P: Pat; at: Spot[] }, W: number, H: number): JumpResult {
  const { P, at } = tw, n = M.small.length, masks = new Map<number, HalfMask>([[own, m]]), lost = new Set<number>(), unsure = new Set<number>(), runs: Map<number, Place>[] = [];
  for (let t = 0; t < Math.min(3, at.length); t += 1) { const P2 = t ? patOf(M, own, { ...m, x0: m.x0 + Math.round(2 * (at[t].x - at[0].x)), y0: m.y0 + Math.round(2 * (at[t].y - at[0].y)) }) : P; if (P2) runs.push(story(M, own, P2, at.map((a) => ({ ...a })))); }
  if (runs.length === 2) runs.push(story(M, own, { ...P, p: P.p.map((v) => v * 1.02), n: P.n }, at));
  for (let i = 0; i < n; i += 1) { if (i === own) continue; const v = runs.map((r) => r.get(i)).filter(Boolean) as Place[]; if (!v.length) { lost.add(i); continue; } let b: Place | null = null, bn = 0; for (const p of v) { const k = v.filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < 0.35 * P.size).length; if (k > bn || (k === bn && b && p.gap > b.gap)) { bn = k; b = p; } }
    if (!b || bn < Math.max(2, runs.length)) { lost.add(i); unsure.add(i); continue; } if (b.hid > 0) { lost.add(i); if (b.hid > 12) unsure.add(i); continue; }
    const q = maskBy(m, [b.s, 0, 0, b.s, b.x - b.s * P.cx, b.y - b.s * P.cy], W, H); if (q) masks.set(i, q); else lost.add(i); }
  return { masks, lost, unsure, claim: masks.size };
}
