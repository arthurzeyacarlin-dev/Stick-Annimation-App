// (Dec 6, Arthur 13:13: his glowing knee "stayed in front of the basketball like it was floating" and "would switch to the elbow or to the
// other knee". Goal: "Gone = gone, and it never switches to an identical thing.")
// A DRAWING THAT RIDES ON HIM IS SHOWN ONLY WHERE WHAT IT RIDES ON IS SEEN, AS META SEES IT.
// Measured on the card, 3 clips (docs/FABLE_DESIGN_ADDED_DEPTH_DEC6.md): Meta cannot hold a knee on its own (2 of 171 pictures), but it
// holds the whole figure on every picture, and the knee's ink is on Meta's figure on 148 of 148 pictures where the knee is visible. So:
//   - Meta follows the thing under his drawing (its own pick, climbed to the thing it can hold) - the ANCHOR;
//   - where the drawing is on each picture still comes from the reader (bodyGuide.ts), which he likes when the knee is visible;
//   - the FOOTING = the anchor's pixels under and right round the drawing. On a picture where under half of it is there (the ball is over the
//     knee, or the reader put the drawing on bare paper), the drawing is GONE on that picture: the picture stays as it was;
//   - gone stays gone until the drawing is back where it left (carried by the anchor's own move) with its footing seen, two pictures in a
//     row. What the reader says in between (the elbow, the other knee) is not used. A place he set himself is a fact: it starts again there.
//     Or right beside a believed picture next to it (a gap is closed from its sides too).
// Only takes pictures away (size 0 = not there, as the reader's own "not there" rows): a place is never moved by this file.
// On by itself. The server run with MF_RIDE=off: this file is not called, everything is as before Dec 6.
import type { HalfMask } from "./pieceTrack.ts";
import { dirname, resolve } from "node:path";
import { keep } from "./keep.ts";
import { samRun } from "./samTrack.ts";

const HALF = 0.5;   // ("under half of it": the same bar the card uses for "the same thing")

/** the places the reader found for a drawing on his body (marked in ridePlaces, asked after the wobble is taken out) */
const body = keep("rides on his body", () => new WeakSet<object>());
export const asBodyRide = <T extends object>(places: T): T => { body.add(places); return places; };
export const isBodyRide = (places: object): boolean => body.has(places);
export const rideOn = (): boolean => process.env.MF_RIDE !== "off";

/** how many pixels of the anchor lie within r of (cx, cy) - half pixels */
function near(m: HalfMask | undefined, cx: number, cy: number, r: number): number {
  if (!m) return 0; let n = 0; const x0 = Math.max(m.x0, Math.floor(cx - r)), x1 = Math.min(m.x0 + m.w - 1, Math.ceil(cx + r)), y0 = Math.max(m.y0, Math.floor(cy - r)), y1 = Math.min(m.y0 + m.h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (m.m[(y - m.y0) * m.w + x - m.x0] && (x - cx) ** 2 + (y - cy) ** 2 <= r * r) n += 1;
  return n;
}
function middle(m: HalfMask): [number, number] { let n = 0, sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { n += 1; sx += x; sy += y; } return [m.x0 + sx / Math.max(1, n), m.y0 + sy / Math.max(1, n)]; }

/** how thick the anchor is within r of (cx, cy): how often it can be peeled before nothing of it is left there (a line: half its width; a glove
 *  lying over the line: many times more). Counted up to `stop`. */
function thick(m: HalfMask | undefined, cx: number, cy: number, r: number, stop = 40): number {
  if (!m) return 0; const pad = stop + 2, x0 = Math.floor(cx - r) - pad, y0 = Math.floor(cy - r) - pad, w = Math.ceil(cx + r) + pad - x0 + 1, h = Math.ceil(cy + r) + pad - y0 + 1; let cur = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const X = x0 + x - m.x0, Y = y0 + y - m.y0; if (X >= 0 && Y >= 0 && X < m.w && Y < m.h && m.m[Y * m.w + X]) cur[y * w + x] = 1; }
  for (let n = 0; n <= stop; n += 1) { let any = false; const next = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const q = y * w + x; if (!cur[q]) continue; if (!any && (x0 + x - cx) ** 2 + (y0 + y - cy) ** 2 <= r * r) any = true; if (cur[q - 1] && cur[q + 1] && cur[q - w] && cur[q + w]) next[q] = 1; }
    if (!any) return n; cur = next; }
  return stop + 1;
}
/** THE RULE, on Meta's anchor masks (half size). rows = [picture, dx, dy, turn, size] in picture pixels (size 0 = not there); at = his drawing's
 *  box on his picture; facts = the pictures he set himself. -> the same rows, with size 0 on the pictures where the drawing is gone. */
export function seenRows(rows: readonly (readonly number[])[], anchor: ReadonlyMap<number, HalfMask>, at: { picture: number; x: number; y: number; w: number; h: number }, count: number, facts: ReadonlySet<number> = new Set(), /** (ownInk) thicker than this at the place = another part of him lies over it */ most = Infinity): { rows: number[][]; gone: number[] } {
  const out = rows.map((r) => [...r]), by = new Map<number, number[]>(); for (const r of out) if (r[0] >= 0) by.set(r[0], r);
  const own = at.picture, size = (at.w + at.h) / 4, R = (2 * size) / 3, ax = (at.x + at.w / 2) / 2, ay = (at.y + at.h / 2) / 2, a0 = anchor.get(own);
  const base = near(a0, ax, ay, R); if (!a0 || base < 4) return { rows: out, gone: [] };   // (nothing of Meta's under his drawing: nothing is said)
  const mid = new Map<number, [number, number]>(); for (const [k, m] of anchor) mid.set(k, middle(m));
  // (where the drawing is on picture k, and how much of its footing is there: against his own picture, at the drawing's size there)
  const place = (k: number): { x: number; y: number; s: number } | null => { if (k === own) return { x: ax, y: ay, s: 1 }; const r = by.get(k); return r && r[4] > 0 ? { x: ax + r[1] / 2, y: ay + r[2] / 2, s: r[4] } : null; };
  const share = (k: number, x: number, y: number, s: number) => near(anchor.get(k), x, y, R * s) / (base * s * s);
  // (seen = at least half of the footing is there - and nothing of him far thicker than his own line lies over it, see ownInk)
  const seen = (k: number, x: number, y: number, s: number) => (share(k, x, y, s) >= HALF && (most === Infinity || thick(anchor.get(k), x, y, R * s, Math.ceil(most * s) + 1) <= most * s) ? 1 : 0);
  const gone: number[] = [];
  for (const d of [1, -1]) {
    let last = own, lp = place(own)!, away = false;
    for (let k = own + d; k >= 0 && k < count; k += d) {
      const p = place(k); if (!p) continue;   // (the reader itself says "not there")
      if (facts.has(k)) { last = k; lp = p; away = false; continue; }
      // (where it would be if it only went along with the anchor since the last picture it was believed on)
      const carried = (q: number): [number, number] => { const a = mid.get(q), b = mid.get(last); return a && b ? [lp.x + a[0] - b[0], lp.y + a[1] - b[1]] : [lp.x, lp.y]; };
      const [cx, cy] = carried(k), off = Math.hypot(p.x - cx, p.y - cy), here = seen(k, p.x, p.y, p.s) >= HALF;
      if (!away) {
        // gone: its footing is not there - or it left for another place while the place it left is covered
        if (!here || (off > 2 * size && seen(k, cx, cy, lp.s) < HALF)) away = true; else { last = k; lp = p; continue; }
      } else if (here && off <= size) {
        // back where it left, footing seen - and so on the next picture too (the last picture of the clip has no next)
        const n = k + d, q = n >= 0 && n < count ? place(n) : null; let two = n < 0 || n >= count;
        if (q) { const [nx, ny] = carried(n); two = Math.hypot(q.x - nx, q.y - ny) <= size && seen(n, q.x, q.y, q.s) >= HALF; }
        if (two) { away = false; last = k; lp = p; continue; }
      }
      const r = by.get(k)!; r[1] = 0; r[2] = 0; r[3] = 0; r[4] = 0; gone.push(k);
    }
  }
  // (found on the live card's masks, his clip: picture 40 is half under the ball's rim, and the way back over the gap 40-47 hung on how far the
  // figure's middle had drifted in 9 pictures - the right pictures 35-39 were taken away) A GAP IS CLOSED FROM ITS SIDES TOO: a picture right
  // next to a believed one, sitting right beside that one's place (the anchor's own move taken off) with its footing seen, is the same place.
  const was = new Map<number, readonly number[]>(); for (const r of rows) if (r[0] >= 0) was.set(r[0], r);
  const read = (k: number) => { if (k === own) return { x: ax, y: ay, s: 1 }; const r = was.get(k); return r && r[4] > 0 ? { x: ax + r[1] / 2, y: ay + r[2] / 2, s: r[4] } : null; };
  for (let again = true; again;) { again = false;
    for (const k of [...gone]) for (const j of [k - 1, k + 1]) { const p = read(k), q = gone.includes(j) ? null : read(j), a = mid.get(k), b = mid.get(j); if (!p || !q || !a || !b) continue;
      if (seen(k, p.x, p.y, p.s) >= HALF && Math.hypot(p.x - q.x - (a[0] - b[0]), p.y - q.y - (a[1] - b[1])) <= size) { const r = by.get(k)!, w = was.get(k)!; for (let i = 1; i < 5; i += 1) r[i] = w[i]; gone.splice(gone.indexOf(k), 1); again = true; break; } } }
  return { rows: out, gone: gone.sort((a, b) => a - b) };
}

/** Meta is asked for the anchor (one run for the clip: the thing under his drawing, climbed to the thing Meta can hold whatever the card's
 *  "sure" bar is), then the rule. Meta does not answer, or it is not the one path's door (no levels): the rows as they came, and it is said. */
export async function rideSeen(rows: number[][], file: (i: number) => string, count: number, at: { picture: number; x: number; y: number; w: number; h: number }, facts: ReadonlySet<number> = new Set(), seenFile?: (i: number) => string): Promise<number[][]> {
  try {
    const sharp = (await import("sharp")).default, meta = await sharp(file(at.picture)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2);
    const x0 = Math.max(0, Math.floor(at.x / 2)), y0 = Math.max(0, Math.floor(at.y / 2)), w = Math.max(2, Math.min(hw - x0, Math.ceil(at.w / 2))), h = Math.max(2, Math.min(hh - y0, Math.ceil(at.h / 2)));
    const run = samRun(file, count, at.picture, { x0, y0, w, h, m: new Uint8Array(w * h).fill(1), count: w * h }, hw, hh, { sure: 0 });
    if (!(await run.done) || !run.levels) { console.error("[multi-frame] ride: Meta did not answer for what his drawing rides on - the places stand as the reader gave them"); return rows; }
    // (his own glove hung in front of the dot on his body, boxing 109-144: Meta's figure holds his gloves too) the footing is only what still shows his own line colour, on the pictures HE SEES
    const own = ownOn(), look = own && seenFile ? seenFile : file, foot = own ? await ownInk(run.masks, look, at, hw, hh) : run.masks, most = own ? 2 * thick(foot.get(at.picture), (at.x + at.w / 2) / 2, (at.y + at.h / 2) / 2, (at.w + at.h) / 6) + 1 : Infinity;
    const got = seenRows(rows, foot, at, count, facts, most);
    if (depthOn()) await rideFront(rows, foot, file, count, at, hw, hh, look, most).then((hidden) => frontSet(dirname(file(0)), at, hidden)).catch((e) => console.error("[multi-frame] ride: what is in front of his drawing could not be asked:", e));
    console.log(`[multi-frame] ride: Meta follows what his drawing rides on (${run.masks.get(at.picture)?.count ?? 0} px, level ${run.follows} of ${run.levels.length}) on ${run.masks.size} of ${count}; his drawing is gone on ${got.gone.length}: ${got.gone.join(" ")}`);
    return got.rows;
  } catch (e) { console.error("[multi-frame] ride: what his drawing rides on could not be asked:", e); return rows; }
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// (Dec 6, Arthur 13:13: "the glowing knee stayed in front of the basketball like it was floating") WHAT IS IN FRONT CUTS HIS DRAWING.
// Where the footing is not seen and something else is drawn there (the ball over his knee), Meta is asked what that thing is - an ordinary
// pick on that picture, with those pixels as the stroke - and follows it over the clip like any thing (at most 2 things). On every picture
// his drawing's pixels inside that thing are not drawn; what the anchor itself still shows there (his leg in front of the ball) keeps them.
// Kept on the server under the clean pictures + the drawing's box; the put (v1FixVersion.ts) asks hiddenAt and lays the picture's own pixels
// back under it. On by itself. The server run with MF_DEPTH=off: nothing here runs.
export const depthOn = (): boolean => process.env.MF_DEPTH !== "off";
type Box = { x: number; y: number; w: number; h: number };
const fronts = keep("in front of his drawing", () => new Map<string, { box: Box; hidden: Map<number, HalfMask> }[]>());
const frontSet = (layers: string, box: Box, hidden: Map<number, HalfMask>) => { const k = resolve(layers), all = (fronts.get(k) ?? []).filter((f) => f.box.x !== box.x || f.box.y !== box.y || f.box.w !== box.w || f.box.h !== box.h); all.push({ box: { x: box.x, y: box.y, w: box.w, h: box.h }, hidden }); fronts.set(k, all.slice(-12)); };
/** a drawing at this box that does not ride on his body (a hat, or he said it stays there): what was kept for the box is forgotten */
export const frontDrop = (layers: string, box: Box): void => { const k = resolve(layers), all = fronts.get(k); if (all) fronts.set(k, all.filter((f) => f.box.x !== box.x || f.box.y !== box.y || f.box.w !== box.w || f.box.h !== box.h)); };
/** the pixels of his drawing that are NOT drawn, per picture (half size). The drawing is known by its box on his picture (the page's box and the
 *  drawing's own are not the same to the pixel: the one that shares most with it, at least half of the smaller). Nothing known: undefined */
export function hiddenAt(layers: string, box: Box): ReadonlyMap<number, HalfMask> | undefined {
  let best: ReadonlyMap<number, HalfMask> | undefined, most = 0;
  for (const f of fronts.get(resolve(layers)) ?? []) { const w = Math.min(f.box.x + f.box.w, box.x + box.w) - Math.max(f.box.x, box.x), h = Math.min(f.box.y + f.box.h, box.y + box.h) - Math.max(f.box.y, box.y), share = w > 0 && h > 0 ? (w * h) / Math.max(1, Math.min(f.box.w * f.box.h, box.w * box.h)) : 0; if (share >= 0.5 && share >= most) { most = share; best = f.hidden; } }
  return best;
}
/** the put's side: the picture's pixels under `hide` are remembered now and laid back by the answer (after his drawing was put on) */
export function holdUnder(pic: { data: { [i: number]: number }; width: number; height: number }, hide: HalfMask, flip: boolean): () => void {
  const W = pic.width, H = pic.height, at: number[] = [], px: number[] = [];
  for (let y = 0; y < hide.h; y += 1) for (let x = 0; x < hide.w; x += 1) if (hide.m[y * hide.w + x]) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const X0 = 2 * (hide.x0 + x) + u, Y = 2 * (hide.y0 + y) + v, X = flip ? W - 1 - X0 : X0; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = 4 * (Y * W + X); at.push(i); px.push(pic.data[i], pic.data[i + 1], pic.data[i + 2], pic.data[i + 3]); }
  return () => { for (let k = 0; k < at.length; k += 1) { const i = at[k]; pic.data[i] = px[4 * k]; pic.data[i + 1] = px[4 * k + 1]; pic.data[i + 2] = px[4 * k + 2]; pic.data[i + 3] = px[4 * k + 3]; } };
}
const has = (m: HalfMask | undefined, x: number, y: number): boolean => Boolean(m && x >= m.x0 && y >= m.y0 && x < m.x0 + m.w && y < m.y0 + m.h && m.m[(y - m.y0) * m.w + x - m.x0]);

/** rows = the reader's places (before anything was taken away); anchor = Meta's masks of what the drawing rides on. -> hidden pixels per picture */
export async function rideFront(rows: readonly (readonly number[])[], anchor: ReadonlyMap<number, HalfMask>, file: (i: number) => string, count: number, at: Box & { picture: number }, hw: number, hh: number, look: (i: number) => string = file, most = Infinity): Promise<Map<number, HalfMask>> {
  const sharp = (await import("sharp")).default, hidden = new Map<number, HalfMask>(), own = at.picture, size = (at.w + at.h) / 4, R = (2 * size) / 3, ax = (at.x + at.w / 2) / 2, ay = (at.y + at.h / 2) / 2, a0 = anchor.get(own), base = near(a0, ax, ay, R);
  if (!a0 || base < 4) return hidden;
  const pics = new Map<number, Buffer>(), half = async (k: number) => { let b = pics.get(k); if (!b) { b = await sharp(look(k)).resize(hw, hh, { kernel: "linear", fit: "fill" }).ensureAlpha().raw().toBuffer(); if (pics.size > 40) pics.clear(); pics.set(k, b); } return b; };
  const ink = (b: Buffer, q: number) => b[4 * q + 3] > 128 && b[4 * q] + b[4 * q + 1] + b[4 * q + 2] < 720;
  // (the anchor's own ink, as on his picture: the middle colour of the footing)
  const b0 = await half(own), foot: number[] = []; for (let y = Math.max(0, Math.floor(ay - R)); y <= Math.min(hh - 1, Math.ceil(ay + R)); y += 1) for (let x = Math.max(0, Math.floor(ax - R)); x <= Math.min(hw - 1, Math.ceil(ax + R)); x += 1) if ((x - ax) ** 2 + (y - ay) ** 2 <= R * R && has(a0, x, y) && ink(b0, y * hw + x)) foot.push(y * hw + x);
  if (foot.length < 4) return hidden;
  const cs = [0, 1, 2].map((c) => { const v = foot.map((q) => b0[4 * q + c]).sort((a, b) => a - b); return v[v.length >> 1]; }), his = (b: Buffer, q: number) => ink(b, q) && likeHis(b, q, cs);
  const place = new Map<number, { x: number; y: number; s: number }>([[own, { x: ax, y: ay, s: 1 }]]); for (const r of rows) if (r[0] >= 0 && r[0] !== own && r[4] > 0) place.set(r[0], { x: ax + r[1] / 2, y: ay + r[2] / 2, s: r[4] });
  // (covered = under half of the footing is seen at the place)
  const covered = [...place].filter(([k, p]) => near(anchor.get(k), p.x, p.y, R * p.s) / (base * p.s * p.s) < HALF || (most !== Infinity && thick(anchor.get(k), p.x, p.y, R * p.s, Math.ceil(most * p.s) + 1) > most * p.s)).map(([k]) => k), things: ReadonlyMap<number, HalfMask>[] = [];
  for (let round = 0; round < 2 && covered.length; round += 1) {
    // (what is drawn there that is not the anchor and not a thing already followed: the picture where there is most of it is asked)
    let best: { k: number; px: number[] } | null = null;
    for (const k of covered) { const p = place.get(k)!, r = R * p.s, b = await half(k), px: number[] = [];
      for (let y = Math.max(0, Math.floor(p.y - r)); y <= Math.min(hh - 1, Math.ceil(p.y + r)); y += 1) for (let x = Math.max(0, Math.floor(p.x - r)); x <= Math.min(hw - 1, Math.ceil(p.x + r)); x += 1) if ((x - p.x) ** 2 + (y - p.y) ** 2 <= r * r && ink(b, y * hw + x) && !has(anchor.get(k), x, y) && !things.some((t) => has(t.get(k), x, y))) px.push(y * hw + x);
      if (px.length >= (base * p.s * p.s) / 2 && (!best || px.length > best.px.length)) best = { k, px }; }
    if (!best) break;
    let x0 = hw, y0 = hh, x1 = -1, y1 = -1; for (const q of best.px) { const X = q % hw, Y = (q / hw) | 0; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); for (const q of best.px) m[(((q / hw) | 0) - y0) * w + (q % hw) - x0] = 1;
    const run = samRun(file, count, best.k, { x0, y0, w, h, m, count: best.px.length }, hw, hh), ok = await run.done, f = run.masks.get(best.k), a = anchor.get(best.k);
    // (it must be another thing: Meta's answer holds what was asked, and is not the anchor again)
    let on = 0, same = 0; if (f) { for (const q of best.px) if (has(f, q % hw, (q / hw) | 0)) on += 1; for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) if (f.m[y * f.w + x] && has(a, f.x0 + x, f.y0 + y)) same += 1; }
    console.log(`[multi-frame] ride: in front of his drawing on picture ${best.k} (${best.px.length} px there): Meta ${ok && f ? `follows a thing of ${f.count} px on ${run.masks.size} of ${count}` : "did not answer"}${f && !(on >= best.px.length / 2 && same < f.count / 2) ? " - not another thing, left out" : ""}`);
    if (!ok || !f || on < best.px.length / 2 || same >= f.count / 2) break;
    things.push(run.masks);
  }
  // (his drawing's pixels inside a thing in front - one half pixel wider, its outline belongs to it - are not drawn; the anchor's own ink is)
  for (const [k, p] of place) { const fs = things.map((t) => t.get(k)).filter((f): f is HalfMask => Boolean(f)); if (!fs.length) continue;
    const r = Math.ceil((Math.hypot(at.w, at.h) / 4) * p.s) + 2, x0 = Math.max(0, Math.floor(p.x - r)), y0 = Math.max(0, Math.floor(p.y - r)), x1 = Math.min(hw - 1, Math.ceil(p.x + r)), y1 = Math.min(hh - 1, Math.ceil(p.y + r)); if (x1 < x0 || y1 < y0) continue;
    if (!fs.some((f) => f.x0 - 1 <= x1 && f.x0 + f.w >= x0 && f.y0 - 1 <= y1 && f.y0 + f.h >= y0)) continue;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h), b = await half(k), a = anchor.get(k); let n = 0;
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { let inF = false; for (let v = -1; v <= 1 && !inF; v += 1) for (let u = -1; u <= 1 && !inF; u += 1) inF = fs.some((f) => has(f, x + u, y + v)); if (inF && !(has(a, x, y) && his(b, y * hw + x))) { m[(y - y0) * w + x - x0] = 1; n += 1; } }
    if (n) hidden.set(k, { x0, y0, w, h, m, count: n }); }
  return hidden;
}

// ---------------------------------------------------------------------------------------------------------------------------------------
// (Dec 6, found in Chrome on his boxing clip: a dot on his body was drawn over his own glove on 109-144, where his arms hang in front of it)
// ANOTHER PART OF HIM IN FRONT. Meta's figure holds his gloves and arms too, so "Meta gives it to the anchor" is not enough: the footing is
// only what still shows the colour his own line has under the drawing, on the pictures he sees (a blue glove over a black body is not it).
// His colour at any strength: a line blurred by a fast move is his colour thinned with the paper's white (basketball 83 and 142: grey, not black).
// Black on black the colour says nothing: there the THICKNESS says it. His own line under the drawing can be peeled so many times (half its
// width); where what Meta holds at the place is thicker than two such lines side by side, another part of him (a glove) lies over it. The bar
// is learned from his own picture, per drawing - no number for a clip. On by itself. MF_OWN=off: as before.
const likeHis = (b: Buffer, q: number, cs: readonly number[]): boolean => { const p = [b[4 * q] - cs[0], b[4 * q + 1] - cs[1], b[4 * q + 2] - cs[2]], w = [255 - cs[0], 255 - cs[1], 255 - cs[2]], ww = w[0] * w[0] + w[1] * w[1] + w[2] * w[2], t = ww ? Math.max(0, Math.min(1, (p[0] * w[0] + p[1] * w[1] + p[2] * w[2]) / ww)) : 0; return Math.hypot(p[0] - t * w[0], p[1] - t * w[1], p[2] - t * w[2]) < 40; };
export const ownOn = (): boolean => process.env.MF_OWN !== "off";
async function ownInk(anchor: ReadonlyMap<number, HalfMask>, look: (i: number) => string, at: Box & { picture: number }, hw: number, hh: number): Promise<ReadonlyMap<number, HalfMask>> {
  const sharp = (await import("sharp")).default, half = (k: number) => sharp(look(k)).resize(hw, hh, { kernel: "linear", fit: "fill" }).ensureAlpha().raw().toBuffer();
  const ink = (b: Buffer, q: number) => b[4 * q + 3] > 128 && b[4 * q] + b[4 * q + 1] + b[4 * q + 2] < 720, a0 = anchor.get(at.picture); if (!a0) return anchor;
  const R = (at.w + at.h) / 6, ax = (at.x + at.w / 2) / 2, ay = (at.y + at.h / 2) / 2, b0 = await half(at.picture), foot: number[] = [];
  for (let y = Math.max(0, Math.floor(ay - R)); y <= Math.min(hh - 1, Math.ceil(ay + R)); y += 1) for (let x = Math.max(0, Math.floor(ax - R)); x <= Math.min(hw - 1, Math.ceil(ax + R)); x += 1) if ((x - ax) ** 2 + (y - ay) ** 2 <= R * R && has(a0, x, y) && ink(b0, y * hw + x)) foot.push(y * hw + x);
  if (foot.length < 4) return anchor;
  const cs = [0, 1, 2].map((c) => { const v = foot.map((q) => b0[4 * q + c]).sort((a, b) => a - b); return v[v.length >> 1]; }), out = new Map<number, HalfMask>(), ks = [...anchor.keys()];
  for (let i = 0; i < ks.length; i += 6) await Promise.all(ks.slice(i, i + 6).map(async (k) => { const a = anchor.get(k)!, b = k === at.picture ? b0 : await half(k), m = new Uint8Array(a.w * a.h); let n = 0;
    for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) { if (!a.m[y * a.w + x]) continue; const q = (a.y0 + y) * hw + a.x0 + x; if (ink(b, q) && likeHis(b, q, cs)) { m[y * a.w + x] = 1; n += 1; } }
    out.set(k, { x0: a.x0, y0: a.y0, w: a.w, h: a.h, m, count: n }); }));
  return out;
}
