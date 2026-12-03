// (Dec 3, Fill on a head: found on 104 of 195 frames, while a hat rode on that very head through the flip) HIS CHANGE IS ON THE HEAD ITSELF: where the head is on
// every picture is told by the head helper (headGuide.ts), and its pixels there are the round spot's own colour. No AI, nothing paid.
import { headStory, midOfColour, type SharpLike, type Spot } from "./headGuide.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

export async function headThing(sharp: SharpLike, file: (i: number) => string, read: (i: number) => Promise<Half>, count: number, own: number, thing: HalfMask): Promise<{ masks: Map<number, HalfMask>; mids: Map<number, [number, number]>; turns: Map<number, number>; bigs: Map<number, number> } | null> {
  if (thing.count < 60) return null; const O = await read(own), k = O.w / 496;
  // (his thing's colour: its middle one)
  const all: number[][] = []; for (let y = 0; y < thing.h; y += 1) for (let x = 0; x < thing.w; x += 1) if (thing.m[y * thing.w + x]) { const q = 3 * ((thing.y0 + y) * O.w + thing.x0 + x); all.push([O.rgb[q], O.rgb[q + 1], O.rgb[q + 2]]); }
  const mid = [0, 1, 2].map((c) => all.map((v) => v[c]).sort((a, b) => a - b)[all.length >> 1]);
  // (the round spot it lies in, and covers at least about half of)
  const story = await headStory(sharp, file, count, own, (first, _H, _z, spots) => { const colour = midOfColour(first, mid); let best: Spot | null = null, top = 0;
    for (const s of spots(colour, 4)) { if (s.round < 0.58) continue; let on = 0; for (let y = 0; y < thing.h; y += 1) for (let x = 0; x < thing.w; x += 1) if (thing.m[y * thing.w + x] && Math.hypot(thing.x0 + x - s.x * k, thing.y0 + y - s.y * k) <= 1.15 * s.r * k) on += 1; const share = on / thing.count, cover = on / (Math.PI * (s.r * k) ** 2); if (share >= 0.75 && cover >= 0.4 && share * cover > top) { top = share * cover; best = s; } }
    return best ? { head: best, colour } : null; });
  // (a head has a neck: a ball that flies about is the trackers')
  if (!story || story.at.filter((s) => s?.lines.some(([, far]) => far > 1)).length < 0.1 * story.at.filter(Boolean).length) return null;
  const masks = new Map<number, HalfMask>(), like = (f: Half, q: number) => Math.abs(f.rgb[3 * q] - mid[0]) + Math.abs(f.rgb[3 * q + 1] - mid[1]) + Math.abs(f.rgb[3 * q + 2] - mid[2]) < 150;
  let next = 0; await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const s = story.at[i]; if (!s) continue; const f = await read(i), X = s.x * k + 0.5, Y = s.y * k + 0.5, R = s.r * k * 1.04 + 1.2, x0 = Math.max(0, Math.floor(X - R)), y0 = Math.max(0, Math.floor(Y - R)), x1 = Math.min(f.w - 1, Math.ceil(X + R)), y1 = Math.min(f.h - 1, Math.ceil(Y + R)), w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 4 || h < 4) continue;
    const m = new Uint8Array(w * h); let c = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (Math.hypot(x0 + x - X, y0 + y - Y) <= R && like(f, (y0 + y) * f.w + x0 + x)) { m[y * w + x] = 1; c += 1; }
    if (c > 0.3 * w * h) masks.set(i, wholeHead(f, like, { x0, y0, w, h, m, count: c }, X, Y, R)); } }));
  if (masks.size < 0.5 * count || !masks.has(own)) return null;
  // (moved or made bigger: round the head's own middle, turned as he turns - in a flip "up" is where his crown is)
  const mids = new Map<number, [number, number]>(), turns = new Map<number, number>(), bigs = new Map<number, number>(), home = story.at[own]!; for (const i of masks.keys()) { const s = story.at[i]!; mids.set(i, [2 * (s.x * k + 0.5), 2 * (s.y * k + 0.5)]); turns.set(i, story.face[i] - story.face[own]); bigs.set(i, Math.abs(s.r / home.r - 1) < 0.08 ? 1 : s.r / home.r); }
  return { masks, mids, turns, bigs };
}

/** (Dec 3, Arthur: "it almost added like a paint on top of it") THE WHOLE HEAD, not a circle drawn on it: a head in a fast move is longer than round, and its soft edge is head, too -
 *  black crumbs stayed round the orange. Everything of its colour that is as thick as a head (never an arm, never the neck), and one soft pixel round it. */
export function wholeHead(f: Half, like: (f: Half, q: number) => boolean, m0: HalfMask, X: number, Y: number, R: number): HalfMask {
  const B = Math.ceil(0.7 * R) + 3, x0 = Math.max(0, m0.x0 - B), y0 = Math.max(0, m0.y0 - B), x1 = Math.min(f.w - 1, m0.x0 + m0.w - 1 + B), y1 = Math.min(f.h - 1, m0.y0 + m0.h - 1 + B), w = x1 - x0 + 1, h = y1 - y0 + 1, e = Math.max(3, Math.round(0.34 * R)), S = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (like(f, (y0 + y) * f.w + x0 + x)) S[y * w + x] = 1;
  // (how far a pixel is from the nearest one that is `want`: two quick passes)
  const far = (from: Uint8Array, want: number): Float32Array => { const D = new Float32Array(w * h).fill(1e6); for (let q = 0; q < D.length; q += 1) if (from[q] === want) D[q] = 0; const g = 1.37; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; let v = D[q]; if (x) v = Math.min(v, D[q - 1] + 1); if (y) { v = Math.min(v, D[q - w] + 1); if (x) v = Math.min(v, D[q - w - 1] + g); if (x < w - 1) v = Math.min(v, D[q - w + 1] + g); } D[q] = v; } for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; let v = D[q]; if (x < w - 1) v = Math.min(v, D[q + 1] + 1); if (y < h - 1) { v = Math.min(v, D[q + w] + 1); if (x < w - 1) v = Math.min(v, D[q + w + 1] + g); if (x) v = Math.min(v, D[q + w - 1] + g); } D[q] = v; } return D; };
  // (his eyes are holes: closed for this look)
  const solid = S.slice(); for (let y = 0; y < m0.h; y += 1) for (let x = 0; x < m0.w; x += 1) if (Math.hypot(m0.x0 + x - X, m0.y0 + y - Y) <= 0.85 * R) solid[(m0.y0 + y - y0) * w + m0.x0 + x - x0] = 1;
  const deep = far(solid, 0), core = new Uint8Array(w * h); for (let q = 0; q < core.length; q += 1) core[q] = deep[q] > e ? 1 : 0;
  // (only the piece the head's middle lies in)
  const keep = new Uint8Array(w * h), st: number[] = []; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (core[y * w + x] && Math.hypot(x0 + x - X, y0 + y - Y) <= 0.6 * R) { keep[y * w + x] = 1; st.push(y * w + x); }
  if (!st.length) return m0; while (st.length) { const q = st.pop()!, x = q % w; for (const z of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (z >= 0 && z < w * h && core[z] && !keep[z]) { keep[z] = 1; st.push(z); } }
  const off = far(keep, 1), back = new Uint8Array(w * h); for (let q = 0; q < back.length; q += 1) back[q] = off[q] <= e + 1.3 ? 1 : 0;
  const m = new Uint8Array(w * h); let n = 0; for (let q = 0; q < m.length; q += 1) if (back[q] && S[q]) { m[q] = 1; n += 1; }
  for (let y = 0; y < m0.h; y += 1) for (let x = 0; x < m0.w; x += 1) if (m0.m[y * m0.w + x]) { const q = (m0.y0 + y - y0) * w + m0.x0 + x - x0; if (!m[q]) { m[q] = 1; n += 1; } }
  if (n > 2.2 * m0.count) return m0;   // (that is no head any more)
  // (its soft edge)
  const add: number[] = []; for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const q = y * w + x; if (m[q] || !(m[q - 1] || m[q + 1] || m[q - w] || m[q + w])) continue; const i = 3 * ((y0 + y) * f.w + x0 + x); if (f.rgb[i] + f.rgb[i + 1] + f.rgb[i + 2] < 735 && back[q]) add.push(q); } for (const q of add) { m[q] = 1; n += 1; }
  return { x0, y0, w, h, m, count: n };
}
