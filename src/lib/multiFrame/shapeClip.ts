// (Dec 8 17:45, Arthur: "no rough outlines, no pixelated stuff ... the edit is always in front. What if something had to go behind?")
// HIS EXACT SHAPE, CARRIED. On his own picture the edit comes out right: it is cut at full size by the thing's own colours. On the other
// pictures, where the thing meets the SAME ink (his black hand over his black arm and body) nothing in the picture says where it ends, and
// Meta's coarse answer (one of its steps = about 5 of his pixels) made the edge: 4 x 4 steps, the colour running along the arm, across a line
// passing in front. So the shape the edit has on his picture is laid onto every picture - moved, turned and sized to sit on where Meta found
// the thing - and the edit there is kept inside it. It only takes pixels OUT of the edit, never adds one. Where the shape does not sit well
// (the thing bent or turned), that picture is cut as before. Pure pixel work, no AI, free.
import type { HalfMask } from "./pieceTrack.ts";

type Raw = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
/** the edit's shape on his picture, at full size (grown by a pixel), and as points at half size for the fitting */
export type Shape = { x0: number; y0: number; w: number; h: number; m: Uint8Array; pts: Float32Array; cx: number; cy: number; n: number; angle: number };
/** the shape laid on one picture: picture pixel (full size) -> his picture's pixel. s = size, r = turn, (tx, ty) = where its middle is (half size) */
export type Clip = { shape: Shape; s: number; r: number; e: number; tx: number; ty: number; fit: number };

/** the shape from his picture before and after the edit (the pixels it changed), the main piece(s) only - a stray speck is not the thing */
export function shapeFrom(before: Raw, after: Raw, own: HalfMask): Shape | null {
  const W = before.width, H = before.height, a = before.data, b = after.data; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  const X0 = Math.max(0, 2 * own.x0 - 80), Y0 = Math.max(0, 2 * own.y0 - 80), X1 = Math.min(W, 2 * (own.x0 + own.w) + 80), Y1 = Math.min(H, 2 * (own.y0 + own.h) + 80);
  const ch = new Uint8Array((X1 - X0) * (Y1 - Y0)), cw = X1 - X0; let total = 0;
  for (let Y = Y0; Y < Y1; Y += 1) for (let X = X0; X < X1; X += 1) { const i = 4 * (Y * W + X); if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2] && a[i + 3] === b[i + 3]) continue; ch[(Y - Y0) * cw + X - X0] = 1; total += 1; }
  if (total < 30) return null;
  // (the pieces: kept when big - a tenth of the whole or more)
  const lab = new Int32Array(ch.length).fill(-1), keep = new Uint8Array(ch.length); const ch0 = (Y1 - Y0);
  for (let q0 = 0; q0 < ch.length; q0 += 1) { if (!ch[q0] || lab[q0] >= 0) continue; const comp = [q0]; lab[q0] = q0;
    for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % cw, y = (q / cw) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= cw || v >= ch0) continue; const r = v * cw + u; if (ch[r] && lab[r] < 0) { lab[r] = q0; comp.push(r); } } }
    if (comp.length >= 0.1 * total) for (const q of comp) keep[q] = 1; }
  for (let q = 0; q < keep.length; q += 1) if (keep[q]) { const x = X0 + (q % cw), y = Y0 + ((q / cw) | 0); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  // (grown by a pixel: the edge of the shape is a soft edge, never a bite out of the thing)
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(W - 1, x1 + 1); y1 = Math.min(H - 1, y1 + 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { let on = 0; for (let dy = -1; dy <= 1 && !on; dy += 1) for (let dx = -1; dx <= 1 && !on; dx += 1) { const X = x0 + x + dx - X0, Y = y0 + y + dy - Y0; if (X >= 0 && Y >= 0 && X < cw && Y < ch0 && keep[Y * cw + X]) on = 1; } m[y * w + x] = on; }
  // (half size points for the fitting: a half pixel is in when 2 of its 4 are)
  const hw = Math.ceil(w / 2) + 1, hh = Math.ceil(h / 2) + 1, hx0 = x0 >> 1, hy0 = y0 >> 1, pts: number[] = [];
  for (let v = 0; v < hh; v += 1) for (let u = 0; u < hw; u += 1) { let c = 0; for (let k = 0; k < 4; k += 1) { const X = 2 * (hx0 + u) + (k & 1) - X0, Y = 2 * (hy0 + v) + (k >> 1) - Y0; if (X >= 0 && Y >= 0 && X < cw && Y < ch0 && keep[Y * cw + X]) c += 1; } if (c >= 2) pts.push(hx0 + u + 0.5, hy0 + v + 0.5); }
  const n = pts.length / 2; if (n < 8) return null; let cx = 0, cy = 0; for (let k = 0; k < n; k += 1) { cx += pts[2 * k]; cy += pts[2 * k + 1]; } cx /= n; cy /= n;
  const rel = new Float32Array(pts.length); for (let k = 0; k < n; k += 1) { rel[2 * k] = pts[2 * k] - cx; rel[2 * k + 1] = pts[2 * k + 1] - cy; }
  return { x0, y0, w, h, m, pts: rel, cx, cy, n, angle: axis(rel) };
}

/** the long way of a set of points (radians) */
function axis(p: Float32Array): number { let a = 0, b = 0, c = 0; for (let k = 0; k < p.length; k += 2) { a += p[k] * p[k]; b += p[k] * p[k + 1]; c += p[k + 1] * p[k + 1]; } return 0.5 * Math.atan2(2 * b, a - c); }

type Pose = { s: number; r: number; e: number; tx: number; ty: number };
/** (18:41, his green stick on frame 186: turned toward the camera it is LONGER than on his picture - laid on at his length its ends stayed
 *  black) the shape may also stretch along its own long way (e), besides being moved, turned and sized */
function fwd(sh: Shape, t: Pose, x: number, y: number): [number, number] {
  const ca = Math.cos(sh.angle), sa = Math.sin(sh.angle), a = (ca * x + sa * y) * t.e, b = -sa * x + ca * y, px = ca * a - sa * b, py = sa * a + ca * b, co = Math.cos(t.r) * t.s, si = Math.sin(t.r) * t.s;
  return [co * px - si * py + t.tx, si * px + co * py + t.ty]; }
function inv(sh: Shape, t: Pose, X: number, Y: number): [number, number] {
  const co = Math.cos(-t.r) / t.s, si = Math.sin(-t.r) / t.s, qx = X - t.tx, qy = Y - t.ty, px = co * qx - si * qy, py = si * qx + co * qy, ca = Math.cos(sh.angle), sa = Math.sin(sh.angle), a = (ca * px + sa * py) / t.e, b = -sa * px + ca * py;
  return [ca * a - sa * b, sa * a + ca * b]; }
/** how well the shape laid by t sits on Meta's answer (0..1) */
function clipFit(shape: Shape, hm: HalfMask, t: Pose): number {
  const step = Math.max(1, Math.floor(shape.n / 1500)), P = shape.pts, used = Math.ceil(shape.n / step); let hit = 0;
  for (let k = 0; k < shape.n; k += step) { const [x, y] = fwd(shape, t, P[2 * k], P[2 * k + 1]), u = Math.floor(x) - hm.x0, v = Math.floor(y) - hm.y0; if (u >= 0 && v >= 0 && u < hm.w && v < hm.h && hm.m[v * hm.w + u] === 1) hit += 1; }
  const area = t.s * t.s * t.e * shape.n, inter = Math.min(hm.count, (hit / used) * area); return inter / (area + hm.count - inter);
}
const NUDGE = (dt: number, dr: number, ds: number): [number, number, number, number, number][] => [[dt, 0, 0, 0, 0], [-dt, 0, 0, 0, 0], [0, dt, 0, 0, 0], [0, -dt, 0, 0, 0], [0, 0, dr, 0, 0], [0, 0, -dr, 0, 0], [0, 0, 0, ds, 0], [0, 0, 0, -ds, 0], [0, 0, 0, 0, ds], [0, 0, 0, 0, -ds]];
const moved = (b: Pose, [a, c, r, g, e]: [number, number, number, number, number]): Pose => ({ s: b.s * (1 + g), r: b.r + r, e: Math.min(1.6, Math.max(0.6, b.e * (1 + e))), tx: b.tx + a, ty: b.ty + c });

/** the shape laid on where Meta found the thing on one picture (null: it does not sit well there) */
export function clipOn(shape: Shape, hm: HalfMask, least = Number(process.env.MF_CLIP_FIT ?? 0.7)): Clip | null {
  if (!hm.count) return null;
  let mx = 0, my = 0, c = 0; const mp: number[] = [];
  for (let v = 0; v < hm.h; v += 1) for (let u = 0; u < hm.w; u += 1) if (hm.m[v * hm.w + u]) { const x = hm.x0 + u + 0.5, y = hm.y0 + v + 0.5; mx += x; my += y; c += 1; if ((c & 3) === 0) mp.push(x, y); }
  mx /= c; my /= c; const rm = new Float32Array(mp.length); for (let k = 0; k < mp.length; k += 2) { rm[k] = mp[k] - mx; rm[k + 1] = mp[k + 1] - my; }
  const s0 = Math.sqrt(hm.count / shape.n), d = axis(rm) - shape.angle;
  let best: Pose = { s: s0, r: 0, e: 1, tx: mx, ty: my }, bf = -1;
  for (const r of [0, d, d + Math.PI, d - Math.PI / 2, d + Math.PI / 2]) { const t = { s: s0, r, e: 1, tx: mx, ty: my }, f = clipFit(shape, hm, t); if (f > bf) { bf = f; best = t; } }
  // (then nudged a little at a time while it sits better)
  for (const [dt, dr, ds] of [[1, 0.06, 0.04], [0.5, 0.02, 0.015], [0.25, 0.008, 0.006]]) for (let it = 0; it < 40; it += 1) { let any = false;
    for (const n of NUDGE(dt, dr, ds)) { const t = moved(best, n), f = clipFit(shape, hm, t); if (f > bf + 1e-6) { bf = f; best = t; any = true; } }
    if (!any) break; }
  return bf >= least ? { shape, ...best, fit: bf } : null;
}

/** how much of a picture pixel (full size) lies inside the carried shape (0..1, soft over a pixel) */
export function inside(c: Clip, X: number, Y: number): number {
  const sh = c.shape, [hx, hy] = inv(sh, c, (X + 0.5) / 2, (Y + 0.5) / 2);
  const px = 2 * (hx + sh.cx) - 0.5 - sh.x0, py = 2 * (hy + sh.cy) - 0.5 - sh.y0, u0 = Math.floor(px), v0 = Math.floor(py), ax = px - u0, ay = py - v0;
  const g = (u: number, v: number) => (u < 0 || v < 0 || u >= sh.w || v >= sh.h ? 0 : sh.m[v * sh.w + u]);
  return (1 - ax) * (1 - ay) * g(u0, v0) + ax * (1 - ay) * g(u0 + 1, v0) + (1 - ax) * ay * g(u0, v0 + 1) + ax * ay * g(u0 + 1, v0 + 1);
}

/** (18:16, his cyan hand frame 120: laid on Meta's coarse answer the shape sat a pixel or two inside the hand's edge against the paper - a
 *  black rim stayed) SNAPPED TO THE REAL LINES: the shape is nudged until its edge lies where the picture goes from ink to paper. Where ink
 *  runs on past the edge (his arm) nothing pulls either way; Meta's answer still has to agree (it stays a fit). */
export function snapOn(c: Clip, hm: HalfMask, pic: Raw, least = Number(process.env.MF_CLIP_FIT ?? 0.7)): Clip {
  const sh = c.shape, W = pic.width, H = pic.height, d = pic.data, pts: number[] = [];
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < sh.w && y < sh.h && sh.m[y * sh.w + x] === 1;
  for (let y = 0; y < sh.h; y += 1) for (let x = 0; x < sh.w; x += 1) { if (!on(x, y)) continue; let nx = 0, ny = 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (!on(x + dx, y + dy)) { nx += dx; ny += dy; } const l = Math.hypot(nx, ny); if (l) pts.push(sh.x0 + x + 0.5, sh.y0 + y + 0.5, nx / l, ny / l); }
  const step = Math.max(1, Math.floor(pts.length / 4 / 800)) * 4;
  const paper = (X: number, Y: number) => { const x = Math.round(X - 0.5), y = Math.round(Y - 0.5); if (x < 0 || y < 0 || x >= W || y >= H) return true; const i = 4 * (y * W + x), a = d[i + 3]; return a < 40 || (d[i] * a) / 255 + 255 - a + (d[i + 1] * a) / 255 + 255 - a + (d[i + 2] * a) / 255 + 255 - a > 690; };
  const score = (t: Pose) => { let n = 0;
    for (let k = 0; k < pts.length; k += step) { const hx = pts[k] / 2 - sh.cx, hy = pts[k + 1] / 2 - sh.cy, [x0, y0] = fwd(sh, t, hx, hy), [x1, y1] = fwd(sh, t, hx + 0.5 * pts[k + 2], hy + 0.5 * pts[k + 3]), l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (x1 - x0) / l, ny = (y1 - y0) / l, X = 2 * x0, Y = 2 * y0;
      const a = paper(X - 1.5 * nx, Y - 1.5 * ny), b = paper(X + 1.5 * nx, Y + 1.5 * ny); if (!a && b) n += 1; else if (a && !b) n -= 1; }
    return n; };
  let best: Pose = { s: c.s, r: c.r, e: c.e, tx: c.tx, ty: c.ty }, bs = score(best);
  for (const [dt, dr, ds] of [[0.5, 0.02, 0.02], [0.25, 0.008, 0.008]]) for (let it = 0; it < 30; it += 1) { let any = false;
    for (const n of NUDGE(dt, dr, ds)) { const t = moved(best, n), v = score(t); if (v > bs && clipFit(sh, hm, t) >= least) { best = t; bs = v; any = true; } }
    if (!any) break; }
  return { ...c, ...best, fit: clipFit(sh, hm, best) };
}

/** (18:47, his green stick: the fit moved a pixel from picture to picture where the thing did not - the edge flickered) HELD STEADY: the lay on
 *  this picture is the middle of the lays on the pictures round it (each part of the lay on its own), when that still sits on this picture */
export function steady(here: Clip, near: readonly (Clip | null)[], hm: HalfMask, least = Number(process.env.MF_CLIP_FIT ?? 0.7)): Clip {
  const all = near.filter((c): c is Clip => Boolean(c)); if (all.length < 3) return here;
  const mid = (f: (c: Clip) => number) => { const v = all.map(f).sort((a, b) => a - b); return v[v.length >> 1]; };
  const wrap = (r: number) => here.r + Math.atan2(Math.sin(r - here.r), Math.cos(r - here.r));
  const t: Pose = { s: mid((c) => c.s), r: mid((c) => wrap(c.r)), e: mid((c) => c.e), tx: mid((c) => c.tx), ty: mid((c) => c.ty) }, f = clipFit(here.shape, hm, t);
  return f >= least && f >= here.fit - 0.03 ? { ...here, ...t, fit: f } : here;   // (19:27, his green stick 0f52 frame 186: the middle lay fitted worse than its own and left the stick's ends black - held only when it fits as well)
}
