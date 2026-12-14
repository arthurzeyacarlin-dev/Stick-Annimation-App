// (Nov 29 15:47) Multi-Frame learns WHICH THING from the box he puts around it on his frame. Pure pixel work, no AI.
import { alongLine } from "./meansAdd.ts";
import { understand, type FixPicture, type Understood } from "../ai/v1Animator/v1FixFrames.ts";
import type { GreyRule } from "./greyThing.ts";
import { shapeFrom } from "./shapeFollow.ts";
import { seenCopy } from "./seenOnPage.ts";
import { segment, thingOnOwn, toHalf, type HalfMask } from "./pieceTrack.ts";
import { limbOnOwn } from "./limbTrack.ts";
import { paletteOf, thingOwn } from "./labelTrack.ts";

/** (Nov 29 15:47, Arthur: "the box is supposed to be around the thing I want edited... I accidentally did the head, now it needs to
 *  understand it's the torso") WHICH THING, FROM HIS BOX: the change he made (a new colour, or gone) is asked again of the AI's
 *  picture, as if he had made it on everything drawn inside his box - the same understanding as for his paint, so the thing is
 *  then changed in its OWN shape on every frame. null = there is no one thing to make out in that box. */
export function teachFromBox(raw: FixPicture, box: readonly number[], kind: "recolour" | "remove", to: readonly number[] | null): Understood | null {
  const W = raw.width, H = raw.height, seen = seenCopy(raw) as FixPicture;
  const x = Math.max(0, Math.round(box[0])), y = Math.max(0, Math.round(box[1])), w = Math.min(W - x, Math.round(box[2])), h = Math.min(H - y, Math.round(box[3]));
  if (w < 4 || h < 4) return null;
  // (what the thing LIES ON is what fills the box's own edges - sky behind a head, the sea behind a body. Those colours are not the
  // thing: only a thing he put the box around runs across its edge as a small part of it - a neck, a line.)
  const d = seen.data, at = (px: number, py: number) => (py * W + px) * 4, ring: number[][] = [];
  const addRing = (px: number, py: number) => { const i = at(px, py); ring.push([d[i], d[i + 1], d[i + 2]]); };
  for (let xx = 0; xx < w; xx += 1) { addRing(x + xx, y); addRing(x + xx, y + h - 1); }
  for (let yy = 1; yy < h - 1; yy += 1) { addRing(x, y + yy); addRing(x + w - 1, y + yy); }
  const groups: { c: number[]; n: number }[] = [];
  for (const c of ring) { const g = groups.find((q) => Math.abs(q.c[0] - c[0]) + Math.abs(q.c[1] - c[1]) + Math.abs(q.c[2] - c[2]) <= 45); if (g) g.n += 1; else groups.push({ c, n: 1 }); }
  // (black / grey lines running along the box's edge - a torso the box hugs - are never what the thing lies on)
  const lineInk = (c: number[]) => Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) <= 40 && c[0] + c[1] + c[2] <= 3 * 150;
  const around = groups.filter((g) => g.n >= 0.12 * ring.length && !lineInk(g.c)).map((g) => g.c);
  const blank = (i: number) => d[i] + d[i + 1] + d[i + 2] >= 735;   // (the empty page)
  const notAround = (i: number) => !around.some((c) => Math.abs(c[0] - d[i]) + Math.abs(c[1] - d[i + 1]) + Math.abs(c[2] - d[i + 2]) <= 60);
  // (a box that hugs the thing itself - the sea band edge to edge: the thing IS what fills its edges, so nothing else is left)
  let other = 0; for (let yy = 0; yy < h; yy += 2) for (let xx = 0; xx < w; xx += 2) { const i = at(x + xx, y + yy); if (!blank(i) && notAround(i)) other += 1; }
  // (does the box HUG a colour - the sea band, edge to edge - or is that colour only what the thing lies on - the sky around a
  // torso? Told by just OUTSIDE the box: the sky goes on out there, the sea stops at the box. Nov 29 17:00: "anything else in the
  // box is the thing" alone made a box around the sea pick the legs standing in it, and "hardly anything else" made a box around a
  // thin torso turn the whole sky red.)
  let main: number[] | null = null, mainN = 0;
  for (const c of around) { let k = 0; for (let yy = 0; yy < h; yy += 3) for (let xx = 0; xx < w; xx += 3) { const i = at(x + xx, y + yy); if (Math.abs(c[0] - d[i]) + Math.abs(c[1] - d[i + 1]) + Math.abs(c[2] - d[i + 2]) <= 60) k += 1; } if (k > mainN) { mainN = k; main = c; } }
  let outN = 0, outSame = 0;
  if (main) {
    const m0 = main, G = 12, look = (px: number, py: number) => { if (px < 0 || py < 0 || px >= W || py >= H) { outN += 1; return; } const i = at(px, py); outN += 1; if (!blank(i) && Math.abs(m0[0] - d[i]) + Math.abs(m0[1] - d[i + 1]) + Math.abs(m0[2] - d[i + 2]) <= 60) outSame += 1; };
    for (let xx = -G; xx < w + G; xx += 2) { look(x + xx, y - G); look(x + xx, y + h - 1 + G); }
    for (let yy = 0; yy < h; yy += 2) { look(x - G, y + yy); look(x + w - 1 + G, y + yy); }
  }
  // (a box on plain sky - nothing else in it, the sky going on outside: nothing to learn, never "the sky")
  const hugs = main !== null && outN > 0 && outSame < 0.5 * outN;
  const ink = (px: number, py: number) => { const i = at(px, py); return !blank(i) && (hugs || notAround(i)); };
  let n = 0, ix0 = Infinity, iy0 = Infinity, ix1 = -Infinity, iy1 = -Infinity;
  for (let yy = 0; yy < h; yy += 2) for (let xx = 0; xx < w; xx += 2) if (ink(x + xx, y + yy)) { ix0 = Math.min(ix0, xx); iy0 = Math.min(iy0, yy); ix1 = Math.max(ix1, xx); iy1 = Math.max(iy1, yy); }
  // (what was learned must be the thing in his box, not a scrap of it - a thin line joined to the rest of a figure can't be picked
  // out by itself: then nothing is learned, rather than a change that leaves most frames as they were)
  // (Nov 29 16:53) a THIN black or grey thing joined to the rest of the drawing - a stick figure's body, an arm - is no thick shape
  // to be made out: then the thing is what is of its brightness INSIDE HIS BOX, on every frame, the box following the drawing
  // (greyThing.ts, region). Only when what is in his box really is such a line (most of it black / grey, nothing coloured).
  const line = (): Understood | null => {
    let dark = 0, all = 0, sum = 0, top = 0, bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) {
      if (!ink(x + xx, y + yy)) continue; all += 1;
      const i = at(x + xx, y + yy), r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.max(r, g, b) - Math.min(r, g, b) > 40 || r + g + b > 3 * 150) continue;
      dark += 1; const L = (r + g + b) / 3; sum += L; if (L > top) top = L;
      bx0 = Math.min(bx0, xx); by0 = Math.min(by0, yy); bx1 = Math.max(bx1, xx); by1 = Math.max(by1, yy);
    }
    if (dark < 30 || dark < 0.15 * all) return null;   // (other colours in the box - the sea behind the legs - are simply left alone)
    // (mostly ONE big filled shape - a head, with the tip of an arm in the box: that shape is the thing, learned as a shape so it is
    // followed and coloured whole on every frame, not only the part of it that is inside the box)
    if (kind === "recolour" && to) {
      const isDark = (xx: number, yy: number) => { if (!ink(x + xx, y + yy)) return false; const i = at(x + xx, y + yy), r = d[i], g = d[i + 1], b = d[i + 2]; return Math.max(r, g, b) - Math.min(r, g, b) <= 40 && r + g + b <= 3 * 150; };
      const R = 6, S = new Int32Array((w + 1) * (h + 1));
      for (let yy = 0; yy < h; yy += 1) { let row = 0; for (let xx = 0; xx < w; xx += 1) { row += isDark(xx, yy) ? 1 : 0; S[(yy + 1) * (w + 1) + xx + 1] = S[yy * (w + 1) + xx + 1] + row; } }
      const blob = new Uint8Array(w * h); let n2 = 0;
      for (let yy = R; yy < h - R; yy += 1) for (let xx = R; xx < w - R; xx += 1) if (S[(yy + R + 1) * (w + 1) + xx + R + 1] - S[(yy - R) * (w + 1) + xx + R + 1] - S[(yy + R + 1) * (w + 1) + xx - R] + S[(yy - R) * (w + 1) + xx - R] === (2 * R + 1) * (2 * R + 1))
        for (let dy = -R - 2; dy <= R + 2; dy += 1) for (let dx = -R - 2; dx <= R + 2; dx += 1) { const X = xx + dx, Y = yy + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && !blob[Y * w + X] && isDark(X, Y)) { blob[Y * w + X] = 1; n2 += 1; } }
      if (n2 >= 0.5 * dark) {
        const data = new Uint8ClampedArray(w * h * 4); for (let q = 0; q < w * h; q += 1) if (blob[q]) { data[q * 4] = to[0]; data[q * 4 + 1] = to[1]; data[q * 4 + 2] = to[2]; data[q * 4 + 3] = 255; }
        try { const u = understand(seen, { x, y, w, h, data }, []); if (u && u.kind === "recolour") return u; } catch { /* the line below */ }
      }
    }
    // (Nov 29 18:10) the line(s) in his box, learned as a SHAPE: followed on every frame by that shape (shapeFollow.ts)
    { const isLine = (X: number, Y: number) => { const xx = X - x, yy = Y - y; if (xx < 0 || yy < 0 || xx >= w || yy >= h || !ink(X, Y)) return false; const i = at(X, Y), r = d[i], g = d[i + 1], b = d[i + 2]; return Math.max(r, g, b) - Math.min(r, g, b) <= 40 && r + g + b <= 3 * 150; };
      const u = shapeRecipe(raw, null, [], { x, y, w, h, on: isLine });
      if (u) return { ...u, kind, recolor: { ...u.recolor, to: kind === "recolour" ? [to![0], to![1], to![2]] as [number, number, number] : null } } as Understood; }
    const rule: GreyRule = { lo: 0, hi: Math.min(150, Math.round(top) + 20), neck: 1, ref: Math.round(sum / dark), unit: dark, region: true };
    const box: [number, number, number, number] = [x, y, w, h];
    return { kind, many: 1, recolor: { from: [], grey: rule, shade: true, to: kind === "recolour" ? [to![0], to![1], to![2]] as [number, number, number] : null, box, max: Math.round(2.5 * dark) + 200, min: Math.max(12, Math.round(0.3 * dark)) } } as Understood;
  };
  const whole = (u: Understood | null) => { if (!u) return null; const b = u.recolor.box, inkArea = Math.max(1, (ix1 - ix0 + 2) * (iy1 - iy0 + 2)); return b[2] * b[3] >= 0.15 * inkArea ? u : null; };
  // (Nov 29 17:08: what is in his box - besides what it lies on - is black / grey LINES and shapes: then it is never asked as a
  // colour (the general understanding once took the red sky behind a torso). Straight to the black shape / thin line.)
  { let dk = 0, an = 0; for (let yy = 0; yy < h; yy += 2) for (let xx = 0; xx < w; xx += 2) { if (!ink(x + xx, y + yy)) continue; an += 1; const i = at(x + xx, y + yy), r = d[i], g = d[i + 1], b = d[i + 2]; if (Math.max(r, g, b) - Math.min(r, g, b) <= 40 && r + g + b <= 3 * 150) dk += 1; }
    if (an >= 8 && dk >= 0.7 * an) return line(); }
  if (kind === "recolour") {
    if (!to) return null;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) if (ink(x + xx, y + yy)) { const q = (yy * w + xx) * 4; data[q] = to[0]; data[q + 1] = to[1]; data[q + 2] = to[2]; data[q + 3] = 255; n += 1; }
    if (n < 20) return null;
    try { const u = understand(seen, { x, y, w, h, data }, []); return (u && u.kind === "recolour" ? whole(u) : null) ?? line(); } catch { return line(); }
  }
  const m = new Uint8Array(w * h);
  for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) if (ink(x + xx, y + yy)) { m[yy * w + xx] = 1; n += 1; }
  if (n < 20) return null;
  try { const u = understand(seen, null, [{ x, y, w, h, m }]); return (u && u.kind === "remove" ? whole(u) : null) ?? line(); } catch { return line(); }
}

/** (Nov 29 18:10, Arthur: "when I draw over something that already exists, Multi-Frame catches that exact thing, and sees the edit")
 *  THE THING FROM HIS CHANGE: the lines of the AI's drawing his paint covered (or his eraser took), learned as a SHAPE - found on
 *  every frame by that shape and changed there in its own pixels (shapeFollow.ts). Never his drawing. null = his change did not
 *  touch any lines of the drawing (new paint on empty page). */
export function shapeRecipe(raw: FixPicture, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> } | null, erased: readonly { x: number; y: number; w: number; h: number; m: Uint8Array }[], touchedIn?: { x: number; y: number; w: number; h: number; on: (x: number, y: number) => boolean }, colourPatch = false): Understood | null {
  // (a coloured thing he painted over: its connected colour patch, followed by its outline - only when asked: not proven yet)
  if (!touchedIn && colourPatch) { let a: Understood | null = null; try { a = areaRecipe(raw, added, erased); } catch { a = null; } if (a) return a; }
  const seen = seenCopy(raw) as FixPicture, W = seen.width, H = seen.height, d = seen.data;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const marks: { x: number; y: number; w: number; h: number; on: (x: number, y: number) => boolean }[] = [];
  if (touchedIn) marks.push(touchedIn);
  if (added) marks.push({ x: added.x, y: added.y, w: added.w, h: added.h, on: (x, y) => { const X = x - added.x, Y = y - added.y; return X >= 0 && Y >= 0 && X < added.w && Y < added.h && added.data[(Y * added.w + X) * 4 + 3] > 8; } });
  for (const e of erased) marks.push({ x: e.x, y: e.y, w: e.w, h: e.h, on: (x, y) => { const X = x - e.x, Y = y - e.y; return X >= 0 && Y >= 0 && X < e.w && Y < e.h && e.m[Y * e.w + X] === 1; } });
  if (!marks.length) return null;
  for (const m of marks) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w - 1); y1 = Math.max(y1, m.y + m.h - 1); }
  // (a line right under the edge of his paint is covered too: 3 pixels around what he painted)
  const R = touchedIn ? 0 : 3;
  const touched = (x: number, y: number) => { for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) for (const m of marks) if (m.on(x + dx, y + dy)) return true; return false; };
  // how light the thing's lines are: the ink under his change (not the page, not a colour)
  const ls: number[] = [];
  for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y += 2) for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x += 2) {
    if (!touched(x, y)) continue; const i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
    if (r + g + b >= 720 || Math.max(r, g, b) - Math.min(r, g, b) > 40) continue; ls.push((r + g + b) / 3);
  }
  if (ls.length < 15) return null;
  ls.sort((p, q) => p - q);
  const hi = Math.min(235, Math.round(ls[Math.floor(ls.length * 0.9)] + 20)), rule = { lo: 0, hi };
  // (Nov 29 19:15, the extra arm) what he RUBBED OUT: a line that runs right through where he rubbed and goes on out on both sides -
  // the neck his eraser crossed - is something he rubbed across, not the thing (it stays on every frame while the arm swings). The
  // first pixel past the rubbed area up and down (or left and right) is ink on both sides: that pixel is left out of the thing.
  const ink = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const i = (Y * W + X) * 4; return d[i + 3] > 128 && d[i] + d[i + 1] + d[i + 2] <= 3 * hi && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) <= 40; };
  const past = (X: number, Y: number, dx: number, dy: number) => { for (let k = 1; k <= 40; k += 1) { const XX = X + dx * k, YY = Y + dy * k; if (!touched(XX, YY)) return ink(XX, YY); } return false; };
  const through = (X: number, Y: number) => (past(X, Y, 0, -1) && past(X, Y, 0, 1)) || (past(X, Y, -1, 0) && past(X, Y, 1, 0));
  const thing = !added && erased.length && !touchedIn ? (x: number, y: number) => touched(x, y) && !through(x, y) : touched;
  const sh = shapeFrom(seen, thing, x0 - R, y0 - R, x1 + R, y1 + R, rule, 1500);
  if (!sh) return null;
  const ept = Array.from(sh.ept.subarray(0, Math.min(sh.ept.length, 3000)));
  let ref = 0; for (const v of sh.lum) ref += v; ref = Math.round(ref / Math.max(1, sh.lum.length));
  const grey: GreyRule = { lo: 0, hi, neck: 1, ref, unit: sh.count, region: true };
  const to = added ? colourOf(added) : null;
  if (added && !to) return null;
  // (Nov 29 20:45) a GREY paint that is a mix of the line's black and what is around it: the line is made more see-through
  let fade: number | null = null;
  if (to && Math.max(...to) - Math.min(...to) <= 30) {
    const bins = new Map<number, number[]>(); let top: number[] | null = null;
    for (let y = Math.max(0, y0 - 14); y <= Math.min(H - 1, y1 + 14); y += 3) for (let x = Math.max(0, x0 - 14); x <= Math.min(W - 1, x1 + 14); x += 3) {
      if (touched(x, y)) continue; const i = (y * W + x) * 4, page = d[i + 3] < 128, r = page ? 255 : d[i], g = page ? 255 : d[i + 1], b = page ? 255 : d[i + 2];   // (the see-through page looks white)
      if (r + g + b <= 3 * hi && Math.max(r, g, b) - Math.min(r, g, b) <= 40) continue;   // (its own ink, other lines)
      const k = (r >> 5 << 6) | (g >> 5 << 3) | (b >> 5), bb = bins.get(k) ?? [0, 0, 0, 0]; bb[0] += r; bb[1] += g; bb[2] += b; bb[3] += 1; bins.set(k, bb); if (!top || bb[3] > top[3]) top = bb;
    }
    if (top) fade = fadeOf([ref, ref, ref], to, [top[0] / top[3], top[1] / top[3], top[2] / top[3]]);
  }
  return { kind: added ? "recolour" : "remove", many: 1, recolor: { from: [], grey, shade: true, to, ...(fade ? { fade } : {}), box: sh.box, max: Math.round(2.5 * sh.count) + 400, min: Math.max(12, Math.round(0.25 * sh.count)), shape: { pts: Array.from(sh.pts, (v) => Math.round(v)), ept: ept.map((v) => Math.round(v)), lum: Array.from(sh.lum), count: sh.count } } } as Understood;
}
/** the colour he painted most */
function colourOf(p: { w: number; h: number; data: ArrayLike<number> }): [number, number, number] | null {
  const bins = new Map<number, number[]>(); let best: number[] | null = null;
  for (let q = 0; q < p.w * p.h * 4; q += 4) { if (p.data[q + 3] < 128) continue; const k = (p.data[q] >> 4 << 8) | (p.data[q + 1] >> 4 << 4) | (p.data[q + 2] >> 4), b = bins.get(k) ?? [0, 0, 0, 0]; b[0] += p.data[q]; b[1] += p.data[q + 1]; b[2] += p.data[q + 2]; b[3] += 1; bins.set(k, b); if (!best || b[3] > best[3]) best = b; }
  return best && best[3] >= 8 ? [Math.round(best[0] / best[3]), Math.round(best[1] / best[3]), Math.round(best[2] / best[3])] : null;
}

/** (Nov 29 18:25) A COLOURED thing he painted over - a green dragon, a red car: the thing is the connected patch of the colour under his
 *  paint (it stops at the thing's own outline: the grass beside the dragon is not the dragon), followed on every frame by the outline
 *  right round it, and changed there only in its own colours (shapeFollow.ts areaPixels / paintArea). null = his paint is not mostly
 *  on a colour. */
export function areaRecipe(raw: FixPicture, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> } | null, erased: readonly { x: number; y: number; w: number; h: number; m: Uint8Array }[]): Understood | null {
  const seen = seenCopy(raw) as FixPicture, W = seen.width, H = seen.height, d = seen.data;
  const on: number[] = [];
  const take = (X: number, Y: number) => { if (X >= 0 && Y >= 0 && X < W && Y < H) on.push(Y * W + X); };
  if (added) for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) if (added.data[(y * added.w + x) * 4 + 3] > 8) take(added.x + x, added.y + y);
  for (const e of erased) for (let y = 0; y < e.h; y += 1) for (let x = 0; x < e.w; x += 1) if (e.m[y * e.w + x]) take(e.x + x, e.y + y);
  if (on.length < 30) return null;
  // (Nov 29 22:20) a hand spills past the thing's edge: the thing's colours are read from the INSIDE of his stroke (8 pixels in from
  // its edge) - the grass his brush ran onto at the edge is not the dragon
  { const set = new Set(on), inner = on.filter((q) => { const x = q % W, y = (q / W) | 0; for (let k = 1; k <= 8; k += 1) { if (!set.has(y * W + x + k) || !set.has(y * W + x - k) || !set.has((y + k) * W + x) || !set.has((y - k) * W + x)) return false; } return true; });
    if (inner.length >= Math.max(30, 0.2 * on.length)) { on.length = 0; for (const q of inner) on.push(q); } }
  const sat = (i: number) => Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
  let coloured = 0; for (const q of on) if (sat(q * 4) > 40 && d[q * 4] + d[q * 4 + 1] + d[q * 4 + 2] < 720) coloured += 1;
  if (coloured < 0.5 * on.length) return null;
  // the seeds: painted spots on a colour; the patch grows over neighbours of nearly the same colour, within reach of his paint
  let px0 = W, py0 = H, px1 = 0, py1 = 0; for (const q of on) { const x = q % W, y = (q / W) | 0; if (x < px0) px0 = x; if (x > px1) px1 = x; if (y < py0) py0 = y; if (y > py1) py1 = y; }
  const padX = Math.round((px1 - px0) * 0.5) + 20, padY = Math.round((py1 - py0) * 0.5) + 20, bx0 = Math.max(0, px0 - padX), by0 = Math.max(0, py0 - padY), bx1 = Math.min(W - 1, px1 + padX), by1 = Math.min(H - 1, py1 + padY);
  const inR = new Uint8Array(W * H), stack: number[] = [];
  let sr = 0, sg = 0, sb = 0, sn = 0;
  for (const q of on) { const i = q * 4; if (sat(i) > 40 && d[i] + d[i + 1] + d[i + 2] < 720) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; sn += 1; if (!inR[q]) { inR[q] = 1; stack.push(q); } } }
  const mr = sr / sn, mg = sg / sn, mb = sb / sn, mL = (mr + mg + mb) / 3;
  // (the colours that were under his paint, in small steps)
  const seenCols = new Set<number>(); for (const q of on) { const i = q * 4; seenCols.add((d[i] >> 4 << 8) | (d[i + 1] >> 4 << 4) | (d[i + 2] >> 4)); }
  const underPaint = (r: number, g: number, b: number) => { const R = r >> 4, G = g >> 4, B = b >> 4; for (let dr = -1; dr <= 1; dr += 1) for (let dg = -1; dg <= 1; dg += 1) for (let db = -1; db <= 1; db += 1) { const rr = R + dr, gg = G + dg, bb = B + db; if (rr < 0 || gg < 0 || bb < 0 || rr > 15 || gg > 15 || bb > 15) continue; if (seenCols.has((rr << 8) | (gg << 4) | bb)) return true; } return false; };
  // (it grows only a short way past where he painted - 25 pixels - so it never runs off into the grass the dragon stands on)
  const painted = new Uint8Array(W * H); for (const q of on) painted[q] = 1;
  const grown = new Int16Array(W * H).fill(-1); for (const q of stack) grown[q] = 0;
  while (stack.length) {
    const q = stack.pop()!, x = q % W, y = (q / W) | 0, i = q * 4;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const X = x + dx, Y = y + dy; if (X < bx0 || Y < by0 || X > bx1 || Y > by1) continue; const k = Y * W + X; if (inR[k]) continue; const j = k * 4;
      if (Math.abs(d[j] - d[i]) + Math.abs(d[j + 1] - d[i + 1]) + Math.abs(d[j + 2] - d[i + 2]) > 45) continue;   // (an edge: the outline, another thing)
      if (Math.abs(d[j] - mr) + Math.abs(d[j + 1] - mg) + Math.abs(d[j + 2] - mb) > 110) continue;             // (drifted far from his thing's colour)
      if (!underPaint(d[j], d[j + 1], d[j + 2])) continue;                                                     // (only colours he painted over: the sky beside the sea he painted is not the sea)
      if ((d[j] + d[j + 1] + d[j + 2]) / 3 < 0.4 * mL) continue;                                              // (its dark outline is a wall)
      const g = painted[k] ? 0 : grown[q] + 1; if (g > 25) continue;
      grown[k] = g; inR[k] = 1; stack.push(k);
    }
  }
  const area: number[] = [], edge: number[] = [], lums: number[] = [];
  let rx0 = W, ry0 = H, rx1 = 0, ry1 = 0, rn = 0; const bins = new Map<number, number[]>(); let lsum = 0;
  for (let y = by0; y <= by1; y += 1) for (let x = bx0; x <= bx1; x += 1) if (inR[y * W + x]) { rn += 1; if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (y < ry0) ry0 = y; if (y > ry1) ry1 = y; const i = (y * W + x) * 4; lsum += (d[i] + d[i + 1] + d[i + 2]) / 3; const key = (d[i] >> 5 << 6) | (d[i + 1] >> 5 << 3) | (d[i + 2] >> 5), b = bins.get(key) ?? [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3] += 1; bins.set(key, b); }
  if (rn < 200) return null;
  // (its area points on an even grid - one every `step` pixels across and down - so each point stands for the square around it)
  const cx = (rx0 + rx1) / 2, cy = (ry0 + ry1) / 2, step = Math.max(1, Math.ceil(Math.sqrt(rn / 1500)));
  for (let y = ry0; y <= ry1; y += step) for (let x = rx0; x <= rx1; x += step) if (inR[y * W + x]) area.push(x - cx, y - cy);
  // the outline right round it: dark ink within 3 pixels of the patch (what it is followed by)
  const dark = (X: number, Y: number) => { const i = (Y * W + X) * 4; return d[i] + d[i + 1] + d[i + 2] < 3 * 110 && sat(i) < 60; };
  const edgeList: number[] = [];
  for (let y = Math.max(0, ry0 - 3); y <= Math.min(H - 1, ry1 + 3); y += 1) for (let x = Math.max(0, rx0 - 3); x <= Math.min(W - 1, rx1 + 3); x += 1) {
    if (inR[y * W + x] || !dark(x, y)) continue; let near = false;
    for (let dy = -3; dy <= 3 && !near; dy += 1) for (let dx = -3; dx <= 3 && !near; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && inR[Y * W + X]) near = true; }
    if (near) edgeList.push(x, y);
  }
  const en = edgeList.length / 2; if (en < 40) return null;
  const es = Math.max(1, Math.ceil(en / 1500));
  for (let e = 0; e < en; e += es) { const x = edgeList[2 * e], y = edgeList[2 * e + 1], i = (y * W + x) * 4; edge.push(Math.round(x - cx), Math.round(y - cy)); lums.push(Math.round((d[i] + d[i + 1] + d[i + 2]) / 3)); }
  // (Nov 29 18:35) THE PIECES: the patch cut into a few nearly-rigid pieces (body, wings, tail, head...) by where its pixels lie
  const pieceList: { pts: number[]; area: number[]; cx: number; cy: number; count: number; areaCount: number }[] = [];
  {
    const K = Math.max(3, Math.min(8, Math.round(rn / 6000)));
    const sample: number[] = []; const sst = Math.max(1, Math.ceil(rn / 6000)); let kk = 0;
    for (let y = ry0; y <= ry1; y += 1) for (let x = rx0; x <= rx1; x += 1) if (inR[y * W + x] && kk++ % sst === 0) sample.push(x, y);
    const ns = sample.length / 2, ctr: number[] = [];
    for (let c = 0; c < K; c += 1) { const j = Math.floor(((c + 0.5) / K) * ns); ctr.push(sample[2 * j], sample[2 * j + 1]); }
    const lab = new Int32Array(ns);
    for (let it = 0; it < 8; it += 1) {
      const acc = new Float64Array(3 * K);
      for (let j = 0; j < ns; j += 1) { let b = 0, bd = Infinity; for (let c = 0; c < K; c += 1) { const dd = (sample[2 * j] - ctr[2 * c]) ** 2 + (sample[2 * j + 1] - ctr[2 * c + 1]) ** 2; if (dd < bd) { bd = dd; b = c; } } lab[j] = b; acc[3 * b] += sample[2 * j]; acc[3 * b + 1] += sample[2 * j + 1]; acc[3 * b + 2] += 1; }
      for (let c = 0; c < K; c += 1) if (acc[3 * c + 2]) { ctr[2 * c] = acc[3 * c] / acc[3 * c + 2]; ctr[2 * c + 1] = acc[3 * c + 1] / acc[3 * c + 2]; }
    }
    const nearest = (x: number, y: number) => { let b = 0, bd = Infinity; for (let c = 0; c < K; c += 1) { const dd = (x - ctr[2 * c]) ** 2 + (y - ctr[2 * c + 1]) ** 2; if (dd < bd) { bd = dd; b = c; } } return b; };
    const pa: number[][] = Array.from({ length: K }, () => []), pe: number[][] = Array.from({ length: K }, () => []), pn = new Array(K).fill(0);
    for (let y = ry0; y <= ry1; y += 1) for (let x = rx0; x <= rx1; x += 1) if (inR[y * W + x]) { const c = nearest(x, y); pn[c] += 1; pa[c].push(x, y); }
    for (let e = 0; e < en; e += 1) { const x = edgeList[2 * e], y = edgeList[2 * e + 1]; pe[nearest(x, y)].push(x, y); }
    for (let c = 0; c < K; c += 1) {
      if (pn[c] < 50) continue;
      const pcx = ctr[2 * c], pcy = ctr[2 * c + 1], ast = Math.max(1, Math.ceil(Math.sqrt(pn[c] / 400))), est = Math.max(1, Math.ceil(pe[c].length / 2 / 400));
      const area2: number[] = [], pts2: number[] = [];
      for (let j = 0; j < pa[c].length / 2; j += 1) { const x = pa[c][2 * j], y = pa[c][2 * j + 1]; if ((x - rx0) % ast === 0 && (y - ry0) % ast === 0) area2.push(Math.round(x - pcx), Math.round(y - pcy)); }
      for (let j = 0; j < pe[c].length / 2; j += est) pts2.push(Math.round(pe[c][2 * j] - pcx), Math.round(pe[c][2 * j + 1] - pcy));
      pieceList.push({ pts: pts2, area: area2, cx: Math.round(pcx - cx), cy: Math.round(pcy - cy), count: pe[c].length / 2, areaCount: pn[c] });
    }
  }
  const cols = [...bins.values()].sort((p, q) => q[3] - p[3]).slice(0, 16).filter((b) => b[3] >= 0.004 * rn).flatMap((b) => [Math.round(b[0] / b[3]), Math.round(b[1] / b[3]), Math.round(b[2] / b[3])]);
  // (Nov 29 19:00) THE COLOURS RIGHT AROUND IT on his frame - the bush behind the dragon, the grass under it: a pixel is the thing's
  // colour only when it is nearer the thing's colours than these (a pale green of the dragon is close to the bush, the bush is nearer
  // the bush). Read 4 to 40 pixels outside it; a colour that is the thing's own colour too is left out.
  const outCols: number[] = [];
  {
    const P = 40, ox0 = Math.max(0, rx0 - P), oy0 = Math.max(0, ry0 - P), ox1 = Math.min(W - 1, rx1 + P), oy1 = Math.min(H - 1, ry1 + P), ow = ox1 - ox0 + 1, oh = oy1 - oy0 + 1;
    // (inR grown by 4 pixels, across then down)
    const a = new Uint8Array(ow * oh), b2 = new Uint8Array(ow * oh), R = 4;
    for (let y = 0; y < oh; y += 1) for (let x = 0; x < ow; x += 1) if (inR[(oy0 + y) * W + ox0 + x]) for (let dx = -R; dx <= R; dx += 1) { const xx = x + dx; if (xx >= 0 && xx < ow) a[y * ow + xx] = 1; }
    for (let y = 0; y < oh; y += 1) for (let x = 0; x < ow; x += 1) if (a[y * ow + x]) for (let dy = -R; dy <= R; dy += 1) { const yy = y + dy; if (yy >= 0 && yy < oh) b2[yy * ow + x] = 1; }
    const ob = new Map<number, number[]>(); let on2 = 0;
    for (let y = 0; y < oh; y += 2) for (let x = 0; x < ow; x += 2) {
      if (b2[y * ow + x]) continue; const i = ((oy0 + y) * W + ox0 + x) * 4; if ((d[i] + d[i + 1] + d[i + 2]) / 3 < 50) continue;
      const key = (d[i] >> 5 << 6) | (d[i + 1] >> 5 << 3) | (d[i + 2] >> 5), bb = ob.get(key) ?? [0, 0, 0, 0]; bb[0] += d[i]; bb[1] += d[i + 1]; bb[2] += d[i + 2]; bb[3] += 1; ob.set(key, bb); on2 += 1;
    }
    const nc = cols.length / 3;
    for (const bb of [...ob.values()].sort((p, q) => q[3] - p[3]).slice(0, 16)) {
      if (bb[3] < 0.01 * on2) continue;
      const r = Math.round(bb[0] / bb[3]), g = Math.round(bb[1] / bb[3]), bl = Math.round(bb[2] / bb[3]);
      let near = Infinity; for (let c = 0; c < nc; c += 1) near = Math.min(near, Math.abs(r - cols[3 * c]) + Math.abs(g - cols[3 * c + 1]) + Math.abs(bl - cols[3 * c + 2]));
      if (near >= 25) outCols.push(r, g, bl);
    }
  }
  const to = added ? (() => { const bs = new Map<number, number[]>(); let best: number[] | null = null; for (let q = 0; q < added.w * added.h * 4; q += 4) { if (added.data[q + 3] < 128) continue; const key = (added.data[q] >> 4 << 8) | (added.data[q + 1] >> 4 << 4) | (added.data[q + 2] >> 4), b = bs.get(key) ?? [0, 0, 0, 0]; b[0] += added.data[q]; b[1] += added.data[q + 1]; b[2] += added.data[q + 2]; b[3] += 1; bs.set(key, b); if (!best || b[3] > best[3]) best = b; } return best ? [Math.round(best[0] / best[3]), Math.round(best[1] / best[3]), Math.round(best[2] / best[3])] as [number, number, number] : null; })() : null;
  if (added && !to) return null;
  const grey: GreyRule = { lo: 0, hi: 110, neck: 1, ref: Math.round(lsum / rn), unit: en, region: true };
  const fade = to ? fadeOf([mr, mg, mb], to, outCols) : null;
  return { kind: added ? "recolour" : "remove", many: 1, recolor: { from: [], grey, shade: true, to, ...(fade ? { fade } : {}), box: [rx0, ry0, rx1 - rx0 + 1, ry1 - ry0 + 1], max: Math.round(3 * rn) + 400, min: Math.max(30, Math.round(0.15 * rn)), shape: { pts: edge, ept: [], lum: lums, count: en, area: area.map((v) => Math.round(v)), cols, ...(outCols.length ? { outCols } : {}), mid: Math.round(lsum / rn), areaCount: rn, pieces: pieceList } } } as Understood;
}

/** (Nov 29 20:45, Arthur: "more transparent") Is his paint colour P a MIX of the thing's colour T and a colour right around it (what
 *  shows through when it is see-through)? -> how see-through (0..1), or null when P is a colour of its own (a recolour). */
export function fadeOf(T: readonly number[], P: readonly number[], around: readonly number[]): number | null {
  let best: number | null = null, bestOff = Infinity;
  for (let k = 0; k + 2 < around.length; k += 3) {
    const v = [around[k] - T[0], around[k + 1] - T[1], around[k + 2] - T[2]], L2 = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    if (L2 < 60 * 60) continue;   // (too near the thing's own colour to tell a mix from a shade)
    const t = ((P[0] - T[0]) * v[0] + (P[1] - T[1]) * v[1] + (P[2] - T[2]) * v[2]) / L2;
    if (t < 0.12 || t > 0.9) continue;
    const off = Math.hypot(P[0] - T[0] - t * v[0], P[1] - T[1] - t * v[1], P[2] - T[2] - t * v[2]);
    if (off > Math.max(18, 0.12 * Math.sqrt(L2)) || off >= bestOff) continue;
    bestOff = off; best = Math.round(t * 100) / 100;
  }
  return best;
}

/** (Nov 29 20:45, Arthur: "a bit larger") HE MADE THE THING BIGGER - Lasso round it, a corner pulled out: what he put down is the AI's
 *  own picture, s times bigger around a point of the changed area (a corner, an edge's middle, or the middle). Learned: which thing
 *  (what was inside, less what it lay on) and how much bigger around which point of it. Never his pixels. null = not that. */
export function growRecipe(raw: FixPicture, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> } | null): Understood | null {
  if (!added) return null;
  const seen = seenCopy(raw) as FixPicture, W = seen.width, H = seen.height, sd = seen.data;
  // (everything as it LOOKS on the white page: the see-through page is white, not black)
  const d = new Uint8ClampedArray(W * H * 4); for (let q = 0; q < W * H * 4; q += 4) { const a = sd[q + 3]; for (let c = 0; c < 3; c += 1) d[q + c] = (sd[q + c] * a) / 255 + 255 - a; d[q + 3] = 255; }
  const ch: number[] = [], col: number[] = []; let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) {
    const q = (y * added.w + x) * 4; if (added.data[q + 3] < 128) continue;
    const X = added.x + x, Y = added.y + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const i = (Y * W + X) * 4, aa = added.data[q + 3], r = (added.data[q] * aa) / 255 + 255 - aa, g = (added.data[q + 1] * aa) / 255 + 255 - aa, b = (added.data[q + 2] * aa) / 255 + 255 - aa;
    if (Math.abs(r - d[i]) + Math.abs(g - d[i + 1]) + Math.abs(b - d[i + 2]) <= 60) continue;
    ch.push(X, Y); col.push(r, g, b); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
  }
  const n = ch.length / 2; if (n < 150) return null;
  const st = Math.max(1, Math.floor(n / 2500)), bw = x1 - x0 + 1, bh = y1 - y0 + 1, after = new Map<number, number>();
  for (let k = 0; k < n; k += 1) after.set(ch[2 * k + 1] * W + ch[2 * k], k);
  const err = (k: number, sx: number, sy: number) => {
    let e = Infinity; const rx = Math.round(sx), ry = Math.round(sy);
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = rx + dx, Y = ry + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = (Y * W + X) * 4, v = Math.abs(col[3 * k] - d[i]) + Math.abs(col[3 * k + 1] - d[i + 1]) + Math.abs(col[3 * k + 2] - d[i + 2]); if (v < e) e = v; }
    return e;
  };
  let best = { score: 0, s: 1, Ax: 0, Ay: 0 };
  for (const fx of [0, 0.5, 1]) for (const fy of [0, 0.5, 1]) {
    const Ax = x0 + fx * (bw - 1), Ay = y0 + fy * (bh - 1);
    for (let s = 1.04; s <= 2.6; s += 0.02) {
      let good = 0, all = 0;
      for (let k = 0; k < n; k += st) { all += 1; if (err(k, Ax + (ch[2 * k] - Ax) / s, Ay + (ch[2 * k + 1] - Ay) / s) < 45) good += 1; if (all === 300 && good < 0.5 * all) break; }
      const prec = good / Math.max(1, all); if (prec < 0.75) continue;
      // (and the other way round: where the drawing made bigger puts ink somewhere new, his frame has it there - paint has not)
      let want = 0, got = 0;
      for (let yy = y0; yy <= y1; yy += 4) for (let xx = x0; xx <= x1; xx += 4) {
        const sx = Math.round(Ax + (xx - Ax) / s), sy = Math.round(Ay + (yy - Ay) / s); if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const j = (sy * W + sx) * 4, i = (yy * W + xx) * 4; if (d[j] + d[j + 1] + d[j + 2] >= 735) continue;
        if (Math.abs(d[j] - d[i]) + Math.abs(d[j + 1] - d[i + 1]) + Math.abs(d[j + 2] - d[i + 2]) <= 60) continue;
        want += 1; const k = after.get(yy * W + xx); if (k !== undefined && err(k, sx, sy) < 45) got += 1;
      }
      const score = prec * (want >= 30 ? got / want : 0); if (score > best.score) best = { score, s, Ax, Ay };
    }
  }
  if (best.score < 0.5) return null;
  const { s, Ax, Ay } = best;
  // the thing as it was: the changed area made s times smaller around that point, less what it lay on (the colours just outside)
  const bx0 = Math.max(0, Math.floor(Ax + (x0 - Ax) / s)), by0 = Math.max(0, Math.floor(Ay + (y0 - Ay) / s)), bx1 = Math.min(W - 1, Math.ceil(Ax + (x1 - Ax) / s)), by1 = Math.min(H - 1, Math.ceil(Ay + (y1 - Ay) / s));
  const ring: number[][] = [];
  for (let g = 3; g <= 8; g += 5) {
    for (let x = bx0 - g; x <= bx1 + g; x += 2) for (const y of [by0 - g, by1 + g]) if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 4; ring.push([d[i], d[i + 1], d[i + 2]]); }
    for (let y = by0 - g; y <= by1 + g; y += 2) for (const x of [bx0 - g, bx1 + g]) if (x >= 0 && y >= 0 && x < W && y < H) { const i = (y * W + x) * 4; ring.push([d[i], d[i + 1], d[i + 2]]); }
  }
  const groups: { c: number[]; n: number }[] = [];
  for (const c of ring) { const g = groups.find((q) => Math.abs(q.c[0] - c[0]) + Math.abs(q.c[1] - c[1]) + Math.abs(q.c[2] - c[2]) <= 45); if (g) g.n += 1; else groups.push({ c, n: 1 }); }
  const around = groups.filter((g) => g.n >= 0.12 * ring.length).map((g) => g.c);
  // (a line that runs right through his Lasso and on out both sides - the ground under the wheel - is not the thing)
  const inkAt = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const i = (Y * W + X) * 4; return d[i] + d[i + 1] + d[i + 2] < 3 * 160; };
  const rowThrough = new Uint8Array(H), colThrough = new Uint8Array(W);
  for (let Y = by0; Y <= by1; Y += 1) { let all = true; for (let X = bx0 - 4; X <= bx1 + 4 && all; X += 1) { let any = false; for (let k = -2; k <= 2 && !any; k += 1) any = inkAt(X, Y + k); all = any; } if (all) for (let k = -3; k <= 3; k += 1) if (Y + k >= 0 && Y + k < H) rowThrough[Y + k] = 1; }
  for (let X = bx0; X <= bx1; X += 1) { let all = true; for (let Y = by0 - 4; Y <= by1 + 4 && all; Y += 1) { let any = false; for (let k = -2; k <= 2 && !any; k += 1) any = inkAt(X + k, Y); all = any; } if (all) for (let k = -3; k <= 3; k += 1) if (X + k >= 0 && X + k < W) colThrough[X + k] = 1; }
  const thing = (X: number, Y: number) => {
    if (X < bx0 || Y < by0 || X > bx1 || Y > by1 || rowThrough[Y] || colThrough[X]) return false; const i = (Y * W + X) * 4;
    if (d[i] + d[i + 1] + d[i + 2] >= 735) return false;
    return !around.some((c) => Math.abs(c[0] - d[i]) + Math.abs(c[1] - d[i + 1]) + Math.abs(c[2] - d[i + 2]) <= 60);
  };
  let tn = 0, coloured = 0, tx0 = W, ty0 = H, tx1 = -1, ty1 = -1;
  for (let y = by0; y <= by1; y += 1) for (let x = bx0; x <= bx1; x += 1) if (thing(x, y)) { tn += 1; const i = (y * W + x) * 4; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 40) coloured += 1; if (x < tx0) tx0 = x; if (x > tx1) tx1 = x; if (y < ty0) ty0 = y; if (y > ty1) ty1 = y; }
  if (tn < 40) return null;
  let u: Understood | null = null;
  if (coloured >= 0.5 * tn) {
    const w = tx1 - tx0 + 1, h = ty1 - ty0 + 1, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (thing(tx0 + x, ty0 + y)) { const q = (y * w + x) * 4; data[q] = 1; data[q + 1] = 2; data[q + 2] = 3; data[q + 3] = 255; }
    try { u = areaRecipe(raw, { x: tx0, y: ty0, w, h, data }, []); } catch { u = null; }
  }
  if (!u) { try { u = shapeRecipe(raw, null, [], { x: tx0, y: ty0, w: tx1 - tx0 + 1, h: ty1 - ty0 + 1, on: thing }); } catch { u = null; } }
  if (!u) return null;
  const ax = (Ax - tx0) / Math.max(1, tx1 - tx0), ay = (Ay - ty0) / Math.max(1, ty1 - ty0);
  // (a thing that is not lines: the piece map follows it - seeded with where it was on his frame)
  let seedT: ReturnType<typeof seedOf> = null;
  { let inkN = 0, fillN = 0; const dots: number[] = [];
    for (let y = ty0; y <= ty1; y += 1) for (let x = tx0; x <= tx1; x += 1) if (thing(x, y)) { const i = (y * W + x) * 4; if (d[i] + d[i + 1] + d[i + 2] < 3 * 90 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 40) inkN += 1; else { fillN += 1; dots.push(x, y); } }
    if (fillN > inkN && fillN >= 60) seedT = seedOf(-1, dots); }
  const rc = { ...u.recolor }; delete (rc as { fade?: number }).fade;
  return { ...u, kind: "recolour", recolor: { ...rc, to: [0, 0, 0], grow: [Math.round(s * 100) / 100, Math.round(ax * 100) / 100, Math.round(ay * 100) / 100], ...(seedT ? { track: seedT } : {}) } } as Understood;
}

/** (Nov 29 21:45, Arthur: "it catches that exact thing... learns my edit") THE PIECE MAP RECIPE: his change on his frame - paint,
 *  rub-out, or (grow) where the thing was - names the thing: the flat-colour pieces it covers, followed on every frame
 *  (pieceTrack.ts). Any thing that is not black / grey LINES (those keep their own shape way): a grey dolphin, a boat, a dragon.
 *  Learned: a new colour (his paint), gone (rubbed out), more see-through (his paint a mix of the thing and what is around it), or
 *  bigger (u from growRecipe). null = his change is on lines, or too small. */
export function pieceRecipe(raw: FixPicture, own: number, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> } | null | undefined, erased: readonly { x: number; y: number; w: number; h: number; m: Uint8Array }[], u: Understood | null): Understood | null {
  const seen = seenCopy(raw) as FixPicture, W = seen.width, H = seen.height, d = seen.data;
  const dots: number[] = [];
  const grow = u?.recolor.grow;
  if (grow && u?.recolor.track) return u;   // (bigger: growRecipe already seeded it)
  // (a thing of a colour of its own that the colour-patch way already learned - the green dragon, proven on all its frames - keeps
  // that way; the piece map is for what it can't learn: grey and pale things, a dolphin)
  // (Nov 30: no more - the brain (flowTrack.ts) follows a coloured thing by how it moves, and never takes the bush of its colour)
  if (added) for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) if (added.data[(y * added.w + x) * 4 + 3] > 8) dots.push(added.x + x, added.y + y);
  for (const e of erased) for (let y = 0; y < e.h; y += 1) for (let x = 0; x < e.w; x += 1) if (e.m[y * e.w + x]) dots.push(e.x + x, e.y + y);
  if (dots.length < 60) return null;
  // (on what it lies: the drawing's black / grey lines, or a thing of its own - more than half not line ink)
  let ink = 0, all = 0, sr = 0, sg = 0, sb = 0, sn = 0;
  for (let k = 0; k < dots.length; k += 2) {
    const X = dots[k], Y = dots[k + 1]; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = (Y * W + X) * 4, a = d[i + 3];
    const r = (d[i] * a) / 255 + 255 - a, g = (d[i + 1] * a) / 255 + 255 - a, b = (d[i + 2] * a) / 255 + 255 - a; all += 1;
    if (r + g + b >= 3 * 245) continue;   // (the empty page)
    if (r + g + b < 3 * 90 && Math.max(r, g, b) - Math.min(r, g, b) < 40) { ink += 1; continue; }
    sr += r; sg += g; sb += b; sn += 1;
  }
  // (Dec 3, big objects: a whole trampoline) a BIG rub-out is the thing itself, whatever it is made of - lines, black, grey: the server takes it off (goneStill.ts)
  if (!added && erased.length && ink + sn >= 10000) { const seed = seedOf(own, dots); if (seed) return { kind: "remove", many: 1, recolor: { ...(u?.recolor ?? { from: [], max: W * H, min: 1 }), box: [seed.x, seed.y, seed.w, seed.h], to: null, fade: undefined, grow: undefined, track: seed } } as Understood; }
  // (Nov 30) mostly on black ink: a black thing ON ITS OWN under his stroke (a pencil mark, a dash, a black ball) is the brain's -
  // it follows it and knows where it is not. Black joined to a stick figure (an arm) keeps the line way, made for limbs.
  // (Dec 2) black LINES that are part of a drawing - a stick figure's arm, hand, head: the limb follower (limbTrack.ts) knows them.
  // The very same test the server makes, so the box he sees is what is followed.
  let limbBox: HalfMask | null = null;
  { const hl = toHalf(seen), sdl = new Uint8Array(hl.w * hl.h);
    for (let k = 0; k < dots.length; k += 2) { const hx = dots[k] >> 1, hy = dots[k + 1] >> 1; if (hx >= 0 && hy >= 0 && hx < hl.w && hy < hl.h) sdl[hy * hl.w + hx] = 1; }
    // (the thing and the rest, labelTrack.ts: his stroke is a part of more drawing of its own kind - the very test the server makes)
    const sgl = segment(hl), lab = thingOwn(hl, paletteOf(hl, sgl), (x, y) => sdl[y * hl.w + x] === 1);
    limbBox = lab?.part ? lab.mask : limbOnOwn(hl, (x, y) => sdl[y * hl.w + x] === 1, sgl)?.mask ?? null; }
  if (!limbBox && (ink > sn || sn < 40)) {
    const half0 = toHalf(seen), sd0 = new Uint8Array(half0.w * half0.h);
    for (let k = 0; k < dots.length; k += 2) { const hx = dots[k] >> 1, hy = dots[k + 1] >> 1; if (hx >= 0 && hy >= 0 && hx < half0.w && hy < half0.h) sd0[hy * half0.w + hx] = 1; }
    const om0 = ink >= 40 ? thingOnOwn(half0, segment(half0), (x, y) => sd0[y * half0.w + x] === 1) : null;
    let darkIn = 0; if (om0) for (let y = 0; y < om0.h; y += 1) for (let x = 0; x < om0.w; x += 1) if (om0.m[y * om0.w + x]) { const q = ((om0.y0 + y) * half0.w + om0.x0 + x) * 3, r = half0.rgb[q], g = half0.rgb[q + 1], b = half0.rgb[q + 2]; if (r + g + b < 3 * 90 && Math.max(r, g, b) - Math.min(r, g, b) < 40) darkIn += 1; }
    if (!om0 || darkIn < 0.4 * om0.count) return null;
    sr = sr || 1; sg = sg || 1; sb = sb || 1; sn = sn || 1;
  }
  const seed = seedOf(own, dots); if (!seed) return null;
  const to = added ? colourOf(added) : null;
  let fade: number | null = null;
  if (to && !limbBox) {
    // (what is right around it: the colours 6 to 30 pixels outside his change)
    const bins = new Map<number, number[]>();
    for (let y = Math.max(0, seed.y - 30); y < Math.min(H, seed.y + seed.h + 30); y += 3) for (let x = Math.max(0, seed.x - 30); x < Math.min(W, seed.x + seed.w + 30); x += 3) {
      if (x >= seed.x - 6 && x < seed.x + seed.w + 6 && y >= seed.y - 6 && y < seed.y + seed.h + 6) continue;
      const i = (y * W + x) * 4, a = d[i + 3], r = (d[i] * a) / 255 + 255 - a, g = (d[i + 1] * a) / 255 + 255 - a, b = (d[i + 2] * a) / 255 + 255 - a;
      const key = (r >> 5 << 6) | (g >> 5 << 3) | (b >> 5), bb = bins.get(key) ?? [0, 0, 0, 0]; bb[0] += r; bb[1] += g; bb[2] += b; bb[3] += 1; bins.set(key, bb);
    }
    const around = [...bins.values()].sort((p, q) => q[3] - p[3]).slice(0, 6).flatMap((bb) => [bb[0] / bb[3], bb[1] / bb[3], bb[2] / bb[3]]);
    fade = fadeOf([sr / sn, sg / sn, sb / sn], to, around);
  }
  // (Nov 30) THE THING ITSELF, as the brain will see it on his frame (the very same look the server takes): its own box is the blue
  // box - tight round the thing, not round his stroke or round everything of its colour. No thing made out = not this way.
  const half = toHalf(seen), sd = new Uint8Array(half.w * half.h);
  for (let k = 0; k < dots.length; k += 2) { const hx = dots[k] >> 1, hy = dots[k + 1] >> 1; if (hx >= 0 && hy >= 0 && hx < half.w && hy < half.h) sd[hy * half.w + hx] = 1; }
  const om = limbBox ?? thingOnOwn(half, segment(half), (x, y) => sd[y * half.w + x] === 1);
  if (!om) return null;
  const box = [om.x0 * 2, om.y0 * 2, om.w * 2, om.h * 2] as [number, number, number, number];
  const base = { ...(u?.recolor ?? { from: [], max: W * H, min: 1 }), box };
  return { kind: added ? "recolour" : "remove", many: 1, recolor: { ...base, to: added ? to : null, ...(fade ? { fade } : { fade: undefined }), grow: undefined, track: seed } } as Understood;
}

/** (Dec 6, the one path: "build in Meta's strong suit") HIS STROKE AS HE DREW IT goes to Meta, and Meta picks the thing - no guess on the
 *  page first (the page's own picker said "not sure" on his boxing glove and Meta was never asked). Paint = recolour, rub = take off. */
export function strokeRecipe(raw: FixPicture, own: number, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> } | null | undefined, erased: readonly { x: number; y: number; w: number; h: number; m: Uint8Array }[], to: [number, number, number] | null, u: Understood | null): Understood | null {
  const dots: number[] = [];
  if (added) for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) if (added.data[(y * added.w + x) * 4 + 3] > 8) dots.push(added.x + x, added.y + y);
  for (const e of erased) for (let y = 0; y < e.h; y += 1) for (let x = 0; x < e.w; x += 1) if (e.m[y * e.w + x]) dots.push(e.x + x, e.y + y);
  const seed = seedOf(own, dots); if (!seed) return null;
  const base = u?.recolor ?? { from: [], max: raw.width * raw.height, min: 1 };
  return { kind: added ? "recolour" : "remove", many: 1, recolor: { ...base, box: [seed.x, seed.y, seed.w, seed.h], to: added ? to : null, fade: undefined, grow: undefined, track: seed } } as Understood;
}
function seedOf(own: number, dots: readonly number[]): { own: number; x: number; y: number; w: number; h: number; bits: string } | null {
  if (dots.length < 16) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < dots.length; k += 2) { x0 = Math.min(x0, dots[k]); x1 = Math.max(x1, dots[k]); y0 = Math.min(y0, dots[k + 1]); y1 = Math.max(y1, dots[k + 1]); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, bytes = new Uint8Array(Math.ceil((w * h) / 8));
  for (let k = 0; k < dots.length; k += 2) { const i = (dots[k + 1] - y0) * w + dots[k] - x0; bytes[i >> 3] |= 128 >> (i & 7); }
  let bin = ""; for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
  return { own, x: x0, y: y0, w, h, bits: typeof btoa === "function" ? btoa(bin) : Buffer.from(bytes).toString("base64") };
}

/** (Dec 11 14:56 / 15:20, found in the real app on Arthur's hollow head: the Fill tool poured black into the ring - that came as "a drawing
 *  on paper", then "you added something": a sticker moved with the head that slid off the ring) PAINT POURED INTO A CLOSED SHAPE (most of
 *  it on paper walled in on every side - the inside of a ring, a window, an eye - filling most of that paper) is not a drawing added: it is
 *  the thing's inside coloured, and goes the one path. NEXT_PUBLIC_MF_FILL_INSIDE=0: as before. */
function pouredIn(half: { rgb: ArrayLike<number> }, sg: { n: number; lab: Int32Array | number[] }, pm: Uint8Array, n: number, edge: Uint8Array, white: (q: number) => boolean): boolean {
  if (process.env.NEXT_PUBLIC_MF_FILL_INSIDE === "0" || !n) return false; const N = pm.length, segN = new Int32Array(sg.n), inPaint = new Map<number, number>(); let onPaper = 0;
  for (let q = 0; q < N; q += 1) segN[sg.lab[q]] += 1;
  for (let q = 0; q < N; q += 1) if (pm[q] && white(q)) { onPaper += 1; inPaint.set(sg.lab[q], (inPaint.get(sg.lab[q]) ?? 0) + 1); }
  if (onPaper < 0.85 * n) return false;
  for (const [L, c] of inPaint) if (!edge[L] && c >= 0.5 * n && c >= 0.7 * segN[L] && segN[L] < N / 20) return true;
  return false;
}
/** the same question for the page, before it decides "a drawing on paper": his paint poured into a closed shape */
export function pouredInside(raw: FixPicture, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> } | null): boolean {
  if (!added) return false; const seen = seenCopy(raw) as FixPicture, half = toHalf(seen), sg = segment(half), W = half.w, H = half.h, N = W * H, pm = new Uint8Array(N); let n = 0;
  for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) if (added.data[(y * added.w + x) * 4 + 3] > 8) { const hx = (added.x + x) >> 1, hy = (added.y + y) >> 1; if (hx >= 0 && hy >= 0 && hx < W && hy < H && !pm[hy * W + hx]) { pm[hy * W + hx] = 1; n += 1; } }
  const B = 14, edge = new Uint8Array(sg.n); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (x < B || y < B || x >= W - B || y >= H - B) edge[sg.lab[y * W + x]] = 1;
  const white = (q: number) => half.rgb[q * 3] + half.rgb[q * 3 + 1] + half.rgb[q * 3 + 2] >= 3 * 235;
  return pouredIn(half, sg, pm, n, edge, white);
}
/** (Dec 2, Arthur: "adding limbs don't work... those are some simple things") HIS DRAWING ADDED TO A THING: paint that lies on the
 *  BACKGROUND (the sky, the page - not on a thing) and touches a thing is not "colour the sky": it is a new part he drew onto that
 *  thing (an extra arm on the shoulder, a longer tail). The thing it touches (the bit of it right there) is followed on every frame,
 *  and his drawing goes with it, moved and turned as it moves (trackServer.poseOf). Paint on the background touching nothing =
 *  "floating": a drawing of its own, kept on his frame only. null = not an addition (paint over a thing: a change of that thing). */
export function attachRecipe(raw: FixPicture, own: number, added: { x: number; y: number; w: number; h: number; data: ArrayLike<number> }): Understood | "floating" | null {
  const seen = seenCopy(raw) as FixPicture; if (alongLine(seen, added as never)) return null;   // (he painted along a line: that line is the thing)
  const half = toHalf(seen), sg = segment(half), W = half.w, H = half.h, N = W * H;
  const pm = new Uint8Array(N); let n = 0;
  for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) if (added.data[(y * added.w + x) * 4 + 3] > 8) { const hx = (added.x + x) >> 1, hy = (added.y + y) >> 1; if (hx >= 0 && hy >= 0 && hx < W && hy < H && !pm[hy * W + hx]) { pm[hy * W + hx] = 1; n += 1; } }
  if (n < 20) return null;
  // (Dec 10 22:28, found in the real app on Arthur's carrot clip: a hat drawn on the head and, far away, a leftover speck in the soil came as
  // ONE change - the thing "touched most" was the soil round the speck, and the hat was followed on a speck of soil) HIS DRAWING is its
  // biggest group of strokes (strokes within 6 pixels are one group); a far group under a seventh of it is a stray speck, left out
  if (process.env.MF_ADD_STRAY !== "keep") { const g = new Int32Array(N).fill(-1), sizes: number[] = [], J = 3;
    for (let q0 = 0; q0 < N; q0 += 1) { if (!pm[q0] || g[q0] >= 0) continue; const id = sizes.length, st = [q0]; g[q0] = id; let c = 0;
      while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; c += 1; for (let dy = -J; dy <= J; dy += 1) for (let dx = -J; dx <= J; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r2 = Y * W + X; if (pm[r2] && g[r2] < 0) { g[r2] = id; st.push(r2); } } }
      sizes.push(c); }
    const big = Math.max(...sizes); for (let q = 0; q < N; q += 1) if (pm[q] && sizes[g[q]] < big / 7) { pm[q] = 0; n -= 1; } }
  const B = 14, edge = new Uint8Array(sg.n);
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (x < B || y < B || x >= W - B || y >= H - B) edge[sg.lab[y * W + x]] = 1;
  const white = (q: number) => half.rgb[q * 3] + half.rgb[q * 3 + 1] + half.rgb[q * 3 + 2] >= 3 * 235;
  // (Dec 11 14:56, found in the real app on Arthur's hollow head: the Fill tool poured black into the ring - that came as "you added
  // something", a sticker moved with the head: it slid off the ring, and he had to drag a blue outline on another frame first) PAINT POURED
  // INTO A CLOSED SHAPE (most of it on paper walled in on every side - the inside of a ring, a window, an eye - and filling most of that
  // paper) is not a drawing added: it is the thing's inside coloured. It goes the one path: Meta follows the thing, its inside is filled on
  // every frame. MF_FILL_INSIDE=0: as before.
  if (pouredIn(half, sg, pm, n, edge, white)) return null;
  // (the BACKGROUND: the open area of one colour round it - grown over its own speckles and soft shading - that is far bigger than his
  // stroke or runs off the picture's edge. A sky stays the sky even when the video breaks it into little pieces.)
  const inkQ = (q: number) => { const r = half.rgb[q * 3], g = half.rgb[q * 3 + 1], b = half.rgb[q * 3 + 2]; return r + g + b < 3 * 100 && Math.max(r, g, b) - Math.min(r, g, b) < 60; };
  const region = new Int32Array(N).fill(-1), regBack: boolean[] = [];
  const backAt = (q0: number): boolean => {
    if (region[q0] >= 0) return regBack[region[q0]];
    const id = regBack.length, r0 = half.rgb[q0 * 3], g0 = half.rgb[q0 * 3 + 1], b0 = half.rgb[q0 * 3 + 2], st = [q0]; region[q0] = id; let size = 0, edgeHit = false;
    const cap = Math.max(4000, 0.05 * N);
    while (st.length && size < cap) { const q = st.pop()!, x = q % W, y = (q / W) | 0; size += 1; if (x < 3 || y < 3 || x >= W - 3 || y >= H - 3) edgeHit = true;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r2 = Y * W + X; if (region[r2] >= 0 || inkQ(r2)) continue;
        if (Math.abs(half.rgb[r2 * 3] - r0) + Math.abs(half.rgb[r2 * 3 + 1] - g0) + Math.abs(half.rgb[r2 * 3 + 2] - b0) > 60) continue; region[r2] = id; st.push(r2); } }
    regBack.push(size >= cap || edgeHit || size > 0.02 * N); return regBack[id]; };
  // (Dec 6 night, found in the real app: a big BLACK thing - his punching bag, 29,367 px, not at the edge - counted as background,
  // so red paint over it became "a drawing added to it". A big dark patch is background only when it runs to the picture's edge.)
  const isBack = (q: number) => { const l = sg.lab[q]; return white(q) || (sg.cnt[l] > 0.03 * N && (edge[l] === 1 || !inkQ(q))) || (edge[l] === 1 && sg.cnt[l] > 40) || (sg.cnt[l] < 30 && !inkQ(q) && backAt(q)); };
  let onBack = 0; const covered = new Map<number, number>();
  for (let q = 0; q < N; q += 1) if (pm[q] && isBack(q)) { onBack += 1; if (!white(q)) covered.set(sg.lab[q], (covered.get(sg.lab[q]) ?? 0) + 1); }
  if (onBack < 0.75 * n) return null;
  // (he painted over much of the sky itself: that is the sky getting a new colour, not something added)
  for (const [l, c] of covered) if (sg.cnt[l] > 0.03 * N && c > 0.25 * sg.cnt[l]) return null;
  // (what it touches: the thing right next to his drawing. A black stick figure: only the bit right there (a shoulder carries an extra
  // arm). A thing of its own colour (a tail he made longer): the part of it running into his drawing, long enough to show how it turns)
  let px0 = W, px1 = -1, py0 = H, py1 = -1; for (let q = 0; q < N; q += 1) if (pm[q]) { const x = q % W, y = (q / W) | 0; if (x < px0) px0 = x; if (x > px1) px1 = x; if (y < py0) py0 = y; if (y > py1) py1 = y; }
  let inkTouch = 0, colTouch = 0;
  for (let q = 0; q < N; q += 1) if (!pm[q] && !isBack(q)) { const x = q % W, y = (q / W) | 0; let nearP = false; for (let dy = -12; dy <= 12 && !nearP; dy += 1) for (let dx = -12; dx <= 12; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && pm[Y * W + X]) { nearP = true; break; } } if (!nearP) continue; if (inkQ(q)) { inkTouch += 1; continue; } let rim = false; for (let dy = -2; dy <= 2 && !rim; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && inkQ(Y * W + X)) { rim = true; break; } } if (!rim) colTouch += 1; }
  const R = inkTouch >= colTouch ? 5 : Math.max(5, Math.min(60, Math.round(0.8 * Math.max(px1 - px0, py1 - py0)))), near = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) if (pm[q]) { const x = q % W, y = (q / W) | 0; for (let dy = -R; dy <= R; dy += 1) for (let dx = -R; dx <= R; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) near[Y * W + X] = 1; } }
  // (only a real thing - joined, not a loose speck of dust or video noise next to it)
  const solid = new Int8Array(N); const solidAt = (q0: number) => { if (solid[q0]) return solid[q0] > 0; const st = [q0], seen = [q0]; solid[q0] = -2; let n2 = 0;
    while (st.length && n2 < 30) { const q = st.pop()!, x = q % W, y = (q / W) | 0; n2 += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r2 = Y * W + X; if (solid[r2] || pm[r2] || isBack(r2)) continue; solid[r2] = -2; seen.push(r2); st.push(r2); } }
    const v = n2 >= 30 ? 1 : -1; for (const q of seen) solid[q] = v; return v > 0; };
  // (it is attached to ONE thing: of what is right next to his drawing, the joined bit that touches it most - the tail, not the grass by it)
  const cand = new Uint8Array(N); for (let q = 0; q < N; q += 1) if (near[q] && !pm[q] && !isBack(q) && solidAt(q)) cand[q] = 1;
  const clab = new Int32Array(N).fill(-1), csize: number[] = [];
  for (let q0 = 0; q0 < N; q0 += 1) { if (!cand[q0] || clab[q0] >= 0) continue; const id = csize.length, st = [q0]; clab[q0] = id; let n3 = 0;
    while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; n3 += 1; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r2 = Y * W + X; if (cand[r2] && clab[r2] < 0) { clab[r2] = id; st.push(r2); } } }
    csize.push(n3); }
  // (touching = right beside his drawing, 2 pixels or less)
  const touch = new Array(csize.length).fill(0);
  for (let q = 0; q < N; q += 1) if (clab[q] >= 0) { const x = q % W, y = (q / W) | 0; let t = false; for (let dy = -2; dy <= 2 && !t; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H && pm[Y * W + X]) { t = true; break; } } if (t) touch[clab[q]] += 1; }
  let best = -1; for (let i = 0; i < csize.length; i += 1) if (touch[i] > 0 && (best < 0 || touch[i] > touch[best])) best = i;
  // (a black stick figure: only the bit right there carries it (a shoulder); a thing of its own colour (a tail it grows out of): the
  // part of it running into the drawing, long enough to show how it turns)
  let inkN = 0, allN = 0; for (let q = 0; q < N; q += 1) if (best >= 0 && clab[q] === best) { allN += 1; if (inkQ(q)) inkN += 1; }
  const lineThing = false, near5 = new Uint8Array(N); void inkN; void allN;
  if (lineThing) for (let q = 0; q < N; q += 1) if (pm[q]) { const x = q % W, y = (q / W) | 0; for (let dy = -5; dy <= 5; dy += 1) for (let dx = -5; dx <= 5; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) near5[Y * W + X] = 1; } }
  const dots: number[] = [];
  for (let q = 0; q < N; q += 1) if (best >= 0 && clab[q] === best && (!lineThing || near5[q])) { const x = (q % W) * 2, y = ((q / W) | 0) * 2; dots.push(x, y, x + 1, y, x, y + 1, x + 1, y + 1); }
  if (dots.length < 2 * 4 * 6) return "floating";
  const seed = seedOf(own, dots); if (!seed) return "floating";
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (let q = 0; q < N; q += 1) if (pm[q]) { const x = q % W, y = (q / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const box = [x0 * 2, y0 * 2, (x1 - x0 + 1) * 2, (y1 - y0 + 1) * 2] as [number, number, number, number];
  return { kind: "recolour", many: 1, recolor: { from: [], max: seen.width * seen.height, min: 1, box, to: colourOf(added) ?? [0, 0, 0], track: seed, attach: true } } as Understood;
}
