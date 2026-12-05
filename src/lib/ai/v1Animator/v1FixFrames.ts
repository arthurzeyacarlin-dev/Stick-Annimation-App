// (Arthur + dad, Nov 28) THE HUMAN MANUAL EDITOR - the small, plain helpers behind it (V1FixBar.tsx on the screen, v1FixVersion.ts on the
// server). The person fixes a frame of the AI animation by hand with the normal Eraser / Pencil. Here: what changed on that frame
// (the frame now, next to the AI's own picture of it), how that fix travels to the server, and which picture a timeline frame shows.
// Nothing here finds, follows or guesses anything, and nothing asks any AI.

import { learnGrey, type GreyRule } from "../../multiFrame/greyThing.ts";
export type FixPicture = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
/** The marked pixels of one picture: a box on the picture and, inside it, 1 = marked. */
export type FixMark = { x: number; y: number; w: number; h: number; m: Uint8Array };

export const markArea = (mark: FixMark | null): number => { if (!mark) return 0; let n = 0; for (let i = 0; i < mark.m.length; i += 1) n += mark.m[i]; return n; };

/** A full-picture mask (1 = marked) -> the smallest mark that holds it (null = nothing marked). */
function trimmed(mask: Uint8Array, width: number, x0: number, y0: number, x1: number, y1: number): FixMark | null {
  let bx0 = x1, by0 = y1, bx1 = -1, by1 = -1;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (mask[y * width + x]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; by1 = y; }
  if (bx1 < 0) return null;
  const w = bx1 - bx0 + 1, h = by1 - by0 + 1, m = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) m[y * w + x] = mask[(by0 + y) * width + bx0 + x];
  return { x: bx0, y: by0, w, h, m };
}

// ---- what travels to the server: a mark as packed bits (1 bit a pixel, rows top to bottom), so only the marked pixels are ever changed
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2], n = (a << 16) | ((b ?? 0) << 8) | (c ?? 0);
    out += B64[n >> 18] + B64[(n >> 12) & 63] + (b === undefined ? "=" : B64[(n >> 6) & 63]) + (c === undefined ? "=" : B64[n & 63]);
  }
  return out;
}
export function base64ToBytes(text: string): Uint8Array | null {
  const clean = text.replace(/=+$/, "");
  if (/[^A-Za-z0-9+/]/.test(clean) || clean.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor(clean.length * 3 / 4)); let bits = 0, n = 0, o = 0;
  for (let i = 0; i < clean.length; i += 1) { n = (n << 6) | B64.indexOf(clean[i]); bits += 6; if (bits >= 8) { bits -= 8; out[o++] = (n >> bits) & 255; } }
  return out;
}
export type FixErase = { x: number; y: number; w: number; h: number; bits: string };
/** One fixed picture (0-based), as it travels to the server. Done in this order: copyOf (it becomes a copy of that picture), erase (those
 *  pixels become empty), draw (a small see-through PNG, base64, laid on top at x, y). */
// (move, Nov 28: "what if it is moving?") the fix is put this many pixels to the side / down on that picture - he showed where it goes
/** (Nov 28, Multi-Frame on H3's coloured, shaded drawings) He COVERED A THING UP on one picture (filled or painted over a collar,
 *  a spot, a logo). Said as a recipe, so that on every other picture the same thing is found by the colours only IT has, in the
 *  shape it has there, and taken off that picture's own pixels - instead of a piece of his picture being pasted on.
 *  from = the HUES only the thing has (see colourCell: the kind of colour, whatever its brightness - H3 paints the same collar a
 *  little lighter or darker from picture to picture, its hue stays) - learned from his own picture: hues that were under his
 *  cover and nearly nowhere around it; also = hues it has too, but so do other things: taken only right next to it;
 *  to = his colour, or null = the hole is closed with the colours AROUND it on that picture (his colour was the body's colour: he
 *  wanted it gone); box = where the thing is on his picture (x, y, w, h);
 *  max / min = more or fewer pixels of the thing than that on a picture = it is not this thing: that picture is left alone. */
export type FixRecolor = { /** (Dec 3) HE MOVED IT, MADE IT BIGGER OR TURNED IT (multiFrame/movePlace.ts): m = how, round its middle; t = how far its middle goes (picture pixels); copy = it stays, too; from = the point m and t are said for on his picture (the middle of what he lifted) */ place?: { m: [number, number, number, number]; t: [number, number]; from?: [number, number]; copy?: boolean }; from: number[]; /** (Nov 29 18:10) THE THING BY ITS OWN SHAPE (multiFrame/shapeFollow.ts): its lines on his frame, as points around the middle of `box`; ept = the open space right round them; lum = how light each point is; count = how many pixels it has. Found on every frame by fitting that shape; changed there in its own pixels. */ shape?: { pts: number[]; ept: number[]; lum: number[]; count: number; /** (a coloured thing) its area points, its colours [r,g,b,...], its middle lightness, how many pixels it has */ area?: number[]; cols?: number[]; outCols?: number[]; mid?: number; areaCount?: number; /** (a thing that changes shape) its pieces, each placed on its own */ pieces?: { pts: number[]; area: number[]; cx: number; cy: number; count: number; areaCount: number }[] }; also?: number[]; /** (Remove, when the thing has no colours of its own) exactly these pixels go - his scribble - moved with the thing; from is empty then */ mask?: FixErase; /** (Recolour) the new colour keeps the thing's own light and dark */ shade?: boolean; /** (Nov 29) every colour that was on his picture: a NEW shade right at the thing on another picture (rubble, the thing under dust) is the thing too - see applyRecolor, NEW SHADES */ known?: number[]; /** it is drawn inside dark outlines (a patch of its colour with no outline is not it) */ lined?: boolean; /** (with mask, to = null) a PART he rubbed out: it goes where it is on each picture, and the hole is closed when it lay on something - see rubPart */ part?: boolean; /** (with part) how light the thing looks on his picture, low..high: on each picture the thing is found by it, in its own shape there */ tone?: [number, number]; /** (Remove) how many pixels around the thing are cleaned up with it (its border): 3 tight, 6 normal, 10 wide */ ring?: number; /** (a thing with NO colour of its own - black, grey: see multiFrame/greyThing.ts) found by its brightness and thickness; from is empty then */ grey?: GreyRule; /** (Nov 29 20:45, with shape) the thing made MORE SEE-THROUGH by this much (0..1) instead of a new colour */ fade?: number; /** (Nov 29 21:45) THE PIECE MAP: his change on his frame (own = his picture), the thing = the flat-colour pieces it covers, followed over every frame (multiFrame/pieceTrack.ts) */ track?: { own: number; x: number; y: number; w: number; h: number; bits: string; gone?: boolean; moved?: boolean }; /** (with shape) the thing made BIGGER: [times, ax, ay] - around the point (ax, ay) of its box */ grow?: [number, number, number]; /** (Dec 2) his DRAWING is ADDED to the thing `track` follows (an extra arm, a longer tail): put on every frame where that thing is, moved and turned with it - the thing itself is never changed */ attach?: boolean; to: [number, number, number] | null; box: [number, number, number, number]; max: number; min: number };
/** The HUE a pixel has, as one number (0..4095): how much redder than blue it is and how green, each against its brightness, in
 *  small steps. -1 = too dark to have one (outlines, black). A greyish-purple collar and an orange-brown dog are far apart here,
 *  in light and in shadow. */
/** (Nov 29, his tank: a grey building) A pixel with NO colour - a grey - has a cell of its own kind: HOW LIGHT it is, in 16 steps
 *  (4096..4111). So a thing that is the only one of its grey on the picture is found by that, on every picture, in whatever
 *  shape it has there - also when it is blown to pieces. Black (lines, a stick figure) has none, as before. */
export const COLOUR_CELLS = 4112;
export const colourCell = (d: ArrayLike<number>, i: number): number => {
  const r = d[i], g = d[i + 1], b = d[i + 2], sum = r + g + b;
  if (Math.max(r, g, b) - Math.min(r, g, b) <= 10) return sum < 180 ? -1 : 4096 + Math.min(15, Math.floor(sum / 48));
  if (sum < 150) return -1;
  return (Math.round(((r - b) / sum) * 20) + 20) * 64 + Math.round(((2 * g - r - b) / sum) * 12) + 24;
};
/** (Nov 29) A coloured thing's KIND of colour, from its recipe: the direction its hues lie in (u, v), how strong they are (rho) and
 *  how far apart they spread (cos = how near that direction a pixel must be - a shaded dog's browns run from red-brown to
 *  yellow-brown; a flat green car's hardly at all). null = it has no colour (a grey thing). */
export function thingHue(rc: { from: readonly number[]; also?: readonly number[] }): { u: number; v: number; rho: number; cos: number } | null {
  const at = (c: number): [number, number] => [((c >> 6) - 20) / 20, ((c & 63) - 24) / 12];
  let u = 0, v = 0, n = 0; for (const c of rc.from) if (c < 4096) { const [a, b] = at(c); u += a; v += b; n += 1; }
  if (!n) return null;
  u /= n; v /= n; const rho = Math.hypot(u, v); if (rho < 0.02) return null;
  let wide = 0;
  for (const c of [...rc.from, ...(rc.also ?? [])]) { if (c >= 4096) continue; const [a, b] = at(c), m = Math.hypot(a, b); if (m < 0.04) continue; wide = Math.max(wide, Math.acos(Math.max(-1, Math.min(1, (a * u + b * v) / (m * rho))))); }
  return { u, v, rho, cos: Math.cos(Math.min((55 * Math.PI) / 180, Math.max((23 * Math.PI) / 180, wide + (20 * Math.PI) / 180))) };
}
/** The hues right next to a hue (one step redder / bluer / greener). */
export const cellsNear = (cell: number): number[] => { if (cell >= 4096) return [cell - 1, cell + 1].filter((c) => c >= 4096 && c < COLOUR_CELLS); const out: number[] = []; for (const du of [-64, 0, 64]) for (const dv of [-1, 0, 1]) if (du || dv) out.push(cell + du + dv); return out.filter((c) => c >= 0 && c < 4096); };
export type V1FixOp = { picture: number; copyOf?: number | null; erase?: FixErase[]; draw?: { x: number; y: number; png: string } | null; move?: { dx: number; dy: number; rot?: number; scale?: number; wide?: number }; recolor?: FixRecolor | null;
  /** (with recolor) his own patch over the thing: put on a picture where the thing could NOT be found, so no picture is silently left out */
  cover?: { x: number; y: number; png: string } | null;
  /** (an erase of everything in a box) the little bits its edge cut off the thing go too */
  tidy?: boolean;
  /** (a pointed-at thing that GOES - recolor.to null) on a picture where he showed its place himself and it cannot be made out
   *  there (a foot in mid-air looks nothing like the foot on the ground): what is inside this goes instead - his own rub-out, moved
   *  and turned as he put the box. Never used where the app found the place by itself. */
  rub?: FixErase[];
  /** (Nov 30 12:30) a stick-figure part he rubbed out on THIS picture number: on the other pictures it is found along the figure's
   *  own lines (inkPart.ts) and only there taken off; his erase marks are never moved onto them */
  inkPart?: number;
  /** (Dec 3 night) his drawing, made on that picture, stays with the scenery: on the others it lies behind who walks in front of it (behindHim.ts) */
  scenery?: number;
  /** (Nov 30 17:25, with inkPart) what he PAINTED on his picture: the part is recoloured in his colour on the others */
  inkSeed?: { x: number; y: number; png: string };
  /** (Dec 1, Arthur's final plan) A MARK: on ANOTHER frame (picture) he painted over the thing (paint) or rubbed part of what the
   *  box took (rub). That frame becomes exactly what he showed, and it is followed from there both ways. bits = 1 bit a picture pixel
   *  inside x, y, w, h. Only with a find (dry), never kept as a drawing. */
  mark?: V1FixMark };
export type V1FixMark = { picture: number; kind: "paint" | "rub"; x: number; y: number; w: number; h: number; bits: string };
export function markToErase(mark: FixMark): FixErase {
  const bytes = new Uint8Array(Math.ceil(mark.w * mark.h / 8));
  for (let i = 0; i < mark.m.length; i += 1) if (mark.m[i]) bytes[i >> 3] |= 128 >> (i & 7);
  return { x: mark.x, y: mark.y, w: mark.w, h: mark.h, bits: bytesToBase64(bytes) };
}
export function eraseToMark(e: FixErase): FixMark | null {
  const bytes = base64ToBytes(e.bits);
  if (!bytes || !(e.w > 0) || !(e.h > 0) || bytes.length !== Math.ceil(e.w * e.h / 8)) return null;
  const m = new Uint8Array(e.w * e.h);
  for (let i = 0; i < m.length; i += 1) m[i] = (bytes[i >> 3] >> (7 - (i & 7))) & 1;
  return { x: e.x, y: e.y, w: e.w, h: e.h, m };
}

// ---- frame numbers: the room shows the SAME frame numbers as the timeline. The timeline shows the animator's pictures at the project's
// pictures per second and speed (v1CanvasPlacer.ts: picture floor(i * speed) of the made list, then the nearest in time at the project's fps),
// so one timeline frame can stand for a few pictures (a 12 fps project shows every second one): a fix on a frame covers all of them.
export type FixTiming = { pictures: number; madeFps: number; shownFps: number; speed: number };
const retimed = (t: FixTiming) => { const s = t.speed > 0 ? t.speed : 1; return Math.abs(s - 1) < 1e-6 ? t.pictures : Math.max(1, Math.round(t.pictures / s)); };
/** How many frames the timeline shows for this animation. */
export function fixFrameCount(t: FixTiming): number {
  const n = retimed(t);
  return !(t.madeFps > 0) || !(t.shownFps > 0) || t.madeFps === t.shownFps ? n : Math.max(1, Math.round((n * t.shownFps) / t.madeFps));
}
/** Timeline frame (0-based) -> the first of the animator's pictures it stands for. */
export function fixPictureOfFrame(frame: number, t: FixTiming): number {
  const n = retimed(t), s = t.speed > 0 ? t.speed : 1, f = Math.max(0, Math.min(fixFrameCount(t) - 1, Math.round(frame)));
  const i = !(t.madeFps > 0) || !(t.shownFps > 0) || t.madeFps === t.shownFps ? f : Math.min(n - 1, Math.round((f * t.madeFps) / t.shownFps));
  return Math.max(0, Math.min(t.pictures - 1, Math.abs(s - 1) < 1e-6 ? i : i === n - 1 ? t.pictures - 1 : Math.floor(i * s)));
}
/** Timeline frames from..to (0-based, inclusive) -> every picture they stand for [first, last]. */
export function fixPicturesOfFrames(from: number, to: number, t: FixTiming): [number, number] {
  const lo = Math.min(from, to), hi = Math.max(from, to), last = fixFrameCount(t) - 1;
  const a = fixPictureOfFrame(lo, t), b = hi >= last ? t.pictures - 1 : Math.max(a, fixPictureOfFrame(hi + 1, t) - 1);
  return [a, Math.max(a, b)];
}

/** The frame as the canvas holds it now: ink on the page (page units: 1080 tall, the page's middle at x = 960), `scale` pixels a unit. */
export type PageInk = { width: number; height: number; data: Uint8ClampedArray | Uint8Array; x0: number; y0: number; scale: number };
export type FixPatch = { x: number; y: number; w: number; h: number; data: Uint8ClampedArray };   // RGBA pixels at (x, y) of the picture
export type ExampleDiff = { erased: FixMark | null; added: FixPatch | null; addedMask: FixMark | null; changed: number; ink: number };

/** What the person changed on this frame: `was` = the animator's picture of it, `now` = the frame on the canvas (null = nothing drawn
 *  on it any more). A change is at least a few pixels THICK (an eraser's or a pencil's stroke): the hair-thin differences that
 *  laying the picture out on the canvas leaves along every outline are not a change.
 *  `strokes` (Nov 28, Arthur: "where the hat was over his head, my drawing was erased"): the paths his Pencil really took on this frame
 *  (picture pixels: x, y, x, y, ...). Where a stroke went over ink that was already there in the same colour, the picture did not change
 *  there - but it IS his drawing: those pixels are part of it too, so on another frame his drawing is whole. Nothing is guessed: only
 *  ink right under the path he drew, and only for a path that is still drawn (a stroke taken back counts for nothing). */
export function exampleDiff(was: FixPicture, now: PageInk | null, strokes: readonly (readonly number[])[] = []): ExampleDiff {
  const W = was.width, H = was.height, k = 1080 / H, core = new Uint8Array(W * H);   // 1 = rubbed out, 2 = drawn
  const alphaNow = (ex: number, ey: number): number => {
    if (!now) return 0;
    const ix = Math.floor(((960 + (ex + 0.5 - W / 2) * k) - now.x0) * now.scale), iy = Math.floor(((ey + 0.5) * k - now.y0) * now.scale);
    return ix < 0 || iy < 0 || ix >= now.width || iy >= now.height ? 0 : now.data[(iy * now.width + ix) * 4 + 3];
  };
  // (Nov 29, his tank) WHAT CHANGED = what LOOKS different. The AI's pictures - and so the frame on the canvas - keep light
  // colours as see-through dark ink (see multiFrame/seenOnPage.ts), so "is there ink here, yes or no" has no answer for a light
  // wall or for smoke: paint on a light wall was not noticed at all, and faint dust "changed" by itself. Each pixel is
  // compared as it is SEEN on the white page, before and now:
  //   - the page shows the picture a little resized, so a pixel of the page is a MIX of the picture's pixels around it: only a
  //     colour that no mix of the nine pixels around it explains is his doing (far > 96);
  //   - it looks like the empty page now = rubbed out (1); anything else = drawn or painted over (2).
  const seenAt = (d: ArrayLike<number>, i: number, c: number) => { const al = d[i + 3]; return al === 255 ? d[i + c] : (d[i + c] * al) / 255 + 255 - al; };
  const seen = seenAt;
  const changedAt = (ex: number, ey: number): 0 | 1 | 2 => {
    const o = (ey * W + ex) * 4;
    let s = -1;
    if (now) { const ix = Math.floor(((960 + (ex + 0.5 - W / 2) * k) - now.x0) * now.scale), iy = Math.floor(((ey + 0.5) * k - now.y0) * now.scale); if (ix >= 0 && iy >= 0 && ix < now.width && iy < now.height) s = (iy * now.width + ix) * 4; }
    const n0 = s < 0 ? 255 : seen(now!.data, s, 0), n1 = s < 0 ? 255 : seen(now!.data, s, 1), n2 = s < 0 ? 255 : seen(now!.data, s, 2);
    // (most pixels look the same as before: told at once, without looking around)
    if (Math.abs(n0 - seen(was.data, o, 0)) + Math.abs(n1 - seen(was.data, o, 1)) + Math.abs(n2 - seen(was.data, o, 2)) <= 96) return 0;
    let far = 0;
    for (let c = 0; c < 3; c += 1) {
      let lo = 255, hi = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = ex + dx, ny = ey + dy; const v = nx < 0 || ny < 0 || nx >= W || ny >= H ? 255 : seen(was.data, (ny * W + nx) * 4, c); if (v < lo) lo = v; if (v > hi) hi = v; }
      const v = c === 0 ? n0 : c === 1 ? n1 : n2; far += v < lo ? lo - v : v > hi ? v - hi : 0;
    }
    if (far <= 96) return 0;
    return 765 - n0 - n1 - n2 < 48 ? 1 : 2;
  };
  // (for the soft rim of a change, below: how light a pixel looks - 765 = the empty page - before and now, and how far apart)
  const nowIndex = (ex: number, ey: number): number => { if (!now) return -1; const ix = Math.floor(((960 + (ex + 0.5 - W / 2) * k) - now.x0) * now.scale), iy = Math.floor(((ey + 0.5) * k - now.y0) * now.scale); return ix < 0 || iy < 0 || ix >= now.width || iy >= now.height ? -1 : (iy * now.width + ix) * 4; };
  const lightWas = (ex: number, ey: number) => { const o = (ey * W + ex) * 4; return seen(was.data, o, 0) + seen(was.data, o, 1) + seen(was.data, o, 2); };
  const lightNow = (ex: number, ey: number) => { const s = nowIndex(ex, ey); return s < 0 ? 765 : seen(now!.data, s, 0) + seen(now!.data, s, 1) + seen(now!.data, s, 2); };
  const apart = (ex: number, ey: number) => { const s = nowIndex(ex, ey), o = (ey * W + ex) * 4; let d = 0; for (let c = 0; c < 3; c += 1) d += Math.abs((s < 0 ? 255 : seen(now!.data, s, c)) - seen(was.data, o, c)); return d; };
  let ink = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
    if (was.data[(y * W + x) * 4 + 3] > 8) ink += 1;
    const v = changedAt(x, y); if (v) core[y * W + x] = v;
  }
  // thick enough? a pixel counts when most of its neighbours changed the same way (a sliver along an outline has only two)
  const kept = new Uint8Array(W * H);
  const x0 = [W, W], y0 = [H, H], x1 = [0, 0], y1 = [0, 0], count = [0, 0];
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) {
    const v = core[y * W + x]; if (!v) continue;
    let same = 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if ((dx || dy) && core[(y + dy) * W + x + dx] === v) same += 1;
    if (same < 6) continue;
    kept[y * W + x] = v; const n = v - 1; count[n] += 1;
    if (x < x0[n]) x0[n] = x; if (x >= x1[n]) x1[n] = x + 1; if (y < y0[n]) y0[n] = y; if (y >= y1[n]) y1[n] = y + 1;
  }
  // ... and what hangs on a thick change is part of it, however thin (the links of a chain between two rubbed-out handles): from every
  // thick changed pixel, on through the changed pixels next to it (up to 2 pixels apart)
  { const stack: number[] = []; for (let i = 0; i < kept.length; i += 1) if (kept[i]) stack.push(i);
    while (stack.length) { const q = stack.pop()!, qx = q % W, qy = (q - qx) / W, v = kept[q];
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx;
        if (core[n] === v && !kept[n]) { kept[n] = v; stack.push(n); const k2 = v - 1; if (nx < x0[k2]) x0[k2] = nx; if (nx >= x1[k2]) x1[k2] = nx + 1; if (ny < y0[k2]) y0[k2] = ny; if (ny >= y1[k2]) y1[k2] = ny + 1; } } } }
  // ---- his strokes that went over ink already there: the ink under the path is his drawing too
  const under = new Uint8Array(count[1] >= 12 && now ? W * H : 0);
  if (under.length) for (const pts of strokes) {
    if (pts.length < 4) continue;
    // how thick he drew: how far the drawn pixels by this path are from it (it must have drawn something new, and still be there)
    const far: number[] = []; let onInk = 0, seen = 0, fresh = 0;
    const distTo = (x: number, y: number) => { let best = 1e9; for (let k = 0; k + 3 < pts.length; k += 2) { const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by = pts[k + 3], dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0, d = Math.hypot(x - ax - t * dx, y - ay - t * dy); if (d < best) best = d; } return best; };
    let px0 = W, py0 = H, px1 = 0, py1 = 0;
    for (let k = 0; k + 3 < pts.length; k += 2) {                      // (looked at all along the path, every few pixels)
      const ax = pts[k], ay = pts[k + 1], bx = pts[k + 2], by = pts[k + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 3));
      for (let j = 0; j <= n; j += 1) { const x = Math.round(ax + ((bx - ax) * j) / n), y = Math.round(ay + ((by - ay) * j) / n); if (x < 0 || y < 0 || x >= W || y >= H) continue; seen += 1; if (alphaNow(x, y) > 128) onInk += 1; if (kept[y * W + x] === 2) fresh += 1; px0 = Math.min(px0, x); py0 = Math.min(py0, y); px1 = Math.max(px1, x); py1 = Math.max(py1, y); }
    }
    if (seen < 2 || onInk < 0.85 * seen) continue;                       // (taken back, or rubbed out since)
    if (fresh < Math.max(2, 0.1 * seen)) continue;                       // (an older stroke, already kept: only a path with new ink right on it counts)
    const R = 40; px0 = Math.max(0, px0 - R); py0 = Math.max(0, py0 - R); px1 = Math.min(W - 1, px1 + R); py1 = Math.min(H - 1, py1 + R);
    for (let y = py0; y <= py1; y += 2) for (let x = px0; x <= px1; x += 2) if (kept[y * W + x] === 2) { const d = distTo(x, y); if (d <= R) far.push(d); }
    if (far.length < 6) continue;                                        // (this path drew nothing new: nothing of it is taken)
    far.sort((a, b) => a - b); let half = Math.max(1.5, far[Math.floor(far.length * 0.9)]);
    // (Dec 3: a piece of the ground came along with a shoe) his brush's width is measured straight out from the path - another stroke close by must not
    // make it wider - and only ink of HIS colour is his: what has another colour there is the old picture
    const out: number[] = [], mine: number[][] = [];
    for (let k = 0; k + 3 < pts.length; k += 2) { const ax = pts[k], ay = pts[k + 1], dx = pts[k + 2] - ax, dy = pts[k + 3] - ay, L = Math.hypot(dx, dy); if (L < 0.5) continue; const n = Math.max(1, Math.ceil(L / 3)); for (let j = 0; j <= n; j += 1) { const x = ax + (dx * j) / n, y = ay + (dy * j) / n, at = (r: number, side: number) => { const X = Math.round(x - (dy / L) * r * side), Y = Math.round(y + (dx / L) * r * side); return X < 0 || Y < 0 || X >= W || Y >= H ? -1 : Y * W + X; }; const c = at(0, 1); if (c < 0 || kept[c] !== 2 || under[c]) continue; { const o = nowIndex(c % W, (c / W) | 0); if (o >= 0) mine.push([0, 1, 2].map((e) => seenAt(now!.data, o, e))); } for (const side of [-1, 1]) { let r = 1; for (; r < R; r += 1) { const q = at(r, side); if (q < 0 || kept[q] !== 2 || under[q]) break; } out.push(r); } } }
    if (out.length >= 4) { out.sort((a, b) => a - b); half = Math.min(half, Math.max(1.5, out[Math.floor(out.length * 0.4)])); }
    const his = mine.length ? [0, 1, 2].map((e) => mine.map((v) => v[e]).sort((a, b) => a - b)[mine.length >> 1]) : null;
    const hisColour = (x: number, y: number) => { if (!his) return true; const o = nowIndex(x, y); return o >= 0 && Math.abs(seenAt(now!.data, o, 0) - his[0]) + Math.abs(seenAt(now!.data, o, 1) - his[1]) + Math.abs(seenAt(now!.data, o, 2) - his[2]) < 90; };
    for (let y = py0; y <= py1; y += 1) for (let x = px0; x <= px1; x += 1) {
      const i = y * W + x; if (kept[i] || was.data[i * 4 + 3] <= 128 || alphaNow(x, y) <= 128) continue;
      if (distTo(x, y) > half || !hisColour(x, y)) continue;
      under[i] = 1; kept[i] = 2; count[1] += 1;
      if (x < x0[1]) x0[1] = x; if (x >= x1[1]) x1[1] = x + 1; if (y < y0[1]) y0[1] = y; if (y >= y1[1]) y1[1] = y + 1;
    }
  }
  const GROW = 2;   // the soft edge around what changed goes with it
  const grown = (n: 0 | 1, test: (x: number, y: number) => boolean): FixMark | null => {
    if (count[n] < 12) return null;
    const bx0 = Math.max(0, x0[n] - GROW), by0 = Math.max(0, y0[n] - GROW), bx1 = Math.min(W, x1[n] + GROW), by1 = Math.min(H, y1[n] + GROW), w = bx1 - bx0, h = by1 - by0, m = new Uint8Array(w * h);
    for (let y = by0; y < by1; y += 1) for (let x = bx0; x < bx1; x += 1) {
      if (!test(x, y)) continue;
      let near = false;
      for (let dy = -GROW; dy <= GROW && !near; dy += 1) for (let dx = -GROW; dx <= GROW; dx += 1) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && kept[ny * W + nx] === n + 1) { near = true; break; } }
      if (near) m[(y - by0) * w + x - bx0] = 1;
    }
    const t = trimmed(m, w, 0, 0, w, h);
    return t ? { ...t, x: t.x + bx0, y: t.y + by0 } : null;
  };
  // (the soft rim of a change belongs to it: right at a rubbed-out place, what was there and looks clearly lighter now; right at a
  // drawn place, what is there now and looks clearly different - or lies under a stroke of his)
  const erased = grown(0, (x, y) => lightWas(x, y) < 757 && lightNow(x, y) - lightWas(x, y) > 30);
  const addedMask = grown(1, (x, y) => lightNow(x, y) < 757 && (apart(x, y) > 48 || (under.length > 0 && under[y * W + x] === 1)));
  let added: FixPatch | null = null;
  if (addedMask && now) {
    const data = new Uint8ClampedArray(addedMask.w * addedMask.h * 4);
    for (let y = 0; y < addedMask.h; y += 1) for (let x = 0; x < addedMask.w; x += 1) {
      if (!addedMask.m[y * addedMask.w + x]) continue;
      const ex = addedMask.x + x, ey = addedMask.y + y, ix = Math.floor(((960 + (ex + 0.5 - W / 2) * k) - now.x0) * now.scale), iy = Math.floor(((ey + 0.5) * k - now.y0) * now.scale);
      if (ix < 0 || iy < 0 || ix >= now.width || iy >= now.height) continue;
      const s = (iy * now.width + ix) * 4, d = (y * addedMask.w + x) * 4;
      data[d] = now.data[s]; data[d + 1] = now.data[s + 1]; data[d + 2] = now.data[s + 2]; data[d + 3] = now.data[s + 3];
    }
    added = { x: addedMask.x, y: addedMask.y, w: addedMask.w, h: addedMask.h, data };
  }
  return { erased, added, addedMask, changed: (erased ? markArea(erased) : 0) + (addedMask ? markArea(addedMask) : 0), ink };
}

/** (Nov 28) The picture with a fix of his put on it - the same way the server keeps it (v1FixVersion.ts applyFix): what the AI's own
 *  picture of that frame looks like after the fix was kept. Changes `pic` in place. */
export function applyExample(pic: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }, step: { erase: readonly FixMark[]; draw: FixPatch | null }) {
  const { data, width: W, height: H } = pic;
  for (const mark of step.erase) for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) {
    if (!mark.m[y * mark.w + x]) continue;
    const px = mark.x + x, py = mark.y + y; if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const i = (py * W + px) * 4; data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0;
  }
  const d = step.draw;
  if (d) for (let y = 0; y < d.h; y += 1) for (let x = 0; x < d.w; x += 1) {
    const s = (y * d.w + x) * 4, sa = d.data[s + 3] / 255; if (sa <= 0) continue;
    const px = d.x + x, py = d.y + y; if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const i = (py * W + px) * 4, da = data[i + 3] / 255, a = sa + da * (1 - sa);
    for (let c = 0; c < 3; c += 1) data[i + c] = Math.round((d.data[s + c] * sa + data[i + c] * da * (1 - sa)) / a);
    data[i + 3] = Math.round(a * 255);
  }
}

/** One fix of a frame: what was erased (marks) and what was drawn (a patch of pixels). */
export type ExampleStep = { erase: FixMark[]; draw: FixPatch | null };

// ---- (Nov 28) did his change COVER A THING UP? (see FixRecolor)
const FILL_NEAR = 40;   // how close two colours are to count as the same one (red + green + blue apart)
const near = (a: ArrayLike<number>, i: number, c: readonly number[]) => Math.abs(a[i] - c[0]) + Math.abs(a[i + 1] - c[1]) + Math.abs(a[i + 2] - c[2]);
type Bin = [number, number, number, number];   // red, green, blue added up + how many
const binOf = colourCell;
const addBin = (m: Map<number, Bin>, d: ArrayLike<number>, i: number) => { const k = binOf(d, i); if (k < 0) return; const b = m.get(k) ?? [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3] += 1; m.set(k, b); };
const meanOf = (b: Bin) => [Math.round(b[0] / b[3]), Math.round(b[1] / b[3]), Math.round(b[2] / b[3])];

/** `before` = the picture as it was, `added` = what his change put on it. -> the recipe and what is left of his drawing (strokes
 *  away from the thing), or null when the change did not cover up a thing with colours of its own (then it is pasted as before). */
/** How pixels hang together when a thing is spread out from: the pixel's neighbours, and a few steps further (3 and 6 pixels in the
 *  eight directions), so a thin dark line through the thing does not cut it in two. Shared with the server's own spreading. */
export const THING_STEPS: readonly (readonly [number, number])[] = (() => { const out: [number, number][] = []; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (dx || dy) { out.push([dx, dy], [dx * 3, dy * 3], [dx * 6, dy * 6]); } return out; })();
/** The thing on a picture: every pixel with one of these hues that hangs together with the seed pixels (a few thick - a thin
 *  sliver along an outline is not it). -> how many pixels, and the box around them. */
export function thingOn(pic: FixPicture, cells: ReadonlySet<number>, seeds: readonly number[]): { count: number; x0: number; y0: number; x1: number; y1: number } {
  const { width: W, height: H, data } = pic, state = new Uint8Array(W * H);   // 1 = has the hue and is thick, 2 = not, 3 = taken
  const has = (q: number) => data[q * 4 + 3] > 128 && cells.has(colourCell(data, q * 4));
  const ok = (x: number, y: number): boolean => {
    const q = y * W + x; if (state[q]) return state[q] === 1;
    let fine = false;
    if (has(q)) { let same = 0; for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && has(ny * W + nx)) same += 1; } fine = same >= 9; }
    state[q] = fine ? 1 : 2; return fine;
  };
  const stack: number[] = []; let count = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (const q of seeds) { const x = q % W, y = (q - x) / W; if (x >= 0 && y >= 0 && x < W && y < H && ok(x, y)) { state[q] = 3; stack.push(q); } }
  while (stack.length) {
    const q = stack.pop()!, x = q % W, y = (q - x) / W; count += 1;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const [dx, dy] of THING_STEPS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; if (ok(nx, ny)) { state[ny * W + nx] = 3; stack.push(ny * W + nx); } }
  }
  return { count, x0, y0, x1, y1 };
}

/** opts.remove (Arthur, Nov 28: the REMOVE button - "scribble over it and it is gone") = whatever he painted, in any colour, marks the
 *  thing: it is always taken off and closed with the colours around. A thing with colours of its own is found by them on every
 *  picture (in the shape it has there); one without is taken off where he scribbled, moved with the drawing. */
/** opts.recolour (the RECOLOUR button) = a dab of the new colour on the thing: the whole thing gets that colour on every picture and
 *  keeps its shading. Only for a thing with colours of its own (else null: his paint stays a normal change). */
export function recolorOf(before: FixPicture, added: FixPatch | null, opts: { remove?: boolean; recolour?: boolean } = {}): { recolor: FixRecolor; rest: FixPatch | null } | null {
  if (!added) return null;
  const tint = opts.recolour === true, remove = opts.remove === true || tint;   // (remove = "what he painted MARKS the thing")
  const { width: W, height: H } = before, aw = added.w, ah = added.h;
  const was = (px: number, py: number) => px >= 0 && py >= 0 && px < W && py < H && before.data[(py * W + px) * 4 + 3] > 128;
  // 1) the colour he covered with: the most common new colour on pixels that were already painted
  const tos = new Map<number, Bin>();
  let solid = 0, all = 0;
  for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) {
    const q = (y * aw + x) * 4; if (added.data[q + 3] < 128) continue;
    all += 1; if (!was(added.x + x, added.y + y)) continue;
    solid += 1; { const k = (added.data[q] >> 3 << 10) | (added.data[q + 1] >> 3 << 5) | (added.data[q + 2] >> 3), b = tos.get(k) ?? [0, 0, 0, 0]; b[0] += added.data[q]; b[1] += added.data[q + 1]; b[2] += added.data[q + 2]; b[3] += 1; tos.set(k, b); }
  }
  if (solid < 40 || (!remove && solid < 0.5 * all)) return null;
  let top: Bin = [0, 0, 0, 0];
  for (const b of tos.values()) if (b[3] > top[3]) top = b;
  const to = meanOf(top) as [number, number, number];
  // 2) the pixels he covered: painted before, his colour now, another colour before
  const cover = new Uint8Array(aw * ah), under = new Map<number, Bin>();
  let n = 0, cx0 = W, cy0 = H, cx1 = -1, cy1 = -1;
  for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) {
    const q = (y * aw + x) * 4, px = added.x + x, py = added.y + y;
    if (added.data[q + 3] < 128 || !was(px, py) || (!remove && (near(added.data, q, to) > FILL_NEAR || near(before.data, (py * W + px) * 4, to) <= FILL_NEAR))) continue;
    cover[y * aw + x] = 1; n += 1; addBin(under, before.data, (py * W + px) * 4);
    if (px < cx0) cx0 = px; if (px > cx1) cx1 = px; if (py < cy0) cy0 = py; if (py > cy1) cy1 = py;
  }
  if (n < 40 || n < 0.3 * solid) return null;   // (he may have drawn on it too: his real dog had a brown band and two black strokes)
  // (Remove, and the thing has no colours of its own: exactly what he scribbled over goes)
  const scribbled = (): { recolor: FixRecolor; rest: null } | null => {
    if (tint) return null;
    const mw = cx1 - cx0 + 1, mh = cy1 - cy0 + 1, m = new Uint8Array(mw * mh);
    for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) if (cover[y * aw + x]) m[(added.y + y - cy0) * mw + (added.x + x - cx0)] = 1;
    return { recolor: { from: [], mask: markToErase({ x: cx0, y: cy0, w: mw, h: mh, m }), to: null, box: [cx0, cy0, mw, mh], max: n, min: 1 }, rest: null };
  };
  // 3) the colours AROUND what he covered (painted, and not changed by him - nor right next to what he changed)
  // (only what is close by: on the other pictures the thing is looked for close by too, and only what hangs together with it is taken)
  const pad = Math.max(16, Math.round(0.25 * Math.max(cx1 - cx0 + 1, cy1 - cy0 + 1))), around = new Map<number, Bin>();
  const his = (x: number, y: number) => x >= 0 && y >= 0 && x < aw && y < ah && added.data[(y * aw + x) * 4 + 3] >= 128;
  for (let py = Math.max(0, cy0 - pad); py < Math.min(H, cy1 + 1 + pad); py += 1) for (let px = Math.max(0, cx0 - pad); px < Math.min(W, cx1 + 1 + pad); px += 1) {
    if (before.data[(py * W + px) * 4 + 3] <= 128) continue;
    const x = px - added.x, y = py - added.y;
    let mine = false;
    for (let dy = -3; dy <= 3 && !mine; dy += 3) for (let dx = -3; dx <= 3 && !mine; dx += 3) mine = his(x + dx, y + dy);
    if (!mine) addBin(around, before.data, (py * W + px) * 4);
  }
  // (... and a little further out: a colour of the drawing's shading may be missing right next to the thing and still be all over it)
  const far = new Map<number, Bin>(), fpad = Math.max(40, Math.round(0.75 * Math.max(cx1 - cx0 + 1, cy1 - cy0 + 1)));
  for (let py = Math.max(0, cy0 - fpad); py < Math.min(H, cy1 + 1 + fpad); py += 1) for (let px = Math.max(0, cx0 - fpad); px < Math.min(W, cx1 + 1 + fpad); px += 1) {
    if (before.data[(py * W + px) * 4 + 3] <= 128) continue;
    const x = px - added.x, y = py - added.y;
    let mine = false;
    for (let dy = -3; dy <= 3 && !mine; dy += 3) for (let dx = -3; dx <= 3 && !mine; dx += 3) mine = his(x + dx, y + dy);
    if (!mine) addBin(far, before.data, (py * W + px) * 4);
  }
  // 4) the thing's own hues: under his cover, and (nearly) nowhere around it. (Dark pixels have no hue: outlines never count.)
  const own = new Set<number>(), also = new Set<number>();
  let K = 0, farAll = 0, aroundAll = 0;
  for (const b of far.values()) farAll += b[3];
  for (const b of around.values()) aroundAll += b[3];
  for (const [k, b] of under) {
    const near0 = around.get(k)?.[3] ?? 0;
    if (remove) {
      // (a rough scribble covers only part of the thing: the rest of it is right beside. Its hue is the thing's when it is a real
      // part of what he scribbled over and at least three times as common there as around it)
      // (... right around it AND a little further out: a patch of the body's shading under the scribble is common further out)
      const inShare = b[3] / n, outShare = near0 / Math.max(1, aroundAll), farShare = (far.get(k)?.[3] ?? 0) / Math.max(1, farAll);
      if (b[3] >= Math.max(4, 0.004 * n) && inShare >= 0.06 && inShare >= 3 * outShare && inShare >= 3 * farShare) { own.add(k); K += b[3]; }
      continue;
    }
    if (b[3] < Math.max(4, 0.004 * n) || near0 > 0.5 * b[3]) continue;
    if (near0 > 0.2 * b[3] || (far.get(k)?.[3] ?? 0) > 1.3 * b[3]) { also.add(k); continue; }
    own.add(k); K += b[3];
  }
  // (a hue one step from one of its own, and rare in the drawing around: on another picture the thing may be that little bit off)
  for (const k of own) for (const c of cellsNear(k)) if (!own.has(c) && (!remove || ((around.get(c)?.[3] ?? 0) <= 0.02 * aroundAll && (far.get(c)?.[3] ?? 0) <= 0.02 * farAll)) && (far.get(c)?.[3] ?? 0) <= Math.max(0.3 * K, 0.01 * farAll) && (around.get(c)?.[3] ?? 0) <= 0.3 * K) also.add(c);
  if (remove) {
    // ---- he MARKED the thing (Remove / Recolour). Under his mark there may be the thing AND some of what it sits on (a blob over a
    // collar and the dog's neck), or only the thing (a dab in the middle of a badge). So: the hues under the mark are put into
    // families (hues next to each other), each family is spread out from the mark on his own picture, and the SMALLEST whole
    // patch that comes out is the thing - the collar, not the dog. Nothing is guessed from numbers alone: it is what is there.
    const seeds: number[] = [];
    for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) if (cover[y * aw + x]) seeds.push((added.y + y) * W + added.x + x);
    // what is around it, WIDELY (the thing itself goes on beside a mark that covers only part of it: seen from far enough, that
    // part is small next to everything else there)
    const wpad = Math.max(60, Math.round(1.5 * Math.max(cx1 - cx0 + 1, cy1 - cy0 + 1))), wide = new Map<number, Bin>();
    let wideAll = 0;
    for (let py = Math.max(0, cy0 - wpad); py < Math.min(H, cy1 + 1 + wpad); py += 1) for (let px = Math.max(0, cx0 - wpad); px < Math.min(W, cx1 + 1 + wpad); px += 1) {
      if (before.data[(py * W + px) * 4 + 3] <= 128) continue;
      const x = px - added.x, y = py - added.y;
      if (his(x, y) || his(x - 3, y) || his(x + 3, y) || his(x, y - 3) || his(x, y + 3)) continue;
      addBin(wide, before.data, (py * W + px) * 4); wideAll += 1;
    }
    const family = new Set<number>([...under].filter(([, b]) => b[3] >= Math.max(4, 0.02 * n)).map(([k]) => k));
    // 1) hues that are a real part of what he marked and at least 2.5 times as common there as around: the thing on its ground
    const special: number[] = []; let specialShare = 0;
    for (const [k, b] of under) { const inShare = b[3] / n, outShare = (wide.get(k)?.[3] ?? 0) / Math.max(1, wideAll); if (inShare >= 0.05 && inShare >= 2.5 * outShare) { special.push(k); specialShare += inShare; } }
    // 2) or nothing stands out (his mark is fully inside one big thing - a dab on a car door): the main hues under the mark
    const main: number[] = []; let cum = 0;
    for (const [k, b] of [...under].sort((p, q) => q[1][3] - p[1][3])) { if (b[3] < 0.06 * n || cum >= 0.9 * n || main.length >= 12) break; main.push(k); cum += b[3]; }
    let pick: { cells: number[]; thing: ReturnType<typeof thingOn> } | null = null;
    for (const cells of [specialShare >= 0.1 ? special : [], cum >= 0.5 * n ? main : []]) {
      if (!cells.length || pick) continue;
      const thing = thingOn(before, new Set(cells), seeds);
      if (thing.count < 30 || (!tint && thing.count > 6 * n + 600)) continue;   // (Remove: far more than he scribbled over = the body itself)
      pick = { cells, thing };
    }
    if (!pick || pick.cells.length > 64) return scribbled();
    // (hues one step from its own that are in no other family under the mark: on another picture the thing may be that little bit off)
    const mineSet = new Set(pick.cells), near1 = new Set<number>();
    for (const c of pick.cells) for (const m of cellsNear(c)) if (!mineSet.has(m) && (wide.get(m)?.[3] ?? 0) <= 0.02 * wideAll && (!family.has(m) || (under.get(m)?.[3] ?? 0) < 0.05 * n)) near1.add(m);
    // (only for a thing that stood out: one found by its main hue - a whole car - keeps strictly to its own hues, or the seats
    // that show when its doors open on a later frame would be taken for it)
    const { thing } = pick, alsoList = pick.cells === special ? [...near1].sort((p, q) => p - q).slice(0, 64) : [];
    return { recolor: { from: [...pick.cells].sort((p, q) => p - q), ...(alsoList.length ? { also: alsoList } : {}), ...(tint ? { shade: true } : {}), to: tint ? to : null, box: [thing.x0, thing.y0, thing.x1 - thing.x0 + 1, thing.y1 - thing.y0 + 1], max: Math.round(thing.count * 2.5) + 400, min: Math.max(12, Math.round(thing.count * 0.12)) }, rest: null };
  }
  if (K < 30 || K < 0.15 * n || own.size > 64 || also.size > 64) return null;
  // (the check on his own picture: taken together, the thing's hues must be (nearly) absent right around what he covered. A part
  // that only looks a little different from what it sits on - a tank's muzzle on its barrel - is not a thing with colours of its
  // own: his change is pasted as he drew it, which is right there.)
  { let inside = 0, beside = 0; for (const c of [...own, ...also]) { inside += under.get(c)?.[3] ?? 0; beside += around.get(c)?.[3] ?? 0; } if (!remove && beside > 0.15 * inside) return null; }
  // where the thing is: the box around its own colours
  let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
  for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) if (cover[y * aw + x]) {
    const px = added.x + x, py = added.y + y; if (!own.has(binOf(before.data, (py * W + px) * 4))) continue;
    if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py;
  }
  // 5) his colour is (nearly) a colour of the drawing around it -> he wanted the thing GONE: closed with the colours around
  const commons = [...around.values()].sort((a, b) => b[3] - a[3]).slice(0, 8);
  const gone = !tint && (remove || commons.some((b) => near(to, 0, meanOf(b)) <= 110));
  // 6) what else he drew: a piece of drawing that touches the thing was part of covering it up (not repeated); one away from it stays
  const rest = new Uint8ClampedArray(added.data), seen = new Uint8Array(aw * ah);
  let left = 0;
  for (let s0 = 0; s0 < aw * ah; s0 += 1) {
    if (seen[s0] || rest[s0 * 4 + 3] < 128) continue;
    const piece: number[] = [], stack = [s0]; let touches = false;
    seen[s0] = 1;
    while (stack.length) {
      const q = stack.pop()!, x = q % aw, y = (q - x) / aw, px = added.x + x, py = added.y + y; piece.push(q);
      if (cover[q] || (px >= cx0 - 16 && px <= cx1 + 16 && py >= cy0 - 16 && py <= cy1 + 16)) touches = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= aw || ny >= ah) continue; const m = ny * aw + nx; if (!seen[m] && rest[m * 4 + 3] >= 128) { seen[m] = 1; stack.push(m); } }
    }
    if (touches) for (const q of piece) rest[q * 4 + 3] = 0; else left += piece.length;
  }
  return { recolor: { from: [...own].sort((p, q) => p - q), ...(also.size ? { also: [...also].sort((p, q) => p - q) } : {}), ...(tint ? { shade: true } : {}), to: gone ? null : to, box: [bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1], max: Math.round(Math.max(K * 3, n * 2.5)) + 400, min: Math.max(12, Math.round(K * 0.12)) }, rest: !remove && left >= 12 ? { x: added.x, y: added.y, w: aw, h: ah, data: rest } : null };
}

// (Arthur, Nov 28 21:17: "the thing I don't like is when it uses my literal drawing. No, the system learns, okay, he wants this
// changed. But instead of using my drawing, it draws it all frame by frame") WHAT HIS PAINT ON ONE PICTURE MEANS. Paint over a
// thing (most of it - rough is fine) = "give THAT THING this colour": on every picture the thing's own pixels get it, in the
// shape it has there. Paint over it in the colour of what lies around it = "take that thing away". Anything else - a few strokes
// ON something bigger, something drawn where nothing was - is a drawing: it is put on the pictures as he drew it.
export type Understood = { kind: "recolour" | "remove"; recolor: FixRecolor; many: number };
/** What his picture says about a thing found by its colours, for the pictures where it looks different (broken, under smoke):
 *  known = every colour the picture has; lined = the thing's own colours end at dark lines there. */
function withKnown(before: FixPicture, rc: FixRecolor): FixRecolor {
  const { width: W, height: H, data } = before, count = new Int32Array(COLOUR_CELLS), own = new Uint8Array(COLOUR_CELLS);
  for (const c of rc.from) own[c] = 1;
  // (Nov 29, his dog: one pass left it half brown) THE WHOLE THING on his picture: from the pixels with its own colours, on
  // through everything that hangs together with them and has ITS KIND of colour - the same hue, lighter, darker, duller (a
  // shaded dog is twenty browns). What lies outside that are the other things.
  const hue = thingHue(rc), part = new Uint8Array(W * H); let size = 0;
  const [kx, ky, kw, kh] = rc.box;
  if (hue) {
    const hu = hue.u, hv = hue.v, rho = hue.rho;
    const kind = (q: number) => { const i = q * 4; if (data[i + 3] <= 128) return false; const r = data[i], g = data[i + 1], b = data[i + 2], S = r + g + b; if (S < 90 || Math.max(r, g, b) - Math.min(r, g, b) < 10) return false; const u = (r - b) / S, v = (2 * g - r - b) / S, m = Math.hypot(u, v); return m > 0 && (u * hu + v * hv) / (m * rho) >= hue.cos; };
    const stack: number[] = [];
    for (let y = Math.max(0, ky); y < Math.min(H, ky + kh); y += 1) for (let x = Math.max(0, kx); x < Math.min(W, kx + kw); x += 1) { const q = y * W + x; if (data[q * 4 + 3] > 128) { const c = colourCell(data, q * 4); if (c >= 0 && own[c]) { part[q] = 1; stack.push(q); } } }
    while (stack.length) {
      const q = stack.pop()!, x = q % W, y = (q - x) / W; size += 1;
      for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (!part[n] && kind(n)) { part[n] = 1; stack.push(n); } }
    }
  }
  // (the colours of the OTHER things: counted outside the thing, and only what is really there - a good patch of it, not the
  // in-between pixels along every soft edge, not a few small details)
  let all = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    if (size ? part[y * W + x] : x >= kx - 8 && x < kx + kw + 8 && y >= ky - 8 && y < ky + kh + 8) continue;
    const i = (y * W + x) * 4; if (data[i + 3] <= 128) continue; all += 1; const c = colourCell(data, i); if (c >= 0) count[c] += 1;
  }
  const few = Math.max(400, Math.round(all * 0.015));   // (400 = every second pixel of a patch 40 x 40)
  const known: number[] = []; for (let c = 0; c < COLOUR_CELLS; c += 1) if (count[c] >= few && !own[c]) known.push(c);
  // (the whole thing can be far more pixels than the part with its own colours: room for it)
  if (size * 3 + 400 > rc.max) rc = { ...rc, max: Math.min(W * H, size * 3 + 400) };
  const dark = (x: number, y: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; return data[i + 3] > 128 && data[i] + data[i + 1] + data[i + 2] < 270; };
  const mine = (x: number, y: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; const i = (y * W + x) * 4; if (data[i + 3] <= 128) return false; const c = colourCell(data, i); return c >= 0 && own[c] === 1; };
  let line = 0, other = 0;
  const [bx, by, bw, bh] = rc.box;
  for (let y = Math.max(0, by); y < Math.min(H, by + bh); y += 1) for (let x = Math.max(0, bx); x < Math.min(W, bx + bw); x += 1) {
    if (!mine(x, y)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (mine(x + dx, y + dy) || x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H) continue;
      if (dark(x + dx, y + dy) || dark(x + 2 * dx, y + 2 * dy) || dark(x + 3 * dx, y + 3 * dy) || dark(x + 4 * dx, y + 4 * dy)) line += 1; else other += 1;
    }
  }
  return { ...rc, ...(known.length <= 800 ? { known } : {}), ...(line >= 0.5 * (line + other) && line > 0 ? { lined: true } : {}) };
}
/** No colour at all (a stick figure's black and grey: 99% of its pixels) - not just dull (a dark green car: a quarter of them). */
const noColour = (d: ArrayLike<number>, i: number): boolean => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) <= 8;
const PLAIN = 0.85;
export function understand(before: FixPicture, added: FixPatch | null, erased: readonly FixMark[] = []): Understood | null {
  if (!added && erased.length) {
    // he RUBBED something OUT (most of a thing): that thing goes, on every picture, in the shape it has there
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const m of erased) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
    const ew = x1 - x0, eh = y1 - y0; if (!(ew > 0 && eh > 0) || ew * eh > 4_000_000) return null;
    const mask = new Uint8Array(ew * eh), data = new Uint8ClampedArray(ew * eh * 4); let onInk = 0;
    for (const m of erased) for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) {
      const q = (m.y - y0 + y) * ew + m.x - x0 + x; if (mask[q]) continue; mask[q] = 1; data[q * 4 + 3] = 255;
      const px = m.x + x, py = m.y + y; if (px >= 0 && py >= 0 && px < before.width && py < before.height && before.data[(py * before.width + px) * 4 + 3] > 128) onInk += 1;
    }
    if (onInk < 40) return null;
    const asGrey = (): Understood | null => { const grey = learnGrey(before, mask, x0, y0, ew, eh); if (!grey) return null; const many = grey.rule.many ?? 1; return { kind: "remove", many, recolor: { from: [], grey: grey.rule, to: null, box: grey.box, max: Math.round((many > 1 ? 1.4 : 1.8) * grey.count) + 200, min: Math.max(12, Math.round((many > 1 ? 0.25 : 0.45) * grey.count)) } }; };
    const asHue = (): Understood | null => {
      let rm: ReturnType<typeof recolorOf> = null;
      try { rm = recolorOf(before, { x: x0, y: y0, w: ew, h: eh, data }, { remove: true }); } catch { rm = null; }
      if (rm && !rm.recolor.mask) { const size = (rm.recolor.max - 400) / 2.5; if (size >= 30 && onInk >= 0.35 * size && size >= 0.3 * onInk) return { kind: "remove", many: 1, recolor: withKnown(before, rm.recolor) }; }
      return null;
    };
    // (a thing with NO colour - a stick figure's black and grey - is found by what it is; a dull but coloured one - a dark green
    // car - by its colour first: that is the cleaner and far quicker way for it)
    // (Nov 29: a grey that only this thing has finds it by its pixels - whatever happens to its shape; black / shared greys: by what it is)
    // (not a whole thing - the tip of a cannon, a window on a wall: that PART goes, where it is on each picture)
    // (Nov 29: "he learns from all the pictures") how light the thing he rubbed out looked: on each picture it is found by that
    const asPart = (): Understood => {
      const lights: number[] = [];
      for (let y = 0; y < eh; y += 1) for (let x = 0; x < ew; x += 1) {
        if (!mask[y * ew + x]) continue; const px = x0 + x, py = y0 + y; if (px < 0 || py < 0 || px >= before.width || py >= before.height) continue;
        const i = (py * before.width + px) * 4, a = before.data[i + 3] / 255; if (before.data[i + 3] <= 24) continue;
        lights.push(((before.data[i] + before.data[i + 1] + before.data[i + 2]) / 3) * a + 255 * (1 - a));
      }
      lights.sort((p, q) => p - q);
      const tone: [number, number] | null = lights.length >= 20 ? [Math.round(lights[Math.floor(lights.length * 0.05)]), Math.round(lights[Math.floor(lights.length * 0.95)])] : null;
      return { kind: "remove", many: 1, recolor: { from: [], mask: markToErase({ x: x0, y: y0, w: ew, h: eh, m: mask }), part: true, ...(tone && tone[1] - tone[0] <= 140 ? { tone } : {}), to: null, box: [x0, y0, ew, eh], max: ew * eh, min: 1 } };
    };
    return asHue() ?? asGrey() ?? asPart();
  }
  if (!added) return null;
  const W = before.width, H = before.height, aw = added.w, ah = added.h;
  // his colour (the most common one he painted with), and how much he painted on what was already drawn
  const bins = new Map<number, Bin>(); let onInk = 0, flat = 0;
  const painted = new Uint8Array(aw * ah);
  for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) {
    const q = (y * aw + x) * 4; if (added.data[q + 3] < 128) continue;
    painted[y * aw + x] = 1;
    const k = (added.data[q] >> 3 << 10) | (added.data[q + 1] >> 3 << 5) | (added.data[q + 2] >> 3), b = bins.get(k) ?? [0, 0, 0, 0]; b[0] += added.data[q]; b[1] += added.data[q + 1]; b[2] += added.data[q + 2]; b[3] += 1; bins.set(k, b);
    const px = added.x + x, py = added.y + y; if (px >= 0 && py >= 0 && px < W && py < H && before.data[(py * W + px) * 4 + 3] > 128) { onInk += 1; if (noColour(before.data, (py * W + px) * 4)) flat += 1; }
  }
  if (onInk < 40) return null;
  let top: Bin = [0, 0, 0, 0]; for (const b of bins.values()) if (b[3] > top[3]) top = b;
  const to = meanOf(top) as [number, number, number];
  // 1) a black / grey thing (no colour of its own): found by what it is
  const asGrey = (): Understood | null => {
    const grey = learnGrey(before, painted, added.x, added.y, aw, ah); if (!grey) return null;
    // (painted in - nearly - the colour of what lies right around it: he wants it to be ONE with that, so exactly that colour)
    const col = grey.around && near(to, 0, grey.around) <= 72 ? grey.around as [number, number, number] : to, many = grey.rule.many ?? 1;
    return { kind: "recolour", many, recolor: { from: [], grey: grey.rule, shade: true, to: col, box: grey.box, max: Math.round((many > 1 ? 1.4 : 1.8) * grey.count) + 200, min: Math.max(12, Math.round((many > 1 ? 0.25 : 0.45) * grey.count)) } };
  };
  const asHue = (): Understood | null => {
    // (Nov 29, his tank: he POURED red into the wall beside a red wall and it was read as "this wall goes") Paint that sits
    // EXACTLY on the thing - a pour of the Fill tool: every painted pixel was the thing's own colour, its windows and lines are
    // left alone - says "this colour for the thing", whatever lies beside it. Covering a thing up to hide it is rough: it goes
    // over its lines and its rim too.
    let exact: ReturnType<typeof recolorOf> = null;
    try { exact = recolorOf(before, added, { recolour: true }); } catch { exact = null; }
    if (exact && !exact.recolor.mask && exact.recolor.to) {
      const own = new Uint8Array(COLOUR_CELLS); for (const c of exact.recolor.from) own[c] = 1; for (const c of exact.recolor.also ?? []) own[c] = 1;
      let on = 0, its = 0;
      for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) { if (!painted[y * aw + x]) continue; const px = added.x + x, py = added.y + y; if (px < 0 || py < 0 || px >= W || py >= H) continue; const i = (py * W + px) * 4; if (before.data[i + 3] <= 128) continue; on += 1; const c = colourCell(before.data, i); if (c >= 0 && own[c]) its += 1; }
      const size = (exact.recolor.max - 400) / 2.5;
      if (on >= 40 && its >= 0.97 * on && size >= 30 && onInk >= 0.35 * size && size >= 0.3 * onInk) return { kind: "recolour", many: 1, recolor: withKnown(before, exact.recolor) };
    }
    // 2) a thing with colours of its own, covered up in the colour around it: it goes (closed with what is around it)
    let gone: ReturnType<typeof recolorOf> = null;
    try { gone = recolorOf(before, added); } catch { gone = null; }
    if (gone && gone.recolor.to === null && !gone.recolor.mask && !gone.rest) return { kind: "remove", many: 1, recolor: withKnown(before, gone.recolor) };
    // 3) ... or given a new colour: its hues stand out from what is around it, and he painted over a good part of it
    let tint: ReturnType<typeof recolorOf> = null;
    try { tint = recolorOf(before, added, { recolour: true }); } catch { tint = null; }
    if (tint && !tint.recolor.mask && tint.recolor.to) {
      const size = (tint.recolor.max - 400) / 2.5;
      // (he painted over a good part of it - and it is a good part of what he painted: a blob over a thin collar AND a lot of the dog
      // around it does not say "the collar")
      if (size >= 30 && onInk >= 0.35 * size && size >= 0.3 * onInk) return { kind: "recolour", many: 1, recolor: withKnown(before, tint.recolor) };
    }
    return null;
  };
  // (no colour at all - a stick figure - : by what it is. Dull but coloured - a dark green car - : by its colour first.)
  // (Nov 29: by its own colours or its own grey first - that holds when the thing bends, breaks or is blown to pieces; a thing
  // with neither - a black stick figure's hand - by what it is)
  const hue = asHue();
  if (!hue) return asGrey();
  // (a grey thing painted in - nearly - the colour of what lies right around it: he wants it to be ONE with that, so exactly that colour)
  if (hue.kind === "recolour" && hue.recolor.to && flat >= PLAIN * onInk) {
    let grey: ReturnType<typeof learnGrey> = null; try { grey = learnGrey(before, painted, added.x, added.y, aw, ah); } catch { grey = null; }
    if (grey?.around && near(to, 0, grey.around) <= 72) hue.recolor.to = grey.around as [number, number, number];
  }
  return hue;
}
