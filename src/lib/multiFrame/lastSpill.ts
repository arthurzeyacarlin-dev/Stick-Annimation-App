// (Dec 12, Arthur: "make tracking perfect"; his walking figure, the front forearm rubbed out) THE LAST PICTURES BEFORE A THING IS GONE.
// Measured: Meta held the forearm rightly on 0-48 (158 px on 48), on 49 and 50 - the arm sinking into the body - its answer ran down the
// LEG (628 and 641 px, its score still 6.5), and from 51 on it said "gone". The leg got a hole. A thing does not become more than twice as
// big from one picture to the next by taking in ink that already stood there: that ink is something else. So, only on the last pictures
// (3 or fewer) before Meta says gone (or the first ones after, looked at backwards): what the answer newly took in AND stood there
// already, the same ink at the same place, on the picture next to it, is not the thing. What is left of the answer stays the thing.
import type { Half, HalfMask } from "./pieceTrack.ts";

export const JUMP = 2.5, LAST = 3, STOOD = 0.5, SAME = 90;

/** the biggest joined piece of `keep` that lies on the place the thing was */
function piece(h: HalfMask, keep: Uint8Array, was: (x: number, y: number) => boolean): { m: Uint8Array; count: number } {
  const seen = new Uint8Array(keep.length); let best: number[] = [];
  for (let s = 0; s < keep.length; s += 1) { if (!keep[s] || seen[s]) continue; const q = [s]; seen[s] = 1; let on = false;
    for (let i = 0; i < q.length; i += 1) { const x = q[i] % h.w, y = (q[i] - x) / h.w; if (was(h.x0 + x, h.y0 + y)) on = true;
      for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) { const a = x + u, c = y + v; if (a < 0 || c < 0 || a >= h.w || c >= h.h) continue; const n = c * h.w + a; if (keep[n] && !seen[n]) { seen[n] = 1; q.push(n); } } }
    if (on && q.length > best.length) best = q; }
  const m = new Uint8Array(keep.length); for (const i of best) m[i] = 1; return { m, count: best.length };
}

/** Cuts the spill out of st (Meta's answers). -> the pictures it changed */
export async function cutLastSpill(st: Map<number, HalfMask>, own: number, count: number, read: (i: number) => Promise<Half>): Promise<number[]> {
  const out: number[] = [], on = (i: number) => i >= 0 && i < count && (st.get(i)?.count ?? 0) >= 4;
  for (const dir of [1, -1]) for (let g = 0; g < count; g += 1) {
    if (on(g) || !on(g - dir)) continue;                       // g: gone, the picture before it (in this direction) is held
    let j = 0;                                                  // the picture the answer jumped on, at most LAST before g
    for (let n = 1; n <= LAST && !j; n += 1) { const k = g - n * dir, p = k - dir; if (!on(k) || !on(p) || k === own) break;
      if (st.get(k)!.count >= JUMP * st.get(p)!.count) j = n; }
    if (!j) continue;
    const p = g - (j + 1) * dir, before = st.get(p)!, A = await read(p), cut: [number, HalfMask][] = []; let spill = true;
    const was = (x: number, y: number) => x >= before.x0 && y >= before.y0 && x < before.x0 + before.w && y < before.y0 + before.h && before.m[(y - before.y0) * before.w + x - before.x0] > 0;
    for (let n = j; n >= 1 && spill; n -= 1) { const k = g - n * dir, m = st.get(k)!, B = await read(k), keep = new Uint8Array(m.w * m.h); let stood = 0, fresh = 0;
      for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue;
        const X = m.x0 + x, Y = m.y0 + y, b = 3 * (Y * B.w + X); let near = false, there = false;
        for (let v = -3; v <= 3; v += 1) for (let u = -3; u <= 3; u += 1) { const a = X + u, c = Y + v; if (a < 0 || c < 0 || a >= A.w || c >= A.h) continue;
          if (was(a, c)) { if (Math.abs(u) <= 1 && Math.abs(v) <= 1) near = true; }
          else if (Math.abs(u) <= 2 && Math.abs(v) <= 2) { const i = 3 * (c * A.w + a);
            if (A.rgb[i] + A.rgb[i + 1] + A.rgb[i + 2] < 720 && Math.abs(A.rgb[i] - B.rgb[b]) + Math.abs(A.rgb[i + 1] - B.rgb[b + 1]) + Math.abs(A.rgb[i + 2] - B.rgb[b + 2]) < SAME) there = true; } }
        if (!near) { fresh += 1; if (there) stood += 1; }
        if (near || !there) { keep[y * m.w + x] = 1; } }
      // (most of what it newly took in must have stood there already; a thing that truly grows takes in new ink)
      if (fresh < m.count * 0.4 || stood < fresh * STOOD) { spill = false; break; }
      // (what is left must be ONE piece on the place the thing was: loose scraps on the other thing would leave a dirty spot there)
      const one = piece(m, keep, was); cut.push([k, { ...m, m: one.m, count: one.count }]); }
    if (!spill) continue;
    for (const [k, m] of cut) { if (m.count >= 12) st.set(k, m); else st.delete(k); out.push(k); }
  }
  return out.sort((a, b) => a - b);
}
