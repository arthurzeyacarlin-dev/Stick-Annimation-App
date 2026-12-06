// (Dec 6, Arthur 08:09: "Meta always tracks the thing that needs to be changed ... You gotta be building in the strong suit of Meta ... no
// friction.")   THE ONE PATH, the app's half (docs/FABLE_AUDIT_MF_FULL_DEC6.md Part 3; the card's half is sam-test/serve2.py).
//   his stroke, AS HE DREW IT -> the card: Meta's own answers to it as levels (the surest one is followed; Smaller / Bigger = another level)
//   -> ONE Meta run of that one whole thing, its twins as rivals -> per picture: found (Meta's own score says there) or not there.
// There is no gate over the clip: one picture never greys another. His drag, loop, paint or rub on a picture is a FACT for the card and is
// never refused. Whole / only-what-he-painted and in-front / behind are made HERE, after Meta, from Meta's own masks (partInThing.ts,
// throughLines.ts): flipping them asks the card nothing and can never change what Meta follows.
// Used by trackServer.ts when MF_PATH=one (the door of serve2.py: SAM_URL=http://127.0.0.1:58797). The old path stays the default until the
// exam (tools/mf-exam) proves this one.
import { finishAll } from "./finishThing.ts";
import { partInThing } from "./partInThing.ts";
import { halfThick, throughLines, trimThin } from "./throughLines.ts";
import { firstThis } from "./keep.ts";
import { makeupOf, midOf, segment, stillBehind, type Half, type HalfMask } from "./pieceTrack.ts";
import { samRun, type SamRun } from "./samTrack.ts";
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
async function shape(base: Tracked, seed: TrackSeed, count: number, read: (i: number) => Promise<Half>, raw: ReadonlyMap<number, HalfMask>, thing: HalfMask, stroke: HalfMask, grain: number, others: Map<number, HalfMask>, choice: Choice, stopped: ReadonlySet<number>, hisPart?: HalfMask | null, intent?: Intent | null, /** his picture's own pixels (the recipe is read on them) */ ownPic?: Promise<Pic | null>, /** (Dec 6 night, split) his part, Meta's own answer on every picture */ mine?: ReadonlyMap<number, HalfMask>, /** (same night) the pair beside a thing that is not a part: it may only narrow */ near?: ReadonlyMap<number, HalfMask>): Promise<void> {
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
  const byColour = choice.part && !hisPart && intent && intent.only.length ? intent.only : null;
  if (byColour) for (const [i, m] of [...st]) st.set(i, { ...m, only: byColour } as HalfMask);
  // (Dec 6 night) his part is the thing's LINES: Meta's whole thing on every picture (his own too), carrying the two lightnesses
  const byLines = choice.part && !hisPart && !byColour && intent?.lines ? intent.lines : null;
  if (byLines) for (const [i, m] of [...st]) st.set(i, { ...m, lineInk: byLines });
  const part0 = choice.part && !byColour && !byLines ? hisPart ?? intent?.part ?? both(thing, stroke) : null;
  // (Dec 6, his backboard: "only on 149 of 171" was false - Meta found the thing on all 171, and the part step dropped 20 and called them
  // "lost") a picture where Meta FOUND the thing and only his part of it could not be placed is "not sure", never "not there"
  let noPart: Set<number> | undefined = blips;
  // (Dec 6 night, his punching bag with the glove touching it: the shape cut turned only the TOP HALF of the bag red on 44 and 46) when the
  // card followed his part and the rest of the thing as two things of Meta's, kept apart ("mine"), his part on every picture is Meta's own
  // answer - nothing is laid by shape. Meta found the thing but not his part = his part is not there (gone = gone). MF_MINE=off: as before.
  if (part0 && part0.count >= 4 && part0.count < thing.count) { const r = Math.floor(0.6 * halfThick(part0)); wholes = new Map([...st].map(([i, m]) => [i, trimThin(m, r)])); wholes.set(seed.own, thing);
    const had = [...st.keys()], found = st; st = new Map([...partInThing(thing, part0, wholes, seed.own, count)].filter(([, p]) => p.count >= 4)); st.set(seed.own, part0);
    // (Dec 6 night, his punching bag with the glove touching it: the shape cut above turned only the TOP HALF of the bag red on 44 and 46.
    // When the card followed his part beside the thing as a pair of Meta's ("mine"), his part is Meta's own answer on every picture where it
    // lies inside the thing; where Meta's pair has no such answer (exam case 34f6475b: the pair lost the part after picture 1 while the thing
    // went on) the shape cut stands, as before. MF_MINE=off: the shape cut everywhere.)
    if (part0 === hisPart && mine?.size && process.env.MF_MINE !== "off") st = partFromMeta(found, mine, seed.own, part0, st);
    const now = st; noPart = new Set([...had.filter((i) => !now.has(i)), ...(blips ?? [])]); }
  if (choice.behind && !seed.gone) for (const [i, m] of [...st]) { if (i === seed.own) continue; const t = throughLines(await read(i), m, wholes?.get(i)); if (t !== m) { if (t.count >= 4) st.set(i, t); else { st.delete(i); (noPart ??= new Set()).add(i); } } }
  const zone = { x0: stroke.x0, y0: stroke.y0, w: stroke.w, h: stroke.h, m: stroke.m };
  base.masks.clear(); base.gone?.clear(); base.lost.clear(); base.unsure?.clear();
  for (const [i, m] of st) { const v = seed.gone ? { ...m, all: true, zone } : m; base.masks.set(i, v); base.gone?.set(i, v); }
  // (Meta answered and said "not there" = not there. Grey where Meta never answered - the run was stopped before that picture - and where
  // Meta found the thing but his part of it could not be placed)
  for (let i = 0; i < count; i += 1) if (!st.has(i)) (stopped.has(i) || noPart?.has(i) ? base.unsure : base.lost)?.add(i);
  const m0 = st.get(seed.own) ?? thing, own = await read(seed.own); base.mid = midOf(own, m0); base.mk = makeupOf(own, segment(own), m0);
  // (Dec 6 night) a recolour is made the same way on every picture: the way is read ONCE, on his picture, from the very mask it gets there
  if (ownPic && !seed.gone && process.env.MF_RECIPE === "1") { const pic = await ownPic.catch(() => null), mo = base.masks.get(seed.own);
    if (pic && mo) { const probe: { recipe?: Recipe } = {}; putThing({ width: pic.width, height: pic.height, data: new Uint8Array(pic.data) }, mo, [255, 0, 0], false, null, mo.only, probe);
      if (probe.recipe) { const recipe = probe.recipe; for (const [i, v] of [...base.masks]) base.masks.set(i, { ...v, recipe } as HalfMask); } } }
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
export const onePiece = (m: HalfMask): boolean => { const { list } = piecesOf(m); return list.length <= 1 || list[1][0] < 0.05 * list[0][0]; };
/** the mask without its loose specks (pieces under 5% of the biggest); the same object when there are none */
export function despeck(m: HalfMask): HalfMask {
  const { list, lab } = piecesOf(m); if (list.length <= 1) return m; const keep = new Set(list.filter(([n]) => n >= 0.05 * list[0][0]).map(([, id]) => id)); if (keep.size === list.length) return m;
  const out = new Uint8Array(m.m.length); let count = 0; for (let q = 0; q < out.length; q += 1) if (m.m[q] && keep.has(lab[q])) { out[q] = 1; count += 1; }
  return { ...m, m: out, count };
}
type One = { /** his picture's own pixels */ ownPic?: Promise<Pic | null>; run: SamRun; stroke: HalfMask; intent: Intent | null; choice: Choice; level?: number; more: NonNullable<NonNullable<Parameters<typeof samRun>[6]>["more"]>; read: (i: number) => Promise<Half>; grain: number; /** he drew a loop on HIS OWN picture: the thing there is what Meta found in it, not the first pick */ own?: HalfMask };
// (Dec 6, Arthur 13:13: "every time I teach it, it never listens") THE RUN LIVES ON THE TRACK ITSELF. It was kept in a plain map of this file:
// Next loads the code again when it compiles another page, the track stayed (trackServer keeps it on the server) but its Meta run was
// forgotten, and every loop, box, paint and rub on it then went to an old one-picture rule without a word. Where the track is, its run is.
const oneOf = (t: Tracked): One | undefined => (t as Tracked & { one?: One }).one;
/** the thing on his picture: Meta's pick - or, when he drew a loop on his own picture, what Meta found in the loop */
const thingNow = (o: One): HalfMask | null => o.own ?? o.run.thing;
/** Meta's answers of a run, as they stand: a picture Meta now says "not there" on has no mask (after a fix the card tells such a picture again
 *  without a mask, and the run still holds the one it had before) */
const there = (run: SamRun, facts = 1): ReadonlyMap<number, HalfMask> => (facts ? new Map([...run.masks].filter(([k]) => (run.scores.get(k) ?? 1) > 0)) : run.masks);   // (a run with no fact of his is read exactly as before)
const unanswered = (run: SamRun, count: number): Set<number> => { const s = new Set<number>(); for (let i = 0; i < count; i += 1) if (!run.scores.has(i)) s.add(i); return s; };

/** THE ANSWER of one run. Handed back as soon as his own picture is in; the pictures near his come as Meta finds them (wait / live).
 *  undefined = the card did not answer; null = stopped by a newer stroke on this clip. */
export async function thingTracked(run: SamRun, o: { count: number; seed: TrackSeed & Choice & { level?: number }; own: Half; stroke: HalfMask; read: (i: number) => Promise<Half>; readSeen: (i: number) => Promise<Pic>; /** the picture file's own pixels (see-through kept): what the put works on, so his part's colours are read from them */ readRaw?: (i: number) => Promise<Pic>; hw: number; hh: number; forget: () => void }): Promise<Tracked | null | undefined> {
  const { count, seed, own, stroke } = o;
  await run.wait(seed.own, seed.own);
  if (!run.found() || !run.thing) return run.stopped ? null : undefined;
  const thing = run.thing, grain = run.grid ? Math.ceil(Math.max(o.hw, o.hh) / run.grid) : 0, ownPic = (o.readRaw ?? o.readSeen)(seed.own).catch(() => null), intent = run.partof ? null : await ownPic.then((pic) => (pic ? intentOf(pic, seed, thing) : null)).catch((e) => { console.error("[multi-frame] one path, his part:", e); return null; }), choice: Choice = { part: seed.part ?? (Boolean(run.partof) || Boolean(intent)), behind: seed.behind === true };   // (pre-chosen "only his part": a pick with no line round it - the card followed the whole solid thing - or he coloured in some of the thing\'s colour regions and left others, intentOf; one tap flips it)
  const out: Tracked = { way: "one path", masks: new Map(), lost: new Set(), unsure: new Set(), mid: midOf(own, thing), mk: makeupOf(own, segment(own), thing), ...(seed.gone ? { gone: new Map<number, HalfMask>() } : {}) };
  (out as Tracked & { one?: One }).one = { ownPic, run, stroke, intent, choice, level: seed.level, more: [], read: o.read, grain };
  let final = false;
  out.done = (async () => {
    const ok = await run.done;
    await shape(out, seed, count, o.read, run.masks, thing, stroke, grain, run.otherMasks, choice, unanswered(run, count), run.part, intent, ownPic, run.mineMasks, run.partof ? undefined : run.mineMasks);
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
export const pickOf = (base: Tracked): Picked | null => { const o = oneOf(base); return o ? pickedOf(o.run) : null; };

/** his choices as the seed carries them (not said: "only his part" when the card followed the solid thing his pick is a part of) */
export const choiceOf = (base: Tracked, seed: TrackSeed & Choice): Choice | null => { const o = oneOf(base); return o ? { part: seed.part ?? (!o.own && (Boolean(o.run.partof) || Boolean(o.intent))), behind: seed.behind === true } : null; };
/** the track as his seed's choices want it: flipped here when they differ from how it was last shaped (no card) */
export async function withChoice(base: Tracked, seed: TrackSeed & Choice, count: number): Promise<void> { const o = oneOf(base), want = choiceOf(base, seed); if (!o || !want) return; await base.done; if (Boolean(o.choice.part) !== Boolean(want.part) || Boolean(o.choice.behind) !== Boolean(want.behind)) await thingChoice(base, seed, count, want); }
/** whole / only what he painted, in front / behind: made again from Meta's masks. The card is not asked. */
export async function thingChoice(base: Tracked, seed: TrackSeed, count: number, choice: Choice): Promise<boolean> {
  const o = oneOf(base), thing = o ? thingNow(o) : null; if (!o || !thing) return false; await base.done; o.choice = choice;
  await shape(base, seed, count, o.read, there(o.run, o.more.length), thing, o.stroke, o.grain, o.run.otherMasks, choice, unanswered(o.run, count), o.own ? null : o.run.part, o.intent, o.ownPic, o.run.mineMasks, o.run.partof || o.own ? undefined : o.run.mineMasks); return true;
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
  const run = samRun(file, count, seed.own, o.stroke, A.hw, A.hh, { more, whole: false, ...(o.level !== undefined ? { level: o.level } : {}) });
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
  await shape(base, seed, count, o.read, there(run), own ?? run.thing, o.stroke, o.grain, run.otherMasks, o.choice, unanswered(run, count), own ? null : run.part, o.intent, o.ownPic, run.mineMasks, run.partof || own ? undefined : run.mineMasks);
  console.log(`[multi-frame] one path with his ${more.length} fact${more.length === 1 ? "" : "s"} (${more.map((f) => `${f.kind ?? "box"} on ${f.picture}`).join(", ")}): found on ${base.masks.size} of ${count}, not there on ${base.lost.size}`);
  return true;
}
