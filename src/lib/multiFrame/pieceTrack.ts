// (Nov 29 21:35, Arthur: "Multi-Frame catches that exact thing... finds it on every frame... never smears") THE PIECE MAP.
// H3 draws flat cartoons: every frame is made of flat-colour PIECES inside outlines (a wing, a fin, a ribbon, the sand). The thing
// is exactly the pieces his change touched on his frame. From there it is followed piece by piece: each piece is moved to where it
// went on the next frame (matched by its own colours), and the next frame's own pieces that land there with the same colours are
// the thing there - in the shape they really have on that frame. What lies behind the thing is taken from frames where that place
// is SEEN (the still place), so taking a thing off never smears. Pure pixel math: no AI, nothing paid.

import { fillHole } from "./fillHole.ts";
import { placeThing, type PlaceHere } from "./movePlace.ts";
import { behindOf, growShape, paintArea, withOutline } from "./shapeFollow.ts";
import { isOnePut, putThing } from "./putThing.ts";
import type { Behind } from "./fillBehind.ts";
import type { Clip } from "./shapeClip.ts";
export { isOnePut };

export type Pic = { width: number; height: number; data: ArrayLike<number> };
/** a frame at half size, as it looks on the white page (3 values a pixel) */
export type Half = { w: number; h: number; rgb: Uint8Array };
/** the thing on one frame: its half-size pixels inside a box */
export type HalfMask = { x0: number; y0: number; w: number; h: number; m: Uint8Array; count: number; /** (Dec 10, the change map: changeMap.ts) the thing's own colours + his body on this picture - the put follows the map */ map?: import("./changeMap.ts").MapJob; /** (Dec 9) a take-off: nothing is under the thing on his own picture - no picture looks for a shape to finish under it (putThing.underOnOwn) */ noUnder?: boolean; /** (Dec 8) the thing's size on HIS picture (half pixels): a bit of it the outline missed is finished only while the thing stays about that size */ ownCount?: number; /** (Dec 8) the edit is on a PART of the thing (his stroke, a strip, a half): nothing past the part is finished */ isPart?: boolean; /** (Dec 8 night) his part is LINES of one plain ink (a leg, the ground line): this ink, r g b as seen on the paper. In its place what is plainly another colour (an apple lying on the line) is not the line (putThing) */ ink?: readonly [number, number, number]; /** (Dec 9 night) of a part that is LINES: where it is sure - far from the rest of the thing (jointPart.atJoints 6). Its own box, counted from the mask's own corner (dx, dy: it moves with the mask); `of` = the w, h and count of the mask it was made for - a mask changed since then has no sure place. His carried shape (shapeClip.ts) takes nothing out there. (Not `keep`, the Dec 2 field below: that is the OTHER lines' ink, read by paintInk) */ sure?: { dx: number; dy: number; w: number; h: number; m: Uint8Array; of: readonly [number, number, number] }; /** (Dec 9 night) of a part that is LINES read on the thing's own ink: the REST of the thing's ink right beside it (jointPart.atJoints 7) - the body his leg runs on into, the other leg. Counted from the mask's corner and void for a changed mask, as `sure`. putThing cuts halfway between his part and it, softly, at full size - not along the outline's 4 x 4 squares (putThing.jointCut) */ rest?: { dx: number; dy: number; w: number; h: number; m: Uint8Array; of: readonly [number, number, number] }; /** (Dec 7, Arthur's erased spikes) how the thing LOOKS on his picture, at full size (putThing: a pixel that does not look like it is something in front of it) */ look?: Look; /** (Dec 6 night) the thing's LINE INK changes, by these two lightnesses (thingTrack.intentOf `lines`) */ lineInk?: { dark: number; light: number }; /** (Dec 6 night) the recolour's way, decided once on his picture (putThing Recipe) */ recipe?: { allDark: boolean; mid: number }; /** (Dec 6, the one path) the mask is Meta's WHOLE thing and only the pixels that have these colours change: his part's colours, r g b r g b ... (putThing.partColours) */ only?: readonly number[]; /** (Dec 2, the brain) the mask already holds the thing's own soft edge: take off only a hair round it */ tight?: boolean; /** (Dec 3, goneStill.ts) the whole place is put back to how it looks without the thing: every pixel of it, nothing looked for */ all?: boolean; /** (Dec 3 night, manPart.ts) a whole figure that goes */ man?: boolean; /** (Dec 2, lines) the OTHER lines' own ink right round it - never touched by its change */ keep?: { x0: number; y0: number; w: number; h: number; m: Uint8Array }; /** (lines) where another line goes straight through it: [ax, ay, bx, by, half-width], half-size */ lines?: number[][]; /** (Dec 4, Arthur: specks of rubbed-out text) what he rubbed off on HIS picture (its ink, half size): where the thing stands still, that place goes whole */ zone?: { x0: number; y0: number; w: number; h: number; m: Uint8Array } };

/** the thing on his picture at full size and 24 px round it: the pixels seen on the white page (r g b), where the thing is (m), round it by 3 px (near), its middle (cx cy) */
export type Look = { x0: number; y0: number; w: number; h: number; r: Uint8Array; g: Uint8Array; b: Uint8Array; m: Uint8Array; near: Uint8Array; cx: number; cy: number };

export function toHalf(pic: Pic): Half {
  const W = pic.width, H = pic.height, w = W >> 1, h = H >> 1, d = pic.data, rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let r = 0, g = 0, b = 0;
    for (let k = 0; k < 4; k += 1) { const i = (((y << 1) + (k >> 1)) * W + (x << 1) + (k & 1)) * 4, a = d[i + 3]; r += (d[i] * a) / 255 + 255 - a; g += (d[i + 1] * a) / 255 + 255 - a; b += (d[i + 2] * a) / 255 + 255 - a; }
    const q = (y * w + x) * 3; rgb[q] = r / 4; rgb[q + 1] = g / 4; rgb[q + 2] = b / 4;
  }
  return { w, h, rgb };
}

/** the flat-colour pieces of a frame: neighbours of nearly one colour are one piece; dark outline ink is pieces of its own */
export type Seg = { lab: Int32Array; n: number; cnt: Int32Array; r: Float32Array; g: Float32Array; b: Float32Array };
export function segment(f: Half, tol = 26, meanTol = 0.12): Seg {
  const { w, h, rgb } = f, N = w * h, par = new Int32Array(N), ink = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) { par[q] = q; const r = rgb[q * 3], g = rgb[q * 3 + 1], b = rgb[q * 3 + 2]; ink[q] = r + g + b < 3 * 80 && Math.max(r, g, b) - Math.min(r, g, b) < 50 ? 1 : 0; }
  // (each colour step once: to the right, and down)
  const rd = new Uint16Array(N), dd = new Uint16Array(N);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const q = y * w + x, i = q * 3;
    if (x + 1 < w) rd[q] = Math.abs(rgb[i] - rgb[i + 3]) + Math.abs(rgb[i + 1] - rgb[i + 4]) + Math.abs(rgb[i + 2] - rgb[i + 5]);
    if (y + 1 < h) { const j = i + w * 3; dd[q] = Math.abs(rgb[i] - rgb[j]) + Math.abs(rgb[i + 1] - rgb[j + 1]) + Math.abs(rgb[i + 2] - rgb[j + 2]); }
  }
  // (a pixel ON an edge - beside an outline, where colours change sharply - joins nothing across: a small gap in a dragon's outline
  // where it touches a bush must not make them one piece)
  const edge = new Uint8Array(N);
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const q = y * w + x; if (!ink[q] && (rd[q] > 70 || rd[q - 1] > 70 || dd[q] > 70 || dd[q - w] > 70)) edge[q] = 1; }
  // (Nov 30) and two pieces join only when the WHOLE pieces are nearly one colour: H3's frames are soft video, where a brown pole
  // fades into the orange sky in small steps - joined step by step, pole and sky became one piece and the pole could not be seen)
  const sr = new Float64Array(N), sg = new Float64Array(N), sb = new Float64Array(N), sn = new Int32Array(N);
  for (let q = 0; q < N; q += 1) { sr[q] = rgb[q * 3]; sg[q] = rgb[q * 3 + 1]; sb[q] = rgb[q * 3 + 2]; sn[q] = 1; }
  const find = (q: number) => { while (par[q] !== q) { par[q] = par[par[q]]; q = par[q]; } return q; };
  const join = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra === rb) return;
    { const ar = sr[ra] / sn[ra], ag = sg[ra] / sn[ra], ab = sb[ra] / sn[ra], br = sr[rb] / sn[rb], bg = sg[rb] / sn[rb], bb = sb[rb] / sn[rb], SA = ar + ag + ab, SB = br + bg + bb;
      // (another COLOUR - brown against orange: never one piece. The same colour lighter or darker - a dolphin's grey in light and in
      // shade - stays one piece, as before.)
      if (SA > 90 && SB > 90 && Math.abs(ar / SA - br / SB) + Math.abs(ag / SA - bg / SB) + Math.abs(ab / SA - bb / SB) > meanTol) return; }
    const [keep, gone] = ra < rb ? [ra, rb] : [rb, ra]; par[gone] = keep; sr[keep] += sr[gone]; sg[keep] += sg[gone]; sb[keep] += sb[gone]; sn[keep] += sn[gone]; };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const q = y * w + x; if (edge[q]) continue;
    if (x + 1 < w && rd[q] <= tol && !edge[q + 1] && ink[q] === ink[q + 1]) join(q, q + 1);
    if (y + 1 < h && dd[q] <= tol && !edge[q + w] && ink[q] === ink[q + w]) join(q, q + w);
  }
  const lab = new Int32Array(N), id = new Int32Array(N).fill(-1); let n = 0;
  for (let q = 0; q < N; q += 1) { const r = find(q); if (id[r] < 0) id[r] = n++; lab[q] = id[r]; }
  const cnt = new Int32Array(n), R = new Float32Array(n), G = new Float32Array(n), B = new Float32Array(n);
  for (let q = 0; q < N; q += 1) { const l = lab[q]; cnt[l] += 1; R[l] += rgb[q * 3]; G[l] += rgb[q * 3 + 1]; B[l] += rgb[q * 3 + 2]; }
  for (let l = 0; l < n; l += 1) { R[l] /= cnt[l]; G[l] /= cnt[l]; B[l] /= cnt[l]; }
  return { lab, n, cnt, r: R, g: G, b: B };
}

/** the thing on his frame: the pieces his change covers a good part of (a piece of the sky his brush only grazed is not it) */
export function thingOnOwn(f: Half, seg: Seg, seed: (x: number, y: number) => boolean): HalfMask | null {
  const { w, h } = f, N = w * h, hit = new Int32Array(seg.n), sd = new Uint8Array(N);
  let seedN = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (seed(x, y)) { const q = y * w + x; sd[q] = 1; hit[seg.lab[q]] += 1; seedN += 1; }
  if (seedN < 8) return null;
  // (how much of each piece lies under his stroke or right beside it (8 half pixels): a bush his brush spilled onto runs far
  // past his stroke - the dragon he painted over lies almost all under it)
  const R = 8, a = new Uint8Array(N), b = new Uint8Array(N), nearN = new Int32Array(seg.n);
  for (let y = 0; y < h; y += 1) { let last = -1e9; for (let x = 0; x < w; x += 1) { if (sd[y * w + x]) last = x; if (x - last <= R) a[y * w + x] = 1; } last = 1e9; for (let x = w - 1; x >= 0; x -= 1) { if (sd[y * w + x]) last = x; if (last - x <= R) a[y * w + x] = 1; } }
  for (let x = 0; x < w; x += 1) { let last = -1e9; for (let y = 0; y < h; y += 1) { if (a[y * w + x]) last = y; if (y - last <= R) b[y * w + x] = 1; } last = 1e9; for (let y = h - 1; y >= 0; y -= 1) { if (a[y * w + x]) last = y; if (last - y <= R) b[y * w + x] = 1; } }
  for (let q = 0; q < N; q += 1) if (b[q]) nearN[seg.lab[q]] += 1;
  const take = new Uint8Array(seg.n), part = new Uint8Array(seg.n);
  // (pure black / grey line ink his stroke went over - a stick figure lying across the thing - is not the thing)
  const neutralInk = (l: number) => { const r = seg.r[l], g = seg.g[l], b = seg.b[l]; return r + g + b < 3 * 90 && Math.max(r, g, b) - Math.min(r, g, b) < 10; };
  for (let l = 0; l < seg.n; l += 1) {
    if (!hit[l]) continue; const c = seg.cnt[l], share = hit[l] / c;
    // (Nov 30: a black or grey line IS the thing when it lies inside his stroke - a pencil mark, a black dash he rubs out. A stick
    // figure lying across the thing runs on far outside his stroke and stays out.)
    if (neutralInk(l) && (nearN[l] < 0.9 * c || share < 0.5)) continue;
    if (c <= 12) continue;
    if ((c > 0.08 * N ? share >= 0.5 : share >= 0.25) && nearN[l] >= 0.6 * c) take[l] = 1;
  }
  // (Nov 30, Arthur: "I'm gonna be erasing, drawing, and changing like a beta user") A QUICK SCRIBBLE: a short stroke on a big
  // thing covers only a little of it - but most of the stroke lies ON it. Then that thing is what he means, all of it. (Not the
  // scenery: a piece that is a fifth of the picture or more - the sky, the ground - is not picked out by a scribble.)
  // (only when his stroke did not already cover a thing: a fat brush over a thin thing lies mostly on the ground behind it, and
  // the ground is not what he means)
  let covered = false; for (let l = 0; l < seg.n && !covered; l += 1) covered = take[l] === 1;
  if (!covered) { let on = 0; for (let l = 0; l < seg.n; l += 1) if (hit[l] && seg.cnt[l] > 12 && !neutralInk(l)) on += hit[l];
    for (let l = 0; l < seg.n; l += 1) { if (take[l] || !hit[l] || seg.cnt[l] <= 12 || neutralInk(l)) continue; if (hit[l] >= 0.6 * on && hit[l] >= 20 && seg.cnt[l] <= 0.2 * N) take[l] = 1; }

  }
  const px = new Uint8Array(N); let any = false;
  for (let q = 0; q < N; q += 1) { const l = seg.lab[q]; if (take[l] || (part[l] && near(sd, q, w, h, 2))) { px[q] = 1; any = true; } }
  // (Nov 30) the tiny bits under his stroke - soft video pixels: thin ribbons, the blend on an edge. One is the thing unless it is
  // just the BACKGROUND round it: the colour of a big piece beside it that is not the thing (the sea), or a blend of two of them
  // (the horizon line between sky and sea) - and not nearer the thing's own pieces beside it.
  // (tiny bits of one colour that touch are one thin thing - a line running far past his stroke, like the horizon, is not it)
  const tp = new Int32Array(N).fill(-1), tHit: number[] = [], tAll: number[] = [];
  { const st: number[] = []; let T = 0;
    for (let q0 = 0; q0 < N; q0 += 1) { if (tp[q0] >= 0 || seg.cnt[seg.lab[q0]] > 12) continue; let hitN = 0, all = 0; tp[q0] = T; st.push(q0);
      while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; all += 1; if (sd[q]) hitN += 1;
        for (const k of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, y > 0 ? q - w : -1, y < h - 1 ? q + w : -1]) { if (k < 0 || tp[k] >= 0 || seg.cnt[seg.lab[k]] > 12) continue; if (cdiff(f.rgb, q * 3, f.rgb, k * 3) > 60) continue; tp[k] = T; st.push(k); } }
      tHit.push(hitN); tAll.push(all); T += 1; } }
  for (let q = 0; q < N; q += 1) {
    const l = seg.lab[q]; if (!sd[q] || seg.cnt[l] > 12 || px[q]) continue;
    if (tHit[tp[q]] < 0.4 * tAll[tp[q]]) continue;
    if (!plainBackground(f, seg, take, q)) { px[q] = 1; any = true; }
  }
  // (and its soft rim just round it - a light cap on a pole, the blur on its edge: 2 pixels out from it, near his stroke, what is
  // not plain background and not a black line is it)
  for (let round = 0; round < 2 && any; round += 1) {
    const add: number[] = [];
    for (let q = 0; q < N; q += 1) { if (px[q] || !b[q]) continue; const x = q % w, y = (q / w) | 0;
      if (!((x > 0 && px[q - 1]) || (x < w - 1 && px[q + 1]) || (y > 0 && px[q - w]) || (y < h - 1 && px[q + w]))) continue;
      const i = q * 3, r = f.rgb[i], g = f.rgb[i + 1], bl = f.rgb[i + 2]; if (r + g + bl < 3 * 90 && Math.max(r, g, bl) - Math.min(r, g, bl) < 30) continue;
      if (take[seg.lab[q]] === 0 && seg.cnt[seg.lab[q]] > 12 && nearN[seg.lab[q]] < 0.6 * seg.cnt[seg.lab[q]]) continue;
      if (!plainBackground(f, seg, take, q)) add.push(q); }
    for (const q of add) px[q] = 1;
  }
  return any ? maskOfPixels(px, w, h) : null;
}
/** a pixel that is just the background round the thing: the colour of a big piece beside it that is not the thing (the sea), or a
 *  blend of two of them (the horizon line between sky and sea) - and not nearer the thing's own pieces beside it */
function plainBackground(f: Half, seg: Seg, take: Uint8Array, q: number): boolean {
  const w = f.w, h = f.h, x = q % w, y = (q / w) | 0, i = q * 3, r = f.rgb[i], g = f.rgb[i + 1], bl = f.rgb[i + 2];
  let dT = Infinity; const bg: number[] = [];
  for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const m = seg.lab[Y * w + X]; if (seg.cnt[m] <= 12) continue;
    if (take[m]) dT = Math.min(dT, Math.abs(r - seg.r[m]) + Math.abs(g - seg.g[m]) + Math.abs(bl - seg.b[m])); else if (!bg.includes(m)) bg.push(m); }
  let dB = Infinity;
  for (let u = 0; u < bg.length; u += 1) { const A = bg[u]; dB = Math.min(dB, Math.abs(r - seg.r[A]) + Math.abs(g - seg.g[A]) + Math.abs(bl - seg.b[A]));
    for (let v = u + 1; v < bg.length; v += 1) { const B = bg[v], er = seg.r[B] - seg.r[A], eg = seg.g[B] - seg.g[A], eb = seg.b[B] - seg.b[A], L2 = er * er + eg * eg + eb * eb; if (!L2) continue;
      const t = Math.max(0, Math.min(1, ((r - seg.r[A]) * er + (g - seg.g[A]) * eg + (bl - seg.b[A]) * eb) / L2)); dB = Math.min(dB, Math.abs(r - seg.r[A] - t * er) + Math.abs(g - seg.g[A] - t * eg) + Math.abs(bl - seg.b[A] - t * eb)); } }
  return !(dB > 45 || dT < dB);
}
function near(on: Uint8Array, q: number, w: number, h: number, R: number): boolean {
  const x = q % w, y = (q / w) | 0;
  for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && on[Y * w + X]) return true; }
  return false;
}
function maskOfPixels(px: Uint8Array, w: number, h: number): HalfMask | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (px[y * w + x]) { count += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!count) return null;
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, m = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) m[y * mw + x] = px[(y0 + y) * w + x0 + x];
  return { x0, y0, w: mw, h: mh, m, count };
}

function maskOf(seg: Seg, take: Uint8Array, w: number, h: number): HalfMask | null {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (take[seg.lab[y * w + x]]) { count += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!count) return null;
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, m = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) if (take[seg.lab[(y0 + y) * w + x0 + x]]) m[y * mw + x] = 1;
  return { x0, y0, w: mw, h: mh, m, count };
}

const cdiff = (a: Uint8Array, i: number, b: Uint8Array, j: number) => Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]);

/** how far the thing moved from frame A to frame B: its own colours matched (mean difference, clipped) at each shift */
function shiftOf(A: Half, B: Half, pts: Int32Array, n: number, cx: number, cy: number, R: number, step: number): { dx: number; dy: number; cost: number } {
  let best = { dx: cx, dy: cy, cost: Infinity };
  const tryAt = (dx: number, dy: number) => {
    let s = 0, k = 0;
    for (let t = 0; t < n; t += 1) { const x = pts[2 * t] + dx, y = pts[2 * t + 1] + dy; if (x < 0 || y < 0 || x >= B.w || y >= B.h) { s += 120; k += 1; continue; } s += Math.min(120, cdiff(A.rgb, (pts[2 * t + 1] * A.w + pts[2 * t]) * 3, B.rgb, (y * B.w + x) * 3)); k += 1; if (k === 60 && s / k > best.cost * 1.6 + 30) return; }
    const c = s / Math.max(1, k); if (c < best.cost) best = { dx, dy, cost: c };
  };
  for (let dy = cy - R; dy <= cy + R; dy += step) for (let dx = cx - R; dx <= cx + R; dx += step) tryAt(dx, dy);
  if (step > 1) { const b0 = best; for (let dy = b0.dy - step + 1; dy <= b0.dy + step - 1; dy += 1) for (let dx = b0.dx - step + 1; dx <= b0.dx + step - 1; dx += 1) tryAt(dx, dy); }
  return best;
}

function samplePts(mask: HalfMask, max: number, keep?: (x: number, y: number) => boolean): { pts: Int32Array; n: number } {
  const all: number[] = [];
  for (let y = 0; y < mask.h; y += 1) for (let x = 0; x < mask.w; x += 1) if (mask.m[y * mask.w + x] && (!keep || keep(mask.x0 + x, mask.y0 + y))) all.push(mask.x0 + x, mask.y0 + y);
  const n0 = all.length / 2, st = Math.max(1, Math.ceil(n0 / max)), pts = new Int32Array(Math.ceil(n0 / st) * 2); let n = 0;
  for (let t = 0; t < n0; t += st) { pts[2 * n] = all[2 * t]; pts[2 * n + 1] = all[2 * t + 1]; n += 1; }
  return { pts, n };
}

/** the thing on frame B, from where it is on frame A: each of its pieces moved by its own shift, and B's pieces that land there in
 *  the same colours */
export function stepThing(A: Half, segA: Seg, mA: HalfMask, B: Half, segB: Seg, R: number, ref: number, mk?: Makeup): { mask: HalfMask | null; cost: number; dx: number; dy: number } {
  const g = samplePts(mA, 300), glob = shiftOf(A, B, g.pts, g.n, 0, 0, R, R > 16 ? 3 : 1);
  const stamp = new Uint8Array(B.w * B.h);
  // (each piece of the thing on A: its own little shift around the whole thing's - a wing flaps, the body goes on)
  const pieces = new Map<number, number[]>();
  for (let y = 0; y < mA.h; y += 1) for (let x = 0; x < mA.w; x += 1) if (mA.m[y * mA.w + x]) { const X = mA.x0 + x, Y = mA.y0 + y, l = segA.lab[Y * A.w + X]; let p = pieces.get(l); if (!p) pieces.set(l, (p = [])); p.push(X, Y); }
  for (const p of pieces.values()) {
    let dx = glob.dx, dy = glob.dy;
    if (p.length >= 300) { const st = Math.max(1, Math.ceil(p.length / 2 / 100)), pts: number[] = []; for (let t = 0; t < p.length / 2; t += st) pts.push(p[2 * t], p[2 * t + 1]); const s = shiftOf(A, B, Int32Array.from(pts), pts.length / 2, glob.dx, glob.dy, 12, 2); if (s.cost < 1e9) { dx = s.dx; dy = s.dy; } }
    for (let t = 0; t < p.length; t += 2) {
      const X = p[t] + dx, Y = p[t + 1] + dy; if (X < 0 || Y < 0 || X >= B.w || Y >= B.h) continue;
      const j = (Y * B.w + X) * 3; if (cdiff(A.rgb, (p[t + 1] * A.w + p[t]) * 3, B.rgb, j) <= 60 && !(mk && nearerOutside(B.rgb[j], B.rgb[j + 1], B.rgb[j + 2], mk))) stamp[Y * B.w + X] = 1;
    }
  }
  const good = new Int32Array(segB.n);
  for (let q = 0; q < B.w * B.h; q += 1) if (stamp[q]) good[segB.lab[q]] += 1;
  const take = new Uint8Array(segB.n), N = B.w * B.h;
  for (let l = 0; l < segB.n; l += 1) { if (!good[l]) continue; const c = segB.cnt[l], share = good[l] / c; if (c > 0.08 * N ? share >= 0.6 : share >= 0.5 || (c <= 12 && share >= 0.3)) take[l] = 1; }
  let mask = maskOf(segB, take, B.w, B.h);
  // (it ran out into something of its colour - far more than the thing is: only the pieces it lands on squarely)
  if (mask && mask.count > 2.2 * ref) { for (let l = 0; l < segB.n; l += 1) take[l] = take[l] && good[l] / segB.cnt[l] >= 0.8 ? 1 : 0; mask = maskOf(segB, take, B.w, B.h); }
  return { mask, cost: glob.cost, dx: glob.dx, dy: glob.dy };
}

/** what the thing is made of: its pieces' colours and how much of each (from his frame) */
export type Makeup = { cols: number[]; share: number[]; count: number; out?: number[]; every?: number[] };
export function makeupOf(f: Half, seg: Seg, m: HalfMask): Makeup {
  const mk = makeupOnly(f, seg, m);
  // (the colours right AROUND it on his frame - the bush behind the dragon, the grass: a colour nearer one of those than to the
  // thing's own is never the thing)
  const inM = (X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };
  const groups: { c: number[]; n: number }[] = []; let ring = 0;
  for (let y = Math.max(0, m.y0 - 8); y < Math.min(f.h, m.y0 + m.h + 8); y += 1) for (let x = Math.max(0, m.x0 - 8); x < Math.min(f.w, m.x0 + m.w + 8); x += 1) {
    if (inM(x, y)) continue; let close = false; for (let dy = -6; dy <= 6 && !close; dy += 3) for (let dx = -6; dx <= 6 && !close; dx += 3) close = inM(x + dx, y + dy); if (!close) continue;
    const q = (y * f.w + x) * 3, c = [f.rgb[q], f.rgb[q + 1], f.rgb[q + 2]]; if (c[0] + c[1] + c[2] < 3 * 80) continue; ring += 1;
    const g = groups.find((v) => Math.abs(v.c[0] - c[0]) + Math.abs(v.c[1] - c[1]) + Math.abs(v.c[2] - c[2]) <= 30); if (g) g.n += 1; else groups.push({ c, n: 1 });
  }
  const out: number[] = [];
  for (const g of groups.sort((a, b) => b.n - a.n).slice(0, 10)) { if (g.n < 0.03 * ring) continue; let dmin = Infinity; for (let k = 0; k < mk.share.length; k += 1) dmin = Math.min(dmin, Math.abs(g.c[0] - mk.cols[3 * k]) + Math.abs(g.c[1] - mk.cols[3 * k + 1]) + Math.abs(g.c[2] - mk.cols[3 * k + 2])); if (dmin >= 20) out.push(...g.c); }
  // (every colour it has on his frame, even small ones - a ribbon on a pole, a rock's grey outline)
  const per = new Map<number, number>();
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const q = ((m.y0 + y) * f.w + m.x0 + x) * 3, key = ((f.rgb[q] >> 4) << 8) | ((f.rgb[q + 1] >> 4) << 4) | (f.rgb[q + 2] >> 4); per.set(key, (per.get(key) ?? 0) + 1); }
  const every: number[] = [];
  for (const [key, k] of [...per].sort((a, b) => b[1] - a[1]).slice(0, 60)) if (k >= Math.max(3, 0.003 * m.count)) every.push(((key >> 8) << 4) + 8, (((key >> 4) & 15) << 4) + 8, ((key & 15) << 4) + 8);
  return { ...mk, out, every };
}
/** nearer a colour right around it than to its own: not it */
function nearerOutside(r: number, g: number, b: number, mk: Makeup): boolean {
  if (!mk.out?.length) return false; let dThing = Infinity;
  for (let k = 0; k < mk.share.length; k += 1) dThing = Math.min(dThing, Math.abs(r - mk.cols[3 * k]) + Math.abs(g - mk.cols[3 * k + 1]) + Math.abs(b - mk.cols[3 * k + 2]));
  for (let k = 0; k + 2 < mk.out.length; k += 3) if (Math.abs(r - mk.out[k]) + Math.abs(g - mk.out[k + 1]) + Math.abs(b - mk.out[k + 2]) < dThing) return true;
  return false;
}
function makeupOnly(f: Half, seg: Seg, m: HalfMask): Makeup {
  const per = new Map<number, number>();
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const l = seg.lab[(m.y0 + y) * f.w + m.x0 + x]; per.set(l, (per.get(l) ?? 0) + 1); }
  // (pieces of nearly one colour counted together)
  const groups: { c: number[]; n: number }[] = [];
  for (const [l, k] of [...per].sort((a, b) => b[1] - a[1])) { const c = [seg.r[l], seg.g[l], seg.b[l]]; const g = groups.find((q) => Math.abs(q.c[0] - c[0]) + Math.abs(q.c[1] - c[1]) + Math.abs(q.c[2] - c[2]) <= 36); if (g) g.n += k; else groups.push({ c, n: k }); }
  const big = groups.filter((g) => g.n >= 0.03 * m.count).sort((a, b) => b.n - a.n).slice(0, 8), tot = big.reduce((t, g) => t + g.n, 0);
  return { cols: big.flatMap((g) => g.c), share: big.map((g) => g.n / tot), count: m.count };
}

/** FOUND AGAIN by what it is made of (it turned over, flipped, came back): the frame's pieces of its colours, joined where they
 *  touch (across a thin outline), and the group whose size and colour makeup is most like the thing's */
export function findByMakeup(f: Half, seg: Seg, mk: Makeup, near: { x: number; y: number } | null, size = mk.count, reach = Infinity, strict = false): HalfMask | null {
  const { w, h } = f, N = w * h, K = mk.share.length; if (!K) return null;
  const kind = new Int8Array(seg.n).fill(-1);
  for (let l = 0; l < seg.n; l += 1) {
    // (tiny bits - the soft grey edge of a black line - are never a thing's colour)
    if (seg.cnt[l] > 0.08 * N || seg.cnt[l] < 6) continue;
    // (its colour in light or in shade: the same mix of red, green and blue, a little lighter or darker - a dolphin's back in
    // its own shadow is still the dolphin)
    let b = -1, bd = Infinity; const r = seg.r[l], g = seg.g[l], bl = seg.b[l], S = r + g + bl;
    for (let k = 0; k < K; k += 1) {
      const R = mk.cols[3 * k], Gc = mk.cols[3 * k + 1], B = mk.cols[3 * k + 2], T = R + Gc + B, dd = Math.abs(r - R) + Math.abs(g - Gc) + Math.abs(bl - B);
      const mix = S > 60 && T > 60 ? Math.abs(r / S - R / T) + Math.abs(g / S - Gc / T) + Math.abs(bl / S - B / T) : 9, light = S / Math.max(1, T);
      const ok = dd <= 46 || (mix <= 0.035 && light >= 0.6 && light <= 1.5);
      if (ok && dd < bd) { bd = dd; b = k; }
    }
    if (b >= 0 && nearerOutside(r, g, bl, mk)) b = -1;
    kind[l] = b;
  }
  // (groups: pixels of those pieces, joined across a few pixels of anything, and across dark outline / stripe ink of any width -
  // a dolphin's thick zigzag stripe does not cut it in two. Only its own colours count toward its size.)
  const on = new Uint8Array(N); for (let q = 0; q < N; q += 1) { if (kind[seg.lab[q]] >= 0) on[q] = 1; else { const r = f.rgb[q * 3], g = f.rgb[q * 3 + 1], b = f.rgb[q * 3 + 2]; if (r + g + b < 3 * 80 && Math.max(r, g, b) - Math.min(r, g, b) < 50) on[q] = 2; } }
  const grp = new Int32Array(N).fill(-1), sizes: number[] = [], stack: number[] = []; let G = 0;
  for (let q0 = 0; q0 < N; q0 += 1) {
    if (on[q0] !== 1 || grp[q0] >= 0) continue; grp[q0] = G; stack.push(q0); let sz = 0;
    while (stack.length) { const q = stack.pop()!, x = q % w, y = (q / w) | 0; if (on[q] === 1) sz += 1;
      for (let dy = -5; dy <= 5; dy += 1) for (let dx = -5; dx <= 5; dx += 1) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; if (on[k] && grp[k] < 0) { grp[k] = G; stack.push(k); } } }
    sizes.push(sz); G += 1;
  }
  // (each group's size, makeup, middle and box, in one pass)
  const have = new Float64Array(G * K), gx = new Float64Array(G), gy = new Float64Array(G), gb = new Int32Array(G * 4).fill(-1);
  for (let q = 0; q < N; q += 1) { const g = grp[q]; if (g < 0 || on[q] !== 1) continue; have[g * K + kind[seg.lab[q]]] += 1; const x = q % w, y = (q / w) | 0; gx[g] += x; gy[g] += y; const o = g * 4; if (gb[o] < 0 || x < gb[o]) gb[o] = x; if (gb[o + 1] < 0 || y < gb[o + 1]) gb[o + 1] = y; if (x > gb[o + 2]) gb[o + 2] = x; if (y > gb[o + 3]) gb[o + 3] = y; }
  const live: number[] = []; for (let g = 0; g < G; g += 1) if (sizes[g] >= Math.max(40, 0.02 * size)) live.push(g);
  // (the thing cut in parts by something lying across it - a leg, a stripe: the parts of its colours right beside a part are it too)
  const partsOf = (g: number) => { const o = g * 4, pw = (gb[o + 2] - gb[o] + 1) * 0.6 + 6, ph = (gb[o + 3] - gb[o + 1] + 1) * 0.6 + 6, out = [g]; let t = sizes[g];
    // (only parts smaller than the main one: a bush beside the dragon is a thing of its own, not a part cut off it)
    for (const k of live) { if (k === g || t + sizes[k] > 3 * size || sizes[k] > 0.6 * sizes[g]) continue; const cx = gx[k] / sizes[k], cy = gy[k] / sizes[k]; if (cx >= gb[o] - pw && cx <= gb[o + 2] + pw && cy >= gb[o + 1] - ph && cy <= gb[o + 3] + ph) { out.push(k); t += sizes[k]; } }
    return { parts: out, total: t }; };
  let best: number[] | null = null, bestScore = 0;
  for (const g of live) {
    const { parts, total: sz } = partsOf(g); if (sz < 0.1 * size || sz > 3 * size) continue;
    let inter = 0, kinds = 0, cx = 0, cy = 0;
    for (let k = 0; k < K; k += 1) { let hk = 0; for (const p of parts) hk += have[p * K + k]; inter += Math.min(hk / sz, mk.share[k]); if (hk >= 0.05 * sz && mk.share[k] >= 0.05) kinds += 1; }
    for (const p of parts) { cx += gx[p]; cy += gy[p]; }
    // (turned another way it shows its colours in other amounts - a dolphin on its side shows more belly: it is enough that it is
    // made of the same colours, several of them when the thing has several)
    // (found AGAIN after it was gone - it may never come back: then only what is truly made like it, and about its size)
    const sameMakeup = strict ? inter >= 0.55 && sz >= 0.3 * size : inter >= 0.45 || kinds >= Math.min(2, mk.share.filter((v) => v >= 0.05).length);
    const far = near ? Math.hypot(cx / sz - near.x, cy / sz - near.y) : 0; if (far > reach) continue;
    const sizeOk = Math.min(sz, size) / Math.max(sz, size), dist = far / Math.max(w, h);
    const score = inter * 0.4 + sizeOk * 0.4 - dist * 0.5;
    if (sameMakeup && score > bestScore) { bestScore = score; best = parts; }
  }
  if (!best) return null;
  const keep = new Uint8Array(G); for (const g of best) keep[g] = 1;
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
  for (let q = 0; q < N; q += 1) if (grp[q] >= 0 && keep[grp[q]] && on[q] === 1) { const x = q % w, y = (q / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  // (the group's own pieces, whole - and the outline ink lying between them)
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, m = new Uint8Array(mw * mh), lab = new Set<number>();
  for (let q = 0; q < N; q += 1) if (grp[q] >= 0 && keep[grp[q]] && on[q] === 1) lab.add(seg.lab[q]);
  for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) if (lab.has(seg.lab[(y0 + y) * w + x0 + x])) { m[y * mw + x] = 1; count += 1; }
  return { x0, y0, w: mw, h: mh, m, count };
}

/** a colour of the thing: near one of its colours, or the same mix of red, green and blue a little lighter or darker (in shade) */
function likeThing(r: number, g: number, b: number, mk: Makeup, tol: number): boolean {
  if (nearerOutside(r, g, b, mk)) return false;
  const S = r + g + b;
  for (let k = 0; k < mk.share.length; k += 1) {
    const R = mk.cols[3 * k], G = mk.cols[3 * k + 1], B = mk.cols[3 * k + 2], T = R + G + B;
    if (Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) <= tol) return true;
    if (S > 60 && T > 60) { const light = S / T; if (light >= 0.6 && light <= 1.5 && Math.abs(r / S - R / T) + Math.abs(g / S - G / T) + Math.abs(b / S - B / T) <= 0.035) return true; }
  }
  return false;
}

/** a dark pixel that is the thing's OWN dark (its outline, its stripes): tinted like its colours - not pure black, not another colour */
function ownDark(r: number, g: number, b: number, mk: Makeup): boolean {
  const S = r + g + b; if (S >= 3 * 110 || S < 12) return false;
  if (Math.max(r, g, b) - Math.min(r, g, b) < 10) return false;   // (pure black / grey: a stick figure's line)
  for (let k = 0; k < mk.share.length; k += 1) { const R = mk.cols[3 * k], G = mk.cols[3 * k + 1], B = mk.cols[3 * k + 2], T = R + G + B; if (T < 30) continue; if (Math.abs(r / S - R / T) + Math.abs(g / S - G / T) + Math.abs(b / S - B / T) <= 0.08) return true; }
  return false;
}

/** what the thing ENCLOSES is the thing too: inside its pieces and its outline ink, whatever is cut off from the outside and is of
 *  its colours or dark (the grey back between its outline and its belly, its stripes). Something crossing it that goes on outside
 *  (a figure's leg) is reached from outside and stays out. */
export function fillInside(f: Half, m: HalfMask, mk: Makeup): HalfMask {
  const P = 10, x0 = Math.max(0, m.x0 - P), y0 = Math.max(0, m.y0 - P), x1 = Math.min(f.w - 1, m.x0 + m.w - 1 + P), y1 = Math.min(f.h - 1, m.y0 + m.h - 1 + P), w = x1 - x0 + 1, h = y1 - y0 + 1;
  const inM = (X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };
  const wall = new Uint8Array(w * h), out = new Uint8Array(w * h), st: number[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = ((y0 + y) * f.w + x0 + x) * 3, r = f.rgb[q], g = f.rgb[q + 1], b = f.rgb[q + 2]; if (inM(x0 + x, y0 + y) || (r + g + b < 3 * 80 && Math.max(r, g, b) - Math.min(r, g, b) < 50)) wall[y * w + x] = 1; }
  const push = (q: number) => { if (!wall[q] && !out[q]) { out[q] = 1; st.push(q); } };
  for (let x = 0; x < w; x += 1) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y += 1) { push(y * w); push(y * w + w - 1); }
  while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; if (x > 0) push(q - 1); if (x < w - 1) push(q + 1); if (y > 0) push(q - w); if (y < h - 1) push(q + w); }
  // (each enclosed pixel that is the thing's colour, or its own dark - its outline, its stripes, tinted with its colour. Pure
  // black or another colour lying over it - a stick figure, a red leg - is not it and stays.)
  const add = new Uint8Array(w * h); let any = false;
  for (let q = 0; q < w * h; q += 1) {
    if (wall[q] && !(inM(x0 + (q % w), y0 + ((q / w) | 0)))) { /* its outline ink: tested below like the rest */ } else if (wall[q] || out[q]) continue;
    const x = q % w, y = (q / w) | 0; if (inM(x0 + x, y0 + y) || out[q]) continue;
    const j = ((y0 + y) * f.w + x0 + x) * 3, r = f.rgb[j], g = f.rgb[j + 1], b = f.rgb[j + 2];
    if (ownDark(r, g, b, mk) || (!wall[q] && likeThing(r, g, b, mk, 70))) { add[q] = 1; any = true; }
  }
  // (a small dark spot wholly inside it - its eye - is it too; a line that runs out of it - a stick figure - is not)
  { const done = new Uint8Array(w * h);
    for (let q0 = 0; q0 < w * h; q0 += 1) {
      if (!wall[q0] || done[q0] || add[q0] || inM(x0 + (q0 % w), y0 + ((q0 / w) | 0))) continue;
      const comp: number[] = [q0]; done[q0] = 1; let inside = true;
      for (let t = 0; t < comp.length && comp.length <= 150; t += 1) { const q = comp[t], x = q % w, y = (q / w) | 0;
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= w || ny >= h) { inside = false; continue; } const k = ny * w + nx; if (inM(x0 + nx, y0 + ny) || add[k]) continue; if (wall[k]) { if (!done[k]) { done[k] = 1; comp.push(k); } } else if (out[k]) inside = false; } }
      if (inside && comp.length <= 150) { for (const q of comp) add[q] = 1; any = true; }
    } }
  // (and its own colours joined to it - its back in shadow, where the outline has gaps and nothing is closed off. If that runs
  // out into far more than the thing is - a bush of nearly its green - it is not taken.)
  { const st: number[] = [], grown: number[] = [];
    for (let q = 0; q < w * h; q += 1) if (inM(x0 + (q % w), y0 + ((q / w) | 0)) || add[q]) st.push(q);
    while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = ny * w + nx; if (add[k] || inM(x0 + nx, y0 + ny)) continue; const j = ((y0 + ny) * f.w + x0 + nx) * 3; if (likeThing(f.rgb[j], f.rgb[j + 1], f.rgb[j + 2], mk, 40)) { add[k] = 1; grown.push(k); st.push(k); if (grown.length > 0.5 * m.count) break; } } }
    if (grown.length > 0.5 * m.count) for (const k of grown) add[k] = 0; else if (grown.length) any = true; }
  // (and its own outline ink that lies between its pieces and what it encloses)
  if (!any) return m;
  const mm = new Uint8Array(w * h); let count = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (inM(x0 + x, y0 + y) || add[q]) { mm[q] = 1; count += 1; } }
  return { x0, y0, w, h, m: mm, count };
}

/** a colour of the plain background right round the thing on his frame (the sky, the sea), or a blend of two of them */
function outsideColour(r: number, g: number, b: number, mk: Makeup): boolean {
  const o = mk.out ?? [], n = o.length / 3;
  for (let u = 0; u < n; u += 1) { const A = 3 * u; if (Math.abs(r - o[A]) + Math.abs(g - o[A + 1]) + Math.abs(b - o[A + 2]) <= 45) return true;
    for (let v = u + 1; v < n; v += 1) { const B = 3 * v, er = o[B] - o[A], eg = o[B + 1] - o[A + 1], eb = o[B + 2] - o[A + 2], L2 = er * er + eg * eg + eb * eb; if (!L2) continue;
      const t = Math.max(0, Math.min(1, ((r - o[A]) * er + (g - o[A + 1]) * eg + (b - o[A + 2]) * eb) / L2)); if (Math.abs(r - o[A] - t * er) + Math.abs(g - o[A + 1] - t * eg) + Math.abs(b - o[A + 2] - t * eb) <= 45) return true; } }
  return false;
}

/** the thing with its soft rim: up to 3 half pixels round it, what is not the plain background round it on his frame and not a
 *  black or grey line lying over it */
function withRim(F: Half, m: HalfMask, mk: Makeup): HalfMask {
  if (!mk.out?.length) return m;
  const R = 3, x0 = Math.max(0, m.x0 - R), y0 = Math.max(0, m.y0 - R), x1 = Math.min(F.w - 1, m.x0 + m.w - 1 + R), y1 = Math.min(F.h - 1, m.y0 + m.h - 1 + R), w = x1 - x0 + 1, h = y1 - y0 + 1;
  const inM = (X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };
  const out = new Uint8Array(w * h); let count = 0;
  // (grown one pixel at a time from the thing, so only what touches it - through other rim pixels - is taken)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (inM(x0 + x, y0 + y)) { out[y * w + x] = 1; count += 1; }
  for (let round = 0; round < R; round += 1) { const add: number[] = [];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (out[q]) continue;
      if (!((x > 0 && out[q - 1] === 1) || (x < w - 1 && out[q + 1] === 1) || (y > 0 && out[q - w] === 1) || (y < h - 1 && out[q + w] === 1))) continue;
      const j = ((y0 + y) * F.w + x0 + x) * 3, r = F.rgb[j], g = F.rgb[j + 1], b = F.rgb[j + 2];
      if (r + g + b < 3 * 110 && Math.max(r, g, b) - Math.min(r, g, b) < 30) continue;
      // (the soft grey edge of a black line - a stick figure's arm lying by it - is the line's, not the thing's)
      let byLine = false; for (let dy = -1; dy <= 1 && !byLine; dy += 1) for (let dx = -1; dx <= 1 && !byLine; dx += 1) { const X = x0 + x + dx, Y = y0 + y + dy; if (X < 0 || Y < 0 || X >= F.w || Y >= F.h) continue; const k = (Y * F.w + X) * 3, rr = F.rgb[k], gg = F.rgb[k + 1], bb = F.rgb[k + 2]; byLine = rr + gg + bb < 3 * 90 && Math.max(rr, gg, bb) - Math.min(rr, gg, bb) < 30; }
      if (byLine) continue;
      if (!outsideColour(r, g, b, mk)) add.push(q); }
    if (!add.length) break; for (const q of add) { out[q] = 1; count += 1; } }
  return count === m.count ? m : { x0, y0, w, h, m: out, count };
}

/** the thing touches more of its own colour round it on his frame (a pole on its boat): at least 8 in 100 of the pixels just round it */
function joinedToOwnColour(f: Half, m: HalfMask, mk: Makeup): boolean {
  const inM = (X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1; };
  let ring = 0, like = 0;
  for (let y = Math.max(0, m.y0 - 3); y < Math.min(f.h, m.y0 + m.h + 3); y += 1) for (let x = Math.max(0, m.x0 - 3); x < Math.min(f.w, m.x0 + m.w + 3); x += 1) {
    if (inM(x, y)) continue; let close = false; for (let dy = -2; dy <= 2 && !close; dy += 1) for (let dx = -2; dx <= 2 && !close; dx += 1) close = inM(x + dx, y + dy); if (!close) continue;
    ring += 1; const q = (y * f.w + x) * 3, r = f.rgb[q], g = f.rgb[q + 1], b = f.rgb[q + 2];
    // (truly its colour - not its own darker outline round it)
    let dm = Infinity; for (let k = 0; k < mk.share.length; k += 1) dm = Math.min(dm, Math.abs(r - mk.cols[3 * k]) + Math.abs(g - mk.cols[3 * k + 1]) + Math.abs(b - mk.cols[3 * k + 2]));
    if (dm <= 30 && r + g + b >= 3 * 90) like += 1;
  }
  return ring > 0 && like >= 0.08 * ring;
}

/** the thing by its own shape on his frame: moved to where most of it matches this frame (looked for round where it was, going on
 *  the way it was going), then the pixels in and just round that shape that are the thing's colours. Not there (under a third of it
 *  matches anywhere near) = null. */
export function byOwnShape(F0: Half, om: HalfMask, F: Half, cx: number, cy: number, mk: Makeup): { mask: HalfMask; dx: number; dy: number } | null {
  const pts: number[] = []; for (let y = 0; y < om.h; y += 1) for (let x = 0; x < om.w; x += 1) if (om.m[y * om.w + x]) pts.push(om.x0 + x, om.y0 + y);
  const st = Math.max(1, Math.round(pts.length / 2 / 500)) * 2, R = 10;
  let best = -1, bdx = 0, bdy = 0;
  for (let dy = Math.round(cy) - R; dy <= Math.round(cy) + R; dy += 1) for (let dx = Math.round(cx) - R; dx <= Math.round(cx) + R; dx += 1) {
    let ok = 0, k = 0;
    for (let t = 0; t < pts.length; t += st) { k += 1; const X = pts[t] + dx, Y = pts[t + 1] + dy; if (X < 0 || Y < 0 || X >= F.w || Y >= F.h) continue; if (cdiff(F0.rgb, (pts[t + 1] * F0.w + pts[t]) * 3, F.rgb, (Y * F.w + X) * 3) <= 60) ok += 1; }
    const fr = ok / Math.max(1, k) - 0.002 * (Math.abs(dx - cx) + Math.abs(dy - cy)); if (fr > best) { best = fr; bdx = dx; bdy = dy; }
  }
  if (best < 0.33) return null;
  const D = 3, x0 = Math.max(0, om.x0 + bdx - D), y0 = Math.max(0, om.y0 + bdy - D), x1 = Math.min(F.w - 1, om.x0 + om.w - 1 + bdx + D), y1 = Math.min(F.h - 1, om.y0 + om.h - 1 + bdy + D);
  if (x1 < x0 || y1 < y0) return null;
  const inM = (X: number, Y: number) => { const x = X - om.x0, y = Y - om.y0; return x >= 0 && y >= 0 && x < om.w && y < om.h && om.m[y * om.w + x] === 1; };
  const w = x1 - x0 + 1, h = y1 - y0 + 1, px = new Uint8Array(F.w * F.h); let any = false;
  for (let Y = y0; Y <= y1; Y += 1) for (let X = x0; X <= x1; X += 1) {
    let near = false; for (let ey = -D; ey <= D && !near; ey += 1) for (let ex = -D; ex <= D && !near; ex += 1) near = inM(X - bdx + ex, Y - bdy + ey); if (!near) continue;
    const q = (Y * F.w + X) * 3, r = F.rgb[q], g = F.rgb[q + 1], b = F.rgb[q + 2];
    // (not the plain background round it - the sky, the sea or a blend of them - and not a black line lying over it: the thing.
    // Its light cap, its soft edge, a ribbon swinging are all it.)
    if (r + g + b < 3 * 90 && Math.max(r, g, b) - Math.min(r, g, b) < 30) continue;
    if (!outsideColour(r, g, b, mk)) { px[Y * F.w + X] = 1; any = true; }
  }
  void w; void h;
  const m = any ? maskOfPixels(px, F.w, F.h) : null;
  return m ? { mask: m, dx: bdx, dy: bdy } : null;
}

function overlap(a: HalfMask, b: HalfMask): number {
  let n = 0; const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h);
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) n += 1;
  return n;
}
function union(a: HalfMask, b: HalfMask): HalfMask {
  const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), w = Math.max(a.x0 + a.w, b.x0 + b.w) - x0, h = Math.max(a.y0 + a.h, b.y0 + b.h) - y0, m = new Uint8Array(w * h); let count = 0;
  for (const s of [a, b]) for (let y = 0; y < s.h; y += 1) for (let x = 0; x < s.w; x += 1) if (s.m[y * s.w + x]) { const q = (s.y0 + y - y0) * w + s.x0 + x - x0; if (!m[q]) { m[q] = 1; count += 1; } }
  return { x0, y0, w, h, m, count };
}

/** THE THING ON EVERY FRAME, from his frame outwards both ways: each frame from the one before (its pieces moved on); where that
 *  does not hold - it turned over, flipped, left and came back - found again by what it is made of. Not found = it is not there. */
export async function trackThing(load: (i: number) => Promise<Half>, own: number, ownMask: HalfMask, first: number, last: number, segOf: (i: number, f: Half) => Promise<Seg> | Seg = (_i, f) => segment(f), mkFixed?: Makeup): Promise<{ masks: Map<number, HalfMask>; lost: Set<number>; mk: Makeup }> {
  const masks = new Map<number, HalfMask>([[own, ownMask]]), lost = new Set<number>();
  // (mkFixed: followed again from a frame where HE put the box right - still the thing as it is on his own frame)
  const F0 = await load(own), S0 = await segOf(own, F0), mk = mkFixed ?? makeupOf(F0, S0, ownMask);
  const centre = (m: HalfMask) => { let sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { sx += x; sy += y; } return { x: m.x0 + sx / m.count, y: m.y0 + sy / m.count }; };
  // (Nov 30) a thing JOINED to more of its own colour - a boat's pole on the brown boat: no edge parts it from the boat, so following
  // it piece by piece runs off into the boat frame after frame. It is found by ITS OWN SHAPE on his frame instead: that shape put
  // where it fits best on this frame, and the thing's colours in it (a few pixels round it, for its little sway) - never from the
  // frame before, so it can never drift.
  const joined = joinedToOwnColour(F0, ownMask, mk);
  const run = async (dir: 1 | -1) => {
    let lastF = F0, lastS = S0, lastM = ownMask, gap = 0, ax = 0, ay = 0, vx = 0, vy = 0;
    for (let i = own + dir; dir > 0 ? i <= last : i >= first; i += dir) {
      const F = await load(i), S = await segOf(i, F);
      let got: HalfMask | null = null;
      if (joined) {
        const a = byOwnShape(F0, ownMask, F, ax + vx, ay + vy, mk);
        if (a) { vx = a.dx - ax; vy = a.dy - ay; ax = a.dx; ay = a.dy; masks.set(i, a.mask); lastF = F; lastS = S; lastM = a.mask; gap = 0; continue; }
      }
      // (its size goes by the last frame it was seen on: a thing far away is small, and it may turn its thin side)
      const was = lastM.count;
      if (gap === 0) { const r = stepThing(lastF, lastS, lastM, F, S, 40, was, mk); if (r.mask && r.mask.count >= 0.45 * was && r.mask.count <= 2.2 * was && r.cost <= 45) got = r.mask; }
      // (and the whole of it by what it is made of: where that group lies over what was followed, both together - so the thing
      // never shrinks frame by frame to the part that was easiest to follow)
      // (only when following it did not keep all of it: the look by what it is made of is the slow part)
      if (!got || got.count < 0.85 * was) {
        const g = findByMakeup(F, S, mk, centre(got ?? lastM), mk.count, gap === 0 ? 40 + 2 * Math.max(lastM.w, lastM.h) : Infinity, gap > 0);
        if (g && got) { if (overlap(got, g) >= 0.3 * got.count) got = union(got, g); }
        else if (g) got = g;
      }
      if (got) got = fillInside(F, got, mk);
      // (Nov 30) stored with its soft rim - its light cap, the blur on its edge: whatever just round it is not the background it
      // stands on (and not a black line). Followed on WITHOUT the rim, so the rim never creeps on frame after frame.
      if (got) { masks.set(i, withRim(F, got, mk)); lastF = F; lastS = S; lastM = got; gap = 0; } else { lost.add(i); gap += 1; }
    }
  };
  await run(1); await run(-1);
  return { masks, lost, mk };
}

/** the thing's full-size pixels on a picture: its half-size pixels, each full pixel kept only when it looks like its half pixel (no
 *  rim of the sky round it). flip = this picture is the mirror of the frame. In the picture's own pixels. */
export function fullMask(pic: Pic, hm: HalfMask, flip = false): { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] } {
  const W = pic.width, H = pic.height, d = pic.data;
  const lx0 = hm.x0 * 2, lx1 = Math.min(W - 1, (hm.x0 + hm.w) * 2 - 1), y0 = hm.y0 * 2, y1 = Math.min(H - 1, (hm.y0 + hm.h) * 2 - 1);
  const x0 = flip ? W - 1 - lx1 : lx0, w = Math.max(1, lx1 - lx0 + 1), h = Math.max(1, y1 - y0 + 1), mask = new Uint8Array(w * h);
  const look = (X: number, Y: number, c: number) => { const i = (Y * W + X) * 4, a = d[i + 3]; return (d[i + c] * a) / 255 + 255 - a; };
  let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const px = x0 + x, Y = y0 + y, LX = flip ? W - 1 - px : px; if (px < 0 || px >= W || Y >= H) continue;
    const hx = (LX >> 1) - hm.x0, hy = (Y >> 1) - hm.y0; if (hx < 0 || hy < 0 || hx >= hm.w || hy >= hm.h || !hm.m[hy * hm.w + hx]) continue;
    // (well inside it - all round it is it: taken whole, its eye and its stripes too)
    const inH = (a: number, b: number) => a >= 0 && b >= 0 && a < hm.w && b < hm.h && hm.m[b * hm.w + a] === 1;
    if (inH(hx - 1, hy) && inH(hx + 1, hy) && inH(hx, hy - 1) && inH(hx, hy + 1)) { mask[y * w + x] = 1; count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; continue; }
    // (at its edge: its half pixel - the 2 x 2 it was made of - must look like it)
    const bx = (LX >> 1) << 1, by = (Y >> 1) << 1; let diff = 0;
    for (let c = 0; c < 3; c += 1) { let m = 0, k = 0; for (let j = 0; j < 4; j += 1) { const xx = bx + (j & 1), yy = by + (j >> 1); if (xx < W && yy < H) { m += look(flip ? W - 1 - xx : xx, yy, c); k += 1; } } diff += Math.abs(look(px, Y, c) - m / Math.max(1, k)); }
    if (diff > 90) continue;
    mask[y * w + x] = 1; count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
  }
  return { x0, y0, w, h, mask, count, box: [x0 + Math.max(0, mx0), y0 + Math.max(0, my0), Math.max(1, mx1 - mx0 + 1), Math.max(1, my1 - my0 + 1)] };
}

/** THE STILL PLACE behind the thing (full size, RGBA): each pixel's middle value over frames where the thing is not on it and the
 *  pixel looks the same there (a still camera). Pixels never seen still are 0 in `ok` (then the gap is closed from around it). */
export function stillBehind(all: readonly { pic: Pic; hm: HalfMask | null }[], most = false): { data: Uint8ClampedArray; ok: Uint8Array; width: number; height: number; /** how many of the pictures show the same place (0 to 1) */ same: number } | null {
  // (Dec 3, Arthur's trampoline leg) ONLY PICTURES OF THE SAME PLACE: where the camera moved or the scene changed another spot lies there, and white
  // paper won over the grey shadow. Two pictures show the same place when most of what is drawn on them (not the empty paper) lies on the same spot.
  const alike = (p: Pic, q: Pic) => { if (p.width !== q.width || p.height !== q.height) return false; let n = 0, y = 0, m = 0; const light = (d: Pic["data"], i: number, c: number) => (d[i + c] * d[i + 3]) / 255 + 255 - d[i + 3];
    const look = (step: number) => { n = y = m = 0; for (let Y = step >> 1; Y < p.height; Y += step) for (let X = step >> 1; X < p.width; X += step) { const i = (Y * p.width + X) * 4; let a = 0, b = 0, e = 0; m += 1; for (let c = 0; c < 3; c += 1) { const u = light(p.data, i, c), v = light(q.data, i, c); a += u; b += v; e += Math.abs(u - v); } if (a > 735 && b > 735) continue; n += 1; if (e < 45) y += 1; } };
    look(7); if (n > 0 && y >= 0.75 * n) return true;
    // (white paper with hardly anything on it: who moves is most of what is drawn - the ground line lying on the same spot is enough)
    if (!most || n > 0.3 * m) return false; look(3); return n > 0 && y >= 0.07 * n; };
  const near = all.map((f) => all.filter((g) => g === f || alike(f.pic, g.pic))), frames = near.reduce((a, b) => (b.length > a.length ? b : a), near[0] ?? []);
  if (frames.length < 2) return null;
  const W = frames[0].pic.width, H = frames[0].pic.height; if (frames.some((f) => f.pic.width !== W || f.pic.height !== H)) return null;
  const hw = W >> 1, hh = H >> 1, n = frames.length;
  // (where the thing is on each, with 3 half pixels round it)
  const cover = frames.map(({ hm }) => {
    const c = new Uint8Array(hw * hh); if (!hm) return c; const R = 3, a = new Uint8Array(hw * hh);
    for (let y = 0; y < hm.h; y += 1) for (let x = 0; x < hm.w; x += 1) if (hm.m[y * hm.w + x]) { const Y = hm.y0 + y; for (let dx = -R; dx <= R; dx += 1) { const X = hm.x0 + x + dx; if (X >= 0 && X < hw && Y < hh) a[Y * hw + X] = 1; } }
    for (let y = 0; y < hh; y += 1) for (let x = 0; x < hw; x += 1) if (a[y * hw + x]) for (let dy = -R; dy <= R; dy += 1) { const Y = y + dy; if (Y >= 0 && Y < hh) c[Y * hw + x] = 1; }
    return c;
  });
  const out = new Uint8ClampedArray(W * H * 4), ok = new Uint8Array(W * H), sum = new Float32Array(n), idx = new Int32Array(n);
  for (let Y = 0; Y < H; Y += 1) for (let X = 0; X < W; X += 1) {
    const i = (Y * W + X) * 4, hq = Math.min(hh - 1, Y >> 1) * hw + Math.min(hw - 1, X >> 1); let k2 = 0, top = -1;
    for (let k = 0; k < n; k += 1) { if (cover[k][hq]) continue; const d = frames[k].pic.data, a = d[i + 3]; sum[k2] = ((d[i] + d[i + 1] + d[i + 2]) * a) / 255 + 3 * (255 - a); idx[k2] = k; if (sum[k2] > top) top = sum[k2]; k2 += 1; }
    // (seen, but never twice the same - the edge of someone who passes: its middle value, only for filling big holes: ok = 3)
    const middle = () => { if (!most || k2 < 2 || k2 < 0.5 * n) return; const o = Array.from({ length: k2 }, (_, k) => k).sort((a, b) => sum[a] - sum[b])[k2 >> 1], d = frames[idx[o]].pic.data; for (let c = 0; c < 4; c += 1) out[i + c] = d[i + c]; ok[Y * W + X] = 3; };
    if (k2 < 2) { middle(); continue; }
    // (big things, goneStill.ts: what most of the pictures show. The brightest would wipe out a thin ground line that is drawn a pixel higher on some frames)
    if (most) { const o = Array.from({ length: k2 }, (_, k) => k).sort((a, b) => sum[a] - sum[b]), v = sum[o[k2 >> 1]]; let c = 0; for (let k = 0; k < k2; k += 1) if (Math.abs(sum[k] - v) <= 45) c += 1; if (k2 < 0.25 * n) continue; if (c < 2 || c < 0.5 * k2) { middle(); continue; } const d = frames[idx[o[k2 >> 1]]].pic.data; for (let q = 0; q < 4; q += 1) out[i + q] = d[i + q]; ok[Y * W + X] = 1; continue; }
    // (something darker passing - a figure - is left out; the rest must agree: then that is the place)
    let lo = Infinity, hi = -Infinity, m = 0, c = 0;
    for (let k = 0; k < k2; k += 1) if (sum[k] >= top - 60) { if (sum[k] < lo) lo = sum[k]; if (sum[k] > hi) hi = sum[k]; m += sum[k]; c += 1; }
    if (c < 2 || hi - lo > 45) { middle(); continue; }
    m /= c; let best = -1, bd = Infinity; for (let k = 0; k < k2; k += 1) if (sum[k] >= top - 60) { const dd = Math.abs(sum[k] - m); if (dd < bd) { bd = dd; best = idx[k]; } }
    const d = frames[best].pic.data; out[i] = d[i]; out[i + 1] = d[i + 1]; out[i + 2] = d[i + 2]; out[i + 3] = d[i + 3]; ok[Y * W + X] = 1;
  }
  // (Dec 3, big objects) what the thing covers on all of them was never seen: completed from its surroundings (fillHole.ts), once for the whole clip - the same on every frame
  const gap = new Uint8Array(hw * hh), known = new Uint8Array(hw * hh), small = new Uint8Array(hw * hh * 3); let gaps = 0;
  for (let y = 0; y < hh; y += 1) for (let x = 0; x < hw; x += 1) { const q = y * hw + x; let a = 0; const v = [0, 0, 0]; for (let b = 0; b < 2; b += 1) for (let c = 0; c < 2; c += 1) { const k = (2 * y + b) * W + 2 * x + c; if (!ok[k]) continue; a += 1; for (let i = 0; i < 3; i += 1) v[i] += (out[4 * k + i] * out[4 * k + 3]) / 255 + 255 - out[4 * k + 3]; }
    if (a === 4) { known[q] = 1; for (let i = 0; i < 3; i += 1) small[3 * q + i] = v[i] / 4; } else if (cover.some((c) => c[q])) { gap[q] = 1; gaps += 1; } }
  const copy = most && gaps > 0 ? fillHole(small, hw, hh, gap, known) : null;
  if (copy) for (let q = 0; q < copy.length; q += 1) { const f = copy[q]; if (f < 0) continue; for (let b = 0; b < 2; b += 1) for (let c = 0; c < 2; c += 1) { const k = (2 * ((q / hw) | 0) + b) * W + 2 * (q % hw) + c, g = (2 * ((f / hw) | 0) + b) * W + 2 * (f % hw) + c; if (ok[k]) continue; for (let i = 0; i < 4; i += 1) out[4 * k + i] = out[4 * g + i]; ok[k] = 2; } }
  return { data: out, ok, width: W, height: H, same: frames.length / all.length };
}

/** (Dec 3, Arthur's trampoline leg) WHAT RUNS BEHIND IT IS JOINED UP: the ground line, the edge of a shadow. From every pixel of the hole rays go out
 *  both ways in 120 directions; where the two ends look the same, that is what is behind it. A line of the thing's own colour only counts when it runs on
 *  (a bit of the thing left at its edge does not). A LINE that goes in on one side and out on the other comes before the flat place on both sides of it. Where no two ends agree, and in the middle of a big thing, the smooth fill stays. */
function joinAcross(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, smooth: Uint8ClampedArray, b: { x0: number; y0: number; w: number; h: number }, isBack: (i: number) => boolean, someone?: (i: number) => boolean, ends?: readonly number[], far0 = 140): void {
  const W = pic.width, H = pic.height, d = pic.data, FAR = someone ? 260 : far0, RUN = 14, DIRS = 120, hole = new Uint8Array(b.w * b.h); let n = 0;
  for (let q = 0; q < hole.length; q += 1) if (smooth[q * 5 + 4]) { hole[q] = 1; n += 1; } if (!n) return;
  const at = (i: number, c: number) => (d[i + c] * d[i + 3]) / 255 + 255 - d[i + 3], inHole = (X: number, Y: number) => { const x = X - b.x0, y = Y - b.y0; return x >= 0 && y >= 0 && x < b.w && y < b.h && hole[y * b.w + x] === 1; };
  const apart = (i: number, j: number) => Math.abs(at(i, 0) - at(j, 0)) + Math.abs(at(i, 1) - at(j, 1)) + Math.abs(at(i, 2) - at(j, 2));
  // (is that end a line, running the way of the ray? something else lies close by on both sides of it)
  const isLine = (i: number, dx: number, dy: number): boolean => { const X = (i >> 2) % W, Y = ((i >> 2) / W) | 0; for (const s of [-1, 1]) { let other = false; for (let k = 4; k <= 16 && !other; k += 2) { const x = Math.round(X - s * k * dy), y = Math.round(Y + s * k * dx); if (x < 0 || y < 0 || x >= W || y >= H || inHole(x, y)) break; other = apart(i, (y * W + x) * 4) > 90; } if (!other) return false; } return true; };
  const sum = new Float32Array(b.w * b.h * 4), wgt = new Float32Array(b.w * b.h), line = new Uint8Array(b.w * b.h);
  // (every direction's lines are walked once across the hole: all the pixels of one stretch have the same two ends)
  for (let k = 0; k < DIRS; k += 1) {
    const dx = Math.cos((k * Math.PI) / DIRS), dy = Math.sin((k * Math.PI) / DIRS), flat = Math.abs(dx) >= Math.abs(dy), L = flat ? b.w : b.h, B = flat ? b.h : b.w, slope = flat ? dy / dx : dx / dy, top = Math.abs(Math.round((L - 1) * slope)), sgn = flat ? Math.sign(dx) || 1 : Math.sign(dy) || 1;
    // (only the stretches that someone's line really touches: quick)
    let hit: Uint8Array | null = null; if (ends) { hit = new Uint8Array(B + 2 * top + 4); for (let e = 0; e < ends.length; e += 2) { const t = flat ? ends[e] - b.x0 : ends[e + 1] - b.y0, u = flat ? ends[e + 1] - b.y0 : ends[e] - b.x0, s = u - Math.round(t * slope) + top; if (s >= 0 && s < hit.length && hit[s] < 2) hit[s] += 1; } }
    for (let s = -top; s < B + top; s += 1) {
      if (hit && !hit[s + top]) continue;
      const off = (t: number) => s + Math.round(t * slope), idx = (t: number): number => { const u = off(t), X = flat ? b.x0 + t : b.x0 + u, Y = flat ? b.y0 + u : b.y0 + t; return X < 0 || Y < 0 || X >= W || Y >= H ? -1 : Y * W + X; };
      const isHole = (t: number) => { const u = off(t); return t >= 0 && t < L && u >= 0 && u < B && hole[flat ? u * b.w + t : t * b.w + u] === 1; };
      // (the end: 2 beyond the hole, background - or the start of something that goes on for a while in that direction)
      const end = (t0: number, step: number): number => { const t = t0 + 2 * step, q = idx(t); if (q < 0 || isHole(t)) return -1; const i = 4 * q; if (isBack(i)) return i; for (let g = 3; g <= RUN; g += 3) { const r = idx(t + g * step); if (r < 0 || isHole(t + g * step) || apart(i, 4 * r) > 60) return -1; } return i; };
      for (let t = 0; t < L; t += 1) {
        if (!isHole(t)) continue; let e = t; while (isHole(e + 1)) e += 1; const from = t; t = e; if (e - from > FAR) continue;
        const i = end(from - 1, -1), j = i < 0 ? -1 : end(e + 1, 1); if (j < 0) continue; if (someone && !(someone(i) && someone(j))) continue; const a = apart(i, j); if (a > 45) continue;
        const l = isLine(i, sgn * dx, sgn * dy) && isLine(j, sgn * dx, sgn * dy) ? 1 : 0; if (someone && !l) continue; const far = (e - from + 5) / Math.max(Math.abs(dx), Math.abs(dy)), g = 1 / (1 + (a / 10) ** 2) / (far * far), r = (g * (d[i] * d[i + 3] + d[j] * d[j + 3])) / 510, gr = (g * (d[i + 1] * d[i + 3] + d[j + 1] * d[j + 3])) / 510, bl = (g * (d[i + 2] * d[i + 3] + d[j + 2] * d[j + 3])) / 510, al = (g * (d[i + 3] + d[j + 3])) / 2;
        for (let m = from; m <= e; m += 1) { const u = off(m), q = flat ? u * b.w + m : m * b.w + u; if (line[q] && !l) continue; if (l && !line[q]) { line[q] = 1; wgt[q] = 0; sum[q * 4] = sum[q * 4 + 1] = sum[q * 4 + 2] = sum[q * 4 + 3] = 0; }
          wgt[q] += g; sum[q * 4] += r; sum[q * 4 + 1] += gr; sum[q * 4 + 2] += bl; sum[q * 4 + 3] += al; }
      } } }
  for (let q = 0; q < hole.length; q += 1) { if (!hole[q] || !wgt[q]) continue; const a = sum[q * 4 + 3] / wgt[q]; for (let c = 0; c < 3; c += 1) smooth[q * 5 + c] = a > 0.5 ? Math.round(((sum[q * 4 + c] / wgt[q]) * 255) / a) : 0; smooth[q * 5 + 3] = Math.round(a); }
}

/** (Dec 3, big objects) SOMEONE BEHIND IT: the ball he holds in front of his body goes - the body line runs on through the place. What is no part of the
 *  clean place and ends at the hole on both sides is joined up, as a line. */
function joinSomeone(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, hm: HalfMask, flip: boolean, still: Still): void {
  const W = pic.width, H = pic.height, d = pic.data, E = 4, at = (X: number, Y: number) => { const x = X >> 1, y = Y >> 1, u = (flip ? (W - 1 - X) >> 1 : x) - hm.x0, v = y - hm.y0; return u >= 0 && v >= 0 && u < hm.w && v < hm.h && hm.m[v * hm.w + u] === 1; };
  const seen = (p: Uint8ClampedArray | Uint8Array, i: number, c: number) => (p[i + c] * p[i + 3]) / 255 + 255 - p[i + 3], someone = (i: number) => { const q = i >> 2, k = flip ? ((q / W) | 0) * W + W - 1 - (q % W) : q; if (!still.ok[k]) return false; let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(d, i, c) - seen(still.data, 4 * k, c)); return e > 120; };
  const hx0 = flip ? W - 2 * (hm.x0 + hm.w) : 2 * hm.x0, x0 = Math.max(0, hx0 - E), y0 = Math.max(0, 2 * hm.y0 - E), x1 = Math.min(W - 1, hx0 + 2 * hm.w + E), y1 = Math.min(H - 1, 2 * (hm.y0 + hm.h) + E), w = x1 - x0 + 1, h = y1 - y0 + 1;
  // (who touches the hole, and where: nothing to do when it is no one, or only on one spot)
  let n = 0, a0 = W, b0 = H, a1 = -1, b1 = -1; for (let Y = y0 + 2; Y <= y1 - 2; Y += 2) for (let X = x0 + 2; X <= x1 - 2; X += 2) if (!at(X, Y) && (at(X - 4, Y) || at(X + 4, Y) || at(X, Y - 4) || at(X, Y + 4)) && someone((Y * W + X) * 4)) { n += 1; a0 = Math.min(a0, X); a1 = Math.max(a1, X); b0 = Math.min(b0, Y); b1 = Math.max(b1, Y); }
  if (n < 4 || Math.max(a1 - a0, b1 - b0) < 24) return;
  const u0 = Math.max(x0, a0 - 8), v0 = Math.max(y0, b0 - 8), uw = Math.min(x1, a1 + 8) - u0 + 1, vh = Math.min(y1, b1 + 8) - v0 + 1, fill = new Uint8ClampedArray(uw * vh * 5); if (w < 8 || h < 8) return;
  for (let y = 0; y < vh; y += 1) for (let x = 0; x < uw; x += 1) if (at(u0 + x, v0 + y)) { const q = (y * uw + x) * 5; fill[q + 4] = 1; fill[q + 3] = 1; }
  const ends: number[] = []; for (let Y = Math.max(0, v0 - 3); Y < Math.min(H, v0 + vh + 3); Y += 1) for (let X = Math.max(0, u0 - 3); X < Math.min(W, u0 + uw + 3); X += 1) if (!at(X, Y) && (at(X - 4, Y) || at(X + 4, Y) || at(X, Y - 4) || at(X, Y + 4) || at(X - 3, Y - 3) || at(X + 3, Y + 3) || at(X - 3, Y + 3) || at(X + 3, Y - 3)) && someone((Y * W + X) * 4)) ends.push(X, Y);
  joinAcross(pic, fill, { x0: u0, y0: v0, w: uw, h: vh }, () => false, someone, ends);
  for (let y = 0; y < vh; y += 1) for (let x = 0; x < uw; x += 1) { const q = (y * uw + x) * 5; if (!fill[q + 4] || fill[q + 3] <= 1) continue; const i = ((v0 + y) * W + u0 + x) * 4; for (let c = 0; c < 4; c += 1) d[i + c] = fill[q + c]; }
}

/** (Dec 3 night, row 7d: "take a whole person out") his own ink is taken off as lines and closed from what lies round it; where the place behind him was SEEN on other pictures, and this picture is
 *  that place (the camera did not move), that comes back instead - a floor, a wall, the mat he stood on */
function manGoes(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, hm: HalfMask, flip: boolean, still: Still | null): number {
  const T0 = performance.now(), ms: number[] = [], tick = () => ms.push(Math.round(performance.now() - T0));
  const W = pic.width, H = pic.height, d = pic.data, R = 2, w = hm.w + 2 * R + 12, h = hm.h + 2 * R + 12, x0 = hm.x0 - R - 6, y0 = hm.y0 - R - 6, near = new Uint8Array(w * h);
  const grow = (r: number, v: number) => { for (let y = 0; y < hm.h; y += 1) for (let x = 0; x < hm.w; x += 1) if (hm.m[y * hm.w + x]) for (let b = -r; b <= r; b += 1) for (let a = -r; a <= r; a += 1) { const q = (y + R + 6 + b) * w + x + R + 6 + a; if (!near[q]) near[q] = v; } }; grow(R, 1); grow(R + 4, 2);
  let same = 0, all = 0; const fits = still !== null && still.width === W && still.height === H, look = (p: Uint8ClampedArray | Uint8Array, i: number, c: number) => (p[i + c] * p[i + 3]) / 255 + 255 - p[i + 3];
  // (the same place? told all over the picture, away from him: what is drawn there lies on the same spot)
  if (fits) for (let Y = 4; Y < H; Y += 5) for (let LX = 4; LX < W; LX += 5) { const k = Y * W + LX; if (!still.ok[k]) continue; const u = (LX >> 1) - x0, v = (Y >> 1) - y0; if (u >= 0 && v >= 0 && u < w && v < h && near[v * w + u]) continue; const i = 4 * (Y * W + (flip ? W - 1 - LX : LX)); let e = 0, pale = 0; for (let c = 0; c < 3; c += 1) { const p = look(d, i, c), q = look(still.data, 4 * k, c); e += Math.abs(p - q); pale += Math.min(p, q); } if (pale > 705) continue; all += 1; if (e < 70) same += 1; }
  const was = new Uint8ClampedArray(4 * 4 * w * h); for (let y = 0; y < 2 * h; y += 1) for (let x = 0; x < 2 * w; x += 1) { const LX = 2 * x0 + x, Y = 2 * y0 + y; if (LX < 0 || Y < 0 || LX >= W || Y >= H) continue; const i = 4 * (Y * W + (flip ? W - 1 - LX : LX)), q = 4 * (2 * y * w + x); for (let c = 0; c < 4; c += 1) was[q + c] = d[i + c]; }
  // (his colour: the middle one of his ink)
  const ink: number[][] = []; for (let y = 0; y < hm.h; y += 3) for (let x = 0; x < hm.w; x += 3) if (hm.m[y * hm.w + x]) { const q = 4 * (2 * (2 * (y + R + 6)) * w + 2 * (x + R + 6)); ink.push([0, 1, 2].map((c) => look(was, q, c))); } const his = ink.length ? [0, 1, 2].map((c) => ink.map((v) => v[c]).sort((p, q) => p - q)[ink.length >> 1]) : [0, 0, 0];
  tick(); const n = paintInk(pic as never, hm, null, flip, 0, null), w2 = 2 * w, h2 = 2 * h, place = (q: number): number => { const LX = 2 * x0 + (q % w2), Y = 2 * y0 + ((q / w2) | 0); return LX < 0 || Y < 0 || LX >= W || Y >= H ? -1 : 4 * (Y * W + (flip ? W - 1 - LX : LX)); };
  // (what is not him stays: more than 5 pixels from his ink, or a colour that is no mix of him and the place - the ball in his hands, a shadow on the floor)
  tick(); const core = new Uint8Array(w2 * h2); for (let y = 0; y < hm.h; y += 1) for (let x = 0; x < hm.w; x += 1) if (hm.m[y * hm.w + x]) { const X = 2 * (x + R + 6), Y = 2 * (y + R + 6); for (let b = -5; b <= 6; b += 1) for (let a = -5; a <= 6; a += 1) core[(Y + b) * w2 + X + a] = Math.max(core[(Y + b) * w2 + X + a], a >= 0 && b >= 0 && a < 2 && b < 2 ? 2 : 1); }
  const back = new Uint8Array(w2 * h2); for (let q = 0; q < back.length; q += 1) { const i = place(q); if (i < 0) continue; let same1 = true; for (let c = 0; c < 4; c += 1) if (d[i + c] !== was[4 * q + c]) same1 = false; if (same1) continue;
    let dot = 0, len = 1e-6; for (let c = 0; c < 3; c += 1) { const p = look(d, i, c); dot += (look(was, 4 * q, c) - p) * (his[c] - p); len += (his[c] - p) ** 2; } const t = Math.max(0, Math.min(1, dot / len)); let off = 0; for (let c = 0; c < 3; c += 1) { const p = look(d, i, c); off += Math.abs(look(was, 4 * q, c) - (p + (his[c] - p) * t)); }
    if (!core[q] || off > 90) back[q] = off > 90 && core[q] ? 2 : 1; }
  // (a few odd pixels at the edge of his line - left from an older colour - are no ball)
  { const seen = new Uint8Array(back.length); for (let q0 = 0; q0 < back.length; q0 += 1) { if (back[q0] !== 2 || seen[q0]) continue; const all1 = [q0]; seen[q0] = 1; for (let k = 0; k < all1.length; k += 1) { const q = all1[k], x = q % w2; for (const z of [x ? q - 1 : -1, x < w2 - 1 ? q + 1 : -1, q - w2, q + w2]) if (z >= 0 && z < back.length && back[z] === 2 && !seen[z]) { seen[z] = 1; all1.push(z); } } if (all1.length < 150) for (const q of all1) back[q] = 0; } }
  for (let q = 0; q < back.length; q += 1) { if (!back[q]) continue; const i = place(q); for (let c = 0; c < 4; c += 1) d[i + c] = was[4 * q + c]; }
  // (the ground's line, a shadow, the ball: what runs behind him is joined up from both sides, the same way as when he rubs out a thing)
  // (only near something drawn that is not him: on empty paper there is nothing to join, and it took 2 minutes for a clip)
  const G = 16, gw = Math.ceil(w2 / G), gh = Math.ceil(h2 / G), other = new Uint8Array(gw * gh); for (let q = 0; q < core.length; q += 1) { if (core[q] && !back[q]) continue; const i = place(q); if (i >= 0 && look(d, i, 0) + look(d, i, 1) + look(d, i, 2) < 725) other[(((q / w2) | 0) / G | 0) * gw + ((q % w2) / G | 0)] = 1; }
  const close = new Uint8Array(gw * gh); for (let y = 0; y < gh; y += 1) for (let x = 0; x < gw; x += 1) if (other[y * gw + x]) for (let b = -5; b <= 5; b += 1) for (let a = -5; a <= 5; a += 1) if (x + a >= 0 && y + b >= 0 && x + a < gw && y + b < gh) close[(y + b) * gw + x + a] = 1;
  const joins = (q: number) => core[q] > 0 && !back[q] && close[(((q / w2) | 0) / G | 0) * gw + ((q % w2) / G | 0)] === 1 && place(q) >= 0;
  tick(); { let X0 = W, Y0 = H, X1 = -1, Y1 = -1; const real = (q: number) => place(q) >> 2; for (let q = 0; q < core.length; q += 1) if (joins(q)) { const X = real(q) % W, Y = (real(q) / W) | 0; X0 = Math.min(X0, X); X1 = Math.max(X1, X); Y0 = Math.min(Y0, Y); Y1 = Math.max(Y1, Y); }
    if (X1 > X0 && Y1 > Y0) { const bw = X1 - X0 + 1, bh = Y1 - Y0 + 1, smooth = new Uint8ClampedArray(bw * bh * 5); for (let q = 0; q < core.length; q += 1) if (joins(q)) { const i = place(q), z = 5 * ((((i >> 2) / W) | 0) - Y0) * bw + 5 * (((i >> 2) % W) - X0); for (let c = 0; c < 4; c += 1) smooth[z + c] = d[i + c]; smooth[z + 4] = 1; }
      joinAcross(pic, smooth, { x0: X0, y0: Y0, w: bw, h: bh }, (i) => Math.abs(look(d, i, 0) - his[0]) + Math.abs(look(d, i, 1) - his[1]) + Math.abs(look(d, i, 2) - his[2]) > 150, undefined, undefined, 220);
      for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const z = 5 * (y * bw + x); if (!smooth[z + 4]) continue; const i = 4 * ((Y0 + y) * W + X0 + x); for (let c = 0; c < 4; c += 1) d[i + c] = smooth[z + c]; } } }
  if (process.env.MF_DEBUG) tick(), console.log("man goes:", ms.join(), { fits, same, all }); if (!fits || (all > 60 && same < 0.9 * all)) return n;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (near[y * w + x] !== 1) continue; for (let v = 0; v < 2; v += 1) for (let u = 0; u < 2; u += 1) { const LX = 2 * (x0 + x) + u, Y = 2 * (y0 + y) + v; if (LX < 0 || Y < 0 || LX >= W || Y >= H) continue; const k = Y * W + LX, i = 4 * (Y * W + (flip ? W - 1 - LX : LX)); if (!still.ok[k]) continue;
    // (only what was HIS here, or the soft edge between him and the place: never the ball in his hands)
    const q = 4 * (2 * (2 * y + v) * w + 2 * x + u); let dot = 0, len = 1e-6; const g = [0, 0, 0]; for (let c = 0; c < 3; c += 1) { const p = look(still.data, 4 * k, c); g[c] = p; dot += (look(was, q, c) - p) * (his[c] - p); len += (his[c] - p) ** 2; } const t = Math.max(0, Math.min(1, dot / len)); let off = 0; for (let c = 0; c < 3; c += 1) off += Math.abs(look(was, q, c) - (g[c] + (his[c] - g[c]) * t)); if (off > 75) continue;
    for (let c = 0; c < 4; c += 1) d[i + c] = still.data[4 * k + c]; } }
  return Math.max(n, hm.count);
}

export type Still = { data: Uint8ClampedArray; ok: Uint8Array; width: number; height: number };
/** (Dec 4, cameraShift.ts) the clean place of HIS picture, slid onto a picture where the camera moved by sx, sy (full pixels). Not seen there = 0 in ok */
export function slideStill(st: Still, sx: number, sy: number): Still {
  const W = st.width, H = st.height, data = new Uint8ClampedArray(W * H * 4), ok = new Uint8Array(W * H), dx = Math.round(sx), dy = Math.round(sy);
  for (let y = 0; y < H; y += 1) { const Y = y - dy; if (Y < 0 || Y >= H) continue; const x0 = Math.max(0, dx), x1 = Math.min(W, W + dx); if (x1 <= x0) continue; data.set(st.data.subarray(4 * (Y * W + x0 - dx), 4 * (Y * W + x1 - dx)), 4 * (y * W + x0)); ok.set(st.ok.subarray(Y * W + x0 - dx, Y * W + x1 - dx), y * W + x0); }
  return { width: W, height: H, data, ok };
}
/** Is it a black or grey LINE (an arm), coloured as a line - or an area? (Dec 3, Arthur's claw joint: a grey disc, 24 pixels wide, was taken for a grey
 *  line because of its colour; the line painter found no line in it on some frames and it stayed grey.) */
export function isInk(tr: { /** (a black head) */ ink?: boolean; limb?: unknown; graph?: unknown; body?: unknown; label?: { dark: boolean } | null; mid: number }, own: HalfMask | null | undefined): boolean {
  if (tr.ink !== undefined) return tr.ink;
  if (own?.all) return false;   // (a still thing that goes)
  if (tr.limb || tr.graph || tr.body) return true; if (!tr.label?.dark) return false; if (tr.mid < 100 || !own) return true;
  // (thick = somewhere in it there are 5 half pixels of it on every side)
  for (let y = 5; y < own.h - 5; y += 1) for (let x = 5; x < own.w - 5; x += 1) { let all = true; for (let k = 0; k < 16 && all; k += 1) all = own.m[Math.round(y + 5 * Math.sin((k * Math.PI) / 8)) * own.w + Math.round(x + 5 * Math.cos((k * Math.PI) / 8))] === 1; if (all && own.m[y * own.w + x]) return false; }
  return true;
}

/** (Dec 4, Arthur rubbed out a line of text: thin black bits of the letters stayed as specks on every picture) LEFT-OVER BITS.
 *  The follower's mask is a little tight on thin parts, and the outline rule never takes black next to it (a stick figure there
 *  must stay). So it checks itself before it goes: a bit OUTSIDE the mask, in the thing's own colours (not the colours round it),
 *  that lies all within D pixels of the mask, is a bit of the thing - it goes, with its soft edge. Anything that goes on further
 *  out (a figure's arm, a ground line) is something else and stays. -> the mask with those bits (the same one when there are none) */
export function leftBits(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, all: { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] }, D = 12, zone?: { x0: number; y0: number; w: number; h: number; mask: Uint8Array } | null): typeof all & { own?: number[][]; round?: number[][] } {
  const W = pic.width, H = pic.height, d = pic.data, F = 2 * D + 8;
  const bx0 = zone ? Math.min(all.x0, zone.x0) : all.x0, by0 = zone ? Math.min(all.y0, zone.y0) : all.y0, bx1 = zone ? Math.max(all.x0 + all.w, zone.x0 + zone.w) - 1 : all.x0 + all.w - 1, by1 = zone ? Math.max(all.y0 + all.h, zone.y0 + zone.h) - 1 : all.y0 + all.h - 1;
  const x0 = Math.max(0, bx0 - F), y0 = Math.max(0, by0 - F), x1 = Math.min(W - 1, bx1 + F), y1 = Math.min(H - 1, by1 + F);
  const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w <= 0 || h <= 0 || all.count < 12) return all;
  const inA = new Uint8Array(w * h), inZ = new Uint8Array(w * h), dist = new Uint8Array(w * h);
  for (let y = 0; y < all.h; y += 1) for (let x = 0; x < all.w; x += 1) if (all.mask[y * all.w + x]) { const X = all.x0 + x - x0, Y = all.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) inA[Y * w + X] = 1; }
  let nZ = 0; if (zone) for (let y = 0; y < zone.h; y += 1) for (let x = 0; x < zone.w; x += 1) if (zone.mask[y * zone.w + x]) { const X = zone.x0 + x - x0, Y = zone.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) { inZ[Y * w + X] = 1; nZ += 1; } }
  // (how far from the mask - and from what he rubbed off, while that is believed - in thirds of a pixel: 3 straight, 4 slanted)
  const measure = (withZone: boolean) => { dist.fill(255); for (let q = 0; q < w * h; q += 1) if (inA[q] || (withZone && inZ[q])) dist[q] = 0;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; let v = dist[q];
      if (x) v = Math.min(v, dist[q - 1] + 3); if (y) v = Math.min(v, dist[q - w] + 3); if (x && y) v = Math.min(v, dist[q - w - 1] + 4); if (y && x + 1 < w) v = Math.min(v, dist[q - w + 1] + 4); dist[q] = v; }
    for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; let v = dist[q];
      if (x + 1 < w) v = Math.min(v, dist[q + 1] + 3); if (y + 1 < h) v = Math.min(v, dist[q + w] + 3); if (x + 1 < w && y + 1 < h) v = Math.min(v, dist[q + w + 1] + 4); if (x && y + 1 < h) v = Math.min(v, dist[q + w - 1] + 4); dist[q] = v; } };
  measure(nZ > 0);
  const seen = (q: number, c: number) => { const i = ((y0 + ((q / w) | 0)) * W + x0 + (q % w)) * 4, a = d[i + 3]; return (d[i + c] * a) / 255 + 255 - a; };
  // (its own colours and the colours round it, 512 kinds; a colour both have says nothing)
  const binOf = (q: number) => ((Math.min(255, seen(q, 0)) >> 5) << 6) | ((Math.min(255, seen(q, 1)) >> 5) << 3) | (Math.min(255, seen(q, 2)) >> 5);
  const inN = new Float64Array(512), outN = new Float64Array(512); let nIn = 0, nOut = 0;
  for (let q = 0; q < w * h; q += 1) { if (inA[q]) { inN[binOf(q)] += 1; nIn += 1; } else if (dist[q] > 6 * D && dist[q] <= 3 * F) { outN[binOf(q)] += 1; nOut += 1; } }
  if (!nIn || !nOut) return all;
  const pal = (N: Float64Array, n: number) => { const out: number[][] = []; for (let b = 0; b < 512; b += 1) if (N[b] >= 0.02 * n) out.push([((b >> 6) << 5) + 16, (((b >> 3) & 7) << 5) + 16, ((b & 7) << 5) + 16]); return out; };
  const near = (r: number, g: number, b: number, P: number[][]) => { let best = 1e9; for (const p of P) best = Math.min(best, Math.abs(r - p[0]) + Math.abs(g - p[1]) + Math.abs(b - p[2])); return best; };
  // (its own colours: what in the mask is NOT the colour round it - on a picture where only a few bits of it are left in its place,
  // those bits, not the paper they lie on)
  const round = pal(outN, nOut); if (!round.length) return all;
  const keyN = new Float64Array(512); let nKey = 0;
  for (let b = 0; b < 512; b += 1) if (inN[b] && near(((b >> 6) << 5) + 16, (((b >> 3) & 7) << 5) + 16, ((b & 7) << 5) + 16, round) > 60) { keyN[b] = inN[b]; nKey += inN[b]; }
  const own: number[][] = []; for (let b = 0; b < 512; b += 1) if (keyN[b] >= Math.max(5, 0.04 * nKey)) own.push([((b >> 6) << 5) + 16, (((b >> 3) & 7) << 5) + 16, ((b & 7) << 5) + 16]);
  if (!own.length) return all;
  const like = (q: number) => { const r = seen(q, 0), g = seen(q, 1), b = seen(q, 2), o = near(r, g, b, own); return o <= 60 && o < near(r, g, b, round); };
  // (what he rubbed off is believed on this picture only when the thing still stands there: most of that place still shows it.
  // Where it moved away - or someone else walks past that place - only the mask counts, as before)
  if (nZ) { let k = 0; for (let q = 0; q < w * h; q += 1) if (inZ[q] && (inA[q] || like(q))) k += 1; if (k < 0.5 * nZ) measure(false); }
  // (each bit: followed through its own colours; it stays when it reaches further out than D)
  const add = new Uint8Array(w * h), done = new Uint8Array(w * h), st: number[] = [], bit: number[] = [];
  for (let q0 = 0; q0 < w * h; q0 += 1) {
    if (inA[q0] || done[q0] || dist[q0] > 6 * D || !like(q0)) continue;
    let far = false, mid = false; bit.length = 0; done[q0] = 1; st.push(q0);
    while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; bit.push(q); if (dist[q] > 3 * D) mid = true; if (dist[q] > 6 * D || x === 0 || y === 0 || x === w - 1 || y === h - 1) far = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = ny * w + nx; if (done[k] || inA[k] || !like(k)) continue; done[k] = 1; st.push(k); } }
    // (a small bit a little further off - the dot of an i - goes too; a big one there is something else)
    if (!far && (!mid || bit.length <= Math.min(400, Math.max(30, 0.01 * all.count)))) for (const q of bit) add[q] = 1;
  }
  // (and its soft edge: a pixel next to a bit or to the mask that is not plainly the colour round it, nor something else's colour)
  const soft: number[] = [];
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const q = y * w + x; if (add[q] || inA[q]) continue; let by = false; for (let dy = -1; dy <= 1 && !by; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const k = q + dy * w + dx; if (add[k] || inA[k]) { by = true; break; } }
    if (!by) continue; const r = seen(q, 0), g = seen(q, 1), b = seen(q, 2), o = near(r, g, b, round);
    if (o > 24 && near(r, g, b, own) + o <= near(own[0][0], own[0][1], own[0][2], round) + 90 && !done[q]) soft.push(q); }
  for (const q of soft) add[q] = 1;
  let more = 0; for (let q = 0; q < w * h; q += 1) if (add[q]) more += 1;
  if (process.env.LB_DEBUG) console.log("leftBits", { own: own.length, round: round.length, more, mask: all.count });
  if (!more) return { ...all, own, round };
  const mask = new Uint8Array(w * h); let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let q = 0; q < w * h; q += 1) if (inA[q] || add[q]) { mask[q] = 1; count += 1; const x = q % w, y = (q / w) | 0; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
  return { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1], own, round };
}

/** (Dec 4, Arthur: "I don't want any of the specks") THE LOOK AFTER IT WENT. On the finished picture: a small blob still in the
 *  thing's own colours (leftBits found them) in the place it went from, or right by it, that goes on nowhere further out, is a speck
 *  of it - it is closed from the colours round it, layer by layer. Something that goes on further out (a figure in front of the place,
 *  his arm across it) is not a speck and stays. -> pixels closed */
export function closeSpecks(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, g: { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; own?: number[][]; round?: number[][] }, D = 12): number {
  const own = g.own, round = g.round; if (!own?.length || !round?.length || g.count < 12) return 0;
  const W = pic.width, H = pic.height, d = pic.data, F = 2 * D + 8;
  const x0 = Math.max(0, g.x0 - F), y0 = Math.max(0, g.y0 - F), x1 = Math.min(W - 1, g.x0 + g.w - 1 + F), y1 = Math.min(H - 1, g.y0 + g.h - 1 + F);
  const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w <= 0 || h <= 0) return 0;
  const dist = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) if (g.mask[y * g.w + x]) { const X = g.x0 + x - x0, Y = g.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) dist[Y * w + X] = 0; }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; let v = dist[q];
    if (x) v = Math.min(v, dist[q - 1] + 3); if (y) v = Math.min(v, dist[q - w] + 3); if (x && y) v = Math.min(v, dist[q - w - 1] + 4); if (y && x + 1 < w) v = Math.min(v, dist[q - w + 1] + 4); dist[q] = v; }
  for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; let v = dist[q];
    if (x + 1 < w) v = Math.min(v, dist[q + 1] + 3); if (y + 1 < h) v = Math.min(v, dist[q + w] + 3); if (x + 1 < w && y + 1 < h) v = Math.min(v, dist[q + w + 1] + 4); if (x && y + 1 < h) v = Math.min(v, dist[q + w - 1] + 4); dist[q] = v; }
  const at = (q: number) => 4 * ((y0 + ((q / w) | 0)) * W + x0 + (q % w));
  const seen = (q: number, c: number) => { const i = at(q), a = d[i + 3]; return (d[i + c] * a) / 255 + 255 - a; };
  const near = (r: number, gg: number, b: number, P: number[][]) => { let best = 1e9; for (const p of P) best = Math.min(best, Math.abs(r - p[0]) + Math.abs(gg - p[1]) + Math.abs(b - p[2])); return best; };
  const like = (q: number) => { const r = seen(q, 0), gg = seen(q, 1), b = seen(q, 2), o = near(r, gg, b, own); return o <= 60 && o < near(r, gg, b, round); };
  const wait = new Uint8Array(w * h), done = new Uint8Array(w * h), st: number[] = [], bit: number[] = [];
  for (let q0 = 0; q0 < w * h; q0 += 1) {
    if (done[q0] || dist[q0] > 3 * D || !like(q0)) continue;
    let far = false; bit.length = 0; done[q0] = 1; st.push(q0);
    while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; bit.push(q); if (dist[q] > 6 * D || x === 0 || y === 0 || x === w - 1 || y === h - 1) far = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = ny * w + nx; if (done[k] || !like(k)) continue; done[k] = 1; st.push(k); } }
    // (a blob as big as half the thing is no speck: something stands there)
    if (!far && bit.length <= Math.max(400, 0.05 * g.count)) for (const q of bit) wait[q] = 1;
  }
  // (with its soft edge)
  const soft: number[] = [];
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const q = y * w + x; if (wait[q] || done[q]) continue; let by = false; for (let dy = -1; dy <= 1 && !by; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (wait[q + dy * w + dx]) { by = true; break; }
    if (by && near(seen(q, 0), seen(q, 1), seen(q, 2), round) > 24) soft.push(q); }
  for (const q of soft) wait[q] = 1;
  let left: number[] = []; for (let q = 0; q < w * h; q += 1) if (wait[q]) left.push(q);
  if (process.env.LB_DEBUG) console.log("closeSpecks", left.length);
  let n = 0;
  for (let pass = 0; pass < 60 && left.length; pass += 1) { const next: number[] = [], put: [number, number[]][] = [];
    for (const q of left) { const x = q % w, y = (q / w) | 0, s = [0, 0, 0, 0]; let m = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { if (!dx && !dy) continue; const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const k = yy * w + xx; if (wait[k]) continue; const j = at(k); for (let c = 0; c < 4; c += 1) s[c] += d[j + c]; m += 1; }
      if (m) put.push([q, s.map((v) => Math.round(v / m))]); else next.push(q); }
    for (const [q, v] of put) { const i = at(q); for (let c = 0; c < 4; c += 1) d[i + c] = v[c]; wait[q] = 0; n += 1; }
    if (!put.length) break; left = next; }
  return n;
}

/** (Dec 4) what he rubbed off on his picture (hm.zone, half size), on this picture in full pixels, one half pixel wider (its soft edge) */
function zoneOf(pic: { width: number; height: number }, hm: HalfMask, flip: boolean): { x0: number; y0: number; w: number; h: number; mask: Uint8Array } | null {
  const z = hm.zone; if (!z) return null; const W = pic.width, H = pic.height, G = 1;
  const lx0 = Math.max(0, 2 * (z.x0 - G)), lx1 = Math.min(W - 1, 2 * (z.x0 + z.w + G) - 1), y0 = Math.max(0, 2 * (z.y0 - G)), y1 = Math.min(H - 1, 2 * (z.y0 + z.h + G) - 1);
  if (lx1 < lx0 || y1 < y0) return null; const x0 = flip ? W - 1 - lx1 : lx0, w = lx1 - lx0 + 1, h = y1 - y0 + 1, mask = new Uint8Array(w * h);
  const on = (u: number, v: number) => { for (let b = -G; b <= G; b += 1) for (let a = -G; a <= G; a += 1) { const uu = u + a - z.x0, vv = v + b - z.y0; if (uu >= 0 && vv >= 0 && uu < z.w && vv < z.h && z.m[vv * z.w + uu]) return true; } return false; };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const P = x0 + x, LX = flip ? W - 1 - P : P; if (on(LX >> 1, (y0 + y) >> 1)) mask[y * w + x] = 1; }
  return { x0, y0, w, h, mask };
}

/** (NOT USED - Dec 4 15:10: too strict, it measured the thing's own edge; kept for a later, wider ring) (Dec 4, an unseen clip: boxes carried by a man who bends - the place "behind" them, made from other pictures, showed his head there)
 *  Does the still place show what THIS picture shows right round the thing (2 to 8 pixels off it)? Only then is it believed for the
 *  whole hole; else the careful way (applyTracked's own check, tile by tile, and a smooth close). */
function stillFits(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, hm: HalfMask, flip: boolean, still: Still): boolean {
  const W = pic.width, H = pic.height, d = pic.data, R = 4, inH = (u: number, v: number) => u >= 0 && v >= 0 && u < hm.w && v < hm.h && hm.m[v * hm.w + u] === 1;
  let n = 0, ok = 0;
  for (let v = -R; v < hm.h + R; v += 1) for (let u = -R; u < hm.w + R; u += 1) {
    if (inH(u, v)) continue; let near = false; for (let b = -R; b <= R && !near; b += 1) for (let a = -R; a <= R; a += 1) if (Math.abs(a) + Math.abs(b) >= 1 && inH(u + a, v + b)) { near = true; break; }
    if (!near) continue; const LX = 2 * (hm.x0 + u), Y = 2 * (hm.y0 + v); if (LX < 0 || Y < 0 || LX >= W || Y >= H) continue;
    const k = Y * W + LX, i = 4 * (Y * W + (flip ? W - 1 - LX : LX)); if (!still.ok[k]) continue;
    const at = (p: Uint8ClampedArray | Uint8Array, j: number, c: number) => (p[j + c] * p[j + 3]) / 255 + 255 - p[j + 3];
    let e = 0, light = 0; for (let c = 0; c < 3; c += 1) { const x = at(still.data, 4 * k, c), y = at(d, i, c); e += Math.abs(x - y); light = Math.max(light, 255 - Math.min(x, y)); }
    if (light < 10) continue; n += 1; if (e < 45) ok += 1; }
  return n < 20 || ok >= 0.85 * n;
}

/** (Dec 4, Arthur: "it's pixelated"; his robot: a row of red dots spilled onto the neck past the chest's black outline) EDGE SNAP.
 *  Meta's mask is a coarse grid; at its edge the DRAWING's own lines decide: a light pixel near the mask's edge that can only be
 *  reached from the thing's inside by crossing a dark line is not the thing, and is left out. Inside parts and dark lines stay as
 *  they were. -> the mask, snapped */
export function snapToLines<T extends { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number }>(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, f: T, B = 4): T {
  const { w, h, mask } = f, W = pic.width, d = pic.data; if (f.count < 50) return f;
  const dark = (q: number) => { const X = f.x0 + (q % w), Y = f.y0 + ((q / w) | 0), i = 4 * (Y * W + X), a = d[i + 3] / 255, r = d[i] * a + 255 * (1 - a), g = d[i + 1] * a + 255 * (1 - a), b = d[i + 2] * a + 255 * (1 - a); return r + g + b < 3 * 90 && Math.max(r, g, b) - Math.min(r, g, b) < 60; };
  // (how deep inside the mask: 0 at its edge)
  const depth = new Uint8Array(w * h);
  for (let q = 0; q < w * h; q += 1) depth[q] = mask[q] ? 255 : 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!depth[q]) continue; let v = depth[q]; v = Math.min(v, x ? depth[q - 1] + 1 : 1, y ? depth[q - w] + 1 : 1); depth[q] = v; }
  for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; if (!depth[q]) continue; let v = depth[q]; v = Math.min(v, x + 1 < w ? depth[q + 1] + 1 : 1, y + 1 < h ? depth[q + w] + 1 : 1); depth[q] = v; }
  // (from the thing's inside, through its own light pixels, never across a dark line)
  const seen = new Uint8Array(w * h), st: number[] = [];
  for (let q = 0; q < w * h; q += 1) if (depth[q] > B && !dark(q)) { seen[q] = 1; st.push(q); }
  if (!st.length) return f;
  while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0;
    for (const k of [x > 0 ? q - 1 : -1, x + 1 < w ? q + 1 : -1, y > 0 ? q - w : -1, y + 1 < h ? q + w : -1]) { if (k < 0 || seen[k] || !mask[k] || dark(k)) continue; seen[k] = 1; st.push(k); } }
  const out = mask.slice(); let n = 0, cut = 0;
  for (let q = 0; q < w * h; q += 1) { if (!out[q]) continue; if (depth[q] <= B && !seen[q] && !dark(q)) { out[q] = 0; cut += 1; } else n += 1; }
  if (!cut || n < 0.5 * f.count) return f;
  return { ...f, mask: out, count: n };
}

/** THE EDIT on one picture, on the thing's own pixels there (hm = where it is on this frame). to = new colour (mid = its middle
 *  lightness on his frame, its light and dark kept); fade = more see-through by that much; grow = [times, ax, ay]; none = it goes.
 *  What is behind it comes from the still place where that is seen, else is closed smoothly from around it. -> pixels changed */
export function applyTracked(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, hm: HalfMask, edit: { to: readonly number[] | null; mid: number; fade?: number; grow?: readonly number[]; mk?: Makeup; ink?: boolean; /** (Dec 6) the one path: the change is decided at full size on the picture's own pixels (putThing.ts) */ one?: boolean; /** moved, bigger, turned (movePlace.ts) */ place?: PlaceHere; /** (Dec 8) what is behind it on this picture, from the pictures nearest in time (fillBehind.ts) */ behind?: Behind | null; /** (Dec 8) his exact shape laid on this picture (shapeClip.ts) */ clip?: Clip | null }, flip: boolean, still: Still | null): number {
  const W = pic.width, H = pic.height, d = pic.data;
  // (Dec 6) THE ONE PATH'S PUT: recolour and take-off of a thing Meta followed are made by putThing.ts - one rule, at full size. Everything below is the older put.
  if (isOnePut(hm, edit)) return putThing(pic, hm, edit.to, flip, still, hm.only, undefined, edit.behind, edit.clip);
  if (edit.place) { const { place, ...rest } = edit; return placeThing(pic, hm, place, flip, still, hm.all && still ? null : fullMask(pic, hm, flip), () => applyTracked(pic, hm, { ...rest, to: null }, flip, still)); }
  if (hm.all && !edit.to && !edit.fade && !edit.grow && still && still.width === W && still.height === H) { let n = 0;
    // (Dec 4, Arthur's rubbed-out text: specks) the place is first checked for bits of it the mask left at its edge (leftBits)
    const px0 = flip ? Math.max(0, W - 2 * (hm.x0 + hm.w)) : 2 * hm.x0, pw = Math.max(1, Math.min(W, px0 + 2 * hm.w) - px0), ph = Math.max(1, Math.min(H, 2 * (hm.y0 + hm.h)) - 2 * hm.y0), pm = new Uint8Array(pw * ph); let pc = 0;
    for (let y = 0; y < ph; y += 1) for (let x = 0; x < pw; x += 1) { const P = px0 + x, LX = flip ? W - 1 - P : P, u = (LX >> 1) - hm.x0, v = ((2 * hm.y0 + y) >> 1) - hm.y0; if (u >= 0 && v >= 0 && u < hm.w && v < hm.h && hm.m[v * hm.w + u]) { pm[y * pw + x] = 1; pc += 1; } }
    const g = leftBits(pic, { x0: px0, y0: 2 * hm.y0, w: pw, h: ph, mask: pm, count: pc, box: [px0, 2 * hm.y0, pw, ph] }, 12, zoneOf(pic, hm, flip));
    // (Dec 5, the PM's app test: his hat rubbed out on every frame, and on 43 frames a BLUE smear was put where it was - "what is behind it"
    // was taken from other frames, where his head stood on that spot.) A THIN thing (a line, a hat brim, text) has the paper right on both
    // sides of it on THIS picture: each of its pixels takes the lighter of its nearest outside neighbours up, down, left and right.
    // A thick thing keeps the still place from the other frames (what was behind a big object).
    let edge = 0; for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) { if (!g.mask[y * g.w + x]) continue; if (x === 0 || y === 0 || x === g.w - 1 || y === g.h - 1 || !g.mask[(y - 1) * g.w + x] || !g.mask[(y + 1) * g.w + x] || !g.mask[y * g.w + x - 1] || !g.mask[y * g.w + x + 1]) edge += 1; }
    const thick = edge ? (2 * g.count) / edge : 0;
    if (g.count && thick <= 16) {
      const src = new Uint8ClampedArray(d.length ? d : []); const L = Math.ceil(3 * thick + 4);
      const inG = (P: number, Y: number) => { const x = P - g.x0, y = Y - g.y0; return x >= 0 && y >= 0 && x < g.w && y < g.h && g.mask[y * g.w + x] === 1; };
      // (Dec 5, same test, bowing frames: the hat touches his head and Meta's coarse mask lay over the head's edge - part of the head went.)
      // Rubbing out a thing takes ITS pixels: its own colour and the soft edge between it and the paper - never a pixel of another colour.
      const rs: number[] = [], gs: number[] = [], bs: number[] = [];
      for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) { if (!g.mask[y * g.w + x]) continue; const P = g.x0 + x, Y = g.y0 + y; if (P >= W || Y >= H) continue; const i = 4 * (Y * W + P); if (d[i + 3] < 128 || (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235)) continue; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
      const mid = (a: number[]) => (a.length ? a.sort((u, v) => u - v)[a.length >> 1] : 0), tc = [mid(rs), mid(gs), mid(bs)];
      const its = (i: number) => { if (d[i + 3] < 30) return true; const v = [d[i] - tc[0], d[i + 1] - tc[1], d[i + 2] - tc[2]], w = [255 - tc[0], 255 - tc[1], 255 - tc[2]], ww = w[0] * w[0] + w[1] * w[1] + w[2] * w[2];
        const t = ww ? Math.max(0, Math.min(1, (v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / ww)) : 0; return Math.hypot(v[0] - t * w[0], v[1] - t * w[1], v[2] - t * w[2]) <= 70; };
      for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) { if (!g.mask[y * g.w + x]) continue; const P = g.x0 + x, Y = g.y0 + y; if (P >= W || Y >= H) continue; const i = 4 * (Y * W + P);
        if (rs.length >= 12 && !its(i)) continue;   // (another thing's pixel: it stays)
        let best = -1, bl = -1;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { for (let s2 = 1; s2 <= L; s2 += 1) { const XX = P + dx * s2, YY = Y + dy * s2; if (XX < 0 || YY < 0 || XX >= W || YY >= H) break; if (inG(XX, YY)) continue; const j = 4 * (YY * W + XX), a2 = src[j + 3], l = ((src[j] + src[j + 1] + src[j + 2]) * a2) / 255 + 3 * (255 - a2); if (l > bl) { bl = l; best = j; } break; } }
        if (best >= 0) { for (let c = 0; c < 4; c += 1) d[i + c] = src[best + c]; n += 1; continue; }
        const LX = flip ? W - 1 - P : P, k = Y * W + LX; if (!still.ok[k]) continue; for (let c = 0; c < 4; c += 1) d[i + c] = still.data[4 * k + c]; n += 1; }
    } else {
      // (Dec 5, found in Chrome: "Take the whole thing off" on a SPINNING figure's solid head left a thick black ring on many pictures. He
      // spins on one spot, so on most other frames his head stands right there: "what is behind it" there IS his head. A still pixel that
      // looks like the thing itself is not what is behind it: there the nearest real background beside it on this picture is taken.)
      const src = new Uint8ClampedArray(d), rs: number[] = [], gs: number[] = [], bs: number[] = [];
      for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) { if (!g.mask[y * g.w + x]) continue; const P = g.x0 + x, Y = g.y0 + y; if (P >= W || Y >= H) continue; const i = 4 * (Y * W + P); if (d[i + 3] < 128 || (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235)) continue; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
      const mid = (a: number[]) => (a.length ? a.sort((u, v) => u - v)[a.length >> 1] : 0), tc = [mid(rs), mid(gs), mid(bs)];
      const likeIt = (r: number, g2: number, b: number, a: number) => rs.length >= 12 && a >= 128 && Math.abs(r - tc[0]) + Math.abs(g2 - tc[1]) + Math.abs(b - tc[2]) <= 90;
      const inG = (P: number, Y: number) => { const x = P - g.x0, y = Y - g.y0; return x >= 0 && y >= 0 && x < g.w && y < g.h && g.mask[y * g.w + x] === 1; };
      // (its own colour or the soft blend between it and the paper: never what is behind it)
      // (Dec 5, in Chrome: a grey hatch over his hand where the head stood on most frames - the still place there is a blend of the head and the paper)
      const blendOf = (p: ArrayLike<number>, j: number) => { if (rs.length < 12) return false; const a2 = p[j + 3]; if (a2 < 30) return false; const v = [p[j] - tc[0], p[j + 1] - tc[1], p[j + 2] - tc[2]], w = [255 - tc[0], 255 - tc[1], 255 - tc[2]], ww = w[0] * w[0] + w[1] * w[1] + w[2] * w[2]; const t = ww ? Math.max(0, Math.min(1, (v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / ww)) : 0; return t < 0.92 && Math.hypot(v[0] - t * w[0], v[1] - t * w[1], v[2] - t * w[2]) <= 60; };
      const soft = (j: number) => { if (rs.length < 12) return false; const a2 = src[j + 3]; if (a2 < 30) return false; const v = [src[j] - tc[0], src[j + 1] - tc[1], src[j + 2] - tc[2]], w = [255 - tc[0], 255 - tc[1], 255 - tc[2]], ww = w[0] * w[0] + w[1] * w[1] + w[2] * w[2]; const t = ww ? Math.max(0, Math.min(1, (v[0] * w[0] + v[1] * w[1] + v[2] * w[2]) / ww)) : 0; return t < 0.92 && Math.hypot(v[0] - t * w[0], v[1] - t * w[1], v[2] - t * w[2]) <= 60; };
      for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) { if (!g.mask[y * g.w + x]) continue; const P = g.x0 + x, Y = g.y0 + y; if (P >= W || Y >= H) continue; const LX = flip ? W - 1 - P : P, k = Y * W + LX, i = 4 * (Y * W + P);
        if (still.ok[k] && !likeIt(still.data[4 * k], still.data[4 * k + 1], still.data[4 * k + 2], still.data[4 * k + 3]) && !blendOf(still.data, 4 * k)) { for (let c = 0; c < 4; c += 1) d[i + c] = still.data[4 * k + c]; n += 1; continue; }
        // (the nearest pixel outside the thing, up, down, left and right: the lightest of them - the paper, or the see-through page)
        let best = -1, bl = -1;
        for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) for (let s2 = 1; s2 <= 400; s2 += 1) { const XX = P + dx * s2, YY = Y + dy * s2; if (XX < 0 || YY < 0 || XX >= W || YY >= H) break; if (inG(XX, YY)) continue; const j = 4 * (YY * W + XX), a2 = src[j + 3]; if (soft(j)) continue; const l = ((src[j] + src[j + 1] + src[j + 2]) * a2) / 255 + 3 * (255 - a2); if (l > bl) { bl = l; best = j; } break; }
        if (best >= 0) { for (let c = 0; c < 4; c += 1) d[i + c] = src[best + c]; n += 1; } }
      // (and its soft edge just outside the mask - the grey blend between it and the paper: a dotted outline was left round the head)
      if (rs.length >= 12) { const R2 = 3, solid = (j: number) => Math.abs(src[j] - tc[0]) + Math.abs(src[j + 1] - tc[1]) + Math.abs(src[j + 2] - tc[2]) < 60 && src[j + 3] > 200;
        for (let y = -R2; y < g.h + R2; y += 1) for (let x = -R2; x < g.w + R2; x += 1) { const P = g.x0 + x, Y = g.y0 + y; if (P < 0 || Y < 0 || P >= W || Y >= H || inG(P, Y)) continue;
          let nearG = false; for (let dy = -R2; dy <= R2 && !nearG; dy += 1) for (let dx = -R2; dx <= R2; dx += 1) if (dx * dx + dy * dy <= R2 * R2 && inG(P + dx, Y + dy)) { nearG = true; break; }
          if (!nearG) continue; const i = 4 * (Y * W + P); if (!soft(i) || solid(i)) continue;   // (only the grey blend: a solid line touching it - his arm, his neck - stays)
          let best = -1, bl = -1;
          for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) for (let s2 = 1; s2 <= 12; s2 += 1) { const XX = P + dx * s2, YY = Y + dy * s2; if (XX < 0 || YY < 0 || XX >= W || YY >= H) break; if (inG(XX, YY)) break; const j = 4 * (YY * W + XX); if (soft(j)) continue; const a2 = d[j + 3], l = ((d[j] + d[j + 1] + d[j + 2]) * a2) / 255 + 3 * (255 - a2); if (l > bl) { bl = l; best = j; } break; }
          if (best >= 0) { for (let c = 0; c < 4; c += 1) d[i + c] = d[best + c]; n += 1; } }}
    }
    joinSomeone(pic, hm, flip, still); return n + closeSpecks(pic, g); }
  if (hm.man && !edit.to && !edit.fade && !edit.grow) return manGoes(pic, hm, flip, still);
  const f = snapToLines(pic, fullMask(pic, hm, flip));
  if (f.count < 12) return 0;
  if (edit.grow) return growShape(pic, withOutline(pic, f), edit.grow[0], edit.grow[1], edit.grow[2]);
  // (Dec 2) a black LINE (a stick figure's arm) gets his colour as a line
  if (process.env.INK_DEBUG) console.log("applyTracked ink?", Boolean(edit.ink), edit.to);
  if (edit.ink) return paintInk(pic as never, hm, edit.to, flip, edit.fade ?? 0, null);
  if (edit.to && !edit.fade) {
    // (a new colour: its own pixels, not its dark outline and stripes)
    const m = f.mask.slice(); let n = 0, dark = 0;
    for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) { const q = y * f.w + x; if (!m[q]) continue; const i = ((f.y0 + y) * W + f.x0 + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2]; if (r + g + b < 3 * 70 && Math.max(r, g, b) - Math.min(r, g, b) < 50) { m[q] = 0; if (d[i + 3] >= 128) dark += 1; } else n += 1; }
    // (Dec 5, the PM's own test: a stick figure's solid black head painted red stayed black on all 118 pictures - "couldn't make it
    // out".) Dark pixels were taken as the thing's outline, so a thing that IS black had nothing left to paint. A thing that is
    // (almost) all dark gets his colour the way a black line does.
    if (dark >= 12 && n < 0.2 * (n + dark)) return paintInk(pic as never, hm, edit.to, flip, 0, null);
    // (Dec 5, the PM's 400% check: a 1-pixel edge of the OLD colour stayed along every recoloured line - its soft, half see-through edge was
    // not in the mask.) The thing's old colour, read before painting: its soft edge round the painted part gets the new colour too.
    const oc = (() => { const rs: number[] = [], gs: number[] = [], bs: number[] = []; for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) { if (!m[y * f.w + x]) continue; const i = ((f.y0 + y) * W + f.x0 + x) * 4; if (d[i + 3] < 128) continue; rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]); }
      const md = (a: number[]) => a.sort((u, v) => u - v)[a.length >> 1]; return rs.length >= 12 ? [md(rs), md(gs), md(bs)] : null; })();
    let painted = n ? paintArea(pic, { x0: f.x0, y0: f.y0, w: f.w, h: f.h, mask: m }, edit.to, edit.mid) : 0;
    if (oc && n) { const E = 3, Hh = pic.data.length / 4 / W;
      for (let y = -E; y < f.h + E; y += 1) for (let x = -E; x < f.w + E; x += 1) {
        const X = f.x0 + x, Y = f.y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= Hh) continue; if (y >= 0 && x >= 0 && y < f.h && x < f.w && m[y * f.w + x]) continue;
        const i = (Y * W + X) * 4; if (d[i + 3] === 0 || Math.max(Math.abs(d[i] - oc[0]), Math.abs(d[i + 1] - oc[1]), Math.abs(d[i + 2] - oc[2])) > 60) continue;
        let near = false; for (let dy = -E; dy <= E && !near; dy += 1) for (let dx = -E; dx <= E; dx += 1) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < f.w && yy < f.h && m[yy * f.w + xx]) { near = true; break; } }
        if (!near) continue; d[i] = edit.to[0]; d[i + 1] = edit.to[1]; d[i + 2] = edit.to[2]; painted += 1; } }
    // (Nov 30 18:36, the white horse: a white thing is often SEE-THROUGH page inside its outline - nothing drawn there to recolour.
    // Its see-through inside - well inside the thing, never at its edge - gets his colour too, so the whole part turns his colour.)
    const R = 2;
    for (let y = R; y < f.h - R; y += 1) for (let x = R; x < f.w - R; x += 1) {
      const q = y * f.w + x; if (!f.mask[q]) continue; const i = ((f.y0 + y) * W + f.x0 + x) * 4; if (d[i + 3] >= 128) continue;
      let inside = true; for (let dy = -R; dy <= R && inside; dy += 1) for (let dx = -R; dx <= R; dx += 1) if (!f.mask[q + dy * f.w + dx]) { inside = false; break; }
      if (!inside) continue;
      const a = d[i + 3] / 255; d[i] = Math.round(edit.to[0] * (1 - a) + d[i] * a); d[i + 1] = Math.round(edit.to[1] * (1 - a) + d[i + 1] * a); d[i + 2] = Math.round(edit.to[2] * (1 - a) + d[i + 2] * a); d[i + 3] = 255; painted += 1;
    }
    return painted;
  }
  // (it goes, or it gets see-through: what is behind it, from the still place - else closed smoothly from around it)
  let all = withOutline(pic, f);
  // (Dec 4, Arthur rubbed out text: "it still has a few specks... I don't want any") the bits of it the mask left at its edge go too
  if (!edit.fade) all = leftBits(pic, all, 12, zoneOf(pic, hm, flip));
  // (Dec 3: a thin strip of it between two parts that were made out - the light middle of a leg - goes too, when it all goes)
  if (!edit.fade) { const m = all.mask, G = 4, add: number[] = [];
    for (let y = 0; y < all.h; y += 1) for (let x = 0; x < all.w; x += 1) { const q = y * all.w + x; if (m[q]) continue; let l = false, r2 = false, u = false, o = false;
      for (let k = 1; k <= G; k += 1) { if (x >= k && m[q - k]) l = true; if (x + k < all.w && m[q + k]) r2 = true; if (y >= k && m[q - k * all.w]) u = true; if (y + k < all.h && m[q + k * all.w]) o = true; } if ((l && r2) || (u && o)) add.push(q); }
    for (const q of add) { m[q] = 1; all.count += 1; } }
  const E = 4, bx0 = Math.max(0, all.x0 - E), by0 = Math.max(0, all.y0 - E), bw = Math.min(W - 1, all.x0 + all.w + E - 1) - bx0 + 1, bh = Math.min(H - 1, all.y0 + all.h + E - 1) - by0 + 1;
  // (the smooth fill is only made when the still place does not show all of what is behind it)
  const useStill = Boolean(still && still.width === W && still.height === H);
  // (the still place showing the thing itself - it never moved off that spot - is no place behind it)
  const sameAsHere = (k: number, i: number) => Math.abs(still!.data[k * 4] - d[i]) + Math.abs(still!.data[k * 4 + 1] - d[i + 1]) + Math.abs(still!.data[k * 4 + 2] - d[i + 2]) < 40 && Math.abs(still!.data[k * 4 + 3] - d[i + 3]) < 40;
  // (Dec 3, Arthur rubbed out a trampoline leg: white paper in the grey shadow, a grey smudge on another scene) THE STILL PLACE IS ONLY BELIEVED
  // WHERE IT SHOWS WHAT THIS PICTURE SHOWS RIGHT ROUND THE THING. It is made from pictures all over the clip: where the camera stood
  // somewhere else it shows another spot. ring = how far a pixel is from the thing, up to 12 pixels
  const RING = 12, TILE = 12, rx0 = Math.max(0, all.x0 - RING), ry0 = Math.max(0, all.y0 - RING), rw = Math.min(W - 1, all.x0 + all.w + RING - 1) - rx0 + 1, rh = Math.min(H - 1, all.y0 + all.h + RING - 1) - ry0 + 1;
  const ring = new Uint8Array(rw * rh).fill(RING + 1);
  for (let y = 0; y < all.h; y += 1) for (let x = 0; x < all.w; x += 1) if (all.mask[y * all.w + x]) { const X = all.x0 + x - rx0, Y = all.y0 + y - ry0; if (X >= 0 && Y >= 0 && X < rw && Y < rh) ring[Y * rw + X] = 0; }
  for (let y = 0; y < rh; y += 1) for (let x = 0; x < rw; x += 1) { const q = y * rw + x; if (x && ring[q - 1] + 1 < ring[q]) ring[q] = ring[q - 1] + 1; if (y && ring[q - rw] + 1 < ring[q]) ring[q] = ring[q - rw] + 1; }
  for (let y = rh - 1; y >= 0; y -= 1) for (let x = rw - 1; x >= 0; x -= 1) { const q = y * rw + x; if (x + 1 < rw && ring[q + 1] + 1 < ring[q]) ring[q] = ring[q + 1] + 1; if (y + 1 < rh && ring[q + rw] + 1 < ring[q]) ring[q] = ring[q + rw] + 1; }
  const seenAt = (p: Uint8ClampedArray | Uint8Array, i: number, c: number) => (p[i + c] * p[i + 3]) / 255 + 255 - p[i + 3];
  const tw = Math.ceil(rw / TILE), th = Math.ceil(rh / TILE), fitN = new Int32Array(tw * th), fitY = new Int32Array(tw * th);
  if (useStill) for (let y = 0; y < rh; y += 1) for (let x = 0; x < rw; x += 1) { const g = ring[y * rw + x]; if (g < 4 || g > RING) continue;
    const X = rx0 + x, Y = ry0 + y, k = Y * W + (flip ? W - 1 - X : X), i = (Y * W + X) * 4, u = ((y / TILE) | 0) * tw + ((x / TILE) | 0); if (!still!.ok[k] || still!.ok[k] === 3) continue;
    let e = 0, light = 0; for (let c = 0; c < 3; c += 1) { const a = seenAt(still!.data, k * 4, c), b = seenAt(d, i, c); e += Math.abs(a - b); light = Math.max(light, 255 - Math.min(a, b)); }
    if (light < 10) continue;   // (white paper on both says nothing)
    fitN[u] += 1; fitY[u] += e < 45 ? 1 : 0; }
  const fitTile = new Int8Array(tw * th).fill(-1), believed = (X: number, Y: number) => { const tx = ((X - rx0) / TILE) | 0, ty = ((Y - ry0) / TILE) | 0, u = ty * tw + tx;
    if (fitTile[u] < 0) { let n2 = 0, y2 = 0; for (let v = 1; v < Math.max(tw, th) && n2 < 40; v += 1) { n2 = 0; y2 = 0; for (let b = Math.max(0, ty - v); b <= Math.min(th - 1, ty + v); b += 1) for (let a = Math.max(0, tx - v); a <= Math.min(tw - 1, tx + v); a += 1) { n2 += fitN[b * tw + a]; y2 += fitY[b * tw + a]; } }
      fitTile[u] = n2 < 20 || y2 >= 0.8 * n2 ? 1 : 0; } return fitTile[u] === 1; };
  let needSmooth = !useStill;
  if (useStill) for (let y = 0; y < all.h && !needSmooth; y += 1) for (let x = 0; x < all.w; x += 1) if (all.mask[y * all.w + x]) { const X = all.x0 + x, Y = all.y0 + y, k = Y * W + (flip ? W - 1 - X : X); if (!still!.ok[k] || still!.ok[k] === 3 || (still!.ok[k] === 1 && sameAsHere(k, (Y * W + X) * 4)) || !believed(X, Y)) { needSmooth = true; break; } }
  let smooth: Uint8ClampedArray;
  if (needSmooth) {
    // (the smooth fill reaches 2 pixels round it: laid into this 4-pixel frame)
    // (Nov 30) filled only from the BACKGROUND round it on his frame - the sky, the sea: never from a bit of the thing left at its edge
    // (its light cap), which would run down the hole as stripes)
    const mkB = edit.mk, P = mkB?.out?.length ? 14 : 2;
    // (Dec 3: and anything else that is well off the thing and not its colour - the dark mat that comes down behind it on another picture)
    const isBack = mkB?.out?.length ? (i: number) => { const a = d[i + 3], r = (d[i] * a) / 255 + 255 - a, g = (d[i + 1] * a) / 255 + 255 - a, b = (d[i + 2] * a) / 255 + 255 - a; if (outsideColour(r, g, b, mkB)) return true;
      const X = (i >> 2) % W - rx0, Y = ((i >> 2) / W | 0) - ry0; return X >= 0 && Y >= 0 && X < rw && Y < rh && ring[Y * rw + X] > 6 && !likeThing(r, g, b, mkB, 50); } : undefined;
    const sm = behindOf(pic, all, isBack, P), sx0 = Math.max(0, all.x0 - P), sy0 = Math.max(0, all.y0 - P), sw = Math.min(W - 1, all.x0 + all.w + P - 1) - sx0 + 1, sh = Math.min(H - 1, all.y0 + all.h + P - 1) - sy0 + 1;
    smooth = new Uint8ClampedArray(bw * bh * 5);
    for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) { const a = (y * sw + x) * 5, X = sx0 + x - bx0, Y = sy0 + y - by0; if (!sm[a + 4] || X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const b = (Y * bw + X) * 5; for (let c = 0; c < 5; c += 1) smooth[b + c] = sm[a + c]; }
    if (isBack) joinAcross(pic, smooth, { x0: bx0, y0: by0, w: bw, h: bh }, isBack);
  } else {
    // (what is behind it is all in the still place: only where it lies, and 2 pixels round it)
    smooth = new Uint8ClampedArray(bw * bh * 5);
    for (let y = 0; y < all.h; y += 1) for (let x = 0; x < all.w; x += 1) if (all.mask[y * all.w + x]) for (let dy = -E; dy <= E; dy += 1) for (let dx = -E; dx <= E; dx += 1) { const X = all.x0 + x + dx - bx0, Y = all.y0 + y + dy - by0; if (X >= 0 && Y >= 0 && X < bw && Y < bh) smooth[(Y * bw + X) * 5 + 4] = 1; }
  }
  const t = edit.fade ?? 1; let n = 0;
  // (its middle colour, as it looks: a pixel just beside it that looks like neither it nor what is behind it - a stick figure's
  // black line, a red leg lying over it - is something else, and stays)
  let mr = 0, mg = 0, mb = 0, mn = 0;
  for (let y = 0; y < all.h; y += 1) for (let x = 0; x < all.w; x += 1) if (all.mask[y * all.w + x]) { const i = ((all.y0 + y) * W + all.x0 + x) * 4, a = d[i + 3]; mr += (d[i] * a) / 255 + 255 - a; mg += (d[i + 1] * a) / 255 + 255 - a; mb += (d[i + 2] * a) / 255 + 255 - a; mn += 1; }
  mr /= Math.max(1, mn); mg /= Math.max(1, mn); mb /= Math.max(1, mn);
  const inAll = (X: number, Y: number) => { const x = X - all.x0, y = Y - all.y0; return x >= 0 && y >= 0 && x < all.w && y < all.h && all.mask[y * all.w + x] === 1; };
  // (Nov 30) something of ANOTHER colour running into it from outside - a red figure's leg as he sits on the dolphin, a black arm
  // across it - lies over it and stays: followed in from where it is outside, through its own colour. A light cap the sky lies all
  // round is not reached and goes with the thing.)
  const lying = new Uint8Array(bw * bh);
  if (edit.mk) { const mk = edit.mk, st: number[] = [];
    const foreign = (i: number) => { const a = d[i + 3], r = (d[i] * a) / 255 + 255 - a, g = (d[i + 1] * a) / 255 + 255 - a, b = (d[i + 2] * a) / 255 + 255 - a;
      // (a COLOUR it never had on his frame - the red rider on a grey dolphin. Black and grey lines are looked after as before.)
      if (Math.max(r, g, b) - Math.min(r, g, b) < 40) return false;
      if (ownDark(r, g, b, mk) || outsideColour(r, g, b, mk) || likeThing(r, g, b, mk, 50)) return false;
      const ev = mk.every ?? []; for (let k = 0; k + 2 < ev.length; k += 3) if (Math.abs(r - ev[k]) + Math.abs(g - ev[k + 1]) + Math.abs(b - ev[k + 2]) <= 50) return false;
      return true; };
    // (only what goes on well away from it - at least 30 pixels of it more than 8 pixels off it: a figure's body and head. Its own
    // outline running along its edge is not something lying over it.)
    const M = 40, wx0 = Math.max(0, bx0 - M), wy0 = Math.max(0, by0 - M), ww = Math.min(W - 1, bx0 + bw - 1 + M) - wx0 + 1, wh = Math.min(H - 1, by0 + bh - 1 + M) - wy0 + 1;
    // (how far from it: within 8 pixels of it, or not - its own outline runs along it, a leg goes away from it)
    const nearA = new Uint8Array(ww * wh), tmp = new Uint8Array(ww * wh), R8 = 8;
    for (let y = 0; y < wh; y += 1) { let last = -1e9; for (let x = 0; x < ww; x += 1) { if (inAll(wx0 + x, wy0 + y)) last = x; if (x - last <= R8) tmp[y * ww + x] = 1; } last = 1e9; for (let x = ww - 1; x >= 0; x -= 1) { if (inAll(wx0 + x, wy0 + y)) last = x; if (last - x <= R8) tmp[y * ww + x] = 1; } }
    for (let x = 0; x < ww; x += 1) { let last = -1e9; for (let y = 0; y < wh; y += 1) { if (tmp[y * ww + x]) last = y; if (y - last <= R8) nearA[y * ww + x] = 1; } last = 1e9; for (let y = wh - 1; y >= 0; y -= 1) { if (tmp[y * ww + x]) last = y; if (last - y <= R8) nearA[y * ww + x] = 1; } }
    const comp = new Int32Array(ww * wh).fill(-1), isF = new Int8Array(ww * wh).fill(-1), far: number[] = [], cs: number[] = [];
    const fo = (k: number) => { if (isF[k] < 0) { const X = wx0 + (k % ww), Y = wy0 + ((k / ww) | 0); isF[k] = !inAll(X, Y) && foreign((Y * W + X) * 4) ? 1 : 0; } return isF[k] === 1; };
    // (looked at only from where something foreign touches it)
    const starts: number[] = [];
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const X = bx0 + x, Y = by0 + y; if (inAll(X, Y) || !(inAll(X - 1, Y) || inAll(X + 1, Y) || inAll(X, Y - 1) || inAll(X, Y + 1))) continue; const k = (Y - wy0) * ww + X - wx0; if (fo(k)) starts.push(k); }
    for (const q0 of starts) { if (comp[q0] >= 0) continue;
      const c = far.length; let n = 0; comp[q0] = c; cs.push(q0);
      while (cs.length) { const q = cs.pop()!, x = q % ww, y = (q / ww) | 0; if (!nearA[q]) n += 1;
        for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= ww || ny >= wh) continue; const k = ny * ww + nx; if (comp[k] >= 0 || !fo(k)) continue; comp[k] = c; cs.push(k); } }
      far.push(n); }
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const X = bx0 + x, Y = by0 + y; if (inAll(X, Y)) continue;
      if (!(inAll(X - 1, Y) || inAll(X + 1, Y) || inAll(X, Y - 1) || inAll(X, Y + 1))) continue;
      const c = comp[(Y - wy0) * ww + X - wx0]; if (c >= 0 && far[c] >= 30) { lying[y * bw + x] = 1; st.push(y * bw + x); } }
    while (st.length) { const q = st.pop()!, x = q % bw, y = (q / bw) | 0, i = ((by0 + y) * W + bx0 + x) * 4;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue; const k = ny * bw + nx; if (lying[k]) continue; const j = ((by0 + ny) * W + bx0 + nx) * 4;
        if (!inAll(bx0 + nx, by0 + ny) || !foreign(j) || Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]) > 90) continue; lying[k] = 1; st.push(k); } } }
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
    const q = (y * bw + x) * 5; if (!smooth[q + 4] || lying[y * bw + x]) continue;
    const X = bx0 + x, Y = by0 + y, i = (Y * W + X) * 4; let r = smooth[q], g = smooth[q + 1], b = smooth[q + 2], a = smooth[q + 3];
    if (useStill) { const sx = flip ? W - 1 - X : X, k = Y * W + sx; if (still!.ok[k] && still!.ok[k] !== 3 && (still!.ok[k] === 2 || !sameAsHere(k, i)) && believed(X, Y)) { r = still!.data[k * 4]; g = still!.data[k * 4 + 1]; b = still!.data[k * 4 + 2]; a = still!.data[k * 4 + 3]; } else if (!needSmooth) continue; }
    if (!inAll(X, Y)) {
      const pa = d[i + 3], pr = (d[i] * pa) / 255 + 255 - pa, pg = (d[i + 1] * pa) / 255 + 255 - pa, pb = (d[i + 2] * pa) / 255 + 255 - pa;
      const br = (r * a) / 255 + 255 - a, bg = (g * a) / 255 + 255 - a, bb = (b * a) / 255 + 255 - a;
      const span = Math.abs(mr - br) + Math.abs(mg - bg) + Math.abs(mb - bb), toThing = Math.abs(pr - mr) + Math.abs(pg - mg) + Math.abs(pb - mb), toBehind = Math.abs(pr - br) + Math.abs(pg - bg) + Math.abs(pb - bb);
      if (toThing > Math.max(60, 0.8 * span) && toBehind > Math.max(60, 0.8 * span)) continue;
    }
    const a0 = d[i + 3], a1 = a + (a0 - a) * (1 - t);
    for (let c = 0; c < 3; c += 1) { const v1 = c === 0 ? r : c === 1 ? g : b; d[i + c] = a1 > 0.5 ? Math.round(((d[i + c] * a0) * (1 - t) + (v1 * a) * t) / a1) : d[i + c]; }
    d[i + 3] = Math.round(a1); n += 1;
  }
  return n;
}

/** (Dec 2) A BLACK LINE gets a new colour (a stick figure's arm, its head): every pixel of the line - its soft edge too - becomes his
 *  colour by how much of the line it is (a half-covered edge pixel is half his colour, half what is behind it), so the line stays as
 *  clean and sharp as it was drawn. Only this part's own line: the body line it joins stays black. -> pixels changed */
const HEAL_CUTS = false;
export function paintInk(pic: Pic & { data: Uint8ClampedArray | Uint8Array }, hm: HalfMask, to: readonly number[] | null, flip: boolean, fade = 0, still: Still | null = null): number {
  const W = pic.width, H = pic.height, d = pic.data, f = fullMask(pic, hm, flip); if (f.count < 12) return 0;
  const E = 18, x0 = Math.max(0, f.x0 - E), y0 = Math.max(0, f.y0 - E), x1 = Math.min(W - 1, f.x0 + f.w - 1 + E), y1 = Math.min(H - 1, f.y0 + f.h - 1 + E), bw = x1 - x0 + 1, bh = y1 - y0 + 1, N = bw * bh;
  const at = (q: number) => ((y0 + ((q / bw) | 0)) * W + x0 + (q % bw)) * 4;
  const look = (i: number, c: number) => { const a = d[i + 3]; return (d[i + c] * a) / 255 + 255 - a; };
  const part = new Uint8Array(N); for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.mask[y * f.w + x]) { const X = f.x0 + x - x0, Y = f.y0 + y - y0; if (X >= 0 && Y >= 0 && X < bw && Y < bh) part[Y * bw + X] = 1; }
  // (the line's own colour: its darkest pixels)
  const lums: number[] = []; for (let q = 0; q < N; q += 1) if (part[q]) { const i = at(q); lums.push(look(i, 0) + look(i, 1) + look(i, 2)); }
  lums.sort((a, b) => a - b); const inkL = lums[Math.floor(lums.length * 0.2)] ?? 0; let ir = 0, ig = 0, ib = 0, inn = 0;
  for (let q = 0; q < N; q += 1) if (part[q]) { const i = at(q), L = look(i, 0) + look(i, 1) + look(i, 2); if (L <= inkL + 30) { ir += look(i, 0); ig += look(i, 1); ib += look(i, 2); inn += 1; } }
  const ink = [ir / Math.max(1, inn), ig / Math.max(1, inn), ib / Math.max(1, inn)];
  // (how far each pixel is from the part, up to 3)
  // (how far each pixel is from the part - a true round distance (3-4 chamfer), so a cut across a line comes out straight)
  const chamfer = (seed: (q: number) => boolean): Uint16Array => { const dd = new Uint16Array(N).fill(60000);
    for (let q = 0; q < N; q += 1) if (seed(q)) dd[q] = 0;
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; let v = dd[q]; if (!v) continue; if (x > 0) v = Math.min(v, dd[q - 1] + 3); if (y > 0) { v = Math.min(v, dd[q - bw] + 3); if (x > 0) v = Math.min(v, dd[q - bw - 1] + 4); if (x < bw - 1) v = Math.min(v, dd[q - bw + 1] + 4); } dd[q] = v; }
    for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; let v = dd[q]; if (!v) continue; if (x < bw - 1) v = Math.min(v, dd[q + 1] + 3); if (y < bh - 1) { v = Math.min(v, dd[q + bw] + 3); if (x < bw - 1) v = Math.min(v, dd[q + bw + 1] + 4); if (x > 0) v = Math.min(v, dd[q + bw - 1] + 4); } dd[q] = v; }
    return dd; };
  const D = to ? 3 : hm.tight ? 7 : 12, cut = new Uint8Array(N);
  const dist3 = chamfer((q) => part[q] === 1), dist = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) dist[q] = Math.min(255, Math.round(dist3[q] / 3));
  // (what is behind the line: the nearest clearly-not-line colour round it, carried in)
  // (bgA: is there anything behind it at all? A figure drawn on the empty see-through page has NOTHING behind it - taken off, it
  // leaves nothing, never a white patch. The white page itself (also where the editor shows it inside a closed shape) is nothing.)
  const L0 = ink[0] + ink[1] + ink[2], bg = new Float32Array(N * 3), bgA = new Float32Array(N), has = new Uint8Array(N), B: number[] = [];
  // (a dark but plain place - a grey mat - is what is behind too: the same all round, not the soft edge of a line)
  const flat = (q: number, L: number) => { const x = q % bw, y = (q / bw) | 0; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const i = at(Y * bw + X); if (Math.abs(look(i, 0) + look(i, 1) + look(i, 2) - L) > 36) return false; } return true; };
  for (let q = 0; q < N; q += 1) { if (dist[q] <= D) continue; const i = at(q), r = look(i, 0), g = look(i, 1), b = look(i, 2); if (r + g + b > L0 + 150 || Math.max(r, g, b) - Math.min(r, g, b) > 70 || (r + g + b > L0 + 100 && flat(q, r + g + b))) { bg[q * 3] = r; bg[q * 3 + 1] = g; bg[q * 3 + 2] = b; bgA[q] = r >= 228 && g >= 228 && b >= 228 ? 0 : d[i + 3]; has[q] = 1; B.push(q); } }
  // (taken off: where the place behind it is SEEN on other frames (the still place), that is what comes back)
  if (!to && still && still.width === W && still.height === H) for (let q = 0; q < N; q += 1) { if (dist[q] > D) continue; const X = x0 + (q % bw), Y = y0 + ((q / bw) | 0), k = Y * W + (flip ? W - 1 - X : X); if (!still.ok[k]) continue; const r = still.data[k * 4], g = still.data[k * 4 + 1], b = still.data[k * 4 + 2]; if (r + g + b > L0 + 110 || Math.max(r, g, b) - Math.min(r, g, b) > 70) { bg[q * 3] = r; bg[q * 3 + 1] = g; bg[q * 3 + 2] = b; bgA[q] = r >= 228 && g >= 228 && b >= 228 ? 0 : still.data[k * 4 + 3]; has[q] = 2; } }
  if (!B.length) return 0;
  // (what is behind, filled the way a careful hand would: from the two sides that AGREE - along the horizon, not across it - so a
  // straight line behind it (sky / sea, a wall's edge) stays straight; each pixel a smooth blend of those two sides)
  { const DIRS: [number, number][] = []; for (let a = 0; a < 8; a += 1) DIRS.push([Math.cos((a * Math.PI) / 8), Math.sin((a * Math.PI) / 8)]);
    const hit = (x: number, y: number, ux: number, uy: number): [number, number] => { for (let t = 1; t < 80; t += 1) { const X = Math.round(x + ux * t), Y = Math.round(y + uy * t); if (X < 0 || Y < 0 || X >= bw || Y >= bh) return [-1, 0]; const r2 = Y * bw + X; if (has[r2] === 1) return [r2, t]; } return [-1, 0]; };
    for (let q = 0; q < N; q += 1) { if (has[q] || dist[q] > D) continue; const x = q % bw, y = (q / bw) | 0;
      const cand: { diff: number; len: number; c: [number, number, number]; al: number }[] = [];
      for (const [ux, uy] of DIRS) { const [a, ta] = hit(x, y, ux, uy), [b, tb] = hit(x, y, -ux, -uy); if (a < 0 || b < 0) continue;
        const diff = Math.abs(bg[a * 3] - bg[b * 3]) + Math.abs(bg[a * 3 + 1] - bg[b * 3 + 1]) + Math.abs(bg[a * 3 + 2] - bg[b * 3 + 2]), f = ta / (ta + tb);
        cand.push({ diff, len: ta + tb, c: [bg[a * 3] * (1 - f) + bg[b * 3] * f, bg[a * 3 + 1] * (1 - f) + bg[b * 3 + 1] * f, bg[a * 3 + 2] * (1 - f) + bg[b * 3 + 2] * f], al: bgA[a] * (1 - f) + bgA[b] * f }); }
      if (!cand.length) { // (no two sides to go by: the nearest piece of background, any way)
        let bq = -1, bt = 1e9; for (const [ux, uy] of DIRS) for (const sg of [1, -1]) { const [a2, t2] = hit(x, y, ux * sg, uy * sg); if (a2 >= 0 && t2 < bt) { bt = t2; bq = a2; } }
        if (bq >= 0) { bg[q * 3] = bg[bq * 3]; bg[q * 3 + 1] = bg[bq * 3 + 1]; bg[q * 3 + 2] = bg[bq * 3 + 2]; bgA[q] = bgA[bq]; has[q] = 3; }
        continue; }
      const lo = Math.min(...cand.map((c) => c.diff)); let r = 0, g = 0, b = 0, al = 0, ws = 0;
      for (const c of cand) { if (c.diff > lo + 24) continue; const w = 1 / c.len; r += c.c[0] * w; g += c.c[1] * w; b += c.c[2] * w; al += c.al * w; ws += w; }
      bg[q * 3] = r / ws; bg[q * 3 + 1] = g / ws; bg[q * 3 + 2] = b / ws; bgA[q] = al / ws; has[q] = 3;
      // (light and colourless behind it = the page: nothing)
      if (bg[q * 3] >= 185 && bg[q * 3 + 1] >= 185 && bg[q * 3 + 2] >= 185 && Math.max(bg[q * 3], bg[q * 3 + 1], bg[q * 3 + 2]) - Math.min(bg[q * 3], bg[q * 3 + 1], bg[q * 3 + 2]) < 35) bgA[q] = 0; } }
  // (Dec 2) the other lines' own ink round it, as the line follower knows it (a real arm it crosses): that is never touched
  // (where another line crosses it: that line's own straight band, exactly, at full size - never touched)
  const inBand = (q: number) => { const ls = hm.lines; if (!ls?.length) return false; const X = x0 + (q % bw), Y = y0 + ((q / bw) | 0), LX = flip ? W - 1 - X : X, hx = (LX + 0.5) / 2, hy = (Y + 0.5) / 2;
    for (const [ax, ay, bx, by, hw] of ls) { const vx = bx - ax, vy = by - ay, L = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((hx - ax) * vx + (hy - ay) * vy) / L)); if (Math.hypot(hx - ax - t * vx, hy - ay - t * vy) <= hw) return true; } return false; };
  const keepAt = (q: number) => { const kp = hm.keep; if (!kp) return false; const X = x0 + (q % bw), Y = y0 + ((q / bw) | 0), LX = flip ? W - 1 - X : X, hx = (LX >> 1) - kp.x0, hy = (Y >> 1) - kp.y0; return hx >= 0 && hy >= 0 && hx < kp.w && hy < kp.h && kp.m[hy * kp.w + hx] === 1; };
  // (another line's own dark pixels next to it - the body it joins: its soft edge stays its own)
  const kOf = (q: number) => { const i = at(q), e = [ink[0] - bg[q * 3], ink[1] - bg[q * 3 + 1], ink[2] - bg[q * 3 + 2]], ee = e[0] * e[0] + e[1] * e[1] + e[2] * e[2]; if (ee < 900) return 0; const p = [look(i, 0) - bg[q * 3], look(i, 1) - bg[q * 3 + 1], look(i, 2) - bg[q * 3 + 2]]; return Math.max(0, Math.min(1, (p[0] * e[0] + p[1] * e[1] + p[2] * e[2]) / ee)); };
  // (light and colourless behind it - the page, or its own soft blur: nothing is behind it)
  for (let q = 0; q < N; q += 1) if (has[q] && bg[q * 3] >= 185 && bg[q * 3 + 1] >= 185 && bg[q * 3 + 2] >= 185 && Math.max(bg[q * 3], bg[q * 3 + 1], bg[q * 3 + 2]) - Math.min(bg[q * 3], bg[q * 3 + 1], bg[q * 3 + 2]) < 35) bgA[q] = 0;
  // (A SEE-THROUGH LAYER - most of what lies round it is empty: there is nothing behind the drawing anywhere. Taken off, it leaves
  // nothing - never a grey or white patch from a blur that happened to lie next to it.)
  { let clear = 0; for (const q of B) if (bgA[q] < 128) clear += 1; if (B.length && clear >= 0.4 * B.length) for (let q = 0; q < N; q += 1) if (has[q] && !(bgA[q] >= 128 && bg[q * 3] + bg[q * 3 + 1] + bg[q * 3 + 2] < 300)) bgA[q] = 0; }   // (a dark solid thing behind it - a mat, a car - IS something)
  // (how far each pixel is from the rest's own drawing: a pixel nearer to the rest than to the thing is the rest's - its line, its soft edge)
  const dKeep3 = new Uint16Array(N).fill(60000);
  // (only the rest's SOLID drawing is kept apart - a soft blur lying round the thing is the thing's own blur and goes with it)
  if (hm.keep) { const QK: number[] = [];
    // (solid = nearer the line's own darkness than the background's, by how it LOOKS - also far from the thing, where nothing was worked out)
    const lb: number[] = []; for (let k2 = 0; k2 < B.length; k2 += 7) lb.push(bg[B[k2] * 3] + bg[B[k2] * 3 + 1] + bg[B[k2] * 3 + 2]); lb.sort((a2, b2) => a2 - b2);
    const cutL = L0 + 0.5 * ((lb[lb.length >> 1] ?? 765) - L0);
    for (let q = 0; q < N; q += 1) { if (!keepAt(q) || part[q]) continue; const i = at(q); if (look(i, 0) + look(i, 1) + look(i, 2) <= cutL) { QK.push(q); } }
    if (process.env.INK_DEBUG) { let kc = 0, pc = 0; for (let q = 0; q < N; q += 1) { if (keepAt(q)) kc += 1; if (part[q]) pc += 1; } console.log("paintInk keep", { hm: hm.count, box: [hm.x0, hm.y0, hm.w, hm.h], lines: hm.lines?.length, keepPx: kc, part: pc, seeds: QK.length, cutL: Math.round(cutL), L0: Math.round(L0), D }); }
    const isSeed = new Uint8Array(N); for (const q of QK) isSeed[q] = 1; const dk3 = chamfer((q) => isSeed[q] === 1); for (let q = 0; q < N; q += 1) dKeep3[q] = dk3[q]; }
  const other = new Uint8Array(N); for (let q = 0; q < N; q += 1) if (!part[q] && dist[q] > (to ? 0 : 2) && kOf(q) >= 0.6) other[q] = 1;
  const inner = to ? chamfer((q) => part[q] !== 1) : new Uint16Array(N);   // (how deep inside the thing, x3)
  let n = 0;
  for (let q = 0; q < N; q += 1) {
    if (dist[q] > D) continue;
    const x = q % bw, y = (q / bw) | 0;
    if (hm.keep && !to && !fade) { if (dKeep3[q] <= dist3[q]) continue; }
    else if (!part[q]) { let mine = false, theirs = false; for (let dy = -D + 1; dy <= D - 1; dy += 1) for (let dx = -D + 1; dx <= D - 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const r = Y * bw + X; if (part[r]) mine = true; if (other[r]) theirs = true; } if (!mine || (theirs && dist[q] > 1)) continue; }
    // (taking a line off never takes another line's own ink - where it crosses or joins another line, that line stays whole)
    if (inBand(q)) continue;
    if (hm.keep && (to || fade) && !part[q] && keepAt(q) && kOf(q) >= 0.25) continue;
    // (Dec 3: the middle of a big black head in a dark cave - nothing to compare it with within 80 pixels - stayed a black dot) deep inside it, in its own ink: simply his colour
    if (to && !fade && part[q] && !has[q]) { const i = at(q); if (look(i, 0) + look(i, 1) + look(i, 2) <= L0 + (inner[q] <= 9 ? 45 : 90)) { for (let c = 0; c < 3; c += 1) d[i + c] = Math.round(to[c]); d[i + 3] = 255; n += 1; } continue; }
    const k = to || fade ? kOf(q) : 1; if (k < 0.04) continue;
    const i = at(q), a = d[i + 3];
    // (new colour: as much his colour as it was line; taken off: what is behind it - nothing, on an empty page; see-through: the line,
    // that much fainter)
    const T = to ?? ink, kk = to ? k * (1 - fade) : k * fade;
    if (!has[q]) continue;   // (what is behind it is not known: left exactly as it is - never a hole)
    // (Dec 4, Arthur: "it changes the surroundings of it". A head in a dark cave got red specks on the rock round it: the rock's own darker
    // spots looked like a bit of the line. Outside the thing itself only its soft edge gets the colour - 2 pixels - and only where what is
    // behind is clearly lighter than the line; in a dark place its edge simply stays as it was.)
    if (to && !part[q]) { const e0 = ink[0] - bg[q * 3], e1 = ink[1] - bg[q * 3 + 1], e2 = ink[2] - bg[q * 3 + 2]; if (dist[q] > 2 || e0 * e0 + e1 * e1 + e2 * e2 < 120 * 120) continue; }
    // (the same at the thing's own rim, which is only known to 2 pixels: a rim pixel that does not look like the line - the rock it
    // took in - stays as it was, unless it is the line's soft edge against something clearly lighter)
    if (to && part[q] && inner[q] <= 9) { const i2 = at(q), c0 = look(i2, 0) - ink[0], c1 = look(i2, 1) - ink[1], c2 = look(i2, 2) - ink[2], e0 = ink[0] - bg[q * 3], e1 = ink[1] - bg[q * 3 + 1], e2 = ink[2] - bg[q * 3 + 2];
      if (c0 * c0 + c1 * c1 + c2 * c2 > 45 * 45 && e0 * e0 + e1 * e1 + e2 * e2 < 120 * 120) continue; }
    if (bgA[q] < 128) { if (kk <= 0.004) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; } else { d[i] = Math.round(T[0]); d[i + 1] = Math.round(T[1]); d[i + 2] = Math.round(T[2]); d[i + 3] = Math.round(255 * kk); } }
    else { for (let c = 0; c < 3; c += 1) d[i + c] = Math.round(bg[q * 3 + c] + kk * (T[c] - bg[q * 3 + c])); d[i + 3] = 255; }
    n += 1; cut[q] = 1;
  }
  // (Dec 2) HEALED: a line taken off where it crossed or joined ANOTHER line (an extra arm across the real one) leaves that other line
  // cut. Its two cut ends - facing each other across the gap - are joined straight again, as thick and as dark as it is, as an artist
  // would redraw it. Only inside the place that was taken off.
  if (HEAL_CUTS && !to && !fade && hm.keep && n) {
    const inkNow = (q: number) => kOf(q) >= 0.55;
    const endPx: number[] = [];
    for (let q = 0; q < N; q += 1) { if (cut[q] || !inkNow(q)) continue; const x = q % bw, y = (q / bw) | 0; let touch = false; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < bw && Y < bh && cut[Y * bw + X]) { touch = true; break; } } if (touch) endPx.push(q); }
    const lab = new Int32Array(N).fill(-1), ends: { x: number; y: number; ux: number; uy: number; w: number }[] = [];
    for (const q0 of endPx) { if (lab[q0] >= 0) continue; const id = ends.length, st = [q0], mem: number[] = []; lab[q0] = id;
      while (st.length) { const q = st.pop()!; mem.push(q); const x = q % bw, y = (q / bw) | 0; for (const r of endPx) if (lab[r] < 0 && Math.abs((r % bw) - x) <= 2 && Math.abs(((r / bw) | 0) - y) <= 2) { lab[r] = id; st.push(r); } }
      let cx = 0, cy = 0; for (const q of mem) { cx += q % bw; cy += (q / bw) | 0; } cx /= mem.length; cy /= mem.length;
      let mx = 0, my = 0, mn = 0; for (let y = Math.max(0, Math.floor(cy - 16)); y <= Math.min(bh - 1, cy + 16); y += 1) for (let x = Math.max(0, Math.floor(cx - 16)); x <= Math.min(bw - 1, cx + 16); x += 1) { const dd = Math.hypot(x - cx, y - cy); if (dd < 6 || dd > 16) continue; const q = y * bw + x; if (!cut[q] && inkNow(q)) { mx += x; my += y; mn += 1; } }
      if (mn < 4 || mem.length < 2) { ends.push({ x: cx, y: cy, ux: 0, uy: 0, w: 0 }); continue; }
      mx /= mn; my /= mn; const L = Math.hypot(cx - mx, cy - my) || 1, ux = (cx - mx) / L, uy = (cy - my) / L;
      // (a real cut END: its own line runs straight back behind it - not the side of a body line it was joined to)
      let behind = 0; for (const t of [6, 12, 18, 24]) { const X = Math.round(cx - ux * t), Y = Math.round(cy - uy * t); if (X >= 0 && Y >= 0 && X < bw && Y < bh && !cut[Y * bw + X] && inkNow(Y * bw + X)) behind += 1; }
      ends.push({ x: cx, y: cy, ux, uy, w: behind >= 3 ? mem.length : 0 }); }
    const pairs: { i: number; j: number; sc: number }[] = [];
    for (let i = 0; i < ends.length; i += 1) for (let j = i + 1; j < ends.length; j += 1) { const a = ends[i], b = ends[j]; if (!a.w || !b.w) continue; const vx = b.x - a.x, vy = b.y - a.y, dist = Math.hypot(vx, vy); if (dist < 4 || dist > 160) continue;
      const ca = (a.ux * vx + a.uy * vy) / dist, cb = -(b.ux * vx + b.uy * vy) / dist; if (ca < 0.85 || cb < 0.85 || Math.abs(a.w - b.w) > 0.6 * Math.max(a.w, b.w)) continue; pairs.push({ i, j, sc: ca + cb - dist / 400 }); }
    pairs.sort((p1, p2) => p2.sc - p1.sc); const used2 = new Set<number>();
    for (const pr of pairs) { if (used2.has(pr.i) || used2.has(pr.j)) continue; used2.add(pr.i); used2.add(pr.j);
      const a = ends[pr.i], b = ends[pr.j], wd = (a.w + b.w) / 2, vx = b.x - a.x, vy = b.y - a.y, LL = vx * vx + vy * vy;
      for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - wd)); y <= Math.min(bh - 1, Math.ceil(Math.max(a.y, b.y) + wd)); y += 1) for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - wd)); x <= Math.min(bw - 1, Math.ceil(Math.max(a.x, b.x) + wd)); x += 1) {
        const q = y * bw + x; if (!cut[q]) continue; const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / LL)), dd = Math.hypot(x - a.x - t * vx, y - a.y - t * vy), al = Math.max(0, Math.min(1, wd / 2 + 0.5 - dd)); if (!al) continue;
        const i = at(q); for (let c = 0; c < 3; c += 1) d[i + c] = Math.round(d[i + c] + al * (ink[c] - d[i + c])); } }
  }
  return n;
}

/** the thing's middle lightness on his frame (its light and dark are kept when it gets a new colour) */
export function midOf(f: Half, m: HalfMask): number {
  let s = 0, k = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const q = ((m.y0 + y) * f.w + m.x0 + x) * 3, r = f.rgb[q], g = f.rgb[q + 1], b = f.rgb[q + 2]; if (r + g + b < 3 * 70) continue; s += (r + g + b) / 3; k += 1; }
  return k ? Math.round(s / k) : 128;
}
