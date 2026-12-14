// (Dec 9 16:17, Arthur: "It has made a perfect outline around the thing I want to change ... Did the pixel outline go anywhere near the
// arm? ... Then it should not do that." "It has already tracked it. Every single picture ... Now just do the edit.")
// THE TAKE-OFF = EXACTLY THE TRACKED THING. Measured on his head (the rest of it rubbed out, 84 pictures): the tracker's own edge lay on
// the head on every picture and never on the arm - and the old take-off, made in the outline's 4 x 4 squares with up to 8 pixels of
// reach past them, bit the arm line through where it runs under the head.
// ONE RULE, no squares:
//   1 THE EDGE is the tracker's own edge, made smooth at full size (c: 1 inside, 0 outside, a soft pixel or two between).
//   2 Well inside it (3 pixels) everything drawn goes. Well outside it (more than 4 pixels) nothing is ever touched.
//   3 In the narrow band between, the picture decides whose ink a pixel is:
//       - ink that hangs on to the thing's inside and to nothing else: the thing's own edge. It goes whole, its soft rim too (no ghost ring).
//       - ink that hangs on to what lies outside and not to the thing (another colour beside it, a line passing): it stays whole.
//       - the same ink running on from the thing into something else (his head into his arm): cut along the tracker's smooth edge, softly.
//   A soft pixel (a rim) goes the way of the solid ink it lies nearest to.
// -> the pixels to empty and how much of each (1 = all of it).
import type { HalfMask } from "./pieceTrack.ts";

type Pic = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
const PAD = 10, ROUT = 4, GATE = 90, STEPS = 10;

export function exactErase(pic: Pic, hm: HalfMask, flip: boolean): { idx: Int32Array; s: Float32Array } {
  const W = pic.width, H = pic.height, d = pic.data, none = { idx: new Int32Array(0), s: new Float32Array(0) };
  if (!hm.count || hm.w <= 0 || hm.h <= 0) return none;
  // (the window, in the mask's own left-to-right pixels)
  const wx0 = Math.max(0, 2 * hm.x0 - PAD), wy0 = Math.max(0, 2 * hm.y0 - PAD), wx1 = Math.min(W - 1, 2 * (hm.x0 + hm.w) + PAD - 1), wy1 = Math.min(H - 1, 2 * (hm.y0 + hm.h) + PAD - 1), ww = wx1 - wx0 + 1, wh = wy1 - wy0 + 1;
  if (ww <= 0 || wh <= 0) return none;
  const n = ww * wh, at = (q: number) => { const lx = wx0 + (q % ww), y = wy0 + ((q / ww) | 0); return 4 * (y * W + (flip ? W - 1 - lx : lx)); };
  // 1 the smooth edge: the half-size answer laid out at full size (between its cells), then evened over 3 x 3
  const m = hm.m, mw = hm.w, mh = hm.h, on = (u: number, v: number) => (u >= 0 && v >= 0 && u < mw && v < mh && m[v * mw + u] ? 1 : 0), c0 = new Float32Array(n), c = new Float32Array(n);
  for (let y = 0; y < wh; y += 1) { const fy = (wy0 + y + 0.5) / 2 - 0.5 - hm.y0, v0 = Math.floor(fy), ty = fy - v0;
    for (let x = 0; x < ww; x += 1) { const fx = (wx0 + x + 0.5) / 2 - 0.5 - hm.x0, u0 = Math.floor(fx), tx = fx - u0;
      c0[y * ww + x] = (on(u0, v0) * (1 - tx) + on(u0 + 1, v0) * tx) * (1 - ty) + (on(u0, v0 + 1) * (1 - tx) + on(u0 + 1, v0 + 1) * tx) * ty; } }
  for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { let t = 0, k = 0; for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; t += c0[Y * ww + X]; k += 1; } c[y * ww + x] = t / k; }
  // (a hair of a thing, one cell wide, must not fall under the middle: where the answer's own cell is on, it is inside)
  const inn = new Uint8Array(n); let any = 0; for (let q = 0; q < n; q += 1) if (c[q] >= 0.5 || c0[q] >= 0.75) { inn[q] = 1; any += 1; }
  if (!any) return none;
  // 2 how deep inside, how far outside (pixels, the long way round counts as one: chessboard)
  const far = 1 << 14, din = new Int16Array(n), dout = new Int16Array(n);
  const sweep = (D: Int16Array, inside: boolean) => { for (let q = 0; q < n; q += 1) D[q] = (inn[q] === 1) === inside ? far : 0;
    for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) { const q = y * ww + x; if (!D[q]) continue; let v = D[q]; if (x) v = Math.min(v, D[q - 1] + 1); if (y) { v = Math.min(v, D[q - ww] + 1); if (x) v = Math.min(v, D[q - ww - 1] + 1); if (x + 1 < ww) v = Math.min(v, D[q - ww + 1] + 1); } D[q] = v; }
    for (let y = wh - 1; y >= 0; y -= 1) for (let x = ww - 1; x >= 0; x -= 1) { const q = y * ww + x; if (!D[q]) continue; let v = D[q]; if (x + 1 < ww) v = Math.min(v, D[q + 1] + 1); if (y + 1 < wh) { v = Math.min(v, D[q + ww] + 1); if (x + 1 < ww) v = Math.min(v, D[q + ww + 1] + 1); if (x) v = Math.min(v, D[q + ww - 1] + 1); } D[q] = v; } };
  sweep(din, true); sweep(dout, false);
  let deepest = 0; for (let q = 0; q < n; q += 1) if (din[q] < far && din[q] > deepest) deepest = din[q];
  const RIN = Math.min(3, Math.max(1, deepest >> 1));
  // (what is drawn there, and what of it is solid ink)
  const drawn = new Uint8Array(n), solid = new Uint8Array(n), cr = new Uint8Array(n), cg = new Uint8Array(n), cb = new Uint8Array(n);
  for (let q = 0; q < n; q += 1) { const i = at(q), a = d[i + 3]; if (!a || (a >= 250 && d[i] >= 240 && d[i + 1] >= 240 && d[i + 2] >= 240)) continue; drawn[q] = 1; cr[q] = d[i]; cg[q] = d[i + 1]; cb[q] = d[i + 2]; if (a >= 200) solid[q] = 1; }
  // (Dec 10: the thing's own inks - far more of them deep inside it than well outside it - so a stem of the thing is never taken for a line of something else)
  const inBox = new Uint32Array(4096), outBox = new Uint32Array(4096);
  for (let q = 0; q < n; q += 1) { if (!solid[q]) continue; const k = ((cr[q] >> 4) << 8) | ((cg[q] >> 4) << 4) | (cb[q] >> 4); if (inn[q] && din[q] >= 3) inBox[k] += 1; else if (!inn[q] && dout[q] >= 3) outBox[k] += 1; }
  const thingInk = (c: number[]) => { const R = c[0] >> 4, G = c[1] >> 4, B = c[2] >> 4; let i = 0, o = 0; for (let r = Math.max(0, R - 1); r <= Math.min(15, R + 1); r += 1) for (let g = Math.max(0, G - 1); g <= Math.min(15, G + 1); g += 1) for (let b = Math.max(0, B - 1); b <= Math.min(15, B + 1); b += 1) { const k = (r << 8) | (g << 4) | b; i += inBox[k]; o += outBox[k]; } return i >= 50 && i > 4 * o; };
  // 3 whose ink: from the thing's inside (bit 1) and from what lies well outside (bit 2), through solid ink that looks alike, a few pixels far
  const reach = new Uint8Array(n), steps = new Uint8Array(n);
  const flood = (bit: number, seed: (q: number) => boolean) => { let cur: number[] = []; steps.fill(0);
    for (let q = 0; q < n; q += 1) if (solid[q] && seed(q)) { cur.push(q); steps[q] = 1; }
    for (let st = 1; st <= STEPS && cur.length; st += 1) { const next: number[] = [];
      for (const q of cur) { const x = q % ww, y = (q / ww) | 0;
        for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { if (!a && !b) continue; const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X;
          if (steps[k] || !solid[k] || din[k] >= RIN && din[k] < far && inn[k] || dout[k] > ROUT) continue;
          if (Math.abs(cr[k] - cr[q]) + Math.abs(cg[k] - cg[q]) + Math.abs(cb[k] - cb[q]) > GATE) continue;
          steps[k] = 1; reach[k] |= bit; next.push(k); } }
      cur = next; } };
  flood(1, (q) => inn[q] === 1 && din[q] >= RIN && din[q] <= RIN + 1);
  flood(2, (q) => !inn[q] && dout[q] > ROUT && dout[q] <= ROUT + 2);
  const band = (q: number) => (inn[q] ? din[q] < RIN : dout[q] <= ROUT), edge = (q: number) => { const t = (c[q] - 0.25) / 0.5; return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t); };
  const share = new Float32Array(n).fill(-1);
  for (let q = 0; q < n; q += 1) { if (!drawn[q]) continue;
    if (inn[q] && din[q] >= RIN) { share[q] = 1; continue; }
    if (!band(q)) { share[q] = 0; continue; }
    if (!solid[q]) continue;
    const r = reach[q]; if (r === 1) share[q] = 1; else if (r === 2) share[q] = 0; else if (r === 3) share[q] = edge(q); }
  // (a soft pixel, or ink nothing reached: the way of the solid ink it lies nearest to, within 3 pixels; nothing near: the smooth edge)
  const out = new Float32Array(share);
  for (let q = 0; q < n; q += 1) { if (!drawn[q] || share[q] >= 0) continue; const x = q % ww, y = (q / ww) | 0; let got = -1;
    for (let r = 1; r <= 3 && got < 0; r += 1) { let best = 1e9;
      for (let b = -r; b <= r; b += 1) for (let a = -r; a <= r; a += 1) { if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue; const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X;
        if (!solid[k] || share[k] < 0) continue; const e = a * a + b * b; if (e < best || (e === best && share[k] < got)) { best = e; got = reach[k] === 3 && band(k) ? edge(q) : share[k]; } } }
    out[q] = got >= 0 ? got : edge(q); }
  // 4 A LINE THAT RUNS ON THROUGH THE THING STAYS WHOLE (his arm passing under his head, picture 45: the tracker's edge is the head's round
  // edge, and the arm line lay partly inside it - cut there, the arm had a hole). Where ink that stays ends at the hole in two places that
  // face each other, and one straight line of one thickness fits both ends, the line between them is given back (its own old pixels,
  // only as thick as the line is on both sides). Never through the middle of the thing, never between ends that do not line up.
  if (process.env.MF_ERASE_BRIDGE !== "0") bridge();
  function bridge(): void {
    const gone = (q: number) => solid[q] === 1 && out[q] >= 0.5, kept = (q: number) => solid[q] === 1 && out[q] < 0.5 && out[q] >= 0;
    // (the ends: ink that stays, next to ink that goes; pieces of it that hang together are one end)
    const tag = new Int32Array(n), ends: number[][] = [];
    for (let q0 = 0; q0 < n; q0 += 1) { if (tag[q0] || !kept(q0)) continue; const x0 = q0 % ww, y0 = (q0 / ww) | 0; let touch = false;
      for (let b = -1; b <= 1 && !touch; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x0 + a, Y = y0 + b; if (X >= 0 && Y >= 0 && X < ww && Y < wh && gone(Y * ww + X)) { touch = true; break; } }
      if (!touch) continue; const comp = [q0]; tag[q0] = ends.length + 1;
      for (let t = 0; t < comp.length; t += 1) { const x = comp[t] % ww, y = (comp[t] / ww) | 0;
        for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X; if (tag[k] || !kept(k)) continue;
          let tc = false; for (let bb = -1; bb <= 1 && !tc; bb += 1) for (let aa = -1; aa <= 1; aa += 1) { const X2 = X + aa, Y2 = Y + bb; if (X2 >= 0 && Y2 >= 0 && X2 < ww && Y2 < wh && gone(Y2 * ww + X2)) { tc = true; break; } }
          if (!tc) continue; tag[k] = ends.length + 1; comp.push(k); } }
      if (comp.length >= 3) ends.push(comp); }
    const DBG = process.env.MF_DEBUG === 'erase'; if (DBG) console.error('ends', ends.length, ends.map((e) => e.length).join());
    if (ends.length < 2 || ends.length > 12) return;
    const mid = ends.map((e) => { let sx = 0, sy = 0; for (const q of e) { sx += q % ww; sy += (q / ww) | 0; } return [sx / e.length, sy / e.length]; });
    for (let A = 0; A < ends.length; A += 1) for (let B = A + 1; B < ends.length; B += 1) {
      const ax = mid[A][0], ay = mid[A][1], bx = mid[B][0], by = mid[B][1], len = Math.hypot(bx - ax, by - ay); if (len < 4) continue;
      const ux = (bx - ax) / len, uy = (by - ay) / len, along = (x: number, y: number) => (x - ax) * ux + (y - ay) * uy, perp = (x: number, y: number) => -(x - ax) * uy + (y - ay) * ux;
      // (how far each end reaches along the line; the hole between them)
      let a1 = -1e9, b0 = 1e9; for (const q of ends[A]) a1 = Math.max(a1, along(q % ww, (q / ww) | 0)); for (const q of ends[B]) b0 = Math.min(b0, along(q % ww, (q / ww) | 0));
      let a0 = 1e9, b1 = -1e9; for (const q of ends[A]) a0 = Math.min(a0, along(q % ww, (q / ww) | 0)); for (const q of ends[B]) b1 = Math.max(b1, along(q % ww, (q / ww) | 0));
      // (the line on both sides, where it is whole: the ink that stays within 14 pixels behind each end and 9 pixels of the straight line)
      // (Dec 10, speed: only the box the stretch can lie in is looked at - the same pixels counted)
      const boxOf = (t0: number, t1: number, P: number) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const t of [t0, t1]) for (const p of [-P, P]) { const x = ax + t * ux - p * uy, y = ay + t * uy + p * ux; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [Math.max(0, Math.floor(x0) - 1), Math.max(0, Math.floor(y0) - 1), Math.min(ww - 1, Math.ceil(x1) + 1), Math.min(wh - 1, Math.ceil(y1) + 1)]; };
      const side = (from: number, to: number): number[] => { const ps: number[] = []; const [bxa, bya, bxb, byb] = boxOf(from, to, 9), X0 = Math.max(bxa, Math.floor(Math.min(ax, bx) - len - 30)), X1 = Math.min(bxb, Math.ceil(Math.max(ax, bx) + len + 30));
        for (let y = bya; y <= byb; y += 1) for (let x = X0; x <= X1; x += 1) { const q = y * ww + x; if (!kept(q)) continue; const t = along(x, y); if (t < from || t > to) continue; const p = perp(x, y); if (Math.abs(p) > 9) continue; ps.push(p); } return ps.sort((m1, m2) => m1 - m2); };
      const pa = side(a0 - 14, a0 - 1), pb = side(b1 + 1, b1 + 14); if (DBG) console.error('pair', A, B, 'len', len.toFixed(1), 'a', a0.toFixed(1), a1.toFixed(1), 'b', b0.toFixed(1), b1.toFixed(1), 'n', pa.length, pb.length); if (pa.length < 12 || pb.length < 12) continue;
      const lo = (v: number[]) => v[Math.floor(0.04 * (v.length - 1))], hi = (v: number[]) => v[Math.ceil(0.96 * (v.length - 1))];
      const la = lo(pa), ha = hi(pa), lb = lo(pb), hb = hi(pb), ta = ha - la, tb = hb - lb;
      // (one line: both sides about as thick, a line and not a patch, and lying on the same straight line)
      if (DBG) console.error('  thick', ta.toFixed(1), tb.toFixed(1), 'mid', ((la + ha) / 2).toFixed(1), ((lb + hb) / 2).toFixed(1));
      if (ta > 22 || tb > 22 || ta < 1 || tb < 1 || Math.abs(ta - tb) > 0.5 * Math.max(ta, tb) + 1.5 || Math.abs((la + ha) / 2 - (lb + hb) / 2) > 0.4 * Math.max(ta, tb) + 1.5) continue;
      // (the stretch to give back: what went, between the two ends, inside the line's own band; and it must nearly all have been this ink)
      // (Dec 10, his carrot leaves in front of his legs: "this ink" was any solid pixel - the green leaves over the leg counted, and the leg was
      // given back in the leaves' green: green stripes along it.) The stretch must have been the LINE'S OWN ink, the ink of its two ends;
      // a line hidden behind the thing is not given back here - it is drawn again by mendBehind.ts. MF_BRIDGE_INK=0: as before.
      const inkOf = (e: number[]) => { let r = 0, g = 0, b = 0; for (const q of e) { r += cr[q]; g += cg[q]; b += cb[q]; } return [r / e.length, g / e.length, b / e.length]; }, ia = inkOf(ends[A]), ib = inkOf(ends[B]);
      const own = (q: number) => process.env.MF_BRIDGE_INK === "0" || Math.min(Math.abs(cr[q] - ia[0]) + Math.abs(cg[q] - ia[1]) + Math.abs(cb[q] - ia[2]), Math.abs(cr[q] - ib[0]) + Math.abs(cg[q] - ib[1]) + Math.abs(cb[q] - ib[2])) <= GATE;
      const give: number[] = [], amt: number[] = []; let deep = 0, hole = 0, inked = 0; const span = b1 - a0;
      const [gx0, gy0, gx1, gy1] = boxOf(a0, b1, Math.max(Math.abs(la), Math.abs(ha), Math.abs(lb), Math.abs(hb)) + 2);
      for (let y = gy0; y <= gy1; y += 1) for (let x = gx0; x <= gx1; x += 1) { const q = y * ww + x, t = along(x, y); if (t < a0 || t > b1) continue; const p = perp(x, y), f = (t - a0) / Math.max(1, span), l = la + f * (lb - la), h = ha + f * (hb - ha), o = Math.max(l - p, p - h); if (o > 0.5) continue;
        if (Math.abs(p - (l + h) / 2) < 0.75) { hole += 1; if (solid[q] && own(q)) inked += 1; if (inn[q] && din[q] > deep) deep = din[q]; }
        if (out[q] > 0.004 && drawn[q]) { give.push(q); amt.push(o <= -0.5 ? 0 : o + 0.5); } }
      if (DBG) console.error('  ink ends', ia.map(Math.round).join(','), ib.map(Math.round).join(','), 'at', Math.round(wx0 + ax), Math.round(wy0 + ay), Math.round(wx0 + bx), Math.round(wy0 + by));
      if (DBG) console.error('  give', give.length, 'inked', inked, 'hole', hole, 'deep', deep, 'deepest', deepest, 'gap', (b0 - a1).toFixed(1));
      // (only a line passing under the edge of a thing much thicker than it: never a strip rubbed out of a line itself)
      if (process.env.MF_BRIDGE_THING !== "0" && (thingInk(ia) || thingInk(ib))) { if (DBG) console.error('  an end in the thing\'s own ink: no line of something else'); continue; }   // (a leaf's stem cut by the outline is the thing, not a line behind it)
      if (process.env.MF_BRIDGE_INK !== "0" && Math.abs(ia[0] - ib[0]) + Math.abs(ia[1] - ib[1]) + Math.abs(ia[2] - ib[2]) > GATE) continue;   // (one line has one ink at both its ends: a black leg's end and a muddle of leaves and soil are no pair)
      if (!give.length || inked < 0.92 * hole || deepest < 1.5 * Math.max(ta, tb) || deep > 0.35 * deepest || b0 - a1 > 0.9 * deepest + 8) continue;
      for (let k = 0; k < give.length; k += 1) out[give[k]] = Math.min(out[give[k]], amt[k] * out[give[k]]); } }
  // 5 NO SPLINTERS: at a join of the same ink the cut can leave a hair of ink standing (a spike a pixel or two thin between his head and his
  // arm). Ink in the band that stays but is nowhere 3 x 3 pixels of staying ink, and lies against what went, goes with it; then the soft
  // pixels left with no staying ink beside them. Only in the band, only ink the thing's own ink ran into (never a line that is plainly another's).
  if (process.env.MF_ERASE_SPLINTER !== "0") for (let pass = 0; pass < 2; pass += 1) {
    const stay = new Uint8Array(n), block = new Uint8Array(n); for (let q = 0; q < n; q += 1) if (solid[q] && out[q] < 0.5) stay[q] = 1;
    for (let y = 1; y + 1 < wh; y += 1) for (let x = 1; x + 1 < ww; x += 1) { let all = true; for (let b = -1; b <= 1 && all; b += 1) for (let a = -1; a <= 1; a += 1) if (!stay[(y + b) * ww + x + a]) { all = false; break; }
      if (all) for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) block[(y + b) * ww + x + a] = 1; }
    const goes = (q: number) => drawn[q] === 1 && out[q] >= 0.5, drop: number[] = [];
    for (let q = 0; q < n; q += 1) { if (!stay[q] || block[q] || !band(q) || reach[q] === 2) continue; const x = q % ww, y = (q / ww) | 0; let by = false;
      for (let b = -2; b <= 2 && !by; b += 1) for (let a = -2; a <= 2; a += 1) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < ww && Y < wh && goes(Y * ww + X)) { by = true; break; } }
      if (by) drop.push(q); }
    for (const q of drop) out[q] = 1;
    for (let q = 0; q < n; q += 1) { if (!drawn[q] || solid[q] || out[q] >= 0.5 || !band(q)) continue; const x = q % ww, y = (q / ww) | 0; let ink = false, went = false;
      for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X; if (solid[k] && out[k] < 0.5) ink = true; else if (goes(k)) went = true; }
      if (!ink && went) out[q] = 1; }
    if (!drop.length) break; }
  // 5b NO SLIVERS (Dec 9, his punching bag taken off its base: on one picture a hair of the base's black ran along under the bag's edge - it
  // stuck out into the air when the bag was gone). A hair of staying ink of ANY colour that is nowhere 3 x 3 pixels, lies wholly in the band
  // along the edge and against what went, goes with it. A thin line that runs on beyond the band is another thing's line: never touched.
  if (process.env.MF_ERASE_SPLINTER !== "0") { const stay = new Uint8Array(n), block = new Uint8Array(n), seen = new Uint8Array(n); for (let q = 0; q < n; q += 1) if (solid[q] && out[q] < 0.5) stay[q] = 1;
    for (let y = 1; y + 1 < wh; y += 1) for (let x = 1; x + 1 < ww; x += 1) { let all = true; for (let b = -1; b <= 1 && all; b += 1) for (let a = -1; a <= 1; a += 1) if (!stay[(y + b) * ww + x + a]) { all = false; break; }
      if (all) for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) block[(y + b) * ww + x + a] = 1; }
    const goes = (q: number) => drawn[q] === 1 && out[q] >= 0.5;
    for (let s0 = 0; s0 < n; s0 += 1) { if (!stay[s0] || block[s0] || seen[s0]) continue; const comp = [s0]; seen[s0] = 1; let inBand = true, by = false;
      for (let h = 0; h < comp.length; h += 1) { const q = comp[h], x = q % ww, y = (q / ww) | 0; if (!band(q)) inBand = false;
        for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X;
          if (goes(k)) by = true; if (Math.abs(a) <= 1 && Math.abs(b) <= 1 && stay[k] && !block[k] && !seen[k]) { seen[k] = 1; comp.push(k); } } }
      if (inBand && by && comp.length >= 3 && comp.length <= 600) for (const q of comp) out[q] = 1; }
    for (let q = 0; q < n; q += 1) { if (!drawn[q] || solid[q] || out[q] >= 0.5 || !band(q)) continue; const x = q % ww, y = (q / ww) | 0; let ink = false, went = false;
      for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X; if (solid[k] && out[k] < 0.5) ink = true; else if (goes(k)) went = true; }
      if (!ink && went) out[q] = 1; } }
  // 6 NO ISLANDS: a crumb of drawing that stays but now hangs on to nothing - it lay against what went, it is small, and it is joined to no
  // drawing further out than a few pixels from the edge - is a crumb of the thing: it goes. A bit joined to anything beyond is never touched.
  { const left = (q: number) => drawn[q] === 1 && out[q] < 0.996, seenI = new Uint8Array(n);
    for (let q0 = 0; q0 < n; q0 += 1) { if (seenI[q0] || !left(q0)) continue; const comp = [q0]; seenI[q0] = 1; let free = true, touched = false;
      for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % ww, y = (q / ww) | 0; if (!(inn[q] || dout[q] <= ROUT + 2) || x < 2 || y < 2 || x >= ww - 2 || y >= wh - 2) free = false;
        for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X; if (drawn[k] && out[k] >= 0.5) touched = true; if (!seenI[k] && left(k)) { seenI[k] = 1; comp.push(k); } } }
      if (free && touched && comp.length < 80) for (const q of comp) out[q] = 1; } }
  // 6b NO CRUMBS OF ITS OWN INK (Dec 9, his hat rubbed off: on a few pictures a dot of the hat's yellow stood in the air, and a bit of its brim
  // stuck to the side of his head - the tracker's answer ran a few pixels short there). A small bit (under 60 pixels) IN THE THING'S OWN COLOUR
  // that lies right by the thing and runs on nowhere (in that colour) is the thing's: it goes with it. Another colour, a bigger bit, or ink that
  // runs on beyond the thing's surroundings is never touched.
  if (process.env.MF_ERASE_CRUMBS !== "0") { const rs: number[] = [], gs: number[] = [], bs: number[] = []; let own = 0; for (let q = 0; q < n; q += 1) if (inn[q] && din[q] >= RIN && solid[q]) own += 1;
    const stepC = Math.max(1, Math.floor(own / 1500)); let seenOwn = 0; for (let q = 0; q < n; q += 1) if (inn[q] && din[q] >= RIN && solid[q]) { if (seenOwn % stepC === 0) { rs.push(cr[q]); gs.push(cg[q]); bs.push(cb[q]); } seenOwn += 1; }
    if (rs.length >= 20) { const med = (v: number[]) => v.sort((x, y) => x - y)[v.length >> 1], mr = med(rs), mg = med(gs), mb = med(bs);
      const like = (q: number) => drawn[q] === 1 && out[q] < 0.996 && Math.abs(cr[q] - mr) + Math.abs(cg[q] - mg) + Math.abs(cb[q] - mb) < 160   /* (its colour, or its colour run into the ink it lay on) */, seenK = new Uint8Array(n);
      for (let q0 = 0; q0 < n; q0 += 1) { if (seenK[q0] || !like(q0)) continue; const comp = [q0]; seenK[q0] = 1; let free = true;
        for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % ww, y = (q / ww) | 0; if (x < 1 || y < 1 || x >= ww - 1 || y >= wh - 1) free = false;
          for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X; if (!seenK[k] && like(k)) { seenK[k] = 1; comp.push(k); } } }
        if (free && comp.length < 60) for (const q of comp) out[q] = 1; } } }
  // 7 NO WHISKERS: a pixel that only partly goes is the soft edge of a cut - it must lie right against solid ink that stays. One that
  // does not (a faint dot or hair left standing off the cut) goes whole.
  for (let q = 0; q < n; q += 1) { if (!drawn[q] || out[q] <= 0.004 || out[q] >= 0.996) continue; const x = q % ww, y = (q / ww) | 0; let hug = false;
    for (let b = -1; b <= 1 && !hug; b += 1) for (let a = -1; a <= 1; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= ww || Y >= wh) continue; const k = Y * ww + X; if (solid[k] && out[k] <= 0.2) { hug = true; break; } }
    if (!hug) out[q] = 1; }
  let cnt = 0; for (let q = 0; q < n; q += 1) if (out[q] > 0.004) cnt += 1;
  const idx = new Int32Array(cnt), s = new Float32Array(cnt); let k = 0; for (let q = 0; q < n; q += 1) if (out[q] > 0.004) { idx[k] = at(q); s[k] = out[q]; k += 1; }
  return { idx, s };
}
