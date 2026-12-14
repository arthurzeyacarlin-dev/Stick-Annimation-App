// (Dec 6, Arthur 08:09: "Meta always tracks the thing that needs to be changed ... You gotta be building in the strong suit of Meta ... no
// friction.")   THE ONE PATH, the app's half (docs/FABLE_AUDIT_MF_FULL_DEC6.md Part 3; the card's half is sam-test/serve2.py).
//   his stroke, AS HE DREW IT -> the card: Meta's own answers to it as levels (the surest one is followed; Smaller / Bigger = another level)
//   -> ONE Meta run of that one whole thing, its twins as rivals -> per picture: found (Meta's own score says there) or not there.
// There is no gate over the clip: one picture never greys another. His drag, loop, paint or rub on a picture is a FACT for the card and is
// never refused. Whole / only-what-he-painted and in-front / behind are made HERE, after Meta, from Meta's own masks (partInThing.ts,
// throughLines.ts): flipping them asks the card nothing and can never change what Meta follows.
// Used by trackServer.ts when MF_PATH=one (the door of serve2.py: SAM_URL=http://127.0.0.1:58797). The old path stays the default until the
// exam (tools/mf-exam) proves this one.
import { contactFill } from "./contactFill.ts";
import { steadyLine } from "./lineEnd.ts";
import { steadyMasks } from "./steadyMasks.ts";
import { lineGrew, loneIslands } from "./lineStays.ts";
import { jumpsAway } from "./jumpBack.ts";
import { ocTime, ownColourPieces } from "./ownColour.ts";
import { finishAll } from "./finishThing.ts";
import { partInThing } from "./partInThing.ts";
import { halfThick, throughLines, trimThin } from "./throughLines.ts";
import { firstThis } from "./keep.ts";
import { makeupOf, midOf, segment, stillBehind, type Half, type HalfMask } from "./pieceTrack.ts";
import { alongLine } from "./paintDecides.ts";
import { sameSpot } from "./sameSpot.ts";
import { cardBodyOf, climbSure, samRun, samSurface, type SamRun } from "./samTrack.ts";
import type { Lay } from "./carry.ts";
import { drawLays, fieldSure, partsBySurface, type Field, type Surface } from "./surface.ts";
import { lineFollow, lineParts, lineThick } from "./jointPart.ts";
import { lineStory, type LineStory } from "./lineStory.ts";
import { cutThrough, laidAsMade, leavesBridge, smoothCut, turnOf } from "./throughCut.ts";
import { cutLastSpill } from "./lastSpill.ts";
import { seenAgain } from "./seenAgain.ts";
import { partColours, putThing, type Recipe } from "./putThing.ts";
import type { Tracked, TrackSeed, TrackMark } from "./trackServer.ts";

/** his choices, made after Meta is done (free, instant): only what he painted of the thing; lines of the thing's own ink that run through it stay */
export type Choice = { part?: boolean; behind?: boolean };
type Bits = { x: number; y: number; w: number; h: number; bits: string };
type Pic = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
type File = (i: number) => string;
const NONE: HalfMask = { x0: 0, y0: 0, w: 1, h: 1, m: new Uint8Array(1), count: 0 };

/** what he drew (picture pixels, as the page sends it) at half size: a half pixel is his when any of its 4 pixels is. Nothing is taken out of it. */
export function strokeOf(s: Bits, hw: number, hh: number): HalfMask | null {
  const b = Buffer.from(s.bits, "base64"), x0 = Math.max(0, s.x >> 1), y0 = Math.max(0, s.y >> 1), x1 = Math.min(hw - 1, (s.x + s.w - 1) >> 1), y1 = Math.min(hh - 1, (s.y + s.h - 1) >> 1);
  if (x1 < x0 || y1 < y0) return null; const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); let count = 0;
  for (let v = 0; v < s.h; v += 1) for (let u = 0; u < s.w; u += 1) { const q = v * s.w + u; if (!(b[q >> 3] & (128 >> (q & 7)))) continue; const X = ((s.x + u) >> 1) - x0, Y = ((s.y + v) >> 1) - y0; if (X < 0 || Y < 0 || X >= w || Y >= h || m[Y * w + X]) continue; m[Y * w + X] = 1; count += 1; }
  return count ? { x0, y0, w, h, m, count } : null;
}
/** (Dec 9, Arthur: "erasing a strip of the head") he RUBBED OUT A PART of the thing - under 70% of it - and left the rest standing: what
 *  he rubbed is what goes, on every picture ("Only what I painted"; "The whole thing" is one press away). He rubbed (nearly) all of it:
 *  the whole thing, as always. MF_RUB_STRIP=off: as before (a rub anywhere on a thing took the whole thing). */
// (Dec 9 18:25, "coloring a strip") HE PAINTED OVER A PART OF IT (not most of it): the whole thing still gets the colour by itself, as his rule
// says - and "Only what I painted" is offered, so a strip of colour across a head is a strip on every picture. MF_RUB_STRIP=off: not offered.
const paintsPart = (thing: HalfMask | null | undefined, stroke: HalfMask, gone: unknown): boolean => { if (gone || !thing || process.env.MF_RUB_STRIP === "off") return false; const n = both(thing, stroke).count; return n >= 30 && n < 0.7 * thing.count; };
/** (Dec 10, a forearm rubbed out with a stroke over 84% of it: "he rubbed nearly all of it = the whole thing" (the rule above, 70%) was
 *  overruled by the rule for PAINT - "under 85% of its colour regions coloured in = only his part" - and the part's own follow left the
 *  forearm on every other picture.) A RUB-OUT OF MOST OF THE THING (70% of it or more) IS THE WHOLE THING: the paint rule does not
 *  pre-choose "only his part" for it ("Only what I painted" stays one press away). MF_RUB_WHOLE=0: as before. */
const rubsAll = (thing: HalfMask | null | undefined, stroke: HalfMask, gone: unknown): boolean => Boolean(gone) && !!thing && process.env.MF_RUB_WHOLE !== "0" && both(thing, stroke).count >= 0.7 * thing.count;
// (Dec 10 18:06, Arthur: edits under 10 seconds; the panel's own default is "Take the whole thing off") a rub across PART of a thing was
// taken as "only that strip" whenever it covered under 70% of it: his carrot leaves (26%) went the slow part way (point tracker 31 s,
// his part laid on 30 s, a wrong outline, then 54 s more for "The whole thing"). A rub-out now takes the WHOLE thing unless he asks for
// "Only what I painted" (one click). MF_RUB_STRIP=on: as before. The same for "he coloured in part of its colours" (intent): that
// rule is for paint; on a rub-out it sent the bike's back wheel the part way too (18:08, 106 of 208 pictures not sure).
const rubsPart = (thing: HalfMask | null | undefined, stroke: HalfMask, gone: unknown): boolean => { if (!gone || !thing || process.env.MF_RUB_STRIP !== "on") return false; const n = both(thing, stroke).count; return n >= 30 && n < 0.7 * thing.count; };
/** (Dec 9, speed) a part of a thing kept the box of the WHOLE thing (a head in the box of the whole figure): every step of the put
 *  worked through that big box - half a second a picture. The mask in the box of its own pixels; nothing else changes. */
const tightMask = (p: HalfMask): HalfMask => {
  let x0 = p.w, y0 = p.h, x1 = -1, y1 = -1;
  for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
  if (x1 < 0) return p; const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w * h >= 0.8 * p.w * p.h) return p;
  const m = new Uint8Array(w * h); for (let v = 0; v < h; v += 1) m.set(p.m.subarray((y0 + v) * p.w + x0, (y0 + v) * p.w + x0 + w), v * w);
  return { ...p, x0: p.x0 + x0, y0: p.y0 + y0, w, h, m };
};
const both = (a: HalfMask, b: HalfMask): HalfMask => { const m = new Uint8Array(a.w * a.h); let count = 0; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) { const X = a.x0 + x - b.x0, Y = a.y0 + y - b.y0; if (a.m[y * a.w + x] && X >= 0 && Y >= 0 && X < b.w && Y < b.h && b.m[Y * b.w + X]) { m[y * a.w + x] = 1; count += 1; } } return { x0: a.x0, y0: a.y0, w: a.w, h: a.h, m, count }; };
const middle = (m: HalfMask): [number, number] => { let x = 0, y = 0, n = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { x += u; y += v; n += 1; } return [m.x0 + x / Math.max(1, n), m.y0 + y / Math.max(1, n)]; };

/** PART OR WHOLE, PRE-CHOSEN (PM's rule, Dec 6, from Arthur's words: "if the user only colored in the handle ... he wanted the handle changed",
 *  "a third of a ball = stripes", and for a dab "my drawing is just an example"). On his picture, at full size, inside the thing Meta
 *  follows, the picture's own flat-colour REGIONS are taken (joined pixels of one colour, 16 steps a channel). What he means = the regions
 *  his paint covers at least half of, when most of his paint lies in them. None (a dab, a thin line) or 85% of the thing and more: THE WHOLE
 *  THING (null). Else: ONLY THOSE REGIONS.
 *  -> his part on his picture (half size) and its colours. The PUT then changes, on every picture, the pixels of Meta's whole thing that
 *  have those colours (putThing.ts `only`) - Meta's mask is never cut down here. */
export type Intent = { /** (Dec 6 night) he painted the thing's dark LINES and it has a colour of its own besides: how dark his lines are and how light the thing is (sum of r g b, seen on white) - on every picture the put changes the thing's line ink by these, never by shape (putThing `lines`) */ lines?: { dark: number; light: number }; /** the regions he coloured in, on his picture (half size) */ part: HalfMask; /** their colours, as putThing.partColours reads them on his picture: on every picture the pixels of Meta's WHOLE thing that have them change - decided by the put at full size. [] = they have no colour of their own (dark ink): the part goes by the thing's shape (partInThing) */ only: number[] };
/** (MF_WHOLE) the "only thin lines left out = the whole thing" rule of intentOf. On by default (Dec 6, proven on the saved exam lines: 8 cases
 *  turned to the whole thing, all expected so; none of the 18 "only what I painted" cases changed). MF_WHOLE=off = the rule as it was before. */
const wholeRule = (): boolean => process.env.MF_WHOLE === "1";   // (Dec 6 15:40, PM) OFF by default again: as the WHOLE thing, today's put recolours the thick black outline (yellow glove: 8,266 px outside). Back on only together with the put fix, after the exam.
const cellOf = (r: number, g: number, b: number): number => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
export function intentOf(pic: Pic, paint: Bits, thing: HalfMask): Intent | null {
  const W = pic.width, H = pic.height, ch = Math.round(pic.data.length / (W * H)), X0 = Math.max(0, 2 * thing.x0), Y0 = Math.max(0, 2 * thing.y0), bw = Math.min(W - X0, 2 * thing.w), bh = Math.min(H - Y0, 2 * thing.h); if (bw < 1 || bh < 1) return null;
  const pb = Buffer.from(paint.bits, "base64"), painted = (x: number, y: number): boolean => { const u = x - paint.x, v = y - paint.y; if (u < 0 || v < 0 || u >= paint.w || v >= paint.h) return false; const q = v * paint.w + u; return Boolean(pb[q >> 3] & (128 >> (q & 7))); };
  const cell = new Int32Array(bw * bh).fill(-1), rgb = new Uint8Array(3 * bw * bh);   // (-1 = not the thing)
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { if (!thing.m[(y >> 1) * thing.w + (x >> 1)]) continue; const q = ((Y0 + y) * W + X0 + x) * ch, a = ch === 4 ? pic.data[q + 3] / 255 : 1, o = 3 * (y * bw + x);
    rgb[o] = pic.data[q] * a + 255 * (1 - a); rgb[o + 1] = pic.data[q + 1] * a + 255 * (1 - a); rgb[o + 2] = pic.data[q + 2] * a + 255 * (1 - a); cell[y * bw + x] = cellOf(rgb[o], rgb[o + 1], rgb[o + 2]); }
  // (a region = joined pixels of ONE colour: each within one colour step (16) of the region's own colour so far. The clips are not flat to
  // the pixel - a basketball is grainy; cut by exact colour cells it fell into hundreds of specks, a dab "coloured in" some of them, and 6%
  // of the ball changed. Joined pixel-to-pixel instead ("no edge between") the dragon's greens ran into one another through their soft edges.)
  const lab = new Int32Array(bw * bh), size: number[] = [0], inPaint: number[] = [0], stack: number[] = []; let total = 0;
  for (let s0 = 0; s0 < cell.length; s0 += 1) { if (cell[s0] < 0 || lab[s0]) continue; const id = size.length; let n = 0, p = 0, R = rgb[3 * s0], G = rgb[3 * s0 + 1], B = rgb[3 * s0 + 2]; lab[s0] = id; stack.push(s0);
    const near = (q: number): boolean => Math.abs(rgb[3 * q] - R) < 16 && Math.abs(rgb[3 * q + 1] - G) < 16 && Math.abs(rgb[3 * q + 2] - B) < 16;
    while (stack.length) { const q = stack.pop()!, x = q % bw, y = (q / bw) | 0; n += 1; R += (rgb[3 * q] - R) / n; G += (rgb[3 * q + 1] - G) / n; B += (rgb[3 * q + 2] - B) / n; if (painted(X0 + x, Y0 + y)) p += 1;
      if (x > 0 && !lab[q - 1] && cell[q - 1] >= 0 && near(q - 1)) { lab[q - 1] = id; stack.push(q - 1); } if (x < bw - 1 && !lab[q + 1] && cell[q + 1] >= 0 && near(q + 1)) { lab[q + 1] = id; stack.push(q + 1); }
      if (y > 0 && !lab[q - bw] && cell[q - bw] >= 0 && near(q - bw)) { lab[q - bw] = id; stack.push(q - bw); } if (y < bh - 1 && !lab[q + bw] && cell[q + bw] >= 0 && near(q + bw)) { lab[q + bw] = id; stack.push(q + bw); } }
    size.push(n); inPaint.push(p); total += n; }
  let his = 0, paintIn = 0, paintAll = 0; const mine = size.map((n, id) => { const yes = id > 0 && inPaint[id] >= 0.5 * n; if (yes) { his += n; paintIn += inPaint[id]; } paintAll += inPaint[id] ?? 0; return yes; });
  // (the biggest AREA he left out, in pixels: the pixels of the thing outside his regions, minus everything thin - see the rule below.
  // Thickness = chessboard distance to the nearest pixel that is not the same kind (his regions, the other kind, or outside the thing))
  const leftOut = (): number => {
    const kind = new Uint8Array(bw * bh), d = new Uint16Array(bw * bh); let dark = 0;
    for (let q = 0; q < kind.length; q += 1) { if (cell[q] < 0) continue; const r = rgb[3 * q], g = rgb[3 * q + 1], b = rgb[3 * q + 2], dk = r + g + b < 210 && Math.max(r, g, b) - Math.min(r, g, b) < 50; if (dk) dark += 1; if (!mine[lab[q]]) kind[q] = dk ? 1 : 2; }
    if (dark > 0.5 * total) return Infinity;
    const at = (q: number, x: number, y: number, dx: number, dy: number): number => { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh) return 1; const n = Y * bw + X; return kind[n] === kind[q] ? d[n] + 1 : 1; };
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (kind[q]) d[q] = Math.min(at(q, x, y, -1, 0), at(q, x, y, -1, -1), at(q, x, y, 0, -1), at(q, x, y, 1, -1), 60000); }
    for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; if (kind[q]) d[q] = Math.min(d[q], at(q, x, y, 1, 0), at(q, x, y, 1, 1), at(q, x, y, 0, 1), at(q, x, y, -1, 1)); }
    const thick = (q: number): boolean => (kind[q] === 1 && d[q] > 8) || (kind[q] === 2 && d[q] > 3), done = new Uint8Array(bw * bh), todo: number[] = []; let best = 0;
    for (let s0 = 0; s0 < kind.length; s0 += 1) { if (done[s0] || !thick(s0)) continue; let n = 0; done[s0] = 1; todo.push(s0);
      while (todo.length) { const q = todo.pop()!, x = q % bw, y = (q / bw) | 0; n += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= bw || Y >= bh) continue; const m = Y * bw + X; if (!done[m] && thick(m)) { done[m] = 1; todo.push(m); } } }
      if (n > best) best = n; }
    return best;
  };
  // (and his paint must mostly lie IN those regions: a dab on a ball covers some specks of shading and a bit of a seam whole - measured on the
  // exam's basketball: the dab then changed 6% of the ball - but most of the dab lies on the ball's big region, which it does not cover)
  // (Dec 6, Arthur's rim on a full fill; MF_WHOLE) A real full fill never covers the thing's own LINES - the dark outline, a ball's brown
  // seams, a ring round a joint, the soft edge pixels between them. Counted as part of the thing they made a full fill "66% of it" = "only
  // his part", and the outline stayed as a rim. Measured on the exam (ball, motor joint, yellow blob): what he left out there is only thin
  // lines; on the true part cases (apples on a tree, a bush's shaded band, a trunk) he left out a real AREA. So: of what he did not colour
  // in, dark line ink thicker than 16 px or anything else thicker than 6 px is an area he left out; if no such area is bigger than a
  // speck, THE WHOLE THING changes. A thing that is mostly dark ink (a black glove) is judged as before.
  if (wholeRule() && his && his < 0.85 * total && paintIn >= 0.5 * paintAll) {
    const left = leftOut(), speck = Math.max(40, 0.002 * total);
    if (process.env.MF_DEBUG) console.log(`[multi-frame] part or whole: he coloured in ${his} px of ${total} (${Math.round((100 * his) / Math.max(1, total))}%); the biggest area he left out is ${left} px (a speck is under ${Math.round(speck)})`);
    if (left < speck) return null;
  }
  // (Dec 11 14:46, Arthur's hollow head filled black: a black ring is its black ink plus a grey soft edge - his stroke covered the black,
  // not the grey, "78% = only his part", and on 37 pictures his part could not be placed: those stayed hollow. A thing that is ALL black ink
  // and its grey edge has no part "by colour": most of its dark ink painted = the whole thing.)
  if (his && process.env.MF_BLACK_WHOLE !== "0") { let ach = 0, dark = 0, darkP = 0;
    for (let q = 0; q < cell.length; q += 1) { if (cell[q] < 0) continue; const r = rgb[3 * q], g = rgb[3 * q + 1], b = rgb[3 * q + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) < 30) ach += 1; if (r + g + b < 270) { dark += 1; if (painted(X0 + (q % bw), Y0 + ((q / bw) | 0))) darkP += 1; } }
    // (15:09: the rule also took his red ARM on the fighters - a black line, painted along - for "the whole thing", and the arm went onto
    // his body on 3 of 4 pictures. Only a thing that WALLS IN paper - a ring, a hollow head - is the whole one: a line has no inside.)
    const ringed = (() => { const W = thing.w, H = thing.h, out = new Uint8Array(W * H), st: number[] = [];
      for (let x = 0; x < W; x += 1) for (const y of [0, H - 1]) { const q = y * W + x; if (!thing.m[q] && !out[q]) { out[q] = 1; st.push(q); } }
      for (let y = 0; y < H; y += 1) for (const x of [0, W - 1]) { const q = y * W + x; if (!thing.m[q] && !out[q]) { out[q] = 1; st.push(q); } }
      while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = Y * W + X; if (!thing.m[r] && !out[r]) { out[r] = 1; st.push(r); } } }
      let hole = 0; for (let q = 0; q < W * H; q += 1) if (!thing.m[q] && !out[q]) hole += 1; return hole >= 30; })();
    if ((ringed || process.env.MF_BLACK_WHOLE === "any") && ach >= 0.9 * total && dark >= 50 && darkP >= 0.7 * dark) return null; }
  if (!his || his >= 0.85 * total || paintIn < 0.5 * paintAll) return null;
  const m = new Uint8Array(thing.w * thing.h); let count = 0;
  for (let y = 0; y < thing.h; y += 1) for (let x = 0; x < thing.w; x += 1) { if (!thing.m[y * thing.w + x]) continue; let k = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const X = 2 * x + u, Y = 2 * y + v; if (X < bw && Y < bh && mine[lab[Y * bw + X]]) k += 1; } if (k >= 2) { m[y * thing.w + x] = 1; count += 1; } }
  if (count < 4) return null; const part: HalfMask = { x0: thing.x0, y0: thing.y0, w: thing.w, h: thing.h, m, count };
  const only = partColours(pic as Parameters<typeof partColours>[0], part);
  // (Dec 6 night, his tank: the box's black lines painted tank-colour) a part that is all dark ink of a thing that has a colour of its own:
  // its LINES. If he painted most of the thing's line ink, the part is the thing's line ink on every picture, read by how dark a pixel is
  // (the two lightnesses read here, once) - not by the thing's shape (partInThing laid a box's lines onto its faces when it turned).
  if (!only.length && process.env.MF_LINES !== "off") {
    let dk = 0, dkP = 0; const Ld: number[] = [], Ll: number[] = [];
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (cell[q] < 0) continue; const o = 3 * q, r = rgb[o], g = rgb[o + 1], b = rgb[o + 2], s3 = r + g + b;
      if (s3 < 210 && Math.max(r, g, b) - Math.min(r, g, b) < 50) { dk += 1; if (painted(X0 + x, Y0 + y)) { dkP += 1; Ld.push(s3); } } else Ll.push(s3); }
    const med = (a: number[]) => a.sort((u, v) => u - v)[a.length >> 1];
    if (dk >= 20 && dkP >= 0.5 * dk && Ll.length >= 0.3 * (dk + Ll.length)) { const dark = med(Ld), light = med(Ll);
      if (process.env.MF_DEBUG) console.log(`[multi-frame] his part is the thing's lines: ${dkP} of its ${dk} line pixels painted; line ${dark}, thing ${light}`);
      if (light - dark >= 90) return { part, only, lines: { dark, light } }; }
  }
  return { part, only };
}
/** what the page needs of the pick: the thing as Meta has it on his picture (the outline), every level, which one is followed */
export type Picked = { thing: HalfMask; /** his pick is a part, with no line round it, of `thing` (Meta follows `thing`): his part on his picture */ part: HalfMask | null; level: number; /** the level Meta follows: `level`, or the solid thing above it */ follows: number; levels: { mask: HalfMask; sure: number }[]; twins: number; fallback: boolean };
export const pickedOf = (run: SamRun): Picked | null => (run.thing ? { thing: run.thing, part: run.partof ? run.part : null, level: run.level ?? 0, follows: run.follows ?? run.level ?? 0, levels: run.levels ?? [], twins: run.twins ?? 0, fallback: run.fallback > 0 } : null);

/** Meta's own masks made into what CHANGES on every picture, by his choices. Meta's masks (raw) are never touched: flipping a choice starts here again. */
async function shape(base: Tracked, seed: TrackSeed, count: number, read: (i: number) => Promise<Half>, raw: ReadonlyMap<number, HalfMask>, thing: HalfMask, stroke: HalfMask, grain: number, others: Map<number, HalfMask>, choice: Choice, stopped: ReadonlySet<number>, hisPart?: HalfMask | null, intent?: Intent | null, /** his picture's own pixels (the recipe is read on them) */ ownPic?: Promise<Pic | null>, /** (Dec 6 night, split) his part, Meta's own answer on every picture */ mine?: ReadonlyMap<number, HalfMask>, /** (same night) the pair beside a thing that is not a part: it may only narrow */ near?: ReadonlyMap<number, HalfMask>, /** (Dec 8) the surface of the thing (where every spot of it goes), asked only when his part is needed: Meta's masks in, the card's answer out */ surf?: (masks: ReadonlyMap<number, HalfMask>) => Promise<Surface | null>, /** (Dec 8) how sure Meta was on each picture (its own object score) */ scores?: ReadonlyMap<number, number>): Promise<void> {
  let st = new Map(raw); st.set(seed.own, thing); let wholes: Map<number, HalfMask> | undefined;
  // (Dec 6 night, Arthur: "everything in that outline changes, not outside") Meta's answer on a picture sometimes has tiny loose specks away
  // from the thing (his boxing glove: 4 to 67 half pixels, 30 px from the glove) - each got the edit, a speck of red on the arm. When the
  // thing is ONE piece on his picture, a loose piece under 5% of the biggest one is dropped (as Meta's own post-processing drops sprinkles).
  // A thing in several pieces on his picture (leaves, a split by a line in front) is left as Meta gave it. MF_SPECKS=off: as before.
  // (Dec 6 night, real app, his punching bag: HIS OWN picture had them too - Meta's first pick held bits of the ropes and the ring, and only
  // that picture got red specks there. His own picture is cleaned the same way; `thing` itself, his pick, is not touched.)
  if (process.env.MF_SPECKS !== "off" && onePiece(thing)) for (const [i, m] of [...st]) { if (i === seed.own && process.env.MF_OWNSPECKS === "off") continue; const c = despeck(m); if (c !== m) st.set(i, c); }
  // (Dec 6 night, his tank: the box turned out of sight on 233-242, and on 238 ALONE Meta took the gun's mount and it got the edit) GONE = GONE:
  // a thing seen on only 1 or 2 pictures in the middle of a long absence (3 or more pictures gone on each side) is not edited there - those
  // pictures are "not sure" (grey: one loop of his says what it is). MF_BLIPS=off: as before.
  let blips: Set<number> | undefined;
  if (process.env.MF_BLIPS !== "off") { const on = (i: number) => i === seed.own || (st.get(i)?.count ?? 0) >= 4;
    for (let i = 3; i < count - 3; i += 1) { if (!on(i) || i === seed.own || on(i - 1) && on(i + 1)) continue; let a = i, b = i; while (a - 1 >= 0 && on(a - 1)) a -= 1; while (b + 1 < count && on(b + 1)) b += 1;
      if (b - a + 1 > 2 || a < 3 || b > count - 4 || (a <= seed.own && seed.own <= b)) continue; let gone = true; for (let k = 1; k <= 3 && gone; k += 1) if (on(a - k) || on(b + k)) gone = false;
      if (gone) for (let k = a; k <= b; k += 1) { st.delete(k); (blips ??= new Set()).add(k); } } }
  // (Dec 8, his bulldozer blade, pictures 137-143: while the blade turned away Meta flickered on and off the back wheel - 1-3 pictures at a
  // time, its own score 0.01-0.36 where its real answers for the blade score 1-11 - and the wheel turned orange.) A short flicker - 3 pictures
  // or fewer in a row - where Meta itself is not sure (its score under 0.5 on every one of them) is not edited: "not sure" (grey), like a blip.
  // Where it really is the thing, its pixels say so below (seen again). MF_WEAK=off: as before.
  if (scores && process.env.MF_WEAK !== "off") { const on = (i: number) => i === seed.own || st.has(i), done = new Set<number>();
    for (const i of [...st.keys()].sort((x, y) => x - y)) { if (done.has(i) || i === seed.own) continue; let a = i, b = i; while (on(a - 1)) a -= 1; while (on(b + 1)) b += 1;
      for (let k = a; k <= b; k += 1) done.add(k); if (b - a + 1 > 3 || (a <= seed.own && seed.own <= b)) continue;
      let weak = true; for (let k = a; k <= b && weak; k += 1) if ((scores.get(k) ?? 1) >= 0.5) weak = false;
      if (weak) for (let k = a; k <= b; k += 1) { st.delete(k); (blips ??= new Set()).add(k); } } }
  // (Dec 10, Arthur: "instead of doing the head, it does the hand for a few frames") THE THING DOES NOT JUMP AWAY AND COME BACK: a few
  // pictures where Meta's answer lies far off, is plainly another thing, and then is back where it was, are "not sure" (jumpBack.ts);
  // where the thing itself still shows there, its own pixels say so just below (seen again). MF_JUMP=0: as before.
  if (process.env.MF_JUMP !== "0") { const j = jumpsAway(st, seed.own, scores); for (const k of j) { st.delete(k); (blips ??= new Set()).add(k); }
    if (j.length) console.log(`[multi-frame] Meta's answer jumped away onto another thing and came back on ${j.length} pictures (${j[0]}-${j[j.length - 1]}): not sure there`); }
  // (Dec 12) the last pictures before a thing is gone, where Meta's answer ran over onto something that already stood there (lastSpill.ts)
  if (process.env.MF_SPILL !== "0" && st.size < count) { const cut = await cutLastSpill(st, seed.own, count, read).catch((e) => { console.error("[multi-frame] the last spill:", e); return [] as number[]; });
    if (cut.length) console.log(`[multi-frame] just before it was gone Meta's answer ran over onto something else on ${cut.length} pictures (${cut.join(", ")}): cut back`); }
  // (Dec 8, his bulldozer blade: Meta let go of it on 197 of 360 pictures where it stands in plain sight) where Meta has no answer next to a
  // stretch it held, the thing's own pixels are looked for there: seen again = it is there (seenAgain.ts). MF_LOOK=off: as before.
  if (process.env.MF_LOOK !== "off" && st.size < count) { const t0 = Date.now(), again = await seenAgain(st, seed.own, count, read).catch((e) => { console.error("[multi-frame] seen again:", e); return new Map<number, number>(); });
    if (again.size) { for (const k of again.keys()) blips?.delete(k); const ks = [...again.keys()].sort((x, y) => x - y);
      console.log(`[multi-frame] seen again by its look on ${again.size} pictures Meta had no answer for (${ks[0]}-${ks[ks.length - 1]}; ${[...again.values()].filter((s) => s < 0.8).length} with something in front of it) in ${((Date.now() - t0) / 1000).toFixed(1)} s`); } }
  // (Dec 10, his carrot leaves: from picture 128 on the stick figure HOLDS two of the four leaf bunches, and Meta let go of those - on 131
  // pictures they were not rubbed out at all) a piece of the thing that is still there, in colours nothing else on his picture has, is
  // still the thing (ownColour.ts). The whole thing only; a thing without colours of its own is left as it is. MF_OWN_COLOUR=0: as before.
  if (process.env.MF_OWN_COLOUR !== "0" && !choice.part) { const t0 = Date.now(), ch = await ownColourPieces(st, seed.own, count, read, Boolean(seed.gone)).catch((e) => { console.error("[multi-frame] own colour:", e); return [] as number[]; });
    console.log(`[multi-frame] own-colour check: ${((Date.now() - t0) / 1000).toFixed(1)} s (reading the pictures ${(ocTime.read / 1000).toFixed(1)} s, the reach ${(ocTime.grow / 1000).toFixed(1)} s, so far today)`);
    if (ch.length) console.log(`[multi-frame] pieces of the thing in its own colours that Meta's answer left out: taken with it on ${ch.length} pictures (${ch[0]}-${ch[ch.length - 1]}) in ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  // (Dec 6 night, his black hammer head joined to its handle: Meta's thing grew to head + handle on 0-50. The card followed a second pair
  // beside it - his pick and the rest of the bigger thing, kept apart - and on those pictures the pair held the head alone. The pair may
  // only make the thing SMALLER, and only where it lies inside it; where the two disagree (from 53 on the pair took the handle, the thing
  // was right) the thing stands. NOT PROVEN: off unless MF_NEAR=1.)
  if (near?.size && process.env.MF_NEAR === "1") st = narrowByPair(st, near, seed.own);   // (OFF: on 124-128 the pair had swapped to the handle - worse than the grown thing)
  // (finishThing.ts grows Meta's thing along ink of its own colour to "finish thin ends". Measured Dec 6 on the boxing clip, the app's own put,
  // all 145 pictures looked at: WITH it the red ran up the black arm on 48, 49, 72-76, 107, onto the twin glove on 79, and 80 lost its change;
  // WITHOUT it none of that. It is a pixel rule laid over Meta's answer, so it is OFF here; MF_FINISH=1 turns it on for the exam to compare.)
  if (process.env.MF_FINISH === "1") await firstThis(() => finishAll(read, count, seed.own, st, thing, grain, others)).catch((e) => { console.error("[multi-frame] finish:", e); return 0; });
  // (his part of the thing: the level of Meta he picked when the card followed the solid thing it is joined to - else what he painted of it)
  // (the regions he coloured in, when they have a colour of their own: Meta's WHOLE thing stays the mask on every picture and carries his
  // part's colours - the put changes only the pixels that have them, at full size (putThing.ts `only`). A part with no line round it (the
  // card says so) and a part with no colour of its own go by the thing's shape: partInThing.)
  // (Dec 8 13:08, his bulldozer: he rubbed out the driver; Meta's thing was the driver joined to the cab's roof, and "his part = all the
  // thing's lines / colours" took the roof's outline and pillar too - on HIS picture as well, where he never rubbed) A RUB-OUT OF PART of
  // a thing is exactly what he rubbed: those pixels of the thing, carried to every picture by the surface (the point tracker) - no reading
  // of what he "meant" by colours or lines. MF_ERASE_RUBBED=off: as before. (Tried 13:11-13:35 and taken out: "the thing less what he
  // left" also took the walking driver's legs, but on his saved edits it rubbed out legs, apples and a man the tracker lost spots on.)
  const rubbed = Boolean(seed.gone) && process.env.MF_ERASE_RUBBED !== "off";
  const byColour = choice.part && !hisPart && !rubbed && intent && intent.only.length && process.env.MF_BYCOLOUR !== "off" ? intent.only : null;
  // (Dec 6 night) his part is the thing's LINES: Meta's whole thing on every picture (his own too), by the two lightnesses
  const byLines = choice.part && !hisPart && !rubbed && !byColour && intent?.lines ? intent.lines : null;
  // (Dec 9, Arthur: "erasing a strip of the head" - he rubbed a strip across the black head and the WHOLE head went on the other pictures)
  // Meta's own pick (the head, cut from the body it is joined to) stood in for what he rubbed. A rub-out that leaves a clear share of
  // Meta's pick standing (under 70% of it rubbed) is a rub-out of PART of it: exactly what he rubbed, as the rule above says.
  // He rubbed (nearly) all of it = Meta's pick, as before. MF_RUB_STRIP=off: as before.
  const rubOf = rubbed && hisPart && choice.part && process.env.MF_RUB_STRIP !== "off" ? both(thing, stroke) : null;
  const rubStrip = rubOf && hisPart && rubOf.count >= 4 && both(hisPart, stroke).count < 0.7 * hisPart.count ? rubOf : null;
  if (rubStrip) console.log(`[multi-frame] he rubbed a part of Meta's pick (${rubStrip.count} of ${hisPart!.count} px): exactly what he rubbed changes, on every picture`);
  const part0 = choice.part && !byColour && !byLines ? rubStrip ?? hisPart ?? (rubbed ? both(thing, stroke) : intent?.part ?? both(thing, stroke)) : null;
  // (Dec 6, his backboard: "only on 149 of 171" was false - Meta found the thing on all 171, and the part step dropped 20 and called them
  // "lost") a picture where Meta FOUND the thing and only his part of it could not be placed is "not sure", never "not there"
  let noPart: Set<number> | undefined = blips; let lineMode = false, byStory = false;   // (byStory: his line was followed on the pictures' own lines - lineStory.ts)   // (his part is lines, cut at the thing's joints - jointPart.ts)
  // (Dec 7, Arthur: "everything in that pixel outline, something is going to happen... not outside") SEEN = EDITED: his part by its colours
  // or by its lines is cut INTO the mask on every picture (his own too), so the blue outline shows exactly his part and the put changes
  // exactly it. Before, the mask stayed the whole thing (the outline showed it all) and a hidden colour rule in the put skipped pixels.
  // (Dec 7 19:45, his grey robot legs: on HIS picture Meta's answer for the leg he painted held loose bits lying on the OTHER leg (94-249 px,
  // his paint touches none of them) and they turned red there. On his picture a loose piece his paint does not touch, under a quarter of what
  // it touches, is not his thing - as for his whole thing below. A tree with its apples is one piece: it stays.)
  if (byColour || byLines) for (const [i, m0] of [...st]) { const m = i === seed.own ? piecesTouched(m0, stroke, 0.25) : m0, h = await read(i), c = byColour ? colourPart(h, m, byColour) : linePart(h, m, byLines!);
    if (c.count >= 4) st.set(i, c); else st.delete(i); }   // (his part's colours are not on that picture: it is not there - gone = gone)
  // (Dec 6 night, his punching bag with the glove touching it: the shape cut turned only the TOP HALF of the bag red on 44 and 46) when the
  // card followed his part and the rest of the thing as two things of Meta's, kept apart ("mine"), his part on every picture is Meta's own
  // answer - nothing is laid by shape. Meta found the thing but not his part = his part is not there (gone = gone). MF_MINE=off: as before.
  if (part0 && part0.count >= 4 && part0.count < thing.count) { const r = Math.floor(0.6 * halfThick(part0)); wholes = new Map([...st].map(([i, m]) => [i, trimThin(m, r)])); wholes.set(seed.own, thing);
    // (Dec 8, docs/PLAN_MF_GOAL_DEC8.md: "the edit gets real tracking, not guesses") HIS PART ON EVERY PICTURE = the pixels of Meta's thing
    // whose spot on his picture is his part (surface.ts: the card's point tracker on a cut-out that follows the thing). Measured on his own part
    // edits against Meta following his part itself: the shape cut put it right on 25% of the pictures, the surface on 98% (purple figure).
    // The shape cut (partInThing) is only for a picture the surface has nothing to go by, or when the card did not answer.
    const whole = new Map(st); whole.set(seed.own, thing); const had = [...st.keys()], found = st;
    // (Dec 6 night, his punching bag with the glove touching it: the shape cut above turned only the TOP HALF of the bag red on 44 and 46.
    // When the card followed his part beside the thing as a pair of Meta's ("mine"), his part is Meta's own answer on every picture where it
    // lies inside the thing; where Meta's pair has no such answer (exam case 34f6475b: the pair lost the part after picture 1 while the thing
    // went on) the shape cut stands, as before. MF_MINE=off: the shape cut everywhere.)
    // (Dec 8 night, his red leg on the walking stick man: "body / arm / other thigh turned red at the hip", and from picture 110 on the
    // arms and body red, the leg black) HIS PART OF A LINE THING. A stick figure is plain black lines: the spot tracker has nothing to
    // hold on to (of 452 spots 75-130 were left while he walked) and the shape cut cannot bend. Meta's own follow of his part stayed on
    // the same leg through all 208 pictures. So for a part that is lines: (1) Meta's own follow of it is his part wherever Meta has one
    // inside the thing - it is not thrown out for disagreeing with the spots; where Meta has none, the spots only where they were sure,
    // else the picture is "not sure" (never a guess by shape); (2) it is cut exactly at the thing's joints (jointPart.ts) - on his own
    // picture too, where Meta's pick held the top of the other thigh. MF_JOINTS=off: as before.
    // (same night, the cost: Meta follows his part beside the thing in the same pass - about 11 card seconds more on his 208 pictures.
    // The spots cost 10.5. So for a line part Meta's follow is read FIRST, and when it holds on every picture the spots are not asked
    // for at all: the edit costs what it did. The spots are asked only for pictures the follow leaves open.)
    const thickL = process.env.MF_JOINTS !== "off" ? lineThick(part0, undefined, thing) : null, mineL = thickL && part0 === hisPart && mine?.size && process.env.MF_MINE !== "off" ? mine : null;
    let follow = mineL ? lineFollow(found, mineL, seed.own, thing, part0, new Map(), null) : null;
    // (Dec 9: a line part never goes to the spots any more. They cost 10.5 card seconds on top of the pair - over a cent for the edit -
    // and on plain lines they are what put his colour on the wrong limb. A picture Meta's follow leaves open is placed from the pictures
    // before and after it (lineFollow: between), or it is "not sure".)
    // (Dec 9 morning, his blue back arm on the all-black hammer man: Meta's pick for the arm was arm + body, Meta could not hold the thin
    // black arm, so the edit went to the spots and the shape cut - and those put his colour on the body, the other arm, the hammer.)
    // A LINE OF ONE PLAIN INK THAT META CANNOT HOLD IS FOLLOWED ON THE PICTURES' OWN LINES (lineStory.ts): every line of the drawing round
    // his is followed together, a pixel is one line's, and where his line cannot be told from the others it is "not sure" - never a guess.
    // His part on his own picture is what he painted of the picture's own lines. Free (no card), and the spots are not asked for at all.
    // Only when it sees his line on at least half the pictures Meta found the thing on; else all goes as before. MF_LINE_STORY=off: as before.
    let story: LineStory | null = null;
    if (!follow && thickL && process.env.MF_LINE_STORY !== "off") { const ownH = await read(seed.own), ink0 = plainInk(ownH, part0);
      if (ink0 && onInk(ownH, part0, ink0).count >= 0.6 * part0.count) { const t0 = Date.now(), r = await lineStory(read, count, seed.own, stroke, ink0).catch((e) => { console.error("[multi-frame] line story:", e); return null; });
        const on = r ? had.filter((k) => k !== seed.own && r.parts.has(k)).length : 0, of = had.filter((k) => k !== seed.own).length;
        if (r && on >= 0.5 * of) story = r;
        console.log(`[multi-frame] his part is a line of one plain ink that Meta cannot hold: followed on the pictures' own lines (ink ${ink0.join(",")}) - ${r ? `seen on ${r.parts.size - 1} of ${count - 1} pictures (${on} of the ${of} Meta found the thing on)${r.stops.length ? `, not followed past ${r.stops.join(" / ")} (the drawing leaves the picture)` : ""}` : "his paint is on no line"} in ${((Date.now() - t0) / 1000).toFixed(1)} s${story ? "" : " - too few: as before"}`); } }
    if (follow) st = follow.parts;
    else if (story) st = new Map([...story.parts].filter(([, p]) => p.count >= 4));
    else {
      const sf = surf ? await surf(whole).catch((e) => { console.error("[multi-frame] surface:", e); return null; }) : null;
      const bySurface = sf ? partsBySurface(whole, seed.own, part0, sf) : null, cut = bySurface ?? partInThing(thing, part0, wholes, seed.own, count);
      // (Dec 8, his hammer, picture 52: the surface had spots there but put NONE of his part on the thing - it is not sure there, not "gone":
      // a part of a thing that is there is never left out because the spots slid off it. Under 15% of his part's share of the thing = the shape cut.)
      if (bySurface) for (const [k, p] of [...bySurface]) { const m = st.get(k); if (k !== seed.own && m && p.count < 0.15 * (part0.count / Math.max(1, thing.count)) * m.count) bySurface.delete(k); }
      let sure: Set<number> | null = null;   // (the pictures the spots were sure on - none when the whole clip went by the shape cut)
      if (bySurface) { const missing = [...st.keys()].filter((k) => k !== seed.own && !bySurface.has(k)); sure = new Set(bySurface.keys());
        // (Dec 8, his hammer: a plain black thing swung fast - the surface was sure on under 60% of the pictures. Then it is not this clip's
        // tracker: the whole clip goes by the shape cut, one way, not a mix that jumps between the two from picture to picture.)
        // (Dec 9 night, Arthur's tank: his foot coloured - "partially color that thing for only a few frames") The figure turned round: the
        // surface and Meta's own follow of the foot both held it on the first 125-129 of 225 pictures (about 100 px, right) and lost it
        // in the turn. "Under 60% = the whole clip by its shape" then threw both away and the shape cut gave 700 to 1,500 px for his
        // 111 on every picture - the body, an arm, the gun. A PART IS A SHARE OF THE THING: when the shape cut gives over 3 times (or
        // under a third of) his part's share of the thing on most pictures, it is not this clip's way either. Then his part is what
        // was really followed - Meta's own follow of it where it lies in the thing, else the surface where it was sure - and a picture
        // neither holds is "not sure" (grey, left as it is: one loop of his says where it is), never a guess. MF_PART_SANE=0: as before.
        let wild = false;
        if (missing.length > 0.4 * Math.max(1, st.size - 1) && process.env.MF_PART_SANE !== "0") { const shapeCut = partInThing(thing, part0, wholes, seed.own, count), share = part0.count / Math.max(1, thing.count); let sane = 0, all = 0;
          for (const [k, p] of shapeCut) { const m = st.get(k); if (k === seed.own || !m) continue; all += 1; const e = share * m.count; if (p.count >= e / 3 && p.count <= 3 * e) sane += 1; }
          if (all >= 4 && sane < 0.5 * all) { wild = true; const held = mine?.size && part0 === hisPart && process.env.MF_MINE !== "off" ? partFromMeta(st, mine, seed.own, part0) : new Map(bySurface);
            // (Meta's own follow first: on his foot the surface held a sliver beside the leg on a few pictures of the turn, and the sliver stood in
            //  for Meta's right answer - one picture with the whole leg coloured. The surface only where Meta's follow does not hold, and not a sliver.)
            if (held !== bySurface && mine?.size && part0 === hisPart && process.env.MF_MINE !== "off") for (const [k, p] of bySurface) { if (held.has(k)) continue; const mk = mine.get(k); /* (the surface holds a piece of what Meta follows as his part there - the same place, and Meta has all of it: on the turn the foot stood a little out of Meta's figure and its right answer was passed over for half a foot) */ if (mk && mk.count > p.count && mk.count <= 1.5 * part0.count && both(p, mk).count >= 0.8 * p.count) held.set(k, onePiece(part0) ? despeck(mk) : mk); else if (p.count >= 0.25 * part0.count) held.set(k, p); }
            cut.clear(); for (const [k, p] of held) cut.set(k, p); sure = new Set(cut.keys());
            console.log(`[multi-frame] his part: the surface was sure on only ${st.size - 1 - missing.length} of ${st.size - 1} pictures, and the shape cut is not his part here (his share of the thing on ${sane} of ${all} pictures) - his part where it was really followed: ${cut.size - (cut.has(seed.own) ? 1 : 0)} pictures (Meta's own follow of it, else the surface); the rest not sure`); missing.length = 0; } }
        if (!wild && missing.length > 0.4 * Math.max(1, st.size - 1)) { sure = null; const shapeCut = partInThing(thing, part0, wholes, seed.own, count); cut.clear(); for (const [k, p] of shapeCut) cut.set(k, p); console.log(`[multi-frame] his part: the surface was sure on only ${st.size - 1 - missing.length} of ${st.size - 1} pictures - the whole clip by its shape`); missing.length = 0; }
        // (Dec 11 14:52, Arthur's feet rubbed out: after he fell, Meta's outline grew from his legs to his whole body, the spots were too few,
        // and the shape cut "guessed" his feet - on his HEAD: square bites out of it on 37 pictures. A guess is only taken where Meta's thing is
        // still the same thing (at most twice its size on his picture) and the guess is his part's share of it (a half to twice); else that
        // picture is not sure and nothing on it changes. MF_GUESS_SANE=0: as before.)
        if (missing.length) { const shapeCut = partInThing(thing, part0, wholes, seed.own, count), share = part0.count / Math.max(1, thing.count); let refused = 0;
          // (Dec 11 14:53: on those same pictures META'S OWN FOLLOW OF HIS PART held his feet, right at the end of the legs - used first, when it
          // is about his part's size (a fifth to twice). MF_MISSING_MINE=0: as before.)
          let byMeta = 0;
          for (const k of [...missing]) { const mk = mine?.get(k); if (process.env.MF_MISSING_MINE !== "0" && mk && mk.count >= 0.2 * part0.count && mk.count <= 2 * part0.count) { cut.set(k, mk); byMeta += 1; missing.splice(missing.indexOf(k), 1); } }
          if (byMeta) console.log(`[multi-frame] his part: Meta's own follow of it on ${byMeta} pictures the spots had lost`);
          for (const k of missing) { const p = shapeCut.get(k), m = st.get(k); if (!p) continue;
            if (process.env.MF_GUESS_SANE !== "0" && m && (m.count > 2 * thing.count || p.count < 0.5 * share * m.count || p.count > 2 * share * m.count)) { refused += 1; continue; }
            cut.set(k, p); }
          if (refused) console.log(`[multi-frame] his part: ${refused} guesses by shape refused (Meta's thing grew past twice its size there, or the guess was not his part's share): not sure, left as they are`); }
        console.log(`[multi-frame] his part (${part0.count} px) carried with the thing by ${sf!.n} spots onto ${st.size - 1 - missing.length} of ${st.size - 1} pictures${missing.length ? ` (${missing.length} with too few spots: by its shape)` : ""}`); }
      else console.log(`[multi-frame] his part (${part0.count} px): no surface from the card - by its shape`);
      st = new Map([...cut].filter(([, p]) => p.count >= 4)); st.set(seed.own, part0);
      // (Dec 9, his strip rubbed across the head: on other pictures a hair of the head's edge stood at the end of the strip) his cut goes
      // through on his picture = it goes through on every picture (throughCut.ts). MF_THROUGH=off: as before.
      // (Dec 9) his rubbed part is laid on every picture as he made it - a straight cut stays straight (throughCut.laidAsMade); where
      // that does not agree with the surface (a thing that bends), the surface's answer with its cut made even. MF_SMOOTH_CUT=off: as before.
      if (process.env.MF_SMOOTH_CUT !== "off" && !thickL && (rubbed || (!hisPart && !intent?.part && paintsPart(thing, stroke, seed.gone))) && part0 !== hisPart && part0.count < thing.count) {   /* (18:25: a painted strip is laid on as he made it, like a rubbed one) */ let laid = 0, n = 0, byMeta = 0; const laidAt = new Map<number, HalfMask>(), notLaid: number[] = [];
        // (one picture read a turn of 8 degrees that its neighbours did not have: a turn is believed only as far as the pictures round it agree - the middle one of five)
        // (Meta's own pick - the head he rubbed a strip of - followed by Meta on every picture: his strip lies in it there as on his picture.
        // The surest anchor; the surface only where Meta has no pick of its own for the picture.)
        const anc = (k: number) => { const t = hisPart ? mine?.get(k) : undefined; return t && hisPart && t.count >= 0.5 * hisPart.count && t.count <= 2 * hisPart.count ? { from: hisPart, to: t } : undefined; };
        const turns = new Map<number, number>([[seed.own, 0]]); for (const [k, p] of st) if (k !== seed.own) { const an = anc(k); turns.set(k, an ? turnOf(an.from, an.to) : turnOf(part0, p)); }
        const turnAt = (k: number) => { const v: number[] = []; for (let j = k - 2; j <= k + 2; j += 1) { const t = turns.get(j); if (t !== undefined) v.push(t); } v.sort((x, y) => x - y); return v.length >= 3 ? v[Math.floor(v.length / 2)] : 0; };
        for (const [k, p] of [...st]) { const wh = whole.get(k); if (k === seed.own || !wh) continue; n += 1; const an = anc(k); let l = laidAsMade(thing, part0, wh, p, turnAt(k), an);
          // (the surface is there and says clearly otherwise - a thing that bends or turns: the surface places it)
          if (an && l !== p && bySurface?.has(k) && both(l, p).count < 0.5 * Math.min(l.count, p.count)) l = laidAsMade(thing, part0, wh, p, turnAt(k)); else if (an && l !== p) byMeta += 1; if (l !== p && (an || !bySurface || !sure || sure.has(k))) { st.set(k, l); laid += 1; laidAt.set(k, l); } else { st.set(k, smoothCut(wh, p)); notLaid.push(k); } }
        // (his clip: on 4 pictures the surface had too few spots and his strip was cut "by its shape" - a crooked bite) a picture the surface
        // was not sure on takes his part from the NEAREST picture it was laid on: it lies in the thing there as it lies in it here (the thing's
        // own middle carries it over). Only when the surface laid it on somewhere.
        if (laidAt.size) { const mid = (p: HalfMask): [number, number] => { let n = 0, sx = 0, sy = 0; for (let v = 0; v < p.h; v += 1) for (let u = 0; u < p.w; u += 1) if (p.m[v * p.w + u]) { n += 1; sx += p.x0 + u; sy += p.y0 + v; } return n ? [sx / n, sy / n] : [0, 0]; };
          for (const k of notLaid) { const wk = whole.get(k), pk = st.get(k); if (!wk || !pk) continue; let j = -1; for (const q of laidAt.keys()) if (j < 0 || Math.abs(q - k) < Math.abs(j - k)) j = q;
            const useOwn = Math.abs(seed.own - k) < Math.abs(j - k), src = useOwn ? part0 : laidAt.get(j)!, wj = useOwn ? thing : whole.get(j); if (!wj) continue;
            const [ax, ay] = mid(wj), [bx, by] = mid(wk), to = { ...src, x0: src.x0 + Math.round(bx - ax), y0: src.y0 + Math.round(by - ay) }, l = laidAsMade(thing, part0, wk, pk, 0, { from: part0, to });
            if (l !== pk) { st.set(k, l); laid += 1; } } }
        console.log(`[multi-frame] his rubbed part laid on as he made it on ${laid} of ${n} pictures - placed by Meta's own pick on ${byMeta}, by the surface on the rest (not laid on: the surface's answer, its cut made even)`); }
      if (process.env.MF_THROUGH !== "off" && !thickL && !leavesBridge(thing, part0)) { let added = 0; for (const [k, p] of [...st]) { const wh = whole.get(k); if (k === seed.own || !wh) continue; const c = cutThrough(wh, p); /* (Dec 9 night, his foot coloured: on two pictures the "bridge" was the whole leg, 5 times his part - a hair-thin arc at the end of a strip never doubles the part) */ if (c !== p && (c.count <= 2 * p.count || process.env.MF_THROUGH_CAP === "0")) { st.set(k, c); added += 1; } }
        if (added) console.log(`[multi-frame] his cut goes through the thing: a thin bridge beside it joined to his part on ${added} pictures`); }
      follow = mineL ? lineFollow(found, mineL, seed.own, thing, part0, st, sure) : null;
      // (his part is not lines: Meta's own follow of it is used only in the old test mode, MF_SPLIT=1 - everything else goes exactly as it did)
      if (follow) st = follow.parts; else if (process.env.MF_SPLIT === "1" && part0 === hisPart && mine?.size && process.env.MF_MINE !== "off") st = partFromMeta(found, mine, seed.own, part0, st); }
    if (follow) console.log(`[multi-frame] his part is lines: Meta's own follow of it on ${follow.kept} of ${found.size - (found.has(seed.own) ? 1 : 0)} pictures${follow.outside ? ` (${follow.outside} where Meta's thing had lost it)` : ""}${follow.between.size ? `, ${follow.between.size} placed from the pictures before and after` : ""}${follow.left ? `, ${follow.left} not sure` : ""}`);
    if (thickL && story) { lineMode = true; byStory = true; }   // (the story's lines are his lines already: nothing to cut at the thing's joints)
    else if (thickL) { lineMode = true; let lw: ReadonlyMap<number, HalfMask> = follow ? follow.wholes : found, lt = thing, onItsInk = false;
      // (Dec 9 night, his red leg at the hip - on some pictures a red patch ran on into the hip, on others the top of the leg stayed
      // black; his grey leg lying along the red leg: its top stayed grey.) THE LINES ARE READ ON THE THING'S OWN INK. Meta's answer is a
      // blob: it fills the narrow gap between two legs (they "ran together" 40 pixels below where they really do, differently on every
      // picture) and takes in what lies along his line in another colour - places with no lines to read, where only the follower's
      // wobbling edge decided. The picture shows the lines: of Meta's thing, only what is drawn in his part's ink (at least half as
      // strong as it, seen on the paper; nothing plainly of another colour) is read for his part. Only when his part is one plain ink
      // on his own picture and that keeps most of it; else all goes as before. MF_INK_NET=off = as before.
      { const p0 = st.get(seed.own), ownH = await read(seed.own), ink0 = p0 && process.env.MF_INK_NET !== "off" ? plainInk(ownH, p0) : null;
        if (ink0 && onInk(ownH, p0!, ink0).count >= 0.6 * p0!.count) { const cut = new Map<number, HalfMask>(); const hole = Math.max(2, Math.ceil(thickL / 2)); for (const [k, m] of lw) cut.set(k, onInk(k === seed.own ? ownH : await read(k), m, ink0, 0.5, hole)); lw = cut; lt = onInk(ownH, thing, ink0, 0.5, hole); onItsInk = true; } }
      const r = lineParts(lw, st, seed.own, lt, thickL, follow?.between, onItsInk); st = r.parts; console.log(`[multi-frame] his part is lines (${thickL} thick${onItsInk ? ", read on the thing's own ink" : ""}): cut at the thing's joints on ${r.changed} pictures${r.dropped ? `, ${r.dropped} not sure` : ""}${r.whole ? `; whole lines (${Math.round(r.whole)} long on his picture): a line made his from end to end on ${r.filled} pictures` : "; not whole lines on his picture"}${r.bridged ? `; a line cut off by what passes in front made his again on ${r.bridged} pictures` : ""}`); }
    // (Dec 9 noon, the real app, his blue stroke along the forearm of the all-black man: Meta took the arm alone for the thing and held
    // his part of it on 153 pictures, the cut at the joints kept 86 - 121 of 208 pictures left black.) WHERE META'S WAY LEAVES MORE THAN
    // A FIFTH OF THE PICTURES OPEN, HIS LINE IS FOLLOWED ON THE PICTURES' OWN LINES TOO (lineStory.ts, free), and when that sees it on
    // clearly more pictures (a tenth of the clip more) it is his part. A line part Meta holds well is never asked about: all as before.
    if (follow && thickL && !story && process.env.MF_LINE_STORY !== "off") { const of = had.filter((k) => k !== seed.own).length, onM = had.filter((k) => k !== seed.own && st.has(k)).length;
      if (onM < 0.8 * of) { const ownH = await read(seed.own), ink0 = plainInk(ownH, part0);
        if (ink0 && onInk(ownH, part0, ink0).count >= 0.6 * part0.count) { const t0 = Date.now(), r = await lineStory(read, count, seed.own, stroke, ink0).catch((e) => { console.error("[multi-frame] line story:", e); return null; });
          const on = r ? had.filter((k) => k !== seed.own && r.parts.has(k)).length : 0, use = !!r && on >= 0.5 * of && on >= onM + 0.1 * of;
          console.log(`[multi-frame] his part is a line of one plain ink and Meta's way leaves ${of - onM} of ${of} pictures open: followed on the pictures' own lines too (ink ${ink0.join(",")}) - ${r ? `seen on ${on} of the ${of}` : "his paint is on no line"} in ${((Date.now() - t0) / 1000).toFixed(1)} s - ${use ? "the lines' own follow is his part" : "Meta's way stands"}`);
          if (r && use) { story = r; st = new Map([...r.parts].filter(([, p]) => p.count >= 4)); lineMode = true; byStory = true; } } } }
    const now = st; noPart = new Set([...had.filter((i) => !now.has(i)), ...(blips ?? [])]); }
  // (Dec 9, 11:05, his arm that holds the hammer on the all-black man: Meta took the arm alone for the thing, and its follow slid from the
  // arm onto the hammer in its hand - the hammer blue on ~150 pictures, the arm black.) THE WHOLE THING IS ITSELF A LINE OF ONE PLAIN INK
  // THAT RUNS ON INTO MORE OF THE SAME INK (a limb of a figure drawn in one ink): Meta cannot hold it apart from what it joins, so it is
  // followed on the pictures' own lines (lineStory.ts), exactly as a line part is. Only when the story sees it on at least half the
  // pictures Meta found the thing on; a line lying alone (none of its ink runs on) goes as before. MF_LINE_STORY=off: as before.
  else if (!byColour && !byLines && process.env.MF_LINE_STORY !== "off") { const tk = lineThick(thing), ownH = tk ? await read(seed.own) : null, ink0 = ownH ? plainInk(ownH, thing) : null;
    if (tk && ownH && ink0 && onInk(ownH, thing, ink0).count >= 0.6 * thing.count && inkRunsOn(ownH, thing, ink0, tk)) { const had = [...st.keys()], t0 = Date.now(), r = await lineStory(read, count, seed.own, stroke, ink0).catch((e) => { console.error("[multi-frame] line story:", e); return null; });
      // (a line limb Meta holds well stays exactly as it was: the lines' own follow is the CHECK on Meta's. Picture by picture where both
      // see it: Meta agrees when it covers half the line and is not far bigger than the line (as much bigger as on his own picture, x1.8 -
      // an arm with the hammer in it is not the arm). Only when Meta disagrees on more than a fifth of them has it slid: then the lines win.)
      const over = (a: HalfMask, b: HalfMask) => { let n = 0; const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h); for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) n += 1; return n; };
      const s0 = r?.parts.get(seed.own), rho = s0 && s0.count ? Math.max(1, thing.count / s0.count) : 1; let both = 0, agree = 0;
      if (r) for (const k of had) { if (k === seed.own) continue; const a = st.get(k), b = r.parts.get(k); if (!a || !b || b.count < 4) continue; both += 1; if (over(a, b) >= 0.5 * b.count && a.count <= 1.8 * rho * b.count) agree += 1; }
      const on = r ? had.filter((k) => k !== seed.own && r.parts.has(k)).length : 0, of = had.filter((k) => k !== seed.own).length, slid = both >= 6 && agree < 0.8 * both, use = !!r && on >= 0.5 * of && slid;
      console.log(`[multi-frame] his thing is a line of one plain ink that runs on into more of the same ink: followed on the pictures' own lines too (ink ${ink0.join(",")}) - ${r ? `seen on ${r.parts.size - 1} of ${count - 1} pictures (${on} of the ${of} Meta found the thing on); Meta's own follow agrees with it on ${agree} of the ${both} both see` : "no answer"} in ${((Date.now() - t0) / 1000).toFixed(1)} s - ${use ? "Meta's follow slid off the line: the lines' own follow is his thing" : "Meta's own follow stands"}`);
      if (r && use) { const now = new Map([...r.parts].filter(([, p]) => p.count >= 4)); st = now; lineMode = true; byStory = true; noPart = new Set([...had.filter((i) => !now.has(i)), ...(blips ?? [])]); } } }
  // (Dec 7, found in Chrome: the punching bag filled green, his hat on the head turned green too; 10:20, his kneeling man: the shoes rubbed
  // out and the shins came out in dashes - the Fable audit: Meta's answer held loose slivers on the legs, 63% of the damage) HIS THING ONLY,
  // between Meta's answer and the edit (Meta's answer itself is not touched):
  //  - on HIS picture his paint is what he did: a loose piece his paint does not touch at all is not his thing (the hat, the other leg, a
  //    chunk of a leg 270 px above the shoes). Only a piece much smaller than what he touched (under a quarter): a thing in several real
  //    pieces (leaves) keeps them. Not for a part by its colours or lines (all of the tree's apples are his part, he painted one).
  //  - on the OTHER pictures: what is far thinner than his thing on his picture (a sliver along a leg, hanging off a shoe or loose) is
  //    not his thing: trimThin with 0.45 of half his thing's thickness (a thin thing - a line, a sword - is never trimmed: r < 2; 0.6 cut
  //    the narrow heel of his shoe on 167-193 - measured).
  // The outline is traced from what is left: he sees exactly what changes. (Cleaning the card's part BEFORE it is placed was measured
  // worse - frame 21 of his bag got a green head - so this runs on the decided masks.)
  // (his part: as this morning, every piece his paint does not touch goes. His whole thing: only a piece that is small AND far - the knee
  // chunk 270 px above the shoes - not his axe's handle lying beside the head he painted: measured, dropping it took the handle off everywhere)
  if (!byColour && !byLines) { const o = st.get(seed.own); if (o) { const t = part0 && part0 === hisPart ? piecesTouched(o, stroke) : piecesTouched(o, stroke, 0.25, 10); if (t.count >= 4) st.set(seed.own, t); }
    // (Dec 7, measured on 20 of his saved edits: his red axe lost its HANDLE - the head is thick, the handle thin - and a robot leg came out
    // grey in chunks) how thin is too thin is learned from his thing on HIS picture: r goes down until his own thing there keeps 97% of
    // itself. The axe handle is on his picture, so it stays everywhere; the slivers along the kneeling man's shins never were on his shoes.
    // (only for his WHOLE thing: his part already had its own thin-line cut this morning - measured, cutting it again left his robot's
    // leg grey in chunks)
    const own = st.get(seed.own) ?? thing; let r = part0 ? 0 : Math.floor(0.45 * halfThick(own)); while (r >= 2 && keptShare(own, r) < 0.97) r -= 1;
    // (and a thin bit goes only where it lies against OTHER ink - a sliver along a shin: the leg runs on outside the outline right beside it.
    // A thin bit with paper round it - his axe's handle on a picture where it came out thinner than on his - is the thing: it stays)
    if (r >= 2) for (const [i, m] of [...st]) { if (i === seed.own) continue; const t = trimThin(m, r); if (t !== m) { const k = onOtherInk(m, t, await read(i)); if (k !== m) st.set(i, k); } } }
  // (Dec 10) HIS WHOLE THING IS A THIN LINE (a forearm): where Meta's answer suddenly more than doubles, something joined it (the hammer
  // in its hand) - not sure there, the picture stays as it was (lineStays.ts). Not for a part, a followed line, a thing by its colours.
  if (!byColour && !byLines && !part0 && !byStory && process.env.MF_LINE_STAYS !== "0") { const own = st.get(seed.own) ?? thing;
    if (lineThick(own)) { const grew = lineGrew(st, seed.own, own.count); for (const i of grew) { st.delete(i); (noPart ??= new Set()).add(i); }
      if (grew.length) { console.log(`[multi-frame] his thing is a thin line: on ${grew.length} pictures Meta's answer suddenly more than doubled (something joined it) - not sure there (${grew[0]}-${grew[grew.length - 1]})`);
        // (real app, Dec 10: picture 114 ALONE kept Meta's answer between those "not sure" pictures - the hammer flashed away for one picture)
        const lone = process.env.MF_LONE === "0" ? [] : loneIslands((i) => i === seed.own || st.has(i), count, seed.own); for (const i of lone) { st.delete(i); (noPart ??= new Set()).add(i); }
        if (lone.length) console.log(`[multi-frame] ${lone.length} pictures were left standing alone between "not sure" pictures (${lone.join(", ")}): not sure there either`); } } }
  if (choice.behind && !seed.gone) for (const [i, m] of [...st]) { if (i === seed.own) continue; const t = throughLines(await read(i), m, wholes?.get(i)); if (t !== m) { if (t.count >= 4) st.set(i, t); else { st.delete(i); (noPart ??= new Set()).add(i); } } }
  const zone = { x0: stroke.x0, y0: stroke.y0, w: stroke.w, h: stroke.h, m: stroke.m };
  // (Dec 9 night, Arthur's cannon: its muzzle hung in the air on the first four pictures; "partially color that thing for only a few
  // frames") HIS WHOLE THING: a piece Meta's answer lost for a few pictures is put back where the picture itself still shows it
  // (steadyMasks.ts). Not for a part of a thing or a followed line - those have their own ways. MF_STEADY_TIME=0: as before.
  if (!part0 && !byColour && !byLines && !byStory && process.env.MF_STEADY_TIME !== "0") { const t0 = Date.now(), r = await steadyMasks(st, seed.own, read).catch((e) => { console.error("[multi-frame] steady:", e); return null; });
    if (r && r.changed.length) { st = r.st; console.log(`[multi-frame] a piece of the thing that Meta's answer lost for a few pictures, and the picture still shows, put back on ${r.changed.length} pictures (${r.changed.slice(0, 12).join(", ")}${r.changed.length > 12 ? ", ..." : ""}; ${r.on} px) in ${((Date.now() - t0) / 1000).toFixed(1)} s`); } }
  // (Dec 9 night, Arthur: "whenever I erase something, there's flashes") a TAKE-OFF of a line followed on the pictures' own lines: where
  // the line ends is read on every picture the same way, by the drawing itself (lineEnd.ts) - his antenna on its mount: no bite out of
  // the mount on one picture and a stump of antenna on the next. MF_LINE_END=0: as before.
  if (byStory && seed.gone && process.env.MF_LINE_END !== "0") { const o = st.get(seed.own), ownH = o ? await read(seed.own) : null, ink1 = o && ownH ? plainInk(ownH, o) : null;
    if (ink1) { const t0 = Date.now(), r = await steadyLine(st, seed.own, read, ink1).catch((e) => { console.error("[multi-frame] line ends:", e); return null; });
      if (r) { st = r.st; console.log(`[multi-frame] his line's ends read on the pictures (${r.thick} thick${r.met ? ", it stands on something wider" : ""}): a bite into what it meets taken out on ${r.cut} pictures, run on up to it on ${r.filled}, carried on beyond what crosses it on ${r.carried}, something black in front of it left alone on ${r.front} - in ${((Date.now() - t0) / 1000).toFixed(1)} s`); } } }
  // (Dec 12, his walking figure: one foot rubbed out, and where the feet stand together the other foot went too) sameSpot.ts. MF_SAME_SPOT=0: as before.
  if (seed.gone && !part0 && others.size && process.env.MF_SAME_SPOT !== "0") { const on = sameSpot(raw, others, seed.own, count); for (const i of on) st.delete(i);
    if (on.length) console.log(`[multi-frame] his thing and its look-alike stand on one spot on ${on.length} pictures (${on[0]}-${on[on.length - 1]}): what is seen there is the look-alike, it stays`); }
  base.masks.clear(); base.gone?.clear(); base.lost.clear(); base.unsure?.clear();
  for (const [i, m] of st) { const v = seed.gone ? { ...m, all: true, zone } : m; base.masks.set(i, v); base.gone?.set(i, v); }
  // (Meta answered and said "not there" = not there. Grey where Meta never answered - the run was stopped before that picture - and where
  // Meta found the thing but his part of it could not be placed)
  for (let i = 0; i < count; i += 1) if (!st.has(i)) (stopped.has(i) || noPart?.has(i) ? base.unsure : base.lost)?.add(i);
  const m0 = st.get(seed.own) ?? thing, own = await read(seed.own); base.mid = midOf(own, m0); base.mk = makeupOf(own, segment(own), m0);
  // (Dec 8 night) his part is lines of one plain ink: the ink rides with every mask (putThing: what is plainly another colour in the line's place stays)
  // (Dec 9 night, Arthur: "it would partially color that thing for only a few frames" - the black foot of his stick figure, on the tank)
  // A PART OF A BLACK FIGURE THAT IS NOT A LINE (a foot, a hand; Meta follows it): it is dark ink, decided ONCE on his picture, like a
  // line's ink. Read again on every picture, the olive hull at its rim counted as the part's "fill" and the black foot as its "outline":
  // a blue rim round a black foot. Only for a recolour, only when the ink is dark. MF_PART_INK=0: as before.
  const lineInk = lineMode && process.env.MF_INK !== "off" ? plainInk(own, m0) : null, partInk = !lineInk && part0 && !seed.gone && process.env.MF_PART_INK !== "0" && process.env.MF_INK !== "off" ? plainInk(own, tightMask(m0)) : null;
  const ink = lineInk ?? (partInk && partInk[0] + partInk[1] + partInk[2] < 210 && Math.max(...partInk) - Math.min(...partInk) < 60 ? partInk : null);
  // (his own stroke also lay on a few pixels beside the foot: on his picture too, the part is its ink only)
  if (ink && !lineInk) { const mo = base.masks.get(seed.own); if (mo) { const m = mo.m.slice(); let c = 0; for (let v = 0; v < mo.h; v += 1) for (let u = 0; u < mo.w; u += 1) { if (!m[v * mo.w + u]) continue; const x = mo.x0 + u, y = mo.y0 + v, q = 3 * (y * own.w + x); if (x < 0 || y < 0 || x >= own.w || y >= own.h || Math.abs(own.rgb[q] - ink[0]) + Math.abs(own.rgb[q + 1] - ink[1]) + Math.abs(own.rgb[q + 2] - ink[2]) >= 130) m[v * mo.w + u] = 0; else c += 1; } if (c >= 0.6 * mo.count && c < mo.count) base.masks.set(seed.own, { ...mo, m, count: c }); } }
  { const ownCount = m0.count, isPart = !!(part0 || byColour || byLines), more = { ownCount, isPart, ...(ink ? { ink } : {}) }; for (const [i, v] of [...base.masks]) base.masks.set(i, { ...(part0 ? tightMask(v) : v), ...more }); base.gone?.forEach((v, i) => base.gone!.set(i, { ...v, ...more })); }
  // (Dec 6 night) a recolour is made the same way on every picture: the way is read ONCE, on his picture, from the very mask it gets there
  if (ownPic && !seed.gone && process.env.MF_RECIPE === "1") { const pic = await ownPic.catch(() => null), mo = base.masks.get(seed.own);
    if (pic && mo) { const probe: { recipe?: Recipe } = {}; putThing({ width: pic.width, height: pic.height, data: new Uint8Array(pic.data) }, mo, [255, 0, 0], false, null, mo.only, probe);
      if (probe.recipe) { const recipe = probe.recipe; for (const [i, v] of [...base.masks]) base.masks.set(i, { ...v, recipe } as HalfMask); } } }
}

/** (Dec 7) of the thin bits trimThin took off m (m -> t), only those that lie against other ink on the picture stay off: a bit goes when at
 *  least 45% of the half pixels just outside it (not m) are dark ink, or other ink meets it in two or more places. The rest is given back. */
export function onOtherInk(m: HalfMask, t: HalfMask, half: Half): HalfMask {
  const W = m.w, H = m.h, cut = new Uint8Array(W * H); for (let k = 0; k < cut.length; k += 1) if (m.m[k]) { const X = m.x0 + (k % W) - t.x0, Y = m.y0 + ((k / W) | 0) - t.y0; if (!(X >= 0 && Y >= 0 && X < t.w && Y < t.h && t.m[Y * t.w + X])) cut[k] = 1; }
  const ink = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= half.w || Y >= half.h) return false; const j = 3 * (Y * half.w + X); return half.rgb[j] + half.rgb[j + 1] + half.rgb[j + 2] < 384; };
  const out = new Uint8Array(W * H); let c = 0, seen = new Uint8Array(W * H);
  for (let k = 0; k < cut.length; k += 1) if (m.m[k] && !cut[k]) { out[k] = 1; c += 1; }
  for (let s0 = 0; s0 < cut.length; s0 += 1) { if (!cut[s0] || seen[s0]) continue; const comp = [s0]; seen[s0] = 1; let rim = 0, onInk = 0; const looked = new Set<number>(), inkAt: number[] = [], keptAt: number[] = [];
    for (let q = 0; q < comp.length; q += 1) { const x = comp[q] % W, y = (comp[q] / W) | 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy, inBox = X >= 0 && Y >= 0 && X < W && Y < H, j = Y * W + X;
        if (inBox && cut[j]) { if (!seen[j]) { seen[j] = 1; comp.push(j); } continue; }
        if (inBox && m.m[j]) { keptAt.push((Y + 1) * (W + 2) + X + 1); continue; } const key = (Y + 1) * (W + 2) + X + 1; if (looked.has(key)) continue; looked.add(key); rim += 1; if (ink(m.x0 + X, m.y0 + Y)) { onInk += 1; inkAt.push(key); } } }
    // (how many separate places other ink meets it: two or more = a line runs THROUGH it - a chunk lying across his thigh; one = it only
    // touches something at one end - his axe's handle meeting the head that Meta left out on that picture)
    const groups = (at: number[]): number => { const set = new Set(at), done = new Set<number>(); let n = 0;
      for (const k0 of at) { if (done.has(k0)) continue; n += 1; const st2 = [k0]; done.add(k0);
        while (st2.length) { const k = st2.pop()!; for (const o of [-1, 1, -(W + 2), W + 2, -(W + 3), -(W + 1), W + 1, W + 3]) { const j = k + o; if (set.has(j) && !done.has(j)) { done.add(j); st2.push(j); } } } }
      return n; };
    // (a bridge - the kept thing on both sides of it, his axe's handle between the head and its end - is the thing and always stays)
    // (a bit still joined to the kept thing goes only when other ink lies along most of it - a sliver down a shin; a loose bit goes when a
    // line runs through it - a chunk across his thigh. His axe's handle, joined to the axe, meeting the head and crossing a leg, stays)
    const places = groups(inkAt), joined = groups(keptAt), bridge = joined >= 2; inkAt.length = 0; keptAt.length = 0;
    if (rim === 0 || bridge || (onInk < 0.45 * rim && (places < 2 || joined > 0))) for (const q of comp) { out[q] = 1; c += 1; } }
  return c === m.count ? m : { ...m, m: out, count: c };
}
/** (Dec 7) the share of m that trimThin(m, r) would keep, with no floor (trimThin itself gives up when it would cut over 40%) */
export function keptShare(m: HalfMask, r: number): number {
  if (m.count < 30 || r < 2) return 1; const w = m.w + 2, h = m.h + 2, d = new Uint16Array(w * h);
  for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) if (m.m[(y - 1) * m.w + x - 1]) d[y * w + x] = Math.min(d[y * w + x - 1], d[(y - 1) * w + x], d[(y - 1) * w + x - 1], d[(y - 1) * w + x + 1]) + 1;
  for (let y = m.h; y >= 1; y -= 1) for (let x = m.w; x >= 1; x -= 1) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x], d[y * w + x + 1] + 1, d[(y + 1) * w + x] + 1, d[(y + 1) * w + x + 1] + 1, d[(y + 1) * w + x - 1] + 1);
  const keep = new Uint8Array(w * h), dist = new Uint16Array(w * h), q: number[] = []; for (let i = 0; i < w * h; i += 1) if (d[i] > r) { keep[i] = 1; q.push(i); }
  if (!q.length) return 0; let c = q.length;
  for (let k = 0; k < q.length; k += 1) { const i = q[k]; if (dist[i] > r) continue; const x = i % w, y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const j = (y + dy) * w + x + dx; if (!d[j] || keep[j]) continue; keep[j] = 1; dist[j] = dist[i] + 1; q.push(j); c += 1; } }
  return c / m.count;
}
/** (Dec 7) the pieces of `part` (8-joined) that `by` touches (one bit of it, or a bit beside one); none touched = `part` as it is. With
 *  `under` < 1 an untouched piece stays when it is at least that share of the touched ones (a thing in several real pieces) */
export function piecesTouched(part: HalfMask, by: HalfMask, under = 1, near = 0): HalfMask {
  const { list, lab } = piecesOf(part), keep = new Set<number>();
  for (let y = 0; y < part.h; y += 1) for (let x = 0; x < part.w; x += 1) { const id = lab[y * part.w + x]; if (!id || keep.has(id)) continue;
    near: for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = part.x0 + x + dx - by.x0, Y = part.y0 + y + dy - by.y0; if (X >= 0 && Y >= 0 && X < by.w && Y < by.h && by.m[Y * by.w + X]) { keep.add(id); break near; } } }
  if (!keep.size) return part;
  // (under: an untouched piece is dropped only when it is smaller than this share of what his paint touched)
  if (under < 1) { const size = new Map(list.map(([n, id]) => [id, n])); let touched = 0; for (const id of keep) touched += size.get(id) ?? 0; for (const [n, id] of list) if (!keep.has(id) && n >= under * touched) keep.add(id); }
  // (near: an untouched piece within this many half pixels of a touched one stays - his axe's handle beside the head he painted)
  if (near > 0) { const W = part.w, H = part.h, t = new Uint8Array(W * H), g = new Uint8Array(W * H), on = new Set(keep);
    for (let y = 0; y < H; y += 1) { let last = -1e9; for (let x = 0; x < W; x += 1) { if (on.has(lab[y * W + x])) last = x; if (x - last <= near) t[y * W + x] = 1; } last = 1e9; for (let x = W - 1; x >= 0; x -= 1) { if (on.has(lab[y * W + x])) last = x; if (last - x <= near) t[y * W + x] = 1; } }
    for (let x = 0; x < W; x += 1) { let last = -1e9; for (let y = 0; y < H; y += 1) { if (t[y * W + x]) last = y; if (y - last <= near) g[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y -= 1) { if (t[y * W + x]) last = y; if (last - y <= near) g[y * W + x] = 1; } }
    // (Dec 7 19:58, his grey robot legs: a loose 94 px bit of Meta's answer lying on the OTHER leg, beside the leg he clicked, stayed as "near" and
    // turned black on his picture. A near piece stays only when it is a real piece - a tenth or more of what his paint touched)
    const size = new Map(list.map(([n, id]) => [id, n])); let touched = 0; for (const id of on) touched += size.get(id) ?? 0;
    for (let k = 0; k < lab.length; k += 1) if (lab[k] && g[k] && (size.get(lab[k]) ?? 0) >= 0.1 * touched) keep.add(lab[k]); }
  const m = new Uint8Array(part.m.length); let count = 0; for (let k = 0; k < m.length; k += 1) if (lab[k] && keep.has(lab[k])) { m[k] = 1; count += 1; }
  return count === part.count ? part : { ...part, m, count };
}
/** the 8-joined pieces of a mask, biggest first: [size, label]; lab = the label of every bit */
function piecesOf(m: HalfMask): { list: [number, number][]; lab: Int32Array } {
  const lab = new Int32Array(m.w * m.h), list: [number, number][] = [], st: number[] = []; let id = 0;
  for (let s0 = 0; s0 < lab.length; s0 += 1) { if (!m.m[s0] || lab[s0]) continue; id += 1; lab[s0] = id; st.push(s0); let n = 0;
    while (st.length) { const q = st.pop()!, x = q % m.w, y = (q / m.w) | 0; n += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) continue; const k = Y * m.w + X; if (m.m[k] && !lab[k]) { lab[k] = id; st.push(k); } } }
    list.push([n, id]); }
  return { list: list.sort((a, b) => b[0] - a[0]), lab };
}
/** the thing is one piece (every other piece under 5% of the biggest) */
/** (Dec 6 night, split) his part on a picture is Meta's own answer ("mine") where Meta found the thing there and its answer for his part lies
 *  inside the thing (0.8 of it or more); elsewhere what the shape cut made (`cut`) stands. Loose specks dropped when his part is one piece
 *  (his own picture too). */
export function partFromMeta(found: ReadonlyMap<number, HalfMask>, mine: ReadonlyMap<number, HalfMask>, own: number, part0: HalfMask, cut: ReadonlyMap<number, HalfMask> = new Map()): Map<number, HalfMask> {
  const one = process.env.MF_SPECKS !== "off" && onePiece(part0), out = new Map(cut); const t0 = found.get(own), f0 = t0 ? Math.min(1, part0.count / t0.count) : 1;   // (the share of the thing that is his part, on his picture)
  for (const [i, w] of found) { if (i === own) continue; const p = mine.get(i); if (!p || p.count < 4) continue; const b = both(p, w); if (b.count < 4 || b.count < 0.8 * p.count) continue; if (p.count < 0.25 * part0.count) continue; const c = cut.get(i); if (c && both(p, c).count < 0.3 * Math.min(p.count, c.count)) continue; if (b.count / w.count > f0 + 0.5 * (1 - f0)) continue; /* (grown into the rest of the thing: his green hammer handle, 150-178 the pair held the whole hammer) */ /* (his green hammer handle, frame 83: the pair had swapped to the HEAD, joined to it - where Meta's answer and the old one do not overlap, the old one stands) */ /* (lost: his trampoline leg, frame 1, the pair held 37 px of his 369 - the cut stands. A part turned away is smaller but not that small: his nunchuck arm 0.33-0.44, right) */ out.set(i, one ? despeck(p) : p); }   // (Meta's own part, not trimmed to the thing: trimming left a black rim on the bag's edge; the outline limit still holds)
  out.set(own, one && process.env.MF_OWNSPECKS !== "off" ? despeck(part0) : part0);   // (his own picture cleaned the same way: on the bag, bits of the ropes and the ring)
  return out;
}
/** (Dec 6 night) the pair beside the thing narrows it where it lies inside it (0.8 of the pair or more) and is smaller; else the thing stands. */
export function narrowByPair(found: ReadonlyMap<number, HalfMask>, pair: ReadonlyMap<number, HalfMask>, own: number): Map<number, HalfMask> {
  const out = new Map(found);
  for (const [i, m] of found) { if (i === own) continue; const p = pair.get(i); if (!p || p.count < 4 || p.count >= m.count) continue; const b = both(p, m); if (b.count >= 0.8 * p.count && b.count >= 4) out.set(i, onePiece(b) ? despeck(b) : b); }
  return out;
}
/** (Dec 7, seen = edited) of the thing on a picture, the half pixels that have his part's colours (putThing.partColours: r g b r g b ...,
 *  seen on white), plus small holes the colours left inside it (a shade, a highlight: under 16 half pixels, closed all round by his part). */
export function colourPart(h: Half, m: HalfMask, only: readonly number[]): HalfMask {
  const keep = new Uint8Array(m.m.length);
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const q = v * m.w + u; if (!m.m[q]) continue; const X = m.x0 + u, Y = m.y0 + v; if (X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue;
    const o = 3 * (Y * h.w + X), r = h.rgb[o], g = h.rgb[o + 1], b = h.rgb[o + 2];
    for (let k = 0; k < only.length; k += 3) if (Math.abs(r - only[k]) + Math.abs(g - only[k + 1]) + Math.abs(b - only[k + 2]) <= 40) { keep[q] = 1; break; } }
  // (his part's own edge where it meets a dark line: a half pixel next to it that is his colour mixed with the dark line is his part too -
  // else a thin ring of the old colour stays round every line in it; measured on the exam's tree: green rims round the apples)
  for (let round = 0; round < 2; round += 1) { const core = keep.slice();
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const q = v * m.w + u; if (!m.m[q] || core[q]) continue; let near = false;
    for (let dv = -1; dv <= 1 && !near; dv += 1) for (let du = -1; du <= 1 && !near; du += 1) { const U = u + du, V = v + dv; if (U >= 0 && V >= 0 && U < m.w && V < m.h && core[V * m.w + U]) near = true; }
    const X = m.x0 + u, Y = m.y0 + v; if (!near || X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue; const o = 3 * (Y * h.w + X), r = h.rgb[o], g = h.rgb[o + 1], b = h.rgb[o + 2];
    for (let k = 0; k < only.length; k += 3) { const cr = only[k], cg = only[k + 1], cb = only[k + 2], t = (r * cr + g * cg + b * cb) / Math.max(1, cr * cr + cg * cg + cb * cb);
      if (t >= 0.3 && t <= 1.4 && Math.abs(r - t * cr) + Math.abs(g - t * cg) + Math.abs(b - t * cb) <= 44) { keep[q] = 1; break; } } } }
  // (specks of his colour that Meta's outline left out, closed all round by the thing - under 64 half pixels: they are his part too, and the
  // outline shows them. Measured on the exam's tree: green specks by the apples' stems.)
  const his = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= h.w || Y >= h.h) return false; const o = 3 * (Y * h.w + X); for (let k = 0; k < only.length; k += 3) if (Math.abs(h.rgb[o] - only[k]) + Math.abs(h.rgb[o + 1] - only[k + 1]) + Math.abs(h.rgb[o + 2] - only[k + 2]) <= 40) return true; return false; };
  const done = new Uint8Array(m.m.length), st: number[] = [];
  for (let q0 = 0; q0 < m.m.length; q0 += 1) { if (m.m[q0] || done[q0] || !his(m.x0 + (q0 % m.w), m.y0 + ((q0 / m.w) | 0))) continue; const piece = [q0]; done[q0] = 1; st.push(q0); let open = false;
    while (st.length) { const q = st.pop()!, x = q % m.w, y = (q / m.w) | 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) { open = true; continue; } const k = Y * m.w + X; if (m.m[k] || done[k]) continue;
        if (!his(m.x0 + X, m.y0 + Y)) { open = true; continue; } done[k] = 1; if (piece.length < 64) piece.push(k); else open = true; st.push(k); } }
    if (!open) for (const q of piece) keep[q] = 1; }
  return closeHoles(m, keep);
}
/** (Dec 9 night) of a mask, the pixels that are drawn in this ink on the picture: at least `least` as strong as the ink (seen on the
 *  paper: 1 = the ink itself, 0 = paper) and not plainly of another colour. Meta's answer is a blob - it fills the narrow gap between two
 *  legs and takes in what lies beside a line in other colours; the picture shows the lines. */
export function onInk(h: Half, m: HalfMask, ink: readonly number[], least = 0.5, /** close the holes that lie no deeper than this in the ink (0 = none) */ fill = 0): HalfMask {
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = Math.max(1, vx * vx + vy * vy + vz * vz), out = new Uint8Array(m.w * m.h); let count = 0;
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { if (!m.m[v * m.w + u]) continue; const x = m.x0 + u, y = m.y0 + v; if (x < 0 || y < 0 || x >= h.w || y >= h.h) continue;
    const q = 3 * (y * h.w + x), a = h.rgb[q] - 255, b = h.rgb[q + 1] - 255, c = h.rgb[q + 2] - 255, t = (a * vx + b * vy + c * vz) / n2, rx = a - t * vx, ry = b - t * vy, rz = c - t * vz;
    if (t >= least && rx * rx + ry * ry + rz * rz <= 36 * 36) { out[v * m.w + u] = 1; count += 1; } }
  // (Dec 9 night, his blue figure's leg, pictures 72-76: a small light notch drawn where the legs part, a glint along a line - holes in the
  // ink, and the lines were read ROUND them: a jagged black bite into the hip.) A HOLE CLOSED IN BY THE INK ALL ROUND, narrower than a
  // line and inside Meta's thing, is part of the drawing of that line: it stays filled, as Meta gave it. The gap between two legs is open
  // to the paper at one end: that is cut out, it is what parts them.
  if (fill > 0 && count) { const w = m.w + 2, hh = m.h + 2, g = new Uint8Array(w * hh), seen = new Uint8Array(w * hh), q: number[] = [0]; seen[0] = 1;
    for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (out[v * m.w + u]) g[(v + 1) * w + u + 1] = 1;
    const D4 = [1, -1, w, -w];
    for (let c = 0; c < q.length; c += 1) { const i = q[c], x = i % w; for (const d of D4) { const j = i + d; if (j < 0 || j >= w * hh || (d === 1 && x === w - 1) || (d === -1 && x === 0) || g[j] || seen[j]) continue; seen[j] = 1; q.push(j); } }
    for (let i0 = 0; i0 < w * hh; i0 += 1) { if (g[i0] || seen[i0]) continue; const comp = [i0]; seen[i0] = 1; let ok = true;
      for (let c = 0; c < comp.length; c += 1) { const i = comp[c], x = i % w, y = (i / w) | 0; if (!m.m[(y - 1) * m.w + x - 1]) ok = false; for (const d of D4) { const j = i + d; if (g[j] || seen[j]) continue; seen[j] = 1; comp.push(j); } }
      if (!ok) continue;
      // (how deep the hole is: peeled from its rim inwards, one ring of pixels at a time)
      const left = new Set(comp); let deep = 0; while (left.size && deep < fill) { const rim: number[] = []; for (const i of left) { let edge = false; for (const d of [1, -1, w, -w, w + 1, w - 1, -w + 1, -w - 1]) if (!left.has(i + d)) { edge = true; break; } if (edge) rim.push(i); } for (const i of rim) left.delete(i); deep += 1; }
      if (left.size) continue;
      for (const i of comp) { const x = i % w, y = (i / w) | 0; out[(y - 1) * m.w + x - 1] = 1; count += 1; } } }
  return { ...m, m: out, count };
}
/** (Dec 9) does the ink of this line thing run on into more of the same ink on the picture - a limb of a figure drawn in one ink? Counted:
 *  the ink reached from the thing through the ink, further from it than its own soft edge; three thicknesses of line or more = yes. */
export function inkRunsOn(h: Half, m: HalfMask, ink: readonly number[], thick: number): boolean {
  const pad = 3 * thick + 10, x0 = Math.max(0, m.x0 - pad), y0 = Math.max(0, m.y0 - pad), x1 = Math.min(h.w, m.x0 + m.w + pad), y1 = Math.min(h.h, m.y0 + m.h + pad), w = x1 - x0, hh = y1 - y0; if (w <= 0 || hh <= 0) return false;
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = Math.max(1, vx * vx + vy * vy + vz * vz), isInk = new Uint8Array(w * hh), dist = new Int16Array(w * hh).fill(-1), q: number[] = [];
  for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) { const p = 3 * ((y0 + y) * h.w + x0 + x), a = h.rgb[p] - 255, b = h.rgb[p + 1] - 255, c = h.rgb[p + 2] - 255, t = (a * vx + b * vy + c * vz) / n2, rx = a - t * vx, ry = b - t * vy, rz = c - t * vz; if (t >= 0.5 && rx * rx + ry * ry + rz * rz <= 36 * 36) isInk[y * w + x] = 1; }
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { if (!m.m[v * m.w + u]) continue; const x = m.x0 + u - x0, y = m.y0 + v - y0; if (x < 0 || y < 0 || x >= w || y >= hh) continue; dist[y * w + x] = 0; q.push(y * w + x); }
  const near = Math.ceil(thick / 2) + 2; let far = 0;
  for (let c = 0; c < q.length; c += 1) { const i = q[c], x = i % w, y = (i / w) | 0, d = dist[i] + 1;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if ((!dx && !dy) || X < 0 || Y < 0 || X >= w || Y >= hh) continue; const j = Y * w + X; if (dist[j] >= 0 || (d > near && !isInk[j])) continue; dist[j] = d; q.push(j); if (d > near) far += 1; } }
  return far >= 3 * thick * thick + 6;
}
/** (Dec 8 night) the one plain ink his line part is drawn in on his picture (r g b as seen on the paper), or null when it is not one
 *  plain ink: the middle colour of its pixels, when 85% of them lie on the run of colours from that ink to white (its soft edge) */
export function plainInk(h: Half, m: HalfMask): readonly [number, number, number] | null {
  const R: number[] = [], G: number[] = [], B: number[] = [];
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { if (!m.m[v * m.w + u]) continue; const x = m.x0 + u, y = m.y0 + v; if (x < 0 || y < 0 || x >= h.w || y >= h.h) continue; const q = 3 * (y * h.w + x); R.push(h.rgb[q]); G.push(h.rgb[q + 1]); B.push(h.rgb[q + 2]); }
  if (R.length < 12) return null; const mid = (a: number[]) => a.slice().sort((p, q) => p - q)[a.length >> 1], ink: [number, number, number] = [mid(R), mid(G), mid(B)];
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = vx * vx + vy * vy + vz * vz; if (n2 < 120 * 120) return null;
  let on = 0; for (let k = 0; k < R.length; k += 1) { const x = R[k] - 255, y = G[k] - 255, z = B[k] - 255, t = (x * vx + y * vy + z * vz) / n2, rx = x - t * vx, ry = y - t * vy, rz = z - t * vz; if (rx * rx + ry * ry + rz * rz <= 36 * 36) on += 1; }
  return on >= 0.85 * R.length ? ink : null;
}

/** (Dec 7, seen = edited) of the thing on a picture, its dark LINE ink: darker than a quarter of the way from the thing's own lightness to
 *  its lines' (the two read once on his picture), and not strongly coloured. */
export function linePart(h: Half, m0: HalfMask, lines: { dark: number; light: number }): HalfMask {
  // (the thing's own border line often lies just outside Meta's outline: up to 2 half pixels round it are looked at too, so his lines are
  // whole and the outline shows them. Measured on his tank: the box's outer black line stayed.)
  const G = 2, m: HalfMask = { x0: m0.x0 - G, y0: m0.y0 - G, w: m0.w + 2 * G, h: m0.h + 2 * G, m: new Uint8Array((m0.w + 2 * G) * (m0.h + 2 * G)), count: 0 };
  for (let v = 0; v < m0.h; v += 1) for (let u = 0; u < m0.w; u += 1) if (m0.m[v * m0.w + u]) for (let dv = -G; dv <= G; dv += 1) for (let du = -G; du <= G; du += 1) m.m[(v + G + dv) * m.w + u + G + du] = 1;
  const keep = new Uint8Array(m.m.length), span = Math.max(30, lines.light - lines.dark), cut = lines.light - 0.25 * span;
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const q = v * m.w + u; if (!m.m[q]) continue; const X = m.x0 + u, Y = m.y0 + v; if (X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue;
    const inside = u >= G && v >= G && u < m0.w + G && v < m0.h + G && m0.m[(v - G) * m0.w + u - G] === 1;
    const o = 3 * (Y * h.w + X), r = h.rgb[o], g = h.rgb[o + 1], b = h.rgb[o + 2];
    if (r + g + b < (inside ? cut : lines.dark + 0.5 * span) && Math.max(r, g, b) - Math.min(r, g, b) <= 70) keep[q] = 1; }
  // (a thin line's soft edge: at half size it is mixed with the face. A half pixel next to the line that is darker than the face at all is
  // the line too - else the line keeps a thin dark edge.)
  const edge = lines.light - 0.15 * span;
  for (let round = 0; round < 1; round += 1) { const core = keep.slice();
    for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { const q = v * m.w + u; if (!m.m[q] || core[q]) continue; let near = false;
      for (let dv = -1; dv <= 1 && !near; dv += 1) for (let du = -1; du <= 1 && !near; du += 1) { const U = u + du, V = v + dv; if (U >= 0 && V >= 0 && U < m.w && V < m.h && core[V * m.w + U]) near = true; }
      const X = m.x0 + u, Y = m.y0 + v; if (!near || X < 0 || Y < 0 || X >= h.w || Y >= h.h) continue; const o = 3 * (Y * h.w + X), r = h.rgb[o], g = h.rgb[o + 1], b = h.rgb[o + 2];
      if (r + g + b < edge && Math.max(r, g, b) - Math.min(r, g, b) <= 70) keep[q] = 1; } }
  // (inside this outline each pixel gets his colour by how dark it is - the line fully, its soft edge part way, the face it touches not:
  // putThing reads `lineInk`)
  return { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: keep, count: keep.reduce((a, x) => a + x, 0), lineInk: lines };
}
/** keep + the holes in it that lie inside m, are closed all round by keep and are under 16 half pixels */
function closeHoles(m: HalfMask, keep: Uint8Array): HalfMask {
  const seen = new Uint8Array(keep.length), st: number[] = [];
  for (let q0 = 0; q0 < keep.length; q0 += 1) { if (seen[q0] || !m.m[q0] || keep[q0]) continue; const piece = [q0]; seen[q0] = 1; st.push(q0); let open = false;
    while (st.length) { const q = st.pop()!, x = q % m.w, y = (q / m.w) | 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= m.w || Y >= m.h) { open = true; continue; } const k = Y * m.w + X; if (!m.m[k]) { open = true; continue; } if (keep[k] || seen[k]) continue; seen[k] = 1; piece.push(k); st.push(k); } }
    if (!open && piece.length < 16) for (const q of piece) keep[q] = 1; }
  return { x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: keep, count: keep.reduce((a, x) => a + x, 0) };
}
export const onePiece = (m: HalfMask): boolean => { const { list } = piecesOf(m); return list.length <= 1 || list[1][0] < 0.05 * list[0][0]; };
/** the mask without its loose specks (pieces under 5% of the biggest); the same object when there are none */
export function despeck(m: HalfMask): HalfMask {
  const { list, lab } = piecesOf(m); if (list.length <= 1) return m; const keep = new Set(list.filter(([n]) => n >= 0.05 * list[0][0]).map(([, id]) => id)); if (keep.size === list.length) return m;
  const out = new Uint8Array(m.m.length); let count = 0; for (let q = 0; q < out.length; q += 1) if (m.m[q] && keep.has(lab[q])) { out[q] = 1; count += 1; }
  return { ...m, m: out, count };
}
/** (Dec 8) the surface of this track's thing, asked from the card once and kept (samSurface) */
const surfOf = (base: Tracked, o: One, count: number, own: number) => (ms: ReadonlyMap<number, HalfMask>) => (base.ai ? samSurface(o.run.clip, count, own, ms, base.ai.hw, base.ai.hh) : Promise.resolve(null));
type One = { /** (Dec 12) he painted right along one line of a bigger thing (paintDecides.ts) */ along?: boolean; /** his picture's own pixels */ ownPic?: Promise<Pic | null>; run: SamRun; stroke: HalfMask; intent: Intent | null; choice: Choice; level?: number; more: NonNullable<NonNullable<Parameters<typeof samRun>[6]>["more"]>; read: (i: number) => Promise<Half>; grain: number; /** he drew a loop on HIS OWN picture: the thing there is what Meta found in it, not the first pick */ own?: HalfMask;
  /** (Dec 8 night) Meta's own follow of his part from the FIRST run. The card follows the pair only without his facts, so the run made after a box or a loop has none - and his part of a line thing would go back to the spots and the shape cut (his red leg: arms and body red). His part is the same part after a fact: the first run's follow of it serves. */ mine0?: ReadonlyMap<number, HalfMask> };
/** Meta's own follow of his part, for this track as it stands: the run's, or (after his facts) the first run's */
const mineOf = (o: One): ReadonlyMap<number, HalfMask> => (o.run.mineMasks.size || !o.mine0 ? o.run.mineMasks : o.mine0);
// (Dec 6, Arthur 13:13: "every time I teach it, it never listens") THE RUN LIVES ON THE TRACK ITSELF. It was kept in a plain map of this file:
// Next loads the code again when it compiles another page, the track stayed (trackServer keeps it on the server) but its Meta run was
// forgotten, and every loop, box, paint and rub on it then went to an old one-picture rule without a word. Where the track is, its run is.
const oneOf = (t: Tracked): One | undefined => (t as Tracked & { one?: One }).one;
/** the thing on his picture: Meta's pick - or, when he drew a loop on his own picture, what Meta found in the loop */
const thingNow = (o: One): HalfMask | null => o.own ?? o.run.thing;
/** Meta's answers of a run, as they stand: a picture Meta now says "not there" on has no mask (after a fix the card tells such a picture again
 *  without a mask, and the run still holds the one it had before) */
const there = (run: SamRun, facts = 1): ReadonlyMap<number, HalfMask> => (facts ? new Map([...run.masks].filter(([k]) => (run.scores.get(k) ?? 1) > 0)) : run.masks);   // (a run with no fact of his is read exactly as before)
/** Meta could not hold the thing steady: on 10% or more of the pictures it answered, the thing is over 2x or under 0.3x its size on his picture */
const unsteady = (run: SamRun, own: number): boolean => { const t = run.thing?.count ?? 0; if (!t) return false; let n = 0, bad = 0;
  for (const [k, m] of run.masks) { if (k === own || !((run.scores.get(k) ?? 1) > 0)) continue; n += 1; if (m.count > 2 * t || m.count < 0.3 * t) bad += 1; } return n > 0 && bad >= 0.1 * n; };
/** how much of the ink he painted over on his picture his pick leaves out (0 when he painted over almost no ink) */
export const leftOut = (thing: HalfMask | null | undefined, own: Half, stroke: HalfMask): number => { if (!thing) return 0; let ink = 0, out = 0;
  for (let v = 0; v < stroke.h; v += 1) for (let u = 0; u < stroke.w; u += 1) { if (!stroke.m[v * stroke.w + u]) continue; const X = stroke.x0 + u, Y = stroke.y0 + v; if (X < 0 || Y < 0 || X >= own.w || Y >= own.h) continue;
    const q = 3 * (Y * own.w + X); if (own.rgb[q] + own.rgb[q + 1] + own.rgb[q + 2] >= 720) continue; ink += 1; const x = X - thing.x0, y = Y - thing.y0; if (!(x >= 0 && y >= 0 && x < thing.w && y < thing.h && thing.m[y * thing.w + x])) out += 1; }
  return ink >= 20 ? out / ink : 0; };
const unanswered = (run: SamRun, count: number): Set<number> => { const s = new Set<number>(); for (let i = 0; i < count; i += 1) if (!run.scores.has(i)) s.add(i); return s; };

/** THE ANSWER of one run. Handed back as soon as his own picture is in; the pictures near his come as Meta finds them (wait / live).
 *  undefined = the card did not answer; null = stopped by a newer stroke on this clip. */
export async function thingTracked(run: SamRun, o: { count: number; seed: TrackSeed & Choice & { level?: number }; own: Half; stroke: HalfMask; read: (i: number) => Promise<Half>; readSeen: (i: number) => Promise<Pic>; /** the picture file's own pixels (see-through kept): what the put works on, so his part's colours are read from them */ readRaw?: (i: number) => Promise<Pic>; hw: number; hh: number; forget: () => void; /** (Dec 7) the same ask with Meta's own climb (no sure bar): followed instead when Meta could not hold his pick steady */ again?: () => SamRun }): Promise<Tracked | null | undefined> {
  const { count, seed, own, stroke } = o;
  await run.wait(seed.own, seed.own);
  if (!run.found() || !run.thing) return run.stopped ? null : undefined;
  const thing = run.thing, grain = run.grid ? Math.ceil(Math.max(o.hw, o.hh) / run.grid) : 0, ownPic = (o.readRaw ?? o.readSeen)(seed.own).catch(() => null), intent = run.partof ? null : await ownPic.then((pic) => (pic ? intentOf(pic, seed, thing) : null)).catch((e) => { console.error("[multi-frame] one path, his part:", e); return null; }), along = !seed.gone && seed.level === undefined && !run.partof && process.env.MF_PAINT_DECIDES !== "0" && alongLine(thing, o.stroke, own), choice: Choice = { part: seed.part ?? (!pouredInto(thing, o.stroke) && (along || rubsPart(thing, o.stroke, seed.gone) || Boolean(run.partof) || (Boolean(intent) && !seed.gone && !rubsAll(thing, o.stroke, seed.gone)))), behind: seed.behind === true };   // (pre-chosen "only his part": a pick with no line round it - the card followed the whole solid thing - or he coloured in some of the thing\'s colour regions and left others, intentOf; one tap flips it)
  const out: Tracked = { way: "one path", masks: new Map(), lost: new Set(), unsure: new Set(), mid: midOf(own, thing), mk: makeupOf(own, segment(own), thing), ...(seed.gone ? { gone: new Map<number, HalfMask>() } : {}) };
  if (along) console.log("[multi-frame] his paint decides: he painted right along one line of a bigger thing - only that line changes");
  (out as Tracked & { one?: One }).one = { along, ownPic, run, stroke, intent, choice, level: seed.level, more: [], read: o.read, grain, mine0: run.mineMasks };
  let final = false;
  out.done = (async () => {
    const ok = await run.done; const gt0 = Date.now();   // (Dec 11 16:16: the gap after the tracking, timed)
    // (Dec 7 19:40) HIS PICK, OR THE THING IT IS PART OF. His pick is followed as it is (Meta must be 80% sure before a bigger answer is
    // followed in its place - else his hat took the head, his glove the boxer's head, his leg the whole body). But where Meta cannot hold
    // his pick steady - on 10% or more of the pictures it is over 2x or under 0.3x its size on his picture - it has run onto other things
    // (measured, 36 of his edits: his thin arm on a figure that falls or turns upside down grew to the whole body; a patch of the excavator's
    // boom shrank to nothing on 269 pictures). Then the bigger thing is followed, exactly as before this change. All 19 steady edits: 0%.
    // (Dec 7 20:10) And where his pick leaves out a quarter or more of the ink he painted over on his own picture (his text: Meta's 84% answer
    // held the right half of the letters, its 70% answer all of them; 36 edits measured: only this one is over 20%), the bigger thing is
    // followed when it holds at least twice as much of what he painted.
    const shaky = ok && o.again && process.env.MF_STEADY !== "off" ? (unsteady(run, seed.own) ? "steady" : leftOut(thing, own, stroke) >= 0.25 ? "missed" : "") : "";
    if (shaky) {
      // (Dec 12, his bulldozer: this second ask, on the same clip, stopped the first one while the card was still following his body on it -
      // then his body was asked again on its own, 239 card seconds: one edit cost 454 s, 11 cents. The second ask waits for his body.)
      if (process.env.MF_AGAIN_AFTER_BODY !== "0") { const bp = cardBodyOf(run.clip, seed.own); if (bp) await Promise.race([bp, new Promise((go) => setTimeout(go, 150_000))]); }
      const r2 = o.again!();
      // (Dec 8, his bulldozer blade, measured in Chrome: Meta's own climb gave the very same thing - 7905 px, level 1 - and Meta followed it a
      // second time, 33 card seconds for nothing: 1.7 cents an edit. As soon as the second ask's pick is in and it is the same thing, it stops.)
      await r2.wait(seed.own, seed.own);
      const t2th = r2.thing, sameThing = !!t2th && (r2.follows ?? r2.level ?? 0) === (run.follows ?? run.level ?? 0) && t2th.count === thing.count && t2th.x0 === thing.x0 && t2th.y0 === thing.y0;
      if (sameThing || !r2.found()) { r2.cancel(); console.log(`[multi-frame] one path: Meta's own climb gives the same thing (${thing.count} px) - one run, nothing asked twice`); }
      const t2 = sameThing || !r2.found() ? undefined : await thingTracked(r2, { ...o, again: undefined }).catch(() => undefined);
      const better = shaky === "steady" || (r2.thing && leftOut(r2.thing, own, stroke) <= 0.5 * leftOut(thing, own, stroke));
      if (t2 && !better) { r2.cancel(); console.log("[multi-frame] one path: his pick leaves out some of what he painted, and the bigger thing does not hold more of it - his pick stays"); }
      else if (t2) { await t2.done; if (t2.masks.size) { console.log(shaky === "steady" ? `[multi-frame] one path: Meta could not hold his pick (${thing.count} px) steady - the thing it is part of is followed, as before` : `[multi-frame] one path: his pick (${thing.count} px) leaves out ${Math.round(100 * leftOut(thing, own, stroke))}% of the ink he painted over - the thing it is part of (${r2.thing?.count} px) is followed, as before`);
        Object.assign(out, { masks: t2.masks, lost: t2.lost, unsure: t2.unsure, gone: t2.gone, mid: t2.mid, mk: t2.mk, ai: t2.ai, one: (t2 as Tracked & { one?: One }).one }); final = true; return; } }
      if (better && !sameThing) console.log("[multi-frame] one path: Meta could not hold his pick, and the bigger thing gave nothing - his pick stays");
    }
    const gt1 = Date.now(); await shape(out, seed, count, o.read, run.masks, thing, stroke, grain, run.otherMasks, choice, unanswered(run, count), run.part, intent, ownPic, run.mineMasks, run.partof ? undefined : run.mineMasks, (ms) => samSurface(run.clip, count, seed.own, ms, o.hw, o.hh), run.scores);
    await contactFill(out.masks, o.read, seed.own).catch((e) => { console.error("[multi-frame] touching its own colour:", e); return []; });   // (Dec 11 15:12: the glove on the bag)
    console.log(`[multi-frame] after the tracking: steady check ${((gt1 - gt0) / 1000).toFixed(1)} s, shape ${((Date.now() - gt1) / 1000).toFixed(1)} s`);
    out.ai = { ask: thing, mark: stroke, more: [], hw: o.hw, hh: o.hh, small: false, part: 0, all: true, grain, joined: false };
    final = true;
    console.log(`[multi-frame] one path: ${ok ? "" : "stopped early - "}the thing ${thing.count} px for his stroke of ${stroke.count} px (Meta's level ${(run.level ?? 0) + 1} of ${run.levels?.length ?? 1}${run.fallback ? ", no answer of Meta held it: his own stroke" : ""}, ${run.twins ?? 0} twin(s) followed with it as rivals), found on ${out.masks.size} of ${count}, not there on ${out.lost.size}, not sure on ${out.unsure!.size} (Meta did not answer there, or it found the thing and his part of it could not be placed); ${choice.part ? `ONLY HIS PART changes (${run.partof ? "the card: his pick has no line round it" : intent ? `he coloured in ${intent.part.count} px of its colour regions: ${intent.lines && process.env.MF_LINES !== "off" ? "they are its lines: the put changes the thing's line ink on every picture" : intent.only.length ? `the put changes their ${intent.only.length / 3} colours in the whole thing` : "no colour of their own, by shape"}` : "asked"})` : "the WHOLE thing changes"}`);
    if (!ok) o.forget();
  })().catch((e) => { console.error("[multi-frame] one path:", e); final = true; });
  const soFar = (i: number) => (final ? undefined : i === seed.own ? thing : run.masks.get(i));
  out.wait = async (a, b) => { const a2 = Math.max(0, a), b2 = Math.min(count - 1, b); await run.wait(a2, b2); if (final) return;
    if (choice.part || choice.behind || run.ended || (a2 === 0 && b2 === count - 1)) { await out.done; return; }
    for (let i = a2; i <= b2; i += 1) { const m = soFar(i); if (m) out.masks.set(i, m); else if (run.scores.has(i) && !out.masks.has(i)) out.lost.add(i); } };
  out.live = (i: number) => out.masks.get(i) ?? soFar(i) ?? null;
  Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() { const p = (async () => { await out.done; const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8)); return stillBehind(await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await o.readSeen(i), hm: out.masks.get(i) ?? null }))), true); })(); Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
  return out;
}

/** the pick of a track made by this path (for the page: outline, Smaller / Bigger) */
/** (Dec 7) a part can be chosen: Meta followed a bigger thing than his pick, or he coloured only some of the thing */
/** (Dec 11 15:26, found in the real app: Arthur's Fill tool poured black into the hollow head - the card said "his pick has no line round
 *  it", "only his part" was chosen, and nothing on any frame changed, frame 1's own fill included) HIS PAINT POURED INTO THE THING: most of
 *  his stroke lies in the paper the thing walls in (the inside of a ring). That is the whole thing's inside coloured - never "only his part".
 *  MF_POURED=0: as before. */
export function pouredInto(thing: HalfMask | null | undefined, stroke: HalfMask | null | undefined): boolean {
  if (!thing || !stroke || process.env.MF_POURED === "0") return false; const W = thing.w, H = thing.h, out = new Uint8Array(W * H), st: number[] = [];
  const open = (q: number) => { if (!thing.m[q] && !out[q]) { out[q] = 1; st.push(q); } };
  for (let x = 0; x < W; x += 1) { open(x); open((H - 1) * W + x); } for (let y = 0; y < H; y += 1) { open(y * W); open(y * W + W - 1); }
  while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; if (x > 0) open(q - 1); if (x < W - 1) open(q + 1); if (y > 0) open(q - W); if (y < H - 1) open(q + W); }
  let hole = 0, inHole = 0; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (thing.m[q] || out[q]) continue; hole += 1;
    const u = thing.x0 + x - stroke.x0, v = thing.y0 + y - stroke.y0; if (u >= 0 && v >= 0 && u < stroke.w && v < stroke.h && stroke.m[v * stroke.w + u]) inHole += 1; }
  return hole >= 30 && inHole >= 0.5 * stroke.count;
}
export const partPossible = (base: Tracked): boolean => { const o = oneOf(base); return Boolean(o && !o.own && (o.run.partof || o.intent || rubsPart(o.run.thing, o.stroke, base.gone) || paintsPart(o.run.thing, o.stroke, base.gone))); };
export const pickOf = (base: Tracked): Picked | null => { const o = oneOf(base); return o ? pickedOf(o.run) : null; };

/** his choices as the seed carries them (not said: "only his part" when the card followed the solid thing his pick is a part of) */
export const choiceOf = (base: Tracked, seed: TrackSeed & Choice): Choice | null => { const o = oneOf(base); return o ? { part: seed.part ?? (!o.own && !pouredInto(o.run.thing, o.stroke) && (Boolean(o.along) || Boolean(o.run.partof) || (Boolean(o.intent) && !seed.gone && !rubsAll(o.run.thing, o.stroke, seed.gone)) || rubsPart(o.run.thing, o.stroke, seed.gone))), behind: seed.behind === true } : null; };
/** the track as his seed's choices want it: flipped here when they differ from how it was last shaped (no card) */
export async function withChoice(base: Tracked, seed: TrackSeed & Choice, count: number): Promise<void> { const o = oneOf(base), want = choiceOf(base, seed); if (!o || !want) return; await base.done; if (Boolean(o.choice.part) !== Boolean(want.part) || Boolean(o.choice.behind) !== Boolean(want.behind)) await thingChoice(base, seed, count, want); }
/** whole / only what he painted, in front / behind: made again from Meta's masks. The card is not asked. */
export async function thingChoice(base: Tracked, seed: TrackSeed, count: number, choice: Choice): Promise<boolean> {
  const o = oneOf(base), thing = o ? thingNow(o) : null; if (!o || !thing) return false; await base.done; o.choice = choice;
  await shape(base, seed, count, o.read, there(o.run, o.more.length), thing, o.stroke, o.grain, o.run.otherMasks, choice, unanswered(o.run, count), o.own ? null : o.run.part, o.intent, o.ownPic, mineOf(o), o.run.partof || o.own ? undefined : o.run.mineMasks, surfOf(base, o, count, seed.own), o.run.scores); return true;
}

/** HIS FACTS. A box he dragged or a loop he drew on a picture = "the thing IS here, and this is it": the box goes to the card, which takes
 *  Meta's own answer inside it as a fixed picture of the SAME run and follows the clip again from it. Paint = this too, rub = not this.
 *  Never refused: whatever its size, the card answers that picture with what is in his box.
 *  false = the fact did NOT reach Meta (said in the server's log with the reason): the track stands as it was, and the caller says so - nothing
 *  else may answer in Meta's place (Dec 6, Arthur's three loops went to an old one-picture rule this way, and the page said "Got it"). */
export async function thingAgain(file: File, count: number, seed: TrackSeed, base: Tracked, drags: { picture: number; dx: number; dy: number; mark?: TrackMark; box?: [number, number, number, number] }[]): Promise<boolean> {
  const o = oneOf(base), A = base.ai; if (!o || !A || !o.run.thing) { console.error(`[multi-frame] one path: his fact on ${drags.map((d) => d.picture).join(", ")} did NOT reach Meta: ${!o ? "this track has no Meta run" : !A ? "the first run did not end well" : "the first run has no thing"}`); return false; }
  const home = o.run.thing, [hx, hy] = middle(home); let more = o.more;
  for (const at of drags) {
    // (a loop on HIS OWN picture is a fact like any other - "it is THIS, not what you took": it was dropped here, and the page said "Got it".
    // Only a box dragged there says nothing: his own picture is where the box comes from)
    if (at.picture === seed.own && !at.mark && !at.box) continue;
    let fact: (typeof more)[number];
    if (at.mark) { const mk = strokeOf(at.mark, A.hw, A.hh); if (!mk) continue; fact = { picture: at.picture, mask: mk, kind: at.mark.kind }; }
    else {
      // (a loop he drew: its box. A box he dragged: the thing's own box as it is on that picture - or on his - with its middle where he dropped it)
      const near = o.run.masks.get(at.picture) ?? home, [nx, ny] = middle(near), sx = Math.round(hx + at.dx / 2 - nx), sy = Math.round(hy + at.dy / 2 - ny);
      const loop: [number, number, number, number] = at.box ? [Math.floor(at.box[0] / 2), Math.floor(at.box[1] / 2), Math.ceil(at.box[2] / 2), Math.ceil(at.box[3] / 2)] : [near.x0 + sx, near.y0 + sy, near.w, near.h];
      fact = { picture: at.picture, mask: NONE, kind: "box", loop };
    }
    more = [...more.filter((f) => !(f.picture === at.picture && !at.mark && (f.kind ?? "box") === "box")), fact];   // (a new box on a picture replaces his earlier box there; paint and rub add up)
  }
  const run = samRun(file, count, seed.own, o.stroke, A.hw, A.hh, { more, whole: false, ...climbSure(), ...(o.level !== undefined ? { level: o.level } : {}) });
  if (!(await run.done) || !run.thing) { console.error(`[multi-frame] one path: his ${more.length} fact(s) (${more.map((f) => `${f.kind ?? "box"} on ${f.picture}`).join(", ")}) did NOT reach Meta: ${run.stopped ? "the run was stopped by a newer one" : "the card did not answer"}`); return false; }
  // (his loop on his own picture: the thing there is what Meta found in it. The colour regions he painted belong to the first pick - with
  // another thing in its place the whole thing he drew around changes)
  // (Dec 6, a loop is a NEW PICK) his loop on ANOTHER picture can say the same: "the thing is this one". The card then follows the looped
  // thing over the whole clip, and what it shows on his own picture is no longer the first pick. Measured, not guessed: the card's answer
  // on his picture shares under 8 of 10 pixels with the first pick = another thing, and it is the thing from now on.
  const boxed = more.some((f) => (f.kind ?? "box") === "box"), ownLoop = more.some((f) => f.picture === seed.own && (f.kind ?? "box") === "box");
  const mine = boxed ? there(run).get(seed.own) : undefined, shared = mine ? both(mine, run.thing).count : 0, same = mine ? shared / Math.max(1, mine.count + run.thing.count - shared) : 1;
  const own = mine && (ownLoop || same < 0.8) ? mine : undefined;
  if (own && !ownLoop) console.log(`[multi-frame] one path: his loop is a new pick - on his own picture the thing is now ${own.count} px (shares ${Math.round(same * 100)}% with the first pick of ${run.thing.count} px)`);
  if (boxed && !mine) console.error(`[multi-frame] one path: after his loop the thing is not on his own picture ${seed.own}; the first pick stays the example there`);
  o.run = run; o.more = more; A.more = more; o.own = own; if (own) { o.intent = null; if (seed.part === undefined) o.choice = { ...o.choice, part: false }; }
  await shape(base, seed, count, o.read, there(run), own ?? run.thing, o.stroke, o.grain, run.otherMasks, o.choice, unanswered(run, count), own ? null : run.part, o.intent, o.ownPic, mineOf(o), run.partof || own ? undefined : run.mineMasks, surfOf(base, o, count, seed.own), run.scores);
  console.log(`[multi-frame] one path with his ${more.length} fact${more.length === 1 ? "" : "s"} (${more.map((f) => `${f.kind ?? "box"} on ${f.picture}`).join(", ")}): found on ${base.masks.size} of ${count}, not there on ${base.lost.size}`);
  return true;
}

/** (Dec 8, docs/PLAN_MF_GOAL_DEC8.md) HIS DRAWING on picture k rides on the bit of the thing under it: moved, turned and squashed with the
 *  spots there (surface.drawLays, smoothed over neighbouring pictures); when those spots are hidden (turned away, something in front) the
 *  drawing is hidden too. drawn = his drawing's box, full pixels. -> the lay, "hidden", or null (no surface: the caller places it as before). */
const drawCache = new WeakMap<Tracked, { key: string; lays: Promise<Map<number, { lay: Lay; seen: number } | null> | null> }>();
export async function surfaceLay(base: Tracked, count: number, own: number, k: number, drawn: { x: number; y: number; width: number; height: number }): Promise<Lay | "hidden" | null> {
  const o = oneOf(base), A = base.ai, m0 = base.masks.get(own); if (!o || !A || !m0 || process.env.MF_SURFACE === "off") return null;
  const box = { x: drawn.x / 2, y: drawn.y / 2, w: drawn.width / 2, h: drawn.height / 2 }, key = `${o.run.clip}|${own}|${base.masks.size}|${m0.count}|${box.x},${box.y},${box.w},${box.h}`;
  let c = drawCache.get(base);
  if (!c || c.key !== key) { const masks = new Map(base.masks); c = { key, lays: samSurface(o.run.clip, count, own, masks, A.hw, A.hh).then((sf) => (sf ? drawLays(sf, masks, box) : null)).catch(() => null) }; drawCache.set(base, c); }
  const lays = await c.lays; if (!lays) return null; const r = lays.get(k);
  return r === undefined ? null : r === null ? "hidden" : r.lay;
}

/** (Dec 8) the per-pixel map on picture k (surface.fieldSure: only where the tracker is sure) for his drawing's bits on the thing (carry.drawByField) */
export async function surfaceField(base: Tracked, count: number, own: number, k: number): Promise<Field | null> {
  const o = oneOf(base), A = base.ai, m0 = base.masks.get(own), m = base.masks.get(k); if (!o || !A || !m0 || !m || process.env.MF_SURFACE === "off") return null;
  const sf = await samSurface(o.run.clip, count, own, new Map(base.masks), A.hw, A.hh).catch(() => null); return sf ? fieldSure(sf, k, m, m0) : null;
}
