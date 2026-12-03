// (Dec 2, Arthur: "black things don't work... adding limbs don't work. Those are some simple things.") THE LIMB FOLLOWER.
// A stick figure is ONE piece of black ink: by colour, its arm, hand, head and legs are all the same thing, so the colour ways could
// never tell the arm from the body. Here the ink is read as what it is - LINES: its middle line (the skeleton), with the ends (a hand,
// a foot, the head) and the joints (shoulders, hips). The part he painted or rubbed is "this stretch of line, counted from that end":
// on every frame the same end is found again by how it moved, and the same stretch is taken from it - never copied from its last guess,
// so it can't creep onto the body. The ink round that stretch is the part, in the shape it really has there. Not clear = not sure
// (grey, left alone); clearly not there = not there. Pure pixel math, free, no AI.
import { segment, type Half, type HalfMask, type Seg } from "./pieceTrack.ts";

export const isInk = (r: number, g: number, b: number) => r + g + b < 3 * 100 && Math.max(r, g, b) - Math.min(r, g, b) < 60;

type Comp = { x0: number; y0: number; w: number; h: number; area: number; m: Uint8Array; skel: number[]; at: Map<number, number>; cn: Uint8Array; cell: Int32Array; cellN: Int32Array };
type FrameInk = { w: number; h: number; lab: Int32Array; size: Int32Array; comps: Map<number, Comp | null> };

/** the frame's black ink, cut into joined pieces (8 neighbours); huge pieces (black ground) are not things */
function inkOf(f: Half): FrameInk {
  const { w, h, rgb } = f, N = w * h, ink = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) if (isInk(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2])) ink[q] = 1;
  const lab = new Int32Array(N).fill(-1), sizes: number[] = [], st: number[] = [];
  for (let s = 0; s < N; s += 1) if (ink[s] && lab[s] < 0) {
    const l = sizes.length; let n = 0; lab[s] = l; st.push(s);
    while (st.length) { const p = st.pop()!, x = p % w, y = (p / w) | 0; n += 1;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (ink[q] && lab[q] < 0) { lab[q] = l; st.push(q); } } }
    sizes.push(n);
  }
  return { w, h, lab, size: Int32Array.from(sizes), comps: new Map() };
}

/** Zhang-Suen thinning: the middle line of the ink */
function thin(img: Uint8Array, w: number, h: number): Uint8Array {
  const m = img.slice(), del: number[] = []; let changed = true;
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass += 1) {
      del.length = 0;
      for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) {
        const q = y * w + x; if (!m[q]) continue;
        const p2 = m[q - w], p3 = m[q - w + 1], p4 = m[q + 1], p5 = m[q + w + 1], p6 = m[q + w], p7 = m[q + w - 1], p8 = m[q - 1], p9 = m[q - w - 1];
        const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
        const A = (!p2 && p3 ? 1 : 0) + (!p3 && p4 ? 1 : 0) + (!p4 && p5 ? 1 : 0) + (!p5 && p6 ? 1 : 0) + (!p6 && p7 ? 1 : 0) + (!p7 && p8 ? 1 : 0) + (!p8 && p9 ? 1 : 0) + (!p9 && p2 ? 1 : 0);
        if (A !== 1) continue;
        if (pass === 0 ? (p2 && p4 && p6) || (p4 && p6 && p8) : (p2 && p4 && p8) || (p2 && p6 && p8)) continue;
        del.push(q);
      }
      for (const q of del) m[q] = 0; if (del.length) changed = true;
    }
  }
  return m;
}
const RING = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
/** crossing number: 1 = an end, 2 = on a line, 3+ = a joint */
function crossing(m: Uint8Array, w: number, h: number, x: number, y: number): number {
  let c = 0; for (let k = 0; k < 8; k += 1) { const [ax, ay] = RING[k], [bx, by] = RING[(k + 1) % 8]; const a = inside(m, w, h, x + ax, y + ay), b = inside(m, w, h, x + bx, y + by); if (!a && b) c += 1; }
  let n = 0; for (const [dx, dy] of RING) if (inside(m, w, h, x + dx, y + dy)) n += 1;
  return n === 0 ? 0 : n === 1 ? 1 : c;
}
const inside = (m: Uint8Array, w: number, h: number, x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && m[y * w + x] === 1;

/** a piece of ink read as lines: its middle line, ends and joints, and which middle-line point each ink pixel belongs to */
function compOf(fi: FrameInk, label: number): Comp | null {
  if (fi.comps.has(label)) return fi.comps.get(label)!;
  const { w, h, lab } = fi; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  if (fi.size[label] > 0.2 * w * h || fi.size[label] < 12) { fi.comps.set(label, null); return null; }
  for (let q = 0; q < lab.length; q += 1) if (lab[q] === label) { const x = q % w, y = (q / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 -= 1; y0 -= 1; const cw = x1 - x0 + 2, ch = y1 - y0 + 2, m = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { const X = x0 + x, Y = y0 + y; if (X >= 0 && Y >= 0 && X < w && Y < h && lab[Y * w + X] === label) m[y * cw + x] = 1; }
  let sk = thin(m, cw, ch);
  // (how thick the ink is round each point: a short spur off a joint, shorter than the ink is thick there, is a bump - not a limb)
  const dt = new Float32Array(cw * ch);
  for (let q = 0; q < dt.length; q += 1) dt[q] = m[q] ? 1e6 : 0;
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { const q = y * cw + x; if (!m[q]) continue; let v = dt[q]; if (x > 0) v = Math.min(v, dt[q - 1] + 1); if (y > 0) v = Math.min(v, dt[q - cw] + 1); if (x > 0 && y > 0) v = Math.min(v, dt[q - cw - 1] + 1.4); if (x < cw - 1 && y > 0) v = Math.min(v, dt[q - cw + 1] + 1.4); dt[q] = v; }
  for (let y = ch - 1; y >= 0; y -= 1) for (let x = cw - 1; x >= 0; x -= 1) { const q = y * cw + x; if (!m[q]) continue; let v = dt[q]; if (x < cw - 1) v = Math.min(v, dt[q + 1] + 1); if (y < ch - 1) v = Math.min(v, dt[q + cw] + 1); if (x < cw - 1 && y < ch - 1) v = Math.min(v, dt[q + cw + 1] + 1.4); if (x > 0 && y < ch - 1) v = Math.min(v, dt[q + cw - 1] + 1.4); dt[q] = v; }
  for (let round = 0; round < 3; round += 1) {
    let cut = false;
    for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) {
      const q = y * cw + x; if (!sk[q] || crossing(sk, cw, ch, x, y) !== 1) continue;
      // walk from this end to the first joint
      const path = [q], seen = new Set([q]); let cur = q, joint = -1;
      for (let step = 0; step < 400; step += 1) {
        const cx = cur % cw, cy = (cur / cw) | 0; let nxt = -1;
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]]) { const X = cx + dx, Y = cy + dy; if (!inside(sk, cw, ch, X, Y)) continue; const r = Y * cw + X; if (!seen.has(r)) { nxt = r; break; } }
        if (nxt < 0) break;
        if (crossing(sk, cw, ch, nxt % cw, (nxt / cw) | 0) >= 3) { joint = nxt; break; }
        seen.add(nxt); path.push(nxt); cur = nxt;
      }
      if (joint < 0) continue;
      if (path.length < Math.max(4, 1.1 * dt[joint])) { for (const p of path) sk[p] = 0; cut = true; }
    }
    if (!cut) break;
    sk = thin(sk, cw, ch);
  }
  const skel: number[] = [], at = new Map<number, number>();
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { const q = y * cw + x; if (sk[q]) { at.set((y0 + y) * w + x0 + x, skel.length); skel.push((y0 + y) * w + x0 + x); } }
  if (!skel.length) { fi.comps.set(label, null); return null; }
  const cn = new Uint8Array(skel.length); for (let k = 0; k < skel.length; k += 1) { const X = (skel[k] % w) - x0, Y = ((skel[k] / w) | 0) - y0; cn[k] = crossing(sk, cw, ch, X, Y); }
  // (each ink pixel belongs to the middle-line point nearest to it through the ink)
  const cell = new Int32Array(cw * ch).fill(-1), Q: number[] = [];
  for (let k = 0; k < skel.length; k += 1) { const X = (skel[k] % w) - x0, Y = ((skel[k] / w) | 0) - y0, q = Y * cw + X; cell[q] = k; Q.push(q); }
  for (let i = 0; i < Q.length; i += 1) { const p = Q[i], x = p % cw, y = (p / cw) | 0;
    for (const [dx, dy] of RING) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= cw || Y >= ch) continue; const q = Y * cw + X; if (m[q] && cell[q] < 0) { cell[q] = cell[p]; Q.push(q); } } }
  const cellN = new Int32Array(skel.length); for (let q = 0; q < cell.length; q += 1) if (cell[q] >= 0) cellN[cell[q]] += 1;
  const c: Comp = { x0, y0, w: cw, h: ch, area: fi.size[label], m, skel, at, cn, cell, cellN };
  fi.comps.set(label, c); return c;
}

/** distance along the middle line from one point (k) to every other point of it */
function along(c: Comp, W: number, from: number[]): Float32Array {
  const d = new Float32Array(c.skel.length).fill(Infinity), Q: number[] = [];
  for (const k of from) { d[k] = 0; Q.push(k); }
  // (a small Dijkstra: 1 straight, 1.4 across)
  for (let i = 0; i < Q.length; i += 1) {
    const k = Q[i], x = c.skel[k] % W, y = (c.skel[k] / W) | 0;
    for (const [dx, dy] of RING) { const j = c.at.get((y + dy) * W + x + dx); if (j === undefined) continue; const nd = d[k] + (dx && dy ? 1.4 : 1); if (nd < d[j] - 1e-6) { d[j] = nd; Q.push(j); } }
  }
  return d;
}

/** (Dec 2) A CROSSING inside a stretch: there the other line goes on straight through, as a band (A to B, hw thick each side) -
 *  the ink of the crossing in that band is the other line's and stays; outside it, it is this line's. */
type Band = { zone: Set<number>; near: Set<number>; ax: number; ay: number; bx: number; by: number; hw: number };
const bandsOf = new WeakMap<Set<number>, Band[]>();
const segDist = (px: number, py: number, b: Band) => { const vx = b.bx - b.ax, vy = b.by - b.ay, L = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1, ((px - b.ax) * vx + (py - b.ay) * vy) / L)); return Math.hypot(px - b.ax - t * vx, py - b.ay - t * vy); };

function crossings(c: Comp, W: number, p: Path, d0: number, d1: number, pts: Set<number>, endJoint = false): boolean {
  // (and the joint it ends at, when it is taken off there: the body line it grew out of goes straight on through it)
  // (where another line TOUCHES the stretch inside it - a joint on the way, or two lines merged so close there is no joint at all)
  const Js = p.J.filter((j) => (j > d0 + 3 && j < d1 - 3) || (endJoint && Math.abs(j - d1) <= 3));
  { const runK = new Set(p.ks.filter((k) => p.d[k] >= d0 - 1 && p.d[k] <= d1 + 1)), side = new Set<number>(runK);
    for (const k of runK) { const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; for (const [dx, dy] of RING) { const j = c.at.get((y + dy) * W + x + dx); if (j !== undefined && c.cn[j] === 2) side.add(j); } }
    for (const k of runK) { const v = p.d[k]; if (v < d0 + 6 || v > d1 - 6) continue; const x = c.skel[k] % W, y = (c.skel[k] / W) | 0;
      for (const [dx, dy] of RING) { const j = c.at.get((y + dy) * W + x + dx); if (j === undefined || side.has(j)) continue;
        // (a real line, not a little bump: it reaches 10 pixels away)
        const seen = new Set<number>([j, ...side]), q = [j]; let far = 0;
        for (let i = 0; i < q.length && far < 10 && q.length < 200; i += 1) { const qx = c.skel[q[i]] % W, qy = (c.skel[q[i]] / W) | 0; for (const [ex, ey] of RING) { const r = c.at.get((qy + ey) * W + qx + ex); if (r === undefined || seen.has(r)) continue; seen.add(r); q.push(r); far = Math.max(far, Math.hypot((c.skel[r] % W) - x, ((c.skel[r] / W) | 0) - y)); } }
        if (far >= 10 && !Js.some((u) => Math.abs(u - v) <= 4)) Js.push(v); } } }
  Js.sort((a, b) => a - b); if (!Js.length) return true; let sure = true;
  const groups: [number, number][] = []; for (const j of Js) { const g = groups[groups.length - 1]; if (g && j - g[1] < 30) g[1] = j; else groups.push([j, j]); }
  const onPath = new Set(p.ks.filter((k) => p.d[k] >= d0 - 1 && p.d[k] <= d1 + 1));
  const widths = [...pts].map((k) => c.cellN[k]).sort((a, b) => a - b), hw = 0.5 * (widths[widths.length >> 1] ?? 2) + 0.5;
  const list: Band[] = bandsOf.get(pts) ?? [];
  for (const [ja, jb] of groups) {
    const zone = new Set<number>(); for (const k of p.ks) { const v = p.d[k]; if (v >= ja - 6 && v <= jb + 6) zone.add(k); }
    for (const k of [...zone]) { const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; for (const [dx, dy] of RING) { const j = c.at.get((y + dy) * W + x + dx); if (j !== undefined && c.cn[j] >= 3) zone.add(j); } }
    const zp = [...zone].map((k) => [c.skel[k] % W, (c.skel[k] / W) | 0]);
    const cand: [number, number][] = [], nearK = new Set<number>();
    for (let k = 0; k < c.skel.length; k += 1) { if (zone.has(k) || onPath.has(k) || pts.has(k) || c.cn[k] !== 2) continue; const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; let near = false; for (const [zx, zy] of zp) if ((zx - x) ** 2 + (zy - y) ** 2 <= 144) { near = true; break; } if (near) { cand.push([x, y]); nearK.add(k); } }
    // (a real CROSSING: the other line is on BOTH sides of this one there - a bump or a line it only touches is not)
    const zs = [...zone].map((k) => p.d[k]).filter((v) => Number.isFinite(v)), zlo = Math.min(...zs), zhi = Math.max(...zs);
    const at = (v: number) => { let b = p.ks[0], bd = Infinity; for (const k of p.ks) { const dd = Math.abs(p.d[k] - v); if (dd < bd) { bd = dd; b = k; } } return [c.skel[b] % W, (c.skel[b] / W) | 0]; };
    const [px0, py0] = at(zlo - 8), [px1, py1] = at(zhi + 8); let left = 0, right = 0;
    for (const [x, y] of cand) { const cr = (px1 - px0) * (y - py0) - (py1 - py0) * (x - px0); if (cr > 0) left += 1; else if (cr < 0) right += 1; }
    const real = hw <= 6 && left >= 2 && right >= 2 && !(endJoint && ja >= d1 - 4);
    if (cand.length < 2) { if (real) sure = false; continue; }
    let ax = 0, ay = 0, bx = 0, by = 0, bd = -1; for (let i = 0; i < cand.length; i += 1) for (let j = i + 1; j < cand.length; j += 1) { const dd = (cand[i][0] - cand[j][0]) ** 2 + (cand[i][1] - cand[j][1]) ** 2; if (dd > bd) { bd = dd; [ax, ay] = cand[i]; [bx, by] = cand[j]; } }
    // (only where ONE straight line goes through - at a shoulder where three lines meet there is no band, and nothing changes)
    const b0: Band = { zone, near: nearK, ax, ay, bx, by, hw }; let inB = 0; for (const [x, y] of cand) if (segDist(x, y, b0) <= hw + 3) inB += 1;
    if (inB < 0.85 * cand.length) { if (real) sure = false; continue; }
    for (const k of zone) pts.delete(k);
    list.push(b0);
  }
  if (list.length) bandsOf.set(pts, list);
  return sure;
}

/** the ink of these middle-line points, as a half-size mask (a crossing inside it: only the ink outside the other line's band) */
function maskOf(c: Comp, W: number, pts: Set<number>): HalfMask | null {
  const bands = bandsOf.get(pts) ?? [];
  // (the crossing, and the other line's ink right round it: outside that line's straight band it is this line's)
  const inPart = (q: number, k: number, x: number, y: number) => { if (pts.has(k)) return true; for (const b of bands) if (b.zone.has(k)) return segDist(x, y, b) > b.hw + 0.75; return false; };
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, n = 0;
  for (let q = 0; q < c.cell.length; q += 1) { const k = c.cell[q]; if (k < 0) continue; const x = c.x0 + (q % c.w), y = c.y0 + ((q / c.w) | 0); if (!inPart(q, k, x, y)) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; n += 1; }
  if (n < 6) return null;
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, m = new Uint8Array(mw * mh);
  // (the other lines' ink right round it: what its change must never touch - a real arm it crosses, the body it joins)
  const E = 8, kx0 = x0 - E, ky0 = y0 - E, kw = mw + 2 * E, kh = mh + 2 * E, km = new Uint8Array(kw * kh);
  for (let q = 0; q < c.cell.length; q += 1) { const k = c.cell[q]; if (k < 0) continue; const x = c.x0 + (q % c.w), y = c.y0 + ((q / c.w) | 0);
    if (inPart(q, k, x, y)) m[(y - y0) * mw + x - x0] = 1; else { const X = x - kx0, Y = y - ky0; if (X >= 0 && Y >= 0 && X < kw && Y < kh) km[Y * kw + X] = 1; } }
  void W; return { x0, y0, w: mw, h: mh, m, count: n, keep: { x0: kx0, y0: ky0, w: kw, h: kh, m: km }, ...(bands.length ? { lines: bands.map((b) => [b.ax + 0.5, b.ay + 0.5, b.bx + 0.5, b.by + 0.5, b.hw]) } : {}) };
}


/** ONE LIMB-PART: a stretch of middle line counted from an end (a hand, a foot, the head) */
type Stretch = { d0: number; d1: number; toJoint: boolean; lj: number };
type Path = { ks: number[]; d: Float32Array; J: number[] };
export type LimbPart = { pts: [number, number][]; carry: [number, number][]; tip: [number, number]; s: Stretch | null };
export type LimbModel = { parts: LimbPart[]; size: number; area: number };

/** the part of a piece of ink these points pick (his stroke, his mark, a mask): its middle-line points mostly covered */
function coveredPoints(c: Comp, W: number, covers: (x: number, y: number) => boolean): Set<number> {
  const inS = new Int32Array(c.skel.length);
  for (let q = 0; q < c.cell.length; q += 1) { const k = c.cell[q]; if (k < 0) continue; if (covers(c.x0 + (q % c.w), c.y0 + ((q / c.w) | 0))) inS[k] += 1; }
  // (a thin brush run ALONG a line covers its middle, not all its width: a point his stroke passes over counts too)
  const out = new Set<number>(); for (let k = 0; k < c.skel.length; k += 1) { if (c.cellN[k] && inS[k] >= 0.5 * c.cellN[k]) { out.add(k); continue; }
    const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; let on = false; for (let dy = -3; dy <= 3 && !on; dy += 1) for (let dx = -3; dx <= 3; dx += 1) if (dx * dx + dy * dy <= 10 && covers(x + dx, y + dy)) { on = true; break; } if (on) out.add(k); }
  return out;
}


/** (a stretch that stops part-way along a line - a hand, a foot - is cut where the line is NARROWEST near there: at the wrist, never
 *  across the middle of the hand, so no sliver of it is left) */
function neckCut(c: Comp, d: Float32Array, want: number, lo: number, hi: number): number {
  let best = want, bw = Infinity;
  for (let k = 0; k < c.skel.length; k += 1) { const v = d[k]; if (v < lo || v > hi || c.cn[k] !== 2) continue; const w = c.cellN[k]; if (w < bw - 0.5 || (Math.abs(w - bw) <= 0.5 && Math.abs(v - want) < Math.abs(best - want))) { bw = w; best = v; } }
  return best;
}

/** (Dec 2) THE LINE FROM AN END, as the eye follows it: pixel by pixel along the middle line, and where lines cross or meet, on along
 *  the one that goes on STRAIGHTEST - an extra arm drawn across the real one is followed through the crossing, not round the corner.
 *  d = distance along it (Infinity off it); J = where it passes joints / crossings. */
function pathFrom(c: Comp, W: number, e: number, guide?: [number, number][]): Path {
  const d = new Float32Array(c.skel.length).fill(Infinity), ks = [e], J: number[] = [], used = new Set<number>([e]); d[e] = 0;
  let cur = e, inJ = c.cn[e] >= 3, enterJ = -1;
  for (let step = 0; step < 4000; step += 1) {
    const x = c.skel[cur] % W, y = (c.skel[cur] / W) | 0, nb: number[] = [];
    for (const [dx, dy] of RING) { const j = c.at.get((y + dy) * W + x + dx); if (j !== undefined && !used.has(j)) nb.push(j); }
    if (!nb.length) break;
    let next = nb[0];
    // (how far a way leads - a little bump ends within a few pixels)
    const reachOf = (j: number) => { const seen = new Set<number>([j, cur]), q = [j]; let far = 0;
      for (let i = 0; i < q.length && far < 10 && q.length < 200; i += 1) { const qx = c.skel[q[i]] % W, qy = (c.skel[q[i]] / W) | 0; for (const [dx, dy] of RING) { const r = c.at.get((qy + dy) * W + qx + dx); if (r === undefined || seen.has(r) || used.has(r)) continue; seen.add(r); q.push(r); far = Math.max(far, Math.hypot((c.skel[r] % W) - x, ((c.skel[r] / W) | 0) - y)); } }
      return far; };
    // (where a way LEADS, 8 to 16 pixels on: its direction - the first pixel of a way at a crossing says nothing)
    const aim = (j: number): [number, number] | null => { const seen = new Set<number>([j, cur, ...nb.filter((o) => o !== j)]), q = [j]; let sx = 0, sy = 0, n = 0;
      for (let i = 0; i < q.length && q.length < 300; i += 1) { const qx = c.skel[q[i]] % W, qy = (c.skel[q[i]] / W) | 0, dd = Math.hypot(qx - x, qy - y); if (dd >= 8 && dd <= 16) { sx += qx - x; sy += qy - y; n += 1; } if (dd > 16) continue;
        for (const [dx, dy] of RING) { const r = c.at.get((qy + dy) * W + qx + dx); if (r === undefined || seen.has(r) || used.has(r)) continue; seen.add(r); q.push(r); } }
      return n ? [sx / n, sy / n] : null; };
    // (the way it was going BEFORE it came into the crossing - inside a crossing the middle line bends to the middle of both)
    if (nb.length > 1) { const hi = enterJ >= 0 && d[cur] - d[ks[enterJ]] < 34 ? enterJ : ks.length - 1, lo = Math.max(0, hi - 16), vx = (c.skel[ks[hi]] % W) - (c.skel[ks[lo]] % W), vy = ((c.skel[ks[hi]] / W) | 0) - ((c.skel[ks[lo]] / W) | 0), vl = Math.hypot(vx, vy) || 1; let best = -Infinity;
      const joint = c.cn[cur] >= 3 || nb.some((j) => c.cn[j] >= 3), long = joint ? nb.filter((j) => reachOf(j) >= 10) : nb, from = long.length ? long : nb;
      // (and where it is KNOWN to go - his stroke on his frame, where the limb was laid on another: that way, first)
      const off = (ax: number, ay: number) => { if (!guide?.length) return 0; let b = Infinity; for (const [gx, gy] of guide) { const dd = (gx - x - ax) ** 2 + (gy - y - ay) ** 2; if (dd < b) b = dd; } return Math.sqrt(b); };
      const aims = from.map((j) => (joint ? aim(j) : null)), offs = aims.map((a) => (a ? off(a[0], a[1]) : Infinity)), useG = Math.min(...offs) <= 6;
      from.forEach((j, i) => { const a = aims[i], ux = a ? a[0] : (c.skel[j] % W) - x, uy = a ? a[1] : ((c.skel[j] / W) | 0) - y, sc = (ux * vx + uy * vy) / (vl * (Math.hypot(ux, uy) || 1)) - (useG && a ? Math.min(offs[i], 30) / 6 : 0); if (sc > best) { best = sc; next = j; } });
      // (at a joint or crossing the other ways are closed behind it; on a plain zig-zag line they stay open)
      if (c.cn[cur] >= 3 || nb.some((j) => c.cn[j] >= 3)) for (const j of nb) used.add(j); }
    used.add(next);
    const nx = c.skel[next] % W, ny = (c.skel[next] / W) | 0;
    d[next] = d[cur] + (nx !== x && ny !== y ? 1.4 : 1);
    // (a joint counts only where a real line leaves it - 10 pixels or more; a little bump at a wrist is no joint)
    // (the walk may pass a joint pixel diagonally without stepping on it: next to one counts)
    let atJ = c.cn[next] >= 3; if (!atJ) for (const [dx, dy] of RING) { const j = c.at.get((ny + dy) * W + nx + dx); if (j !== undefined && c.cn[j] >= 3) { atJ = true; break; } }
    if (atJ && !inJ) { let real = false; const nbn: number[] = [];
      for (const [dx, dy] of RING) { const j = c.at.get((ny + dy) * W + nx + dx); if (j !== undefined && j !== cur && !ks.includes(j)) nbn.push(j); }
      for (const j of [...nb, ...nbn]) { if (j === next) continue; const seen = new Set<number>([j, cur, next]), q = [j]; let far = 0;
        for (let i = 0; i < q.length && far < 10 && q.length < 200; i += 1) { const qx = c.skel[q[i]] % W, qy = (c.skel[q[i]] / W) | 0; for (const [dx, dy] of RING) { const r = c.at.get((qy + dy) * W + qx + dx); if (r === undefined || seen.has(r) || ks.includes(r)) continue; seen.add(r); q.push(r); far = Math.max(far, Math.hypot((c.skel[r] % W) - x, ((c.skel[r] / W) | 0) - y)); } }
        if (far >= 10) { real = true; break; } }
      if (real) J.push(d[next]); }
    if (atJ && !inJ && enterJ < 0) enterJ = ks.length - 1; if (enterJ >= 0 && d[next] - d[ks[enterJ]] >= 34) enterJ = atJ ? ks.length - 1 : -1;
    inJ = atJ;
    ks.push(next); cur = next;
  }
  return { ks, d, J };
}

/** the middle-line points beside a walked stretch (a zig-zag line has pixels the walk stepped past): theirs is the same ink */
function besides(c: Comp, W: number, ks: Iterable<number>, avoid?: Set<number>): Set<number> {
  const out = new Set<number>(ks);
  for (const k of [...out]) { const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; for (const [dx, dy] of RING) { const j = c.at.get((y + dy) * W + x + dx); if (j !== undefined && c.cn[j] === 2 && !avoid?.has(j)) out.add(j); } }
  return out;
}

/** (a stretch that stops part-way along a line - a hand, a foot - is cut where the line is NARROWEST near there) - along a path */
function neckOn(c: Comp, p: Path, want: number, lo: number, hi: number): number {
  let best = want, bw = Infinity;
  for (const k of p.ks) { const v = p.d[k]; if (v < lo || v > hi || c.cn[k] !== 2) continue; const w = c.cellN[k]; if (w < bw - 0.5 || (Math.abs(w - bw) <= 0.5 && Math.abs(v - want) < Math.abs(best - want))) { bw = w; best = v; } }
  return best;
}
/** cut what is covered into limb-parts: each one a run along the line from an end (through crossings), the end its own */
function partsOf(c: Comp, W: number, cov: Set<number>): LimbPart[] {
  const ends: number[] = []; for (let k = 0; k < c.skel.length; k += 1) if (c.cn[k] === 1) ends.push(k);
  const xy = (k: number): [number, number] => [c.skel[k] % W, (c.skel[k] / W) | 0];
  type Cand = { e: number; p: Path; run: number[]; d0: number; d1: number };
  const cands: Cand[] = [];
  const guide = [...cov].map(xy);
  for (const e of ends) {
    const p = pathFrom(c, W, e, guide); let d0 = -1, d1 = -1, gapAt = -1; const run: number[] = [];
    // (a crossing on the way is no gap in his stroke: the line goes on through it)
    for (const k of p.ks) { const v = p.d[k]; if (!cov.has(k)) continue; if (d0 < 0) d0 = v; else if (v - gapAt > Math.max(10, 0.2 * (gapAt - d0)) && !p.J.some((j) => j >= gapAt - 12 && j <= v + 12)) break; run.push(k); d1 = v; gapAt = v; }
    // (his stroke along the SAME stretch of line (up to its next joint) further on: a gap where his brush wandered off a bent arm is
    // his too - the stretch runs on to the last of it)
    if (d0 >= 0) { const nextJ = p.J.find((j) => j > d1 + 2) ?? Infinity; let more = 0, far = d1; for (const k of p.ks) { const v = p.d[k]; if (v > d1 && v <= nextJ + 3 && cov.has(k)) { more += 1; far = Math.max(far, v); } }
      if (more >= 4) { for (const k of p.ks) { const v = p.d[k]; if (v > d1 && v <= far && cov.has(k)) run.push(k); } d1 = far; } }
    if (process.env.LIMB_DEBUG && run.length) console.log("path from", xy(e), "len", p.ks.length, "to", p.d[p.ks[p.ks.length - 1]].toFixed(0), "J", p.J.map((j) => j.toFixed(0)).join(","), "run", run.length, d0.toFixed(0), d1.toFixed(0));
    if (run.length >= 6) cands.push({ e, p, run, d0, d1 });
  }
  cands.sort((a, b) => b.run.length - a.run.length);
  const claimed = new Set<number>(), all = cov.size, out: LimbPart[] = [];
  for (const cd of cands) {
    let fresh = 0; for (const k of cd.run) if (!claimed.has(k)) fresh += 1;
    if (fresh < 0.5 * cd.run.length || cd.run.length < Math.max(6, 0.15 * all)) continue;
    for (const k of cd.run) claimed.add(k);
    let { d0, d1 } = cd; const p = cd.p, span = Math.max(1, d1 - d0);
    // (a brush never covers a line exactly: what he painted is ONE stretch; nearly to the end = to its very end (the whole hand);
    // nearly to a joint = up to that joint. An arm is coloured as a whole arm.)
    if (d0 <= Math.max(8, 0.3 * span)) d0 = 0;
    const stop = p.J.find((j) => j >= d1 - 3);
    const toJoint = stop !== undefined && stop - d1 <= Math.max(6, 0.34 * stop);
    if (toJoint) d1 = stop!; else d1 = neckOn(c, p, d1, d1 - 0.25 * span, Math.min((stop ?? Infinity) - 3, d1 + 0.4 * span));
    if (d0 > 0) d0 = neckOn(c, p, d0, d0 - 0.4 * span, d0 + 0.25 * span);
    // (it is FOUND by its whole limb, from its end to the first real joint past it - a hand alone is too small to know it by)
    const lj = stop ?? d1, run: number[] = [], carry: number[] = [];
    for (const k of p.ks) { const v = p.d[k]; if (v >= d0 - 0.5 && v <= d1 + 0.5) run.push(k); if (v <= lj + 0.5) carry.push(k); }
    out.push({ pts: [...besides(c, W, run)].map(xy), carry: [...besides(c, W, carry)].map(xy), tip: xy(cd.e), s: { d0, d1, toJoint, lj } });
  }
  // (his stroke spilling a little past a joint is no second part: when a part runs from its very end, a part that starts part-way
  // along another line is that spill)
  if (out.some((p) => p.s && p.s.d0 === 0)) for (let i = out.length - 1; i >= 0; i -= 1) if (out[i].s && out[i].s!.d0 > 0) out.splice(i, 1);
  // (a small spot of lines at no end of any of them - where a drawing is attached, at a shoulder: one solid patch, followed as it is)
  { let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (const k of cov) { const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (cov.size >= 6 && x1 - x0 <= 40 && y1 - y0 <= 40 && !out.some((p) => p.s && p.s.d0 <= 8)) { const pp = [...cov].map(xy); return [{ pts: pp, carry: pp, tip: pp[0], s: null }]; } }
  // (covered line with no end of its own - a ring, the middle of the body: the points themselves)
  if (!out.length && cov.size >= 6) { const pp = [...cov].map(xy); out.push({ pts: pp, carry: pp, tip: pp[0], s: null }); }
  return out;
}

/** HIS STROKE on his frame -> the limb-parts, when it lies on black LINES that are a part of a bigger drawing (a stick figure).
 *  null = not on ink, or he covered (nearly) the whole piece of ink (that is a black thing of its own: the other ways follow it). */
export function limbOnOwn(f: Half, inStroke: (x: number, y: number) => boolean, seg?: Seg): { model: LimbModel; mask: HalfMask } | null {
  const fi = inkOf(f), W = fi.w, hits = new Map<number, number>(); let strokeInk = 0, strokeAll = 0;
  for (let y = 0; y < fi.h; y += 1) for (let x = 0; x < W; x += 1) { if (!inStroke(x, y)) continue; strokeAll += 1; const l = fi.lab[y * W + x]; if (l < 0) continue; strokeInk += 1; hits.set(l, (hits.get(l) ?? 0) + 1); }
  if (strokeInk < 12) return null;
  let endOnly = false;
  // (what his stroke lies on, the background not counted (the sky, the ground, the page: huge, or running off the picture's edge):
  // mostly black line = a line he means. A grey rock or a coloured fish with a black outline is a thing of its own - not this way.)
  { const sg = seg ?? segment(f), N = W * fi.h, B = 14, edge = new Uint8Array(sg.n);
    for (let y = 0; y < fi.h; y += 1) for (let x = 0; x < W; x += 1) if (x < B || y < B || x >= W - B || y >= fi.h - B) edge[sg.lab[y * W + x]] = 1;
    let onThing = 0;
    for (let y = 0; y < fi.h; y += 1) for (let x = 0; x < W; x += 1) { if (!inStroke(x, y)) continue; const q = y * W + x; if (fi.lab[q] >= 0) continue; const l = sg.lab[q]; const big = (m: number) => sg.cnt[m] > 0.25 * N || (edge[m] === 1 && sg.cnt[m] > 40); if (big(l)) continue;
      // (a soft grey BLUR round a line - many little grey bits - is the line's own blur, not a thing: only a real coloured thing, or a
      // solid flat grey one (a rock), counts against "he means the line")
      { const r0 = f.rgb[q * 3], g0 = f.rgb[q * 3 + 1], b0 = f.rgb[q * 3 + 2]; if (Math.max(r0, g0, b0) - Math.min(r0, g0, b0) < 60 && sg.cnt[l] < 150) continue; }
      // (a speck of the sky's own noise is the sky; a faint drawn mark - a grey ghost arm on white - is not: it differs from the background round it)
      if (sg.cnt[l] < 30) { let br = 0, bg2 = 0, bb = 0, bn = 0; for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= fi.h) continue; const r2 = Y * W + X; if (!big(sg.lab[r2])) continue; br += f.rgb[r2 * 3]; bg2 += f.rgb[r2 * 3 + 1]; bb += f.rgb[r2 * 3 + 2]; bn += 1; }
        if (!bn || Math.abs(f.rgb[q * 3] - br / bn) + Math.abs(f.rgb[q * 3 + 1] - bg2 / bn) + Math.abs(f.rgb[q * 3 + 2] - bb / bn) < 45) continue; }
      let rim = false; for (let dy = -2; dy <= 2 && !rim; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < fi.h && fi.lab[Y * W + X] >= 0) { rim = true; break; } } if (rim) continue; const r = f.rgb[q * 3], g = f.rgb[q * 3 + 1], b = f.rgb[q * 3 + 2]; if (r + g + b >= 3 * 235) continue; onThing += 1; }
    if (process.env.LIMB_DEBUG) console.log("limbOnOwn on", { strokeInk, onThing });
    // (mostly line - or a good piece of line that is clearly a limb's END (a hand, a foot) in a speckled, noisy picture: checked below)
    if (strokeInk < 0.3 * (strokeInk + onThing) || (strokeInk < 0.6 * (strokeInk + onThing) && strokeInk < 120)) return null;
    endOnly = strokeInk < 0.6 * (strokeInk + onThing); }
  let label = -1, hn = 0; for (const [l, n] of hits) if (n > hn) { hn = n; label = l; }
  const c = compOf(fi, label); if (!c) return null;
  // (his stroke mostly on something that is not ink - a coloured thing: not a line)
  if (process.env.LIMB_DEBUG) console.log("limbOnOwn", { strokeAll, strokeInk, hn, area: c.area, skel: c.skel.length });
  // (how much of his stroke lies on the empty background does not matter - only what it lies on that is drawn: tested above)
  const cov = coveredPoints(c, W, inStroke);
  if (cov.size >= 0.75 * c.skel.length) return null;
  const parts = partsOf(c, W, cov); if (!parts.length) return null;
  if (endOnly && !parts.every((p) => p.s && p.s.d0 === 0)) return null;
  const pts = new Set<number>(); for (const p of parts) for (const [x, y] of p.pts) { const k = c.at.get(y * W + x); if (k !== undefined) pts.add(k); }
  const mask = fillPart(c, W, parts, pts); if (!mask) return null;
  return { model: { parts, size: pts.size, area: c.area }, mask };
}

/** the ink of the chosen points (and the short bumps hanging off them: a hand's little spur is the hand) */
function fillPart(c: Comp, W: number, parts: LimbPart[], pts: Set<number>): HalfMask | null { withCrossings(c, W, parts, pts); return maskOf(c, W, pts); }
/** the crossings inside each part's stretch, on a frame where the parts' points are known exactly */
function withCrossings(c: Comp, W: number, parts: LimbPart[], pts: Set<number>): void {
  for (const p of parts) { if (!p.s) continue; const e = c.at.get(p.tip[1] * W + p.tip[0]); if (e === undefined) continue; crossings(c, W, pathFrom(c, W, e, p.pts), p.s.d0, p.s.d1, pts, p.s.toJoint); }
}

type Pt = [number, number];
const centre = (p: Pt[]): Pt => { let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / Math.max(1, p.length), y / Math.max(1, p.length)]; };

/** rigid move (turn + shift) that best lays a onto b (pairs) */
function rigid(a: Pt[], b: Pt[]): { th: number; tx: number; ty: number; ca: Pt } {
  const ca = centre(a), cb = centre(b); let sxx = 0, sxy = 0;
  for (let i = 0; i < a.length; i += 1) { const ax = a[i][0] - ca[0], ay = a[i][1] - ca[1], bx = b[i][0] - cb[0], by = b[i][1] - cb[1]; sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; }
  return { th: Math.atan2(sxy, sxx), tx: cb[0] - ca[0], ty: cb[1] - ca[1], ca };
}
const apply = (p: Pt[], t: { th: number; tx: number; ty: number; ca: Pt }): Pt[] => { const c = Math.cos(t.th), s = Math.sin(t.th); return p.map(([x, y]) => { const X = x - t.ca[0], Y = y - t.ca[1]; return [t.ca[0] + c * X - s * Y + t.tx, t.ca[1] + s * X + c * Y + t.ty]; }); };

/** the piece of ink on a frame where these points lie (the most of them), read as lines */
function compUnder(fi: FrameInk, pts: Pt[], R: number): Comp | null {
  const votes = new Map<number, number>(), W = fi.w;
  for (const [px, py] of pts) { let best = -1, bd = Infinity; const x0 = Math.round(px), y0 = Math.round(py);
    for (let dy = -R; dy <= R; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const X = x0 + dx, Y = y0 + dy; if (X < 0 || Y < 0 || X >= W || Y >= fi.h) continue; const l = fi.lab[Y * W + X]; if (l < 0) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = l; } }
    if (best >= 0) votes.set(best, (votes.get(best) ?? 0) + 1); }
  let label = -1, n = 0; for (const [l, v] of votes) if (v > n && fi.size[l] <= 0.2 * W * fi.h) { n = v; label = l; }
  return label >= 0 && n >= 0.3 * pts.length ? compOf(fi, label) : null;
}

/** nearest middle-line point (index) to p, within R */
function nearest(c: Comp, W: number, p: Pt, R: number): number {
  let best = -1, bd = R * R; const x0 = Math.round(p[0]), y0 = Math.round(p[1]);
  // (small search window first: the middle line is thin)
  for (let k = 0; k < c.skel.length; k += 1) { const dx = (c.skel[k] % W) - x0, dy = ((c.skel[k] / W) | 0) - y0, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
  return best;
}

type Found = { pts: Set<number>; carry: Pt[]; c: Comp; tip: Pt } | null | undefined;   // undefined = not sure, null = not there
/** laid onto the frame's middle line (ICP: turned and shifted, a few times closer) -> how well it lies there */
function layOn(c: Comp, W: number, guess: Pt[], tipGuess: Pt, tol: number): { cur: Pt[]; tip: Pt; fit: number } {
  let cur = guess, tip = tipGuess;
  for (const R of [40, 28, 18, 12, 8, 8]) {
    const a: Pt[] = [], b: Pt[] = [];
    for (const p of cur) { const k = nearest(c, W, p, R); if (k < 0) continue; a.push(p); b.push([c.skel[k] % W, (c.skel[k] / W) | 0]); }
    if (a.length < 0.4 * cur.length) break;
    let t = rigid(a, b); if (Math.abs(t.th) > 0.3) t = { ...t, th: Math.sign(t.th) * 0.3 };
    cur = apply(cur, t); tip = apply([tip], t)[0];
  }
  let on = 0; for (const p of cur) if (nearest(c, W, p, tol) >= 0) on += 1;
  return { cur, tip, fit: on / Math.max(1, cur.length) };
}
/** ONE PART on a frame: its limb laid where it was going (and, for a fast swing, turned about its joint), its end found, its
 *  stretch counted from there. Two different places that fit as well = not sure (never a guess). */
function partOn(fi: FrameInk, part: LimbPart, guess: Pt[], tipGuess: Pt, L: number): Found {
  const W = fi.w, tol = 4 + 0.04 * L;
  const c = compUnder(fi, guess, 10 + Math.round(0.1 * L)); if (!c) return undefined;
  // (the joint end of the limb: the laid point farthest from its end)
  let jx = guess[0][0], jy = guess[0][1], jd = -1; for (const [x, y] of guess) { const d = Math.hypot(x - tipGuess[0], y - tipGuess[1]); if (d > jd) { jd = d; jx = x; jy = y; } }
  const turn = (p: Pt[], a: number): Pt[] => apply(p, { th: a, tx: 0, ty: 0, ca: [jx, jy] });
  const tries: { cur: Pt[]; tip: Pt; fit: number; a: number }[] = [];
  for (const a of part.s ? [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9] : [0]) { const r = layOn(c, W, a ? turn(guess, a) : guess, a ? turn([tipGuess], a)[0] : tipGuess, tol); tries.push({ ...r, a }); if (!a && r.fit >= 0.85) break; }
  tries.sort((x, y) => (y.fit - 0.05 * Math.abs(y.a)) - (x.fit - 0.05 * Math.abs(x.a)));
  const best = tries[0];
  if (process.env.LIMB_DEBUG) console.log("  partOn", tries.map((t) => `${t.a}:${t.fit.toFixed(2)}`).join(" "), "L", L);
  if (best.fit < 0.35) return null;
  if (best.fit < 0.7) return undefined;
  // (another place - its end somewhere else - that fits as well: the other arm, maybe. Not sure.)
  if (tries.some((t) => t !== best && t.fit >= best.fit - 0.05 && t.fit >= 0.8 && Math.hypot(t.tip[0] - best.tip[0], t.tip[1] - best.tip[1]) > 12 + 0.2 * L)) return undefined;
  const cur = best.cur; let tip = best.tip;
  const pts = new Set<number>(); let carry: Pt[] = [];
  if (part.s) {
    // (its end: the line's end nearest where the end was laid)
    let e = -1, ed = Infinity; for (let k = 0; k < c.skel.length; k += 1) if (c.cn[k] === 1) { const d = Math.hypot((c.skel[k] % W) - tip[0], ((c.skel[k] / W) | 0) - tip[1]); if (d < ed) { ed = d; e = k; } }
    if (e < 0 || ed > 10 + 0.25 * L) return undefined;
    const p = pathFrom(c, W, e, cur.map(([x, y]) => [Math.round(x), Math.round(y)] as [number, number])), s = part.s;
    // (the joint it stopped at on his frame: the joint along the line nearest to where that was - the line's own length can change)
    const near = (v: number) => { let b: number | undefined, bd = Infinity; for (const j of p.J) { const dd = Math.abs(j - v); if (dd < bd) { bd = dd; b = j; } } return b !== undefined && bd <= Math.max(8, 0.35 * v) ? b : undefined; };
    const lj = near(s.lj), f = lj !== undefined && s.lj > 0 ? Math.max(0.6, Math.min(1.5, lj / s.lj)) : 1;
    if (s.toJoint && lj === undefined) return undefined;
    const span = Math.max(1, (s.d1 - s.d0) * f);
    let d0 = s.d0 * f, d1 = s.toJoint ? lj! : s.d1 * f; const reach = lj ?? s.lj * f;
    if (!s.toJoint) d1 = neckOn(c, p, d1, d1 - 0.25 * span, Math.min((lj ?? Infinity) - 3, d1 + 0.4 * span));
    if (d0 > 0) d0 = neckOn(c, p, d0, d0 - 0.4 * span, d0 + 0.25 * span);
    for (const k of p.ks) { const v = p.d[k]; if (v >= d0 - 0.5 && v <= d1 + 0.5) pts.add(k); if (v <= reach + 0.5) carry.push([c.skel[k] % W, (c.skel[k] / W) | 0]); }
    for (const k of besides(c, W, [...pts])) pts.add(k);
    // (a crossing where the other line's way through can't be told: not sure - left alone, never a real line cut by a guess)
    if (!crossings(c, W, p, d0, d1, pts, s.toJoint)) return undefined;
    tip = [c.skel[e] % W, (c.skel[e] / W) | 0];
  } else {
    for (const p of cur) { const k = nearest(c, W, p, tol); if (k >= 0) pts.add(k); }
    carry = [...pts].map((k) => [c.skel[k] % W, (c.skel[k] / W) | 0] as Pt);
  }
  if (pts.size < 4) return undefined;
  // (what was taken must lie where the limb was laid - a stretch that ran up the body instead is not it)
  let ok = 0; for (const k of pts) { const x = c.skel[k] % W, y = (c.skel[k] / W) | 0; let bd = Infinity; for (const p of cur) { const dd = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (dd < bd) bd = dd; } if (bd <= (tol + 3) ** 2) ok += 1; }
  if (process.env.LIMB_DEBUG) console.log("  stretch", pts.size, "on laid", (ok / pts.size).toFixed(2));
  if (ok < 0.7 * pts.size) return undefined;
  return { pts, carry, c, tip };
}

export type LimbTrack = { masks: Map<number, HalfMask>; lost: Set<number>; unsure: Set<number> };

/** FOLLOW the limb-parts from frame `at` (where they are known: `start`) both ways over first..last. One frame = all its parts:
 *  all found -> the mask; all clearly not there -> not there; anything else -> not sure. */
export async function limbFollow(load: (i: number) => Promise<Half>, at: number, model: LimbModel, first: number, last: number, onFrame?: (i: number, m: HalfMask | null) => void): Promise<LimbTrack> {
  const masks = new Map<number, HalfMask>(), lost = new Set<number>(), unsure = new Set<number>();
  const cache = new Map<number, FrameInk>();
  const ink = async (i: number) => { let fi = cache.get(i); if (!fi) { fi = inkOf(await load(i)); cache.set(i, fi); if (cache.size > 12) cache.delete(cache.keys().next().value as number); } return fi; };
  const startFi = await ink(at);
  { const pts = new Set<number>(); let c: Comp | null = null;
    for (const p of model.parts) { const cc = compUnder(startFi, p.pts, 3); if (!cc) continue; c = cc; for (const [x, y] of p.pts) { const k = cc.at.get(y * startFi.w + x); if (k !== undefined) pts.add(k); } }
    if (c) withCrossings(c, startFi.w, model.parts, pts);
    const m = c ? maskOf(c, startFi.w, pts) : null; if (m) masks.set(at, m); onFrame?.(at, m); }
  await Promise.all([1, -1].map(async (dir) => {
    const state = model.parts.map((p) => ({ pts: p.carry.map(([x, y]) => [x, y] as Pt), tip: [p.tip[0], p.tip[1]] as Pt, v: [0, 0] as Pt, miss: 0 }));
    for (let i = at + dir; i >= first && i <= last; i += dir) {
      const fi = await ink(i);
      const got: Found[] = [];
      for (let p = 0; p < model.parts.length; p += 1) {
        const s = state[p], k = Math.min(1, 0.6 + 0.2 * s.miss), guess = s.pts.map(([x, y]) => [x + s.v[0] * k, y + s.v[1] * k] as Pt), tg: Pt = [s.tip[0] + s.v[0] * k, s.tip[1] + s.v[1] * k];
        if (process.env.LIMB_DEBUG) console.log("frame", i, "part", p);
        got.push(partOn(fi, model.parts[p], guess, tg, model.parts[p].carry.length));
      }
      let m: HalfMask | null = null;
      if (got.every((g) => g)) {
        const byComp = new Map<Comp, Set<number>>(); for (const g of got) { const s2 = byComp.get(g!.c) ?? new Set<number>(); for (const k of g!.pts) s2.add(k); byComp.set(g!.c, s2); const b = bandsOf.get(g!.pts); if (b) bandsOf.set(s2, [...(bandsOf.get(s2) ?? []), ...b]); }
        let all: HalfMask | null = null; for (const [c, s2] of byComp) { const mm = maskOf(c, fi.w, s2); if (mm) all = all ? unite2(all, mm) : mm; }
        m = all;
        if (m) { masks.set(i, m); lost.delete(i); unsure.delete(i); } else unsure.add(i);
      } else if (got.every((g) => g === null)) { lost.add(i); } else unsure.add(i);
      onFrame?.(i, m);
      for (let p = 0; p < model.parts.length; p += 1) {
        const g = got[p], s = state[p];
        if (g) { const now = g.carry;
          const c0 = centre(s.pts), c1 = centre(now); s.v = [(c1[0] - c0[0]) / (s.miss + 1), (c1[1] - c0[1]) / (s.miss + 1)];
          s.pts = now; s.tip = g.tip; s.miss = 0; }
        else { s.miss += 1; s.v = [s.v[0] * 0.5, s.v[1] * 0.5]; }
      }
      if (state.every((s) => s.miss > 24)) { for (let j = i + dir; j >= first && j <= last; j += dir) { unsure.add(j); onFrame?.(j, null); } break; }
    }
  }));
  return { masks, lost, unsure };
}

/** the limb-parts on a frame from a mask there (his mark, a decided answer): its middle-line points mostly inside */
export async function limbFromMask(f: Half, mask: HalfMask): Promise<LimbModel | null> {
  const fi = inkOf(f), W = fi.w;
  const inM = (x: number, y: number) => { const X = x - mask.x0, Y = y - mask.y0; return X >= 0 && Y >= 0 && X < mask.w && Y < mask.h && mask.m[Y * mask.w + X] === 1; };
  const hits = new Map<number, number>(); for (let y = 0; y < mask.h; y += 1) for (let x = 0; x < mask.w; x += 1) if (mask.m[y * mask.w + x]) { const l = fi.lab[(mask.y0 + y) * W + mask.x0 + x]; if (l >= 0) hits.set(l, (hits.get(l) ?? 0) + 1); }
  let label = -1, hn = 0; for (const [l, n] of hits) if (n > hn) { hn = n; label = l; }
  if (label < 0) return null; const c = compOf(fi, label); if (!c) return null;
  const cov = coveredPoints(c, W, inM); const parts = partsOf(c, W, cov); if (!parts.length) return null;
  let size = 0; for (const p of parts) size += p.pts.length;
  return { parts, size, area: c.area };
}

/** his mark on a frame where the thing is a limb-part: the ink of the lines his mark covers there (paint: "this too") */
export function limbUnder(f: Half, covers: (x: number, y: number) => boolean): HalfMask | null {
  const fi = inkOf(f), W = fi.w, hits = new Map<number, number>();
  for (let y = 0; y < fi.h; y += 1) for (let x = 0; x < W; x += 1) { if (!covers(x, y)) continue; const l = fi.lab[y * W + x]; if (l >= 0) hits.set(l, (hits.get(l) ?? 0) + 1); }
  let label = -1, hn = 0; for (const [l, n] of hits) if (n > hn) { hn = n; label = l; }
  if (label < 0) return null; const c = compOf(fi, label); if (!c) return null;
  // (read like his first stroke: the stretches of line it covers, a crossing inside them left to the other line)
  const cov = coveredPoints(c, W, covers), parts = partsOf(c, W, cov);
  if (!parts.length) return maskOf(c, W, cov);
  const pts = new Set<number>(); for (const p of parts) for (const [x, y] of p.pts) { const k = c.at.get(y * W + x); if (k !== undefined) pts.add(k); }
  return fillPart(c, W, parts, pts);
}

function unite2(a: HalfMask, b: HalfMask): HalfMask {
  const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), x1 = Math.max(a.x0 + a.w, b.x0 + b.w), y1 = Math.max(a.y0 + a.h, b.y0 + b.h), w = x1 - x0, h = y1 - y0, m = new Uint8Array(w * h); let n = 0;
  for (const c of [a, b]) for (let y = 0; y < c.h; y += 1) for (let x = 0; x < c.w; x += 1) if (c.m[y * c.w + x]) { const q = (c.y0 + y - y0) * w + c.x0 + x - x0; if (!m[q]) { m[q] = 1; n += 1; } }
  return { x0, y0, w, h, m, count: n, ...(a.keep ?? b.keep ? { keep: a.keep ?? b.keep } : {}), ...(a.lines || b.lines ? { lines: [...(a.lines ?? []), ...(b.lines ?? [])] } : {}) };
}

/** HIS BOX on a frame (moved by dx, dy from his own frame): the limb-parts laid there and fitted onto that frame's lines */
export function limbPlace(f: Half, model: LimbModel, dx: number, dy: number): HalfMask | null {
  const fi = inkOf(f); let all: HalfMask | null = null;
  for (const p of model.parts) {
    const g = partOn(fi, p, p.carry.map(([x, y]) => [x + dx, y + dy] as Pt), [p.tip[0] + dx, p.tip[1] + dy], p.carry.length);
    if (!g) return null; const m = maskOf(g.c, fi.w, g.pts); if (!m) return null; all = all ? unite2(all, m) : m;
  }
  return all;
}
