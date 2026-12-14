/** (Dec 11 15:12, Arthur's red glove hitting the black bag: "the punching gloves look kind of weird when they hit the bag and make contact")
 *  WHERE THE THING TOUCHES MORE OF ITS OWN COLOUR (a black glove pressed on a black bag, a black glove over a black head), nothing in the
 *  picture tells where it ends: Meta's outline is cut along the other thing's edge - a straight cut through the glove, half of it red - and
 *  a sliver of the other thing joins it (red down the bag's edge). On such a picture the thing's FULL SHAPE is taken from the nearest
 *  picture where it is free, laid where its seen part fits best (never over paper it cannot be on), and only the pixels of the thing's own
 *  colour under it are added; what lies far outside that shape is the other thing, left out. MF_CONTACT=0: as before. */
import type { HalfMask } from "./pieceTrack.ts";

type Half = { w: number; h: number; rgb: Uint8Array | Uint8ClampedArray };

const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1] ?? 0; };

export async function contactFill(masks: Map<number, HalfMask>, read: (i: number) => Promise<Half>, own: number): Promise<number[]> {
  if (!process.env.MF_CONTACT || process.env.MF_CONTACT === "0") return [];   // (15:15: OFF by default - neither way fixed his glove yet; MF_CONTACT=sliver / shape to try)   // (15:14: the shape way cut the wrong side of his glove on 44, 81, 82 - only with MF_CONTACT=shape now)
  const keys = [...masks.keys()].sort((a, b) => a - b), fixed: number[] = [], R = 8, S = 24;
  for (const k of keys) {
    if (k === own) continue;
    const mk = masks.get(k)!; const near = keys.filter((j) => j !== k && Math.abs(j - k) <= R).map((j) => masks.get(j)!.count);
    if (near.length < 3) continue; const med = median(near);
    if (mk.count >= 0.85 * med || mk.count < 0.25 * med) continue;
    // (the nearest picture where it is its full size)
    let j = -1; for (let d = 1; d <= R && j < 0; d += 1) for (const c of [k - d, k + d]) { const m = masks.get(c); if (j < 0 && m && m.count >= 0.92 * med && m.count <= 1.3 * med) j = c; }
    if (j < 0) continue;
    const mj = masks.get(j)!, h = await read(k).catch(() => null); if (!h) continue;
    const W = h.w, H = h.h, rgb = h.rgb, at = (m: HalfMask, x: number, y: number) => x >= m.x0 && y >= m.y0 && x < m.x0 + m.w && y < m.y0 + m.h && m.m[(y - m.y0) * m.w + (x - m.x0)] === 1;
    // (the thing's own colour on this picture: the middle colour of what Meta holds)
    const rs: number[] = [], gs: number[] = [], bs: number[] = [];
    for (let y = 0; y < mk.h; y += 2) for (let x = 0; x < mk.w; x += 2) { if (!mk.m[y * mk.w + x]) continue; const X = mk.x0 + x, Y = mk.y0 + y; if (X >= W || Y >= H) continue; const q = 3 * (Y * W + X); rs.push(rgb[q]); gs.push(rgb[q + 1]); bs.push(rgb[q + 2]); }
    if (rs.length < 10) continue; const c0 = [median(rs), median(gs), median(bs)];
    const kind = (X: number, Y: number): number => { if (X < 0 || Y < 0 || X >= W || Y >= H) return 2; const q = 3 * (Y * W + X), r = rgb[q], g = rgb[q + 1], b = rgb[q + 2];
      if (Math.abs(r - c0[0]) + Math.abs(g - c0[1]) + Math.abs(b - c0[2]) <= 90) return 1; return r + g + b >= 600 ? 2 : 0; };   // 1 its colour, 2 paper / off the picture, 0 another colour
    // (15:16, the second way - the one ON by default: MF_CONTACT=sliver) THIN STRIPS ALONG THE OTHER THING: the outline opened by 2 px
    // (what a 4-px-wide strip is, at full size); a thick thing keeps 80% of itself; what the opening took that touches more of its own colour
    // outside the outline - the strip of bag edge - is cut. A thin line (a stick arm) keeps under 80%: it is left alone.
    if (process.env.MF_CONTACT !== "shape") { const w = mk.w, hh = mk.h, inM = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < hh && mk.m[y * w + x] === 1;
      const er = new Uint8Array(w * hh); for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { let all = inM(x, y); for (let j2 = -2; all && j2 <= 2; j2 += 1) for (let i2 = -2; all && i2 <= 2; i2 += 1) if (!inM(x + i2, y + j2)) all = false; if (all) er[y * w + x] = 1; }
      const op = new Uint8Array(w * hh); let kept = 0; for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { if (!mk.m[y * w + x]) continue; let any = false; for (let j2 = -2; !any && j2 <= 2; j2 += 1) for (let i2 = -2; !any && i2 <= 2; i2 += 1) { const X = x + i2, Y = y + j2; if (X >= 0 && Y >= 0 && X < w && Y < hh && er[Y * w + X]) any = true; } if (any) { op[y * w + x] = 1; kept += 1; } }
      if (kept < 0.8 * mk.count) continue;
      // (the strips the opening took, in pieces; a piece goes when it touches its own colour outside the outline)
      const m = new Uint8Array(mk.m), lab = new Int32Array(w * hh).fill(-1); let cut = 0;
      for (let q0 = 0; q0 < w * hh; q0 += 1) { if (!mk.m[q0] || op[q0] || lab[q0] >= 0) continue; const st = [q0], piece: number[] = []; lab[q0] = q0; let touches = false;
        while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; piece.push(q);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (inM(X, Y)) { const r = Y * w + X; if (!op[r] && lab[r] < 0) { lab[r] = q0; st.push(r); } } else if (kind(mk.x0 + X, mk.y0 + Y) === 1) touches = true; } }
        if (touches && piece.length >= 6) for (const q of piece) { m[q] = 0; cut += 1; } }
      if (cut >= 6) { masks.set(k, { ...mk, m, count: mk.count - cut }); fixed.push(k); }
      continue; }
    const pts: [number, number][] = []; for (let y = 0; y < mj.h; y += 1) for (let x = 0; x < mj.w; x += 1) if (mj.m[y * mj.w + x]) pts.push([mj.x0 + x, mj.y0 + y]);
    // (its free shape laid where the part Meta holds fits it best: +1 on Meta's outline, -3 on paper it cannot be on)
    const cx = (mk.x0 + mk.w / 2) - (mj.x0 + mj.w / 2), cy = (mk.y0 + mk.h / 2) - (mj.y0 + mj.h / 2);
    let best = -1e9, bx = 0, by = 0;
    for (let dy = Math.round(cy) - S; dy <= Math.round(cy) + S; dy += 1) for (let dx = Math.round(cx) - S; dx <= Math.round(cx) + S; dx += 1) {
      let s = 0; for (const [x, y] of pts) { const X = x + dx, Y = y + dy; if (at(mk, X, Y)) s += 1; else if (kind(X, Y) === 2) s -= 3; } if (s > best) { best = s; bx = dx; by = dy; } }
    let over = 0; for (const [x, y] of pts) if (at(mk, x + bx, y + by)) over += 1;
    if (process.env.MF_DEBUG_CONTACT) console.log(`[contact] ${k} count ${mk.count} med ${med} from ${j} over ${over} best ${best}`);
    let paper = 0; for (const [x, y] of pts) if (!at(mk, x + bx, y + by) && kind(x + bx, y + by) === 2) paper += 1;
    // (what Meta holds is not this shape - under half of it fits, or the shape lies on paper there: nothing is guessed. Half: on the bag
    // Meta's outline held as much bag as glove, 546 of 1091.)
    if (over < 0.5 * mk.count || paper > 0.08 * pts.length) continue;
    // (the new outline: Meta's, plus the free shape's pixels of its own colour; minus what lies over 3 px outside the free shape)
    const x0 = Math.min(mk.x0, mj.x0 + bx), y0 = Math.min(mk.y0, mj.y0 + by), x1 = Math.max(mk.x0 + mk.w, mj.x0 + bx + mj.w), y1 = Math.max(mk.y0 + mk.h, mj.y0 + by + mj.h);
    const w = x1 - x0, hh = y1 - y0, sh = new Uint8Array(w * hh), m = new Uint8Array(w * hh);
    for (const [x, y] of pts) { const X = x + bx - x0, Y = y + by - y0; sh[Y * w + X] = 1; }
    const nearShape = (x: number, y: number) => { for (let j2 = -3; j2 <= 3; j2 += 1) for (let i2 = -3; i2 <= 3; i2 += 1) { const X = x + i2, Y = y + j2; if (X >= 0 && Y >= 0 && X < w && Y < hh && sh[Y * w + X]) return true; } return false; };
    let added = 0, cut = 0, count = 0;
    for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { const X = x + x0, Y = y + y0, q = y * w + x;
      if (at(mk, X, Y)) { if (nearShape(x, y)) { m[q] = 1; count += 1; } else cut += 1; }
      // (15:13, measured on his glove: adding the free shape's pixels put a red chunk on the boxer's HEAD on 42 and 80 - the glove passing in
      // front of the head is not seen there. So only what lies far outside its shape - the sliver of bag - is cut. MF_CONTACT_ADD=1: added too.)
      else if (process.env.MF_CONTACT_ADD === "1" && sh[q] && kind(X, Y) === 1) { m[q] = 1; count += 1; added += 1; } }
    if (added < 0.05 * med && cut < 0.05 * med) continue;
    masks.set(k, { ...mk, x0, y0, w, h: hh, m, count }); fixed.push(k);
  }
  if (fixed.length) console.log(`[multi-frame] touching its own colour: its full shape from a free picture on ${fixed.length} pictures (${fixed.slice(0, 12).join(",")}${fixed.length > 12 ? "..." : ""})`);
  return fixed;
}
