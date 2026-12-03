// (Nov 30 07:10, Arthur: "make the system understand and think and literally have a brain for itself. No rules.") THE BRAIN.
// Multi-Frame does not guess by looks any more: it WATCHES the thing move. From his frame the thing's own pixels are carried on,
// frame by frame, by where each bit of the picture really went (motion, measured block by block and smoothed over the thing), and
// then the edge is set by what the picture itself shows there: a colour only the thing has is the thing, a colour only the
// background has is not, and where both have the colour (a brown pole on a brown boat) the thing's own carried shape decides.
// When nothing of it can be carried on, it is not there; when it comes back it is known again by what it is made of. Pure pixel
// math: no AI, nothing paid.

import { fillInside, findByMakeup, makeupOf, segment, type Half, type HalfMask, type Makeup, type Seg } from "./pieceTrack.ts";

const Q = 12;                      // colour steps a channel (1728 colours)
const bin = (r: number, g: number, b: number) => (((r * Q) >> 8) * Q + ((g * Q) >> 8)) * Q + ((b * Q) >> 8);
const colourBin = bin;

/** how far the whole thing moved from A to B: its own pixels matched at every shift (coarse, then exact) */
function wholeShift(A: Half, B: Half, m: HalfMask, reach: number): { dx: number; dy: number; cost: number } {
  const all: number[] = [];
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) all.push(m.x0 + x, m.y0 + y);
  const n0 = all.length / 2, st = Math.max(1, Math.floor(n0 / 320)), pts: number[] = [];
  for (let t = 0; t < n0; t += st) pts.push(all[2 * t], all[2 * t + 1]);
  const n = pts.length / 2, a = A.rgb, b = B.rgb, aw = A.w, bw = B.w, bh = B.h;
  let best = { dx: 0, dy: 0, cost: Infinity };
  const tryAt = (dx: number, dy: number) => {
    let s = 0; const stop = best.cost * n;
    for (let t = 0; t < n; t += 1) {
      const x = pts[2 * t] + dx, y = pts[2 * t + 1] + dy;
      if (x < 0 || y < 0 || x >= bw || y >= bh) { s += 120; continue; }
      const i = (pts[2 * t + 1] * aw + pts[2 * t]) * 3, j = (y * bw + x) * 3;
      const d = Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]);
      s += d > 120 ? 120 : d; if (s > stop) return;
    }
    // (a tie goes to the smaller move: a thing on a flat background does not slide)
    const c = s / Math.max(1, n) + 0.02 * (Math.abs(dx) + Math.abs(dy));
    if (c < best.cost) best = { dx, dy, cost: c };
  };
  tryAt(0, 0);
  for (let dy = -reach; dy <= reach; dy += 4) for (let dx = -reach; dx <= reach; dx += 4) tryAt(dx, dy);
  const c0 = best; for (let dy = c0.dy - 3; dy <= c0.dy + 3; dy += 1) for (let dx = c0.dx - 3; dx <= c0.dx + 3; dx += 1) tryAt(dx, dy);
  return best;
}

/** THE THING ON FRAME B, from where it is on frame A. null = nothing of it could be carried on (it is not there). */
/** what the thing is made of, as he showed it (his frame, and every frame where he put the box right): how much of each colour
 *  the thing has there, and how much what is round it has */
export type Memory = { f: Float32Array; b: Float32Array };
export function remember(F: Half, m: HalfMask, into?: Memory): Memory {
  // (over the WHOLE picture: a colour anything else in the picture has - the line of the horizon - is not the thing's alone)
  const mem = into ?? { f: new Float32Array(Q * Q * Q), b: new Float32Array(Q * Q * Q) }, W = F.w, H = F.h;
  const x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const i = (y * W + x) * 3, c = bin(F.rgb[i], F.rgb[i + 1], F.rgb[i + 2]), mx = x - m.x0, my = y - m.y0; if (mx >= 0 && my >= 0 && mx < m.w && my < m.h && m.m[my * m.w + mx]) mem.f[c] += 1; else mem.b[c] += 1; }
  return mem;
}

export function stepFlow(A: Half, MA: HalfMask, B: Half, reach = 48, memory?: Memory): { mask: HalfMask; cost: number; dx: number; dy: number } | null {
  const W = A.w, H = A.h, a = A.rgb, b = B.rgb;
  if (B.w !== W || B.h !== H || MA.count < 6) return null;
  const g = wholeShift(A, B, MA, reach);
  // ---- the part of the picture looked at: the thing and a margin round it (in A's place)
  const P = 24, rx0 = Math.max(0, MA.x0 - P), ry0 = Math.max(0, MA.y0 - P), rx1 = Math.min(W - 1, MA.x0 + MA.w - 1 + P), ry1 = Math.min(H - 1, MA.y0 + MA.h - 1 + P), rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1;
  const inA = new Uint8Array(rw * rh);
  for (let y = 0; y < MA.h; y += 1) for (let x = 0; x < MA.w; x += 1) if (MA.m[y * MA.w + x]) inA[(MA.y0 + y - ry0) * rw + MA.x0 + x - rx0] = 1;
  // ---- MOTION, block by block (8 x 8): each block of the thing that shows something (an edge, a stripe) is found again on B
  const S = 8, gw = Math.ceil(rw / S), gh = Math.ceil(rh / S), fx = new Float32Array(gw * gh), fy = new Float32Array(gw * gh), ok = new Uint8Array(gw * gh), near = new Uint8Array(gw * gh);
  for (let by = 0; by < gh; by += 1) for (let bx = 0; bx < gw; bx += 1) { let any = 0; for (let y = by * S; y < Math.min(rh, by * S + S) && !any; y += 2) for (let x = bx * S; x < Math.min(rw, bx * S + S); x += 2) if (inA[y * rw + x]) { any = 1; break; } if (any) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = bx + dx, Y = by + dy; if (X >= 0 && Y >= 0 && X < gw && Y < gh) near[Y * gw + X] = 1; } }
  for (let by = 0; by < gh; by += 1) for (let bx = 0; bx < gw; bx += 1) {
    const k = by * gw + bx; fx[k] = g.dx; fy[k] = g.dy; if (!near[k]) continue;
    const X0 = rx0 + bx * S, Y0 = ry0 + by * S, X1 = Math.min(W - 1, X0 + S - 1), Y1 = Math.min(H - 1, Y0 + S - 1);
    // (does it show anything? a flat block can be matched anywhere - it goes with its neighbours)
    let tex = 0; for (let y = Y0; y < Y1; y += 1) for (let x = X0; x < X1; x += 1) { const i = (y * W + x) * 3; tex += Math.abs(a[i] - a[i + 3]) + Math.abs(a[i + 1] - a[i + 4]) + Math.abs(a[i + 2] - a[i + 5]) + Math.abs(a[i] - a[i + W * 3]) + Math.abs(a[i + 1] - a[i + W * 3 + 1]) + Math.abs(a[i + 2] - a[i + W * 3 + 2]); }
    if (tex < 600) continue;
    let bc = Infinity, bdx = g.dx, bdy = g.dy, c0 = Infinity;
    const cost = (dx: number, dy: number) => {
      let s = 0;
      for (let y = Y0; y <= Y1; y += 1) { const yy = y + dy; if (yy < 0 || yy >= H) { s += 360 * (X1 - X0 + 1); continue; }
        for (let x = X0; x <= X1; x += 1) { const xx = x + dx; if (xx < 0 || xx >= W) { s += 360; continue; } const i = (y * W + x) * 3, j = (yy * W + xx) * 3; s += Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]); }
        if (s > bc) return s; }
      return s;
    };
    // (the wide first look goes by every other pixel - a quarter of the work, the same answer; the exact look after it by all)
    const rough = (dx: number, dy: number) => {
      let s = 0;
      for (let y = Y0; y <= Y1; y += 2) { const yy = y + dy; if (yy < 0 || yy >= H) { s += 360 * 4; continue; }
        for (let x = X0; x <= X1; x += 2) { const xx = x + dx; if (xx < 0 || xx >= W) { s += 360; continue; } const i = (y * W + x) * 3, j = (yy * W + xx) * 3; s += Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]); } }
      return s * 4;
    };
    // (a tail whipping round moves far more than the body: looked for up to 12 pixels from the whole thing's move)
    c0 = cost(g.dx, g.dy); bc = c0;
    { let rb = Infinity, rx = g.dx, ry = g.dy;
      for (let dy = -12; dy <= 12; dy += 3) for (let dx = -12; dx <= 12; dx += 3) { const c = rough(g.dx + dx, g.dy + dy) + 4 * (Math.abs(dx) + Math.abs(dy)); if (c < rb) { rb = c; rx = g.dx + dx; ry = g.dy + dy; } }
      if (rx !== g.dx || ry !== g.dy) { const c = cost(rx, ry) + 4 * (Math.abs(rx - g.dx) + Math.abs(ry - g.dy)); if (c < bc) { bc = c; bdx = rx; bdy = ry; } } }
    const mx = bdx, my = bdy; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { if (!dx && !dy) continue; const c = cost(mx + dx, my + dy) + 4 * (Math.abs(mx + dx - g.dx) + Math.abs(my + dy - g.dy)); if (c < bc) { bc = c; bdx = mx + dx; bdy = my + dy; } }
    const px = (X1 - X0 + 1) * (Y1 - Y0 + 1);
    // (found again well, and clearly better there than staying with the whole thing's move - or it IS the whole thing's move)
    if (bc / px <= 75 && (bc <= 0.8 * c0 || (bdx === g.dx && bdy === g.dy))) { fx[k] = bdx; fy[k] = bdy; ok[k] = 1; }
  }
  // (one block going its own way among neighbours that agree is a mistake: the middle of them)
  { const nx = fx.slice(), ny = fy.slice(), vx: number[] = [], vy: number[] = [];
    for (let by = 0; by < gh; by += 1) for (let bx = 0; bx < gw; bx += 1) { const k = by * gw + bx; if (!ok[k]) continue; vx.length = 0; vy.length = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = bx + dx, Y = by + dy; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const q = Y * gw + X; if (ok[q]) { vx.push(fx[q]); vy.push(fy[q]); } }
      if (vx.length >= 4) { vx.sort((p, q) => p - q); vy.sort((p, q) => p - q); const mx2 = vx[vx.length >> 1], my2 = vy[vy.length >> 1]; if (Math.abs(fx[k] - mx2) + Math.abs(fy[k] - my2) > 4) { nx[k] = mx2; ny[k] = my2; } } }
    fx.set(nx); fy.set(ny); }
  // (the flat blocks go with the blocks round them that were found)
  for (let pass = 0; pass < 8; pass += 1) { let left = 0; const add: number[] = [];
    for (let by = 0; by < gh; by += 1) for (let bx = 0; bx < gw; bx += 1) { const k = by * gw + bx; if (ok[k]) continue; let sx = 0, sy = 0, n = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = bx + dx, Y = by + dy; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const q = Y * gw + X; if (ok[q]) { sx += fx[q]; sy += fy[q]; n += 1; } }
      if (n) add.push(k, sx / n, sy / n); else left += 1; }
    for (let t = 0; t < add.length; t += 3) { fx[add[t]] = add[t + 1]; fy[add[t]] = add[t + 2]; ok[add[t]] = 1; }
    if (!left) break; }
  // ---- the thing carried on to B (each pixel of B asks: which pixel of A am I?), in the part of B it can be in
  let lo = 0, hi = 0, lo2 = 0, hi2 = 0;
  for (let k = 0; k < gw * gh; k += 1) { if (fx[k] < lo) lo = fx[k]; if (fx[k] > hi) hi = fx[k]; if (fy[k] < lo2) lo2 = fy[k]; if (fy[k] > hi2) hi2 = fy[k]; }
  const BAND = 6, qx0 = Math.max(0, Math.floor(MA.x0 + lo) - BAND - 2), qy0 = Math.max(0, Math.floor(MA.y0 + lo2) - BAND - 2), qx1 = Math.min(W - 1, Math.ceil(MA.x0 + MA.w - 1 + hi) + BAND + 2), qy1 = Math.min(H - 1, Math.ceil(MA.y0 + MA.h - 1 + hi2) + BAND + 2), qw = qx1 - qx0 + 1, qh = qy1 - qy0 + 1;
  if (qw < 1 || qh < 1) return null;
  const at = (X: number, Y: number) => { let bx = ((X - rx0) / S) | 0, by = ((Y - ry0) / S) | 0; if (bx < 0) bx = 0; else if (bx >= gw) bx = gw - 1; if (by < 0) by = 0; else if (by >= gh) by = gh - 1; return by * gw + bx; };
  const C = 16, cw = Math.ceil(rw / C), ch = Math.ceil(rh / C);
  const shape = new Uint8Array(qw * qh), cellOf = new Int32Array(qw * qh).fill(-1); let carried = 0;
  for (let y = 0; y < qh; y += 1) for (let x = 0; x < qw; x += 1) {
    const X = qx0 + x, Y = qy0 + y; let k = at(X - g.dx, Y - g.dy); k = at(X - fx[k], Y - fy[k]);
    const ax = Math.round(X - fx[k]) - rx0, ay = Math.round(Y - fy[k]) - ry0;
    if (ax >= 0 && ay >= 0 && ax < rw && ay < rh) { cellOf[y * qw + x] = ((ay / C) | 0) * cw + ((ax / C) | 0);
      // (carried only if the place it came from really moved this way - not a slow body's pixel carried by a fast wing's move)
      if (inA[ay * rw + ax]) { const ka = at(ax + rx0, ay + ry0); if (Math.abs(fx[ka] - fx[k]) + Math.abs(fy[ka] - fy[k]) <= 4) { shape[y * qw + x] = 1; carried += 1; } } }
  }
  if (!carried) return null;
  // ---- WHAT THE PICTURE SHOWS: the colours of the thing and of what is round it, as they are on A
  // (known PLACE BY PLACE - each 16 x 16 patch with the patches round it: up at a pole's top only the sky is near, so brown there
  // is the pole's alone; down where it meets the brown boat, brown is both's. And over the whole part looked at, for a colour a
  // place has not seen.)
  const NB = Q * Q * Q, hf = new Float32Array(NB), hb = new Float32Array(NB), lf = new Uint16Array(cw * ch * NB), lb = new Uint16Array(cw * ch * NB);
  // (a colour the thing never had as HE showed it - a red rider who sat down on the dolphin - is carried along inside its shape,
  // but it never counts as the thing's colour: so the rider's head, outside it, is never taken for the thing)
  const known = memory ? knownOf(memory) : null;
  // (the 3 pixels right round the thing teach nothing about the background: that is where a part of it that slipped out lies - its
  // light cap, its soft rim - and it must not be learnt as background, or it could never be taken back)
  const ringA = new Uint8Array(rw * rh);
  { const t = new Uint8Array(rw * rh), R3 = 3;
    for (let y = 0; y < rh; y += 1) { let last = -1e9; for (let x = 0; x < rw; x += 1) { if (inA[y * rw + x]) last = x; if (x - last <= R3) t[y * rw + x] = 1; } last = 1e9; for (let x = rw - 1; x >= 0; x -= 1) { if (inA[y * rw + x]) last = x; if (last - x <= R3) t[y * rw + x] = 1; } }
    for (let x = 0; x < rw; x += 1) { let last = -1e9; for (let y = 0; y < rh; y += 1) { if (t[y * rw + x]) last = y; if (y - last <= R3) ringA[y * rw + x] = 1; } last = 1e9; for (let y = rh - 1; y >= 0; y -= 1) { if (t[y * rw + x]) last = y; if (last - y <= R3) ringA[y * rw + x] = 1; } } }
  const hu = new Float32Array(NB), later: number[] = [];
  for (let y = 0; y < rh; y += 1) for (let x = 0; x < rw; x += 1) { const q = y * rw + x, i = ((ry0 + y) * W + rx0 + x) * 3, c = bin(a[i], a[i + 1], a[i + 2]), cell = (((y / C) | 0) * cw + ((x / C) | 0)) * NB + c;
    if (inA[q]) { if (!known || known[c]) { hf[c] += 1; lf[cell] += 1; } else { hu[c] += 1; later.push(cell); } }
    else if (!ringA[q]) { hb[c] += 1; lb[cell] += 1; } }
  // (a colour new on the thing: if it is only ON the thing - stripes that came into view - it is the thing's; if there is a good
  // deal of it outside too - the rider's red, his head sticking out - it is a passenger)
  // (shades right next to it count as the same colour: a rider's thin red lines are a little paler than his red head)
  { const own = new Int8Array(NB).fill(-1);
    for (const cell of later) { const c = cell % NB;
      if (own[c] < 0) { const r0 = (c / (Q * Q)) | 0, g0 = ((c / Q) | 0) % Q, b0 = c % Q; let inside = 0, outside = 0;
        for (let dr = -1; dr <= 1; dr += 1) for (let dg = -1; dg <= 1; dg += 1) for (let db = -1; db <= 1; db += 1) { const r = r0 + dr, gg = g0 + dg, bb = b0 + db; if (r < 0 || gg < 0 || bb < 0 || r >= Q || gg >= Q || bb >= Q) continue; const o = (r * Q + gg) * Q + bb; inside += hu[o]; outside += hb[o]; }
        own[c] = outside < 0.25 * inside ? 1 : 0; }
      if (own[c]) { hf[c] += 1; lf[cell] += 1; } } }
  // ---- how far each pixel is from the carried shape's edge (inside and outside, up to the band)
  const din = new Uint8Array(qw * qh), dout = new Uint8Array(qw * qh), CAP = BAND + 1;
  for (let q = 0; q < qw * qh; q += 1) { din[q] = shape[q] ? CAP : 0; dout[q] = shape[q] ? 0 : CAP; }
  for (const d of [din, dout]) {
    for (let y = 0; y < qh; y += 1) for (let x = 0; x < qw; x += 1) { const q = y * qw + x; if (!d[q]) continue; let v = d[q]; if (x === 0 || y === 0) { if (d === din) v = Math.min(v, 1); } if (x > 0) v = Math.min(v, d[q - 1] + 1); if (y > 0) v = Math.min(v, d[q - qw] + 1); d[q] = v; }
    for (let y = qh - 1; y >= 0; y -= 1) for (let x = qw - 1; x >= 0; x -= 1) { const q = y * qw + x; if (!d[q]) continue; let v = d[q]; if (x < qw - 1) v = Math.min(v, d[q + 1] + 1); if (y < qh - 1) v = Math.min(v, d[q + qw] + 1); d[q] = v; }
  }
  // ---- the thing on B: its carried shape, with its edge set by the colours. Deep inside, only a colour the thing never has
  // (something passing in front) takes a pixel out; outside, only close by and only a colour the background never has brings one in.
  const out = new Uint8Array(qw * qh), SIG = 4; let count = 0;
  for (let y = 0; y < qh; y += 1) for (let x = 0; x < qw; x += 1) {
    const q = y * qw + x, inS = shape[q] === 1; if (!inS && dout[q] > BAND) continue;
    const sh = inS ? 0.5 + 0.5 * Math.min(1, din[q] / SIG) : 0.5 - 0.5 * Math.min(1, dout[q] / SIG);
    const j = ((qy0 + y) * W + qx0 + x) * 3, c = bin(b[j], b[j + 1], b[j + 2]); let f = 0, k = 0;
    const cell = cellOf[q]; if (cell >= 0) { const cx = cell % cw, cy = (cell / cw) | 0; for (let ey = -1; ey <= 1; ey += 1) { const yy = cy + ey; if (yy < 0 || yy >= ch) continue; for (let ex = -1; ex <= 1; ex += 1) { const xx = cx + ex; if (xx < 0 || xx >= cw) continue; const o = (yy * cw + xx) * NB + c; f += lf[o]; k += lb[o]; } } }
    if (f + k < 3) { f = hf[c]; k = hb[c]; }
    // (a colour hardly seen - a thin light cap, the blur on an edge: the colours right next to it speak for it)
    if (f + k < 3) { const r0 = (c / (Q * Q)) | 0, g0 = ((c / Q) | 0) % Q, b0 = c % Q; f = 0; k = 0; for (let dr = -1; dr <= 1; dr += 1) for (let dg = -1; dg <= 1; dg += 1) for (let db = -1; db <= 1; db += 1) { const r = r0 + dr, gg = g0 + dg, bb = b0 + db; if (r < 0 || gg < 0 || bb < 0 || r >= Q || gg >= Q || bb >= Q) continue; const o = (r * Q + gg) * Q + bb; f += hf[o]; k += hb[o]; } }
    let p = 0.5, w = 0;
    // (a colour says something only when it is all but ONE side's: the thing has it and the background round it has next to none,
    // or the other way round. A colour both have - the pole's brown and the boat's - says nothing: the carried shape decides.)
    if (f + k >= 3) { p = f / (f + k); w = Math.max(0, Math.min(1, (Math.abs(2 * p - 1) - 0.88) / 0.08)); }
    let take = sh * (1 - w) + p * w >= 0.5;
    // (right at its edge - 2 pixels - a pixel that is plainly NOT the background there (nothing round it is anything like that
    // colour) is the thing's own edge: a thin light cap, the soft rim of it. So a thin part never wears away frame after frame.)
    if (!take && !inS && dout[q] <= 2 && w === 0 && cell >= 0) { const r0 = (c / (Q * Q)) | 0, g0 = ((c / Q) | 0) % Q, b0 = c % Q, cx = cell % cw, cy = (cell / cw) | 0; let kk = 0;
      for (let ey = -1; ey <= 1 && !kk; ey += 1) { const yy = cy + ey; if (yy < 0 || yy >= ch) continue; for (let ex = -1; ex <= 1 && !kk; ex += 1) { const xx = cx + ex; if (xx < 0 || xx >= cw) continue; const base = (yy * cw + xx) * NB;
        for (let dr = -1; dr <= 1 && !kk; dr += 1) for (let dg = -1; dg <= 1 && !kk; dg += 1) for (let db = -1; db <= 1; db += 1) { const r = r0 + dr, gg = g0 + dg, bb = b0 + db; if (r < 0 || gg < 0 || bb < 0 || r >= Q || gg >= Q || bb >= Q) continue; if (lb[base + (r * Q + gg) * Q + bb]) { kk = 1; break; } } } }
      if (!kk && (!known || known[c])) take = true; }
    if (take) { out[q] = 1; count += 1; }
  }
  if (count < 6) return null;
  // ---- MEMORY: a part of it that got left behind (a tail that whipped round faster than it could be followed) is taken back -
  // what touches the thing and is of a colour that, as he showed it, only the thing has. If that runs on into far more than the
  // thing is, it is something else of its colour, and nothing is taken.
  if (memory) { const st: number[] = [], grown: number[] = [], cap = 0.35 * count + 30; let over = false;
    for (let q = 0; q < qw * qh; q += 1) if (out[q]) st.push(q);
    while (st.length && !over) { const q = st.pop()!, x = q % qw, y = (q / qw) | 0;
      for (let t = 0; t < 4; t += 1) { const X = x + (t === 0 ? -1 : t === 1 ? 1 : 0), Y = y + (t === 2 ? -1 : t === 3 ? 1 : 0); if (X < 0 || Y < 0 || X >= qw || Y >= qh) continue; const k = Y * qw + X; if (out[k]) continue;
        const j = ((qy0 + Y) * W + qx0 + X) * 3, c = bin(b[j], b[j + 1], b[j + 2]), f = memory.f[c], bb = memory.b[c];
        if (f >= 4 && f >= 49 * bb) { out[k] = 1; grown.push(k); st.push(k); if (grown.length > cap) { over = true; break; } } } }
    if (over) for (const k of grown) out[k] = 0; else count += grown.length; }
  // ---- IT GREW A NEW PART (a dragon unfolds its wings): something new, touching the thing, in the thing's kind of colours, lying
  // over what was BACKGROUND a frame ago (so not the thing just moving on, and not the background showing again behind it).
  if (memory) {
    // (how the background moved - the camera: the pixels round the thing, matched)
    const ring: number[] = []; for (let y = 0; y < rh; y += 3) for (let x = 0; x < rw; x += 3) if (!inA[y * rw + x]) ring.push(rx0 + x, ry0 + y);
    let bgx = 0, bgy = 0;
    if (ring.length >= 40) { const stp = Math.max(1, Math.floor(ring.length / 2 / 300)) * 2; let bestC = Infinity;
      const tryB = (dx: number, dy: number) => { let sum = 0, n = 0; for (let t = 0; t < ring.length; t += stp) { const x = ring[t] + dx, y = ring[t + 1] + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const i = (ring[t + 1] * W + ring[t]) * 3, j = (y * W + x) * 3, d = Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]); sum += d > 120 ? 120 : d; n += 1; } const c = n ? sum / n + 0.6 * (Math.abs(dx) + Math.abs(dy)) : Infinity; if (c < bestC) { bestC = c; bgx = dx; bgy = dy; } };
      tryB(0, 0); for (let dy = -12; dy <= 12; dy += 3) for (let dx = -12; dx <= 12; dx += 3) tryB(dx, dy);
      const ox = bgx, oy = bgy; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) tryB(ox + dx, oy + dy); }
    // (the whole picture jumped - a cut, the camera swung: then everything is "new", and nothing can be told about new parts)
    let jumped = false;
    // (looked at AWAY from the thing - all over the rest of the picture: its own new parts and its rider change right round it)
    { let ch2 = 0, n = 0;
      for (let Y0 = 8; Y0 < H; Y0 += 16) for (let X0 = 8; X0 < W; X0 += 16) { if (X0 >= rx0 && X0 <= rx1 && Y0 >= ry0 && Y0 <= ry1) continue; const X = X0 + bgx, Y = Y0 + bgy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; n += 1; const i = (Y0 * W + X0) * 3; let dmin = Infinity;
        for (let ey = -2; ey <= 2 && dmin > 40; ey += 1) for (let ex = -2; ex <= 2; ex += 1) { const xx = X + ex, yy = Y + ey; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const j = (yy * W + xx) * 3, d = Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]); if (d < dmin) dmin = d; }
        if (dmin > 40) ch2 += 1; }
      jumped = n >= 40 && ch2 > 0.06 * n; }
    let tot = 0; for (let c = 0; c < memory.f.length; c += 1) tot += memory.f[c];
    const kin = (c: number) => { const r0 = (c / (Q * Q)) | 0, g0 = ((c / Q) | 0) % Q, b0 = c % Q; let f = 0, k = 0; for (let dr = -1; dr <= 1; dr += 1) for (let dg = -1; dg <= 1; dg += 1) for (let db = -1; db <= 1; db += 1) { const r = r0 + dr, gg = g0 + dg, bb = b0 + db; if (r < 0 || gg < 0 || bb < 0 || r >= Q || gg >= Q || bb >= Q) continue; const o = (r * Q + gg) * Q + bb; f += memory.f[o]; k += memory.b[o]; }
      // (the thing's kind of colour: as he showed it, the thing has a good deal of it - and more of it than all the rest of the
      // picture has. The green of the grass, of a shadow on it, of a bush is the scenery's.)
      return f >= Math.max(4, 0.004 * tot) && f >= k; };
    const wasBackground = (X: number, Y: number) => newAt(X, Y, bgx, bgy) && (bgx === 0 && bgy === 0 ? true : newAt(X, Y, 0, 0));
    const newAt = (X: number, Y: number, sx: number, sy: number) => { const ax = X - sx, ay = Y - sy; if (ax < 0 || ay < 0 || ax >= W || ay >= H) return false;
      const mx = ax - rx0, my = ay - ry0; if (mx >= 0 && my >= 0 && mx < rw && my < rh && inA[my * rw + mx]) return false;
      const j = (Y * W + X) * 3; let dmin = Infinity;
      // (nothing like it anywhere within 4 pixels of that place a frame ago: the background does not change by itself, and a
      // bush that only shimmered or slid a little is still the bush)
      for (let ey = -4; ey <= 4 && dmin > 40; ey += 1) for (let ex = -4; ex <= 4; ex += 1) { const xx = ax + ex, yy = ay + ey; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const i = (yy * W + xx) * 3, d = Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2]); if (d < dmin) { dmin = d; if (d <= 40) break; } }
      return dmin > 40; };
    // (a colour that, right there, only the background has - the rider's black lines - is never a new part of the thing)
    const backgroundsOwn = (k: number, c: number) => { const cell = cellOf[k]; if (cell < 0) return false; const cx = cell % cw, cy = (cell / cw) | 0; let f = 0, kk = 0; for (let ey = -1; ey <= 1; ey += 1) { const yy = cy + ey; if (yy < 0 || yy >= ch) continue; for (let ex = -1; ex <= 1; ex += 1) { const xx = cx + ex; if (xx < 0 || xx >= cw) continue; const o = (yy * cw + xx) * NB + c; f += lf[o]; kk += lb[o]; } } return kk >= 3 && f <= 0.02 * kk; };
    const st: number[] = [], grown: number[] = [], cap = 0.35 * count + 30; let over = false;
    if (!jumped) for (let q = 0; q < qw * qh; q += 1) if (out[q]) st.push(q);
    while (st.length && !over) { const q = st.pop()!, x = q % qw, y = (q / qw) | 0;
      for (let t = 0; t < 4; t += 1) { const X = x + (t === 0 ? -1 : t === 1 ? 1 : 0), Y = y + (t === 2 ? -1 : t === 3 ? 1 : 0); if (X < 0 || Y < 0 || X >= qw || Y >= qh) continue; const k = Y * qw + X; if (out[k]) continue;
        const j = ((qy0 + Y) * W + qx0 + X) * 3;
        const c = bin(b[j], b[j + 1], b[j + 2]);
        if (kin(c) && !backgroundsOwn(k, c) && wasBackground(qx0 + X, qy0 + Y)) { out[k] = 1; grown.push(k); st.push(k); if (grown.length > cap) { over = true; break; } } } }
    if (over) for (const k of grown) out[k] = 0; else count += grown.length;
  }
  // ---- what the thing ENCLOSES is the thing: its eye, a dark stripe - a spot of another colour wholly inside it. Something
  // passing in front of it (a figure's leg) runs on to the outside, and stays out.
  { const seen = new Uint8Array(qw * qh), st: number[] = [];
    const push = (q: number) => { if (!out[q] && !seen[q]) { seen[q] = 1; st.push(q); } };
    for (let x = 0; x < qw; x += 1) { push(x); push((qh - 1) * qw + x); } for (let y = 0; y < qh; y += 1) { push(y * qw); push(y * qw + qw - 1); }
    while (st.length) { const q = st.pop()!, x = q % qw, y = (q / qw) | 0; if (x > 0) push(q - 1); if (x < qw - 1) push(q + 1); if (y > 0) push(q - qw); if (y < qh - 1) push(q + qw); }
    // (only a SMALL spot, and only in a colour the thing has as he showed it: a pocket of sky between a wing and the body is closed
    // in too, and it is the sky)
    const lim = Math.max(40, 0.02 * count), comp: number[] = [];
    for (let q0 = 0; q0 < qw * qh; q0 += 1) { if (out[q0] || seen[q0]) continue; comp.length = 0; comp.push(q0); seen[q0] = 1;
      for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % qw, y = (q / qw) | 0; for (let u = 0; u < 4; u += 1) { const X = x + (u === 0 ? -1 : u === 1 ? 1 : 0), Y = y + (u === 2 ? -1 : u === 3 ? 1 : 0); if (X < 0 || Y < 0 || X >= qw || Y >= qh) continue; const k = Y * qw + X; if (!out[k] && !seen[k]) { seen[k] = 1; comp.push(k); } } }
      if (comp.length > lim) continue;
      let own = 0; for (const q of comp) { const j = ((qy0 + ((q / qw) | 0)) * W + qx0 + (q % qw)) * 3; if (!known || known[bin(b[j], b[j + 1], b[j + 2])]) own += 1; }
      if (own >= 0.6 * comp.length) { for (const q of comp) out[q] = 2; count += comp.length; } }
    for (let q = 0; q < qw * qh; q += 1) if (out[q] === 2) out[q] = 1; }
  // (specks cut off from it go; pin holes close)
  { const lab = new Int32Array(qw * qh).fill(-1), sizes: number[] = [], st: number[] = [];
    for (let q0 = 0; q0 < qw * qh; q0 += 1) { if (!out[q0] || lab[q0] >= 0) continue; const c = sizes.length; let n = 0; lab[q0] = c; st.push(q0);
      while (st.length) { const q = st.pop()!, x = q % qw, y = (q / qw) | 0; n += 1;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= qw || Y >= qh) continue; const k = Y * qw + X; if (out[k] && lab[k] < 0) { lab[k] = c; st.push(k); } } }
      sizes.push(n); }
    let big = 0; for (const n of sizes) if (n > big) big = n;
    for (let q = 0; q < qw * qh; q += 1) if (out[q] && sizes[lab[q]] < Math.max(4, 0.03 * big)) { out[q] = 0; count -= 1; }
    for (let y = 1; y < qh - 1; y += 1) for (let x = 1; x < qw - 1; x += 1) { const q = y * qw + x; if (!out[q] && out[q - 1] && out[q + 1] && out[q - qw] && out[q + qw]) { out[q] = 1; count += 1; } } }
  let x0 = qw, y0 = qh, x1 = -1, y1 = -1;
  for (let y = 0; y < qh; y += 1) for (let x = 0; x < qw; x += 1) if (out[y * qw + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, m = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) m[y * mw + x] = out[(y0 + y) * qw + x0 + x];
  return { mask: { x0: qx0 + x0, y0: qy0 + y0, w: mw, h: mh, m, count }, cost: g.cost, dx: g.dx, dy: g.dy };
}

/** (Nov 30, Arthur's horse: an orange dab "followed" onto the rider's black leg for 75 frames) DOES IT LOOK LIKE THE THING: how much
 *  of what is found is in the thing's own colours as he showed it (a colour or the one right next to it). An orange dab is never a
 *  black leg. */
export function looksLike(F: Half, m: HalfMask, mem: Memory): number {
  const k = knownOf(mem); let n = 0, all = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; all += 1; const q = ((m.y0 + y) * F.w + m.x0 + x) * 3, c = bin(F.rgb[q], F.rgb[q + 1], F.rgb[q + 2]);
    if (k[c]) { n += 1; continue; }
    const r0 = (c / (Q * Q)) | 0, g0 = ((c / Q) | 0) % Q, b0 = c % Q; let near = false;
    for (let dr = -1; dr <= 1 && !near; dr += 1) for (let dg = -1; dg <= 1 && !near; dg += 1) for (let db = -1; db <= 1; db += 1) { const r = r0 + dr, gg = g0 + dg, bb = b0 + db; if (r < 0 || gg < 0 || bb < 0 || r >= Q || gg >= Q || bb >= Q) continue; if (k[(r * Q + gg) * Q + bb]) { near = true; break; } }
    if (near) n += 1; }
  return all ? n / all : 0;
}

/** (Nov 30, the black dash "found" inside the black sun) A THING HAS AN EDGE: how much of what lies just round it (2 pixels) is of
 *  its own colours. A black dash on red stands out (none); the same dash laid inside the black sun does not (all). */
export function rimLike(F: Half, m: HalfMask, mem: Memory): number {
  // (Nov 30 21:55, speed: the same answer as before - every pixel within 2 of the thing, not in it, inside the picture - found in ONE
  // pass with a row-then-column spread of the mask, instead of looking at 25 neighbours for every pixel)
  const k = knownOf(mem), R = 2, W = F.w, H = F.h, bw = m.w + 2 * R, bh = m.h + 2 * R;
  const rows = new Uint8Array(bw * bh), near = new Uint8Array(bw * bh);
  for (let y = 0; y < m.h; y += 1) { const o = (y + R) * bw + R, mo = y * m.w; for (let x = 0; x < m.w; x += 1) if (m.m[mo + x]) for (let d = -R; d <= R; d += 1) rows[o + x + d] = 1; }
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) if (rows[y * bw + x]) for (let d = -R; d <= R; d += 1) { const yy = y + d; if (yy >= 0 && yy < bh) near[yy * bw + x] = 1; }
  let n = 0, all = 0;
  for (let y = 0; y < bh; y += 1) { const Y = m.y0 - R + y; if (Y < 0 || Y >= H) continue;
    for (let x = 0; x < bw; x += 1) { if (!near[y * bw + x]) continue; const X = m.x0 - R + x; if (X < 0 || X >= W) continue;
      const mx = x - R, my = y - R; if (mx >= 0 && my >= 0 && mx < m.w && my < m.h && m.m[my * m.w + mx] === 1) continue;
      all += 1; const q = (Y * W + X) * 3; if (k[bin(F.rgb[q], F.rgb[q + 1], F.rgb[q + 2])]) n += 1; } }
  return all ? n / all : 0;
}

const knownCache = new WeakMap<Memory, Uint8Array>();
/** the colours the thing really has as he showed it: a fair amount of it (1 in every 1000 of its pixels - for a small thing, any) - a few
 *  pixels of sky caught at its edge do not make the sky one of its colours */
function knownOf(mem: Memory): Uint8Array {
  let k = knownCache.get(mem); if (k) return k; k = new Uint8Array(Q * Q * Q);
  let tot = 0; for (let c = 0; c < mem.f.length; c += 1) tot += mem.f[c];
  const need = Math.max(1, 0.001 * tot);
  for (let c = 0; c < mem.f.length; c += 1) if (mem.f[c] >= need) k[c] = 1;
  knownCache.set(mem, k); return k;
}

function samePicture(A: Half, B: Half): boolean {
  if (A.w !== B.w || A.h !== B.h) return false; const a = A.rgb, b = B.rgb, n = a.length; let d = 0;
  for (let i = 0; i < n; i += 3 * 37) { d += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); if (d > 3 * (n / (3 * 37)) * 0.6) return false; }
  return true;
}

/** THE THING ON EVERY FRAME, from his frame outwards both ways: carried on by how it moves (stepFlow); where nothing of it can be
 *  carried on it is not there, and it is known again when it comes back by what it is made of. */
export async function trackThingFlow(load: (i: number) => Promise<Half>, own: number, ownMask: HalfMask, first: number, last: number, segOf: (i: number, f: Half) => Promise<Seg> | Seg = (_i, f) => segment(f), mkFixed?: Makeup, onFrame?: (i: number, m: HalfMask | null) => void, memIn?: Memory, unsureIn?: Set<number>): Promise<{ masks: Map<number, HalfMask>; lost: Set<number>; mk: Makeup; memory: Memory; unsure: Set<number> }> {
  const masks = new Map<number, HalfMask>([[own, ownMask]]), lost = new Set<number>(), unsure = unsureIn ?? new Set<number>();
  const F0 = await load(own), mk = mkFixed ?? makeupOf(F0, await segOf(own, F0), ownMask);
  const centre = (m: HalfMask) => { let sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { sx += x; sy += y; } return { x: m.x0 + sx / m.count, y: m.y0 + sy / m.count }; };
  // (what he showed: his frame - and, followed again from a frame where he put the box right, that frame too, on top of what was
  // known before. Every time he shows it, it knows the thing better.)
  const memory = memIn ? remember(F0, ownMask, { f: memIn.f.slice(), b: memIn.b.slice() }) : remember(F0, ownMask);
  // (how much of the thing looks like itself on the frame he showed - the bar every other frame is held to)
  const look0 = Math.max(0.3, looksLike(F0, ownMask, memory));
  // (only when it stands out from what is round it on his frame: a rock with white in it on the white page cannot be told by its edge)
  const rim0 = rimLike(F0, ownMask, memory), rimMax = rim0 > 0.6 ? 2 : Math.max(0.55, rim0 + 0.3);
  const real = (B: Half, m: HalfMask) => looksLike(B, m, memory) >= 0.5 * look0 && rimLike(B, m, memory) <= rimMax;
  // (outwards from his frame BOTH ways at once, a frame each way in turn: the frames near his are known first, so the box is on
  // the frame he is looking at long before the last frame of a long animation is reached)
  type Dir = { dir: 1 | -1; i: number; A: Half; MA: HalfMask; seen: HalfMask; gap: number; size: number; over: boolean; lastLost?: Half };
  const mkDir = (dir: 1 | -1): Dir => ({ dir, i: own + dir, A: F0, MA: ownMask, seen: ownMask, gap: 0, size: ownMask.count, over: false });
  // (Nov 30, Arthur: "sometimes he's really slow... thinking for a long time" + "if there's something for a few frames he thinks
  // there needs to be 100 frames") WHERE IT CAN BE AT ALL. Its OWN colours - ones it has and the rest of his picture has next to none
  // of (a grey dolphin on sand): a quick count of those on a frame says at once whether it can be there; only then is it looked
  // for. A thing with NO colour of its own (a black hand on a black stick figure) cannot be known again by its colour anywhere in
  // the picture - looking all over would only find something else: it is looked for only near where it went, for a few frames.)
  const ownCol = new Uint8Array(memory.f.length); let ownN = 0;
  for (let c = 0; c < memory.f.length; c += 1) if (memory.f[c] >= 3 && memory.f[c] >= 2 * memory.b[c]) ownCol[c] = 1;
  for (let y = 0; y < ownMask.h; y += 1) for (let x = 0; x < ownMask.w; x += 1) if (ownMask.m[y * ownMask.w + x]) { const q = ((ownMask.y0 + y) * F0.w + ownMask.x0 + x) * 3; if (ownCol[colourBin(F0.rgb[q], F0.rgb[q + 1], F0.rgb[q + 2])]) ownN += 1; }
  const ownColoured = ownN >= 0.15 * ownMask.count && ownN >= 20, ownShare0 = ownN / Math.max(1, ownMask.count);
  const ownShare = (B: Half, m: HalfMask) => { let n = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const q = ((m.y0 + y) * B.w + m.x0 + x) * 3; if (ownCol[colourBin(B.rgb[q], B.rgb[q + 1], B.rgb[q + 2])]) n += 1; } return n / Math.max(1, m.count); };
  const canBeHere = (d: Dir, B: Half) => {
    if (d.gap > 0 && d.lastLost && samePicture(d.lastLost, B)) return false;   // (the very same picture as the last one it was not on)
    if (!ownColoured) return false;   // (no colour of its own: known again by colour it would only be something else - a black dash is not the black sun)
    let n = 0; const rgb = B.rgb;
    for (let y = 0; y < B.h; y += 2) for (let x = 0; x < B.w; x += 2) { const q = (y * B.w + x) * 3; if (ownCol[colourBin(rgb[q], rgb[q + 1], rgb[q + 2])]) n += 1; }
    return 4 * n >= 0.3 * ownN;
  };
  const step = async (d: Dir) => {
    if (d.over) return; const i = d.i; if (d.dir > 0 ? i > last : i < first) { d.over = true; return; }
    d.i += d.dir;
    const B = await load(i); let got: HalfMask | null = null;
    // (the very same picture again - H3's video shows each picture twice: the thing is where it was)
    if (d.gap === 0 && samePicture(d.A, B)) { masks.set(i, d.MA); onFrame?.(i, d.MA); return; }
    if (d.gap === 0) { const r = stepFlow(d.A, d.MA, B, 48, memory); if (r && r.mask.count >= 0.12 * d.size && r.mask.count <= 3 * Math.max(d.size, ownMask.count) && real(B, r.mask)) got = r.mask; }
    // (not carried on: it was gone and may be back, or it jumped - known by what it is made of. Looked for only where it CAN be:)
    const refound = !got;
    if (!got && canBeHere(d, B)) { const S = await segOf(i, B), c = centre(d.seen), near = d.gap === 0 || !ownColoured;
      let g = findByMakeup(B, S, mk, c, mk.count, near ? 40 + 2 * Math.max(d.seen.w, d.seen.h) : Infinity, d.gap > 0);
      // (Nov 30, the frisbee: thrown, a round disc became a thin oval in a few frames - other amounts of its colours, a third of its
      // size. A thing with colours of its OWN is known by those, however it is turned: any group of its colours, if at least as much
      // of it is its own colours as on his frame - so it is never something else.)
      if (!g && ownColoured) { const g2 = findByMakeup(B, S, { ...mk, count: Math.max(12, Math.round(0.35 * d.size)) }, c, Math.max(12, Math.round(0.35 * d.size)), Infinity, false); if (g2 && ownShare(B, g2) >= 0.6 * ownShare0) g = g2; }
      if (g) { const f2 = fillInside(B, g, mk); if (real(B, f2)) got = f2; } }
    if (!got) d.lastLost = B;
    // (Nov 30 council: NOT SURE = left alone, never changed silently - found again after it was gone, only just looking like it, merged
    // with more of its own colour than on his frame (a black hand on a black leg), or its size jumped)
    if (got) { const lk = looksLike(B, got, memory), rk = rimLike(B, got, memory), jump = got.count > 1.6 * d.MA.count || got.count * 1.6 < d.MA.count;
      if (refound || lk < 0.6 * look0 || (rk > rim0 + 0.15 && rim0 <= 0.6) || jump) unsure.add(i); else unsure.delete(i); }
    if (got) { masks.set(i, got); d.A = B; d.MA = got; d.seen = got; d.gap = 0; d.size = 0.8 * d.size + 0.2 * got.count; } else { lost.add(i); d.gap += 1; }
    onFrame?.(i, got);
  };
  const fw = mkDir(1), bw = mkDir(-1);
  while (!fw.over || !bw.over) { await step(fw); await step(bw); }
  // (a frame or two it was lost on IN THE MIDDLE of where it is - it moved too fast for one step: followed in from the frame on
  // the OTHER side as well. A frame between two frames it is on is never left out just because one way did not reach it.)
  for (let pass = 0; pass < 3; pass += 1) { let filled = 0;
    for (const i of [...lost].sort((p, q) => p - q)) {
      for (const j of [i + 1, i - 1, i + 2, i - 2]) { const m = masks.get(j); if (!m || j < first || j > last) continue;
        let near = 0; for (let k = 1; k <= 6; k += 1) { if (masks.has(i - k)) near |= 1; if (masks.has(i + k)) near |= 2; }
        if (near !== 3) break;
        const A = await load(j), B = await load(i), r = stepFlow(A, m, B, 48, memory);
        if (r && r.mask.count >= 0.5 * m.count && r.mask.count <= 2 * m.count && real(B, r.mask)) { masks.set(i, r.mask); lost.delete(i); unsure.add(i); filled += 1; onFrame?.(i, r.mask); break; } }
    }
    if (!filled) break; }
  return { masks, lost, mk, memory, unsure };
}
