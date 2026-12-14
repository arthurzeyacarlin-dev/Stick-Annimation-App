// (Dec 12 18:20, Arthur: "he thinks everything needs to be changed, even though it's not supposed to. He needs to be smarter than that.")
// HIS PAINT DECIDES WHICH THING. His walking figure: he painted right along the BODY LINE and the whole figure turned pink on all 72 frames.
// Meta had given seven answers - the body line among them (0.81 sure, 70% of it painted over) - and the app followed the one Meta was a hair
// surer of: the whole figure (0.85), of which he had painted 10%. How sure Meta is says that an answer is a thing, not that it is HIS thing.
// So: when he painted only a small bit of the answer Meta is surest of, and there is a smaller answer that he painted nearly full and that
// holds his paint, that smaller one is what he meant. A dab on a big thing paints no answer full: then nothing changes here.
// (Smaller / Bigger still goes anywhere: a level he chose himself is never touched.)
import type { HalfMask } from "./pieceTrack.ts";
type Pic = { w: number; h: number; rgb: ArrayLike<number> };
export const BIT = 0.25, FULL = 0.55, HOLDS = 0.85, A_THING = 0.5;
/** his paint on ink (the paper he ran over on the way says nothing); hardly any ink under it: all of it */
export function paintOnInk(stroke: HalfMask, own: Pic): HalfMask {
  const m = new Uint8Array(stroke.w * stroke.h); let n = 0;
  for (let v = 0; v < stroke.h; v += 1) for (let u = 0; u < stroke.w; u += 1) { const i = v * stroke.w + u, x = stroke.x0 + u, y = stroke.y0 + v; if (!stroke.m[i] || x < 0 || y < 0 || x >= own.w || y >= own.h) continue; const q = 3 * (y * own.w + x); if (own.rgb[q] + own.rgb[q + 1] + own.rgb[q + 2] < 720) { m[i] = 1; n += 1; } }
  return n >= 20 ? { x0: stroke.x0, y0: stroke.y0, w: stroke.w, h: stroke.h, m, count: n } : stroke;
}
const shared = (a: HalfMask, b: HalfMask): number => { let n = 0; for (let v = 0; v < a.h; v += 1) for (let u = 0; u < a.w; u += 1) { if (!a.m[v * a.w + u]) continue; const x = a.x0 + u - b.x0, y = a.y0 + v - b.y0; if (x >= 0 && y >= 0 && x < b.w && y < b.h && b.m[y * b.w + x]) n += 1; } return n; };
const size = (m: HalfMask): number => { let n = 0; for (let i = 0; i < m.m.length; i += 1) if (m.m[i]) n += 1; return n; };
/** the level his paint says, when that is another one than Meta's surest; null = Meta's surest stands */
export function paintDecides(levels: readonly { mask: HalfMask; sure: number }[] | undefined, surest: number | undefined, stroke: HalfMask, own: Pic): number | null {
  const top = surest === undefined ? undefined : levels?.[surest]; if (!levels || levels.length < 2 || !top || surest === undefined) return null;
  const his = paintOnInk(stroke, own), n = size(his), T = size(top.mask); if (n < 20 || !T || shared(his, top.mask) >= BIT * T) return null;
  let best: number | null = null, fit = 0;
  for (let i = 0; i < levels.length; i += 1) { const l = levels[i], c = size(l.mask); if (i === surest || c >= T || l.sure < A_THING) continue;
    const s = shared(his, l.mask); if (s < FULL * c || s < HOLDS * n) continue; const f = s / (n + c - s); if (f > fit) { fit = f; best = i; } }
  return best;
}

/** (18:27) HE PAINTED RIGHT ALONG ONE LINE OF A BIGGER THING. His figure with the cap: the body line painted from neck to hip, and Meta had no
 *  answer that is the body line alone - so the whole figure turned red. A long stroke on a thin line (at least 5 times as long as the line is
 *  thick), of a thing at least twice as long as the stroke: that line is what he painted, "only what I painted" (one tap flips it).
 *  A stroke across a head, a tank or a glove lies on something thick: the whole thing, as before. Measured on every stroke he ever made. */
export function alongLine(thing: HalfMask | null | undefined, stroke: HalfMask, own: Pic): boolean {
  if (!thing) return false; const his = paintOnInk(stroke, own), T = size(thing), P: number[] = []; if (!T) return false;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (let v = 0; v < his.h; v += 1) for (let u = 0; u < his.w; u += 1) { if (!his.m[v * his.w + u]) continue; const x = his.x0 + u - thing.x0, y = his.y0 + v - thing.y0; if (x < 0 || y < 0 || x >= thing.w || y >= thing.h || !thing.m[y * thing.w + x]) continue; P.push(y * thing.w + x); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (P.length < 20 || P.length >= BIT * T || P.length < 0.25 * stroke.count) return false;   // (a fill poured into a hollow head only brushes its ring)
  const long = Math.hypot(x1 - x0, y1 - y0), all = Math.hypot(thing.w, thing.h), thin = Math.max(3, Math.round(0.007 * Math.max(own.w, own.h))); if (all < 2 * long || long < 0.08 * all) return false;
  // how thick the thing is where he painted: worn down by one pixel all round until most of his paint is gone
  const W = thing.w, H = thing.h; let m = Uint8Array.from(thing.m, (v) => (v ? 1 : 0)), half = 0;
  while (half <= thin) { const n = new Uint8Array(W * H); for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const q = y * W + x; if (m[q] && m[q - 1] && m[q + 1] && m[q - W] && m[q + W]) n[q] = 1; } m = n; half += 1; let left = 0; for (const q of P) left += m[q]; if (left < 0.4 * P.length) break; }
  return half <= thin && long >= 5 * 2 * half;
}
