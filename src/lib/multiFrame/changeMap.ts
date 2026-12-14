// (Dec 10 13:15, Arthur's agreed plan) THE CHANGE MAP. "The editing system sees blue pixels over the thing that has to be changed ...
// pixel by pixel ... all those pixels need to be changed." No guessing rules: three things decide, all of them real.
//   1. Meta's outline of the thing (what he tracked), on every picture.
//   2. Meta's outline of HIS BODY (the stick figure), followed in the same way: a pixel of his body is never blue.
//   3. The thing's own colours, read once on his picture: a pixel under the outline that is none of them (a black leg between leaves,
//      the orange root under green leaves) is not the thing - it is never blue.
// The erase then empties exactly the blue pixels (his background layer shows - the layers are see-through where nothing is drawn),
// and where something solid stood behind the thing (soil), the SCENERY is laid in: what that very spot shows on most pictures, where
// neither the thing nor his body stands. Where no picture ever showed what was behind, the spot stays empty: nothing is invented -
// never a line, a leg or a shape. MF_MAP=0 = the old put.
import type { HalfMask } from "./pieceTrack.ts";
import type { Behind } from "./fillBehind.ts";
import { alongColour, drawHidden, evenCut, ofThing, ownRing, ownShape, rimOf, type Rim } from "./hiddenLines.ts";

export type Raw = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
/** 4,096 colour boxes (16 levels a channel), 1 = a colour of the thing */
/** (Dec 11 19:38, speed) the 4 and 8 ways, in the very order the loops always took them - fixed tables, nothing made per pixel */
const DX4 = [1, -1, 0, 0], DY4 = [0, 0, 1, -1], DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DY8 = [0, 0, 1, -1, 1, -1, 1, -1];
export type Own = Uint8Array;
/** what the put needs for one picture */
export type MapJob = { /** (Dec 11) what is behind the thing on this picture, painted by LaMa on the card (RGB, in the card's picture size jw x jh) */ lama?: { x0: number; y0: number; w: number; h: number; cw: number; ch: number; jw: number; jh: number; rgb: Uint8Array; gone?: Uint8Array } | null; own: Own; body: HalfMask | null; /** (Dec 10 14:08) where Meta saw the thing on the pictures round this one (3 each side) */ seen?: HalfMask | null; /** (Dec 10 22:10) his stroke covered the thing's see-through inside: a recolour fills it */ inside?: boolean; /** (Dec 12 14:10, hiddenLines.ts) a black thing taken off paper: where the shoulder is on this picture (null = not seen) */ hidden?: { joint: { x: number; y: number } | null; disc?: number; t?: number } | null };

const box = (r: number, g: number, b: number) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
const at = (m: HalfMask | null | undefined, u: number, v: number): boolean => { if (!m) return false; const x = u - m.x0, y = v - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };
const isInk = (r: number, g: number, b: number) => r + g + b < 240 && Math.max(r, g, b) - Math.min(r, g, b) < 50;

/** the thing's own colours, read on his picture: the drawn colour of every pixel under Meta's thing and not under his body (boxes
 *  holding at least 3 in 1,000 of them). Near-white is never the thing's colour (that is paper showing through the outline). */
export function ownColours(pic: Raw, thing: HalfMask, body: HalfMask | null): Own {
  const W = pic.width, H = pic.height, d = pic.data, n = new Uint32Array(4096), sum = new Float64Array(3 * 4096); let all = 0;
  for (let v = 0; v < thing.h; v += 1) for (let u = 0; u < thing.w; u += 1) { if (!thing.m[v * thing.w + u] || at(body, thing.x0 + u, thing.y0 + v)) continue;
    for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const X = 2 * (thing.x0 + u) + a, Y = 2 * (thing.y0 + v) + b; if (X >= W || Y >= H) continue; const i = 4 * (Y * W + X); if (d[i + 3] < 128) continue; const c = box(d[i], d[i + 1], d[i + 2]); n[c] += 1; sum[3 * c] += d[i]; sum[3 * c + 1] += d[i + 1]; sum[3 * c + 2] += d[i + 2]; all += 1; } }
  const own = new Uint8Array(4099); if (!all) return own; let top = -1;
  // (Dec 10 22:06, the open book: its white pages stayed white when he coloured the book blue - near-white was always "paper". Paper in his
  // pictures is SEE-THROUGH; solid white under Meta's outline is the thing's own white when it is a real part of it: a tenth or more)
  const whiteBox = (c: number) => (c >> 8) >= 13 && ((c >> 4) & 15) >= 13 && (c & 15) >= 13;
  let white = 0; for (let c = 0; c < 4096; c += 1) if (whiteBox(c)) white += n[c];
  const whiteIsIts = process.env.MF_MAP_WHITE !== "0" && white >= 0.1 * all;
  for (let c = 0; c < 4096; c += 1) if (n[c] >= 0.003 * all && (whiteIsIts || !whiteBox(c))) { own[c] = 1; if (top < 0 || n[c] > n[top]) top = c; }
  // (its MAIN colour - the most common - kept after the 4,096 boxes: a recolour keeps every pixel's shade against it)
  if (top >= 0) { own[4096] = Math.round(sum[3 * top] / n[top]); own[4097] = Math.round(sum[3 * top + 1] / n[top]); own[4098] = Math.round(sum[3 * top + 2] / n[top]); }
  return own;
}
/** a colour of the thing, or one step (of 16) away from one in each channel: the thing's own soft edge */
function nearOwn(own: Own, r: number, g: number, b: number): boolean {
  const R = r >> 4, G = g >> 4, B = b >> 4;
  for (let x = -1; x <= 1; x += 1) for (let y = -1; y <= 1; y += 1) for (let z = -1; z <= 1; z += 1) { const a = R + x, c = G + y, e = B + z; if (a < 0 || c < 0 || e < 0 || a > 15 || c > 15 || e > 15) continue; if (own[(a << 8) | (c << 4) | e]) return true; }
  return false;
}

/** (Dec 11 19:12, speed) the helpers get a NEW copy of the thing's colours with every picture, so what is kept "per colour set" was made
 *  again for every picture: the one copy with the very same colours is used instead (same colours, same answers) */
const canonOwn = new Map<string, Own>();
function canon(own: Own): Own { let k = ""; for (let c = 0; c < own.length; c += 1) if (own[c]) k += c.toString(36) + ","; const h = canonOwn.get(k); if (h) return h; if (canonOwn.size > 16) canonOwn.clear(); const c = own.slice(); canonOwn.set(k, c); return c; }   // (a frozen copy: the colours as they were)
const canonOf = new WeakMap<Own, Own>(), canonFor = (own: Own): Own => { let c = canonOf.get(own); if (!c) { c = process.env.MF_MAP_CANON === "0" ? own : canon(own); canonOf.set(own, c); } return c; };
/** the thing's own colours as colours (box centres), kept per colour set */
const ownList = new WeakMap<Own, Float32Array>();
const listOf = (own0: Own): Float32Array => { const own = canonFor(own0); let l = ownList.get(own); if (l) return l; const a: number[] = []; for (let c = 0; c < 4096; c += 1) if (own[c]) a.push((c >> 8) * 16 + 8, ((c >> 4) & 15) * 16 + 8, (c & 15) * 16 + 8); l = new Float32Array(a); ownList.set(own, l); return l; };
const mixKept = new WeakMap<Own, Float32Array>(), exactKept = new WeakMap<Own, Map<number, number>>();
/** (Dec 10 13:25, the leaves' light ghost edges) how much of this pixel is the THING: a colour of the thing mixed with paper white
 *  (its soft edge on the page: all of it goes) or with black ink (its edge on his line: the thing's share goes, his ink stays).
 *  1 = all of it, 0 = none (it is not a mix of the thing's colour). Read from the colours only, kept per colour. */
export function thingShare(own: Own, r: number, g: number, b: number): number { return thingShareOf(own)(r, g, b); }
/** (Dec 11 19:32, speed) thingShare for one colour set, its kept answers fetched once - the very same answers, without two look-ups per pixel */
export function thingShareOf(own: Own): (r: number, g: number, b: number) => number {
  let k = mixKept.get(own); if (!k) { k = new Float32Array(32768).fill(-1); mixKept.set(own, k); } const kk = k;
  return (r, g, b) => { const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3), v = kk[key]; return v >= 0 ? v : shareWorkedOut(own, kk, key, r, g, b); };
}
function shareWorkedOut(own: Own, k: Float32Array, key: number, r: number, g: number, b: number): number {
  // (Dec 11 19:15, speed: worked out once per exact colour for the same colours - every picture's helper copy shares it; same answers)
  const oc = canonFor(own); let ex = exactKept.get(oc); if (!ex) { ex = new Map(); exactKept.set(oc, ex); } const rk = (r << 16) | (g << 8) | b, hv = ex.get(rk); if (hv !== undefined) { k[key] = hv; return hv; }
  const L = listOf(own); let best = 0;
  if (own[box(r, g, b)]) best = 1;
  else for (let q = 0; q < L.length && best < 1; q += 3) { const c0 = L[q], c1 = L[q + 1], c2 = L[q + 2];
    // (with white) 255 - p = t (255 - c)
    const d0 = 255 - r, d1 = 255 - g, d2 = 255 - b, e0 = 255 - c0, e1 = 255 - c1, e2 = 255 - c2, ee = e0 * e0 + e1 * e1 + e2 * e2;
    if (ee > 900) { const t = (d0 * e0 + d1 * e1 + d2 * e2) / ee; if (t >= 0.08 && t <= 1.1 && Math.hypot(d0 - t * e0, d1 - t * e1, d2 - t * e2) <= 28) best = 1; }
    // (with black ink) p = t c: the thing's share is t
    if (best < 1 && !isInk(r, g, b)) { const cc = c0 * c0 + c1 * c1 + c2 * c2; if (cc > 900) { const t = (r * c0 + g * c1 + b * c2) / cc; if (t >= 0.25 && t <= 1.1 && Math.hypot(r - t * c0, g - t * c1, b - t * c2) <= 28) best = Math.max(best, Math.min(1, t)); } } }
  ex.set(rk, best); k[key] = best; return best;
}

/** (Dec 10 13:30, leaf edges on the soil) a mix of a colour of the thing and the scenery seen at this very spot: p - s = t (c - s) */
function mixWithScenery(own: Own, sc: Behind, X: number, Y: number, r: number, g: number, b: number): boolean {
  const x = X - sc.x0, y = Y - sc.y0; if (x < 0 || y < 0 || x >= sc.w || y >= sc.h || !sc.ok[y * sc.w + x]) return false;
  const q = 4 * (y * sc.w + x), s0 = sc.data[q], s1 = sc.data[q + 1], s2 = sc.data[q + 2], L = listOf(own), d0 = r - s0, d1 = g - s1, d2 = b - s2;
  if (Math.hypot(d0, d1, d2) <= 24) return false;   // (it IS the scenery already)
  for (let k = 0; k < L.length; k += 3) { const e0 = L[k] - s0, e1 = L[k + 1] - s1, e2 = L[k + 2] - s2, ee = e0 * e0 + e1 * e1 + e2 * e2; if (ee < 900) continue; const t = (d0 * e0 + d1 * e1 + d2 * e2) / ee; if (t >= 0.1 && t <= 1.1 && Math.hypot(d0 - t * e0, d1 - t * e1, d2 - t * e2) <= 22) return true; }
  return false;
}
/** (Dec 10 13:30, the agreed plan: "where nothing was ever seen, the plain surrounding background") a spot no picture ever showed, lying
 *  INSIDE known solid scenery (at least 3 in 4 of the points round it, 4 and 8 pixels away, are known): the nearest known of them. Never at
 *  the edge of the scenery (open sky stays empty), never a line. */
/** (speed) the steps along each of 16 directions, -100..100 pixels, rounded once; and 9 pixels to the side of each */
const SR = 100, SN = 2 * SR + 1, STEP = new Int16Array(16 * SN * 2), SIDE = new Int16Array(32); for (let k = 0; k < 16; k += 1) { const c = Math.cos((k * Math.PI) / 16), sn = Math.sin((k * Math.PI) / 16); for (let t = -SR; t <= SR; t += 1) { STEP[2 * (SN * k + t + SR)] = Math.round(t * c); STEP[2 * (SN * k + t + SR) + 1] = Math.round(t * sn); } SIDE[2 * k] = Math.round(9 * sn); SIDE[2 * k + 1] = Math.round(-9 * c); }
const DIR = new Float64Array(32); for (let k = 0; k < 16; k += 1) { DIR[2 * k] = Math.cos((k * Math.PI) / 16); DIR[2 * k + 1] = Math.sin((k * Math.PI) / 16); }
const RING: [number, number][] = []; for (const R of [4, 8]) for (let a = 0; a < 16; a += 1) RING.push([Math.round(R * Math.cos((a * Math.PI) / 8)), Math.round(R * Math.sin((a * Math.PI) / 8))]);
function surrounded(sc: Behind, X: number, Y: number): number {
  const x = X - sc.x0, y = Y - sc.y0; let n = 0, miss = 0, best = -1;
  for (const [dx, dy] of RING) { const u = x + dx, v = y + dy; const q = v * sc.w + u; if (u >= 0 && v >= 0 && u < sc.w && v < sc.h && sc.ok[q]) { n += 1; if (best < 0) best = q; } else if (++miss > 8) return -1; }
  return n >= 24 ? best : -1;
}
const listHasInk = (own: Own): boolean => { for (let c = 0; c < 4096; c += 1) if (own[c] && isInk((c >> 8) * 16 + 8, ((c >> 4) & 15) * 16 + 8, (c & 15) * 16 + 8)) return true; return false; };
const hueOf = (r: number, g: number, b: number): number => { const M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m; if (c < 20) return -1; const h = M === r ? ((g - b) / c) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4; return (h * 60 + 360) % 360; };
const hueKept = new WeakMap<Own, number[]>();
/** (Dec 10 13:48, faint leaf crumbs just outside Meta's outline) the same colour family as the thing: a hue within 25 degrees of one of its colours */
function sameHue(own: Own, r: number, g: number, b: number): boolean {
  const ownC = canonFor(own); let hs = hueKept.get(ownC); if (!hs) { const L = listOf(own); hs = []; for (let k = 0; k < L.length; k += 3) { const h = hueOf(L[k], L[k + 1], L[k + 2]); if (h >= 0) hs.push(h); } hueKept.set(ownC, hs); }
  const h = hueOf(r, g, b); if (h < 0) return false; for (const x of hs) { const dd = Math.abs(h - x); if (Math.min(dd, 360 - dd) <= 25) return true; } return false;
}
const greyish = (r: number, g: number, b: number): number => Math.max(r, g, b) - Math.min(r, g, b);
/** his ink (solid enough, dark, not coloured) within 2 pixels: where a soft edge of the thing over his line can be */
function inkBy(d: Uint8Array | Uint8ClampedArray, W: number, H: number, X: number, Y: number): boolean {
  for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = 4 * (y * W + x); if (d[q + 3] >= 128 && isInk(d[q], d[q + 1], d[q + 2])) return true; }
  return false;
}
/** his line within 3 pixels: near-black and grey */
function greyInkNear(d: Uint8Array | Uint8ClampedArray, W: number, H: number, X: number, Y: number): boolean {
  for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = 4 * (y * W + x); if (d[q + 3] >= 200 && d[q] + d[q + 1] + d[q + 2] < 150 && greyish(d[q], d[q + 1], d[q + 2]) < 30) return true; }
  return false;
}
/** THE MAP of one picture: every pixel that changes (picture index * 4) and how much of it is the thing (0-1). Under Meta's thing (and
 *  its rim of 2 pixels, for the soft edge Meta's outline cuts through): the thing's colours and their mixes with paper or ink; never his
 *  body, never another colour, never his black lines. */
export function changeMap(pic: Raw, thing: HalfMask, job: MapJob, scenery: Behind | null = null): { at: number[]; share: number[] } {
  const W = pic.width, H = pic.height, d = pic.data, out: number[] = [], share: number[] = [], { own, body } = job, ownInk = ((): boolean => { for (let c = 0; c < 4096; c += 1) if (own[c]) { const r = (c >> 8) * 16 + 8, g = ((c >> 4) & 15) * 16 + 8, b = (c & 15) * 16 + 8; if (isInk(r, g, b)) return true; } return false; })();
  // (the rim: half cells next to the thing's cells - 2 picture pixels)
  const near = (u: number, v: number) => at(thing, u, v) || at(thing, u - 1, v) || at(thing, u + 1, v) || at(thing, u, v - 1) || at(thing, u, v + 1);
  // (the far rim, 3 half cells: only the thing's FAINT crumbs - see-through, its own colour family)
  const far = (u: number, v: number) => { for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) if (at(thing, u + i, v + j)) return true; return false; };
  for (let v = thing.y0 - 3; v <= thing.y0 + thing.h + 2; v += 1) for (let u = thing.x0 - 3; u <= thing.x0 + thing.w + 2; u += 1) {
    const inBody = at(body, u, v); const close = near(u, v); if (!close && !far(u, v)) continue; if (inBody && !close) continue;
    for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const X = 2 * u + a, Y = 2 * v + b; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = 4 * (Y * W + X); if (d[i + 3] < 8) continue;
      const r = d[i], g = d[i + 1], bl = d[i + 2];
      if (isInk(r, g, bl) && !ownInk && !(at(thing, u, v) && greyish(r, g, bl) >= 25 && sameHue(own, r, g, bl))) continue;   // (black ink of something else: his lines between the leaves - a dark pixel of the thing's own colour family inside its outline is not his line)
      // (Dec 10 14:03) inside his body only the thing's OWN clear colour changes - Meta's outline of him also takes in bits of leaf; his lines never
      if (inBody && (ownInk || d[i + 3] < 200 || !(own[box(r, g, bl)] || nearOwn(own, r, g, bl) || (at(thing, u, v) && greyish(r, g, bl) >= 25 && sameHue(own, r, g, bl))))) continue;
      const faint = d[i + 3] < 160 && (d[i + 3] < 64 || sameHue(own, r, g, bl));
      if (!close) { if (faint) { out.push(i); share.push(1); } continue; }
      // (Dec 10 13:26) a faint see-through pixel at the thing (under a quarter strength, not ink - or its own colour family) is its soft edge
      let t = own[box(r, g, bl)] || nearOwn(own, r, g, bl) || faint ? 1 : thingShare(own, r, g, bl);
      // (Dec 10 19:45, his carrot in the soil: soil brown reads as "a dark carrot colour mixed with black ink" - 1,050 soil pixels round the
      // root were taken, and where the soil is drawn differently later nothing was known: see-through streaks) the thing MIXED WITH HIS INK
      // is only where his ink is: a black line within 2 pixels. Its own colours and its mixes with the paper are as before.
      if (t > 0 && t < 1 && process.env.MF_MAP_INKMIX !== "0" && !inkBy(d, W, H, X, Y)) t = 0;
      // (Dec 10 14:07) inside Meta's outline, a pixel of the thing's colour FAMILY that no two-colour mix explains (the leaf, his line and the
      // paper blended at once) is the thing too: its strength is how bright it is against the thing's main colour - dark = mostly his ink
      if (!t && at(thing, u, v) && sameHue(own, r, g, bl)) { const m = Math.max(own[4096], own[4097], own[4098]) || 255; t = Math.min(1, Math.max(r, g, bl) / m); if (t <= 0.5 && !greyInkNear(d, W, H, X, Y)) t = 1; }   // (dark and not at his line: a dark shade of the thing)
      const t2 = t > 0 ? t : scenery && mixWithScenery(own, scenery, X, Y, r, g, bl) ? 1 : 0;
      if (t2 > 0) { out.push(i); share.push(t2); } } }
  // (Dec 10 14:08) WHERE META SAW THE THING ON THE PICTURES ROUND THIS ONE, a pixel of its own clear colour is the thing: Meta lost a piece
  // of it on this one picture (a stem by his head) - it listens to Meta's answers next to it, never a guess. Never his lines, never another colour.
  // (Dec 10 19:12, his bike wheel on 120 and 180: for a BLACK thing "its own colour" is every line's colour - the fork, the seat and the frame
  // where the wheel stood on the pictures round this one were taken, and their soft edges stayed as grey ghosts. Like the growing below: for
  // a black thing Meta's outline on this picture alone says what it is.)
  const seen = job.seen; if (seen && !ownInk && process.env.MF_MAP_SEEN !== "0") for (let v = seen.y0; v < seen.y0 + seen.h; v += 1) for (let u = seen.x0; u < seen.x0 + seen.w; u += 1) {
    if (!seen.m[(v - seen.y0) * seen.w + u - seen.x0] || near(u, v)) continue;
    for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const X = 2 * u + a, Y = 2 * v + b; if (X >= W || Y >= H) continue; const i = 4 * (Y * W + X), r = d[i], g = d[i + 1], bl = d[i + 2];
      if (d[i + 3] < 200 || (isInk(r, g, bl) && !ownInk) || !(own[box(r, g, bl)] || nearOwn(own, r, g, bl))) continue; out.push(i); share.push(1); } }
  // (Dec 10 14:04) THE THING'S OWN CLEAR COLOUR JOINED TO THE CHANGE is the thing too: Meta's outline stops a few pixels short of a leaf tip -
  // left, it stays green beside the blue (or a green crumb where the leaves were). Grown through its own colours only, at most 10 pixels out,
  // then its soft rim (a mix with the paper, his ink or the scenery). Never his lines; never a different colour.
  // (Dec 10 17:30, his bike wheel: a BLACK thing grew along the ground line it stands on - a black thing's own colour is every line's
  // colour, so nothing tells them apart: no growing for it; Meta's outline alone says what it is)
  if (process.env.MF_MAP_GROW !== "0" && out.length && !ownInk) {
    const R = 10, x0 = Math.max(0, 2 * thing.x0 - R - 4), y0 = Math.max(0, 2 * thing.y0 - R - 4), bw = Math.min(W, 2 * (thing.x0 + thing.w) + R + 4) - x0, bh = Math.min(H, 2 * (thing.y0 + thing.h) + R + 4) - y0;
    const dist = new Uint8Array(bw * bh).fill(255), q: number[] = [];
    for (const i of out) { const p = i >> 2, X = p % W, Y = (p - X) / W, k = (Y - y0) * bw + X - x0; if (X >= x0 && Y >= y0 && X < x0 + bw && Y < y0 + bh) { dist[k] = 0; q.push(k); } }
    const clear = (i: number) => d[i + 3] >= 128 && (ownInk || greyish(d[i], d[i + 1], d[i + 2]) >= 25 || !isInk(d[i], d[i + 1], d[i + 2])) && (own[box(d[i], d[i + 1], d[i + 2])] === 1 || nearOwn(own, d[i], d[i + 1], d[i + 2]) || (!ownInk && sameHue(own, d[i], d[i + 1], d[i + 2]) && hueGrows(i)));
    // (Dec 10 19:47, his carrot in the soil: brown soil IS orange's hue made darker - grown into, 1,000 soil pixels round the root went, and
    // where the soil is drawn differently later nothing was known: see-through streaks) past Meta's outline a pixel only of the thing's hue
    // is the thing when it is soft (a crumb), the thing's colour mixed with the paper, or darker only beside his line (mixed with his ink)
    const hueGrows = (i: number): boolean => { if (process.env.MF_MAP_GROW_HUE === "old" || d[i + 3] < 200 || thingShare(own, d[i], d[i + 1], d[i + 2]) >= 1) return true; const p = i >> 2, X = p % W; return inkBy(d, W, H, X, (p - X) / W); };
    const shareOf = (i: number, X: number, Y: number): number => { if (own[box(d[i], d[i + 1], d[i + 2])] || nearOwn(own, d[i], d[i + 1], d[i + 2])) return 1; const m = Math.max(own[4096], own[4097], own[4098]) || 255, t = Math.min(1, Math.max(d[i], d[i + 1], d[i + 2]) / m); return t <= 0.5 && greyInkNear(d, W, H, X, Y) ? t : 1; };
    for (let h = 0; h < q.length; h += 1) { const k = q[h], dk = dist[k]; if (dk >= R) continue; const x = k % bw, y = (k - x) / bw;
      for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue; const kk = yy * bw + xx; if (dist[kk] !== 255) continue;
        const i = 4 * ((y0 + yy) * W + x0 + xx); if (d[i + 3] < 8) continue;
        if (clear(i)) { dist[kk] = dk + 1; q.push(kk); out.push(i); share.push(shareOf(i, x0 + xx, y0 + yy)); continue; }
        // (across his line: a leaf seen between his arm's lines is the same leaf - his line itself is never changed)
        if (d[i + 3] >= 128 && isInk(d[i], d[i + 1], d[i + 2]) && !ownInk) { dist[kk] = dk + 1; q.push(kk); continue; }
        // (the rim of what was grown: a pixel mixed of the thing's colour and the paper, his ink or the scenery - once, not grown further)
        if (dk > 0 && !(isInk(d[i], d[i + 1], d[i + 2]) && !ownInk)) { const t = thingShare(own, d[i], d[i + 1], d[i + 2]); if (t > 0 && (t >= 1 || process.env.MF_MAP_INKMIX === "0" || inkBy(d, W, H, x0 + xx, y0 + yy))) { dist[kk] = R; out.push(i); share.push(t); } } } } }
  // (Dec 10 19:10, his bike wheel: a faint grey ring and grey outlines of the bits Meta took with it stayed behind) A BLACK THING'S SOFT EDGE:
  // a see-through dark pixel by the change that touches no SOLID ink that stays (2 pixels round) was the edge of what is taken - it goes too.
  // The soft edge of a line that stays always touches that line, so it stays; his body is never touched.
  if (ownInk && out.length && process.env.MF_MAP_GHOST !== "0") {
    const gx0 = Math.max(0, 2 * thing.x0 - 10), gy0 = Math.max(0, 2 * thing.y0 - 10), gw = Math.min(W, 2 * (thing.x0 + thing.w) + 10) - gx0, gh = Math.min(H, 2 * (thing.y0 + thing.h) + 10) - gy0;
    if (gw > 0 && gh > 0) {
      const taken = new Uint8Array(gw * gh); for (const i of out) { const p = i >> 2, X = p % W, Y = (p - X) / W; if (X >= gx0 && Y >= gy0 && X < gx0 + gw && Y < gy0 + gh) taken[(Y - gy0) * gw + X - gx0] = 1; }
      const solidKept = (X: number, Y: number): boolean => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; if (X >= gx0 && Y >= gy0 && X < gx0 + gw && Y < gy0 + gh && taken[(Y - gy0) * gw + X - gx0]) return false; const i = 4 * (Y * W + X); return d[i + 3] >= 200 && isInk(d[i], d[i + 1], d[i + 2]); };
      for (let v = thing.y0 - 3; v <= thing.y0 + thing.h + 2; v += 1) for (let u = thing.x0 - 3; u <= thing.x0 + thing.w + 2; u += 1) {
        if (!far(u, v) || at(body, u, v)) continue;
        for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const X = 2 * u + a, Y = 2 * v + b; if (X < gx0 || Y < gy0 || X >= gx0 + gw || Y >= gy0 + gh) continue; const k = (Y - gy0) * gw + X - gx0; if (taken[k]) continue;
          const i = 4 * (Y * W + X), al = d[i + 3]; if (al < 8 || al >= 200 || !isInk(d[i], d[i + 1], d[i + 2])) continue;
          let kept = false; for (let j = -2; j <= 2 && !kept; j += 1) for (let q = -2; q <= 2 && !kept; q += 1) kept = solidKept(X + q, Y + j);
          if (!kept) { taken[k] = 1; out.push(i); share.push(1); } } } } }
  // (Dec 10 22:00, the fight clip: the head he took off flies as he falls - its motion blur is a grey halo up to ~20 pixels wide, outside
  // Meta's outline: a ghost ring stayed) THE SOFT EDGE IS FOLLOWED OUT: from what is taken, through see-through dark pixels only, as far as
  // they go (at most 24 pixels), never next to a solid line that stays (2 pixels round), never into his body.
  if (ownInk && out.length && process.env.MF_MAP_GHOST !== "0" && process.env.MF_MAP_HALO !== "0") {
    const R = 24, hx0 = Math.max(0, 2 * thing.x0 - R - 2), hy0 = Math.max(0, 2 * thing.y0 - R - 2), hw = Math.min(W, 2 * (thing.x0 + thing.w) + R + 2) - hx0, hh = Math.min(H, 2 * (thing.y0 + thing.h) + R + 2) - hy0;
    if (hw > 0 && hh > 0) {
      const dist = new Uint8Array(hw * hh).fill(255); let q: number[] = [];
      for (const i of out) { const p = i >> 2, X = p % W, Y = (p - X) / W; if (X >= hx0 && Y >= hy0 && X < hx0 + hw && Y < hy0 + hh) { const k = (Y - hy0) * hw + X - hx0; if (dist[k]) { dist[k] = 0; q.push(k); } } }
      const solidKeptAt = (X: number, Y: number): boolean => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; if (X >= hx0 && Y >= hy0 && X < hx0 + hw && Y < hy0 + hh && dist[(Y - hy0) * hw + X - hx0] !== 255) return false; const i = 4 * (Y * W + X); return d[i + 3] >= 200 && isInk(d[i], d[i + 1], d[i + 2]); };
      // (Dec 11 06:15, his fight frame 87: the flying head's blur is an OPAQUE mid-grey ring (~90 grey, full strength) - too light to be ink,
      // too solid to be "see-through": it stayed, and the fill spread it into the hole as grey stairs) a GREY MIX of the thing's black and the
      // paper (no colour in it, as it shows on white: lighter than ink, darker than paper) is its soft edge too - but only as a RING: a grey
      // area that still goes on 24 pixels out is something drawn grey (a road, a rock), and none of it is taken.
      const greyRing = process.env.MF_MAP_HALO_GREY !== "0";
      const greyMix = (i: number): boolean => { if (greyish(d[i], d[i + 1], d[i + 2]) >= 30) return false; const a = d[i + 3] / 255, lum = a * (d[i] + d[i + 1] + d[i + 2]) / 3 + (1 - a) * 255; return lum >= 60 && lum < 235; };
      const got: { k: number; i: number; grey: boolean }[] = [];
      for (let s = 0; s < R && q.length; s += 1) { const next: number[] = [];
        for (const k of q) { const x = k % hw, y = (k - x) / hw;
          for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= hw || yy >= hh) continue; const kk = yy * hw + xx; if (dist[kk] !== 255) continue;
            const X = hx0 + xx, Y = hy0 + yy, i = 4 * (Y * W + X), al = d[i + 3]; if (al < 8 || at(body, X >> 1, Y >> 1)) continue;
            const soft = al < 200 && isInk(d[i], d[i + 1], d[i + 2]), grey = !soft && greyRing && greyMix(i); if (!soft && !grey) continue;
            let kept = false; for (let j = -2; j <= 2 && !kept; j += 1) for (let o = -2; o <= 2 && !kept; o += 1) kept = solidKeptAt(X + o, Y + j);
            if (kept) continue; dist[kk] = s + 1; next.push(kk); got.push({ k: kk, i, grey }); } }
        q = next; }
      // (HOW WIDE THE RING IS: looked at from the thing's edge outwards, 8 ways from every 6th edge pixel - through the soft/grey pixels to
      // the paper. A ring ends in paper; a grey area that still goes on 24 pixels out (a road, a rock - or his blurred arm beside the head)
      // does not. When at least half the ways end in paper, the grey up to the ring's usual width (3 in 4 ways) is taken; else none of the grey.)
      let ringW = -1;
      if (greyRing && got.some((g) => g.grey)) { const taken = (X: number, Y: number) => X >= hx0 && Y >= hy0 && X < hx0 + hw && Y < hy0 + hh && dist[(Y - hy0) * hw + X - hx0] === 0;
        const runs: number[] = []; let open = 0, edges = 0;
        for (let h = 0; h < out.length; h += 6) { const p = out[h] >> 2, X = p % W, Y = (p - X) / W; if (!taken(X, Y)) continue;
          for (let k8 = 0, dx = 0, dy = 0; k8 < 8 && ((dx = DX8[k8]), (dy = DY8[k8]), true); k8 += 1) { if (taken(X + dx, Y + dy)) continue; edges += 1; let t = 1, end = 0;
            for (; t <= R; t += 1) { const x = X + dx * t, y = Y + dy * t; if (x < 0 || y < 0 || x >= W || y >= H) { end = 1; break; } const i = 4 * (y * W + x), a = d[i + 3] / 255, lum = a * (d[i] + d[i + 1] + d[i + 2]) / 3 + (1 - a) * 255;
              if (d[i + 3] < 8 || lum >= 235) { end = 1; break; } if (!greyMix(i) && !(d[i + 3] < 200 && isInk(d[i], d[i + 1], d[i + 2]))) { end = 2; break; } }
            if (end === 1) runs.push(t); else if (end === 0) open += 1; } }
        if (runs.length >= 8 && runs.length >= open) { runs.sort((x, y) => x - y); ringW = runs[Math.floor(0.75 * (runs.length - 1))] + 1; } }
      // (Dec 12 14:10, hiddenLines.ts) a take-off from paper: only the thing's OWN soft ring, as wide as on its far side - never an arm's blur
      if (job.hidden) { let sx = 0, sy = 0, n = 0; for (let v = 0; v < thing.h; v += 1) for (let u = 0; u < thing.w; u += 1) if (thing.m[v * thing.w + u]) { sx += u; sy += v; n += 1; }
        const took = (X: number, Y: number) => X >= hx0 && Y >= hy0 && X < hx0 + hw && Y < hy0 + hh && dist[(Y - hy0) * hw + X - hx0] === 0, cap = ownRing(d, W, H, 2 * (thing.x0 + sx / n) + 1, 2 * (thing.y0 + sy / n) + 1, took, R);
        for (const g of got) { const x = g.k % hw; if (dist[g.k] <= cap(hx0 + x, hy0 + (g.k - x) / hw)) { out.push(g.i); share.push(1); } } }
      else for (const g of got) { if (g.grey && dist[g.k] > ringW) continue; out.push(g.i); share.push(1); } } }
  return { at: out, share };
}

export type SceneFrame = { k: number; /** a cut-out of the picture, its top left at ox, oy */ pic: Raw; ox: number; oy: number; thing: HalfMask | null; body: HalfMask | null };
/** THE SCENERY round the thing's whole path, over the pictures k0..k1: for every spot, what it shows on those pictures where neither the
 *  thing (nor its rim) nor his body stands there. ok = at least 3 such views, at least `agree` of them the same (+-24), solid (see-through
 *  stays empty: his background layer is what shows there), not black ink (a part of him Meta missed) and not a colour of the thing. */
export function sceneryOf(frames: readonly SceneFrame[], own: Own, area: { x0: number; y0: number; w: number; h: number }, agree = 0.9, /** (speed) only the spots the thing ever covers */ need: Uint8Array | null = null): Behind {
  const { x0, y0, w, h } = area, data = new Uint8Array(4 * w * h), ok = new Uint8Array(w * h), F = frames.length, R = new Int16Array(F), G = new Int16Array(F), B = new Int16Array(F), A = new Int16Array(F);
  const T = new Int16Array(F), mid = (src: Int16Array, n: number): number => { for (let k = 0; k < n; k += 1) { const v = src[k]; let j = k - 1; while (j >= 0 && T[j] > v) { T[j + 1] = T[j]; j -= 1; } T[j + 1] = v; } return T[n >> 1]; };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (need && !need[y * w + x]) continue; const X = x0 + x, Y = y0 + y; let n = 0;
    for (const f of frames) { const px = X - f.ox, py = Y - f.oy; if (px < 0 || py < 0 || px >= f.pic.width || py >= f.pic.height) continue; const u = X >> 1, v = Y >> 1;
      if (at(f.thing, u, v) || at(f.thing, u - 1, v) || at(f.thing, u + 1, v) || at(f.thing, u, v - 1) || at(f.thing, u, v + 1) || at(f.body, u, v)) continue;
      const i = 4 * (py * f.pic.width + px); R[n] = f.pic.data[i]; G[n] = f.pic.data[i + 1]; B[n] = f.pic.data[i + 2]; A[n] = f.pic.data[i + 3]; n += 1; }
    if (n < 3) continue;
    const r = mid(R, n), g = mid(G, n), b = mid(B, n), a = mid(A, n); let same = 0;
    for (let k = 0; k < n; k += 1) if (Math.max(Math.abs(R[k] - r), Math.abs(G[k] - g), Math.abs(B[k] - b), Math.abs(A[k] - a)) <= 24) same += 1;
    const q = y * w + x; data[4 * q] = r; data[4 * q + 1] = g; data[4 * q + 2] = b; data[4 * q + 3] = a;
    if (same >= agree * n && a >= 200 && !own[box(r, g, b)] && !isInk(r, g, b)) ok[q] = 1; }
  return { x0, y0, w, h, data, ok };
}
/** (Dec 10 13:27, his carrot: a root stood on the spot, then soil showed for 40 pictures, then the held leaves covered it) THE SCENERY IN
 *  TIME: the same, over stretches of the clip; a picture takes what its spot showed steadily NEAREST IN TIME (at most `far` pictures away). */
export type Scenes = { k: number; b: Behind }[];
export function sceneryInTime(frames: readonly SceneFrame[], own: Own, area: { x0: number; y0: number; w: number; h: number }, per = 10): Scenes {
  // (Dec 10 13:28, the carrot he carries held still in his hand for a while: steady for a stretch is not scenery) a colour remembered from
  // a stretch is kept only where the same colour is steady scenery all clip long within 24 pixels (soil beside soil)
  const need = new Uint8Array(area.w * area.h);
  for (const f of frames) { const t = f.thing; if (!t) continue; for (let v = 0; v < t.h; v += 1) for (let u = 0; u < t.w; u += 1) { if (!t.m[v * t.w + u]) continue;
    for (let Y = 2 * (t.y0 + v) - 8; Y < 2 * (t.y0 + v) + 10; Y += 1) { const y = Y - area.y0; if (y < 0 || y >= area.h) continue; for (let X = 2 * (t.x0 + u) - 8; X < 2 * (t.x0 + u) + 10; X += 1) { const x = X - area.x0; if (x >= 0 && x < area.w) need[y * area.w + x] = 1; } } } }
  const all = sceneryOf(frames, own, area, 0.9, need), { w, h } = area, C = 24, cw = Math.ceil(w / C), ch = Math.ceil(h / C), cells = new Map<number, Uint8Array>();
  for (let q = 0; q < w * h; q += 1) { if (!all.ok[q]) continue; const x = q % w, y = (q - x) / w, c = Math.floor(y / C) * cw + Math.floor(x / C); let set = cells.get(c); if (!set) { set = new Uint8Array(4096); cells.set(c, set); } set[box(all.data[4 * q], all.data[4 * q + 1], all.data[4 * q + 2])] = 1; }
  const steadyNear = (x: number, y: number, r: number, g: number, b: number): boolean => { const cx = Math.floor(x / C), cy = Math.floor(y / C);
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const X = cx + i, Y = cy + j; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; const set = cells.get(Y * cw + X); if (set && nearOwn(set, r, g, b)) return true; } return false; };
  const out: Scenes = [];
  for (let s = 0; s < frames.length; s += per >> 1) { const part = frames.slice(s, s + per); if (part.length < 3) break; const b = sceneryOf(part, own, area, 0.75, need);
    for (let q = 0; q < w * h; q += 1) if (b.ok[q] && !all.ok[q]) { const x = q % w, y = (q - x) / w; if (!steadyNear(x, y, b.data[4 * q], b.data[4 * q + 1], b.data[4 * q + 2])) b.ok[q] = 0; }
    out.push({ k: part[part.length >> 1].k, b }); if (s + per >= frames.length) break; }
  out.push({ k: -1, b: all });   // (all clip long: the last to ask)
  return out;
}
export function sceneryAt(scenes: Scenes, i: number, far = 100): Behind | null {
  const near = [...scenes.filter((s) => s.k >= 0 && Math.abs(s.k - i) <= far).sort((p, q) => Math.abs(p.k - i) - Math.abs(q.k - i)), ...scenes.filter((s) => s.k < 0)]; if (!near.length) return null;
  const { x0, y0, w, h } = near[0].b, data = new Uint8Array(4 * w * h), ok = new Uint8Array(w * h);
  for (const s of near) { const b = s.b; for (let q = 0; q < w * h; q += 1) if (!ok[q] && b.ok[q]) { ok[q] = 1; data[4 * q] = b.data[4 * q]; data[4 * q + 1] = b.data[4 * q + 1]; data[4 * q + 2] = b.data[4 * q + 2]; data[4 * q + 3] = b.data[4 * q + 3]; } }
  return { x0, y0, w, h, data, ok };
}

/** (Dec 10 21:58, Arthur's tank: the barrel turned toward us in front of the turret - no picture ever shows the turret behind it, and the
 *  erase left a WHITE HOLE in the turret) WHAT NO PICTURE SHOWS CONTINUES WHAT SURROUNDS IT: every emptied pixel nothing was laid in takes
 *  the colour of the nearest thing that STAYS beside the hole (the turret's green where the turret is round it, the paper - see-through -
 *  where paper is). Read 2 pixels back from the hole's edge, past the soft rim it shared with the thing; his lines are carried on by the
 *  line joining above, so ink is never spread. Only the thing's own pixels change; nothing round it. */
export function fillHidden(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[], gone: Uint8Array, /** (Dec 10 22:12) the thing's own colour (its leftover soft rim): never spread - paper */ itsOwn: (o: number) => boolean = () => false, /** (Dec 11 06:25) grey next to the hole is blur of the drawing, not a colour to spread */ greyIsPaper = false, /** (Dec 11 06:50) bites in the drawing's outline up to twice this wide are inside it */ closeR = 0): number {
  const FT: [string, number][] = [["start", performance.now()]];
  const hole = new Map<number, number>(); for (const i of set) { const p = i >> 2; if (gone[p] && d[i + 3] === 0) hole.set(p, -1); }
  if (!hole.size) return 0;
  const inkish = (o: number) => d[o + 3] >= 128 && d[o] + d[o + 1] + d[o + 2] < 240 && Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) < 50;
  // (Dec 11 06:30) a grey beside the hole that FADES INTO THE PAPER going outwards (no colour in it all the way, paper within 30 pixels)
  // is blur of the drawing; a grey that goes on, or meets a colour (a tank's dark olive turret), is a colour of the drawing
  const neutral = (o: number) => Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) < 30;
  const fadesToPaper = (x: number, y: number, dx: number, dy: number): boolean => { for (let t = 0; t <= 30; t += 1) { const X = x + dx * t, Y = y + dy * t; if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const o = 4 * (Y * W + X), a = d[o + 3] / 255, lum = a * (d[o] + d[o + 1] + d[o + 2]) / 3 + (1 - a) * 255; if (lum >= 235) return t > 0; if (!neutral(o)) return false; } return false; };
  // the sources: a stayed pixel beside the hole -> the colour 2 pixels further out the same way (past the shared soft rim) when that stayed too
  let q: number[] = [];
  for (const p of hole.keys()) { const X = p % W, Y = (p - X) / W;
    for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const s = y * W + x; if (gone[s]) continue;
      let o = 4 * s; const x2 = x + 2 * dx, y2 = y + 2 * dy; if (x2 >= 0 && y2 >= 0 && x2 < W && y2 < H && !gone[y2 * W + x2]) o = 4 * (y2 * W + x2);
      if (inkish(o)) continue; if (d[o + 3] < 200 || itsOwn(o) || (greyIsPaper && neutral(o))) o = -2;   // (see-through, a soft rim or the thing's own leftover colour: paper)
      // (Dec 10 23:45, his fight: a black head rubbed out left DARK GREY BLOCKS - its soft rim, too light to be ink, was spread as a colour)
      // A COLOUR TO SPREAD IS STEADY: 3 pixels further out it is still about the same. A soft rim fades from ink to paper there: paper.
      else if (process.env.MF_MAP_FILL_STEADY !== "0") { const x3 = x + 5 * dx, y3 = y + 5 * dy; if (x3 >= 0 && y3 >= 0 && x3 < W && y3 < H) { const o3 = 4 * (y3 * W + x3);
        if (!inkish(o3) && (d[o3 + 3] < 200 || Math.abs(d[o3] - d[o]) + Math.abs(d[o3 + 1] - d[o + 1]) + Math.abs(d[o3 + 2] - d[o + 2]) > Number(process.env.MF_MAP_STEADY ?? 150))) o = -2; } }   // (his own outline further out, or shading like a turret's: still steady)
      if (hole.get(p) === -1) { hole.set(p, o); q.push(p); } } }
  // (Dec 10 22:05, the bulldozer's blade in front of its tracks: every edge pixel spread inward made streaks) each stretch of the edge gives
  // its MAIN colour (the most common one within ~24 pixels along it; paper is one colour) - flat areas like the drawing, not streaks
  FT.push(["flat", performance.now()]);
  if (process.env.MF_MAP_FILL_FLAT !== "0" && q.length > 8) {
    const keyOf = (o: number) => (o < 0 || d[o + 3] < 128 ? -1 : ((d[o] >> 4) << 8) | ((d[o + 1] >> 4) << 4) | (d[o + 2] >> 4)), C = Number(process.env.MF_MAP_FILL_CELL ?? 8), cells = new Map<number, number[]>();
    const cellOf = (p: number) => { const X = p % W, Y = (p - X) / W; return Math.floor(Y / C) * 100000 + Math.floor(X / C); };
    for (const p of q) { const c = cellOf(p); let l = cells.get(c); if (!l) { l = []; cells.set(c, l); } l.push(p); }
    const pick = new Map<number, number>();
    for (const p of q) { const X = p % W, Y = (p - X) / W, cx = Math.floor(X / C), cy = Math.floor(Y / C), count = new Map<number, [number, number]>();
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const l = cells.get((cy + j) * 100000 + cx + i); if (!l) continue; for (const s of l) { const o = hole.get(s)!, k = keyOf(o), e = count.get(k); if (e) e[0] += 1; else count.set(k, [1, o]); } }
      let best = -1, bo = hole.get(p)!; for (const [, [n, o]] of count) if (n > best) { best = n; bo = o; } pick.set(p, bo); }
    for (const [p, o] of pick) hole.set(p, o); }
  FT.push(["spread", performance.now()]);
  const sure = new Set<number>();   // (decided by the ringed / walled looks: kept)
  // spread through the hole, nearest first (rings)
  while (q.length) { const next: number[] = [];
    for (const p of q) { const o = hole.get(p)!, X = p % W, Y = (p - X) / W;
      for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const s = y * W + x; if (hole.get(s) === -1) { hole.set(s, o); next.push(s); } } }
    q = next; }
  // (Dec 10 23:28, his tank's cannon rubbed out as the tank turned: where the barrel met the turret a WHITE HOLE stayed - the spot is ringed
  // by the turret's black outline, so no colour lies right beside it) A HOLE RINGED BY HIS LINES: looked for past the line (up to 24 pixels,
  // 4 ways from every edge pixel). When most ways meet the drawing (not paper), the hole is inside it: it takes the colour met most. When
  // most ways meet paper, it is open to the paper and stays empty - nothing is invented.
  FT.push(["ringed", performance.now()]);
  if (process.env.MF_MAP_FILL_RINGED !== "0") {
    const seenH = new Set<number>();
    for (const [p0, o0] of hole) { if (o0 !== -1 || seenH.has(p0)) continue;
      const part = [p0]; seenH.add(p0);
      for (let k = 0; k < part.length; k += 1) { const p = part[k], X = p % W, Y = (p - X) / W;
        for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (!seenH.has(q) && hole.get(q) === -1) { seenH.add(q); part.push(q); } } }
      const count = new Map<number, [number, number]>(); let met = 0, paper = 0;
      for (const p of part) { const X = p % W, Y = (p - X) / W;
        for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x1 = X + dx, y1 = Y + dy; if (x1 < 0 || y1 < 0 || x1 >= W || y1 >= H || hole.has(y1 * W + x1)) continue;   // (only from its edge outwards)
          for (let t = 1; t <= 24; t += 1) { const x = X + dx * t, y = Y + dy * t; if (x < 0 || y < 0 || x >= W || y >= H) break; const q = y * W + x, o = 4 * q;
            if (hole.has(q) || inkish(o)) continue;
            if (d[o + 3] < 128) { paper += 1; break; }
            if (gone[q] || itsOwn(o)) continue;
            met += 1; const key = ((d[o] >> 4) << 8) | ((d[o + 1] >> 4) << 4) | (d[o + 2] >> 4), e = count.get(key); if (e) e[0] += 1; else count.set(key, [1, o]); break; } } }
      if (met < 4 || met < 2 * paper) continue;
      let best = -1, bo = -1; for (const [, [c, o]] of count) if (c > best) { best = c; bo = o; }
      if (bo >= 0) for (const p of part) { hole.set(p, bo); sure.add(p); }
    }
  }
  // (Dec 10 23:40, his tank turning towards us: the cannon's root lay over the turret, and paper from the open side spread into it - a white
  // BITE in the turret) A PIXEL WALLED IN BY THE DRAWING: looked at 4 ways (through the hole and his lines, up to 40 pixels). When at least
  // 3 ways meet the drawing, it lay inside the drawing, not on the paper: each such patch takes the drawing colour met most around it.
  FT.push(["walled", performance.now()]);
  if (process.env.MF_MAP_FILL_WALLED !== "0") {
    const inside: number[] = [], L = 40;
    // a wall is solid drawing at least 4 pixels deep - whatever its colour (his turret may be the very colour of the cannon), never a thin leftover rim
    const solid = (x: number, y: number, dx: number, dy: number) => { for (let t = 0; t < 4; t += 1) { const X = x + dx * t, Y = y + dy * t; if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const q = Y * W + X; if (hole.has(q) || d[4 * q + 3] < 200) return false; } return true; };
    if (process.env.MF_MAP_WALL_SWEEP === "0") {
    for (const [p, o0] of hole) { if (o0 >= 0) continue; const X = p % W, Y = (p - X) / W; let walls = 0;
      for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) {
        for (let t = 1; t <= L; t += 1) { const x = X + dx * t, y = Y + dy * t; if (x < 0 || y < 0 || x >= W || y >= H) break; const q = y * W + x, o = 4 * q;
          const h = hole.get(q); if (h !== undefined && h >= 0) { walls += 1; break; }   // (a pixel already given the drawing's colour is drawing)
          if (h !== undefined || inkish(o)) continue;
          if (solid(x, y, dx, dy) && !(greyIsPaper && neutral(o) && fadesToPaper(x, y, dx, dy))) walls += 1;   // (a black thing's blurred grey neighbour fading to paper is no wall)
          break; } }
      if (walls >= 3) inside.push(p); }
    } else {
    // (Dec 11 19:00, speed: the very same looks, done as 4 sweeps over the hole's box - each pixel carries "the first thing met this way, and
    // how far" from its neighbour - instead of 4 x 40 steps from every pixel. Same answers, same order. MF_MAP_WALL_SWEEP=0: the old way.)
    let bx0 = W, by0 = H, bx1 = -1, by1 = -1; for (const [p, o0] of hole) { if (o0 >= 0) continue; const X = p % W, Y = (p - X) / W; if (X < bx0) bx0 = X; if (X > bx1) bx1 = X; if (Y < by0) by0 = Y; if (Y > by1) by1 = Y; }
    if (bx1 >= 0) {
      const P = L + 4, rx0 = Math.max(0, bx0 - P), ry0 = Math.max(0, by0 - P), rx1 = Math.min(W - 1, bx1 + P), ry1 = Math.min(H - 1, by1 + P), rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1, NONE = -2147483648;
      const hv = new Int32Array(rw * rh).fill(NONE); for (const [p, v] of hole) { const X = p % W, Y = (p - X) / W; if (X >= rx0 && X <= rx1 && Y >= ry0 && Y <= ry1) hv[(Y - ry0) * rw + X - rx0] = v; }
      const hAt = (x: number, y: number) => (x < rx0 || x > rx1 || y < ry0 || y > ry1 ? NONE : hv[(y - ry0) * rw + x - rx0]);
      const solidF = (x: number, y: number, dx: number, dy: number) => { for (let t = 0; t < 4; t += 1) { const X = x + dx * t, Y = y + dy * t; if (X < 0 || Y < 0 || X >= W || Y >= H) return false; if (hAt(X, Y) !== NONE || d[4 * (Y * W + X) + 3] < 200) return false; } return true; };
      // what a pixel is to a look coming this way: 0 = looked through, 1 = a wall, 2 = the end (no wall)
      const kind = (x: number, y: number, dx: number, dy: number): number => { const h = hAt(x, y); if (h !== NONE && h >= 0) return 1; const o = 4 * (y * W + x); if (h !== NONE || inkish(o)) return 0; return solidF(x, y, dx, dy) && !(greyIsPaper && neutral(o) && fadesToPaper(x, y, dx, dy)) ? 1 : 2; };
      const walls = new Uint8Array(rw * rh);
      for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) {
        const along = dx !== 0, n = along ? rw : rh, m = along ? rh : rw;
        for (let a = 0; a < m; a += 1) { let dist = -1, res = 0;   // (dist: how far the first thing met lies; -1 = none within reach)
          for (let b = n - 1; b >= 0; b -= 1) { const s = (dx + dy) > 0 ? b : n - 1 - b, x = along ? rx0 + s : rx0 + a, y = along ? ry0 + a : ry0 + s;
            // (what this pixel meets is decided by the pixel one step on - first moved on to it)
            const nx = x + dx, ny = y + dy;
            if (nx < rx0 || nx > rx1 || ny < ry0 || ny > ry1) { dist = -1; }
            else { const k = kind(nx, ny, dx, dy); if (k === 0) { if (dist >= 0) dist += 1; } else { dist = 1; res = k; } }
            if (dist > L) dist = -1;
            const h = hAt(x, y); if (h !== NONE && h < 0 && dist >= 0 && res === 1) walls[(y - ry0) * rw + x - rx0] += 1; } } }
      for (const [p, o0] of hole) { if (o0 >= 0) continue; const X = p % W, Y = (p - X) / W; if (walls[(Y - ry0) * rw + X - rx0] >= 3) inside.push(p); } }
    }
    const mark = new Set(inside), seenW = new Set<number>();
    for (const p0 of inside) { if (seenW.has(p0)) continue; const part = [p0]; seenW.add(p0);
      for (let k = 0; k < part.length; k += 1) { const p = part[k], X = p % W, Y = (p - X) / W;
        for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (mark.has(q) && !seenW.has(q)) { seenW.add(q); part.push(q); } } }
      const count = new Map<number, [number, number]>();
      for (const p of part) { const X = p % W, Y = (p - X) / W;
        for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) for (let t = 1; t <= L; t += 1) { const x = X + dx * t, y = Y + dy * t; if (x < 0 || y < 0 || x >= W || y >= H) break; const q = y * W + x, o = 4 * q;
          const h = hole.get(q); const src = h !== undefined && h >= 0 ? h : -1; if (src < 0 && (h !== undefined || inkish(o))) continue;
          if (src >= 0 || (solid(x, y, dx, dy) && !(greyIsPaper && neutral(o) && fadesToPaper(x, y, dx, dy)))) { const c = src >= 0 ? src : o, key = ((d[c] >> 4) << 8) | ((d[c + 1] >> 4) << 4) | (d[c + 2] >> 4), e = count.get(key); if (e) e[0] += 1; else count.set(key, [1, c]); } break; } }
      let best = -1, bo = -1; for (const [, [c, o]] of count) if (c > best) { best = c; bo = o; }
      if (bo >= 0) for (const p of part) { hole.set(p, bo); sure.add(p); } }
  }
  // (Dec 11 06:40, his tank side-on: an olive WEDGE stuck out into the air where the cannon's root was - the mount's colour spread into
  // the hole until it met the paper spreading from the other side) A COLOUR SPREAD IN IS KEPT ONLY INSIDE THE DRAWING: looked 4 ways
  // through the hole and his lines to the first thing past them - when 2 or more ways open onto the paper, the spot lay in the air: paper.
  FT.push(["sides", performance.now()]);
  if (process.env.MF_MAP_FILL_SIDES !== "0") {
    for (const [p, o] of hole) { if (o < 0 || sure.has(p)) continue; const X = p % W, Y = (p - X) / W; let open = 0;
      for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { let t = 1;
        for (; t <= 400; t += 1) { const x = X + dx * t, y = Y + dy * t; if (x < 0 || y < 0 || x >= W || y >= H) break; const q = y * W + x, i = 4 * q; if (hole.has(q) || gone[q] || inkish(i)) continue;
          const a = d[i + 3] / 255, lum = a * (d[i] + d[i + 1] + d[i + 2]) / 3 + (1 - a) * 255; if (d[i + 3] < 128 || lum >= 235) open += 1; break; }
        if (open >= 2) break; }
      if (open >= 2) hole.set(p, -2); } }
  // (Dec 11 06:45, his tank's turret where the cannon was: the fill came out in FLAT PATCHES of different shades with white stripes
  // between) THE HIDDEN DRAWING IS FILLED SMOOTHLY: which spots lie inside the drawing is settled over each spot's neighbours (5 x 5,
  // the most of them wins: no stripes), then every inside spot takes the AVERAGE of its neighbours again and again, the drawing round
  // the hole held fixed - its shading runs on across the hole, as if painted through. Paper and his lines round it are never mixed in.
  FT.push(["smooth", performance.now()]);
  if (process.env.MF_MAP_FILL_SMOOTH !== "0") {
    const keys = [...hole.keys()], ins = new Map<number, number>();
    // (Dec 11 06:50, his tank turning: Meta's outline bit into the gun mount - white bites and holes in the turret) THE DRAWING'S OUTLINE
    // IS CLOSED: a spot of the hole that the drawing's own shape closes round (a bite or hole narrower than ~2 x closeR) lies inside it.
    if (closeR > 0) { let bx0 = W, by0 = H, bx1 = -1, by1 = -1; for (const p of keys) { const X = p % W, Y = (p - X) / W; if (X < bx0) bx0 = X; if (X > bx1) bx1 = X; if (Y < by0) by0 = Y; if (Y > by1) by1 = Y; }
      const M = 2 * closeR + 4; bx0 = Math.max(0, bx0 - M); by0 = Math.max(0, by0 - M); bx1 = Math.min(W - 1, bx1 + M); by1 = Math.min(H - 1, by1 + M); const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, N = bw * bh, BIG = 1e6;
      const dt = (src: Uint8Array): Float32Array => { const f = new Float32Array(N); for (let k = 0; k < N; k += 1) f[k] = src[k] ? 0 : BIG;
        for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const k = y * bw + x; let v = f[k]; if (x > 0) v = Math.min(v, f[k - 1] + 1); if (y > 0) { v = Math.min(v, f[k - bw] + 1); if (x > 0) v = Math.min(v, f[k - bw - 1] + 1.414); if (x < bw - 1) v = Math.min(v, f[k - bw + 1] + 1.414); } f[k] = v; }
        for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const k = y * bw + x; let v = f[k]; if (x < bw - 1) v = Math.min(v, f[k + 1] + 1); if (y < bh - 1) { v = Math.min(v, f[k + bw] + 1); if (x < bw - 1) v = Math.min(v, f[k + bw + 1] + 1.414); if (x > 0) v = Math.min(v, f[k + bw - 1] + 1.414); } f[k] = v; }
        return f; };
      FT.push(["s:D", performance.now()]);
      const D = new Uint8Array(N); for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = (by0 + y) * W + bx0 + x; const hv = hole.get(q); if (hv !== undefined) { if (hv >= 0) D[y * bw + x] = 1; continue; } const i = 4 * q, a = d[i + 3] / 255, lum = a * (d[i] + d[i + 1] + d[i + 2]) / 3 + (1 - a) * 255; if (d[i + 3] >= 128 && lum < 235) D[y * bw + x] = 1; }
      FT.push(["s:dt", performance.now()]);
      const d1 = dt(D), notDil = new Uint8Array(N); for (let k = 0; k < N; k += 1) notDil[k] = d1[k] > closeR ? 1 : 0; const d2 = dt(notDil);
      for (const p of keys) { const X = p % W, Y = (p - X) / W, k = (Y - by0) * bw + X - bx0; if (d2[k] > closeR && hole.get(p)! < 0) hole.set(p, -4); }   // (-4: inside, no colour yet)
      // (Dec 11 07:15, his tank turning, in Chrome: the gun mount left a deep white BITE in the turret front, too wide to close) THE DRAWING'S
      // EDGE RUNS STRAIGHT ACROSS THE MOUTH: where the hole opens onto the paper, the two lips where his drawing meets that opening are
      // joined by a straight edge; all of the hole behind that edge lies inside the drawing. What stuck out past it (the barrel in the air) stays paper.
      FT.push(["s:mouth", performance.now()]);
      if (process.env.MF_MAP_MOUTH !== "0") {
        const isD = (q: number) => { const i = 4 * q, a = d[i + 3] / 255, lum = a * (d[i] + d[i + 1] + d[i + 2]) / 3 + (1 - a) * 255; return d[i + 3] >= 128 && lum < 235; };
        const bP = new Set<number>(), bD = new Set<number>();
        for (const p of keys) { const X = p % W, Y = (p - X) / W;
          for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (hole.has(q)) continue; if (isD(q)) bD.add(p); else bP.add(p); } }
        const arcOf = new Map<number, number>(), arcs: number[][] = [];
        for (const p0 of bP) { if (arcOf.has(p0)) continue; const a = [p0]; arcOf.set(p0, arcs.length);
          for (let k = 0; k < a.length; k += 1) { const p = a[k], X = p % W, Y = (p - X) / W;
            for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const q = (Y + j) * W + X + i; if (bP.has(q) && !arcOf.has(q)) { arcOf.set(q, arcs.length); a.push(q); } } }
          arcs.push(a); }
        const wall = new Set<number>();
        for (const a of arcs) { if (a.length < 12) continue;
          // its lips: paper-edge pixels with his drawing within 2 px, grouped
          const lipPx = a.filter((p) => { const X = p % W, Y = (p - X) / W; for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) { const q = (Y + j) * W + X + i; if (bD.has(q)) return true; } return false; });
          const grp: number[][] = [], gOf = new Map<number, number>();
          for (const p0 of lipPx) { if (gOf.has(p0)) continue; const g = [p0]; gOf.set(p0, grp.length); const L = new Set(lipPx);
            for (let k = 0; k < g.length; k += 1) { const p = g[k], X = p % W, Y = (p - X) / W; for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) { const q = (Y + j) * W + X + i; if (L.has(q) && !gOf.has(q)) { gOf.set(q, grp.length); g.push(q); } } }
            grp.push(g); }
          if (grp.length !== 2) continue;
          const tip = (g: number[]) => { let sx = 0, sy = 0; for (const p of g) { sx += p % W; sy += (p - (p % W)) / W; } return [sx / g.length, sy / g.length]; };
          const [ax, ay] = tip(grp[0]), [cx, cy] = tip(grp[1]), len = Math.hypot(cx - ax, cy - ay);
          if (len < 6 || len > 0.8 * a.length) continue;   // (no bite or protrusion to cut off)
          const steps = Math.ceil(len * 2), line: number[] = []; let off = 0;
          for (let s = 0; s <= steps; s += 1) { const x = Math.round(ax + (cx - ax) * s / steps), y = Math.round(ay + (cy - ay) * s / steps), q = y * W + x; if (!hole.has(q) && !isD(q)) off += 1; line.push(q); }
          if (off > 0.1 * (steps + 1)) continue;   // (the edge would cross the paper: not a mouth of his drawing)
          for (const q of line) { const X = q % W, Y = (q - X) / W; for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const r = (Y + j) * W + X + i; if (hole.has(r)) wall.add(r); } } }
        if (wall.size) { const seen = new Set<number>(), st: number[] = [];
          for (const p of bP) if (!wall.has(p)) { seen.add(p); st.push(p); }
          while (st.length) { const p = st.pop()!, X = p % W, Y = (p - X) / W;
            for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (!hole.has(q) || wall.has(q) || seen.has(q)) continue; seen.add(q); st.push(q); } }
          // (the edge itself counts only beside a piece it closed off - an edge through the air with paper on both sides is no edge)
          const shut = new Set<number>(); for (const p of keys) if (!seen.has(p) && !wall.has(p)) shut.add(p);
          for (const p of keys) { if (hole.get(p)! >= 0) continue;
            if (shut.has(p)) { hole.set(p, -4); continue; }
            if (wall.has(p)) { const X = p % W, Y = (p - X) / W; let by = false; for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) if (shut.has((Y + dy) * W + X + dx)) by = true; if (by) hole.set(p, -4); } } } } }
  FT.push(["close+mouth", performance.now()]);
    // (Dec 11 19:00, speed) the hole as it stands now, in a flat table over its box (2 px round it): the same answers as the map
    let vx0 = W, vy0 = H, vx1 = -1, vy1 = -1; for (const p of keys) { const X = p % W, Y = (p - X) / W; if (X < vx0) vx0 = X; if (X > vx1) vx1 = X; if (Y < vy0) vy0 = Y; if (Y > vy1) vy1 = Y; }
    vx0 -= 2; vy0 -= 2; vx1 += 2; vy1 += 2; const vw = Math.max(0, vx1 - vx0 + 1), VN = -2147483648, vt = new Int32Array(vw * Math.max(0, vy1 - vy0 + 1)).fill(VN);
    for (const p of keys) { const X = p % W, Y = (p - X) / W; vt[(Y - vy0) * vw + X - vx0] = hole.get(p)!; }
    for (const p of keys) { const X = p % W, Y = (p - X) / W; let a = 0, b = 0;
      for (let j = -2; j <= 2; j += 1) for (let i = -2; i <= 2; i += 1) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const v = vt[(y - vy0) * vw + x - vx0]; if (v === VN) continue; if (v >= 0 || v === -4) a += 1; else b += 1; }
      ins.set(p, a > b || vt[(Y - vy0) * vw + X - vx0] === -4 ? 1 : 0); }
    const idx = new Map<number, number>(), list: number[] = []; for (const p of keys) if (ins.get(p)) { idx.set(p, list.length); list.push(p); }
    if (list.length) {
      let val = new Float32Array(3 * list.length); const fix: { k: number; c: number[] }[][] = list.map(() => []), nb: number[][] = list.map(() => []);
      for (let k = 0; k < list.length; k += 1) { const p = list[k], X = p % W, Y = (p - X) / W, o = hole.get(p)!;
        for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x, j = idx.get(q);
          if (j !== undefined) { nb[k].push(j); continue; }
          if (hole.has(q) || gone[q]) continue; const i = 4 * q; if (d[i + 3] < 200 || inkish(i)) continue;
          const x2 = x + dx, y2 = y + dy, i2 = x2 >= 0 && y2 >= 0 && x2 < W && y2 < H && !gone[y2 * W + x2] && d[4 * (y2 * W + x2) + 3] >= 200 && !inkish(4 * (y2 * W + x2)) ? 4 * (y2 * W + x2) : i;   // (past the soft rim they share)
          fix[k].push({ k: 0, c: [d[i2], d[i2 + 1], d[i2 + 2]] }); }
        let src = o; if (src < 0) for (const j of nb[k]) { const oj = hole.get(list[j])!; if (oj >= 0) { src = oj; break; } }
        if (src >= 0) { val[3 * k] = d[src]; val[3 * k + 1] = d[src + 1]; val[3 * k + 2] = d[src + 2]; } }
      // (Dec 11 07:00, his bulldozer: yellow body, grey blade-arm and black tracks round one hidden patch - averaged they made MUD blobs)
      // ONE COLOUR FAMILY ROUND IT: each joined patch is filled only when the drawing round it is about one colour (its shading may vary);
      // where clearly different colours meet round it, nobody can say which runs on: it stays paper - clean, never mud.
      { const comp = new Int32Array(list.length).fill(-1); let nc = 0;
        for (let k0 = 0; k0 < list.length; k0 += 1) { if (comp[k0] >= 0) continue; const st = [k0]; comp[k0] = nc; const mem: number[] = [];
          while (st.length) { const k = st.pop()!; mem.push(k); for (const j of nb[k]) if (comp[j] < 0) { comp[j] = nc; st.push(j); } }
          let n = 0, R = 0, G = 0, B = 0; for (const k of mem) for (const f of fix[k]) { R += f.c[0]; G += f.c[1]; B += f.c[2]; n += 1; }
          let dev = 0; if (n >= 6) { R /= n; G /= n; B /= n; let s2 = 0; for (const k of mem) for (const f of fix[k]) s2 += Math.abs(f.c[0] - R) + Math.abs(f.c[1] - G) + Math.abs(f.c[2] - B); dev = s2 / n; }
          if (dev > Number(process.env.MF_MAP_SMOOTH_DEV ?? 45)) for (const k of mem) { ins.set(list[k], 0); comp[k] = -2; }
          nc += 1; }
        if (comp.some((c) => c === -2)) { const keep: number[] = []; for (let k = 0; k < list.length; k += 1) if (comp[k] !== -2) keep.push(k);
          const re = new Map<number, number>(); keep.forEach((k, z) => re.set(k, z));
          const nl = keep.map((k) => list[k]), nf = keep.map((k) => fix[k]), nn = keep.map((k) => nb[k].filter((j) => re.has(j)).map((j) => re.get(j)!)), nv = new Float32Array(3 * keep.length);
          keep.forEach((k, z) => { nv[3 * z] = val[3 * k]; nv[3 * z + 1] = val[3 * k + 1]; nv[3 * z + 2] = val[3 * k + 2]; });
          list.length = 0; list.push(...nl); fix.length = 0; fix.push(...nf); nb.length = 0; nb.push(...nn); val = nv; } }
      { let n = 0, R = 0, G = 0, B = 0; for (const f of fix) for (const c of f) { R += c.c[0]; G += c.c[1]; B += c.c[2]; n += 1; }
        if (n) for (let k = 0; k < list.length; k += 1) { const o = hole.get(list[k])!; let has = o >= 0; if (!has) for (const j of nb[k]) if (hole.get(list[j])! >= 0) { has = true; break; } if (!has) { val[3 * k] = R / n; val[3 * k + 1] = G / n; val[3 * k + 2] = B / n; } } }   // (a spot no colour reached starts at the drawing's average round the hole, never black)
  FT.push(["prep", performance.now()]);
      const rounds = Math.min(400, 40 + Math.round(Math.sqrt(list.length) * 2));
      for (let r = 0; r < rounds; r += 1) { const back = r & 1;
        for (let z = 0; z < list.length; z += 1) { const k = back ? list.length - 1 - z : z; let n = 0, R = 0, G = 0, B = 0;
          for (const j of nb[k]) { R += val[3 * j]; G += val[3 * j + 1]; B += val[3 * j + 2]; n += 1; }
          for (const f of fix[k]) { R += f.c[0]; G += f.c[1]; B += f.c[2]; n += 1; }
          if (n) { val[3 * k] = R / n; val[3 * k + 1] = G / n; val[3 * k + 2] = B / n; } } }
  FT.push(["rounds", performance.now()]);
      for (let k = 0; k < list.length; k += 1) { const i = 4 * list[k]; d[i] = Math.round(val[3 * k]); d[i + 1] = Math.round(val[3 * k + 1]); d[i + 2] = Math.round(val[3 * k + 2]); d[i + 3] = 255; hole.set(list[k], -3); }
      for (const p of keys) if (!ins.get(p) && hole.get(p)! >= 0) hole.set(p, -2);
      // (Dec 11 06:55) THE NEW EDGE GETS HIS LINE: where what was filled in meets the paper inside the hole, the drawing's own outline colour
      // (his lines round the hole) is laid 3 pixels wide - a cartoon's edge, never a raw cut. No line round the hole: none is drawn.
      if (closeR > 0 && process.env.MF_MAP_EDGE_LINE !== "0") { let n = 0, R = 0, G = 0, B = 0;
        for (const p of keys) { const X = p % W, Y = (p - X) / W; for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (hole.has(q)) continue; const i = 4 * q; if (inkish(i)) { R += d[i]; G += d[i + 1]; B += d[i + 2]; n += 1; } } }
        if (n >= 20) { const c = [Math.round(R / n), Math.round(G / n), Math.round(B / n)], edge: number[] = [];
          for (const p of list) { const X = p % W, Y = (p - X) / W; let e = false; for (let j = -2; j <= 2 && !e; j += 1) for (let i = -2; i <= 2 && !e; i += 1) { if (i * i + j * j > 5) continue; const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (hole.has(q) && !ins.get(q)) e = true; } if (e) edge.push(p); }
          for (const p of edge) { const i = 4 * p; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; } } }
    } else for (const p of keys) if (hole.get(p)! >= 0) hole.set(p, -2);
  }
  FT.push(["edge", performance.now()]);
  let n = 0; for (const [p, o] of hole) { if (o < 0) continue; const i = 4 * p; d[i] = d[o]; d[i + 1] = d[o + 1]; d[i + 2] = d[o + 2]; d[i + 3] = 255; n += 1; }
  FT.push(["end", performance.now()]); if (process.env.MF_DBG_FILL || FT[FT.length - 1][1] - FT[0][1] > 300 /* TEMP Dec 11 19:06 - remove */) { console.error(`[fill-time] hole ${hole.size} ${FT.slice(1).map(([k, t], j) => `${FT[j][0]}=${Math.round(t - FT[j][1])}`).join(" ")}`); }
  return n;
}

export function sceneryFits(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[], sc: Behind): boolean {
  const mark = new Uint8Array(W * H); for (const i of set) mark[i >> 2] = 1;   // 1 = taken, 2 = looked at
  let n = 0, same = 0;
  for (const i0 of set) { const p = i0 >> 2, X = p % W, Y = (p - X) / W;
    for (let j = -4; j <= 4; j += 2) for (let i = -4; i <= 4; i += 2) { const x = X + i, y = Y + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const s = y * W + x; if (mark[s]) continue; mark[s] = 2;
      const u = x - sc.x0, v = y - sc.y0; if (u < 0 || v < 0 || u >= sc.w || v >= sc.h || !sc.ok[v * sc.w + u]) continue; const o = 4 * s, q = 4 * (v * sc.w + u); if (d[o + 3] < 200) continue;
      n += 1; if (Math.max(Math.abs(d[o] - sc.data[q]), Math.abs(d[o + 1] - sc.data[q + 1]), Math.abs(d[o + 2] - sc.data[q + 2])) <= 24) same += 1; } }
  return n < 20 || same >= 0.8 * n;
}

/** (Dec 10 23:05, his tank's cannon rubbed out: 4 black dots stayed in the air where the muzzle was - bits of its outline just outside Meta's
 *  outline) THE CRUMBS GO WITH IT: a tiny piece of ink (at most 30 pixels, or 1% of what was taken off) that is now joined to nothing, and
 *  that lies right beside what was emptied (so before the erase it was joined to the thing), was part of the thing: it is emptied too.
 *  Anything bigger, or joined to other ink, stays. -> pixels emptied */
export function eraseCrumbs(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[], /** (Dec 11 06:30) a black thing's blur: loose GREY bits up to this far from it go too */ blurReach = 0, /** (Dec 11 07:30) the thing's own colours: a loose piece mostly of them, beside it, goes with it */ ownCol?: (o: number) => boolean): number {
  if (!set.length) return 0;
  let x0 = W, y0 = H, x1 = -1, y1 = -1; for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  const M = 6 + blurReach; x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(W - 1, x1 + M); y1 = Math.min(H - 1, y1 + M);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, emptied = new Uint8Array(w * h), seen = new Uint8Array(w * h), most = Math.max(30, Math.round(0.01 * set.length));
  for (const i of set) { if (d[i + 3] !== 0) continue; const p = i >> 2, X = p % W; emptied[((p - X) / W - y0) * w + X - x0] = 1; }
  const ink = (u: number, v: number) => d[4 * ((y0 + v) * W + x0 + u) + 3] > 40;
  let n = 0;
  for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) {
    if (seen[v * w + u] || !ink(u, v)) continue;
    const piece = [v * w + u]; seen[v * w + u] = 1; let edge = false, beside = false, near = false;
    for (let k = 0; k < piece.length; k += 1) {   // (the whole piece, always: a big one cut short would come back as crumbs)
      const q = piece[k], qu = q % w, qv = (q - qu) / w;
      if ((qu === 0 && x0 > 0) || (qv === 0 && y0 > 0) || (qu === w - 1 && x1 < W - 1) || (qv === h - 1 && y1 < H - 1)) edge = true;
      for (let dv = -2; dv <= 2; dv += 1) for (let du = -2; du <= 2; du += 1) { const a = qu + du, b = qv + dv; if (a < 0 || b < 0 || a >= w || b >= h) continue; const r = b * w + a;
        if (emptied[r]) beside = true;
        if (Math.abs(du) <= 1 && Math.abs(dv) <= 1 && !seen[r] && ink(a, b)) { seen[r] = 1; piece.push(r); } }
    }
    if (blurReach && !edge && piece.length > (beside ? most : 0) && piece.length <= Math.max(30, Math.round(0.15 * set.length))) {
      // (a loose bit of the black thing's blur: mostly grey (lighter than ink), within reach of what was emptied, touching nothing else)
      let soft = 0; for (const q of piece) { const qu = q % w, o = 4 * ((y0 + (q - qu) / w) * W + x0 + qu), a = d[o + 3] / 255, lum = a * (d[o] + d[o + 1] + d[o + 2]) / 3 + (1 - a) * 255; if (lum >= 60 && Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) < 30) soft += 1; }
      if (soft >= 0.6 * piece.length) { if (beside) near = true; else for (let k = 0; k < piece.length && !near; k += 3) { const q = piece[k], qu = q % w, qv = (q - qu) / w;
        for (let dv = -blurReach; dv <= blurReach && !near; dv += 3) for (let du = -blurReach; du <= blurReach && !near; du += 3) { const a = qu + du, b = qv + dv; if (a >= 0 && b >= 0 && a < w && b < h && emptied[b * w + a] && du * du + dv * dv <= blurReach * blurReach) near = true; } } }
      if (near) beside = true; }
    // (Dec 11 07:30, his tank in Chrome, frame 1: a crescent of the cannon's own olive was left floating in the air where its sleeve ended -
    // bigger than a crumb) A LOOSE PIECE OF THE THING ITSELF: touching nothing else, right beside what was taken, mostly the thing's own
    // colours and small next to it (under a twelfth): it is a bit of the thing - it goes too. A second thing like it is as big as it, and stays.
    let own = false; if (ownCol && !edge && beside && !near && piece.length > most && piece.length <= Math.round(set.length / 12) && process.env.MF_MAP_CRUMB_OWN !== "0") {
      let k = 0; for (const q of piece) { const qu = q % w, o = 4 * ((y0 + (q - qu) / w) * W + x0 + qu); if (ownCol(o)) k += 1; } own = k >= 0.6 * piece.length; }
    if (edge || !beside || piece.length > (near ? Math.max(30, Math.round(0.15 * set.length)) : own ? Math.round(set.length / 12) : most)) continue;
    for (const q of piece) { const qu = q % w, o = 4 * ((y0 + (q - qu) / w) * W + x0 + qu); d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 0; n += 1; }
  }
  // (Dec 11 06:35, his fight 85-87: after the blur's loose bits went, their faintest edge stayed as a thin ghost circle) THE BLUR'S DUST:
  // a faint pixel (under a sixth strength, no colour in it) within reach of what was emptied and 3 pixels clear of any drawing that stays goes too
  if (blurReach) { const dist = new Uint8Array(w * h).fill(255), q0: number[] = [];
    for (let k = 0; k < w * h; k += 1) { const qu = k % w, o = 4 * ((y0 + (k - qu) / w) * W + x0 + qu); if (emptied[k] || (seen[k] && d[o + 3] === 0)) { dist[k] = 0; q0.push(k); } }
    let q = q0; for (let s = 0; s < blurReach && q.length; s += 1) { const next: number[] = []; for (const k of q) { const qu = k % w, qv = (k - qu) / w; for (let k4 = 0, du = 0, dv = 0; k4 < 4 && ((du = DX4[k4]), (dv = DY4[k4]), true); k4 += 1) { const a = qu + du, b = qv + dv; if (a < 0 || b < 0 || a >= w || b >= h) continue; const r = b * w + a; if (dist[r] !== 255) continue; dist[r] = s + 1; next.push(r); } } q = next; }
    const at = (u: number, v: number) => 4 * ((y0 + v) * W + x0 + u);
    for (let v = 0; v < h; v += 1) for (let u = 0; u < w; u += 1) { if (dist[v * w + u] === 255) continue; const o = at(u, v), al = d[o + 3]; if (al === 0 || al > 40 || Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) >= 30) continue;
      let clear = true; for (let j = -3; j <= 3 && clear; j += 1) for (let i = -3; i <= 3 && clear; i += 1) { const a = u + i, b = v + j; if (a < 0 || b < 0 || a >= w || b >= h) continue; if (d[at(a, b) + 3] > 40) clear = false; }
      if (clear) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 0; n += 1; } } }
  return n;
}

/** (Dec 11 06:20, his fight frames 94-118: the head he took off lay on the ground line - the ground was cut in two where it lay, 180
 *  pixels wide, far past the 40-pixel join) A LINE THAT GOES IN AND COMES OUT: where a line runs into what was emptied and a line of the
 *  same colour and thickness comes out on the far side, pointing back at it (both ways within 25 degrees of the straight path between
 *  them), it is one line that ran behind the thing: it is drawn through, curving smoothly from one end's way to the other's. A line with
 *  no such partner just ends - nothing is invented. Only through what was emptied, never across paper he can see.
 *  Returns the soft edge pixels (pixel, strength 0-1, colour) to lay over the fill afterwards; the solid middle is drawn at once. */
export function bridgeLines(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[], gone: Uint8Array, /** (Dec 12, a black thing rubbed out) the line starts on its own middle line, not in the middle of where it was cut - a slanted cut moved it 3 pixels from picture to picture */ onItsLine = false): { p: number; a: number; c: number[] }[] {
  const hole = new Uint8Array(W * H); let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
  for (const i of set) { const p = i >> 2; if (!gone[p] || d[i + 3] !== 0) continue; hole[p] = 1; n += 1; const X = p % W, Y = (p - X) / W; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  if (n < 20) return [];
  const M = 30, bx0 = Math.max(0, x0 - M), by0 = Math.max(0, y0 - M), bx1 = Math.min(W - 1, x1 + M), by1 = Math.min(H - 1, y1 + M);
  const solid = (p: number) => d[4 * p + 3] >= 200 && !hole[p];
  const isHole = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && hole[y * W + x] === 1;
  // 1. the mouths: solid pixels touching the hole, in joined runs
  const mark = new Map<number, number>(); const mouths: number[][] = [];
  for (let y = by0; y <= by1; y += 1) for (let x = bx0; x <= bx1; x += 1) { const p = y * W + x; if (!solid(p) || mark.has(p)) continue;
    if (!(isHole(x + 1, y) || isHole(x - 1, y) || isHole(x, y + 1) || isHole(x, y - 1))) continue;
    const run = [p]; mark.set(p, mouths.length);
    for (let k = 0; k < run.length; k += 1) { const q = run[k], qx = q % W, qy = (q - qx) / W;
      for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) { const xx = qx + i, yy = qy + j; if (xx < bx0 || yy < by0 || xx > bx1 || yy > by1) continue; const r = yy * W + xx; if (mark.has(r) || !solid(r)) continue;
        if (!(isHole(xx + 1, yy) || isHole(xx - 1, yy) || isHole(xx, yy + 1) || isHole(xx, yy - 1))) continue; mark.set(r, mouths.length); run.push(r); } }
    mouths.push(run); }
  // 2. each mouth's line: the solid pixels of its colour joined to it, up to 24 pixels back - it must be a line (long and thin), not an area
  type End = { cx: number; cy: number; dx: number; dy: number; t: number; c: number[] };
  const ends: End[] = [];
  for (const run of mouths) { if (run.length > 40) continue;
    let r0 = 0, g0 = 0, b0 = 0; for (const p of run) { r0 += d[4 * p]; g0 += d[4 * p + 1]; b0 += d[4 * p + 2]; } r0 /= run.length; g0 /= run.length; b0 /= run.length;
    const like = (p: number) => Math.abs(d[4 * p] - r0) + Math.abs(d[4 * p + 1] - g0) + Math.abs(d[4 * p + 2] - b0) <= 90;
    const step = new Map<number, number>(); const piece: number[] = []; for (const p of run) { step.set(p, 0); piece.push(p); }
    for (let k = 0; k < piece.length; k += 1) { const q = piece[k], s = step.get(q)!; if (s >= 24) continue; const qx = q % W, qy = (q - qx) / W;
      for (let k4 = 0, i = 0, j = 0; k4 < 4 && ((i = DX4[k4]), (j = DY4[k4]), true); k4 += 1) { const xx = qx + i, yy = qy + j; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const r = yy * W + xx; if (step.has(r) || !solid(r) || !like(r)) continue; step.set(r, s + 1); piece.push(r); } }
    if (piece.length < 30) continue;
    let mx = 0, my = 0; for (const p of piece) { mx += p % W; my += Math.floor(p / W); } mx /= piece.length; my /= piece.length;
    let sxx = 0, syy = 0, sxy = 0; for (const p of piece) { const u = (p % W) - mx, v = Math.floor(p / W) - my; sxx += u * u; syy += v * v; sxy += u * v; } sxx /= piece.length; syy /= piece.length; sxy /= piece.length;
    const tr = sxx + syy, det = sxx * syy - sxy * sxy, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = Math.max(0.01, tr - l1);
    if (l1 / l2 < 6.25) continue;   // (a line: at least 2.5 times as long as it is thick)
    let dx = sxy, dy = l1 - sxx; if (Math.abs(dx) + Math.abs(dy) < 1e-6) { dx = 1; dy = 0; } const L = Math.hypot(dx, dy); dx /= L; dy /= L;
    let cx = 0, cy = 0; for (const p of run) { cx += p % W; cy += Math.floor(p / W); } cx /= run.length; cy /= run.length;
    if ((cx - mx) * dx + (cy - my) * dy < 0) { dx = -dx; dy = -dy; }   // (pointing into the hole)
    if (onItsLine) { const a = (cx - mx) * dx + (cy - my) * dy; cx = mx + a * dx; cy = my + a * dy; }
    const len = Math.sqrt(12 * l1), t = Math.max(1, piece.length / Math.max(1, len));
    // (the line's own colour: its solid middle - the darkest half of the piece for a dark line)
    const cs = piece.map((p) => [d[4 * p], d[4 * p + 1], d[4 * p + 2]]).sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2])), half = cs.slice(0, Math.max(1, cs.length >> 1));
    const c = [0, 1, 2].map((k) => Math.round(half.reduce((s, v) => s + v[k], 0) / half.length));
    ends.push({ cx, cy, dx, dy, t, c }); }
  // 3. pairs, best first
  const cos = Math.cos((25 * Math.PI) / 180), pairs: { a: number; b: number; s: number }[] = [];
  for (let a = 0; a < ends.length; a += 1) for (let b = a + 1; b < ends.length; b += 1) { const A = ends[a], B = ends[b];
    const vx = B.cx - A.cx, vy = B.cy - A.cy, L = Math.hypot(vx, vy); if (L < 6 || L > 600) continue; const ux = vx / L, uy = vy / L;
    const ca = A.dx * ux + A.dy * uy, cb = -(B.dx * ux + B.dy * uy); if (ca < cos || cb < cos) continue;
    if (Math.abs(A.c[0] - B.c[0]) + Math.abs(A.c[1] - B.c[1]) + Math.abs(A.c[2] - B.c[2]) > 90) continue;
    if (Math.max(A.t, B.t) > 2.2 * Math.min(A.t, B.t)) continue;
    // (and each line, carried on straight, passes the other end: off by at most its thickness and a little for the bend)
    const offA = Math.abs((B.cx - A.cx) * A.dy - (B.cy - A.cy) * A.dx), offB = Math.abs((A.cx - B.cx) * B.dy - (A.cy - B.cy) * B.dx), room = Math.max(2, 0.5 * (A.t + B.t)) + 0.05 * L;
    if (offA > room || offB > room) continue;
    pairs.push({ a, b, s: ca + cb - (offA + offB) / room }); }
  pairs.sort((p, q) => q.s - p.s);
  const used = new Set<number>(), edge = new Map<number, number>(), colourOf = new Map<number, number[]>();
  for (const { a, b } of pairs) { if (used.has(a) || used.has(b)) continue; const A = ends[a], B = ends[b], L = Math.hypot(B.cx - A.cx, B.cy - A.cy);
    const P = [A.cx, A.cy, A.cx + (A.dx * L) / 3, A.cy + (A.dy * L) / 3, B.cx + (B.dx * L) / 3, B.cy + (B.dy * L) / 3, B.cx, B.cy];
    const N = Math.ceil(2 * L), pts: number[] = [];
    for (let s = 0; s <= N; s += 1) { const t = s / N, u = 1 - t, x = u * u * u * P[0] + 3 * u * u * t * P[2] + 3 * u * t * t * P[4] + t * t * t * P[6], y = u * u * u * P[1] + 3 * u * u * t * P[3] + 3 * u * t * t * P[5] + t * t * t * P[7]; pts.push(x, y, A.t + (B.t - A.t) * t); }
    // (only through what was emptied: never over paper or drawing he can see - the ends' own few pixels aside)
    let off = 0, all = 0; for (let k = 0; k < pts.length; k += 3) { const x = Math.round(pts[k]), y = Math.round(pts[k + 1]); if (Math.hypot(x - A.cx, y - A.cy) < 4 || Math.hypot(x - B.cx, y - B.cy) < 4) continue; all += 1; if (!isHole(x, y) && !(x >= 0 && y >= 0 && x < W && y < H && solid(y * W + x))) off += 1; }
    if (!all || off > 0.05 * all) continue;
    used.add(a); used.add(b); if (process.env.MF_DBG_HIDDEN) console.log(`[bridge] ${[A, B].map((e) => `${e.cx.toFixed(1)},${e.cy.toFixed(1)} way ${e.dx.toFixed(2)},${e.dy.toFixed(2)} t${e.t.toFixed(1)}`).join(" - ")}`);
    const c = [0, 1, 2].map((k) => Math.round((A.c[k] + B.c[k]) / 2));
    for (let k = 0; k < pts.length; k += 3) { const x = pts[k], y = pts[k + 1], r = pts[k + 2] / 2 + 1;
      for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy += 1) for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx += 1) { if (!isHole(xx, yy)) continue;
        const p = yy * W + xx, al = Math.min(1, Math.max(0, pts[k + 2] / 2 + 0.5 - Math.hypot(xx - x, yy - y))); if (al <= 0) continue; if ((edge.get(p) ?? 0) < al) { edge.set(p, al); colourOf.set(p, c); } } } }
  const soft: { p: number; a: number; c: number[] }[] = [];
  for (const [p, al] of edge) { const c = colourOf.get(p)!; if (al >= 0.99) { const i = 4 * p; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; gone[p] = 0; } else soft.push({ p, a: al, c }); }
  return soft;
}

/** THE ERASE BY THE MAP: the blue pixels are emptied; where the scenery is known and solid it is laid in. -> pixels changed */
/** (Dec 11) the card's painting of what is behind (LaMa), laid on the pixels taken that are still empty - each snapped to the nearest colour
 *  this picture shows round the thing (paper = see-through). -> pixels painted */
export function paintBehind(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[], L: { x0: number; y0: number; w: number; h: number; cw?: number; ch?: number; jw: number; jh: number; rgb: Uint8Array; gone?: Uint8Array }, inkThing = false): number {
  if (!set.length) return 0;
  // (Dec 11) WHAT HUNG ONLY ON THE THING GOES WITH IT (serve2.py floating: the barrel's tip the tracker left in the sky) - emptied too, and painted
  if (L.gone && L.cw && L.ch && process.env.MF_MAP_FLOAT !== "0") { const add: number[] = [], gx = W / L.jw, gy = H / L.jh;
    for (let Y = Math.max(0, Math.floor(L.y0 * gy)); Y < Math.min(H, Math.ceil((L.y0 + L.ch) * gy)); Y += 1) for (let X = Math.max(0, Math.floor(L.x0 * gx)); X < Math.min(W, Math.ceil((L.x0 + L.cw) * gx)); X += 1) {
      const u = Math.floor(X / gx) - L.x0, v = Math.floor(Y / gy) - L.y0; if (u < 0 || v < 0 || u >= L.cw || v >= L.ch || !L.gone[v * L.cw + u]) continue; const i = 4 * (Y * W + X); if (d[i + 3] === 0) continue; d[i + 3] = 0; add.push(i); }
    if (add.length) set = [...set, ...add]; }
  let x0 = W, y0 = H, x1 = -1, y1 = -1; const inSet = new Set<number>();
  for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; inSet.add(p); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  // the picture's own colours round the thing: 16 px round what is taken, solid pixels, in boxes of 16 levels (a motion blur's greys make
  // one colour, not many too small to count); a box needs 0.2% of them
  const R = 16, cnt = new Map<number, [number, number, number, number]>(); let tot = 0;
  for (let y = Math.max(0, y0 - R); y <= Math.min(H - 1, y1 + R); y += 1) for (let x = Math.max(0, x0 - R); x <= Math.min(W - 1, x1 + R); x += 1) { const q = y * W + x; if (inSet.has(q)) continue; const o = 4 * q; if (d[o + 3] < 200) continue;
    const k = ((d[o] >> 4) << 8) | ((d[o + 1] >> 4) << 4) | (d[o + 2] >> 4), e = cnt.get(k); if (e) { e[0] += 1; e[1] += d[o]; e[2] += d[o + 1]; e[3] += d[o + 2]; } else cnt.set(k, [1, d[o], d[o + 1], d[o + 2]]); tot += 1; }
  // (Dec 11 18:25, his bike's back wheel tumbling: round the wheel there is only paper and black lines, and the painter drew hairy grey
  // ghost strokes from the frame's tubes into the hole) INK ON PAPER HIDES NOTHING TO PAINT: when 95% of what is round the thing is paper or
  // black ink (no colour, no mid grey), the painter is not used - the map's own line joining and paper do it, crisp. MF_MAP_INKPAPER=0: as before.
  if (inkThing && process.env.MF_MAP_INKPAPER !== "0" && tot > 0) { let bw = 0; for (const [, [c, r, g, b]] of cnt) { const R_ = r / c, G_ = g / c, B_ = b / c, l = 0.299 * R_ + 0.587 * G_ + 0.114 * B_; if (Math.max(R_, G_, B_) - Math.min(R_, G_, B_) < 30 && (l < 90 || l > 215)) bw += c; } if (bw >= 0.95 * tot) return 0; }
  const pal: number[][] = [[255, 255, 255, 0]]; for (const [, [c, r, g, b]] of [...cnt].sort((a, b) => b[1][0] - a[1][0])) { if (c < Math.max(6, 0.002 * tot) || pal.length > 32) break; pal.push([r / c, g / c, b / c, 255]); }
  const fx = L.jw / W, fy = L.jh / H, zx = L.w / (L.cw ?? L.w), zy = L.h / (L.ch ?? L.h), s = (u: number, v: number, ch: number) => L.rgb[3 * (v * L.w + u) + ch];
  let n = 0; const SNAP2 = Number(process.env.MF_MAP_LAMA_SNAP ?? 24) ** 2;
  for (const i of set) { if (d[i + 3] !== 0) continue; const p = i >> 2, X = p % W, Y = (p - X) / W;
    const u = ((X + 0.5) * fx - L.x0) * zx - 0.5, v = ((Y + 0.5) * fy - L.y0) * zy - 0.5; if (u < 0 || v < 0 || u > L.w - 1 || v > L.h - 1) continue;
    const u0 = Math.floor(u), v0 = Math.floor(v), u1 = Math.min(L.w - 1, u0 + 1), v1 = Math.min(L.h - 1, v0 + 1), a = u - u0, b = v - v0, c = [0, 0, 0];
    for (let ch = 0; ch < 3; ch += 1) c[ch] = (1 - a) * (1 - b) * s(u0, v0, ch) + a * (1 - b) * s(u1, v0, ch) + (1 - a) * b * s(u0, v1, ch) + a * b * s(u1, v1, ch);
    let best = 0, bd = Infinity; for (let k = 0; k < pal.length; k += 1) { const q = pal[k], e = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (e < bd) { bd = e; best = k; } }
    // (a colour near one of the picture's own: that colour, crisp; else LaMa's own shade - a turret's shading is never flattened into a patch.
    // Paper (the nearest colour is the paper): see-through - a grey soft edge there was seen as streaks into the paper)
    let q = pal[best], near = bd <= SNAP2;
    // (Dec 11, his bulldozer seen from the front: the painter drew the hidden body in pale greys, and "nearest is paper" threw it all away -
    // white holes) SEE-THROUGH ONLY WHERE THE PAINTER PAINTED PAPER: else the nearest colour that is not paper, or the painter's own
    if (q[3] === 0 && process.env.MF_MAP_LAMA_PAPER !== "old") { if (Math.min(c[0], c[1], c[2]) >= 236) continue; let b2 = 1e9, k2 = -1; for (let k = 1; k < pal.length; k += 1) { const e0 = pal[k][0] - c[0], e1 = pal[k][1] - c[1], e2 = pal[k][2] - c[2], dd = e0 * e0 + e1 * e1 + e2 * e2; if (dd < b2) { b2 = dd; k2 = k; } } q = k2 > 0 ? pal[k2] : [c[0], c[1], c[2], 255]; near = k2 > 0 && b2 <= SNAP2; }
    if (q[3] === 0) continue;
    if (near) { d[i] = Math.round(q[0]); d[i + 1] = Math.round(q[1]); d[i + 2] = Math.round(q[2]); } else { d[i] = Math.round(c[0]); d[i + 1] = Math.round(c[1]); d[i + 2] = Math.round(c[2]); }
    d[i + 3] = 255; n += 1; }
  return n || 1;
}
/** (Dec 12, Arthur: "what if we just perfected the eraser") THE WHOLE THING: Meta often returns only the biggest piece of a thing - the
 *  bulldozer blade's flat face without its light bottom strip and side plates. Left, the eraser smears them into the hole. A LEFT-OVER PIECE
 *  is taken too when it: touches what is taken (within 8 pixels, across its own outline), is the thing's colour family (grey with grey,
 *  else the same hue), is not ink or paper, stays inside the thing's own area (its box grown by 35% - it never runs off into the bulldozer
 *  or the turret) and is at most half the thing's size. Black ink fully inside the taken pieces (the strip's tick marks) goes with them.
 *  MF_MAP_WHOLE=0: off. */
export function leftOvers(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[], main: readonly number[]): number[] {
  if (set.length < 200) return [];
  let x0 = W, y0 = H, x1 = -1, y1 = -1; for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  const G = Number(process.env.MF_MAP_WHOLE_GROW ?? 0.35), ex = Math.round(G * (x1 - x0 + 1)) + 8, ey = Math.round(G * (y1 - y0 + 1)) + 8;
  const bx0 = Math.max(0, x0 - ex), by0 = Math.max(0, y0 - ey), bw = Math.min(W - 1, x1 + ex) - bx0 + 1, bh = Math.min(H - 1, y1 + ey) - by0 + 1;
  const lab = new Int32Array(bw * bh), dist = new Uint8Array(bw * bh).fill(255), q: number[] = [];
  for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W, k = (Y - by0) * bw + X - bx0; if (lab[k] !== -1) { lab[k] = -1; dist[k] = 0; q.push(k); } }
  for (let h = 0; h < q.length; h += 1) { const k = q[h], dk = dist[k]; if (dk >= 8) continue; const x = k % bw, y = (k - x) / bw;
    for (let n = 0; n < 4; n += 1) { const xx = x + DX4[n], yy = y + DY4[n]; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue; const kk = yy * bw + xx; if (dist[kk] !== 255) continue; dist[kk] = dk + 1; q.push(kk); } }
  const mr = main[0], mg = main[1], mb = main[2], ms = Math.max(mr, mg, mb) - Math.min(mr, mg, mb);
  const hue = (r: number, g: number, b: number): number => { const M = Math.max(r, g, b), m = Math.min(r, g, b), c = M - m; if (!c) return 0; const h = M === r ? ((g - b) / c) % 6 : M === g ? (b - r) / c + 2 : (r - g) / c + 4; return (h * 60 + 360) % 360; };
  const mh = hue(mr, mg, mb), LO = Number(process.env.MF_MAP_WHOLE_DARK ?? 75);
  const member = (o: number): boolean => { if (d[o + 3] < 128) return false; const r = d[o], g = d[o + 1], b = d[o + 2], s = Math.max(r, g, b) - Math.min(r, g, b), l = (r + g + b) / 3;
    if (l < LO || isInk(r, g, b) || (l >= 235 && s < 20)) return false;
    if (ms < 30) return s < 30; if (s < 25) return false; const dh = Math.abs(hue(r, g, b) - mh); return Math.min(dh, 360 - dh) <= 25; };
  const cap = Number(process.env.MF_MAP_WHOLE_SIZE ?? 0.5) * set.length, out: number[] = [], take = new Uint8Array(bw * bh);
  for (let s0 = 0; s0 < lab.length; s0 += 1) { if (lab[s0] !== 0 || dist[s0] > 8) continue; const o0 = 4 * ((by0 + ((s0 / bw) | 0)) * W + bx0 + (s0 % bw)); if (!member(o0)) { lab[s0] = -2; continue; }
    const reg = [s0]; lab[s0] = 1; let bad = false;
    for (let h = 0; h < reg.length; h += 1) { const k = reg[h], x = k % bw, y = (k - x) / bw, o = 4 * ((by0 + y) * W + bx0 + x);
      if (x === 0 || y === 0 || x === bw - 1 || y === bh - 1) bad = true;
      if (reg.length > cap) { bad = true; break; }
      for (let n = 0; n < 4; n += 1) { const xx = x + DX4[n], yy = y + DY4[n]; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) continue; const kk = yy * bw + xx; if (lab[kk] !== 0) continue; const oo = 4 * ((by0 + yy) * W + bx0 + xx);
        if (!member(oo) || Math.abs(d[oo] - d[o]) + Math.abs(d[oo + 1] - d[o + 1]) + Math.abs(d[oo + 2] - d[o + 2]) > 60) continue; lab[kk] = 1; reg.push(kk); } }
    if (bad) { for (const k of reg) lab[k] = -3; continue; }
    for (const k of reg) { lab[k] = 2; take[k] = 1; out.push(4 * ((by0 + ((k / bw) | 0)) * W + bx0 + (k % bw))); } }
  if (!out.length) return out;
  // (black ink with only taken pixels round it: the tick marks on the strip, the line between two taken pieces)
  const seenInk = new Uint8Array(bw * bh);
  for (let s0 = 0; s0 < lab.length; s0 += 1) { if (seenInk[s0] || lab[s0] === -1 || take[s0] || dist[s0] > 8) continue; const o0 = 4 * ((by0 + ((s0 / bw) | 0)) * W + bx0 + (s0 % bw)); if (d[o0 + 3] < 128 || !isInk(d[o0], d[o0 + 1], d[o0 + 2])) continue;
    const comp = [s0]; seenInk[s0] = 1; let inside = true, touchTaken = false;
    for (let h = 0; h < comp.length && comp.length < 4000; h += 1) { const k = comp[h], x = k % bw, y = (k - x) / bw;
      for (let n = 0; n < 8; n += 1) { const xx = x + DX8[n], yy = y + DY8[n]; if (xx < 0 || yy < 0 || xx >= bw || yy >= bh) { inside = false; continue; } const kk = yy * bw + xx; if (seenInk[kk]) continue; const oo = 4 * ((by0 + yy) * W + bx0 + xx);
        if (lab[kk] === -1 || take[kk]) { if (take[kk]) touchTaken = true; continue; }
        if (d[oo + 3] >= 128 && isInk(d[oo], d[oo + 1], d[oo + 2])) { seenInk[kk] = 1; comp.push(kk); continue; }
        inside = false; } }
    if (inside && touchTaken && comp.length < 4000) for (const k of comp) out.push(4 * ((by0 + ((k / bw) | 0)) * W + bx0 + (k % bw))); }
  return out;
}

export function mapErase(pic: Raw, thing: HalfMask, job: MapJob, scenery: Behind | null): number {
  const TM: number[] = [performance.now()];
  let rim: Rim | null = null; if (job.hidden?.disc) { const o = ownShape(thing, job.hidden.disc); thing = o.m; if (o.disc) rim = rimOf(pic.data, pic.width, pic.height, o.disc); }   // (Dec 12 14:25, hiddenLines.ts) an arm that sticks to the outline is not the thing
  let { at: set, share } = changeMap(pic, thing, job, scenery); TM.push(performance.now()); const d = pic.data, W = pic.width;
  if (rim) { const may = ofThing(d, W, pic.height, rim), keep = set.map((i) => { const p = i >> 2, X = p % W; return may(X, (p - X) / W); }); set = set.filter((_, k) => keep[k]); set = alongColour(d, W, pic.height, set, rim); share = set.map(() => 1); }   // (Dec 12 14:30, hiddenLines.ts) what touches it is never bitten
  // (Dec 10 22:05, the bulldozer turning: what its spots showed on other pictures was the bulldozer itself in another pose - laid in, it made
  // a patchwork) THE SCENERY MUST FIT THIS PICTURE: just round what is taken, this picture and the scenery must show the same (80% of the
  // spots where the scenery is known, within 24). A still background fits; something moving behind never does - then nothing is borrowed.
  if (scenery && process.env.MF_MAP_FIT !== "0" && !sceneryFits(d, W, pic.height, set, scenery)) { scenery = null; ({ at: set, share } = changeMap(pic, thing, job, null)); }
  if (process.env.MF_MAP_WHOLE === "1" && !isInk(job.own[4096], job.own[4097], job.own[4098])) { const extra = leftOvers(d, W, pic.height, set, [job.own[4096], job.own[4097], job.own[4098]]); if (extra.length) { set = set.concat(extra); share = share.concat(extra.map(() => 1)); } }   // (Dec 12) the whole thing: its left-over pieces go too
  // (Dec 10 13:31, his legs seen in pieces between the leaves) HIS LINE GOES ON: an emptied pixel lies on his line when, along one
  // direction, a straight piece of his ink (black that is not the thing, never changed) is met on BOTH sides within 40 pixels in all, and each piece
  // runs on at least 6 pixels the same way and is thin across it (a line, not one crossed side-on, not a corner). Longer hidden stretches stay a gap - nothing is invented.
  const H = pic.height, ownInk = listHasInk(job.own), join = !ownInk && process.env.MF_MAP_JOIN !== "0", gone = new Uint8Array(W * H); for (const i of set) gone[i >> 2] = 1;
  // (Dec 10 14:12) a pixel mostly of his ink is his ink only where it touches his REAL line (black that is not the change) within 2 pixels -
  // alone, between the leaves, it would stay a black scrap: then it is filled like the rest
  const realLineNear = (i: number): boolean => { const p = i >> 2, X = p % W, Y = (p - X) / W; for (let j = -2; j <= 2; j += 1) for (let k = -2; k <= 2; k += 1) { const x = X + k, y = Y + j; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x, o = 4 * q; if (!gone[q] && d[o + 3] >= 200 && d[o] + d[o + 1] + d[o + 2] < 150 && Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) < 30) return true; } return false; };
  // (his ink - black that is not the thing; the thing has no black - kept in cells of 16, to skip at once where none is near)
  // (near-black only: a dark leaf shade is not his line) - read once into a map round the thing; a pixel joined becomes his line too
  const ix0 = Math.max(0, 2 * thing.x0 - 100), iy0 = Math.max(0, 2 * thing.y0 - 100), iw = Math.min(W, 2 * (thing.x0 + thing.w) + 100) - ix0, ih = Math.min(H, 2 * (thing.y0 + thing.h) + 100) - iy0, ink = new Uint8Array(join ? Math.max(0, iw * ih) : 0);
  const CW = Math.ceil(W / 8), cell = new Uint8Array(CW * Math.ceil(H / 8));
  if (join) for (let y = 0; y < ih; y += 1) for (let x = 0; x < iw; x += 1) { const q = (iy0 + y) * W + ix0 + x, i = 4 * q, r = d[i], g = d[i + 1], b = d[i + 2]; if (!gone[q] && d[i + 3] >= 200 && r + g + b < 150 && Math.max(r, g, b) - Math.min(r, g, b) < 30) { ink[y * iw + x] = 1; cell[((iy0 + y) >> 3) * CW + ((ix0 + x) >> 3)] = 1; } }
  const inkAt = (x: number, y: number): boolean => { const u = x - ix0, v = y - iy0; return u >= 0 && v >= 0 && u < iw && v < ih && ink[v * iw + u] === 1; };
  const becomesInk = (X: number, Y: number) => { const u = X - ix0, v = Y - iy0; if (u >= 0 && v >= 0 && u < iw && v < ih) ink[v * iw + u] = 1; };
  // (a gap pixel is never more than 20 pixels from his line - the two sides make 40 at most: only there is it looked for)
  const inkNear = (X: number, Y: number): boolean => { const cx = X >> 3, cy = Y >> 3; for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) { const u = cx + i, v = cy + j; if (u >= 0 && v >= 0 && u < CW && cell[v * CW + u]) return true; } return false; };
  // (Dec 10 14:14) the gap is up to 40 pixels (80 was tried: his hidden leg has no line to join, 3x slower) - and the line only goes through what was taken off:
  // every pixel between the two pieces is the thing taken off (or his ink) - never across paper or scenery he can see
  const G = Number(process.env.MF_MAP_JOIN_GAP ?? 40);
  const joins = (X: number, Y: number): number => { if (!inkNear(X, Y)) return -1;
    for (let k = 0; k < 16; k += 1) { const o = 2 * SN * k, sx = (t: number) => X + STEP[o + 2 * (t + SR)], sy = (t: number) => Y + STEP[o + 2 * (t + SR) + 1], at2 = (t: number) => inkAt(sx(t), sy(t)); let a = 0, b = 0;
      // (his lines are about 7 pixels thick: looked for every 4 pixels, then the first one found exactly)
      for (let t = 4; t <= G && !a; t += 4) if (at2(t)) { a = t; while (a > 1 && at2(a - 1)) a -= 1; }
      if (a > G - 2) a = 0;
      if (!a) continue;
      for (let t = 4; t <= G - a + 3 && !b; t += 4) if (at2(-t)) { b = t; while (b > 1 && at2(-(b - 1))) b -= 1; }
      if (b > G - a) b = 0;
      if (!b) continue; let run = true;
      for (let t = 0; t < 6 && run; t += 2) run = at2(a + t) && at2(-(b + t));
      // (and each piece is THIN across that way: no ink 9 pixels to either side - a line going this way, not a corner or a side)
      for (const e of [a + 3, -(b + 3)]) { if (!run) break; const mx = sx(e), my = sy(e), px = SIDE[2 * k], py = SIDE[2 * k + 1]; run = !inkAt(mx - px, my - py) && !inkAt(mx + px, my + py); }
      for (let t = -b + 1; t < a && run; t += 1) { const x = sx(t), y = sy(t); if (x < 0 || y < 0 || x >= W || y >= H) { run = false; break; } run = gone[y * W + x] === 1 || inkAt(x, y); }
      if (run) return 4 * (sy(a) * W + sx(a)); }
    return -1; };
  for (let k = 0; k < set.length; k += 1) {
    const i = set[k], t = share[k];
    if (t < 1 && t <= 0.5 && realLineNear(i)) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 255; gone[i >> 2] = 0; if (join) { const p0 = i >> 2, X0 = p0 % W; becomesInk(X0, (p0 - X0) / W); } continue; }   // (mostly his ink: his ink, crisp)
    const p = i >> 2, X = p % W, Y = (p - X) / W; let laid = false;
    if (scenery) { const x = X - scenery.x0, y = Y - scenery.y0; if (x >= 0 && y >= 0 && x < scenery.w && y < scenery.h && scenery.ok[y * scenery.w + x]) { const q = 4 * (y * scenery.w + x); d[i] = scenery.data[q]; d[i + 1] = scenery.data[q + 1]; d[i + 2] = scenery.data[q + 2]; d[i + 3] = scenery.data[q + 3]; laid = true; } }
    if (!laid && join) { const c = joins(X, Y); if (c >= 0) { d[i] = d[c]; d[i + 1] = d[c + 1]; d[i + 2] = d[c + 2]; d[i + 3] = 255; gone[i >> 2] = 0; becomesInk(X, Y); laid = true; } }
    if (!laid && scenery) { const q = surrounded(scenery, X, Y); if (q >= 0) { d[i] = scenery.data[4 * q]; d[i + 1] = scenery.data[4 * q + 1]; d[i + 2] = scenery.data[4 * q + 2]; d[i + 3] = scenery.data[4 * q + 3]; laid = true; } }
    if (!laid) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; }
  }
  TM.push(performance.now());
  // (a second look: pieces joined on the first now carry the line on)
  if (join) for (let k = 0; k < set.length; k += 1) { const i = set[k]; if (!gone[i >> 2] || d[i + 3] !== 0) continue; const p = i >> 2, X = p % W, Y = (p - X) / W, c = joins(X, Y); if (c >= 0) { d[i] = d[c]; d[i + 1] = d[c + 1]; d[i + 2] = d[c + 2]; d[i + 3] = 255; gone[p] = 0; becomesInk(X, Y); } }
  // (Dec 11, Arthur: "erase the gun barrel with NO white hole") WHAT IS BEHIND, PAINTED: when the card painted what lies behind the thing on
  // this picture (LaMa, serve2.py behind_here), every pixel taken that is still empty gets it - snapped to the colours this picture itself
  // has round the thing (paper, his lines, the turret's own colour), so its edges stay crisp and flat like his drawing. Then nothing is guessed.
  TM.push(performance.now());
  const inkThing = (() => { const r = job.own[4096], g = job.own[4097], b = job.own[4098]; return r + g + b < 150 && Math.max(r, g, b) - Math.min(r, g, b) < 30; })();   // (the thing itself is black ink: a wheel, a head - not a grey blade)
  const painted = job.lama && !job.hidden && process.env.MF_MAP_LAMA !== "0" ? paintBehind(d, W, H, set, job.lama, inkThing) : 0;
  TM.push(performance.now());
  const empty = rim ? new Uint8Array(W * pic.height) : null; if (empty) for (const i of set) if (gone[i >> 2] && d[i + 3] === 0) empty[i >> 2] = 1;
  const soft = !painted && process.env.MF_MAP_BRIDGE !== "0" ? bridgeLines(d, W, H, set, gone, !!job.hidden) : []; if (job.hidden) try { if (rim && empty) soft.push(...evenCut(d, W, pic.height, gone, rim, empty)); soft.push(...drawHidden(d, W, H, set, gone, job.hidden.joint, [], job.hidden, rim)); } catch (e) { console.error("[multi-frame] the hidden lines could not be drawn on a picture:", e); } TM.push(performance.now());
  // (Dec 11 06:25, his fight frames 84-90: the head flew and blurred - grey blocks were spread into the hole from the blurred body and the
  // head's leftover rim) A BLACK THING ON THE PAPER: when most ways out from what was taken (8 ways, 40 pixels past it) reach the paper,
  // the thing lay on the paper: grey beside the hole is blur of the drawing (black mixed with paper), never a colour to spread.
  // On a grey road or a rock most ways meet the road, not the paper - there it is spread as before.
  let greyIsPaper = false;
  const mr = job.own[4096], mg = job.own[4097], mb = job.own[4098], mainInk = mr + mg + mb < 150 && Math.max(mr, mg, mb) - Math.min(mr, mg, mb) < 30;   // (its MAIN colour is black: a black head - not a tank barrel with a black outline)
  if (ownInk && mainInk && process.env.MF_MAP_GREY_PAPER !== "0") { let P = 0, N = 0;
    for (let h = 0; h < set.length; h += 5) { const p = set[h] >> 2, X = p % W, Y = (p - X) / W;
      for (let k8 = 0, dx = 0, dy = 0; k8 < 8 && ((dx = DX8[k8]), (dy = DY8[k8]), true); k8 += 1) { const x1 = X + dx, y1 = Y + dy; if (x1 < 0 || y1 < 0 || x1 >= W || y1 >= H || gone[y1 * W + x1]) continue;
        let t = 1, hit = 0; for (; t <= 40; t += 1) { const x = X + dx * t, y = Y + dy * t; if (x < 0 || y < 0 || x >= W || y >= H) break; const q = y * W + x; if (gone[q]) continue; const i = 4 * q, a = d[i + 3] / 255, lum = a * (d[i] + d[i + 1] + d[i + 2]) / 3 + (1 - a) * 255; if (lum >= 235) { hit = 1; break; } }
        if (hit) P += 1; else N += 1; } }
    greyIsPaper = P >= 0.6 * (P + N) && P > 0; }
  TM.push(performance.now());
  if (!painted && !rim && process.env.MF_MAP_FILL !== "0") fillHidden(d, W, H, set, gone, ((ts) => (o: number) => !job.own[box(d[o], d[o + 1], d[o + 2])] && ts(d[o], d[o + 1], d[o + 2]) > 0)(thingShareOf(job.own)), greyIsPaper, mainInk ? 0 : Number(process.env.MF_MAP_CLOSE ?? 15));
  TM.push(performance.now());
  if (process.env.MF_MAP_CRUMBS !== "0") eraseCrumbs(d, W, H, set, greyIsPaper ? 30 : 0, ((ts) => (o: number) => d[o + 3] >= 128 && (!!job.own[box(d[o], d[o + 1], d[o + 2])] || ts(d[o], d[o + 1], d[o + 2]) > 0))(thingShareOf(job.own)));   // (a MIX of its colour - its soft rim - is paper; a solid pixel of its very colour is another thing like it: the second carrot behind the first goes on)
  TM.push(performance.now()); if ((process.env.MF_DBG_TIME && TM[TM.length - 1] - TM[0] > Number(process.env.MF_DBG_TIME_MS ?? 1500))) console.error(`[map-time] set ${set.length} painted ${painted} steps ${TM.slice(1).map((t, k) => Math.round(t - TM[k])).join(' ')}`);
  for (const { p, a, c } of soft) { const i = 4 * p, b = d[i + 3] / 255, o = a + b * (1 - a); if (o <= 0) continue; for (let k = 0; k < 3; k += 1) d[i + k] = Math.round((c[k] * a + d[i + k] * b * (1 - a)) / o); d[i + 3] = Math.round(255 * o); }   // (the bridged line's soft edge, over what was filled)
  return set.length;
}

/** (Dec 11) the pixels of black blobs much thicker than the thin black thing at `set` (its head or body): the black round it opened by a disc
 *  of 3.2x the thing's own half-thickness (+3): a hand's thick end is not fat, a head is. -> pixel indices */
export function fatInk(d: Uint8Array | Uint8ClampedArray, W: number, H: number, set: readonly number[]): Set<number> {
  const out = new Set<number>(); if (!set.length) return out;
  const ink = (o: number) => d[o + 3] >= 160 && d[o] + d[o + 1] + d[o + 2] < 240;
  let x0 = W, y0 = H, x1 = -1, y1 = -1; for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  const M = 60; x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(W - 1, x1 + M); y1 = Math.min(H - 1, y1 + M); const bw = x1 - x0 + 1, bh = y1 - y0 + 1, BIG = 1e6;
  // chamfer distance (3-4) of every black pixel to the nearest pixel that is not black
  const dist = (on: (q: number) => boolean): Float32Array => { const D = new Float32Array(bw * bh);
    for (let q = 0; q < bw * bh; q += 1) D[q] = on(q) ? BIG : 0;
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (!D[q]) continue; let v = D[q];
      if (x > 0) v = Math.min(v, D[q - 1] + 3); if (y > 0) { v = Math.min(v, D[q - bw] + 3); if (x > 0) v = Math.min(v, D[q - bw - 1] + 4); if (x < bw - 1) v = Math.min(v, D[q - bw + 1] + 4); } D[q] = v; }
    for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; if (!D[q]) continue; let v = D[q];
      if (x < bw - 1) v = Math.min(v, D[q + 1] + 3); if (y < bh - 1) { v = Math.min(v, D[q + bw] + 3); if (x < bw - 1) v = Math.min(v, D[q + bw + 1] + 4); if (x > 0) v = Math.min(v, D[q + bw - 1] + 4); } D[q] = v; }
    for (let q = 0; q < bw * bh; q += 1) D[q] = D[q] >= BIG ? 999 : D[q] / 3; return D; };
  // (Dec 11 15:18, Arthur: "the punching gloves look kind of weird when they hit the bag") ONLY FOR A THIN THING: his glove is black too, and
  // where it pressed on the black bag (or passed in front of his head) the bag counted as "a fat blob" - the glove's pixels there stayed black,
  // a straight cut through it. How thick the thing is, is read from ITS OWN outline (not the black it touches): a line is a few pixels
  // thick, a glove ten times that. MF_FAT_THIN=0: as before.
  if (process.env.MF_FAT_THIN !== "0") { const inSet = new Uint8Array(bw * bh); for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; inSet[(Y - y0) * bw + X - x0] = 1; }
    const T = dist((q) => inSet[q] === 1), ts: number[] = []; for (let q = 0; q < bw * bh; q += 1) if (inSet[q] && T[q] < 999) ts.push(T[q]);
    if (ts.length >= 20) { ts.sort((a, b) => a - b); if (ts[Math.floor(0.6 * ts.length)] > 6) return out; } }
  const D = dist((q) => { const x = x0 + (q % bw), y = y0 + Math.floor(q / bw); return ink(4 * (y * W + x)); });
  const ds: number[] = []; for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; const v = D[(Y - y0) * bw + X - x0]; if (v > 0) ds.push(v); }
  if (ds.length < 20) return out; ds.sort((a, b) => a - b); const half = ds[Math.floor(0.6 * ds.length)], r = 3.2 * half + 3;
  const core = new Uint8Array(bw * bh); let any = false; for (let q = 0; q < bw * bh; q += 1) if (D[q] >= r && D[q] < 999) { core[q] = 1; any = true; }
  if (!any) return out;
  const E = dist((q) => !core[q]);   // (distance of every pixel to the fat core)
  for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W, q = (Y - y0) * bw + X - x0; if (E[q] <= r + 1 && D[q] > 0) out.add(p); }
  return out;
}

/** THE MAP FOR A RECOLOUR: the same blue pixels get his colour - each keeps its own shade against the thing's main colour, its strength,
 *  and its soft edge (a mix with the paper or with his ink stays that mix, with his colour in it). -> pixels changed */
export function mapRecolour(pic: Raw, thing: HalfMask, job: MapJob, to: readonly number[]): number {
  const { at: set } = changeMap(pic, thing, job), d = pic.data, own = job.own, L = listOf(own); let n = 0;
  const m0 = own[4096] || L[0] || 0, m1 = own[4097] || L[1] || 0, m2 = own[4098] || L[2] || 0, cl = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  // (Dec 11, his fighters: the red arm bled red blocks into the black HEAD where it joins it) A THIN BLACK THING STAYS OFF A FAT ONE: when the
  // thing is a black line, the black blobs far thicker than it (a head, a body) are found round it - what is left of the black after
  // shaving off more than the line's own half-thickness, grown back - and their pixels never take his colour.
  const fat = m0 + m1 + m2 < 150 && Math.max(m0, m1, m2) - Math.min(m0, m1, m2) < 30 && process.env.MF_MAP_FATINK !== "0" ? fatInk(d, pic.width, pic.height, set) : null;
  for (const i of set) { if (fat && fat.has(i >> 2)) continue; const r = d[i], g = d[i + 1], b = d[i + 2]; let o0: number, o1: number, o2: number;
    if (own[box(r, g, b)] || nearOwn(own, r, g, b) || d[i + 3] < 64) { o0 = to[0] + r - m0; o1 = to[1] + g - m1; o2 = to[2] + b - m2; }
    else { // (a mix: the thing's colour c with white paper (t) or with black ink (t) - his colour takes c's place in the same mix)
      let best = 1e9; o0 = to[0]; o1 = to[1]; o2 = to[2];
      for (let k = 0; k < L.length; k += 3) { const c0 = L[k], c1 = L[k + 1], c2 = L[k + 2], n0 = to[0] + c0 - m0, n1 = to[1] + c1 - m1, n2 = to[2] + c2 - m2;
        { const d0 = 255 - r, d1 = 255 - g, d2 = 255 - b, e0 = 255 - c0, e1 = 255 - c1, e2 = 255 - c2, ee = e0 * e0 + e1 * e1 + e2 * e2; if (ee > 900) { const t = Math.min(1, Math.max(0, (d0 * e0 + d1 * e1 + d2 * e2) / ee)), res = Math.hypot(d0 - t * e0, d1 - t * e1, d2 - t * e2); if (res < best) { best = res; o0 = t * n0 + (1 - t) * 255; o1 = t * n1 + (1 - t) * 255; o2 = t * n2 + (1 - t) * 255; } } }
        { const cc = c0 * c0 + c1 * c1 + c2 * c2; if (cc > 900) { const t = Math.min(1, Math.max(0, (r * c0 + g * c1 + b * c2) / cc)), res = Math.hypot(r - t * c0, g - t * c1, b - t * c2); if (res < best) { best = res; o0 = t * n0; o1 = t * n1; o2 = t * n2; } } } } }
    const a0 = cl(o0), a1 = cl(o1), a2 = cl(o2); if (a0 === r && a1 === g && a2 === b) continue; d[i] = a0; d[i + 1] = a1; d[i + 2] = a2; n += 1; }
  // (Dec 11 18:35, the spinning star: its see-through motion streaks stayed orange beside a blue star - they lie further out than the
  // thing's rim) ITS MOTION BLUR IS IT: from what was just changed, see-through pixels (under 80% strength) in the thing's own colour family
  // that hang on to it are followed up to 80 pixels out and change the same way. Solid things of a like colour (a brown trunk) never do.
  if (process.env.MF_MAP_TRAIL !== "0" && !(m0 + m1 + m2 < 150)) { const W = pic.width, H = pic.height, inS = new Set<number>(); for (const i of set) inS.add(i >> 2);
    // (and: a gap of up to 4 see-through-empty pixels between the streaks is hopped; a SOLID pixel of its colour family is its streak's core
    // unless it is much darker than the thing - a brown trunk beside an orange star is another thing)
    const ml = 0.299 * m0 + 0.587 * m1 + 0.114 * m2, solidOk = process.env.MF_MAP_TRAIL_SOLID !== "0";
    const gap = new Map<number, number>(); for (const p of inS) gap.set(p, 0); let front = [...inS];
    for (let step = 0; step < 80 && front.length; step += 1) { const next: number[] = [];
      for (const p of front) { const X = p % W, Y = (p - X) / W, g0 = gap.get(p) ?? 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const q = y * W + x; if (gap.has(q)) continue;
          const i = 4 * q, a = d[i + 3];
          if (a < 8) { if (g0 < 4) { gap.set(q, g0 + 1); next.push(q); } continue; }
          const r = d[i], g = d[i + 1], b = d[i + 2]; if (!sameHue(own, r, g, b) && !own[box(r, g, b)] && !nearOwn(own, r, g, b)) { gap.set(q, 99); continue; }
          if (a >= 204 && !(solidOk && 0.299 * r + 0.587 * g + 0.114 * b >= 0.8 * ml && !own[box(r, g, b)])) { gap.set(q, 99); continue; }
          gap.set(q, 0); d[i] = cl(to[0] + r - m0); d[i + 1] = cl(to[1] + g - m1); d[i + 2] = cl(to[2] + b - m2); n += 1; next.push(q); } }
      front = next; } }
  // (Dec 10 22:10, Arthur: "It's a circle. Everything in there needs to be filled up") COLOURED INSIDE ITS LINES: when his stroke covered
  // the see-through inside of the thing on his picture (the open book's pages are paper showing through its outline), that inside takes
  // his colour on every picture; a soft pixel at its edge is laid over his colour
  // (Dec 11 14:45, Arthur's hollow head: he filled a black ring black - the colour it already is. The only change he can mean is its inside.)
  const sameAsIt = Math.abs(m0 - to[0]) + Math.abs(m1 - to[1]) + Math.abs(m2 - to[2]) < 60 && process.env.MF_RING_HOLE !== "0";
  if ((job.inside || sameAsIt) && process.env.MF_MAP_INSIDE !== "0") { const W = pic.width, inside = enclosedClear(pic, thing, job.body), on = new Set(inside);
    for (const p of inside) { const i = 4 * p; d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; d[i + 3] = 255; n += 1; }
    // (Dec 11 14:50: a white hairline stayed between the fill and the ring - the ring's soft inner edge lies just off Meta's outline. The soft
    // rim is followed 3 pixels out from the inside, through see-through pixels only: his solid line itself never changes.)
    const soft = new Set<number>(); let front = inside;
    for (let step = 0; step < 3 && front.length; step += 1) { const next: number[] = [];
      for (const p of front) for (const s of [p - 1, p + 1, p - W, p + W]) { if (on.has(s) || soft.has(s)) continue; const X = s % W, Y = (s - X) / W; if (!at(thing, X >> 1, Y >> 1) && !(sameAsIt || job.inside)) continue; const a = d[4 * s + 3]; if (a >= 8 && a < 250) { soft.add(s); next.push(s); continue; }
        // (filled with its own colour: the ring's own soft inner edge, baked in as grey between his ink and the paper, is now between his ink
        // and the fill - it takes the fill's colour, else a grey hairline rings the fill)
        if (sameAsIt && a >= 250 && step < 2) { const i = 4 * s, r = d[i], g = d[i + 1], b = d[i + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) < 40 && r + g + b > to[0] + to[1] + to[2] + 24 && r + g + b < 690) { d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; n += 1; on.add(s); next.push(s); } } }
      front = next; }
    for (const s of soft) { const i = 4 * s, a = sameAsIt ? 0 : d[i + 3] / 255; d[i] = cl(a * d[i] + (1 - a) * to[0]); d[i + 1] = cl(a * d[i + 1] + (1 - a) * to[1]); d[i + 2] = cl(a * d[i + 2] + (1 - a) * to[2]); d[i + 3] = 255; n += 1; } }
  return n;
}

/** the see-through pixels under Meta's outline that are ENCLOSED by the thing: each patch of see-through paper is followed (through the
 *  paper, up to 40 pixels past the outline) and taken when 70% or more of it lies under Meta's outline - the open book's pages; the paper
 *  round the thing reaches far out and is left. (Meta's edge may cut a few pixels inside his line: that does not break it.) Not his body. */
export function enclosedClear(pic: Raw, thing: HalfMask, body: HalfMask | null): number[] {
  const W = pic.width, H = pic.height, d = pic.data, P = 40, x0 = Math.max(0, 2 * thing.x0 - P), y0 = Math.max(0, 2 * thing.y0 - P), x1 = Math.min(W, 2 * (thing.x0 + thing.w) + P), y1 = Math.min(H, 2 * (thing.y0 + thing.h) + P), w = x1 - x0, h = y1 - y0;
  if (w <= 0 || h <= 0) return [];
  const clear = (x: number, y: number) => d[4 * ((y0 + y) * W + x0 + x) + 3] < 64 && !at(body, (x0 + x) >> 1, (y0 + y) >> 1);
  const under = (x: number, y: number) => at(thing, (x0 + x) >> 1, (y0 + y) >> 1);
  const seen = new Uint8Array(w * h), got: number[] = [];
  // (Dec 11 14:45, Arthur's hollow head filled black: Meta's outline of a hollow head is the RING only - the paper inside it is never "under"
  // the outline, so the inside was never found and the fill was his frame's disc MOVED onto the others: it slid off the ring. A patch of
  // paper that is WALLED IN BY THE THING ITSELF (4 in 5 of the pixels round it are the thing, within 3 pixels) is its inside too - the hole
  // of the ring, on every picture, exactly. A gap between an arm and the body is walled by other lines, and stays.)
  const nearThing = (x: number, y: number) => { for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) if (under(x + i, y + j)) return true; return false; };
  const holes = process.env.MF_RING_HOLE !== "0";
  for (let s = 0; s < w * h; s += 1) { const sx = s % w, sy = (s - sx) / w; if (seen[s] || !clear(sx, sy) || (!under(sx, sy) && !(holes && nearThing(sx, sy)))) continue;
    const comp: number[] = [s]; seen[s] = 1; let inM = 0, edge = false, wall = 0, wallThing = 0;
    for (let q = 0; q < comp.length; q += 1) { const k = comp[q], x = k % w, y = (k - x) / w; if (under(x, y)) inM += 1;
      for (let k4 = 0, dx = 0, dy = 0; k4 < 4 && ((dx = DX4[k4]), (dy = DY4[k4]), true); k4 += 1) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) { edge = true; continue; } const kk = yy * w + xx; if (seen[kk]) continue; if (!clear(xx, yy)) { wall += 1; if (nearThing(xx, yy)) wallThing += 1; continue; } seen[kk] = 1; comp.push(kk); } }
    if (edge) continue;
    const ring = holes && comp.length >= 30 && wall > 0 && wallThing >= 0.8 * wall;
    if (!ring && inM < 0.7 * comp.length) continue;
    for (const k of comp) { const x = k % w, y = (k - x) / w; if (ring || under(x, y)) got.push((y0 + y) * W + x0 + x); } }
  return got;
}
/** (on his picture) did his stroke cover the thing's see-through inside? - then he means it coloured too (half of it or more, 50 pixels at least) */
export function strokeFillsInside(pic: Raw, thing: HalfMask, body: HalfMask | null, stroke: { x: number; y: number; w: number; h: number; bits: string } | null | undefined): boolean {
  if (!stroke?.bits) return false; const inside = enclosedClear(pic, thing, body); if (inside.length < 50) return false;
  const b = Buffer.from(stroke.bits, "base64"), W = pic.width; let hit = 0;
  for (const p of inside) { const X = p % W, Y = (p - X) / W, x = X - stroke.x, y = Y - stroke.y; if (x < 0 || y < 0 || x >= stroke.w || y >= stroke.h) continue; const k = y * stroke.w + x; if (b[k >> 3] & (128 >> (k & 7))) hit += 1; }
  return hit >= 0.5 * inside.length;
}

/** (Dec 10 13:55) the thing IS part of him (his arm recoloured, his leg taken off): at least half of it lies in his figure on his picture.
 *  Then his body is not kept out of the change - it is what he asked to change. */
export function partOfHim(thing: HalfMask, figure: HalfMask | null): boolean {
  if (!figure) return false; let n = 0, inn = 0;
  for (let v = 0; v < thing.h; v += 1) for (let u = 0; u < thing.w; u += 1) { if (!thing.m[v * thing.w + u]) continue; n += 1; if (at(figure, thing.x0 + u, thing.y0 + v)) inn += 1; }
  return n > 0 && inn >= 0.5 * n;
}

/** (Dec 10 19:05) figureSeed's candidates BEFORE the thing is known: every piece of dark ink figureSeed could pick (the same scan and limits),
 *  biggest first, in figureSeed's own order. The card picks the first one not mostly the thing - figureSeed's pick - and follows it beside
 *  the tracking; the Mac checks that pick against figureSeed itself before using it. */
export function figureCands(pic: Raw, most = 6): HalfMask[] {
  const W = pic.width, H = pic.height, hw = W >> 1, hh = H >> 1, d = pic.data, ink = new Uint8Array(hw * hh);
  for (let v = 0; v < hh; v += 1) for (let u = 0; u < hw; u += 1) { let on = 0; for (let b = 0; b < 2 && !on; b += 1) for (let a = 0; a < 2 && !on; a += 1) { const i = 4 * ((2 * v + b) * W + 2 * u + a); if (d[i + 3] >= 128 && isInk(d[i], d[i + 1], d[i + 2])) on = 1; } ink[v * hw + u] = on; }
  const lab = new Int32Array(hw * hh), all: { n: number; px: number[]; x0: number; y0: number; x1: number; y1: number; at: number }[] = []; let id = 0;
  for (let s = 0; s < hw * hh; s += 1) { if (!ink[s] || lab[s]) continue; id += 1; lab[s] = id; const st = [s], px: number[] = []; let x0 = hw, y0 = hh, x1 = -1, y1 = -1;
    while (st.length) { const q = st.pop()!, u = q % hw, v = (q - u) / hw; px.push(q); if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v;
      for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const uu = u + a, vv = v + b; if (uu < 0 || vv < 0 || uu >= hw || vv >= hh) continue; const k = vv * hw + uu; if (ink[k] && !lab[k]) { lab[k] = id; st.push(k); } } }
    if (px.length < 200 || x1 - x0 > 0.5 * hw) continue; all.push({ n: px.length, px, x0, y0, x1, y1, at: all.length }); }
  all.sort((p, q) => q.n - p.n || p.at - q.at);
  return all.slice(0, most).map((c) => { const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1, m = new Uint8Array(w * h); for (const q of c.px) { const u = q % hw, v = (q - u) / hw; m[(v - c.y0) * w + u - c.x0] = 1; } return { x0: c.x0, y0: c.y0, w, h, m, count: c.n } as HalfMask; });
}
export const sameMask = (a: HalfMask | null | undefined, b: HalfMask | null | undefined): boolean => { if (!a || !b) return false; if (a.x0 !== b.x0 || a.y0 !== b.y0 || a.w !== b.w || a.h !== b.h || a.count !== b.count) return false; for (let i = 0; i < a.m.length; i += 1) if ((a.m[i] ? 1 : 0) !== (b.m[i] ? 1 : 0)) return false; return true; };

/** HIS BODY ON HIS PICTURE, for Meta to follow: the biggest piece of dark ink (8-connected, half pixels) that is not a long line across
 *  the picture (the ground) and is not mostly the thing itself (a black thing). null = no figure. */
export function figureSeed(pic: Raw, thing: HalfMask | null): HalfMask | null {
  const W = pic.width, H = pic.height, hw = W >> 1, hh = H >> 1, d = pic.data, ink = new Uint8Array(hw * hh);
  for (let v = 0; v < hh; v += 1) for (let u = 0; u < hw; u += 1) { let on = 0; for (let b = 0; b < 2 && !on; b += 1) for (let a = 0; a < 2 && !on; a += 1) { const i = 4 * ((2 * v + b) * W + 2 * u + a); if (d[i + 3] >= 128 && isInk(d[i], d[i + 1], d[i + 2])) on = 1; } ink[v * hw + u] = on; }
  const lab = new Int32Array(hw * hh); let best: { n: number; px: number[]; x0: number; y0: number; x1: number; y1: number } | null = null, id = 0;
  for (let s = 0; s < hw * hh; s += 1) { if (!ink[s] || lab[s]) continue; id += 1; lab[s] = id; const st = [s], px: number[] = []; let x0 = hw, y0 = hh, x1 = -1, y1 = -1, onThing = 0;
    while (st.length) { const q = st.pop()!, u = q % hw, v = (q - u) / hw; px.push(q); if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; if (at(thing, u, v)) onThing += 1;
      for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const uu = u + a, vv = v + b; if (uu < 0 || vv < 0 || uu >= hw || vv >= hh) continue; const k = vv * hw + uu; if (ink[k] && !lab[k]) { lab[k] = id; st.push(k); } } }
    if (px.length < 200 || x1 - x0 > 0.5 * hw || onThing > 0.3 * px.length) continue;
    if (!best || px.length > best.n) best = { n: px.length, px, x0, y0, x1, y1 }; }
  if (!best) return null;
  const w = best.x1 - best.x0 + 1, h = best.y1 - best.y0 + 1, m = new Uint8Array(w * h); for (const q of best.px) { const u = q % hw, v = (q - u) / hw; m[(v - best.y0) * w + u - best.x0] = 1; }
  return { x0: best.x0, y0: best.y0, w, h, m, count: best.n } as HalfMask;
}
