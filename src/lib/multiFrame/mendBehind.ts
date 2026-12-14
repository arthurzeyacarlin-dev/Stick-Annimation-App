// (Dec 10, Arthur's review: he rubbed out the carrot leaves; while the stick figure HELD the carrots his neck and body were gone too -
// "when I erase something and the stick figure is holding it, it actually erases a body part of the stick figure".)
// Measured on his clip: nothing "ate" the body. On the flat picture his neck is hidden BEHIND the leaves, the bits of it that show between
// the fronds lie inside Meta's outline, and "what is behind it" was only ever taken from pictures where the thing had moved off that spot -
// a body that moves WITH the thing is never seen there, so empty paper was laid in.
// WHAT IS NOT THE THING STAYS, AND A LINE CUT BY THE THING IS JOINED AGAIN. On each picture, from that picture alone:
//  1. the thing's own colours are read once, on his picture (thingColours). A drawn pixel inside the hole that has none of them, and
//     hangs on to something of its own colour drawn just outside the hole, is not the thing (his neck between the fronds): it stays.
//  2. a thin line that runs INTO the hole and stops there is carried straight on through the hole - only when it meets its own ink again
//     across it: another line end that runs the same way (the other half of the same line), or a solid shape (his head). The line is
//     drawn in its own colour and thickness. A line that would only meet the SIDE of another line, or nothing, is left as it is.
// A thing drawn in the same ink as what holds it (a black hammer in a black hand) gives no answer here - nothing is kept, nothing is
// drawn: exactly as before. No AI, no other picture, nothing guessed from beside it. MF_MEND=0: as before.
import type { HalfMask } from "./pieceTrack.ts";
import type { Behind } from "./fillBehind.ts";

type Crop = { x0: number; y0: number; w: number; h: number; data: Uint8Array | Uint8ClampedArray };
/** the thing's own colours: 4,096 colour boxes, 1 = a colour of the thing */
export type Colours = Uint8Array;

const PAD = 48, NEAR = 12, REACH = 26, LONGEST = 220;
const boxOf = (r: number, g: number, b: number) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
const seen = (d: Uint8Array | Uint8ClampedArray, i: number, c: number) => (d[i + c] * d[i + 3]) / 255 + 255 - d[i + 3];

/** the thing's own colours, read on his picture: every colour at least 3 in 1,000 of its pixels have */
export function thingColours(pic: Crop, m: HalfMask): Colours {
  const n = new Uint32Array(4096); let all = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!m.m[y * m.w + x]) continue;
    for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const X = 2 * (m.x0 + x) + a - pic.x0, Y = 2 * (m.y0 + y) + b - pic.y0; if (X < 0 || Y < 0 || X >= pic.w || Y >= pic.h) continue; const k = 4 * (Y * pic.w + X); if (pic.data[k + 3] < 128) continue;
      n[boxOf(seen(pic.data, k, 0), seen(pic.data, k, 1), seen(pic.data, k, 2))] += 1; all += 1; } }
  const out = new Uint8Array(4096); if (!all) return out; for (let q = 0; q < 4096; q += 1) if (n[q] >= 0.003 * all) out[q] = 1; return out;
}
/** (Dec 10) the thing's colours that nothing round it has (under 3% as much outside it, in the crop round it, as in it): what is behind the
 *  thing is never in these - the fill takes none of them from other pictures (fillBehind.ts `not`). A thing in the same colours as what is
 *  round it has none: nothing changes for it. */
export function onlyThingColours(pic: Crop, m: HalfMask): Colours {
  const own = thingColours(pic, m), inN = new Uint32Array(4096), outN = new Uint32Array(4096), near = (X: number, Y: number) => { const x = (X >> 1) - m.x0, y = (Y >> 1) - m.y0; for (let b = -4; b <= 4; b += 2) for (let a = -4; a <= 4; a += 2) { const u = x + a, v = y + b; if (u >= 0 && v >= 0 && u < m.w && v < m.h && m.m[v * m.w + u]) return true; } return false; };
  for (let Y = pic.y0; Y < pic.y0 + pic.h; Y += 1) for (let X = pic.x0; X < pic.x0 + pic.w; X += 1) { const k = 4 * ((Y - pic.y0) * pic.w + X - pic.x0); if (pic.data[k + 3] < 128) continue; const c = boxOf(seen(pic.data, k, 0), seen(pic.data, k, 1), seen(pic.data, k, 2)); if (!own[c]) continue;
    const x = (X >> 1) - m.x0, y = (Y >> 1) - m.y0; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x]) inN[c] += 1; else if (!near(X, Y)) outN[c] += 1; }
  const out = new Uint8Array(4096); for (let c = 0; c < 4096; c += 1) if (own[c] && outN[c] <= 0.03 * inN[c]) out[c] = 1;
  // (its shades too - the thing in shadow, or half over what is behind it: colours within 120 of its own that hardly stand anywhere round it)
  if (process.env.MF_NOT_SHADES === "1") {   /* (OFF: tried Dec 10 10:10 - the soil's own rare shades were taken too, white holes in the soil) */ const cs: number[] = []; for (let c = 0; c < 4096; c += 1) if (out[c]) cs.push(c); if (cs.length) { const all = new Uint32Array(4096); let tot = 0;
      for (let Y = pic.y0; Y < pic.y0 + pic.h; Y += 2) for (let X = pic.x0; X < pic.x0 + pic.w; X += 2) { const k = 4 * ((Y - pic.y0) * pic.w + X - pic.x0); if (pic.data[k + 3] < 128) continue; const x = (X >> 1) - m.x0, y = (Y >> 1) - m.y0; if (x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x]) continue; if (near(X, Y)) continue; all[boxOf(seen(pic.data, k, 0), seen(pic.data, k, 1), seen(pic.data, k, 2))] += 1; tot += 1; }
      for (let c = 0; c < 4096; c += 1) { if (out[c] || all[c] > 0.002 * tot) continue; const r = ((c >> 8) << 4) + 8, g = (((c >> 4) & 15) << 4) + 8, b = ((c & 15) << 4) + 8; if (r + g + b > 690) continue;
        for (const t of cs) if (Math.abs(r - (((t >> 8) << 4) + 8)) + Math.abs(g - ((((t >> 4) & 15) << 4) + 8)) + Math.abs(b - (((t & 15) << 4) + 8)) <= 120) { out[c] = 2; break; } }
      for (let c = 0; c < 4096; c += 1) if (out[c] === 2) out[c] = 1; } }
  return out;
}
/** is this colour one of the thing's (its own box or one next to it)? */
function isOf(col: Colours, r: number, g: number, b: number): boolean {
  const R = r >> 4, G = g >> 4, B = b >> 4;
  for (let dr = -1; dr <= 1; dr += 1) { const u = R + dr; if (u < 0 || u > 15) continue; for (let dg = -1; dg <= 1; dg += 1) { const v = G + dg; if (v < 0 || v > 15) continue; for (let db = -1; db <= 1; db += 1) { const w = B + db; if (w < 0 || w > 15) continue; if (col[(u << 8) | (v << 4) | w]) return true; } } }
  return false;
}

/** here = this picture (the part round the thing); m = the thing on it (half size); col = the thing's own colours; base = what the other
 *  pictures say is behind it (or null). -> what is laid into the hole: base, and on top of it what is not the thing and the lines joined again. */
export function mendBehind(here: Crop, m: HalfMask, col: Colours, base: Behind | null, dbg?: { kept: number; lines: number }): Behind | null {
  // (Dec 10, his carrot leaves: their shaded parts over the soil were "other ink" and were kept as if they were him - a green leg.) Only ink
  // plainly unlike every colour of the thing counts as something else's (more than 120 apart from all of them): his black, the brown soil.
  const farFrom = new Uint8Array(4096), leafy = new Uint8Array(4096); { const cs: number[] = []; for (let c = 0; c < 4096; c += 1) if (col[c]) cs.push(c);
    for (let c = 0; c < 4096; c += 1) { const r = ((c >> 8) << 4) + 8, g = (((c >> 4) & 15) << 4) + 8, b = ((c & 15) << 4) + 8; let near = 1e9; for (const t of cs) near = Math.min(near, Math.abs(r - (((t >> 8) << 4) + 8)) + Math.abs(g - ((((t >> 4) & 15) << 4) + 8)) + Math.abs(b - (((t & 15) << 4) + 8))); leafy[c] = near <= 120 ? 1 : 0; farFrom[c] = near > 120 || process.env.MF_MEND_FAR !== "1" ? 1 : 0; } }
  if (process.env.MF_MEND === "0" || !m.count) return base;
  const bx0 = Math.max(here.x0, 2 * m.x0 - PAD), by0 = Math.max(here.y0, 2 * m.y0 - PAD), bx1 = Math.min(here.x0 + here.w, 2 * (m.x0 + m.w) + PAD), by1 = Math.min(here.y0 + here.h, 2 * (m.y0 + m.h) + PAD), bw = bx1 - bx0, bh = by1 - by0;
  if (bw <= 0 || bh <= 0) return base;
  const N = bw * bh, hole = new Uint8Array(N), R = 3;
  // (the hole: the thing grown by 3 half pixels, as fillBehind's)
  { const w = m.w + 2 * R, h = m.h + 2 * R, a = new Uint8Array(w * h), c = new Uint8Array(w * h);
    for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) for (let dx = -R; dx <= R; dx += 1) a[(y + R) * w + x + R + dx] = 1;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (a[y * w + x]) for (let dy = -R; dy <= R; dy += 1) { const v = y + dy; if (v >= 0 && v < h) c[v * w + x] = 1; }
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const u = ((bx0 + x) >> 1) - m.x0 + R, v = ((by0 + y) >> 1) - m.y0 + R; if (u >= 0 && v >= 0 && u < w && v < h && c[v * w + u]) hole[y * bw + x] = 1; } }
  // (every pixel of the box: 0 paper, 1 a colour of the thing, 2 drawn in another colour)
  const kind = new Uint8Array(N), rgb = new Uint8Array(N * 3);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x, k = 4 * ((by0 + y - here.y0) * here.w + bx0 + x - here.x0); if (here.data[k + 3] < 128) { rgb[3 * q] = rgb[3 * q + 1] = rgb[3 * q + 2] = 255; continue; }   // (see-through is paper, not black)
    const r = seen(here.data, k, 0), g = seen(here.data, k, 1), b = seen(here.data, k, 2); rgb[3 * q] = r; rgb[3 * q + 1] = g; rgb[3 * q + 2] = b; if (r + g + b > 690) continue; kind[q] = isOf(col, r, g, b) || !farFrom[boxOf(r, g, b)] ? 1 : 2; }
  // (near the hole: within NEAR pixels of it)
  const near = new Uint8Array(N); { const t = new Uint8Array(N); for (let y = 0; y < bh; y += 1) { let last = -1e9; for (let x = 0; x < bw; x += 1) { if (hole[y * bw + x]) last = x; if (x - last <= NEAR) t[y * bw + x] = 1; } last = 1e9; for (let x = bw - 1; x >= 0; x -= 1) { if (hole[y * bw + x]) last = x; if (last - x <= NEAR) t[y * bw + x] = 1; } }
    for (let x = 0; x < bw; x += 1) { let last = -1e9; for (let y = 0; y < bh; y += 1) { if (t[y * bw + x]) last = y; if (y - last <= NEAR) near[y * bw + x] = 1; } last = 1e9; for (let y = bh - 1; y >= 0; y -= 1) { if (t[y * bw + x]) last = y; if (last - y <= NEAR) near[y * bw + x] = 1; } } }
  // (the inks drawn just outside the hole, that are not the thing's)
  const inks = new Uint8Array(4096); let anyInk = false; for (let q = 0; q < N; q += 1) if (!hole[q] && near[q] && kind[q] === 2) { inks[boxOf(rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2])] = 1; anyInk = true; }
  if (!anyInk) return base;
  const sameInk = (a: number, b: number) => Math.abs(rgb[3 * a] - rgb[3 * b]) + Math.abs(rgb[3 * a + 1] - rgb[3 * b + 1]) + Math.abs(rgb[3 * a + 2] - rgb[3 * b + 2]) < 90;
  // 1. WHAT IS NOT THE THING STAYS: inside the hole, drawn in an ink that stands just outside it, and hanging on to that ink outside
  const kept = new Uint8Array(N), cand = new Uint8Array(N), stack: number[] = [], ref = new Int32Array(N).fill(-1);   // (ref: the pixel outside the hole whose ink a kept pixel hangs on)
  const inkLike = (q: number, r: number) => { const dr = rgb[3 * q] - rgb[3 * r], dg = rgb[3 * q + 1] - rgb[3 * r + 1], db = rgb[3 * q + 2] - rgb[3 * r + 2]; return Math.max(dr, dg, db) - Math.min(dr, dg, db) < 40 || Math.abs(dr) + Math.abs(dg) + Math.abs(db) < 160; };   // (its own ink, the ink's soft grey edge, or the ink with a tint of the thing over it)
  for (let q = 0; q < N; q += 1) if (hole[q] && kind[q] === 2) cand[q] = 1;   // (drawn, and not in a colour of the thing: the seed below must hang on to its own ink outside the hole; from there it spreads, the thing's leaf-green smear over it or not)
  for (let y = 1; y < bh - 1; y += 1) for (let x = 1; x < bw - 1; x += 1) { const q = y * bw + x; if (!cand[q] || kept[q]) continue; let on = false;
    for (let dy = -1; dy <= 1 && !on; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const r = q + dy * bw + dx; if (!hole[r] && kind[r] === 2 && sameInk(q, r)) { on = true; ref[q] = r; break; } }
    if (on && isOf(inks, rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2])) { kept[q] = 1; stack.push(q); } }
  // (Dec 10: a shade much like the thing's own - his black under a leaf's soft green, or a leaf's own dark outline - is kept only close to
  // ink plainly unlike the thing: HALO pixels at most, and drawn in that ink. Further on it is the thing: a leaf's outline is not followed away from his leg.)
  const HALO = process.env.MF_MEND_HALO === "0" ? 1e9 : 6, run = new Uint16Array(N), isLeafy = (q: number) => leafy[boxOf(rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2])] === 1;
  for (let q = 0; q < N; q += 1) if (kept[q]) run[q] = isLeafy(q) ? 1 : 0;
  for (let q = 0; q < N; q += 1) if (kept[q] && run[q] > HALO) kept[q] = 0;
  while (stack.length) { const q = stack.pop()!, x = q % bw, y = (q / bw) | 0; if (!kept[q]) continue; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const r = v * bw + u; if (!cand[r] || !sameInk(q, r) || !inkLike(r, ref[q])) continue; const rr = isLeafy(r) ? run[q] + 1 : 0; if (rr > HALO) continue; if (kept[r] && run[r] <= rr) continue; kept[r] = 1; run[r] = rr; ref[r] = ref[q]; stack.push(r); } }
  if (HALO < 1e9) for (let q = 0; q < N; q += 1) if (kept[q] && run[q] > 0 && !isLeafy(ref[q])) { const r = ref[q]; rgb[3 * q] = rgb[3 * r]; rgb[3 * q + 1] = rgb[3 * r + 1]; rgb[3 * q + 2] = rgb[3 * r + 2]; }
  // (a kept pixel with the thing's tint over it - neither its ink nor the ink's grey edge - is drawn in the ink itself)
  for (let q = 0; q < N; q += 1) { if (!kept[q]) continue; const r = ref[q], dr = rgb[3 * q] - rgb[3 * r], dg = rgb[3 * q + 1] - rgb[3 * r + 1], db = rgb[3 * q + 2] - rgb[3 * r + 2]; if (Math.max(dr, dg, db) - Math.min(dr, dg, db) >= 40 && !isOf(inks, rgb[3 * q], rgb[3 * q + 1], rgb[3 * q + 2])) { rgb[3 * q] = rgb[3 * r]; rgb[3 * q + 1] = rgb[3 * r + 1]; rgb[3 * q + 2] = rgb[3 * r + 2]; } }
  // (ink = drawn, not the thing's colour, and either outside the hole or kept)
  const ink = (q: number) => kind[q] === 2 && (!hole[q] || kept[q] === 1), gap = (q: number) => hole[q] === 1 && !kept[q];
  // (what is laid in: the box, with base under it)
  const data = new Uint8Array(N * 4), ok = new Uint8Array(N); let nKept = 0;
  if (base && base.w > 0) for (let y = 0; y < base.h; y += 1) { const Y = base.y0 + y - by0; if (Y < 0 || Y >= bh) continue; for (let x = 0; x < base.w; x += 1) { const X = base.x0 + x - bx0; if (X < 0 || X >= bw || !base.ok[y * base.w + x]) continue; const q = Y * bw + X, k = 4 * (y * base.w + x); data[4 * q] = base.data[k]; data[4 * q + 1] = base.data[k + 1]; data[4 * q + 2] = base.data[k + 2]; data[4 * q + 3] = base.data[k + 3]; ok[q] = 1; } }
  for (let q = 0; q < N; q += 1) if (kept[q]) { data[4 * q] = rgb[3 * q]; data[4 * q + 1] = rgb[3 * q + 1]; data[4 * q + 2] = rgb[3 * q + 2]; data[4 * q + 3] = 255; ok[q] = 1; nKept += 1; }
  // 1b. A BITE OUT OF A SOLID SHAPE IS CLOSED (his head, where a leaf lay over its edge): a pixel of the hole that has solid ink - 20 pixels
  // deep or more, so never a line - round it on three quarters of all sides, close by, is that shape. From the shape's edge inwards, pixel by pixel.
  let nBite = 0;
  { const cs: number[] = [], sn: number[] = []; for (let t = 0; t < 16; t += 1) { cs.push(Math.cos((t * Math.PI) / 8)); sn.push(Math.sin((t * Math.PI) / 8)); }
    const tries = new Uint8Array(N), queue: number[] = [];
    for (let y = 1; y < bh - 1; y += 1) for (let x = 1; x < bw - 1; x += 1) { const q = y * bw + x; if (gap(q) && (ink(q - 1) || ink(q + 1) || ink(q - bw) || ink(q + bw))) queue.push(q); }
    const bk = new Int32Array(16);
    for (let h = 0; h < queue.length && h < 400000; h += 1) { const q = queue[h]; if (!gap(q) || tries[q] >= 3) continue; tries[q] += 1; const x = q % bw, y = (q / bw) | 0; let hits = 0, r = 0, g = 0, b = 0;
      for (let t = 0; t < 16 && hits + (16 - t) >= 12; t += 1) { for (let st = 1; st <= 28; st += 1) { const u = Math.round(x + st * cs[t]), v = Math.round(y + st * sn[t]); if (u < 0 || v < 0 || u >= bw || v >= bh) break; const p = v * bw + u; if (gap(p)) continue; if (!ink(p)) break;
          let deep = 1; for (; deep < 20; deep += 1) { const U = Math.round(x + (st + deep) * cs[t]), V = Math.round(y + (st + deep) * sn[t]); if (U < 0 || V < 0 || U >= bw || V >= bh || !ink(V * bw + U)) break; }
          if (deep >= 20) { const U = Math.round(x + (st + 6) * cs[t]), V = Math.round(y + (st + 6) * sn[t]), k = V * bw + U; bk[hits] = k; hits += 1; r += rgb[3 * k]; g += rgb[3 * k + 1]; b += rgb[3 * k + 2]; } break; } }
      if (hits < 12) continue;
      { const mr = r / hits, mg = g / hits, mb = b / hits; let one = true; for (const k of bk.subarray(0, hits)) if (Math.abs(rgb[3 * k] - mr) + Math.abs(rgb[3 * k + 1] - mg) + Math.abs(rgb[3 * k + 2] - mb) > 120) { one = false; break; } if (!one) continue; }   // (one shape all round, not his head on one side and his arm on the other)
      kept[q] = 1; kind[q] = 2; rgb[3 * q] = Math.round(r / hits); rgb[3 * q + 1] = Math.round(g / hits); rgb[3 * q + 2] = Math.round(b / hits); data[4 * q] = rgb[3 * q]; data[4 * q + 1] = rgb[3 * q + 1]; data[4 * q + 2] = rgb[3 * q + 2]; data[4 * q + 3] = 255; ok[q] = 1; nBite += 1;
      if (x > 1 && gap(q - 1)) queue.push(q - 1); if (x < bw - 2 && gap(q + 1)) queue.push(q + 1); if (y > 1 && gap(q - bw)) queue.push(q - bw); if (y < bh - 2 && gap(q + bw)) queue.push(q + bw); } }
  // 2. A LINE CUT BY THE THING IS JOINED AGAIN. The line ends: ink that touches the gap.
  const front = new Uint8Array(N); for (let y = 1; y < bh - 1; y += 1) for (let x = 1; x < bw - 1; x += 1) { const q = y * bw + x; if (!ink(q)) continue; if (gap(q - 1) || gap(q + 1) || gap(q - bw) || gap(q + bw)) front[q] = 1; }
  let nLines = 0;
  const likeCol = (q: number, c: number[]) => Math.abs(rgb[3 * q] - c[0]) + Math.abs(rgb[3 * q + 1] - c[1]) + Math.abs(rgb[3 * q + 2] - c[2]) < 110;
  // (the ink of one colour round a place, within r pixels: how many, its middle, the way it runs, how long and how thick it is)
  const lie = (cx: number, cy: number, r: number, c: number[]) => { let n = 0, sx = 0, sy = 0; const xs: number[] = [], ys: number[] = [];
    for (let y = Math.max(0, cy - r); y <= Math.min(bh - 1, cy + r); y += 1) for (let x = Math.max(0, cx - r); x <= Math.min(bw - 1, cx + r); x += 1) { const q = y * bw + x; if (!ink(q) || !likeCol(q, c) || (x - cx) * (x - cx) + (y - cy) * (y - cy) > r * r) continue; n += 1; sx += x; sy += y; xs.push(x); ys.push(y); }
    if (n < 6) return null; const mx = sx / n, my = sy / n; let a = 0, b = 0, cc = 0; for (let t = 0; t < n; t += 1) { const dx = xs[t] - mx, dy = ys[t] - my; a += dx * dx; b += dx * dy; cc += dy * dy; }
    const th = 0.5 * Math.atan2(2 * b, a - cc), ux = Math.cos(th), uy = Math.sin(th); let lo = 1e9, hi = -1e9, wlo = 1e9, whi = -1e9; for (let t = 0; t < n; t += 1) { const p = (xs[t] - mx) * ux + (ys[t] - my) * uy, w = -(xs[t] - mx) * uy + (ys[t] - my) * ux; if (p < lo) lo = p; if (p > hi) hi = p; if (w < wlo) wlo = w; if (w > whi) whi = w; }
    const len = hi - lo + 1, wide = whi - wlo + 1; return { n, mx, my, ux, uy, len, wide, thick: n / len }; };
  // (the colour a line is drawn in: the middle colour of the ink just behind its end, away from the hole's soft edge)
  const colNear = (cx: number, cy: number): number[] | null => { for (const inside of [false, true]) { const rs: number[] = [], gs: number[] = [], bs: number[] = [];   // (read outside the hole first: under the thing's soft edge the ink is tinted)
      for (let y = Math.max(0, cy - 12); y <= Math.min(bh - 1, cy + 12); y += 1) for (let x = Math.max(0, cx - 12); x <= Math.min(bw - 1, cx + 12); x += 1) { const q = y * bw + x; if (!ink(q) || front[q] || (!inside && hole[q])) continue; rs.push(rgb[3 * q]); gs.push(rgb[3 * q + 1]); bs.push(rgb[3 * q + 2]); }
      if (rs.length < 12) continue; rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b); const m = rs.length >> 2; return [rs[m], gs[m], bs[m]]; }
    return null; };
  // (every line END: the front pixels where the line's ink lies all to one side - a pixel on the SIDE of a line has ink both ways along it)
  const tip = new Uint8Array(N), TR = 16;
  // (Dec 10: a line the thing's blades cut into dashes - each dash is a piece of its own, and its ends are line ends even with the next dash close by)
  const piece = new Int32Array(N).fill(-1); if (process.env.MF_MEND_DASH !== "0") { let np = 0; for (let q0 = 0; q0 < N; q0 += 1) { if (!ink(q0) || piece[q0] >= 0) continue; const st = [q0]; piece[q0] = np;
      while (st.length) { const q = st.pop()!, x = q % bw, y = (q / bw) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const r = v * bw + u; if (piece[r] < 0 && ink(r)) { piece[r] = np; st.push(r); } } } np += 1; } }
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (!front[q]) continue; let n = 0, sx = 0, sy = 0;
    for (let v = Math.max(0, y - TR); v <= Math.min(bh - 1, y + TR); v += 1) for (let u = Math.max(0, x - TR); u <= Math.min(bw - 1, x + TR); u += 1) { if ((u - x) * (u - x) + (v - y) * (v - y) > TR * TR || !ink(v * bw + u) || (piece[q] >= 0 && piece[v * bw + u] !== piece[q])) continue; const k = v * bw + u; if (Math.abs(rgb[3 * k] - rgb[3 * q]) + Math.abs(rgb[3 * k + 1] - rgb[3 * q + 1]) + Math.abs(rgb[3 * k + 2] - rgb[3 * q + 2]) >= 110) continue;   /* (its OWN ink: a black leg that ends in front of brown soil is a line end too) */ n += 1; sx += u - x; sy += v - y; }
    if (n < 8) continue; const ox = sx / n, oy = sy / n, off = Math.hypot(ox, oy); if (off < 0.4 * TR) continue;
    const gx = Math.round(x - (3 * ox) / off), gy = Math.round(y - (3 * oy) / off); if (gx < 0 || gy < 0 || gx >= bw || gy >= bh || !gap(gy * bw + gx)) continue;   // (the hole lies straight on from it)
    tip[q] = 1; }
  type End = { id: number; cx: number; cy: number; px: number[]; span: number };
  const endOf = new Int32Array(N).fill(-1), ends: End[] = [];
  for (let q0 = 0; q0 < N; q0 += 1) { if (!tip[q0] || endOf[q0] >= 0) continue; const id = ends.length, px: number[] = [q0]; endOf[q0] = id;
    for (let t = 0; t < px.length; t += 1) { const q = px[t], x = q % bw, y = (q / bw) | 0; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const r = v * bw + u; if (tip[r] && endOf[r] < 0) { endOf[r] = id; px.push(r); } } }
    let ex = 0, ey = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (const q of px) { const x = q % bw, y = (q / bw) | 0; ex += x; ey += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    ends.push({ id, cx: Math.round(ex / px.length), cy: Math.round(ey / px.length), px, span: Math.hypot(x1 - x0, y1 - y0) }); }
  // (what each line end would be joined to: the nearest of its own ink straight on through the hole)
  type Join = { from: End; to: End | null; x: number; y: number; d: number; thick: number; col: number[]; turn: number };
  const joins: Join[] = [], D = process.env.MF_DEBUG_MEND === "1"; const endInfo = new Map<number, { ux: number; uy: number; thick: number; col: number[]; Lt: number }>(); const FRINGE = process.env.MF_MEND_FRINGE !== "0";
  for (const e of ends) { if (e.span > 34 || e.px.length < 3) continue;   // (the side of a shape, or a line that runs along the hole: no line end)
    const col = colNear(e.cx, e.cy); if (!col) continue;
    let L = lie(e.cx, e.cy, 14, col); if (!L || L.len < 10 || L.wide > 0.6 * L.len) L = lie(e.cx, e.cy, REACH, col);   // (the way it runs is read close to its end first: a body's end at the hips has the legs beside it)
    if (D) console.log(`end ${e.id} at ${bx0 + e.cx},${by0 + e.cy} px ${e.px.length} span ${e.span.toFixed(0)} col ${col} lie ${L ? `n ${L.n} len ${L.len.toFixed(0)} wide ${L.wide.toFixed(0)} thick ${L.thick.toFixed(1)} dir ${L.ux.toFixed(2)},${L.uy.toFixed(2)}` : "none"}`);
    if (!L || L.n < 40 || L.len < 12 || L.wide > 0.6 * L.len || L.thick < 2.5 || L.thick > 26) continue;   // (a dot, a blob or a soft edge: no line)
    // (a line stands out from what lies on BOTH its sides; a darker streak inside a surface - a furrow in the soil, a shape's own outline - is no line to draw on)
    { let flat = false; for (const sgn of [-1, 1]) { const ds: number[] = []; for (const t of [-8, -4, 0, 4, 8]) for (const o of [L.thick / 2 + 4, L.thick / 2 + 7]) { const x = Math.round(L.mx + t * L.ux - sgn * o * L.uy), y = Math.round(L.my + t * L.uy + sgn * o * L.ux); if (x < 0 || y < 0 || x >= bw || y >= bh) continue; const q = y * bw + x; if (hole[q] || (process.env.MF_MEND_FRINGE !== "0" && kind[q] === 1)) continue; const df = Math.abs(rgb[3 * q] - col[0]) + Math.abs(rgb[3 * q + 1] - col[1]) + Math.abs(rgb[3 * q + 2] - col[2]); if (df >= 40) ds.push(df); }   // (its very own ink beside it - another limb close by - says nothing)
        ds.sort((a, b) => a - b); if (D) console.log(`   side ${sgn}: ${ds.join(',')}`); if (ds.length >= 3 && ds[ds.length >> 1] < 150) flat = true; }
      if (flat) { if (D) console.log("   no line: it lies in ink much like its own"); continue; } }
    const thick = Math.max(3, Math.min(22, Math.min(L.wide, 1.25 * L.thick)));
    let ux = L.ux, uy = L.uy; if ((e.cx - L.mx) * ux + (e.cy - L.my) * uy < 0) { ux = -ux; uy = -uy; }   // (into the hole)
    endInfo.set(e.id, { ux, uy, thick, col, Lt: L.thick });
    let best: { x: number; y: number; d: number; turn: number } | null = null;
    for (const turn of [0, -0.12, 0.12, -0.24, 0.24]) { const dx = ux * Math.cos(turn) - uy * Math.sin(turn), dy = ux * Math.sin(turn) + uy * Math.cos(turn); let inGap = 0, soft = 0;
      for (let st = 1; st <= LONGEST; st += 1) { const x = Math.round(e.cx + st * dx), y = Math.round(e.cy + st * dy); if (x < 1 || y < 1 || x >= bw - 1 || y >= bh - 1) break; const q = y * bw + x;
        if (gap(q) || (FRINGE && !hole[q] && kind[q] === 1 && inGap >= 3)) { inGap += 1; soft = 0; continue; }   // (the thing's own colour just outside its outline - its soft fringe - is the thing too: passed)
        if (ink(q) && !likeCol(q, col) && endOf[q] !== e.id) { soft += 1; if (soft > 4) break; continue; }   // (the soft edge of a line)
        if (ink(q) && (likeCol(q, col) || endOf[q] === e.id)) { if (inGap < 3 || endOf[q] === e.id) { if (st > thick + 8 && !inGap) break; continue; }   // (still the line end itself)
          { let deep = 0; for (let k = 0; k < 9; k += 1) { const X = Math.round(e.cx + (st + k) * dx), Y = Math.round(e.cy + (st + k) * dy); if (X < 0 || Y < 0 || X >= bw || Y >= bh || !ink(Y * bw + X)) break; deep += 1; } if (deep < 8) { st += deep; continue; } }   // (a sliver of it showing between two fronds: passed, the line goes on)
          if (!best || st + 60 * Math.abs(turn) < best.d + 60 * Math.abs(best.turn)) best = { x, y, d: st, turn }; break; }
        if (D && process.env.MF_MEND_WALK === String(e.id)) console.log(`   walk turn ${turn} stops at st ${st} (${bx0 + x},${by0 + y}) hole ${hole[q]} kept ${kept[q]} kind ${kind[q]} rgb ${rgb[3 * q]},${rgb[3 * q + 1]},${rgb[3 * q + 2]} inGap ${inGap}`);
        if (inGap >= 3 || st > thick + 3) break; } }   // (out of the hole into paper or another ink: nothing met)
    if (D) console.log(`   met ${best ? `${bx0 + best.x},${by0 + best.y} d ${best.d} turn ${best.turn}` : "nothing"}`);
    if (!best) continue;
    // (no line inside a surface: where what is behind the thing is already laid in there in much the line's own colour - soil showing between two fronds, joined on through the soil)
    if (base) { const dx = ux * Math.cos(best.turn) - uy * Math.sin(best.turn), dy = ux * Math.sin(best.turn) + uy * Math.cos(best.turn); let tot = 0, over = 0;
      for (let st = 1; st < best.d; st += 1) { const x = Math.round(e.cx + st * dx), y = Math.round(e.cy + st * dy); if (x < 0 || y < 0 || x >= bw || y >= bh || !gap(y * bw + x)) continue; tot += 1; const X = bx0 + x - base.x0, Y = by0 + y - base.y0; if (X < 0 || Y < 0 || X >= base.w || Y >= base.h || !base.ok[Y * base.w + X]) continue; const k = 4 * (Y * base.w + X); if (base.data[k + 3] >= 200 && Math.abs(base.data[k] - col[0]) + Math.abs(base.data[k + 1] - col[1]) + Math.abs(base.data[k + 2] - col[2]) < 150) over += 1; }
      if (tot >= 6 && over > 0.5 * tot) { if (D) console.log("   no line: the surface behind is already laid in there"); continue; } }
    // (what is met: another line end that runs the same way, or a solid shape - never the side of a line)
    const gl = Math.hypot(best.x - e.cx, best.y - e.cy) || 1, T = lie(Math.round(best.x + (12 * (best.x - e.cx)) / gl), Math.round(best.y + (12 * (best.y - e.cy)) / gl), 18, col); if (!T) continue;
    const solid = T.n > 0.72 * Math.PI * 18 * 18 || T.n > 2.4 * thick * 36 || (T.wide > 2.5 * thick && T.len > 2.5 * thick);   // (the look's whole round is ink: a solid shape)
    if (D) console.log(`   T n ${T.n} len ${T.len.toFixed(0)} wide ${T.wide.toFixed(0)} solid ${solid} dot ${Math.abs(T.ux * ux + T.uy * uy).toFixed(2)}`);
    let to: End | null = null; if (!solid) { let near2 = 100; for (let dy = -6; dy <= 6; dy += 1) for (let dx = -6; dx <= 6; dx += 1) { const u = best.x + dx, v = best.y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const id = endOf[v * bw + u]; if (id >= 0 && id !== e.id && dx * dx + dy * dy < near2) { near2 = dx * dx + dy * dy; to = ends[id]; } } }
    if (!solid && Math.abs(T.ux * ux + T.uy * uy) < 0.8 && (!to || process.env.MF_MEND_JOINT === "0")) continue;   // (the side of another line: no; another line's very END at an angle: a joint - an elbow, a knee)
    // (a thin sliver is joined over a short gap only: the longer the bridge, the more of a line there has to be - read at BOTH its ends, as the end half hidden by the thing looks thinner than it is)
    const lineThick = solid || process.env.MF_MEND_BOTH === "0" ? L.thick : Math.max(L.thick, Math.min(T.thick, 2 * L.thick + 2));
    if (best.d > Math.max(40, 22 * lineThick)) { if (D) console.log("   too far for so thin a line"); continue; }
    const drawThick = lineThick > L.thick ? Math.max(thick, Math.min(22, Math.min(T.wide, 1.25 * lineThick))) : thick;
    joins.push({ from: e, to, x: to ? to.cx : best.x, y: to ? to.cy : best.y, d: best.d, thick: drawThick, col, turn: best.turn }); }
  // (one line per join: two ends that meet each other are joined once; a solid shape takes only the nearest line that reaches it at a place)
  const paintSeg = (ax: number, ay: number, bx: number, by: number, half: number, c: number[]) => { const [cr, cg, cb] = c, vx = bx - ax, vy = by - ay, vv = vx * vx + vy * vy || 1;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - half - 1)); y <= Math.min(bh - 1, Math.ceil(Math.max(ay, by) + half + 1)); y += 1) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - half - 1)); x <= Math.min(bw - 1, Math.ceil(Math.max(ax, bx) + half + 1)); x += 1) { const q = y * bw + x; if (!hole[q] && !(FRINGE && kind[q] === 1)) continue;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / vv)), d = Math.hypot(x - ax - t * vx, y - ay - t * vy), a = Math.max(0, Math.min(1, half + 0.5 - d)); if (a <= 0) continue;
      if (ok[q] && data[4 * q + 3] === 255) { data[4 * q] = Math.round(data[4 * q] + a * (cr - data[4 * q])); data[4 * q + 1] = Math.round(data[4 * q + 1] + a * (cg - data[4 * q + 1])); data[4 * q + 2] = Math.round(data[4 * q + 2] + a * (cb - data[4 * q + 2])); }
      else { const had = ok[q] ? data[4 * q + 3] / 255 : 0, na = Math.max(a, had); data[4 * q] = cr; data[4 * q + 1] = cg; data[4 * q + 2] = cb; data[4 * q + 3] = Math.round(255 * na); ok[q] = 1; } }
  };
  joins.sort((a, b) => a.d - b.d); const used = new Set<number>(), blobs: { x: number; y: number }[] = [];
  for (const j of joins) { if (used.has(j.from.id)) continue;
    if (j.to) { if (used.has(j.to.id)) continue; used.add(j.to.id); } else { if (blobs.some((b) => Math.hypot(b.x - j.x, b.y - j.y) < 14)) continue; blobs.push({ x: j.x, y: j.y }); }
    used.add(j.from.id);
    paintSeg(j.from.cx, j.from.cy, j.x, j.y, j.thick / 2, j.col);
    nLines += 1; }
  // 2b. (Dec 10, his limbs behind the carrot leaves: an arm that bends, a knee.) THE OPEN ENDS ARE PAIRED: two line ends of one ink, each
  // pointing to the other (within 60 degrees), with the hole between them, are one line - drawn as the smooth curve both ends point along,
  // as a hand would draw it on. The curve may only run through the hole or the line's own ink: where it would cross paper that shows, the
  // line was not hidden there - no pair. MF_MEND_CURVE=0: as before.
  if (process.env.MF_MEND_CURVE !== "0") { const open = [...endInfo.keys()].filter((id) => !used.has(id)), pairs: { a: number; b: number; s: number }[] = [];
    for (let i = 0; i < open.length; i += 1) for (let k = i + 1; k < open.length; k += 1) { const A = ends[open[i]], B = ends[open[k]], ia = endInfo.get(A.id)!, ib = endInfo.get(B.id)!;
      if (piece[A.px[0]] >= 0 && piece[A.px[0]] === piece[B.px[0]]) continue;
      if (Math.abs(ia.col[0] - ib.col[0]) + Math.abs(ia.col[1] - ib.col[1]) + Math.abs(ia.col[2] - ib.col[2]) >= 110) continue;
      const dx = B.cx - A.cx, dy = B.cy - A.cy, d = Math.hypot(dx, dy); if (d < 6 || d > Math.min(260, Math.max(40, 22 * Math.max(ia.Lt, ib.Lt)))) continue;
      if (Math.max(ia.thick, ib.thick) > 2.5 * Math.min(ia.thick, ib.thick) + 1) continue;
      const ca = (ia.ux * dx + ia.uy * dy) / d, cb = -(ib.ux * dx + ib.uy * dy) / d; if (D) console.log(`  pair? ${bx0 + A.cx},${by0 + A.cy} ${bx0 + B.cx},${by0 + B.cy} d ${d.toFixed(0)} ca ${ca.toFixed(2)} cb ${cb.toFixed(2)}`); if (ca < 0.5 || cb < 0.5) continue;
      const P1x = A.cx + (ia.ux * d) / 3, P1y = A.cy + (ia.uy * d) / 3, P2x = B.cx + (ib.ux * d) / 3, P2y = B.cy + (ib.uy * d) / 3, n = Math.max(8, Math.ceil(d / 2));
      let gaps = 0, bad = false; for (let t = 1; t < n; t += 1) { const u = t / n, w = 1 - u, x = Math.round(w * w * w * A.cx + 3 * w * w * u * P1x + 3 * w * u * u * P2x + u * u * u * B.cx), y = Math.round(w * w * w * A.cy + 3 * w * w * u * P1y + 3 * w * u * u * P2y + u * u * u * B.cy);
        if (x < 0 || y < 0 || x >= bw || y >= bh) { bad = true; break; } const q = y * bw + x; if (gap(q)) { gaps += 1; continue; } if (FRINGE && !hole[q] && kind[q] === 1) continue; if (ink(q) && likeCol(q, ia.col)) continue; bad = true; break; }
      if (D) console.log(`    path bad ${bad} gaps ${gaps}/${n - 1}`);       if (bad || gaps < 0.5 * (n - 1)) continue;
      pairs.push({ a: A.id, b: B.id, s: d * (3 - ca - cb) }); }
    pairs.sort((p, q) => p.s - q.s);
    for (const pr of pairs) { if (used.has(pr.a) || used.has(pr.b)) continue; used.add(pr.a); used.add(pr.b); const A = ends[pr.a], B = ends[pr.b], ia = endInfo.get(pr.a)!, ib = endInfo.get(pr.b)!, d = Math.hypot(B.cx - A.cx, B.cy - A.cy);
      const P1x = A.cx + (ia.ux * d) / 3, P1y = A.cy + (ia.uy * d) / 3, P2x = B.cx + (ib.ux * d) / 3, P2y = B.cy + (ib.uy * d) / 3, n = Math.max(4, Math.ceil(d / 6)), half = (ia.thick + ib.thick) / 4;
      let px = A.cx, py = A.cy; for (let t = 1; t <= n; t += 1) { const u = t / n, w = 1 - u, x = w * w * w * A.cx + 3 * w * w * u * P1x + 3 * w * u * u * P2x + u * u * u * B.cx, y = w * w * w * A.cy + 3 * w * w * u * P1y + 3 * w * u * u * P2y + u * u * u * B.cy; paintSeg(px, py, x, y, half, ia.col); px = x; py = y; }
      if (D) console.log(`curve ${bx0 + A.cx},${by0 + A.cy} -> ${bx0 + B.cx},${by0 + B.cy} d ${d.toFixed(0)}`); nLines += 1; } }
  if (dbg) { dbg.kept = nKept + nBite; dbg.lines = nLines; }
  if (!nKept && !nLines && !nBite) return base;
  // (only the part that holds something is given back)
  let ix0 = bw, iy0 = bh, ix1 = -1, iy1 = -1; for (let q = 0; q < N; q += 1) { if (!ok[q]) continue; const x = q % bw, y = (q / bw) | 0; if (x < ix0) ix0 = x; if (x > ix1) ix1 = x; if (y < iy0) iy0 = y; if (y > iy1) iy1 = y; }
  if (ix1 < 0) return base;
  const cw = ix1 - ix0 + 1, ch = iy1 - iy0 + 1, cd = new Uint8Array(cw * ch * 4), co = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y += 1) { cd.set(data.subarray(4 * ((iy0 + y) * bw + ix0), 4 * ((iy0 + y) * bw + ix0 + cw)), 4 * y * cw); co.set(ok.subarray((iy0 + y) * bw + ix0, (iy0 + y) * bw + ix0 + cw), y * cw); }
  return { x0: bx0 + ix0, y0: by0 + iy0, w: cw, h: ch, data: cd, ok: co };
}
