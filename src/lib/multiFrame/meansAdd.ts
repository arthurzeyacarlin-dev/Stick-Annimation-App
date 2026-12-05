// (Dec 2, Oliver: "a simple way for a human") WHAT DOES A CHANGE MEAN, by its place and nothing else:
//   drawn, anywhere                                             = something is ADDED: his own drawing goes on the other frames (since Dec 3)
//   rubbed inside one solid shape (eyes or a mouth in a head)   = a hole is ADDED
//   poured into a whole thing / a whole thing rubbed out        = that thing gets the colour / goes
//   painted ALONG an arm, a leg or the body line                = that limb (the server tells: it has read his body)
//   rubbed ALONG a line for its whole length                    = that line goes
import type { FixMark, FixPatch, FixPicture } from "../ai/v1Animator/v1FixFrames.ts";

/** The background = the colour most of the picture has (empty paper is see-through in the animator's pictures: read as it looks on the white page). */
function paperOf(seen: FixPicture): number[] {
  const { width: W, height: H, data } = seen, at = (q: number, c: number) => (data[q + c] * data[q + 3]) / 255 + 255 - data[q + 3], count = new Map<number, number>(); let top = 0, most = -1;
  for (let y = 0; y < H; y += 8) for (let x = 0; x < W; x += 8) { const q = 4 * (y * W + x), c = ((at(q, 0) >> 4) << 8) | ((at(q, 1) >> 4) << 4) | (at(q, 2) >> 4); count.set(c, (count.get(c) ?? 0) + 1); }
  for (const [c, n] of count) if (n > most) { most = n; top = c; }
  return [((top >> 8) & 15) * 16 + 8, ((top >> 4) & 15) * 16 + 8, (top & 15) * 16 + 8];
}

/** Does this pixel belong to the ground: a thin line of its colour that runs on far to the left and right? */
function sceneryOf(seen: FixPicture): (X: number, Y: number) => boolean {
  const { width: W, height: H, data } = seen, at = (q: number, c: number) => (data[q + c] * data[q + 3]) / 255 + 255 - data[q + 3], known = new Map<number, boolean>();
  return (X, Y) => {
    const x0 = X - (X % 4), y0 = Y - (Y % 2), id = y0 * W + x0, was = known.get(id); if (was !== undefined) return was;
    const p = 4 * (Y * W + X), c = [at(p, 0), at(p, 1), at(p, 2)], like = (x: number, y: number) => { if (y < 0 || y >= H) return false; const q = 4 * (y * W + x); return Math.abs(at(q, 0) - c[0]) + Math.abs(at(q, 1) - c[1]) + Math.abs(at(q, 2) - c[2]) < 60; };
    let thick = 1; for (const v of [-1, 1]) for (let y = Y + v; like(X, y) && thick <= 0.035 * H; y += v) thick += 1;   // (an area - the sea, a wall - is no line)
    if (thick > 0.035 * H) { known.set(id, false); return false; }
    let far = 0; for (const s of [-3, 3]) { let y = Y, x = X + s, gap = 0; for (; x >= 0 && x < W; x += s) { const n = [0, 1, -1, 2, -2, 3, -3].find((v) => like(x, y + v)); if (n === undefined) { gap += 1; if (3 * gap > 0.027 * W) break; continue; } gap = 0; y += n; far += 3; } }   // (a foot on the line breaks it: short gaps are fine)
    const yes = far >= 0.35 * W; known.set(id, yes); return yes;
  };
}

/** His paint runs along a line of the drawing for its whole length: he painted that line (most of the brush lies on the empty place beside it). */
export function alongLine(seen: FixPicture, added: FixPatch): boolean {
  const { width: W, height: H, data } = seen, w = added.w + 2, h = added.h + 2, on = new Uint8Array(w * h), X0 = added.x - 1, Y0 = added.y - 1, see = (X: number, Y: number, c: number) => { const q = 4 * (Y * W + X); return (data[q + c] * data[q + 3]) / 255 + 255 - data[q + 3]; };
  let n = 0; for (let y = 0; y < added.h; y += 1) for (let x = 0; x < added.w; x += 1) { const X = added.x + x, Y = added.y + y; if (X < 0 || Y < 0 || X >= W || Y >= H || added.data[4 * (y * added.w + x) + 3] < 40) continue; on[(y + 1) * w + x + 1] = 1; n += 1; }
  if (n < 60) return false;
  const far = (seed: (k: number) => boolean, over: (k: number) => boolean) => { const d = new Float32Array(w * h); for (let k = 0; k < d.length; k += 1) d[k] = seed(k) ? 0 : 1e6; for (let y = 1; y < h; y += 1) for (let x = 1; x < w - 1; x += 1) { const k = y * w + x; if (over(k)) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - w] + 1, d[k - w - 1] + 1.41, d[k - w + 1] + 1.41); } for (let y = h - 2; y >= 0; y -= 1) for (let x = w - 2; x > 0; x -= 1) { const k = y * w + x; if (over(k)) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + w] + 1, d[k + w + 1] + 1.41, d[k + w - 1] + 1.41); } return d; };
  // how wide his brush is, and the colours right beside his stroke (what is behind)
  const inside = far((k) => !on[k], (k) => on[k] === 1), deep: number[] = []; for (let k = 0; k < inside.length; k += 1) if (on[k]) deep.push(inside[k]); deep.sort((a, b) => a - b); const r = Math.max(2, deep[Math.floor(0.97 * (deep.length - 1))]), long = n / (2 * r); if (long < 4 * r) return false;
  const scenery = sceneryOf(seen);
  const round: { c: number[]; n: number }[] = []; let all = 0; const g = Math.round(5);
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const k = y * w + x; if (!on[k] || (on[k - 1] && on[k + 1] && on[k - w] && on[k + w])) continue; for (const [a, b] of [[g, 0], [-g, 0], [0, g], [0, -g]]) { const u = x + a, v = y + b, X = X0 + u, Y = Y0 + v; if (X < 0 || Y < 0 || X >= W || Y >= H || (u >= 0 && v >= 0 && u < w && v < h && on[v * w + u])) continue; const c = [see(X, Y, 0), see(X, Y, 1), see(X, Y, 2)], o = round.find((q) => Math.abs(q.c[0] - c[0]) + Math.abs(q.c[1] - c[1]) + Math.abs(q.c[2] - c[2]) < 70); all += 1; if (o) o.n += 1; else round.push({ c, n: 1 }); } }
  // (a colour there is much more of UNDER his stroke than beside it is the line he painted, also when it touches other lines of that colour)
  const under = (c: number[]) => { let a = 0, b = 0; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { if (!on[y * w + x]) continue; const X = X0 + x, Y = Y0 + y; b += 1; if (Math.abs(see(X, Y, 0) - c[0]) + Math.abs(see(X, Y, 1) - c[1]) + Math.abs(see(X, Y, 2) - c[2]) < 70) a += 1; } return a / Math.max(1, b); };
  const paper = paperOf(seen), back = round.filter((q) => q.n >= 0.1 * all && q.n / all >= 0.6 * under(q.c)).map((q) => q.c); back.push(paper);   // (the empty place is never a line)
  // the line under it: not one of those colours, thin, and right along the whole stroke
  const ink = new Uint8Array(w * h); let m = 0; for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const k = y * w + x; if (!on[k]) continue; const X = X0 + x, Y = Y0 + y, c = [see(X, Y, 0), see(X, Y, 1), see(X, Y, 2)]; if (back.every((q) => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) + Math.abs(q[2] - c[2]) > 130) && (added.w > 0.2 * W || !scenery(X, Y))) { ink[k] = 1; m += 1; } }
  if (m < 0.1 * n) return false;
  const off = far((k) => ink[k] === 1, () => true); let by = 0; for (let k = 0; k < off.length; k += 1) if (on[k] && off[k] <= 1.7 * r + 2) by += 1;
  return by >= 0.85 * n && 2 * r <= 6 * (m / long) + 4;
}

/** The picture as it is SEEN (seenOnPage.seenCopy). */
export function meansAdd(seen: FixPicture, added: FixPatch | null, rubbed: readonly FixMark[]): boolean {
  // (empty paper is see-through in the animator's pictures: everything is read as it looks on the white page)
  const { width: W, height: H, data } = seen, d = { at: (q: number, c: number) => (data[q + c] * data[q + 3]) / 255 + 255 - data[q + 3] };
  const ground = paperOf(seen), isGround = (x: number, y: number) => { const q = 4 * (y * W + x); return Math.abs(d.at(q, 0) - ground[0]) + Math.abs(d.at(q, 1) - ground[1]) + Math.abs(d.at(q, 2) - ground[2]) < 60; };
  // (Dec 3, Fable's design A, after six wrong guesses: eyes, shoes, a hat's stripe, a sword arm, a line on the trampoline) DRAWING ALWAYS ADDS. Only paint poured
  // into a whole thing (Fill) means that thing: it lies in ONE flat area and covers nearly all of it. Paint ALONG an arm or a leg is told by the server, which
  // has read his body (bodyGuide.strokeOnLimb). Everything else has the Recolour button.
  if (added && !rubbed.length) {
    const on = (x: number, y: number) => x >= 0 && y >= 0 && x < added.w && y < added.h && added.data[4 * (y * added.w + x) + 3] >= 40, colour = (x: number, y: number) => { const q = 4 * (y * W + x); return [d.at(q, 0), d.at(q, 1), d.at(q, 2)]; };
    const round: { c: number[]; n: number; x: number; y: number }[] = []; let n = 0;
    for (let y = 0; y < added.h; y += 2) for (let x = 0; x < added.w; x += 2) { const X = added.x + x, Y = added.y + y; if (!on(x, y) || X < 0 || Y < 0 || X >= W || Y >= H) continue; n += 1; const c = colour(X, Y), o = round.find((r) => Math.abs(r.c[0] - c[0]) + Math.abs(r.c[1] - c[1]) + Math.abs(r.c[2] - c[2]) < 90); if (o) o.n += 1; else if (round.length < 40) round.push({ c, n: 1, x: X, y: Y }); }
    if (n < 3) return false; const main = round.reduce((a, b) => (b.n > a.n ? b : a)); if (main.n < 0.75 * n || isGround(main.x, main.y)) return true;
    // the flat area it lies in, as far as it goes: how much of it did he cover?
    const w = W >> 1, h = H >> 1, got = new Uint8Array(w * h), st: number[] = [], like = (g: number) => { const c = colour(2 * (g % w), 2 * ((g / w) | 0)); return Math.abs(c[0] - main.c[0]) + Math.abs(c[1] - main.c[1]) + Math.abs(c[2] - main.c[2]) < 110; };
    for (let y = 0; y < added.h; y += 2) for (let x = 0; x < added.w; x += 2) { const g = ((added.y + y) >> 1) * w + ((added.x + x) >> 1); if (on(x, y) && added.x + x >= 0 && added.y + y >= 0 && (added.x + x) >> 1 < w && (added.y + y) >> 1 < h && !got[g] && like(g)) { got[g] = 1; st.push(g); } }
    const covered = st.length, mine = got.slice(); let area = 0; while (st.length && area < covered * 4) { const g = st.pop()!, x = g % w, y = (g / w) | 0; area += 1; for (const q of [x ? g - 1 : -1, x < w - 1 ? g + 1 : -1, y ? g - w : -1, y < h - 1 ? g + w : -1]) if (q >= 0 && !got[q] && like(q)) { got[q] = 1; st.push(q); } }
    if (covered >= 0.72 * area) return false;
    // (Dec 3, Arthur painted a head orange: "it almost added like a paint on top of it") a black head hangs on black lines: only what is SOLID counts - and of that he painted
    // most, with a margin all round left over: he means the head, not a patch on it. Eyes, a stripe, a badge cover little of it.
    if (covered < 250 || area >= covered * 4) return true;
    const e = Math.max(4, Math.round(0.22 * Math.sqrt(covered))), D = new Float32Array(w * h).fill(1e6); for (let q = 0; q < D.length; q += 1) if (!got[q]) D[q] = 0;
    const two = (m: Float32Array) => { for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; let v = m[q]; if (x) v = Math.min(v, m[q - 1] + 1); if (y) { v = Math.min(v, m[q - w] + 1); if (x) v = Math.min(v, m[q - w - 1] + 1.4); if (x < w - 1) v = Math.min(v, m[q - w + 1] + 1.4); } m[q] = v; } for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; let v = m[q]; if (x < w - 1) v = Math.min(v, m[q + 1] + 1); if (y < h - 1) { v = Math.min(v, m[q + w] + 1); if (x < w - 1) v = Math.min(v, m[q + w + 1] + 1.4); if (x) v = Math.min(v, m[q + w - 1] + 1.4); } m[q] = v; } }; two(D);
    const B = new Float32Array(w * h).fill(1e6); for (let q = 0; q < B.length; q += 1) if (D[q] > e) B[q] = 0; two(B); let solid = 0, his = 0; for (let q = 0; q < B.length; q += 1) if (got[q] && B[q] <= e + 1) { solid += 1; if (mine[q]) his += 1; }
    return !(solid >= 250 && his >= 0.5 * solid && his >= 0.9 * covered);
  }
  if (!added && rubbed.length) {
    // (he rubbed along a line for its whole length - an arm against the sky: that line goes)
    if (rubbed.some((k) => { const data = new Uint8ClampedArray(4 * k.w * k.h); for (let q = 0; q < k.w * k.h; q += 1) if (k.m[q]) data[4 * q + 3] = 255; return alongLine(seen, { x: k.x, y: k.y, w: k.w, h: k.h, data } as FixPatch); })) return false;
    // (Dec 3, big objects) a big rub-out of something that looks different from what is right round it - a crystal in a cave - is a thing that goes, no hole
    { const ring = new Float32Array(512), ins = new Float32Array(512); let rn = 0, all = 0; const bin = (X: number, Y: number) => { const q = 4 * (Y * W + X); return ((d.at(q, 0) >> 5) << 6) | ((d.at(q, 1) >> 5) << 3) | (d.at(q, 2) >> 5); };
      for (const k of rubbed) for (let y = 0; y < k.h; y += 2) for (let x = 0; x < k.w; x += 2) { if (!k.m[y * k.w + x]) continue; if (k.x + x < W && k.y + y < H && k.x + x >= 0 && k.y + y >= 0) { ins[bin(k.x + x, k.y + y)] += 1; all += 1; }
        for (const [a, b] of [[9, 0], [-9, 0], [0, 9], [0, -9]]) { const u = x + a, v = y + b, X = k.x + u, Y = k.y + v; if ((u >= 0 && v >= 0 && u < k.w && v < k.h && k.m[v * k.w + u]) || X < 0 || Y < 0 || X >= W || Y >= H) continue; ring[bin(X, Y)] += 1; rn += 1; } }
      if (all * 4 >= 10000 && rn) { let same = 0; for (let k = 0; k < 512; k += 1) if (ring[k] >= 0.06 * rn) same += ins[k]; if (same < 0.6 * all) return false; } }
    // all round every rubbed place there is still the same solid shape
    for (const k of rubbed) {
      let n = 0, solid = 0; const R = 7, on = (x: number, y: number) => x >= 0 && y >= 0 && x < k.w && y < k.h && k.m[y * k.w + x] > 0;
      for (let y = 0; y < k.h; y += 2) for (let x = 0; x < k.w; x += 2) { if (!on(x, y)) continue; for (let a = 0; a < 8; a += 1) { const u = Math.round(x + R * Math.cos((a * Math.PI) / 4)), v = Math.round(y + R * Math.sin((a * Math.PI) / 4)), X = k.x + u, Y = k.y + v; if (on(u, v) || X < 0 || Y < 0 || X >= W || Y >= H) continue; n += 1; if (!isGround(X, Y)) solid += 1; } }
      if (!n || solid / n < 0.9) return false;
    }
    return true;
  }
  return false;
}

/** A rubbed hole, made whole: what was already blank inside it on his frame (an old nick) is not in "what he rubbed out", but it belongs to
 *  the hole on every other frame. Little gaps and scratches inside the mark are filled; its outline stays. */
export function wholeHole(k: FixMark): FixMark {
  const { w, h } = k, R = 4, W = w + 2 * R, H = h + 2 * R, a = new Uint8Array(W * H); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (k.m[y * w + x]) a[(y + R) * W + x + R] = 1;
  const round: [number, number][] = []; for (let v = -R; v <= R; v += 1) for (let u = -R; u <= R; u += 1) if (u * u + v * v <= R * R) round.push([u, v]);
  // grown by a few pixels, then shrunk by the same: scratches close, the outline comes back
  const big = new Uint8Array(W * H); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (a[y * W + x]) for (const [u, v] of round) { const X = x + u, Y = y + v; if (X >= 0 && Y >= 0 && X < W && Y < H) big[Y * W + X] = 1; }
  const out = new Uint8Array(w * h), open = new Uint8Array(W * H), st: number[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) out[y * w + x] = k.m[y * w + x] || round.every(([u, v]) => { const X = x + R + u, Y = y + R + v; return X < 0 || Y < 0 || X >= W || Y >= H || big[Y * W + X] === 1; }) ? 1 : 0;
  // and what is shut in on all sides
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if ((!x || !y || x === W - 1 || y === H - 1) && !open[y * W + x]) { open[y * W + x] = 1; st.push(y * W + x); }
  while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; for (const n of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, y ? q - W : -1, y < H - 1 ? q + W : -1]) { if (n < 0 || open[n]) continue; const X = (n % W) - R, Y = ((n / W) | 0) - R; if (X >= 0 && Y >= 0 && X < w && Y < h && out[Y * w + X]) continue; open[n] = 1; st.push(n); } }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (!open[(y + R) * W + x + R]) out[y * w + x] = 1;
  return { ...k, m: out };
}

/** (Dec 5, Arthur: "It does NOT know how to recolour the thing on its own, or erase the thing on its own - my drawing was just an example")
 *  Fable's "instruction first" (docs/FABLE_AUDIT_MF_GOAL_DEC5_NOON.md): his stroke is an INSTRUCTION about the thing under it. One plain
 *  question decides the default, nothing tuned: where is his paint? Mostly on drawn things = it is about the thing (recolour it / take it
 *  off, on every frame, found by Meta). Mostly on the empty paper = a new drawing (it rides along). He can switch with one tap. */
export function paintOnPaper(seen: FixPicture, added: FixPatch | null, rubbed: readonly FixMark[]): boolean {
  const { width: W, height: H, data } = seen, at = (q: number, c: number) => (data[q + c] * data[q + 3]) / 255 + 255 - data[q + 3];
  const ground = paperOf(seen), isGround = (x: number, y: number) => { const q = 4 * (y * W + x); return Math.abs(at(q, 0) - ground[0]) + Math.abs(at(q, 1) - ground[1]) + Math.abs(at(q, 2) - ground[2]) < 60; };
  let n = 0, paper = 0;
  const look = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return; n += 1; if (isGround(X, Y)) paper += 1; };
  if (added) for (let y = 0; y < added.h; y += 2) for (let x = 0; x < added.w; x += 2) { if (added.data[4 * (y * added.w + x) + 3] >= 40) look(added.x + x, added.y + y); }
  for (const k of rubbed) for (let y = 0; y < k.h; y += 2) for (let x = 0; x < k.w; x += 2) { if (k.m[y * k.w + x]) look(k.x + x, k.y + y); }
  return n < 3 ? true : paper >= 0.5 * n;
}
