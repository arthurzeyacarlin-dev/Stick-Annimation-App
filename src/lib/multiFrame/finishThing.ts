// (Dec 5, Fable "thing first" 3e; the PM's own test: a whole stick figure filled red, the TIP of the raised arm stayed black on ~20 pictures.)
// Meta's answer is only as exact as its grid (4 half pixels at size 1024) and it cuts the thin end off an arm. Meta says WHICH thing; the
// drawing itself says where it ends. On each picture the mask is FINISHED along the thing's own colour: bits of that colour that touch the
// mask are added, smallest first, as long as the thing does not get bigger than it was on the picture before (so the ground line a foot
// stands on, or another same-colour thing it bumps into, is never swallowed). A bit that runs on out of the area round the thing is
// something else and stays out. No fixed pixel distance: the limits are the thing's own size and Meta's own grid.
import type { Half, HalfMask } from "./pieceTrack.ts";

const isPaper = (r: number, g: number, b: number) => r > 235 && g > 235 && b > 235;

/** the thing's own colour on a picture: the middle value of its non-paper pixels under the mask */
export function thingColour(p: Half, m: HalfMask): [number, number, number] | null {
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) {
    if (!m.m[y * m.w + x]) continue; const X = m.x0 + x, Y = m.y0 + y; if (X < 0 || Y < 0 || X >= p.w || Y >= p.h) continue;
    const q = 3 * (Y * p.w + X), r = p.rgb[q], g = p.rgb[q + 1], b = p.rgb[q + 2]; if (isPaper(r, g, b)) continue; rs.push(r); gs.push(g); bs.push(b);
  }
  if (rs.length < 12) return null;
  const mid = (a: number[]) => a.sort((u, v) => u - v)[a.length >> 1];
  return [mid(rs), mid(gs), mid(bs)];
}
const near = (p: Half, i: number, c: readonly number[]) => Math.max(Math.abs(p.rgb[3 * i] - c[0]), Math.abs(p.rgb[3 * i + 1] - c[1]), Math.abs(p.rgb[3 * i + 2] - c[2])) <= 60;

/** how many of the thing's own-colour pixels lie under the mask (its size, in drawn pixels) */
export function inkUnder(p: Half, m: HalfMask, c: readonly number[]): number {
  let n = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; const X = m.x0 + x, Y = m.y0 + y; if (X < 0 || Y < 0 || X >= p.w || Y >= p.h) continue; if (near(p, Y * p.w + X, c)) n += 1; }
  return n;
}

/** the mask with the left-out bits of the thing added (budget = how many own-colour pixels it may still gain) */
/** (Dec 5, found in Chrome: "Take the whole thing off" on a solid black head left a thick black RING on many pictures) Meta's answer lies a
 *  grid cell or two inside a big round thing's drawn edge. That rim - the thing's own colour, within two grid cells of the mask, going
 *  MOST of the way round it - is the thing's own edge (like its soft edge), whatever the size budget: an arm or the neck only touches it
 *  at a point or two and never goes round. -> the mask with its rim, and how many pixels were added */
export function rimOf(p: Half, m: HalfMask, c: readonly number[], grain: number, not?: HalfMask): { mask: HalfMask; added: number } {
  if (!m.count) return { mask: m, added: 0 };
  const B = 2 * Math.max(1, grain), X0 = Math.max(0, m.x0 - B - 1), Y0 = Math.max(0, m.y0 - B - 1), X1 = Math.min(p.w - 1, m.x0 + m.w + B), Y1 = Math.min(p.h - 1, m.y0 + m.h + B);
  const W = X1 - X0 + 1, H = Y1 - Y0 + 1; if (W <= 0 || H <= 0) return { mask: m, added: 0 };
  const inM = new Uint8Array(W * H); let sx = 0, sy = 0, n = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; const X = m.x0 + x - X0, Y = m.y0 + y - Y0; if (X >= 0 && Y >= 0 && X < W && Y < H) { inM[Y * W + X] = 1; sx += X; sy += Y; n += 1; } }
  if (n < 30) return { mask: m, added: 0 };
  const ban = new Uint8Array(W * H); if (not) for (let y = 0; y < not.h; y += 1) for (let x = 0; x < not.w; x += 1) { if (!not.m[y * not.w + x]) continue; const X = not.x0 + x - X0, Y = not.y0 + y - Y0; if (X >= 0 && Y >= 0 && X < W && Y < H) ban[Y * W + X] = 1; }
  // (Dec 5, found in Chrome: Meta took a solid head's own black rim for "the thing next door" and kept it apart - "mask + other". A thing
  // next door (a hat) lies on ONE side; what goes round most of the thing, right at its edge, is its own rim: then it is not kept apart)
  { const cx0 = (() => { let a = 0, b = 0, k = 0; for (let q = 0; q < W * H; q += 1) if (inM[q]) { a += q % W; b += (q / W) | 0; k += 1; } return [a / Math.max(1, k), b / Math.max(1, k), k]; })();
    const near0 = new Uint8Array(W * H); let fr: number[] = []; for (let q = 0; q < W * H; q += 1) if (inM[q]) fr.push(q);
    for (let d = 1; d <= B && fr.length; d += 1) { const nx: number[] = []; for (const q of fr) { const x = q % W, y = (q / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const o = yy * W + xx; if (inM[o] || near0[o]) continue; near0[o] = 1; nx.push(o); } } fr = nx; }
    const bb = new Uint8Array(36); for (let q = 0; q < W * H; q += 1) if (near0[q] && ban[q]) bb[Math.floor(((Math.atan2(((q / W) | 0) - cx0[1], (q % W) - cx0[0]) + Math.PI) / (2 * Math.PI)) * 36) % 36] = 1;
    if (bb.reduce((a, v) => a + v, 0) >= 20) ban.fill(0); }
  // (out from the mask through its own colour only, at most B steps)
  const dist = new Uint8Array(W * H).fill(255); let ring: number[] = [];
  for (let k = 0; k < W * H; k += 1) if (inM[k]) dist[k] = 0;
  let front: number[] = []; for (let k = 0; k < W * H; k += 1) if (inM[k]) front.push(k);
  for (let d = 1; d <= B && front.length; d += 1) { const next: number[] = [];
    for (const k of front) { const x = k % W, y = (k / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const o = yy * W + xx; if (dist[o] !== 255 || ban[o] || !near(p, (Y0 + yy) * p.w + X0 + xx, c)) continue; dist[o] = d; next.push(o); ring.push(o); } }
    front = next; }
  if (ring.length < 12) return { mask: m, added: 0 };
  // (does it go round? 36 directions from the mask's middle)
  const cx = sx / n, cy = sy / n, bins = new Uint8Array(36); for (const k of ring) bins[Math.floor(((Math.atan2(((k / W) | 0) - cy, (k % W) - cx) + Math.PI) / (2 * Math.PI)) * 36) % 36] = 1;
  if (bins.reduce((a, v) => a + v, 0) < 26) return { mask: m, added: 0 };
  for (const k of ring) inM[k] = 1;
  let count = 0; for (let k = 0; k < W * H; k += 1) count += inM[k];
  return { mask: { ...m, x0: X0, y0: Y0, w: W, h: H, m: inM, count }, added: ring.length };
}

export function finishThing(p: Half, m: HalfMask, c: readonly number[], budget: number, grain: number, not?: HalfMask): { mask: HalfMask; added: number } {
  { const r = rimOf(p, m, c, grain, not); if (r.added) { const more = finishThing(p, r.mask, c, budget, grain, not); return { mask: more.mask, added: r.added + more.added }; } }
  if (budget <= 0 || !m.count) return { mask: m, added: 0 };
  const R = 6 * Math.max(1, grain), X0 = Math.max(0, m.x0 - R), Y0 = Math.max(0, m.y0 - R), X1 = Math.min(p.w - 1, m.x0 + m.w - 1 + R), Y1 = Math.min(p.h - 1, m.y0 + m.h - 1 + R);
  const W = X1 - X0 + 1, H = Y1 - Y0 + 1; if (W <= 0 || H <= 0) return { mask: m, added: 0 };
  const inM = new Uint8Array(W * H);
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; const X = m.x0 + x - X0, Y = m.y0 + y - Y0; if (X >= 0 && Y >= 0 && X < W && Y < H) inM[Y * W + X] = 1; }
  const own = new Uint8Array(W * H);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const k = y * W + x; if (!inM[k] && near(p, (Y0 + y) * p.w + X0 + x, c)) own[k] = 1; }
  // (Dec 5) what Meta gave to a thing next door (his hat touching the head) is never added back
  if (not) for (let y = 0; y < not.h; y += 1) for (let x = 0; x < not.w; x += 1) { if (!not.m[y * not.w + x]) continue; const X = not.x0 + x - X0, Y = not.y0 + y - Y0; if (X >= 0 && Y >= 0 && X < W && Y < H) own[Y * W + X] = 0; }
  const lab = new Int32Array(W * H); const bits: { px: number[]; touch: boolean; edge: boolean }[] = [];
  for (let s = 0; s < W * H; s += 1) {
    if (!own[s] || lab[s]) continue; const id = bits.length + 1, px: number[] = [], st = [s]; lab[s] = id; let touch = false, edge = false;
    while (st.length) { const k = st.pop()!; px.push(k); const x = k % W, y = (k / W) | 0;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;   // (it runs on out of the area round the thing: something else)
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const o = yy * W + xx;
        if (inM[o]) touch = true; else if (own[o] && !lab[o]) { lab[o] = id; st.push(o); } } }
    bits.push({ px, touch, edge });
  }
  let added = 0; const take = bits.filter((b) => b.touch && !b.edge).sort((a, b) => a.px.length - b.px.length);
  for (const b of take) { if (added + b.px.length > budget) break; for (const k of b.px) inM[k] = 1; added += b.px.length; }
  if (!added) return { mask: m, added: 0 };
  let count = 0; for (let k = 0; k < W * H; k += 1) count += inM[k];
  return { mask: { ...m, x0: X0, y0: Y0, w: W, h: H, m: inM, count }, added };
}

/** every picture's mask finished, walking out from his picture both ways: the size it may reach is what it had on the picture before
 *  (his own picture is exact) plus one grid band. -> how many own-colour pixels were added in all */
export async function finishAll(read: (i: number) => Promise<Half>, count: number, own: number, st: Map<number, HalfMask>, ownMask: HalfMask, grain: number, others?: Map<number, HalfMask>): Promise<number> {
  const p0 = await read(own), c = thingColour(p0, ownMask); if (!c) return 0;
  // (his own picture: its rim too - Meta's grid cuts it there as well)
  let total = 0; { const m0 = st.get(own); if (m0) { const r = rimOf(p0, m0, c, grain, others?.get(own)); if (r.added) { st.set(own, r.mask); total += r.added; } } }
  const start = inkUnder(p0, st.get(own) ?? ownMask, c);
  for (const dir of [1, -1]) {
    let ref = start;
    for (let i = own + dir; i >= 0 && i < count; i += dir) {
      const m = st.get(i); if (!m) continue;
      const p = await read(i), cur = inkUnder(p, m, c), budget = Math.round(ref * 1.03 + 4 * grain * grain) - cur;
      const r = finishThing(p, m, c, budget, grain, others?.get(i));
      if (r.added) { st.set(i, r.mask); total += r.added; }
      ref = cur + r.added;
    }
  }
  return total;
}
