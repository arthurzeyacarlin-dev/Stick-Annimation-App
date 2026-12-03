// (Dec 2, Arthur's plan "the brain", docs/MULTIFRAME_BRAIN_PLAN_DEC2.md) FIND IT ON EVERY FRAME AT ONCE.
// Every follower before this went frame to frame from his frame and lost the thing at the first fast move, blur or turn - on his
// nunchucks clip the arm he rubbed is on almost all 241 frames, they found 17. Here:
//  1. every frame is read BY ITSELF, once, into a MAP OF ITS LINES (where lines meet, where they end, the lines between, the head
//     they hang from, the body's spine) and every bit of ink knows which line it belongs to;
//  2. his stroke becomes an ADDRESS: "this branch of this body, from this far to this far from the head" (or the head, or the spine);
//  3. on every frame every way along the lines that fits the address is a candidate, plus "not there", and ONE answer per frame is
//     picked for the whole animation at once (his branch and its twin together, so the two arms can never trade places);
//  4. his corrections are PINS on their frames, and the whole animation is linked again with them - a mistake he fixed never comes back;
//  5. the thing's pixels on a frame are the ink of its stretch of line (and its own blur), never another line crossing it.
// Pure pixel math, free, no AI.
import type { Half, HalfMask } from "./pieceTrack.ts";
import { keep } from "./keep.ts";

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];

// ------------------------------------------------------------------------------------------------------------------------------
// 1. ONE FRAME -> ITS MAP
type Node = { x: number; y: number; pix: Int32Array; adj: number[]; root: number };
type Edge = { a: number; b: number; pix: Int32Array; cum: Float32Array; len: number };
type Root = { x: number; y: number; R: number; node: number; spine: Map<number, number> /* edge -> dist from head at its head-side end */; spineEnd: number; spineDir: Map<number, boolean>; ex?: number; ey?: number };
export type FrameMap = {
  w: number; h: number; nodes: Node[]; edges: Edge[]; roots: Root[];
  /** every bit of ink: where (q), which line it belongs to (own: edge >= 0, node = -1-id), how far along that line (pos), how far from it (d), how much ink (v) */
  ink: { q: Int32Array; own: Int32Array; pos: Uint16Array; d: Uint8Array; v: Uint8Array };
  lw: number;
};

let scratchN = 0, sGx: Int32Array, sOwn: Int32Array, sPos: Int32Array, sNear: Int32Array, sNode: Int32Array, sU8: Uint8Array, sU8b: Uint8Array;
function scratch(N: number) { if (N === scratchN) return; scratchN = N; sGx = new Int32Array(N); sOwn = new Int32Array(N); sPos = new Int32Array(N); sNear = new Int32Array(N); sNode = new Int32Array(N); sU8 = new Uint8Array(N); sU8b = new Uint8Array(N); }

function chamfer(m: Uint8Array, W: number, H: number): Uint16Array {
  const d = new Uint16Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (!m[q]) continue; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) { d[q] = 3; continue; } d[q] = Math.min(60000, d[q - 1] + 3, d[q - W] + 3, d[q - W - 1] + 4, d[q - W + 1] + 4); }
  for (let y = H - 2; y >= 1; y -= 1) for (let x = W - 2; x >= 1; x -= 1) { const q = y * W + x; if (!m[q]) continue; d[q] = Math.min(d[q], d[q + 1] + 3, d[q + W] + 3, d[q + W + 1] + 4, d[q + W - 1] + 4); }
  return d;
}
function thin(img: Uint8Array, W: number, H: number): Uint8Array {
  if (process.env.GT_OLDTHIN) return thinOld(img, W, H);
  // (only EDGE pixels can be thinned away - one with ink all round has 8 neighbours and always stays: so only the edge is looked at,
  // and a pixel joins the edge when a neighbour goes. Same answer as looking at every pixel, many times faster on a big solid head)
  const m = Uint8Array.from(img);
  for (let x = 0; x < W; x += 1) { m[x] = 0; m[(H - 1) * W + x] = 0; } for (let y = 0; y < H; y += 1) { m[y * W] = 0; m[y * W + W - 1] = 0; }
  const inB = new Uint8Array(W * H), edge: number[] = [];
  for (let q = W; q < W * (H - 1); q += 1) { if (!m[q]) continue; if (!m[q - W] || !m[q + W] || !m[q - 1] || !m[q + 1] || !m[q - W - 1] || !m[q - W + 1] || !m[q + W - 1] || !m[q + W + 1]) { inB[q] = 1; edge.push(q); } }
  let changed = true; const del: number[] = [];
  while (changed) { changed = false; for (let pass = 0; pass < 2; pass += 1) { del.length = 0;
    for (let e = 0; e < edge.length; e += 1) { const q = edge[e]; if (!m[q]) continue;
      const p2 = m[q - W], p3 = m[q - W + 1], p4 = m[q + 1], p5 = m[q + W + 1], p6 = m[q + W], p7 = m[q + W - 1], p8 = m[q - 1], p9 = m[q - W - 1], B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
      const A = (p2 === 0 && p3 === 1 ? 1 : 0) + (p3 === 0 && p4 === 1 ? 1 : 0) + (p4 === 0 && p5 === 1 ? 1 : 0) + (p5 === 0 && p6 === 1 ? 1 : 0) + (p6 === 0 && p7 === 1 ? 1 : 0) + (p7 === 0 && p8 === 1 ? 1 : 0) + (p8 === 0 && p9 === 1 ? 1 : 0) + (p9 === 0 && p2 === 1 ? 1 : 0); if (A !== 1) continue;
      if (pass === 0 ? (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) : (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0)) del.push(q); }
    for (const q of del) m[q] = 0; if (del.length) changed = true;
    for (const q of del) for (const r of [q - W - 1, q - W, q - W + 1, q - 1, q + 1, q + W - 1, q + W, q + W + 1]) if (m[r] && !inB[r]) { inB[r] = 1; edge.push(r); } } }
  return m;
}
function thinOld(img: Uint8Array, W: number, H: number): Uint8Array {
  const m = Uint8Array.from(img); let x0 = W, y0 = H, x1 = 0, y1 = 0;
  for (let q = 0; q < W * H; q += 1) if (m[q]) { const x = q % W, y = (q / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  x0 = Math.max(1, x0); y0 = Math.max(1, y0); x1 = Math.min(W - 2, x1); y1 = Math.min(H - 2, y1);
  for (let x = 0; x < W; x += 1) { m[x] = 0; m[(H - 1) * W + x] = 0; } for (let y = 0; y < H; y += 1) { m[y * W] = 0; m[y * W + W - 1] = 0; }
  let changed = true; const del: number[] = [];
  while (changed) { changed = false; for (let pass = 0; pass < 2; pass += 1) { del.length = 0;
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const q = y * W + x; if (!m[q]) continue;
      const p2 = m[q - W], p3 = m[q - W + 1], p4 = m[q + 1], p5 = m[q + W + 1], p6 = m[q + W], p7 = m[q + W - 1], p8 = m[q - 1], p9 = m[q - W - 1], B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
      const A = (p2 === 0 && p3 === 1 ? 1 : 0) + (p3 === 0 && p4 === 1 ? 1 : 0) + (p4 === 0 && p5 === 1 ? 1 : 0) + (p5 === 0 && p6 === 1 ? 1 : 0) + (p6 === 0 && p7 === 1 ? 1 : 0) + (p7 === 0 && p8 === 1 ? 1 : 0) + (p8 === 0 && p9 === 1 ? 1 : 0) + (p9 === 0 && p2 === 1 ? 1 : 0); if (A !== 1) continue;
      if (pass === 0 ? (p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0) : (p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0)) del.push(q); }
    for (const q of del) m[q] = 0; if (del.length) changed = true; } }
  return m;
}

/** ink of a pixel: how dark and colourless it is (0..255); `drawing` (not the background's colours) when known */
function inkV(r: number, g: number, b: number): number {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx - mn > 70) return 0;
  const lum = (r + g + b) / 3; return lum >= 238 ? 0 : Math.round(Math.min(255, ((238 - lum) / 238) * 255 * 1.08));
}

/** a frame's map: worked out only on the part of the frame that has drawing on it (fast), then placed back on the whole frame */
export function mapOf(f: Half, drawing?: Uint8Array | null): FrameMap {
  const { w: W, h: H, rgb } = f; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (drawing && !drawing[q]) continue; if (rgb[q * 3] + rgb[q * 3 + 1] + rgb[q * 3 + 2] >= 678 || inkV(rgb[q * 3], rgb[q * 3 + 1], rgb[q * 3 + 2]) < 18) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { w: W, h: H, nodes: [], edges: [], roots: [], ink: { q: new Int32Array(0), own: new Int32Array(0), pos: new Uint16Array(0), d: new Uint8Array(0), v: new Uint8Array(0) }, lw: 3 };
  const M = 6; x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(W - 1, x1 + M); y1 = Math.min(H - 1, y1 + M);
  const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w * h > 0.8 * W * H) return mapOfWhole(f, drawing);
  const sub = new Uint8Array(w * h * 3), dsub = drawing ? new Uint8Array(w * h) : null;
  for (let y = 0; y < h; y += 1) { sub.set(rgb.subarray(((y0 + y) * W + x0) * 3, ((y0 + y) * W + x0 + w) * 3), y * w * 3); if (dsub) dsub.set(drawing!.subarray((y0 + y) * W + x0, (y0 + y) * W + x0 + w), y * w); }
  const m = mapOfWhole({ w, h, rgb: sub }, dsub), back = (q: number) => (y0 + ((q / w) | 0)) * W + x0 + (q % w);
  for (const nd of m.nodes) { nd.x += x0; nd.y += y0; for (let k = 0; k < nd.pix.length; k += 1) nd.pix[k] = back(nd.pix[k]); }
  for (const e of m.edges) for (let k = 0; k < e.pix.length; k += 1) e.pix[k] = back(e.pix[k]);
  for (const rt of m.roots) { rt.x += x0; rt.y += y0; }
  for (let k = 0; k < m.ink.q.length; k += 1) m.ink.q[k] = back(m.ink.q[k]);
  m.w = W; m.h = H; return m;
}
function mapOfWhole(f: Half, drawing?: Uint8Array | null): FrameMap {
  const { w: W, h: H, rgb } = f, N = W * H; scratch(N);
  const v = new Uint8Array(N), solid = new Uint8Array(N); let lwS = 0, lwN = 0;
  for (let q = 0; q < N; q += 1) { if (drawing && !drawing[q]) continue; const r = rgb[q * 3], g = rgb[q * 3 + 1], b = rgb[q * 3 + 2]; if (r + g + b >= 678) continue; const k = inkV(r, g, b); if (k < 18) continue; v[q] = k; if (r + g + b < 3 * 160 && Math.max(r, g, b) - Math.min(r, g, b) < 60) solid[q] = 1; }
  const dt = chamfer(solid, W, H);
  // (THE HEADS: of every piece of solid ink, its thickest place - the head of a stick figure; only pieces thick enough to hang lines from)
  const comp = new Int32Array(N).fill(-1), best: { q: number; d: number; n: number }[] = [];
  for (let q0 = 0; q0 < N; q0 += 1) { if (!solid[q0] || comp[q0] >= 0) continue; const id = best.length, st = [q0]; comp[q0] = id; let bq = q0, bd = 0, n = 0;
    while (st.length) { const q = st.pop()!; n += 1; if (dt[q] > bd) { bd = dt[q]; bq = q; } const x = q % W, y = (q / W) | 0; for (const [dx, dy] of N8) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = Y * W + X; if (solid[r] && comp[r] < 0) { comp[r] = id; st.push(r); } } }
    best.push({ q: bq, d: bd, n }); }
  const maxR = best.reduce((m, b) => Math.max(m, b.d / 3), 0);
  const roots: Root[] = []; for (const b of best) { const R = b.d / 3; if (R >= Math.max(5, 0.45 * maxR) && b.n >= 12 * R) roots.push({ x: b.q % W, y: (b.q / W) | 0, R, node: -1, spine: new Map(), spineEnd: 0, spineDir: new Map() }); }
  roots.sort((a, b) => b.R - a.R); if (roots.length > 6) roots.length = 6;
  // (the line width: the ink's middle line, twice its distance to the edge)
  const sk = thin(solid, W, H);
  for (let q = 0; q < N; q += 1) if (sk[q] && dt[q] > 0 && dt[q] < 3 * 0.5 * maxR) { lwS += dt[q] / 3; lwN += 1; }
  const lw = lwN ? (2 * lwS) / lwN : 3;
  // (meeting places, ends, and each head: the NODES)
  const node = sNode; node.fill(-1); const special = sU8; special.fill(0);
  const nb = (q: number) => { let c = 0; const x = q % W, y = (q / W) | 0; for (const [dx, dy] of N8) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && sk[Y * W + X]) c += 1; } return c; };
  const cn = (q: number) => { let c = 0; const x = q % W, y = (q / W) | 0; let prev = sk[(y + N8[7][1]) * W + x + N8[7][0]]; for (const [dx, dy] of N8) { const vv = sk[(y + dy) * W + x + dx]; if (vv && !prev) c += 1; prev = vv; } return c; };
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const q = y * W + x; if (!sk[q]) continue; const k = nb(q); if (k <= 1 || cn(q) >= 3) special[q] = 1; }
  const nodes: Node[] = [];
  // (the head's own middle line is thinned away; the lines leaving it start at its edge: the head node is every middle-line pixel
  // within its radius and a little more)
  roots.forEach((rt, ri) => { const pix: number[] = [], RR = rt.R + 1.5 * lw, HR = RR ** 2;
    for (let y = Math.max(1, Math.floor(rt.y - RR)); y <= Math.min(H - 2, rt.y + RR); y += 1) for (let x = Math.max(1, Math.floor(rt.x - RR)); x <= Math.min(W - 2, rt.x + RR); x += 1) { const q = y * W + x; if (sk[q] && node[q] < 0 && (x - rt.x) ** 2 + (y - rt.y) ** 2 <= HR) { node[q] = nodes.length; pix.push(q); } }
    if (!pix.length) { const q = rt.y * W + rt.x; pix.push(q); node[q] = nodes.length; sk[q] = 1; }
    // (and every meeting place touching the head is the head)
    const st = pix.slice(); while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; for (const [dx, dy] of N8) { const r = (y + dy) * W + x + dx; if (special[r] && node[r] < 0) { node[r] = nodes.length; pix.push(r); st.push(r); } } }
    rt.node = nodes.length; nodes.push({ x: rt.x, y: rt.y, pix: Int32Array.from(pix), adj: [], root: ri }); });
  for (let q0 = 0; q0 < N; q0 += 1) { if (!special[q0] || node[q0] >= 0) continue; const id = nodes.length, st = [q0], pix: number[] = []; node[q0] = id;
    while (st.length) { const q = st.pop()!; pix.push(q); const x = q % W, y = (q / W) | 0; for (const [dx, dy] of N8) { const r = (y + dy) * W + x + dx; if (special[r] && node[r] < 0) { node[r] = id; st.push(r); } } }
    let cx = 0, cy = 0; for (const q of pix) { cx += q % W; cy += (q / W) | 0; } nodes.push({ x: cx / pix.length, y: cy / pix.length, pix: Int32Array.from(pix), adj: [], root: -1 }); }
  // (THE LINES between the nodes)
  const used = sU8b; used.fill(0); const raw: { a: number; b: number; pix: number[] }[] = [];
  for (let a = 0; a < nodes.length; a += 1) for (const q0 of nodes[a].pix) { const x0 = q0 % W, y0 = (q0 / W) | 0;
    for (const [dx, dy] of N8) { const X0 = x0 + dx, Y0 = y0 + dy; if (X0 < 1 || Y0 < 1 || X0 >= W - 1 || Y0 >= H - 1) continue; const r0 = Y0 * W + X0; if (!sk[r0] || node[r0] >= 0 || used[r0]) continue;
      const pix: number[] = []; let cur = r0, prev = q0, end = -1;
      for (let guard = 0; guard < 20000; guard += 1) { used[cur] = 1; pix.push(cur); const x = cur % W, y = (cur / W) | 0; let nx = -1, nxD = 9, hit = -1; const cs: number[] = [];
        const px = prev % W, py = (prev / W) | 0;
        for (const [ex, ey] of N8) { const X = x + ex, Y = y + ey; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = Y * W + X; if (!sk[r] || r === prev) continue;
          if (node[r] >= 0) { if (!(node[r] === a && pix.length <= Math.max(2, 2.5 * lw))) hit = node[r]; continue; } if (used[r]) continue;
          if (Math.abs(X - px) <= 1 && Math.abs(Y - py) <= 1) continue; cs.push(r); const dd = Math.abs(ex) + Math.abs(ey); if (dd < nxD) { nxD = dd; nx = r; } }
        if (hit >= 0) { end = hit; break; }
        // (two ways on that do not touch each other: the line splits HERE - a meeting place the thinning hid)
        if (cs.length >= 2 && pix.length >= 2) { let split = false; for (let i = 0; i < cs.length && !split; i += 1) for (let j = i + 1; j < cs.length; j += 1) { const a1 = cs[i], b1 = cs[j]; if (Math.abs((a1 % W) - (b1 % W)) > 1 || Math.abs(((a1 / W) | 0) - ((b1 / W) | 0)) > 1) { split = true; break; } }
          if (split) { pix.pop(); used[cur] = 0; node[cur] = nodes.length; nodes.push({ x, y, pix: Int32Array.from([cur]), adj: [], root: -1 }); end = nodes.length - 1; break; } }
        if (nx < 0) { const any = cs.length ? cs[0] : -1; if (any < 0) break; nx = any; } prev = cur; cur = nx; }
      if (end < 0) { if (pix.length < 2) continue; const lq = pix.pop()!; node[lq] = nodes.length; nodes.push({ x: lq % W, y: (lq / W) | 0, pix: Int32Array.from([lq]), adj: [], root: -1 }); end = nodes.length - 1; }
      raw.push({ a, b: end, pix }); } }
  // (nodes touching each other with no line between: one place)
  const uf = nodes.map((_, i) => i), find = (i: number): number => { while (uf[i] !== i) { uf[i] = uf[uf[i]]; i = uf[i]; } return i; };
  const join = (a: number, b: number) => { a = find(a); b = find(b); if (a === b) return; if (nodes[b].root >= 0 && nodes[a].root < 0) [a, b] = [b, a]; uf[b] = a; };
  for (let a = 0; a < nodes.length; a += 1) for (const q of nodes[a].pix) { const x = q % W, y = (q / W) | 0; for (const [dx, dy] of N8) { const r = (y + dy) * W + x + dx; if (node[r] >= 0 && node[r] !== a && !(nodes[a].root >= 0 && nodes[node[r]].root >= 0)) join(a, node[r]); } }
  // (a very short line between two meeting places: the same meeting place - two lines crossing make two close forks when thinned)
  const deg0 = new Int32Array(nodes.length); for (const e of raw) { deg0[e.a] += 1; deg0[e.b] += 1; }
  const mergeLen = Math.max(3, 1.1 * lw);
  for (const e of raw) if (e.a !== e.b && e.pix.length <= mergeLen && deg0[e.a] >= 2 && deg0[e.b] >= 2 && deg0[e.a] + deg0[e.b] >= 5 && !(nodes[e.a].root >= 0 && nodes[e.b].root >= 0)) { join(e.a, e.b); (e as { merged?: boolean }).merged = true; }
  // (a short twig off a line - the thinning's whiskers, the fork inside a hand blob - is not a line of its own)
  const spurLen = Math.max(4, 0.3 * maxR, 1.5 * lw);
  const deg1 = new Int32Array(nodes.length); for (const e of raw) { if ((e as { merged?: boolean }).merged) continue; const a = find(e.a), b = find(e.b); if (a === b) continue; deg1[a] += 1; deg1[b] += 1; }
  for (const e of raw) { if ((e as { merged?: boolean }).merged) continue; const a = find(e.a), b = find(e.b); if (a === b) continue;
    const tipA = deg1[a] === 1 && nodes[a].root < 0, tipB = deg1[b] === 1 && nodes[b].root < 0;
    if ((tipA !== tipB) && e.pix.length <= spurLen && (tipA ? deg1[b] : deg1[a]) >= 3) { (e as { spur?: boolean }).spur = true; const keepN = tipA ? b : a, tip = tipA ? a : b; join(keepN, tip); deg1[keepN] -= 1; } }
  // (the merged nodes, renumbered)
  const newId = new Int32Array(nodes.length).fill(-1), nodes2: Node[] = [];
  for (let i = 0; i < nodes.length; i += 1) { const r = find(i); if (newId[r] < 0) { newId[r] = nodes2.length; nodes2.push({ x: 0, y: 0, pix: new Int32Array(0), adj: [], root: nodes[r].root }); } }
  { const acc: number[][] = nodes2.map(() => []); for (let i = 0; i < nodes.length; i += 1) for (const q of nodes[i].pix) acc[newId[find(i)]].push(q);
    for (const e of raw) if ((e as { merged?: boolean }).merged || (e as { spur?: boolean }).spur) { const t = newId[find(e.a)]; for (const q of e.pix) acc[t].push(q); }
    nodes2.forEach((nd, k) => { nd.pix = Int32Array.from(acc[k]); if (nd.root >= 0) { nd.x = roots[nd.root].x; nd.y = roots[nd.root].y; } else { let cx = 0, cy = 0; for (const q of acc[k]) { cx += q % W; cy += (q / W) | 0; } nd.x = cx / Math.max(1, acc[k].length); nd.y = cy / Math.max(1, acc[k].length); } }); }
  roots.forEach((rt) => { rt.node = newId[find(rt.node)]; });
  const edges: Edge[] = [];
  for (const e of raw) { if ((e as { merged?: boolean }).merged || (e as { spur?: boolean }).spur) continue; const a = newId[find(e.a)], b = newId[find(e.b)]; if (a === b && e.pix.length < 3 * lw) { for (const q of e.pix) { /* a tiny loop at a node: the node's own */ } continue; }
    const pix = Int32Array.from(e.pix), cum = new Float32Array(pix.length); let s = 0;
    for (let k = 0; k < pix.length; k += 1) { if (k) { const dx = (pix[k] % W) - (pix[k - 1] % W), dy = ((pix[k] / W) | 0) - ((pix[k - 1] / W) | 0); s += Math.hypot(dx, dy); } else { const nd = nodes2[a]; s = Math.hypot((pix[0] % W) - nd.x, ((pix[0] / W) | 0) - nd.y); } cum[k] = s; }
    const nb2 = nodes2[b], tail = Math.hypot((pix[pix.length - 1] % W) - nb2.x, ((pix[pix.length - 1] / W) | 0) - nb2.y);
    const id = edges.length; edges.push({ a, b, pix, cum, len: s + (nb2.root >= 0 ? 0 : tail) }); nodes2[a].adj.push(id); if (b !== a) nodes2[b].adj.push(id); }
  // (a line that STARTS right at the edge of a head, or a small gap away from a meeting place, hangs from it: the thinning or a
  // fast stroke left a gap between them. A straight bridge joins them.)
  { const gap = Math.max(2.5 * lw, 0.25 * maxR);
    const line = (x0: number, y0: number, x1: number, y1: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0))), out: number[] = []; for (let k = 1; k < n; k += 1) out.push(Math.round(y0 + ((y1 - y0) * k) / n) * W + Math.round(x0 + ((x1 - x0) * k) / n)); return out; };
    const ends = nodes2.map((nd, i) => i).filter((i) => nodes2[i].root < 0 && nodes2[i].adj.length === 1);
    for (const i of ends) { const nd = nodes2[i]; let best = -1, bd = Infinity;
      for (let j = 0; j < nodes2.length; j += 1) { if (j === i) continue; const o = nodes2[j], e0 = edges[nd.adj[0]]; if (e0.a === j || e0.b === j) continue;
        let d: number; if (o.root >= 0) { const rt = roots[o.root]; d = Math.hypot(nd.x - rt.x, nd.y - rt.y) - rt.R; if (d > 3 * lw) continue; d = Math.max(0, d); }
        else { if (o.adj.length < 2) continue; d = Math.hypot(nd.x - o.x, nd.y - o.y); if (d > gap) continue; }
        if (d < bd) { bd = d; best = j; } }
      if (best < 0) continue; const o = nodes2[best], ox = o.root >= 0 ? roots[o.root].x : o.x, oy = o.root >= 0 ? roots[o.root].y : o.y;
      const pix = Int32Array.from(line(nd.x, nd.y, ox, oy).filter((q) => o.root < 0 || Math.hypot((q % W) - ox, ((q / W) | 0) - oy) > roots[o.root].R)), cum = new Float32Array(pix.length);
      if (!pix.length) continue; let s2 = 0; for (let k = 0; k < pix.length; k += 1) { s2 = k ? s2 + Math.hypot((pix[k] % W) - (pix[k - 1] % W), ((pix[k] / W) | 0) - ((pix[k - 1] / W) | 0)) : Math.hypot((pix[0] % W) - nd.x, ((pix[0] / W) | 0) - nd.y); cum[k] = s2; }
      const id = edges.length; edges.push({ a: i, b: best, pix, cum, len: s2 + (o.root >= 0 ? 0 : Math.hypot((pix[pix.length - 1] % W) - o.x, ((pix[pix.length - 1] / W) | 0) - o.y)) }); nd.adj.push(id); o.adj.push(id); } }
  // (THE SPINE of each body: from the head, the shortest ways to its two farthest ends that lie well apart run together down the body
  // line - where they part (the hips) the spine ends. A branch is a line leaving the spine: an arm, a leg.)
  for (const rt of roots) spineOf(nodes2, edges, rt, W);
  // (every bit of ink: the line it belongs to = the nearest middle-line pixel)
  const own = sOwn, pos = sPos; own.fill(0);
  edges.forEach((e, id) => { for (let k = 0; k < e.pix.length; k += 1) { own[e.pix[k]] = id + 1; pos[e.pix[k]] = k; } });
  nodes2.forEach((nd, id) => { for (const q of nd.pix) { own[q] = -1 - id; pos[q] = 0; } });
  const near = sNear; near.fill(-1); for (let q = 0; q < N; q += 1) if (own[q] !== 0) near[q] = q;
  const d2 = (x: number, y: number, s: number) => { if (s < 0) return 1e12; const dx = x - (s % W), dy = y - ((s / W) | 0); return dx * dx + dy * dy; };
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (near[q] === q) continue; let b = near[q], bd = d2(x, y, b);
    if (x > 0) { const s = near[q - 1], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } }
    if (y > 0) { let s = near[q - W], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } if (x > 0) { s = near[q - W - 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } if (x < W - 1) { s = near[q - W + 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } }
    near[q] = b; }
  for (let y = H - 1; y >= 0; y -= 1) for (let x = W - 1; x >= 0; x -= 1) { const q = y * W + x; if (near[q] === q) continue; let b = near[q], bd = d2(x, y, b);
    if (x < W - 1) { const s = near[q + 1], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } }
    if (y < H - 1) { let s = near[q + W], d = d2(x, y, s); if (d < bd) { bd = d; b = s; } if (x < W - 1) { s = near[q + W + 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } if (x > 0) { s = near[q + W - 1]; d = d2(x, y, s); if (d < bd) { bd = d; b = s; } } }
    near[q] = b; }
  let nInk = 0; for (let q = 0; q < N; q += 1) if (v[q] && near[q] >= 0) nInk += 1;
  const ink = { q: new Int32Array(nInk), own: new Int32Array(nInk), pos: new Uint16Array(nInk), d: new Uint8Array(nInk), v: new Uint8Array(nInk) }; let k = 0;
  for (let q = 0; q < N; q += 1) { if (!v[q] || near[q] < 0) continue; const s = near[q], o = own[s]; ink.q[k] = q; ink.own[k] = o > 0 ? o - 1 : o; ink.pos[k] = Math.min(65535, pos[s]); ink.d[k] = Math.min(255, Math.round(Math.sqrt(d2(q % W, (q / W) | 0, s)))); ink.v[k] = solid[q] ? 255 : Math.min(254, v[q]); k += 1; }
  return { w: W, h: H, nodes: nodes2, edges, roots, ink, lw };
}

/** shortest ways from a head over the lines (Dijkstra) -> distance and the line it came by, for every node */
function shortest(nodes: Node[], edges: Edge[], from: number): { dist: Float64Array; via: Int32Array } {
  const dist = new Float64Array(nodes.length).fill(Infinity), via = new Int32Array(nodes.length).fill(-1), done = new Uint8Array(nodes.length); dist[from] = 0;
  for (;;) { let u = -1; for (let i = 0; i < nodes.length; i += 1) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i; if (u < 0) break; done[u] = 1;
    for (const e of nodes[u].adj) { const E = edges[e], o = E.a === u ? E.b : E.a, d = dist[u] + E.len; if (d < dist[o]) { dist[o] = d; via[o] = e; } } }
  return { dist, via };
}
function spineOf(nodes: Node[], edges: Edge[], rt: Root, W: number) {
  // (THE SPINE: where the feet are - the line ink farthest from the head - two far places lie well apart (the two feet). The
  // shortest ways from the head to them run together down the body line; where they part (the hips) the spine ends.)
  // (the way to each place that runs STRAIGHTEST: every sharp turn costs as much as half a head of line - a body line goes straight
  // down, a way round through an arm bends twice)
  const dirOf = (e: number, fromNode: number) => { const E = edges[e], n = E.pix.length, L = Math.min(n - 1, Math.max(2, Math.round(0.5 * rt.R))), fwd = E.a === fromNode;
    const a = E.pix[fwd ? 0 : n - 1], b = E.pix[fwd ? L : n - 1 - L]; const dx = (b % W) - (a % W), dy = ((b / W) | 0) - ((a / W) | 0), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] as const; };
  const ne = edges.length, cost = new Float64Array(2 * ne).fill(Infinity), prevS = new Int32Array(2 * ne).fill(-1), doneS = new Uint8Array(2 * ne);
  // (a state = a line walked in one direction: 2e = a->b, 2e+1 = b->a)
  const toN = (st: number) => (st & 1 ? edges[st >> 1].a : edges[st >> 1].b), fromN = (st: number) => (st & 1 ? edges[st >> 1].b : edges[st >> 1].a);
  for (const e of nodes[rt.node].adj) { const st = edges[e].a === rt.node ? 2 * e : 2 * e + 1; cost[st] = edges[e].len; }
  for (;;) { let u = -1; for (let st = 0; st < 2 * ne; st += 1) if (!doneS[st] && cost[st] < Infinity && (u < 0 || cost[st] < cost[u])) u = st; if (u < 0) break; doneS[u] = 1;
    const v = toN(u); if (v === rt.node) continue; const din = dirOf(u >> 1, v); const inx = -din[0], iny = -din[1];
    for (const e of nodes[v].adj) { if (e === u >> 1) continue; const st = edges[e].a === v ? 2 * e : 2 * e + 1, dd = dirOf(e, v), t = Math.acos(Math.max(-1, Math.min(1, inx * dd[0] + iny * dd[1]))), c = cost[u] + edges[e].len + (t > 0.35 ? 0.5 * rt.R * t : 0);
      if (c < cost[st]) { cost[st] = c; prevS[st] = u; } } }
  const dist = new Float64Array(nodes.length).fill(Infinity), bestS = new Int32Array(nodes.length).fill(-1); dist[rt.node] = 0;
  for (let st = 0; st < 2 * ne; st += 1) { const v = toN(st); if (cost[st] < dist[v]) { dist[v] = cost[st]; bestS[v] = st; } }
  void fromN;
  let fx = 0, fy = 1; { const far: [number, number, number][] = []; for (const E of edges) for (let k = 0; k < E.pix.length; k += 3) { const x = E.pix[k] % W, y = (E.pix[k] / W) | 0; far.push([Math.hypot(x - rt.x, y - rt.y), x, y]); }
    far.sort((a, b) => b[0] - a[0]); const top = far.slice(0, Math.max(1, Math.round(0.08 * far.length))); if (top.length) { let sx = 0, sy = 0; for (const t of top) { sx += t[1]; sy += t[2]; } sx /= top.length; sy /= top.length; const l = Math.hypot(sx - rt.x, sy - rt.y) || 1; fx = (sx - rt.x) / l; fy = (sy - rt.y) / l; }
    // (the farthest ink may be a thing held out to the side - a stick, a blur: the feet are below the head unless the drawing clearly
    // lies another way)
    if (fy < 0.7 && process.env.GT_DOWNFEET) { fx = 0; fy = 1; } }
  const proj = (i: number) => ((nodes[i].x - rt.x) * fx + (nodes[i].y - rt.y) * fy) / rt.R;
  const cand: number[] = []; let maxP = 0; for (let i = 0; i < nodes.length; i += 1) if (i !== rt.node && dist[i] < Infinity) { cand.push(i); maxP = Math.max(maxP, proj(i)); }
  const low = cand.filter((i) => proj(i) >= 0.7 * maxP && nodes[i].adj.length <= 2).sort((a, b) => proj(b) - proj(a));
  const pathOf = (n: number) => { const p: number[] = []; let st = bestS[n]; while (st >= 0 && p.length < 500) { p.push(st >> 1); st = prevS[st]; } return p.reverse(); };
  if (process.env.GT_DEBUG) console.log("  feet dir", fx.toFixed(2), fy.toFixed(2), "low", low.slice(0, 5).map((i) => `${nodes[i].x.toFixed(0)},${nodes[i].y.toFixed(0)} p${proj(i).toFixed(1)}`).join(" | "));
  if (!low.length) return;
  const A = low[0], pa = pathOf(A); let pb: number[] | null = null;
  for (const B of low.slice(1)) { if (Math.hypot(nodes[B].x - nodes[A].x, nodes[B].y - nodes[A].y) < 0.8 * rt.R) continue; const p = pathOf(B); let k = 0; while (k < pa.length && k < p.length && pa[k] === p[k]) k += 1; if (k === 0) continue; pb = p; break; }
  if (process.env.GT_DEBUG) { const show = (p: number[]) => p.map((e) => { const E = edges[e]; return `${nodes[E.a].x.toFixed(0)},${nodes[E.a].y.toFixed(0)}>${nodes[E.b].x.toFixed(0)},${nodes[E.b].y.toFixed(0)}`; }).join(" "); console.log("  A", nodes[A].x.toFixed(0), nodes[A].y.toFixed(0), dist[A].toFixed(0), show(pa)); if (pb) console.log("  B", show(pb)); }
  let k = pa.length; if (pb) { k = 0; while (k < pa.length && k < pb.length && pa[k] === pb[k]) k += 1; }
  let u = rt.node, d = 0; for (let j = 0; j < k; j += 1) { const E = edges[pa[j]], fwd = E.a === u; rt.spine.set(pa[j], d); rt.spineDir.set(pa[j], fwd); d += E.len; u = fwd ? E.b : E.a; }
  rt.spineEnd = d; if (k > 0) { rt.ex = nodes[u].x; rt.ey = nodes[u].y; }
}

// ------------------------------------------------------------------------------------------------------------------------------
// 2. HIS STROKE -> AN ADDRESS
export type Address = { kind: "branch" | "spine" | "head"; /** (to the end of a branch) where his stroke starts, as a share of the branch from the body to its end */ sFm?: number; gsN: number; geN: number; /** how far down the body his stretch reached (hips = 1) */ downN?: number; /** meeting places inside his stretch (a hand gripping a stick has one) */ jn0?: number; /** how thick his thing is (solid ink per pixel of its length) */ widthN?: number; side?: number; /** where along the spine (0 = head, 1 = hips) his branch leaves it */ blF?: number; /** (branch) where along the branch, as shares of its own length from where it leaves the spine, and that length */ sF?: number; eF?: number; armN?: number; toEnd: boolean; /** his blur: how far from its line his stroke took soft ink */ blurN: number; soft: boolean };
type Walk = { root: number; R: number; rx: number; ry: number; steps: { e: number; fwd: boolean; d0: number }[]; len: number; endNode: number; bl: number; turn: number };
type Cand = Walk & { lo: number; hi: number; vis: number; pts: ([number, number] | null)[]; em: number };

/** every way out from each head along the lines, no line twice, up to `lim` long (each way also ends at every node it reaches) */
function walksOf(map: FrameMap, limN: number, minN: number): Walk[] {
  const out: Walk[] = [], { nodes, edges } = map;
  for (let ri = 0; ri < map.roots.length; ri += 1) { const rt = map.roots[ri], lim = limN * rt.R, minL = minN * rt.R, usedE = new Uint8Array(edges.length), usedN = new Uint8Array(nodes.length); let budget = 6000;
    const steps: { e: number; fwd: boolean; d0: number }[] = [];
    const dirAt = (e: number, fwd: boolean, atEnd: boolean) => { const E = edges[e], n = E.pix.length, W = map.w, L = Math.min(n - 1, Math.max(2, Math.round(0.35 * rt.R)));
      const i0 = atEnd ? (fwd ? n - 1 : 0) : fwd ? 0 : n - 1, i1 = atEnd ? (fwd ? n - 1 - L : L) : fwd ? L : n - 1 - L; const a = E.pix[Math.max(0, Math.min(n - 1, i0))], b = E.pix[Math.max(0, Math.min(n - 1, i1))];
      const dx = atEnd ? (a % W) - (b % W) : (b % W) - (a % W), dy = atEnd ? ((a / W) | 0) - ((b / W) | 0) : ((b / W) | 0) - ((a / W) | 0), l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l] as const; };
    let turn = 0;
    const go = (u: number, d: number) => {
      if (budget-- <= 0) return;
      if (steps.length && d >= minL && nodes[u].adj.length !== 2) out.push({ root: ri, R: rt.R, rx: rt.x, ry: rt.y, steps: steps.slice(), len: d, endNode: u, bl: 0, turn });
      if (d >= lim) return;
      usedN[u] = 1;
      for (const e of nodes[u].adj) { if (usedE[e]) continue; const E = edges[e], fwd = E.a === u, o = fwd ? E.b : E.a; if (usedN[o] && o !== u) { /* (a way back into itself: it ends here, at the place it closes) */ }
        if (o === rt.node) continue; let tAdd = 0; if (steps.length) { const pin = steps[steps.length - 1], a = dirAt(pin.e, pin.fwd, true), b = dirAt(e, fwd, false); tAdd = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1])));
          // (A LINE GOES STRAIGHT THROUGH A CROSSING: turning off at a place where four lines meet, when one of them goes on straight, is
          // another line - counted as a big turn)
          if (nodes[u].adj.length >= 4 && tAdd > 0.5) { let straight = false; for (const e2 of nodes[u].adj) { if (e2 === e || e2 === pin.e) continue; const E2 = edges[e2], f2 = E2.a === u, c2 = dirAt(e2, f2, false); if (Math.acos(Math.max(-1, Math.min(1, a[0] * c2[0] + a[1] * c2[1]))) < 0.4) { straight = true; break; } } if (straight) tAdd += 8; } }
        usedE[e] = 1; steps.push({ e, fwd, d0: d }); turn += tAdd;
        if (usedN[o]) { if (d + E.len >= minL) out.push({ root: ri, R: rt.R, rx: rt.x, ry: rt.y, steps: steps.slice(), len: d + E.len, endNode: o, bl: 0, turn }); }
        else go(o, d + E.len);
        turn -= tAdd; steps.pop(); usedE[e] = 0; }
      usedN[u] = 0; };
    go(rt.node, 0); }
  // (where each way leaves its body's spine)
  for (const w of out) { const sp = map.roots[w.root].spine; let bl = 0; for (const s of w.steps) { if (!sp.has(s.e)) break; bl = s.d0 + map.edges[s.e].len; } w.bl = bl; }
  return out;
}

/** which SIDE of the body line a branch hangs off (+1 / -1; 0 = can't tell): the turn from the spine's own direction where it leaves
 *  it to the branch's first stretch beyond */
function sideOf(map: FrameMap, w: Walk): number {
  const a = pointAt(map, w, Math.max(0, w.bl - 0.4 * w.R)), b = pointAt(map, w, w.bl), c = pointAt(map, w, Math.min(w.len, w.bl + 0.6 * w.R)); if (!a || !b || !c || w.bl < 0.3 * w.R) return 0;
  const sx = b[0] - a[0], sy = b[1] - a[1], bx = c[0] - b[0], by = c[1] - b[1], l1 = Math.hypot(sx, sy), l2 = Math.hypot(bx, by); if (l1 < 3 || l2 < 3) return 0;
  const cr = (sx * by - sy * bx) / (l1 * l2); return Math.abs(cr) < 0.25 ? 0 : Math.sign(cr);
}

/** how far DOWN the body the lowest point of a stretch lies, in head sizes: along the way the body leaves the head (the first bit of the
 *  body line - sure even where the rest of it is not), or straight down the picture when there is none */
function downOf(map: FrameMap, w: Walk, lo: number, hi: number): number | null {
  const rt = map.roots[w.root]; let ux = 0, uy = 1;
  { let first: number | null = null, fd = Infinity; for (const [e, d] of rt.spine) if (d < fd) { fd = d; first = e; }
    if (first !== null) { const E = map.edges[first], fwd = rt.spineDir.get(first), n = E.pix.length, k = Math.min(n - 1, Math.round(n * 0.8)), q = E.pix[fwd ? k : n - 1 - k], vx = (q % map.w) - rt.x, vy = ((q / map.w) | 0) - rt.y, l = Math.hypot(vx, vy); if (l > 0.8 * rt.R) { ux = vx / l; uy = vy / l; } } }
  let m = -Infinity; for (let k = 0; k <= 6; k += 1) { const p = pointAt(map, w, lo + ((hi - lo) * k) / 6); if (p) m = Math.max(m, ((p[0] - rt.x) * ux + (p[1] - rt.y) * uy) / rt.R); }
  return Number.isFinite(m) ? m : null;
}
/** does this walk end where 2+ other long lines go on further down the body (the hips: the legs leave there)? */
function hipsAt(map: FrameMap, w: Walk): boolean {
  const rt = map.roots[w.root], nd = map.nodes[w.endNode]; if (nd.adj.length < 3) return false;
  const last = w.steps[w.steps.length - 1]?.e; let ux = 0, uy = 1;
  { let first: number | null = null, fd = Infinity; for (const [e, d] of rt.spine) if (d < fd) { fd = d; first = e; }
    if (first !== null) { const E = map.edges[first], fwd = rt.spineDir.get(first), n = E.pix.length, k = Math.min(n - 1, Math.round(n * 0.8)), q = E.pix[fwd ? k : n - 1 - k], vx = (q % map.w) - rt.x, vy = ((q / map.w) | 0) - rt.y, l = Math.hypot(vx, vy); if (l > 1) { ux = vx / l; uy = vy / l; } } }
  const dn = (x: number, y: number) => ((x - rt.x) * ux + (y - rt.y) * uy) / rt.R, d0 = dn(nd.x, nd.y); let legs = 0;
  for (const e of new Set(nd.adj)) { if (e === last) continue; const E = map.edges[e]; if (E.len < 1.5 * rt.R) continue; const o = map.nodes[E.a === w.endNode ? E.b : E.a]; if (dn(o.x, o.y) > d0 + 1) legs += 1; }
  return legs >= 2;
}
/** how many places where 3+ lines meet a walk passes through strictly inside [lo, hi] (a crossing - a line going straight through - is not one) */
function junctionsIn(map: FrameMap, w: Walk, lo: number, hi: number): number {
  let n = 0, u = map.roots[w.root].node;
  for (let j = 0; j < w.steps.length; j += 1) { const st = w.steps[j], E = map.edges[st.e]; u = st.fwd ? E.b : E.a; const at = st.d0 + E.len; if (j === w.steps.length - 1 || at <= lo + 3 || at >= hi - 3) continue; if (map.nodes[u].adj.length >= 3) n += 1; }
  return n;
}

/** the point of a walk at distance a from the head (or null) */
function pointAt(map: FrameMap, w: Walk, a: number): [number, number] | null {
  if (a < 0 || a > w.len) return null;
  for (const s of w.steps) { const E = map.edges[s.e]; if (a > s.d0 + E.len) continue; const t = a - s.d0; let k: number;
    if (s.fwd) { k = 0; while (k < E.pix.length - 1 && E.cum[k] < t) k += 1; } else { k = E.pix.length - 1; while (k > 0 && E.len - E.cum[k] < t) k -= 1; }
    const q = E.pix[k]; return [q % map.w, (q / map.w) | 0]; }
  const n = map.nodes[w.endNode]; return [n.x, n.y];
}

const K = 8;
function candOf(map: FrameMap, w: Walk, ad: Address, fromEnd = false): Cand {
  if (ad.kind === "branch" && ad.armN && process.env.GT_SHARE) {
    // (A BRANCH is measured along itself: the same SHARE of the arm, whatever its length on this frame - drawings stretch and shrink)
    const arm = w.len - w.bl, armN = arm / w.R, endIsEnd = map.nodes[w.endNode].adj.length === 1;
    const lo = w.bl + (ad.sF ?? 0) * arm, hi = w.bl + (ad.toEnd ? 1 : ad.eF ?? 1) * arm, pts: ([number, number] | null)[] = [];
    for (let k = 0; k <= K; k += 1) { const p = pointAt(map, w, lo + (k / K) * (hi - lo)); pts.push(p ? [(p[0] - w.rx) / w.R, (p[1] - w.ry) / w.R] : null); }
    const r = armN / ad.armN; let em = r < 0.3 || r > 3.5 ? 50 : 0.9 * Math.abs(Math.log(r));
    if (ad.toEnd && !endIsEnd) em += 0.25;
    em += 0.04 * w.turn;
    return { ...w, lo, hi, vis: Math.min(1, r), pts, em };
  }
  if (ad.kind === "branch" && ad.toEnd) {
    // (TO THE HAND: the stretch is the last bit of the line before its end, as long as his was - measured back from the hand, so it does
    // not matter which way round the body the line is reached from the head on this frame)
    const L = (ad.geN - ad.gsN) * w.R, endIsEnd = map.nodes[w.endNode].adj.length === 1, lo = Math.max(w.bl, w.len - L), hi = w.len, vis = Math.max(0, hi - lo) / Math.max(1, L);
    const pts: ([number, number] | null)[] = [];
    for (let k = 0; k <= K; k += 1) { const a = w.len - L + (k / K) * L; if (a < lo - 0.5) { pts.push(null); continue; } const p = pointAt(map, w, a); pts.push(p ? [(p[0] - w.rx) / w.R, (p[1] - w.ry) / w.R] : null); }
    let em = vis < 0.3 ? 50 : 1.2 * (1 - vis) + (endIsEnd ? 0 : +(process.env.GT_ENDPEN ?? 0.3)) + 0.03 * w.turn;
    // (a free line ends in its hand: a stretch that runs THROUGH places where other lines meet it - a hand gripping a stick, the stick
    // going on - is something else than his free line, as many times more as it has such places more than his did)
    // (HOW FAR DOWN THE BODY: measured along the body line, head = 0, hips = 1. His thing is never found far lower down than it reached
    // on his frame - an arm is not a foot)
    if (ad.downN !== undefined && !process.env.GT_NODOWN) { const dn = downOf(map, w, lo, hi); if (dn !== null && dn > Math.max(ad.downN, 4) + 2.5) return { ...w, lo, hi, vis, pts, em: 50 }; }
    if (ad.jn0 !== undefined) { const jn = junctionsIn(map, w, lo, hi); em += +(process.env.GT_JN ?? 0) * Math.max(0, jn - ad.jn0); }
    // (HIPS: a free line does not END where two long lines go on further down the body - that is the body line reaching the legs)
    if (!process.env.GT_NOHIP && hipsAt(map, w)) return { ...w, lo, hi, vis, pts, em: 50 };
    // (an arm leaves the body line near its top, a leg at its bottom: where this one leaves it must be where his did)
    const se = map.roots[w.root].spineEnd; if (ad.blF !== undefined && se > 0.5 * w.R) { const df = Math.abs(Math.min(1.2, w.bl / se) - ad.blF); em += 2 * df + (process.env.GT_BLF2 ? 4 * Math.max(0, df - 0.35) : 0); }
    // (his thing is a branch: a stretch lying ON the body line is not it)
    { const sp = map.roots[w.root].spine; let onS = 0; for (const st of w.steps) { if (!sp.has(st.e)) continue; const E = map.edges[st.e]; onS += Math.max(0, Math.min(hi, st.d0 + E.len) - Math.max(lo, st.d0)); } if (process.env.GT_NOSPINE && onS > 0.3 * Math.max(1, hi - lo)) em = 50; }
    // (and off the same SIDE of it)
    if (ad.side && process.env.GT_SIDE) { const sd = sideOf(map, w); if (sd && sd !== ad.side) em += 0.9; }
    return { ...w, lo, hi, vis, pts, em };
  }
  const gs = ad.gsN * w.R, ge = ad.geN * w.R, span = ge - gs;
  // (TO THE HAND: measured back from the walk's own end - an arm drawn a little longer on this frame still ends in its hand)
  const shift = fromEnd ? w.len - ge : 0;
  const lo = ad.kind === "branch" ? Math.max(gs + shift, w.bl) : gs, hi = ad.toEnd ? w.len : Math.max(lo, Math.min(ge, w.len)), vis = Math.max(0, Math.min(hi, ge + shift) - lo) / Math.max(1, span);
  const pts: ([number, number] | null)[] = [];
  for (let k = 0; k <= K; k += 1) { const a = gs + shift + (k / K) * span; if (a < lo - 0.5 || a > w.len) { pts.push(null); continue; } const p = pointAt(map, w, a); pts.push(p ? [(p[0] - w.rx) / w.R, (p[1] - w.ry) / w.R] : null); }
  const endIsEnd = map.nodes[w.endNode].adj.length === 1;
  let em = vis < 0.15 ? 50 : 1.2 * (1 - vis);
  if (ad.toEnd) em += 0.35 * Math.abs(w.len / w.R - ad.geN) / ad.geN + (endIsEnd ? 0 : 0.25);
  em += 0.04 * w.turn;
  return { ...w, lo, hi, vis, pts, em };
}

/** his stroke on his frame -> the address, and which way it is there */
export function addressOf(map: FrameMap, inStroke: (x: number, y: number) => boolean): { ad: Address; walk: Walk | null; root: number } | null {
  const W = map.w; if (!map.roots.length) return null;
  // (on the head?)
  let onHead = 0, onInk = 0, headRoot = -1;
  for (let k = 0; k < map.ink.q.length; k += 1) { if (map.ink.v[k] < 255) continue; const q = map.ink.q[k], x = q % W, y = (q / W) | 0; if (!inStroke(x, y)) continue; onInk += 1;
    for (let r = 0; r < map.roots.length; r += 1) { const rt = map.roots[r]; if ((x - rt.x) ** 2 + (y - rt.y) ** 2 <= (1.08 * rt.R) ** 2) { onHead += 1; headRoot = r; break; } } }
  if (!onInk) return null;
  if (onHead >= 0.6 * onInk) return { ad: { kind: "head", gsN: 0, geN: 0, toEnd: false, blurN: 0, soft: false }, walk: null, root: headRoot };
  // (which way along the lines his stroke runs: the one it covers most of, past where it leaves the spine; the shortest such)
  const walks = walksOf(map, 9, 0.3); let best: Walk | null = null, bc = 0, bLo = 0, bHi = 0;
  for (const w of walks) { let c = 0, lo = Infinity, hi = -Infinity; const offs: number[] = [];
    for (const s of w.steps) { const E = map.edges[s.e]; for (let k = 0; k < E.pix.length; k += 1) { const q = E.pix[k], a = s.d0 + (s.fwd ? E.cum[k] : E.len - E.cum[k]); if (!inStroke(q % W, (q / W) | 0)) { offs.push(a); continue; } c += 1; if (a < lo) lo = a; if (a > hi) hi = a; } }
    // (stretches of the way BETWEEN the first and last place his stroke covers that it did not cover count against it: his stroke runs
    // along the line he means, it does not skip over half of another one)
    if (!process.env.GT_OLDADDR) { let gap = 0; for (const a of offs) if (a > lo && a < hi) gap += 1; c -= 0.7 * gap; }
    { const nd = map.nodes[w.endNode]; let on = 0; for (const q of nd.pix) if (inStroke(q % W, (q / W) | 0)) on += 1; if (on) { c += on * 0.5; hi = Math.max(hi, w.len); } }
    if (c > bc + 0.5 || (Math.abs(c - bc) <= 0.5 && best && (w.len < best.len - 1 || (Math.abs(w.len - best.len) <= 1 && w.turn < best.turn)))) { bc = c; best = w; bLo = lo; bHi = hi; } }
  if (!best || bc < 3) return null;
  const R = best.R, endIsEnd = map.nodes[best.endNode].adj.length === 1, toEnd = endIsEnd && bHi >= best.len - Math.max(6, 0.25 * R, 2 * map.lw);
  // (on the spine itself - the body line?)
  const kind: Address["kind"] = bHi <= best.bl + map.lw ? "spine" : "branch";
  const gs = kind === "branch" ? Math.max(bLo, best.bl) : bLo, ge = toEnd ? best.len : bHi;
  const ad: Address = { kind, gsN: gs / R, geN: Math.max(gs + 2, ge) / R, toEnd, blurN: 0, soft: false };
  // (WHICH SHARE of the arm: where his stroke starts, as a share of the arm from where it leaves the body to its end)
  if (kind === "branch" && toEnd && best.len - best.bl > 2 * map.lw) {
    // (measured on the INK his stroke took, not only on the line's middle: a stroke over the shoulder covers ink whose middle line
    // is the arm's first stretch)
    const on = new Map<number, { d0: number; fwd: boolean }>(); for (const st of best.steps) on.set(st.e, { d0: st.d0, fwd: st.fwd }); let lo = bLo;
    for (let k = 0; k < map.ink.q.length; k += 1) { const o = map.ink.own[k]; if (o < 0) continue; const st = on.get(o); if (!st) continue; const q = map.ink.q[k]; if (!inStroke(q % map.w, (q / map.w) | 0)) continue;
      const E = map.edges[o], a = st.d0 + (st.fwd ? E.cum[map.ink.pos[k]] : E.len - E.cum[map.ink.pos[k]]); if (a >= best.bl && a < lo) lo = a; }
    ad.sFm = Math.max(0, Math.min(1, (lo - best.bl) / (best.len - best.bl)));
    // (a stroke from the hand over most of the arm means the ARM: the bit at the shoulder it did not reach is where the arm runs into the
    // body line on his frame, and is not left standing alone on the others)
    if (ad.sFm < 0.4 && !process.env.GT_NOARM) ad.sFm = 0; if (process.env.GT_DBGW) console.log("sFm", ad.sFm, "lo", lo, "bLo", bLo); }
  { const se = map.roots[best.root].spineEnd; if (kind === "branch" && se > 0.5 * R) ad.blF = Math.min(1.2, best.bl / se); if (kind === "branch") { const sd = sideOf(map, best); if (sd) ad.side = sd; } }

  // (his blur: soft ink he took that belongs to this stretch, and how far from its line)
  if (kind === "branch" && toEnd) { const L = ge - gs; ad.jn0 = junctionsIn(map, best, Math.max(best.bl, best.len - L), best.len); const dn = downOf(map, best, Math.max(best.bl, best.len - L), best.len); if (dn !== null) ad.downN = dn; }
  const c0 = candOf(map, best, ad), mine = stretchOf(map, c0); if (kind === "branch" && process.env.GT_WIDTH) { const wN = widthOf(map, c0); if (wN > 0) ad.widthN = wN; } let far: number[] = [], softAll = 0;
  for (let k = 0; k < map.ink.q.length; k += 1) { if (map.ink.v[k] === 255 || !mine(k)) continue; softAll += 1; const q = map.ink.q[k]; if (inStroke(q % W, (q / W) | 0)) far.push(map.ink.d[k]); }
  far.sort((a, b) => a - b);
  if (far.length >= 30 && far.length >= 0.25 * softAll) { ad.soft = true; ad.blurN = far[Math.floor(0.95 * (far.length - 1))] / R; }
  return { ad, walk: best, root: best.root };
}

/** how thick a candidate's stretch is: its solid ink per pixel of its length, over the head's size */
function widthOf(map: FrameMap, c: Cand): number {
  const t = stretchOf(map, c); let n = 0; for (let k = 0; k < map.ink.q.length; k += 1) if (map.ink.v[k] === 255 && t(k)) n += 1;
  const L = Math.max(1, c.hi - c.lo); return n / L / c.R;
}
/** which ink belongs to a candidate's stretch of line -> test on the ink's index */
function stretchOf(map: FrameMap, c: Cand): (k: number) => boolean {
  const on = new Map<number, { d0: number; fwd: boolean; len: number }>(); for (const s of c.steps) on.set(s.e, { d0: s.d0, fwd: s.fwd, len: map.edges[s.e].len });
  const nodeAt = new Map<number, number>(); { let u = map.roots[c.root].node; nodeAt.set(u, 0); for (const s of c.steps) { const E = map.edges[s.e]; u = s.fwd ? E.b : E.a; nodeAt.set(u, s.d0 + E.len); } }
  return (k: number) => { const o = map.ink.own[k];
    if (o >= 0) { const s = on.get(o); if (!s) return false; const E = map.edges[o], a = s.d0 + (s.fwd ? E.cum[map.ink.pos[k]] : E.len - E.cum[map.ink.pos[k]]); return a >= c.lo - 0.5 && a <= c.hi + 0.5; }
    const nd = -1 - o; if (map.nodes[nd].root >= 0) return false; const a = nodeAt.get(nd); if (a === undefined) return false; return a >= c.lo - 0.5 && a <= c.hi + 0.5; };
}

// ------------------------------------------------------------------------------------------------------------------------------
// 3 + 4. ALL FRAMES AT ONCE, with his pins
export type Pin = { force?: HalfMask | null /* null = not there */; ban?: HalfMask[] };
export type Brain = { maps: FrameMap[]; ad: Address; own: number; ownWalk: Walk | null; ownRoot: number; cands: Cand[][]; pins: Map<number, Pin> };

const sameCand = (a: Cand, b: Cand) => { let d = 0, m = 0; for (let k = 0; k <= K; k += 1) { const p = a.pts[k], q = b.pts[k]; if (p && q) { d += Math.hypot(p[0] - q[0], p[1] - q[1]); m += 1; } } return m > 0 && d / m < 0.35 && Math.hypot(a.rx - b.rx, a.ry - b.ry) < 0.5 * a.R; };
/** how unlike two candidates on neighbouring frames are: a limb SWINGS about where it starts - its start moving costs, its turning
 *  about that start costs little (the best turn is found), its shape bending costs */
const trCost = (a: Cand | null, b: Cand | null) => { if (!a && !b) return 0; if (!a || !b) return 0.7;
  const pa = a.pts.filter((p, k) => p && b.pts[k]) as [number, number][], pb = b.pts.filter((p, k) => p && a.pts[k]) as [number, number][]; if (!pa.length) return 1.5 + 0.3 * Math.hypot(a.rx - b.rx, a.ry - b.ry) / a.R;
  const A0 = pa[0], B0 = pb[0], move = Math.hypot(A0[0] - B0[0], A0[1] - B0[1]); let sc = 0, ss = 0;
  for (let k = 1; k < pa.length; k += 1) { const ax = pa[k][0] - A0[0], ay = pa[k][1] - A0[1], bx = pb[k][0] - B0[0], by = pb[k][1] - B0[1]; sc += ax * bx + ay * by; ss += ax * by - ay * bx; }
  const th = Math.atan2(ss, sc), c = Math.cos(th), s = Math.sin(th); let d = 0;
  for (let k = 1; k < pa.length; k += 1) { const ax = pa[k][0] - A0[0], ay = pa[k][1] - A0[1], bx = pb[k][0] - B0[0], by = pb[k][1] - B0[1]; d += Math.hypot(c * ax - s * ay - bx, s * ax + c * ay - by); }
  const shape = pa.length > 1 ? d / (pa.length - 1) : 0;
  return 0.8 * move + shape + 0.25 * Math.abs(th) + 0.8 * Math.max(0, Math.abs(th) - 0.35) + 0.4 * Math.abs(a.vis - b.vis) + 0.3 * Math.hypot(a.rx - b.rx, a.ry - b.ry) / a.R; };

function candsOn(map: FrameMap, ad: Address): Cand[] {
  if (ad.kind === "head") return map.roots.map((rt, ri) => ({ root: ri, R: rt.R, rx: rt.x, ry: rt.y, steps: [], len: 0, endNode: rt.node, bl: 0, turn: 0, lo: 0, hi: 0, vis: 1, pts: [[0, 0]], em: 0 }));
  const lim = ad.toEnd ? Math.max(ad.geN * 1.7, ad.geN + 3) : ad.geN + 0.5, ws = walksOf(map, lim, ad.toEnd ? 0.5 * (ad.geN - ad.gsN) : ad.gsN + 0.15 * (ad.geN - ad.gsN));
  let cs = ws.map((w) => candOf(map, w, ad)).filter((c) => c.em < 50);
  // (HOW THICK: an arm is a thin line, a stick held in the hand is thick, a chain is broken - like his thing, or not)
  if (ad.widthN && process.env.GT_WIDTH) for (const c of cs) { const wN = widthOf(map, c); if (wN > 0) c.em += 1.2 * Math.abs(Math.log(wN / ad.widthN)); }
  // (an arm drawn longer or shorter on this frame: also its stretch measured back from its own hand - only for a way that really ends
  // in a hand and whose stretch lies clear of the spine)
  if (false) for (const w of ws) { if (map.nodes[w.endNode].adj.length !== 1 || Math.abs(w.len - ad.geN * w.R) < 0.15 * w.R) continue; const c = candOf(map, w, ad, true); if (c.em >= 50 || c.lo < w.bl + 0.5 || c.lo < ad.gsN * w.R * 0.6) continue; c.em += 0.1; cs.push(c); }
  if (ad.kind === "spine") cs = cs.filter((c) => c.hi <= c.bl + 2 * map.lw);
  // (the same line reached two ways: the straighter way is it)
  cs.sort((a, b) => a.em - b.em); const keep: Cand[] = [];
  for (const c of cs) { const j = keep.findIndex((k) => sameCand(k, c)); if (j < 0) keep.push(c); else if (c.turn < keep[j].turn - 0.3 && c.em < keep[j].em + 0.1) keep[j] = c; }
  return keep.slice(0, 12);
}

function overlapN(map: FrameMap, c: Cand, m: HalfMask): number {
  const t = stretchOf(map, c), W = map.w; let n = 0;
  for (let k = 0; k < map.ink.q.length; k += 1) { if (map.ink.v[k] < 60 || !t(k)) continue; const q = map.ink.q[k], x = (q % W) - m.x0, y = ((q / W) | 0) - m.y0; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x]) n += 1; }
  return n;
}
/** how much of the line ink he rubbed out lies on this candidate's stretch (a SHORT rub on a long wrong line still says: not this one) */
function banShare(map: FrameMap, c: Cand, m: HalfMask): number {
  const t = stretchOf(map, c), W = map.w; let n = 0, all = 0;
  for (let k = 0; k < map.ink.q.length; k += 1) { if (map.ink.v[k] !== 255) continue; const q = map.ink.q[k], x = (q % W) - m.x0, y = ((q / W) | 0) - m.y0; if (x < 0 || y < 0 || x >= m.w || y >= m.h || !m.m[y * m.w + x]) continue; all += 1; if (t(k)) n += 1; }
  return all >= 8 ? n / all : 0;
}
function overlapOf(map: FrameMap, c: Cand, m: HalfMask): number {
  const t = stretchOf(map, c), W = map.w; let n = 0, all = 0;
  for (let k = 0; k < map.ink.q.length; k += 1) { if (map.ink.v[k] !== 255 || !t(k)) continue; all += 1; const q = map.ink.q[k], x = (q % W) - m.x0, y = ((q / W) | 0) - m.y0; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x]) n += 1; }
  return all ? n / all : 0;
}

/** the stretch of line a candidate covers: line -> [from, to] along that line (pixels) */
function linesOf(map: FrameMap, c: Cand): Map<number, [number, number]> {
  const cached = (c as Cand & { _ln?: Map<number, [number, number]> })._ln; if (cached) return cached;
  const out = new Map<number, [number, number]>();
  for (const s of c.steps) { const E = map.edges[s.e], a0 = Math.max(c.lo, s.d0), a1 = Math.min(c.hi, s.d0 + E.len); if (a1 <= a0) continue; const t0 = a0 - s.d0, t1 = a1 - s.d0; out.set(s.e, s.fwd ? [t0, t1] : [E.len - t1, E.len - t0]); }
  (c as Cand & { _ln?: Map<number, [number, number]> })._ln = out; return out;
}
/** a candidate's WHOLE branch: from where it leaves the spine to its end */
function branchOf(map: FrameMap, c: Cand): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>(), lo = Math.max(c.bl + 0.3 * c.R, c.lo - 0.6 * (c.hi - c.lo), 1.2 * c.R);
  for (const s of c.steps) { const E = map.edges[s.e], a0 = Math.max(lo, s.d0), a1 = Math.min(c.len, s.d0 + E.len); if (a1 <= a0) continue; const t0 = a0 - s.d0, t1 = a1 - s.d0; out.set(s.e, s.fwd ? [t0, t1] : [E.len - t1, E.len - t0]); }
  return out;
}
/** how much of A's stretch of line B's covers too (0..1) */
function shared(A: Map<number, [number, number]>, B: Map<number, [number, number]>): number {
  let all = 0, both = 0; for (const [e, [a0, a1]] of A) { all += a1 - a0; const b = B.get(e); if (b) both += Math.max(0, Math.min(a1, b[1]) - Math.max(a0, b[0])); } return all > 0 ? both / all : 0;
}

/** ONE THING followed over all frames at once (fixed on frame `own` to candidate `at`; `fix` = more fixed frames: candidate or -1; `ban`
 *  = candidates it may not be on a frame) -> per frame the candidate (or -1 = not there) and how sure */
function linkOne(C: Cand[][], own: number, at: number, fix: Map<number, number>, ban: (Set<number> | undefined)[]): { pick: Int32Array; margin: Float64Array; total: number } {
  const n = C.length, NONE = +(process.env.GT_NONE ?? 1.4);
  const S: number[][] = [], E: number[][] = [];
  for (let i = 0; i < n; i += 1) { const st: number[] = [], em: number[] = [];
    if (i === own) { st.push(at); em.push(0); }
    else if (fix.has(i)) { const f = fix.get(i)!; st.push(f); em.push(f >= 0 ? C[i][f].em : 0); }
    else { st.push(-1); em.push(NONE); C[i].forEach((c, k) => { if (ban[i]?.has(k)) return; st.push(k); em.push(c.em); }); }
    S.push(st); E.push(em); }
  const tr = (i: number, a: number, b: number) => trCost(a >= 0 ? C[i - 1][a] : null, b >= 0 ? C[i][b] : null);
  // (COMING BACK: a thing that was gone comes back where it was last seen and looking like it then - not as any line at all. The
  // "not there" state remembers what it last was on the way that led to it.)
  const al: Float64Array[] = [], bp: Int32Array[] = [], seen: (Cand | null)[][] = [];
  for (let i = 0; i < n; i += 1) { const a = new Float64Array(S[i].length), p = new Int32Array(S[i].length), sn: (Cand | null)[] = new Array(S[i].length).fill(null);
    for (let k = 0; k < S[i].length; k += 1) { const cur = S[i][k] >= 0 ? C[i][S[i][k]] : null; if (!i) { a[k] = E[i][k]; sn[k] = cur; continue; } let b = Infinity, bj = 0;
      for (let j = 0; j < S[i - 1].length; j += 1) { let t = tr(i, S[i - 1][j], S[i][k]); const last = seen[i - 1][j]; if (process.env.GT_BACK && S[i - 1][j] < 0 && cur && last) t += 0.6 * Math.min(3, trCost(last, cur)); const v = al[i - 1][j] + t; if (v < b) { b = v; bj = j; } }
      a[k] = b + E[i][k]; p[k] = bj; sn[k] = cur ?? seen[i - 1][bj]; }
    al.push(a); bp.push(p); seen.push(sn); }
  const be: Float64Array[] = new Array(n); be[n - 1] = new Float64Array(S[n - 1].length);
  for (let i = n - 2; i >= 0; i -= 1) { const b = new Float64Array(S[i].length); for (let k = 0; k < S[i].length; k += 1) { let m = Infinity; for (let j = 0; j < S[i + 1].length; j += 1) { const v = tr(i + 1, S[i][k], S[i + 1][j]) + E[i + 1][j] + be[i + 1][j]; if (v < m) m = v; } b[k] = m; } be[i] = b; }
  const pick = new Int32Array(n).fill(-1), margin = new Float64Array(n); let total = Infinity;
  { let k = 0; for (let j = 1; j < al[n - 1].length; j += 1) if (al[n - 1][j] < al[n - 1][k]) k = j; total = al[n - 1][k]; for (let i = n - 1; i >= 0; i -= 1) { pick[i] = S[i][k]; k = bp[i][k]; } }
  const alike = (i: number, a: number, b: number) => a === b || (a >= 0 && b >= 0 && (sameCand(C[i][a], C[i][b]) || trCost(C[i][a], C[i][b]) < 0.45));
  for (let i = 0; i < n; i += 1) { let bs = Infinity, bo = Infinity; for (let k = 0; k < S[i].length; k += 1) { const v = al[i][k] + be[i][k]; if (alike(i, S[i][k], pick[i])) { if (v < bs) bs = v; } else if (v < bo) bo = v; } margin[i] = bo - bs; }
  return { pick, margin, total };
}

/** -> per frame: the candidate picked (index into brain.cands[i], or -1 = not there) and how sure (margin) */
export function link(brain: Brain): { pick: Int32Array; margin: Float64Array } {
  const n = brain.maps.length, own = brain.own, ad = brain.ad, C = brain.cands;
  // (his frame: his way)
  let me = -1; { const cs = C[own]; if (brain.ownWalk) { const target = candOf(brain.maps[own], brain.ownWalk, ad); let bd = Infinity; cs.forEach((c, k) => { const d = trCost(c, target); if (d < bd) { bd = d; me = k; } }); if (me < 0 || bd > 0.3) { cs.unshift(target); me = 0; } }
    else { let bd = Infinity; cs.forEach((c, k) => { if (c.root === brain.ownRoot && c.em < bd) { bd = c.em; me = k; } }); } }
  // (his corrections: fixed frames and banned candidates)
  const fix = new Map<number, number>(), ban: (Set<number> | undefined)[] = new Array(n);
  for (const [i, pin] of brain.pins) { if (i === own) continue; const cs = C[i];
    if (pin.force === null) fix.set(i, -1);
    else if (pin.force) { let bo = 2, f = -1; cs.forEach((c, k) => { const o = overlapN(brain.maps[i], c, pin.force!); if (o > bo || (o === bo && f >= 0 && c.em < cs[f].em)) { bo = o; f = k; } }); if (f >= 0) fix.set(i, f); }
    for (const b of pin.ban ?? []) cs.forEach((c, k) => { if (overlapOf(brain.maps[i], c, b) >= 0.4 || banShare(brain.maps[i], c, b) >= 0.5) (ban[i] ??= new Set()).add(k); }); }
  // (THE OTHERS: every other line on his frame - the other arm, the legs, a second figure's arm - is followed too, and no line can be two
  // things at once: they take turns, each followed again with the lines the others hold taken away, a few rounds until they settle.
  // So when his thing is gone, nothing else is taken for it - it is NOT THERE.)
  if (ad.kind === "head" || process.env.GT_SOLO) return linkOne(C, own, me, fix, ban);
  const cs0 = C[own], objs: number[] = [me];
  cs0.forEach((c, k) => { if (k === me || sameCand(c, cs0[me]) || shared(linesOf(brain.maps[own], c), linesOf(brain.maps[own], cs0[me])) >= 0.5) return; if (objs.some((o) => sameCand(cs0[o], c) || shared(linesOf(brain.maps[own], c), linesOf(brain.maps[own], cs0[o])) >= 0.5)) return; objs.push(k); });
  objs.length = Math.min(objs.length, 7);
  const held = (i: number, k: number, by: number) => { if (k < 0) return null; const pk = C[i][k], pe = branchOf(brain.maps[i], pk), out = new Set<number>(); C[i].forEach((c, j) => { if (j === k || sameCand(c, pk) || shared(linesOf(brain.maps[i], c), pe) >= 0.5 || shared(pe, linesOf(brain.maps[i], c)) >= 0.5) out.add(j); }); void by; return out; };
  // (when two want the same line on a frame, the one that is SURER of it there keeps it; the others are followed again without it)
  const fixes = objs.map((_, t) => (t === 0 ? fix : new Map<number, number>()));
  const lost: (Set<number> | undefined)[][] = objs.map((_, t) => { const a: (Set<number> | undefined)[] = new Array(n); if (t === 0) for (let i = 0; i < n; i += 1) if (ban[i]) a[i] = new Set(ban[i]); return a; });
  let picks = objs.map((o, t) => linkOne(C, own, o, fixes[t], lost[t]));
  // (the biggest jump of each one's path between his frame and each frame)
  // (measured from the nearest frame that is a FACT for it - his frame, or one he corrected)
  const jumpsOf = (pk: Int32Array, t: number) => { const isA = (i: number) => i === own || fixes[t].has(i) || (t === 0 && brain.pins.has(i)), tc = (a: number, b: number) => trCost(pk[a] >= 0 ? C[a][pk[a]] : null, pk[b] >= 0 ? C[b][pk[b]] : null);
    const L = new Float64Array(n).fill(Infinity), R = new Float64Array(n).fill(Infinity);
    for (let i = 0; i < n; i += 1) L[i] = isA(i) ? 0 : i > 0 && L[i - 1] < Infinity ? Math.max(L[i - 1], tc(i - 1, i)) : Infinity;
    for (let i = n - 1; i >= 0; i -= 1) R[i] = isA(i) ? 0 : i < n - 1 && R[i + 1] < Infinity ? Math.max(R[i + 1], tc(i + 1, i)) : Infinity;
    const j = new Float64Array(n); for (let i = 0; i < n; i += 1) j[i] = Math.min(L[i], R[i]);
    // (LOCAL: how well it fits in the few frames round this one - a long, fast way from his frame is not held against it)
    if (process.env.GT_LOCALJUMP) for (let i = 0; i < n; i += 1) { let m = 0; for (let k = Math.max(1, i - 4); k <= Math.min(n - 1, i + 4); k += 1) m = Math.max(m, tc(k - 1, k)); j[i] = Math.min(j[i], m); }
    return j; };
  let jumps = picks.map((p, t) => jumpsOf(p.pick, t));
  const base = lost.map((a) => a.map((v) => (v ? new Set(v) : undefined)));
  // (each round: on every frame, a line held by one with a STRONGER claim there is off limits to the others - the stronger claim is
  // his own correction, else the one that did not have to jump to get there. Worked out afresh each round from who holds what now.)
  for (let round = 0; round < 5; round += 1) {
    for (let t = 0; t < objs.length; t += 1) lost[t] = base[t].map((v) => (v ? new Set(v) : undefined));
    for (let i = 0; i < n; i += 1) { if (i === own) continue;
      for (let u = 0; u < objs.length; u += 1) { const ku = picks[u].pick[i]; if (ku < 0) continue; const hu = held(i, ku, u)!;
        for (let t = 0; t < objs.length; t += 1) { if (t === u || fixes[t].has(i)) continue;
          const beats = fixes[u].has(i) || jumps[u][i] < jumps[t][i] - 1e-9 || (Math.abs(jumps[u][i] - jumps[t][i]) <= 1e-9 && picks[u].margin[i] > picks[t].margin[i]);
          if (beats) for (const j of hu) (lost[t][i] ??= new Set()).add(j); } } }
    const next = objs.map((o, t) => linkOne(C, own, o, fixes[t], lost[t]));
    const same = next.every((p, t) => p.pick.every((v, i) => v === picks[t].pick[i]));
    picks = next; jumps = picks.map((p, t) => jumpsOf(p.pick, t)); if (same) break; }
  if (process.env.GT_DN) for (const i of process.env.GT_DN.split(",").map(Number)) { const k = picks[0].pick[i]; if (k < 0) { console.log(`f${i} none`); continue; } const c = C[i][k], rt = brain.maps[i].roots[c.root]; console.log(`f${i} pick ${k} em ${c.em.toFixed(2)} down ${downOf(brain.maps[i], c, c.lo, c.hi)?.toFixed(2)} spineEnd ${(rt.spineEnd / rt.R).toFixed(2)} ex ${rt.ex?.toFixed(0)},${rt.ey?.toFixed(0)} head ${rt.x},${rt.y} lo ${(c.lo / c.R).toFixed(2)} hi ${(c.hi / c.R).toFixed(2)} pts ${c.pts.filter(Boolean).map((p) => p!.map((v) => v.toFixed(1)).join(",")).join(" ")}`); }
  if (process.env.GT_EMS) console.log("em", Array.from(picks[0].pick).map((k, i) => (k >= 0 ? `${i}:${C[i][k].em.toFixed(2)}` : "")).filter(Boolean).join(" "));
  if (process.env.GT_PICK) { console.log("objects", objs.length, objs.map((o) => `${o}:${C[own][o].pts.filter(Boolean).slice(-1)[0]?.map((v) => v.toFixed(1))}`).join(" ")); for (const i of process.env.GT_PICK.split(",").map(Number)) console.log(` f${i}`, objs.map((_, t) => `${t}:${picks[t].pick[i]}(j${jumps[t][i].toFixed(2)})`).join(" ")); }
  return picks[0];
}

// ------------------------------------------------------------------------------------------------------------------------------
// 5. THE THING'S PIXELS on a frame
export function maskOf(brain: Brain, i: number, k: number, inStroke?: (x: number, y: number) => boolean): HalfMask | null {
  const map = brain.maps[i], W = map.w, H = map.h, ad = brain.ad, ink = map.ink, c0 = brain.cands[i][k];
  // (THE SAME SHARE OF THE ARM: his stroke took the arm from some share of the way out to its end - the same share goes on every frame,
  // not just a bit as long as his was: an arm drawn longer on another frame (reaching out to grip something) loses the same part)
  const c = ad.sFm !== undefined && !process.env.GT_NOWHOLE && c0 ? { ...c0, lo: Math.min(c0.lo, Math.max(c0.bl, c0.bl + ad.sFm * (c0.hi - c0.bl) - 1, c0.hi - 2.2 * (ad.geN - ad.gsN) * c0.R)) } : c0;
  const M = new Uint8Array(W * H), keepM = new Uint8Array(W * H); let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0;
  const add = (q: number) => { if (M[q]) return; M[q] = 1; n += 1; const x = q % W, y = (q / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  const lw = map.lw, softD = Math.max(lw * 0.5 + 2.5, ad.soft ? ad.blurN * c.R : 0);
  if (ad.kind === "head") { const rt = map.roots[c.root], nd = rt.node;
    for (let j = 0; j < ink.q.length; j += 1) { const q = ink.q[j], x = q % W, y = (q / W) | 0, inside = (x - rt.x) ** 2 + (y - rt.y) ** 2 <= (rt.R + lw * 0.5 + 2.5) ** 2; if (ink.own[j] === -1 - nd && inside) add(q); else if (ink.v[j] === 255) keepM[q] = 1; } }
  else {
    const t = stretchOf(map, c);
    // (where another line CROSSES the stretch, the meeting place's ink is both lines': it stays as it is)
    const cross = new Set<number>(); const onWalk = new Set(c.steps.map((s) => s.e));
    { let u = map.roots[c.root].node; for (let j = 0; j < c.steps.length; j += 1) { const s = c.steps[j], E = map.edges[s.e]; u = s.fwd ? E.b : E.a; const at = s.d0 + E.len; if (j === c.steps.length - 1) break;
        if (at <= c.lo + lw || at >= c.hi - lw) continue; if (map.nodes[u].adj.some((e) => !onWalk.has(e))) cross.add(-1 - u); } }
    if (process.env.GT_CROSS && i === +process.env.GT_CROSS) { let u = map.roots[c.root].node; console.log("walk lo", c.lo.toFixed(0), "hi", c.hi.toFixed(0), "lw", lw.toFixed(1)); for (const s2 of c.steps) { const E = map.edges[s2.e]; u = s2.fwd ? E.b : E.a; const nd = map.nodes[u]; console.log("  node", nd.x.toFixed(0), nd.y.toFixed(0), "deg", nd.adj.length, "at", (s2.d0 + E.len).toFixed(0), "cross", cross.has(-1 - u)); } }
    // (and the place where the stretch leaves the rest at its start is the rest's - no bite out of the shoulder)
    let startNode = -1; { let u = map.roots[c.root].node; for (const s of c.steps) { const E = map.edges[s.e], a = s.d0; if (Math.abs(a - c.lo) <= lw + 1) { startNode = u; break; } u = s.fwd ? E.b : E.a; } }
    // (the head's own ink is never part of a branch that passes over or behind it)
    const inHead = (q: number) => { const x = q % W, y = (q / W) | 0; for (const rt of map.roots) if ((x - rt.x) ** 2 + (y - rt.y) ** 2 <= (rt.R + 0.5) ** 2) return true; return false; };
    // (A LINE PASSING THROUGH stays whole, exactly its own width: where another line crosses the stretch, that line is joined from just
    // before the crossing to just after it - its own middle line, straight across - and the ink on that band is its own, not changed)
    const otherNear = new Uint8Array(W * H); let anyX = false;
    { const ends: { x: number; y: number; ux: number; uy: number; nx: number; ny: number }[] = [], back = 2 * lw + 2;
      const bandAt = new Set(cross);
      for (const cn of bandAt) { const u = -1 - cn, nd = map.nodes[u]; for (const e of nd.adj) { if (onWalk.has(e)) continue; const E = map.edges[e], fwd = E.a === u, n = E.pix.length; let k = 0;
          if (fwd) { while (k < n - 1 && E.cum[k] < back) k += 1; } else { k = n - 1; while (k > 0 && E.len - E.cum[k] < back) k -= 1; }
          const q = E.pix[k], x = q % W, y = (q / W) | 0, l = Math.hypot(x - nd.x, y - nd.y) || 1; ends.push({ x, y, ux: (x - nd.x) / l, uy: (y - nd.y) / l, nx: nd.x, ny: nd.y }); } }
      const r = lw * 0.5 + 0.2, R2 = Math.ceil(r);
      const band = (ax: number, ay: number, bx: number, by: number) => { const L = Math.hypot(bx - ax, by - ay); for (let t = 0; t <= 1; t += 0.5 / Math.max(1, L)) { const sx = ax + (bx - ax) * t, sy = ay + (by - ay) * t; for (let dy = -R2; dy <= R2; dy += 1) for (let dx = -R2; dx <= R2; dx += 1) { const X = Math.round(sx) + dx, Y = Math.round(sy) + dy; if (X < 0 || Y < 0 || X >= W || Y >= H || Math.hypot(X - sx, Y - sy) > r) continue; otherNear[Y * W + X] = 1; anyX = true; } } };
      for (let i1 = 0; i1 < ends.length; i1 += 1) for (let i2 = i1 + 1; i2 < ends.length; i2 += 1) { const A = ends[i1], B = ends[i2], vx = B.x - A.x, vy = B.y - A.y, L = Math.hypot(vx, vy); if (L < 2 || L > 8 * lw + 20) continue;
        // (the two pieces must face each other, each pointing away from the crossing: one line going on)
        if (-(A.ux * vx + A.uy * vy) / L < 0.8 || (B.ux * vx + B.uy * vy) / L < 0.8) continue; band(A.x, A.y, B.x, B.y); } }
    // (and the thing's OWN band straight through the crossing: its ink there is its own, wherever the thinning put it)
    const thingNear = new Uint8Array(anyX ? W * H : 0);
    if (anyX) { let u = map.roots[c.root].node; const r = lw * 0.5 + 1, R2 = Math.ceil(r);
      for (const st of c.steps) { const E = map.edges[st.e]; u = st.fwd ? E.b : E.a; if (!cross.has(-1 - u)) continue; const at = st.d0 + E.len, p1 = pointAt(map, c, at - 2 * lw - 2), p2 = pointAt(map, c, Math.min(c.len, at + 2 * lw + 2)); if (!p1 || !p2) continue;
        const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]); for (let t = 0; t <= 1; t += 0.5 / Math.max(1, L)) { const sx = p1[0] + (p2[0] - p1[0]) * t, sy = p1[1] + (p2[1] - p1[1]) * t; for (let dy = -R2; dy <= R2; dy += 1) for (let dx = -R2; dx <= R2; dx += 1) { const X = Math.round(sx) + dx, Y = Math.round(sy) + dy; if (X < 0 || Y < 0 || X >= W || Y >= H || Math.hypot(X - sx, Y - sy) > r) continue; thingNear[Y * W + X] = 1; } } } }
    for (let j = 0; j < ink.q.length; j += 1) { const q = ink.q[j], o = ink.own[j], solid = ink.v[j] === 255;
      if (solid && inHead(q)) { keepM[q] = 1; continue; }
      if (anyX && otherNear[q]) { if (solid) keepM[q] = 1; continue; }
      if (anyX && thingNear[q]) { add(q); continue; }
      if (cross.has(o) || (startNode >= 0 && o === -1 - startNode && startNode !== map.roots[c.root].node)) { if (solid) keepM[q] = 1; continue; }
      if (t(j)) { if (solid || ink.d[j] <= softD) add(q); }
      else if (solid) keepM[q] = 1; }
    // (a stretch that ends short of where it should, with soft ink beyond: a fast hand drawn as a smear - the smear hanging on its end is it)
    if (ad.toEnd && c.len < ad.geN * c.R - 4) { const endD = Math.min(4 * c.R, ad.geN * c.R - c.len + lw * 2); const nd = c.endNode;
      for (let j = 0; j < ink.q.length; j += 1) if (ink.v[j] < 255 && ink.own[j] === -1 - nd && ink.d[j] <= endD) add(ink.q[j]); }
  }
  // (on his own frame: what he stroked is his, whatever line it sits on, except another line's solid ink under his brush)
  if (inStroke && i === brain.own) for (let j = 0; j < ink.q.length; j += 1) { const q = ink.q[j]; if (M[q] || keepM[q]) continue; if (ink.v[j] < 255 && inStroke(q % W, (q / W) | 0)) add(q); }
  if (n < 6) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) m[y * w + x] = M[(y0 + y) * W + x0 + x];
  const hm: HalfMask = { x0, y0, w, h, m, count: n, tight: true };
  { const E = 8, kx0 = Math.max(0, x0 - E), ky0 = Math.max(0, y0 - E), kx1 = Math.min(W - 1, x1 + E), ky1 = Math.min(H - 1, y1 + E), kw = kx1 - kx0 + 1, kh = ky1 - ky0 + 1, km = new Uint8Array(kw * kh); let any = false;
    for (let y = 0; y < kh; y += 1) for (let x = 0; x < kw; x += 1) if (keepM[(ky0 + y) * W + kx0 + x]) { km[y * kw + x] = 1; any = true; }
    if (any) hm.keep = { x0: kx0, y0: ky0, w: kw, h: kh, m: km }; }
  return hm;
}

// ------------------------------------------------------------------------------------------------------------------------------
// THE WHOLE THING
const mapCache = keep("graph maps", () => new Map<string, { maps: (FrameMap | null)[] }>());
/** read every frame into its map (once per animation; kept) */
export async function mapsOf(key: string, count: number, load: (i: number) => Promise<Half>, drawingFor?: (f: Half) => Uint8Array | null): Promise<FrameMap[]> {
  let c = mapCache.get(key); if (!c) { c = { maps: new Array(count).fill(null) }; mapCache.clear(); mapCache.set(key, c); }
  // (frames read 4 at a time - reading waits on the disk, the map on the processor)
  const todo: number[] = []; for (let i = 0; i < count; i += 1) if (!c.maps[i]) todo.push(i);
  let next = 0; const ahead = new Map<number, Promise<Half>>(); const want = (k: number) => { if (k < todo.length && !ahead.has(k)) ahead.set(k, load(todo[k])); };
  for (; next < todo.length; next += 1) { for (let k = next; k < next + 4; k += 1) want(k); const f = await ahead.get(next)!; ahead.delete(next); c.maps[todo[next]] = mapOf(f, drawingFor ? drawingFor(f) : null); }
  return c.maps as FrameMap[];
}

export type BrainTrack = { masks: Map<number, HalfMask>; lost: Set<number>; unsure: Set<number> };
export function brainOf(maps: FrameMap[], own: number, inStroke: (x: number, y: number) => boolean): Brain | null {
  const a = addressOf(maps[own], inStroke); if (!a) return null;
  const cands = maps.map((m) => candsOn(m, a.ad));
  return { maps, ad: a.ad, own, ownWalk: a.walk, ownRoot: a.root, cands, pins: new Map() };
}
export function brainRun(brain: Brain, inStroke?: (x: number, y: number) => boolean): BrainTrack {
  const { pick, margin } = link(brain), masks = new Map<number, HalfMask>(), lost = new Set<number>(), unsure = new Set<number>();
  for (let i = 0; i < brain.maps.length; i += 1) {
    if (pick[i] < 0) { if (margin[i] < 0.12 && !brain.pins.has(i) && i !== brain.own) unsure.add(i); else lost.add(i); continue; }
    // (a pick that does not look enough like his thing is not trusted: that frame is left as it is - never a wrong change)
    if (i !== brain.own && !brain.pins.has(i) && brain.cands[i][pick[i]].em > +(process.env.GT_EMMAX ?? 9)) { unsure.add(i); continue; }
    const m = maskOf(brain, i, pick[i], inStroke); if (!m) { lost.add(i); continue; }
    if (margin[i] < 0.12 && !brain.pins.has(i) && i !== brain.own && !process.env.GT_ALL) { unsure.add(i); continue; }
    masks.set(i, m); }
  if (process.env.GT_MARGIN) console.log("margins", Array.from(margin).map((m, i) => `${i}:${m.toFixed(2)}`).join(" "));
  return { masks, lost, unsure };
}

// (test hooks)
export const candsOnX = candsOn, stretchOfX = stretchOf, walksOfX = walksOf, candOfX = candOf;
