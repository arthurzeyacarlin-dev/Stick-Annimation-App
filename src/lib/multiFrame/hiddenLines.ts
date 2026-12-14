// (Dec 12 14:10, Arthur: "whenever something goes in front or behind it, it always gets blurry ... Erasing is supposed to not affect anything
// in front or behind that erased thing. It only gets removed.") THE HIDDEN LINES.
// A black head is taken off a drawing on paper. Where a black arm ran behind it nobody can see the arm, so it has to be drawn on. Before,
// every picture was guessed on its own, in one of three ways (the LaMa painter: grey smears; a straight join; nothing: the arm cut off) -
// the pictures next to each other disagreed: the blur and the flash. Now there is one way, the same on every picture of the clip:
//   1. THE SHOULDER (the joint where the body's line meets the head) is found once for the whole clip: of all the lines that touch the thing,
//      the one that is there on nearly every picture and moves least from one picture to the next (jointsOf).
//   2. Every line that was cut by the thing is drawn on to that joint, in its own thickness and its own shade (drawHidden).
// Only for a black thing on paper. Nothing outside the emptied place is ever changed.
import type { HalfMask } from "./pieceTrack.ts";

type Pix = Uint8Array | Uint8ClampedArray;
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DY8 = [0, 0, 1, -1, 1, -1, 1, -1];
/** how much is drawn at a pixel, 0 = paper .. 1 = black (a clear colour counts as drawn too) */
const drawn = (d: Pix, i: number): number => { const a = d[i + 3] / 255; return a * (1 - Math.min(d[i], d[i + 1], d[i + 2]) / 255); };
const DRAWN = 0.1;

export type Mouth = { /** where the line meets the emptied place */ x: number; y: number; /** its way, pointing in */ dx: number; dy: number; /** thickness */ t: number; /** its colour as seen on paper */ c: number[]; /** strength 0..1 */ a: number;
  /** long and thin, and it ENDS here (it does not just pass by) */ line: boolean; /** pixels along the edge of the place */ wide: number; /** no colour in it */ grey: boolean; /** the pixels along the edge of the place */ run: number[]; far?: number; all?: number; pr?: number; /** the end of an arm that lies against the thing (lyingOn) */ lies?: boolean };

/** the lines that touch a place. hole(x, y) = the place; the box is searched `out` pixels round it */
export function mouthsOf(d: Pix, W: number, H: number, hole: (x: number, y: number) => boolean, bx0: number, by0: number, bx1: number, by1: number, /** how far out from the place the edge is read */ off = 3): { mouths: Mouth[]; paper: number } {
  const M = 40, x0 = Math.max(0, bx0 - M), y0 = Math.max(0, by0 - M), x1 = Math.min(W - 1, bx1 + M), y1 = Math.min(H - 1, by1 + M), w = x1 - x0 + 1, h = y1 - y0 + 1;
  if (w < 3 || h < 3) return { mouths: [], paper: 1 };
  const dist = new Int16Array(w * h).fill(-1); let q: number[] = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (hole(x0 + x, y0 + y)) { dist[y * w + x] = 0; q.push(y * w + x); }
  // (steps of 8 and 4 ways in turn: close to a round distance)
  for (let s = 1; s <= M && q.length; s += 1) { const next: number[] = [], ways = s % 2 ? 4 : 8; for (const k of q) { const x = k % w, y = (k - x) / w; for (let j = 0; j < ways; j += 1) { const a = x + DX8[j], b = y + DY8[j]; if (a < 0 || b < 0 || a >= w || b >= h) continue; const r = b * w + a; if (dist[r] >= 0) continue; dist[r] = s; next.push(r); } } q = next; }
  const D = (k: number) => { const x = k % w; return drawn(d, 4 * ((y0 + (k - x) / w) * W + x0 + x)); };
  const seen = new Uint8Array(w * h), out: Mouth[] = []; let edge = 0, clear = 0;
  for (let k0 = 0; k0 < w * h; k0 += 1) { if (dist[k0] !== off) continue; edge += 1; if (D(k0) < DRAWN) { clear += 1; continue; } if (seen[k0]) continue;
    const run = [k0]; seen[k0] = 1; for (let n = 0; n < run.length; n += 1) { const x = run[n] % w, y = (run[n] - x) / w; for (let j = 0; j < 8; j += 1) { const a = x + DX8[j], b = y + DY8[j]; if (a < 0 || b < 0 || a >= w || b >= h) continue; const r = b * w + a; if (seen[r] || dist[r] !== off || D(r) < DRAWN) continue; seen[r] = 1; run.push(r); } }
    let sx = 0, sy = 0, sw = 0; for (const k of run) { const v = D(k), x = k % w; sx += v * x; sy += v * ((k - x) / w); sw += v; } const cx = sx / sw, cy = sy / sw;
    // the line itself: what is drawn and joined to the mouth, up to 26 pixels back (its way) and up to 50 (is it long and thin?)
    const step = new Map<number, number>(); const piece: number[] = []; for (const k of run) { step.set(k, 0); piece.push(k); }
    for (let n = 0; n < piece.length; n += 1) { const k = piece[n], s = step.get(k)!; if (s >= 50) continue; const x = k % w, y = (k - x) / w; for (let j = 0; j < 4; j += 1) { const a = x + DX8[j], b = y + DY8[j]; if (a < 0 || b < 0 || a >= w || b >= h) continue; const r = b * w + a; if (step.has(r) || dist[r] < off || D(r) < DRAWN) continue; step.set(r, s + 1); piece.push(r); } }
    const far = step.get(piece[piece.length - 1])!, all = piece.length; let cut = piece.length; while (cut > 0 && step.get(piece[cut - 1])! > 26) cut -= 1; piece.length = cut;
    let mx = 0, my = 0, mw = 0; for (const k of piece) { const v = D(k), x = k % w; mx += v * x; my += v * ((k - x) / w); mw += v; } mx /= mw; my /= mw;
    let sxx = 0, syy = 0, sxy = 0; for (const k of piece) { const v = D(k), u = (k % w) - mx, t = Math.floor(k / w) - my; sxx += v * u * u; syy += v * t * t; sxy += v * u * t; } sxx /= mw; syy /= mw; sxy /= mw;
    const tr = sxx + syy, det = sxx * syy - sxy * sxy, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)), l2 = Math.max(0.01, tr - l1);
    let dx = sxy, dy = l1 - sxx; if (Math.abs(dx) + Math.abs(dy) < 1e-6) { if (sxx >= syy) { dx = 1; dy = 0; } else { dx = 0; dy = 1; } } const L = Math.hypot(dx, dy); dx /= L; dy /= L;
    let pr = (cx - mx) * dx + (cy - my) * dy; if (pr < 0) { dx = -dx; dy = -dy; pr = -pr; }
    const len = Math.sqrt(12 * l1), solid = [...piece].sort((a, b) => D(b) - D(a)).slice(0, Math.max(1, piece.length >> 1)), c = [0, 0, 0]; let a = 0;
    for (const k of solid) { const x = k % w, i = 4 * ((y0 + (k - x) / w) * W + x0 + x), al = d[i + 3] / 255; for (let n = 0; n < 3; n += 1) c[n] += al * d[i + n] + (1 - al) * 255; a += D(k); }
    for (let n = 0; n < 3; n += 1) c[n] = Math.round(c[n] / solid.length); a /= solid.length;
    const t = Math.max(1, mw / Math.max(0.05, a) / Math.max(1, len));
    out.push({ x: x0 + cx, y: y0 + cy, dx, dy, t, c, a, wide: run.length, grey: Math.max(...c) - Math.min(...c) < 40, run: run.flatMap((k) => [x0 + (k % w), y0 + Math.floor(k / w)]), far, all, pr, line: (a < 0.75 && far >= 40 && pr >= 7 && run.length <= 5.5 * t) || piece.length >= 24 && pr >= 0.2 * len && (l1 / l2 >= 5 || (far >= 24 && run.length <= 5 * t && far >= 1.2 * (all / far))) }); }
  return { mouths: out, paper: edge ? clear / edge : 1 };
}

/** what one picture tells about the joint: the lines at the thing, seen from its middle */
export type JointLook = { cx: number; cy: number; r: number; paper: number; mouths: Mouth[] };
export function jointLook(pic: { width: number; height: number; data: Pix }, /** the cut-out's top left in the picture */ ox: number, oy: number, m: HalfMask): JointLook | null {
  if (!m.count) return null; const on = (x: number, y: number) => { const u = ((x + ox) >> 1) - m.x0, v = ((y + oy) >> 1) - m.y0; return u >= 0 && v >= 0 && u < m.w && v < m.h && m.m[v * m.w + u] === 1; };
  let sx = 0, sy = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { sx += u; sy += v; }
  const cx = 2 * (m.x0 + sx / m.count) + 1, cy = 2 * (m.y0 + sy / m.count) + 1, r = Math.sqrt((4 * m.count) / Math.PI);
  const got = mouthsOf(pic.data, pic.width, pic.height, on, 2 * m.x0 - ox, 2 * m.y0 - oy, 2 * (m.x0 + m.w) - ox, 2 * (m.y0 + m.h) - oy, 7);
  return { cx, cy, r, paper: got.paper, mouths: got.mouths.map((q) => ({ ...q, x: q.x + ox, y: q.y + oy })) };
}
export type Joints = { /** pictures where scenery stands behind the thing: taken off the usual way (the painter knows it) */ scene?: boolean[]; /** (discsOf) a round thing: its disc on every picture */ discs: number[] | null; /** how thick his lines are in this clip (the middle of all that end at the thing), 0 = too few seen */ t: number; /** the thing lies on paper in this clip: the hidden lines are drawn, the painter is not used */ onPaper: boolean; at: (({ x: number; y: number }) | null)[] };
/** THE SHOULDER over the whole clip: the cheapest way through the pictures - one line's end a picture, or none */
export function jointsOf(looks: readonly (JointLook | null)[]): Joints {
  const n = looks.length, papers = looks.filter((l): l is JointLook => Boolean(l)).map((l) => l.paper).sort((a, b) => a - b), onPaper = papers.length > 0 && papers[Math.floor(0.25 * papers.length)] >= 0.5;
  const at: ({ x: number; y: number } | null)[] = new Array(n).fill(null); if (!onPaper) return { discs: null, t: 0, onPaper, at };
  // (a state: the angle of a line's end seen from the middle; -1 = none on this picture, the last angle is kept)
  type S = { ang: number; m: Mouth | null; cost: number; from: number };
  const turn = (a: number, b: number) => { const v = Math.abs(a - b) % (2 * Math.PI); return v > Math.PI ? 2 * Math.PI - v : v; }, cols: S[][] = [];
  let prev: S[] = [];
  for (let i = 0; i < n; i += 1) { const l = looks[i], now: S[] = [];
    if (l) for (const m of l.mouths) { if (!m.grey || m.wide > 1.4 * l.r) continue; const ang = Math.atan2(m.y - l.cy, m.x - l.cx), own = 0.35 * (1 - m.a); let cost = prev.length ? Infinity : own, from = -1;
      for (let p = 0; p < prev.length; p += 1) { const c = prev[p].cost + own + 2.2 * turn(prev[p].ang, ang); if (c < cost) { cost = c; from = p; } }
      now.push({ ang, m, cost, from }); }
    for (let p = 0; p < prev.length; p += 1) now.push({ ang: prev[p].ang, m: null, cost: prev[p].cost + (l ? 0.8 : 0.02), from: p });
    cols.push(now); prev = now; }
  if (!prev.length) return { discs: null, t: 0, onPaper, at };
  let best = 0; for (let p = 1; p < prev.length; p += 1) if (prev[p].cost < prev[best].cost) best = p;
  for (let i = n - 1, p = best; i >= 0 && p >= 0 && cols[i].length; i -= 1) { const s = cols[i][p]; if (s.m) at[i] = { x: s.m.x, y: s.m.y }; p = s.from; }
  const ts: number[] = []; looks.forEach((l, i) => { if (l) for (const m of l.mouths) if (m.line && m.grey && m.a >= 0.8 && m.wide <= 1.6 * m.t && m.t <= 0.45 * l.r && !(at[i] && Math.hypot(m.x - at[i]!.x, m.y - at[i]!.y) < 2)) ts.push(m.t); }); ts.sort((a, b) => a - b);
  return { discs: null, t: ts.length >= 5 ? ts[ts.length >> 1] : 0, onPaper, at };
}

/** THE HIDDEN LINES DRAWN: every line cut by the emptied place goes on to the joint. -> the soft edge pixels, to be laid over the rest */
export function drawHidden(d: Pix, W: number, H: number, set: readonly number[], gone: Uint8Array, joint: { x: number; y: number } | null, /** line ends already joined straight through (bridgeLines) */ used: readonly { x: number; y: number }[] = [], job0?: unknown, /** (rimOf) a round thing: what was drawn just outside it, on the picture before anything was taken */ rim: Rim | null = null): { p: number; a: number; c: number[] }[] {
  let x0 = W, y0 = H, x1 = -1, y1 = -1, n = 0; const hole = new Uint8Array(W * H), was = new Uint8Array(W * H);
  for (const i of set) { const p = i >> 2; was[p] = 1; if (!gone[p] || d[i + 3] !== 0) continue; hole[p] = 1; n += 1; const X = p % W, Y = (p - X) / W; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  if (n < 20 || !joint) return [];
  const isHole = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && hole[y * W + x] === 1, size = Math.sqrt(n / Math.PI);
  const { mouths } = mouthsOf(d, W, H, isHole, x0, y0, x1, y1, 2);
  // the joint on this very picture: the line's end nearest to where the clip says it is
  let J: Mouth | null = null, jd = Math.max(16, 0.4 * size); for (const m of mouths) { const e = Math.hypot(m.x - joint.x, m.y - joint.y); if (m.grey && e < jd) { jd = e; J = m; } }
  if (process.env.MF_DBG_HIDDEN) console.log(`[hidden] p${(job0 as { pic?: number } | undefined)?.pic ?? "?"} joint ${joint.x.toFixed(0)},${joint.y.toFixed(0)} found ${J ? `${J.x.toFixed(0)},${J.y.toFixed(0)}` : "none"} size ${size.toFixed(0)} | ${mouths.map((m) => `${m.x.toFixed(0)},${m.y.toFixed(0)} t${m.t.toFixed(1)} a${m.a.toFixed(2)} w${m.wide} ${m.line ? "" : `far${m.far} all${m.all} pr${m.pr?.toFixed(0)} `}${m.line ? "line" : "-"}${m.grey ? "" : " colour"}`).join(" | ")}`);
  if (!J) return [];
  const plain = mouths.filter((m) => m !== J && m.line && m.grey && m.t <= 0.45 * size), ts = plain.filter((m) => m.wide >= 5).map((m) => m.t).sort((a, b) => a - b), thick = Math.min(J.t, 0.25 * size, (job0 as { t?: number } | undefined)?.t || (ts.length ? ts[ts.length >> 1] : Infinity));
  if (process.env.MF_DBG_RIM && rim) { const v: string[] = []; for (let k = 0; k < rim.n; k += 5) v.push(`${Math.round((360 * k) / rim.n)}:${rim.out[k].toFixed(1)}`); console.log(`[rim] p${(job0 as { pic?: number } | undefined)?.pic} r${rim.r.toFixed(1)} ${v.join(" ")}`); }
  // (a line that comes in steeply has a clean end of its own and is drawn on from there; one that comes in at a slant is read from the rim)
  const hits = (l: { pts: number[] }, m: Mouth) => { for (let k = 0; k < l.pts.length; k += 2) for (let q = 0; q < m.run.length; q += 4) if (Math.hypot(l.pts[k] - m.run[q], l.pts[k + 1] - m.run[q + 1]) < thick) return true; return false; };
  // (a floor line that was already joined straight through behind the thing - bridgeLines - is done)
  const laid = (x: number, y: number) => { for (let b = -3; b <= 3; b += 1) for (let a = -3; a <= 3; a += 1) { const X = Math.round(x) + a, Y = Math.round(y) + b; if (X >= 0 && Y >= 0 && X < W && Y < H && was[Y * W + X] && !hole[Y * W + X] && drawn(d, 4 * (Y * W + X)) > 0.5) return true; } return false; };
  const done = (l: { pts: number[]; ends: { x: number; y: number; dx: number; dy: number }[] }) => { let n1 = 0; for (let k = 0; k < l.pts.length; k += 2) if (laid(l.pts[k], l.pts[k + 1])) n1 += 1; if (l.pts.length && n1 >= l.pts.length / 4) return true; return l.ends.some((e) => { let n2 = 0; for (let q = 2; q <= 14; q += 2) if (laid(e.x + e.dx * q, e.y + e.dy * q)) n2 += 1; return n2 >= 4; }); };
  const lying = (rim ? lyingOn(rim, thick, J) : []).filter((l) => !done(l) && !plain.some((m) => m.wide <= 2.2 * thick && hits(l, m))), ends: Mouth[] = plain.filter((m) => !lying.some((l) => hits(l, m)));
  for (const l of lying) for (const e of l.ends) { ends.push({ x: e.x, y: e.y, dx: e.dx, dy: e.dy, t: l.t, c: l.c, a: 1, line: true, wide: 0, grey: true, run: [], lies: true }); }
  if (process.env.MF_DBG_HIDDEN && lying.length) console.log(`[hidden]   lying ${lying.map((l) => `${l.pts.length < 2 ? "in sight" : `${l.pts[0].toFixed(0)},${l.pts[1].toFixed(0)} to ${l.pts[l.pts.length - 2].toFixed(0)},${l.pts[l.pts.length - 1].toFixed(0)}`} open ${l.ends.length}`).join(" | ")}`);
  // A LINE THAT RUNS ALONG THE PLACE and is cut there at a slant: it touches the place over a long way, and its cut end is one end of that
  // way - where going on means going into the emptied place
  if (!rim) for (const m of mouths) { if (m === J || m.line || !m.grey || m.wide < 10 || m.a < 0.15) continue;
    // (the two ends of the way along the edge)
    const far = (x: number, y: number) => { let b = 0, bd = -1; for (let k = 0; k < m.run.length; k += 2) { const e = Math.hypot(m.run[k] - x, m.run[k + 1] - y); if (e > bd) { bd = e; b = k; } } return [m.run[b], m.run[b + 1]]; }, e1 = far(m.run[0], m.run[1]), e2 = far(e1[0], e1[1]);
    for (const [ex, ey] of [e1, e2]) { const R = 22; let mx = 0, my = 0, mw = 0; const px: number[] = [];
      for (let y = Math.max(0, ey - R); y <= Math.min(H - 1, ey + R); y += 1) for (let x = Math.max(0, ex - R); x <= Math.min(W - 1, ex + R); x += 1) { if ((x - ex) ** 2 + (y - ey) ** 2 > R * R || isHole(x, y)) continue; const v = drawn(d, 4 * (y * W + x)); if (v < Math.max(DRAWN, 0.5 * m.a)) continue; px.push(x, y, v); mx += v * x; my += v * y; mw += v; }
      if (px.length < 60) continue; mx /= mw; my /= mw; let sxx = 0, syy = 0, sxy = 0; for (let k = 0; k < px.length; k += 3) { const u = px[k] - mx, v = px[k + 1] - my; sxx += px[k + 2] * u * u; syy += px[k + 2] * v * v; sxy += px[k + 2] * u * v; }
      const tr = sxx + syy, l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - (sxx * syy - sxy * sxy))); if (l1 < 0.7 * tr) continue; let dx = sxy, dy = l1 - sxx; if (Math.abs(dx) + Math.abs(dy) < 1e-6) { dx = sxx >= syy ? 1 : 0; dy = 1 - dx; } const L = Math.hypot(dx, dy); dx /= L; dy /= L;
      if ((ex - mx) * dx + (ey - my) * dy < 0) { dx = -dx; dy = -dy; } if ((ex - mx) * dx + (ey - my) * dy < 4) continue;
      let into = 0; for (let t = 4; t <= 14; t += 2) if (isHole(Math.round(ex + dx * t), Math.round(ey + dy * t))) into += 1; if (into < 4) continue;
      const back = Math.min(14, 1.5 * thick), t0 = Math.min(thick, m.t); ends.push({ ...m, x: ex - dx * back, y: ey - dy * back, dx, dy, t: t0, line: true, run: [] }); } }
  const edge = new Map<number, { a: number; c: number[] }>(), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const dot = (x: number, y: number, half: number, c: number[]) => { const r = half + 1; for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy += 1) for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx += 1) { if (!isHole(xx, yy)) continue; const al = Math.min(1, Math.max(0, half + 0.5 - Math.hypot(xx - x, yy - y))); if (al <= 0) continue; const p = yy * W + xx, e = edge.get(p); if (!e || e.a < al) edge.set(p, { a: al, c }); } };
  // AN ARM THAT LIES AGAINST THE THING (lyingOn): its outer edge was seen on the picture itself - it is drawn as it was, full thickness inward
  for (const l of lying) for (let k = 0; k < l.pts.length; k += 2) dot(l.pts[k], l.pts[k + 1], l.t / 2, l.c);
  for (const m of ends) { if (Math.hypot(m.x - J.x, m.y - J.y) < 0.75 * Math.max(m.t, J.t)) continue;   // (the shoulder's own other corner)
    if (used.some((u) => Math.hypot(u.x - m.x, u.y - m.y) < 6)) continue;
    // WHERE IT GOES: to the joint - or, when it clearly points at another drawn line or hand beside the place and not at the joint, to that
    const dev = (x: number, y: number) => { const L = Math.hypot(x - m.x, y - m.y); return L < 1 ? 0 : Math.acos(Math.max(-1, Math.min(1, ((x - m.x) * m.dx + (y - m.y) * m.dy) / L))); };
    let gx = J.x, gy = J.y, gt = J.t; const dj = dev(J.x, J.y); let cost = dj <= (m.lies ? 1.1 : 1.75) ? dj + 0.3 * Math.hypot(J.x - m.x, J.y - m.y) / size - 1.4 : Infinity;   // (an arm ends in the shoulder, unless it clearly points another way)
    for (const o of mouths) { if (o === J || !o.grey || o.a < 0.5 * m.a || (Math.hypot(o.x - m.x, o.y - m.y) < 8 && o.line)) continue;
      for (let k = 0; k < o.run.length; k += 2) { const x = o.run[k], y = o.run[k + 1], L = Math.hypot(x - m.x, y - m.y); if (L < 24 || L > 1.8 * size) continue; const e = dev(x, y); if (e > 0.6) continue; const c = e + 0.3 * L / size; if (c < cost) { cost = c; gx = x; gy = y; gt = m.t; } } }
    for (const o of ends) { if (o === m || m.dx * o.dx + m.dy * o.dy > -0.97) continue; const L = Math.hypot(o.x - m.x, o.y - m.y); if (L < 12 || L > 2.2 * size || dev(o.x, o.y) > 0.14) continue; cost = -9; gx = o.x; gy = o.y; gt = o.t; }   // (a line that runs straight on behind the thing: its two ends face each other)
    if (!Number.isFinite(cost)) continue;
    const L = Math.hypot(gx - m.x, gy - m.y); if (L < 2) continue; const ux = (gx - m.x) / L, uy = (gy - m.y) / L, along = m.dx * ux + m.dy * uy;
    // a smooth curve: it leaves the way the line came in and ends in the joint; a little into the line itself, so no gap is left. Where the
    // straight way would cross paper he can see, it is bent into the emptied place - that is the only place it can have been hidden
    let best: { pts: number[]; off: number } | null = null;
    for (const bend of [0, 0.08, 0.15, 0.22]) { const k = 0.45 * L * Math.max(0.25, Math.min(1, 0.4 + 0.6 * along)), b1x = m.x + m.dx * k, b1y = m.y + m.dy * k, b2x = gx - ux * 0.25 * L, b2y = gy - uy * 0.25 * L;
      const P = [m.x - 6 * m.dx, m.y - 6 * m.dy, b1x + (cx - b1x) * bend, b1y + (cy - b1y) * bend, b2x + (cx - b2x) * bend, b2y + (cy - b2y) * bend, gx, gy], N = Math.ceil(2 * L) + 4, pts: number[] = []; let off = 0, all = 0;
      for (let s = 0; s <= N; s += 1) { const t = s / N, v = 1 - t, x = v * v * v * P[0] + 3 * v * v * t * P[2] + 3 * v * t * t * P[4] + t * t * t * P[6], y = v * v * v * P[1] + 3 * v * v * t * P[3] + 3 * v * t * t * P[5] + t * t * t * P[7]; pts.push(x, y);
        if (Math.hypot(x - m.x, y - m.y) < 5 || Math.hypot(x - gx, y - gy) < 5) continue; all += 1; const X = Math.round(x), Y = Math.round(y); if (!isHole(X, Y) && drawn(d, 4 * (Y * W + X)) < DRAWN) off += 1; }
      const o = all ? off / all : 0; if (!best || o < best.off - 0.05) best = { pts, off: o }; if (o <= 0.06) break; }
    if (process.env.MF_DBG_HIDDEN) console.log(`[hidden]   end ${m.x.toFixed(0)},${m.y.toFixed(0)} way ${m.dx.toFixed(2)},${m.dy.toFixed(2)} t${m.t.toFixed(1)} -> ${gx.toFixed(0)},${gy.toFixed(0)} ${gx === J.x ? "joint" : "other"} over paper ${best!.off.toFixed(2)}`);
    if (!best || best.off > 0.3) continue; const pts = best.pts;   // (over paper he can see: that is not where it went)
    const tEnd = Math.min(m.t, Math.max(gt, 0.6 * m.t));
    for (let q = 0; q < pts.length; q += 2) { const x = pts[q], y = pts[q + 1], f = q / pts.length, half = (m.t + (tEnd - m.t) * f) / 2; dot(x, y, half, m.c); } }
  // (the outermost pixels of an arm that was drawn again are the picture's own)
  if (rim) { const back = new Set<number>(); for (let pass = 0; pass < 3; pass += 1) { const now: number[] = []; for (let k = 0; k < rim.saved.length; k += 5) { const p = rim.saved[k], i = 4 * p; if (!hole[p] || back.has(p) || (edge.get(p)?.a ?? 0) >= 0.99) continue; let by = false; for (const q of [p - 1, p + 1, p - W, p + W, p - W - 1, p - W + 1, p + W - 1, p + W + 1]) { const e = edge.get(q); if (back.has(q) || (e && e.a >= 0.6 && e.c[0] + e.c[1] + e.c[2] < 200)) by = true; } if (!by) continue;
    d[i] = rim.saved[k + 1]; d[i + 1] = rim.saved[k + 2]; d[i + 2] = rim.saved[k + 3]; d[i + 3] = rim.saved[k + 4]; gone[p] = 0; edge.delete(p); now.push(p); } for (const p of now) back.add(p); } }
  // (a nick of 1-2 pixels inside a black line, where this very edit touched it: closed)
  if (rim) { const ink = (p: number) => { const e = edge.get(p); return e ? (e.c[0] + e.c[1] + e.c[2] < 150 ? e.a : 0) : hole[p] ? 0 : drawn(d, 4 * p); }, may = new Set<number>(rim.touched); for (const i of set) may.add(i >> 2);
    for (let pass = 0; pass < 2; pass += 1) { const add: number[] = []; for (const p of may) { const X = p % W, Y = (p - X) / W; if (X < 2 || Y < 2 || X >= W - 2 || Y >= H - 2 || ink(p) > 0.85) continue; let axes = 0; for (const s of [1, W, W + 1, W - 1]) if (Math.max(ink(p - s), ink(p - 2 * s)) > 0.85 && Math.max(ink(p + s), ink(p + 2 * s)) > 0.85) axes += 1; if (axes >= 3) add.push(p); }
      for (const p of add) edge.set(p, { a: 1, c: J.c }); if (!add.length) break; } }
  const soft: { p: number; a: number; c: number[] }[] = [];
  for (const [p, e] of edge) { if (e.a >= 0.99) { const i = 4 * p; d[i] = e.c[0]; d[i + 1] = e.c[1]; d[i + 2] = e.c[2]; d[i + 3] = 255; gone[p] = 0; } else soft.push({ p, a: e.a, c: e.c }); }
  return soft;
}

/** THE RIM OF A ROUND THING: how far the drawing goes on past the disc, per way out (one a pixel along the rim). An arm that lies against
 *  the head makes the black a few pixels wider there. out = -1: no telling (something coloured) */
export type Rim = { cx: number; cy: number; r: number; n: number; out: Float32Array; /** the same down to the faintest grey (an arm blurred by speed) and any colour */ low: Float32Array; /** paper first, then something drawn again close by: the corner between the thing and an arm that leaves it */ gap: Uint8Array; c: number[][]; /** (ofThing) pixels of the edge taken though something went on there: pixel, r, g, b, a */ saved: number[]; /** (ofThing) every pixel it gave another colour */ touched: number[] };
export function rimOf(d: Pix, W: number, H: number, disc: { cx: number; cy: number; r: number }): Rim | null {
  const { cx, cy, r } = disc, n = Math.round(2 * Math.PI * r), out = new Float32Array(n), low = new Float32Array(n), gap = new Uint8Array(n), c: number[][] = [], FAR = 30;
  const see = (x: number, y: number, k: number) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y; let s = 0; for (let j = 0; j < 4; j += 1) { const a = X + (j & 1), b = Y + (j >> 1), w = (j & 1 ? u : 1 - u) * (j >> 1 ? v : 1 - v); if (a < 0 || b < 0 || a >= W || b >= H) { s += w * (k < 0 ? 0 : 255); continue; } const i = 4 * (b * W + a), al = d[i + 3] / 255; s += w * (k < 0 ? drawn(d, i) : al * d[i + k] + (1 - al) * 255); } return s; };
  for (let k = 0; k < n; k += 1) { const a = (2 * Math.PI * k) / n, ux = Math.cos(a), uy = Math.sin(a); let o = -3; for (; o < FAR; o += 0.25) { const v = see(cx + ux * (r + o), cy + uy * (r + o), -1); if (v < 0.5) break; }
    for (let g = o + 1; g < o + 5; g += 0.5) if (see(cx + ux * (r + g), cy + uy * (r + g), -1) > 0.5) { gap[k] = 1; break; }
    let f = o; for (; f < FAR; f += 0.25) if (see(cx + ux * (r + f), cy + uy * (r + f), -1) < 0.1) break; low[k] = Math.max(0, f);
    const x = cx + ux * (r + Math.max(0, Math.min(5, o - 2))), y = cy + uy * (r + Math.max(0, Math.min(5, o - 2))), rgb = [see(x, y, 0), see(x, y, 1), see(x, y, 2)]; c.push(rgb.map(Math.round)); out[k] = Math.max(...rgb) - Math.min(...rgb) > 40 ? -1 : Math.max(0, o); }
  // the disc laid exactly on the rim: where nothing lies against it the drawing ends at the same small distance all round
  const flat = [...out].filter((v) => v >= 0 && v < 4).sort((p, q) => p - q), base = flat.length > 0.2 * n ? flat[flat.length >> 1] : 1; let sx = 0, sy = 0, m = 0;
  for (let k = 0; k < n; k += 1) if (out[k] >= 0 && out[k] < 4 && Math.abs(out[k] - base) < 1.2) { const a = (2 * Math.PI * k) / n, e = out[k] - base; sx += e * Math.cos(a); sy += e * Math.sin(a); m += 1; }
  const px = m > 0.5 * n ? (2 * sx) / m : 0, py = m > 0.5 * n ? (2 * sy) / m : 0;
  for (let k = 0; k < n; k += 1) if (out[k] >= 0) { const a = (2 * Math.PI * k) / n; out[k] = Math.max(0, out[k] - base - px * Math.cos(a) - py * Math.sin(a)); }
  if (low.filter((v) => v - base > 4).length > 0.45 * n) return null;   // (smeared by speed: grey nearly all round - no sharp disc to read)
  return { cx, cy, r: r + base, n, out, low: low.map((v) => Math.max(0, v - base)), gap, c, saved: [], touched: [] };
}
/** WHAT TOUCHES THE THING IS NEVER BITTEN: beside the disc, where something goes on past the thing's own soft edge (an arm, a hammer, blur
 *  of an arm), nothing outside the disc is taken. Only the thing's own dark edge on it (2-3 pixels) gets the colour it has just outside.
 *  -> may this pixel be taken? */
export function ofThing(d: Pix, W: number, H: number, rim: Rim): (x: number, y: number) => boolean {
  const { n, low, cx, cy, r } = rim, by = [...low].sort((a, b) => a - b), own = Math.max(3, (by[n >> 1] ?? 0) + 2.5), other = new Uint8Array(n);
  for (let k = 0; k < n; k += 1) if (low[k] > own) for (let j = -1; j <= 1; j += 1) other[(k + j + n) % n] = 1;
  const way = (x: number, y: number) => { const k = Math.round((Math.atan2(y - cy, x - cx) / (2 * Math.PI)) * n); return ((k % n) + n) % n; }, next: number[] = [], edge = new Set<number>();   // (edge: paper just outside - his arm's thin sliver there is drawn again whole by lyingOn)
  for (let y = Math.max(0, Math.floor(cy - r - 5)); y <= Math.min(H - 1, cy + r + 5); y += 1) for (let x = Math.max(0, Math.floor(cx - r - 5)); x <= Math.min(W - 1, cx + r + 5); x += 1) { const q = Math.hypot(x - cx, y - cy); if (q <= r + 0.8 || q > r + 3.6 || !other[way(x, y)]) continue;
    const f = (r + 4.8) / q, X = Math.round(cx + (x - cx) * f), Y = Math.round(cy + (y - cy) * f); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = 4 * (y * W + x), o = 4 * (Y * W + X); if (drawn(d, o) < 0.1) { edge.add(y * W + x); if (drawn(d, i) > 0.1) rim.saved.push(y * W + x, d[i], d[i + 1], d[i + 2], d[i + 3]); } else if (drawn(d, i) > drawn(d, o) + 0.06) next.push(i, d[o], d[o + 1], d[o + 2], d[o + 3]); }
  for (let k = 0; k < next.length; k += 5) rim.touched.push(next[k] >> 2); for (let k = 0; k < rim.saved.length; k += 5) rim.touched.push(rim.saved[k]);
  for (let k = 0; k < next.length; k += 5) for (let j = 0; j < 4; j += 1) d[next[k] + j] = next[k + 1 + j];
  return (x, y) => Math.hypot(x - cx, y - cy) <= r + 0.8 || !other[way(x, y)] || edge.has(y * W + x);
}
/** the arms that lie against a round thing: the middle line of each, and its ends that go in behind the thing */
function lyingOn(rim: Rim, t: number, J: { x: number; y: number; c: number[] }): { pts: number[]; t: number; c: number[]; ends: { x: number; y: number; dx: number; dy: number }[] }[] {
  const { n, cx, cy, r } = rim, out = rim.out.slice(); for (let k = 0; k < n; k += 1) { if (!(out[k] >= 1.5) || !(out[(k + 1) % n] < 1.5 && out[(k + 1) % n] >= 0)) continue; let j = 1; while (j <= 0.8 * t && out[(k + j) % n] < 1.5 && out[(k + j) % n] >= 0) j += 1; if (j > 0.8 * t || out[(k + j) % n] < 1.5) continue; const a = Math.min(out[k], t), b = Math.min(out[(k + j) % n], t); for (let i = 1; i < j; i += 1) out[(k + i) % n] = a + ((b - a) * i) / j; }
  const at = (k: number) => ((k % n) + n) % n, P = (k: number) => { const a = (2 * Math.PI * at(k)) / n, R = r + out[at(k)]; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R]; };
  const thin = (k: number) => out[at(k)] >= 1.5 && out[at(k)] < 1.3 * t + 1, res: ReturnType<typeof lyingOn> = []; let s0 = 0; while (s0 < n && thin(s0)) s0 += 1; if (s0 >= n) return res;
  for (let k = s0 + 1; k < s0 + n;) { if (!thin(k)) { k += 1; continue; } let e = k; while (thin(e) || (thin(e + 1) && out[at(e)] > 0.5)) e += 1; const a0 = k, b0 = e - 1; k = e; let from = a0, to = b0;
    while (to - from > 6 && out[at(from + 2)] - out[at(from)] > 1.8) from += 1; while (to - from > 6 && out[at(to - 2)] - out[at(to)] > 1.8) to -= 1;
    let top = 0; for (let j = from; j <= to; j += 1) top = Math.max(top, out[at(j)]); const deg = (q: number) => Math.round((360 * q) / n), say = (why: string) => { if (process.env.MF_DBG_HIDDEN) console.log(`[lying]   ${deg(a0)}-${deg(b0)} kept ${deg(from)}-${deg(to)} top ${top.toFixed(1)}: ${why}`); }; if (to - from + 1 < 0.8 * t || top < 0.45 * t) { say("short"); continue; }
    // the outer edge, evened: a straight piece through 13 points round each - its way along the rim gives the inside
    const pts: number[] = [], dirs: number[] = [], clear: boolean[] = []; for (let j = from; j <= to; j += 1) { const a = Math.max(from, j - 6), b = Math.min(to, j + 6); let mx = 0, my = 0, w = 0; for (let q = a; q <= b; q += 1) { const p = P(q); mx += p[0]; my += p[1]; w += 1; } mx /= w; my /= w; let xx = 0, yy = 0, xy = 0; for (let q = a; q <= b; q += 1) { const p = P(q), u = p[0] - mx, v = p[1] - my; xx += u * u; yy += v * v; xy += u * v; }
      const an = 0.5 * Math.atan2(2 * xy, xx - yy); let dx = Math.cos(an), dy = Math.sin(an); const p1 = P(b), p0 = P(a); if ((p1[0] - p0[0]) * dx + (p1[1] - p0[1]) * dy < 0) { dx = -dx; dy = -dy; } const p = P(j), along = (p[0] - mx) * dx + (p[1] - my) * dy, ex = mx + along * dx, ey = my + along * dy;
      pts.push(ex - dy * (t / 2), ey + dx * (t / 2)); dirs.push(dx, dy); clear.push(out[at(j)] > t + 1.5); }   // (the ways go round clockwise on the picture: the inside is to the right hand of the way)
    let peak = from; for (let j = from; j <= to; j += 1) if (out[at(j)] > out[at(peak)]) peak = j;
    let own = rim.c[at(peak)]; for (let j = from; j <= to; j += 1) { const q = rim.c[at(j)]; if (out[at(j)] >= 4 && q[0] + q[1] + q[2] < own[0] + own[1] + own[2]) own = q; } const c = J.c;   // (its darkest place: the tip itself is soft)
    if (own[0] + own[1] + own[2] > 300) { say(`grey ${own}`); continue; }   // (grey: an arm blurred by speed has no edge to read, its end is drawn on as it is)
    const ends: { x: number; y: number; dx: number; dy: number }[] = [], L = dirs.length, b = Math.min(L / 2 - 1, 4) | 0;
    const near = (x: number, y: number) => Math.hypot(x - J.x, y - J.y) < 1.2 * t;
    if (Math.hypot(pts[0] - pts[L - 2], pts[1] - pts[L - 1]) < 3.5 * t && (near(pts[0], pts[1]) || near(pts[L - 2], pts[L - 1]))) { say("the shoulder itself"); continue; }
    // ITS TWO SIDES: where it starts at once, thick, it leaves the thing there and goes on in sight; where it thins out to nothing it goes in behind
    const side = (e: number, o1: number, trimmed: boolean, x: number, y: number, dx: number, dy: number) => { const o = out[at(o1)], on = o1 - e; if (o < 0) return "colour"; if (trimmed || o >= 1.5 || rim.gap[at(o1)] || rim.gap[at(o1 + on)] || Math.max(out[at(e)], out[at(e - on)]) >= 3.5) return "seen"; if (near(x, y)) return "joint";
      const L2 = Math.hypot(x - cx, y - cy), into = -((x - cx) * dx + (y - cy) * dy) / L2; return Math.abs(into) < 0.14 ? "flat" : "in"; };
    let s1 = side(from, from - 1, from !== a0, pts[0], pts[1], -dirs[2 * b], -dirs[2 * b + 1]); let s2 = side(to, to + 1, to !== b0, pts[L - 2], pts[L - 1], dirs[L - 2 - 2 * b], dirs[L - 1 - 2 * b]);
    // (an elbow that just touches the thing: it rises steeply where the arm comes in sight and thins out slowly where it goes in behind)
    if (s1 === "in" && s2 === "in" && top >= 0.7 * t) { const up = peak - from + 1, down = to - peak + 1; if (up <= 0.6 * down) s1 = "seen"; else if (down <= 0.6 * up) s2 = "seen"; } say(`${s1} / ${s2}`);
    // (what only fades out along the rim is blur, not an arm; and an arm goes on somewhere you can see)
    if (s1 === "flat" || s2 === "flat" || (s1 !== "seen" && s2 !== "seen")) continue;
    if (s1 === "in") ends.push({ x: pts[0], y: pts[1], dx: -dirs[2 * b], dy: -dirs[2 * b + 1] });
    if (s2 === "in") ends.push({ x: pts[L - 2], y: pts[L - 1], dx: dirs[L - 2 - 2 * b], dy: dirs[L - 1 - 2 * b] });
    const show = pts.filter((_, k) => !clear[k >> 1]); res.push({ pts: show.length >= 2 * 0.8 * t || ends.length ? show : [], t, c, ends }); }   // (where the whole arm is in sight nothing is drawn)
  return res;
}

/** HOW FAR THE THING'S OWN SOFT EDGE GOES, per way out (36 ways round its middle): as far as the grey goes there, but never more than on the
 *  far side + 3 - a thing that moves is blurred on both sides; grey on one side only is an arm that touches it, and is not taken. */
export function ownRing(d: Pix, W: number, H: number, cx: number, cy: number, taken: (x: number, y: number) => boolean, R: number): (x: number, y: number) => number {
  const B = 36, runs = new Array<number>(B).fill(0);
  for (let b = 0; b < B; b += 1) { const a = (2 * Math.PI * (b + 0.5)) / B, ux = Math.cos(a), uy = Math.sin(a); let s = 0, last = 0; for (; s < Math.max(W, H); s += 1) { const x = Math.round(cx + ux * s), y = Math.round(cy + uy * s); if (x < 0 || y < 0 || x >= W || y >= H) break; if (taken(x, y)) last = s; else if (s - last > 40) break; }
    let t = 0; for (; t < R + 2; t += 1) { const x = Math.round(cx + ux * (last + 1 + t)), y = Math.round(cy + uy * (last + 1 + t)); if (x < 0 || y < 0 || x >= W || y >= H || drawn(d, 4 * (y * W + x)) < 0.08) break; } runs[b] = t; }
  const mid = (b: number, r: number) => { const v: number[] = []; for (let k = -r; k <= r; k += 1) v.push(runs[(b + k + B) % B]); v.sort((x, y) => x - y); return v[v.length >> 1]; };
  // (a thing blurred all round - half of the ways show 5 pixels or more: its usual width goes everywhere)
  const by = [...runs].sort((x, y) => x - y), blurred = by[B >> 1] >= 5 ? by[Math.floor(0.75 * B)] + 2 : 0;
  const cap = runs.map((_, b) => Math.max(3, Math.min(R, Math.max(blurred, mid((b + B / 2) % B, 3) + 3))));
  return (x, y) => { const f = (Math.atan2(y - cy, x - cx) / (2 * Math.PI)) * B - 0.5, b = Math.floor(f), t = f - b; return cap[((b % B) + B) % B] * (1 - t) + cap[(((b + 1) % B) + B) % B] * t; };
}

/** THE THING'S SHAPE WITHOUT WHAT STICKS TO IT. A head is a round disc on every picture. When the tracked outline is one on most pictures
 *  (4% off or less), it is that same disc on all of them: what lies outside it is an arm that touches the head, and stays.
 *  -> the disc's size on every picture (half pixels), or null: this thing is not round, its outline stays as it is */
export function discsOf(masks: ReadonlyMap<number, HalfMask | null | undefined>, count: number): number[] | null {
  const size = new Array<number>(count).fill(0), have: number[] = []; for (let k = 0; k < count; k += 1) { const m = masks.get(k); if (m && m.count > 60) { size[k] = Math.sqrt(m.count / Math.PI); have.push(k); } } if (have.length < 5) return null;
  const at = size.map((_, k) => { const v: number[] = []; for (let j = Math.max(0, k - 6); j <= Math.min(count - 1, k + 6); j += 1) if (size[j]) v.push(size[j]); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : 0; });
  const off = have.filter((_, n) => n % Math.ceil(have.length / 40) === 0).map((k) => { const m = masks.get(k)!, f = fitDisc(m, at[k]); return (m.count + Math.PI * at[k] * at[k] - 2 * f.inside) / m.count; }).sort((a, b) => a - b);
  return off[off.length >> 1] <= 0.06 ? at : null;
}
/** how much scenery stands right behind the disc (0-1 of the way round): solid, not black, from 6 to 14 pixels outside - and the thing
 *  itself right inside. Blur is see-through, and what lies in front of the thing is seen inside it too: neither counts */
export function sceneBehind(pic: { width: number; height: number; data: Pix }, o: { cx: number; cy: number; r: number }): number {
  const look = (u: number, v: number, q: number) => { const x = Math.round(o.cx + u * q), y = Math.round(o.cy + v * q); if (x < 0 || y < 0 || x >= pic.width || y >= pic.height) return 0; const i = 4 * (y * pic.width + x), m = Math.max(pic.data[i], pic.data[i + 1], pic.data[i + 2]); return pic.data[i + 3] >= 250 && m >= 24 ? 2 : pic.data[i + 3] > 200 && m < 24 ? 1 : 0; };
  let n = 0; for (let k = 0; k < 180; k += 1) { const u = Math.cos((k * Math.PI) / 90), v = Math.sin((k * Math.PI) / 90); if (look(u, v, o.r + 6) === 2 && look(u, v, o.r + 10) === 2 && look(u, v, o.r + 14) === 2 && look(u, v, o.r - 6) === 1) n += 1; }
  return n / 180;
}
/** how much paper shows inside the disc (a wheel's spokes, a ring, a face): 0 = a solid ball. Something coloured in front of it is no paper */
export function paperIn(pic: { width: number; height: number; data: Pix }, o: { cx: number; cy: number; r: number }): number {
  const R = 0.85 * o.r; let n = 0, paper = 0; for (let y = Math.max(0, Math.ceil(o.cy - R)); y <= Math.min(pic.height - 1, o.cy + R); y += 2) for (let x = Math.max(0, Math.ceil(o.cx - R)); x <= Math.min(pic.width - 1, o.cx + R); x += 2) { if ((x - o.cx) ** 2 + (y - o.cy) ** 2 > R * R) continue; n += 1; if (drawn(pic.data, 4 * (y * pic.width + x)) < 0.25) paper += 1; }
  return n ? paper / n : 1;
}
/** where a disc of this size covers the most of the outline */
function fitDisc(m: HalfMask, r: number): { cx: number; cy: number; inside: number } {
  let sx = 0, sy = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { sx += u; sy += v; }
  const sum = new Int32Array((m.w + 1) * m.h); for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) sum[v * (m.w + 1) + u + 1] = sum[v * (m.w + 1) + u] + m.m[v * m.w + u];
  const cover = (cx: number, cy: number) => { let n = 0; for (let v = Math.max(0, Math.ceil(cy - r)); v <= Math.min(m.h - 1, cy + r); v += 1) { const e = Math.sqrt(r * r - (v - cy) * (v - cy)), a = Math.max(0, Math.ceil(cx - e)), b = Math.min(m.w - 1, Math.floor(cx + e)); if (b >= a) n += sum[v * (m.w + 1) + b + 1] - sum[v * (m.w + 1) + a]; } return n; };
  let best = { cx: sx / m.count, cy: sy / m.count, inside: 0 }; best.inside = cover(best.cx, best.cy);
  for (const step of [r / 4, r / 8, 2, 1, 0.5]) for (let go = 0; go < 12; go += 1) { const from = best; for (let j = 0; j < 8; j += 1) { const x = from.cx + DX8[j] * step, y = from.cy + DY8[j] * step, c = cover(x, y); if (c > best.inside) best = { cx: x, cy: y, inside: c }; } if (best === from) break; }
  return best;
}
/** the outline without an arm that sticks to it, and where the disc lies (picture pixels). A thing smeared by speed is longer than its
 *  disc: it stays as it is, no disc */
export function ownShape(m: HalfMask, r: number): { m: HalfMask; disc: { cx: number; cy: number; r: number } | null } {
  const f = fitDisc(m, r), out = new Uint8Array(m.w * m.h), R2 = (r + 0.8) * (r + 0.8); let count = 0;
  for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u] && (u - f.cx) ** 2 + (v - f.cy) ** 2 <= R2) { out[v * m.w + u] = 1; count += 1; }
  return count >= 0.88 * m.count ? { m: { ...m, m: out, count }, disc: { cx: 2 * (m.x0 + f.cx) + 0.5, cy: 2 * (m.y0 + f.cy) + 0.5, r: 2 * r } } : { m, disc: null };
}

/** SOMETHING COLOURED IN FRONT OF THE THING (a hammer's handle, a piece of glass): the outline is in steps of 2 pixels, so their edge came
 *  out like a saw. Along that edge every pixel goes by its own colour: coloured stays, the thing's black goes */
export function alongColour(d: Pix, W: number, H: number, set: readonly number[], rim: Rim): number[] {
  const { cx, cy, r } = rim, x0 = Math.max(0, Math.floor(cx - r - 2)), y0 = Math.max(0, Math.floor(cy - r - 2)), x1 = Math.min(W - 1, Math.ceil(cx + r + 2)), y1 = Math.min(H - 1, Math.ceil(cy + r + 2)), w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 3 || h < 3) return [...set];
  const took = new Uint8Array(w * h), rest: number[] = []; for (const i of set) { const p = i >> 2, X = p % W, Y = (p - X) / W; if (X >= x0 && X <= x1 && Y >= y0 && Y <= y1) took[(Y - y0) * w + X - x0] = 1; else rest.push(i); }
  const I = (k: number) => { const x = k % w; return 4 * ((y0 + (k - x) / w) * W + x0 + x); }, hue = (k: number) => { const i = I(k); return d[i + 3] > 100 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) >= 30; };
  const any = (k: number, R: number, f: (q: number) => boolean) => { const x = k % w, y = (k - x) / w; for (let b = Math.max(0, y - R); b <= Math.min(h - 1, y + R); b += 1) for (let a = Math.max(0, x - R); a <= Math.min(w - 1, x + R); a += 1) if (f(b * w + a)) return true; return false; };
  const col = new Uint8Array(w * h); for (let k = 0; k < w * h; k += 1) col[k] = hue(k) ? 1 : 0; const out = took.slice();
  for (let k = 0; k < w * h; k += 1) { const x = k % w, y = (k - x) / w; if (Math.hypot(x0 + x - cx, y0 + y - cy) > r + 0.8) continue;
    if (took[k]) { if (col[k] && any(k, 2, (q) => !took[q] && col[q] === 1)) out[k] = 0; }
    else if (!col[k] && drawn(d, I(k)) > 0.5 && any(k, 2, (q) => took[q] === 1) && any(k, 3, (q) => col[q] === 1 && !took[q])) out[k] = 1; }
  for (let k = 0; k < w * h; k += 1) if (out[k]) rest.push(I(k)); return rest;
}

/** THE CUT EDGE OF WHAT IS IN FRONT (a hand, a handle over the head) follows the outline's steps of 2 pixels: evened, soft like a drawn edge.
 *  -> soft pixels to be laid over the emptied place; the kept side is thinned in place */
export function evenCut(d: Pix, W: number, H: number, gone: Uint8Array, rim: Rim, /** what was empty before a line was joined through it: a joined line is never touched */ empty: Uint8Array): { p: number; a: number; c: number[] }[] {
  const { cx, cy, r } = rim, soft: { p: number; a: number; c: number[] }[] = [], thin: [number, number][] = [], R = 2;
  const within = (x: number, y: number) => Math.hypot(x - cx, y - cy) <= r - 2;
  for (let y = Math.max(R + 1, Math.floor(cy - r)); y <= Math.min(H - R - 2, cy + r); y += 1) for (let x = Math.max(R + 1, Math.floor(cx - r)); x <= Math.min(W - R - 2, cx + r); x += 1) { if (!within(x, y)) continue; const p = y * W + x, here = gone[p] && d[4 * p + 3] === 0 ? 0 : 1; let kept = 0, all = 0, c = -1, cd = 99, joined = false;
    for (let b = -R; b <= R; b += 1) for (let a = -R; a <= R; a += 1) { const q = p + b * W + a, k = !(gone[q] && d[4 * q + 3] === 0); if (k && empty[q]) joined = true; all += 1; if (k) { kept += 1; if (a * a + b * b < cd && d[4 * q + 3] > 200) { cd = a * a + b * b; c = q; } } }
    if (joined || kept === 0 || kept === all) continue; const v = Math.max(0, Math.min(1, (kept / all - 0.5) * 2.2 + 0.5));
    if (here && v < 1) thin.push([p, v]); else if (!here && v > 0 && c >= 0) soft.push({ p, a: v, c: [d[4 * c], d[4 * c + 1], d[4 * c + 2]] }); }
  for (const [p, v] of thin) d[4 * p + 3] = Math.round(d[4 * p + 3] * v); return soft;
}
