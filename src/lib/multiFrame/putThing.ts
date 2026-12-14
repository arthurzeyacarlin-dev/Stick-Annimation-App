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
//   Take off (rebuilt Dec 7 after Arthur's "a mirror of its surroundings"): only what looks like the thing on HIS frame goes; what is
//   new in front of it (a leg walking past) and a line running on through it (the ground) stay; the hole is the empty layer (his
//   background layer shows) or the still place where that is not the thing itself. Nothing is ever painted from what lies beside it.
// It works on the picture's RAW pixels (not seenOnPage's copy), so a pixel's strength is never lost; what he SEES (the pixel on the white
// page) is what every look goes by.
import type { HalfMask, Still } from "./pieceTrack.ts";
import type { Behind } from "./fillBehind.ts";
import { inside, type Clip } from "./shapeClip.ts";
import { fillAround } from "./fillAround.ts";
import { exactErase } from "./exactErase.ts";
import { mapErase, mapRecolour } from "./changeMap.ts";

type Pic = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
const ALIKE = 36;     // (two pixels look alike: the three colours differ by this in all)
const FAINT = 24;     // (weaker than this is the paper - as in seenOnPage.ts)
const PAD = 12;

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

/** (Dec 9, speed) ON HIS OWN PICTURE: does taking the thing off leave a shape to finish under it (a head under a cap)? Asked once per edit; when
 *  nothing is under it there, no picture looks for it (hm.noUnder) - what the thing covers elsewhere comes from the clip's own pictures
 *  (fillBehind.ts). Looking on every picture cost 100-180 ms a picture for a big thing with nothing under it (his punching bag: 16 s). */
export function underOnOwn(pic: Pic, hm: HalfMask): boolean {
  if (hm.isPart || process.env.MF_LOOK_UNDER === "0") return false;
  const ex = exactErase(pic, hm, false), hole: number[] = []; for (let q = 0; q < ex.idx.length; q += 1) if (ex.s[q] >= 0.999) hole.push(ex.idx[q]);
  if (!hole.length || !blobBeside(pic.data, hole, pic.width, pic.height)) return false;
  return lookUnder(pic.data, hole, pic.width).some((u) => u[4] > 0);
}
/** (Dec 9, speed: lookUnder took 85 of a take-off's 110 ms a picture, also when only thin lines touch the thing) is there a SOLID SHAPE right
 *  beside the hole - drawing that stays, at least 15 x 15 pixels of it filled, within 8 pixels of the hole? Only such a shape can be "the
 *  head under the cap" lookUnder finishes; thin lines (arms, a neck) never are. */
function blobBeside(d: Uint8ClampedArray | Uint8Array, hole: readonly number[], W: number, H: number): boolean {
  if (!hole.length) return false; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (const i of hole) { const p = i >> 2, x = p % W, y = (p - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const G = 24; x0 = Math.max(0, x0 - G); y0 = Math.max(0, y0 - G); x1 = Math.min(W - 1, x1 + G); y1 = Math.min(H - 1, y1 + G);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, inH = new Uint8Array(w * h), sum = new Int32Array((w + 1) * (h + 1)), hs = new Int32Array((w + 1) * (h + 1));
  for (const i of hole) { const p = i >> 2, x = p % W, y = (p - x) / W; inH[(y - y0) * w + x - x0] = 1; }
  for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { const i = 4 * ((y0 + y) * W + x0 + x), a = d[i + 3];
      const solid = !inH[y * w + x] && a > 128 && (d[i] * a) / 255 + 255 - a + (d[i + 1] * a) / 255 + 255 - a + (d[i + 2] * a) / 255 + 255 - a <= 720 ? 1 : 0;
      row += solid; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { row += inH[y * w + x]; hs[(y + 1) * (w + 1) + x + 1] = hs[y * (w + 1) + x + 1] + row; } }
  const K = 15, R = 8;
  for (let y = 0; y + K <= h; y += 2) for (let x = 0; x + K <= w; x += 2) { if (sum[(y + K) * (w + 1) + x + K] - sum[y * (w + 1) + x + K] - sum[(y + K) * (w + 1) + x] + sum[y * (w + 1) + x] < K * K) continue;
    // (the filled square: is the hole within R pixels of it?)
    const v0 = Math.max(0, y - R), v1 = Math.min(h, y + K + R), u0 = Math.max(0, x - R), u1 = Math.min(w, x + K + R);
    if (hs[v1 * (w + 1) + u1] - hs[v0 * (w + 1) + u1] - hs[v1 * (w + 1) + u0] + hs[v0 * (w + 1) + u0] > 0) return true; }
  return false;
}
/** only = the colours of his part (partColours): of the thing in hm, only the pixels that have them change */
/** (Dec 6 night) how a recolour is made, decided ONCE on his picture and kept on every picture (thingTrack.shape): all dark ink or not, and how
 *  light the thing's own colour is (its dark lines are told from it by this). Decided again on every picture, a few stray pixels flipped it -
 *  the outline kept on one picture and coloured on the next (his basketball's rim, the flash). MF_RECIPE=1 turns it on (OFF by default: on his basketball it left more rim, 50 against 46 - measured Dec 6 night). */
export type Recipe = { allDark: boolean; mid: number };
/** probe = only work out the recipe (nothing is written) */
export function putThing(pic: Pic, hm: HalfMask, to: readonly number[] | null, flip: boolean, still: Still | null, only?: readonly number[], probe?: { recipe?: Recipe }, back?: Behind | null, clip?: Clip | null): number {
  if (process.env.MF_DEBUG !== "law" || probe) return putCore(pic, hm, to, flip, still, only, probe, back, clip);
  const before = new Uint8Array(pic.data); const r = putCore(pic, hm, to, flip, still, only, probe, back, clip); lawLine(pic, hm, flip, before); return r;
}
// (Dec 7 16:42, Arthur: "Anything in a pixel outline, I want to change ... You get pencil out, you draw a circle, you get the fill button. It
// fills whatever is inside a circle ... Everything in there, pixel by pixel, right, gets changed, erased, colored ... my goal is simplicity.")
// THE EDIT = HIS FILL TOOL. The blue pixel outline he sees is drawn round Meta's answer in squares of 4 x 4 picture pixels
// (v1FixVersion.preview -> V1FixBar.outlineImage). THE SET = every pixel of every square inside that outline. Nothing else decides.
//   take off: every pixel of the set is emptied (his background layer shows). Nothing is painted into it.
//   recolour: every drawn pixel of the set gets exactly his colour (its strength kept: the soft edge stays soft).
//   nothing outside the set is ever touched.
function putCore(pic: Pic, hm: HalfMask, to: readonly number[] | null, flip: boolean, still: Still | null, only?: readonly number[], probe?: { recipe?: Recipe }, back?: Behind | null, clip?: Clip | null): number {
  void only;
  if (probe) return 0;
  // (Dec 10 13:15, Arthur's agreed plan) THE CHANGE MAP (changeMap.ts): a take-off empties exactly the blue pixels - Meta's thing, its own
  // colours, never his body - and lays in only the scenery seen there on most pictures. No other rule runs. MF_MAP=0 = as before.
  if (!to && hm.map && !flip && process.env.MF_MAP !== "0") return mapErase(pic, hm, hm.map, back ?? null);
  if (to && hm.map && !flip && !only && process.env.MF_MAP !== "0") return mapRecolour(pic, hm, hm.map, to);
  const W = pic.width, H = pic.height, d = pic.data;
  // (Dec 9 16:17, Arthur: "Did the pixel outline go anywhere near the arm? ... Then it should not do that.") THE TAKE-OFF IS EXACTLY THE TRACKED
  // THING (exactErase.ts): the tracker's own edge at full size, smooth - not the outline's squares, no reach past them. What was under it
  // (lookUnder, a whole thing only) and what was behind it (the clip's own pictures) are laid in as before. MF_EXACT_ERASE=0 = the old take-off.
  if (!to && process.env.MF_EXACT_ERASE !== "0") { const ex = exactErase(pic, hm, flip); if (!ex.idx.length) return 0; let n = 0;
    const hole: number[] = []; for (let q = 0; q < ex.idx.length; q += 1) if (ex.s[q] >= 0.999) hole.push(ex.idx[q]);
    // (the shape under it is finished over every pixel the take-off touches, its soft edge too: a hair of white stood between the shape and its finished part)
    const under = hm.isPart || hm.noUnder || process.env.MF_LOOK_UNDER === "0" || !blobBeside(d, hole, W, H) ? [] : lookUnder(d, ex.idx.length === hole.length ? hole : Array.from(ex.idx), W);
    // (the place as it was drawn before, for the last look at the end: a window round every pixel the take-off touches)
    let sx0 = W, sy0 = H, sx1 = -1, sy1 = -1; for (let q = 0; q < ex.idx.length; q += 1) { const p = ex.idx[q] >> 2, X = p % W, Y = (p / W) | 0; if (X < sx0) sx0 = X; if (X > sx1) sx1 = X; if (Y < sy0) sy0 = Y; if (Y > sy1) sy1 = Y; }
    sx0 = Math.max(0, sx0 - 4); sy0 = Math.max(0, sy0 - 4); sx1 = Math.min(W - 1, sx1 + 4); sy1 = Math.min(H - 1, sy1 + 4); const sw = sx1 - sx0 + 1, sh = sy1 - sy0 + 1;
    const inkAt = (x: number, y: number) => { const i = 4 * ((sy0 + y) * W + sx0 + x), a = d[i + 3]; return a > 20 && !(a >= 250 && d[i] >= 240 && d[i + 1] >= 240 && d[i + 2] >= 240); };
    const was = new Uint8Array(sw * sh); for (let y = 0; y < sh; y += 1) for (let x = 0; x < sw; x += 1) if (inkAt(x, y)) was[y * sw + x] = 1;
    for (let q = 0; q < ex.idx.length; q += 1) { const i = ex.idx[q], a = Math.round(d[i + 3] * (1 - ex.s[q])); if (a === d[i + 3]) continue; d[i + 3] = a; if (!a) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; } n += 1; }
    for (const [i, r, g, b, a] of under) { if (!a) continue; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; }
    // (Dec 9, his strip rubbed out of the bag's base: the fill laid the base's own ink back into the strip - two lumpy holes) a hole in a PART
    // of a thing shows what is behind the thing, never the thing itself: nothing is laid into it (as the take-off of a part always was).
    if (!hm.isPart && process.env.MF_FILL_BEHIND !== "off" && (back || still)) { const st = still && still.width === W && still.height === H ? still : null;
      // (Dec 9, his hat rubbed off: small black nubs stood on the edge of his head - the head as it stood on other pictures) where the shape under
      // it was just FINISHED (lookUnder), that shape's own ink is already decided on this picture: the same ink from other pictures is not laid
      // next to it (within 3 squares of 8). Anything else behind it, in another colour or further off, is laid as before.
      let uc: number[] | null = null; const nearU = new Set<number>(), CW = (W >> 3) + 1;
      if (process.env.MF_FILL_NOT_UNDER !== "0") for (const u of under) { if (!u[4]) continue; if (!uc) uc = [u[1], u[2], u[3]]; const p = u[0] >> 2, cx = (p % W) >> 3, cy = ((p / W) | 0) >> 3; if (nearU.has(cy * CW + cx)) continue; for (let b2 = -3; b2 <= 3; b2 += 1) for (let a2 = -3; a2 <= 3; a2 += 1) nearU.add((cy + b2) * CW + cx + a2); }
      for (let q = 0; q < ex.idx.length; q += 1) { const i = ex.idx[q]; if (d[i + 3] >= 255) continue; const p = i >> 2, X = p % W, Y = (p / W) | 0; let sd: Uint8Array | Uint8ClampedArray | null = null, k = 0;
        if (back && !flip) { const x = X - back.x0, y = Y - back.y0; if (x >= 0 && y >= 0 && x < back.w && y < back.h && back.ok[y * back.w + x]) { sd = back.data; k = 4 * (y * back.w + x); } }
        if (!sd && !back && st && (st.ok[p] === 1 || st.ok[p] === 2))   /* (Dec 9: with the nearest pictures' answer, the still place is already in it - fillBehind.ts) */ { sd = st.data; k = i; }
        if (!sd) continue; const sa = sd[k + 3]; if (!sa) continue;
        const seen = (c: number) => (sd![k + c] * sa) / 255 + 255 - sa; if (seen(0) + seen(1) + seen(2) > 690) continue;   // (paper behind it: stays empty)
        if (uc && nearU.has((Y >> 3) * CW + (X >> 3)) && Math.abs(seen(0) - uc[0]) + Math.abs(seen(1) - uc[1]) + Math.abs(seen(2) - uc[2]) < 120) continue;
        const A = d[i + 3] / 255, B = sa / 255, ao = A + B * (1 - A), mix = (c: number) => Math.round((d[i + c] * A + sd![k + c] * B * (1 - A)) / ao);
        d[i] = mix(0); d[i + 1] = mix(1); d[i + 2] = mix(2); d[i + 3] = Math.round(255 * ao); } }
    // THE LAST LOOK (Dec 9, his hat rubbed off: on four pictures a dot of one to three pixels stood beside his head, and on one a 5-pixel bit
    // the hat had hung on). When all is done, a dot under 14 pixels that hangs on to nothing, and is either made of pixels this edit laid or
    // changed, or lay against ink that is now gone, is not a drawing: it goes. A dot he drew himself (nothing next to it went) is never touched.
    if (process.env.MF_ERASE_SWEEP !== "0") { const tch = new Uint8Array(sw * sh), seenS = new Uint8Array(sw * sh);
      for (let q = 0; q < ex.idx.length; q += 1) { const p = ex.idx[q] >> 2; tch[(((p / W) | 0) - sy0) * sw + (p % W) - sx0] = 1; }
      for (let q0 = 0; q0 < sw * sh; q0 += 1) { if (seenS[q0] || !inkAt(q0 % sw, (q0 / sw) | 0)) continue; const comp = [q0]; seenS[q0] = 1; let big = false, all = true, lost = false;
        for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % sw, y = (q / sw) | 0; if (!x || !y || x === sw - 1 || y === sh - 1 || comp.length >= 14) { big = true; break; } if (!tch[q]) all = false;
          for (let b2 = -1; b2 <= 1; b2 += 1) for (let a2 = -1; a2 <= 1; a2 += 1) { const k = (y + b2) * sw + x + a2; if (inkAt(x + a2, y + b2)) { if (!seenS[k]) { seenS[k] = 1; comp.push(k); } } else if (was[k]) lost = true; } }
        if (big) { for (let t = 0; t < comp.length; t += 1) { /* (the rest of a big one is walked so it is not started again) */ const q = comp[t], x = q % sw, y = (q / sw) | 0; for (let b2 = -1; b2 <= 1; b2 += 1) for (let a2 = -1; a2 <= 1; a2 += 1) { const X = x + a2, Y = y + b2; if (X < 0 || Y < 0 || X >= sw || Y >= sh) continue; const k = Y * sw + X; if (!seenS[k] && inkAt(X, Y)) { seenS[k] = 1; comp.push(k); } } } continue; }
        if (all || lost) for (const q of comp) { const i = 4 * ((sy0 + ((q / sw) | 0)) * W + sx0 + (q % sw)); d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; n += 1; } } }
    return n; }
  // (a square is on when any of Meta's 2 x 2 cells in it is on - exactly as the outline is drawn)
  const cw = Math.ceil(hm.w / 2), ch = Math.ceil(hm.h / 2), cell = new Uint8Array(cw * ch); let cells = 0;
  for (let v = 0; v < hm.h; v += 1) for (let u = 0; u < hm.w; u += 1) if (hm.m[v * hm.w + u]) { const c = (v >> 1) * cw + (u >> 1); if (!cell[c]) { cell[c] = 1; cells += 1; } }
  if (!cells) return 0;
  // (EDGE = how far into the blue line the edit reaches: the line is drawn on the squares just outside, so the thing's own soft edge lies UNDER
  // it - he cannot see it before, and it would stay as a ghost ring after. The edit goes up to the middle of the blue line.)
  const R = Number(process.env.MF_FILL_EDGE ?? 2), RB = process.env.MF_CUT !== "old" ? Math.max(R, 8) : R;   // (the clean cut reaches a little further: room for it)
  const lx0 = 2 * hm.x0, lx1 = Math.min(W - 1, 2 * hm.x0 + 4 * cw - 1 + RB), px0 = Math.max(0, flip ? W - 1 - lx1 : lx0 - RB), px1 = Math.min(W - 1, flip ? W - 1 - lx0 + RB : lx1);
  const py0 = Math.max(0, 2 * hm.y0 - RB), py1 = Math.min(H - 1, 2 * hm.y0 + 4 * ch - 1 + RB), bw = px1 - px0 + 1, bh = py1 - py0 + 1;
  if (bw <= 0 || bh <= 0) return 0;
  const inn = new Uint8Array(bw * bh);
  for (let Y = py0; Y <= py1; Y += 1) for (let X = px0; X <= px1; X += 1) { const LX = flip ? W - 1 - X : X, ox = LX - lx0, oy = Y - 2 * hm.y0; if (ox < 0 || oy < 0) continue; const cu = ox >> 2, cv = oy >> 2;
    if (cu < cw && cv < ch && cell[cv * cw + cu]) inn[(Y - py0) * bw + X - px0] = 1; }
  const set: number[] = [];
  // (Dec 8 14:19, Arthur: "these pixel outlines ... making those pixelated erases ... outlines of glitchiness because of those pixels flashing")
  // THE CLEAN CUT (MF_CUT=old = the 4 x 4 squares, as before): the cut is made at FULL size from Meta's half-size answer, its edge follows the
  // drawing's own colour edges, and where nothing in the picture says where the thing ends (its black leg running on into the black seat) the
  // edge is a soft 2-pixel fade, not a step. clean[q] = how much of the change pixel q gets (0..1).
  // (measured 14:55 on the 14 saved edits: where the thing meets ANOTHER colour, the look below already finds its edge by colour inside the
  // squares, steady from frame to frame - a tighter cut there made it wobble. So the squares stay the place the look works in, and the
  // clean cut changes only the joins where the same ink runs on: there the square steps become Meta's own smooth edge, softly faded.)
  const clean = process.env.MF_CUT !== "old" ? cleanCut(pic, hm, flip, px0, py0, bw, bh) : null;
  { const reach = R > 0 ? grown(inn, bw, bh, R) : inn; for (let q = 0; q < bw * bh; q += 1) if (reach[q]) set.push(4 * ((py0 + ((q / bw) | 0)) * W + px0 + (q % bw))); }
  // (a thing of dark ink only - a black stick figure, his driver: the look has no colour of its own to go by, so the squares WERE its edge, the
  // "pixelated erase". There the clean cut's own colour decision is the edge: the squares' pixels that are not it stay; past the squares only its soft rim goes.)
  let cut: Float32Array | null = clean && process.env.MF_CUT_FADE === "1" ? clean.fade : null;
  // (Dec 9 night, his red leg, picture 184: the two legs lay side by side with a hair of paper between them - the soft edges of two lines and
  // that hair made a fifth of the squares "not dark", so THIS picture was read as a thing with a light fill and dark lines: the hair of paper
  // turned red and both legs stayed black. One black picture in a red leg: a flash.) What his part is made of is decided ONCE, on his own
  // picture: a part that is LINES of one plain DARK ink (hm.ink) is its ink on every picture - never read again from the pixels that happen
  // to lie in the squares. So there the clean cut is the edge and every pixel of that ink gets his colour by how dark it is, as on all the
  // other pictures; what is plainly ANOTHER colour inside the squares (otherThanInk) stays as drawn. MF_INK_ONCE=off = read on each picture.
  const inkNow = inkOnly(d, set), inkPart = !inkNow && darkInk(hm.ink) && process.env.MF_INK_ONCE !== "off";
  if (clean && (inkNow || inkPart)) { cut = cut ? new Float32Array(cut) : new Float32Array(bw * bh).fill(-1); const have = new Set(set);
    // (Dec 8: past the squares the cut takes only the soft grey rim of the line, never solid ink - a leg going on past a shoe stays whole)
    for (let q = 0; q < bw * bh; q += 1) { if (clean.tight[q] < 0) continue; const i = 4 * ((py0 + ((q / bw) | 0)) * W + px0 + (q % bw)); cut[q] = clean.tight[q]; if (clean.tight[q] === 1 && !have.has(i) && (d[i + 3] < 250 || d[i] + d[i + 1] + d[i + 2] > 210)) set.push(i); } }
  // (Dec 9 night) THE CUT AT A JOINT OF THE SAME INK (jointCut): where the rest of the thing's ink lies beside his line, a pixel's share is by which of the two it is nearer to
  { const jc = jointCut(hm, flip, W, px0, py0, bw, bh); if (jc) { const base = cut; cut = base ? new Float32Array(base) : new Float32Array(bw * bh).fill(-1); for (let q = 0; q < bw * bh; q += 1) if (jc[q] >= 0 && jc[q] < 1) cut[q] = (cut[q] < 0 ? 1 : cut[q]) * jc[q]; } }
  let changed = 0; const room = hm.ownCount ? Math.max(0, 4 * (1.3 * hm.ownCount - hm.count)) : 0;
  // (how much of the change a pixel gets: all of it, but at a join of the same ink its share of the clean cut's soft edge)
  const cutShare = (i: number): number => { if (!cut) return 1; const p = i >> 2, X = p % W, Y = (p - X) / W, q = (Y - py0) * bw + X - px0; return X < px0 || Y < py0 || X > px1 || Y > py1 || cut[q] < 0 ? 1 : cut[q]; };
  // (Dec 8 18:05, Arthur: "no rough outlines, no pixelated stuff ... what if something had to go behind?") HIS EXACT SHAPE, CARRIED (shapeClip.ts):
  // the edit is kept inside the shape it has on his own picture, laid onto this one. Not when it would leave out much of what is drawn in the
  // squares (the thing bent or turned here): then as before. MF_CLIP=0 = as before everywhere.
  // (Dec 9 night, his red leg, picture 35: the shape is STIFF and a leg bends - it sat on the bent leg just well enough to be laid on, and cut
  // the foot off.) Where a part that is lines is SURE (hm.sure, jointPart.ts: far from the rest of the thing - a limb down to its free
  // end) the carried shape takes nothing out; it still shapes the end where his part runs on into the thing (the hip). A pixel counts as
  // sure within 2 half pixels of a sure one (the squares and their soft rim). MF_CLIP_KEEP=0 = the shape everywhere, as before.
  // (the sure place is counted from the mask's corner and holds only for the very mask it was made for: a mask moved by his drag takes it along, a mask
  // changed since then - another size or count - has none: the shape everywhere, as before)
  const s0 = hm.sure, kp = s0 && process.env.MF_CLIP_KEEP !== "0" && s0.of[0] === hm.w && s0.of[1] === hm.h && s0.of[2] === hm.count ? { x0: hm.x0 + s0.dx, y0: hm.y0 + s0.dy, w: s0.w, h: s0.h, m: s0.m } : null;
  const sure = (X: number, Y: number): boolean => { if (!kp) return false; const u = (X >> 1) - kp.x0, v = (Y >> 1) - kp.y0; if (u < -2 || v < -2 || u >= kp.w + 2 || v >= kp.h + 2) return false;
    for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const x = u + a, y = v + b; if (x >= 0 && y >= 0 && x < kp.w && y < kp.h && kp.m[y * kp.w + x]) return true; } return false; };
  let useClip = Boolean(clip) && !flip && process.env.MF_CLIP !== "0" && plainOnly(d, set);   // (a thing with a colour of its own: its colour edges already part it from what it touches - his blue curve bent away from the carried shape. A black or GREY line touches other lines of its kind: his grey leg 9c81 bled onto the other leg without it)
  if (useClip) { let drawn = 0, out = 0; for (let k = 0; k < set.length; k += 3) { const i = set[k]; if (d[i + 3] < 128 || d[i] + d[i + 1] + d[i + 2] > 690) continue; drawn += 1; const p = i >> 2; if (inside(clip!, p % W, (p / W) | 0) < 0.5) out += 1; }
    if (!drawn || out > 0.3 * drawn) useClip = false; if (process.env.MF_CLIP_DEBUG) console.error(`[clip] fit ${clip!.fit.toFixed(2)} out ${out}/${drawn} ${useClip ? "on" : "OFF"}`); }
  // (18:24, his red bulldozer frame 71: the shape did not quite fit the body's end and a black piece of the BODY stayed) a piece the shape leaves
  // out is only left out when it joins onto ink that is not being changed - the edit running onto his arm or a leg line. A piece with mostly
  // paper round it is the thing itself where the shape did not fit: it is changed, as before.
  const rescued = new Set<number>();
  const rescue = (res: readonly number[]) => { if (!useClip || !res.length) return; const R = new Set(res), out = new Set<number>();
    for (const i of res) { const p = i >> 2, X = p % W, Y = (p / W) | 0; if (inside(clip!, X, Y) < 0.5 && !sure(X, Y)) out.add(i); } if (!out.size) return;
    const paperAt = (i: number) => { const a = d[i + 3]; return a < 40 || (d[i] * a) / 255 + 255 - a + (d[i + 1] * a) / 255 + 255 - a + (d[i + 2] * a) / 255 + 255 - a > 690; };
    const done = new Set<number>();
    for (const i0 of out) { if (done.has(i0)) continue; const comp = [i0]; done.add(i0); let ink = 0, paper = 0; const seenB = new Set<number>();
      for (let t = 0; t < comp.length; t += 1) { const p = comp[t] >> 2, X = p % W, Y = (p / W) | 0;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const x = X + dx, y = Y + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const j = 4 * (y * W + x);
          if (out.has(j)) { if (!done.has(j)) { done.add(j); comp.push(j); } continue; }
          if (R.has(j) || seenB.has(j)) continue; seenB.add(j); const q = j >> 2; if (inside(clip!, q % W, (q / W) | 0) >= 0.5) continue; if (paperAt(j)) paper += 1; else ink += 1; } }
      // (his green stick, frame 186, longer here than on his picture; his bulldozer's end on the ground line: a piece lying DEEP inside Meta's
      // answer - not at its coarse edge, where the spill onto an arm or a glove is - is the thing: Meta is sure of it there)
      let deep = 0; for (const i of comp) { const p = i >> 2, u = ((p % W) >> 1) - hm.x0, v = (((p / W) | 0) >> 1) - hm.y0; let all = u >= 1 && v >= 1 && u < hm.w - 1 && v < hm.h - 1;
        for (let b = -1; b <= 1 && all; b += 1) for (let a = -1; a <= 1 && all; a += 1) if (!hm.m[(v + b) * hm.w + u + a]) all = false; if (all) deep += 1; }
      if (ink < 0.4 * (ink + paper) || deep >= 0.5 * comp.length) for (const i of comp) rescued.add(i); } };
  const share = (i: number): number => { const s = cutShare(i); if (!useClip || s <= 0 || rescued.has(i)) return s; const p = i >> 2, X = p % W, Y = (p / W) | 0; return inside(clip!, X, Y) >= 0.5 || sure(X, Y) ? s : 0; };   // (in or out, never half: a half-coloured pixel was a dark rim along his bag)
  // (Dec 9 night, his red leg where the other leg runs 5 pixels beside it: single red pixels all along the OTHER leg's edge. Past the squares the
  // cut takes the line's soft rim, and between two lines of one ink a rim pixel is a rim of either.) A part that is LINES of one plain ink
  // (hm.ink): A SOFT PIXEL IS THE RIM OF THE SOLID LINE IT LIES NEAREST TO. Where ink of the same kind that is NOT being changed lies nearer
  // (within 4 pixels) than the ink that is, the pixel is that other line's rim: it stays as it is. This only ever leaves pixels alone; it
  // never changes one more. MF_RIM=0 = as before.
  const rimOfOther = (res: readonly number[]): Set<number> | null => { const K = hm.ink; if (!K || process.env.MF_RIM === "0" || !res.length) return null;
    const vx = K[0] - 255, vy = K[1] - 255, vz = K[2] - 255, n2 = vx * vx + vy * vy + vz * vz; if (n2 < 120 * 120) return null;
    // (how much of the ink a pixel holds, seen on the paper: 1 = solid ink, 0 = paper; -1 = plainly another colour - as otherThanInk)
    const inkOf = (i: number): number => { const a = d[i + 3]; if (!a) return 0; const x = ((d[i] - 255) * a) / 255, y = ((d[i + 1] - 255) * a) / 255, z = ((d[i + 2] - 255) * a) / 255, t = (x * vx + y * vy + z * vz) / n2, rx = x - t * vx, ry = y - t * vy, rz = z - t * vz; return rx * rx + ry * ry + rz * rz > 36 * 36 ? -1 : t; };
    // (SOLID = nearly as strong as the line's own core on this picture - not by the ink read at half size, which is paler than the core of a
    // thin line: the other leg's edge pixels, two thirds as strong as its core, passed for solid ink of his and kept his colour)
    const ts = res.map(inkOf).filter((t) => t > 0).sort((p, q) => p - q); if (ts.length < 8) return null;
    const SOLID = Math.max(0.5, 0.85 * ts[Math.floor(0.9 * (ts.length - 1))]), RR = 4, his = new Set<number>(), out = new Set<number>(); for (const i of res) if (inkOf(i) >= SOLID && share(i) >= 0.5) his.add(i);
    if (!his.size) return null;
    for (const i of res) { if (his.has(i) || inkOf(i) >= SOLID) continue; const p = i >> 2, X = p % W, Y = (p / W) | 0; let mine = 1e9, others = 1e9;
      for (let dy = -RR; dy <= RR; dy += 1) for (let dx = -RR; dx <= RR; dx += 1) { const x = X + dx, y = Y + dy, q = dx * dx + dy * dy; if (x < 0 || y < 0 || x >= W || y >= H || q > RR * RR || q >= Math.max(mine, others)) continue;
        const j = 4 * (y * W + x); if (inkOf(j) < SOLID) continue; if (his.has(j)) { if (q < mine) mine = q; } else if (q < others) others = q; }
      if (others < mine) out.add(i); }
    return out.size ? out : null; };
  const put = (i: number, r: number, g: number, b: number, a: number) => { const s = share(i);
    if (s < 1) { if (a === 0) { r = d[i]; g = d[i + 1]; b = d[i + 2]; a = Math.round(d[i + 3] * (1 - s)); }   // (a take-off fades out at the edge)
      else { r = Math.round(d[i] + s * (r - d[i])); g = Math.round(d[i + 1] + s * (g - d[i + 1])); b = Math.round(d[i + 2] + s * (b - d[i + 2])); a = Math.round(d[i + 3] + s * (a - d[i + 3])); } }
    if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === a) return; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a; changed += 1; };
  // (Dec 8 17:13, Arthur's head rubbed out in front of the vending machine: "you're not even supposed to see the head ... you would be headless" -
  // a white hole was left.) WHAT WAS BEHIND IT, FROM THE CLIP ITSELF: the still place (pieceTrack.stillBehind - what most of the clip's pictures
  // show there while the thing is somewhere else) is laid under every pixel the take-off emptied. Empty paper behind stays empty (his own
  // background layer shows). No AI, nothing guessed from beside it. MF_FILL_BEHIND=off = the empty hole, as before.
  // (17:50: first from the pictures nearest in time - fillBehind.ts; the one still picture only where all its pictures agreed, never its
  // "middle" guess: that painted the passing can into his head's hole)
  const behind = (hole: readonly number[]) => { if (process.env.MF_FILL_BEHIND === "off") return;
    const st = still && still.width === W && still.height === H ? still : null; if (!back && !st) return;
    for (const i of new Set(hole)) { if (d[i + 3] >= 255) continue; const p = i >> 2, X = p % W, Y = (p / W) | 0; let sd: Uint8Array | Uint8ClampedArray | null = null, k = 0;
      if (back && !flip) { const x = X - back.x0, y = Y - back.y0; if (x >= 0 && y >= 0 && x < back.w && y < back.h && back.ok[y * back.w + x]) { sd = back.data; k = 4 * (y * back.w + x); } }
      if (!sd && st && (st.ok[p] === 1 || st.ok[p] === 2)) { sd = st.data; k = i; }
      if (!sd) continue; const sa = sd[k + 3]; if (!sa) continue;
      const seen = (c: number) => (sd![k + c] * sa) / 255 + 255 - sa; if (seen(0) + seen(1) + seen(2) > 690) continue;   // (paper behind it: stays empty)
      const A = d[i + 3] / 255, B = sa / 255, ao = A + B * (1 - A), mix = (c: number) => Math.round((d[i + c] * A + sd![k + c] * B * (1 - A)) / ao);
      put(i, mix(0), mix(1), mix(2), Math.round(255 * ao)); } };
  // (Dec 8, Arthur: "the edits need to actually look good") the new take-off: the thing's own colours and its thin lines go, what touches it stays
  // whole (a head under a cap) - not the outline's 4 x 4 squares. MF_PUT_LOOK=0 = every pixel of the squares, as Dec 7.
  if (!to && process.env.MF_PUT_LOOK !== "0" && !hm.isPart) { const gone = lookErase(d, set, W, Number(process.env.MF_LOOK_GROW ?? 24), room), under = process.env.MF_LOOK_UNDER === "0" ? [] : lookUnder(d, gone, W);
    rescue([...gone, ...under.map((u) => u[0])]);
    for (const i of gone) put(i, 0, 0, 0, 0);
    if (process.env.MF_LOOK_FILL !== "1") { for (const [i, r, g, b, a] of under) put(i, r, g, b, a); behind([...gone, ...under.filter((u) => u[4] < 255).map((u) => u[0])]); return changed; }
    // (what was BEHIND it, from around it: on a full picture the background and the lines that pass behind it; then the shape under it
    // (the head) is laid on top of that, its soft edge blended into it - not into a see-through hole)
    const hole = [...gone]; for (const [i, , , , a] of under) if (a === 0) { put(i, 0, 0, 0, 0); hole.push(i); }
    for (const [i, r, g, b, a] of fillAround(d, hole, W)) put(i, r, g, b, a);
    for (const [i, r, g, b, a] of under) { if (a === 0) continue; const A = a / 255, Ad = d[i + 3] / 255, ao = A + Ad * (1 - A);
      if (a === 255 || Ad === 0) { put(i, r, g, b, a); continue; } const mix = (c: number, cd: number) => Math.round((c * A + cd * Ad * (1 - A)) / ao);
      put(i, mix(r, d[i]), mix(g, d[i + 1]), mix(b, d[i + 2]), Math.round(255 * ao)); }
    return changed; }
  // (Dec 8 night, his ground line rubbed out under the apple halves lying on it: their bottoms were bitten off - the line's place is cut in
  // squares and they reach onto the apples) a part that is LINES of one plain ink (hm.ink): what is plainly drawn in ANOTHER colour inside
  // its place is not the line - it stays whole. The line's own ink at any strength (its soft edge on the paper) goes, as before.
  const other = hm.ink ? otherThanInk(d, hm.ink) : null;
  if (!to) { const gone = other ? set.filter((i) => !other(i)) : set, rim = rimOfOther(gone); for (const i of gone) if (!rim || !rim.has(i)) put(i, 0, 0, 0, 0); if (process.env.MF_LOOK_FILL === "1") for (const [i, r, g, b, a] of fillAround(d, set, W)) put(i, r, g, b, a); return changed; }   // (a hole he rubbed in a PART of it: exactly his part's place, as before)
  const drawn = (i: number) => d[i + 3] > FAINT && !(d[i] >= 240 && d[i + 1] >= 240 && d[i + 2] >= 240);
  // (his part is the thing's LINES - thingTrack.linePart: each pixel of the set gets his colour by how dark it is between the face and the line)
  const lines = hm.lineInk;
  if (lines) { const span = Math.max(30, lines.light - lines.dark);
    for (const i of set) { if (!drawn(i)) continue; const s3 = d[i] + d[i + 1] + d[i + 2]; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 70) continue;
      const a = Math.min(1, Math.max(0, ((lines.light - s3) / span - 0.2) / 0.5)); if (a <= 0) continue;
      put(i, Math.round(d[i] * (1 - a) + to[0] * a), Math.round(d[i + 1] * (1 - a) + to[1] * a), Math.round(d[i + 2] * (1 - a) + to[2] * a), d[i + 3]); }
    return changed; }
  // (Dec 7 19:15, Arthur: "It always colors every single pixel. I don't care if it even looks weird ... every single darn LED that makes a pixel
  // inside the pixel outline") RECOLOUR = every drawn pixel inside gets exactly his colour - its dark lines, its shading, its shine, all of it.
  // Only its strength (alpha) stays, so its soft edge stays soft. An empty pixel has nothing to colour.
  // (Dec 8 08:16, Arthur: "Yes, turn it on") the new look is the recolour; MF_PUT_LOOK=0 = every pixel flat, as Dec 7
  if (process.env.MF_PUT_LOOK !== "0") { const L = lookColour(d, inkPart && other ? set.filter((i) => !other(i)) : set, to, W, hm.isPart ? 0 : Number(process.env.MF_LOOK_GROW ?? 24), room, inkPart); rescue(L.map((x) => x[0])); const rim = rimOfOther(L.map((x) => x[0])); for (const [i, r, g, b] of L) if (!rim || !rim.has(i)) put(i, r, g, b, d[i + 3]); return changed; }
  for (const i of set) if (d[i + 3] > 0) put(i, to[0], to[1], to[2], d[i + 3]);
  return changed;
}

/** (Dec 9 night, Arthur's red leg at the hip: "no rough outlines, nothing pixelated") THE CUT AT A JOINT, where his line runs on into the rest
 *  of the thing in the same ink. The colour cannot say where his line ends there, and the cut was the outline's 4 x 4 squares: steps, and a
 *  hook of his colour on the other leg. The lines know which of the thing's ink is his (hm.m) and which is not (hm.rest, jointPart 7): a
 *  pixel's share of the change is by how much nearer it lies to his ink than to the rest's - both blown up smoothly at full size, the cut
 *  halfway between them, soft over a pixel or two. Only where the rest of the thing is near (-1 elsewhere: as before), and it only ever
 *  takes share away - never a pixel more than before. A mask changed since its rest was read has none. MF_JOINT_CUT=off = the squares. */
function jointCut(hm: HalfMask, flip: boolean, W: number, px0: number, py0: number, bw: number, bh: number): Float32Array | null {
  const rs = hm.rest; if (!rs || process.env.MF_JOINT_CUT === "off" || rs.of[0] !== hm.w || rs.of[1] !== hm.h || rs.of[2] !== hm.count) return null;
  const P = 3, gx0 = rs.dx - P, gy0 = rs.dy - P, gw = rs.w + 2 * P, gh = rs.h + 2 * P, N = gw * gh, a0 = new Float32Array(N), b0 = new Float32Array(N);
  for (let v = 0; v < gh; v += 1) for (let u = 0; u < gw; u += 1) { const mu = gx0 + u, mv = gy0 + v, ru = u - P, rv = v - P;
    if (mu >= 0 && mv >= 0 && mu < hm.w && mv < hm.h && hm.m[mv * hm.w + mu]) a0[v * gw + u] = 1;
    if (ru >= 0 && rv >= 0 && ru < rs.w && rv < rs.h && rs.m[rv * rs.w + ru]) b0[v * gw + u] = 1; }
  const K = [0.0327, 0.2374, 0.4598, 0.2374, 0.0327];
  const blur = (s: Float32Array): Float32Array => { const t = new Float32Array(N), o = new Float32Array(N);
    for (let v = 0; v < gh; v += 1) for (let u = 0; u < gw; u += 1) { let acc = 0; for (let j = -2; j <= 2; j += 1) { const x = u + j; if (x >= 0 && x < gw) acc += K[j + 2] * s[v * gw + x]; } t[v * gw + u] = acc; }
    for (let v = 0; v < gh; v += 1) for (let u = 0; u < gw; u += 1) { let acc = 0; for (let j = -2; j <= 2; j += 1) { const y = v + j; if (y >= 0 && y < gh) acc += K[j + 2] * t[y * gw + u]; } o[v * gw + u] = acc; }
    return o; };
  const A = blur(a0), B = blur(b0), out = new Float32Array(bw * bh).fill(-1);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const X = px0 + x, LX = flip ? W - 1 - X : X, fx = (LX - 0.5) / 2 - hm.x0 - gx0, fy = (py0 + y - 0.5) / 2 - hm.y0 - gy0, u0 = Math.floor(fx), v0 = Math.floor(fy);
    if (u0 < 0 || v0 < 0 || u0 + 1 >= gw || v0 + 1 >= gh) continue; const ax = fx - u0, ay = fy - v0, g = v0 * gw + u0;
    const b = (1 - ax) * (1 - ay) * B[g] + ax * (1 - ay) * B[g + 1] + (1 - ax) * ay * B[g + gw] + ax * ay * B[g + gw + 1]; if (b < 0.02) continue;
    const a = (1 - ax) * (1 - ay) * A[g] + ax * (1 - ay) * A[g + 1] + (1 - ax) * ay * A[g + gw] + ax * ay * A[g + gw + 1], r = a / (a + b);
    out[y * bw + x] = r <= 0.35 ? 0 : r >= 0.65 ? 1 : (r - 0.35) / 0.3; }
  return out;
}

/** THE CLEAN CUT on the box (px0, py0, bw x bh): at a JOIN OF THE SAME INK, how much of the change each pixel gets (0..1); -1 = as before.
 *  Where the thing meets another colour (a black figure on white paper, a green bag on a grey road) the look (lookColour / lookErase) finds
 *  its edge by colour inside the squares, as before (-1). Where the colours are the same both sides (his black leg running on into the black
 *  seat) nothing in the picture says where it ends: there the edge follows Meta's own answer blown up smoothly at full size (each pixel weighs
 *  the half-size cells round it by how near they are), as a soft fade about 2 pixels wide - not the squares' 4 x 4 steps, and a cut that
 *  moves a pixel from one frame to the next is a soft change, not a flash.
 *  (Worked out on Meta's half-size grid, only in a band round its edge - blurred once - then read at each full-size pixel: fast.) */
function cleanCut(pic: Pic, hm: HalfMask, flip: boolean, px0: number, py0: number, bw: number, bh: number): { fade: Float32Array; tight: Int8Array } {
  const W = pic.width, H = pic.height, d = pic.data, out = new Float32Array(bw * bh).fill(-1), tight = new Int8Array(bw * bh).fill(-1), EDGE = Number(process.env.MF_CUT_EDGE ?? 60), LO = 0.3, HI = 0.6;
  const P = 5, gw = hm.w + 2 * P, gh = hm.h + 2 * P, N = gw * gh, on = new Float32Array(N), col = new Float32Array(3 * N);
  const seen = (i: number, c: number) => 255 + (d[i + c] - 255) * d[i + 3] / 255;   // (the pixel as he sees it, on white)
  for (let v = 0; v < hm.h; v += 1) for (let u = 0; u < hm.w; u += 1) if (hm.m[v * hm.w + u]) on[(v + P) * gw + u + P] = 1;
  // (only near the edge is anything to work out: the cells within 6 of where it goes from in to out; elsewhere it is plainly in or out)
  const edge = new Uint8Array(N); for (let v = 0; v < gh; v += 1) for (let u = 0; u < gw; u += 1) { const g = v * gw + u, o = on[g];
    if ((u > 0 && on[g - 1] !== o) || (u + 1 < gw && on[g + 1] !== o) || (v > 0 && on[g - gw] !== o) || (v + 1 < gh && on[g + gw] !== o)) edge[g] = 1; }
  const band = grown(edge, gw, gh, 6), bandH = grown(band, gw, gh, 5);
  // (each cell's colour, as he sees it - only where it is read)
  const need = grown(bandH, gw, gh, 5);
  for (let v = 0; v < gh; v += 1) for (let u = 0; u < gw; u += 1) { const g = v * gw + u; if (!need[g]) continue; let r = 0, gg = 0, bb = 0, n = 0;
    for (let j = 0; j < 4; j += 1) { const LX = 2 * (hm.x0 + u - P) + (j & 1), Y = 2 * (hm.y0 + v - P) + (j >> 1), X = flip ? W - 1 - LX : LX; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = 4 * (Y * W + X), a = d[i + 3] / 255;
      r += 255 + (d[i] - 255) * a; gg += 255 + (d[i + 1] - 255) * a; bb += 255 + (d[i + 2] - 255) * a; n += 1; }
    col[3 * g] = n ? r / n : 255; col[3 * g + 1] = n ? gg / n : 255; col[3 * g + 2] = n ? bb / n : 255; }
  // (a soft blur over the grid, one plane at a time, in the band; the grid's edge repeats its last cell, so a blur of all ones is one everywhere)
  const blur = (src: Float32Array, sig: number): Float32Array => { const R = Math.ceil(2.5 * sig), w = new Float32Array(2 * R + 1); let ws = 0; for (let j = 0; j <= 2 * R; j += 1) { w[j] = Math.exp(-((j - R) ** 2) / (2 * sig * sig)); ws += w[j]; } for (let j = 0; j <= 2 * R; j += 1) w[j] /= ws;
    const tmp = new Float32Array(N), o = new Float32Array(N), row = new Float32Array(gw + 2 * R);
    for (let v = 0; v < gh; v += 1) { const base = v * gw; for (let u = -R; u < gw + R; u += 1) row[u + R] = src[base + (u < 0 ? 0 : u >= gw ? gw - 1 : u)];
      for (let u = 0; u < gw; u += 1) { if (!bandH[base + u]) continue; let acc = 0; for (let j = 0; j <= 2 * R; j += 1) acc += w[j] * row[u + j]; tmp[base + u] = acc; } }
    for (let v = 0; v < gh; v += 1) { const base = v * gw; for (let u = 0; u < gw; u += 1) { if (!band[base + u]) { o[base + u] = src[base + u]; continue; } let acc = 0;
      for (let j = 0; j <= 2 * R; j += 1) { const vv = v + j - R; acc += w[j] * tmp[(vv < 0 ? 0 : vv >= gh ? gh - 1 : vv) * gw + u]; } o[base + u] = acc; } }
    return o; };
  const bN = blur(on, 0.87), bW = blur(on, 1.7), bNo = new Float32Array(N), bWo = new Float32Array(N); for (let g = 0; g < N; g += 1) { bNo[g] = 1 - bN[g]; bWo[g] = 1 - bW[g]; }
  const sI: Float32Array[] = [], sO: Float32Array[] = [];
  for (let c = 0; c < 3; c += 1) { const pi = new Float32Array(N), pa = new Float32Array(N); for (let g = 0; g < N; g += 1) { pa[g] = col[3 * g + c]; pi[g] = on[g] * pa[g]; }
    const bi = blur(pi, 1.7), ba = blur(pa, 1.7); for (let g = 0; g < N; g += 1) ba[g] -= bi[g]; sI.push(bi); sO.push(ba); }
  const at = (f: Float32Array, u0: number, v0: number, ax: number, ay: number) => { const g = (u: number, v: number) => f[Math.max(0, Math.min(gh - 1, v)) * gw + Math.max(0, Math.min(gw - 1, u))];
    return (1 - ax) * (1 - ay) * g(u0, v0) + ax * (1 - ay) * g(u0 + 1, v0) + (1 - ax) * ay * g(u0, v0 + 1) + ax * ay * g(u0 + 1, v0 + 1); };
  // (most pixels are wholly in or wholly out: told from the four cells round them at once)
  const rW = new Float32Array(N), rN = new Float32Array(N); for (let g = 0; g < N; g += 1) { rW[g] = bW[g] / Math.max(1e-9, bW[g] + bWo[g]); rN[g] = bN[g] / Math.max(1e-9, bN[g] + bNo[g]); }
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const X = px0 + x, Y = py0 + y, LX = flip ? W - 1 - X : X;
    const fx = (LX - 0.5) / 2 - hm.x0 + P, fy = (Y - 0.5) / 2 - hm.y0 + P, u0 = Math.floor(fx), v0 = Math.floor(fy), ax = fx - u0, ay = fy - v0;
    if (u0 >= 0 && v0 >= 0 && u0 + 1 < gw && v0 + 1 < gh) { const g = v0 * gw + u0;
      if (rW[g] < 0.04 && rW[g + 1] < 0.04 && rW[g + gw] < 0.04 && rW[g + gw + 1] < 0.04) continue;
      if (rN[g] > 0.97 && rN[g + 1] > 0.97 && rN[g + gw] > 0.97 && rN[g + gw + 1] > 0.97 && rW[g] > 0.9 && rW[g + 1] > 0.9 && rW[g + gw] > 0.9 && rW[g + gw + 1] > 0.9) continue; }
    const wi = at(bW, u0, v0, ax, ay), wo = at(bWo, u0, v0, ax, ay), reach = wi / Math.max(1e-9, wi + wo); if (reach < 0.04) continue;
    const ni = at(bN, u0, v0, ax, ay), no = at(bNo, u0, v0, ax, ay), b = ni / Math.max(1e-9, ni + no);
    if (b > 0.97 && reach > 0.9) continue;
    const ci = [0, 1, 2].map((c) => at(sI[c], u0, v0, ax, ay) / Math.max(1e-9, wi)), co = [0, 1, 2].map((c) => at(sO[c], u0, v0, ax, ay) / Math.max(1e-9, wo));
    const axv = [ci[0] - co[0], ci[1] - co[1], ci[2] - co[2]], L2 = axv[0] ** 2 + axv[1] ** 2 + axv[2] ** 2;
    if (L2 >= EDGE * EDGE && wo > 1e-3) {   // (a colour edge: the look decides by colour, as before - and for a thing of dark ink only, which the
      // look cannot tell by colour, the pixel's own colour: more like the thing than what is round it = the thing; its soft or see-through rim goes too)
      const i = 4 * (Y * W + X), p = [seen(i, 0) - co[0], seen(i, 1) - co[1], seen(i, 2) - co[2]], t = (p[0] * axv[0] + p[1] * axv[1] + p[2] * axv[2]) / L2;
      tight[y * bw + x] = t >= 0.5 || t >= 0.08 && b >= 0.1 || d[i + 3] < 200 && b >= 0.1 ? 1 : 0; continue; }
    { const i = 4 * (Y * W + X); if (ci[0] + ci[1] + ci[2] > 690 || seen(i, 0) + seen(i, 1) + seen(i, 2) > 690) continue; }   // (paper both sides, or a paper pixel: as before)
    out[y * bw + x] = b <= LO ? 0 : b >= HI ? 1 : (b - LO) / (HI - LO); }
  return { fade: out, tight };
}

/** is the thing in the set dark ink only (no colour of its own) - the same test lookColour and lookErase make */
/** (Dec 8 night) is this pixel plainly drawn in another colour than the line's ink? Seen on the paper, the ink and its soft edge lie on
 *  one straight run of colours from the ink to white; a solid pixel far off that run (an apple's cream, its red skin, a black thing on a
 *  blue line) is something else. A pale ink (hardly darker than paper) cannot be told this way: nothing is "other" then. */
export function otherThanInk(d: Uint8ClampedArray | Uint8Array, ink: readonly number[]): (i: number) => boolean {
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = vx * vx + vy * vy + vz * vz, OFF = Number(process.env.MF_INK_OFF ?? 36); if (n2 < 120 * 120) return () => false;
  return (i) => { const a = d[i + 3]; if (a < 128) return false; const x = ((d[i] - 255) * a) / 255, y = ((d[i + 1] - 255) * a) / 255, z = ((d[i + 2] - 255) * a) / 255, s = (x * vx + y * vy + z * vz) / n2, rx = x - s * vx, ry = y - s * vy, rz = z - s * vz;
    return rx * rx + ry * ry + rz * rz > OFF * OFF; };
}
/** (Dec 9 night) is this plain ink (HalfMask.ink, a part that is lines) DARK - black or nearly, by the same measure as a dark pixel below? */
function darkInk(ink: readonly number[] | undefined): boolean { return !!ink && ink[0] + ink[1] + ink[2] < 210 && Math.max(ink[0], ink[1], ink[2]) - Math.min(ink[0], ink[1], ink[2]) < 60; }
function inkOnly(d: Uint8ClampedArray | Uint8Array, set: readonly number[]): boolean {
  const dark = (i: number) => d[i] + d[i + 1] + d[i + 2] < 210 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 60;
  const paper = paperOf(d, set); let solid = 0, face = 0; for (const i of set) { if (d[i + 3] <= 128 || paper(i)) continue; solid += 1; if (!dark(i)) face += 1; }
  return face < 0.2 * solid || face < 12; }

/** (Dec 8 19:48) is the thing a plain line or fill - black or grey, no colour of its own? */
function plainOnly(d: Uint8ClampedArray | Uint8Array, set: readonly number[]): boolean {
  const paper = paperOf(d, set); let solid = 0, face = 0; for (const i of set) { if (d[i + 3] <= 128 || paper(i)) continue; solid += 1; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) >= 60) face += 1; }
  return face < 0.2 * solid || face < 12; }

/** (Dec 8) is the picture drawn on white paper in the same layer here? (almost nothing see-through in the set) -> plain white = paper */
function paperMode(d: Uint8ClampedArray | Uint8Array, set: readonly number[]): boolean { let clear = 0; for (let k = 0; k < set.length; k += 7) if (d[set[k] + 3] < 8) clear += 1; return clear < 0.05 * Math.ceil(set.length / 7); }
function paperOf(d: Uint8ClampedArray | Uint8Array, set: readonly number[]): (i: number) => boolean {
  if (!paperMode(d, set)) return () => false;
  return (i) => d[i] + d[i + 1] + d[i + 2] > 720 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 25; }

/** (Dec 8 07:54, Arthur: "the edits look horrible ... the edits need to actually look good") A RECOLOUR THAT LOOKS DRAWN: inside the set, the
 *  thing's own colour (its fill, read on this picture) becomes his colour; its dark lines stay its lines, and every pixel between the two
 *  (the soft step from the fill into a line) keeps where it lies between them. So the cap keeps its outline, and where the set's squares
 *  run over the head next to it, the black head stays black: the edge is the drawing's own line, not the outline's 4 x 4 steps.
 *  A thing that is (nearly) all dark ink is its lines: all of it gets his colour. A pixel of another colour (not on the way from the
 *  fill to the line) is not the thing and stays. -> [pixel index, r, g, b] of the pixels to change */
export function lookColour(d: Uint8ClampedArray | Uint8Array, set: readonly number[], to: readonly number[], /** picture width: with grow, the thing's own colour is finished */ W = 0, /** (Dec 8 08:16, Arthur: "it may not even be a pixel outline ... the pixel outline may be the thing that's screwing us up") a bit of the thing the outline missed (a cap's brim tip): its own fill colour, touching what was coloured, up to `grow` pixels past the outline, stopped by its lines */ grow = 0, /** full-size pixels the thing may still gain (its size on his picture less what the outline holds here) */ room = 0, /** (Dec 9 night) the thing is known to be dark ink only (putCore.inkPart: decided on his picture) - it is not read again here */ allInk = false): [number, number, number, number][] {
  const out: [number, number, number, number][] = [], dark = (i: number) => d[i] + d[i + 1] + d[i + 2] < 210 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 60;
  // (the white PAPER: when the picture is drawn on white paper in the same layer (nothing see-through round the thing), plain white is the
  // paper, not the thing - it is never coloured; a black stick figure on paper is its ink)
  const paper = paperOf(d, set), solid = set.filter((i) => d[i + 3] > 128 && !paper(i)), face = solid.filter((i) => !dark(i));
  if (allInk || face.length < 0.2 * solid.length || face.length < 12) { const ink = Math.min(765, ...solid.filter(dark).slice(0, 4000).map((i) => d[i] + d[i + 1] + d[i + 2]));
    const onPaper = paperMode(d, set);   // (Dec 9 18:20, speed: read ONCE - it was read again for every pixel, 100 ms a picture of a whole head's recolour)
    for (const i of set) { if (d[i + 3] === 0 || paper(i)) continue; const a = onPaper ? Math.max(0, Math.min(1, (765 - (d[i] + d[i + 1] + d[i + 2])) / Math.max(1, 765 - ink))) : 1;   // (its soft grey step into the paper stays a soft step)
      out.push([i, Math.round(255 + a * (to[0] - 255)), Math.round(255 + a * (to[1] - 255)), Math.round(255 + a * (to[2] - 255))]); }
    return out; }
  const med = (a: number[]) => { a.sort((p, q) => p - q); return a[a.length >> 1]; }, F = [0, 1, 2].map((c) => med(face.map((i) => d[i + c]))), dk = solid.filter(dark);
  const K = dk.length >= 8 ? [0, 1, 2].map((c) => med(dk.map((i) => d[i + c]))) : [20, 20, 20], ax = [F[0] - K[0], F[1] - K[1], F[2] - K[2]], L2 = ax[0] ** 2 + ax[1] ** 2 + ax[2] ** 2;
  if (L2 < 900) { for (const i of set) if (d[i + 3] > 0) out.push([i, to[0], to[1], to[2]]); return out; }
  // (where a pixel lies on the thing's own way of colours: from its LINE (K) through its FILL (F) to WHITE (its shine). s in 0..1 = line to fill,
  // 1..2 = fill to white. Far from that way = another thing's colour. The same place on his colour's way is its new colour.)
  const Wh = [255, 255, 255], bx = [Wh[0] - F[0], Wh[1] - F[1], Wh[2] - F[2]], M2 = Math.max(1, bx[0] ** 2 + bx[1] ** 2 + bx[2] ** 2);
  let wOff = 0; const way = (i: number): number => { const p = [d[i] - K[0], d[i + 1] - K[1], d[i + 2] - K[2]], t = Math.max(0, Math.min(1, (p[0] * ax[0] + p[1] * ax[1] + p[2] * ax[2]) / L2)), o1 = Math.hypot(p[0] - t * ax[0], p[1] - t * ax[1], p[2] - t * ax[2]);
    const q = [d[i] - F[0], d[i + 1] - F[1], d[i + 2] - F[2]], u = Math.max(0, Math.min(1, (q[0] * bx[0] + q[1] * bx[1] + q[2] * bx[2]) / M2)), o2 = Math.hypot(q[0] - u * bx[0], q[1] - u * bx[1], q[2] - u * bx[2]);
    wOff = Math.min(o1, o2); if (wOff > 60) return -1; return o2 < o1 && u > 0 ? 1 + u : t; };
  const colourAt = (s: number): [number, number, number] => s <= 1 ? [K[0] + s * (to[0] - K[0]), K[1] + s * (to[1] - K[1]), K[2] + s * (to[2] - K[2])].map(Math.round) as [number, number, number]
    : [to[0] + (s - 1) * (255 - to[0]), to[1] + (s - 1) * (255 - to[1]), to[2] + (s - 1) * (255 - to[2])].map(Math.round) as [number, number, number];
  for (const i of set) { if (d[i + 3] === 0 || paper(i)) continue; const s = way(i); if (s <= 0.04) continue;   // (another thing's colour; or the line itself)
    out.push([i, ...colourAt(s)]); }
  if (W > 0 && process.env.MF_PIECE_DROP !== "0") {
    // (THE DRAWING'S OWN PIECES DECIDE (Dec 8): a piece of the thing's colours, closed by its lines, that the outline only grazes - a few
    // squares on a tank's hull panel beside the turret - is not the thing: it stays as drawn. A piece the outline mostly covers, or one
    // that holds a big share of the outline (the thing's main body), is the thing.)
    const H = d.length / (4 * W), inSet = new Set(set), seen = new Set<number>(), drop = new Set<number>();
    const tol = Number(process.env.MF_PIECE_TOL ?? 30), near = (i: number) => d[i + 3] > 128 && !(d[i] + d[i + 1] + d[i + 2] > 720 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 25) && way(i) > 0.3 && wOff < tol;
    const setNear = set.filter(near), cap = 6 * setNear.length + 4000;
    for (const s0 of setNear) { if (seen.has(s0)) continue; const comp = [s0]; seen.add(s0); let inn = 0;
      for (let k = 0; k < comp.length; k += 1) { const p = comp[k] / 4, x = p % W, y = (p - x) / W; if (inSet.has(comp[k])) inn += 1;
        for (let ey = -1; ey <= 1; ey += 1) for (let ex = -1; ex <= 1; ex += 1) { const X = x + ex, Y = y + ey; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = 4 * (Y * W + X);
          if (seen.has(j) || !near(j)) continue; seen.add(j); comp.push(j); } }
      if (comp.length > cap) continue;   // (huge: the outline decides there, as before)
      const cov = inn / comp.length, main = inn >= 0.3 * setNear.length, keep = cov >= 0.5 || main, whole = grow > 0 && (cov >= 0.5 || (main && cov >= 1 / 3));   // (a PART he painted (a stripe on a bag) never spreads to the whole piece)
      if (process.env.MF_GROW_DEBUG && comp.length > 200) console.log(`[piece] ${comp.length} in ${inn} ${whole ? "WHOLE" : keep ? "keep" : "DROP"} (outline ${setNear.length})`);
      if (!keep) for (const j of comp) if (inSet.has(j)) drop.add(j);
      if (whole) for (const j of comp) if (!inSet.has(j)) out.push([j, ...colourAt(way(j))]); }   // (the whole piece: the bits of it the outline missed too)
    if (drop.size) { const kept = out.filter((o) => !drop.has(o[0])); out.length = 0; out.push(...kept); }
  }
  if (grow > 0 && W > 0) {
    // (a bit of it the outline missed - a cap's brim tip, a patch of a head, a bit of a leg: its own colour, joined to what was coloured, and
    // CLOSED: it ends at its lines or the paper, and it is small next to the thing - all of it gets the colour. A piece of that colour that goes
    // on into much more of it - the trampoline's frame the same grey as its leg, a tank's hull the same green as its turret - is something else:
    // it stays, every pixel.)
    const H = d.length / (4 * W), inSet = new Set(set), done = new Set<number>(), near = (i: number) => d[i + 3] > 128 && !(d[i] + d[i + 1] + d[i + 2] > 720 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 25) && way(i) > 0.3 && wOff < 30;   // (its fill, its shading or its shine, close to its own colours - never its line, never the white paper, never a grey rock beside it)
    const limit = Math.max(400, Math.min(400 + 0.02 * set.length, 2000), room);   // (a brim tip, a bit of a leg: small; more only while the thing stays about its size on his picture)
    for (const [i0] of out.slice()) { if (!near(i0)) continue; const p0 = i0 / 4, x0 = p0 % W, y0 = (p0 - x0) / W;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x0 + dx, Y = y0 + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const s = 4 * (Y * W + X);
        if (done.has(s) || inSet.has(s) || !near(s)) continue; const comp = [s]; done.add(s); let big = false;
        for (let k = 0; k < comp.length; k += 1) { const p = comp[k] / 4, x = p % W, y = (p - x) / W;
          for (let ey = -1; ey <= 1; ey += 1) for (let ex = -1; ex <= 1; ex += 1) { const XX = x + ex, YY = y + ey; if (XX < 0 || YY < 0 || XX >= W || YY >= H) continue; const j = 4 * (YY * W + XX);
            if (done.has(j) || inSet.has(j) || !near(j)) continue; done.add(j); comp.push(j); }
          if (comp.length > limit) big = true; }
        if (process.env.MF_GROW_DEBUG && comp.length > 20) { let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const j of comp) { const p = j / 4, x = p % W, y = (p - x) / W; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } console.log(`[grow] piece ${comp.length} ${big ? 'BIG' : 'ok'} box ${x0},${y0}-${x1},${y1} limit ${limit}`); }
        if (!big) for (const j of comp) out.push([j, ...colourAt(way(j))]); } }
    // (A FAINT SMUDGE of it just past its line - the soft blur of a moving bag, a pale ghost of its edge: its own colour, paler than its fill
    // or see-through, small, within 8 px of what was coloured - gets the colour too, so no pink sliver is left beside a green bag. A solid
    // piece of the same colour beside it (a tank's hull) is not faint: it stays.)
    if (process.env.MF_LOOK_SMUDGE !== "0") {
      const got = new Set(out.map((o) => o[0])); let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
      for (const i of got) { const p = i / 4, x = p % W, y = (p - x) / W; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      // (how much of the thing's FILL a pixel holds: a mix of its fill, its line and white - H3's soft mush at an edge, a pink blur - solved
      // as p = K + a (F - K) + b (white - K); a = its share of the fill. Its new colour: the same pixel with that share of fill swapped for his.)
      const u = [F[0] - K[0], F[1] - K[1], F[2] - K[2]], v = [255 - K[0], 255 - K[1], 255 - K[2]], uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, uv = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], vv = v[0] ** 2 + v[1] ** 2 + v[2] ** 2, det = uu * vv - uv * uv;
      const share = (i: number) => { if (Math.abs(det) < 1) return 0; const q = [d[i] - K[0], d[i + 1] - K[1], d[i + 2] - K[2]], uq = u[0] * q[0] + u[1] * q[1] + u[2] * q[2], vq = v[0] * q[0] + v[1] * q[1] + v[2] * q[2];
        const a = (uq * vv - vq * uv) / det, b = (vq * uu - uq * uv) / det, r = Math.hypot(q[0] - a * u[0] - b * v[0], q[1] - a * u[1] - b * v[1], q[2] - a * u[2] - b * v[2]);
        return r < 30 && b > -0.1 && a + b < 1.15 ? a : 0; };
      const faint = (i: number) => { if (d[i + 3] <= 8 || got.has(i) || inSet.has(i)) return false; const sum = d[i] + d[i + 1] + d[i + 2], sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
        if (sum > 720 && sat < 25) return false; return share(i) >= (d[i + 3] < 200 ? 0.08 : 0.15); }, see = (i: number) => d[i + 3] < 200;
      const seen2 = new Set<number>(), most = Math.max(80, 0.03 * set.length);
      for (let y = Math.max(0, by0 - 24); y <= Math.min(H - 1, by1 + 24); y += 1) for (let x = Math.max(0, bx0 - 24); x <= Math.min(W - 1, bx1 + 24); x += 1) { const s0 = 4 * (y * W + x); if (seen2.has(s0) || !faint(s0)) continue;
        const comp = [s0]; seen2.add(s0);
        for (let k = 0; k < comp.length; k += 1) { const p = comp[k] / 4, cx = p % W, cy = (p - cx) / W;   // (all of it, so a big piece is never cut into small ones)
          for (let ey = -1; ey <= 1; ey += 1) for (let ex = -1; ex <= 1; ex += 1) { const X = cx + ex, Y = cy + ey; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = 4 * (Y * W + X); if (seen2.has(j) || !faint(j)) continue; seen2.add(j); comp.push(j); } }
        if (comp.length > most) continue;
        const reach = comp.every(see) ? 24 : 16;   // (a see-through blur trails further behind a moving thing than its soft edge)
        const close = comp.some((j) => { const p = j / 4, cx = p % W, cy = (p - cx) / W; for (let ey = -reach; ey <= reach; ey += 2) for (let ex = -reach; ex <= reach; ex += 2) { const X = cx + ex, Y = cy + ey; if (X >= 0 && Y >= 0 && X < W && Y < H && got.has(4 * (Y * W + X))) return true; } return false; });
        if (close) for (const j of comp) { const a = share(j); out.push([j, ...[0, 1, 2].map((c) => Math.round(Math.max(0, Math.min(255, d[j + c] + a * (to[c] - F[c]))))) as [number, number, number]]); } }
    }
  }
  return out;
}

/** (Dec 8) A TAKE-OFF THAT LOOKS CLEAN: of a coloured thing, its fill, shine and soft steps go (in the set, and its own colour touching it up
 *  to `grow` px past the outline), and its THIN dark lines next to them; a THICK dark shape beside it (the head under a cap) is not its line
 *  and stays whole; its faint soft rim goes with it. A thing that is all dark ink: the set, as before. -> pixel indices to empty */
export function lookErase(d: Uint8ClampedArray | Uint8Array, set: readonly number[], W: number, grow = 24, room = 0): number[] {
  if (!set.length || !W) return [...set];
  const dark = (i: number) => d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] < 210 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 60;
  const paper = paperOf(d, set), solid = set.filter((i) => d[i + 3] > 128 && !paper(i)), face = solid.filter((i) => !dark(i));
  if (face.length < 0.2 * solid.length || face.length < 12) return [...set];
  const gone = new Set<number>();
  for (const [i] of lookColour(d, set, [255, 255, 255], W, grow, room)) gone.add(i);   // (the same pixels a recolour would give his colour: its own colours)
  if (!gone.size) return [...set];
  // (a box round it all, 10 px wider: there its dark pixels are told apart - thick shape or thin line)
  const H = d.length / (4 * W); let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const i of [...gone, ...set]) { const p = i / 4, x = p % W, y = (p - x) / W; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  x0 = Math.max(0, x0 - 30); y0 = Math.max(0, y0 - 30); x1 = Math.min(W - 1, x1 + 30); y1 = Math.min(H - 1, y1 + 30); const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  const at = (q: number) => 4 * ((y0 + ((q / bw) | 0)) * W + x0 + (q % bw)), D = new Uint8Array(bw * bh), notD = new Uint8Array(bw * bh), G = new Uint8Array(bw * bh);
  for (let q = 0; q < bw * bh; q += 1) { const i = at(q); if (dark(i)) D[q] = 1; else notD[q] = 1; if (gone.has(i)) G[q] = 1; }
  const near = (M: Uint8Array, r: number) => { const t = new Uint8Array(M.length), o = new Uint8Array(M.length);
    for (let y = 0; y < bh; y += 1) { let l = -1e9; for (let x = 0; x < bw; x += 1) { if (M[y * bw + x]) l = x; if (x - l <= r) t[y * bw + x] = 1; } l = 1e9; for (let x = bw - 1; x >= 0; x -= 1) { if (M[y * bw + x]) l = x; if (l - x <= r) t[y * bw + x] = 1; } }
    for (let x = 0; x < bw; x += 1) { let l = -1e9; for (let y = 0; y < bh; y += 1) { if (t[y * bw + x]) l = y; if (y - l <= r) o[y * bw + x] = 1; } l = 1e9; for (let y = bh - 1; y >= 0; y -= 1) { if (t[y * bw + x]) l = y; if (l - y <= r) o[y * bw + x] = 1; } }
    return o; };
  const notNear = near(notD, 4), core = new Uint8Array(bw * bh); for (let q = 0; q < bw * bh; q += 1) if (D[q] && !notNear[q]) core[q] = 1;   // (dark 4 px all round: a thick shape)
  const byCore = near(core, 6), byGone = near(G, 5), out = new Set(gone);
  for (let q = 0; q < bw * bh; q += 1) { const i = at(q);
    const sum = d[i] + d[i + 1] + d[i + 2], sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]), grey = d[i + 3] > 0 && sum < 600 && (sat < 70 || sum < 300 && sat < 130);
    if (grey && !byCore[q] && byGone[q]) out.add(i);   // (its thin line next to what went, and the line's soft grey step into the paper)
    else if (d[i + 3] > 0 && d[i + 3] <= 128 && byGone[q] && !byCore[q]) out.add(i); }   // (its faint soft rim)
  // (a small dark piece touching what went - the cap's button, the brim's dark tip - is a piece of the thing: it goes whole. A dark piece much
  // bigger than that - the head the cap sat on - is something else and stays.)
  const inkish = (i: number) => d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] < 300, seen = new Uint8Array(bw * bh), Om = new Uint8Array(bw * bh); for (let q = 0; q < bw * bh; q += 1) if (out.has(at(q))) Om[q] = 1; const Gq = near(Om, 2), limit = Math.max(60, 0.12 * gone.size);
  for (let q0 = 0; q0 < bw * bh; q0 += 1) { if (seen[q0] || !Gq[q0] || !inkish(at(q0)) || Om[q0]) continue;
    const comp = [q0]; seen[q0] = 1; let big = false;
    for (let k = 0; k < comp.length && !big; k += 1) { const q = comp[k], x = q % bw, y = (q / bw) | 0;
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) { big = true; continue; } const n = ny * bw + nx; if (seen[n] || Om[n] || !inkish(at(n))) continue; seen[n] = 1; comp.push(n); } if (comp.length > limit) big = true; }
    if (!big) for (const q of comp) out.add(at(q)); }
  // (a speck of its own colour left close by - a pixel or two the outline missed - goes too)
  { const fc = [0, 1, 2].map((k) => { const v = face.map((i) => d[i + k]).sort((a, b) => a - b); return v[v.length >> 1]; }), Om3 = new Uint8Array(bw * bh); for (let q = 0; q < bw * bh; q += 1) if (out.has(at(q))) Om3[q] = 1; const by8 = near(Om3, 8);
    for (let q = 0; q < bw * bh; q += 1) { if (Om3[q] || !by8[q]) continue; const i = at(q); if (d[i + 3] > 0 && Math.hypot(d[i] - fc[0], d[i + 1] - fc[1], d[i + 2] - fc[2]) < 90) out.add(i); } }
  // (last: the faint pale trace of its edge that hugs what went - a ghost line on the paper - goes too; twice, as it is a few pixels wide)
  for (let pass = 0; pass < 2; pass += 1) { const Om2 = new Uint8Array(bw * bh); for (let q = 0; q < bw * bh; q += 1) if (out.has(at(q))) Om2[q] = 1; const by = near(Om2, 2);
    for (let q = 0; q < bw * bh; q += 1) { if (Om2[q] || !by[q] || byCore[q]) continue; const i = at(q); if (d[i + 3] === 0) continue; const sum = d[i] + d[i + 1] + d[i + 2], sat = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
      if (d[i + 3] <= 200 || sum < 735 && sat < 70) out.add(i); } }
  return [...out];
}

// (Dec 8, Arthur: "the edits need to actually look good") WHAT WAS UNDER IT: when a thing is taken off, the round shape it sat on (the head
// under a cap) is finished where the thing covered it - not cut flat. Math, no AI: a shape next to the hole is fitted with an oval from its
// own seen edge; only when the oval fits that edge well (most of it within 2 px) and the shape fills most of the oval, the oval's part in
// the hole is filled with the shape's colour (and its outline, if it has one). Only pixels of the hole change.
export function lookUnder(d: Uint8ClampedArray | Uint8Array, hole: readonly number[], W: number): [number, number, number, number, number][] {
  if (!hole.length || !W) return [];
  // (Dec 9, speed: the work was done on arrays as big as the whole picture - 20 MB a picture) only the part of the picture round the hole is
  // looked at: the hole and as much again of its size on every side (a head under a cap lies well inside that).
  const HH = d.length / (4 * W); let x0 = W, y0 = HH, x1 = -1, y1 = -1;
  for (const i of hole) { const p = i >> 2, x = p % W, y = (p - x) / W; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const M = Math.round(1.2 * Math.max(x1 - x0, y1 - y0)) + 80; x0 = Math.max(0, x0 - M); y0 = Math.max(0, y0 - M); x1 = Math.min(W - 1, x1 + M); y1 = Math.min(HH - 1, y1 + M);
  const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w === W && h === HH) return lookUnderIn(d, hole, W);
  const sub = new Uint8Array(4 * w * h); for (let y = 0; y < h; y += 1) sub.set(d.subarray(4 * ((y0 + y) * W + x0), 4 * ((y0 + y) * W + x0 + w)), 4 * y * w);
  const inner = hole.map((i) => { const p = i >> 2, x = p % W, y = (p - x) / W; return 4 * ((y - y0) * w + x - x0); });
  return lookUnderIn(sub, inner, w).map(([i, r, g, b, a]) => { const p = i >> 2, x = p % w, y = (p - x) / w; return [4 * ((y + y0) * W + x + x0), r, g, b, a] as [number, number, number, number, number]; });
}
function lookUnderIn(d: Uint8ClampedArray | Uint8Array, hole: readonly number[], W: number): [number, number, number, number, number][] {
  const H = d.length / (4 * W), inHole = new Uint8Array(W * H); for (const i of hole) inHole[i >> 2] = 1;
  const col = (p: number) => [d[4 * p], d[4 * p + 1], d[4 * p + 2]], dist = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const kept = (p: number) => !inHole[p] && d[4 * p + 3] > 128, isDark = (c: number[]) => c[0] + c[1] + c[2] < 210;
  const done = new Uint8Array(W * H), res: [number, number, number, number, number][] = [], limit = 20 * hole.length + 5000, owner = new Int32Array(W * H); let cid = 0;
  const close = (p: number, c: number[], t: number) => { const a = d[4 * p] - c[0], b = d[4 * p + 1] - c[1], e = d[4 * p + 2] - c[2]; return a * a + b * b + e * e <= t * t; };
  let hx0 = W, hy0 = H, hx1 = 0, hy1 = 0; for (const i of hole) { const p = i >> 2, x = p % W, y = (p - x) / W; if (x < hx0) hx0 = x; if (y < hy0) hy0 = y; if (x > hx1) hx1 = x; if (y > hy1) hy1 = y; }
  for (const i of hole) { const p0 = i >> 2, x0 = p0 % W, y0 = (p0 - x0) / W;
    for (const s of [p0 - 1, p0 + 1, p0 - W, p0 + W]) { if (s < 0 || s >= W * H || done[s] || !kept(s) || Math.abs((s % W) - x0) > 1) continue;
      const c0 = col(s); if (c0[0] + c0[1] + c0[2] > 720) continue;   // (the paper is not a shape)
      // (the shape: its colour, joined, not through the hole)
      cid += 1; const me = cid, comp = [s], inC = { has: (q: number) => owner[q] === me }; owner[s] = me; done[s] = 1; let big = false;
      for (let k = 0; k < comp.length; k += 1) { const p = comp[k], x = p % W;
        for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) { if (n < 0 || n >= W * H || owner[n] === me || !kept(n) || !close(n, c0, 60)) continue; owner[n] = me; done[n] = 1; comp.push(n); }
        if (comp.length > limit) { big = true; break; } }
      const dbg = process.env.MF_UNDER_DEBUG ? (m: string) => console.log(`[under] ${c0} n=${comp.length} ${m}`) : () => {};
      if (big || comp.length < Math.max(80, 0.05 * hole.length)) { dbg(big ? "big" : "small"); continue; }
      // (its seen edge: shape pixels next to something else that is not the hole)
      const edge: [number, number][] = [], rimDark: number[][] = [];
      for (const p of comp) { const x = p % W; for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) { if (n < 0 || n >= W * H || inC.has(n) || inHole[n]) continue; edge.push([x, (p - x) / W]); const c = col(n); if (isDark(c) && d[4 * n + 3] > 128) rimDark.push(c); break; } }
      if (edge.length < 30) { dbg('edge ' + edge.length); continue; }
      // (only its edge near the hole tells the shape there: within the hole's own size of it)
      const R = Math.max(hx1 - hx0, hy1 - hy0) * 0.6 + 10, near = edge.filter(([x, y]) => x > hx0 - R && x < hx1 + R && y > hy0 - R && y < hy1 + R);
      if (near.length < 30) { dbg('near ' + near.length); continue; }
      // (the oval, round its own middle: A u2 + B uv + C v2 + D u + E v = 1, u = (x - ox) / s, v = (y - oy) / s)
      type Q = { c: number[]; ox: number; oy: number; s: number };
      const f = (q: Q, x: number, y: number) => { const u = (x - q.ox) / q.s, v = (y - q.oy) / q.s; return q.c[0] * u * u + q.c[1] * u * v + q.c[2] * v * v + q.c[3] * u + q.c[4] * v; };
      const gap = (q: Q, x: number, y: number) => { const u = (x - q.ox) / q.s, v = (y - q.oy) / q.s, c = q.c; return Math.abs(f(q, x, y) - 1) / (Math.hypot(2 * c[0] * u + c[1] * v + c[3], c[1] * u + 2 * c[2] * v + c[4]) || 1e-9) * q.s; };
      const solve = (use: number[][], ox: number, oy: number, s: number): Q | null => { const M = Array.from({ length: 5 }, () => new Array(6).fill(0));
        for (const [X, Y] of use) { const x = (X - ox) / s, y = (Y - oy) / s, r = [x * x, x * y, y * y, x, y]; for (let a = 0; a < 5; a += 1) { for (let b = 0; b < 5; b += 1) M[a][b] += r[a] * r[b]; M[a][5] += r[a]; } }
        for (let a = 0; a < 5; a += 1) { let m = a; for (let b = a + 1; b < 5; b += 1) if (Math.abs(M[b][a]) > Math.abs(M[m][a])) m = b; [M[a], M[m]] = [M[m], M[a]]; if (Math.abs(M[a][a]) < 1e-12) return null;
          for (let b = 0; b < 5; b += 1) if (b !== a) { const t = M[b][a] / M[a][a]; for (let c = a; c < 6; c += 1) M[b][c] -= t * M[a][c]; } }
        const c = M.map((r, k) => r[5] / r[k]); return c[1] * c[1] - 4 * c[0] * c[2] < 0 && c[0] > 0 ? { c, ox, oy, s } : null; };
      let bx0 = W, by0 = H, bx1 = 0, by1 = 0; for (const [x, y] of near) { bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y); }
      const padX = bx1 - bx0, padY = by1 - by0, count = (q: Q) => { let n = 0; for (const [x, y] of near) if (gap(q, x, y) < 2) n += 1; return n; };
      // (the oval must be the shape: what of it is seen is mostly the shape - no paper - and the hole is at most 3/4 of it)
      const fills = (q: Q) => { let ovIn = 0, ovAll = 0, hl = 0; const step = Math.max(1, Math.round(Math.max(padX, padY) / 150)); for (let y = Math.max(0, by0 - padY); y <= Math.min(H - 1, by1 + padY); y += step) for (let x = Math.max(0, bx0 - padX); x <= Math.min(W - 1, bx1 + padX); x += step) if (f(q, x, y) < 1) { const p = y * W + x; if (inHole[p]) { hl += 1; continue; } ovAll += 1; if (inC.has(p)) ovIn += 1; else if (!(d[4 * p + 3] > 128 && isDark(col(p)))) ovAll += 3; } return ovAll && hl < 3 * (ovAll + hl) / 4 ? ovIn / ovAll : 0; };
      // (how much of the way round its seen edge goes, in degrees - a short bit of edge doesn't tell an oval)
      const arc = (q: Q) => { const bins = new Uint8Array(36); for (const [x, y] of near) if (gap(q, x, y) < 2) bins[Math.floor(((Math.atan2(y - q.oy, x - q.ox) + Math.PI) / (2 * Math.PI)) * 36) % 36] = 1; let k = 0; for (const v of bins) k += v; return k * 10; };
      // (circles through 3 picked edge points (fixed picks: the same answer every time); the circles most of the edge lies on are then let
      // grow into ovals on their own points - so an arm, neck or leg on the shape doesn't pull it)
      // (Dec 9, speed: every circle was counted on every edge point - 800 x thousands; a spread 400 of them tell the same, the oval itself is still fitted on all)
      const nearStep = Math.max(1, Math.floor(near.length / 400)), nearN = Math.ceil(near.length / nearStep), nearX = new Float64Array(nearN), nearY = new Float64Array(nearN), nearScale = near.length / nearN; for (let k = 0; k < nearN; k += 1) { nearX[k] = near[k * nearStep][0]; nearY[k] = near[k * nearStep][1]; }
      let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296, cands: { cx: number; cy: number; r: number; n: number }[] = [];
      for (let t = 0; t < 800; t += 1) { const [a1, a2, a3] = [0, 1, 2].map(() => near[Math.floor(rnd() * near.length)]);
        const dd = 2 * (a1[0] * (a2[1] - a3[1]) + a2[0] * (a3[1] - a1[1]) + a3[0] * (a1[1] - a2[1])); if (Math.abs(dd) < 1e-6) continue;
        const s1 = a1[0] ** 2 + a1[1] ** 2, s2 = a2[0] ** 2 + a2[1] ** 2, s3 = a3[0] ** 2 + a3[1] ** 2, cx = (s1 * (a2[1] - a3[1]) + s2 * (a3[1] - a1[1]) + s3 * (a1[1] - a2[1])) / dd, cy = (s1 * (a3[0] - a2[0]) + s2 * (a1[0] - a3[0]) + s3 * (a2[0] - a1[0])) / dd, r = Math.hypot(a1[0] - cx, a1[1] - cy);
        if (r < 8 || r > 2 * Math.max(padX, padY, 20)) continue; const lo = (r - 2) * (r - 2), hi = (r + 2) * (r + 2); let n = 0; for (let k = 0; k < nearN; k += 1) { const q = (nearX[k] - cx) * (nearX[k] - cx) + (nearY[k] - cy) * (nearY[k] - cy); if (q > lo && q < hi) n += 1; } cands.push({ cx, cy, r, n: n * nearScale }); }
      cands.sort((a, b) => b.n - a.n); let q: Q | null = null;
      const tried: number[][] = []; for (const cd of cands.slice(0, 400)) { if (cd.n < Math.max(40, 0.1 * near.length) || tried.length >= 25) break; if (tried.some(([x, y, r]) => Math.abs(x - cd.cx) < 3 && Math.abs(y - cd.cy) < 3 && Math.abs(r - cd.r) < 3)) continue; tried.push([cd.cx, cd.cy, cd.r]); let r: Q = { c: [1, 0, 1, 0, 0], ox: cd.cx, oy: cd.cy, s: cd.r };
        for (let it = 0; it < 2; it += 1) { const rr = r, use = near.filter(([x, y]) => gap(rr, x, y) < 2), s2 = use.length >= 20 ? solve(use, cd.cx, cd.cy, cd.r) : null; if (s2) r = s2; }
        const n = count(r); if (process.env.MF_UNDER_DEBUG === "2") dbg(`cand ${cd.n}->${n} arc ${arc(r)} fills ${fills(r).toFixed(2)}`);
        if (n < Math.max(40, 0.1 * near.length) || arc(r) < 150 || fills(r) < 0.6) continue; q = r; break; }
      if (process.env.MF_UNDER_DUMP && comp.length > 20000) (globalThis as any).__underDump = { near, q };
      if (!q) { dbg(`no oval (${cands[0]?.n ?? 0}/${near.length})`); continue; }
      const qf = q, inside = (x: number, y: number) => f(qf, x, y) < 1;
      // (fill the hole's part of the oval that joins the shape; its outline, if it has one, drawn round the new edge)
      const cStep = Math.max(1, Math.floor(comp.length / 1500)), c = [0, 1, 2].map((k) => { const v: number[] = []; for (let t = 0; t < comp.length; t += cStep) v.push(d[4 * comp[t] + k]); v.sort((a, b) => a - b); return v[v.length >> 1]; });
      const lined = !isDark(c) && rimDark.length > 0.6 * edge.length, K = lined ? [0, 1, 2].map((k) => { const v = rimDark.map((r) => r[k]).sort((a, b) => a - b); return v[v.length >> 1]; }) : c;
      const seen = new Uint8Array(0), fill: number[] = []; void seen; const got = new Set<number>();
      for (const p of comp) { const x = p % W; for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * H && inHole[n] && !got.has(n) && inside(n % W, (n - (n % W)) / W)) { got.add(n); fill.push(n); } }
      for (let k = 0; k < fill.length; k += 1) { const p = fill[k], x = p % W; for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * H && inHole[n] && !got.has(n) && inside(n % W, (n - (n % W)) / W)) { got.add(n); fill.push(n); } }
      for (const p of fill) { const x = p % W, y = (p - x) / W, g = gap(qf, x, y), cc = lined && g < 3 ? K : c; res.push([4 * p, cc[0], cc[1], cc[2], g < 1 ? Math.round(255 * (0.5 + g / 2)) : 255]); inHole[p] = 0; }
      // (its new edge is soft like a drawn one: the hole's pixels just outside the oval get a faint bit of it)
      for (const p of fill) { const x = p % W; for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * H && inHole[n]) { const g = gap(qf, n % W, (n - (n % W)) / W); if (g < 1) { inHole[n] = 0; res.push([4 * n, (lined ? K : c)[0], (lined ? K : c)[1], (lined ? K : c)[2], Math.round(255 * (0.5 - g / 2))]); } } }
      // (the thing's own line's ends poking out past the shape's round edge, right next to the hole - a nub - go: they were the thing's)
      { const H0 = new Uint8Array(W * H); for (const i of hole) H0[i >> 2] = 1;
        for (const p of comp) { const x = p % W, y = (p - x) / W, g = gap(qf, x, y); if (inside(x, y) || g < 1.5 || g > 8) continue; let by = false;
          for (let dy = -3; dy <= 3 && !by; dy += 1) for (let dx = -3; dx <= 3 && !by; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && H0[Y * W + X]) by = true; }
          if (by) res.push([4 * p, 0, 0, 0, 0]); } }
      // (the thing's own line left across the shape where it sat - a seam - is the shape now too: dark, inside the oval, next to the fill)
      if (!lined && fill.length) { const F = new Uint8Array(W * H); for (const p of fill) F[p] = 1; let front = fill; for (let k = 0; k < 4; k += 1) { const add: number[] = [];
        for (const p of front) { const x = p % W; for (const n of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * H && !F[n] && inside(n % W, (n - (n % W)) / W) && d[4 * n + 3] > 0 && dist(col(n), c) < 150 && (dist(col(n), c) > 6 || d[4 * n + 3] < 250)) add.push(n); }
        const nf: number[] = []; for (const n of add) if (!F[n]) { F[n] = 1; nf.push(n); res.push([4 * n, c[0], c[1], c[2], d[4 * n + 3]]); } front = nf; } }
    } }
  return res;
}

// (Dec 7) THE LAW, measured (MF_DEBUG=law prints it, nothing else changes): of the thing's ink inside Meta's outline, how much changed;
// and how many pixels changed farther than 2 px outside the outline.
function lawLine(pic: Pic, hm: HalfMask, flip: boolean, before: Uint8Array | Uint8ClampedArray): void {
  const W = pic.width, H = pic.height, d = pic.data; let ink = 0, inkHit = 0, outFar = 0, hit = 0;
  const inM = (X: number, Y: number) => { const LX = flip ? W - 1 - X : X, u = (LX >> 1) - hm.x0, v = (Y >> 1) - hm.y0; return u >= 0 && v >= 0 && u < hm.w && v < hm.h && hm.m[v * hm.w + u] === 1; };
  const x0 = Math.max(0, (flip ? W - 2 * (hm.x0 + hm.w) : 2 * hm.x0) - 20), x1 = Math.min(W - 1, (flip ? W - 2 * hm.x0 : 2 * (hm.x0 + hm.w)) + 20), y0 = Math.max(0, 2 * hm.y0 - 20), y1 = Math.min(H - 1, 2 * (hm.y0 + hm.h) + 20);
  for (let Y = y0; Y <= y1; Y += 1) for (let X = x0; X <= x1; X += 1) { const i = 4 * (Y * W + X), ch = d[i] !== before[i] || d[i + 1] !== before[i + 1] || d[i + 2] !== before[i + 2] || d[i + 3] !== before[i + 3];
    if (ch) hit += 1; const m = inM(X, Y);
    if (m && before[i + 3] > 24 && !(before[i] > 240 && before[i + 1] > 240 && before[i + 2] > 240)) { ink += 1; if (ch) inkHit += 1; }
    if (ch && !m) { let near = false; for (let dy = -2; dy <= 2 && !near; dy += 1) for (let dx = -2; dx <= 2 && !near; dx += 1) if (inM(X + dx, Y + dy)) near = true; if (!near) outFar += 1; } }
  console.log(`[multi-frame] LAW ink ${ink} changed ${inkHit} (${ink ? Math.round((1000 * inkHit) / ink) / 10 : 100}%) outsideFar ${outFar} all ${hit}`);
}
