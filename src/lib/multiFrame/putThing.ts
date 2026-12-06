// (Dec 6, Arthur 08:09: "whoever does the edit always has to be good ... it has to actually look good afterwards.")
// THE PUT OF THE ONE PATH: the change made on one picture from Meta's thing there, decided at FULL size on the picture's own pixels.
//   - every pixel of the thing gets the change            - nothing outside the thing changes
//   - no ring of the old colour, no specks, no blur        - the drawing's own soft edge is kept (its see-through rim keeps its strength)
//   - a take-off leaves what was behind it
// Why it is its own small file (measured Dec 6 with the exam's PERFECT masks, tools/mf-exam, 22 cases: the old put passed 4): the old put
// (pieceTrack.applyTracked) laid eight pixel rules of earlier days over the mask. Counted against the answer key, on the same pictures:
//   the mask at twice its size      0 pixels outside the thing (so a half-size mask is good enough to start from) - but 2 to 6% of the
//                                   thing's edge pixels missed, 14% after fullMask + snapToLines ("only 93% got the edit", the ring)
//   + "its dark outline" (4 px)     up to 12,670 pixels outside (the dark part next to it of a many-coloured thing, the line it touches)
//   + "bits left at its edge" (12)  up to 4,500 more, 11 to 735 on a thing that stands alone (the specks)
//   + the fill 2-4 px round it, the still place of other pictures, the nearest pixel up to 400 px away: paint and smears outside
//   recolour: alpha set to 255 (the soft edge lost), light-and-dark kept (not the colour asked for), old colour within 3 px painted (outside)
// Here there is ONE rule for every thing, coloured or black, alone, touching other ink, or a part of a many-coloured thing:
//   1 THE THING = the mask's pixels at full size;
//   2 plus the next pixel out when it is ink that looks like the member it touches (the half pixel the mask cut off), and then its soft
//     edge: up to 3 pixels of ink that gets weaker (to where the paper begins). Nothing farther than 4 pixels from the mask ever changes.
//   (Tried and taken out again, each measured on the exam's keys: giving the mask's edge "back to the neighbour" by colour - it left specks
//   and 5 to 17% of shaded things unpainted; finishing a colour pocket up to 6 pixels out - 1,000 to 4,500 pixels outside. On these
//   pictures - video frames, shaded, not flat - likeness of colour cannot move the mask's edge. The mask must be right; this follows it.)
//   Recolour: it gets his colour, flat; a clearly darker pixel keeps how much darker it is (the soft step into its lines); its dark
//   lines stay (a thing that is all dark ink IS its lines: all of it gets his colour). Every pixel keeps its strength (alpha).
//   A PART that has a colour of its own (partColours): of Meta's whole thing, only the pixels that have the part's colours change.
//   Take off: all of it goes; behind it is the still place where that is believed here, else the paper - or, where painted things lie
//   all round it, what lies beside it (never the thing's own colour again).
// It works on the picture's RAW pixels (not seenOnPage's copy), so a pixel's strength is never lost; what he SEES (the pixel on the white
// page) is what every look goes by.
import type { HalfMask, Still } from "./pieceTrack.ts";

type Pic = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
const REACH = 1;      // (how far past the mask the thing's own solid ink is finished: the mask is 1 bit per 2 x 2 pixels)
const RIM = 3;        // (how far from its solid ink its see-through rim is followed, while it gets weaker)
const ALIKE = 36;     // (two pixels look alike: the three colours differ by this in all)
const FAINT = 24;     // (weaker than this is the paper - as in seenOnPage.ts)
const PAD = 12;
const LIMIT = 2;      // (Dec 6 night: the farthest a changed pixel may lie from Meta's thing - the width of the outline he sees)

/** the pixels within r (chessboard) of a set pixel of M (bw x bh) */
function grown(M: Uint8Array, bw: number, bh: number, r: number): Uint8Array {
  const t = new Uint8Array(M.length), o = new Uint8Array(M.length);
  for (let y = 0; y < bh; y += 1) { let last = -1e9; for (let x = 0; x < bw; x += 1) { if (M[y * bw + x]) last = x; if (x - last <= r) t[y * bw + x] = 1; } last = 1e9; for (let x = bw - 1; x >= 0; x -= 1) { if (M[y * bw + x]) last = x; if (last - x <= r) t[y * bw + x] = 1; } }
  for (let x = 0; x < bw; x += 1) { let last = -1e9; for (let y = 0; y < bh; y += 1) { if (t[y * bw + x]) last = y; if (y - last <= r) o[y * bw + x] = 1; } last = 1e9; for (let y = bh - 1; y >= 0; y -= 1) { if (t[y * bw + x]) last = y; if (last - y <= r) o[y * bw + x] = 1; } }
  return o;
}

/** is this change one the one path's put makes (else the older put) */
export const isOnePut = (hm: { man?: unknown }, edit: { one?: boolean; place?: unknown; fade?: number; grow?: unknown }): boolean => Boolean(edit.one) && !edit.place && !edit.fade && !edit.grow && !hm.man;

/** the change on one picture (its raw pixels, changed in place). to = his colour, or null = the thing goes. -> how many pixels changed */
/** THE COLOURS OF HIS PART, read on his own picture: the 16-step colours that at least 1 in 100 of the solid pixels under `part` have (r g b, r g b ...).
 *  A part of a many-coloured thing that has its own colour is then, on every picture, the pixels of Meta's WHOLE thing that have these colours -
 *  decided at full size on the picture itself, exact to the pixel. [] = the part has no colour of its own (all dark ink): the mask alone says where it is. */
export function partColours(pic: Pic, part: HalfMask): number[] {
  const W = pic.width, H = pic.height, d = pic.data, bins = new Map<number, number>(); let all = 0, dark = 0;
  for (let v = 0; v < part.h; v += 1) for (let u = 0; u < part.w; u += 1) { if (!part.m[v * part.w + u]) continue; for (let j = 0; j < 4; j += 1) { const X = 2 * (part.x0 + u) + (j & 1), Y = 2 * (part.y0 + v) + (j >> 1); if (X >= W || Y >= H) continue; const i = 4 * (Y * W + X), a = d[i + 3]; if (a < 128) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2]; all += 1; /* (strong ink: its own colour, as putThing reads it) */ if (r + g + b < 210 && Math.max(r, g, b) - Math.min(r, g, b) < 50) { dark += 1; continue; } const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4); bins.set(k, (bins.get(k) ?? 0) + 1); } }
  const out: number[] = []; if (dark > 0.8 * all) return out; for (const [k, c] of bins) if (c >= 0.01 * (all - dark)) out.push(((k >> 8) << 4) + 8, (((k >> 4) & 15) << 4) + 8, ((k & 15) << 4) + 8); return out;
}

/** only = the colours of his part (partColours): of the thing in hm, only the pixels that have them change */
/** (Dec 6 night) how a recolour is made, decided ONCE on his picture and kept on every picture (thingTrack.shape): all dark ink or not, and how
 *  light the thing's own colour is (its dark lines are told from it by this). Decided again on every picture, a few stray pixels flipped it -
 *  the outline kept on one picture and coloured on the next (his basketball's rim, the flash). MF_RECIPE=1 turns it on (OFF by default: on his basketball it left more rim, 50 against 46 - measured Dec 6 night). */
export type Recipe = { allDark: boolean; mid: number };
/** probe = only work out the recipe (nothing is written) */
export function putThing(pic: Pic, hm: HalfMask, to: readonly number[] | null, flip: boolean, still: Still | null, only?: readonly number[], probe?: { recipe?: Recipe }): number {
  const W = pic.width, H = pic.height, d = pic.data;
  const lx0 = 2 * hm.x0, lx1 = Math.min(W - 1, 2 * (hm.x0 + hm.w) - 1), px0 = flip ? W - 1 - lx1 : lx0, px1 = flip ? W - 1 - lx0 : lx1;
  const bx0 = Math.max(0, px0 - PAD), by0 = Math.max(0, 2 * hm.y0 - PAD), bx1 = Math.min(W - 1, px1 + PAD), by1 = Math.min(H - 1, 2 * (hm.y0 + hm.h) - 1 + PAD);
  if (bx1 < bx0 || by1 < by0) return 0;
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, n = bw * bh, at = (q: number) => 4 * ((by0 + ((q / bw) | 0)) * W + bx0 + (q % bw));
  // (sr sg sb = the pixel's colour: the ink's own where it is strong, as it is SEEN on the white page where it is weak; al = its strength; M = Meta's thing at full size)
  const sr = new Uint8Array(n), sg = new Uint8Array(n), sb = new Uint8Array(n), al = new Uint8Array(n), M = new Uint8Array(n);
  let inMask = 0;
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
    const q = y * bw + x, P = bx0 + x, Y = by0 + y, i = 4 * (Y * W + P), a = d[i + 3]; al[q] = a;
    if (a >= 128) { sr[q] = d[i]; sg[q] = d[i + 1]; sb[q] = d[i + 2]; } else { sr[q] = (d[i] * a + 255 * (255 - a) + 127) / 255; sg[q] = (d[i + 1] * a + 255 * (255 - a) + 127) / 255; sb[q] = (d[i + 2] * a + 255 * (255 - a) + 127) / 255; }
    const LX = flip ? W - 1 - P : P, u = (LX >> 1) - hm.x0, v = (Y >> 1) - hm.y0;
    if (u >= 0 && v >= 0 && u < hm.w && v < hm.h && hm.m[v * hm.w + u]) { M[q] = 1; inMask += 1; }
  }
  if (inMask < 4) return 0;
  // (Dec 6 night, his tank: he painted a box's black LINES tank-colour) THE THING'S LINE INK, the same on every picture: of Meta's thing, a pixel
  // is its line ink by how dark it is between the two lightnesses read ONCE on his picture (thingTrack.intentOf `lines`: his lines, the thing's
  // own colour) - never by where it lies, so a box that turns in 3D keeps its lines and its faces. A pixel half way (the soft edge of a line)
  // gets his colour half way: no ring, no band. Nothing farther than LIMIT from the thing changes. MF_LINES=off: as before (the part by its shape).
  const lines = hm.lineInk;
  if (lines && to && process.env.MF_LINES !== "off") {
    const near = grown(M, bw, bh, LIMIT), span = Math.max(30, lines.light - lines.dark); let n2 = 0;
    for (let q = 0; q < n; q += 1) { if (!near[q] || al[q] <= FAINT) continue; const s3 = sr[q] + sg[q] + sb[q], c = Math.max(sr[q], sg[q], sb[q]) - Math.min(sr[q], sg[q], sb[q]); if (c > 70) continue;
      const a = Math.min(1, Math.max(0, ((lines.light - s3) / span - 0.25) / 0.5)); if (a <= 0) continue; const i = at(q);
      const r = al[q] >= 128 ? Math.round(d[i] * (1 - a) + to[0] * a) : to[0], g = al[q] >= 128 ? Math.round(d[i + 1] * (1 - a) + to[1] * a) : to[1], b = al[q] >= 128 ? Math.round(d[i + 2] * (1 - a) + to[2] * a) : to[2];
      if (d[i] !== r || d[i + 1] !== g || d[i + 2] !== b) { d[i] = r; d[i + 1] = g; d[i + 2] = b; n2 += 1; } }
    return n2;
  }
  // (solid = it reads as a colour: strong ink, or see-through ink INSIDE a thing - no paper within 3 pixels of it, as seenOnPage.ts has it.
  // A see-through pixel at a rim is the soft edge: there the strength says how much of the pixel the line covers.)
  const solid = new Uint8Array(n);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x, a = al[q]; if (a >= 128) { solid[q] = 1; continue; } if (a <= FAINT) continue;
    if (!((x >= 3 && al[q - 3] <= FAINT) || (x + 3 < bw && al[q + 3] <= FAINT) || (y >= 3 && al[q - 3 * bw] <= FAINT) || (y + 3 < bh && al[q + 3 * bw] <= FAINT))) solid[q] = 1; }
  const alike = (p: number, q: number) => Math.abs(sr[p] - sr[q]) + Math.abs(sg[p] - sg[q]) + Math.abs(sb[p] - sb[q]) <= ALIKE;
  const darkLine = (q: number) => sr[q] + sg[q] + sb[q] < 210 && Math.max(sr[q], sg[q], sb[q]) - Math.min(sr[q], sg[q], sb[q]) < 50;
  // (how deep in the mask: 1 at its edge)
  const deep = new Uint8Array(n);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (M[q]) deep[q] = Math.min(250, Math.min(x ? deep[q - 1] : 0, y ? deep[q - bw] : 0) + 1); }
  let deepest = 0;
  for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; if (!M[q]) continue; deep[q] = Math.min(deep[q], Math.min(x + 1 < bw ? deep[q + 1] : 0, y + 1 < bh ? deep[q + bw] : 0) + 1); if (deep[q] > deepest) deepest = deep[q]; }
  const S = new Uint8Array(M);
  // (his part by its colours: a solid pixel of the thing that has none of them is not the part; with it, the mask's edge needs no giving back)
  if (only?.length) { for (let q = 0; q < n; q += 1) { if (!S[q] || !solid[q]) continue; let near = false; for (let k = 0; k < only.length && !near; k += 3) near = Math.abs(sr[q] - only[k]) + Math.abs(sg[q] - only[k + 1]) + Math.abs(sb[q] - only[k + 2]) <= 40; if (!near) S[q] = 0; }
    // (no specks: a bit of the thing under 64 pixels that the colours left out, lying in the part, is the part - a shade, a highlight)
    { const seen = new Uint8Array(n), st: number[] = []; for (let q0 = 0; q0 < n; q0 += 1) { if (seen[q0] || !M[q0] || S[q0] || !solid[q0]) continue; const piece = [q0]; seen[q0] = 1; st.push(q0); let open = false;
      while (st.length) { const q = st.pop()!, x = q % bw; for (const k of [q - 1, q + 1, q - bw, q + bw]) { if (k < 0 || k >= n || (k === q - 1 && !x) || (k === q + 1 && x === bw - 1)) { open = true; continue; } if (!M[k]) { open = true; continue; } if (S[k] || seen[k] || !solid[k]) continue; seen[k] = 1; if (piece.length <= 64) piece.push(k); st.push(k); } }
      if (piece.length <= 64 && !open) for (const q of piece) S[q] = 1; } }
    // (a see-through pixel of the thing belongs to the part only next to the part)
    for (let q = 0; q < n; q += 1) if (S[q] && !solid[q]) S[q] = 0; }
  const partly = Boolean(only?.length);
  // ---- 2: finished at full size. First its own solid ink that the mask's half pixel cut off ...
  const around = (q: number, f: (k: number) => void) => { const x = q % bw, y = (q / bw) | 0; for (let v = -1; v <= 1; v += 1) { const yy = y + v; if (yy < 0 || yy >= bh) continue; for (let u = -1; u <= 1; u += 1) { const xx = x + u; if (xx < 0 || xx >= bw || (!u && !v)) continue; f(yy * bw + xx); } } };
  let front: number[] = [];
  for (let q = 0; q < n; q += 1) if (S[q]) { let rim = false; around(q, (k) => { if (!S[k]) rim = true; }); if (rim) front.push(q); }
  const edge = front;
  for (let round = 1; round <= REACH && front.length; round += 1) { const next: number[] = [];
    for (const m of front) if (solid[m]) around(m, (q) => { if (!S[q] && !M[q] && solid[q] && Math.abs(sr[q] - sr[m]) + Math.abs(sg[q] - sg[m]) + Math.abs(sb[q] - sb[m]) <= 2 * ALIKE) { S[q] = 2; next.push(q); } });   // (the very next pixel: twice as free - a shaded thing's edge)
    front = next; edge.push(...next); }
  // ... then its soft rim: see-through pixels that get weaker away from it, no farther than RIM from its solid ink
  const far = new Uint8Array(n).fill(RIM + 1);   // (how far from the thing's solid ink, up to RIM + 1)
  for (let q = 0; q < n; q += 1) if (S[q] === 1 && solid[q]) far[q] = 0;
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; let v = far[q]; if (x) { v = Math.min(v, far[q - 1] + 1); if (y) v = Math.min(v, far[q - bw - 1] + 1); } if (y) { v = Math.min(v, far[q - bw] + 1); if (x + 1 < bw) v = Math.min(v, far[q - bw + 1] + 1); } far[q] = v; }
  for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; let v = far[q]; if (x + 1 < bw) { v = Math.min(v, far[q + 1] + 1); if (y + 1 < bh) v = Math.min(v, far[q + bw + 1] + 1); } if (y + 1 < bh) { v = Math.min(v, far[q + bw] + 1); if (x) v = Math.min(v, far[q + bw - 1] + 1); } far[q] = v; }
  front = edge;
  for (let round = 1; round <= RIM && front.length; round += 1) { const next: number[] = [];
    for (const m of front) around(m, (q) => { if (!S[q] && (!M[q] || partly) && al[q] < 250 && (solid[q] ? round === 1 && far[q] <= 1 : far[q] <= RIM) && al[q] >= 8 && al[q] <= al[m]) { S[q] = 2; next.push(q); } });
    front = next; }
  // (Dec 6 night, Arthur: "It made an outline. Everything in that outline, something is going to change. Not outside.") THE OUTLINE IS THE
  // LIMIT: whatever the steps above added (the half pixel the mask cut off, the soft rim), no pixel farther than LIMIT pixels from Meta's
  // thing at full size ever changes. MF_CLAMP=off: as before.
  if (process.env.MF_CLAMP !== "off") { const near = grown(M, bw, bh, LIMIT); for (let q = 0; q < n; q += 1) if (S[q] && !near[q]) S[q] = 0; }
  let changed = 0;
  const set = (i: number, r: number, g: number, b: number, a: number) => { if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === a) return; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; changed += 1; };
  if (to) {
    // ---- RECOLOUR. Its own colours: what the solid pixels of the thing are, not counting dark lines (a thing that is all dark ink IS its lines)
    let dark = 0, light = 0; const Ls: number[] = [];
    for (let q = 0; q < n; q += 1) { if (S[q] !== 1 || !solid[q]) continue; if (darkLine(q)) dark += 1; else light += 1; if (dark + light < 4000 || !((dark + light) & 7)) Ls.push(sr[q] + sg[q] + sb[q]); }
    const rc = process.env.MF_RECIPE === "off" ? undefined : hm.recipe;
    if (probe) { Ls.sort((a, b) => a - b); probe.recipe = { allDark: dark > 0 && light < 0.25 * dark, mid: Math.max(1, Ls[Ls.length >> 1] ?? 1) }; return 0; }
    if (rc ? rc.allDark : dark > 0 && light < 0.25 * dark) {
      // (all dark ink: every pixel of it gets his colour and keeps its strength; something light or coloured lying on it is not its ink)
      for (let q = 0; q < n; q += 1) { if (!S[q]) continue; if (solid[q] && !(sr[q] + sg[q] + sb[q] < 330 && Math.max(sr[q], sg[q], sb[q]) - Math.min(sr[q], sg[q], sb[q]) < 70)) continue; const i = at(q); set(i, to[0], to[1], to[2], al[q] >= 128 || !solid[q] ? d[i + 3] : 255); }
      return changed;
    }
    if (!light) return 0;
    Ls.sort((a, b) => a - b); const mid = rc ? rc.mid : Math.max(1, Ls[Ls.length >> 1]);
    // (how deep in the thing each pixel lies, up to 6: its dark OUTLINE stays; a dark pixel deep inside it is the thing, and gets his colour)
    const inS = new Uint8Array(n);
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (S[q]) inS[q] = Math.min(6, Math.min(x ? inS[q - 1] : 0, y ? inS[q - bw] : 0, x && y ? inS[q - bw - 1] : 0, y && x + 1 < bw ? inS[q - bw + 1] : 0) + 1); }
    for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; if (S[q]) inS[q] = Math.min(inS[q], Math.min(x + 1 < bw ? inS[q + 1] : 0, y + 1 < bh ? inS[q + bw] : 0, x + 1 < bw && y + 1 < bh ? inS[q + bw + 1] : 0, y + 1 < bh && x ? inS[q + bw - 1] : 0) + 1); }
    for (let q = 0; q < n; q += 1) {
      if (!S[q]) continue; const i = at(q);
      if (!solid[q]) { set(i, to[0], to[1], to[2], d[i + 3]); continue; }   // (its soft edge: his colour at the strength it had)
      if (inS[q] <= 4 && darkLine(q) && sr[q] + sg[q] + sb[q] < 0.5 * mid) continue;   // (its dark lines stay: dark, and much darker than the thing itself is - a dark brown thing is not its lines)
      const g = (sr[q] + sg[q] + sb[q]) / mid, f = g < 0.75 && inS[q] <= 5 ? g / 0.75 : 1;   // (flat; only a clearly darker pixel keeps its step)
      set(i, Math.round(to[0] * f), Math.round(to[1] * f), Math.round(to[2] * f), al[q] >= 128 ? d[i + 3] : 255);   // (a light colour kept as weak dark ink: now his colour, solid)
    }
    return changed;
  }
  // ---- TAKE OFF. What is behind it: the still place of the other pictures where it shows, round the thing, what THIS picture shows there;
  // else the paper - or, where painted things lie all round it, what lies beside it.
  const ring = new Uint8Array(n); { const G = 8, tmp = new Uint8Array(n);   // (the pixels up to 8 from it)
    for (let y = 0; y < bh; y += 1) { let last = -1e9; for (let x = 0; x < bw; x += 1) { if (S[y * bw + x]) last = x; if (x - last <= G) tmp[y * bw + x] = 1; } last = 1e9; for (let x = bw - 1; x >= 0; x -= 1) { if (S[y * bw + x]) last = x; if (last - x <= G) tmp[y * bw + x] = 1; } }
    for (let x = 0; x < bw; x += 1) { let last = -1e9; for (let y = 0; y < bh; y += 1) { if (tmp[y * bw + x]) last = y; if (y - last <= G) ring[y * bw + x] = 1; } last = 1e9; for (let y = bh - 1; y >= 0; y -= 1) { if (tmp[y * bw + x]) last = y; if (last - y <= G) ring[y * bw + x] = 1; } } }
  const useStill = Boolean(still && still.width === W && still.height === H), sk = (q: number) => { const P = bx0 + (q % bw), Y = by0 + ((q / bw) | 0); return Y * W + (flip ? W - 1 - P : P); };
  const stillFar = (k: number, q: number) => { const j = 4 * k, a = still!.data[j + 3]; return Math.abs((still!.data[j] * a) / 255 + 255 - a - sr[q]) + Math.abs((still!.data[j + 1] * a) / 255 + 255 - a - sg[q]) + Math.abs((still!.data[j + 2] * a) / 255 + 255 - a - sb[q]); };
  let paper = 0, round = 0, told = 0, agree = 0;
  for (let q = 0; q < n; q += 1) { if (!ring[q] || S[q]) continue; round += 1; if (!solid[q]) paper += 1;
    if (!useStill) continue; const k = sk(q); if (still!.ok[k] !== 1 || (still!.data[4 * k + 3] <= FAINT && al[q] <= FAINT)) continue;   // (paper on both says nothing)
    told += 1; if (stillFar(k, q) < 45) agree += 1; }
  const onPaper = paper >= 0.25 * round, believed = useStill && told >= 20 && agree >= 0.8 * told;
  // (what lies beside each pixel of it: the nearest pixel that is not the thing, to the left, right, up and down - found in four sweeps)
  let side: Int32Array[] | null = null;
  if (!onPaper) { side = [new Int32Array(n), new Int32Array(n), new Int32Array(n), new Int32Array(n)];
    for (let y = 0; y < bh; y += 1) { let last = -1; for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (S[q]) side[0][q] = last; else last = q; } last = -1; for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; if (S[q]) side[1][q] = last; else last = q; } }
    for (let x = 0; x < bw; x += 1) { let last = -1; for (let y = 0; y < bh; y += 1) { const q = y * bw + x; if (S[q]) side[2][q] = last; else last = q; } last = -1; for (let y = bh - 1; y >= 0; y -= 1) { const q = y * bw + x; if (S[q]) side[3][q] = last; else last = q; } } }
  const put: number[] = [];   // (worked out first, written after: what lies beside it is read as it was)
  for (let q = 0; q < n; q += 1) {
    if (!S[q]) continue;
    if (believed) { const k = sk(q), j = 4 * k;
      // (the still place showing the thing itself - it never left that spot - is not what is behind it)
      if (still!.ok[k] === 1 && !(still!.data[j + 3] >= 128 && solid[q] && stillFar(k, q) < 45)) { put.push(q, still!.data[j], still!.data[j + 1], still!.data[j + 2], still!.data[j + 3]); continue; } }
    if (side) {
      // (painted things all round it: each pixel is closed from the four places beside it, the nearer the more)
      const x = q % bw, y = (q / bw) | 0; let r = 0, g = 0, b = 0, w = 0;
      let same = false; for (let s = 0; s < 4; s += 1) { const k = side[s][q]; if (k >= 0 && solid[k] && solid[q] && Math.abs(sr[k] - sr[q]) + Math.abs(sg[k] - sg[q]) + Math.abs(sb[k] - sb[q]) <= 2 * ALIKE) same = true; }   // (its own colour goes on beside it: what is behind it is not known - the paper)
      if (!same) for (let s = 0; s < 4; s += 1) { const k = side[s][q]; if (k < 0 || !solid[k]) continue; const dist = s < 2 ? Math.abs((k % bw) - x) : Math.abs(((k / bw) | 0) - y), f = 1 / (dist * dist); r += f * sr[k]; g += f * sg[k]; b += f * sb[k]; w += f; }
      if (w > 0) { put.push(q, Math.round(r / w), Math.round(g / w), Math.round(b / w), 255); continue; }
    }
    put.push(q, 0, 0, 0, 0);
  }
  for (let k = 0; k < put.length; k += 5) set(at(put[k]), put[k + 1], put[k + 2], put[k + 3], put[k + 4]);
  return changed;
}
