// (Dec 9 night, Arthur: "whenever I erase something, there's flashes ... make erasing perfect")
// Measured on his tank clip, his antenna rubbed out (225 pictures): the antenna is a thin line that stands on a mount drawn in the SAME ink.
// Where the line was said to end was decided on every picture alone, by the follower's last pixels: on 74 pictures it ran 6 to 20 pixels
// into the mount - a bite out of the mount's top on one picture, none on the next. That is the flash.
// WHERE A LINE ENDS IS READ ON THE PICTURE: a line that runs into something clearly WIDER than itself, drawn in its own ink (a mount, a
// fist, a body), ends exactly where the widening begins - on every picture the same way, by the drawing itself:
//   - what the line's part holds of the wide thing is not the line: it is taken out (the bite; a wide thing that crosses the line stays whole);
//   - when his line meets such a wide thing on HIS OWN picture, it meets it on every picture: where the part stops short of it (the
//     follower let go 22 pixels above the mount on other pictures - a stump of antenna for a few pictures), it runs on up to it along
//     the line's own ink (no stump).
// "Clearly wider" = over twice the line's own width where it is widest on his picture (the antenna's thicker foot is still the antenna;
// two lines that run together are not wide).
// Only a take-off of a line followed on the
// pictures' own lines (lineStory.ts) is read this way. MF_LINE_END=0: as before.
import { readAhead } from "./readAhead.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

/** his line's part on one picture, ended where the drawing widens. `fill`: it runs on up to the wide thing (his own picture met one). `met`: it meets a wide thing here. */
type InkMap = { x0: number; y0: number; w: number; hh: number; isInk: Uint8Array; D: Int32Array; E: Int32Array; any: boolean };
/** the ink of a region of the picture: where it is, how deep every ink pixel lies in it (3 = one pixel straight, 4 = across a corner), and
 *  what of it is WIDER THAN THE LINE - ink that lies deeper than the line is wide (over twice the line's width), with all the ink that
 *  belongs to such a deep place (E > 0) */
function inkMap(h: Half, bx0: number, by0: number, bx1: number, by1: number, ink: readonly number[], thick: number): InkMap | null {
  const x0 = Math.max(0, bx0), y0 = Math.max(0, by0), x1 = Math.min(h.w, bx1), y1 = Math.min(h.h, by1), w = x1 - x0, hh = y1 - y0, N = w * hh;
  if (w <= 2 || hh <= 2) return null;
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = Math.max(1, vx * vx + vy * vy + vz * vz), isInk = new Uint8Array(N);
  for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { const q = 3 * ((y0 + y) * h.w + x0 + x), a = h.rgb[q] - 255, b = h.rgb[q + 1] - 255, c = h.rgb[q + 2] - 255, t = (a * vx + b * vy + c * vz) / n2, rx = a - t * vx, ry = b - t * vy, rz = c - t * vz; if (t >= 0.5 && rx * rx + ry * ry + rz * rz <= 36 * 36) isInk[y * w + x] = 1; }
  const BIG = 1 << 20, D = new Int32Array(N); for (let q = 0; q < N; q += 1) D[q] = isInk[q] ? BIG : 0;
  const lower = (q: number, x: number, y: number, dx: number, dy: number, c: number) => { const X = x + dx, Y = y + dy, v = (X < 0 || Y < 0 || X >= w || Y >= hh ? 0 : D[Y * w + X]) + c; if (v < D[q]) D[q] = v; };
  for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!D[q]) continue; lower(q, x, y, -1, 0, 3); lower(q, x, y, 0, -1, 3); lower(q, x, y, -1, -1, 4); lower(q, x, y, 1, -1, 4); }
  for (let y = hh - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; if (!D[q]) continue; lower(q, x, y, 1, 0, 3); lower(q, x, y, 0, 1, 3); lower(q, x, y, 1, 1, 4); lower(q, x, y, -1, 1, 4); }
  const need = 3 * (thick + 1), E = new Int32Array(N); let any = false;
  for (let q = 0; q < N; q += 1) if (D[q] >= need) { E[q] = D[q]; any = true; }
  if (any) { const raise = (q: number, x: number, y: number, dx: number, dy: number, c: number) => { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= hh) return; const v = E[Y * w + X] - c; if (v > E[q]) E[q] = v; };
    for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!isInk[q]) continue; raise(q, x, y, -1, 0, 3); raise(q, x, y, 0, -1, 3); raise(q, x, y, -1, -1, 4); raise(q, x, y, 1, -1, 4); }
    for (let y = hh - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; if (!isInk[q]) continue; raise(q, x, y, 1, 0, 3); raise(q, x, y, 0, 1, 3); raise(q, x, y, 1, 1, 4); raise(q, x, y, -1, 1, 4); } }
  return { x0, y0, w, hh, isInk, D, E, any };
}
/** how wide his line is drawn on a picture where it is widest, in half pixels: twice the depth of its ridge, less one (as jointPart.lineThick
 *  counts it). The widest tenth is left out (a bite into what it stands on is not the line): his antenna is thin above and twice as thick at its foot - both are the antenna. */
export function inkWidth(h: Half, p: HalfMask, ink: readonly number[]): number {
  const im = inkMap(h, p.x0 - 4, p.y0 - 4, p.x0 + p.w + 4, p.y0 + p.h + 4, ink, 1000); if (!im) return 1; const { x0, y0, w, hh, D } = im, ds: number[] = [];
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) { if (!p.m[v * p.w + u]) continue; const x = p.x0 + u - x0, y = p.y0 + v - y0; if (x < 1 || y < 1 || x >= w - 1 || y >= hh - 1) continue; const d = D[y * w + x]; if (!d) continue;
    let top = true; for (let dy = -1; dy <= 1 && top; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (D[(y + dy) * w + x + dx] > d) { top = false; break; } if (top) ds.push(Math.ceil(d / 3)); }
  if (ds.length < 4) return 1; ds.sort((a, b) => a - b); return Math.max(1, 2 * ds[Math.floor(0.9 * (ds.length - 1))] - 1);
}

export function lineEnd(h: Half, p: HalfMask, ink: readonly number[], thick: number, fill = false): { m: HalfMask; met: boolean } {
  const same = { m: p, met: false };
  if (p.count < 12 || thick < 1) return same;
  const reach = fill ? 8 * Math.max(2, thick) : 2, pad = reach + 2 * thick + 8;
  const im = inkMap(h, p.x0 - pad, p.y0 - pad, p.x0 + p.w + pad, p.y0 + p.h + pad, ink, thick); if (!im || !im.any) return same;
  const { x0, y0, w, hh, isInk, E } = im, N = w * hh;
  const wide = (q: number) => isInk[q] === 1 && E[q] > 0;
  // (the line's part on this picture, less what it holds of the wide thing)
  const part = new Uint8Array(N); let bit = 0, had = 0;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) { if (!p.m[v * p.w + u]) continue; const x = p.x0 + u - x0, y = p.y0 + v - y0; if (x < 0 || y < 0 || x >= w || y >= hh) return same; const q = y * w + x; had += 1; if (wide(q)) bit += 1; else part[q] = 1; }
  const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  if (bit) {
    // (its pieces: the line itself is the biggest)
    const lab = new Int32Array(N), sizes: number[] = [0];
    for (let q0 = 0; q0 < N; q0 += 1) { if (!part[q0] || lab[q0]) continue; const id = sizes.length, st = [q0]; lab[q0] = id; let n = 0;
      while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; n += 1; for (const [dx, dy] of D8) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= hh) continue; const r = Y * w + X; if (part[r] && !lab[r]) { lab[r] = id; st.push(r); } } }
      sizes.push(n); }
    // (a crumb of the part left at the wide thing's corner is not the line; a real piece beyond a wide thing that crosses the line - its tip - is)
    let a = 0; for (let id = 1; id < sizes.length; id += 1) if (!a || sizes[id] > sizes[a]) a = id;
    if (!a || sizes[a] < 0.4 * had) return same;
    const real = Math.max(6, thick * thick); for (let q = 0; q < N; q += 1) if (part[q] && lab[q] !== a && sizes[lab[q]] < real) part[q] = 0;
  }
  // (no stump: from the line's part through the thin ink to the wide thing - the ink that lies on the shortest ways between the two is the line)
  const dR = new Int16Array(N).fill(-1), qR: number[] = [];
  for (let q = 0; q < N; q += 1) if (part[q]) { dR[q] = 0; qR.push(q); }
  const touched = new Map<number, number>();   // (a wide pixel the thin ink reaches -> how far from the part)
  for (let c = 0; c < qR.length; c += 1) { const q = qR[c], x = q % w, y = (q / w) | 0, d = dR[q] + 1; if (d > reach + 1) continue;
    for (const [dx, dy] of D8) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= hh) continue; const r = Y * w + X; if (!isInk[r] || dR[r] >= 0) continue; if (wide(r)) { if (!touched.has(r)) touched.set(r, d); continue; } dR[r] = d; qR.push(r); } }
  let added = 0, gap = Infinity; for (const d of touched.values()) if (d < gap) gap = d;
  const met = bit > 0 || gap <= 2;
  if (fill && touched.size) {
    if (gap > 1 && gap <= reach + 1) { const dB = new Int16Array(N).fill(-1), qB: number[] = [];
      for (const [r, d] of touched) if (d <= gap + 1) { dB[r] = 0; qB.push(r); }
      for (let c = 0; c < qB.length; c += 1) { const q = qB[c], x = q % w, y = (q / w) | 0, d = dB[q] + 1; if (d > reach + 1) continue;
        for (const [dx, dy] of D8) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= hh) continue; const r = Y * w + X; if (!isInk[r] || wide(r) || dB[r] >= 0 || dR[r] < 0) continue; dB[r] = d; qB.push(r); } }
      // (a straight line runs on STRAIGHT: not round a corner along other thin ink that touches it - the figure's arm led to his head)
      const ax = axisOf(p), str = ax && ax.off <= Math.max(1.5, thick / 2 + 1) ? ax : null, side = Math.max(2, thick);
      for (let q = 0; q < N; q += 1) if (!part[q] && dR[q] > 0 && dB[q] > 0 && dR[q] + dB[q] <= gap + Math.max(1, Math.ceil(thick / 2))) { if (str) { const dx = x0 + (q % w) - str.cx, dy = y0 + ((q / w) | 0) - str.cy; if (Math.abs(-dx * str.uy + dy * str.ux) > side) continue; } part[q] = 1; added += 1; } } }
  if (!bit && !added) return { m: p, met };
  let bx0 = w, by0 = hh, bx1 = -1, by1 = -1, count = 0; for (let q = 0; q < N; q += 1) if (part[q]) { const x = q % w, y = (q / w) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; count += 1; }
  if (count < 6) return same;
  const mw = bx1 - bx0 + 1, mh = by1 - by0 + 1, m = new Uint8Array(mw * mh); for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) if (part[(by0 + y) * w + bx0 + x]) m[y * mw + x] = 1;
  return { m: { ...p, x0: x0 + bx0, y0: y0 + by0, w: mw, h: mh, m, count }, met };
}

/** the straight line through a part: its middle, its direction, how far it runs each way, and how far its pixels lie off it (rms) */
function axisOf(p: HalfMask): { cx: number; cy: number; ux: number; uy: number; a0: number; a1: number; off: number } | null {
  let n = 0, sx = 0, sy = 0; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { n += 1; sx += p.x0 + u; sy += p.y0 + v; }
  if (n < 12) return null; const cx = sx / n, cy = sy / n; let xx = 0, xy = 0, yy = 0;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { const dx = p.x0 + u - cx, dy = p.y0 + v - cy; xx += dx * dx; xy += dx * dy; yy += dy * dy; }
  const th = 0.5 * Math.atan2(2 * xy, xx - yy), ux = Math.cos(th), uy = Math.sin(th); let a0 = Infinity, a1 = -Infinity, o2 = 0;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { const dx = p.x0 + u - cx, dy = p.y0 + v - cy, a = dx * ux + dy * uy, o = -dx * uy + dy * ux; if (a < a0) a0 = a; if (a > a1) a1 = a; o2 += o * o; }
  return { cx, cy, ux, uy, a0, a1, off: Math.sqrt(o2 / n) };
}
/** how long a line's part is, along itself */
export const lineLength = (p: HalfMask): number => { const a = axisOf(p); return a ? a.a1 - a.a0 + 1 : 0; };

/** (same night, his antenna on pictures 111-120: it passes behind the stick figure, the follower held only the top of it, and the piece
 *  between the figure and the mount stood there alone for ten pictures) A STRAIGHT LINE THAT PASSES BEHIND SOMETHING WIDE CARRIES ON BEYOND
 *  IT: along its own direction, in its own ink, no wider than itself - and never further than the line is long on the pictures round it
 *  (`want`). Only what the picture shows of it is taken: what is in front of it is not touched. And what is picked up must END where his
 *  line ends on the pictures round it (on paper, or on what it stands on) - a line that runs on past that is another line: nothing is taken.
 *  (The same where the follower left the line at a crossing - on 111-112 it went off along the figure's arm: the line runs straight on.) */
export function lineOn(h: Half, p: HalfMask, ink: readonly number[], thick: number, want: number): HalfMask {
  const ax = axisOf(p); if (!ax || ax.off > Math.max(1.5, thick / 2 + 1)) return p;
  const len = ax.a1 - ax.a0 + 1, missing = Math.round(want - len); if (missing < Math.max(4, 0.08 * want)) return p;
  const ex = Math.abs(ax.ux) * (missing + 4), ey = Math.abs(ax.uy) * (missing + 4), pad = 3 * thick + 8;
  const im = inkMap(h, Math.floor(p.x0 - ex - pad), Math.floor(p.y0 - ey - pad), Math.ceil(p.x0 + p.w + ex + pad), Math.ceil(p.y0 + p.h + ey + pad), ink, thick); if (!im) return p;
  const { x0, y0, w, hh, isInk, E } = im, wide = (q: number) => isInk[q] === 1 && E[q] > 0, K = Math.max(1, Math.ceil(thick / 2)), add = new Set<number>();
  for (const dir of [1, -1]) { const got: number[] = []; let paper = 0, thin = 0, ends = false;
    for (let s = 1; s <= missing + 5; s += 1) { const a = dir > 0 ? ax.a1 + s : ax.a0 - s, px = ax.cx + a * ax.ux, py = ax.cy + a * ax.uy; let mid = 0, row: number[] = [], out = false;   // (mid: 1 = the line's ink, 2 = something wide)
      for (let k = -K; k <= K; k += 1) { const X = Math.round(px - k * ax.uy) - x0, Y = Math.round(py + k * ax.ux) - y0; if (X < 0 || Y < 0 || X >= w || Y >= hh) { out = true; break; } const q = Y * w + X; if (Math.abs(k) <= 1 && wide(q)) mid = 2; else if (isInk[q] && !wide(q)) { row.push(q); if (Math.abs(k) <= 1 && mid !== 2) mid = 1; } }
      if (out) { ends = true; break; }
      if (s > missing + 1) { if (mid === 1) break; ends = true; break; }   // (past where it ends on the pictures round it: it must not run on)
      if (mid === 2) { if (thin) { ends = true; break; } paper = 0; continue; }   // (behind it - or, after the line was seen again, what it stands on: it ends there)
      if (mid === 1) { got.push(...row); thin += 1; paper = 0; continue; }
      paper += 1; if (paper > 2) { ends = true; break; } }
    if (ends && thin >= Math.max(3, thick)) for (const q of got) add.add(q); }
  if (!add.size) return p;
  let bx0 = p.x0, by0 = p.y0, bx1 = p.x0 + p.w, by1 = p.y0 + p.h; for (const q of add) { const X = x0 + (q % w), Y = y0 + ((q / w) | 0); if (X < bx0) bx0 = X; if (Y < by0) by0 = Y; if (X + 1 > bx1) bx1 = X + 1; if (Y + 1 > by1) by1 = Y + 1; }
  const mw = bx1 - bx0, mh = by1 - by0, m = new Uint8Array(mw * mh); let count = 0;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { m[(p.y0 + v - by0) * mw + p.x0 + u - bx0] = 1; count += 1; }
  for (const q of add) { const k = (y0 + ((q / w) | 0) - by0) * mw + x0 + (q % w) - bx0; if (!m[k]) { m[k] = 1; count += 1; } }
  return { ...p, x0: bx0, y0: by0, w: mw, h: mh, m, count };
}

/** of a straight line's part: only what lies on the straight line of its biggest piece (the rest is not the straight line). In the biggest
 *  piece itself a run off the line goes too (the follower ran out along the figure's arm where it crossed) - when that is a small share of
 *  it: a line that really bends on this picture is left whole. */
function onAxis(p: HalfMask, thick: number): HalfMask {
  const lab = new Int32Array(p.w * p.h), sizes: number[] = [0];
  for (let q0 = 0; q0 < p.w * p.h; q0 += 1) { if (!p.m[q0] || lab[q0]) continue; const id = sizes.length, st = [q0]; lab[q0] = id; let n = 0;
    while (st.length) { const q = st.pop()!, x = q % p.w, y = (q / p.w) | 0; n += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= p.w || Y >= p.h) continue; const r = Y * p.w + X; if (p.m[r] && !lab[r]) { lab[r] = id; st.push(r); } } }
    sizes.push(n); }
  if (sizes.length < 2) return p; let a = 1; for (let id = 2; id < sizes.length; id += 1) if (sizes[id] > sizes[a]) a = id;
  const far = Math.max(2, thick) + 1, lim = Math.max(1.5, thick / 2 + 1), offOf = (ax: NonNullable<ReturnType<typeof axisOf>>, q: number) => { const dx = p.x0 + (q % p.w) - ax.cx, dy = p.y0 + ((q / p.w) | 0) - ax.cy; return Math.abs(-dx * ax.uy + dy * ax.ux); };
  const big = new Uint8Array(p.w * p.h); for (let q = 0; q < big.length; q += 1) if (lab[q] === a) big[q] = 1;
  let ax = axisOf({ ...p, m: big, count: sizes[a] }); if (!ax) return p; let inBig = 0;
  // (the biggest piece's own line: read again without what lies far off it)
  if (ax.off > 0.6) { const core = big.slice(); let n = sizes[a]; for (let q = 0; q < core.length; q += 1) if (core[q] && offOf(ax, q) > far) { core[q] = 0; n -= 1; } if (n < sizes[a] && n >= 0.8 * sizes[a]) { const ax2 = axisOf({ ...p, m: core, count: n }); if (ax2) { ax = ax2; for (let q = 0; q < big.length; q += 1) if (big[q] && offOf(ax, q) > far) inBig += 1; } } }
  if (ax.off > lim && !inBig) return p;
  const m = p.m.slice(); let count = p.count, cutAny = false;
  for (let q = 0; q < lab.length; q += 1) { const id = lab[q]; if (!id || (id === a && (!inBig || inBig > 0.2 * sizes[a]))) continue; if (offOf(ax, q) > far) { m[q] = 0; count -= 1; cutAny = true; } }
  return cutAny ? { ...p, m, count } : p;
}

/** his line on every picture, its ends read on the pictures (the two rules above). `read` gives a picture at half size. */
/** (Dec 9 night, his antenna rubbed out: on the pictures where the stick figure's black arm crossed it, the arm went with it) WHAT LIES
 *  IN FRONT OF THE LINE IS NOT THE LINE. Along a straight line its ink changes slowly (the antenna: light grey at the top, dark at the foot).
 *  Where the part is suddenly nearly black - far darker than the line is just before and after that place - something black lies across it
 *  there: those pixels, and the soft rim round them, are not the line and are left out of the part. (How dark the line is, is read from
 *  its places that are not nearly black: a long black run - the figure's body, straight behind the antenna - does not pass for the line.) */
export function inFront(h: Half, p: HalfMask, dbg = false): HalfMask {
  const a = axisOf(p); if (!a) return p; const T0 = Math.floor(a.a0), n = Math.ceil(a.a1) - T0 + 1; if (n < 24) return p;
  const luma = (X: number, Y: number) => { const k = 3 * (Y * h.w + X); return (h.rgb[k] + h.rgb[k + 1] + h.rgb[k + 2]) / 3; }, tOf = (X: number, Y: number) => Math.round((X - a.cx) * a.ux + (Y - a.cy) * a.uy) - T0;
  const dark = new Float32Array(n).fill(999);
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { const X = p.x0 + u, Y = p.y0 + v; if (X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue; const t = tOf(X, Y), l = luma(X, Y); if (t >= 0 && t < n && l < dark[t]) dark[t] = l; }
  const ref = new Float32Array(n).fill(-1);
  for (let t = 0; t < n; t += 1) { if (dark[t] > 900) continue; const w: number[] = []; for (let k = t - 14; k <= t + 14; k += 1) if (k >= 0 && k < n && dark[k] < 900 && dark[k] >= 40) w.push(dark[k]); if (dark[t] < 40 || w.length < 9) continue; w.sort((x, y) => x - y); ref[t] = w[w.length >> 1]; }
  // (a short piece of the line beyond what hides it has too few places of its own to say how dark the line is there: the nearest place that can, says it)
  { let last = -1; for (let t = 0; t < n; t += 1) { if (ref[t] >= 0) last = ref[t]; else if (last >= 0 && dark[t] < 900) ref[t] = last; } last = -1; for (let t = n - 1; t >= 0; t -= 1) { if (ref[t] >= 0) last = ref[t]; else if (last >= 0 && dark[t] < 900) ref[t] = last; } }
  // (a pixel of the part that is black like that, or lies right at such a black pixel of the picture - the black thing's soft rim)
  const m = p.m.slice(), hit = new Uint8Array(p.w * p.h); let gone = 0, hits = 0;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { const X = p.x0 + u, Y = p.y0 + v; if (X < 1 || Y < 1 || X >= h.w - 1 || Y >= h.h - 1) continue; const t = tOf(X, Y); if (t < 0 || t >= n || ref[t] < 0) continue; const lim = Math.min(40, ref[t] - 40); if (lim <= 0) continue;
    for (let dy = -1; dy <= 1 && !hit[v * p.w + u]; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (luma(X + dx, Y + dy) < lim) { hit[v * p.w + u] = 1; hits += 1; break; } }
  if (dbg) console.log(`inFront: n ${n}, hits ${hits}, rows ` + [...dark].map((d, t) => d > 900 ? "" : `${t}:${Math.round(d)}/${Math.round(ref[t])}`).filter(Boolean).join(" "));
  if (!hits) return p;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) { if (!p.m[v * p.w + u]) continue; let near = false; for (let dy = -1; dy <= 1 && !near; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const U = u + dx, V = v + dy; if (U >= 0 && V >= 0 && U < p.w && V < p.h && hit[V * p.w + U]) { near = true; break; } } if (near) { m[v * p.w + u] = 0; gone += 1; } }
  return gone ? { ...p, m, count: p.count - gone } : p;
}

export async function steadyLine(st: ReadonlyMap<number, HalfMask>, own: number, read: (i: number) => Promise<Half>, ink: readonly number[]): Promise<{ st: Map<number, HalfMask>; thick: number; met: boolean; cut: number; filled: number; carried: number; front: number }> {
  const out = new Map(st), p0 = st.get(own), none = { st: out, thick: 0, met: false, cut: 0, filled: 0, carried: 0, front: 0 }; if (!p0) return none;
  if (process.env.MF_READ_AHEAD !== "0") read = readAhead(read, Math.max(own, ...st.keys()) + 1);   // (the next pictures are read while this one is looked at)
  const ownH = await read(own), thick = inkWidth(ownH, p0, ink), e0 = lineEnd(ownH, p0, ink, thick); let cut = 0, filled = 0, carried = 0;
  if (e0.m !== p0) { out.set(own, e0.m); cut += 1; }
  // (his line is straight on his picture: what lies in front of it is looked for - with the same reading of the picture as its ends)
  const a0 = axisOf(out.get(own)!), straight = !!a0 && a0.off <= Math.max(1.5, thick / 2 + 1), lookFront = straight && process.env.MF_LINE_FRONT !== "0"; let front = 0;
  for (const [i, p] of st) { if (i === own) continue; const hf = await read(i); let e = lineEnd(hf, p, ink, thick, e0.met).m; if (e !== p) { if (e.count < p.count) cut += 1; else filled += 1; }
    // (first what lies off the straight line - the follower's run out along the figure's arm - then what lies in front of it: with the run still in it, the black arm would pass for the line's own ink there)
    if (straight) { const k = onAxis(e, thick); if (k !== e) { e = k; cut += 1; } }
    if (lookFront) { const k = inFront(hf, e); if (k !== e) { e = k; front += 1; } } if (e !== p) out.set(i, e); }
  // (a line that keeps its length - an antenna, a pole; not an arm that swings towards the eye: of the pictures round a picture, the
  // longer half differ by under a twentieth) - where it is clearly shorter on a picture, it is looked for beyond what crosses it
  const keys = [...out.keys()].sort((a, b) => a - b), len = new Map<number, number>(); for (const i of keys) len.set(i, lineLength(out.get(i)!));
  if (straight) for (let pass = 0; pass < 2; pass += 1) for (const i of keys) { if (i === own) continue; const round: number[] = []; for (let j = i - 15; j <= i + 15; j += 1) { const l = j === i ? undefined : len.get(j); if (l) round.push(l); }
    if (round.length < 8) continue; round.sort((a, b) => a - b); const top = round.slice(round.length >> 1), want = top[top.length >> 1]; if (top[top.length - 1] - top[0] > Math.max(3, 0.05 * want)) continue;
    const l = len.get(i)!; if (l >= 0.9 * want) continue; const p = out.get(i)!, hf = await read(i), c0 = lineOn(hf, p, ink, thick, want), c = c0 !== p && lookFront ? inFront(hf, c0) : c0; if (c !== p) { out.set(i, c); len.set(i, lineLength(c)); carried += 1; } }
  return { st: out, thick, met: e0.met, cut, filled, carried, front };
}
