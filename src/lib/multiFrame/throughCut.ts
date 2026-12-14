// (Dec 9, Arthur: "erasing a strip of the head") HIS CUT GOES THROUGH ON EVERY PICTURE.
// He rubbed a strip right across the head: on his picture the strip reaches the head's edge on both sides. On other pictures the strip,
// carried along with the thing, came to lie a few pixels to one side - and a hair-thin arc of the head's own edge was left standing at
// the end of the strip, joining the piece above to the piece below.
// The rule: where his part cuts the thing THROUGH on his own picture (no thin bridge is left beside it there), no thin bridge is left
// beside it on any picture: a bit of the thing that is nowhere thicker than 7 half pixels, lies against his part, and only joins two
// bigger pieces of the rest to each other, is his part too. A thin bit he left standing himself (a bridge on his own picture) means his
// cut does not go through: then nothing is added anywhere. Pure, no pixels read: only the two masks.
import type { HalfMask } from "./pieceTrack.ts";

const R = 3;

/** the thin bridges of the thing beside his part (cells in the whole's box), or null when there are none / the part does not lie in the whole's box */
function bridges(whole: HalfMask, part: HalfMask): Uint8Array | null {
  const w = whole.w, h = whole.h, n = w * h; if (w <= 0 || h <= 0) return null;
  const P = new Uint8Array(n); let inside = 0;
  for (let v = 0; v < part.h; v += 1) for (let u = 0; u < part.w; u += 1) { if (!part.m[v * part.w + u]) continue; const x = part.x0 + u - whole.x0, y = part.y0 + v - whole.y0; if (x < 0 || y < 0 || x >= w || y >= h) continue; P[y * w + x] = 1; inside += 1; }
  if (inside < 4) return null;
  const rest = new Uint8Array(n); let left = 0; for (let q = 0; q < n; q += 1) if (whole.m[q] && !P[q]) { rest[q] = 1; left += 1; }
  if (!left) return null;
  // (how deep in the rest: chessboard distance to the nearest cell that is not the rest; the box's edge counts as not the rest)
  const far = 1 << 14, d = new Int16Array(n);
  const sweep = (D: Int16Array, zero: (q: number) => boolean, edge: boolean) => { for (let q = 0; q < n; q += 1) D[q] = zero(q) ? 0 : far;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!D[q]) continue; let v = D[q]; if (edge && (!x || !y || x === w - 1 || y === h - 1)) v = 1; if (x) v = Math.min(v, D[q - 1] + 1); if (y) { v = Math.min(v, D[q - w] + 1); if (x) v = Math.min(v, D[q - w - 1] + 1); if (x + 1 < w) v = Math.min(v, D[q - w + 1] + 1); } D[q] = v; }
    for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; if (!D[q]) continue; let v = D[q]; if (x + 1 < w) v = Math.min(v, D[q + 1] + 1); if (y + 1 < h) { v = Math.min(v, D[q + w] + 1); if (x + 1 < w) v = Math.min(v, D[q + w + 1] + 1); if (x) v = Math.min(v, D[q + w - 1] + 1); } D[q] = v; } };
  sweep(d, (q) => !rest[q], true);
  // (the thick of the rest: its deep cells, grown back by as much; what is left of the rest is thin)
  const back = new Int16Array(n); let deep = 0; for (let q = 0; q < n; q += 1) if (rest[q] && d[q] > R) deep += 1;
  if (!deep) return null;
  sweep(back, (q) => rest[q] === 1 && d[q] > R, false);
  const thick = (q: number) => rest[q] === 1 && back[q] <= R, thin = (q: number) => rest[q] === 1 && back[q] > R;
  // (the thick pieces, numbered)
  const piece = new Int32Array(n); let pieces = 0;
  for (let q0 = 0; q0 < n; q0 += 1) { if (piece[q0] || !thick(q0)) continue; pieces += 1; piece[q0] = pieces; const st = [q0];
    while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X; if (!piece[k] && thick(k)) { piece[k] = pieces; st.push(k); } } } }
  if (pieces < 2) return null;
  // (a thin bit that lies against his part and touches two different thick pieces: a bridge)
  const out = new Uint8Array(n), seen = new Uint8Array(n); let any = false;
  for (let q0 = 0; q0 < n; q0 += 1) { if (seen[q0] || !thin(q0)) continue; const comp = [q0]; seen[q0] = 1; let byPart = false, one = 0, two = false;
    for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % w, y = (q / w) | 0; for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = Y * w + X;
      if (P[k]) byPart = true; if (piece[k]) { if (!one) one = piece[k]; else if (piece[k] !== one) two = true; } if (!seen[k] && thin(k)) { seen[k] = 1; comp.push(k); } } }
    if (byPart && two) { for (const q of comp) out[q] = 1; any = true; } }
  return any ? out : null;
}

/** true when his part leaves a thin bridge beside it on this picture (his own): his cut does not go through */
export function leavesBridge(whole: HalfMask, part: HalfMask): boolean { return bridges(whole, part) !== null; }

/** his part on a picture with the thin bridges beside it added (the same mask back when there is none) */
export function cutThrough(whole: HalfMask, part: HalfMask): HalfMask {
  const add = bridges(whole, part); if (!add) return part;
  const x0 = Math.min(whole.x0, part.x0), y0 = Math.min(whole.y0, part.y0), x1 = Math.max(whole.x0 + whole.w, part.x0 + part.w), y1 = Math.max(whole.y0 + whole.h, part.y0 + part.h), w = x1 - x0, h = y1 - y0, m = new Uint8Array(w * h); let count = 0;
  for (let v = 0; v < part.h; v += 1) for (let u = 0; u < part.w; u += 1) if (part.m[v * part.w + u]) m[(part.y0 + v - y0) * w + part.x0 + u - x0] = 1;
  for (let v = 0; v < whole.h; v += 1) for (let u = 0; u < whole.w; u += 1) if (add[v * whole.w + u]) m[(whole.y0 + v - y0) * w + whole.x0 + u - x0] = 1;
  for (let q = 0; q < m.length; q += 1) if (m[q]) count += 1;
  return { ...part, x0, y0, w, h, m, count };
}

/** (Dec 9, his strip across the head: carried to the other pictures by the surface, its edge came out with little teeth - bumps a pixel
 *  or two deep along the cut) THE CUT IS MADE EVEN: a pixel of the thing is his part when most of the thing's pixels round it are (a
 *  7 x 7 look, twice). Only pixels of the thing are counted, so the part still runs right up to the thing's own edge. A tooth goes, a
 *  real corner of his part stays. The part must lie inside the thing; else it is left as it is. */
export function smoothCut(whole: HalfMask, part: HalfMask, r = 3): HalfMask {
  const W = whole.w, H = whole.h; let cur = new Uint8Array(W * H), n0 = 0;
  for (let v = 0; v < part.h; v += 1) for (let u = 0; u < part.w; u += 1) { if (!part.m[v * part.w + u]) continue; const X = part.x0 + u - whole.x0, Y = part.y0 + v - whole.y0; if (X < 0 || Y < 0 || X >= W || Y >= H || !whole.m[Y * W + X]) return part; cur[Y * W + X] = 1; n0 += 1; }
  if (n0 < 30) return part;
  const sum = (src: Uint8Array) => { const I = new Int32Array((W + 1) * (H + 1)); for (let y = 0; y < H; y += 1) { let row = 0; for (let x = 0; x < W; x += 1) { row += src[y * W + x]; I[(y + 1) * (W + 1) + x + 1] = I[y * (W + 1) + x + 1] + row; } } return I; };
  const box = (I: Int32Array, x: number, y: number) => { const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), x1 = Math.min(W, x + r + 1), y1 = Math.min(H, y + r + 1); return I[y1 * (W + 1) + x1] - I[y0 * (W + 1) + x1] - I[y1 * (W + 1) + x0] + I[y0 * (W + 1) + x0]; };
  const IW = sum(whole.m);
  for (let pass = 0; pass < 2; pass += 1) { const IP = sum(cur), next = new Uint8Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (!whole.m[q]) continue; const a = box(IW, x, y), b = box(IP, x, y); next[q] = 2 * b > a || (2 * b === a && cur[q]) ? 1 : 0; } cur = next; }
  let count = 0; for (let q = 0; q < cur.length; q += 1) count += cur[q];
  if (count < 0.6 * n0 || count > 1.5 * n0) return part;   // (never a different part: only its edge is made even)
  return { ...part, x0: whole.x0, y0: whole.y0, w: W, h: H, m: cur, count };
}

/** (Dec 9, his strip across the head: carried by the surface its cut came out in little steps - on his own picture it is a clean straight
 *  cut) HIS PART IS LAID ON AS HE MADE IT: where the surface put his part on this picture tells only WHERE it lies (its middle, its turn
 *  when it is clearly long, its size when that clearly changed); the shape laid there is his own part from his own picture, cut to the
 *  thing. So a straight cut stays straight and a round one round. Where his part ran out over the thing's edge on his picture it runs out
 *  over it here too (4 half pixels more to the paper side: no sliver of the edge left at its end).
 *  thing / part0: on his picture. whole / carried: on this one. Laid on only when it agrees with the surface (most of each lies in the
 *  other); else the surface's own answer stands - a thing that bends is not a stiff copy. */
export function laidAsMade(thing: HalfMask, part0: HalfMask, whole: HalfMask, carried: HalfMask, /** the turn to use (radians) - what the pictures round this one agree on; not given = this picture's own reading */ turn?: number,
  /** (the surest way to know where it lies) Meta's own pick his part belongs to - on his picture, and on this one: his part lies in it here as it lies in it there. Given = no surface is needed, and none is asked to agree. */ anchor?: { from: HalfMask; to: HalfMask }): HalfMask {
  const mom = (p: HalfMask) => { let n = 0, sx = 0, sy = 0; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { n += 1; sx += p.x0 + u; sy += p.y0 + v; }
    if (!n) return null; const cx = sx / n, cy = sy / n; let xx = 0, yy = 0, xy = 0; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { const dx = p.x0 + u - cx, dy = p.y0 + v - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    xx /= n; yy /= n; xy /= n; const t = Math.hypot(xx - yy, 2 * xy), l1 = (xx + yy + t) / 2, l2 = Math.max(0.01, (xx + yy - t) / 2); return { n, cx, cy, ang: 0.5 * Math.atan2(2 * xy, xx - yy), long: l1 / l2 }; };
  const a = mom(anchor ? anchor.from : part0), b = mom(anchor ? anchor.to : carried); if (!a || !b || a.n < 30 || b.n < 30) return carried;
  // (a turn under 12 degrees is not believed: on his plain black head the reading wandered up to 8 degrees with nothing turning)
  let rot = turn ?? (anchor ? turnOf(anchor.from, anchor.to) : turnOf(part0, carried)); if (Math.abs(rot) < (12 * Math.PI) / 180) rot = 0;
  let sc = Math.sqrt(b.n / a.n); if (sc > 0.88 && sc < 1.13) sc = 1; sc = Math.min(1.6, Math.max(0.6, sc));
  const stiff = rot === 0 && sc === 1, cos = Math.cos(rot), sin = Math.sin(rot), tx = stiff ? Math.round(b.cx - a.cx) : 0, ty = stiff ? Math.round(b.cy - a.cy) : 0;
  // (his part, and the paper just beyond it where it ran out over the thing's edge)
  const E = 12, ex0 = part0.x0 - E, ey0 = part0.y0 - E, ew = part0.w + 2 * E, eh = part0.h + 2 * E, ext = new Uint8Array(ew * eh);
  const inThing = (X: number, Y: number) => { const u = X - thing.x0, v = Y - thing.y0; return u >= 0 && v >= 0 && u < thing.w && v < thing.h && thing.m[v * thing.w + u] === 1; };
  // (never the paper right beside what STAYS of the thing: the rim of the piece he left is its own - taking it bit a notch into its corner)
  const pm = mom(part0), lng = pm && pm.long > 2 ? [Math.cos(pm.ang), Math.sin(pm.ang)] : null;
  const inPart = (X: number, Y: number) => { const u = X - part0.x0, v = Y - part0.y0; return u >= 0 && v >= 0 && u < part0.w && v < part0.h && part0.m[v * part0.w + u] === 1; };
  const byRest = (X: number, Y: number) => { for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (inThing(X + dx, Y + dy) && !inPart(X + dx, Y + dy)) return true; return false; };
  for (let v = 0; v < part0.h; v += 1) for (let u = 0; u < part0.w; u += 1) { if (!part0.m[v * part0.w + u]) continue; ext[(v + E) * ew + u + E] = 1;
    // (his clip, pictures 64 and 68: the surface put his strip 10 half pixels to one side - an arc of the head's edge stood at its end)
    // A LONG part (a strip) runs on the LONG WAY over the thing's edge, 12 half pixels out: laid a little to one side, it still takes the
    // thing from edge to edge, and never more above or below. A part that is not long: 4 half pixels every way, as before.
    if (lng) { for (const sg of [-1, 1]) for (let t = 1; t <= E; t += 1) { const dx = Math.round(sg * t * lng[0]), dy = Math.round(sg * t * lng[1]), X = part0.x0 + u + dx, Y = part0.y0 + v + dy; if (inThing(X, Y)) break; if (byRest(X, Y)) continue; ext[(v + E + dy) * ew + u + E + dx] = 1; } }
    else for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) { const X = part0.x0 + u + dx, Y = part0.y0 + v + dy; if (inThing(X, Y) || byRest(X, Y)) continue; ext[(v + E + dy) * ew + u + E + dx] = 1; } }
  const W = whole.w, H = whole.h, m = new Uint8Array(W * H); let count = 0, agree = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { if (!whole.m[y * W + x]) continue; const X = whole.x0 + x, Y = whole.y0 + y; let sx: number, sy: number;
    if (stiff) { sx = X - tx; sy = Y - ty; } else { const ux = (X - b.cx) / sc, uy = (Y - b.cy) / sc; sx = Math.round(a.cx + ux * cos + uy * sin); sy = Math.round(a.cy - ux * sin + uy * cos); }
    const u = sx - ex0, v = sy - ey0; if (u < 0 || v < 0 || u >= ew || v >= eh || !ext[v * ew + u]) continue; m[y * W + x] = 1; count += 1;
    const cu = X - carried.x0, cv = Y - carried.y0; if (cu >= 0 && cv >= 0 && cu < carried.w && cv < carried.h && carried.m[cv * carried.w + cu]) agree += 1; }
  if (count < 30 || (!anchor && (agree < 0.8 * count || agree < 0.8 * carried.count))) return carried;
  // (the thing's soft rim lies a pixel or two outside Meta's mask: where his part runs out over the edge, the rim there goes with it -
  // a dot of it stood at the corner of the cut) the paper-side cells of his part right at the thing, up to 2 half pixels out
  { const bx0 = whole.x0 - 2, by0 = whole.y0 - 2, bw = W + 4, bh = H + 4, mm = new Uint8Array(bw * bh); let c2 = 0;
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (m[y * W + x]) { mm[(y + 2) * bw + x + 2] = 1; c2 += 1; }
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const wx = x - 2, wy = y - 2; if (wx >= 0 && wy >= 0 && wx < W && wy < H && whole.m[wy * W + wx]) continue;
      let by = false; for (let dy = -2; dy <= 2 && !by; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const nx = wx + dx, ny = wy + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && m[ny * W + nx]) { by = true; break; } }
      if (!by) continue; const X = bx0 + x, Y = by0 + y; let sx: number, sy: number;
      if (stiff) { sx = X - tx; sy = Y - ty; } else { const ux = (X - b.cx) / sc, uy = (Y - b.cy) / sc; sx = Math.round(a.cx + ux * cos + uy * sin); sy = Math.round(a.cy - ux * sin + uy * cos); }
      const u = sx - ex0, v = sy - ey0; if (u < 0 || v < 0 || u >= ew || v >= eh || !ext[v * ew + u]) continue; mm[y * bw + x] = 1; c2 += 1; }
    return { ...carried, x0: bx0, y0: by0, w: bw, h: bh, m: mm, count: c2 }; }
}

/** how far his part is turned on this picture (radians, -90..90 degrees), read from the long way of the two shapes; 0 when either is not clearly long */
export function turnOf(part0: HalfMask, carried: HalfMask): number {
  const ang = (p: HalfMask): [number, number] | null => { let n = 0, sx = 0, sy = 0; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { n += 1; sx += u; sy += v; }
    if (n < 30) return null; const cx = sx / n, cy = sy / n; let xx = 0, yy = 0, xy = 0; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { const dx = u - cx, dy = v - cy; xx += dx * dx; yy += dy * dy; xy += dx * dy; }
    const t = Math.hypot(xx - yy, 2 * xy); return [0.5 * Math.atan2(2 * xy, xx - yy), (xx + yy + t) / Math.max(0.01 * n, xx + yy - t)]; };
  const a = ang(part0), b = ang(carried); if (!a || !b || a[1] <= 2 || b[1] <= 2) return 0;
  let rot = b[0] - a[0]; while (rot > Math.PI / 2) rot -= Math.PI; while (rot <= -Math.PI / 2) rot += Math.PI; return rot;
}
