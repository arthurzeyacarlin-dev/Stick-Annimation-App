// (Dec 12 18:16, Arthur: "whenever there's something similar ... he thinks everything needs to be changed, even though it's not supposed to")
// TWO LOOK-ALIKES ON ONE SPOT. His walking figure: he rubbed out ONE foot. Meta followed that foot and the other one (its rival) rightly on
// every picture - until the feet stood together. From there the two are one and the same ink, Meta keeps the name of one of them, and the
// take-off took the ink away: the OTHER foot, which he never touched, was gone too, on 28 pictures.
// The thing he takes off and its look-alike lie on one spot = what is seen there is the look-alike. It stays. Only for a take-off; only where
// Meta itself had the two on one spot (both followed, the same place) and from there on, while his thing has not left that spot and the
// look-alike has not come out again. Nothing is guessed: no look-alike, or never on one spot, and nothing here changes a pixel.
import type { HalfMask } from "./pieceTrack.ts";
const box = (m: HalfMask): [number, number, number, number] => { let a = m.w, b = m.h, c = -1, d = -1; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [m.x0 + a, m.y0 + b, m.x0 + c + 1, m.y0 + d + 1]; };
/** how much of one and the same place two things take (0..1): their boxes, the shared part of both together */
export const oneSpot = (p: HalfMask, q: HalfMask): number => { const a = box(p), b = box(q), w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - i); };
export const SPOT = 0.6, STAYS = 0.5;
/** the pictures where his thing and its look-alike are one spot of ink. thing / twin: Meta's masks per picture; own: his picture */
export function sameSpot(thing: ReadonlyMap<number, HalfMask>, twin: ReadonlyMap<number, HalfMask>, own: number, count: number): number[] {
  const out = new Set<number>(); if (!twin.size || !twin.has(own)) return [];   // (a look-alike he could see standing apart on his own picture)
  for (const [k, t] of twin) { const m = thing.get(k); if (k === own || !m || oneSpot(m, t) < SPOT) continue; out.add(k);
    for (const step of [1, -1]) for (let i = k + step, last = m; i >= 0 && i < count && i !== own && !twin.has(i); i += step) { const n = thing.get(i); if (!n || oneSpot(n, last) < STAYS || oneSpot(n, m) < STAYS) break; out.add(i); last = n; } }
  return [...out].sort((a, b) => a - b);
}
