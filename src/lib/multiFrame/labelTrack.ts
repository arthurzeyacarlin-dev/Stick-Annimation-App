// (Dec 2, Arthur: "It does not learn. It does not color what I want. It's not able to remove what I want.") THE THING AND THE REST.
// His real animations are not clean lines: H3 draws fast moves with blur - an arm is half solid black, half a soft grey smear. So
// nothing here asks "is it a black line?". Everything that is not background is DRAWING. On his frame the drawing is split in two:
// THE THING (what he rubbed or painted) and THE REST (what it is joined to: the body). On the next frame both are carried along as
// they moved - the thing turned and shifted as a whole, the rest right round it shifted - and the two COMPETE for every pixel of
// that frame's drawing: a pixel is the thing's only when the thing reaches it before the rest does, through the drawing itself.
// That keeps the change on the arm and off the body, through blur, bends and crossings; and when nothing is left for the thing to
// claim, it is not there. Pure pixel math, free, no AI.
import type { Half, HalfMask, Seg } from "./pieceTrack.ts";
import { isInk, limbOnOwn } from "./limbTrack.ts";

const binOf = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** the BACKGROUND's colours on his frame: the colours of its big pieces and of what runs off its edge (sky, ground, the page) */
export function paletteOf(f: Half, sg: Seg): Uint8Array {
  const { w, h, rgb } = f, N = w * h, B = 10, edge = new Uint8Array(sg.n);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (x < B || y < B || x >= w - B || y >= h - B) edge[sg.lab[y * w + x]] = 1;
  const inBack = new Int32Array(32768), inThing = new Int32Array(32768);
  for (let q = 0; q < N; q += 1) { const l = sg.lab[q], back = sg.cnt[l] > 0.03 * N || (edge[l] === 1 && sg.cnt[l] > 40); const k = binOf(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2]); if (back) inBack[k] += 1; else inThing[k] += 1; }
  const pal = new Uint8Array(32768);
  // (only colours the background is really MADE of - a colour a few hundred pixels have is the soft edge round a line, or a blur)
  const need = Math.max(200, 0.001 * N), strong = new Uint8Array(32768);
  for (let k = 0; k < 32768; k += 1) if (inBack[k] >= need && inBack[k] >= 2 * inThing[k]) strong[k] = 1;
  // (and the colours right next to them: a sky is a soft, grainy spread of nearly-one colour - its grain is still sky. A colour a
  // real THING is made of - plenty of it, more than the background has - is never taken for background.)
  for (let k = 0; k < 32768; k += 1) { if (!strong[k]) continue; const r = k >> 10, g = (k >> 5) & 31, b = k & 31;
    for (let dr = -1; dr <= 1; dr += 1) for (let dg = -1; dg <= 1; dg += 1) for (let db = -1; db <= 1; db += 1) { const R = r + dr, G = g + dg, Bq = b + db; if (R < 0 || G < 0 || Bq < 0 || R > 31 || G > 31 || Bq > 31) continue; const k2 = (R << 10) | (G << 5) | Bq; if (inThing[k2] >= 0.0005 * N && inThing[k2] > inBack[k2]) continue; pal[k2] = 1; } }
  // (and the colours BETWEEN two of them: where sky meets sea the pixels are a blend of both - a horizon is not a drawing)
  { const strongK: number[] = []; for (let k = 0; k < 32768; k += 1) if (strong[k] && inBack[k] >= 4 * need) strongK.push(k);
    strongK.sort((a, b) => inBack[b] - inBack[a]); const top = strongK.slice(0, 24);
    for (let i = 0; i < top.length; i += 1) for (let j = i + 1; j < top.length; j += 1) { const a = top[i], b = top[j], ar = a >> 10, ag = (a >> 5) & 31, ab = a & 31, br = b >> 10, bg2 = (b >> 5) & 31, bb = b & 31, steps = Math.max(Math.abs(ar - br), Math.abs(ag - bg2), Math.abs(ab - bb));
      if (steps < 2 || steps > 14) continue;
      for (let t = 1; t < steps; t += 1) { const k2 = (Math.round(ar + ((br - ar) * t) / steps) << 10) | (Math.round(ag + ((bg2 - ag) * t) / steps) << 5) | Math.round(ab + ((bb - ab) * t) / steps); if (inThing[k2] >= 0.0005 * N && inThing[k2] > inBack[k2]) continue; pal[k2] = 1; } } }
  return pal;
}

/** the DRAWING on a frame: every pixel that is not one of the background's colours (and not a colour running along this frame's own edge) */
export function drawingOf(f: Half, pal: Uint8Array): Uint8Array {
  const { w, h, rgb } = f, N = w * h, out = new Uint8Array(N), ring = new Int32Array(32768), R = 4;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += (y < R || y >= h - R ? 1 : x === R - 1 ? w - 2 * R + 1 : 1)) { if (x >= R && x < w - R && y >= R && y < h - R) continue; const q = (y * w + x) * 3; ring[binOf(rgb[q], rgb[q + 1], rgb[q + 2])] += 1; }
  for (let q = 0; q < N; q += 1) { const k = binOf(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2]); if (!pal[k] && ring[k] < 60) out[q] = 1; }
  return out;
}

const boxOf = (m: Uint8Array, W: number, x0: number, y0: number, x1: number, y1: number) => {
  let a = W, b = 1e9, c = -1, d = -1, n = 0;
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (m[y * W + x]) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; n += 1; }
  return { x0: a, y0: b, x1: c, y1: d, n };
};
function toMask(m: Uint8Array, W: number, bb: { x0: number; y0: number; x1: number; y1: number; n: number }, keep?: Uint8Array, H?: number): HalfMask | null {
  if (bb.n < 6) return null;
  const w = bb.x1 - bb.x0 + 1, h = bb.y1 - bb.y0 + 1, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out[y * w + x] = m[(bb.y0 + y) * W + bb.x0 + x];
  const hm: HalfMask = { x0: bb.x0, y0: bb.y0, w, h, m: out, count: bb.n };
  if (keep && H) { const E = 8, kx0 = Math.max(0, bb.x0 - E), ky0 = Math.max(0, bb.y0 - E), kx1 = Math.min(W - 1, bb.x1 + E), ky1 = Math.min(H - 1, bb.y1 + E), kw = kx1 - kx0 + 1, kh = ky1 - ky0 + 1, km = new Uint8Array(kw * kh); let any = false;
    for (let y = 0; y < kh; y += 1) for (let x = 0; x < kw; x += 1) if (keep[(ky0 + y) * W + kx0 + x]) { km[y * kw + x] = 1; any = true; }
    if (any) hm.keep = { x0: kx0, y0: ky0, w: kw, h: kh, m: km }; }
  return hm;
}

/** HIS STROKE ON HIS FRAME -> the thing: the drawing under his stroke (a brush never fits a line exactly: 2 pixels of slack, and the
 *  little bits his stroke cut off - a fingertip, a sliver along the edge - go with it). part = it is joined to more drawing of its
 *  own kind (an arm on a body, a head on a horse): then the thing and the rest are followed together. dark = black / grey lines. */
export function thingOwn(f: Half, pal: Uint8Array, inStroke: (x: number, y: number) => boolean): { mask: HalfMask; part: boolean; dark: boolean } | null {
  const { w: W, h: H, rgb } = f, N = W * H, fg = drawingOf(f, pal), st = new Uint8Array(N);
  let sx0 = W, sy0 = H, sx1 = -1, sy1 = -1;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (inStroke(x, y)) { st[y * W + x] = 1; if (x < sx0) sx0 = x; if (x > sx1) sx1 = x; if (y < sy0) sy0 = y; if (y > sy1) sy1 = y; }
  if (sx1 < 0) return null;
  const M = new Uint8Array(N); let n = 0;
  for (let y = Math.max(0, sy0 - 2); y <= Math.min(H - 1, sy1 + 2); y += 1) for (let x = Math.max(0, sx0 - 2); x <= Math.min(W - 1, sx1 + 2); x += 1) { const q = y * W + x; if (!fg[q]) continue; let on = false; for (let dy = -2; dy <= 2 && !on; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && st[Y * W + X]) { on = true; break; } } if (on) { M[q] = 1; n += 1; } }
  if (n < 12) return null;
  // (LINES: which stretch of line his stroke means - straight through a crossing, to the end of a hand, up to a joint - is read from
  // the lines' own middle lines (limbTrack.ts). Then the thing is that stretch of line, and the soft blur he stroked with it; another
  // line that merely passes under his stroke is not it.)
  let byLine = false;
  { const lm = limbOnOwn(f, inStroke);
    if (lm) { const L2 = lm.mask, keepInk = new Uint8Array(N);
      for (let y = 0; y < L2.h; y += 1) for (let x = 0; x < L2.w; x += 1) if (L2.m[y * L2.w + x]) { const X = L2.x0 + x, Y = L2.y0 + y; if (X >= 0 && Y >= 0 && X < W && Y < H) keepInk[Y * W + X] = 1; }
      // (solid line under his stroke that the reading left out = another line passing through: not the thing. Its soft edge neither.)
      let m2 = 0; const drop = new Uint8Array(N);
      for (let q = 0; q < N; q += 1) if (M[q] && !keepInk[q] && isInk(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2])) drop[q] = 1;
      for (let q = 0; q < N; q += 1) { if (!M[q] || keepInk[q]) continue; if (drop[q]) { M[q] = 0; continue; } const x = q % W, y = (q / W) | 0; let nearDrop = false, nearKeep = false;
        for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; if (drop[Y * W + X]) nearDrop = true; if (keepInk[Y * W + X]) nearKeep = true; }
        if (nearDrop && !nearKeep) M[q] = 0; }
      for (let q = 0; q < N; q += 1) { if (keepInk[q] && fg[q]) M[q] = 1; if (M[q]) m2 += 1; }
      if (m2 >= 12) { n = m2; byLine = true; } } }
  // (the drawing it is joined to: everything reached from it through the drawing)
  const comp = new Uint8Array(N), q0: number[] = []; for (let q = 0; q < N; q += 1) if (M[q]) { comp[q] = 1; q0.push(q); }
  let cn = n;
  for (let i = 0; i < q0.length && cn < 0.3 * N; i += 1) { const p = q0[i], x = p % W, y = (p / W) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = Y * W + X; if (fg[r] && !comp[r]) { comp[r] = 1; cn += 1; q0.push(r); } } }
  // (what is left of that drawing once the thing is taken out, piece by piece: a small piece that hung only on the thing is the thing's)
  const lab = new Int32Array(N).fill(-1), sizes: number[] = [];
  for (const s of q0) { if (M[s] || lab[s] >= 0) continue; const id = sizes.length, stck = [s]; lab[s] = id; let c2 = 0;
    while (stck.length) { const p = stck.pop()!, x = p % W, y = (p / W) | 0; c2 += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = Y * W + X; if (comp[r] && !M[r] && lab[r] < 0) { lab[r] = id; stck.push(r); } } }
    sizes.push(c2); }
  const big = sizes.length ? Math.max(...sizes) : 0;
  if (process.env.LT_DEBUG) console.log("thingOwn pieces", { n, comp: cn, sizes: sizes.slice().sort((a, b) => b - a).slice(0, 6) });
  if (!byLine) for (const s of q0) { const l = lab[s]; if (l >= 0 && sizes[l] < big && sizes[l] <= Math.max(12, 0.25 * n)) { M[s] = 1; n += 1; lab[s] = -2; } }
  let rest = 0; for (const s of q0) if (!M[s]) rest += 1;
  // (its own kind: black / grey lines on black / grey lines, or the same colour as what it is joined to)
  let tr = 0, tg = 0, tb = 0, tsat = 0, rr = 0, rg = 0, rb = 0, rsat = 0, rn = 0;
  for (let q = 0; q < N; q += 1) if (M[q]) { const r = rgb[q * 3], g = rgb[q * 3 + 1], b = rgb[q * 3 + 2]; tr += r; tg += g; tb += b; if (Math.max(r, g, b) - Math.min(r, g, b) > 60) tsat += 1; }
  const bb = boxOf(M, W, 0, 0, W - 1, H - 1);
  for (let y = Math.max(0, bb.y0 - 12); y <= Math.min(H - 1, bb.y1 + 12); y += 1) for (let x = Math.max(0, bb.x0 - 12); x <= Math.min(W - 1, bb.x1 + 12); x += 1) { const q = y * W + x; if (!comp[q] || M[q]) continue; const r = rgb[q * 3], g = rgb[q * 3 + 1], b = rgb[q * 3 + 2]; rr += r; rg += g; rb += b; rn += 1; if (Math.max(r, g, b) - Math.min(r, g, b) > 60) rsat += 1; }
  const grey = tsat < 0.3 * n, restGrey = rn > 0 && rsat < 0.3 * rn;
  const sameKind = rn > 0 && ((grey && restGrey) || (!grey && !restGrey && Math.abs(tr / n - rr / rn) + Math.abs(tg / n - rg / rn) + Math.abs(tb / n - rb / rn) < 90));
  // (A LINE PASSING THROUGH UNDER HIS STROKE IS NOT THE THING. If taking the thing out would cut another real part of the drawing off
  // from the body - the real forearm and hand left hanging in the air - a line runs through under his stroke: its way through (the
  // shortest way through the thing from the cut-off part to the body, as wide as the line) is the body's. Unless that way IS most of
  // the thing - then he stroked that stretch of the line itself, and it stays his.)
  { let mainL = -1; for (let l = 0; l < sizes.length; l += 1) if (mainL < 0 || sizes[l] > sizes[mainL]) mainL = l;
    const cutOff: number[] = []; for (let l = 0; l < sizes.length; l += 1) if (l !== mainL && sizes[l] > Math.max(12, 0.25 * n)) cutOff.push(l);
    if (!byLine && mainL >= 0 && cutOff.length) {
      const x0 = Math.max(0, bb.x0 - 2), y0 = Math.max(0, bb.y0 - 2), x1 = Math.min(W - 1, bb.x1 + 2), y1 = Math.min(H - 1, bb.y1 + 2), ww = x1 - x0 + 1, wh = y1 - y0 + 1;
      const from = (l: number): Int32Array => { const dd = new Int32Array(ww * wh).fill(-1), Q: number[] = [];
        for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const q = (y0 + y) * W + x0 + x; if (!M[q]) continue; let t = false; for (let dy = -1; dy <= 1 && !t; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x0 + x + dx, Y = y0 + y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && lab[Y * W + X] === l) { t = true; break; } } if (t) { dd[y * ww + x] = 0; Q.push(y * ww + x); } }
        for (let i = 0; i < Q.length; i += 1) { const k = Q[i], x = k % ww, y = (k / ww) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const r = Y * ww + X; if (dd[r] < 0 && M[(y0 + Y) * W + x0 + X]) { dd[r] = dd[k] + 1; Q.push(r); } } }
        return dd; };
      const dMain = from(mainL);
      for (const l of cutOff) { const dP = from(l); let dmin = Infinity; for (let k = 0; k < ww * wh; k += 1) if (dP[k] === 0 && dMain[k] >= 0 && dMain[k] < dmin) dmin = dMain[k];
        if (!Number.isFinite(dmin)) continue;
        // (the way itself: back along the shortest way from the body to the cut-off part; then as wide as that part's own line)
        // (a line goes on STRAIGHT: of the places where the thing meets the body, the one the cut-off line points at - not just the
        // nearest, which may be the thing's own way back to the body)
        let contact = 0, ccx = 0, ccy = 0; for (let k = 0; k < ww * wh; k += 1) if (dP[k] === 0) { contact += 1; ccx += k % ww; ccy += (k / ww) | 0; }
        ccx /= Math.max(1, contact); ccy /= Math.max(1, contact);
        let bx = 0, by = 0, bn = 0; for (let y = Math.max(0, Math.floor(ccy - 14)); y <= Math.min(wh - 1, ccy + 14); y += 1) for (let x = Math.max(0, Math.floor(ccx - 14)); x <= Math.min(ww - 1, ccx + 14); x += 1) { const dd = Math.hypot(x - ccx, y - ccy); if (dd < 5 || dd > 14) continue; if (lab[(y0 + y) * W + x0 + x] === l) { bx += x; by += y; bn += 1; } }
        let ux = 0, uy = 0; if (bn >= 4) { const L2 = Math.hypot(ccx - bx / bn, ccy - by / bn) || 1; ux = (ccx - bx / bn) / L2; uy = (ccy - by / bn) / L2; }
        let cur = -1, bestSc = -Infinity; for (let k = 0; k < ww * wh; k += 1) { if (dMain[k] !== 0 || dP[k] < 0) continue; const vx = (k % ww) - ccx, vy = ((k / ww) | 0) - ccy, vl = Math.hypot(vx, vy) || 1, al = bn >= 4 ? (vx * ux + vy * uy) / vl : 0, sc = al * 100 - dP[k] * 0.2; if (bn >= 4 && al < 0.8) continue; if (sc > bestSc) { bestSc = sc; cur = k; } }
        if (cur < 0) continue;
        const path: number[] = []; while (cur >= 0 && path.length < 4000) { path.push(cur); if (dP[cur] === 0) break; const x = cur % ww, y = (cur / ww) | 0; let nx = -1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const r = Y * ww + X; if (dP[r] >= 0 && dP[r] < dP[cur] && (nx < 0 || dP[r] < dP[nx])) nx = r; } cur = nx; }
        const rad = Math.max(1.5, Math.min(6, contact / 2 + 0.5)), near = new Uint8Array(ww * wh), R = Math.ceil(rad);
        for (const k of path) { const x = k % ww, y = (k / ww) | 0; for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) { if (dx * dx + dy * dy > rad * rad) continue; const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < ww && Y < wh) near[Y * ww + X] = 1; } }
        const rib: number[] = []; for (let k = 0; k < ww * wh; k += 1) if (near[k] && dP[k] >= 0) rib.push(k);
        if (process.env.LT_DEBUG) console.log("thingOwn line through", { piece: sizes[l], way: rib.length, of: n });
        if (rib.length <= 0.45 * n) for (const k of rib) { const q = (y0 + ((k / ww) | 0)) * W + x0 + (k % ww); if (M[q]) { M[q] = 0; n -= 1; } } } } }
  const restOwn = new Uint8Array(N); for (let y = Math.max(0, bb.y0 - 10); y <= Math.min(H - 1, bb.y1 + 10); y += 1) for (let x = Math.max(0, bb.x0 - 10); x <= Math.min(W - 1, bb.x1 + 10); x += 1) { const q = y * W + x; if (fg[q] && !M[q]) restOwn[q] = 1; }
  const bb2 = boxOf(M, W, bb.x0, bb.y0, bb.x1, bb.y1), mask = toMask(M, W, bb2, restOwn, H); if (!mask) return null;
  if (process.env.LT_DEBUG) console.log("thingOwn", { n, rest, grey, restGrey, sameKind, lum: Math.round((tr + tg + tb) / (3 * n)) });
  return { mask, part: rest >= 0.6 * n && rest >= 60 && sameKind, dark: grey && (tr + tg + tb) / (3 * n) < 170 };
}

/** for every pixel of a window: the nearest set pixel (its index in the window), or -1 */
function nearestOf(mask: Uint8Array, w: number, h: number): Int32Array {
  const nx = new Int32Array(w * h).fill(-1);
  const d2 = (x: number, y: number, s: number) => { if (s < 0) return 1e9; const dx = x - (s % w), dy = y - ((s / w) | 0); return dx * dx + dy * dy; };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (mask[q]) { nx[q] = q; continue; } let b = -1, bd = 1e9;
    if (x > 0) { const s = nx[q - 1], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } }
    if (y > 0) { let s = nx[q - w], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } if (x > 0) { s = nx[q - w - 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } if (x < w - 1) { s = nx[q - w + 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } }
    nx[q] = b; }
  for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; if (mask[q]) continue; let b = nx[q], bd = d2(x, y, b);
    if (x < w - 1) { const s = nx[q + 1], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } }
    if (y < h - 1) { let s = nx[q + w], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } if (x < w - 1) { s = nx[q + w + 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } if (x > 0) { s = nx[q + w - 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } }
    nx[q] = b; }
  return nx;
}


/** A LINE THAT PASSES STRAIGHT THROUGH STAYS WHOLE. Where two ends of A touch B and face each other across it (a body line under
 *  his stroke; an arm cut by a faint line crossing it), the straight band between them is A's. -> the pixels of B in those bands */
function bridges(A: Uint8Array, B: Uint8Array, ww: number, wh: number, maxLen = 28, okLong?: (band: number[]) => boolean): number[] {
  const endPx: number[] = [];
  for (let y = 1; y < wh - 1; y += 1) for (let x = 1; x < ww - 1; x += 1) { const k = y * ww + x; if (!A[k]) continue; let t = false; for (let dy = -1; dy <= 1 && !t; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (B[k + dy * ww + dx]) { t = true; break; } if (t) endPx.push(k); }
  if (endPx.length < 2 || endPx.length > 4000) return [];
  const lab = new Map<number, number>(), ends: { x: number; y: number; ux: number; uy: number; w: number; mass: boolean }[] = [];
  for (const k0 of endPx) { if (lab.has(k0)) continue; const id = ends.length, st = [k0], mem: number[] = []; lab.set(k0, id);
    while (st.length) { const k = st.pop()!; mem.push(k); const x = k % ww, y = (k / ww) | 0; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const r = Y * ww + X; if (A[r] && !lab.has(r)) { let t = false; for (let ey = -1; ey <= 1 && !t; ey += 1) for (let ex = -1; ex <= 1; ex += 1) { const X2 = X + ex, Y2 = Y + ey; if (X2 >= 0 && Y2 >= 0 && X2 < ww && Y2 < wh && B[Y2 * ww + X2]) { t = true; break; } } if (t) { lab.set(r, id); st.push(r); } } } }
    let cx = 0, cy = 0; for (const k of mem) { cx += k % ww; cy += (k / ww) | 0; } cx /= mem.length; cy /= mem.length;
    // (the way its own line runs up to this end: its pixels 5 to 14 behind it)
    let mx = 0, my = 0, mn = 0; for (let y = Math.max(0, Math.floor(cy - 14)); y <= Math.min(wh - 1, cy + 14); y += 1) for (let x = Math.max(0, Math.floor(cx - 14)); x <= Math.min(ww - 1, cx + 14); x += 1) { const dd = Math.hypot(x - cx, y - cy); if (dd < 5 || dd > 14) continue; if (A[y * ww + x]) { mx += x; my += y; mn += 1; } }
    if (mn < 4) { ends.push({ x: cx, y: cy, ux: 0, uy: 0, w: 0, mass: false }); continue; }
    mx /= mn; my /= mn; const Ld = Math.hypot(cx - mx, cy - my) || 1, ux = (cx - mx) / Ld, uy = (cy - my) / Ld;
    // (a real END of a line: thin - what lies behind it is a line. A MASS behind it (the head a neck runs into) has no way of its own:
    // a line that runs straight at it from the other side is the same line going on into it.)
    const line = mn <= 220 && Ld >= 4;
    ends.push({ x: cx, y: cy, ux, uy, w: line ? Math.min(mem.length, 14) : 0, mass: !line && mn > 220 }); }
  const pairs: { i: number; j: number; sc: number }[] = [];
  for (let i = 0; i < ends.length; i += 1) for (let j = 0; j < ends.length; j += 1) { if (i === j) continue; const a = ends[i], b = ends[j]; if (!a.w) continue; if (b.w ? j < i : !b.mass) continue; const vx = b.x - a.x, vy = b.y - a.y, dist = Math.hypot(vx, vy); if (dist < 2 || dist > (okLong ? 110 : maxLen)) continue;
    const ca = (a.ux * vx + a.uy * vy) / dist, cb = b.w ? -(b.ux * vx + b.uy * vy) / dist : 1; if (ca < (b.w ? 0.8 : 0.9) || cb < 0.8) continue; pairs.push({ i, j, sc: ca + cb - dist / 100 - (b.w ? 0 : 0.3) }); }
  if (process.env.BR_DEBUG) console.log("  bridges ends", ends.map((e) => `${e.x.toFixed(0)},${e.y.toFixed(0)} w${e.w}${e.mass ? "M" : ""} u${e.ux.toFixed(1)},${e.uy.toFixed(1)}`).join(" | "), "pairs", pairs.length);
  pairs.sort((p1, p2) => p2.sc - p1.sc); const used = new Set<number>(), out: number[] = [];
  for (const pr of pairs) { if (used.has(pr.i) || used.has(pr.j)) continue; used.add(pr.i); used.add(pr.j);
    const a = ends[pr.i], b = ends[pr.j], hw = Math.max(1.5, (b.w ? (a.w + b.w) / 4 : a.w / 2) + 0.5), vx = b.x - a.x, vy = b.y - a.y, LL = vx * vx + vy * vy, band: number[] = [];
    for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y) - hw - 1)); y <= Math.min(wh - 1, Math.ceil(Math.max(a.y, b.y) + hw + 1)); y += 1) for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x) - hw - 1)); x <= Math.min(ww - 1, Math.ceil(Math.max(a.x, b.x) + hw + 1)); x += 1) {
      const k = y * ww + x; if (!B[k]) continue; const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / LL)); if (Math.hypot(x - a.x - t * vx, y - a.y - t * vy) <= hw) band.push(k); } 
    // (a long way through: only when it is plainly ANOTHER line lying under it - see okLong)
    if (Math.sqrt(LL) > maxLen && !(okLong && okLong(band))) { used.delete(pr.i); used.delete(pr.j); continue; }
    for (const k of band) out.push(k); }
  return out;
}

type Vel = { th: number; tx: number; ty: number };
type Step = { state: "found" | "unsure" | "absent"; M: Uint8Array; out?: Uint8Array; outBB?: { x0: number; y0: number; x1: number; y1: number; n: number }; keep: Uint8Array; bb: { x0: number; y0: number; x1: number; y1: number; n: number }; vel: Vel; touch: number; tone?: number[] };

/** ONE FRAME ON: the thing (M on frame a) and the rest round it, carried onto frame b and set against each other there */
function step(W: number, H: number, M: Uint8Array, bb: { x0: number; y0: number; x1: number; y1: number; n: number }, fgA: Uint8Array, fgB: Uint8Array, keepA: Uint8Array | null, vel: Vel, size0: number, tag: string, miss = 0, touch0 = -1, rgbB?: Uint8Array, tone0?: number[] | null): Step {
  const bw = bb.x1 - bb.x0 + 1, bh = bb.y1 - bb.y0 + 1, sz = Math.max(bw, bh), E = Math.min(110, 40 + Math.round(0.6 * sz));
  const x0 = Math.max(0, bb.x0 - E), y0 = Math.max(0, bb.y0 - E), x1 = Math.min(W - 1, bb.x1 + E), y1 = Math.min(H - 1, bb.y1 + E), ww = x1 - x0 + 1, wh = y1 - y0 + 1, n = ww * wh;
  const mA = new Uint8Array(n), rA = new Uint8Array(n), gB = new Uint8Array(n);
  for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const q = (y0 + y) * W + x0 + x, k = y * ww + x; mA[k] = M[q]; gB[k] = fgB[q]; rA[k] = keepA ? keepA[q] : fgA[q] && !M[q] ? 1 : 0; }
  // THE REST right round it, shifted as it moved (the shift that lays the most of it on this frame's drawing; the smallest such)
  const rho = Math.max(24, Math.round(0.75 * sz)), rs: number[] = [];
  { const ax0 = Math.max(0, bb.x0 - rho - x0), ay0 = Math.max(0, bb.y0 - rho - y0), ax1 = Math.min(ww - 1, bb.x1 + rho - x0), ay1 = Math.min(wh - 1, bb.y1 + rho - y0); let cnt = 0;
    for (let y = ay0; y <= ay1; y += 1) for (let x = ax0; x <= ax1; x += 1) if (rA[y * ww + x]) cnt += 1;
    const every = Math.max(1, Math.floor(cnt / 500)); let c = 0;
    for (let y = ay0; y <= ay1; y += 1) for (let x = ax0; x <= ax1; x += 1) if (rA[y * ww + x] && c++ % every === 0) rs.push(x, y); }
  let rtx = 0, rty = 0;
  if (rs.length >= 40) { const sc = (tx: number, ty: number) => { let s = 0; for (let k = 0; k < rs.length; k += 2) { const X = rs[k] + tx, Y = rs[k + 1] + ty; if (X >= 0 && Y >= 0 && X < ww && Y < wh && gB[Y * ww + X]) s += 1; } return s - 0.002 * rs.length * (Math.abs(tx) + Math.abs(ty)); };
    let best = sc(0, 0); for (let ty = -16; ty <= 16; ty += 4) for (let tx = -16; tx <= 16; tx += 4) { const s = sc(tx, ty); if (s > best) { best = s; rtx = tx; rty = ty; } }
    const cx = rtx, cy = rty; for (let ty = cy - 3; ty <= cy + 3; ty += 1) for (let tx = cx - 3; tx <= cx + 3; tx += 1) { const s = sc(tx, ty); if (s > best) { best = s; rtx = tx; rty = ty; } } }
  const PR = new Uint8Array(n); for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const X = x - rtx, Y = y - rty; if (X >= 0 && Y >= 0 && X < ww && Y < wh && rA[Y * ww + X]) PR[y * ww + x] = 1; }
  // (this frame's drawing the rest does not account for: there the thing is looked for first)
  const U = new Uint8Array(n); for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const k = y * ww + x; if (!gB[k]) continue; let ex = false; for (let dy = -1; dy <= 1 && !ex; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < ww && Y < wh && PR[Y * ww + X]) { ex = true; break; } } if (!ex) U[k] = 1; }
  const nU = nearestOf(U, ww, wh), nA = nearestOf(gB, ww, wh);
  // THE THING, turned and shifted as a whole: laid onto this frame's drawing from several starts (as it was going; with the rest;
  // swung about where it hangs on the rest), each pulled closer a few times - the best one is how it moved
  const ts: number[] = []; let mcx = 0, mcy = 0, mn = 0, pcx = 0, pcy = 0, pn = 0;
  { const every = Math.max(1, Math.floor(bb.n / 300)); let c = 0;
    for (let y = bb.y0 - y0; y <= bb.y1 - y0; y += 1) for (let x = bb.x0 - x0; x <= bb.x1 - x0; x += 1) { const k = y * ww + x; if (!mA[k]) continue; mcx += x; mcy += y; mn += 1; if (c++ % every === 0) ts.push(x, y);
      let touch = false; for (let dy = -2; dy <= 2 && !touch; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < ww && Y < wh && rA[Y * ww + X]) { touch = true; break; } } if (touch) { pcx += x; pcy += y; pn += 1; } } }
  if (!mn) return { state: "absent", M, keep: new Uint8Array(W * H), bb, vel, touch: touch0 };
  mcx /= mn; mcy /= mn; const px = pn ? pcx / pn : mcx, py = pn ? pcy / pn : mcy, S = ts.length / 2;
  type Fit = { c: number; s: number; tx: number; ty: number; fit: number; ufit: number; score: number; th: number; drift: number };
  // (pulled onto this frame's drawing a few times: each point to the nearest drawing - the drawing the rest does not account for
  // first - and the whole turned and shifted to fit)
  const pull = (pts: number[], c: number, s: number, Tx: number, Ty: number, radii: number[]): [number, number, number, number] => {
    const S2 = pts.length / 2;
    for (const R of radii) {
      let sax = 0, say = 0, sbx = 0, sby = 0, m = 0; const pa: number[] = [], pb: number[] = [];
      for (let k = 0; k < pts.length; k += 2) { const X = c * pts[k] - s * pts[k + 1] + Tx, Y = s * pts[k] + c * pts[k + 1] + Ty, xi = Math.round(X), yi = Math.round(Y); if (xi < 0 || yi < 0 || xi >= ww || yi >= wh) continue;
        const u = nU[yi * ww + xi], a = nA[yi * ww + xi]; if (a < 0) continue;
        const da = Math.hypot((a % ww) - X, ((a / ww) | 0) - Y), du = u >= 0 ? Math.hypot((u % ww) - X, ((u / ww) | 0) - Y) : 1e9, t = du <= da + 3 ? u : a, d = Math.min(du, da + 3); if (d > R) continue;
        pa.push(X, Y); pb.push(t % ww, (t / ww) | 0); sax += X; say += Y; sbx += t % ww; sby += (t / ww) | 0; m += 1; }
      if (m < 0.3 * S2 || m < 3) break;
      sax /= m; say /= m; sbx /= m; sby /= m; let sxx = 0, sxy = 0;
      for (let k = 0; k < pa.length; k += 2) { const ax = pa[k] - sax, ay = pa[k + 1] - say, bx = pb[k] - sbx, by = pb[k + 1] - sby; sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; }
      let dth = Math.atan2(sxy, sxx); if (Math.abs(dth) > 0.35) dth = Math.sign(dth) * 0.35;
      const c2 = Math.cos(dth), s2 = Math.sin(dth);
      // p'' = R2 (p' - a) + b
      const nc = c2 * c - s2 * s, ns = s2 * c + c2 * s, nTx = c2 * (Tx - sax) - s2 * (Ty - say) + sbx, nTy = s2 * (Tx - sax) + c2 * (Ty - say) + sby;
      c = nc; s = ns; Tx = nTx; Ty = nTy;
    }
    return [c, s, Tx, Ty];
  };
  const run = (th0: number, tx0: number, ty0: number): Fit => {
    // p' = R(p - pivot) + pivot + t  ->  kept as p' = R p + T
    const c0 = Math.cos(th0), s0 = Math.sin(th0);
    const [c, s, Tx, Ty] = pull(ts, c0, s0, px - (c0 * px - s0 * py) + tx0, py - (s0 * px + c0 * py) + ty0, [40, 26, 16, 10, 8, 6]);
    let fit = 0, ufit = 0;
    for (let k = 0; k < ts.length; k += 2) { const X = c * ts[k] - s * ts[k + 1] + Tx, Y = s * ts[k] + c * ts[k + 1] + Ty, xi = Math.round(X), yi = Math.round(Y); if (xi < 0 || yi < 0 || xi >= ww || yi >= wh) continue;
      const a = nA[yi * ww + xi], u = nU[yi * ww + xi]; if (a >= 0 && Math.hypot((a % ww) - X, ((a / ww) | 0) - Y) <= 1.5) fit += 1; if (u >= 0 && Math.hypot((u % ww) - X, ((u / ww) | 0) - Y) <= 1.5) ufit += 1; }
    fit /= S; ufit /= S; const th = Math.atan2(s, c);
    // (how far its middle went from where it was going)
    const gx = c * mcx - s * mcy + Tx - (mcx + rtx + vel.tx), gy = s * mcx + c * mcy + Ty - (mcy + rty + vel.ty);
    // (a part that HANGS on the rest stays hung where it was: how far that place came off the rest)
    const drift = pn >= 3 ? Math.hypot(c * px - s * py + Tx - (px + rtx), s * px + c * py + Ty - (py + rty)) : 0;
    return { c, s, tx: Tx, ty: Ty, fit, ufit, th, drift, score: 0.6 * fit + 0.4 * ufit - 0.04 * Math.abs(th - vel.th) - 0.003 * Math.hypot(gx, gy) - 0.02 * drift };
  };
  const fits: Fit[] = [], seenTh = new Set<string>();
  for (const th of [vel.th, 0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) { const key = th.toFixed(2); if (seenTh.has(key)) continue; seenTh.add(key);
    fits.push(run(th, rtx + vel.tx, rty + vel.ty)); if (vel.tx || vel.ty) fits.push(run(th, rtx, rty));
    if (fits[fits.length - 1].score > 0.93 && th === vel.th) break; }
  fits.sort((a, b) => b.score - a.score); const T = fits[0];
  // (IT BENDS: an arm folds at the elbow, a tail curls. Cut along its length into a few linked pieces, each pulled a little further
  // onto the drawing from where the whole landed - so a bent thing is followed whole, piece by piece)
  let axx = 0, ayy = 0, axy = 0; for (let k = 0; k < ts.length; k += 2) { const dx = ts[k] - mcx, dy = ts[k + 1] - mcy; axx += dx * dx; ayy += dy * dy; axy += dx * dy; }
  const aang = 0.5 * Math.atan2(2 * axy, axx - ayy), aux = Math.cos(aang), auy = Math.sin(aang);
  let lo = Infinity, hi = -Infinity; for (let k = 0; k < ts.length; k += 2) { const t = (ts[k] - mcx) * aux + (ts[k + 1] - mcy) * auy; if (t < lo) lo = t; if (t > hi) hi = t; }
  const KC = Math.max(1, Math.min(4, Math.round((hi - lo) / 36))), chunkAt = (x: number, y: number) => Math.max(0, Math.min(KC - 1, Math.floor((((x - mcx) * aux + (y - mcy) * auy - lo) / Math.max(1, hi - lo)) * KC)));
  const TC: [number, number, number, number][] = [];
  for (let c = 0; c < KC; c += 1) { const pts: number[] = []; for (let k = 0; k < ts.length; k += 2) if (chunkAt(ts[k], ts[k + 1]) === c) pts.push(ts[k], ts[k + 1]);
    let tc: [number, number, number, number] = [T.c, T.s, T.tx, T.ty];
    if (KC > 1 && pts.length >= 16) { const r = pull(pts, T.c, T.s, T.tx, T.ty, [10, 8, 6, 6]); let cx = 0, cy = 0; for (let k = 0; k < pts.length; k += 2) { cx += pts[k]; cy += pts[k + 1]; } cx /= pts.length / 2; cy /= pts.length / 2;
      // (a piece never leaves the whole: it stays within a few pixels of where the whole put it)
      if (Math.hypot(r[0] * cx - r[1] * cy + r[2] - (T.c * cx - T.s * cy + T.tx), r[1] * cx + r[0] * cy + r[3] - (T.s * cx + T.c * cy + T.ty)) <= 14) tc = r; }
    TC.push(tc); }
  // where the thing lands on this frame (each pixel looks back at where it came from)
  const PT = new Uint8Array(n); let ptN = 0;
  for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { for (let c = 0; c < KC; c += 1) { const [cc, sc, tx2, ty2] = TC[c], ux = x - tx2, uy = y - ty2, X = Math.round(cc * ux + sc * uy), Y = Math.round(-sc * ux + cc * uy); if (X >= 0 && Y >= 0 && X < ww && Y < wh && mA[Y * ww + X] && chunkAt(X, Y) === c) { PT[y * ww + x] = 1; ptN += 1; break; } } }
  // THE TWO COMPETE: from where each landed, outwards through this frame's drawing - a pixel is his who reaches it first
  const L = new Uint8Array(n), depth = new Uint8Array(n), Q: number[] = []; let seedT = 0;
  // (where BOTH landed on the same drawing, neither has it for nothing: each starts from what only he landed on, and the disputed
  // drawing goes to who reaches it first - the body line going on above and below gets its own line, the arm its arm)
  // (the rest's lines bend a little from frame to frame - an upper arm turning at the shoulder: drawing within 2 pixels of where the
  // rest landed is the rest's own. Without this the thing would take a few pixels more of a bending body line every frame.)
  const PRd = new Uint8Array(n);
  for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { if (!PR[y * ww + x]) continue; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < ww && Y < wh) PRd[Y * ww + X] = 1; } }
  // (an EXACT landing beats a near one: where the thing itself landed and the rest is only close by, it is the thing's - else the
  // rest would win a pixel of the thing's root every frame)
  for (let k = 0; k < n; k += 1) { if (!gB[k]) continue; if (PT[k]) seedT += 1; if (PT[k] && !PR[k]) { L[k] = 1; Q.push(k); } else if (PRd[k] && !PT[k]) { L[k] = 2; Q.push(k); } }
  const G = 6;
  for (let i = 0; i < Q.length; i += 1) { const k = Q[i], x = k % ww, y = (k / ww) | 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const r = Y * ww + X; if (!gB[r] || L[r]) continue;
      // (the rest takes back only what is right at its own lines; the thing reaches further - its own blur, its own bend)
      const disputed = PT[r] && PR[r]; if (!disputed && depth[k] >= (L[k] === 2 ? 3 : G)) continue; L[r] = L[k]; depth[r] = disputed ? depth[k] : depth[k] + 1; Q.push(r); } }
  // (drawing nobody claimed that hangs only on the thing - a stretch between two pieces of it, the tip beyond its reach - and is
  // small beside it, is the thing's: a bent arm does not get a hole in it. Something big hanging on it (nunchucks in the hand) is not.)
  { const seen = new Uint8Array(n);
    for (let k0 = 0; k0 < n; k0 += 1) { if (!gB[k0] || L[k0] || seen[k0]) continue; const st = [k0], mem: number[] = []; seen[k0] = 1; let tThing = 0, tRest = 0;
      while (st.length && mem.length < 4000) { const k = st.pop()!; mem.push(k); const x = k % ww, y = (k / ww) | 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const r = Y * ww + X; if (!gB[r]) continue; if (L[r] === 1) tThing += 1; else if (L[r] === 2) tRest += 1; else if (!seen[r]) { seen[r] = 1; st.push(r); } } }
      if (tThing >= 2 && tRest === 0 && mem.length <= 0.35 * Math.max(1, ptN) && !PR[k0]) for (const k of mem) { L[k] = 1; depth[k] = 1; } } }
  // (the thing cut by a line of the rest crossing it: its two ends facing each other across the cut are joined - it stays whole)
  { const A = new Uint8Array(n), Bm = new Uint8Array(n); for (let k = 0; k < n; k += 1) { if (L[k] === 1) A[k] = 1; else if (gB[k]) Bm[k] = 1; }
    for (const k of bridges(A, Bm, ww, wh, 20)) { L[k] = 1; depth[k] = 1; } }
  // (and a line of the REST passing straight through the thing - the body line under where the arm hangs - is the rest's: it is
  // never part of what changes. What is given out: the thing without those lines, and beside it the rest's own drawing, to be left alone.)
  const restBand = new Uint8Array(n);
  { const A = new Uint8Array(n), Bm = new Uint8Array(n); for (let k = 0; k < n; k += 1) { if (L[k] === 2) A[k] = 1; else if (L[k] === 1) Bm[k] = 1; }
    for (const k of bridges(A, Bm, ww, wh, 28)) restBand[k] = 1; }
  const M2 = new Uint8Array(W * H), K2 = new Uint8Array(W * H), O2 = new Uint8Array(W * H), KO = new Uint8Array(W * H); let cnt2 = 0, a = W, b = H, c3 = -1, d3 = -1, on = 0, oa = W, ob = H, oc = -1, od = -1;
  for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const k = y * ww + x, q = (y0 + y) * W + x0 + x, gx = x0 + x, gy = y0 + y;
    if (L[k] === 1) { M2[q] = 1; cnt2 += 1; if (gx < a) a = gx; if (gx > c3) c3 = gx; if (gy < b) b = gy; if (gy > d3) d3 = gy;
      if (!restBand[k]) { O2[q] = 1; on += 1; if (gx < oa) oa = gx; if (gx > oc) oc = gx; if (gy < ob) ob = gy; if (gy > od) od = gy; } }
    // (THE REST for the next frame: only what was the rest here. Drawing nobody claimed stays nobody's - a fingertip the thing
    // missed for one frame is not handed to the body for good: the thing takes it back.)
    if (gB[k] && (L[k] === 2 || restBand[k])) K2[q] = 1;
    if (gB[k] && (L[k] === 2 || restBand[k] || (L[k] === 0 && !PT[k]))) KO[q] = 1; }
  const land = seedT / Math.max(1, ptN), grow = cnt2 / Math.max(1, bb.n), vs0 = cnt2 / Math.max(1, size0);
  // (the SAME SHAPE: what it claimed lies where it landed, and where it landed is claimed - a thick bar where a thin arm was is not it)
  let nearPT = 0, covered = 0;
  { const dPT = new Uint8Array(n), dM = new Uint8Array(n);
    for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const k = y * ww + x; if (!PT[k] && L[k] !== 1) continue; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; if (PT[k]) dPT[Y * ww + X] = 1; if (L[k] === 1) dM[Y * ww + X] = 1; } }
    for (let k = 0; k < n; k += 1) { if (L[k] === 1 && dPT[k]) nearPT += 1; if (PT[k] && dM[k]) covered += 1; } }
  const same = Math.min(nearPT / Math.max(1, cnt2), covered / Math.max(1, ptN)), hung = T.drift <= 0.15 * sz + 5;
  // (IT ENDS WHERE IT ENDED: drawing that goes on past it - that neither it nor the rest accounts for (nunchucks beyond the hand, a
  // blob round it) - means this is something else lying there, or more than it: not the same thing)
  let extra = 0;
  { const nearM = new Uint8Array(n); const RR = 9;
    for (let y = 0; y < wh; y += 1) { let last = -1e9; for (let x = 0; x < ww; x += 1) { if (L[y * ww + x] === 1) last = x; if (x - last <= RR) nearM[y * ww + x] = 1; } last = 1e9; for (let x = ww - 1; x >= 0; x -= 1) { if (L[y * ww + x] === 1) last = x; if (last - x <= RR) nearM[y * ww + x] = 1; } }
    const nearM2 = new Uint8Array(n);
    for (let x = 0; x < ww; x += 1) { let last = -1e9; for (let y = 0; y < wh; y += 1) { if (nearM[y * ww + x]) last = y; if (y - last <= RR) nearM2[y * ww + x] = 1; } last = 1e9; for (let y = wh - 1; y >= 0; y -= 1) { if (nearM[y * ww + x]) last = y; if (last - y <= RR) nearM2[y * ww + x] = 1; } }
    for (let k = 0; k < n; k += 1) { if (!gB[k]) continue; if (L[k] === 0 && nearM2[k]) extra += 1; else if (L[k] === 1 && depth[k] >= 4) extra += 1; } }
  const over = extra / Math.max(1, ptN);
  // (how much of it touches the rest: an arm hangs on the body at one end - an "arm" that touches the rest at both ends, or all along,
  // is a piece of the rest)
  let touch = 0; for (let y = 1; y < wh - 1; y += 1) for (let x = 1; x < ww - 1; x += 1) { const k = y * ww + x; if (L[k] !== 1) continue; let t = false; for (let dy = -1; dy <= 1 && !t; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (L[k + dy * ww + dx] === 2) { t = true; break; } if (t) touch += 1; }
  const t0 = touch0 < 0 ? touch : touch0;
  const second = fits.find((f) => f !== T && f.score >= T.score - 0.04 && f.fit >= 0.75 && Math.hypot(f.c * mcx - f.s * mcy + f.tx - (T.c * mcx - T.s * mcy + T.tx), f.s * mcx + f.c * mcy + f.ty - (T.s * mcx + T.c * mcy + T.ty)) > 0.35 * sz + 6);
  // FOLLOWED from the frame before: it lands on drawing, in its own shape, hung where it was, ending where it ended, on drawing the
  // rest does not account for. COMING BACK after it was lost: all of that, and much more surely (never "something lying there").
  const okGo = land >= 0.55 && same >= 0.7 && hung && over <= 0.2 && T.ufit >= 0.3 && grow >= 0.5 && grow <= 1.7 && vs0 >= 0.3 && vs0 <= 3 && !second;
  // (its TONE: a soft grey blur lying where a black arm was is not the arm. Followed frame to frame it may fade slowly; coming back it
  // must look as it did.)
  let tone: number[] | undefined, toneOff = 0;
  if (rgbB) { let r = 0, g = 0, b2 = 0, c = 0; for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) if (L[y * ww + x] === 1) { const q = ((y0 + y) * W + x0 + x) * 3; r += rgbB[q]; g += rgbB[q + 1]; b2 += rgbB[q + 2]; c += 1; }
    if (c) { tone = [r / c, g / c, b2 / c]; if (tone0) toneOff = Math.abs(tone[0] - tone0[0]) + Math.abs(tone[1] - tone0[1]) + Math.abs(tone[2] - tone0[2]); } }
  const okBack = toneOff <= 75 && okGo && land >= 0.75 && same >= 0.85 && over <= 0.08 && T.ufit >= 0.7 && T.drift <= 0.08 * sz + 3 && Math.abs(T.th) <= 0.45 && vs0 >= 0.7 && vs0 <= 1.4 && touch <= 1.5 * t0 + 6;
  let state: Step["state"] = (miss ? okBack : okGo && toneOff <= 150) ? "found" : land < 0.25 || same < 0.35 || !hung || T.ufit < 0.15 ? "absent" : "unsure";
  if (state === "found" && cnt2 < 6) state = "absent";
  if (process.env.LT_DEBUG) console.log(tag, state, miss ? "(back?)" : "", "touch", touch, t0, "land", land.toFixed(2), "same", same.toFixed(2), "over", over.toFixed(2), "drift", T.drift.toFixed(1), "grow", grow.toFixed(2), "fit", T.fit.toFixed(2), "ufit", T.ufit.toFixed(2), "th", T.th.toFixed(2), "rest", rtx, rty, second ? "AMBIG" : "");
  const nmx = T.c * mcx - T.s * mcy + T.tx, nmy = T.s * mcx + T.c * mcy + T.ty;
  if (state === "found") return { state, M: M2, out: O2, outBB: { x0: oa, y0: ob, x1: oc, y1: od, n: on }, keep: K2, bb: { x0: a, y0: b, x1: c3, y1: d3, n: cnt2 }, vel: { th: T.th * 0.6, tx: nmx - mcx - rtx, ty: nmy - mcy - rty }, touch, tone, keepOut: KO } as Step & { keepOut: Uint8Array };
  // (not found here: carried on with the rest, as it was - so it is known again when it comes back)
  const Mg = new Uint8Array(W * H); let g0 = W, g1 = H, g2 = -1, g3 = -1, gn = 0;
  for (let y = bb.y0; y <= bb.y1; y += 1) for (let x = bb.x0; x <= bb.x1; x += 1) { if (!M[y * W + x]) continue; const X = x + rtx, Y = y + rty; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; Mg[Y * W + X] = 1; gn += 1; if (X < g0) g0 = X; if (X > g2) g2 = X; if (Y < g1) g1 = Y; if (Y > g3) g3 = Y; }
  const Kg = new Uint8Array(W * H); for (let q = 0; q < W * H; q += 1) if (fgB[q] && !Mg[q]) Kg[q] = 1;
  return { state, M: Mg, keep: Kg, bb: gn ? { x0: g0, y0: g1, x1: g2, y1: g3, n: gn } : bb, vel: { th: 0, tx: 0, ty: 0 }, touch: touch0 };
}

export type LabelTrack = { masks: Map<number, HalfMask>; lost: Set<number>; unsure: Set<number> };

/** FOLLOW the thing from frame `at` (where it is `start`) both ways over first..last */
export async function labelFollow(load: (i: number) => Promise<Half>, at: number, start: HalfMask, pal: Uint8Array, first: number, last: number, onFrame?: (i: number, m: HalfMask | null) => void): Promise<LabelTrack> {
  const masks = new Map<number, HalfMask>(), lost = new Set<number>(), unsure = new Set<number>();
  const f0 = await load(at), W = f0.w, H = f0.h, fg0 = drawingOf(f0, pal), M0 = new Uint8Array(W * H);
  for (let y = 0; y < start.h; y += 1) for (let x = 0; x < start.w; x += 1) if (start.m[y * start.w + x]) { const X = start.x0 + x, Y = start.y0 + y; if (X >= 0 && Y >= 0 && X < W && Y < H) M0[Y * W + X] = 1; }
  // (BOTH WHOLE: where the thing and another line of the drawing cross on his frame, that crossing is the thing's AND the rest's -
  // each is carried on as a whole line, so the crossing may slide along them and neither gets a hole that travels with it)
  let keep0: Uint8Array | null = null;
  { const b = boxOf(M0, W, 0, 0, W - 1, H - 1), E = 40, x0 = Math.max(0, b.x0 - E), y0 = Math.max(0, b.y0 - E), x1 = Math.min(W - 1, b.x1 + E), y1 = Math.min(H - 1, b.y1 + E), ww = x1 - x0 + 1, wh = y1 - y0 + 1;
    const A = new Uint8Array(ww * wh), B = new Uint8Array(ww * wh); let any = false;
    for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const q = (y0 + y) * W + x0 + x; if (M0[q]) A[y * ww + x] = 1; else if (fg0[q]) B[y * ww + x] = 1; }
    const br = bridges(A, B, ww, wh, 28);
    if (br.length) { any = true; keep0 = new Uint8Array(W * H); for (let q = 0; q < W * H; q += 1) if (fg0[q] && !M0[q]) keep0[q] = 1; for (const k of br) M0[(y0 + ((k / ww) | 0)) * W + x0 + (k % ww)] = 1; }
    if (process.env.LT_DEBUG) console.log("own crossing", br.length, any); }
  const bb0 = boxOf(M0, W, 0, 0, W - 1, H - 1);
  masks.set(at, start); onFrame?.(at, start);
  // (its tone on his frame)
  let tone00: number[] | null = null; { let r = 0, g = 0, b = 0, c = 0; for (let q = 0; q < W * H; q += 1) if (M0[q]) { r += f0.rgb[q * 3]; g += f0.rgb[q * 3 + 1]; b += f0.rgb[q * 3 + 2]; c += 1; } if (c) tone00 = [r / c, g / c, b / c]; }
  await Promise.all([1, -1].map(async (dir) => {
    let M: Uint8Array = M0, bb = bb0, fgA = fg0, keep: Uint8Array | null = keep0, vel: Vel = { th: 0, tx: 0, ty: 0 }, miss = 0, touch0 = -1, tone: number[] | null = tone00;
    const emit = (i: number, r: Step) => { let out: HalfMask | null = null;
      if (r.state === "found") { out = toMask(r.out ?? r.M, W, r.outBB ?? r.bb, (r as Step & { keepOut?: Uint8Array }).keepOut ?? r.keep, H); if (out) masks.set(i, out); else unsure.add(i); }
      else if (r.state === "absent") lost.add(i); else unsure.add(i);
      onFrame?.(i, out); return out; };
    for (let i = at + dir; i >= first && i <= last; i += dir) {
      const fB = await load(i), fgB = drawingOf(fB, pal);
      let r = step(W, H, M, bb, fgA, fgB, keep, vel, start.count, `f${i}`, miss, touch0, fB.rgb, tone);
      // (COMING BACK must hold for two frames running - one frame where something lay just right is not it)
      if (r.state === "found" && miss > 0) { const j = i + dir; let ok2 = false;
        if (j >= first && j <= last) { const fC = await load(j), fgC = drawingOf(fC, pal); const r2 = step(W, H, r.M, r.bb, fgB, fgC, r.keep, r.vel, start.count, `f${j}?`, 0, touch0, fC.rgb, r.tone ?? tone); ok2 = r2.state === "found"; }
        if (!ok2) { const g = step(W, H, M, bb, fgA, fgB, keep, vel, start.count, `f${i}g`, miss, touch0, fB.rgb, [1e4, 1e4, 1e4]); r = { ...g, state: "unsure" }; } }
      if (touch0 < 0 && r.state === "found") touch0 = r.touch;
      const out = emit(i, r);
      if (r.state === "found" && out) { miss = 0; if (r.tone) tone = r.tone; } else miss += 1;
      M = r.M; bb = r.bb; keep = r.keep; vel = r.vel; fgA = fgB;
      if (miss > 20) { for (let j = i + dir; j >= first && j <= last; j += dir) { lost.add(j); onFrame?.(j, null); } break; }
    }
  }));
  return { masks, lost, unsure };
}

/** the drawing under a mask / a mark on a frame (his paint or rub there, a box he put right) */
export function thingUnder(f: Half, pal: Uint8Array, covers: (x: number, y: number) => boolean, slack = 2): HalfMask | null {
  const { w: W, h: H } = f, fg = drawingOf(f, pal), st = new Uint8Array(W * H); let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (covers(x, y)) { st[y * W + x] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null; const M = new Uint8Array(W * H);
  for (let y = Math.max(0, y0 - slack); y <= Math.min(H - 1, y1 + slack); y += 1) for (let x = Math.max(0, x0 - slack); x <= Math.min(W - 1, x1 + slack); x += 1) { const q = y * W + x; if (!fg[q]) continue; let on = false; for (let dy = -slack; dy <= slack && !on; dy += 1) for (let dx = -slack; dx <= slack; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && st[Y * W + X]) { on = true; break; } } if (on) M[q] = 1; }
  return toMask(M, W, boxOf(M, W, 0, 0, W - 1, H - 1));
}
