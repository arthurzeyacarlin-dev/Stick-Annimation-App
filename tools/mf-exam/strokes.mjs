// MF EXAM - THE STROKE SIMULATOR (audit Part 4.2). For every keyed thing: 5 start pictures x the strokes a person makes.
//   import { casesOf, strokeOf } ;   node strokes.mjs <clip>   -> prints the cases of one clip ;  node strokes.mjs show <clip> <k> -> a picture of the strokes
// A stroke is a mask on the start picture (the app's seed form). It is made from the key, with a fixed seed: the same case is the same stroke every time.
import fs from "node:fs"; import { DATA, sharp, out, pad, picture, blackOf, boxOf, dilate, erode, depth, rng, hash, toSeed, keyOf, thingOf, readJson, typeOf } from "./lib.mjs";
export const STROKES = ["dab", "dab on an inner line", "scribble", "sloppy fill", "full fill", "rub-out"];
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
/** the start pictures of a thing. Arthur starts an edit where he sees the thing clearly, so first / last / middle are the nearest CLEAR pictures
 *  (the thing at least 25% of its median size and at least 1500 px). The hard ones are KEPT as their own cases (why "... (hard start)"; the exam puts them
 *  on their own "hard start" line, see fair.mjs): the true first / last / middle when not clear, one where it is small, one where it touches something. */
export function startsOf(t) { const vis = []; t.area.forEach((a, i) => { if (a >= 30 && t.known[i]) vis.push(i); }); if (!vis.length) return []; const med = median(vis.map(i => t.area[i]));
  const ok = vis.filter(i => t.area[i] >= 0.25 * med), pool = ok.length ? ok : vis, small = pool.reduce((a, i) => t.area[i] < t.area[a] ? i : a, pool[0]), touch = vis.reduce((a, i) => t.touch[i] > t.touch[a] ? i : a, vis[0]);
  const clear = vis.filter(i => t.area[i] >= 0.25 * med && t.area[i] >= 1500), near = i => clear.length ? clear.reduce((a, j) => Math.abs(j - i) < Math.abs(a - i) ? j : a, clear[0]) : i;
  const r = [], add = (i, why) => { if (!r.some(x => x.picture === i)) r.push({ picture: i, why }); }, F = vis[0], L = vis[vis.length - 1], M = vis[vis.length >> 1];
  add(near(F), "first"); add(near(L), "last"); add(near(M), "middle"); add(small, "small"); add(touch, "touching");
  if (near(F) !== F) add(F, "first (hard start)"); if (near(L) !== L) add(L, "last (hard start)"); if (near(M) !== M) add(M, "middle (hard start)"); return r; }
function disc(m, w, h, cx, cy, r) { for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(w - 1, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) m[y * w + x] = 1; }
function line(m, w, h, a, b, r) { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let i = 0; i <= n; i++) disc(m, w, h, Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n), r); }
/** the stroke as a mask. T = {fill, whole, w, h} of the thing on the start picture. null = this stroke cannot be made here (no inner line) */
export function strokeOf(kind, T, seed) { const { w, h, fill, whole } = T, R = rng(seed), b = boxOf(fill, w, h); if (!b) return null; const D = depth(fill, w, h); let deep = 0; const pts = [];
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const v = D[y * w + x]; if (v) { pts.push(y * w + x); if (v > deep) deep = v; } }
  const pick = least => { const c = pts.filter(q => D[q] >= least); const q = (c.length ? c : pts)[Math.floor(R() * (c.length ? c.length : pts.length))]; return [q % w, (q / w) | 0]; }, m = new Uint8Array(w * h);
  if (kind === "dab") { const [x, y] = pick(Math.min(6, Math.ceil(deep * 0.6))); disc(m, w, h, x, y, 9); }
  else if (kind === "dab on an inner line") { const c = []; for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const q = y * w + x; if (!whole[q] || fill[q]) continue; let l = 0, r = 0, u = 0, d = 0; for (let s = 1; s <= 10; s++) { if (x - s >= 0 && fill[q - s]) l = 1; if (x + s < w && fill[q + s]) r = 1; if (y - s >= 0 && fill[q - s * w]) u = 1; if (y + s < h && fill[q + s * w]) d = 1; } if ((l && r) || (u && d)) c.push(q); } if (c.length < 8) return null; const q = c[Math.floor(R() * c.length)]; disc(m, w, h, q % w, (q / w) | 0, 6); }
  else if (kind === "scribble") { let a = pick(2); for (let i = 0; i < 3; i++) { const z = pick(2); line(m, w, h, a, z, 2); a = z; } }
  else if (kind === "sloppy fill") { const e = Math.max(2, Math.min(8, Math.round(0.25 * deep))); let s = erode(fill, w, h, e); if (!boxOf(s, w, h)) s = erode(fill, w, h, 1); if (!boxOf(s, w, h)) s = fill; m.set(s); }
  else if (kind === "full fill") m.set(fill);
  else if (kind === "rub-out") { const r = Math.max(4, Math.min(14, Math.round(deep * 0.6))); let a = pick(1); for (let i = 0; i < 4; i++) { const z = pick(1); line(m, w, h, a, z, r); a = z; } }
  return boxOf(m, w, h) ? m : null; }
/** every case of one clip. source "colour" = the clip as it is; "black" = its all-black copy (no background clips) */
export function casesOf(clip, opt = {}) { const key = readJson(DATA + "/keys/" + clip + "/key.json"), cases = [];
  for (const source of key.sources ?? (key.background ? ["colour"] : ["colour", "black"])) for (const t of key.things) { const type = typeOf(key, t), part = type === "part of a many-coloured thing";
    for (const s of startsOf(t)) for (const stroke of STROKES) { if (part && stroke !== "sloppy fill" && stroke !== "full fill") continue; if (source === "black" && stroke === "dab on an inner line") continue;
      // take off needs to know whether a dark line round the thing goes with it: where the key cannot tell (a line on only part of its edge), only recolour is asked
      const lineKnown = t.outline > 0 || (t.outlineShare ?? 0) < 0.15 || key.made !== "colour"; if (!lineKnown && stroke === "rub-out") continue;
      for (const edit of stroke === "rub-out" ? ["take off"] : lineKnown ? ["recolour", "take off"] : ["recolour"]) cases.push({ id: [clip, source, "k" + t.k, s.picture, stroke.replace(/ /g, "-"), edit.replace(/ /g, "-")].join("/"), clip, source, k: t.k, type, twins: !!t.twins, group: t.group, picture: s.picture, why: s.why, stroke, edit, expect: part ? "only what I painted" : "the whole thing", seed: hash([clip, t.k, s.picture, stroke].join("|")) }); } }
  return cases; }
/** the stroke of a case, as a mask on its start picture (null when it cannot be made there) */
export async function strokeFor(c) { const lab = await keyOf(c.clip, c.picture); return strokeOf(c.stroke, thingOf(lab, c.k), c.seed); }
/** the colour a recolour case paints: far from the thing's own colour */
export const paintOf = c => { const key = readJson(DATA + "/keys/" + c.clip + "/key.json"), t = key.things.find(x => x.k === c.k), rgb = t.hex ? [1, 3, 5].map(i => parseInt(t.hex.slice(i, i + 2), 16)) : [0, 0, 0]; return c.source !== "black" && rgb[0] > 150 && rgb[1] < 120 ? [20, 90, 255] : [255, 30, 40]; };
if (process.argv[1]?.endsWith("strokes.mjs")) { const a = process.argv.slice(2);
  if (a[0] === "show") { const clip = a[1], k = Number(a[2]), key = readJson(DATA + "/keys/" + clip + "/key.json"), t = key.things.find(x => x.k === k), X = []; let col = 0;
    for (const s of startsOf(t)) { const p = await picture(key.dir, s.picture), lab = await keyOf(clip, s.picture), T = thingOf(lab, k), b = t.box[s.picture], side = Math.max(80, Math.round(1.6 * Math.max(b[2] - b[0], b[3] - b[1]))), x0 = Math.max(0, Math.min(key.w - side, Math.round((b[0] + b[2]) / 2 - side / 2))), y0 = Math.max(0, Math.min(key.h - side, Math.round((b[1] + b[3]) / 2 - side / 2))); let row = 0;
      for (const stroke of STROKES) { const m = strokeOf(stroke, T, hash([clip, k, s.picture, stroke].join("|"))), o = Buffer.alloc(side * side * 3); for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { const q = (y0 + y) * key.w + x0 + x, A = p.d[4 * q + 3] / 255; let c = [0, 1, 2].map(j => p.d[4 * q + j] * A + 255 * (1 - A)); if (m && m[q]) c = [255, 0, 0]; o.set(c, 3 * (y * side + x)); }
        X.push({ input: await sharp(o, { raw: { width: side, height: side, channels: 3 } }).resize(200, 200, { kernel: "nearest" }).composite([{ input: Buffer.from(`<svg width="200" height="200"><text x="3" y="13" font-size="12" fill="#00a">${s.picture} ${s.why}: ${m ? stroke : "no " + stroke}</text></svg>`) }]).png().toBuffer(), left: col * 202, top: row * 202 }); row++; } col++; }
    const f = out(`${DATA}/strips/strokes-${clip}-k${k}.jpg`); await sharp({ create: { width: col * 202, height: 6 * 202, channels: 3, background: "#888" } }).composite(X).jpeg().toFile(f); console.log(f); }
  else { const c = casesOf(a[0]); console.log(c.length, "cases"); for (const x of c.slice(0, 12)) console.log(x.id, x.expect); } }
