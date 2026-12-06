// MF EXAM - shared helpers (Dec 6). Reads Arthur's clips, NEVER writes to them: every output path goes through out() and must lie under data/ or the scratchpad.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
export const HERE = path.dirname(new URL(import.meta.url).pathname);
export const sharp = createRequire(HERE + "/../../package.json")("sharp"); sharp.cache(false); sharp.concurrency(2);
export const CLIPS = "/Users/arthurcarlin/Projects/diamond-review/ltx-effects/out/app-v1";
export const ROOT = (process.env.MF_EXAM_DATA || "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data");   // (Dec 6) the exam writes OUTSIDE the project, so the app copy does not re-compile on every exam file
export const DATA = ROOT + "/data";
const SCRATCH = "/private/tmp/claude-501/";
export function out(p) { const a = path.resolve(p); if (!a.startsWith(DATA + "/") && !a.startsWith(SCRATCH)) throw new Error("exam writes only under data/ or the scratchpad: " + a); fs.mkdirSync(path.dirname(a), { recursive: true }); return a; }
export const pad = i => String(i).padStart(4, "0");
export const clipId = dir => { const m = dir.match(/app-v1\/([0-9a-f]{8})[^/]*\/([0-9a-f]{8})[^/]*\/(v\d+)/); return m[1] + "-" + m[2] + "-" + m[3]; };
export function allClips() { const r = []; for (const a of fs.readdirSync(CLIPS)) { const A = CLIPS + "/" + a; if (!fs.statSync(A).isDirectory()) continue; for (const b of fs.readdirSync(A)) { const d = A + "/" + b + "/v1"; if (fs.existsSync(d + "/layers")) r.push(d); } } return r.sort(); }
export const countOf = dir => fs.readdirSync(dir + "/layers").filter(f => /^\d{4}\.png$/.test(f)).length;
export async function load(file) { const r = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: r.info.width, h: r.info.height, d: r.data }; }
export const picture = (dir, i) => load(dir + "/layers/" + pad(i) + ".png");
/** the all-black copy of a picture: every drawn pixel black, its alpha kept (in memory; saved only by keys.mjs black, under data/) */
export function blackOf(p) { const d = Buffer.from(p.d); for (let q = 0; q < d.length; q += 4) if (d[q + 3]) d[q] = d[q + 1] = d[q + 2] = 0; return { w: p.w, h: p.h, d }; }
export async function savePng(file, p, ch = 4) { const f = out(file), tmp = f + ".part"; await sharp(p.d, { raw: { width: p.w, height: p.h, channels: ch } }).png({ compressionLevel: 6 }).toFile(tmp); fs.renameSync(tmp, f); }   // written whole, then put in place: a reader never sees half a picture
export async function loadGrey(file) { const r = await sharp(file).raw().toBuffer({ resolveWithObject: true }); const c = r.info.channels; if (c === 1) return { w: r.info.width, h: r.info.height, d: r.data }; const d = Buffer.alloc(r.info.width * r.info.height); for (let i = 0; i < d.length; i++) d[i] = r.data[i * c]; return { w: r.info.width, h: r.info.height, d }; }
// ---- masks: Uint8Array w*h (0/1) ----
export function boxOf(m, w, h) { let x0 = w, x1 = -1, y0 = h, y1 = -1, n = 0; for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) if (m[o + x]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } return n ? { x0, y0, x1, y1, n } : null; }
/** square dilation by r, limited to a box (pad r) for speed */
export function dilate(m, w, h, r, box) { if (r < 1) return Uint8Array.from(m); const b = box ?? boxOf(m, w, h); const o = new Uint8Array(w * h); if (!b) return o; const X0 = Math.max(0, b.x0 - r), X1 = Math.min(w - 1, b.x1 + r), Y0 = Math.max(0, b.y0 - r), Y1 = Math.min(h - 1, b.y1 + r); const t = new Uint8Array(w * h);
  for (let y = Math.max(0, b.y0); y <= Math.min(h - 1, b.y1); y++) { let last = -1e9; const row = y * w; for (let x = X0; x <= X1; x++) { if (m[row + x]) last = x; if (x - last <= r) t[row + x] = 1; } last = 1e9; for (let x = X1; x >= X0; x--) { if (m[row + x]) last = x; if (last - x <= r) t[row + x] = 1; } }
  for (let x = X0; x <= X1; x++) { let last = -1e9; for (let y = Y0; y <= Y1; y++) { if (t[y * w + x]) last = y; if (y - last <= r) o[y * w + x] = 1; } last = 1e9; for (let y = Y1; y >= Y0; y--) { if (t[y * w + x]) last = y; if (last - y <= r) o[y * w + x] = 1; } } return o; }
export function erode(m, w, h, r) { if (r < 1) return Uint8Array.from(m); const inv = new Uint8Array(w * h); const b = boxOf(m, w, h); if (!b) return inv; const X0 = Math.max(0, b.x0 - 1), X1 = Math.min(w - 1, b.x1 + 1), Y0 = Math.max(0, b.y0 - 1), Y1 = Math.min(h - 1, b.y1 + 1); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (!m[y * w + x]) inv[y * w + x] = 1;
  // the picture's border counts as outside only when the box does not reach it
  const d = dilate(inv, w, h, r, { x0: X0, y0: Y0, x1: X1, y1: Y1 }); const o = new Uint8Array(w * h); for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const q = y * w + x; if (m[q] && !d[q]) o[q] = 1; } return o; }
/** connected pieces (8-way). -> { lab: Int32Array, list: [{n, x0,y0,x1,y1, cx, cy}] } (labels start at 1) */
export function pieces(m, w, h, box) { const lab = new Int32Array(w * h), list = []; const b = box ?? { x0: 0, y0: 0, x1: w - 1, y1: h - 1 }; const st = [];
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const q = y * w + x; if (!m[q] || lab[q]) continue; const id = list.length + 1; let n = 0, x0 = x, x1 = x, y0 = y, y1 = y, sx = 0, sy = 0; lab[q] = id; st.push(q);
    while (st.length) { const p = st.pop(), px = p % w, py = (p / w) | 0; n++; sx += px; sy += py; if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
      for (let v = -1; v <= 1; v++) { const yy = py + v; if (yy < 0 || yy >= h) continue; for (let u = -1; u <= 1; u++) { const xx = px + u; if (xx < 0 || xx >= w) continue; const z = yy * w + xx; if (m[z] && !lab[z]) { lab[z] = id; st.push(z); } } } }
    list.push({ id, n, x0, y0, x1, y1, cx: sx / n, cy: sy / n }); } return { lab, list }; }
export function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
/** mask <-> the app's seed form {x,y,w,h,bits} (bits row by row, most significant first) */
export function toSeed(m, w, h) { const b = boxOf(m, w, h); if (!b) return null; const bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1, buf = Buffer.alloc(Math.ceil(bw * bh / 8)); for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (m[(b.y0 + j) * w + b.x0 + i]) { const k = j * bw + i; buf[k >> 3] |= 128 >> (k & 7); } return { x: b.x0, y: b.y0, w: bw, h: bh, count: b.n, bits: buf.toString("base64") }; }
export function fromSeed(s, w, h) { const m = new Uint8Array(w * h), buf = Buffer.from(s.bits, "base64"); for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const k = j * s.w + i; if (buf[k >> 3] & (128 >> (k & 7))) { const x = s.x + i, y = s.y + j; if (x >= 0 && y >= 0 && x < w && y < h) m[y * w + x] = 1; } } return m; }
/** the key of one picture: label picture (k = the fill of thing k, 100+k = its outline and what it encloses, 200+k = its darker rim: may change, need not) -> {fill, whole} masks of thing k */
export async function keyOf(clip, i) { const f = DATA + "/keys/" + clip + "/labels/" + pad(i) + ".png"; return fs.existsSync(f) ? loadGrey(f) : null; }
export function thingOf(lab, k) { const n = lab.d.length, fill = new Uint8Array(n), whole = new Uint8Array(n), rim = new Uint8Array(n); for (let q = 0; q < n; q++) { const v = lab.d[q]; if (v === k) fill[q] = whole[q] = 1; else if (v === 100 + k) whole[q] = 1; else if (v === 200 + k) rim[q] = 1; } return { fill, whole, rim, w: lab.w, h: lab.h }; }   // rim (200+k) = its own darker edge: an edit may change it, need not
export const readJson = f => JSON.parse(fs.readFileSync(f, "utf8"));
export const writeJson = (f, j) => fs.writeFileSync(out(f), JSON.stringify(j));
/** how deep inside the mask every pixel lies (city-block steps to the nearest pixel outside), 0 outside */
export function depth(m, w, h) { const d = new Uint16Array(w * h), b = boxOf(m, w, h); if (!b) return d; const B = 60000;
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const q = y * w + x; if (!m[q]) continue; const up = y > 0 ? d[q - w] : 0, lf = x > 0 ? d[q - 1] : 0; d[q] = Math.min(B, Math.min(up, lf) + 1); }
  for (let y = b.y1; y >= b.y0; y--) for (let x = b.x1; x >= b.x0; x--) { const q = y * w + x; if (!m[q]) continue; const dn = y < h - 1 ? d[q + w] : 0, rt = x < w - 1 ? d[q + 1] : 0; d[q] = Math.min(d[q], Math.min(dn, rt) + 1); } return d; }
/** what kind of thing a keyed colour is (from what lies just outside it on its visible pictures). A colour is a WHOLE thing only when no other solid
 * colour touches it: a banana's yellow peel beside its cream flesh is a PART of a many-coloured thing. */
export function typeOf(key, t) { if (t.kind) return t.kind; const vis = []; t.area.forEach((a, i) => { if (a >= 30 && t.known[i]) vis.push(i); }); const med = f => { const s = vis.map(f).sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }, so = med(i => t.solid[i]), to = med(i => t.touch[i]);
  return key.background ? "on a background" : so >= 0.05 ? "part of a many-coloured thing" : to >= 0.12 ? "touching other ink" : "alone"; }
