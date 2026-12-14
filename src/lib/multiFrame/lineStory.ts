/** (Dec 9) HIS LINE OF A DRAWING, FOLLOWED ALONG THE DRAWING'S OWN LINES - no AI, no card time.
 *
 *  A stick figure is plain lines of one ink: Meta cannot hold one limb of it (at its size a limb is one pixel wide), the spot tracker has
 *  nothing to hold on to, a shape cut cannot bend. But the picture itself shows the lines. So:
 *   - on his picture the lines under his paint are HIS LINE; every other line round it is known too;
 *   - on every next picture each known line is looked for as a WAY along that picture's lines: about as long, as thin, and starting where
 *     the line HANGS (a limb turns about its joint: the ring round a head it hangs on, the end of the line it hangs on) - or where it lay;
 *   - a pixel is one line's only: the lines that lie where they lay take theirs first, the unsure ones are decided together, cheapest in
 *     all. What is left over hanging at his joint, as long and as thin as his line, IS his line - however fast it swung;
 *   - no such way = his line is hidden on that picture: nothing is coloured there. It comes back at the same joint.
 *  Nothing here knows what a "figure" or an "arm" is: lines, thick places, and what hangs on what. */
import { readAhead, sharedReads } from "./readAhead.ts";
import { readingsApart } from "./storyPool.ts";
import { netOf, type Net } from "./jointPart.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

type XY = { x: number; y: number };
type Graph = { x0: number; y0: number; w: number; h: number; ink: Uint8Array; net: Net; B: { x: number; y: number; deep: number; at: number }[]; linePts: number[][]; jointPts: number[][]; /** per point: its line, -1 at a joint */ lineOf: Int32Array };
/** what an end of a line hangs on: how sure lately (0-1), on how many pictures, and where (a thick place: how far from its middle; a line: how far along it, 0-1) */
type Hang = { s: number; n: number; a: number; /** on a line: how far (pixels) the place slid along it lately - a foot walking on the ground slides, a shoulder does not */ v: number };
type Track = { id: number; his: boolean; /** WHAT KIND OF LINE IT IS, told from the drawing alone: on how many pictures each end was on something thick (K), at a joint where lines part (J), a free end (F), in the middle of a line (M); and on how many it ran through such a joint */ role: [Record<string, number>, Record<string, number>]; thru: number; /** his line, or its twin (the other leg, the other arm: as long, as thin, from the same joint) - both are followed by the same careful rules, so that neither takes the other's line */ care: boolean; pts: XY[]; hidden: number; L: number; L0: number; T: number; seen: number; hang: [Map<string, Hang>, Map<string, Hang>]; /** each end: cut off in the middle of a line (true) or at a joint / a free end (false) */ cut: [boolean, boolean]; /** sharp corners onto a through-line that the line had on his picture */ turn0: number; /** on how many pictures each end held on to something thick (a hammer, a head) */ hold: [number, number]; /** the furthest it ever moved from one picture to the next (pixels, the middle of its points) */ vmax: number; /** pictures in a row it ran straight on into another line with no joint between: [that line, at its end, how many] */ on?: [number, number, number] };
type Blob = { id: number; x: number; y: number; r: number };
type Cand = { w: number[]; e: 0 | 1; kind: number; mid: boolean; /** it ends at a joint, and these pixels run straight on from there, as thin */ ext: number[] | null; Dabs: number; Drel: number; dl: number; thick: number; tm: number; /** sharp corners onto a through-line */ turn: number; anchored: boolean; cost: number };
export type LineStory = { /** per picture: how far the ends of his line are from what they always sat on (0 = as always, 2 = both ends on something new) */ fit?: Map<number, number>; /** his line on each picture where it is seen (his own picture too) */ parts: Map<number, HalfMask>; /** pictures where his line is hidden */ hidden: number[]; /** the pictures from where his line was not followed on (the drawing was lost there) */ stops: number[]; /** how long his line is on his picture (half pixels) */ long: number; /** how many lines he painted */ lines: number; notes: Map<number, string>; /** where his line was picked up anew between two known pictures: at p, in the gap after a and before b */ picked?: { p: number; a: number; b: number }[] };
export type StoryDebug = (k: number, g: { x0: number; y0: number; w: number; h: number; B: { x: number; y: number }[] }, owner: Int32Array, his: ReadonlySet<number>) => void;

const E = (n: string, d: number) => { const v = process.env[n]; return v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d; };
const med = (v: number[]) => { if (v.length < 3) return (v.length === 2 ? Math.max(v[0], v[1]) : v[0]) ?? 0; const s = Float64Array.from(v).sort(); return s[s.length >> 1]; };   // (Dec 9 night, speed: the same middle value - sorted as numbers, without a call per pair)
const at = (P: XY[], f: number): XY => P[Math.min(P.length - 1, Math.max(0, Math.round(f * (P.length - 1))))];

/** the picture's pixels drawn in this ink inside a box (as thingTrack.onInk: at least half as strong as the ink, not plainly another colour) */
/** is this one pixel ink of his line's colour? (the same test as inkIn) */
function isInk(h: Half, ink: readonly number[], x: number, y: number): boolean { if (x < 0 || y < 0 || x >= h.w || y >= h.h) return false;
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = Math.max(1, vx * vx + vy * vy + vz * vz), q = 3 * (y * h.w + x), a = h.rgb[q] - 255, b = h.rgb[q + 1] - 255, c = h.rgb[q + 2] - 255, t = (a * vx + b * vy + c * vz) / n2, rx = a - t * vx, ry = b - t * vy, rz = c - t * vz;
  return t >= 0.5 && rx * rx + ry * ry + rz * rz <= 36 * 36; }
function inkIn(h: Half, ink: readonly number[], x0: number, y0: number, w: number, hh: number): HalfMask {
  const vx = ink[0] - 255, vy = ink[1] - 255, vz = ink[2] - 255, n2 = Math.max(1, vx * vx + vy * vy + vz * vz), m = new Uint8Array(w * hh); let count = 0;
  for (let v = 0; v < hh; v += 1) for (let u = 0; u < w; u += 1) { const q = 3 * ((y0 + v) * h.w + x0 + u), a = h.rgb[q] - 255, b = h.rgb[q + 1] - 255, c = h.rgb[q + 2] - 255, t = (a * vx + b * vy + c * vz) / n2, rx = a - t * vx, ry = b - t * vy, rz = c - t * vz;
    if (t >= 0.5 && rx * rx + ry * ry + rz * rz <= 36 * 36) { m[v * w + u] = 1; count += 1; } }
  return { x0, y0, w, h: hh, m, count };
}
/** one picture's lines inside a box: the middle-line pixels as points, per line in order, per joint */
function graphOf(h: Half, ink: readonly number[], pts: XY[], pad: number): Graph {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(h.w - 1, Math.ceil(x1 + pad)); y1 = Math.min(h.h - 1, Math.ceil(y1 + pad));
  const w = Math.max(1, x1 - x0 + 1), hh = Math.max(1, y1 - y0 + 1), mask = inkIn(h, ink, x0, y0, w, hh), net = netOf(mask, 4), B: Graph["B"] = [], idx = new Map<number, number>();
  const add = (i: number) => { idx.set(i, B.length); B.push({ x: x0 + (i % w), y: y0 + ((i / w) | 0), deep: net.deep[i], at: i }); };
  for (const ln of net.lines) for (const i of ln.px) if (!idx.has(i)) add(i); for (const jt of net.joints) for (const i of jt.px) if (!idx.has(i)) add(i);
  const linePts = net.lines.map((ln) => ln.px.map((i) => idx.get(i)!)), lineOf = new Int32Array(B.length).fill(-1); linePts.forEach((P, m) => { for (const i of P) if (!net.jointAt[B[i].at]) lineOf[i] = m; });
  return { x0, y0, w, h: hh, ink: mask.m, net, B, linePts, jointPts: net.joints.map((jt) => jt.px.map((i) => idx.get(i)!)), lineOf };
}
/** how often a way turns a sharp corner at a joint onto (or off) a line that runs straight through that joint. A limb does not do that:
 *  the ground under a foot, the body an arm hangs on, are other lines. */
/** the sharpest corner of a way near point i (within r points, a turn of more than 30 degrees): its place, or -1 where the way runs straight */
/** the corners of a line (a turn of 30 degrees or more, at its sharpest point), in order along it */
function bendsOf(g: Graph, w: number[]): number[] { const { B } = g, n = w.length, s = Math.max(4, Math.round(0.07 * n)), lim = Math.cos((30 * Math.PI) / 180), out: number[] = [];
  const cAt = (j: number) => { const a = B[w[j - s]], q = B[w[j]], b = B[w[j + s]], ux = q.x - a.x, uy = q.y - a.y, vx = b.x - q.x, vy = b.y - q.y; return (ux * vx + uy * vy) / ((Math.hypot(ux, uy) || 1) * (Math.hypot(vx, vy) || 1)); };
  for (let j = s; j <= n - 1 - s; j += 1) { if (cAt(j) >= lim) continue; let best = j, bc = cAt(j), q = j + 1; for (; q <= n - 1 - s && cAt(q) < lim; q += 1) { const c = cAt(q); if (c < bc) { bc = c; best = q; } } out.push(best); j = q; }
  return out; }
function bendNear(g: Graph, w: number[], i: number, r: number): number { const { B } = g, n = w.length, s = Math.max(4, Math.round(0.07 * n)); let best = -1, bc = Math.cos((30 * Math.PI) / 180);
  for (let j = Math.max(s, i - r); j <= Math.min(n - 1 - s, i + r); j += 1) { const a = B[w[j - s]], q = B[w[j]], b = B[w[j + s]], ux = q.x - a.x, uy = q.y - a.y, vx = b.x - q.x, vy = b.y - q.y, c = (ux * vx + uy * vy) / ((Math.hypot(ux, uy) || 1) * (Math.hypot(vx, vy) || 1)); if (c < bc) { bc = c; best = j; } }
  return best; }
function turnsOf(g: Graph, w: number[]): number { const { B } = g, n = w.length; let turns = 0, q = 0;
  while (q < n) { const j = g.net.jointAt[B[w[q]].at] - 1; if (j < 0) { q += 1; continue; } let e = q; while (e + 1 < n && g.net.jointAt[B[w[e + 1]].at] - 1 === j) e += 1;
    if (q > 0 && e < n - 1) { let cx = 0, cy = 0; for (let k = q; k <= e; k += 1) { cx += B[w[k]].x; cy += B[w[k]].y; } cx /= e - q + 1; cy /= e - q + 1;
      const a = B[w[Math.max(0, q - 8)]], b = B[w[Math.min(n - 1, e + 8)]], ix = cx - a.x, iy = cy - a.y, ox = b.x - cx, oy = b.y - cy, il = Math.hypot(ix, iy) || 1, ol = Math.hypot(ox, oy) || 1;
      if ((ix * ox + iy * oy) / (il * ol) < 0.64) { const lin = g.lineOf[w[q - 1]], lout = g.lineOf[w[e + 1]];
        for (const m of g.net.joints[j].lines) { const P = g.linePts[m]; if (m === lin || m === lout || P.length < 6) continue; const far = B[g.net.lines[m].a === j ? P[Math.min(P.length - 1, 7)] : P[Math.max(0, P.length - 8)]], kx = far.x - cx, ky = far.y - cy, kl = Math.hypot(kx, ky) || 1;
          if ((kx * ix + ky * iy) / (kl * il) > 0.866 || -(kx * ox + ky * oy) / (kl * ol) > 0.866) { turns += 1; break; } } } }
    q = e + 1; }
  return turns; }
/** every way along the lines that starts on a pixel `sc` allows (on a line: from the best pixel of each allowed stretch) and is lo..hi
 *  long: point indices in order (a joint's pixels come as one stop). A way ends at a free end (kind 2), at a joint it passes (1), or cut
 *  off at length L in the middle of a line (0). */
function waysFrom(g: Graph, sc: (p: XY) => number, L: number, lo: number, hi: number, max = 700): { w: number[]; kind: number }[] {
  const out: { w: number[]; kind: number }[] = [], { net, B, linePts, jointPts } = g; let budget = max;
  const emit = (w: number[], kind: number) => { if (w.length >= lo && budget > 0) { out.push({ w: w.slice(), kind }); budget -= 1; } };
  const fromJoint = (j: number, via: number, w: number[], seen: Set<number>) => { if (budget <= 0) return; const jt = net.joints[j]; if (!jt) return;
    const mark = w.length; for (const i of jointPts[j]) w.push(i);
    if (jt.end || jt.lines.length <= 1) { emit(w, 2); w.length = mark; return; }
    if (w.length >= lo && w.length <= hi) emit(w, 1);
    if (w.length < hi && !seen.has(j)) { seen.add(j); for (const m of jt.lines) { if (m === via) continue; const ln = net.lines[m]; if (ln.a === j) along(m, 0, 1, w, seen); if (ln.b === j && (ln.a !== j || ln.px.length > 1)) along(m, ln.px.length - 1, -1, w, seen); } seen.delete(j); }
    w.length = mark; };
  const along = (m: number, o: number, d: number, w: number[], seen: Set<number>) => { if (budget <= 0) return; const P = linePts[m], ln = net.lines[m], mark = w.length; let cutL = false;
    for (let t = o; t >= 0 && t < P.length; t += d) { w.push(P[t]); if (w.length === Math.round(L)) { emit(w, 0); cutL = true; } if (w.length >= hi) { w.length = mark; return; } }
    const j = d > 0 ? ln.b : ln.a; if (j >= 0) fromJoint(j, m, w, seen); else if (!cutL) emit(w, 2);
    w.length = mark; };
  net.lines.forEach((_, m) => { const P = linePts[m]; if (!P.length) return; let bt = -1, bd = Infinity; const go = () => { if (bt >= 0) { along(m, bt, 1, [], new Set()); along(m, bt, -1, [], new Set()); } bt = -1; bd = Infinity; };
    for (let t = 0; t < P.length; t += 1) { const d = sc(B[P[t]]); if (d === Infinity) { go(); continue; } if (d < bd) { bd = d; bt = t; } } go(); });
  net.joints.forEach((jt, j) => { if (!jointPts[j].some((i) => sc(B[i]) < Infinity)) return; const seen = new Set<number>([j]);
    for (const m of jt.lines) { const ln = net.lines[m]; if (ln.a === j) along(m, 0, 1, [...jointPts[j]], seen); if (ln.b === j && ln.a !== j) along(m, ln.px.length - 1, -1, [...jointPts[j]], seen); } });
  return out;
}
/** the thick places of a picture (a head, a hammer's head): middle pixels that lie deep - each place is its deepest pixel and how deep it is */
function blobsOf(g: Graph, tb: number): { x: number; y: number; r: number }[] { const out: { x: number; y: number; r: number }[] = [];
  for (const p of g.B.filter((q) => q.deep >= tb).sort((a, b) => b.deep - a.deep)) if (!out.some((o) => Math.hypot(o.x - p.x, o.y - p.y) <= o.r + 3)) out.push({ x: p.x, y: p.y, r: p.deep });
  return out; }

/** his line through the whole clip. null: his paint lies on no line of this ink on his picture. */
/** HIS LINE THROUGH THE WHOLE CLIP, CHECKED. It is followed on from his picture; then, from the last picture it was seen on, it is followed
 *  BACK towards his picture. Where the way back is plainly on another line than the way out, the line was mixed up somewhere in between
 *  (it slid onto the body, it came back as the other leg): the pictures past that point are not his line for sure, and are left alone. */
/** (Dec 9 noon) THREE READINGS, ONE ANSWER. Which pixels of a picture count as ink is a reading, not a fact: a shade more or less and
 *  two lines that nearly touch join or part. Where two same-ink limbs cross, the follower's choice between them hung on that - the same
 *  edit landed on the right arm, the other arm or the body line, by the shade of the picture he happened to paint on. So his line is
 *  followed three times, the ink read as given, a little stronger and a little weaker, and a picture gets his colour where two readings
 *  put his line on the same line (or one sees it and the others see nothing). Where they point at different lines it is "not sure":
 *  never a guess. MF_LS_VOTE=0: one reading, as before. */
export async function lineStory(read: (k: number) => Promise<Half>, count: number, own: number, stroke: HalfMask, ink: readonly number[], debug?: StoryDebug): Promise<LineStory | null> {
  // (Dec 9 night, speed: the three readings walk the same pictures side by side - a picture is read from the disk once for all three, and
  //  the next pictures are read while this one is looked at. The same pictures, the same answers. MF_READ_AHEAD=0: as before.)
  if (process.env.MF_READ_AHEAD !== "0") { const one = sharedReads(read); read = (k: number) => one(k); }
  const walker = () => (process.env.MF_READ_AHEAD !== "0" ? readAhead(read, count) : read);
  if (E("MF_LS_VOTE", 1) <= 0) return lineStoryFull(walker(), count, own, stroke, ink, debug);
  const shade = (f: number) => ink.map((v) => Math.max(0, Math.min(255, Math.round(255 + f * (v - 255))))), facs = (process.env.MF_LS_VOTES ?? "1.2,0.85").split(",").map(Number).filter((f) => f > 0), shades = facs.map(shade);
  // (they run side by side: the pictures are read while another reading computes)
  // (Dec 12: each on a core of its own - storyPool.ts; the same code, the same answers. Not possible: as before, here.)
  const apart = debug ? null : await readingsApart(read, count, own, stroke, [ink, ...shades]);
  const [F, ...Rs] = apart ?? await Promise.all([lineStoryFull(walker(), count, own, stroke, ink, debug), ...shades.map((sh) => lineStoryFull(walker(), count, own, stroke, sh).catch(() => null))]); if (!F || !Rs.some(Boolean)) return F;
  const alike = (a: HalfMask, b: HalfMask) => { let n = 0; const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h); for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) n += 1; return n >= 0.5 * Math.min(a.count, b.count); };
  // WHICH READING, PICTURE BY PICTURE: THE ONE THAT MOVES ON SMOOTHLY. From his own picture outwards the three readings are one chain of
  // choices; going from one picture's line to the next picture's costs how far the line moved (pixels, mean nearest distance). The
  // cheapest chain is his line: a reading that jumps onto another line, while a line stands where his was, is left at that picture.
  // A picture keeps his colour when the chosen line is the only one seen there, or two readings agree on it, or - one reading against
  // the others - it was plainly the nearer one (by VM pixels) at the picture where they parted. Else "not sure".
  const CAP = E("MF_LS_VCAP", 200), FREE = E("MF_LS_VFREE", 14), WIN = E("MF_LS_VWIN", 0.1), AGREE = E("MF_LS_VAGREE", 0.25), VM = E("MF_LS_VM", 6), VL = E("MF_LS_VL", 30), SKIP = E("MF_LS_VSKIP", 12), SK = E("MF_LS_VSK", 20), TK = E("MF_LS_VTK", 1.35), SCRAP = E("MF_LS_VSCRAP", 0.3), FB = E("MF_LS_VFB", 2), RKV = E("MF_LS_VRK", 30), RKD = E("MF_LS_VRKD", 0.4), FTMIN = E("MF_LS_VFTMIN", 0.75), FTK = E("MF_LS_VFTK", 2.5), STOOD = E("MF_LS_VSTOOD", 0);
  type VN = { m: HalfMask; n: number; pts: XY[]; /** the reading with the ink as given is one of them */ f: boolean; /** how far its ends are from what his line's ends always sat on */ rp: number; /** how solid the ink is at its less solid end (1 = on something thick, like a handle or a head) */ ft?: number };
  const ptsOf = (m: HalfMask): XY[] => { const st = Math.max(1, Math.round(m.count / 80)), o: XY[] = []; let c = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u] && c++ % st === 0) o.push({ x: m.x0 + u, y: m.y0 + v }); return o; };
  const d1 = (P: XY[], Q: XY[]) => { let t = 0; for (const a of P) { let b = 1e9; for (const q of Q) { const d = (a.x - q.x) * (a.x - q.x) + (a.y - q.y) * (a.y - q.y); if (d < b) b = d; } t += Math.sqrt(b); } return t / Math.max(1, P.length); }, fc = new Map<VN, Map<VN, number>>(), far = (a: VN, b: VN) => { let r = fc.get(a); if (!r) fc.set(a, (r = new Map())); let d = r.get(b); if (d === undefined) { d = 0.5 * (d1(a.pts, b.pts) + d1(b.pts, a.pts)); r.set(b, d); } return d; };
  // (HIS LINE IS AS THICK AS HIS LINE: a reading that took a plainly thicker thing for it - the handle of the hammer his hand is on, a
  // tube of the bike - is no reading of his line. How thick: twice the pixels over the pixels on the rim.)
  const thickOf = (m: HalfMask) => { let rim = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { if (!m.m[v * m.w + u]) continue; if (u === 0 || v === 0 || u === m.w - 1 || v === m.h - 1 || !m.m[v * m.w + u - 1] || !m.m[v * m.w + u + 1] || !m.m[(v - 1) * m.w + u] || !m.m[(v + 1) * m.w + u]) rim += 1; } return (2 * m.count) / Math.max(1, rim); };
  let thick0 = 0, fat = 0, stood = 0;
  // (A THING THAT WAS THERE ALL ALONG IS NOT HIS LINE. Where his line is hidden for a while, a reading may take a line that stands near
  // for it - a tube of the bike. But that tube stood on the very same spot on his own picture and on the pictures since, while his
  // line was somewhere else: ink on the same pixels on every one of some pictures between his own and this one, away from where his
  // line was on his own picture.)
  const HWv = (await read(own)).w, HHv = (await read(own)).h, cps = new Map<number, Uint8Array>();
  if (STOOD > 0) for (let q = 0; q < count; q += 1) { if (q !== own && q % 8 !== 0) continue; const h = await read(q), b = new Uint8Array(HWv * HHv); for (let y = 0; y < HHv; y += 1) for (let x = 0; x < HWv; x += 1) if (isInk(h, ink, x, y)) b[y * HWv + x] = 1; cps.set(q, b); }
  const stoodThere = (k: number, m: HalfMask): boolean => { if (STOOD <= 0) return false; const lo = Math.min(own, k), hi = Math.max(own, k), mid = [...cps.keys()].filter((q) => q !== own && q > lo && q < hi && Math.abs(q - k) >= 8).sort((a, b) => a - b); if (mid.length < 2) return false;
    const pick = mid.length <= 4 ? mid : [0, 1, 2, 3].map((j) => mid[Math.round((j * (mid.length - 1)) / 3)]), m0v = F.parts.get(own)!; let on0 = 0; const px: number[] = [];
    for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) { if (!m.m[v * m.w + u]) continue; const x = m.x0 + u, y = m.y0 + v; px.push(y * HWv + x); const a = x - m0v.x0, c = y - m0v.y0; if (a >= 0 && c >= 0 && a < m0v.w && c < m0v.h && m0v.m[c * m0v.w + a]) on0 += 1; }
    if (on0 >= 0.2 * px.length) return false;
    for (const q of [own, ...pick]) { const b = cps.get(q)!; let n = 0; for (const i of px) n += b[i]; if (n < STOOD * px.length) return false; }
    return true; };
  const nodesAt = (k: number): VN[] => { const out: VN[] = []; [F.parts.get(k), ...Rs.map((r) => r?.parts.get(k))].forEach((m, q) => { if (!m) return; if (thickOf(m) > TK * thick0 + 1) { fat += 1; return; } if (stoodThere(k, m)) { stood += 1; return; } const rp = (q === 0 ? F : Rs[q - 1])?.fit?.get(k) ?? 0, o = out.find((x) => alike(x.m, m)); if (o) { o.n += 1; o.rp = Math.min(o.rp, rp); if (q === 0) o.f = true; } else out.push({ m, n: 1, pts: ptsOf(m), f: q === 0, rp }); }); return out; };
  const parts = new Map<number, HalfMask>(), split: number[] = []; let two = 0, alone = 0, lone = 0, far2 = 0; const m0 = F.parts.get(own); if (!m0) return F; parts.set(own, m0); { const ts = [...F.parts.values()].map(thickOf).sort((a, b) => a - b); thick0 = Math.min(thickOf(m0), ts[ts.length >> 1]); }
  // (WHAT HIS LINE HOLDS ON TO. An arm that holds a hammer ends on something THICK at both ends - the head at the shoulder, the handle
  // at the hand - on his own picture and wherever the readings agree. The body line a reading slides onto when the arm passes in front
  // of it ends at the hip, on thin lines. So where his line always ended on thick things, a line with a thin end is the worse one.)
  const featOf = (h: Half, v: VN): number => { let a = v.pts[0], b = v.pts[0], dm = -1; for (const p of v.pts) for (const q of v.pts) { const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2; if (d > dm) { dm = d; a = p; b = q; } }
    const solid = (e: XY) => { let best = 0; for (let cy = e.y - 10; cy <= e.y + 10; cy += 2) for (let cx = e.x - 10; cx <= e.x + 10; cx += 2) { let n = 0; for (let y = cy - 5; y <= cy + 5; y += 1) for (let x = cx - 5; x <= cx + 5; x += 1) if (x >= 0 && y >= 0 && x < h.w && y < h.h && isInk(h, ink, x, y)) n += 1; if (n > best) best = n; } return best / 121; };
    return Math.min(solid(a), solid(b)); };
  const nodeCache = new Map<number, VN[]>(), fts: number[] = []; { const v0: VN = { m: m0, n: 3, pts: ptsOf(m0), f: true, rp: 0 }; fts.push(featOf(await read(own), v0)); }
  for (let k = 0; k < count; k += 1) { if (k === own) continue; const ns = nodesAt(k); if (ns.length) { const h = await read(k); for (const v of ns) { v.ft = featOf(h, v); if (v.n >= 2) fts.push(v.ft); } } nodeCache.set(k, ns); }
  fts.sort((x, y) => x - y); const ftRef = Math.min(fts[fts.length >> 1], fts[Math.floor(fts.length * 0.25)] + 0.1);
  if (ftRef >= FTMIN) for (const ns of nodeCache.values()) for (const v of ns) v.rp = Math.max(v.rp, FTK * Math.max(0, ftRef - (v.ft ?? ftRef)));
  for (const dir of [1, -1]) { const seq: { k: number; nodes: VN[] }[] = []; for (let k = own + dir; k >= 0 && k < count; k += dir) { const nodes = nodeCache.get(k) ?? []; if (nodes.length) seq.push({ k, nodes }); } if (!seq.length) continue;
    const first: VN = { m: m0, n: 3, pts: ptsOf(m0), f: true, rp: 0 }, hop = (u: VN, v: VN, g: number) => { const d = far(u, v), fr = FREE * g; return Math.min(CAP, WIN * Math.min(d, fr) + Math.max(0, d - fr)); };
    // (what a line moves in a picture - up to FREE pixels - costs next to nothing; only a JUMP costs, in full. Else a thing that stands
    // still - a part of the bike one reading took for his line - would be the cheapest chain of all, and the moving arm the dearest.)
    // (a picture may be PASSED OVER, at SKIP a picture: the smear of a fast blow, read as ink by one reading, is no line to go through -
    // the chain goes from the last clear picture before it straight to the first clear one after it)
    const cost: number[][] = [], back: [number, number][][] = [], kOf = (i: number) => (i < 0 ? own : seq[i].k), nodesOf = (i: number) => (i < 0 ? [first] : seq[i].nodes);
    for (let i = 0; i < seq.length; i += 1) { const cur = seq[i], nc: number[] = [], nb: [number, number][] = [], rmin = Math.min(...cur.nodes.map((v) => v.rp));
      cur.nodes.forEach((v) => { let best = Infinity, bi: [number, number] = [-1, 0]; for (let q = i - 1; q >= -1 && q >= i - 1 - SK; q -= 1) { const sk = SKIP * (i - 1 - q), g = Math.max(1, Math.abs(cur.k - kOf(q)) - (i - 1 - q)) /* a picture passed over earns no free way */; nodesOf(q).forEach((u, j) => { const c = (q < 0 ? 0 : cost[q][j]) + sk + hop(u, v, g); if (c < best) { best = c; bi = [q, j]; } }); } nc.push(best - AGREE * (v.n - 1) - (v.f && v.m.count >= SCRAP * m0.count ? FB : 0) + RKV * (v.rp - rmin)); nb.push(bi); });
      cost.push(nc); back.push(nb); }
    const pick = new Array<number>(seq.length).fill(-1); { let bi = -1, bj = 0, best = Infinity; for (let i = seq.length - 1; i >= 0 && i >= seq.length - 1 - SK; i -= 1) cost[i].forEach((c, j) => { const t = c + SKIP * (seq.length - 1 - i); if (t < best) { best = t; bi = i; bj = j; } }); while (bi >= 0) { pick[bi] = bj; [bi, bj] = back[bi][bj]; } }
    const ch: number[] = []; for (let i = 0; i < seq.length; i += 1) { if (pick[i] >= 0) ch.push(i); else { split.push(seq[i].k); F.notes.set(seq[i].k, (F.notes.get(seq[i].k) ?? "") + " | no reading moves on smoothly through this picture: not sure"); } }
    if (process.env.MF_LS_VOTELOG) { let pv: VN = first, pk = own; for (let i = 0; i < seq.length; i += 1) { const cur = seq[i], g = Math.abs(cur.k - pk); console.log(`vote ${cur.k}: ${cur.nodes.map((v, q) => { let sx = 0, sy = 0; for (const p of v.pts) { sx += p.x; sy += p.y; } return `${q === pick[i] ? "*" : ""}${v.n}x ${v.m.count}px t${thickOf(v.m).toFixed(1)} @${Math.round(sx / v.pts.length)},${Math.round(sy / v.pts.length)} hop ${hop(pv, v, g).toFixed(1)} rp ${v.rp.toFixed(1)} ft ${(v.ft ?? 0).toFixed(2)}${v.f ? " G" : ""}`; }).join(" | ")}${pick[i] < 0 ? " (passed over)" : ""}`); if (pick[i] >= 0) { pv = cur.nodes[pick[i]]; pk = cur.k; } } }
    // (ONE READING ALONE - the others see nothing there, or point elsewhere - is his line only while it MOVES ON SMOOTHLY from a picture
    // that was sure: at most VL pixels a picture, and, where the others point elsewhere, plainly the nearer one where they parted. A
    // reading alone that jumps is "not sure" until two readings agree again.)
    let sure = true, plain = false;
    for (let c = 0; c < ch.length; c += 1) { const i = ch[c], pi = c ? ch[c - 1] : -1, cur = seq[i], v = cur.nodes[pick[i]], prev = pi < 0 ? first : seq[pi].nodes[pick[pi]], g = Math.abs(cur.k - kOf(pi));
      // (THE READING WITH THE INK AS GIVEN LEADS. Seen one by one on the pictures after the blow, it stayed on his arm while the two
      // other readings wandered - one onto the arm with the hammer, one onto the body line, and for some pictures they even agreed with
      // each other. So his own ink's reading stands wherever it sees his line; the others fill in where it sees nothing. What does not
      // stand: a scrap of a line, and a line that is a jump from the picture before AND to the picture after.)
      // (A jump in AND out, not a fast swing: on a swing the line of the picture after lies as far again in the same direction; on a
      // jump the pictures before and after lie near each other and this one lies far from both.)
      const ni = c + 1 < ch.length ? ch[c + 1] : -1, nx = ni < 0 ? null : seq[ni].nodes[pick[ni]], dIn = far(prev, v), dOut = nx ? far(v, nx) : 0;
      const alone2 = dIn > VL * g && (!nx || (dOut > VL * Math.abs(seq[ni].k - cur.k) && far(prev, nx) < 0.6 * (dIn + dOut)));
      // (WHERE THE READINGS POINT AT DIFFERENT LINES, THE ENDS DECIDE: his arm's hand was on the hammer on nearly every picture; the body
      // line one reading slid onto ends at the hip. The line whose ends sit on what his line's ends always sat on is his.)
      const rivals = cur.nodes.filter((o) => o !== v), rbest = rivals.length ? Math.min(...rivals.map((o) => o.rp)) : Infinity, worse = v.rp - rbest >= RKD, better = rivals.length > 0 && rbest - v.rp >= RKD;
      if (!alone2 && !worse && ((v.f && v.m.count >= SCRAP * m0.count) || v.n >= 2 || better)) { parts.set(cur.k, v.m); if (v.n >= 2) two += 1; else if (better) alone += 1; else lone += 1; sure = true; plain = false; continue; }
      const mine = far(prev, v), was = pi >= 0 && seq[pi].nodes[pick[pi]].n < 2 && g === 1;   // (the stretch alone goes on)
      if (rivals.length && !(was && plain)) plain = Math.min(...rivals.map((o) => far(prev, o))) - mine >= VM;
      const keep = !worse && sure && mine <= VL * g && (!rivals.length || plain);
      if (keep) { parts.set(cur.k, v.m); if (rivals.length) alone += 1; else lone += 1; }
      else { sure = false; split.push(cur.k); F.notes.set(cur.k, (F.notes.get(cur.k) ?? "") + (rivals.length ? " | the readings point at different lines and none is plainly his: not sure" : " | one reading alone, and it does not move on smoothly: not sure")); } }
    // (... or from a sure picture AFTER it: what was left "not sure" is gone through once more from the far side - the pictures after the
    // smear of a fast blow, seen by one reading only, lead smoothly into the pictures where two readings agree again: his line.)
    for (let c = ch.length - 2; c >= 0; c -= 1) { const i = ch[c], ni = ch[c + 1], cur = seq[i], nx = seq[ni]; if (parts.has(cur.k) || !parts.has(nx.k)) continue; const v = cur.nodes[pick[i]], u = nx.nodes[pick[ni]], g = Math.abs(nx.k - cur.k), mine = far(v, u), rivals = cur.nodes.filter((o) => o !== v);
      if (mine <= VL * g && !(rivals.length && v.rp - Math.min(...rivals.map((o) => o.rp)) >= RKD) && (!rivals.length || Math.min(...rivals.map((o) => far(o, u))) - mine >= VM)) { parts.set(cur.k, v.m); far2 += 1; const q = split.indexOf(cur.k); if (q >= 0) split.splice(q, 1); F.notes.set(cur.k, (F.notes.get(cur.k) ?? "") + " | ... but it leads smoothly into the next sure picture: his line"); } } }
  const hidden: number[] = []; for (let k = 0; k < count; k += 1) if (k !== own && !parts.has(k)) hidden.push(k); split.sort((x, y) => x - y);
  if (process.env.MF_LS_GAPLOG) console.log(`${1 + shades.length} readings (ink ${[ink, ...shades].map((x) => x.join(",")).join(" / ")}): seen on ${[F, ...Rs].map((r) => (r ? r.parts.size - 1 : "-")).join(" / ")} pictures; ${fat} too thick to be his line, ${stood} stood there all along; two agree on ${two}, one against the others and plainly the smooth one on ${alone}, only one sees it on ${lone}, taken from the far side on ${far2}, ends solid ${ftRef.toFixed(2)}, not sure on ${split.length}${split.length ? ` (${split.slice(0, 60).join(" ")})` : ""}`);
  return { ...F, parts, hidden }; }
/** one reading by itself, for a helper on another core (storyPool.ts) */
export const oneReading = (read: (k: number) => Promise<Half>, count: number, own: number, stroke: HalfMask, ink: readonly number[]): Promise<LineStory | null> => lineStoryFull(process.env.MF_READ_AHEAD !== "0" ? readAhead(read, count) : read, count, own, stroke, ink);
async function lineStoryFull(read: (k: number) => Promise<Half>, count: number, own: number, stroke: HalfMask, ink: readonly number[], debug?: StoryDebug): Promise<LineStory | null> {
  const F = await lineStoryOnce(read, count, own, stroke, ink, debug), CHECK = E("MF_LS_CHECK", 0), LOG = !!process.env.MF_LS_CHECKLOG, RUN = E("MF_LS_RUN", 2); if (!F) return F;
  // (Dec 9: where his line was picked up anew in the middle of a long gap, it is FOLLOWED ON from that picture by the same follower that
  // follows it from his own picture - it knows how to stay on a line through a crossing; the gap filler's chain does not (it slid onto
  // the body where his arm crossed the other arm). After the pick-up the follower's answer stands; before it only empty pictures are filled.)
  if (E("MF_LS_RERUN", 1) > 0) for (const g of F.picked ?? []) { const m = F.parts.get(g.p); if (!m || g.b - g.a - 1 < 4) continue; const R = await lineStoryOnce(read, count, g.p, m, ink, undefined, [g.a + 1, g.b - 1]); if (!R) continue; let on = 0, off = 0, last = g.p;
    const alike = (a: HalfMask, b: HalfMask) => { let n = 0; const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h); for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) n += 1; return n >= 0.5 * Math.min(a.count, b.count); };
    for (let k = g.b - 1; k > g.p; k -= 1) if (R.parts.has(k)) { last = k; break; }
    // (after the last picture the follower sees it on, the filler's own pictures stand as long as they run on unbroken from a picture where the two agree)
    const fl = F.parts.get(last), rl = last === g.p ? fl : R.parts.get(last); let tail = !!fl && !!rl && alike(fl, rl);
    for (let k = g.a + 1; k < g.b; k += 1) { if (k === g.p) continue; const r = R.parts.get(k);
      if (r && (k > g.p || !F.parts.has(k))) { F.parts.set(k, r); on += 1; F.notes.set(k, (F.notes.get(k) ?? "") + ` | followed on from picture ${g.p}, where it was picked up again`); }
      else if (!r && k > last) { if (!F.parts.has(k)) tail = false; else if (!tail && F.parts.delete(k)) { F.hidden.push(k); off += 1; } }
      else if (!r && k > g.p && F.parts.delete(k)) { F.hidden.push(k); off += 1; F.notes.set(k, (F.notes.get(k) ?? "") + ` | the follower from picture ${g.p} does not see it here: left alone`); } }
    F.hidden = [...new Set(F.hidden)].filter((k) => !F.parts.has(k)).sort((a, b) => a - b); if (process.env.MF_LS_GAPLOG) console.log(`picked up again on ${g.p} (gap ${g.a + 1}-${g.b - 1}): followed on from there on ${on} pictures (the last: ${last}), ${off} of the filler's pictures left alone`); }
  // (his line seen again for only a picture or two, hidden before and after: that is not his line for sure - a flash of colour on some other line. Left alone.)
  if (RUN > 0) { const ks = [...F.parts.keys()].sort((a, b) => a - b); for (let i = 0; i < ks.length; i += 1) { let j = i; while (j + 1 < ks.length && ks[j + 1] === ks[j] + 1) j += 1;
    if (j - i + 1 <= RUN && !(ks[i] <= own && own <= ks[j]) && ks[i] > 0 && ks[j] < count - 1) for (let q = i; q <= j; q += 1) { F.parts.delete(ks[q]); F.hidden.push(ks[q]); F.notes.set(ks[q], (F.notes.get(ks[q]) ?? "") + " | seen for only a picture or two: left alone"); } i = j; }
    F.hidden = [...new Set(F.hidden)].sort((a, b) => a - b); }
  if (CHECK <= 0) return F;
  const same = (a: HalfMask, b: HalfMask) => { let n = 0; const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h);
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) n += 1; return n >= 0.5 * Math.min(a.count, b.count); };
  const runs = (v: number[]) => { const s = [...v].sort((a, b) => a - b), o: string[] = []; for (let i = 0; i < s.length; i += 1) { let j = i; while (j + 1 < s.length && s[j + 1] === s[j] + 1) j += 1; o.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`); i = j; } return o.join(" ") || "none"; };
  for (const dir of [1, -1]) for (let round = 0; round < 3; round += 1) {
    const seen = [...F.parts.keys()].filter((k) => dir * (k - own) > 0).sort((a, b) => dir * (a - b)); if (seen.length < 6) break;
    const kL = seen[seen.length - 1], R = await lineStoryOnce(read, count, kL, F.parts.get(kL)!, ink, undefined, [Math.min(own, kL), Math.max(own, kL)]); if (!R) break;
    let d = -1; const agree: number[] = [], differ: number[] = [], onlyOut: number[] = [], onlyBack: number[] = [];
    for (let k = kL - dir; dir * (k - own) >= 0; k -= dir) { const a = F.parts.get(k), b = R.parts.get(k); if (a && b) { if (same(a, b)) agree.push(k); else { differ.push(k); if (d < 0) d = k; } } else if (a) onlyOut.push(k); else if (b) onlyBack.push(k); }
    if (LOG) console.log(`check ${dir > 0 ? "after" : "before"} his picture, back from ${kL}: the same on ${runs(agree)} | NOT the same on ${runs(differ)} | only the way out sees it on ${runs(onlyOut)} | only the way back sees it on ${runs(onlyBack)}`);
    if (d < 0 || CHECK >= 2) break;
    for (let k = d + dir; dir * (kL - k) >= 0; k += dir) if (F.parts.delete(k)) { F.hidden.push(k); F.notes.set(k, (F.notes.get(k) ?? "") + " | not his line for sure (the way back from the end is on another line): left alone"); }
    F.hidden = [...new Set(F.hidden)].sort((a, b) => a - b); }
  return F;
}
async function lineStoryOnce(read: (k: number) => Promise<Half>, count: number, own: number, stroke: HalfMask, ink: readonly number[], debug?: StoryDebug, range?: readonly [number, number]): Promise<LineStory | null> {
  const GAP = E("MF_LS_GAP", 1), GAPMAX = E("MF_LS_GAPMAX", 120), GHID = E("MF_LS_GHID", 20), GL = E("MF_LS_GL", 30), GT = E("MF_LS_GT", 10), GV = E("MF_LS_GV", 90), GH2 = E("MF_LS_GH2", 0.6), GCAP = E("MF_LS_GCAP", 600), GKNEE = E("MF_LS_GKNEE", 15), GP = E("MF_LS_GP", 0), GPX = E("MF_LS_GPX", 0.7), GCUT = E("MF_LS_GCUT", 0), GEXT = E("MF_LS_GEXT", 0.3), GROLE = E("MF_LS_GROLE", 1), GK = E("MF_LS_GK", 8), GWAIT = E("MF_LS_GWAIT", 0), GTWIN = E("MF_LS_GTWIN", 1), GAN = E("MF_LS_GAN", 1), GANEW = E("MF_LS_GANEW", 5), GJR = E("MF_LS_GJR", 14), GAU = E("MF_LS_GAU", 18), GLOOP = E("MF_LS_GLOOP", 0), GSH = E("MF_LS_GSH", 0.12), GR2 = E("MF_LS_GR2", 4), GSHM = E("MF_LS_GSHM", 0.3), GSHP = E("MF_LS_GSHP", 0), GWHOLE = E("MF_LS_GWHOLE", 1), GSURE = E("MF_LS_GSURE", 6), GSUREN = E("MF_LS_GSUREN", 3), GSHORT = E("MF_LS_GSHORT", 2), GAPLOG = !!process.env.MF_LS_GAPLOG;
  const WHOLE = E("MF_LS_WHOLE", 0.6), M = E("MF_LS_M", 110), THETA = E("MF_LS_THETA", 38), JUMP = E("MF_LS_JUMP", 1), JUMPM = E("MF_LS_JUMPM", 8), RK = E("MF_LS_RK", 24), MU = E("MF_LS_MU", 45), NU = E("MF_LS_NU", 15), WD = E("MF_LS_WD", 0.8), DCAP = E("MF_LS_DCAP", 26), AMAX = E("MF_LS_AMAX", 14), PHI = E("MF_LS_PHI", 0.65), HB = E("MF_LS_HB", 14), OLD = E("MF_LS_OLD", 12), KCUT = E("MF_LS_KCUT", 12), MUS = E("MF_LS_MUS", 8), LAST = E("MF_LS_LAST", 0), LR = E("MF_LS_LR", 1), STILL = E("MF_LS_STILL", 1), KT = E("MF_LS_KT", 16), SLIDE = E("MF_LS_SLIDE", 3), BACK = E("MF_LS_BACK", 0), NEIGH = E("MF_LS_NEIGH", 1), FAR = E("MF_LS_FAR", 2), THR = E("MF_LS_THR", 38), HOLDR = E("MF_LS_HOLDR", 0), EDGE = E("MF_LS_EDGE", 0), BREAK = E("MF_LS_BREAK", 0), HOLD = E("MF_LS_HOLD", 15), VJ = E("MF_LS_VJ", 2.5), VMIN = E("MF_LS_VMIN", 30), LEFT = E("MF_LS_LEFT", 1), LEFTF = E("MF_LS_LEFTF", 0.33), BODY = E("MF_LS_BODY", 1), STRUCT = E("MF_LS_STRUCT", 1), JOIN = E("MF_LS_JOIN", 0), TRIM = E("MF_LS_TRIM", 1), TWIN = E("MF_LS_TWIN", 1), CARE = E("MF_LS_CARE", 1), ROLE = E("MF_LS_ROLE", 1), ROLEN = E("MF_LS_ROLEN", 3), ROLEF = E("MF_LS_ROLEF", 0.05), ROLED = E("MF_LS_ROLED", 8), ROLEH = E("MF_LS_ROLEH", 1), HUGE = E("MF_LS_HUGE", 0), JOINT = E("MF_LS_JOINT", 0), DLMAX = E("MF_LS_DLMAX", 0.4), FLIP = E("MF_LS_FLIP", 100), EDGE2 = E("MF_LS_EDGE2", 1);
  // ---- his picture: the lines under his paint are his line(s); the other lines in the box are known too
  const sp: XY[] = []; for (let v = 0; v < stroke.h; v += 1) for (let u = 0; u < stroke.w; u += 1) if (stroke.m[v * stroke.w + u]) sp.push({ x: stroke.x0 + u, y: stroke.y0 + v });
  if (sp.length < 4) return null;
  const h0 = await read(own), g0 = graphOf(h0, ink, sp, M), inStroke = (p: XY) => { for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const u = p.x + dx - stroke.x0, v = p.y + dy - stroke.y0; if (u >= 0 && v >= 0 && u < stroke.w && v < stroke.h && stroke.m[v * stroke.w + u]) return true; } return false; };
  // (a line is his where his paint covers it: from end to end when it covers most of it - paint that stops a little short of the hip and the foot means the whole leg - else the stretch it covers, run out to an end it nearly reaches)
  type Piece = { m: number; a: number; b: number }; const pieces: Piece[] = [];
  g0.linePts.forEach((P, m) => { let c = 0, a = -1, b = -1; P.forEach((i, t) => { if (inStroke(g0.B[i])) { c += 1; if (a < 0) a = t; b = t; } }); if (a < 0) return; const n = P.length;
    if (c >= WHOLE * n && c >= 3) { pieces.push({ m, a: 0, b: n - 1 }); return; } if (c < Math.max(8, 0.3 * n) || c < 0.6 * (b - a + 1)) return;
    const ext = Math.max(6, Math.round(0.2 * (b - a + 1))); pieces.push({ m, a: a <= ext ? 0 : a, b: n - 1 - b <= ext ? n - 1 : b }); });
  if (!pieces.length) return null;
  // (Dec 9 noon, the real app: he painted the forearm of an arm - a stretch of a line. A stretch is no line of the drawing: it has no ends
  // of its own, nothing to know it by, and it was lost at the first fast move.) HIS PAINT ON A STRETCH OF ONE LINE: THE WHOLE LINE IS
  // FOLLOWED, AND HIS SHARE OF IT IS HIS - the same share of its length on every picture, cut at the line's corner (the elbow, the knee)
  // where his paint stopped at one. MF_LS_SPAN=0: the stretch itself is followed, as before.
  let spanSrc: { pa: number; pb: number } | null = null;
  if (E("MF_LS_SPAN", 1) > 0 && pieces.length === 1) { const p0 = pieces[0], P = g0.linePts[p0.m], n = P.length; if ((p0.a > 0 || p0.b < n - 1) && n >= 12) { spanSrc = { pa: P[p0.a], pb: P[p0.b] }; p0.a = 0; p0.b = n - 1; } }
  // (his pieces that meet at a joint, two of them: one line through it)
  const reach = (p: Piece, j: number) => { const ln = g0.net.lines[p.m]; return (p.a === 0 && ln.a === j ? 1 : 0) + (p.b === g0.linePts[p.m].length - 1 && ln.b === j ? 2 : 0); };
  const link = new Map<Piece, { to: Piece; j: number }[]>(pieces.map((p) => [p, []]));
  g0.net.joints.forEach((_, j) => { const at2 = pieces.filter((p) => reach(p, j)); if (at2.length === 2 && at2[0] !== at2[1]) { link.get(at2[0])!.push({ to: at2[1], j }); link.get(at2[1])!.push({ to: at2[0], j }); } });
  const hisWays: number[][] = [], done = new Set<Piece>();
  for (const first of [...pieces].sort((p, q) => link.get(p)!.length - link.get(q)!.length)) { if (done.has(first)) continue; const w: number[] = []; let p: Piece | null = first, from = -1;
    while (p && !done.has(p)) { done.add(p); const P = g0.linePts[p.m].slice(p.a, p.b + 1), ln = g0.net.lines[p.m], nx: { to: Piece; j: number } | undefined = link.get(p)!.find((l) => !done.has(l.to));
      // (walk the piece away from the joint we came through, towards the one we leave by)
      const backwards = from >= 0 ? ln.b === from && !(ln.a === from && p.a === 0 && w.length === 0) : nx ? ln.a === nx.j && ln.b !== nx.j : false;
      for (const i of backwards ? P.reverse() : P) w.push(i); if (nx) { for (const i of g0.jointPts[nx.j]) w.push(i); from = nx.j; p = nx.to; } else p = null; }
    if (w.length >= 6) hisWays.push(w); }
  if (!hisWays.length) return null;
  let nextId = 2; const mine = new Set<number>(hisWays.flat());
  const node0 = new Set<number>(); g0.linePts.forEach((P) => { if (P.length) { node0.add(P[0]); node0.add(P[P.length - 1]); } }); g0.jointPts.forEach((P) => { for (const i of P) node0.add(i); });
  const mk = (his: boolean, w: number[]): Track => ({ id: nextId++, his, care: his, role: [{}, {}], thru: 0, pts: w.map((i) => ({ x: g0.B[i].x, y: g0.B[i].y })), hidden: 0, L: w.length, L0: w.length, T: med(w.map((i) => g0.B[i].deep)), seen: 0, hang: [new Map(), new Map()], cut: [!node0.has(w[0]), !node0.has(w[w.length - 1])], turn0: turnsOf(g0, w), hold: [0, 0], vmax: 0 });
  const start: Track[] = hisWays.map((w) => mk(true, w)), owner0 = new Int32Array(g0.B.length), hisT0 = med(hisWays.flat().map((i) => g0.B[i].deep)), TB = Math.max(5, 2.5 * hisT0 + 1), THK = 1.6 * hisT0 + 0.75;
  hisWays.forEach((w, n) => { for (const i of w) owner0[i] = start[n].id; });
  const spanOf = new Map<number, { a: number; b: number; sa: boolean; sb: boolean; /** how long his stretch is (points) */ len: number }>();
  if (spanSrc && hisWays.length === 1) { const w = hisWays[0], ia = w.indexOf(spanSrc.pa), ib = w.indexOf(spanSrc.pb), n = w.length; if (ia >= 0 && ib >= 0) { const lo = Math.min(ia, ib), hi = Math.max(ia, ib), r = Math.max(3, Math.round(0.08 * n));
    spanOf.set(start[0].id, { a: lo / (n - 1), b: hi / (n - 1), sa: lo > 0 && bendNear(g0, w, lo, r) >= 0, sb: hi < n - 1 && bendNear(g0, w, hi, r) >= 0, len: hi - lo }); if (process.env.MF_LS_GAPLOG) console.log(`his paint covers a stretch of one line (${hi - lo + 1} of ${n} long): the whole line is followed, his share of it is ${(lo / (n - 1)).toFixed(2)}-${(hi / (n - 1)).toFixed(2)}${spanOf.get(start[0].id)!.sa || spanOf.get(start[0].id)!.sb ? ", cut at its corner" : ""}`); } }
  /** his share of a followed line: the points of his line outside it are not his */
  const cutSpan = (g: Graph, owner: Int32Array, ways: ReadonlyMap<number, number[]>): Int32Array => { if (!spanOf.size) return owner; let o: Int32Array | null = null;
    for (const [id, sp] of spanOf) { const w = ways.get(id); if (!w || w.length < 6) continue; const n = w.length, r = Math.max(4, Math.round(0.15 * n)); let i0 = Math.round(sp.a * (n - 1)), i1 = Math.round(sp.b * (n - 1));
      // (his stretch reaches an end of the line - the hand, the foot: it is as long as he painted it, measured from that end. The line as a whole is longer or shorter from picture to picture - its other end runs in under the body, or on along what it touches.)
      let all0 = false, all1 = false;   // (the line here is no longer than his stretch: his share is looked for at its corner, wherever it is; no corner - the whole of what is seen)
      if (sp.b >= 0.999 && sp.a > 0.001) { if (n - 1 - sp.len > 0) i0 = n - 1 - sp.len; else all0 = true; } else if (sp.a <= 0.001 && sp.b < 0.999) { if (sp.len < n - 1) i1 = sp.len; else all1 = true; }
      // (and it began at a corner - the elbow, the knee: it begins at that corner here too. A limb that turns towards him looks shorter,
      // so the corner is looked for widely, and the one nearest to where his length puts it is taken.)
      const wide = Math.max(r, Math.round(0.35 * n)), nearest = (at: number, win: number) => { let b = -1; for (const j of bendsOf(g, w)) if (Math.abs(j - at) <= win && (b < 0 || Math.abs(j - at) < Math.abs(b - at))) b = j; return b; };
      if (sp.sa) { const j = sp.b >= 0.999 ? nearest(i0, all0 ? n : wide) : bendNear(g, w, i0, r); if (j >= 0) i0 = j; else if (all0) i0 = 0; } else if (all0) i0 = 0;
      if (sp.sb) { const j = sp.a <= 0.001 ? nearest(i1, all1 ? n : wide) : bendNear(g, w, i1, r); if (j >= 0) i1 = j; else if (all1) i1 = n - 1; } else if (all1) i1 = n - 1;
      o = o ?? owner.slice(); for (let i = 0; i < n; i += 1) if ((i < i0 || i > i1) && o[w[i]] === id) o[w[i]] = 0; }
    return o ?? owner; };
  // (a line that ENDS on another line - his hand resting on the body, a foot on the ground - cuts that line in two at the touch: the two
  // pieces that run straight on through such a joint are ONE line. Only where it is plain: three lines meet, exactly two run straight on.)
  const nl = g0.linePts.length, dirAt = (m: number, j: number): [number, number] | null => { const P = g0.linePts[m], ln = g0.net.lines[m]; if (P.length < 6) return null; const far = g0.B[ln.a === j ? P[Math.min(P.length - 1, 8)] : P[Math.max(0, P.length - 9)]], J = g0.jointPts[j]; let cx = 0, cy = 0; for (const i of J) { cx += g0.B[i].x; cy += g0.B[i].y; } cx /= J.length; cy /= J.length; const dx = far.x - cx, dy = far.y - cy, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  const plain = (m: number) => { const P = g0.linePts[m]; return P.length >= 6 && !P.some((i) => mine.has(i)) && med(P.map((i) => g0.B[i].deep)) < TB; }, next = new Map<number, { to: number; j: number }[]>();
  if (JOIN > 0) g0.net.joints.forEach((jt, j) => { const ls = [...new Set(jt.lines)]; if (jt.end || ls.length !== 3) return; const d = ls.map((m) => dirAt(m, j)); const pairs: [number, number][] = [];
    for (let a = 0; a < 3; a += 1) for (let b = a + 1; b < 3; b += 1) if (d[a] && d[b] && d[a]![0] * d[b]![0] + d[a]![1] * d[b]![1] < -0.9) pairs.push([ls[a], ls[b]]);
    if (pairs.length !== 1 || !plain(pairs[0][0]) || !plain(pairs[0][1]) || g0.net.lines[pairs[0][0]].a === g0.net.lines[pairs[0][0]].b || g0.net.lines[pairs[0][1]].a === g0.net.lines[pairs[0][1]].b) return;
    for (const [x, y] of [pairs[0], [pairs[0][1], pairs[0][0]]] as [number, number][]) { let l = next.get(x); if (!l) next.set(x, (l = [])); l.push({ to: y, j }); } });
  const usedL = new Set<number>(), chain = (m0: number): number[] => { // (walk to one end of the joined lines, then along all of them)
    let m = m0, from = -1; const seenC = new Set<number>([m]); for (;;) { const nx = (next.get(m) ?? []).find((l) => l.j !== from && !seenC.has(l.to)); if (!nx) break; from = nx.j; m = nx.to; seenC.add(m); }
    const w: number[] = []; let came = -1; const walked = new Set<number>(); for (;;) { walked.add(m); usedL.add(m); const ln = g0.net.lines[m], P = g0.linePts[m], nx = (next.get(m) ?? []).find((l) => l.j !== came && !walked.has(l.to)); const back = came >= 0 ? ln.b === came : nx ? ln.a === nx.j : false;
      for (const i of back ? P.slice().reverse() : P) w.push(i); if (!nx) break; for (const i of g0.jointPts[nx.j]) w.push(i); came = nx.j; m = nx.to; }
    return w; };
  for (let m = 0; m < nl; m += 1) { if (usedL.has(m) || !next.has(m)) continue; const w = [...new Set(chain(m))]; if (w.length >= 10) { const t = mk(false, w); start.push(t); for (const i of w) if (!owner0[i]) owner0[i] = t.id; } }
  g0.linePts.forEach((P, m) => { if (usedL.has(m)) return; let run: number[] = []; const flush = () => { if (run.length >= 10 && med(run.map((i) => g0.B[i].deep)) < TB) { const t = mk(false, run); start.push(t); for (const i of run) owner0[i] = t.id; } run = []; }; for (const i of P) { if (mine.has(i)) flush(); else run.push(i); } flush(); });
  // (HIS LINE'S TWIN - the other leg, the other arm: as long, as thin, from the same joint - is followed by the same careful rules as his line)
  if (CARE > 0) { const ends = (x: Track) => [x.pts[0], x.pts[x.pts.length - 1]]; for (const u of start) { if (u.his) continue; for (const t of start) { if (!t.his || Math.abs(u.L0 - t.L0) > 0.25 * Math.max(u.L0, t.L0) || Math.abs(u.T - t.T) > 0.35 * Math.max(u.T, t.T)) continue; if (ends(u).some((a) => ends(t).some((b) => Math.hypot(a.x - b.x, a.y - b.y) <= 12))) u.care = true; } } }
  const hisIds = new Set(start.filter((t) => t.his).map((t) => t.id));
  /** every thick place where it was last seen: one that lines hang on may leave the picture and come back */
  let lastB = new Map<number, Blob>();
  let blobId = 1; const blobs00: Blob[] = blobsOf(g0, TB).map((b) => ({ id: blobId++, ...b }));

  /** a place on a line that slides along it is a touch, not a joint: it tells nothing about where the end is */
  const firm = (k: string, hg: Hang) => k[0] !== "l" || SLIDE <= 0 || hg.v <= SLIDE;
  /** does a line's end hold on to something thick (far thicker than the line itself)? */
  const holds = (g: Graph, p: XY, T: number): boolean => { const lim = Math.max(1.6 * T + 0.75, 3.2); for (const q of g.B) if (q.deep > lim && Math.abs(q.x - p.x) <= 7 && Math.abs(q.y - p.y) <= 7) return true; return false; };
  /** what each end of each seen line hangs on now: thick places by it, other seen lines it touches, or nothing */
  const hangNow = (g: Graph, trs: Track[], blobs: Blob[], first = false) => { const seen = trs.filter((t) => !t.hidden);
    for (const t of seen) { for (const e of [0, 1] as const) { const p = e ? t.pts[t.pts.length - 1] : t.pts[0], now = new Map<string, number>(), lens = new Map<string, number>(); if (holds(g, p, t.T)) t.hold[e] += 1;
      for (const b of blobs) { const d = Math.hypot(p.x - b.x, p.y - b.y); if (d <= b.r + 14) now.set("b" + b.id, d); }
      for (const u of seen) { if (u === t) continue; let bd = 7.5, bi = -1; const n = u.pts.length; for (let i = 0; i < n; i += i < 4 || i >= n - 5 ? 1 : 2) { const d = Math.hypot(p.x - u.pts[i].x, p.y - u.pts[i].y); if (d < bd) { bd = d; bi = i; } } if (bi >= 0) { now.set("l" + u.id, bi / Math.max(1, n - 1)); lens.set("l" + u.id, n); } }
      if (!now.size) now.set("free", 0);
      const H = t.hang[e]; for (const [k, v] of now) { const o = H.get(k); if (o) { o.s = Math.min(1, o.s + 0.34); o.n += 1; if (k[0] === "l") o.v = Math.max(0.97 * o.v, Math.abs(v - o.a) * (lens.get(k) ?? 0)); o.a = k[0] === "b" ? 0.5 * o.a + 0.5 * v : v; } else H.set(k, { s: first ? 0.5 : 0.34, n: 1, a: v, v: 0 }); }
      for (const [k, o] of H) if (!now.has(k)) o.s = Math.max(0, o.s - 0.12); }
      t.seen += 1; } };
  hangNow(g0, start, blobs00, true);

  /** his line's pixels on a picture: every ink pixel goes to the middle-line pixel nearest to it (through the ink); his are those of his line */
  const maskOf = (g: Graph, owner: Int32Array, blobs: Blob[], still: Uint8Array | null = null): HalfMask | null => { const lab = new Int8Array(g.w * g.h), q: number[] = []; let any = false;
    // (his line lying on another line - two arms on each other - is a little thicker there: still his line, from edge to edge, when his thin line goes on at BOTH sides of the thicker stretch. A thicker stretch at the END of his line is the joint it hangs on - the hip, the neck: theirs.)
    const idx = new Int32Array(g.w * g.h).fill(-1), kind = new Int8Array(g.B.length); for (let i = 0; i < g.B.length; i += 1) { idx[g.B[i].at] = i; if (hisIds.has(owner[i])) kind[i] = g.B[i].deep <= THK ? 1 : EDGE2 > 0 && g.B[i].deep < TB ? 2 : 0; }
    if (EDGE2 > 0) { const comp = new Int32Array(g.B.length); let nc = 0; const near = (i: number, f: (j: number) => void) => { const x = g.B[i].at % g.w, y = (g.B[i].at / g.w) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if ((dx || dy) && X >= 0 && Y >= 0 && X < g.w && Y < g.h && idx[Y * g.w + X] >= 0) f(idx[Y * g.w + X]); } };
      const flood = (s0: number, k: number, id: number) => { const st = [s0], mem = [s0]; comp[s0] = id; while (st.length) near(st.pop()!, (j) => { if (kind[j] === k && !comp[j]) { comp[j] = id; st.push(j); mem.push(j); } }); return mem; };
      for (let i = 0; i < g.B.length; i += 1) if (kind[i] === 1 && !comp[i]) flood(i, 1, ++nc);
      for (let i = 0; i < g.B.length; i += 1) if (kind[i] === 2 && !comp[i]) { const mem = flood(i, 2, ++nc), sides = new Set<number>(); for (const m of mem) near(m, (j) => { if (kind[j] === 1) sides.add(comp[j]); }); if (sides.size < 2) for (const m of mem) kind[m] = 0; } }
    for (let i = 0; i < g.B.length; i += 1) { const his = kind[i] > 0; lab[g.B[i].at] = his ? 1 : 2; q.push(g.B[i].at); if (his) any = true; } if (!any) return null;
    for (let c = 0; c < q.length; c += 1) { const i = q[c], x = i % g.w, y = (i / g.w) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= g.w || Y >= g.h) continue; const j = Y * g.w + X; if (lab[j] || !g.ink[j]) continue; lab[j] = lab[i]; q.push(j); } }
    for (const b of blobs) { const r = b.r + 1.5; for (let y = Math.max(0, Math.floor(b.y - r - g.y0)); y <= Math.min(g.h - 1, Math.ceil(b.y + r - g.y0)); y += 1) for (let x = Math.max(0, Math.floor(b.x - r - g.x0)); x <= Math.min(g.w - 1, Math.ceil(b.x + r - g.x0)); x += 1) if (lab[y * g.w + x] === 1 && Math.hypot(g.x0 + x - b.x, g.y0 + y - b.y) <= r) lab[y * g.w + x] = 2; }
    if (still) for (let y = 0; y < g.h; y += 1) for (let x = 0; x < g.w; x += 1) if (lab[y * g.w + x] === 1) { const X = g.x0 + x, Y = g.y0 + y; let st = false; for (let dy = -1; dy <= 1 && !st; dy += 1) for (let dx = -1; dx <= 1 && !st; dx += 1) { const X2 = X + dx, Y2 = Y + dy; st = X2 >= 0 && Y2 >= 0 && X2 < HW && Y2 * HW + X2 < still.length && still[Y2 * HW + X2] === 1; } if (st) lab[y * g.w + x] = 2; }
    let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1; for (let i = 0; i < lab.length; i += 1) if (lab[i] === 1) { const x = i % g.w, y = (i / g.w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null; const w = x1 - x0 + 1, hh = y1 - y0 + 1, m = new Uint8Array(w * hh); let n = 0; for (let y = 0; y < hh; y += 1) for (let x = 0; x < w; x += 1) if (lab[(y0 + y) * g.w + x0 + x] === 1) { m[y * w + x] = 1; n += 1; }
    return n >= 4 ? { x0: g.x0 + x0, y0: g.y0 + y0, w, h: hh, m, count: n } : null; };
  /** a joint at the end of his way where other lines go on is theirs, not his (the neck, the hip): his line starts where it leaves it */
  const endJoints = (g: Graph, owner: Int32Array, ways: Map<number, number[]>) => { for (const [id, w] of ways) { if (!hisIds.has(id)) continue; for (const end of [0, 1]) { const i0 = end ? w[w.length - 1] : w[0], j = g.net.jointAt[g.B[i0].at] - 1; if (j < 0) continue; const jt = g.net.joints[j]; if (jt.end || jt.lines.length < 3) continue;
    const others = jt.lines.filter((m) => { const P = g.linePts[m], ln = g.net.lines[m], near = ln.a === j ? P.slice(0, 6) : P.slice(-6); return near.filter((i) => hisIds.has(owner[i])).length < 0.5 * near.length; }).length;
    if (others >= 2) for (const i of g.jointPts[j]) if (hisIds.has(owner[i])) owner[i] = 0; } } };

  const picked: { p: number; a: number; b: number }[] = []; const parts = new Map<number, HalfMask>(), notes = new Map<number, string>(), hidden: number[] = [], stops: number[] = [], HW = h0.w, still0: number[] = []; let stillNow: Uint8Array | null = null;
  { const own0 = owner0.slice(), W0 = new Map(hisWays.map((w, n) => [start[n].id, w])); endJoints(g0, own0, W0); const m0 = maskOf(g0, own0, blobs00), mS = m0 && spanOf.size ? maskOf(g0, cutSpan(g0, own0, W0), blobs00) : m0; if (!m0 || !mS) return null; parts.set(own, mS); debug?.(own, g0, own0, hisIds);
    // (what stood on his picture and he did not paint: while it stands there unchanged it is not his - the ground under a foot, a wall behind an arm)
    const near = new Uint8Array(HW * h0.h); for (let v = 0; v < m0.h; v += 1) for (let u = 0; u < m0.w; u += 1) if (m0.m[v * m0.w + u]) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = m0.x0 + u + dx, Y = m0.y0 + v + dy; if (X >= 0 && Y >= 0 && X < HW && Y < h0.h) near[Y * HW + X] = 1; }
    for (let y = 0; y < h0.h; y += 1) for (let x = 0; x < HW; x += 1) if (!near[y * HW + x] && isInk(h0, ink, x, y)) still0.push(y * HW + x); }

  /** one picture on from the one before */
  const TRACE = new Set(range ? [] : (process.env.MF_LS_TRACE ?? "").split(",").filter(Boolean).map(Number));
  const step = (h: Half, trs: Track[], blobs0: Blob[], tr = false): { lostNow: boolean; fit: number; trs: Track[]; blobs: Blob[]; mask: HalfMask | null; note: string; g: Graph; owner: Int32Array; move: [number, number]; /** how far each placed line lies from where it was expected */ dab: Map<number, number> } => { const dab = new Map<number, number>();
    const hisPts: XY[] = []; for (const t of trs) if (t.his) for (let i = 0; i < t.pts.length; i += 3) hisPts.push(t.pts[i]);
    const gone = BACK > 0 && trs.some((t) => t.his) && trs.every((t) => !t.his || t.hidden >= FAR);
    const g = gone ? graphOf(h, ink, [{ x: 0, y: 0 }, { x: h.w - 1, y: h.h - 1 }], 0) : graphOf(h, ink, hisPts, M + 30), { B } = g, G = 8, grid = new Map<number, number[]>(); B.forEach((p, i) => { const c = Math.floor(p.y / G) * 8192 + Math.floor(p.x / G); let l = grid.get(c); if (!l) grid.set(c, (l = [])); l.push(i); });
    // ---- what an end of a way is, told from the drawing alone: on something thick, at a joint where lines part, a free end, in the middle of a line
    const nearThick = new Uint8Array(g.w * g.h); for (const p of B) { if (p.deep <= THK) continue; const r = Math.ceil(p.deep + 4), cx = p.x - g.x0, cy = p.y - g.y0; for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < g.w && y < g.h && dx * dx + dy * dy <= r * r) nearThick[y * g.w + x] = 1; } }
    /** near something HUGE (a head, a ball: three times as thick as what counts as thick) */
    const nearHuge = new Uint8Array(g.w * g.h); for (const p of B) { if (HUGE <= 0 || p.deep < HUGE * TB) continue; const r = Math.ceil(p.deep + 6), cx = p.x - g.x0, cy = p.y - g.y0; for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < g.w && y < g.h && dx * dx + dy * dy <= r * r) nearHuge[y * g.w + x] = 1; } }
    const atHuge = (i: number) => nearHuge[(B[i].y - g.y0) * g.w + B[i].x - g.x0] === 1;
    const partsAt = (i: number) => { const j = g.net.jointAt[B[i].at] - 1; return j < 0 ? 0 : g.net.joints[j].end ? 1 : g.net.joints[j].lines.length; };
    const endKind = (w: number[], last: boolean): string => { const n = w.length, i = w[last ? n - 1 : 0], p = B[i]; if (nearThick[(p.y - g.y0) * g.w + p.x - g.x0]) return "K";
      for (let q = 0; q < Math.min(4, n); q += 1) { const c = partsAt(w[last ? n - 1 - q : q]); if (c >= 3) return "J"; if (c === 1 && q === 0) return "F"; } return lineEnd.has(i) ? "F" : "M"; };
    const thruOf = (w: number[]): number => { let c = 0, lastJ = -1; for (let q = 8; q < w.length - 8; q += 1) { const j = g.net.jointAt[B[w[q]].at] - 1; if (j >= 0 && j !== lastJ && !g.net.joints[j].end && g.net.joints[j].lines.length >= 3) c += 1; if (j >= 0) lastJ = j; } return c; };
    const inRole = (t: Track, e: 0 | 1, k: string) => (t.role[e][k] ?? 0) >= Math.max(ROLEN, ROLEF * t.seen);
    const near = (x: number, y: number, r: number): number => { let best = -1, bd = r * r + 1e-6; for (let cy = Math.floor((y - r) / G); cy <= Math.floor((y + r) / G); cy += 1) for (let cx = Math.floor((x - r) / G); cx <= Math.floor((x + r) / G); cx += 1) { const l = grid.get(cy * 8192 + cx); if (!l) continue; for (const i of l) { const d = (B[i].x - x) ** 2 + (B[i].y - y) ** 2; if (d < bd) { bd = d; best = i; } } } return best; };
    // (the thick places: each is the nearest one of about its size on the picture before)
    const nowB = blobsOf(g, TB), pairs: [number, number, number][] = []; blobs0.forEach((o, i) => nowB.forEach((n, j) => { const d = Math.hypot(o.x - n.x, o.y - n.y), rr = n.r / o.r; if (d <= 120 && rr > 0.6 && rr < 1.6) pairs.push([d, i, j]); })); pairs.sort((a, b) => a[0] - b[0]);
    const uo = new Set<number>(), un = new Set<number>(), blobs: Blob[] = [], moved = new Map<number, XY>(); for (const [, i, j] of pairs) { if (uo.has(i) || un.has(j)) continue; uo.add(i); un.add(j); blobs.push({ id: blobs0[i].id, ...nowB[j] }); moved.set(blobs0[i].id, { x: nowB[j].x - blobs0[i].x, y: nowB[j].y - blobs0[i].y }); }
    nowB.forEach((n, j) => { if (!un.has(j)) blobs.push({ id: blobId++, ...n }); }); const blobAt = new Map(blobs.map((b) => [b.id, b]));
    // (a thick place that lines hang on and that is gone - the head left the picture: back, it is a new thick place of about its size that no line hangs on yet)
    const anchorIds = new Set<number>(); for (const t of trs) for (const e of [0, 1] as const) for (const [k, hg] of t.hang[e]) if (k[0] === "b" && hg.n >= OLD && hg.s >= 0.45) anchorIds.add(Number(k.slice(1)));
    const standIn = (id: number): Blob[] => { if (!BACK || blobAt.has(id)) return []; const o = lastB.get(id); if (!o) return []; return blobs.filter((c) => !anchorIds.has(c.id) && c.r / o.r > 0.8 && c.r / o.r < 1.25); };
    // (how the drawing moved as a whole: as its biggest thick place did, then the middle move of the seen lines' pixels to the nearest line)
    let tx = 0, ty = 0; { let big: Blob | null = null; for (const b of blobs0) if (moved.has(b.id) && (!big || b.r > big.r)) big = b; if (big) { tx = Math.round(moved.get(big.id)!.x); ty = Math.round(moved.get(big.id)!.y); } }
    const sample: XY[] = []; for (const t of trs) if (!t.hidden) for (let i = 0; i < t.pts.length; i += 3) sample.push(t.pts[i]);
    for (let it = 0; it < 2; it += 1) { const vx: number[] = [], vy: number[] = []; for (const p of sample) { const i = near(p.x + tx, p.y + ty, 12); if (i >= 0) { vx.push(B[i].x - p.x); vy.push(B[i].y - p.y); } } if (vx.length < 10 || vx.length < 0.3 * sample.length) break; tx = med(vx); ty = med(vy); }
    const owner = new Int32Array(B.length), placed = new Map<number, XY[]>(), ways = new Map<number, number[]>(), kinds = new Map<number, number>(), ends = new Map<number, [boolean, boolean]>(), out: Track[] = [], left = new Set(trs); let note = `t=(${tx},${ty})`;
    const phiOf = (w: number[], id: number) => { let c = 0; for (const i of w) if (owner[i] && owner[i] !== id) c += 1; return c / w.length; };
    /** does this point fit what the end hangs on? -1..+0.5 per thing it hangs on (how much of the time it hung there), 0 when not known yet */
    const hangFit = (t: Track, e: 0 | 1, q: XY, kind: number): number => { let s = 0; for (const [k, hg] of t.hang[e]) { if (hg.n < OLD || !firm(k, hg)) continue; const share = hg.n / Math.max(1, t.seen); if (share < 0.3) continue; const wgt = share; let sat: boolean | null = null;
      if (k === "free") sat = kind < 0 ? null : kind === 2 && !blobs.some((b) => Math.hypot(q.x - b.x, q.y - b.y) <= b.r + 14);
      else if (k[0] === "b") { const b = blobAt.get(Number(k.slice(1))); if (b) { const d = Math.hypot(q.x - b.x, q.y - b.y); sat = Math.abs(d - hg.a) <= 10 || d <= b.r + 10; } }
      else { const l = placed.get(Number(k.slice(1))); if (l) { const p = at(l, hg.a); sat = Math.hypot(q.x - p.x, q.y - p.y) <= 12; } }
      if (sat === true) s -= wgt; else if (sat === false) s += 0.5 * wgt; } return s; };
    /** how one line moved by itself: the move (none / the drawing's / its thick place's), set right by its own pixels, that lays it best on the lines */
    const moveOf = (t: Track): [number, number] => { const hyp: [number, number][] = [[0, 0], [tx, ty]]; for (const e of [0, 1] as const) for (const [k, hg] of t.hang[e]) if (k[0] === "b" && hg.s >= 0.45) { const mv = moved.get(Number(k.slice(1))); if (mv) hyp.push([Math.round(mv.x), Math.round(mv.y)]); }
      let best: [number, number] = [tx, ty], br = Infinity; for (const h0 of hyp) { let [ax, ay] = h0; for (let it = 0; it < 2; it += 1) { const vx: number[] = [], vy: number[] = []; for (let i = 0; i < t.pts.length; i += 2) { const j = near(t.pts[i].x + ax, t.pts[i].y + ay, 12); if (j >= 0) { vx.push(B[j].x - t.pts[i].x); vy.push(B[j].y - t.pts[i].y); } } if (vx.length < 6) break; ax = med(vx); ay = med(vy); }
        let r = 0, n = 0; for (let i = 0; i < t.pts.length; i += 2) { const j = near(t.pts[i].x + ax, t.pts[i].y + ay, 12); r += j >= 0 ? Math.hypot(B[j].x - t.pts[i].x - ax, B[j].y - t.pts[i].y - ay) : 12; n += 1; } r /= Math.max(1, n); if (r < br - 1e-9) { br = r; best = [ax, ay]; } }
      return best; };
    const moves = new Map<number, [number, number]>(), mv = (t: Track) => { let m = moves.get(t.id); if (!m) moves.set(t.id, (m = t.hidden ? [tx, ty] : moveOf(t))); return m; };
    /** does the line hang on something for sure (a thick place, a joint with another line)? */
    const hungAt = (t: Track) => { for (const e of [0, 1] as const) for (const [k, hg] of t.hang[e]) if (k !== "free" && hg.s >= 0.45 && hg.n >= OLD && firm(k, hg)) return true; return false; };
    /** where an end may be now: where it was; on the ring round a thick place it hangs on; by the placed line it hangs on */
    const spots = (t: Track, e: 0 | 1, amax: number) => { const O = t.pts, o = e ? O[O.length - 1] : O[0], px = o.x + mv(t)[0], py = o.y + mv(t)[1], rings: number[][] = [], pins: XY[] = [], jpins: XY[] = [];
      for (const [k, hg] of t.hang[e]) { if (hg.s < 0.45 || !firm(k, hg)) continue; if (k[0] === "b") { const b = blobAt.get(Number(k.slice(1))); if (b) rings.push([b.x, b.y, hg.a]); else if (hg.n >= OLD) for (const c of standIn(Number(k.slice(1)))) rings.push([c.x, c.y, hg.a]); } else if (k[0] === "l") { const l = placed.get(Number(k.slice(1))); if (l) { pins.push(at(l, hg.a)); if (hg.n >= OLD && (hg.a <= 0.1 || hg.a >= 0.9)) jpins.push(at(l, hg.a)); } } }
      const lost = FAR > 0 && t.hidden >= FAR && hungAt(t);
      const anchor = (p: XY) => { for (const r of rings) if (Math.abs(Math.hypot(p.x - r[0], p.y - r[1]) - r[2]) <= 6) return true; for (const q of pins) if (Math.hypot(p.x - q.x, p.y - q.y) <= 10) return true; return false; };
      return { anchor, /** is the point at a real joint of this end (the end of a line it hangs on, a thick place)? */ janchor: (p: XY) => { for (const q of jpins) if (Math.hypot(p.x - q.x, p.y - q.y) <= 10) return true; return false; }, jhung: jpins.length > 0, /** does a way run THROUGH the joint this end hangs at (not start or end there)? */ through: (w: number[]) => { if (!jpins.length) return false; for (let q = 12; q < w.length - 12; q += 2) { const p = B[w[q]]; for (const j of jpins) if (Math.hypot(p.x - j.x, p.y - j.y) <= 6) return true; } return false; }, hung: rings.length + pins.length > 0, sc: (p: XY) => { let d = Math.hypot(p.x - px, p.y - py); if (d > amax || lost) d = Infinity; if (anchor(p)) { let v = Infinity; for (const r of rings) v = Math.min(v, Math.abs(Math.hypot(p.x - r[0], p.y - r[1]) - r[2])); for (const q of pins) v = Math.min(v, Math.hypot(p.x - q.x, p.y - q.y)); if (v + 1 < d) d = v + 1; } return d; } }; };
    /** was this end of the line seen on a thick place, for long? (the thick thing's number changes when it is read anew: all of them count) */
    const thickEnd = (t: Track, e: 0 | 1) => { let n = 0; for (const [k, hg] of t.hang[e]) if (k[0] === "b" && hg.s >= 0.3) n += hg.n; return n >= OLD && n >= 0.5 * t.seen; };
    /** the ways a line may lie on this picture, from where its ends may be */
    const rawOf = (t: Track): Cand[] => { const list: Cand[] = [], O = t.pts, L = t.L, [mx, my] = mv(t), amax = Math.min(32, AMAX + 2 * t.hidden), sp0 = spots(t, 0, amax), sp1 = spots(t, 1, amax), key = new Set<string>();
      for (const e of [0, 1] as const) { const s = e ? sp1 : sp0, other = e ? sp0 : sp1; if (t.hidden >= 2 && !s.hung && other.hung) continue; const Oo = e ? O.slice().reverse() : O;
        for (const way of waysFrom(g, s.sc, L, Math.round(0.55 * L), Math.round(1.45 * L))) { let w = way.w, kind = way.kind;
          /* (a thin line that was SEEN ending on something thick - a hand on a handle - ends where it runs into something thick) */ if (TRIM > 0 && thickEnd(t, (1 - e) as 0 | 1)) { let n2 = w.length; const thk2 = 1.6 * t.T + 0.75; while (n2 > 0 && B[w[n2 - 1]].deep > thk2) n2 -= 1; if (w.length - n2 >= 3) { if (n2 < Math.round(0.55 * L)) continue; w = w.slice(0, n2); kind = 1; } }
          const k = w[0] + ":" + w[w.length - 1] + ":" + w.length; if (key.has(k)) continue; key.add(k);
          const n = 12, n0 = B[w[0]], ox = n0.x - Oo[0].x, oy = n0.y - Oo[0].y; let Dabs = 0, Drel = 0, th = 0; const deeps: number[] = [];
          /* (point for point from the end it starts at, as far as the shorter of the two goes: a line that only got shorter or longer has not moved) */ const cm = Math.min(Oo.length, w.length) - 1;
          for (let q = 0; q <= n; q += 1) { const a = Oo[Math.round((q / n) * cm)], b = B[w[Math.round((q / n) * cm)]]; Dabs += Math.hypot(a.x + mx - b.x, a.y + my - b.y); Drel += Math.hypot(a.x + ox - b.x, a.y + oy - b.y); }
          for (const i of w) { if (B[i].deep > 1.6 * t.T + 0.75) th += 1; deeps.push(B[i].deep); }
          list.push({ w, e, kind, ext: null, mid: !g.net.jointAt[n0.at] && !lineEnd.has(w[0]), Dabs: Dabs / (n + 1), Drel: Drel / (n + 1), dl: Math.abs(w.length - L) / L, thick: th / w.length, tm: Math.max(0, Math.abs(med(deeps) - t.T) / Math.max(1.5, t.T) - 0.25), turn: KT ? turnsOf(g, w) : 0, anchored: s.anchor(n0), cost: 0 }); } }
      // (a way that ends at a joint where the line runs straight on, as thin: the line goes THROUGH a crossing, it does not end there)
      for (const x of list) { if (x.kind !== 1 || x.w.length < 10) continue; const n = x.w.length, a = B[x.w[n - 9]], b = B[x.w[n - 1]], ux = b.x - a.x, uy = b.y - a.y, ul = Math.hypot(ux, uy) || 1;
        for (const y of list) { if (y.e !== x.e || y.w.length < n + 8 || y.w[0] !== x.w[0] || y.w[n - 1] !== x.w[n - 1] || y.w[n >> 1] !== x.w[n >> 1]) continue; const c = B[y.w[n + 7]], vx = c.x - b.x, vy = c.y - b.y, vl = Math.hypot(vx, vy) || 1; if ((ux * vx + uy * vy) / (ul * vl) < 0.8) continue;
          const ext = y.w.slice(n, n + 8); if (ext.some((i) => B[i].deep > 1.6 * t.T + 0.75)) continue; x.ext = ext; break; } }
      return list; };
    const lineEnd = new Set<number>(); g.linePts.forEach((P) => { if (P.length) { lineEnd.add(P[0]); lineEnd.add(P[P.length - 1]); } });
    const raw = new Map<number, Cand[]>(), rawGet = (t: Track) => { let l = raw.get(t.id); if (!l) raw.set(t.id, (l = rawOf(t))); return l; };
    let fitNow = 0; const place = (t: Track, c: Cand, why: string) => { left.delete(t); dab.set(t.id, Math.min(c.Dabs, c.Drel)); const w = c.e ? c.w.slice().reverse() : c.w, phi = phiOf(w, t.id); for (const i of w) if (!owner[i] && !(t.his && B[i].deep >= TB)) owner[i] = t.id; const line = w.map((i) => ({ x: B[i].x, y: B[i].y })); placed.set(t.id, line); ways.set(t.id, w); kinds.set(t.id, c.kind); { const k0 = endKind(w, false), k1 = endKind(w, true); if (t.his && t.seen >= OLD) { const tot = (r: Record<string, number>) => { let n = 0; for (const k in r) if (k !== "H") n += r[k]; return Math.max(1, n); }; fitNow = Math.max(fitNow, 2 * Math.max(0, 0.5 - (t.role[0][k0] ?? 0) / tot(t.role[0])) + 2 * Math.max(0, 0.5 - (t.role[1][k1] ?? 0) / tot(t.role[1]))); } if (process.env.MF_LS_FITLOG && t.his) console.log(`FIT ${k0}${k1} ${fitNow.toFixed(2)} ${JSON.stringify(t.role)} seen ${t.seen}`); t.role[0][k0] = (t.role[0][k0] ?? 0) + 1; t.role[1][k1] = (t.role[1][k1] ?? 0) + 1; if (thruOf(w) > 0) t.thru += 1; if (atHuge(w[0])) t.role[0].H = (t.role[0].H ?? 0) + 1; if (atHuge(w[w.length - 1])) t.role[1].H = (t.role[1].H ?? 0) + 1; } ends.set(t.id, c.e ? [c.kind === 0, c.mid] : [c.mid, c.kind === 0]);
      out.push({ ...t, pts: line, hidden: 0, vmax: Math.max(0.995 * t.vmax, Math.min(c.Dabs, c.Drel) / (1 + t.hidden)), L: LR === 1 ? Math.max(0.65 * t.L0, Math.min(1.3 * t.L0, 0.85 * t.L + 0.1 * w.length + 0.05 * t.L0)) : Math.max(0.6 * t.L0, Math.min(1.5 * t.L0, w.length > t.L ? 0.5 * t.L + 0.5 * w.length : 0.9 * t.L + 0.1 * w.length)) }); for (const u of left) for (const e of [0, 1] as const) if ((u.hang[e].get("l" + t.id)?.s ?? 0) >= 0.45) raw.delete(u.id);
      // (it came back on a stand-in for the thick place it hangs on: that IS the thick place, and everything else that hangs on it went with it)
      for (const e of [0, 1] as const) { const p = e ? line[line.length - 1] : line[0]; for (const [k, hg] of t.hang[e]) { if (k[0] !== "b" || hg.s < 0.45 || hg.n < OLD) continue; const id = Number(k.slice(1));
        for (const c of standIn(id)) { if (Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - hg.a) > 6) continue; const o = lastB.get(id)!; moved.set(id, { x: c.x - o.x, y: c.y - o.y }); blobAt.delete(c.id); c.id = id; blobAt.set(id, c); anchorIds.add(id);
          for (const u of left) if (u.hang[0].has(k) || u.hang[1].has(k)) { raw.delete(u.id); moves.delete(u.id); } if (tr) console.log(`   thick place b${id} is back at ${c.x},${c.y}`); note += ` b${id} back`; break; } } }
      if (tr) console.log(`   placed #${t.id}${t.his ? " HIS" : ""} ${why} cost ${c.cost.toFixed(1)} Dabs ${c.Dabs.toFixed(1)} Drel ${c.Drel.toFixed(1)} phi ${phi.toFixed(2)} dl ${c.dl.toFixed(2)} thick ${c.thick.toFixed(2)} tm ${c.tm.toFixed(2)} kind ${c.kind} len ${w.length}/${t.L.toFixed(0)}${c.anchored ? " hung" : ""} from ${line[0].x},${line[0].y} to ${line[line.length - 1].x},${line[line.length - 1].y}`);
      if (t.his) note += ` HIS#${t.id} ${why} cost ${c.cost.toFixed(1)} Dabs ${c.Dabs.toFixed(1)} Drel ${c.Drel.toFixed(1)} phi ${phi.toFixed(2)} dl ${c.dl.toFixed(2)} thick ${c.thick.toFixed(2)} len ${w.length}/${t.L.toFixed(0)}${c.anchored ? " hung" : ""}`; };
    // every line is looked for where it lay and where it hangs; the ones that want the same pixels are decided together, the cheapest in all
    /** the lines that hang at the same joint as this end of the line (end to end): two limbs from one joint may lie along each other for a stretch */
    const sibs = (t: Track, e: 0 | 1): Set<number> => { const o = new Set<number>(); for (const [k, hg] of t.hang[e]) if (k[0] === "l" && hg.s >= 0.45 && firm(k, hg) && (hg.a <= 0.1 || hg.a >= 0.9)) o.add(Number(k.slice(1))); return o; };
    /** (the last try only, for lines found no other way: the first stretch from a joint may lie along a line that hangs at that same joint) */
    let shareNow = false;
    /** his line, long gone, comes back only when the lines it is joined to are found on this picture: until then it cannot be told from them */
    const idsNow = new Set(trs.map((t) => t.id)), byId0 = new Map(trs.map((t) => [t.id, t]));
    /** (a scrap of a line - a body line his hand lay on was read as two - is not waited for) */
    const scrap = (t: Track, id: number) => { const u = byId0.get(id); return !u || u.L0 < 0.3 * t.L0 || /* (its twin - the other leg, the other arm: as long, as thin, from the same joint - is no help in telling it apart) */ (TWIN > 0 && Math.abs(u.L0 - t.L0) <= 0.25 * Math.max(u.L0, t.L0) && Math.abs(u.T - t.T) <= 0.35 * Math.max(u.T, t.T)); };
    const alone = (t: Track): boolean => { if (!t.care || NEIGH <= 0 || t.hidden < FAR) return false; for (const e of [0, 1] as const) for (const [k, hg] of t.hang[e]) { if (k[0] !== "l" || hg.n < OLD || hg.n < 0.5 * t.seen || !firm(k, hg)) continue; const id = Number(k.slice(1)); if (idsNow.has(id) && !hisIds.has(id) && !placed.has(id) && !scrap(t, id)) return true; } return false; };
    /** is this point a joint that two other found lines, as thin as this one, hang from by an end (a hip: two legs)? A body ends so, a limb does not. */
    const byId = new Map(trs.map((t) => [t.id, t]));
    const bodyLike = (t: Track, far: XY): boolean => { let n = 0; for (const [id, l] of placed) { if (id === t.id || hisIds.has(id)) continue; const u = byId.get(id); if (!u || Math.abs(u.T - t.T) > 0.35 * Math.max(u.T, t.T)) continue;
      for (const e of [0, 1] as const) { const p = e ? l[l.length - 1] : l[0]; if (Math.hypot(p.x - far.x, p.y - far.y) > 8) continue; let hung = false; for (const [k, hg] of u.hang[e]) if (k[0] === "l" && hg.s >= 0.45 && hg.n >= OLD && firm(k, hg)) hung = true; if (hung) { n += 1; break; } } }
      return n >= 2; };
    /** does this end hang on something for sure, and has it for most of the time it was seen? */
    const firmEnd = (t: Track, e: 0 | 1) => { for (const [k, hg] of t.hang[e]) if (k !== "free" && hg.s >= 0.45 && hg.n >= OLD && hg.n >= 0.5 * t.seen && k[0] === "l" && (hg.a <= 0.1 || hg.a >= 0.9)) return true; return false; };
    /** HIS LINE KEEPS ITS PLACE IN THE DRAWING: the joint an end hangs at is an END of the line, never a point it runs through (a leg does not run on up the body);
     *  and, back after being hidden, each end that hangs somewhere for sure is there again (a leg is at the hip, not along the ground) */
    const inPlace = (t: Track, c: { w: number[]; e: 0 | 1 }, back: boolean): boolean => { if (STRUCT <= 0) return true; const e2 = (1 - c.e) as 0 | 1, sA = spots(t, c.e, 0), sB = spots(t, e2, 0); if (sA.through(c.w) || sB.through(c.w)) return false;
      if (back && ((firmEnd(t, c.e) && (JOINT > 0 ? !sA.jhung || !sA.janchor(B[c.w[0]]) : sA.jhung && !sA.janchor(B[c.w[0]]))) || (firmEnd(t, e2) && (JOINT > 0 ? !sB.jhung || !sB.janchor(B[c.w[c.w.length - 1]]) : sB.jhung && !sB.janchor(B[c.w[c.w.length - 1]]))))) return false; return true; };
    const costed = (t: Track): Cand[] => { const hd = t.hidden, list: Cand[] = [], sb = [sibs(t, 0), sibs(t, 1)]; const why: Record<string, number> = {}, who: Record<number, number> = {}, no = (k: string) => { if (tr && t.his) why[k] = (why[k] ?? 0) + 1; }; if (alone(t)) { if (tr && t.his) console.log(`   his #${t.id}: waits for the lines it is joined to`); return list; } const done = () => { if (tr && t.his && !list.length) console.log(`   his #${t.id}: ${rawGet(t).length} ways, none taken: ${Object.entries(why).map(([k, v]) => `${k} ${v}`).join(", ")} | pixels others have: ${Object.entries(who).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `#${k}${byId.get(Number(k))?.his ? " his" : ""} L${Math.round(byId.get(Number(k))?.L ?? 0)} seen${byId.get(Number(k))?.seen ?? 0}: ${v}`).join(", ")}`); return list.sort((a, b) => a.cost - b.cost); }; for (const c of rawGet(t)) { let free = 0, so = 0, ot = 0, first = -1; /* (Dec 12, speed: the same count in a plain loop, and no further once others have more of it than is ever allowed - it is refused either way) */ const cw = c.w, cn = cw.length, most = tr ? Infinity : (hd >= 2 ? Math.min(PHI, 0.3) : PHI) * cn + 1, sn = t.his ? stillNow : null, tid = t.id;
      for (let q = 0; q < cn; q += 1) { const i = cw[q], o = owner[i]; if (!o && sn && sn[B[i].y * HW + B[i].x]) ot += 1; else if (!o || o === tid) { free += 1; if (first < 0) first = q; } else if (shareNow && sb[c.e].has(o) && (first < 0 || q <= first + 3)) so += 1; else { ot += 1; if (tr && t.his) who[o] = (who[o] ?? 0) + 1; } if (ot > most) break; }
      const n = c.w.length, phi = ot / n; if (phi > PHI || free < Math.min(0.5 * n, Math.max(12, 0.3 * t.L))) { no("others have it"); continue; } if (hd >= 2 && (phi > 0.3 || c.thick > 0.25 || c.dl > 0.4)) { no(phi > 0.3 ? "back: others have 30%" : c.thick > 0.25 ? "back: thick" : "back: length"); continue; }
      /* (his line, or its twin, does not turn right round from one picture to the next: a leg that pointed down does not point up at once) */
      if (FLIP > 0 && t.care && hd === 0 && t.seen >= OLD && t.pts.length >= 8) { const a0 = t.pts[0], a1 = t.pts[t.pts.length - 1], s0 = B[c.w[0]], s1 = B[c.w[c.w.length - 1]], ux = a1.x - a0.x, uy = a1.y - a0.y, vx = (c.e ? s0.x - s1.x : s1.x - s0.x), vy = (c.e ? s0.y - s1.y : s1.y - s0.y), ul = Math.hypot(ux, uy), vl = Math.hypot(vx, vy);
        if (ul >= 20 && vl >= 20 && (ux * vx + uy * vy) / (ul * vl) < Math.cos((FLIP * Math.PI) / 180)) { no("turns right round in one picture"); continue; } }
      /* (his line, or its twin, is not all at once much shorter or longer than it was: that is another line) */ if (DLMAX > 0 && t.care && hd === 0 && t.seen >= OLD && c.dl > DLMAX) { no("length jumps"); continue; }
      /* (a line seen on the picture before does not move far faster than it ever did: a leg does not flip up onto an arm in one picture) */ if (VJ > 0 && t.care && hd === 0 && t.seen >= OLD && Math.min(c.Dabs, c.Drel) > Math.max(VMIN, VJ * t.vmax)) { no("too fast"); continue; }
      const far = B[c.w[n - 1]], e2 = (1 - c.e) as 0 | 1, dterm = c.anchored ? Math.min(WD * Math.min(c.Dabs, c.Drel), DCAP) : (WD * c.Dabs) / (1 + 0.25 * Math.min(hd, 4));
      const cuts = (c.mid && !t.cut[c.e] ? 1 : 0) + (c.kind === 0 && !t.cut[e2] ? 1 : 0) + (c.ext && c.ext.every((i) => !owner[i]) ? 1 : 0);
      let hp = 0; if (t.seen >= OLD) { const hs = t.hold[e2] / t.seen, ind = holds(g, far, t.T) ? 1 : 0; hp = HOLD * Math.abs(ind - hs) * Math.abs(2 * hs - 1);
        /* (his line, back after being hidden: a hand that held something all along holds it still, a hand that was free is free) */ if (HOLDR && t.his && hd >= 2 && ((hs >= 0.7 && !ind) || (hs <= 0.15 && ind))) { no("hold"); continue; } }
      /* (his line, back after being hidden, does not end at a joint that two other lines hang from - that is the body) */ if (t.care && hd >= 1 && BODY > 0 && bodyLike(t, far)) { no("ends like a body"); continue; } if (t.care && !inPlace(t, c, hd >= 1)) { no("not in its place"); continue; }
      /* (AN END THAT WAS NOT AT A HEAD IN THE FIRST PICTURES IS NEVER AT A HEAD: a foot does not hang at the neck) */
      if (HUGE > 0 && t.care && t.seen >= OLD && ((atHuge(c.w[0]) && (t.role[c.e].H ?? 0) < ROLEN) || (atHuge(c.w[n - 1]) && (t.role[e2].H ?? 0) < ROLEN))) { no("an end at a head, where it never was"); continue; }
      /* (BACK AFTER BEING HIDDEN, IT IS THE SAME KIND OF LINE: a hand that held something thick holds something thick, a free hand is free, a foot stands where feet stood; and it does not run through a joint where lines part, unless it did so before) */
      if (ROLE > 0 && t.care && hd >= 1 && t.seen >= OLD) { const kA = endKind(c.w, false), kB = endKind(c.w, true); if (!inRole(t, c.e, kA) || !inRole(t, e2, kB)) { no(`not its kind of end (${kA}${kB})`); continue; } if (thruOf(c.w) > 0 && t.thru < Math.max(ROLEN, ROLEF * t.seen)) { no("runs through a joint"); continue; } }
      /* (and after a big move, an end of his line is not all at once on something thick, where it has never been: a foot is not on a head) */
      else if (ROLE > 0 && (ROLEH > 0 ? t.his : t.care) && hd === 0 && t.seen >= OLD && Math.min(c.Dabs, c.Drel) > ROLED) { const kA = endKind(c.w, false), kB = endKind(c.w, true); if ((kA === "K" && !(t.role[c.e][kA] ?? 0)) || (kB === "K" && !(t.role[e2][kB] ?? 0))) { no(`an end on something thick for the first time, after a big move (${kA}${kB})`); continue; } }
      const cost = hp + KT * Math.max(0, c.turn - t.turn0) + dterm + MU * phi + (MUS * so) / n + NU * c.dl + MU * c.thick + 20 * c.tm + KCUT * cuts + HB * (hangFit(t, c.e, B[c.w[0]], -1) + hangFit(t, e2, far, c.kind)); if (cost <= (t.care && hd >= 2 ? THR : THETA)) list.push({ ...c, cost }); else no(`cost over (best ${Math.round(cost)})`); }
      // (Dec 9 noon, his forearm on the all-black man, picture 149: the body line took his arm's line - a third shorter than itself - and his
      // arm jumped 24 pixels onto the other arm, while his own line stood 3 pixels from where it was expected. The two prices together
      // were lower than both staying.) A LINE THAT STANDS WHERE IT WAS EXPECTED DOES NOT JUMP: a place farther off than the nearest place
      // the line could be (by more than JUMPM pixels) costs JUMP a pixel more. Only for a line seen on the picture before.
      if (JUMP > 0 && hd === 0 && list.length > 1) { const dOf = (c: Cand) => Math.min(c.Dabs, c.Drel), dmin = Math.min(...list.map(dOf)); for (let q = list.length - 1; q >= 0; q -= 1) { const add = JUMP * Math.max(0, dOf(list[q]) - dmin - JUMPM); if (add > 0) { list[q].cost += add; if (list[q].cost > THETA) { list.splice(q, 1); no("a jump, while a line stands where it was expected"); } } } }
      // WHAT ITS ENDS ARE ON TELLS A LINE FROM ITS TWIN: his arm's hand hangs free, the other arm's hand holds the hammer - and that stays
      // so through a turn where the two arms change sides. Of the places a line could be, one whose ends are on what the line's ends were
      // seldom on (under half its pictures) costs up to RK an end more than the place that fits best. For his line and its twin.
      if (RK > 0 && t.care && t.seen >= OLD && list.length > 1) { const tot = (r: Record<string, number>) => { let n = 0; for (const k in r) if (k !== "H") n += r[k]; return Math.max(1, n); }, fr = (e: number, k: string) => (t.role[e][k] ?? 0) / tot(t.role[e]);
        const rp = list.map((c) => 2 * Math.max(0, 0.5 - fr(c.e, endKind(c.w, false))) + 2 * Math.max(0, 0.5 - fr(1 - c.e, endKind(c.w, true)))), rmin = Math.min(...rp);
        for (let q = list.length - 1; q >= 0; q -= 1) { const add = RK * (rp[q] - rmin); if (add > 0) { list[q].cost += add; if (list[q].cost > THETA) { list.splice(q, 1); no("its ends are on what they were seldom on"); } } } }
      return done(); };
    const share = (a: number[], b: number[]) => { const s = new Set(a); let c = 0; for (const i of b) if (s.has(i)) c += 1; return c / Math.min(a.length, b.length); };
    if (tr) for (const t of trs) console.log(`  #${t.id}${t.his ? " HIS" : ""} hidden ${t.hidden} L ${t.L.toFixed(0)} T ${t.T.toFixed(1)} from ${t.pts[0].x},${t.pts[0].y} to ${t.pts[t.pts.length - 1].x},${t.pts[t.pts.length - 1].y} move ${mv(t)} kind ${JSON.stringify(t.role[0]).replace(/"/g, "")}${JSON.stringify(t.role[1]).replace(/"/g, "")} thru ${t.thru} hangs ${[0, 1].map((e) => [...t.hang[e]].filter(([, v]) => v.s >= 0.45 || v.n >= OLD).map(([k, v]) => `${k}:${v.s.toFixed(1)}/${v.n}`).join(",")).join(" | ")}`);
    // (a line seen on the picture before is placed before a line that comes back: what comes back takes only what is left)
    for (const phase of LAST ? [0, 1, 2] : [0, 1]) for (let round = 0; round < 40 && left.size; round += 1) { shareNow = phase === 2; const lists = new Map<Track, Cand[]>(); let lead: Track | null = null; for (const t of left) { if (phase === 0 && t.hidden) continue; const l = costed(t); if (!l.length) continue; lists.set(t, l); if (!lead || l[0].cost < lists.get(lead)![0].cost) lead = t; }
      if (tr) { console.log(`  phase ${phase} round ${round}:`); for (const [t, l] of lists) console.log(`    #${t.id}: ${l.slice(0, 4).map((c) => `${c.cost.toFixed(1)}(D ${c.Dabs.toFixed(0)}/${c.Drel.toFixed(0)} len ${c.w.length} k${c.kind}${c.mid ? "m" : ""}${c.ext ? "x" : ""}${c.anchored ? " hung" : ""} to ${B[c.w[c.w.length - 1]].x},${B[c.w[c.w.length - 1]].y})`).join("  ")}`); }
      if (!lead) break;
      // (the lines tied to it by wanting the same pixels, and the ones tied to those: decided together, at most 5)
      const tied = (a: Track, b: Track) => lists.get(a)!.slice(0, 3).some((c) => lists.get(b)!.slice(0, 3).some((d) => share(c.w, d.w) > 0.5)), group: Track[] = [lead];
      for (let i = 0; i < group.length && group.length < 5; i += 1) for (const u of [...lists.keys()].sort((a, b) => lists.get(a)![0].cost - lists.get(b)![0].cost)) if (!group.includes(u) && group.length < 5 && tied(group[i], u)) group.push(u);
      const opts = group.map((t) => [...lists.get(t)!.slice(0, 4), null as Cand | null]); let bestC = Infinity, bestPick: (Cand | null)[] = [];
      const gs = group.map((t) => [sibs(t, 0), sibs(t, 1)]);
      const rec = (k: number, cur: (Cand | null)[], cost: number, used: Map<number, number>) => { if (cost >= bestC) return; if (k === group.length) { bestC = cost; bestPick = cur.slice(); return; }
        for (const c of opts[k]) { if (!c) { cur[k] = null; rec(k + 1, cur, cost + THETA + 0.5, used); continue; } let clash = 0, sib = 0, fresh = 0, first = -1; c.w.forEach((i, q) => { const u = used.get(i); if (u === undefined) { if (!owner[i]) { fresh += 1; if (first < 0) first = q; } } else if (shareNow && gs[k][c.e].has(u) && (first < 0 || q <= first + 3)) sib += 1; else clash += 1; });
          const n = c.w.length; if (clash > PHI * n || fresh < Math.min(0.5 * n, Math.max(12, 0.3 * group[k].L))) continue; const add = c.w.filter((i) => !used.has(i)); for (const i of add) used.set(i, group[k].id); cur[k] = c; rec(k + 1, cur, cost + c.cost + (MU * clash + MUS * sib) / n, used); for (const i of add) used.delete(i); } };
      rec(0, [], 0, new Map()); let any = false; const n0 = group.length - 1; group.map((t, k) => [t, bestPick[k]] as const).sort((a, b) => (a[1]?.cost ?? 1e9) - (b[1]?.cost ?? 1e9)).forEach(([t, c]) => { if (c) { any = true; place(t, c, `(${n0} beside it)`); } });
      if (!any) place(lead, lists.get(lead)![0], "alone"); }
    // (HIS LINE IS NOT FOUND THE USUAL WAY - a free hand took hold of something, it swung faster than ever. When every line it is joined
    // to IS found, and ONE way is left over at his joint that no line has - about as long and as thin as his line, from the joint to where
    // a line ends, with no sharp corner onto another line - that way is his line. Two such ways: it cannot be told, hidden.)
    if (LEFT > 0) for (const t of [...left]) { if (!t.his || t.seen < OLD || !hungAt(t)) continue;
      let all = true; for (const e of [0, 1] as const) for (const [k, hg] of t.hang[e]) { if (k[0] !== "l" || hg.n < OLD || hg.n < 0.5 * t.seen || !firm(k, hg)) continue; const id = Number(k.slice(1)); if (idsNow.has(id) && !hisIds.has(id) && !placed.has(id) && !scrap(t, id)) all = false; } if (!all) continue;
      // (two limbs from one joint may lie on each other for a first stretch - both hands on one handle: the stretch along such a line is
      // not counted, his line is what leaves it; at least four tenths of his length must be his own)
      const near2 = (e: 0 | 1) => { const o = new Set<number>(); for (const [k, hg] of t.hang[e]) if (k[0] === "l" && hg.s >= 0.45 && hg.n >= OLD && (hg.a <= 0.15 || hg.a >= 0.85)) o.add(Number(k.slice(1))); return o; };
      const ok: (Cand & { first: number })[] = [], sb = [near2(0), near2(1)], thk = 1.6 * t.T + 0.75;
      for (const c of rawGet(t)) { if (!c.anchored || c.kind === 0) continue; let n = c.w.length; /* (it ends where it runs into something thick - a hand on a handle) */ while (n > 0 && B[c.w[n - 1]].deep > thk) n -= 1;
        if (Math.abs(n - t.L) > 0.3 * t.L) continue; let first = -1, pre = 0, ot = 0, th = 0;
        for (let q = 0; q < n; q += 1) { const i = c.w[q], o = owner[i], mine2 = !o || o === t.id; if (first < 0) { if (mine2 && q >= 2) { first = q; } else if (o && o !== t.id && !sb[c.e].has(o) && q >= 6) pre += 1; }
          if (first >= 0) { if (!mine2 || (stillNow && stillNow[B[i].y * HW + B[i].x])) ot += 1; if (B[i].deep > thk) th += 1; } }
        const fresh = first < 0 ? 0 : n - first; if (fresh < Math.max(14, LEFTF * t.L) || pre > 6 || ot > 0.08 * fresh || th > 0.15 * fresh || c.turn > t.turn0 + (first > 8 ? 1 : 0) || bodyLike(t, B[c.w[n - 1]]) || !firmEnd(t, c.e) || !inPlace(t, { w: c.w.slice(0, n), e: c.e }, true)) continue; if (ROLE > 0 && t.seen >= OLD) { const w2 = c.w.slice(0, n); if ((HUGE > 0 && ((atHuge(w2[0]) && (t.role[c.e].H ?? 0) < ROLEN) || (atHuge(w2[w2.length - 1]) && (t.role[(1 - c.e) as 0 | 1].H ?? 0) < ROLEN))) || !inRole(t, c.e, endKind(w2, false)) || !inRole(t, (1 - c.e) as 0 | 1, endKind(w2, true)) || (thruOf(w2) > 0 && t.thru < Math.max(ROLEN, ROLEF * t.seen))) continue; } ok.push({ ...c, w: c.w.slice(0, n), kind: n < c.w.length ? 1 : c.kind, first }); }
      if (tr) console.log(`   left over for #${t.id}: ${ok.length} way(s)${ok.length ? ` - ${ok.slice(0, 5).map((c) => `len ${c.w.length} own from ${c.first} k${c.kind} to ${B[c.w[c.w.length - 1]].x},${B[c.w[c.w.length - 1]].y}`).join("  ")}` : ""}`);
      if (!ok.length) continue; ok.sort((a, b) => Math.abs(a.w.length - t.L) - Math.abs(b.w.length - t.L)); const own0 = ok[0].w.slice(ok[0].first); if (ok.some((c) => share(c.w.slice(c.first), own0) <= 0.5)) continue;
      place(t, { ...ok[0], cost: 0 }, "left over"); }
    // (not placed = hidden on this picture: it waits where it hangs - moved as the thick place it hangs on moved, else as the drawing did)
    for (const t of left) { let dx = tx, dy = ty; for (const e of [0, 1] as const) for (const [k, hg] of t.hang[e]) if (k[0] === "b" && hg.s >= 0.45 && moved.has(Number(k.slice(1)))) { const mv = moved.get(Number(k.slice(1)))!; dx = mv.x; dy = mv.y; }
      if (t.his) { const l = rawGet(t); note += ` HIS#${t.id} hidden ${t.hidden + 1} (${l.length} ways looked at${l.length ? `, best Dabs ${Math.min(...l.map((c) => c.Dabs)).toFixed(1)}` : ""})`; }
      out.push({ ...t, pts: t.pts.map((p) => ({ x: p.x + dx, y: p.y + dy })), hidden: t.hidden + 1 }); }
    // (two known lines that run straight on into each other with no joint between them, three pictures in a row, are ONE line: a body
    // line that his hand lay on was read as two on his picture)
    const posOf = new Map<number, number>(); B.forEach((p, i) => posOf.set(p.at, i));
    for (const t of out) { if (t.hidden) { t.on = undefined; continue; } let now: [number, number] | null = null; const w = ways.get(t.id)!, en = ends.get(t.id)!;
      if (en[1]) { const p = B[w[w.length - 1]]; for (const u of out) { if (u === t || u.hidden || u.his !== t.his || Math.abs(u.T - t.T) > 0.35 * Math.max(u.T, t.T)) continue; const wu = ways.get(u.id)!, eu = ends.get(u.id)!; for (const e of [0, 1] as const) { if (!eu[e]) continue; const q = B[e ? wu[wu.length - 1] : wu[0]]; if (Math.abs(p.x - q.x) <= 2 && Math.abs(p.y - q.y) <= 2) now = [u.id, e]; } } }
      t.on = now ? [now[0], now[1], t.on && t.on[0] === now[0] && t.on[1] === now[1] ? t.on[2] + 1 : 1] : undefined; }
    for (let again = true; again; ) { again = false; for (const t of out) { if (!t.on || t.on[2] < 3) continue; const u = out.find((x) => x.id === t.on![0]); if (!u || u === t) { t.on = undefined; continue; } const e = t.on[1], up = e ? u.pts.slice().reverse() : u.pts;
        t.pts = [...t.pts, ...up]; t.L += u.L; t.L0 += u.L0; t.T = (t.T * t.L0 + u.T * u.L0) / (t.L0 + u.L0); t.hang[1] = u.hang[e ? 0 : 1]; t.cut[1] = u.cut[e ? 0 : 1]; t.hold[1] = u.hold[e ? 0 : 1]; t.on = undefined; t.seen = Math.max(t.seen, u.seen);
        const wu = ways.get(u.id)!; ways.set(t.id, [...ways.get(t.id)!, ...(e ? wu.slice().reverse() : wu)]); ends.set(t.id, [ends.get(t.id)![0], ends.get(u.id)![e ? 0 : 1]]); for (const i of wu) if (owner[i] === u.id) owner[i] = t.id;
        for (const x of out) { if (x.on && x.on[0] === u.id) x.on = undefined; for (const h2 of x.hang) { const k = h2.get("l" + u.id); if (k) { h2.delete("l" + u.id); } } } out.splice(out.indexOf(u), 1); again = true; break; } }
    hangNow(g, out, blobs); endJoints(g, owner, ways); for (const b of blobs) lastB.set(b.id, b);
    // (is the drawing leaving the picture? the thick place its lines hang on - the head - runs into the border, or is gone where it last stood at the border)
    const atEdge = (b: Blob, pad: number) => b.x - b.r <= pad || b.y - b.r <= pad || b.x + b.r >= h.w - 1 - pad || b.y + b.r >= h.h - 1 - pad; let lostNow = false;
    for (const id of anchorIds) { const b = blobAt.get(id), o = lastB.get(id); if (b ? atEdge(b, 1) : !!o && atEdge(o, 8)) lostNow = true; }
    return { lostNow, fit: fitNow, trs: out, blobs, mask: maskOf(g, cutSpan(g, owner, ways), blobs, stillNow), note: note + ` | seen ${out.filter((t) => !t.hidden).length}/${out.length} blobs ${blobs.length}`, g, owner, move: [tx, ty], dab };
  };

  /** where each of his lines lay on each picture it was seen on; how the drawing moved into each picture; until which picture each still pixel stood */
  const hist = new Map<number, Map<number, XY[]>>(start.filter((t) => t.his).map((t) => [t.id, new Map([[own, t.pts]])])), moveOf = new Map<number, [number, number]>(), /** where each of his lines WAITS on each picture it is hidden on (moved along as the drawing moved) */ waitAt = new Map<number, Map<number, XY[]>>(start.filter((t) => t.his).map((t) => [t.id, new Map()])), /** where the other known lines (not his, not his twin) lay on each picture */ othersAt = new Map<number, XY[][]>(), sureAt = new Map<number, Map<number, XY[]>>(), /** what kind of end each end of his line was, on all the pictures it was seen on */ roleAll = new Map<number, { role: [Record<string, number>, Record<string, number>]; seen: number }>(), untilF = new Int32Array(HW * h0.h).fill(own), untilB = new Int32Array(HW * h0.h).fill(own);
  // ---- the whole clip, forwards and backwards from his picture
  const fitOf = new Map<number, number>();
  for (const dir of [1, -1]) { const sureRun = new Map<number, number>(start.map((t) => [t.id, GSUREN])); let trs = start.map((t) => ({ ...t, role: [{ ...t.role[0] }, { ...t.role[1] }] as [Record<string, number>, Record<string, number>], hold: [t.hold[0], t.hold[1]] as [number, number], cut: [t.cut[0], t.cut[1]] as [boolean, boolean], hang: [new Map([...t.hang[0]].map(([k, v]) => [k, { ...v }])), new Map([...t.hang[1]].map(([k, v]) => [k, { ...v }]))] as [Map<string, Hang>, Map<string, Hang>] })), blobs = blobs00; lastB = new Map(blobs00.map((b) => [b.id, b])); let stillList = STILL ? still0.slice() : [], lostRun = 0; const stillAll = new Uint8Array(HW * h0.h); for (const q of stillList) stillAll[q] = 1; stillNow = null;
    for (let k = own + dir; k >= (range ? range[0] : 0) && k <= (range ? range[1] : count - 1); k += dir) { if (TRACE.has(k)) console.log(`picture ${k}:`); const hk = await read(k);
      if (STILL) { const keep: number[] = []; for (const q of stillList) { const x = q % HW, y = (q / HW) | 0; if (isInk(hk, ink, x, y)) { keep.push(q); (dir > 0 ? untilF : untilB)[q] = k; } else stillAll[q] = 0; } stillList = keep; stillNow = Math.abs(k - own) >= 4 ? stillAll : null; }
      const r = step(hk, trs, blobs, TRACE.has(k)); trs = r.trs; blobs = r.blobs; notes.set(k, r.note); fitOf.set(k, r.fit); if (r.mask) parts.set(k, r.mask); else hidden.push(k); debug?.(k, r.g, r.owner, hisIds); moveOf.set(k, r.move); for (const t of r.trs) if (t.his) (t.hidden ? waitAt : hist).get(t.id)?.set(k, t.pts); for (const t of r.trs) sureRun.set(t.id, !t.hidden && (r.dab.get(t.id) ?? 99) <= GSURE ? (sureRun.get(t.id) ?? 0) + 1 : 0); { const sure = r.trs.filter((t) => !t.his && (GTWIN > 0 || !t.care) && !t.hidden && t.seen >= OLD && (sureRun.get(t.id) ?? 0) >= GSUREN); othersAt.set(k, sure.map((t) => t.pts)); sureAt.set(k, new Map(sure.map((t) => [t.id, t.pts]))); } if (GAPLOG && TRACE.has(k)) console.log(`   sure lines on ${k}: ${r.trs.filter((t) => !t.his).map((t) => `#${t.id}${t.care ? "twin" : ""} ${t.hidden ? "hidden" : (r.dab.get(t.id) ?? 99).toFixed(1)} run ${sureRun.get(t.id)}`).join(", ")}`);
      // (the drawing leaves the picture: what comes back after that cannot be told apart for sure - his line is not followed past it)
      lostRun = r.lostNow ? lostRun + 1 : 0; if (EDGE > 0 && lostRun >= EDGE) { for (let q = k - dir * (lostRun - 1); q >= 0 && q < count; q += dir) { parts.delete(q); hidden.push(q); notes.set(q, (notes.get(q) ?? "") + " | the drawing is lost here: not followed on"); } stops.push(k - dir * (lostRun - 1)); break; } }
    for (const t of trs) if (t.his) { let R = roleAll.get(t.id); if (!R) roleAll.set(t.id, (R = { role: [{}, {}], seen: 0 })); R.seen += t.seen; for (const e of [0, 1] as const) for (const [kk, v] of Object.entries(t.role[e])) R.role[e][kk] = (R.role[e][kk] ?? 0) + v; } }
  // ---- BETWEEN TWO PICTURES WHERE HIS LINE IS KNOWN it did not vanish: it lay on another line, or swung fast. Every way of about its
  // length on the pictures in between is a candidate; his line is the SMOOTHEST chain of them from the one known picture to the other
  // (or hidden, where no smooth chain is). Both ends are fixed, so it cannot wander off onto another line and stay there.
  if (GAP > 0 && !range) { const RUNP = E("MF_LS_RUN", 2);
    { const ks = [...parts.keys()].sort((x, y) => x - y); for (let i = 0; i < ks.length; i += 1) { let j = i; while (j + 1 < ks.length && ks[j + 1] === ks[j] + 1) j += 1;
        if (RUNP > 0 && j - i + 1 <= RUNP && !(ks[i] <= own && own <= ks[j]) && ks[i] > 0 && ks[j] < count - 1) for (let q = i; q <= j; q += 1) { parts.delete(ks[q]); hidden.push(ks[q]); for (const H of hist.values()) H.delete(ks[q]); notes.set(ks[q], (notes.get(ks[q]) ?? "") + " | seen for only a picture or two: left alone"); } i = j; } }
    const S9 = (P: XY[]): XY[] => Array.from({ length: 9 }, (_, i) => P[Math.min(P.length - 1, Math.round((i / 8) * (P.length - 1)))]);
    const fwd = (f: number): [number, number] => { const m = f + 1 > own ? moveOf.get(f + 1) : moveOf.get(f); return !m ? [0, 0] : f + 1 > own ? m : [-m[0], -m[1]]; };
    const orMask = (a: HalfMask, b: HalfMask): HalfMask => { const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), w = Math.max(a.x0 + a.w, b.x0 + b.w) - x0, hh = Math.max(a.y0 + a.h, b.y0 + b.h) - y0, m = new Uint8Array(w * hh); let n = 0;
      for (const q of [a, b]) for (let v = 0; v < q.h; v += 1) for (let u = 0; u < q.w; u += 1) if (q.m[v * q.w + u]) m[(q.y0 + v - y0) * w + q.x0 + u - x0] = 1; for (let i = 0; i < m.length; i += 1) n += m[i]; return { x0, y0, w, h: hh, m, count: n }; };
    const graphAt = async (f: number, PA: XY[], PB: XY[], W?: XY[]) => { const box: XY[] = []; if (W) for (let i = 0; i < W.length; i += 3) box.push(W[i]); else { for (let i = 0; i < PA.length; i += 3) box.push(PA[i]); for (let i = 0; i < PB.length; i += 3) box.push(PB[i]); } return graphOf(await read(f), ink, box, M + 30); };
    const stillAt = (f: number): Uint8Array | null => { if (!STILL || Math.abs(f - own) < 4) return null; const u = new Uint8Array(HW * h0.h); for (const q of still0) if (f > own ? untilF[q] >= f : untilB[q] <= f) u[q] = 1; return u; };
    const dist = (P: XY[], Q: XY[], tx: number, ty: number) => { let d = 0; for (let i = 0; i < 9; i += 1) d += Math.hypot(Q[i].x - P[i].x - tx, Q[i].y - P[i].y - ty); return d / 9; };
    // (what kind of end a way has on a picture, as the follower tells it: on something thick, at a joint where lines part, free, in the middle of a line)
    const kindIn = (g: Graph) => { const { B } = g, nearThick = new Uint8Array(g.w * g.h); for (const q of B) { if (q.deep <= THK) continue; const rr = Math.ceil(q.deep + 4), cx = q.x - g.x0, cy = q.y - g.y0; for (let dy = -rr; dy <= rr; dy += 1) for (let dx = -rr; dx <= rr; dx += 1) { const x = cx + dx, y = cy + dy; if (x >= 0 && y >= 0 && x < g.w && y < g.h && dx * dx + dy * dy <= rr * rr) nearThick[y * g.w + x] = 1; } }
      const lineEndG = new Set<number>(); g.linePts.forEach((P) => { if (P.length) { lineEndG.add(P[0]); lineEndG.add(P[P.length - 1]); } });
      const partsG = (i: number) => { const j = g.net.jointAt[B[i].at] - 1; return j < 0 ? 0 : g.net.joints[j].end ? 1 : g.net.joints[j].lines.length; };
      return (w: number[], last: boolean): string => { const nn = w.length, i = w[last ? nn - 1 : 0], q0 = B[i]; if (nearThick[(q0.y - g.y0) * g.w + q0.x - g.x0]) return "K"; for (let q = 0; q < Math.min(4, nn); q += 1) { const c = partsG(w[last ? nn - 1 - q : q]); if (c >= 3) return "J"; if (c === 1 && q === 0) return "F"; } return lineEndG.has(i) ? "F" : "M"; }; };
    /** the kinds of the two ends of his line on a picture where it is known ("?" = cannot be told) */
    const kindsAt = async (f: number, P: XY[]): Promise<[string, string]> => { const g = await graphAt(f, P, P), pos = new Map<number, number>(); g.B.forEach((q, i) => pos.set(q.y * 8192 + q.x, i)); const w = P.map((q) => pos.get(q.y * 8192 + q.x)).filter((i): i is number => i !== undefined); if (w.length < 4) return ["?", "?"]; const kd = kindIn(g); return [kd(w, false), kd(w, true)]; };
    type GC = { w: Int32Array | null; S: XY[]; em: number; /** it ends cut off in the middle of a line */ cut?: boolean; /** it may be picked up anew here: the one way from his line's own joint that no other known line has */ anew?: boolean; /** it stops in the middle of a line though his line does not */ mid?: boolean; /** its ends are his line's kind of ends */ kok?: boolean };
    // (the lines his line shares a joint with on his own picture - the body and the other arm at the shoulder: [at his line's start, at its end])
    const partnersOf = (id: number): [{ id: number; e: number }[], { id: number; e: number }[]] => { const t0 = start.find((t) => t.id === id), out: [{ id: number; e: number }[], { id: number; e: number }[]] = [[], []]; if (!t0 || t0.pts.length < 2) return out;
      for (const e of [0, 1]) { const p = e ? t0.pts[t0.pts.length - 1] : t0.pts[0]; for (const o of start) { if (o.id === id || o.his || o.pts.length < 2) continue; for (const ee of [0, 1]) { const q = ee ? o.pts[o.pts.length - 1] : o.pts[0]; if (Math.hypot(q.x - p.x, q.y - p.y) <= GJR) out[e].push({ id: o.id, e: ee }); } } } return out; };
    // (twice: what is left over after the first time - a picture or two between pictures where it is known now - is looked at again, with a longer step allowed: a line does not vanish for one picture)
    for (let round = 0; round < 2; round += 1) for (const [id, H] of hist) { const ks = [...H.keys()].sort((x, y) => x - y), t0 = start.find((t) => t.id === id), cutEnd = !!t0 && t0.cut[1], partners = partnersOf(id);
      for (let n = 0; n + 1 < ks.length; n += 1) { const a = ks[n], b = ks[n + 1]; if (b - a < 2 || b - a - 1 > GAPMAX || (round > 0 && b - a - 1 > GR2)) continue; const gv = b - a - 1 <= GR2 ? 2 * GV : GV;
        const PA = H.get(a)!, PB = H.get(b)!, L = 0.5 * (PA.length + PB.length), L0 = t0 ? t0.L0 : L, Lmin = Math.min(L, L0), Lmax = Math.max(L, L0), KA = await kindsAt(a, PA), KB = await kindsAt(b, PB), SA = S9(PA), SB = S9(PB), layers: GC[][] = [[{ w: null, S: SA, em: 0 }]];
        for (let f = a + 1; f < b; f += 1) { const W = GWAIT > 0 ? waitAt.get(id)?.get(f) : undefined, g = await graphAt(f, PA, PB, W), { B } = g, allow = new Uint8Array(g.w * g.h), thickAt = new Uint8Array(g.w * g.h), rimAt = new Uint8Array(g.w * g.h); for (const J of g.jointPts) for (const i of J) allow[B[i].at] = 1; for (const q of B) if (q.deep >= TB) thickAt[q.at] = 1;
          // (where another known line lies on this picture - the body - is that line's: a way along it is not his line)
          const taken = new Uint8Array(g.w * g.h); for (const P of othersAt.get(f) ?? []) for (const q of P) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = q.x + dx - g.x0, Y = q.y + dy - g.y0; if (X >= 0 && Y >= 0 && X < g.w && Y < g.h) taken[Y * g.w + X] = 1; }
          for (const q of B) { if (q.deep >= TB) continue; const x = q.at % g.w, y = (q.at / g.w) | 0; let rim = false; for (let dy = -1; dy <= 1 && !rim; dy += 1) for (let dx = -1; dx <= 1 && !rim; dx += 1) { const X = x + dx, Y = y + dy; rim = X >= 0 && Y >= 0 && X < g.w && Y < g.h && thickAt[Y * g.w + X] === 1; } if (rim) { allow[q.at] = 1; rimAt[q.at] = 1; } }
          const kindG = kindIn(g);
          // (PICKED UP ANEW, by elimination: where every line his line shares a joint with is known and steady on this picture - the body, the
          // other arm - the one way from that joint that none of them has, with his line's own kind of ends and length, is his line.)
          const sureF = sureAt.get(f), jpos: [XY[], XY[]] = [[], []], jall = [false, false]; for (const e of [0, 1]) { for (const pr of partners[e]) { const P = sureF?.get(pr.id); if (P && P.length) jpos[e].push(pr.e ? P[P.length - 1] : P[0]); } jall[e] = partners[e].length > 0 && jpos[e].length === partners[e].length; }
          const nearJ = (q: XY, arr: XY[]) => arr.some((j) => Math.hypot(j.x - q.x, j.y - q.y) <= GJR);
          const RA = roleAll.get(id), topKind = (e: 0 | 1) => { let bk = "", bn = 0; if (RA) for (const [kk, n] of Object.entries(RA.role[e])) if (n > bn) { bn = n; bk = kk; } return bk; }, TK = [topKind(0), topKind(1)], okKind = (e: 0 | 1, kk: string) => !RA || GROLE <= 0 || RA.seen < OLD || (RA.role[e][kk] ?? 0) >= Math.max(ROLEN, ROLEF * RA.seen);
          const raw = waysFrom(g, (q) => (allow[(q as XY & { at: number }).at] ? 0 : Infinity), Math.round(L), Math.round(0.45 * Lmin), Math.round(1.6 * Lmax) + 40, 4000), seenK = new Set<string>(), tt = (f - a) / (b - a), list: GC[] = [];
          // (the short pieces are looked for apart, so that the whole ways are found exactly as they always were)
          const rawS = GSH > 0 && GSH < 0.45 ? waysFrom(g, (q) => (allow[(q as XY & { at: number }).at] ? 0 : Infinity), Math.round(L), Math.max(4, Math.round(0.8 * GSH * Lmin)), Math.round(0.6 * Lmin) + 8, 4000) : [], nRaw = raw.length;
          for (let ri = 0; ri < nRaw + rawS.length; ri += 1) { const r = ri < nRaw ? raw[ri] : rawS[ri - nRaw]; let s0 = 0, e0 = r.w.length; while (s0 < e0 && B[r.w[s0]].deep >= TB) s0 += 1; while (e0 > s0 && B[r.w[e0 - 1]].deep >= TB) e0 -= 1; const len = e0 - s0; if (len < (ri < nRaw ? 0.6 : GSH) * Lmin || len > 1.4 * Lmax || (ri >= nRaw && len >= 0.6 * Lmin)) continue;
            // (a way far shorter than his line is his only when both its ends run in under something thick - the arm half behind the head: the rest of it is hidden there)
            const under = len >= 2 && rimAt[B[r.w[s0]].at] === 1 && rimAt[B[r.w[e0 - 1]].at] === 1; if (len < 0.6 * Lmin && !under) continue;
            const key = `${r.w[s0]},${r.w[e0 - 1]},${len}`; if (seenK.has(key)) continue; seenK.add(key); let thick = 0, blob = 0, phi = 0; for (let q = s0; q < e0; q += 1) { const d = B[r.w[q]].deep; if (d >= TB) blob += 1; else if (d > THK) thick += 1; if (taken[B[r.w[q]].at]) phi += 1; } if (blob > 0.1 * len || phi > GPX * len) continue;
            const w = r.w.slice(s0, e0), k0 = kindG(w, false), k1 = kindG(w, true); if (!okKind(0, k0) || !okKind(1, k1)) continue;
            // (a way that comes back to where it started - down the other arm and up the body again - is a loop of the drawing, not a limb)
            if (Math.hypot(B[w[0]].x - B[w[w.length - 1]].x, B[w[0]].y - B[w[w.length - 1]].y) < GLOOP * len) continue;
            // (an end keeps its kind as on the nearer of the two known pictures: a free hand stays free, a hand on the hammer stays on it)
            const KN = f - a <= b - f ? KA : KB, KO = b - a - 1 <= GR2 ? (KN === KA ? KB : KA) : KN, kp = (KN[0] === "?" || KN[0] === "M" || k0 === KN[0] || k0 === KO[0] ? 0 : GK) + (KN[1] === "?" || KN[1] === "M" || k1 === KN[1] || k1 === KO[1] ? 0 : GK), dL = Math.min(Math.abs(len - L) / L, Math.abs(len - L0) / L0) * (under && len < 0.6 * Lmin ? GSHM : 1); list.push({ w: Int32Array.from(w), S: S9(w.map((i) => B[i])), em: GL * dL + (len < 0.6 * Lmin ? GSHP : 0) + kp + (GT * thick) / len + (GP * phi) / len + (!cutEnd && r.kind === 0 && e0 === r.w.length ? GCUT : 0), cut: !cutEnd && r.kind === 0 && e0 === r.w.length, mid: k1 === "M" && KN[1] !== "M" && KN[1] !== "?", kok: kp === 0,
              anew: GAN > 0 && (jall[0] || jall[1]) && (!jall[0] || nearJ(B[w[0]], jpos[0])) && (!jall[1] || nearJ(B[w[w.length - 1]], jpos[1])) && k0 === TK[0] && k1 === TK[1] && phi <= 0.3 * len }); }
          // (a way that stops in the middle of a line is not his line when the WHOLE of that line, with his line's own kind of ends, is there
          // too: the arm to the hammer is the arm to the hammer, however much longer it is drawn on this picture)
          if (GWHOLE > 0) { const whole = list.filter((c) => c.w && !c.mid && c.kok), keep = list.filter((c) => !(c.mid && c.w && whole.some((o) => o.w!.length > c.w!.length && o.w![0] === c.w![0] && o.w![c.w!.length - 1] === c.w![c.w!.length - 1]))); list.length = 0; list.push(...keep); }
          { const AN = list.filter((c) => c.anew), many = AN.length > 0 && AN.some((c) => dist(AN[0].S, c.S, 0, 0) > GAU);
            if (GAPLOG && TRACE.has(f)) console.log(`   anew on ${f}: partners ${partners.map((x) => x.map((y) => "#" + y.id).join("+") || "-").join(" | ")}, steady here ${[...(sureF?.keys() ?? [])].map((x) => "#" + x).join(",") || "none"}, joint known ${jall.join("/")}, his kinds ${TK.join("")}, ${list.length} ways, ${AN.length} could be his${many ? " - but they are different lines: none" : ""}${AN.length ? "" : `; ways from the joint: ${list.filter((c) => c.w && ((jall[0] && nearJ(B[c.w[0]], jpos[0])) || (jall[1] && nearJ(B[c.w[c.w.length - 1]], jpos[1])))).slice(0, 6).map((c) => `${c.w!.length}:${kindG(Array.from(c.w!), false)}${kindG(Array.from(c.w!), true)} to ${B[c.w![c.w!.length - 1]].x},${B[c.w![c.w!.length - 1]].y}`).join(" ")}`}`);
            if (many) for (const c of AN) c.anew = false; }
          if (GAPLOG && TRACE.has(f)) console.log(`   ways on ${f}: ${list.slice().sort((x, y) => x.em - y.em).filter((c) => !process.env.MF_LS_WX || Math.max(c.S[0].x, c.S[8].x) > Number(process.env.MF_LS_WX)).slice(0, 14).map((c) => `${c.w!.length}/${c.em.toFixed(0)}${c.mid ? "m" : ""}${c.kok ? "" : "k"}@${c.S[0].x},${c.S[0].y}>${c.S[8].x},${c.S[8].y}`).join("  ")}`);
          list.sort((x, y) => x.em - y.em); layers.push([{ w: null, S: W ? S9(W) : SA.map((q, i) => ({ x: q.x + (SB[i].x - q.x) * tt, y: q.y + (SB[i].y - q.y) * tt })), em: GHID * (1 + GSHORT / (b - a - 1)) }, ...list.slice(0, GCAP)]); }
        layers.push([{ w: null, S: SB, em: 0 }]);
        // (the cheapest chain. His line is followed ON from the known picture before, step by small step, and BACK from the known picture
        // after; in between it may be hidden - once. It never starts anew somewhere in the middle: a still line elsewhere is not his line.)
        // (three ways a picture's way can stand in the chain: 0 followed on from the known picture before; 1 followed back from the known
        // picture after; 2 picked up anew by elimination in between - it may be lost again and picked up again.)
        const soft = (d: number) => (d <= GKNEE ? d : GKNEE + 0.5 * (d - GKNEE)), INF = Infinity; let cH = INF, cc: number[][] = [[0], [INF], [INF]]; const bkH: number[] = [], bk: Int32Array[][] = [];
        for (let q = 1; q < layers.length; q += 1) { const P = layers[q - 1], Q = layers[q], [mx, my] = fwd(a + q - 1), midP = q - 1 > 0, midQ = q < layers.length - 1, oP = midP ? 1 : 0, oQ = midQ ? 1 : 0, nQ = Q.length - oQ, nP = P.length - oP;
          const nn = [0, 1, 2].map(() => new Array<number>(nQ).fill(INF)), bb = [0, 1, 2].map(() => new Int32Array(nQ).fill(-2)); let nH = INF, bH = -2;
          if (midQ) { nH = cH; bH = -1; for (let i = 0; i < nP; i += 1) { if (cc[0][i] < nH) { nH = cc[0][i]; bH = 3 * i; } if (cc[2][i] < nH) { nH = cc[2][i]; bH = 3 * i + 2; } } nH += Q[0].em; }
          for (let j = 0; j < nQ; j += 1) { const cj = Q[j + oQ]; if (cH < INF) { nn[1][j] = cH + cj.em; bb[1][j] = -1; if (midQ && cj.anew) { nn[2][j] = cH + cj.em + GANEW; bb[2][j] = -1; } }
            for (let i = 0; i < nP; i += 1) { if (cc[0][i] === INF && cc[1][i] === INF && cc[2][i] === INF) continue; const d = dist(P[i + oP].S, cj.S, mx, my); if (d > gv) continue; const sd = soft(d) + cj.em; for (let k = 0; k < 3; k += 1) if (cc[k][i] + sd < nn[k][j]) { nn[k][j] = cc[k][i] + sd; bb[k][j] = 3 * i + k; } } }
          cH = nH; cc = nn; bkH.push(bH); bk.push(bb); }
        // (back from the known picture after: state -1 = hidden, 3c + k = way c standing in the chain the k-th way)
        const pick = new Array<number>(layers.length).fill(-1), ends = [cc[0][0], cc[1][0], cc[2][0]], anewAt: number[] = []; let st = ends.indexOf(Math.min(...ends)); const cost = [Math.min(...ends)];
        for (let q = layers.length - 1; q > 0; q -= 1) { const pv: number = st === -1 ? bkH[q - 1] : bk[q - 1][st % 3][(st / 3) | 0]; if (st >= 0 && st % 3 === 2 && pv === -1) anewAt.push(a + q); st = pv; pick[q - 1] = pv < 0 ? 0 : ((pv / 3) | 0) + (q - 1 > 0 ? 1 : 0); }
        if (anewAt.length) picked.push({ p: Math.min(...anewAt), a, b });
        let filled = 0; for (let f = a + 1; f < b; f += 1) { const c = layers[f - a][pick[f - a]]; if (!c.w) continue; const g = await graphAt(f, PA, PB, GWAIT > 0 ? waitAt.get(id)?.get(f) : undefined), owner = new Int32Array(g.B.length), w = Array.from(c.w);
          // (a way cut off at his line's length a little short of the line's free end: his line runs to that end - a hand, a foot)
          if (c.cut && GEXT > 0 && w.length >= 2) { const last = w[w.length - 1], m = g.lineOf[last]; if (m >= 0) { const P = g.linePts[m], ti = P.indexOf(last), tp = P.indexOf(w[w.length - 2]), dir = tp >= 0 ? Math.sign(ti - tp) : 0, ln = g.net.lines[m], j = dir > 0 ? ln.b : ln.a, rest = dir > 0 ? P.slice(ti + 1) : dir < 0 ? P.slice(0, ti).reverse() : [];
              if (dir && rest.length && rest.length <= GEXT * L && (j < 0 || g.net.joints[j].end) && rest.every((i) => g.B[i].deep <= THK)) for (const i of rest) w.push(i); } }
          // (which end is the hand: the end that was the hand on the picture before. A way in a gap has no first and last end of its own, and his share of the line is counted from the hand.)
          if (spanOf.size && w.length >= 2) { let pv: XY[] | undefined; for (let q = f - 1; q >= a && !pv; q -= 1) pv = H.get(q); if (pv && pv.length >= 2) { const A0 = g.B[w[0]], A1 = g.B[w[w.length - 1]], P0 = pv[0], P1 = pv[pv.length - 1], dd = (u: XY, v: XY) => Math.hypot(u.x - v.x, u.y - v.y); if (dd(A0, P1) + dd(A1, P0) < dd(A0, P0) + dd(A1, P1)) w.reverse(); } }
          for (const i of w) owner[i] = id;
          endJoints(g, owner, new Map([[id, w]])); const m = maskOf(g, cutSpan(g, owner, new Map([[id, w]])), blobsOf(g, TB).map((bb, q) => ({ id: q + 1, ...bb })), stillAt(f)); if (!m) continue; const o = parts.get(f); parts.set(f, o ? orMask(o, m) : m); H.set(f, w.map((i) => ({ x: g.B[i].x, y: g.B[i].y }))); filled += 1;
          notes.set(f, (notes.get(f) ?? "") + " | between two pictures where it is known: followed through"); }
        if (GAPLOG) console.log(`gap ${a + 1}-${b - 1} of his #${id} (round ${round}): picks ${pick.slice(1, -1).map((q, i) => (q === 0 ? "-" : `${layers[i + 1][q].w!.length}/${layers[i + 1][q].em.toFixed(0)}@${layers[i + 1][q].S[0].x},${layers[i + 1][q].S[0].y}>${layers[i + 1][q].S[4].x},${layers[i + 1][q].S[4].y}>${layers[i + 1][q].S[8].x},${layers[i + 1][q].S[8].y}`)).join(" ")} L ${L.toFixed(0)}/${L0} kinds ${KA.join("")}>${KB.join("")} A ${SA[0].x},${SA[0].y}>${SA[4].x},${SA[4].y}>${SA[8].x},${SA[8].y} B ${SB[0].x},${SB[0].y}>${SB[4].x},${SB[4].y}>${SB[8].x},${SB[8].y} moves ${Array.from({ length: b - a }, (_, i) => fwd(a + i).join(",")).join(" ")} | chain cost ${cost[0].toFixed(0)} (all hidden would be ${(GHID * (b - a - 1 + GSHORT)).toFixed(0)}), followed through on ${filled} of ${b - a - 1}${anewAt.length ? `, picked up anew on ${anewAt.reverse().join(",")}` : ""}; ways per picture ${layers.slice(1, -1).map((l) => l.length - 1).join(",")}`); } }
    for (let i = hidden.length - 1; i >= 0; i -= 1) if (parts.has(hidden[i])) hidden.splice(i, 1); }
  return { parts, hidden: [...new Set(hidden)].sort((a, b) => a - b), stops, long: start.filter((t) => t.his).reduce((s, t) => s + t.L0, 0), lines: hisWays.length, notes, picked, fit: fitOf };
}
