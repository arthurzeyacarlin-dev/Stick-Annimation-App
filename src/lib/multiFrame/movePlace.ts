// (Dec 3, Oliver: "Yes, build it" - move, resize, turn) HE TOOK A THING WITH THE LASSO AND MOVED IT, MADE IT BIGGER OR TURNED IT. On every frame the thing's own
// pixels are lifted off, the place behind it is closed (the same way as when a thing goes), and they are put back moved, bigger or turned in the same way. What
// he drew there is never copied: each frame keeps the thing as it looks on that frame. No AI, nothing paid.
import type { HalfMask, Still } from "./pieceTrack.ts";

/** m = [a, b, c, d]: how the thing is made bigger, turned or mirrored round its own middle; t = how far its middle goes (picture pixels); copy = the thing stays, too (Duplicate) */
export type Place = { m: [number, number, number, number]; t: [number, number]; /** m and t are said for this point of his picture (the middle of what he lifted), not for the thing's own middle */ from?: [number, number]; copy?: boolean };
/** the same for one frame: at = the thing's middle there, turn = how far it is turned there against his frame, big = how much bigger it is there, under = who stands in front of it stays in front */
export type PlaceHere = Place & { at: [number, number]; turn?: number; big?: number; under?: boolean; /** the thing as it was on his frame, and its middle there: a thin line that sticks out of that shape on another frame is somebody's arm */ shape?: HalfMask; home?: [number, number]; /** (half of it lies outside the picture here: the camera moved) the thing whole, as it is on his frame */ whole?: Whole; /** (a full-colour scene) how much each colour belongs to the thing and not to what lies round it, 0..1 (thingColours) */ colours?: Float32Array; /** how it looks on his frame (RGBA), and how far it stands from there on this one (picture pixels): what looks like it there IS it */ look?: { x: number; y: number; w: number; h: number; data: Uint8Array; dx: number; dy: number } };
/** a thing lifted off: premultiplied colours, 0..255 / 0..1; W, H = the picture it comes from */
export type Whole = { x0: number; y0: number; w: number; h: number; L: Float32Array; W: number; H: number };

type Pic = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };

/** where a point of the thing goes on this frame */
export function placeMatrix(p: PlaceHere): { a: number; b: number; c: number; d: number; e: number; f: number } {
  const r = p.turn ?? 0, big = p.big ?? 1, co = Math.cos(r), si = Math.sin(r), [a, b, c, d] = p.m;
  // (turned back to how it lies on his frame, changed there, turned again: R m R')
  const A = co * a - si * c, B = co * b - si * d, C = si * a + co * c, D = si * b + co * d, m = [A * co - B * si, A * si + B * co, C * co - D * si, C * si + D * co], tx = big * (co * p.t[0] - si * p.t[1]), ty = big * (si * p.t[0] + co * p.t[1]);
  return { a: m[0], b: m[1], c: m[2], d: m[3], e: p.at[0] + tx - m[0] * p.at[0] - m[1] * p.at[1], f: p.at[1] + ty - m[2] * p.at[0] - m[3] * p.at[1] };
}
/** the box (picture pixels) a thing's box lies in afterwards */
export function placedBox(hm: { x0: number; y0: number; w: number; h: number }, p: PlaceHere): [number, number, number, number] {
  const k = placeMatrix(p), xs: number[] = [], ys: number[] = []; for (const x of [2 * hm.x0, 2 * (hm.x0 + hm.w)]) for (const y of [2 * hm.y0, 2 * (hm.y0 + hm.h)]) { xs.push(k.a * x + k.b * y + k.e); ys.push(k.c * x + k.d * y + k.f); }
  return [Math.floor(Math.min(...xs)) - 2, Math.floor(Math.min(...ys)) - 2, Math.ceil(Math.max(...xs)) + 2, Math.ceil(Math.max(...ys)) + 2];
}

const cellOf = (r: number, g: number, b: number) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
/** (the crystal in the mine: where the rock behind it breaks, the rock's own change was carried along as grey shards) He draws his loop ROUND the thing: what crosses the
 *  loop's edge is what lies round it. Learned once on his frame, as colours; only in a full-colour scene. -> 0..1 for every colour, null = not to be told by colour */
export function thingColours(pic: Pic, seed: { x: number; y: number; w: number; h: number; bits: string }): Float32Array | null {
  const R = 7, x0 = Math.max(0, seed.x - R), y0 = Math.max(0, seed.y - R), x1 = Math.min(pic.width - 1, seed.x + seed.w - 1 + R), y1 = Math.min(pic.height - 1, seed.y + seed.h - 1 + R), w = x1 - x0 + 1, h = y1 - y0 + 1, bytes = Buffer.from(seed.bits, "base64"), d = pic.data;
  const inside = new Uint8Array(w * h), rgb = new Uint8ClampedArray(w * h * 3); let drawn = 0, rim = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const u = x + x0 - seed.x, v = y + y0 - seed.y, q = y * w + x, i = 4 * ((y + y0) * pic.width + x + x0); if (u >= 0 && v >= 0 && u < seed.w && v < seed.h) { const b = v * seed.w + u; if (bytes[b >> 3] & (128 >> (b & 7))) inside[q] = 1; } for (let c = 0; c < 3; c += 1) rgb[3 * q + c] = (d[i + c] * d[i + 3]) / 255 + 255 - d[i + 3]; }
  // the rim: outside the loop, close to it
  const near = new Uint8Array(w * h); { const row = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (inside[y * w + x]) for (let u = -R; u <= R; u += 1) if (x + u >= 0 && x + u < w) row[y * w + x + u] = 1; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (row[y * w + x]) for (let v = -R; v <= R; v += 1) if (y + v >= 0 && y + v < h) near[(y + v) * w + x] = 1; }
  const seen = new Float32Array(4096), mine = new Float32Array(4096), back = new Uint8Array(w * h), st: number[] = []; let all0 = 0; for (let q = 0; q < w * h; q += 1) if (inside[q]) { all0 += 1; mine[cellOf(rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2])] += 1; } for (let q = 0; q < w * h; q += 1) if (near[q] && !inside[q]) { rim += 1; const r = rgb[3 * q], g = rgb[3 * q + 1], b = rgb[3 * q + 2]; if (r + g + b < 735) drawn += 1; seen[cellOf(r, g, b)] += 1; }
  if (rim < 60 || drawn < 0.6 * rim) return null;   // (on the white page: told by what is drawn)
  // (a tight loop touches the thing's tips: its own colour is on the rim, too. A colour is what lies round it when there is as much of it on the rim as inside - looked at with its neighbours)
  const known = new Uint8Array(4096); for (let r = 0; r < 16; r += 1) for (let g = 0; g < 16; g += 1) for (let b = 0; b < 16; b += 1) { let o = 0, m = 0; for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (let k = -1; k <= 1; k += 1) if (r + i >= 0 && r + i < 16 && g + j >= 0 && g + j < 16 && b + k >= 0 && b + k < 16) { const c = ((r + i) << 8) | ((g + j) << 4) | (b + k); o += seen[c]; m += mine[c]; } if (o >= Math.max(3, 0.015 * rim) && o / rim >= (0.75 * m) / Math.max(1, all0)) known[(r << 8) | (g << 4) | b] = 1; }
  for (let q = 0; q < w * h; q += 1) if (near[q] && !inside[q] && known[cellOf(rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2])]) { back[q] = 1; st.push(q); }
  // what goes on inside the loop from the rim, without an edge between = what lies round it
  while (st.length) { const q = st.pop()!, x = q % w; for (const z of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) { if (z < 0 || z >= w * h || !inside[z] || back[z] || !known[cellOf(rgb[3 * z], rgb[3 * z + 1], rgb[3 * z + 2])]) continue; if (Math.abs(rgb[3 * z] - rgb[3 * q]) + Math.abs(rgb[3 * z + 1] - rgb[3 * q + 1]) + Math.abs(rgb[3 * z + 2] - rgb[3 * q + 2]) > 40) continue; back[z] = 1; st.push(z); } }
  const T = new Float32Array(4096), B = new Float32Array(4096); let nt = 0, nb = 0, all = 0; for (let q = 0; q < w * h; q += 1) { if (!near[q]) continue; if (inside[q]) all += 1; else if (!back[q]) continue; const c = cellOf(rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2]); if (back[q]) { B[c] += 1; nb += 1; } else { T[c] += 1; nt += 1; } }
  if (nt < 0.2 * all || nt < 60) return null;
  const out = new Float32Array(4096); for (let r = 0; r < 16; r += 1) for (let g = 0; g < 16; g += 1) for (let b = 0; b < 16; b += 1) { let t = 0, o = 0; for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (let k = -1; k <= 1; k += 1) if (r + i >= 0 && r + i < 16 && g + j >= 0 && g + j < 16 && b + k >= 0 && b + k < 16) { const c = ((r + i) << 8) | ((g + j) << 4) | (b + k), f = i || j || k ? 0.3 : 1; t += f * T[c]; o += f * B[c]; } t /= nt; o /= nb; out[(r << 8) | (g << 4) | b] = t + o < 1e-4 ? 0.5 : t / (t + o); }
  return out;
}
/** does the thing touch the picture's edge (so a part of it may lie outside)? */
export const atEdge = (hm: { x0: number; y0: number; w: number; h: number }, W: number, H: number): boolean => hm.x0 <= 10 || hm.y0 <= 10 || 2 * (hm.x0 + hm.w) >= W - 20 || 2 * (hm.y0 + hm.h) >= H - 20;   // (some pictures have an empty rim of a few pixels)
type Mask1 = { x0: number; y0: number; w: number; h: number; mask: Uint8Array };
/** the thing's own pixels, lifted off (see-through round it) */
export function liftOff(pic: Pic, hm: HalfMask, p: PlaceHere, flip: boolean, still: Still | null, mask: Mask1 | null): (Whole & { n: number }) | null {
  const W = pic.width, H = pic.height, d = pic.data, E = 2, k0 = hm.all && still && still.width === W && still.height === H ? p.look : undefined, x0 = Math.max(0, Math.min(hm.x0 * 2 - E, k0 ? k0.x + k0.dx : 1e9)), y0 = Math.max(0, Math.min(hm.y0 * 2 - E, k0 ? k0.y + k0.dy : 1e9)), x1 = Math.min(W - 1, Math.max((hm.x0 + hm.w) * 2 + E, k0 ? k0.x + k0.dx + k0.w : 0)), y1 = Math.min(H - 1, Math.max((hm.y0 + hm.h) * 2 + E, k0 ? k0.y + k0.dy + k0.h : 0)), w = x1 - x0 + 1, h = y1 - y0 + 1;
  const at = (X: number, Y: number) => 4 * (Y * W + (flip ? W - 1 - X : X)), seen = (a: ArrayLike<number>, i: number, c: number) => (a[i + c] * a[i + 3]) / 255 + 255 - a[i + 3], ok = still && still.width === W && still.height === H ? still : null;
  // the thing's own pixels: what differs from the clean place (a big thing), or its mask
  const L = new Float32Array(w * h * 4); let n = 0;
  if (hm.all && ok) {
    const A = new Float32Array(w * h), inside = new Uint8Array(w * h), lines: number[] = [], thin = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const X = x0 + x, Y = y0 + y, u = (X >> 1) - hm.x0, v = (Y >> 1) - hm.y0; if (u < 0 || v < 0 || u >= hm.w || v >= hm.h || !hm.m[v * hm.w + u]) continue; const q = y * w + x, i = at(X, Y), k = 4 * (Y * W + X); inside[q] = 1; if (!ok.ok[k >> 2]) continue;
      if (ok.data[k + 3] < 12) {   // (the empty page behind it: its own ink, soft edge and all - but not the ground line, which belongs to the place and lies a pixel higher on some frames)
        let line = false, tall = 0; if (d[i + 3] > 40) { for (let z = 1; z <= 12 && Y + z < H && d[at(X, Y + z) + 3] > 60; z += 1) tall += 1; for (let z = 1; z <= 12 && Y - z >= 0 && d[at(X, Y - z) + 3] > 60; z += 1) tall += 1; } if (d[i + 3] > 40 && tall < 12) for (let v2 = -3; v2 <= 3 && !line; v2 += 1) for (let u2 = -1; u2 <= 1; u2 += 1) { const z = 4 * ((Y + v2) * W + X + u2); if (Y + v2 < 0 || Y + v2 >= H || X + u2 < 0 || X + u2 >= W || ok.data[z + 3] < 120) continue; let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(d, i, c) - seen(ok.data, z, c)); if (e < 70) { line = true; break; } }
        A[q] = line ? 0 : d[i + 3] / 255; if (line) lines.push(q); if (tall < 12) thin[q] = 1; continue; }
      let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(d, i, c) - seen(ok.data, k, c)); A[q] = Math.max(0, Math.min(1, (e - 28) / 50)); }
    // (the ground line's own soft edge and the bits of it that lie a hair off go with it: thin, and within 3 pixels of it)
    for (const q of lines) { const x = q % w, y = (q / w) | 0; for (let v = -3; v <= 3; v += 1) for (let u = -3; u <= 3; u += 1) { const z = (y + v) * w + x + u; if (x + u >= 0 && x + u < w && y + v >= 0 && y + v < h && thin[z]) A[z] = 0; } }
    // (what looks here as his thing looks on his frame, right there, is the thing: the place behind it may only have been guessed. Nearly as it looks, or as a neighbour there looks)
    if (k0) { const D = k0.data, hit = new Uint8Array(w * h); for (let y = 0; y < k0.h; y += 1) for (let x = 0; x < k0.w; x += 1) { const j = 4 * (y * k0.w + x); if (!D[j + 3]) continue; const X = k0.x + k0.dx + x, Y = k0.y + k0.dy + y; if (X < x0 || Y < y0 || X > x1 || Y > y1) continue; const q = (Y - y0) * w + X - x0, i = at(X, Y), a0 = seen(d, i, 0), a1 = seen(d, i, 1), a2 = seen(d, i, 2); if (a0 + a1 + a2 > 738) continue; let ok2 = false; for (let v = -2; v <= 2 && !ok2; v += 1) for (let u = -2; u <= 2; u += 1) { const x2 = x + u, y2 = y + v; if (x2 < 0 || y2 < 0 || x2 >= k0.w || y2 >= k0.h) continue; const z = 4 * (y2 * k0.w + x2); if (D[z + 3] && Math.abs(D[z] - a0) + Math.abs(D[z + 1] - a1) + Math.abs(D[z + 2] - a2) < 75) { ok2 = true; break; } } if (ok2) hit[q] = 1; }
      for (let q = 0; q < hit.length; q += 1) if (hit[q]) { const i = at(x0 + (q % w), y0 + ((q / w) | 0)); inside[q] = 1; A[q] = Math.max(A[q], d[i + 3] < 250 && ok!.data[4 * ((y0 + ((q / w) | 0)) * W + x0 + (q % w)) + 3] < 12 ? d[i + 3] / 255 : 1); } }
    // (a bit inside it that happens to look like the place behind: hemmed in by the thing all round = the thing)
    const out = new Uint8Array(w * h), round = () => { out.fill(0); const st: number[] = []; for (let q = 0; q < w * h; q += 1) if (!out[q] && A[q] < 0.5 && (!inside[q] || q % w === 0 || q % w === w - 1 || q < w || q >= w * (h - 1))) { out[q] = 1; st.push(q); }
    while (st.length) { const q = st.pop()!, x = q % w; for (const z of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (z >= 0 && z < w * h && !out[z] && A[z] < 0.5) { out[z] = 1; st.push(z); } } }; round();
    // (an arm that touches it: thin, and outside the shape the thing has on his frame)
    if (p.shape && p.home) { const s = p.shape, R = 6, solid = new Uint8Array(w * h); { const run = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) { let c = 0; for (let x = 0; x < w; x += 1) { c = A[y * w + x] >= 0.3 ? c + 1 : 0; if (c >= 2 * R + 1) run[y * w + x - R] = 1; } } for (let x = 0; x < w; x += 1) { let c = 0; for (let y = 0; y < h; y += 1) { c = run[y * w + x] ? c + 1 : 0; if (c >= 2 * R + 1) solid[(y - R) * w + x] = 1; } } }
      const near = new Uint8Array(w * h), G = R + 3; { const row = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) { let l = -1e9; for (let x = 0; x < w + G; x += 1) { if (x < w && solid[y * w + x]) l = x; if (x >= G && x - G < w) row[y * w + x - G] = x - l <= 2 * G ? 1 : 0; } } for (let x = 0; x < w; x += 1) { let l = -1e9; for (let y = 0; y < h + G; y += 1) { if (y < h && row[y * w + x]) l = y; if (y >= G && y - G < h) near[(y - G) * w + x] = y - l <= 2 * G ? 1 : 0; } } }
      const big = p.big ?? 1, inShape = (X: number, Y: number) => { const u = Math.round(((X - p.at[0]) / big + p.home![0]) / 2) - s.x0, v = Math.round(((Y - p.at[1]) / big + p.home![1]) / 2) - s.y0; for (const [a, b] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) { const x = u + a, y = v + b; if (x >= 0 && y >= 0 && x < s.w && y < s.h && s.m[y * s.w + x]) return true; } return false; };
      let body = 0, all = 0; for (let q = 0; q < w * h; q += 1) if (A[q] >= 0.3) { all += 1; if (near[q]) body += 1; } if (body > 0.6 * all) for (let q = 0; q < w * h; q += 1) if (A[q] > 0 && !near[q] && !inShape(x0 + (q % w), y0 + ((q / w) | 0))) A[q] = 0; }
    // (a full-colour scene: only what has the thing's colours; its dark outline goes with it)
    if (p.colours) { const K = 5, f = p.colours, sum = new Float64Array((w + 1) * (h + 1)), cnt = new Float64Array((w + 1) * (h + 1)); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x, i = at(x0 + x, y0 + y), z = (y + 1) * (w + 1) + x + 1, on = A[q] >= 0.3 ? 1 : 0; sum[z] = sum[z - 1] + sum[z - w - 1] - sum[z - w - 2] + (on ? f[cellOf(Math.round(seen(d, i, 0)), Math.round(seen(d, i, 1)), Math.round(seen(d, i, 2)))] : 0); cnt[z] = cnt[z - 1] + cnt[z - w - 1] - cnt[z - w - 2] + on; }
      const keep = new Uint8Array(w * h); let all = 0, kept = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (A[y * w + x] < 0.3) continue; all += 1; const a = Math.max(0, x - K), b = Math.min(w, x + K + 1), c = Math.max(0, y - K), e = Math.min(h, y + K + 1), box = (m: Float64Array) => m[e * (w + 1) + b] - m[c * (w + 1) + b] - m[e * (w + 1) + a] + m[c * (w + 1) + a]; if (box(sum) >= 0.45 * box(cnt)) { keep[y * w + x] = 1; kept += 1; } }
      if (!kept && all) return null;
      // (its light tips: on from what is kept, as far as 10 pixels, over what does not look like its surroundings)
      { let at1: number[] = []; for (let q = 0; q < w * h; q += 1) if (keep[q]) at1.push(q); for (let k = 0; k < 10 && at1.length; k += 1) { const next: number[] = []; for (const q of at1) { const x = q % w; for (const z of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) { if (z < 0 || z >= w * h || keep[z] || A[z] < 0.3) continue; const i = at(x0 + (z % w), y0 + ((z / w) | 0)); if (f[cellOf(Math.round(seen(d, i, 0)), Math.round(seen(d, i, 1)), Math.round(seen(d, i, 2)))] < 0.3) continue; keep[z] = 1; next.push(z); } } at1 = next; } }
      // (its dark outline goes with it)
      { const g = keep.slice(), E2 = 3; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!keep[q] || (x && keep[q - 1] && x < w - 1 && keep[q + 1] && y && keep[q - w] && y < h - 1 && keep[q + w])) continue; for (let v = -E2; v <= E2; v += 1) for (let u = -E2; u <= E2; u += 1) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h || u * u + v * v > E2 * E2) continue; const z = Y * w + X; if (A[z] >= 0.2) g[z] = 1; } } keep.set(g); }
      for (let q = 0; q < w * h; q += 1) if (!keep[q]) A[q] = 0; round(); }
    // (crumbs of someone else - the end of an arm that held it - stay behind: only pieces that count)
    { const lab = new Int32Array(w * h), size = [0], s2: number[] = []; let all = 0; for (let s = 0; s < w * h; s += 1) { if (lab[s] || A[s] < 0.3) continue; const l = size.length; let c = 0; lab[s] = l; s2.push(s); while (s2.length) { const q = s2.pop()!, x = q % w; c += 1; for (const z of [x ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w, x ? q - w - 1 : -1, x < w - 1 ? q - w + 1 : -1, x ? q + w - 1 : -1, x < w - 1 ? q + w + 1 : -1]) if (z >= 0 && z < w * h && !lab[z] && A[z] >= 0.3) { lab[z] = l; s2.push(z); } } size.push(c); all += c; }
      for (let q = 0; q < w * h; q += 1) if (lab[q] && size[lab[q]] < 0.035 * all) A[q] = 0; }
    for (let q = 0; q < w * h; q += 1) { const X = x0 + (q % w), Y = y0 + ((q / w) | 0), i = at(X, Y), k = 4 * (Y * W + X), page = ok.data[k + 3] < 12, a = !inside[q] ? 0 : !out[q] && A[q] < 0.5 && !page ? 1 : A[q]; if (a <= 0.02) continue; L[4 * q + 3] = a; for (let c = 0; c < 3; c += 1) L[4 * q + c] = a * (page ? d[i + c] : seen(d, i, c)); n += 1; }
  } else if (mask) {
    const on = (X: number, Y: number) => { const u = (flip ? W - 1 - X : X) - mask.x0, v = Y - mask.y0; return u >= 0 && v >= 0 && u < mask.w && v < mask.h && mask.mask[v * mask.w + u] === 1; };
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const X = x0 + x, Y = y0 + y, i = at(X, Y), q = y * w + x; let a = on(X, Y) ? 1 : 0; if (!a) for (let v = -2; v <= 2 && !a; v += 1) for (let u = -2; u <= 2; u += 1) if (on(X + u, Y + v)) { a = 1; break; }   // (its own soft edge whole: cut at the mask, a bigger head had stairs)
      a *= d[i + 3] / 255; if (a <= 0.02) continue; L[4 * q + 3] = a; for (let c = 0; c < 3; c += 1) L[4 * q + c] = a * d[i + c]; n += 1; }
  }
  return n < 12 ? null : { x0, y0, w, h, L, W, H, n };
}
/** (the trampoline at the end of the clip: the camera moved, half of it lies outside the picture, and moved inwards it had a cut edge) the part outside is taken from
 *  the thing as it is on his frame, laid exactly over the part that is seen. Only where they really match. -> the thing with more of it, and how far it is from his frame */
export function madeWhole(here: Whole, whole: Whole): (Whole & { off: [number, number] }) | null {
  const { W, H } = here, ends = (a: Whole) => { let l = 1e9, r = -1, t = 1e9, b = -1; for (let y = 0; y < a.h; y += 1) { let c = 0; for (let x = 0; x < a.w; x += 1) if (a.L[4 * (y * a.w + x) + 3] > 0.5) { c += 1; l = Math.min(l, x); r = Math.max(r, x); } if (c > 3) { t = Math.min(t, y); b = Math.max(b, y); } } return { l: l + a.x0, r: r + a.x0, t: t + a.y0, b: b + a.y0 }; }, e = ends(here), f = ends(whole);
  if (e.r < 0 || f.r < 0 || f.l <= 2 || f.t <= 2 || f.r >= W - 3 || f.b >= H - 3) return null;   // (not whole on his frame either)
  const cutL = e.l <= 20, cutR = e.r >= W - 21, cutT = e.t <= 20, cutB = e.b >= H - 21; if (!cutL && !cutR && !cutT && !cutB) return null;
  // (laid on by the sides that are seen; someone who stands in it on one of the two frames makes a side wrong: every seen side is tried)
  const xs = [...(cutL ? [] : [e.l - f.l]), ...(cutR ? [] : [e.r - f.r])], ys = [...(cutT ? [] : [e.t - f.t]), ...(cutB ? [] : [e.b - f.b])]; if (!xs.length) xs.push(0); if (!ys.length) ys.push(0); const dots: number[] = []; { let c = 0; for (let y = 2; y < here.h - 2; y += 2) for (let x = 2; x < here.w - 2; x += 2) if (here.L[4 * (y * here.w + x) + 3] > 0.05) { c += 1; if (c % 7 === 0) dots.push(x, y); } }
  const hit = (ox: number, oy: number, every: number) => { let on = 0, all = 0; for (let k = 0; k < dots.length; k += 2 * every) { const q = 4 * (dots[k + 1] * here.w + dots[k]), x = dots[k] + here.x0 - ox - whole.x0, y = dots[k + 1] + here.y0 - oy - whole.y0; all += 1; if (x < 0 || y < 0 || x >= whole.w || y >= whole.h) continue; const z = 4 * (y * whole.w + x); if (whole.L[z + 3] < 0.05) continue; let d = 0; for (let c = 0; c < 3; c += 1) d += Math.abs(here.L[q + c] - 255 * here.L[q + 3] - whole.L[z + c] + 255 * whole.L[z + 3]); if (d < 80) on += 1; } return on / Math.max(1, all); };
  if (dots.length < 60) return null; const thin = Math.max(1, Math.floor(dots.length / 2 / 700)); let best = { s: -1, x: 0, y: 0 };
  for (const sx of new Set(xs)) for (const sy of new Set(ys)) for (let y = -15; y <= 15; y += 3) for (let x = -120; x <= 120; x += 3) { const s = hit(sx + x, sy + y, thin) - 0.0005 * (Math.abs(x) + Math.abs(y)); if (s > best.s) best = { s, x: sx + x, y: sy + y }; }
  { const c = { ...best }; for (let y = -3; y <= 3; y += 1) for (let x = -3; x <= 3; x += 1) { const s = hit(c.x + x, c.y + y, 1); if (s > best.s || (x === -3 && y === -3)) best = { s, x: c.x + x, y: c.y + y }; } }
  console.log('MW best',best,dots.length,xs,ys);
  if (best.s < 0.6) return null;
  // one picture that holds both: what is seen here as it is, beyond the edge his frame's
  const bx = whole.x0 + best.x, by = whole.y0 + best.y, x0 = Math.min(here.x0, bx), y0 = Math.min(here.y0, by), w = Math.max(here.x0 + here.w, bx + whole.w) - x0, h = Math.max(here.y0 + here.h, by + whole.h) - y0, L = new Float32Array(w * h * 4), gl = cutL ? e.l + 3 : -1e9, gr = cutR ? e.r - 3 : 1e9, gt = cutT ? e.t + 3 : -1e9, gb = cutB ? e.b - 3 : 1e9;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const X = x0 + x, Y = y0 + y, out = X < gl || Y < gt || X > gr || Y > gb, a = out ? whole : here, ax = out ? X - bx : X - here.x0, ay = out ? Y - by : Y - here.y0; if (ax < 0 || ay < 0 || ax >= a.w || ay >= a.h) continue; const q = 4 * (ay * a.w + ax), z = 4 * (y * w + x); for (let c = 0; c < 4; c += 1) L[z + c] = a.L[q + c]; }
  return { x0, y0, w, h, L, W, H, off: [best.x, best.y] };
}
/** the thing lifted off, the place closed by `erase`, and put back. -> pixels changed */
export function placeThing(pic: Pic, hm: HalfMask, p0: PlaceHere, flip: boolean, still: Still | null, mask: Mask1 | null, erase: () => number): number {
  const lifted = liftOff(pic, hm, p0, flip, still, mask); if (!lifted) return 0;
  const W = pic.width, H = pic.height, d = pic.data, at = (X: number, Y: number) => 4 * (Y * W + (flip ? W - 1 - X : X)), seen = (a: ArrayLike<number>, i: number, c: number) => (a[i + c] * a[i + 3]) / 255 + 255 - a[i + 3], ok = still && still.width === W && still.height === H ? still : null;
  const full = p0.whole && p0.home && p0.whole.W === W && p0.whole.H === H && !p0.turn && (p0.big ?? 1) === 1 ? madeWhole(lifted, p0.whole) : null, { x0, y0, w, h, L } = full ?? lifted, p: PlaceHere = full ? { ...p0, at: [p0.home![0] + full.off[0], p0.home![1] + full.off[1]] } : { ...p0 };
  // (told by its colours: its middle is the middle of its own pixels - the box may hold the empty place it fell from, too)
  if (!full && p0.colours && p0.home && !p0.turn) { let l = 1e9, r = -1, t = 1e9, b = -1; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (L[4 * (y * w + x) + 3] > 0.5) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } if (r >= 0) p.at = [x0 + (l + r + 1) / 2, y0 + (t + b + 1) / 2]; }
  const gone = p.copy ? 0 : erase();
  // put back: every pixel of where it goes asks which pixel of the thing it is
  const k = placeMatrix(p), det = k.a * k.d - k.b * k.c; if (Math.abs(det) < 1e-4) return gone; const size = Math.sqrt(Math.abs(det)), steps = size < 0.6 ? 3 : 1, box = full ? placedBox({ x0: x0 / 2, y0: y0 / 2, w: w / 2, h: h / 2 }, p) : placedBox(hm, p); let put = 0;
  for (let Y = Math.max(0, box[1]); Y <= Math.min(H - 1, box[3]); Y += 1) for (let X = Math.max(0, box[0]); X <= Math.min(W - 1, box[2]); X += 1) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let s = 0; s < steps * steps; s += 1) { const px = X + ((s % steps) + 0.5) / steps - 0.5 - k.e, py = Y + (((s / steps) | 0) + 0.5) / steps - 0.5 - k.f, sx = (k.d * px - k.b * py) / det - x0, sy = (-k.c * px + k.a * py) / det - y0, ux = Math.floor(sx), uy = Math.floor(sy), fx = sx - ux, fy = sy - uy; if (ux < -1 || uy < -1 || ux >= w || uy >= h) continue;
      for (let v = 0; v < 2; v += 1) for (let u = 0; u < 2; u += 1) { const x = ux + u, y = uy + v; if (x < 0 || y < 0 || x >= w || y >= h) continue; const f = (u ? fx : 1 - fx) * (v ? fy : 1 - fy), q = 4 * (y * w + x); r += f * L[q]; g += f * L[q + 1]; b += f * L[q + 2]; a += f * L[q + 3]; } }
    if (steps > 1) { r /= steps * steps; g /= steps * steps; b /= steps * steps; a /= steps * steps; } if (a < 0.02) continue;
    const i = at(X, Y);
    // (who stands in front of it stays in front: what is there now and is not the clean place)
    if (p.under && ok) { const c4 = 4 * (Y * W + X); if (ok.ok[c4 >> 2] && d[i + 3] > 60 && seen(d, i, 0) + seen(d, i, 1) + seen(d, i, 2) < 735) { let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(d, i, c) - seen(ok.data, c4, c)); const front = Math.max(0, Math.min(1, (e - 30) / 60)); if (front >= 1) continue; a *= 1 - front; r *= 1 - front; g *= 1 - front; b *= 1 - front; } }
    const ba = d[i + 3] / 255, oa = a + ba * (1 - a); if (oa <= 0) continue; d[i] = Math.round((r + d[i] * ba * (1 - a)) / oa); d[i + 1] = Math.round((g + d[i + 1] * ba * (1 - a)) / oa); d[i + 2] = Math.round((b + d[i + 2] * ba * (1 - a)) / oa); d[i + 3] = Math.round(255 * oa); put += 1;
  }
  return put + gone;
}

/** where the thing's middle is on every frame: from its box, with one-frame jitter (someone passes in front of it) taken out */
export function middles(masks: ReadonlyMap<number, { x0: number; y0: number; w: number; h: number; all?: boolean }>, own: number): Map<number, [number, number]> {
  const home = masks.get(own), out = new Map<number, [number, number]>(), mid = (m: { x0: number; y0: number; w: number; h: number }): [number, number] => [2 * m.x0 + m.w, 2 * m.y0 + m.h]; if (!home) return out;
  // (the same box as on his frame = it stands there: exactly the same middle)
  for (const [i, m] of masks) { if (m.x0 === home.x0 && m.y0 === home.y0 && m.w === home.w && m.h === home.h) { out.set(i, mid(home)); continue; } const near: [number, number][] = []; for (let k = -2; k <= 2; k += 1) { const z = masks.get(i + k); if (z) near.push(mid(z)); } const m1 = (c: 0 | 1) => near.map((v) => v[c]).sort((a, b) => a - b)[near.length >> 1], here = mid(m); out.set(i, [Math.abs(m1(0) - here[0]) > 12 ? m1(0) : here[0], Math.abs(m1(1) - here[1]) > 12 ? m1(1) : here[1]]); }
  return out;
}
