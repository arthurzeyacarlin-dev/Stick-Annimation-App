// (Dec 3 night, row 3b) THE WHOLE MAN IN ONE COLOUR: he poured a colour into a black head, and it ran through all of him - head and lines are one black drawing. The trackers
// for things took the trampoline or the bag for it. A whole figure is the one thing the body reader knows best: on every picture his head, his arms, legs and body line, and
// the ink of his own that hangs on them. What else his colour ran into (the ground he stands on) is scenery: the same places on every picture. No AI, nothing paid.
import type { SharpLike } from "./headGuide.ts";
import { bodyOf, figuresOn, type BodyRead } from "./bodyGuide.ts";
import { darkOf, bodyStory } from "./bodyRead.ts";
import { cutOut, inkParts, type Inked } from "./bodyPart.ts";
import { wholeHead } from "./headPart.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const W = 992, PARTS: readonly (readonly [number, number])[] = [[1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]];
export type Man = { masks: Map<number, HalfMask>; lost: Set<number>; dark: boolean };

const isHis = (b: BodyRead, f: Half) => { const c = b.colour, black = c[0] + c[1] + c[2] < 150, dark = black ? darkOf(f.rgb) : 330, tol = Math.max(...c) - Math.min(...c) < 40 ? 75 : 130; return (q: number) => { const r = f.rgb[3 * q], g = f.rgb[3 * q + 1], e = f.rgb[3 * q + 2]; return black ? r + g + e < dark && Math.max(r, g, e) - Math.min(r, g, e) < 60 : Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(e - c[2]) < tol; }; };

/** his pixels on a picture */
function manOn(b: BodyRead, i: number, J: ArrayLike<number>, f: Half, now: Half | null = null, stood: ReadonlySet<number> | null = null): { g: Inked; part: Uint8Array } | null {
  const g = inkParts(b, i, J, f, 1.35, stood, true), hd = b.story.at[i]; if (!g || !hd) return null; const s = f.w / W, R = b.R * s, part = new Uint8Array(g.w * g.h), his = isHis(b, f); const gNow = g;
  for (let k = 0; k < part.length; k += 1) if (g.own[k] && g.own[k] < 99 && !g.not[k]) part[k] = 1; else if (g.loose[k] === 2) part[k] = 1;
  // the head, whole
  const X = 2 * hd.x * s + 0.5, Y = 2 * hd.y * s + 0.5, r = 2 * hd.r * s * 1.04 + 1.2, hx = Math.max(0, Math.floor(X - r)), hy = Math.max(0, Math.floor(Y - r)), hw = Math.min(f.w - 1, Math.ceil(X + r)) - hx + 1, hh = Math.min(f.h - 1, Math.ceil(Y + r)) - hy + 1;
  // (as it is NOW: he may have made it bigger)
  if (hw > 3 && hh > 3) { const f0 = f, his0 = his, hn = now ? isHis(b, now) : his0, F = now && hn(Math.round(Y) * f.w + Math.round(X)) ? now : f0, H = F === now ? hn : his0; const m = new Uint8Array(hw * hh); let c = 0; for (let y = 0; y < hh; y += 1) for (let x = 0; x < hw; x += 1) if (Math.hypot(hx + x - X, hy + y - Y) <= r && H((hy + y) * f.w + hx + x)) { m[y * hw + x] = 1; c += 1; }
    if (c > 12) { const h = wholeHead(F, (_f, q) => H(q), { x0: hx, y0: hy, w: hw, h: hh, m, count: c }, X, Y, r); for (let y = 0; y < h.h; y += 1) for (let x = 0; x < h.w; x += 1) if (h.m[y * h.w + x]) { const u = h.x0 + x - g.x0, v = h.y0 + y - g.y0; if (u >= 0 && v >= 0 && u < g.w && v < g.h) part[v * g.w + u] = 1; } } }
  // (an arm read a little off its line, hair, a strap: his own ink that hangs on him)
  // (never on from his fist: what he holds is not him)
  // (on the line from his hip to his knee to his foot - where his leg crosses the rim of what he stands on, that bit of the leg is his)
  const LEGS = [[3, 8], [8, 9], [3, 10], [10, 11]], onLeg = (k: number) => { const x = g.x0 + (k % g.w), y = g.y0 + ((k / g.w) | 0); for (const [a, c] of LEGS) { const ax = J[2 * a] * s, ay = J[2 * a + 1] * s, vx = J[2 * c] * s - ax, vy = J[2 * c + 1] * s - ay, L = vx * vx + vy * vy || 1, t = Math.max(0, Math.min(1.15, ((x - ax) * vx + (y - ay) * vy) / L)); if (Math.hypot(x - ax - t * vx, y - ay - t * vy) <= 0.4 * R) return true; } return false; };
  const foot = (k: number) => [9, 11].some((j) => Math.hypot(g.x0 + (k % g.w) - J[2 * j] * s, g.y0 + ((k / g.w) | 0) - J[2 * j + 1] * s) < 1.1 * R);
  // (Dec 4, Arthur's screenshot: green ran along the trampoline's rim and onto its mat where his feet touch it) hair and straps hang from
  // his head and body, never from his feet: what touches his feet is what he stands on. And nothing that is scenery standing still.
  const tip = Math.fround(1.2), fist = (k: number) => g.t[k] === tip && (g.own[k] === 4 || g.own[k] === 6); let edge: number[] = []; for (let k = 0; k < part.length; k += 1) if (part[k] && !fist(k)) edge.push(k);
  for (let step = 0; step < 4 * R && edge.length; step += 1) { const next: number[] = []; for (const k of edge) { const x = k % g.w; for (const z of [x ? k - 1 : -1, x < g.w - 1 ? k + 1 : -1, k - g.w, k + g.w]) if (z >= 0 && z < part.length && g.loose[z] && !part[z] && (!fixed(z) || onLeg(z))) { part[z] = 1; next.push(z); } } edge = next; }
  // (his own shin and foot near what he stands on: a short way only - half a head - so it never runs on along the rim)
  edge = []; for (let k = 0; k < part.length; k += 1) if (part[k] && foot(k)) edge.push(k);
  for (let step = 0; step < 0.5 * R && edge.length; step += 1) { const next: number[] = []; for (const k of edge) { const x = k % g.w; for (const z of [x ? k - 1 : -1, x < g.w - 1 ? k + 1 : -1, k - g.w, k + g.w]) if (z >= 0 && z < part.length && g.loose[z] && !part[z] && (!fixed(z) || onLeg(z))) { part[z] = 1; next.push(z); } } edge = next; }
  // (a shoe of a man who stands on one spot: a small piece of his colour on his foot)
  const seen = new Uint8Array(part.length);
  function fixed(k: number): boolean { const g = gNow; if (!stood) return false; const X = (((g.x0 + (k % g.w)) / s) >> 2) - b.slid[2 * i], Y = (((g.y0 + ((k / g.w) | 0)) / s) >> 2) - b.slid[2 * i + 1]; return X >= 0 && Y >= 0 && X < W >> 2 && stood.has(1e7 + Y * (W >> 2) + X); }
  if (!process.env.MAN_NO_SHOE) for (let k0 = 0; k0 < part.length; k0 += 1) { if (seen[k0] || part[k0] || g.own[k0] !== 99 || g.not[k0]) continue; let onFoot = false; const all = [k0]; seen[k0] = 1; let a0 = g.w, a1 = 0, b0 = g.h, b1 = 0, on = 0; for (let n = 0; n < all.length; n += 1) { const k = all[n], x = k % g.w, y = (k / g.w) | 0; if (!onFoot && foot(k)) onFoot = true; a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); for (const z of [x ? k - 1 : -1, x < g.w - 1 ? k + 1 : -1, k - g.w, k + g.w]) { if (z < 0 || z >= part.length) continue; if (part[z]) on += 1; else if (!seen[z] && g.own[z] === 99 && !g.not[z]) { seen[z] = 1; all.push(z); } } }
    let still = 0; for (const k of all) if (fixed(k)) still += 1; const box = (a1 - a0 + 1) * (b1 - b0 + 1), solid = all.length >= 0.45 * box; if (on > 0 && still < 0.5 * all.length && Math.max(a1 - a0, b1 - b0) < (onFoot ? (solid ? 1.2 : 0) : on >= 6 ? 1 : 0) * R) for (const k of all) part[k] = 1; }   // (or a bit missing in the middle of a limb)
  // (Dec 4, Arthur's screenshot: green scratches on the trampoline's dipped mat) a black man's ink is "darker than a fixed level"; a dark grey
  // mat passes that too. Where everything round it is dark, a pixel is his line only when it is clearly darker than what is round it.
  if (black(b)) { const BS = 8, bw = Math.ceil(f.w / BS), bh = Math.ceil(f.h / BS), sum = new Float32Array(bw * bh), cnt = new Uint16Array(bw * bh);
    const y0 = Math.max(0, Math.floor(g.y0 / BS) - 1), y1 = Math.min(bh - 1, Math.ceil((g.y0 + g.h) / BS) + 1), x0 = Math.max(0, Math.floor(g.x0 / BS) - 1), x1 = Math.min(bw - 1, Math.ceil((g.x0 + g.w) / BS) + 1);
    for (let by = y0; by <= y1; by += 1) for (let bx = x0; bx <= x1; bx += 1) for (let y = by * BS; y < Math.min(f.h, by * BS + BS); y += 2) for (let x = bx * BS; x < Math.min(f.w, bx * BS + BS); x += 2) { const q = 3 * (y * f.w + x); sum[by * bw + bx] += f.rgb[q] + f.rgb[q + 1] + f.rgb[q + 2]; cnt[by * bw + bx] += 1; }
    const round = (x: number, y: number) => { const bx = Math.min(bw - 1, Math.floor(x / BS)), by = Math.min(bh - 1, Math.floor(y / BS)); let a = 0, n = 0; for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) { const X = bx + u, Y = by + v; if (X < 0 || Y < 0 || X >= bw || Y >= bh || !cnt[Y * bw + X]) continue; a += sum[Y * bw + X]; n += cnt[Y * bw + X]; } return n ? a / n : 765; };
    const hr = 2 * hd.r * s * 1.3, hX = 2 * hd.x * s, hY = 2 * hd.y * s;
    for (let k = 0; k < part.length; k += 1) { if (!part[k]) continue; const x = g.x0 + (k % g.w), y = g.y0 + ((k / g.w) | 0); if (Math.hypot(x - hX, y - hY) < hr) continue; const L = round(x, y); if (L > 330) continue; const q = 3 * (y * f.w + x); if (f.rgb[q] + f.rgb[q + 1] + f.rgb[q + 2] > L - 60) part[k] = 0; } }
  return { g, part };
}
const black = (b: BodyRead) => b.colour[0] + b.colour[1] + b.colour[2] < 150;

/** what he filled: a whole figure? -> that figure's pixels on every picture (and the scenery his colour ran into) */
export async function manThing(sharp: SharpLike, file: (i: number) => string, count: number, own: number, inStroke: (x: number, y: number) => boolean, box: { x: number; y: number; w: number; h: number }, load: (i: number) => Promise<Half>, key: string, now: ((i: number) => Promise<Half>) | null = null, goes = false): Promise<Man | null> {
  const { all } = await figuresOn(sharp, file, own, box), f = await load(own), s = f.w / W; let who: (typeof all)[number] | null = null, top = 0;
  const near = (x: number, y: number, r: number) => { for (let v = -r; v <= r; v += 1) for (let u = -r; u <= r; u += 1) if (x + u >= 0 && y + v >= 0 && x + u < f.w && y + v < f.h && inStroke(x + u, y + v)) return true; return false; };
  for (const g of all) { if (!g.J) continue; const X = 2 * g.head.x * s, Y = 2 * g.head.y * s, r = 1.7 * g.head.r * s; let n = 0, on = 0;
    for (let y = Math.floor(Y - r); y <= Y + r; y += 2) for (let x = Math.floor(X - r); x <= X + r; x += 2) if (Math.hypot(x - X, y - Y) <= r) { n += 1; if (x >= 0 && y >= 0 && x < f.w && y < f.h && inStroke(x, y)) on += 1; }
    const head = on / Math.max(1, n); if (head < 0.6) continue; let a = 0, t = 0; for (const [p, q] of PARTS) for (const u of [0.2, 0.5, 0.8]) { t += 1; if (near(Math.round((g.J[2 * p] + (g.J[2 * q] - g.J[2 * p]) * u) * s), Math.round((g.J[2 * p + 1] + (g.J[2 * q + 1] - g.J[2 * p + 1]) * u) * s), 3)) a += 1; }
    if (process.env.MF_DEBUG) console.log("man?", { head: +head.toFixed(2), body: +(a / t).toFixed(2) }); const v = head + a / t + 0.2 * Math.log2(g.head.r) + 2 * g.head.round; if (a / t > 0.5 && v > top) { top = v; who = g; } }   // (a knot where lines cross is round, too: his head is the biggest and the roundest)
  if (!who) return null;
  const b = await bodyOf(sharp, file, count, own, { head: who.head, colour: who.colour }, key); if (!b) return null;
  const pins = new Map<number, (J: Float64Array) => number>(), st = bodyStory(b.poses, b.R, pins); if (!st[own]) return null;
  const mine = manOn(b, own, st[own]!, f); if (!mine) return null;
  // (really the whole of him: most of his ink is filled)
  let ink = 0, hit = 0; for (let k = 0; k < mine.part.length; k += 1) if (mine.part[k]) { ink += 1; if (inStroke(mine.g.x0 + (k % mine.g.w), mine.g.y0 + ((k / mine.g.w) | 0))) hit += 1; } if (process.env.MF_DEBUG) console.log("man:", { ink, hit }); if (hit < 0.6 * ink) return null;
  // (a man who hardly moves from his spot is in the scenery's picture himself: where he stands on this picture, that is him)
  const stood = new Set<number>(), PW = W >> 2; for (let k = 0; k < mine.part.length; k += 1) if (mine.part[k]) { const X = (((mine.g.x0 + (k % mine.g.w)) / s) >> 2) - b.slid[2 * own], Y = (((mine.g.y0 + ((k / mine.g.w) | 0)) / s) >> 2) - b.slid[2 * own + 1]; for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) if (X + u >= 0 && Y + v >= 0 && X + u < PW) stood.add((Y + v) * PW + X + u); }
  // (and is that "scenery" there when he is AWAY? A man who lies on the floor for the last third of the clip, shoes of one who hardly moves: no - then it is him)
  { const CW = W >> 2, CH = b.H >> 2, far = new Uint8Array(CW * CH), inked = new Uint8Array(CW * CH), look = [...new Set(Array.from({ length: 18 }, (_, k) => Math.floor(((k + 0.5) * count) / 18)))];
    for (const i of look) { const J = st[i], hd = b.story.at[i]; if (!J || !hd) continue; const h = await load(i), his1 = isHis(b, h), sx = b.slid[2 * i], sy = b.slid[2 * i + 1];
      for (let Y = 0; Y < CH; Y += 1) for (let X = 0; X < CW; X += 1) { const x = 4 * (X + sx) + 2, y = 4 * (Y + sy) + 2; if (x < 0 || y < 0 || x >= W || y >= b.H || (x - 2 * hd.x) ** 2 + (y - 2 * hd.y) ** 2 < (3.4 * hd.r) ** 2) continue; let near1 = false; for (const [p, q] of PARTS) { const ax = J[2 * p], ay = J[2 * p + 1], dx = J[2 * q] - ax, dy = J[2 * q + 1] - ay; let u = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-6); u = u < 0 ? 0 : u > 1 ? 1 : u; if ((ax + u * dx - x) ** 2 + (ay + u * dy - y) ** 2 < b.R * b.R) { near1 = true; break; } } if (near1) continue;
        const c = Y * CW + X; far[c] += 1; let ink1 = false; for (let v = -3; v <= 3 && !ink1; v += 2) for (let u = -3; u <= 3; u += 2) { const px = Math.round((x + u) * s), py = Math.round((y + v) * s); if (px >= 0 && py >= 0 && px < h.w && py < h.h && his1(py * h.w + px)) { ink1 = true; break; } } if (ink1) inked[c] += 1; } }
    for (let c = 0; c < far.length; c += 1) if (far[c] >= 3 && inked[c] <= 0.34 * far[c]) stood.add(c); else if (far[c] >= 3 && inked[c] >= 0.7 * far[c]) stood.add(1e7 + c); }   // (1e7 + : surely scenery, it is there without him)
  // what else his colour ran into
  const his0 = isHis(b, f), rest: number[] = []; let filled = 0; for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) { if (!inStroke(x, y)) continue; filled += 1; if (!his0(y * f.w + x)) continue; const u = x - mine.g.x0, v = y - mine.g.y0; let him = false; for (let d = -2; d <= 2 && !him; d += 2) for (let e = -2; e <= 2; e += 2) if (u + e >= 0 && v + d >= 0 && u + e < mine.g.w && v + d < mine.g.h && mine.part[(v + d) * mine.g.w + u + e]) { him = true; break; } if (!him && onPlate(b, own, x, y, s)) rest.push(x, y); }
  if (!goes && filled > 14 * ink) return null;   // (he filled the cave, not the man)
  // (on his own picture: every bit he filled that hangs on him and is not scenery)
  const all1 = mine.part.slice(); { const q: number[] = []; for (let k = 0; k < all1.length; k += 1) if (all1[k]) q.push(k); for (let n = 0; n < q.length; n += 1) { const k = q[n], x = k % mine.g.w; for (const z of [x ? k - 1 : -1, x < mine.g.w - 1 ? k + 1 : -1, k - mine.g.w, k + mine.g.w]) { if (z < 0 || z >= all1.length || all1[z] || mine.g.not[z]) continue; const X = mine.g.x0 + (z % mine.g.w), Y = mine.g.y0 + ((z / mine.g.w) | 0); if (!inStroke(X, Y) || !his0(Y * f.w + X) || onPlate(b, own, X, Y, s)) continue; all1[z] = 1; q.push(z); } } } mine.part.set(all1);
  const ground = !goes && rest.length / 2 > 0.12 * ink ? rest : [], masks = new Map<number, HalfMask>(), lost = new Set<number>(); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const J = st[i]; if (!J || !b.story.at[i]) { lost.add(i); continue; } const h = await load(i), n1 = now ? await now(i) : null, m = i === own ? mine : manOn(b, i, J, h, n1, stood); if (process.env.MAN_DEBUG && m) ((globalThis as { man?: Map<number, unknown> }).man ??= new Map()).set(i, { ...m, J, h }); if (!m) { lost.add(i); continue; } const out = cutOut({ read: b }, m.g, m.part, h, n1); if (!out) { lost.add(i); continue; }
    masks.set(i, ground.length ? withGround(b, own, i, f, h, ground, out, m) : out); } }));
  if (process.env.MF_DEBUG) console.log("man found:", masks.size, "of", count, "ground", ground.length / 2); if (masks.size < 0.5 * count || !masks.has(own)) return null;
  return { masks, lost, dark: b.colour[0] + b.colour[1] + b.colour[2] < 330 };
}
/** is there something drawn in the scenery's own picture? */
function onPlate(b: BodyRead, i: number, x: number, y: number, s: number): boolean { const PW = W >> 2, p = b.plates[b.of[i]], X = ((x / s) >> 2) - b.slid[2 * i], Y = ((y / s) >> 2) - b.slid[2 * i + 1]; for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) { if (X + u < 0 || Y + v < 0 || X + u >= PW) continue; const e = 3 * ((Y + v) * PW + X + u); if (e + 2 < p.length && p[e] + p[e + 1] + p[e + 2] < 520) return true; } return false; }
/** the ground (a rope, a mat) he filled too: the same places, moved as the camera moved, where they look the same and he is not in front */
function withGround(b: BodyRead, own: number, i: number, f: Half, h: Half, ground: readonly number[], man: HalfMask, m: { g: Inked; part: Uint8Array }): HalfMask {
  const s = f.w / W, his = isHis(b, h), sx = Math.round(4 * (b.slid[2 * i] - b.slid[2 * own]) * s), sy = Math.round(4 * (b.slid[2 * i + 1] - b.slid[2 * own + 1]) * s); let bx = sx, by = sy, best = -1; const step = 2 * Math.max(1, Math.floor(ground.length / 800));
  for (let d = -4; d <= 4; d += 1) for (let e = -4; e <= 4; e += 1) { let n = 0; for (let k = 0; k < ground.length; k += step) { const x = ground[k] + sx + e, y = ground[k + 1] + sy + d; if (x >= 0 && y >= 0 && x < h.w && y < h.h && his(y * h.w + x)) n += 1; } const v = n - 0.02 * (Math.abs(d) + Math.abs(e)); if (v > best) { best = v; bx = sx + e; by = sy + d; } }
  // (the camera may have moved further than the body reader saw: looked for wider)
  const all = Math.ceil(ground.length / step); if (best < 0.6 * all) for (let d = -16; d <= 16; d += 1) for (let e = -60; e <= 60; e += 3) { let n = 0; for (let k = 0; k < ground.length; k += step) { const x = ground[k] + e, y = ground[k + 1] + d; if (x >= 0 && y >= 0 && x < h.w && y < h.h && his(y * h.w + x)) n += 1; } const v = n - 0.02 * (Math.abs(d) + Math.abs(e)); if (v > best + 0.05 * all) { best = v; bx = e; by = d; } }
  // (Dec 4, Arthur's screenshot: green scratches on the trampoline's mat where it dips under his feet) the ground goes along only where it
  // still lies as it lay - most of it in place - and each point only where this picture looks there as his picture looked
  if (best < 0.75 * all) return man;
  const sameAs = (x: number, y: number, X: number, Y: number) => { const a = 3 * (y * h.w + x), c = 3 * (Y * f.w + X); return Math.abs(h.rgb[a] - f.rgb[c]) + Math.abs(h.rgb[a + 1] - f.rgb[c + 1]) + Math.abs(h.rgb[a + 2] - f.rgb[c + 2]) < 45; };
  const pts: number[] = []; let x0 = man.x0, y0 = man.y0, x1 = man.x0 + man.w - 1, y1 = man.y0 + man.h - 1;
  for (let k = 0; k < ground.length; k += 2) { const x = ground[k] + bx, y = ground[k + 1] + by; if (x < 0 || y < 0 || x >= h.w || y >= h.h || !his(y * h.w + x) || !sameAs(x, y, ground[k], ground[k + 1])) continue; const u = x - m.g.x0, v = y - m.g.y0; if (u >= 0 && v >= 0 && u < m.g.w && v < m.g.h && m.g.loose[v * m.g.w + u]) continue; pts.push(x, y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!pts.length) return man; const w = x1 - x0 + 1, hh = y1 - y0 + 1, o = new Uint8Array(w * hh); let n = 0; for (let y = 0; y < man.h; y += 1) for (let x = 0; x < man.w; x += 1) if (man.m[y * man.w + x]) { o[(man.y0 + y - y0) * w + man.x0 + x - x0] = 1; n += 1; }
  for (let k = 0; k < pts.length; k += 2) { const q = (pts[k + 1] - y0) * w + pts[k] - x0; if (!o[q]) { o[q] = 1; n += 1; } }
  // (what must stay and is filled now need not stay)
  let keep = man.keep; if (keep) { const km = keep.m.slice(); for (let y = 0; y < keep.h; y += 1) for (let x = 0; x < keep.w; x += 1) { const X = keep.x0 + x - x0, Y = keep.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < hh && o[Y * w + X]) km[y * keep.w + x] = 0; } keep = { ...keep, m: km }; }
  return { x0, y0, w, h: hh, m: o, count: n, tight: true, ...(keep ? { keep } : {}) };
}
