// (Dec 8, Arthur's bulldozer, his paint on the blade on picture 28) SEEN AGAIN BY ITS LOOK.
// Meta followed the blade while it turned, then let go of it on 197 of 360 pictures - 0-18 and 188-359 among them, where the blade stands
// in plain sight, side-on, its pixels the same from one picture to the next (measured: 1.00 on 253-330). Meta's video memory lost it; the
// thing did not go. Here, only on pictures Meta has no answer for, next to a stretch Meta held (3 pictures or more in a row, or his own):
// the thing's own pixels there are looked for on the next picture, a few pixels round where they were (and where they were heading).
//  - 80% or more of its ink is there, the same colour: it is there. Its mask = Meta's shape moved there, only the pixels that look the same
//    (so whatever stands in front is never edited), and the look goes on from there.
//  - 40-80% of its ink, at the same place: something stands in front of it (his stick figure walking past the blade). Only the pixels
//    that still look the same are it; the look waits for it to come out again.
//  - less: it is gone, turned away or changed - the look stops there (gone = gone; Meta's answer is never touched).
// Pixels compared, not guessed: a picture gets the edit here only where the thing's exact pixels are. MF_LOOK=off: as before.
import type { Half, HalfMask } from "./pieceTrack.ts";

const SAME = 60;   // (|dR| + |dG| + |dB| under this = the same pixel: the clip's own grain and scaling, measured 1.00 on still stretches)
const FULL = 0.8, COVERED = 0.4, R = 8, MISS = 3, WAIT = 40;

type Tmpl = { f: number; m: HalfMask; dx: number; dy: number };

/** the pixels of T, moved by (dx, dy), on picture B: how many of its ink pixels look the same there, and the mask of those that do */
function compare(A: Half, T: Tmpl, B: Half, dx: number, dy: number, keep: boolean): { s: number; bare: number; mask: HalfMask | null } {
  const { m } = T; let ink = 0, ok = 0, c = 0, bare = 0; const out = keep ? new Uint8Array(m.w * m.h) : null;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue;
    const X = m.x0 + x + T.dx, Y = m.y0 + y + T.dy, X2 = X + dx, Y2 = Y + dy; if (X < 0 || Y < 0 || X >= A.w || Y >= A.h) continue;
    const a = 3 * (Y * A.w + X), isInk = A.rgb[a] + A.rgb[a + 1] + A.rgb[a + 2] < 720; if (isInk) ink += 1;
    if (X2 < 0 || Y2 < 0 || X2 >= B.w || Y2 >= B.h) continue; const b = 3 * (Y2 * B.w + X2);
    if (Math.abs(A.rgb[a] - B.rgb[b]) + Math.abs(A.rgb[a + 1] - B.rgb[b + 1]) + Math.abs(A.rgb[a + 2] - B.rgb[b + 2]) >= SAME) { if (isInk && B.rgb[b] + B.rgb[b + 1] + B.rgb[b + 2] >= 720) bare += 1; continue; }
    if (isInk) ok += 1; if (out) { out[y * m.w + x] = 1; c += 1; } }
  if (ink < 40) return { s: 0, bare: 0, mask: null };
  return { s: ok / ink, bare: ink > ok ? bare / (ink - ok) : 0, mask: out && c >= 4 ? tight({ x0: m.x0 + T.dx + dx, y0: m.y0 + T.dy + dy, w: m.w, h: m.h, m: out, count: c }) : null };
}

/** a mask cut to its own pixels, inside the picture */
function tight(h: HalfMask): HalfMask { let x0 = h.w, y0 = h.h, x1 = -1, y1 = -1;
  for (let y = 0; y < h.h; y += 1) for (let x = 0; x < h.w; x += 1) if (h.m[y * h.w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, hh = y1 - y0 + 1, m = new Uint8Array(w * hh); for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) m[y * w + x] = h.m[(y0 + y) * h.w + x0 + x];
  return { x0: h.x0 + x0, y0: h.y0 + y0, w, h: hh, m, count: h.count }; }

/** Fills st (Meta's answers, picture -> mask) on pictures Meta has no answer for, where the thing's exact pixels are seen again.
 *  -> the pictures added, and how sure (share of its ink that looked the same) */
export async function seenAgain(st: Map<number, HalfMask>, own: number, count: number, read: (i: number) => Promise<Half>): Promise<Map<number, number>> {
  const on = (i: number) => st.has(i), held = new Set<number>();
  for (const i of st.keys()) { let a = i, b = i; while (on(a - 1)) a -= 1; while (on(b + 1)) b += 1; if (b - a + 1 >= 3 || (a <= own && own <= b)) held.add(i); }
  const pics = new Map<number, Promise<Half>>(), pic = (i: number): Promise<Half> => { let p = pics.get(i); if (!p) { p = read(i); pics.set(i, p); if (pics.size > 6) pics.delete(pics.keys().next().value!); } return p; };
  const got = new Map<number, { m: HalfMask; s: number }>();
  for (const dir of [1, -1]) for (const f0 of [...held].sort((a, b) => dir * (a - b))) {
    const k1 = f0 + dir; if (k1 < 0 || k1 >= count || on(k1)) continue;
    // T: the thing's pixels on the last picture it was wholly seen on; cur: where it is now, from there; v: how far it went last picture
    let T: Tmpl = { f: f0, m: st.get(f0)!, dx: 0, dy: 0 }, cur = [0, 0], v = [0, 0], miss = 0, wait = 0;
    for (let k = k1; k >= 0 && k < count && !held.has(k) && !on(k); k += dir) {
      const still = Math.abs(v[0]) <= 2 && Math.abs(v[1]) <= 2, A = await pic(T.f), B = await pic(k), r = still ? R : R + 4 * Math.min(miss, 4), cx = cur[0] + v[0], cy = cur[1] + v[1]; let best = { s: -1, bare: 0, dx: 0, dy: 0 };
      for (let dy = cy - r; dy <= cy + r; dy += 1) for (let dx = cx - r; dx <= cx + r; dx += 1) { const { s, bare } = compare(A, T, B, dx, dy, false); if (s > best.s) best = { s, bare, dx, dy }; }
      if (process.env.MF_LOOK_DEBUG) console.log(`[look] from ${f0} dir ${dir} k ${k}: best ${best.s.toFixed(2)} at ${best.dx},${best.dy} (expected ${cx},${cy}) miss ${miss}`);
      if (best.s >= FULL) { const { mask } = compare(A, T, B, best.dx, best.dy, true); if (mask && (got.get(k)?.s ?? 0) < best.s) got.set(k, { m: mask, s: best.s });
        v = [best.dx - cur[0], best.dy - cur[1]]; T = { f: k, m: T.m, dx: T.dx + best.dx, dy: T.dy + best.dy }; cur = [0, 0]; miss = 0; wait = 0; continue; }
      // (something in front of it: part of it still looks the same, where it was heading - only that part is it; the look waits for the rest)
      // (where it was heading, or failing that exactly where it was; the way it was going is kept - a covered picture says nothing about it)
      const at = Math.abs(best.dx - cx) <= 2 && Math.abs(best.dy - cy) <= 2 ? best : { ...compare(A, T, B, cx, cy, false), dx: cx, dy: cy };
      // (Dec 12, his walking figure: the arm was gone, and the leg at its place "still looked 65% like it") something in front of it shows as
      // that something: where most of what is missing shows bare white paper, nothing stands in front - that is not the thing
      if (at.s >= COVERED && wait < WAIT && !(at.bare > 0.5 && process.env.MF_BARE !== "0")) { const { mask } = compare(A, T, B, at.dx, at.dy, true);
        if (mask) { if ((got.get(k)?.s ?? 0) < at.s) got.set(k, { m: mask, s: at.s }); cur = [at.dx, at.dy]; wait += 1; miss = 0; continue; } }
      // (a thing that stood still and is wholly hidden for a while - his stick figure walking right past the blade - is looked for at its
      // place until it shows again, up to WAIT pictures; a thing that was moving and is not where it was heading: gone)
      if (++miss > MISS && !(still && miss <= WAIT)) break;
    }
  }
  const added = new Map<number, number>(); for (const [k, g] of got) { if (on(k)) continue; st.set(k, g.m); added.set(k, Math.round(100 * g.s) / 100); }
  return added;
}
