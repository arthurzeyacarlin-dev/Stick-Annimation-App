// (Dec 10, Arthur's carrot leaves: he rubbed out the four leaf bunches. From picture 128 on the stick figure holds two of them - and Meta,
// which followed the four as ONE thing, let go of the held ones: on 131 pictures they were not rubbed out at all, in plain sight.)
// A PIECE OF THE THING THAT IS STILL THERE IS STILL THE THING. Only for a thing that has colours of its own - colours that, on his own
// picture, are (nearly) nowhere but in the thing (leaf green on a page of black, orange, brown and white). From his picture outwards,
// picture by picture: what is drawn in the thing's own colours, hangs together, and lies where the thing was on the picture before
// (or touches Meta's answer on this one), belongs to it - Meta's answer is made bigger by it. Meta's answer is never made smaller,
// a picture Meta has no answer for gets none here, and a thing without colours of its own (a black hammer in a black hand) is left
// exactly as it is. No AI, nothing asked. MF_OWN_COLOUR=0: as before.
import type { Half, HalfMask } from "./pieceTrack.ts";

const box = (r: number, g: number, b: number) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);

/** the thing's own colours on his picture (4,096 boxes; 1 = its own), or null when it has none to speak of */
export function ownColours(h: Half, m: HalfMask): Uint8Array | null {
  const inN = new Uint32Array(4096), outN = new Uint32Array(4096), near = new Uint8Array(h.w * h.h), R = 4; let all = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue; const X = m.x0 + x, Y = m.y0 + y;
    for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) { const u = X + dx, v = Y + dy; if (u >= 0 && v >= 0 && u < h.w && v < h.h) near[v * h.w + u] = 1; } }
  for (let Y = 0; Y < h.h; Y += 1) for (let X = 0; X < h.w; X += 1) { const p = Y * h.w + X, k = 3 * p, r = h.rgb[k], g = h.rgb[k + 1], b = h.rgb[k + 2]; if (r + g + b > 690) continue;
    const x = X - m.x0, y = Y - m.y0, inside = x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1;
    if (inside) { inN[box(r, g, b)] += 1; all += 1; } else if (!near[p]) outN[box(r, g, b)] += 1; }
  if (all < 40) return null;
  const out = new Uint8Array(4096); let own = 0;
  for (let q = 0; q < 4096; q += 1) if ((inN[q] >= 0.002 * all && outN[q] <= 0.03 * inN[q]) || (inN[q] >= 3 && !outN[q])) { out[q] = 1; own += inN[q]; }   // (its main colours, and the rare ones of its soft edge that nothing else has at all)
  return own >= 0.6 * all ? out : null;   // (most of the thing is drawn in colours nothing else has)
}

/** Meta's answers, made bigger by the pieces in the thing's own colours that Meta let go of. -> the pictures that were changed */
/** (Dec 11) where the own-colour check's seconds go */
export const ocTime = { read: 0, grow: 0 };
export async function ownColourPieces(st: Map<number, HalfMask>, own: number, count: number, read: (i: number) => Promise<Half>, /** a rub-out: the crumbs of it Meta's outline left at its edge go too (any piece of 12 pixels); else only a real piece (3% of the thing) */ crumbs = false): Promise<number[]> {
  const m0 = st.get(own); if (!m0 || process.env.MF_OWN_COLOUR === "0") return [];
  const h0 = await read(own), col = ownColours(h0, m0); if (!col) return [];
  const W = h0.w, H = h0.h, N = W * H, changed: number[] = [], REACH = 10;
  const flat = (m: HalfMask) => { const a = new Uint8Array(N); for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const X = m.x0 + x, Y = m.y0 + y; if (X >= 0 && Y >= 0 && X < W && Y < H) a[Y * W + X] = 1; } return a; };
  const grown = (a: Uint8Array, r: number) => { const t = new Uint8Array(N), o = new Uint8Array(N);
    for (let y = 0; y < H; y += 1) { let last = -1e9; for (let x = 0; x < W; x += 1) { if (a[y * W + x]) last = x; if (x - last <= r) t[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x -= 1) { if (a[y * W + x]) last = x; if (last - x <= r) t[y * W + x] = 1; } }
    for (let x = 0; x < W; x += 1) { let last = -1e9; for (let y = 0; y < H; y += 1) { if (t[y * W + x]) last = y; if (y - last <= r) o[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y -= 1) { if (t[y * W + x]) last = y; if (last - y <= r) o[y * W + x] = 1; } }
    return o; };
  // (Dec 11 16:36, timed: 5.2 of its 6.7 s were the pictures read one after another) the next pictures are read WHILE one is looked at
  const pre = new Map<number, Promise<Half>>(), AHEAD = process.env.MF_OWN_COLOUR_FAST === "0" ? 0 : 4;
  const readAt = (i: number, to: number, step: number): Promise<Half> => {
    for (let j = i + step, n = 0; n < AHEAD && (step > 0 ? j <= to : j >= to); j += step) { if (!st.get(j)) continue; n += 1; if (!pre.has(j)) { const p = read(j); p.catch(() => undefined); pre.set(j, p); } }
    const p = pre.get(i) ?? read(i); pre.delete(i); return p; };
  const walk = async (from: number, to: number, step: number) => { let prev = flat(m0), prevN = m0.count;
    for (let i = from; step > 0 ? i <= to : i >= to; i += step) { const m = st.get(i); if (!m) continue;   // (no answer of Meta's: none here; the look goes on from the last picture it had one for)
      const tr0 = performance.now(), h = await readAt(i, to, step); ocTime.read += performance.now() - tr0; const tc0 = performance.now(), mine = flat(m), reach = grown(prev, REACH), rgb = h.rgb; ocTime.grow += performance.now() - tc0;
      // (Dec 11 16:25, timed in the real app: 8.9 s on the tank's 242 pictures - every pixel of every picture sorted and every piece of the
      // thing's colours anywhere followed) Only a piece that touches the thing or its reach is ever taken, so the pieces are followed FROM
      // there only, and a pixel's colour is looked at when a piece reaches it. The very same pieces, the very same answer.
      const fast = process.env.MF_OWN_COLOUR_FAST !== "0";
      const isOwnAt = (p: number): boolean => { const k = 3 * p, r = rgb[k], g = rgb[k + 1], b = rgb[k + 2]; return r + g + b <= 690 && Boolean(col[box(r, g, b)]); };
      const isOwn = fast ? null : new Uint8Array(N);
      if (isOwn) for (let p = 0; p < N; p += 1) if (isOwnAt(p)) isOwn[p] = 1;
      const own_ = isOwn ? (p: number) => isOwn[p] === 1 : isOwnAt;
      // (the pieces: own-colour pixels that hang together - a pixel's gap is no gap)
      const lab = new Uint8Array(N); let add = 0; const take: number[] = [];
      for (let p0 = 0; p0 < N; p0 += 1) { if (lab[p0] || (fast && !reach[p0] && !mine[p0]) || !own_(p0)) continue; const comp: number[] = [p0]; lab[p0] = 1; let touches = false, fresh = 0;
        for (let t = 0; t < comp.length; t += 1) { const p = comp[t], x = p % W, y = (p / W) | 0; if (reach[p] || mine[p]) touches = true; if (!mine[p]) fresh += 1;
          for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= W || v >= H) continue; const r = v * W + u; if (!lab[r] && own_(r)) { lab[r] = 1; comp.push(r); } } }
        if (touches && fresh >= 12) { for (const p of comp) if (!mine[p]) take.push(p); add += fresh; } }
      if (add >= (crumbs ? 12 : Math.max(40, 0.03 * m0.count)) && add + m.count <= 2.5 * Math.max(m0.count, prevN)) {   // (a real piece - not a soft edge Meta left a pixel short; and never a thing that suddenly is everywhere)
        for (const p of take) mine[p] = 1;
        // (a pixel round each taken pixel goes with it: the piece's soft edge)
        const soft = grown(mine, 1); for (const p of take) { const x = p % W, y = (p / W) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < W && v < H && soft[v * W + u]) mine[v * W + u] = 1; } }
        let x0 = W, y0 = H, x1 = -1, y1 = -1, c = 0; for (let p = 0; p < N; p += 1) { if (!mine[p]) continue; const x = p % W, y = (p / W) | 0; c += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const w = x1 - x0 + 1, hh = y1 - y0 + 1, mm = new Uint8Array(w * hh); for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) mm[y * w + x] = mine[(y0 + y) * W + x0 + x];
        st.set(i, { ...m, x0, y0, w, h: hh, m: mm, count: c }); changed.push(i); }
      prev = mine; prevN = st.get(i)?.count ?? prevN; } };
  await walk(own + 1, count - 1, 1); await walk(own - 1, 0, -1);
  return changed.sort((a, b) => a - b);
}
