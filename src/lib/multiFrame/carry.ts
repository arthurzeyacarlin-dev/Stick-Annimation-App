// (Dec 8, Arthur OK 10:24 - plan docs/PLAN_MF_GOAL_DEC8.md) HIS DRAWING, CARRIED: a lay says where his drawing goes on one picture (handle
// pairs, his picture -> that picture). Where the lay comes from is surface.ts (the point tracker following the thing's real surface);
// this file only draws with it. The old guessing (outline shape fits, spot voting, edge bending) is gone.
import type { HalfMask } from "./pieceTrack.ts";
import type { Field } from "./surface.ts";

/** where the thing on his picture is on one picture: handle pairs (on his picture -> on that picture), half pixels */
export type Lay = { a: Float32Array; b: Float32Array };
type Pt = [number, number];

const inM = (m: HalfMask, x: number, y: number): boolean => { const u = Math.floor(x) - m.x0, v = Math.floor(y) - m.y0; return u >= 0 && v >= 0 && u < m.w && v < m.h && m.m[v * m.w + u] === 1; };
/** moving least squares, affine (Schaefer, McPhail, Warren 2006): where (x, y) goes when the handles a go to b */
export function mls(a: Float32Array, b: Float32Array, x: number, y: number): Pt {
  const n = a.length / 2; let W = 0, px = 0, py = 0, qx = 0, qy = 0; const w = new Float64Array(n);
  for (let i = 0; i < n; i += 1) { const dx = a[2 * i] - x, dy = a[2 * i + 1] - y, wi = 1 / (dx * dx + dy * dy + 1); w[i] = wi; W += wi; px += wi * a[2 * i]; py += wi * a[2 * i + 1]; qx += wi * b[2 * i]; qy += wi * b[2 * i + 1]; }
  px /= W; py /= W; qx /= W; qy /= W; let m00 = 1e-3, m01 = 0, m11 = 1e-3, n00 = 0, n01 = 0, n10 = 0, n11 = 0;
  for (let i = 0; i < n; i += 1) { const u = a[2 * i] - px, v = a[2 * i + 1] - py, p = b[2 * i] - qx, q = b[2 * i + 1] - qy, wi = w[i]; m00 += wi * u * u; m01 += wi * u * v; m11 += wi * v * v; n00 += wi * u * p; n01 += wi * u * q; n10 += wi * v * p; n11 += wi * v * q; }
  const det = m00 * m11 - m01 * m01, i00 = m11 / det, i01 = -m01 / det, i11 = m00 / det, M00 = i00 * n00 + i01 * n10, M01 = i00 * n01 + i01 * n11, M10 = i01 * n00 + i11 * n10, M11 = i01 * n01 + i11 * n11, u = x - px, v = y - py;
  return [u * M00 + v * M10 + qx, u * M01 + v * M11 + qy];
}

/** HIS DRAWING on a picture (full-size RGBA patch at x, y), carried with the thing: every pixel of it goes where its spot of the thing goes.
 *  A pixel of the drawing that lies ON the thing on his picture is only drawn where the thing is seen there (Meta's outline: what passes in
 *  front of the thing - a basketball before his knee - stays in front of the drawing too). A pixel beside the thing (a hat above the head)
 *  is carried the same way and always drawn. -> how many pixels were drawn */
export function drawOn(pic: { width: number; height: number; data: Uint8Array | Uint8ClampedArray }, drawn: { x: number; y: number; width: number; height: number; data: Uint8Array | Uint8ClampedArray }, own: HalfMask, m: HalfMask, lay: Lay, /** only the bits of the drawing that are NOT on the thing on his picture (the rest drawByField puts) */ offOnly = false): number {
  const W = pic.width, H = pic.height, d = pic.data, dd = drawn.data; let n = 0;
  // (where the drawing's box goes: its edge, every 8 pixels, carried forward; then every pixel of that place is looked up the way back)
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const look = (X: number, Y: number) => { const [x, y] = mls(lay.a, lay.b, X / 2, Y / 2); x0 = Math.min(x0, 2 * x); y0 = Math.min(y0, 2 * y); x1 = Math.max(x1, 2 * x); y1 = Math.max(y1, 2 * y); };
  for (let t = 0; t <= drawn.width; t += 8) { look(drawn.x + t, drawn.y); look(drawn.x + t, drawn.y + drawn.height); } for (let t = 0; t <= drawn.height; t += 8) { look(drawn.x, drawn.y + t); look(drawn.x + drawn.width, drawn.y + t); }
  const X0 = Math.max(0, Math.floor(x0) - 6), Y0 = Math.max(0, Math.floor(y0) - 6), X1 = Math.min(W - 1, Math.ceil(x1) + 6), Y1 = Math.min(H - 1, Math.ceil(y1) + 6); if (X1 < X0 || Y1 < Y0) return 0;
  const G = 6, gw = Math.ceil((X1 - X0 + 1) / G) + 1, gh = Math.ceil((Y1 - Y0 + 1) / G) + 1, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j += 1) for (let i = 0; i < gw; i += 1) { const [x, y] = mls(lay.b, lay.a, (X0 + i * G) / 2, (Y0 + j * G) / 2); gx[j * gw + i] = 2 * x; gy[j * gw + i] = 2 * y; }
  // (two passes: first how much of the drawing that lies ON the thing is covered here; only a real cover - a ball before his knee, 15% or
  // more of it - hides it. A few pixels where Meta's outline is a little off (a leg line beside the knee) never punch specks into it.)
  const src = (X: number, Y: number): [number, number] => { const fi = (X - X0) / G, fj = (Y - Y0) / G, i = Math.min(gw - 2, Math.floor(fi)), j = Math.min(gh - 2, Math.floor(fj)), s = fi - i, t = fj - j, k = j * gw + i;
    return [(1 - t) * ((1 - s) * gx[k] + s * gx[k + 1]) + t * ((1 - s) * gx[k + gw] + s * gx[k + gw + 1]), (1 - t) * ((1 - s) * gy[k] + s * gy[k + 1]) + t * ((1 - s) * gy[k + gw] + s * gy[k + gw + 1])]; };
  const covered = (X: number, Y: number, sx: number, sy: number) => { const p = 4 * (Y * W + X); return inM(own, sx / 2, sy / 2) && !inM(m, X / 2, Y / 2) && d[p + 3] > 128 && d[p] + d[p + 1] + d[p + 2] < 720; };
  let onThing = 0, under = 0;
  for (let Y = Y0; Y <= Y1; Y += 1) for (let X = X0; X <= X1; X += 1) { const [sx, sy] = src(X, Y), u = Math.round(sx) - drawn.x, v = Math.round(sy) - drawn.y; if (u < 0 || v < 0 || u >= drawn.width || v >= drawn.height || dd[4 * (v * drawn.width + u) + 3] === 0) continue; if (inM(own, sx / 2, sy / 2)) { onThing += 1; if (covered(X, Y, sx, sy)) under += 1; } }
  const hide = under >= 0.15 * onThing && under >= 20;
  for (let Y = Y0; Y <= Y1; Y += 1) for (let X = X0; X <= X1; X += 1) {
    const [sx, sy] = src(X, Y);
    const u = Math.round(sx) - drawn.x, v = Math.round(sy) - drawn.y; if (u < 0 || v < 0 || u >= drawn.width || v >= drawn.height) continue;
    const q = 4 * (v * drawn.width + u), a = dd[q + 3] / 255; if (a <= 0) continue;
    if (offOnly && inM(own, sx / 2, sy / 2)) continue;
    const p = 4 * (Y * W + X), ab = d[p + 3] / 255, ao = a + ab * (1 - a);
    // (on the thing on his picture, the thing is not seen here, and something IS here - ink, not paper: it is in front of the thing, the
    // drawing goes behind it. Paper there = the drawing just lies a little off the thing's edge: it is drawn.)
    if (hide && covered(X, Y, sx, sy)) continue;
    for (let c = 0; c < 3; c += 1) d[p + c] = Math.round((dd[q + c] * a + d[p + c] * ab * (1 - a)) / Math.max(ao, 1e-6)); d[p + 3] = Math.round(ao * 255); n += 1;
  }
  return n;
}

/** today's placement of his drawing (moved dx dy and turned rot degrees round the middle of its box, full pixels - applyFix's move) as a lay,
 *  so drawOn puts it exactly there and hides it behind what is in front of the thing */
export function poseLay(drawn: { x: number; y: number; width: number; height: number }, dx: number, dy: number, rot: number): Lay {
  const cx = drawn.x + drawn.width / 2, cy = drawn.y + drawn.height / 2, th = (rot * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th), a: number[] = [], b: number[] = [];
  for (const [x, y] of [[drawn.x, drawn.y], [drawn.x + drawn.width, drawn.y], [drawn.x, drawn.y + drawn.height], [drawn.x + drawn.width, drawn.y + drawn.height], [cx, cy]]) {
    const u = x - cx, v = y - cy; a.push(x / 2, y / 2); b.push((cx + dx + c * u - s * v) / 2, (cy + dy + s * u + c * v) / 2); }
  return { a: Float32Array.from(a), b: Float32Array.from(b) };
}

/** (Dec 8) HIS DRAWING, the bits of it that lie ON the thing on his picture, put pixel by pixel: every pixel of the thing on this picture (f.m,
 *  Meta's outline) shows the drawing's pixel at its own spot on his picture (the per-pixel map, surface.fieldAt) - so it bends with a knee,
 *  squashes with a turn, and what passes in front of the thing covers it (those pixels are not the thing here). Where the map has nothing
 *  near (far), the lay says where the spot is. The bits of the drawing beside the thing (a hat above the head) go with the lay (drawOn,
 *  offOnly). -> pixels drawn */
export function drawByField(pic: { width: number; height: number; data: Uint8Array | Uint8ClampedArray }, drawn: { x: number; y: number; width: number; height: number; data: Uint8Array | Uint8ClampedArray }, own: HalfMask, f: Field, lay: Lay): number {
  const W = pic.width, H = pic.height, d = pic.data, dd = drawn.data, m = f.m; let n = 0;
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const q = v * m.w + u; if (!m.m[q]) continue;
    let sx = f.sx[q], sy = f.sy[q]; if (f.far[q]) [sx, sy] = mls(lay.b, lay.a, m.x0 + u + 0.5, m.y0 + v + 0.5);
    if (!inM(own, sx, sy)) continue;
    for (let j = 0; j < 2; j += 1) for (let i = 0; i < 2; i += 1) { const X = 2 * (m.x0 + u) + i, Y = 2 * (m.y0 + v) + j; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      const du = Math.floor(2 * sx + i - 0.5) - drawn.x, dv = Math.floor(2 * sy + j - 0.5) - drawn.y; if (du < 0 || dv < 0 || du >= drawn.width || dv >= drawn.height) continue;
      const s = 4 * (dv * drawn.width + du), a = dd[s + 3] / 255; if (a <= 0) continue; const p = 4 * (Y * W + X), ab = d[p + 3] / 255, ao = a + ab * (1 - a);
      for (let c = 0; c < 3; c += 1) d[p + c] = Math.round((dd[s + c] * a + d[p + c] * ab * (1 - a)) / Math.max(ao, 1e-6)); d[p + 3] = Math.round(ao * 255); n += 1; } }
  return n + drawOn(pic, drawn, own, m, lay, true);
}
