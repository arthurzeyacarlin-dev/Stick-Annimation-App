// (Nov 29 17:55, Arthur: "when I draw over something like a tank or a dragon or a bike, Multi-Frame catches that EXACT thing... looks at
// every single frame, where it appears and where it doesn't... complicated movements... that's why you cannot use my drawing. He
// learns.") THE THING BY ITS OWN SHAPE. The thing is the lines of the AI's drawing that his paint (or eraser) touched on his frame.
// On every other frame that shape is fitted onto the frame's own lines - moved, turned, bigger or smaller - and where it fits, the
// lines right there ARE the thing (in their own shape on that frame). Where it does not fit, the thing is not on that frame and the
// frame stays as it is. Pure pixel work, no AI, free. (The Nov 27 shape-follower that passed his hollow-head test, made for this.)

export type ShapePic = { width: number; height: number; data: ArrayLike<number> };
export type Pose = { x: number; y: number; r: number; s: number };   // where the shape's centre is (full pixels), turned (radians), times bigger
export type LineRule = { lo: number; hi: number };                     // how bright the thing's lines are (0 black .. 255)

const SOFT = 40;
const NBX = [1, -1, 0, 0], NBY = [0, 0, 1, -1];
// (pairs of opposite ways: across, up-down, the two slants)
const DX8 = [1, -1, 0, 0, 1, -1, 1, -1], DY8 = [0, 0, 1, -1, 1, -1, -1, 1];
const NBX8 = [1, 0, 1, 1], NBY8 = [0, 1, 1, -1];   // (the 4 ways across: across, down, both slants)
const HIST = new Int32Array(33);
/** the frame's lines of the thing's brightness, at HALF size (fast), as a distance map: how far each spot is from such a line */
export function lineDistance(pic: ShapePic, rule: LineRule): { w: number; h: number; d: Float32Array; lum: Uint8Array } {
  const W = pic.width, w = pic.width >> 1, h = pic.height >> 1, d = pic.data, on = new Uint8Array(w * h), lum = new Uint8Array(w * h), lo3 = rule.lo * 3, hi3 = rule.hi * 3;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let hit = 0;
    { const i = ((2 * y) * W + 2 * x) * 4, a = d[i + 3] / 255; lum[y * w + x] = Math.round(((d[i] + d[i + 1] + d[i + 2]) / 3) * a + 255 * (1 - a)); }
    for (let k = 0; k < 4 && !hit; k += 1) {
      const i = ((2 * y + (k >> 1)) * W + 2 * x + (k & 1)) * 4; if (d[i + 3] <= 128) continue;
      const R = d[i], G = d[i + 1], B = d[i + 2]; if (Math.max(R, G, B) - Math.min(R, G, B) > SOFT) continue;
      const L3 = R + G + B; if (L3 >= lo3 && L3 <= hi3) hit = 1;
    }
    on[y * w + x] = hit;
  }
  return { w, h, d: distanceTo(on, w, h), lum };
}

/** The same line map from a half-size greyscale picture (made fast by the image library): dark = a line (no colour test). */
export function lineDistanceFromGrey(grey: ArrayLike<number>, w: number, h: number, rule: LineRule): { w: number; h: number; d: Float32Array; lum: Uint8Array } {
  const on = new Uint8Array(w * h), lum = new Uint8Array(w * h);
  for (let j = 0; j < w * h; j += 1) { const g = grey[j]; lum[j] = g; on[j] = g >= rule.lo && g <= rule.hi ? 1 : 0; }
  return { w, h, d: distanceTo(on, w, h), lum };
}

export function edt1d(f: Float32Array, n: number, out: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
  for (let q = 1; q < n; q += 1) {
    if (f[q] === Infinity) continue;
    if (f[v[k]] === Infinity) { v[k] = q; continue; }
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k -= 1; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k += 1; v[k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  if (f[v[0]] === Infinity) { for (let q = 0; q < n; q += 1) out[q] = Infinity; return; }
  k = 0;
  for (let q = 0; q < n; q += 1) { while (z[k + 1] < q) k += 1; out[q] = (q - v[k]) ** 2 + f[v[k]]; }
}
/** distance (not squared) to the nearest "on" spot */
export function distanceTo(on: Uint8Array, w: number, h: number): Float32Array {
  const n = Math.max(w, h), f = new Float32Array(n), o = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), d2 = new Float32Array(w * h);
  for (let x = 0; x < w; x += 1) { for (let y = 0; y < h; y += 1) f[y] = on[y * w + x] ? 0 : Infinity; edt1d(f, h, o, v, z); for (let y = 0; y < h; y += 1) d2[y * w + x] = o[y]; }
  for (let y = 0; y < h; y += 1) { for (let x = 0; x < w; x += 1) f[x] = d2[y * w + x]; edt1d(f, w, o, v, z); for (let x = 0; x < w; x += 1) d2[y * w + x] = Math.sqrt(o[x]); }
  return d2;
}

/** How well the shape (points relative to its centre, full pixels) lies on the frame's lines at this pose: the average miss, in
 *  half pixels, of its best-fitting 70% (a part hidden behind something else, or bent, doesn't spoil it). 99 = mostly off the picture. */
function fitAt(pts: Float32Array, step: number, L: { w: number; h: number; d: Float32Array }, p: Pose, buf: Float32Array, ept?: Float32Array): number {
  const ca = Math.cos(p.r) * p.s * 0.5, sa = Math.sin(p.r) * p.s * 0.5, cx = p.x * 0.5, cy = p.y * 0.5;
  let k = 0, off = 0;
  for (let i = 0; i < pts.length; i += 2 * step) {
    const X = Math.round(cx + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(cy + sa * pts[i] + ca * pts[i + 1]);
    if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) { off += 1; continue; }
    buf[k++] = Math.min(8, L.d[Y * L.w + X]);
  }
  if (k < 10 || off * 2 > k + off) return 99;
  // (the best 70%, counted in small steps instead of sorted: fast)
  const H = HIST; H.fill(0); for (let i = 0; i < k; i += 1) H[Math.min(32, Math.floor(buf[i] * 4))] += 1;
  const m = Math.max(1, Math.floor(k * 0.7)); let c = 0, left = m; for (let b = 0; b <= 32 && left > 0; b += 1) { const t = Math.min(left, H[b]); c += t * (b + 0.5) / 4; left -= t; }
  // (the open space round it on his frame must be open here too: a filled head is never a rock)
  let fill = 0;
  if (ept && ept.length) { let n = 0, inked = 0; const es = Math.max(1, Math.floor(ept.length / 2 / 120)); for (let i = 0; i < ept.length; i += 2 * es) { const X = Math.round(cx + ca * ept[i] - sa * ept[i + 1]), Y = Math.round(cy + sa * ept[i] + ca * ept[i + 1]); if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue; n += 1; if (L.d[Y * L.w + X] < 0.5) inked += 1; } if (n) fill = inked / n; }
  // (it does not turn or change size without a reason: a round-ish rock would otherwise drift round and shrink, frame by frame)
  let turn = Math.abs(p.r) % (2 * Math.PI); if (turn > Math.PI) turn = 2 * Math.PI - turn;
  return c / m + 6 * fill + 0.25 * turn + 0.8 * Math.abs(p.s - 1);
}

/** Where is the shape on this frame? Looked for around where it was on the frame next to it; when that fails, all over the picture
 *  and all the way round (it left and came back, it flipped). null = it is not clearly on this frame. */
export function findShape(pts: Float32Array, L: { w: number; h: number; d: Float32Array; lum?: Uint8Array }, near: Pose, opts: { wideOk?: boolean; around?: { x: number; y: number; r: number; dist: number; turn: number } } = {}, ept?: Float32Array, lum?: Uint8Array): (Pose & { fit: number }) | null {
  const n = pts.length / 2, step = Math.max(1, Math.floor(n / 260)), buf = new Float32Array(Math.ceil(n / step) + 2);
  const GOOD = 1.6, OK = 2.4;
  let best = { ...near, fit: fitAt(pts, step, L, near, buf, ept) };
  const tryAt = (p: Pose) => { const f = fitAt(pts, step, L, p, buf, ept); if (f < best.fit) best = { ...p, fit: f }; };
  // around where it was: moved up to ~50 pixels (when it is not already right there)
  if (best.fit > 1.0) for (let dy = -48; dy <= 48; dy += 6) for (let dx = -48; dx <= 48; dx += 6) tryAt({ ...near, x: near.x + dx, y: near.y + dy });
  let was = -1;
  const refine = (rounds = 3) => {
    was = -1;
    for (let round = 0; round < rounds; round += 1) {
      const c = { ...best };
      if (round > 0 && c.fit === was) break;   // (the last round found nothing better: it is there)
      was = c.fit;
      for (const ds of [0.93, 1, 1.07]) for (const dr of [-0.14, -0.07, 0, 0.07, 0.14]) for (let dy = -4; dy <= 4; dy += 2) for (let dx = -4; dx <= 4; dx += 2) {
        tryAt({ x: c.x + dx, y: c.y + dy, r: c.r + dr, s: Math.min(near.s * 1.25, Math.max(near.s * 0.8, c.s * ds)) });
      }
    }
  };
  refine();
  const local = best.fit <= GOOD;   // (followed from the frame next to it: an easy, trusted step)
  if (best.fit > GOOD && opts.wideOk !== false) {
    // (far away, turned any way, or it came back after leaving the picture): a coarse look all over, then the best few refined
    const W2 = L.w * 2, H2 = L.h * 2, cands: (Pose & { fit: number })[] = [];
    const grid = Math.max(24, Math.round(Math.min(W2, H2) / 14));
    // (a plain thing - a straight bar - is only looked for again near where it was last, turned about the same way: a bar fits
    // every other bar in the picture)
    const A = opts.around, turns: number[] = [];
    if (A) for (let k = -2; k <= 2; k += 1) turns.push(A.r + k * (A.turn / 2)); else for (let r = -Math.PI; r < Math.PI; r += Math.PI / 6) turns.push(r);
    for (const r of turns) for (let y = grid / 2; y < H2; y += grid) for (let x = grid / 2; x < W2; x += grid) {
      if (A && Math.hypot(x - A.x, y - A.y) > A.dist) continue;
      const p = { x, y, r, s: near.s }, f = fitAt(pts, step * 2, L, p, buf, ept); if (f < 3.2) cands.push({ ...p, fit: f });
    }
    cands.sort((a, b) => a.fit - b.fit);
    const keep = best;
    for (const c of cands.slice(0, 3)) {
      best = { ...c, fit: fitAt(pts, step, L, c, buf, ept) };
      for (let dy = -grid / 2; dy <= grid / 2; dy += 6) for (let dx = -grid / 2; dx <= grid / 2; dx += 6) tryAt({ ...c, x: c.x + dx, y: c.y + dy });
      refine(2);
      if (best.fit < keep.fit) { keep.x = best.x; keep.y = best.y; keep.r = best.r; keep.s = best.s; keep.fit = best.fit; }
    }
    best = keep;
  }
  { const A = opts.around; if (A) { let dr = (best.r - A.r) % (2 * Math.PI); if (dr > Math.PI) dr -= 2 * Math.PI; if (dr < -Math.PI) dr += 2 * Math.PI; if (Math.hypot(best.x - A.x, best.y - A.y) > A.dist || Math.abs(dr) > A.turn) return null; } }
  if (best.fit > OK) return null;
  const strict = !local;   // (found far away after it was lost: it must pass every check below)
  if (strict && best.fit > 1.1) return null;   // (and it must fit very closely: a roughly rock-shaped seat is not the rock)
  // (it must REALLY be there: most of its lines lie right on lines of this frame - a bit of ground line where the rock will roll in
  // later is not the rock)
  { const ca = Math.cos(best.r) * best.s * 0.5, sa = Math.sin(best.r) * best.s * 0.5, cx = best.x * 0.5, cy = best.y * 0.5; let on = 0, hit = 0;
    for (let i = 0; i < pts.length; i += 2 * step) { const X = Math.round(cx + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(cy + sa * pts[i] + ca * pts[i + 1]); if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue; on += 1; if (L.d[Y * L.w + X] <= 1.5) hit += 1; }
    if (on < 10 || hit < 0.6 * on) return null; }
  // (it must LOOK the same there, point by point: a grey rock with a black edge is not a solid black head)
  if (strict && lum && L.lum) { const ca = Math.cos(best.r) * best.s * 0.5, sa = Math.sin(best.r) * best.s * 0.5, cx = best.x * 0.5, cy = best.y * 0.5; let n = 0, diff = 0;
    let mine = 0;
    for (let i = 0, k = 0; i < pts.length; i += 2 * step, k += step) { const X = Math.round(cx + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(cy + sa * pts[i] + ca * pts[i + 1]); if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue; n += 1; diff += L.lum[Y * L.w + X]; mine += lum[k]; }
    if (n >= 10 && Math.abs(diff / n - mine / n) > 45) return null; }
  // (found far away: point by point it must look the same too - most of its spots within a small step of how light they were)
  if (strict && lum && L.lum) { const ca = Math.cos(best.r) * best.s * 0.5, sa = Math.sin(best.r) * best.s * 0.5, cx = best.x * 0.5, cy = best.y * 0.5; const ds: number[] = [];
    for (let i = 0, k = 0; i < pts.length; i += 2 * step, k += step) { const X = Math.round(cx + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(cy + sa * pts[i] + ca * pts[i + 1]); if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue; ds.push(Math.abs(L.lum[Y * L.w + X] - lum[k])); }
    ds.sort((a, b) => a - b); if (ds.length >= 10 && ds[Math.floor(ds.length / 2)] > 35) return null; }   // (how light it is overall: a wheel in front of the rock changes that little)
  // (and right next to its lines there must be the open space it has on his frame: a cluttered gear or a whole filled head fills
  // that narrow band all round; a tube crossing a wheel only touches it in a few places)
  { const ca = Math.cos(best.r) * best.s * 0.5, sa = Math.sin(best.r) * best.s * 0.5, cx = best.x * 0.5, cy = best.y * 0.5;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const at: number[] = [];
    for (let i = 0; i < pts.length; i += 2) { const X = Math.round(cx + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(cy + sa * pts[i] + ca * pts[i + 1]); at.push(X, Y); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
    const B = 5; x0 = Math.max(0, x0 - B); y0 = Math.max(0, y0 - B); x1 = Math.min(L.w - 1, x1 + B); y1 = Math.min(L.h - 1, y1 + B);
    if (strict && x1 >= x0 && y1 >= y0) {
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1, zone = new Uint8Array(bw * bh);   // 2 = on its lines, 1 = the band right next to them
      for (let k = 0; k < at.length; k += 2) for (let dy = -B; dy <= B; dy += 1) for (let dx = -B; dx <= B; dx += 1) { const X = at[k] + dx - x0, Y = at[k + 1] + dy - y0; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const v = Math.abs(dx) <= 2 && Math.abs(dy) <= 2 ? 2 : 1; if (zone[Y * bw + X] < v) zone[Y * bw + X] = v; }
      let onIt = 0, beside = 0, bandN = 0;
      for (let q = 0; q < bw * bh; q += 1) { if (!zone[q]) continue; const ink = L.d[(y0 + ((q / bw) | 0)) * L.w + x0 + (q % bw)] < 0.5; if (zone[q] === 2) { if (ink) onIt += 1; } else { bandN += 1; if (ink) beside += 1; } }
      if (bandN > 20 && beside > 0.35 * bandN) return null;
    } }
  return { ...best, strict } as Pose & { fit: number };
}

/** The thing's own pixels on a frame where the shape lies at this pose: the lines of its brightness right at the placed shape. */
export function shapePixels(pic: ShapePic, pts: Float32Array, pose: Pose, rule: LineRule, reach = 3, lum?: ArrayLike<number>, soft = SOFT): { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] } | null {
  const W = pic.width, H = pic.height, d = pic.data, ca = Math.cos(pose.r) * pose.s, sa = Math.sin(pose.r) * pose.s;
  let x0 = W, y0 = H, x1 = -1, y1 = -1; const at: number[] = [];
  for (let i = 0; i < pts.length; i += 2) { const X = Math.round(pose.x + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(pose.y + sa * pts[i] + ca * pts[i + 1]); at.push(X, Y); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  const R = Math.max(2, Math.round(reach * pose.s));
  x0 = Math.max(0, x0 - R); y0 = Math.max(0, y0 - R); x1 = Math.min(W - 1, x1 + R); y1 = Math.min(H - 1, y1 + R);
  if (x1 < x0 || y1 < y0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, mask = new Uint8Array(w * h), lo3 = rule.lo * 3, hi3 = rule.hi * 3; let count = 0;
  for (let k = 0; k < at.length; k += 2) for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) {
    const X = at[k] + dx, Y = at[k + 1] + dy; if (X < x0 || Y < y0 || X > x1 || Y > y1) continue;
    const q = (Y - y0) * w + (X - x0); if (mask[q]) continue;
    const i = (Y * W + X) * 4; if (d[i + 3] <= 128) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) > soft) continue;
    const L3 = r + g + b; if (L3 < lo3 || L3 > hi3) continue;
    // (taking it off: only what LOOKS like that part of it - a black wheel line passing over a grey rock is not the rock)
    if (lum && Math.abs(L3 / 3 - lum[k >> 1]) > 45) continue;
    mask[q] = 1; count += 1;
  }
  let mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
  return count >= 12 ? { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] } : null;
}

/** The shape learned from his frame: the lines (of the thing's brightness) his paint or eraser touched, as points around their
 *  middle (at most `max`, spread evenly). */
export function shapeFrom(pic: ShapePic, touched: (x: number, y: number) => boolean, x0: number, y0: number, x1: number, y1: number, rule: LineRule, max = 2400): { pts: Float32Array; ept: Float32Array; lum: Uint8Array; box: [number, number, number, number]; count: number } | null {
  const W = pic.width, d = pic.data, lo3 = rule.lo * 3, hi3 = rule.hi * 3, list: number[] = [];
  let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
  for (let y = Math.max(0, y0); y <= Math.min(pic.height - 1, y1); y += 1) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x += 1) {
    if (!touched(x, y)) continue;
    const i = (y * W + x) * 4; if (d[i + 3] <= 128) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) > SOFT) continue;
    const L3 = r + g + b; if (L3 < lo3 || L3 > hi3) continue;
    list.push(x, y); if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
  }
  const count = list.length / 2; if (count < 40) return null;
  const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2, step = Math.max(1, Math.ceil(count / max)), pts: number[] = [];
  const lumOf: number[] = [];
  for (let k = 0; k < count; k += step) { pts.push(list[2 * k] - cx, list[2 * k + 1] - cy); const i = (list[2 * k + 1] * W + list[2 * k]) * 4, a = d[i + 3] / 255; lumOf.push(Math.round(((d[i] + d[i + 1] + d[i + 2]) / 3) * a + 255 * (1 - a))); }
  // (the open space right round it on his frame - 3 to 7 pixels off its lines, with no ink at all: that stays open where it is)
  const isInk = (x: number, y: number) => { if (x < 0 || y < 0 || x >= W || y >= pic.height) return false; const i = (y * W + x) * 4; return d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] < 3 * 235; };
  const mine = new Set<number>(); for (let k = 0; k < count; k += 1) mine.add(list[2 * k + 1] * W + list[2 * k]);
  const empty: number[] = [];
  for (let k = 0; k < count; k += Math.max(1, Math.ceil(count / 900))) {
    const x = list[2 * k], y = list[2 * k + 1];
    for (const [dx, dy] of [[5, 0], [-5, 0], [0, 5], [0, -5]]) {
      const X = x + dx, Y = y + dy; if (mine.has(Y * W + X)) continue;
      let clear = true; for (let ry = -2; ry <= 2 && clear; ry += 1) for (let rx = -2; rx <= 2 && clear; rx += 1) if (isInk(X + rx, Y + ry)) clear = false;
      if (clear) empty.push(X - cx, Y - cy);
    }
  }
  return { pts: Float32Array.from(pts), ept: Float32Array.from(empty), lum: Uint8Array.from(lumOf), box: [bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1], count };
}

/** Follow the shape over the frames first..last, walking out from his frame both ways (each frame starts from where it was on the
 *  frame next to it). moves = where its centre is on each frame, against his frame (dx, dy full pixels; rot degrees; scale). */
export async function followShape(load: (picture: number) => Promise<ShapePic>, own: number, pts: Float32Array, box: readonly number[], rule: LineRule, first: number, last: number, ept?: Float32Array, count = 0, lum?: Uint8Array, lines?: (picture: number) => Promise<{ w: number; h: number; d: Float32Array; lum: Uint8Array }>): Promise<{ moves: Map<number, { dx: number; dy: number; rot: number; scale: number }>; unseen: Set<number> }> {
  const c0 = { x: box[0] + box[2] / 2, y: box[1] + box[3] / 2, r: 0, s: 1 };
  // (the next frames are read while this one is looked at: reading is most of the time)
  const ahead = new Map<number, Promise<{ w: number; h: number; d: Float32Array; lum: Uint8Array }>>();
  const linesOf = (i: number) => { if (!lines) return null; let p = ahead.get(i); if (!p) { p = lines(i); ahead.set(i, p); } return p; };
  const moves = new Map<number, { dx: number; dy: number; rot: number; scale: number }>(), unseen = new Set<number>();
  // (Nov 29 19:16, the extra arm) is the thing PLAIN - does it still fit its own frame moved a fifth of its size, or turned a little (a
  // straight bar does; a wheel, a rock, a dragon's head do not)? A plain thing, once lost, is only looked for again near where it was
  // last seen and turned about the same way - never all over the picture, where every other bar would do.
  let plain = false;
  { const Lo = lines ? await lines(own) : lineDistance(await load(own), rule), n = pts.length / 2, st = Math.max(1, Math.floor(n / 260)), buf = new Float32Array(Math.ceil(n / st) + 2), sz = 0.2 * Math.max(box[2], box[3]);
    // (moved along its own long direction - a bar slides along itself - and across it)
    let sxx = 0, syy = 0, sxy = 0; for (let i = 0; i < pts.length; i += 2) { sxx += pts[i] * pts[i]; syy += pts[i + 1] * pts[i + 1]; sxy += pts[i] * pts[i + 1]; }
    const ax = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    for (const a of [ax, ax + Math.PI, ax + Math.PI / 2, ax - Math.PI / 2]) { if (plain) break; const p = { ...c0, x: c0.x + Math.cos(a) * sz, y: c0.y + Math.sin(a) * sz }; if (fitAt(pts, st, Lo, p, buf, ept) <= 1.0) plain = true; }
    for (const dr of [-0.3, 0.3]) if (!plain && fitAt(pts, st, Lo, { ...c0, r: dr }, buf, ept) <= 1.0) plain = true; }
  const reach = 1.5 * Math.max(box[2], box[3]);
  for (const dir of [1, -1]) {
    let near: Pose = { ...c0 }, vel = { x: 0, y: 0, r: 0 };
    for (let i = own + dir; dir > 0 ? i <= last : i >= first; i += dir) {
      if (lines) for (let k = 1; k <= 6; k += 1) { const j = i + dir * k; if (j >= first && j <= last && j !== own) void linesOf(j); }
      const L = lines ? await linesOf(i)! : lineDistance(await load(i), rule);
      ahead.delete(i);
      const guess = { x: near.x + vel.x, y: near.y + vel.y, r: near.r + vel.r, s: near.s };
      let got = findShape(pts, L, guess, plain ? { around: { x: near.x, y: near.y, r: near.r, dist: reach, turn: 0.6 } } : {}, ept, lum);
      // (most of the thing must be there in lines of its own - not a few lines of something else it was squeezed onto)
      if (got && count && (got as { strict?: boolean }).strict) { const px = shapePixels(await load(i), pts, got, rule); if (!px || px.count < 0.45 * count * Math.min(1, got.s * got.s)) got = null; }
      if (!got) { unseen.add(i); vel = { x: 0, y: 0, r: 0 }; continue; }   // (not on this frame: it may come back - looked for again on the next)
      vel = { x: (got.x - near.x) * 0.6, y: (got.y - near.y) * 0.6, r: (got.r - near.r) * 0.6 };
      near = got;
      moves.set(i, { dx: Math.round(got.x - c0.x), dy: Math.round(got.y - c0.y), rot: (got.r * 180) / Math.PI, scale: got.s });
    }
  }
  return { moves, unseen };
}

/** The pose of the shape on a frame from a move (as the panel and the server keep it) */
export const poseOf = (box: readonly number[], move: { dx: number; dy: number; rot?: number; scale?: number }): Pose =>
  ({ x: box[0] + box[2] / 2 + move.dx, y: box[1] + box[3] / 2 + move.dy, r: ((move.rot ?? 0) * Math.PI) / 180, s: move.scale ?? 1 });

/** Take the thing off (its pixels in `found`), closing the gap with the colours right around it - across and up-down - so a line
 *  taken off a beach leaves the beach, and one taken off the white page leaves the page. In place; -> pixels changed. */
export function removeShape(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, found: { x0: number; y0: number; w: number; h: number; mask: Uint8Array }): number {
  const W = pic.width, H = pic.height, d = pic.data, { x0, y0, w, h, mask } = found;
  const inMask = (X: number, Y: number) => { const x = X - x0, y = Y - y0; return x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1; };
  // (its soft edge goes too: 2 pixels around it)
  const hole = new Uint8Array((w + 4) * (h + 4)), hw = w + 4, hx0 = x0 - 2, hy0 = y0 - 2;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) hole[(y + 2 + dy) * hw + x + 2 + dx] = 1;
  const isHole = (X: number, Y: number) => { const x = X - hx0, y = Y - hy0; return x >= 0 && y >= 0 && x < hw && y < h + 4 && hole[y * hw + x] === 1; };
  const out: [number, number, number, number, number][] = [];
  for (let y = 0; y < h + 4; y += 1) for (let x = 0; x < hw; x += 1) {
    if (!hole[y * hw + x]) continue;
    const X = hx0 + x, Y = hy0 + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    // (the nearest colour on each side - across, up-down and both slants; when both sides of one way are the same, that is a line
    // or a band going on under the thing: it is carried straight on, so a ground line under a rock stays one line, and the neck or
    // the slanted back an extra arm lay across stays whole. A line (darker than the other ways) wins; otherwise the nearest way.)
    const side: ([number, number, number, number, number] | null)[] = [];
    for (let s8 = 0; s8 < 8; s8 += 1) {
      const dx = DX8[s8], dy = DY8[s8], unit = dx && dy ? Math.SQRT2 : 1;
      let got: [number, number, number, number, number] | null = null;
      for (let k = 1; k <= 60 && !got; k += 1) { const XX = X + dx * k, YY = Y + dy * k; if (XX < 0 || YY < 0 || XX >= W || YY >= H) break; if (isHole(XX, YY) || inMask(XX, YY)) continue; const i = (YY * W + XX) * 4; got = [d[i], d[i + 1], d[i + 2], d[i + 3], k * unit]; }
      side.push(got);
    }
    const same = (p: typeof side[number], q: typeof side[number]) => Boolean(p && q && Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) + Math.abs(p[3] - q[3]) < 60);
    const mix = (p: [number, number, number, number, number], q: [number, number, number, number, number]) => { const t = p[4] / (p[4] + q[4]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, p[3] + (q[3] - p[3]) * t] as const; };
    const inkOf = (p: typeof side[number]) => (p ? ((p[0] + p[1] + p[2]) / 3) * (p[3] / 255) + 255 * (1 - p[3] / 255) : 255);
    let c: readonly number[] | null = null;
    let pick = -1, pickInk = Infinity, pickFar = Infinity;
    for (let w2 = 0; w2 < 4; w2 += 1) {
      const p = side[2 * w2], q = side[2 * w2 + 1]; if (!same(p, q)) continue;
      const ink = (inkOf(p) + inkOf(q)) / 2, far = p![4] + q![4];
      if (pick < 0 || ink + 60 < pickInk || (Math.abs(ink - pickInk) <= 60 && far < pickFar)) { pick = w2; pickInk = ink; pickFar = far; }
    }
    if (pick >= 0) c = mix(side[2 * pick]!, side[2 * pick + 1]!);
    else { let r = 0, g = 0, b = 0, a = 0, n = 0; for (const p of side) if (p) { const wgt = 1 / p[4]; r += p[0] * wgt; g += p[1] * wgt; b += p[2] * wgt; a += p[3] * wgt; n += wgt; } if (n > 0) c = [r / n, g / n, b / n, a / n]; }
    if (c) out.push([(Y * W + X) * 4, c[0], c[1], c[2], c[3]]);
  }
  for (const [i, r, g, b, a] of out) { d[i] = Math.round(r); d[i + 1] = Math.round(g); d[i + 2] = Math.round(b); d[i + 3] = Math.round(a); }
  return out.length;
}

/** Is this pixel the thing's colour: within `tol` of one of its colours, and nearer its colours than the colours right around it on
 *  his frame (out). Very dark shades are never its colour (an outline, a black head beside it). */
export function thingColour(r: number, g: number, b: number, cols: ArrayLike<number>, out: ArrayLike<number> | null | undefined, tol: number): boolean {
  if ((r + g + b) / 3 < 50) return false;
  let dc = Infinity; for (let c = 0; c < cols.length; c += 3) { const v = Math.abs(r - cols[c]) + Math.abs(g - cols[c + 1]) + Math.abs(b - cols[c + 2]); if (v < dc) dc = v; }
  if (dc > tol) return false;
  if (out) for (let c = 0; c < out.length; c += 3) if (Math.abs(r - out[c]) + Math.abs(g - out[c + 1]) + Math.abs(b - out[c + 2]) < dc) return false;
  return true;
}

/** (a COLOURED thing - a green dragon, a red car) its own pixels where its shape lies: the pixels of its colours within reach of its
 *  area points (a green tree beside it is not it: only what lies where the dragon is, in the dragon's colours). */
export function areaPixels(pic: ShapePic, pts: Float32Array, pose: Pose, cols: ArrayLike<number>, reach: number, out?: ArrayLike<number> | null): { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] } | null {
  const W = pic.width, H = pic.height, d = pic.data, ca = Math.cos(pose.r) * pose.s, sa = Math.sin(pose.r) * pose.s;
  let x0 = W, y0 = H, x1 = -1, y1 = -1; const at: number[] = [];
  for (let i = 0; i < pts.length; i += 2) { const X = Math.round(pose.x + ca * pts[i] - sa * pts[i + 1]), Y = Math.round(pose.y + sa * pts[i] + ca * pts[i + 1]); at.push(X, Y); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  const R = Math.max(2, Math.round(reach * pose.s));
  x0 = Math.max(0, x0 - R); y0 = Math.max(0, y0 - R); x1 = Math.min(W - 1, x1 + R); y1 = Math.min(H - 1, y1 + R);
  if (x1 < x0 || y1 < y0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, near = new Uint8Array(w * h), mask = new Uint8Array(w * h); let count = 0;
  for (let k = 0; k < at.length; k += 2) for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) { const X = at[k] + dx - x0, Y = at[k + 1] + dy - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (!near[y * w + x]) continue;
    const i = ((y0 + y) * W + x0 + x) * 4;
    if (thingColour(d[i], d[i + 1], d[i + 2], cols, out, 75)) { mask[y * w + x] = 1; count += 1; }
  }
  let mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
  return count >= 12 ? { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] } : null;
}

/** Give those pixels his colour, keeping the thing's own light and dark (each pixel as much lighter or darker than the thing's
 *  middle lightness as it was). In place. */
export function paintArea(pic: { width: number; data: Uint8ClampedArray | Uint8Array }, found: { x0: number; y0: number; w: number; h: number; mask: Uint8Array }, to: readonly number[], mid: number): number {
  const W = pic.width, d = pic.data, { x0, y0, w, h, mask } = found; let n = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    if (!mask[y * w + x]) continue; const i = ((y0 + y) * W + x0 + x) * 4, L = (d[i] + d[i + 1] + d[i + 2]) / 3, f = Math.max(0.35, Math.min(1.8, L / Math.max(1, mid)));
    for (let c = 0; c < 3; c += 1) d[i + c] = f <= 1 ? Math.round(to[c] * f) : Math.round(to[c] + (255 - to[c]) * Math.min(1, (f - 1) * 0.8));
    d[i + 3] = 255; n += 1;
  }
  return n;
}

type Found = { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] };
/** (Nov 29 20:45) a coloured thing WITH its dark outline: the found pixels and the dark ink within R pixels of them (so it fades /
 *  grows whole, outline and all). */
export function withOutline(pic: ShapePic, found: Found, R = 4): Found {
  const W = pic.width, H = pic.height, d = pic.data;
  const x0 = Math.max(0, found.x0 - R), y0 = Math.max(0, found.y0 - R), x1 = Math.min(W - 1, found.x0 + found.w - 1 + R), y1 = Math.min(H - 1, found.y0 + found.h - 1 + R);
  if (x1 < x0 || y1 < y0) return found;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, a = new Uint8Array(w * h), b = new Uint8Array(w * h), mask = new Uint8Array(w * h);
  const was = (X: number, Y: number) => { const x = X - found.x0, y = Y - found.y0; return x >= 0 && y >= 0 && x < found.w && y < found.h && found.mask[y * found.w + x] === 1; };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (was(x0 + x, y0 + y)) for (let dx = -R; dx <= R; dx += 1) { const xx = x + dx; if (xx >= 0 && xx < w) a[y * w + xx] = 1; }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (a[y * w + x]) for (let dy = -R; dy <= R; dy += 1) { const yy = y + dy; if (yy >= 0 && yy < h) b[yy * w + x] = 1; }
  // (its outline is dark ink tinted with its own colour - the dragon's dark green - or a thin dark line with the thing on one side
  // and something else on the other. A black stick figure lying over it - inside it on both sides, or thick like a head - is not it.)
  const isDark = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const i = (Y * W + X) * 4; return d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] < 3 * 110 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 60; };
  const edgeLine = (X: number, Y: number) => {
    for (let k = 0; k < 4; k += 1) {
      const dx = NBX8[k], dy = NBY8[k]; let a = 1, c = 1;
      while (a <= 8 && isDark(X + dx * a, Y + dy * a)) a += 1;
      while (c <= 8 && isDark(X - dx * c, Y - dy * c)) c += 1;
      if (a > 8 || c > 8 || a + c > 11) continue;
      if (was(X + dx * a, Y + dy * a) !== was(X - dx * c, Y - dy * c)) return true;
    }
    return false;
  };
  let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const q = y * w + x; if (!b[q]) continue;
    const i = ((y0 + y) * W + x0 + x) * 4, r = d[i], g = d[i + 1], bl = d[i + 2];
    if (!was(x0 + x, y0 + y) && !(isDark(x0 + x, y0 + y) && (Math.max(r, g, bl) - Math.min(r, g, bl) >= 20 || edgeLine(x0 + x, y0 + y)))) continue;
    mask[q] = 1; count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
  }
  return count ? { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] } : found;
}

/** (Nov 29 20:45, Arthur: "more transparent") THE THING MORE SEE-THROUGH: what lies behind it is made the way removing it makes it
 *  (the colours around carried in), and the thing is mixed toward that by t (0 = as it was, 1 = gone). In place. -> pixels changed */
export function fadeShape(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, found: Found, t: number): number {
  const W = pic.width, H = pic.height, d = pic.data, b = behindOf(pic, found); let n = 0;
  const x0 = Math.max(0, found.x0 - 2), y0 = Math.max(0, found.y0 - 2), bw = Math.min(W - 1, found.x0 + found.w + 1) - x0 + 1, bh = Math.min(H - 1, found.y0 + found.h + 1) - y0 + 1;
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
    const q = (y * bw + x) * 5; if (!b[q + 4]) continue;
    const i = ((y0 + y) * W + x0 + x) * 4, a0 = d[i + 3], a1 = b[q + 3], a = a0 + (a1 - a0) * t;
    // (mixed weighing each colour by how solid it is: a black line on the see-through page gets fainter, not greyer)
    for (let c = 0; c < 3; c += 1) d[i + c] = a > 0.5 ? Math.round(((d[i + c] * a0) * (1 - t) + (b[q + c] * a1) * t) / a) : d[i + c];
    d[i + 3] = Math.round(a); n += 1;
  }
  return n;
}

/** what lies BEHIND the thing (its pixels and 2 around them): across and down, the colours on either side of it carried in
 *  smoothly. Black lines lying over it (a rider) are skipped over, never used as a colour. -> its own small box, 5 values a pixel:
 *  r, g, b, how solid, and 1 where it is behind the thing */
export function behindOf(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, found: Found, isBack?: (i: number) => boolean, pad = 2): Uint8ClampedArray {
  const W = pic.width, H = pic.height, d = pic.data;
  const x0 = Math.max(0, found.x0 - pad), y0 = Math.max(0, found.y0 - pad), x1 = Math.min(W - 1, found.x0 + found.w + pad - 1), y1 = Math.min(H - 1, found.y0 + found.h + pad - 1), bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const hole = new Uint8Array(bw * bh), stop = new Uint8Array(bw * bh);
  for (let y = 0; y < found.h; y += 1) for (let x = 0; x < found.w; x += 1) if (found.mask[y * found.w + x]) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = found.x0 + x + dx - x0, Y = found.y0 + y + dy - y0; if (X >= 0 && Y >= 0 && X < bw && Y < bh) hole[Y * bw + X] = 1; }
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x, i = ((y0 + y) * W + x0 + x) * 4; stop[q] = hole[q] || (isBack ? !isBack(i) : d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] < 3 * 110) ? 1 : 0; }
  const sum = new Float32Array(bw * bh * 4), cnt = new Float32Array(bw * bh);
  // (Nov 30 22:00, speed: each pixel's colour weighed by how solid it is, worked out ONCE for the box - the same numbers as before;
  // then the across and down passes walk the box directly)
  const P = new Float64Array(bw * bh * 4);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x, i = ((y0 + y) * W + x0 + x) * 4, al = d[i + 3]; P[q * 4] = (d[i] * al) / 255; P[q * 4 + 1] = (d[i + 1] * al) / 255; P[q * 4 + 2] = (d[i + 2] * al) / 255; P[q * 4 + 3] = al; }
  const run = (n: number, start: number, stride: number) => {
    let k = 0;
    while (k < n) {
      if (!stop[start + k * stride]) { k += 1; continue; }
      let e = k; while (e + 1 < n && stop[start + (e + 1) * stride]) e += 1;
      const a = k > 0 ? start + (k - 1) * stride : -1, b = e + 1 < n ? start + (e + 1) * stride : -1;
      if (a >= 0 || b >= 0) {
        // (nearer an edge counts more; and a run whose two ends AGREE counts far more - across a pole the sky is on both sides, top to
        // bottom it runs from sky to sea: that one would blend them into mud)
        const agree = a >= 0 && b >= 0 ? Math.abs(P[a * 4] - P[b * 4]) + Math.abs(P[a * 4 + 1] - P[b * 4 + 1]) + Math.abs(P[a * 4 + 2] - P[b * 4 + 2]) : 40, damp = 1 + (agree / 25) ** 2;
        for (let j2 = k; j2 <= e; j2 += 1) {
          const q = start + j2 * stride; if (!hole[q]) continue;
          const tt = (j2 - k + 1) / (e - k + 2), wgt = 1 / Math.min(j2 - k + 1, e - j2 + 1) / damp;
          for (let c = 0; c < 4; c += 1) { const va = a >= 0 ? P[a * 4 + c] : P[b * 4 + c], vb = b >= 0 ? P[b * 4 + c] : va; sum[q * 4 + c] += (va + (vb - va) * tt) * wgt; }
          cnt[q] += wgt;
        }
      }
      k = e + 1;
    }
  };
  for (let y = 0; y < bh; y += 1) run(bw, y * bw, 1);
  for (let x = 0; x < bw; x += 1) run(bh, x, bw);
  // (then softened: a box blur over what is behind, so a stray colour inside it does not leave stripes)
  const R = 4, S = new Float64Array((bw + 1) * (bh + 1) * 5), at = (x: number, y: number) => (y * (bw + 1) + x) * 5;
  for (let y = 0; y < bh; y += 1) { const row = [0, 0, 0, 0, 0]; for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (hole[q] && cnt[q] > 0) { for (let c = 0; c < 4; c += 1) row[c] += sum[q * 4 + c] / cnt[q]; row[4] += 1; } const o = at(x + 1, y + 1), u = at(x + 1, y); for (let c = 0; c < 5; c += 1) S[o + c] = S[u + c] + row[c]; } }
  const out = new Uint8ClampedArray(bw * bh * 5);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
    const q = y * bw + x; if (!hole[q] || !(cnt[q] > 0)) continue;
    const xa = Math.max(0, x - R), xb = Math.min(bw, x + R + 1), ya = Math.max(0, y - R), yb = Math.min(bh, y + R + 1), A = at(xa, ya), B = at(xb, ya), C = at(xa, yb), D = at(xb, yb), n = S[D + 4] - S[B + 4] - S[C + 4] + S[A + 4];
    const v = [0, 0, 0, 0]; for (let c = 0; c < 4; c += 1) v[c] = (S[D + c] - S[B + c] - S[C + c] + S[A + c]) / n;
    // (stored as plain colour + how solid; behind = 1 marks "this is behind the thing")
    for (let c = 0; c < 3; c += 1) out[q * 5 + c] = v[3] > 0.5 ? Math.round((v[c] * 255) / v[3]) : 0;
    out[q * 5 + 3] = Math.round(v[3]); out[q * 5 + 4] = 1;
  }
  return out;
}

/** (Nov 29 20:45, Arthur: "a bit larger") THE THING BIGGER (or smaller): taken off (the gap closed with the colours around), then
 *  its own pixels put back s times bigger, around the point (ax, ay) of its box (0..1 across and down: 0.5,0.5 = its middle; 0.5,1 =
 *  its bottom stays where it stands). In place. -> pixels of it put down */
export function growShape(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, found: Found, s: number, ax: number, ay: number, lines = false): number {
  const W = pic.width, H = pic.height, d = pic.data, { x0, y0, w, h, mask } = found;
  if (!(s > 0)) return 0;
  if (lines) {
    // (a thing of LINES - a wheel: its lines taken off the way removing does it (a line crossing under it is carried on whole), then
    // put back s times bigger. Nothing else round it is touched.)
    let mx0 = w, my0 = h, mx1 = -1, my1 = -1;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
    if (mx1 < 0) return 0;
    const bx = x0 + mx0, by = y0 + my0, bw = mx1 - mx0 + 1, bh = my1 - my0 + 1, Ax = bx + ax * (bw - 1), Ay = by + ay * (bh - 1), src = new Uint8ClampedArray(d);
    removeShape(pic, found);
    // (each new pixel from the nearest of its own pixels a little way round - the line keeps its thickness when made bigger)
    const tx0 = Math.max(0, Math.floor(Ax + (bx - Ax) * s) - 2), tx1 = Math.min(W - 1, Math.ceil(Ax + (bx + bw - 1 - Ax) * s) + 2), ty0 = Math.max(0, Math.floor(Ay + (by - Ay) * s) - 2), ty1 = Math.min(H - 1, Math.ceil(Ay + (by + bh - 1 - Ay) * s) + 2);
    let n = 0;
    for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) {
      const fx = Ax + (tx - Ax) / s, fy = Ay + (ty - Ay) / s, sx = Math.round(fx), sy = Math.round(fy), lx = sx - x0, ly = sy - y0;
      if (lx < 0 || ly < 0 || lx >= w || ly >= h || !mask[ly * w + lx]) continue;
      const i = (ty * W + tx) * 4, j = (sy * W + sx) * 4;
      d[i] = src[j]; d[i + 1] = src[j + 1]; d[i + 2] = src[j + 2]; d[i + 3] = src[j + 3]; n += 1;
    }
    return n;
  }
  // (the thing SOLID: its pixels and everything they enclose - its belly, its horns, the spots - but not black ink lying over it,
  // a rider: that stays in front, where it is)
  const frontOf = (a: ArrayLike<number>, i: number) => a[i + 3] > 128 && a[i] + a[i + 1] + a[i + 2] < 3 * 110 && Math.max(a[i], a[i + 1], a[i + 2]) - Math.min(a[i], a[i + 1], a[i + 2]) < 20, front = (i: number) => frontOf(d, i);
  const outside = new Uint8Array(w * h), stack: number[] = [];
  const push = (q: number) => { if (!outside[q] && !mask[q]) { outside[q] = 1; stack.push(q); } };
  for (let x = 0; x < w; x += 1) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y += 1) { push(y * w); push(y * w + w - 1); }
  while (stack.length) { const q = stack.pop()!, x = q % w, y = (q / w) | 0; if (x > 0) push(q - 1); if (x < w - 1) push(q + 1); if (y > 0) push(q - w); if (y < h - 1) push(q + w); }
  const solid = new Uint8Array(w * h), rider = new Uint8Array(w * h); let mx0 = w, my0 = h, mx1 = -1, my1 = -1, count = 0, rn = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const q = y * w + x; if (outside[q]) continue; const i = ((y0 + y) * W + x0 + x) * 4;
    if (!mask[q] && front(i)) { rider[q] = 1; rn += 1; }
    if (!mask[q] && (d[i + 3] < 128 || d[i] + d[i + 1] + d[i + 2] >= 735)) continue;   // (the empty page inside a wheel is not the wheel)
    solid[q] = 1; count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
  }
  if (mx1 < 0) return 0;
  // (what is put down bigger is the thing alone: the rider lying over it is filled in with the thing's own colours around him)
  const src = new Uint8ClampedArray(d);
  if (rn) {
    // (his soft edge too: 3 more pixels round him)
    const r2 = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (rider[y * w + x]) for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) r2[Y * w + X] = 1; }
    const rb = behindOf({ width: W, height: H, data: src }, { x0, y0, w, h, mask: r2, count: rn, box: [x0, y0, w, h] }), hx0 = Math.max(0, x0 - 2), hy0 = Math.max(0, y0 - 2), hw = Math.min(W - 1, x0 + w + 1) - hx0 + 1, hh = Math.min(H - 1, y0 + h + 1) - hy0 + 1;
    for (let y = 0; y < hh; y += 1) for (let x = 0; x < hw; x += 1) { const q = (y * hw + x) * 5; if (!rb[q + 4]) continue; const lx = hx0 + x - x0, ly = hy0 + y - y0; if (lx < 0 || ly < 0 || lx >= w || ly >= h || !solid[ly * w + lx]) continue; const i = ((hy0 + y) * W + hx0 + x) * 4; src[i] = rb[q]; src[i + 1] = rb[q + 1]; src[i + 2] = rb[q + 2]; src[i + 3] = rb[q + 3]; } }
  const sf: Found = { x0, y0, w, h, mask: solid, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] };
  const bx = x0 + mx0, by = y0 + my0, bw = mx1 - mx0 + 1, bh = my1 - my0 + 1, Ax = bx + ax * (bw - 1), Ay = by + ay * (bh - 1);
  const orig = new Uint8ClampedArray(d);
  // (where it was: what is behind it, carried in smoothly)
  { const b = behindOf(pic, sf), hx0 = Math.max(0, x0 - 2), hy0 = Math.max(0, y0 - 2), hw = Math.min(W - 1, x0 + w + 1) - hx0 + 1, hh = Math.min(H - 1, y0 + h + 1) - hy0 + 1;
    for (let y = 0; y < hh; y += 1) for (let x = 0; x < hw; x += 1) { const q = (y * hw + x) * 5; if (!b[q + 4]) continue; const i = ((hy0 + y) * W + hx0 + x) * 4, lx = hx0 + x - x0, ly = hy0 + y - y0; if (front(i) && !(lx >= 0 && ly >= 0 && lx < w && ly < h && mask[ly * w + lx])) continue; d[i] = b[q]; d[i + 1] = b[q + 1]; d[i + 2] = b[q + 2]; d[i + 3] = b[q + 3]; } }
  const tx0 = Math.max(0, Math.floor(Ax + (bx - Ax) * s) - 1), tx1 = Math.min(W - 1, Math.ceil(Ax + (bx + bw - 1 - Ax) * s) + 1);
  const ty0 = Math.max(0, Math.floor(Ay + (by - Ay) * s) - 1), ty1 = Math.min(H - 1, Math.ceil(Ay + (by + bh - 1 - Ay) * s) + 1);
  let n = 0;
  for (let ty = ty0; ty <= ty1; ty += 1) for (let tx = tx0; tx <= tx1; tx += 1) {
    const sx = Math.round(Ax + (tx - Ax) / s), sy = Math.round(Ay + (ty - Ay) / s), lx = sx - x0, ly = sy - y0;
    if (lx < 0 || ly < 0 || lx >= w || ly >= h || !solid[ly * w + lx]) continue;
    const i = (ty * W + tx) * 4, j = (sy * W + sx) * 4;
    if (frontOf(orig, i) && !(tx - x0 >= 0 && ty - y0 >= 0 && tx - x0 < w && ty - y0 < h && mask[(ty - y0) * w + tx - x0])) continue;   // (the rider stays in front)
    d[i] = src[j]; d[i + 1] = src[j + 1]; d[i + 2] = src[j + 2]; d[i + 3] = src[j + 3]; n += 1;
  }
  return n;
}

// ---- (Nov 29 18:35, Arthur: "a worm, a wheel, a dog, which is very fluid... like jelly") A THING THAT CHANGES SHAPE, IN PIECES.
// Its area is cut into a few pieces (body, each wing, tail, head...). Each piece is nearly rigid and is fitted on its own onto the
// frame's outlines, starting from where it was; a piece that can't be made out goes along with the others. The thing is "on" a frame
// when enough of its pieces are found.
export type Piece = { pts: Float32Array; area: Float32Array; cx: number; cy: number; count: number; areaCount: number };
type LineMap = { w: number; h: number; d: Float32Array; lum?: Uint8Array };

/** where each piece lies on this frame, starting from where the whole thing is moved to (move of the thing's centre) */
export function fitPieces(L: LineMap, pieces: readonly Piece[], box: readonly number[], near: readonly ({ x: number; y: number; r: number; s: number } | null)[]): ({ x: number; y: number; r: number; s: number; fit: number } | null)[] {
  return pieces.map((p, i) => {
    const g = near[i]; if (!g || p.pts.length < 40) return null;
    return findShape(p.pts, L, g, { wideOk: false });
  });
}

/** Follow the pieces over the frames, walking out from his frame both ways. moves = how the thing's centre moved on each frame (the
 *  average of its pieces found there); unseen = frames where too few of its pieces are found. */
export async function followPieces(lines: (picture: number) => Promise<LineMap>, own: number, pieces: readonly Piece[], box: readonly number[], first: number, last: number): Promise<{ moves: Map<number, { dx: number; dy: number; rot: number; scale: number }>; unseen: Set<number> }> {
  const c0x = box[0] + box[2] / 2, c0y = box[1] + box[3] / 2;
  const moves = new Map<number, { dx: number; dy: number; rot: number; scale: number }>(), unseen = new Set<number>();
  const need = Math.max(1, Math.ceil(pieces.filter((p) => p.pts.length >= 40).length * 0.4));
  const ahead = new Map<number, Promise<LineMap>>();
  const linesOf = (i: number) => { let p = ahead.get(i); if (!p) { p = lines(i); ahead.set(i, p); } return p; };
  for (const dir of [1, -1]) {
    let at = pieces.map((p) => ({ x: c0x + p.cx, y: c0y + p.cy, r: 0, s: 1 }));
    let shift = { x: 0, y: 0 };
    for (let i = own + dir; dir > 0 ? i <= last : i >= first; i += dir) {
      for (let k = 1; k <= 10; k += 1) { const j = i + dir * k; if (j >= first && j <= last && j !== own) void linesOf(j); }
      const L = await linesOf(i); ahead.delete(i);
      const guess = at.map((a) => ({ ...a, x: a.x + shift.x, y: a.y + shift.y }));
      const got = fitPieces(L, pieces, box, guess);
      const found = got.map((g, k) => (g ? { k, g } : null)).filter((v): v is { k: number; g: { x: number; y: number; r: number; s: number; fit: number } } => Boolean(v));
      if (found.length < need) { unseen.add(i); shift = { x: 0, y: 0 }; continue; }
      // the whole thing moved by what its found pieces moved (on average); a piece not found goes along with them
      let mx = 0, my = 0; for (const { k, g } of found) { mx += g.x - (c0x + pieces[k].cx); my += g.y - (c0y + pieces[k].cy); } mx /= found.length; my /= found.length;
      let sx = 0, sy = 0; for (const { k, g } of found) { sx += g.x - guess[k].x; sy += g.y - guess[k].y; } shift = { x: (sx / found.length) * 0.5, y: (sy / found.length) * 0.5 };
      at = at.map((a, k) => { const g = got[k]; return g ? { x: g.x, y: g.y, r: g.r, s: g.s } : { x: c0x + pieces[k].cx + mx, y: c0y + pieces[k].cy + my, r: a.r, s: a.s }; });
      moves.set(i, { dx: Math.round(mx), dy: Math.round(my), rot: 0, scale: 1 });
    }
  }
  return { moves, unseen };
}

/** The thing's own pixels on a frame, piece by piece (each piece fitted near where the thing is moved to), in its colours; the small
 *  gaps between pieces are closed with pixels of its colours right beside what was found. */
export function piecesPixels(pic: ShapePic, L: LineMap, pieces: readonly Piece[], box: readonly number[], move: { dx: number; dy: number }, cols: ArrayLike<number>, out?: ArrayLike<number> | null): { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] } | null {
  const c0x = box[0] + box[2] / 2 + move.dx, c0y = box[1] + box[3] / 2 + move.dy;
  const got = fitPieces(L, pieces, box, pieces.map((p) => ({ x: c0x + p.cx, y: c0y + p.cy, r: 0, s: 1 })));
  const W = pic.width, H = pic.height, all = new Uint8Array(W * H); let any = false;
  let X0 = W, Y0 = H, X1 = -1, Y1 = -1;
  pieces.forEach((p, k) => {
    const g = got[k] ?? { x: c0x + p.cx, y: c0y + p.cy, r: 0, s: 1 };
    const gap = Math.ceil(Math.sqrt(Math.max(1, p.areaCount / Math.max(1, p.area.length / 2)))) + 2;   // (area points lie on an even grid)
    const f = areaPixels(pic, p.area, g, cols, gap, out); if (!f) return;
    for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.mask[y * f.w + x]) { const X = f.x0 + x, Y = f.y0 + y; all[Y * W + X] = 1; any = true; if (X < X0) X0 = X; if (X > X1) X1 = X; if (Y < Y0) Y0 = Y; if (Y > Y1) Y1 = Y; }
  });
  if (!any) return null;
  // (gaps between pieces: pixels of its colours within 6 pixels of what was found)
  const d = pic.data, P = 6;
  X0 = Math.max(0, X0 - P); Y0 = Math.max(0, Y0 - P); X1 = Math.min(W - 1, X1 + P); Y1 = Math.min(H - 1, Y1 + P);
  const w = X1 - X0 + 1, h = Y1 - Y0 + 1, mask = new Uint8Array(w * h); let count = 0;
  // (near = something found at one of the spots 0, 2, 4 or 6 pixels across and down: worked out a row at a time, then a column)
  const ry0 = Math.max(0, Y0 - P), ry1 = Math.min(H - 1, Y1 + P), rh = ry1 - ry0 + 1, rowNear = new Uint8Array(w * rh);
  for (let yy = 0; yy < rh; yy += 1) { const Y = ry0 + yy; for (let x = 0; x < w; x += 1) { const X = X0 + x; let on = 0; for (let dx = -P; dx <= P && !on; dx += 2) { const XX = X + dx; if (XX >= 0 && XX < W && all[Y * W + XX]) on = 1; } rowNear[yy * w + x] = on; } }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const X = X0 + x, Y = Y0 + y; if (all[Y * W + X]) { mask[y * w + x] = 1; count += 1; continue; }
    let near = false; for (let dy = -P; dy <= P && !near; dy += 2) { const YY = Y + dy; if (YY >= ry0 && YY <= ry1 && rowNear[(YY - ry0) * w + x]) near = true; }
    if (!near) continue;
    const i = (Y * W + X) * 4;
    if (thingColour(d[i], d[i + 1], d[i + 2], cols, out, 75)) { mask[y * w + x] = 1; count += 1; }
  }
  // (parts it shows now that it did not show on his frame - a wing opening up - are the same colour and joined to it: the colour runs
  // on from what was found over the same colours, and not further than a quarter of its size again. It steps over a THIN dark line -
  // at most 8 pixels, the outline between its near wing and its far wing - when right behind it is its colour again; what is not its
  // colour - the bush, the grass - is nearer the colours around it on his frame and is never taken: thingColour)
  { const ext = Math.round(0.25 * Math.max(box[2], box[3])), E0x = Math.max(0, X0 - ext), E0y = Math.max(0, Y0 - ext), E1x = Math.min(W - 1, X1 + ext), E1y = Math.min(H - 1, Y1 + ext);
    const ew = E1x - E0x + 1, eh = E1y - E0y + 1, grow = new Uint8Array(ew * eh), line = new Uint8Array(ew * eh), st: number[] = [];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { const k = (Y0 + y - E0y) * ew + (X0 + x - E0x); grow[k] = 1; st.push(k); }
    const isCol = (i: number) => thingColour(d[i], d[i + 1], d[i + 2], cols, out, 35);
    const isLine = (i: number) => d[i] + d[i + 1] + d[i + 2] < 3 * 100;
    let head = 0;
    while (head < st.length) {
      const k = st[head++], x = k % ew, y = (k / ew) | 0, i = ((E0y + y) * W + E0x + x) * 4, onLine = grow[k] === 2;
      for (let nb = 0; nb < 4; nb += 1) {
        const XX = x + NBX[nb], YY = y + NBY[nb]; if (XX < 0 || YY < 0 || XX >= ew || YY >= eh) continue; const kk = YY * ew + XX; if (grow[kk]) continue;
        const j = ((E0y + YY) * W + E0x + XX) * 4;
        if (isCol(j) && (onLine || Math.abs(d[j] - d[i]) + Math.abs(d[j + 1] - d[i + 1]) + Math.abs(d[j + 2] - d[i + 2]) <= 40)) { grow[kk] = 1; st.push(kk); continue; }
        if (isLine(j)) { const n = onLine ? line[k] + 1 : 1; if (n > 8) continue; grow[kk] = 2; line[kk] = n; st.push(kk); }
      }
    }
    // (what it ran on to that is thinner than 5 pixels and runs off on its own - a line along the grass's edge - is not a part of it: a
    // new pixel is kept where a 5 x 5 square of it fits, or right beside such a square or what was found (the thin strip of a wing
    // between its bones))
    { const R = 2, sat = new Int32Array((ew + 1) * (eh + 1)), was = new Uint8Array(ew * eh);
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) was[(Y0 + y - E0y) * ew + (X0 + x - E0x)] = 1;
      for (let y = 0; y < eh; y += 1) { let row = 0; for (let x = 0; x < ew; x += 1) { row += grow[y * ew + x] === 1 ? 1 : 0; sat[(y + 1) * (ew + 1) + x + 1] = sat[y * (ew + 1) + x + 1] + row; } }
      const full = (x: number, y: number) => { if (x - R < 0 || y - R < 0 || x + R >= ew || y + R >= eh) return false; const a = sat[(y - R) * (ew + 1) + x - R], b = sat[(y - R) * (ew + 1) + x + R + 1], c = sat[(y + R + 1) * (ew + 1) + x - R], e = sat[(y + R + 1) * (ew + 1) + x + R + 1]; return e - b - c + a === (2 * R + 1) ** 2; };
      const core = new Uint8Array(ew * eh); for (let y = 0; y < eh; y += 1) for (let x = 0; x < ew; x += 1) if (grow[y * ew + x] === 1 && full(x, y)) core[y * ew + x] = 1;
      const solid = new Int32Array((ew + 1) * (eh + 1)), Q = 6;
      for (let y = 0; y < eh; y += 1) { let row = 0; for (let x = 0; x < ew; x += 1) { row += core[y * ew + x] || was[y * ew + x] ? 1 : 0; solid[(y + 1) * (ew + 1) + x + 1] = solid[y * (ew + 1) + x + 1] + row; } }
      const nearSolid = (x: number, y: number) => { const xa = Math.max(0, x - Q), ya = Math.max(0, y - Q), xb = Math.min(ew - 1, x + Q), yb = Math.min(eh - 1, y + Q); return solid[(yb + 1) * (ew + 1) + xb + 1] - solid[ya * (ew + 1) + xb + 1] - solid[(yb + 1) * (ew + 1) + xa] + solid[ya * (ew + 1) + xa] > 0; };
      const drop: number[] = [];
      for (let y = 0; y < eh; y += 1) for (let x = 0; x < ew; x += 1) { const k = y * ew + x; if (grow[k] === 1 && !was[k] && !core[k] && !nearSolid(x, y)) drop.push(k); }
      for (const k of drop) grow[k] = 0; }
    let gx0 = ew, gy0 = eh, gx1 = -1, gy1 = -1, gn = 0; for (let y = 0; y < eh; y += 1) for (let x = 0; x < ew; x += 1) if (grow[y * ew + x] === 1) { gn += 1; if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (y < gy0) gy0 = y; if (y > gy1) gy1 = y; }
    if (gn > count) { const nw = gx1 - gx0 + 1, nh = gy1 - gy0 + 1, m2 = new Uint8Array(nw * nh); for (let y = 0; y < nh; y += 1) for (let x = 0; x < nw; x += 1) m2[y * nw + x] = grow[(gy0 + y) * ew + gx0 + x] === 1 ? 1 : 0; return { x0: E0x + gx0, y0: E0y + gy0, w: nw, h: nh, mask: m2, count: gn, box: [E0x + gx0, E0y + gy0, nw, nh] }; } }
  return { x0: X0, y0: Y0, w, h, mask, count, box: [X0, Y0, w, h] };
}
