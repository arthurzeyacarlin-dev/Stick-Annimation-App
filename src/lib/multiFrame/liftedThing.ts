// (Dec 3, Oliver: "Yes, build it" - move, resize, turn) WHAT THE LASSO DID, said as a recipe: the piece he lifted (its own drawn pixels) and how it was put back.
// Told by the drawing tool itself (DrawingCanvas: "diamond:selection-moved"), never guessed from the picture. Everything in the picture's own pixels.
import { bytesToBase64 } from "../ai/v1Animator/v1FixFrames.ts";

export type Rect = { cx: number; cy: number; w: number; h: number };
/** from = where the piece was lifted, to = where it is now; turned in degrees; mirrored; copy = Duplicate (the piece stays, too) */
export type Lifted = { id: string; from: Rect; to: Rect; turned: number; flipX: boolean; flipY: boolean; copy: boolean };
type M4 = [number, number, number, number];

/** how the piece was made bigger, turned and mirrored, round its own middle */
export function liftMatrix(l: Pick<Lifted, "from" | "to" | "turned" | "flipX" | "flipY">): M4 {
  const sx = (l.to.w / Math.max(1e-6, l.from.w)) * (l.flipX ? -1 : 1), sy = (l.to.h / Math.max(1e-6, l.from.h)) * (l.flipY ? -1 : 1), r = (l.turned * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [c * sx, -s * sy, s * sx, c * sy];
}
export type LiftPlace = { m: M4; t: [number, number]; from: [number, number]; copy?: boolean };
export const placeOfLift = (l: Lifted): LiftPlace => ({ m: liftMatrix(l), t: [l.to.cx - l.from.cx, l.to.cy - l.from.cy], from: [l.from.cx, l.from.cy], ...(l.copy ? { copy: true } : {}) });
/** he took the same thing again: first a, then b */
export function afterAnother(a: LiftPlace, b: LiftPlace): LiftPlace {
  const m: M4 = [b.m[0] * a.m[0] + b.m[1] * a.m[2], b.m[0] * a.m[1] + b.m[1] * a.m[3], b.m[2] * a.m[0] + b.m[3] * a.m[2], b.m[2] * a.m[1] + b.m[3] * a.m[3]], x = a.from[0] + a.t[0], y = a.from[1] + a.t[1], dx = x - b.from[0], dy = y - b.from[1];
  return { m, t: [b.from[0] + b.t[0] + b.m[0] * dx + b.m[1] * dy - a.from[0], b.from[1] + b.t[1] + b.m[2] * dx + b.m[3] * dy - a.from[1]], from: a.from, ...(a.copy ? { copy: true } : {}) };
}
/** is it a change at all (more than a hair)? */
export const isMoved = (p: LiftPlace, w: number, h: number): boolean => Math.hypot(p.t[0], p.t[1]) > 2 || Math.abs(p.m[0] - 1) * w > 3 || Math.abs(p.m[3] - 1) * h > 3 || Math.abs(p.m[1]) * h > 3 || Math.abs(p.m[2]) * w > 3;

/** the piece's own drawn pixels on his picture (before he moved it): inside what he lifted, and drawn on the AI's picture */
export function liftSeed(own: number, from: Rect, lifted: (x: number, y: number) => boolean, pic: { width: number; height: number; data: ArrayLike<number> }): { own: number; x: number; y: number; w: number; h: number; bits: string } | null {
  const X0 = Math.max(0, Math.floor(from.cx - from.w / 2)), Y0 = Math.max(0, Math.floor(from.cy - from.h / 2)), X1 = Math.min(pic.width - 1, Math.ceil(from.cx + from.w / 2)), Y1 = Math.min(pic.height - 1, Math.ceil(from.cy + from.h / 2)), dots: number[] = [], blank: number[] = [];
  for (let y = Y0; y <= Y1; y += 1) for (let x = X0; x <= X1; x += 1) { const i = 4 * (y * pic.width + x), a = pic.data[i + 3]; if (!lifted((x + 0.5 - (from.cx - from.w / 2)) / from.w, (y + 0.5 - (from.cy - from.h / 2)) / from.h)) continue; (a < 24 || ((pic.data[i] * a) / 255 + 255 - a > 235 && (pic.data[i + 1] * a) / 255 + 255 - a > 235 && (pic.data[i + 2] * a) / 255 + 255 - a > 235) ? blank : dots).push(x, y); }
  // (a full-colour scene: the white tips of a crystal are no empty paper)
  if (blank.length && blank.length < 0.18 * (dots.length + blank.length)) for (const v of blank) dots.push(v);
  if (dots.length < 80) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (let k = 0; k < dots.length; k += 2) { x0 = Math.min(x0, dots[k]); x1 = Math.max(x1, dots[k]); y0 = Math.min(y0, dots[k + 1]); y1 = Math.max(y1, dots[k + 1]); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, bytes = new Uint8Array(Math.ceil((w * h) / 8)); for (let k = 0; k < dots.length; k += 2) { const i = (dots[k + 1] - y0) * w + dots[k] - x0; bytes[i >> 3] |= 128 >> (i & 7); }
  return { own, x: x0, y: y0, w, h, bits: bytesToBase64(bytes) };
}
/** does the piece lie where it was put, and is it gone from where it was? like(sx, sy, x, y): his frame at x, y looks like the AI's picture at sx, sy.
 *  (Looked at in its colours: on a coloured clip everything is drawn. The parts that tell are those where the old and the new place do not lie over each other.) */
export function landed(seed: { x: number; y: number; w: number; h: number; bits: string }, p: LiftPlace, like: (sx: number, sy: number, x: number, y: number) => boolean, stage: readonly number[]): boolean {
  const bin = atob(seed.bits), n = seed.w * seed.h, step = Math.max(1, Math.floor(n / 6000)), det = p.m[0] * p.m[3] - p.m[1] * p.m[2]; if (Math.abs(det) < 1e-6) return false;
  const has = (x: number, y: number) => { const u = Math.floor(x) - seed.x, v = Math.floor(y) - seed.y; if (u < 0 || v < 0 || u >= seed.w || v >= seed.h) return false; const i = v * seed.w + u; return Boolean(bin.charCodeAt(i >> 3) & (128 >> (i & 7))); }, nearSeed = (x: number, y: number) => has(x, y) || has(x - 3, y) || has(x + 3, y) || has(x, y - 3) || has(x, y + 3);
  let all = 0, on = 0, fresh = 0, there = 0, left = 0, still = 0;
  for (let i = 0; i < n; i += step) { if (!(bin.charCodeAt(i >> 3) & (128 >> (i & 7)))) continue; const sx = seed.x + (i % seed.w) + 0.5, sy = seed.y + ((i / seed.w) | 0) + 0.5, dx = sx - p.from[0], dy = sy - p.from[1], x = p.from[0] + p.t[0] + p.m[0] * dx + p.m[1] * dy, y = p.from[1] + p.t[1] + p.m[2] * dx + p.m[3] * dy;
    if (x >= 0 && y >= 0 && x < stage[0] && y < stage[1]) { const hit = like(sx, sy, x, y); all += 1; if (hit) on += 1; if (!nearSeed(x, y)) { fresh += 1; if (hit) there += 1; } }
    const ex = sx - p.from[0] - p.t[0], ey = sy - p.from[1] - p.t[1]; if (!nearSeed(p.from[0] + (p.m[3] * ex - p.m[1] * ey) / det, p.from[1] + (p.m[0] * ey - p.m[2] * ex) / det)) { left += 1; if (like(sx, sy, sx, sy)) still += 1; } }
  return all >= 10 && on >= 0.5 * all && (fresh < 12 || there >= 0.4 * fresh) && (p.copy === true || left < 12 || still <= 0.6 * left);
}
/** how many changed pixels have nothing to do with the move: neither where the piece was nor where it is now */
export function besides(marks: readonly ({ x: number; y: number; w: number; h: number; m: ArrayLike<number> } | null)[], seed: { x: number; y: number; w: number; h: number }, p: LiftPlace): number {
  const det = p.m[0] * p.m[3] - p.m[1] * p.m[2], G = 12, in0 = (x: number, y: number) => x >= seed.x - G && y >= seed.y - G && x <= seed.x + seed.w + G && y <= seed.y + seed.h + G; let n = 0; if (Math.abs(det) < 1e-6) return 0;
  for (const m of marks) { if (!m) continue; for (let i = 0; i < m.w * m.h; i += 1) { if (!m.m[i]) continue; const x = m.x + (i % m.w), y = m.y + ((i / m.w) | 0); if (in0(x, y)) continue; const ex = x - p.from[0] - p.t[0], ey = y - p.from[1] - p.t[1]; if (!in0(p.from[0] + (p.m[3] * ex - p.m[1] * ey) / det, p.from[1] + (p.m[0] * ey - p.m[2] * ex) / det)) n += 1; } }
  return n;
}
/** said in words */
export function saidOf(p: LiftPlace): { does: string; done: string; verb: string } {
  const size = Math.sqrt(Math.abs(p.m[0] * p.m[3] - p.m[1] * p.m[2])), turned = Math.round((Math.atan2(p.m[2], p.m[0]) * 180) / Math.PI), far = Math.hypot(p.t[0], p.t[1]) > 8, big = Math.abs(size - 1) > 0.03, turn = Math.abs(turned) > 2 && Math.abs(turned) < 178;
  if (p.copy) return { does: "a second one of this thing is there", done: "there is a second one", verb: "Put the second one on" };
  const said = [big ? `gets ${Math.round(Math.abs(size - 1) * 100)}% ${size > 1 ? "bigger" : "smaller"}` : "", turn ? `turns ${Math.abs(turned)}°` : "", far && !(big && Math.hypot(p.t[0], p.t[1]) < 60) ? "moves" : ""].filter(Boolean);
  if (!said.length) said.push(p.m[0] < 0 || p.m[3] < 0 ? "is mirrored" : "moves");
  return { does: `this thing ${said.join(" and ")}`, done: big ? `it is ${size > 1 ? "bigger" : "smaller"}` : turn ? "it is turned" : "it is moved", verb: said.length > 1 ? "Change it on" : big ? `Make it ${size > 1 ? "bigger" : "smaller"} on` : turn ? "Turn it on" : "Move it on" };
}
