// (Dec 8 night, Arthur's red leg: "body / arm / other thigh turned red at the hip" - the infection) HIS PART OF A LINE THING, CUT AT ITS JOINTS.
// A stick figure is lines that meet at joints. Where his part (a leg) meets the rest (the hip) nothing in the picture says where one
// stops and the other starts: it is all the same black. Whatever follows his part there - Meta's own follow of it, the spot tracker -
// is a few pixels off on every picture, a different few each time: a bit of the other thigh red here, a bit of his leg left black there.
// The lines themselves do say it, exactly: a line belongs to one side of a joint or to the other. So his part is read ALONG the
// thing's own middle lines (Meta's mask of the thing, thinned), and tidied there:
//   - along a line his part does not flicker on and off in short bits (a speck of his colour on the other leg, a gap in his own);
//   - at a joint every line that leaves it is wholly his or wholly not, right from the joint (no stub of the other thigh, no bit of
//     his leg left out);
//   - at a line's free end his part runs to the very end (the tip of the foot).
// Thick places (a body, a head, two limbs lying side by side - wider than his lines) are not read this way: there his part is what the
// follower holds, when that is a real piece (see 5b) - a line's colour never runs on into them.
// What is his is never decided here, only where exactly it stops. Nothing of Meta's thing is touched.
import type { HalfMask } from "./pieceTrack.ts";

/** Meta's mask thinned to its middle lines, one pixel wide (Zhang-Suen): a bit per half pixel of the mask's box */
export function thin(m: HalfMask): Uint8Array {
  const W = m.w + 2, H = m.h + 2, a = new Uint8Array(W * H); let n = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { a[(v + 1) * W + u + 1] = 1; n += 1; }
  // (Dec 9 night, speed: the same answer bit for bit - a pixel is looked at again only when a pixel next to it was taken away since it was last
  //  looked at in that half-step; the whole box is no longer read on every round)
  const flag = [new Uint8Array(W * H), new Uint8Array(W * H)]; let list: [number[], number[]] = [[], []];
  for (let i = 0; i < W * H; i += 1) if (a[i]) { list[0].push(i); list[1].push(i); flag[0][i] = 1; flag[1][i] = 1; }
  const del: number[] = [], NB = [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1];
  while (n && (list[0].length || list[1].length)) {
    for (let pass = 0; pass < 2; pass += 1) { del.length = 0; const cur = list[pass], f = flag[pass]; list[pass] = [];
      for (const i of cur) { f[i] = 0; if (!a[i]) continue;
        const p0 = a[i - W], p1 = a[i - W + 1], p2 = a[i + 1], p3 = a[i + W + 1], p4 = a[i + W], p5 = a[i + W - 1], p6 = a[i - 1], p7 = a[i - W - 1], B = p0 + p1 + p2 + p3 + p4 + p5 + p6 + p7; if (B < 2 || B > 6) continue;
        const A = (!p0 && p1 ? 1 : 0) + (!p1 && p2 ? 1 : 0) + (!p2 && p3 ? 1 : 0) + (!p3 && p4 ? 1 : 0) + (!p4 && p5 ? 1 : 0) + (!p5 && p6 ? 1 : 0) + (!p6 && p7 ? 1 : 0) + (!p7 && p0 ? 1 : 0); if (A !== 1) continue;
        if (pass === 0 ? p0 * p2 * p4 || p2 * p4 * p6 : p0 * p2 * p6 || p0 * p4 * p6) continue; del.push(i); }
      for (const i of del) a[i] = 0; n -= del.length;
      for (const i of del) for (const d of NB) { const k = i + d; if (!a[k]) continue; if (!flag[0][k]) { flag[0][k] = 1; list[0].push(k); } if (!flag[1][k]) { flag[1][k] = 1; list[1].push(k); } } } }
  const out = new Uint8Array(m.w * m.h); for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) out[v * m.w + u] = a[(v + 1) * W + u + 1]; return out;
}
/** how far every bit of the mask is from the nearest bit that is not the mask, in half pixels as the crow flies (1 on the edge; exact).
 *  (Dec 8 night: it was counted in steps of one pixel any of the 8 ways - a slanted line then read as THINNER than the same line upright,
 *  so "is his part lines?" and "is this place a joint of lines or a thick place?" changed as a limb turned. The crow's distance does not.) */
export function depth(m: HalfMask): Float32Array {
  const w = m.w + 2, h = m.h + 2, INF = 1e20, f = new Float64Array(w * h), n = Math.max(w, h), g = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) if (m.m[(y - 1) * m.w + x - 1]) f[y * w + x] = INF;
  // (squared distance by lower envelopes of parabolas, columns then rows: Felzenszwalb + Huttenlocher)
  const pass = (len: number, at: (q: number) => number) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 0; q < len; q += 1) g[q] = f[at(q)];
    for (let q = 1; q < len; q += 1) { let s = 0; for (;;) { const p = v[k]; s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) k -= 1; else break; } k += 1; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < len; q += 1) { while (z[k + 1] < q) k += 1; const p = v[k]; f[at(q)] = (q - p) * (q - p) + g[p]; } };
  for (let x = 0; x < w; x += 1) pass(h, (q) => q * w + x);
  for (let y = 0; y < h; y += 1) pass(w, (q) => y * w + q);
  const out = new Float32Array(m.w * m.h); for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) out[y * m.w + x] = Math.sqrt(f[(y + 1) * w + x + 1]); return out;
}
/** one line of the thing between two of its joints / ends: its pixels in order (the joints' own pixels not among them) */
export type Line = { a: number; b: number; px: number[] };
/** a joint (3 or more lines meet) or a line's free end */
export type Joint = { px: number[]; end: boolean; lines: number[] };
/** the thing's middle lines on one picture as a net: lines that meet at joints */
export type Net = { w: number; h: number; sk: Uint8Array; lines: Line[]; joints: Joint[]; /** the joint a pixel belongs to + 1 (0 = none) */ jointAt: Int32Array; /** how thick the thing is at each pixel (see depth) */ deep: Float32Array };

/** the net of a mask's middle lines. Two pixels are joined when they touch by a side, or by a corner with no side-way round (so a
 *  step in a slanted line is not read as a joint). A side twig shorter than `twig` pixels (a pimple on the mask's edge) is not a line. */
export function netOf(m: HalfMask, twig = 0): Net {
  const w = m.w, h = m.h, sk = thin(m), deep = depth(m), at = (x: number, y: number) => (x >= 0 && y >= 0 && x < w && y < h ? sk[y * w + x] : 0);
  const next = (i: number): number[] => { const x = i % w, y = (i / w) | 0, o: number[] = [];
    if (at(x, y - 1)) o.push(i - w); if (at(x + 1, y)) o.push(i + 1); if (at(x, y + 1)) o.push(i + w); if (at(x - 1, y)) o.push(i - 1);
    if (at(x + 1, y - 1) && !at(x, y - 1) && !at(x + 1, y)) o.push(i - w + 1); if (at(x + 1, y + 1) && !at(x + 1, y) && !at(x, y + 1)) o.push(i + w + 1);
    if (at(x - 1, y + 1) && !at(x, y + 1) && !at(x - 1, y)) o.push(i + w - 1); if (at(x - 1, y - 1) && !at(x - 1, y) && !at(x, y - 1)) o.push(i - w - 1); return o; };
  let nb = new Map<number, number[]>(); const link = () => { nb = new Map(); for (let i = 0; i < sk.length; i += 1) if (sk[i]) nb.set(i, next(i)); }; link();
  // (twigs: from a free end to a joint in under `twig` pixels - taken off the middle lines; the mask's pixels there go with the line they hang on)
  for (let round = 0; twig > 0 && round < 3; round += 1) { let cut = 0;
    for (const [i, n] of nb) { if (n.length !== 1 || !sk[i]) continue; const px = [i]; let prev = i, cur = n[0];
      while (px.length < twig && sk[cur] && nb.get(cur)!.length === 2) { px.push(cur); const c = nb.get(cur)!, nx = c[0] === prev ? c[1] : c[0]; prev = cur; cur = nx; }
      if (px.length < twig && sk[cur] && nb.get(cur)!.length >= 3) { for (const q of px) sk[q] = 0; cut += 1; } }
    if (!cut) break; link(); }
  const jointAt = new Int32Array(w * h), joints: Joint[] = [], lines: Line[] = [];
  // (joints: pixels where the line does not simply run on - 1 way = a free end, 3 or more = a joint; joint pixels that touch are one joint)
  for (const [i, n] of nb) { if (n.length === 2 || jointAt[i]) continue; const px = [i]; jointAt[i] = joints.length + 1;
    if (n.length >= 3) for (let q = 0; q < px.length; q += 1) for (const j of nb.get(px[q])!) if (!jointAt[j] && nb.get(j)!.length >= 3) { jointAt[j] = joints.length + 1; px.push(j); }
    joints.push({ px, end: n.length <= 1, lines: [] }); }
  const used = new Uint8Array(w * h);
  const walk = (from: number, first: number): Line => { const px: number[] = []; let prev = from, cur = first;
    while (!jointAt[cur] && !used[cur]) { used[cur] = 1; px.push(cur); const n = nb.get(cur)!, nx = n[0] === prev ? n[1] : n[0]; if (nx === undefined) break; prev = cur; cur = nx; }
    return { a: jointAt[from] - 1, b: jointAt[cur] ? jointAt[cur] - 1 : -1, px }; };
  for (let k = 0; k < joints.length; k += 1) for (const i of joints[k].px) for (const j of nb.get(i)!) { if (used[j]) continue;
    if (jointAt[j]) { if (jointAt[j] - 1 > k) { joints[k].lines.push(lines.length); joints[jointAt[j] - 1].lines.push(lines.length); lines.push({ a: k, b: jointAt[j] - 1, px: [] }); } continue; }
    const l = walk(i, j); joints[k].lines.push(lines.length); if (l.b >= 0) joints[l.b].lines.push(lines.length); lines.push(l); }
  // (a closed ring with no joint on it)
  for (const [i, n] of nb) { if (used[i] || jointAt[i] || n.length !== 2) continue; const l = walk(n[0], i); lines.push({ a: -1, b: -1, px: l.px }); }
  return { w, h, sk, lines, joints, jointAt, deep };
}

/** the thickest lines that are read as lines (half pixels, as the crow flies): a figure's limbs. His saved figure edits measure 5 to 9
 *  (measured Dec 8 night: at 7 and 9 the old way put his green on the body and both arms, his blue on the ground; this way is clean);
 *  his hammer's handle measures 10.7 and meets the hammer's head in a thick place, not at a joint of lines: it goes the way it always
 *  did. MF_LINE_MAX can set it (a test's lever). */
export const lineMax = (): number => { const v = Number(process.env.MF_LINE_MAX); return Number.isFinite(v) && v > 0 ? v : 9.5; };
/** how thick his part's lines are on his picture (half pixels, to the nearest whole one), or null when his part is not lines. Lines =
 *   - thin: the middle one of its thicknesses along its middle line is `max` or under (a stick figure's lines. A thicker part - a
 *     hammer's handle, a robot's leg - meets the rest of its thing in a thick place, not at a joint of lines: it goes the way it always did);
 *   - long: its middle line is at least 5 times as long as it is thick;
 *   - nothing but lines: it holds no more pixels than lines that long and thick would (x 1.6: feet, a fist, the joints). A head on its
 *     neck, a tank's turret whose mask is full of pin holes (its middle "line" is a web of threads) are not lines;
 *   - lines OF THE THING (`whole` = Meta's thing on his picture, when given): where his part is, the thing is no thicker than his part.
 *     His dab on an excavator's boom is a short strip too - but it lies INSIDE a thick place, it is not one of the thing's lines. */
export function lineThick(part: HalfMask, max = lineMax(), whole?: HalfMask): number | null {
  if (part.count < 12) return null; const sk = thin(part), deep = depth(part), ds: number[] = []; for (let i = 0; i < sk.length; i += 1) if (sk[i]) ds.push(deep[i]);
  if (ds.length < 8) return null; ds.sort((x, y) => x - y); const mid = ds[ds.length >> 1], t = Math.max(1, 2 * mid - 1), thick = Math.max(1, Math.round(t));
  if (!(t <= max && ds.length >= 5 * thick && part.count <= 1.6 * ds.length * t)) return null;
  if (whole) { const dw = depth(whole), v: number[] = [];
    for (let i = 0; i < sk.length; i += 1) { if (!sk[i]) continue; const X = part.x0 + (i % part.w) - whole.x0, Y = part.y0 + ((i / part.w) | 0) - whole.y0; v.push(X >= 0 && Y >= 0 && X < whole.w && Y < whole.h ? dw[Y * whole.w + X] : 0); }
    v.sort((x, y) => x - y); if (v[v.length >> 1] > 1.3 * mid + 1) return null; }
  return thick;
}

export type JointOpts = { /** how thick his part's lines are (lineThick) */ thick: number;
  /** (WHOLE LINES: on his own picture his part is whole lines of the thing, joint to joint) the most his part's lines may measure in
   *  all on this picture, in half pixels. A line that is his for half its length or more is then his from end to end. */ len?: number;
  /** (a picture placed from the pictures before and after it, lineFollow) only the thing's lines are his there, never a thick place */ linesOnly?: boolean;
  /** his part on the picture before this one (the one nearer his own picture), already tidied; how long its lines were there; and how
   *  long his part's lines are on his own picture, in this picture's size. WHOLE LINES (3b) lets his part get no longer than that. */ prev?: { part: HalfMask; len: number; ref: number };
  /** (his own picture, atJoints.tipOut, in this picture's size) he left a short end of the thing out beyond his part - THE TIP HE LEFT OUT (3d) */ tip?: number;
  /** (the lines were read on the thing's own ink - thingTrack) the rest of the thing's ink beside his part rides with it: part.rest (7) */ rest?: boolean;
  /** (lineParts) where his part lay on the nearest picture tidied before this one (three back at most), whole or not: for the END stretches of WHOLE LINES (3b) when no whole picture is near */ was?: HalfMask };

/** his part on one picture, tidied along the thing's lines: `raw` is what the follower gave (Meta's own follow of his part, or the
 *  spots), `whole` Meta's thing there. Only the thing's LINES (no thicker than his part's lines) are read; a thick place keeps what
 *  `raw` holds of it as a real piece (5b).
 *  -> his part inside `whole` (same box as `whole`), and how many bits changed against raw. */
export function atJoints(whole: HalfMask, raw: HalfMask, o: JointOpts, net: Net = netOf(whole, o.thick)): { part: HalfMask; flipped: number; lineBits: number; /** how long his part's lines are in all (half pixels) */ his: number; /** every line is his from end to end or not at all */ wholeLines: boolean; /** lines made his from end to end (o.len) */ filled: number; /** a line cut off from his part by what passes in front, made his again (o.prev) */ bridged: number; /** a short end of the thing that runs on beyond his part, not his (3d): how long, 0 = none */ tipOut: number; /** how thick the thing is along its middle lines inside his part (the middle value, see depth); 0 = too little to say */ mid: number } {
  const w = whole.w, h = whole.h, T = o.thick, slip = Math.max(3, Math.round(1.5 * T)), gap = Math.max(4, Math.round(2.5 * T)), stub = Math.max(8, 4 * T), run = Math.max(4, 2 * T), deepMax = Math.ceil(0.8 * T) + 1;
  const inRaw = (i: number): boolean => { const X = whole.x0 + (i % w) - raw.x0, Y = whole.y0 + ((i / w) | 0) - raw.y0; return X >= 0 && Y >= 0 && X < raw.w && Y < raw.h && raw.m[Y * raw.w + X] === 1; };
  // (a middle-line pixel is his when the follower has it or a pixel right beside it - the follower's edge wobbles by a pixel)
  const his = (i: number): number => { if (inRaw(i)) return 1; const x = i % w, y = (i / w) | 0; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && whole.m[Y * w + X] && inRaw(Y * w + X)) return 1; } return 0; };
  // lab: 0 not his, 1 his, 2 a thick place (5b)
  const lab = new Uint8Array(w * h).fill(255), isLine = (i: number) => net.deep[i] <= deepMax;
  const L = net.lines.map((l) => l.px.map((i) => (isLine(i) ? his(i) : 2)));
  // 1. ALONG A LINE: a short run between two runs of the other kind is a slip of the follower (a speck of his on another line, a gap in his own)
  const runsOf = (v: number[]): [number, number, number][] => { const r: [number, number, number][] = []; for (let s = 0; s < v.length;) { let e = s; while (e + 1 < v.length && v[e + 1] === v[s]) e += 1; r.push([s, e, v[s]]); s = e + 1; } return r; };
  for (const v of L) for (let round = 0; round < 4; round += 1) { const r = runsOf(v); let did = false;
    for (let k = 1; k + 1 < r.length; k += 1) { const [s, e, val] = r[k], n = e - s + 1, a = r[k - 1], b = r[k + 1], na = a[1] - a[0] + 1, nb = b[1] - b[0] + 1; if (val === 2 || a[2] === 2 || b[2] === 2 || a[2] !== b[2]) continue;
      if (!(n < slip && (na >= n || nb >= n)) && !(n < 2 * slip && na >= 2 * n && nb >= 2 * n)) continue; for (let q = s; q <= e; q += 1) v[q] = a[2]; did = true; }
    if (!did) break; }
  // 2. AT A JOINT every line that leaves it is his from the joint on, or not his from the joint on
  type End = { k: number; start: boolean };
  const first = (e: End): { val: number; n: number; len: number; then: number } => { const v = L[e.k], len = v.length, at = (q: number) => v[e.start ? q : len - 1 - q]; if (!len) return { val: 2, n: 0, len: 0, then: 2 }; let n = 1; while (n < len && at(n) === at(0)) n += 1; return { val: at(0), n, len, then: n < len ? at(n) : -1 }; };
  const set = (e: End, n: number, val: number) => { const v = L[e.k], len = v.length; for (let q = 0; q < n; q += 1) v[e.start ? q : len - 1 - q] = val; };
  /** which way a line leaves a joint (unit vector from the joint to a point a little way along the line) */
  const way = (j: Joint, e: End): [number, number] => { const px = net.lines[e.k].px, len = px.length, i = px[e.start ? Math.min(len - 1, 3 * T) : Math.max(0, len - 1 - 3 * T)]; let cx = 0, cy = 0; for (const p of j.px) { cx += p % w; cy += (p / w) | 0; } cx /= j.px.length; cy /= j.px.length; const dx = (i % w) - cx, dy = ((i / w) | 0) - cy, d = Math.hypot(dx, dy) || 1; return [dx / d, dy / d]; };
  const endsAt = (j: Joint, id: number): End[] => { const o: End[] = []; for (const k of new Set(j.lines)) { const l = net.lines[k]; if (!l.px.length) continue; if (l.a === id) o.push({ k, start: true }); if (l.b === id) o.push({ k, start: false }); } return o; };
  net.joints.forEach((j, id) => { if (j.end) return; const es = endsAt(j, id);
    // (a bit of his line left out right at the joint: his from the joint on)
    for (const e of es) { const f = first(e); if (f.val !== 0 || f.then !== 1 || f.n >= gap) continue; const v = L[e.k], at = (q: number) => v[e.start ? q : f.len - 1 - q]; let m = f.n; while (m < f.len && at(m) === 1) m += 1; if (m - f.n >= Math.max(slip, f.n) || m === f.len) set(e, f.n, 1); }
    // (a short bit of ANOTHER line his at the joint - the other thigh's top, where the two thighs part: not his. Short = under 4 line
    // widths, or under a fifth of his longest line at this joint. Only a real stretch that runs straight on from that longest line
    // through the joint stays - his own line running on, where it lies over another one)
    const fs = es.map(first); let lead = -1; es.forEach((_, q) => { if (fs[q].val === 1 && (lead < 0 || fs[q].n > fs[lead].n)) lead = q; }); if (lead < 0) return;
    const dl = way(j, es[lead]), short = Math.max(stub, 0.2 * fs[lead].n);
    es.forEach((e, q) => { const f = fs[q]; if (q === lead || f.val !== 1 || f.then !== 0 || f.n >= short) return; const d = way(j, e);
      if (!(f.n >= run && dl[0] * d[0] + dl[1] * d[1] <= -0.8)) set(e, f.n, 0); }); });
  // 3. AT A FREE END his part runs to the very tip, or not at all
  net.joints.forEach((j, id) => { if (!j.end) return; for (const e of endsAt(j, id)) { const f = first(e); if (f.val !== 2 && f.n < slip && (f.then === 0 || f.then === 1)) set(e, f.n, f.then); } });
  // 3b. WHOLE LINES. On his own picture his part is whole lines (o.len). The follower can leave a stretch of his line out on a picture
  // (his green leg: the top of the thigh stayed red on some pictures). A line runs joint to joint: it is one limb. So a line that is his
  // for half its length or more is his from end to end - while his part's lines stay no longer in all than he painted them (o.len): a
  // body that runs on from his leg in one line, with no joint between, is never taken.
  /** how long each middle-line pixel is (a step sideways or up is 1, a slanted step is the square root of 2) */
  const wt = net.lines.map((l) => l.px.map((i, q) => { const j = l.px[q + 1]; return j !== undefined && i % w !== j % w && ((i / w) | 0) !== ((j / w) | 0) ? Math.SQRT2 : 1; }));
  const split = (k: number): [number, number] => { let one = 0, zero = 0; L[k].forEach((x, q) => { if (x === 1) one += wt[k][q]; else if (x === 0) zero += wt[k][q]; }); return [one, zero]; };
  let hisLen = 0, filled = 0; L.forEach((_, k) => { hisLen += split(k)[0]; });
  // (Dec 9, his red leg, pictures 176-177: the two feet touched on the ground - his leg, his foot, the other foot and the other shin ran on
  // as ONE line with no joint between, his for more than half, and the other shin turned red. The top of his thigh was behind the hammer
  // there, so his lines were short and the other shin still fitted under o.len.) His part gets no longer than it was on the picture before
  // (o.prev: the nearest picture where it was whole), 30% over at most: a foot the follower let go of is his again (8-15% of his leg; at
  // 15% over it stayed black on pictures 45 and 98), another limb never (the other shin: 45% and more). MF_WHOLE_CAP = another margin.
  if (o.len) { const over = Number(process.env.MF_WHOLE_CAP) > 1 ? Number(process.env.MF_WHOLE_CAP) : 1.3, cap = o.prev ? Math.min(o.len, over * Math.min(o.prev.len, o.prev.ref)) : o.len;
    const c = L.map((_, k) => { const [one, zero] = split(k); return { k, one, zero }; }).filter((x) => x.zero > 0 && x.one >= x.zero).sort((a, b) => a.zero / a.one - b.zero / b.one);
    // (Dec 9 night, read on the thing's own ink, picture 177 again: the top of his thigh was behind the hammer's handle, so his lines were
    // short, the cap had room - and his foot, the ground between the feet, the other foot and the other SHIN, one line with no joint, turned
    // red. A cap on the whole length cannot know that a piece of his line is hidden. Length alone cannot tell it from his own THIGH either,
    // which the follower left out on 53-57 - as long a stretch, and his.) A limb lies about where it lay a picture before. A long stretch
    // at the END of a line (over a fifth of his part's length; not a gap between two stretches of his) is made his only when half of it
    // or more lies where his part lay on the picture before (o.prev - the nearest whole one - or, with none near, o.was: the nearest one
    // tidied before this, whole or not; within two line widths): his thigh does, another limb that runs on round a corner does not - it
    // stays as the follower left it. A short end (a foot the follower let go of), a gap between two stretches of his, and a picture with
    // none before it within three: as before. This only ever leaves a fill out. MF_WHOLE_END=off = as before.
    // (Dec 9, 02:30, measured on three saved edits: "where it lay a picture before" is not enough on its own. His green leg, pictures 95-97:
    // the foot stood still and the hip moved - the top of his thigh lay 23 half pixels from where it had been, was refused, and the next two
    // pictures, read against that one, lost it too: three pictures with the thigh in the old colour. And the other shin of picture 177 lay
    // just 14 from where his leg had been - two half pixels past the limit.) What tells them apart is on the picture itself: his thigh GOES
    // ON from where the follower's line stops; the other leg, reached round the feet, RUNS BACK ALONGSIDE his own line. So a long end
    // stretch that does not lie where his part lay is refused only when it runs back alongside his line - over a third of it (BACK) lies
    // nearer to his line, as the follower holds it here, than half its own way along the stretch (measured: his thigh 0%, the other shin
    // 62%, the whole other leg 93%). With no picture before it: the same, a stretch that runs back is not his. A limb folded right up
    // against itself and not where it lay a picture before stays as the follower left it: a missed piece, never another limb.
    // MF_WHOLE_BACK=off = by where it lay alone.
    const refE = o.prev ? Math.min(o.prev.len, o.prev.ref) : o.len / 1.25, lay = o.prev?.part ?? o.was, endE = process.env.MF_WHOLE_END === "off" ? Infinity : 0.2 * refE, RE = 2 * T + 2, BACK = 0.35; let was: Uint16Array | null = null, hisD: Uint16Array | null = null;
    /** how far each pixel is from where his part lay on the nearest whole picture */
    const wasAt = (): Uint16Array => { if (was) return was; const dd = new Uint16Array(w * h).fill(60000), pv = lay!;
      for (let y = 0; y < pv.h; y += 1) for (let x = 0; x < pv.w; x += 1) if (pv.m[y * pv.w + x]) { const X = pv.x0 + x - whole.x0, Y = pv.y0 + y - whole.y0; if (X >= 0 && Y >= 0 && X < w && Y < h) dd[Y * w + X] = 0; }
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; let v = dd[i]; if (x > 0) v = Math.min(v, dd[i - 1] + 1); if (y > 0) { v = Math.min(v, dd[i - w] + 1); if (x > 0) v = Math.min(v, dd[i - w - 1] + 1); if (x < w - 1) v = Math.min(v, dd[i - w + 1] + 1); } dd[i] = v; }
      for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const i = y * w + x; let v = dd[i]; if (x < w - 1) v = Math.min(v, dd[i + 1] + 1); if (y < h - 1) { v = Math.min(v, dd[i + w] + 1); if (x < w - 1) v = Math.min(v, dd[i + w + 1] + 1); if (x > 0) v = Math.min(v, dd[i + w - 1] + 1); } dd[i] = v; }
      return (was = dd); };
    /** how far each pixel is from his own line as the follower holds it on THIS picture (in thirds of a half pixel: a step sideways or up 3, a slanted step 4) */
    const hisAt = (): Uint16Array => { if (hisD) return hisD; const dd = new Uint16Array(w * h).fill(60000); L.forEach((vv, kk) => vv.forEach((x, qq) => { if (x === 1) dd[net.lines[kk].px[qq]] = 0; }));
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; let d = dd[i]; if (x > 0) d = Math.min(d, dd[i - 1] + 3); if (y > 0) { d = Math.min(d, dd[i - w] + 3); if (x > 0) d = Math.min(d, dd[i - w - 1] + 4); if (x < w - 1) d = Math.min(d, dd[i - w + 1] + 4); } dd[i] = d; }
      for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const i = y * w + x; let d = dd[i]; if (x < w - 1) d = Math.min(d, dd[i + 1] + 3); if (y < h - 1) { d = Math.min(d, dd[i + w] + 3); if (x < w - 1) d = Math.min(d, dd[i + w + 1] + 4); if (x > 0) d = Math.min(d, dd[i + w - 1] + 4); } dd[i] = d; }
      return (hisD = dd); };
    const gaps = (k: number): { qs: number[]; len: number } => { const v = L[k], n = v.length, px = net.lines[k].px, qs: number[] = []; let len = 0;
      for (let q = 0; q < n; ) { if (v[q] !== 0) { q += 1; continue; } let e = q, run = 0; while (e < n && v[e] === 0) { run += wt[k][e]; e += 1; }
        let ok = (q > 0 && v[q - 1] === 1 && e < n && v[e] === 1) || run <= endE;
        if (!ok) { const up = q > 0 && v[q - 1] === 1, down = e < n && v[e] === 1, oneSided = up !== down && process.env.MF_WHOLE_BACK !== "off"; let near = 0, back = 0;
          if (lay) { const dd = wasAt(); for (let t = q; t < e; t += 1) if (dd[px[t]] <= RE) near += wt[k][t]; }
          // (runs back alongside his own line: a pixel of the stretch lies nearer to his line than half its way along the stretch from where his line stops)
          if (oneSided && near < 0.5 * run) { const hd = hisAt(); let far = 0; for (let c = 0; c < e - q; c += 1) { const t = up ? q + c : e - 1 - c; far += wt[k][t]; if (hd[px[t]] < 1.5 * far) back += wt[k][t]; } }
          ok = lay ? near >= 0.5 * run || (oneSided && back < BACK * run) : !(oneSided && back >= BACK * run);
        }
        if (ok) { for (let t = q; t < e; t += 1) qs.push(t); len += run; } q = e; }
      return { qs, len }; };
    for (const x of c) { const g = gaps(x.k); if (!g.len || hisLen + g.len > cap) continue; const v = L[x.k]; for (const q of g.qs) v[q] = 1; hisLen += g.len; filled += 1; } }
  // 3c. CUT IN TWO BY WHAT PASSES IN FRONT (o.prev). His red leg, a hammer swung across the knee: Meta's follow keeps the shin, and the
  // thigh above the hammer - cut off from it, still joined to the hip - stays with the rest of the figure, black, for as long as the
  // hammer is there. When his part's lines are much shorter than a picture before (under 85%) but the follower still holds a real piece
  // of it (a fifth or more), ONE line that is not his at all here is his from end to end if:
  //  - it lies where the MISSING piece of his part lay a picture before (70% of its length or more, within two line widths) - not where
  //    the piece he still holds lies: another limb passing his is never that;
  //  - no other such line comes near that (30 points clear: two thighs lying on one another are left alone);
  //  - one end of it is cut (a free end, or it runs into a thick place) and it is a real stretch (two slips long, 15% of his part);
  //  - the gap between it and what the follower holds is no wider than what is then still missing (what passes in front hides it);
  //  - and with it his part is no longer than it was (a tenth over).
  // OFF (Dec 9 night, measured on the 8 saved line edits; MF_CUT_TWO=on = with it): right on 1 picture (his red leg behind the hammer's handle,
  // 121), WRONG on 24 - one blue leg painted black (62d6, 75-99): as the two legs came apart the OTHER leg lay where his had been a picture
  // before, was taken, and from then on was "his part a picture before" on every picture. Nothing in the picture tells two limbs of one ink
  // apart - only Meta's follow does. A piece Meta's follow does not hold stays as it is: a missed piece, never an edit on another limb.
  let bridged = 0;
  { const ref = o.prev ? Math.min(o.prev.len, o.prev.ref) : 0;
    if (o.prev && process.env.MF_CUT_TWO === "on" && hisLen < 0.85 * ref && hisLen >= Math.max(2 * slip, 0.2 * ref)) { const R = 2 * T + 2, pv = o.prev.part;
      const spread = (d: Uint16Array): Uint16Array => {
        for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; let v = d[i]; if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + 1); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 1); } d[i] = v; }
        for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const i = y * w + x; let v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 1); if (x > 0) v = Math.min(v, d[i + w - 1] + 1); } d[i] = v; } return d; };
      // (how far each pixel is from what the follower holds of his part here, and from the missing piece as it lay a picture before)
      const dc = new Uint16Array(w * h).fill(60000); L.forEach((v, k) => v.forEach((x, q) => { if (x === 1) dc[net.lines[k].px[q]] = 0; })); spread(dc);
      const dp = new Uint16Array(w * h).fill(60000); let lost = 0;
      for (let y = 0; y < pv.h; y += 1) for (let x = 0; x < pv.w; x += 1) if (pv.m[y * pv.w + x]) { const X = pv.x0 + x - whole.x0, Y = pv.y0 + y - whole.y0; if (X >= 0 && Y >= 0 && X < w && Y < h && dc[Y * w + X] > R) { dp[Y * w + X] = 0; lost += 1; } }
      if (lost >= slip * T) { spread(dp);
        const cutEnd = (k: number): boolean => { const l = net.lines[k], v = L[k]; return net.joints[l.a]?.end === true || net.joints[l.b]?.end === true || v[0] === 2 || v[v.length - 1] === 2; };
        const cs: { k: number; zero: number; ov: number; gap: number }[] = [];
        L.forEach((v, k) => { const [one, zero] = split(k); if (one >= slip || zero < slip) return; let near = 0, gap = 60000; v.forEach((x, q) => { if (x !== 0) return; const i = net.lines[k].px[q]; if (dp[i] <= R) near += wt[k][q]; if (dc[i] < gap) gap = dc[i]; }); cs.push({ k, zero, ov: near / zero, gap }); });
        cs.sort((a, b) => b.ov - a.ov); const best = cs[0];
        if (best && best.ov >= 0.7 && best.ov - (cs[1]?.ov ?? 0) >= 0.3 && cutEnd(best.k) && best.zero >= Math.max(2 * slip, 0.15 * ref) && hisLen + best.zero <= 1.1 * ref && best.gap <= 1.25 * Math.max(0, ref - hisLen - best.zero) + R) {
          const v = L[best.k]; for (let q = 0; q < v.length; q += 1) if (v[q] === 0) v[q] = 1; hisLen += best.zero; bridged = 1; } } } }
  // 3d. THE TIP HE LEFT OUT (o.tip). (Dec 9 night, his red leg painted down to the ankle, not the foot: read on the thing's own ink, leg and
  // foot are ONE line on most pictures - his for most of its length - and WHOLE LINES made the foot his: a red foot he never painted.)
  // Lengths cannot tell a leg from a leg with its foot (a foot is 6 to 15% of it, and a limb is drawn that much longer or shorter from
  // picture to picture). His own picture can: there his part STOPPED at a joint and a short end of the thing ran on beyond it (tipOut: a
  // joint where just one line of his ends and every other line is a short dead end - none leads to the rest of the thing - one of them two
  // slips long or more). Then on every picture, where his line turns a sharp corner (over 50 degrees) within a quarter of his part's
  // length before its free end, his part stops at that corner - when what it cuts off is a tip like that one (no longer than three times
  // what ran on beyond his part on his own picture: Meta holds more or less of a foot from picture to picture), or what is left is still
  // about as long as he painted it (four fifths) - a shin bent up short at the knee is never cut off. MF_TIP=off = as before.
  let tipOut = 0;
  net.joints.forEach((j, id) => { if (j.end) return; const es = endsAt(j, id); if (es.filter((e) => first(e).val === 1).length !== 1) return; let tip = 0;
    for (const e of es) { const v = L[e.k]; if (v.includes(1)) continue; const l = net.lines[e.k], far = net.joints[e.start ? l.b : l.a]; let n = 0; for (const x of wt[e.k]) n += x;
      if (v.includes(2) || !far?.end || n > 0.35 * hisLen) return; if (n > tip) tip = n; }
    if (tip >= 2 * slip && tip > tipOut) tipOut = tip; });
  if (o.tip && o.len && process.env.MF_TIP !== "off") { const refLen = o.prev ? Math.min(o.prev.len, o.prev.ref) : o.len / 1.25, s = Math.max(4, T);
    net.joints.forEach((j, id) => { if (!j.end) return; for (const e of endsAt(j, id)) { const v = L[e.k], px = net.lines[e.k].px, n = v.length, at = (q: number) => (e.start ? q : n - 1 - q); if (n < 3 * s || v[at(0)] !== 1) continue;
      let arc = 0, best = -1, bestSt = 0.64, bestArc = 0;
      for (let q = 1; q + s < n && v[at(q)] === 1; q += 1) { arc += wt[e.k][e.start ? q - 1 : n - 1 - q]; if (arc > 0.25 * Math.max(hisLen, refLen)) break; if (q < s) continue;
        const c = px[at(q)], a = px[at(q - s)], b = px[at(q + s)], ax = (a % w) - (c % w), ay = ((a / w) | 0) - ((c / w) | 0), bx = (b % w) - (c % w), by = ((b / w) | 0) - ((c / w) | 0), st = -(ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) || 1);
        if (st < bestSt) { bestSt = st; best = q; bestArc = arc; } }
      if (best > 0 && (bestArc <= 3 * o.tip! || hisLen - bestArc >= 0.8 * refLen)) { set(e, best, 0); hisLen -= bestArc; } } }); }
  let wholeLines = true; L.forEach((_, k) => { const [one, zero] = split(k), less = Math.min(one, zero); if (less >= slip && less > 0.12 * (one + zero)) wholeLines = false; });
  net.lines.forEach((l, k) => l.px.forEach((i, q) => { lab[i] = L[k][q]; }));
  // 4. a joint itself: his when most of the lines that leave it are his (a tie: as the follower gave it); a free end: as its line.
  // A joint or an end in a thick place (the middle of a head, a fist): as the follower gave it, like all of that thick place.
  net.joints.forEach((j, id) => { let mine = 0, not = 0, thick = false; for (const i of j.px) if (!isLine(i)) thick = true;
    for (const e of endsAt(j, id)) { const val = first(e).val; if (val === 1) mine += 1; else if (val === 0) not += 1; else thick = true; }
    let val: number; if (thick) val = 2; else if (mine !== not) val = mine > not ? 1 : 0; else { let ones = 0; for (const i of j.px) ones += his(i); val = 2 * ones >= j.px.length ? 1 : 0; }
    for (const i of j.px) lab[i] = val; });
  // 5. back to the thing's pixels: each takes what its nearest middle-line pixel is (a thick place: what the follower gave)
  const out = new Uint8Array(w * h), src = new Uint8Array(w * h).fill(255), root = new Int32Array(w * h).fill(-1), q: number[] = []; for (let i = 0; i < w * h; i += 1) if (net.sk[i] && lab[i] !== 255) { src[i] = lab[i]; root[i] = i; q.push(i); }
  for (let k = 0; k < q.length; k += 1) { const i = q[k], x = i % w, y = (i / w) | 0;
    for (let d = 0; d < 8; d += 1) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!whole.m[j] || src[j] !== 255) continue; src[j] = src[i]; root[j] = root[i]; q.push(j); } }
  // 5b. THICK PLACES (Dec 9; his red leg where it runs in behind the hammer's head: a red wedge bitten out of the head's edge in 4 x 4
  // steps on every picture, a red square in the middle of the head on one). A thick place is where the thing is wider than lines - a disc
  // wider than a line fits: a head, a fist, a handle, two limbs lying side by side. All of it, to its own edge, straight across the mouth
  // where a line runs into it. The lines say nothing there:
  //  - a line's answer never runs on into it (the wedge: the head's pixels nearest the leg's middle line took the leg's colour);
  //  - what the follower holds of it is his only as a real stretch (a slip of his line long and as wide as his line: his leg lying along
  //    the other leg, or across a handle) or as a real share of that thick place (a quarter: his own fist, his shoe). A few pixels at its
  //    edge, a speck inside it, are not his part.
  //  - (Dec 9 night, his grey robot's leg, 18 px thick, where the two legs run together below the body: the follower holds its top there
  //    as a strip 5 wide and 9 to 17 long - under "a slip long and as wide as his line" for so thick a line on some pictures, over it on
  //    others: the top 40 px of his leg flashed on and off, 52 of 186 pictures.) What the follower's coarse edge can get wrong does not
  //    grow with his line: it is one or two of Meta's steps (2.5 half pixels each) - the 4 rows it ran in under the hammer's head, the
  //    sliver 1 to 3 wide it ran up the side of the hip. So a piece that GOES ON FROM HIS LINE into the thick place for more than three
  //    of Meta's steps (REACH), and is wider than one and a half of them all the way (WIDE), is his line going on: his.
  const thickAt = new Uint8Array(w * h), thickHis = new Uint8Array(w * h);
  // (the discs: round every middle-line pixel that lies deeper in the thing than a line's middle, as far as the thing reaches there)
  for (let i = 0; i < w * h; i += 1) { if (!net.sk[i] || net.deep[i] <= deepMax) continue; const r = net.deep[i], R = Math.ceil(r), cx = i % w, cy = (i / w) | 0;
    for (let y = Math.max(0, cy - R); y <= Math.min(h - 1, cy + R); y += 1) for (let x = Math.max(0, cx - R); x <= Math.min(w - 1, cx + R); x += 1) if ((x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r && whole.m[y * w + x]) thickAt[y * w + x] = 1; }
  for (let i = 0; i < w * h; i += 1) if (whole.m[i] && src[i] !== 0 && src[i] !== 1) thickAt[i] = 1;
  // (Dec 9 night, his red leg, picture 194: a red line ONE PIXEL WIDE along the hammer head's own edge, 12 pixels on from where the leg runs
  // in. The discs do not quite reach the edge of a thing with corners, and the edge pixels they leave took the answer of the nearest middle
  // line - the leg's.) THE THICK PLACE'S OWN EDGE: a pixel of his that touches the thick place, lies further from the middle line it took
  // its answer from than that line is wide there (its depth + 1.5), and is thinner than two pixels (no 2 x 2 block of his line holds it) is
  // not his line - it is the thick place's edge. (His line's own last stretch before the thick place is as wide as his line: it stays his -
  // without that the top 12 pixels of his leg stayed black under the hip, picture 168.) MF_THICK_EDGE=off = as before.
  // (Dec 9 night, picture 147: a red WEDGE, 10 by 7, on the hammer head's lower edge beside where the leg runs in - as wide as a line, so
  // "thinner than two pixels" let it through.) His line's own last stretch lies STRAIGHT ON from its middle line; the thick place's edge
  // lies off to the side of it. So a pixel like that which lies further to the SIDE of the line it took its answer from than that line
  // is wide (measured across the way the line runs there) is the thick place's edge too, however wide the piece.
  if (process.env.MF_THICK_EDGE !== "off") { const qq: number[] = []; for (let i = 0; i < w * h; i += 1) if (thickAt[i]) qq.push(i);
    const ux = new Float32Array(w * h), uy = new Float32Array(w * h); if (process.env.MF_THICK_SIDE !== "off") for (const l of net.lines) { const n = l.px.length; for (let q2 = 0; q2 < n; q2 += 1) { const a = l.px[Math.max(0, q2 - 3)], b = l.px[Math.min(n - 1, q2 + 3)], dx = (b % w) - (a % w), dy = ((b / w) | 0) - ((a / w) | 0), d = Math.hypot(dx, dy); if (d > 0) { ux[l.px[q2]] = dx / d; uy[l.px[q2]] = dy / d; } } }
    const mine = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && whole.m[y * w + x] === 1 && !thickAt[y * w + x] && src[y * w + x] === 1;
    const wide = (x: number, y: number) => { for (let b = -1; b <= 0; b += 1) for (let a = -1; a <= 0; a += 1) if (mine(x + a, y + b) && mine(x + a + 1, y + b) && mine(x + a, y + b + 1) && mine(x + a + 1, y + b + 1)) return true; return false; };
    for (let c = 0; c < qq.length; c += 1) { const i = qq[c], x = i % w, y = (i / w) | 0;
      for (let d = 0; d < 8; d += 1) { const X = x + DX[d], Y = y + DY[d]; if (!mine(X, Y)) continue; const j = Y * w + X, r = root[j]; if (r < 0) continue;
        const ex = X - (r % w), ey = Y - ((r / w) | 0), lim = net.deep[r] + 1.5; if (ex * ex + ey * ey > lim * lim && (!wide(X, Y) || Math.abs(ex * uy[r] - ey * ux[r]) > lim)) { thickAt[j] = 1; qq.push(j); } } } }
  // (how far a piece of the follower's goes on into the thick place from where his own line runs into it, in steps from pixel to pixel)
  const REACH = 8, WIDE = 4, inBlob = new Uint8Array(w * h), far = new Uint16Array(w * h);
  const goesOn = (blob: readonly number[]): boolean => { if (blob.length < WIDE * REACH || process.env.MF_THICK_ON === "off") return false; const qq: number[] = [];
    for (const i of blob) { inBlob[i] = 1; far[i] = 0; }
    for (const i of blob) { const x = i % w, y = (i / w) | 0; for (let d = 0; d < 8; d += 1) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (whole.m[j] && !thickAt[j] && src[j] === 1) { far[i] = 1; qq.push(i); break; } } }
    let reach = 0; for (let c = 0; c < qq.length; c += 1) { const i = qq[c], x = i % w, y = (i / w) | 0; if (far[i] > reach) reach = far[i];
      for (let d = 0; d < 8; d += 1) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!inBlob[j] || far[j]) continue; far[j] = far[i] + 1; qq.push(j); } }
    for (const i of blob) inBlob[i] = 0; return reach >= REACH && blob.length >= WIDE * reach; };
  if (!o.linesOnly) { const seen = new Uint8Array(w * h), mark = new Uint8Array(w * h), real = slip * T;
    const grow = (i0: number, done: Uint8Array, ok: (j: number) => boolean): number[] => { const comp = [i0]; done[i0] = 1;
      for (let c = 0; c < comp.length; c += 1) { const i = comp[c], x = i % w, y = (i / w) | 0; for (let d = 0; d < 8; d += 1) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (done[j] || !ok(j)) continue; done[j] = 1; comp.push(j); } } return comp; };
    for (let i0 = 0; i0 < w * h; i0 += 1) { if (!thickAt[i0] || seen[i0]) continue; const comp = grow(i0, seen, (j) => thickAt[j] === 1);
      // (the follower's pieces of this thick place)
      for (const s0 of comp) { if (mark[s0] || !inRaw(s0)) continue; const blob = grow(s0, mark, (j) => thickAt[j] === 1 && inRaw(j));
        if (blob.length >= real || blob.length >= 0.25 * comp.length || goesOn(blob)) for (const i of blob) thickHis[i] = 1; } } }
  let count = 0, flipped = 0, lineBits = 0;
  for (let i = 0; i < w * h; i += 1) { if (!whole.m[i]) continue; const v = thickAt[i] ? thickHis[i] : src[i]; if (!thickAt[i]) lineBits += 1; if (v) { out[i] = 1; count += 1; } }
  // 5c. a loose speck (smaller than half a slip of his line, and under a tenth of his biggest piece) is not his part
  { const seen = new Uint8Array(w * h), comps: number[][] = []; let big = 0;
    for (let i0 = 0; i0 < w * h; i0 += 1) { if (!out[i0] || seen[i0]) continue; const comp = [i0]; seen[i0] = 1; for (let c = 0; c < comp.length; c += 1) { const i = comp[c], x = i % w, y = (i / w) | 0; for (let d = 0; d < 8; d += 1) { const X = x + DX[d], Y = y + DY[d]; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!out[j] || seen[j]) continue; seen[j] = 1; comp.push(j); } } comps.push(comp); big = Math.max(big, comp.length); }
    const speck = Math.max(8, 0.5 * slip * T); for (const comp of comps) if (comp.length < speck && comp.length < 0.1 * big) { for (const i of comp) out[i] = 0; count -= comp.length; } }
  for (let i = 0; i < w * h; i += 1) if (whole.m[i] && (out[i] === 1) !== inRaw(i)) flipped += 1;
  // 6. WHERE HIS PART IS SURE (part.sure). (Dec 9 night, his red leg, picture 35: his shape carried from his own picture - shapeClip.ts, stiff -
  // sat on the bent leg just well enough to be laid on, and cut the foot off; his grey robot's leg lost its foot end the same way.) The
  // carried shape is there for the place where his part runs on into the rest of the thing in the same ink - the hip: nothing in the
  // picture says where it ends there. Away from the rest of the thing (more than two line widths) his part is exactly the thing's own
  // pixels with something else round them - paper, the ground: there is nothing to cut, and the carried shape has no say there.
  const part: HalfMask = { x0: whole.x0, y0: whole.y0, w, h, m: out, count };
  if (count && process.env.MF_CLIP_KEEP !== "0") { const D = 2 * T + 2, dn = new Uint16Array(w * h).fill(60000); let rest = 0;
    for (let i = 0; i < w * h; i += 1) if (whole.m[i] && !out[i]) { dn[i] = 0; rest += 1; }
    if (rest) { for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; let v = dn[i]; if (x > 0) v = Math.min(v, dn[i - 1] + 1); if (y > 0) { v = Math.min(v, dn[i - w] + 1); if (x > 0) v = Math.min(v, dn[i - w - 1] + 1); if (x < w - 1) v = Math.min(v, dn[i - w + 1] + 1); } dn[i] = v; }
      for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const i = y * w + x; let v = dn[i]; if (x < w - 1) v = Math.min(v, dn[i + 1] + 1); if (y < h - 1) { v = Math.min(v, dn[i + w] + 1); if (x < w - 1) v = Math.min(v, dn[i + w + 1] + 1); if (x > 0) v = Math.min(v, dn[i + w - 1] + 1); } dn[i] = v; } }
    let kx0 = w, ky0 = h, kx1 = -1, ky1 = -1; for (let i = 0; i < w * h; i += 1) if (out[i] && dn[i] > D) { const x = i % w, y = (i / w) | 0; if (x < kx0) kx0 = x; if (x > kx1) kx1 = x; if (y < ky0) ky0 = y; if (y > ky1) ky1 = y; }
    if (kx1 >= 0) { const kw = kx1 - kx0 + 1, kh = ky1 - ky0 + 1, km = new Uint8Array(kw * kh); for (let y = 0; y < kh; y += 1) for (let x = 0; x < kw; x += 1) { const i = (ky0 + y) * w + kx0 + x; if (out[i] && dn[i] > D) km[y * kw + x] = 1; }
      part.sure = { dx: kx0, dy: ky0, w: kw, h: kh, m: km, of: [w, h, count] }; } }
  // 7. THE REST OF THE THING BESIDE HIS PART (part.rest, o.rest). (Dec 9 night, his red leg at the hip: the cut between his line and the
  // body it runs on into was the outline's 4 x 4 squares - steps, and a hook of his colour on the other leg. The colour cannot say where
  // his line ends there: it is one ink.) The lines know which of the thing's ink is his and which is not. The thing's other ink round his
  // part (its box and 8 more) rides with it, and putThing cuts halfway between the two, softly, at full size. MF_JOINT_CUT=off = the squares.
  if (o.rest && count && process.env.MF_JOINT_CUT !== "off") { const B = 8; let bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    for (let i = 0; i < w * h; i += 1) if (out[i]) { const x = i % w, y = (i / w) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    bx0 = Math.max(0, bx0 - B); by0 = Math.max(0, by0 - B); bx1 = Math.min(w - 1, bx1 + B); by1 = Math.min(h - 1, by1 + B);
    let rx0 = w, ry0 = h, rx1 = -1, ry1 = -1; for (let y = by0; y <= by1; y += 1) for (let x = bx0; x <= bx1; x += 1) { const i = y * w + x; if (whole.m[i] && !out[i]) { if (x < rx0) rx0 = x; if (x > rx1) rx1 = x; if (y < ry0) ry0 = y; if (y > ry1) ry1 = y; } }
    if (rx1 >= 0) { const rw = rx1 - rx0 + 1, rh = ry1 - ry0 + 1, rm = new Uint8Array(rw * rh); for (let y = 0; y < rh; y += 1) for (let x = 0; x < rw; x += 1) { const i = (ry0 + y) * w + rx0 + x; if (whole.m[i] && !out[i]) rm[y * rw + x] = 1; }
      part.rest = { dx: rx0, dy: ry0, w: rw, h: rh, m: rm, of: [w, h, count] }; } }
  // 8. HOW THICK HIS PART IS HERE (lineParts, THIN STAYS THIN): the thing's thickness along its middle lines inside his part, the middle value
  const dsm: number[] = []; if (count) for (let i = 0; i < w * h; i += 1) if (out[i] && net.sk[i]) dsm.push(net.deep[i]); dsm.sort((x, y) => x - y); const mid = dsm.length >= 4 ? dsm[dsm.length >> 1] : 0;
  return { part, flipped, lineBits, his: hisLen, wholeLines, filled, bridged, tipOut, mid };
}
const DX = [0, 1, 0, -1, 1, 1, -1, -1], DY = [-1, 0, 1, 0, -1, 1, 1, -1];

/** his part on every picture, tidied at the joints (atJoints): `wholes` = Meta's thing per picture, `parts` = his part as the follower
 *  gave it, `thing` = Meta's thing on HIS picture (`own`). A picture where nothing of his part is left after tidying (the follower held
 *  only slips there) is left out: "not sure", never a wrong edit.
 *  WHOLE LINES: when his part on his own picture is whole lines of the thing (a leg from the hip to the foot - not half a shin), a line
 *  that is his for half its length or more on another picture is his from end to end there (see atJoints 3b); his part's lines get no
 *  longer in all than on his picture (a quarter over, for a limb drawn longer; more when the thing itself is bigger there). */
export function lineParts(wholes: ReadonlyMap<number, HalfMask>, parts: ReadonlyMap<number, HalfMask>, own: number, thing: HalfMask, thick: number, /** pictures placed from the ones before and after (lineFollow): only the thing's lines there */ between?: ReadonlySet<number>, /** the lines are read on the thing's own ink (thingTrack): the rest of that ink beside his part rides with it (atJoints 7) */ rest = false): { parts: Map<number, HalfMask>; changed: number; dropped: number; /** his part is whole lines, this long on his picture (half pixels); null: it is not */ whole: number | null; /** pictures where a line was made his from end to end */ filled: number; /** pictures where a line cut off by what passes in front was made his again */ bridged: number } {
  // (full: the pictures where his part is whole - as long as a picture before, or made whole again - and how long its lines are there)
  const done = new Map<number, HalfMask>(), full = new Map<number, number>(); let changed = 0, dropped = 0, filled = 0, bridged = 0;
  const p0 = parts.get(own), r0 = p0 && p0.count >= 4 ? atJoints(thing, p0, { thick, ...(rest ? { rest } : {}) }) : null, whole = r0 && r0.wholeLines && r0.his >= 4 * thick && process.env.MF_WHOLE_LINES !== "off" ? r0.his : null;
  const bridge = r0 !== null && r0.his >= 4 * thick && process.env.MF_BRIDGE !== "off";
  // THIN STAYS THIN (Dec 9 night, his all-black man with a hammer, the real app: Meta's follow of the arm he painted left the arm for the
  // hammer's handle - the same ink, held in the hand - and the handle had his colour on a hundred pictures, the arm none). His part on his
  // own picture is thin lines, and a thin line does not come back thick out of nowhere. Where what is left of his part is, along its
  // middle, over twice as thick as on his own picture, it is his only where his part lay on a picture just before (half of it within
  // three line-widths: two limbs lying side by side read as one thick band - his leg beside the other leg, pictures 181 and 185 - and
  // they lie where the leg was). Thick with no picture of his part near it, or somewhere else: not his part - the picture is left out,
  // "not sure", never a wrong edit. MF_THIN_STAYS=off = as before.
  const thin0 = r0 && r0.mid > 0 && process.env.MF_THIN_STAYS !== "off" ? r0.mid : 0;
  // (the picture before where his part was whole - for the cap of WHOLE LINES (3b), and for CUT IN TWO when that is on: the pictures are
  // tidied from his own picture outwards, each one read against the nearest whole one on his side, three pictures back at most)
  for (const k of [...parts.keys()].sort((a, b) => Math.abs(a - own) - Math.abs(b - own) || a - b)) { const raw = parts.get(k)!, w = k === own ? thing : wholes.get(k); if (!w || raw.count < 4) { done.set(k, raw); continue; }
    const size = Math.max(1, Math.sqrt(w.count / Math.max(1, thing.count))); let prev: { part: HalfMask; len: number; ref: number } | undefined;
    if (bridge && k !== own) for (let s = 1; s <= 3 && !prev; s += 1) { const j = k > own ? k - s : k + s, pm = done.get(j), pl = full.get(j); if (pm && pl !== undefined) prev = { part: pm, len: pl, ref: r0!.his * size }; if (j === own) break; }
    let was: HalfMask | undefined; if (k !== own && !prev) for (let s = 1; s <= 3 && !was; s += 1) { const j = k > own ? k - s : k + s, pm = done.get(j); if (pm && pm.count >= 4) was = pm; if (j === own) break; }
    const r = k === own ? r0! : atJoints(w, raw, { thick, ...(was ? { was } : {}), ...(whole ? { len: 1.25 * whole * size } : {}), ...(whole && r0!.tipOut ? { tip: r0!.tipOut * size } : {}), ...(prev ? { prev } : {}), ...(between?.has(k) ? { linesOnly: true } : {}), ...(rest ? { rest } : {}) });
    if (r.part.count < 4) { if (k === own) done.set(k, raw); else dropped += 1; continue; }
    if (k !== own && thin0 && r.mid > 2 * thin0 + 0.5) { const lay = prev?.part ?? was, near = lay ? nearCount(r.part, lay, 3 * thick) : 0;
      if (!lay || near < 0.5 * r.part.count) { dropped += 1; continue; } }
    if (r.flipped) changed += 1; if (r.filled) filled += 1; if (r.bridged) bridged += 1; done.set(k, r.part);
    // (whole here: made whole again - then it is as long as it was, what is in front hides the rest; or no shorter than a picture before;
    // or, with no whole picture near, about as long as he painted it)
    const ref = prev ? Math.min(prev.len, prev.ref) : r0 ? r0.his * size : 0;
    if (between?.has(k)) continue;   // (a picture placed from its neighbours is no measure for the next one)
    if (r.bridged) full.set(k, Math.max(r.his, ref)); else if (k === own || r.his >= 0.85 * ref) full.set(k, r.his); }
  const out = new Map<number, HalfMask>(); for (const k of parts.keys()) { const m = done.get(k); if (m) out.set(k, m); }   // (handed back in the order they came)
  return { parts: out, changed, dropped, whole, filled, bridged };
}

const meet = (a: HalfMask, b: HalfMask): number => { let c = 0; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) { if (!a.m[y * a.w + x]) continue; const X = a.x0 + x - b.x0, Y = a.y0 + y - b.y0; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h && b.m[Y * b.w + X]) c += 1; } return c; };
const join = (a: HalfMask, b: HalfMask): HalfMask => { const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), w = Math.max(a.x0 + a.w, b.x0 + b.w) - x0, h = Math.max(a.y0 + a.h, b.y0 + b.h) - y0, m = new Uint8Array(w * h); let count = 0;
  for (const s of [a, b]) for (let y = 0; y < s.h; y += 1) for (let x = 0; x < s.w; x += 1) if (s.m[y * s.w + x]) { const q = (s.y0 + y - y0) * w + s.x0 + x - x0; if (!m[q]) { m[q] = 1; count += 1; } }
  return { x0, y0, w, h, m, count }; };
/** how many bits of `a` lie within `r` half pixels (any of the 8 ways) of a bit of `b` */
export function nearCount(a: HalfMask, b: HalfMask, r: number): number {
  const x0 = Math.min(a.x0, b.x0 - r), y0 = Math.min(a.y0, b.y0 - r), w = Math.max(a.x0 + a.w, b.x0 + b.w + r) - x0, h = Math.max(a.y0 + a.h, b.y0 + b.h + r) - y0, d = new Uint16Array(w * h).fill(60000);
  for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) if (b.m[y * b.w + x]) d[(b.y0 + y - y0) * w + b.x0 + x - x0] = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; let v = d[i]; if (x > 0) v = Math.min(v, d[i - 1] + 1); if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + 1); if (x < w - 1) v = Math.min(v, d[i - w + 1] + 1); } d[i] = v; }
  for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const i = y * w + x; let v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + 1); if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + 1); if (x > 0) v = Math.min(v, d[i + w - 1] + 1); } d[i] = v; }
  let c = 0; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if (a.m[y * a.w + x] && d[(a.y0 + y - y0) * w + a.x0 + x - x0] <= r) c += 1; return c;
}

/** (Dec 8 night) HIS PART OF A LINE THING ON EVERY PICTURE, from Meta's own follow of it (`mine`: the card follows his part beside the
 *  thing as a pair). On a picture Meta's follow is his part when
 *   - it lies inside Meta's thing there (0.8 of it or more) and has not grown into the rest of the thing, or
 *   - THE THING LOST HIS PART THERE: Meta's thing is smaller than on the pictures round it by about what the follow holds outside it
 *     (his walking man, 117-124: the whole figure's mask dropped the leg behind the bike, the follow kept it) AND the follow lies
 *     where it was a picture before (it has not jumped onto another object - his hammer handle: from 53 on the follow sat on the
 *     bike's seat). Then his part is the follow, and the thing there is the thing plus it.
 *  Elsewhere: what the spots gave (`cut`) only where they were sure (`sure`), else the picture is left out ("not sure").
 *  -> null when Meta's follow holds on under 60% of the pictures: then it is not this clip's follower and all goes the way it did. */
export function lineFollow(found: ReadonlyMap<number, HalfMask>, mine: ReadonlyMap<number, HalfMask>, own: number, thing: HalfMask, part0: HalfMask, cut: ReadonlyMap<number, HalfMask>, sure: ReadonlySet<number> | null): { parts: Map<number, HalfMask>; wholes: Map<number, HalfMask>; kept: number; outside: number; left: number; /** pictures where his part is what lies where it lay on the picture before AND the one after */ between: Set<number> } | null {
  const ks = [...found.keys()].filter((k) => k !== own).sort((a, b) => a - b), f0 = Math.min(1, part0.count / Math.max(1, thing.count)), size = new Map(ks.map((k) => [k, found.get(k)!.count]));
  /** how big Meta's thing is on the pictures round k (the middle one of up to 25) */
  const usual = (k: number): number => { const v: number[] = []; for (let j = k - 12; j <= k + 12; j += 1) { const c = j === own ? thing.count : size.get(j); if (c) v.push(c); } v.sort((a, b) => a - b); return v[v.length >> 1] ?? 0; };
  // (Dec 9, his red leg where the man steps behind the bike, 120-125: Meta's follow of the leg lay 59-79% inside Meta's figure - the rest on
  // the leg where the figure's mask had let go of it, or a little way along a bar of the bike. Those pictures were left out, "not sure", and
  // the leg stood black on them.) `half`: a follow that lies half or more inside the thing. What of it lies INSIDE the thing is his part
  // there, when it lies where his part lay on a picture next to it (as for a follow outside the thing, below). Never what lies outside.
  const ok = new Map<number, HalfMask>([[own, part0]]), maybe = new Map<number, HalfMask>(), half = new Map<number, HalfMask>(); let strict = 0;
  for (const k of ks) { const w = found.get(k)!, p = mine.get(k); if (!p || p.count < 4) continue; const b = meet(p, w); if (b / w.count > f0 + 0.5 * (1 - f0)) continue;
    if (b >= 4 && b >= 0.8 * p.count) { ok.set(k, p); strict += 1; continue; }
    const out = p.count - b, e = usual(k); if (w.count + out <= 1.15 * e && w.count <= e - 0.5 * out && p.count <= 1.5 * part0.count * Math.max(1, e / Math.max(1, thing.count))) maybe.set(k, p);
    if (b >= 4 && b >= 0.5 * p.count) half.set(k, common(p, w)); }
  // (a follow outside the thing is believed only next to a picture where it is believed already, lying where it lay there)
  const outside = new Set<number>(), all = [own, ...ks].sort((a, b) => a - b);
  for (let round = 0; round < 2; round += 1) for (const k of round ? all.slice().reverse() : all) { const p = maybe.get(k), hf = half.get(k); if ((!p && !hf) || ok.has(k)) continue;
    for (let s = 1; s <= 3; s += 1) { const j = round ? k + s : k - s, m = ok.get(j); if (!m) continue;
      if (p && nearCount(p, m, 10 + 6 * s) >= 0.5 * p.count) { ok.set(k, p); outside.add(k); strict += 1; }
      else if (hf && process.env.MF_HALF !== "off" && nearCount(hf, m, 10 + 6 * s) >= 0.5 * hf.count) ok.set(k, hf);
      break; } }
  if (strict < 0.6 * ks.length) return null;
  const parts = new Map<number, HalfMask>([[own, part0]]), wholes = new Map<number, HalfMask>([[own, thing]]), between = new Set<number>(); let left = 0;
  for (const k of ks) { const w = found.get(k)!, p = ok.get(k);
    if (p) { parts.set(k, p); wholes.set(k, outside.has(k) ? join(w, p) : w); continue; }
    const c = cut.get(k); if (c && sure?.has(k)) { parts.set(k, c); wholes.set(k, w); } }
  // (same night: picture 143 of 208 had no follow at all - one black leg in a red clip.) BETWEEN: a picture still open, with his part
  // placed on a picture just before it AND one just after it (two pictures away at most): his part there is what of the thing lies where
  // his part passed on its way from the one to the other (sweptBetween: a still limb - its own bits, nothing beside them; a limb that moved
  // more than 12 half pixels between the two is not placed at all). Only the thing's lines, never a thick place (lineParts); and only when
  // that is about as much as his part on those two pictures (half of it to a fifth over) - else the picture stays "not sure".
  if (process.env.MF_BETWEEN !== "off") for (const k of ks) { if (parts.has(k)) continue; const w = found.get(k)!; let a: HalfMask | undefined, c: HalfMask | undefined;
    for (let s = 1; s <= 2 && !a; s += 1) a = ok.get(k - s); for (let s = 1; s <= 2 && !c; s += 1) c = ok.get(k + s);
    if (!a || !c) continue; const raw = sweptBetween(w, a, c), lo = Math.min(a.count, c.count), hi = Math.max(a.count, c.count);
    if (raw && raw.count >= 4 && raw.count >= 0.5 * lo && raw.count <= 1.2 * hi) { parts.set(k, raw); wholes.set(k, w); between.add(k); } }
  for (const k of ks) if (!parts.has(k)) left += 1;
  return { parts, wholes, kept: ok.size - 1, outside: outside.size, left, between };
}
/** what of `a` lies in `b` (in a's box) */
const common = (a: HalfMask, b: HalfMask): HalfMask => { const m = new Uint8Array(a.w * a.h); let count = 0; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) { if (!a.m[y * a.w + x]) continue; const X = a.x0 + x - b.x0, Y = a.y0 + y - b.y0; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h && b.m[Y * b.w + X]) { m[y * a.w + x] = 1; count += 1; } } return { x0: a.x0, y0: a.y0, w: a.w, h: a.h, m, count }; };
/** for every cell of a GW x GH sheet (its corner at x0, y0): the step (dx, dy) to the nearest bit of `b`, as the crow flies (two sweeps
 *  over the 8 neighbours). 9999: no bit of `b` on the sheet. */
function nearest(b: HalfMask, x0: number, y0: number, GW: number, GH: number): { dx: Int16Array; dy: Int16Array } {
  const dx = new Int16Array(GW * GH).fill(9999), dy = new Int16Array(GW * GH).fill(9999);
  for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) if (b.m[y * b.w + x]) { const X = b.x0 + x - x0, Y = b.y0 + y - y0; if (X >= 0 && Y >= 0 && X < GW && Y < GH) { dx[Y * GW + X] = 0; dy[Y * GW + X] = 0; } }
  const take = (i: number, j: number, ox: number, oy: number) => { if (dx[j] === 9999) return; const nx = dx[j] + ox, ny = dy[j] + oy; if (nx * nx + ny * ny < dx[i] * dx[i] + dy[i] * dy[i]) { dx[i] = nx; dy[i] = ny; } };
  for (let y = 0; y < GH; y += 1) for (let x = 0; x < GW; x += 1) { const i = y * GW + x; if (x > 0) take(i, i - 1, -1, 0); if (y > 0) { take(i, i - GW, 0, -1); if (x > 0) take(i, i - GW - 1, -1, -1); if (x < GW - 1) take(i, i - GW + 1, 1, -1); } }
  for (let y = GH - 1; y >= 0; y -= 1) for (let x = GW - 1; x >= 0; x -= 1) { const i = y * GW + x; if (x < GW - 1) take(i, i + 1, 1, 0); if (y < GH - 1) { take(i, i + GW, 0, 1); if (x < GW - 1) take(i, i + GW + 1, 1, 1); if (x > 0) take(i, i + GW - 1, -1, 1); } }
  return { dx, dy };
}
/** how far his part may have moved between the picture before and the one after for the picture between them to be placed (half pixels) */
const SWEPT_MAX = 12;
/** the bits of `w` that lie where his part passed on its way from the picture before (`a`) to the one after (`c`). A bit is one of them
 *  when (how far it is from `a`) + (how far from `c`) is no more than how far his part moved RIGHT THERE - how far the bit of `a` nearest
 *  to it is from `c`, or the other way round, whichever is less - and a pixel and a half for an edge that wobbles. Where his part stood
 *  still (a hip, a whole still leg) that is his part's own bits and nothing beside them; where it swung, the strip it swung through.
 *  null: nine tenths of his part moved more than SWEPT_MAX between the two - then nobody can say where it was. */
export function sweptBetween(w: HalfMask, a: HalfMask, c: HalfMask): HalfMask | null {
  const R = SWEPT_MAX + 4, x0 = w.x0 - R, y0 = w.y0 - R, GW = w.w + 2 * R, GH = w.h + 2 * R, A = nearest(a, x0, y0, GW, GH), C = nearest(c, x0, y0, GW, GH);
  const far = (f: { dx: Int16Array; dy: Int16Array }, i: number): number => (f.dx[i] === 9999 ? 9999 : Math.hypot(f.dx[i], f.dy[i]));
  const ds: number[] = []; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if (a.m[y * a.w + x]) { const X = a.x0 + x - x0, Y = a.y0 + y - y0; ds.push(X >= 0 && Y >= 0 && X < GW && Y < GH ? far(C, Y * GW + X) : 9999); }
  if (!ds.length) return null; ds.sort((p, q) => p - q); if (ds[Math.min(ds.length - 1, Math.floor(0.9 * ds.length))] > SWEPT_MAX) return null;
  const m = new Uint8Array(w.w * w.h); let count = 0;
  for (let y = 0; y < w.h; y += 1) for (let x = 0; x < w.w; x += 1) { const i = y * w.w + x; if (!w.m[i]) continue; const j = (y + R) * GW + x + R, da = far(A, j), dc = far(C, j); if (da + dc > 2 * SWEPT_MAX + 1.5) continue;
    const here = Math.min(far(C, j + A.dy[j] * GW + A.dx[j]), far(A, j + C.dy[j] * GW + C.dx[j])); if (da + dc <= here + 1.5) { m[i] = 1; count += 1; } }
  return { x0: w.x0, y0: w.y0, w: w.w, h: w.h, m, count };
}
