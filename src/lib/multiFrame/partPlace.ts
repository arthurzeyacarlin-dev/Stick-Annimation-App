// (SPEC-0034 pieces 1+2, Nov 30 18:25) A PART = A PLACE ON A WHOLE THING - for any thing: a dragon's tail, a T-Rex's arm, a car's
// door, a basketball player's hand. What he paints is the thing. When it is only a part of a bigger thing, the WHOLE thing is
// followed by the brain (it follows wholes well), and on every frame the part is rebuilt from THAT frame's whole: "everything within
// the same distance ALONG THE BODY from the same tip" - never copied from its own last guess, so it cannot slide onto the hip.
// Not clear on a frame -> null (that frame is left alone, grey). Pure pixel math, no AI.
import type { Half, HalfMask, Seg } from "./pieceTrack.ts";

function bfs(mask: Uint8Array, w: number, h: number, starts: number[]): Int32Array {
  const d = new Int32Array(w * h).fill(-1), Q = new Int32Array(w * h); let n = 0, head = 0;
  for (const s of starts) if (mask[s] && d[s] < 0) { d[s] = 0; Q[n++] = s; }
  while (head < n) { const p = Q[head++], x = p % w, y = (p / w) | 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (mask[q] && d[q] < 0) { d[q] = d[p] + 1; Q[n++] = q; } } }
  return d;
}
function climb(dc: Int32Array, mask: Uint8Array, w: number, h: number, from: number): number {
  let tip = from;
  for (let it = 0; it < 300; it += 1) { let b = tip; const x = tip % w, y = (tip / w) | 0;
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (mask[q] && dc[q] > dc[b]) b = q; }
    if (b === tip) break; tip = b; }
  return tip;
}
export const toBox = (full: Uint8Array, w: number, h: number): HalfMask | null => {
  let x0 = w, y0 = h, x1 = -1, y1 = -1, count = 0;
  for (let q = 0; q < full.length; q += 1) if (full[q]) { const x = q % w, y = (q / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; count += 1; }
  if (!count) return null;
  const mw = x1 - x0 + 1, mh = y1 - y0 + 1, m = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y += 1) for (let x = 0; x < mw; x += 1) m[y * mw + x] = full[(y0 + y) * w + x0 + x];
  return { x0, y0, w: mw, h: mh, m, count };
};
const toFull = (hm: HalfMask, w: number, h: number): Uint8Array => { const f = new Uint8Array(w * h); for (let y = 0; y < hm.h; y += 1) for (let x = 0; x < hm.w; x += 1) if (hm.m[y * hm.w + x]) { const X = hm.x0 + x, Y = hm.y0 + y; if (X >= 0 && Y >= 0 && X < w && Y < h) f[Y * w + X] = 1; } return f; };
const centreOf = (m: Uint8Array, w: number): [number, number] => { let x = 0, y = 0, n = 0; for (let q = 0; q < m.length; q += 1) if (m[q]) { x += q % w; y += (q / w) | 0; n += 1; } return n ? [x / n, y / n] : [0, 0]; };
const fromMiddle = (m: Uint8Array, w: number, h: number): Int32Array => { const [cx, cy] = centreOf(m, w); let mid = -1, md = Infinity; for (let q = 0; q < m.length; q += 1) if (m[q]) { const d = (q % w - cx) ** 2 + (((q / w) | 0) - cy) ** 2; if (d < md) { md = d; mid = q; } } return bfs(m, w, h, [mid]); };

function cutPart(whole: Uint8Array, w: number, h: number, dc: Int32Array, tip: number, L: number, K: number): { part: Uint8Array; n: number } {
  const dt = bfs(whole, w, h, [tip]), ok = new Uint8Array(w * h), cut = dc[tip] - K;
  for (let q = 0; q < ok.length; q += 1) if (whole[q] && dt[q] >= 0 && dt[q] <= L && dc[q] >= cut) ok[q] = 1;
  const r = bfs(ok, w, h, [tip]), part = new Uint8Array(w * h); let n = 0; for (let q = 0; q < part.length; q += 1) if (r[q] >= 0) { part[q] = 1; n += 1; }
  return { part, n };
}

export type PartModel = { whole: HalfMask; part: HalfMask; L: number; tip: number; size: number; K: number };

/** On HIS frame: the WHOLE thing his stroke is on (the pieces his stroke lies on and the pieces joined to them in close colours -
 *  never the big background pieces: ground, sky, a wall) and whether his stroke is only a PART of it. Null = he painted the whole
 *  thing (or nothing clear): the brain follows it as it is. */
export function partOnOwn(f: Half, s: Seg, inStroke: (x: number, y: number) => boolean): PartModel | null {
  const w = f.w, h = f.h, N = w * h, dbg = (...a: unknown[]) => { if (process.env.PART_DEBUG) console.log("partOnOwn", ...a); };
  // (pieces within 14 px of the picture's edge - frames can have a thin border of their own)
  const B = 14, edge = new Uint8Array(s.n);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (x < B || y < B || x >= w - B || y >= h - B) edge[s.lab[y * w + x]] = 1;
  // (background: what reaches the picture's edge - ground, sky, bushes, walls - or is huge)
  const isBack = (l: number) => s.cnt[l] > 0.3 * N || (edge[l] === 1 && s.cnt[l] > 40);
  const hit = new Map<number, number>(); let all = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (inStroke(x, y)) { const l = s.lab[y * w + x]; if (isBack(l)) continue; all += 1; hit.set(l, (hit.get(l) ?? 0) + 1); }
  if (all < 12) return null;
  const take = new Uint8Array(s.n), col: [number, number, number][] = [];
  for (const [l, n] of hit) if (n >= 0.3 * s.cnt[l] || n >= 0.1 * all) { take[l] = 1; col.push([s.r[l], s.g[l], s.b[l]]); }
  if (!col.length) return null;
  const near = (l: number) => col.some((c) => Math.abs(s.r[l] - c[0]) + Math.abs(s.g[l] - c[1]) + Math.abs(s.b[l] - c[2]) < 60);
  let area = 0; for (let l = 0; l < s.n; l += 1) if (take[l]) area += s.cnt[l];
  // (speed, Nov 30 21:59: which pieces touch which - read ONCE, then a walk over the pieces; the same pieces as scanning the picture
  // again and again until nothing new joins)
  const adj = new Map<number, Set<number>>(), link = (p2: number, q2: number) => { if (p2 === q2) return; let e = adj.get(p2); if (!e) { e = new Set(); adj.set(p2, e); } e.add(q2); };
  for (let q = 0; q < N; q += 1) { const l = s.lab[q], x = q % w; if (x < w - 1) { const r = s.lab[q + 1]; if (r !== l) { link(l, r); link(r, l); } } if (q < N - w) { const d = s.lab[q + w]; if (d !== l) { link(l, d); link(d, l); } } }
  const queue: number[] = []; for (let l = 0; l < s.n; l += 1) if (take[l]) queue.push(l);
  for (let k2 = 0; k2 < queue.length && area < 0.3 * N; k2 += 1) for (const k of adj.get(queue[k2]) ?? []) if (!take[k] && !isBack(k) && near(k)) { take[k] = 1; area += s.cnt[k]; queue.push(k); }
  if (area >= 0.3 * N) { dbg("whole too big", area); return null; }
  const whole = new Uint8Array(N); for (let q = 0; q < N; q += 1) if (take[s.lab[q]]) whole[q] = 1;
  // (a thing has a BODY: what joins it only through a thin line - an outline running off to a bush, the horizon - is not it. The
  // body = what is left after shaving 2 px off every side, joined to his stroke; then the shaved rim of that body comes back)
  const shaved = new Uint8Array(N);
  for (let y = 2; y < h - 2; y += 1) for (let x = 2; x < w - 2; x += 1) { const q = y * w + x; if (!whole[q]) continue; let ok = true; for (let dy = -2; dy <= 2 && ok; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (!whole[q + dy * w + dx]) { ok = false; break; } if (ok) shaved[q] = 1; }
  const seeds: number[] = []; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (shaved[y * w + x] && inStroke(x, y)) seeds.push(y * w + x);
  const body = bfs(shaved, w, h, seeds), keep = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) if (body[q] >= 0) { const x = q % w, y = (q / w) | 0; for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && whole[Y * w + X]) keep[Y * w + X] = 1; } }
  for (let q = 0; q < N; q += 1) whole[q] = keep[q];
  { const seeds2: number[] = []; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (whole[y * w + x] && inStroke(x, y)) seeds2.push(y * w + x);
    const reach = bfs(whole, w, h, seeds2); for (let q = 0; q < N; q += 1) if (reach[q] < 0) whole[q] = 0; }
  let wc = 0, inS = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (whole[q]) { wc += 1; if (inStroke(x, y)) inS += 1; } }
  dbg({ all, whole: wc, strokeOnWhole: inS });
  if (inS >= 0.5 * wc) return null;
  const dc = fromMiddle(whole, w, h);
  let best = -1, start = -1; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (whole[q] && inStroke(x, y) && dc[q] > best) { best = dc[q]; start = q; } }
  if (start < 0) return null;
  const tip = climb(dc, whole, w, h, start), dt = bfs(whole, w, h, [tip]);
  let L = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (whole[q] && inStroke(x, y) && dt[q] > L) L = dt[q]; }
  // (the cut: where his stroke starts, counted from the tip's distance to the middle - so a leg joined next to a tail is not the tail)
  const ds: number[] = []; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (whole[q] && inStroke(x, y) && dc[q] >= 0) ds.push(dc[q]); }
  ds.sort((a2, b2) => a2 - b2); const K = Math.max(3, dc[tip] - ds[Math.floor(ds.length * 0.05)]);
  const cp = cutPart(whole, w, h, dc, tip, L, K), part = cp.part; let pc = 0, pin = 0; for (let q = 0; q < N; q += 1) if (part[q]) { pc += 1; if (inStroke(q % w, (q / w) | 0)) pin += 1; }
  dbg({ L, part: pc, partInStroke: pin });
  // (his stroke mostly on that end, and that end not much bigger than what he stroked: a brush does not cover the full width)
  // (and a PART is the smaller share of its body - a stroke over most of a disc is the disc, not a part of it)
  if (L < 3 || pin < 0.6 * inS || pc > 4 * Math.max(pin, 1) || pc > 0.5 * wc) return null;
  // (only a part the SAME colours as the rest of its body needs this: a part with colours of its own - a red frisbee in a hand, a
  // yellow horn - is known by them, and the brain already follows it)
  { const bins = new Map<number, number>(); let pn = 0, rest = 0, same = 0;
    const bin = (q: number) => ((f.rgb[q * 3] >> 5) << 6) | ((f.rgb[q * 3 + 1] >> 5) << 3) | (f.rgb[q * 3 + 2] >> 5);
    for (let q = 0; q < N; q += 1) if (part[q]) { const b = bin(q); bins.set(b, (bins.get(b) ?? 0) + 1); pn += 1; }
    const main = new Set([...bins.entries()].filter(([, n]) => n >= 0.1 * pn).map(([b]) => b));
    for (let q = 0; q < N; q += 1) if (whole[q] && !part[q]) { rest += 1; if (main.has(bin(q))) same += 1; }
    dbg({ restOfBody: rest, sameColours: same });
    if (!rest || same < 0.05 * rest) return null; }
  const pm = toBox(part, w, h), wm = toBox(whole, w, h); if (!pm || !wm) return null;
  return { whole: wm, part: pm, L, tip, size: pc, K };
}

/** The part on a frame, from that frame's WHOLE thing (as the brain found it) and where the tip was going. Null = not sure. */
export function partOnFrame(model: PartModel, wholeHM: HalfMask, w: number, h: number, prevWhole: HalfMask, prevTip: number, miss: number, avoid = -1): { part: HalfMask; tip: number } | null {
  const whole = toFull(wholeHM, w, h), pw = toFull(prevWhole, w, h);
  const [cx, cy] = centreOf(whole, w), [qx, qy] = centreOf(pw, w);
  const dc = fromMiddle(whole, w, h), px = (prevTip % w) + (cx - qx), py = ((prevTip / w) | 0) + (cy - qy), R = 40 + 15 * miss;
  let best = -1, start = -1;
  const ax = avoid >= 0 ? avoid % w : -1e9, ay = avoid >= 0 ? (avoid / w) | 0 : -1e9;
  for (let y = Math.max(0, Math.round(py - R)); y < Math.min(h, py + R); y += 1) for (let x = Math.max(0, Math.round(px - R)); x < Math.min(w, px + R); x += 1) { const q = y * w + x; if (whole[q] && dc[q] > best && Math.hypot(x - ax, y - ay) > 12) { best = dc[q]; start = q; } }
  if (start < 0) return null;
  const tip = climb(dc, whole, w, h, start);
  // ("not that": a tip he moved the box away from is never taken again here)
  if (avoid >= 0 && Math.hypot((tip % w) - ax, ((tip / w) | 0) - ay) <= 12) return null;
  if (Math.hypot((tip % w) - px, ((tip / w) | 0) - py) > R) return null;
  const { part, n } = cutPart(whole, w, h, dc, tip, model.L, model.K);
  if (n < 0.4 * model.size || n > 2.5 * model.size) return null;
  const pm = toBox(part, w, h); return pm ? { part: pm, tip } : null;
}

/** HIS DRAG on a part (SPEC-0034 piece 3): on frame `at` the part is the end of the whole whose part lies nearest his box's middle
 *  (cx, cy) - "HERE" - and the tip it had there before is "NOT THAT". The part is rebuilt from there both ways over first..last from
 *  each frame's whole. Returns the frames it is sure of. */
export function partFromDrag(model: PartModel, wholes: Map<number, HalfMask>, w: number, h: number, at: number, cx: number, cy: number, wrongTips: Map<number, number>, first: number, last: number): Map<number, HalfMask> {
  const out = new Map<number, HalfMask>(), W0 = wholes.get(at); if (!W0) return out;
  const whole = toFull(W0, w, h), dc = fromMiddle(whole, w, h), R = 60;
  // candidate tips: the ends of the body near his box
  const tips = new Set<number>();
  for (let y = Math.max(0, Math.round(cy - R)); y < Math.min(h, cy + R); y += 4) for (let x = Math.max(0, Math.round(cx - R)); x < Math.min(w, cx + R); x += 4) { const q = y * w + x; if (whole[q]) tips.add(climb(dc, whole, w, h, q)); }
  let bestTip = -1, bestD = Infinity, bestPart: HalfMask | null = null;
  for (const t of tips) {
    const { part, n } = cutPart(whole, w, h, dc, t, model.L, model.K); let sx = 0, sy = 0;
    for (let q = 0; q < part.length; q += 1) if (part[q]) { sx += q % w; sy += (q / w) | 0; }
    if (n < 0.4 * model.size || n > 2.5 * model.size) continue;
    const d = Math.hypot(sx / n - cx, sy / n - cy); if (d < bestD) { bestD = d; bestTip = t; bestPart = toBox(part, w, h); }
  }
  if (bestTip < 0 || !bestPart) return out;
  out.set(at, bestPart);
  for (const dir of [1, -1]) {
    let prevW = W0, prevTip = bestTip, miss = 0;
    for (let i = at + dir; i >= first && i <= last; i += dir) {
      const Wi = wholes.get(i); if (!Wi) { miss += 1; if (miss > 6) break; continue; }
      const got = partOnFrame(model, Wi, w, h, prevW, prevTip, miss, wrongTips.get(i) ?? -1);
      if (!got) { miss += 1; if (miss > 6) break; continue; }
      out.set(i, got.part); prevW = Wi; prevTip = got.tip; miss = 0;
    }
  }
  return out;
}
