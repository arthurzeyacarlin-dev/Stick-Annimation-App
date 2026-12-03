// (Dec 2, "arms and legs") WHAT HE ADDS ON THE BODY RIDES ON IT: a glove on the hand, a shoe on the foot, a belt, a knee pad. The body is read on
// every picture (bodyRead.ts); his mark hangs on the part of the body it is on. His own drags are facts: the story is told again with them.
import { headStory, midOfColour, notThere, type HeadPick, type HeadStory, type SharpLike, type Spot, rimOf } from "./headGuide.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { bodyPool } from "./bodyPool.ts";
import { USUAL, bodyStory, learnLens, lensOf, linesOf, posesOn, type Lens, type Lines, type Pose } from "./bodyRead.ts";
import { keep } from "./keep.ts";

const W = 992;
export type BodyRead = { H: number; z: number; R: number; len: Lens; story: HeadStory; poses: Pose[][]; lines: (Lines | null)[]; /** his lines' colour */ colour: readonly number[]; /** the scenery, every 4th pixel - one for every place the camera stands at (of = which one a picture has) */ plates: Uint8Array[]; /** 1 = a line there that stays while he moves: the scenery's, never his (4 x 4), one for every camera place */ stills: Uint8Array[]; of: Uint8Array; /** how far the camera has slid there (x, y, in 4 x 4 cells): the scenery of a picture is its plate, moved by this */ slid: Int8Array };
/** THE CLIP AS THE AI MADE IT: hand edits never change the movement, so the body is always read on the pictures from before any of them - a glove, a red
 *  arm or a hat can't disturb it, and every later edit is answered from the same reading. (no such version = the pictures themselves) */
export function cleanOf(file: (i: number) => string, count: number): (i: number) => string {
  try {
    const v = dirname(dirname(file(0))), dir = dirname(v), all = (JSON.parse(readFileSync(join(dir, "animation.json"), "utf8")) as { versions: { status?: string; fixOf?: number }[] }).versions; let n = Number(basename(v).slice(1)); const from = n;
    for (let k = 0; k < 500; k += 1) { const up = all[n - 1]?.fixOf; if (up === undefined || all[up - 1]?.status !== "done" || !existsSync(join(dir, `v${up}`, "layers"))) break; n = up; }
    if (n === from) return file; const L = join(dir, `v${n}`, "layers"), names = readdirSync(L).filter((f) => f.endsWith(".png")).sort(); return names.length === count ? (i) => join(L, names[i]) : file;
  } catch { return file; }
}
/** WHAT HE WEARS ON HIS HEAD - a hat, hair, an antenna - is drawn with lines like his arms. It rides along at the same place of the head, through a good part
 *  of the clip, and does not hang on his body: those lines are marked (3) and are never an arm. */
function headWear(lines: (Lines | null)[], story: HeadStory, R: number): void {
  const G = 0.16, N = 42, hits = new Uint16Array(N * N), loose: (Int32Array | null)[] = new Array(lines.length).fill(null); let seen = 0;
  const cell = (i: number, x: number, y: number, more = 0) => { const h = story.at[i]!, a = -story.face[i] - more, u = (x - 2 * h.x) / R, v = (y - 2 * h.y) / R, p = u * Math.cos(a) - v * Math.sin(a), q = u * Math.sin(a) + v * Math.cos(a), X = Math.floor(p / G) + (N >> 1), Y = Math.floor(q / G) + (N >> 1); return X < 0 || Y < 0 || X >= N || Y >= N ? -1 : Y * N + X; };
  lines.forEach((L, i) => {
    const h = story.at[i]; if (!L || !h) return; seen += 1; const hx = 2 * h.x, hy = 2 * h.y, near: number[] = [], at = new Map<number, number>(); for (let k = 0; k < L.odd.length; k += 1) { const x = L.pts[2 * k], y = L.pts[2 * k + 1]; if (L.odd[k] !== 1 && Math.hypot(x - hx, y - hy) < 3.3 * R) { at.set(y * W + x, near.length); near.push(k); } }
    // (what hangs on his body: everything that can be reached from the lines below the head, on the side of the neck)
    const body = new Uint8Array(near.length), st: number[] = []; near.forEach((k, n) => { const dx = L.pts[2 * k] - hx, dy = L.pts[2 * k + 1] - hy, d = Math.hypot(dx, dy), a = Math.abs(Math.atan2(dy, dx) - story.neck[i]) % (2 * Math.PI); if ((d < 2.2 * R && Math.min(a, 2 * Math.PI - a) < 0.6) || d > 3.1 * R) { body[n] = 1; st.push(n); } });
    while (st.length) { const k = near[st.pop()!], x = L.pts[2 * k], y = L.pts[2 * k + 1]; for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const n = at.get((y + b) * W + x + a); if (n !== undefined && !body[n]) { body[n] = 1; st.push(n); } } }
    const free = Int32Array.from(near.filter((_, n) => !body[n])); loose[i] = free; const own = new Set<number>(); for (const k of free) { const c = cell(i, L.pts[2 * k], L.pts[2 * k + 1]); if (c >= 0) own.add(c); } for (const c of own) hits[c] += 1;
  });
  const most = Math.max(20, 0.28 * seen), worn = new Uint8Array(N * N); let any = 0; for (let c = 0; c < worn.length; c += 1) if (hits[c] >= most) { worn[c] = 1; any += 1; } if (any < 4) return;
  const by = (c: number) => { for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) if (worn[c + b * N + a]) return true; return false; };
  // (on every picture: how the hat sits there - it leans, it lies with him - is the turn at which most of the loose lines are at such places)
  lines.forEach((L, i) => {
    const f = loose[i]; if (!L || !f || f.length < 12) return; let best = 0, turn = 0; for (let t = 0; t < 36; t += 1) { const g = (t > 18 ? t - 36 : t) * (Math.PI / 18); let n = 0; for (let q = 0; q < f.length; q += 2) { const c = cell(i, L.pts[2 * f[q]], L.pts[2 * f[q] + 1], g); if (c > N && c < N * N - N - 1 && by(c)) n += 1; } const v = (2 * n) / f.length - 0.05 * Math.abs(g); if (v > best) { best = v; turn = g; } }
    if (best < 0.4) return; const set = new Map<number, number>(), done = new Uint8Array(f.length); f.forEach((k, n) => set.set(L.pts[2 * k + 1] * W + L.pts[2 * k], n));
    for (let s = 0; s < f.length; s += 1) { if (done[s]) continue; const part = [s]; done[s] = 1; let on = 0; for (let q = 0; q < part.length; q += 1) { const k = f[part[q]], x = L.pts[2 * k], y = L.pts[2 * k + 1], c = cell(i, x, y, turn); if (c > N && c < N * N - N - 1 && by(c)) on += 1; for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const n = set.get((y + b) * W + x + a); if (n !== undefined && !done[n]) { done[n] = 1; part.push(n); } } } if (on >= 0.65 * part.length) for (const p of part) L.odd[f[p]] = 3; }
  });
  // (and where it touches something that leads to his body - the ground he lies on, his own arm: most of the hat seen at its place on the head is the hat)
  lines.forEach((L, i) => {
    const h = story.at[i]; if (!L || !h || L.odd.includes(3)) return; const near: number[] = []; for (let k = 0; k < L.odd.length; k += 1) { const dx = L.pts[2 * k] - 2 * h.x, dy = L.pts[2 * k + 1] - 2 * h.y, d = Math.hypot(dx, dy), a = Math.abs(Math.atan2(dy, dx) - story.neck[i]) % (2 * Math.PI); if (d > 0.95 * R && d < 3.3 * R && Math.min(a, 2 * Math.PI - a) > 0.8) near.push(k); } if (near.length < 12) return;
    let best = 0, turn = 0; for (let t = 0; t < 36; t += 1) { const g = (t > 18 ? t - 36 : t) * (Math.PI / 18), got = new Set<number>(); for (let q = 0; q < near.length; q += 2) { const c = cell(i, L.pts[2 * near[q]], L.pts[2 * near[q] + 1], g); if (c >= 0 && worn[c]) got.add(c); } const v = got.size / any - 0.05 * Math.abs(g); if (v > best) { best = v; turn = g; } }
    if (best < 0.5) return; for (const k of near) { const c = cell(i, L.pts[2 * k], L.pts[2 * k + 1], turn); if (c > N && c < N * N - N - 1 && by(c)) L.odd[k] = 3; }
  });
}
/** every picture of the clip read: its lines and every good way his body could lie on it */
export async function readBody(sharp: SharpLike, file: (i: number) => string, count: number, own: number, pick: HeadPick): Promise<BodyRead | null> {
  const t0 = Date.now(), said: string[] = [], tick = (w: string) => { if (process.env.BODY_DEBUG) said.push(`${w} ${Date.now() - t0}`); };
  const story = await headStory(sharp, file, count, own, pick); if (!story) return null; tick("heads");
  const pool = bodyPool(), H = story.H * 2, R = story.head.r * 2, cols = [story.rim ?? story.colour]   /* (an outlined head: his lines have the outline's colour) */, lines: (Lines | null)[] = new Array(count).fill(null), heads = story.at.map((h) => (h ? ([h.x * 2, h.y * 2, h.r * 2] as const) : null));
  const read = async (i: number) => new Uint8Array(await sharp(file(i)).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer());
  const each = async (n: number, f: (i: number) => Promise<void>) => { let next = 0; await Promise.all(Array.from({ length: pool.size + 2 }, async () => { for (;;) { const i = next; next += 1; if (i >= n) return; await f(i); } })); };
  // the scenery: what each place mostly looks like, from pictures spread over the clip
  const PW = W >> 2, PH = H >> 2, nP = Math.min(15, count), small: Uint8Array[] = await Promise.all(Array.from({ length: nP }, async (_, k) => { const f = await read(Math.floor(((k + 0.5) * count) / nP)), o = new Uint8Array(PW * PH * 3); for (let y = 0; y < PH; y += 1) for (let x = 0; x < PW; x += 1) { const q = 3 * ((4 * y + 2) * W + 4 * x + 2), e = 3 * (y * PW + x); o[e] = f[q]; o[e + 1] = f[q + 1]; o[e + 2] = f[q + 2]; } return o; }));
  const plate = new Uint8Array(PW * PH * 3), vals = new Uint8Array(nP); for (let e = 0; e < plate.length; e += 1) { for (let k = 0; k < nP; k += 1) vals[k] = small[k][e]; plate[e] = vals.sort()[nP >> 1]; }
  // (another camera place - the next clip, a cut: there the scenery is somewhere else. The pictures it does not fit get a scenery of their own)
  const tiny = (f: Uint8Array) => { const o = new Uint8Array(PW * PH * 3); for (let y = 0; y < PH; y += 1) for (let x = 0; x < PW; x += 1) { const q = 3 * ((4 * y + 2) * W + 4 * x + 2), e = 3 * (y * PW + x); o[e] = f[q]; o[e + 1] = f[q + 1]; o[e + 2] = f[q + 2]; } return o; };
  const paper = [0, 1, 2].map((c) => { const n = new Uint32Array(16); for (let e = c; e < plate.length; e += 3) n[plate[e] >> 4] += 1; return n.indexOf(Math.max(...n)) * 16 + 8; }), off = (p: Uint8Array, e: number, q: ArrayLike<number>, d: number) => Math.abs(p[e] - q[d]) + Math.abs(p[e + 1] - q[d + 1]) + Math.abs(p[e + 2] - q[d + 2]);
  const fits = (p: Uint8Array, t: Uint8Array) => { let all = 0, same = 0; for (let e = 0; e < p.length; e += 3) { const a = off(p, e, paper, 0) > 90; if (!a && off(t, e, paper, 0) <= 90) continue; all += 1; if (a && off(p, e, t, e) < 70) same += 1; } return all ? same / all : 1; };
  // (the camera slides along: the same scenery, moved. First roughly with some of its points, then the best few with many)
  // (never by HIM: a man who stands there for most of the clip is in that picture too, and when he goes on it is not the camera that slides. So what lies away from the places he is at must say the same)
  const his = new Int32Array((PW + 1) * (PH + 1)); let men = 0; for (const h of heads) { if (!h) continue; men += 1; const x0 = Math.max(0, Math.round((h[0] - 4 * R) / 4)), x1 = Math.min(PW, Math.round((h[0] + 4 * R) / 4)), y0 = Math.max(0, Math.round((h[1] - 2 * R) / 4)), y1 = Math.min(PH, Math.round((h[1] + 9 * R) / 4)); if (x1 <= x0 || y1 <= y0) continue; his[y0 * (PW + 1) + x0] += 1; his[y0 * (PW + 1) + x1] -= 1; his[y1 * (PW + 1) + x0] -= 1; his[y1 * (PW + 1) + x1] += 1; }
  for (let y = 0; y <= PH; y += 1) for (let x = 1; x <= PW; x += 1) his[y * (PW + 1) + x] += his[y * (PW + 1) + x - 1]; for (let y = 1; y <= PH; y += 1) for (let x = 0; x <= PW; x += 1) his[y * (PW + 1) + x] += his[(y - 1) * (PW + 1) + x];
  const PTS = 480, inks = [new Map<Uint8Array, Int32Array>(), new Map<Uint8Array, Int32Array>()], inkOf = (p: Uint8Array, far = 0) => { let q = inks[far].get(p); if (q) return q; const all: number[] = []; for (let e = 0; e < p.length; e += 3) if (off(p, e, paper, 0) > 90 && (!far || his[((e / 3 / PW) | 0) * (PW + 1) + ((e / 3) % PW)] < 0.3 * men)) all.push(e); const n = Math.min(PTS, all.length); q = new Int32Array(n); for (let k = 0; k < n; k += 1) q[k] = all[Math.floor(((((k * 197) % n) + 0.5) * all.length) / n)]; inks[far].set(p, q); return q; };
  const hit = (p: Uint8Array, t: Uint8Array, x: number, y: number, n: number, far = 0, h: readonly number[] | null = null) => { const q = inkOf(p, far); let in_ = 0, same = 0; for (let k = 0; k < n; k += 1) { const c = q[k] / 3, X = (c % PW) + x, Y = ((c / PW) | 0) + y; if (X < 0 || Y < 0 || X >= PW || Y >= PH || (h && Math.abs(4 * X - h[0]) < 4 * R && 4 * Y > h[1] - 2 * R && 4 * Y < h[1] + 9 * R)) continue; in_ += 1; if (off(p, q[k], t, 3 * (Y * PW + X)) < 70) same += 1; } return in_ > 0.35 * n ? same / in_ : 0; };
  // (a near slide is likelier than a far one: a straight ground looks the same wherever it slides to. Pictures come in order: first near the last answer, the whole search only when that is clearly worse than this scenery usually fits)
  const last = new Map<Uint8Array, { x: number; y: number; top: number; sx: number; sy: number }>(), slide = (p: Uint8Array, t: Uint8Array, h: readonly number[] | null): [number, number] => {
    const n = inkOf(p).length; if (n < 120) return [0, 0]; const now = hit(p, t, 0, 0, n), was = last.get(p) ?? { x: 0, y: 0, top: now, sx: 0, sy: 0 }; was.top = Math.max(was.top, now); last.set(p, was); if (now > 0.9) return [0, 0];
    let b = now + 0.04, at: [number, number] = [0, 0], found = now; const look = (x0: number, x1: number, y0: number, y1: number) => { const top: [number, number, number][] = []; for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const v = hit(p, t, x, y, 110) - 0.0015 * (Math.abs(x) + Math.abs(y)); if (top.length < 8 || v > top[7][0]) { top.push([v, x, y]); top.sort((a, c) => c[0] - a[0]); if (top.length > 8) top.pop(); } } for (const [, x, y] of top) { const h = hit(p, t, x, y, n), v = h - 0.0015 * (Math.abs(x) + Math.abs(y)); if (v > b && h > 0.5) { b = v; at = [x, y]; found = h; } } };
    look(was.x - 4, was.x + 4, was.y - 2, was.y + 2); if (found < 0.82 * was.top) look(-72, 72, -24, 24);
    was.x = at[0]; was.y = at[1]; was.top = Math.max(was.top, found);
    if (at[0] || at[1]) { const m = inkOf(p, 1).length, more = m < 120 ? 0 : hit(p, t, at[0], at[1], m, 1, h) - hit(p, t, 0, 0, m, 1, h), on = (was.sx || was.sy) && Math.abs(at[0] - was.sx) < 9 && Math.abs(at[1] - was.sy) < 5; if (more < (on ? 0.04 : 0.12)) return [0, 0]; was.sx = at[0]; was.sy = at[1]; }   // (going on from a slide that was sure takes less proof)
    return at; };
  const moved = (p: Uint8Array, t: Uint8Array, x: number, y: number) => { if (!x && !y) return p; const o = t.slice(); for (let Y = Math.max(0, y); Y < Math.min(PH, PH + y); Y += 1) { const a = Math.max(0, x), z = Math.min(PW, PW + x); o.set(p.subarray(3 * ((Y - y) * PW + a - x), 3 * ((Y - y) * PW + z - x)), 3 * (Y * PW + a)); } return o; };
  const plates = [plate], of = new Uint8Array(count), slid = new Int8Array(2 * count); let inked = 0; for (let e = 0; e < plate.length; e += 3) if (off(plate, e, paper, 0) > 90) inked += 1;
  if (count > 40 && inked > 0.004 * PW * PH) {
    const pick = Array.from({ length: Math.min(60, Math.ceil(count / 6)) }, (_, k) => Math.floor(((k + 0.5) * count) / Math.min(60, Math.ceil(count / 6)))), some = await Promise.all(pick.map(async (i) => tiny(await read(i))));
    for (let g = 0; g < 4; g += 1) { const left = some.filter((t) => plates.every((p) => fits(p, t) < 0.45)); if (left.length < Math.max(4, 0.06 * some.length)) break; const n = Math.min(15, left.length), p = new Uint8Array(plate.length), v = new Uint8Array(n); for (let e = 0; e < p.length; e += 1) { for (let k = 0; k < n; k += 1) v[k] = left[Math.floor(((k + 0.5) * left.length) / n)][e]; p[e] = v.sort()[n >> 1]; } if (left.filter((t) => fits(p, t) >= 0.45).length < 0.4 * left.length) break; plates.push(p); }
  }
  await each(count, async (i) => { const h = heads[i]; if (!h) return; const f = await read(i); const t = tiny(f); let best = -1, mine: Uint8Array = plates[0]; plates.forEach((p, g) => { const [x, y] = slide(p, t, h), m = moved(p, t, x, y), v = plates.length > 1 ? fits(m, t) : 0; if (v > best + 0.02) { best = v; of[i] = g; slid[2 * i] = x; slid[2 * i + 1] = y; mine = m; } }); lines[i] = ((await pool.run({ kind: "lines", rgb: f, H, colours: cols as number[][], R, head: h, plate: mine })) as Lines | null) ?? linesOf(await read(i), H, cols, R, h, mine); });
  headWear(lines, story, R);
  tick("lines");
  // (lines that stay where they are while HE moves are not him: a floor, a trampoline. When he stands still, his legs do too: those are his. 1 = there
  // most of the time; 2 = also wherever he is - a man who stands on one spot for most of the clip was only at one place: that is surely not him)
  const cw = W >> 2, ch = (H >> 2) + 1, cells = cw * ch, stills = plates.map((_, g) => {
  const spotAt = (i: number) => `${Math.round((heads[i]![0] - 4 * slid[2 * i]) / (1.5 * R))},${Math.round((heads[i]![1] - 4 * slid[2 * i + 1]) / (1.5 * R))}`, spots = new Map<string, number>(); lines.forEach((l, i) => { if (l && heads[i] && of[i] === g) spots.set(spotAt(i), (spots.get(spotAt(i)) ?? 0) + 1); });
  const cnt = new Float32Array(cells), pics = new Uint16Array(cells), box = new Float32Array(cells * 4); for (let c = 0; c < cells; c += 1) { box[4 * c] = box[4 * c + 1] = 1e6; box[4 * c + 2] = box[4 * c + 3] = -1e6; } const seen = spots.size, all = [...spots.values()].reduce((a, b) => a + b, 0);
  lines.forEach((l, i) => { const h = heads[i]; if (!l || !h || of[i] !== g) return; const worth = 1 / spots.get(spotAt(i))!; const s = new Set<number>(), sx = slid[2 * i], sy = slid[2 * i + 1], px = h[0] - 4 * sx, py = h[1] - 4 * sy; for (let k = 0; k < l.pts.length; k += 2) { const X = (l.pts[k] >> 2) - sx, Y = (l.pts[k + 1] >> 2) - sy; if (X >= 0 && Y >= 0 && X < cw && Y < ch) s.add(Y * cw + X); } for (const c of s) { cnt[c] += worth; pics[c] += 1; box[4 * c] = Math.min(box[4 * c], px); box[4 * c + 1] = Math.min(box[4 * c + 1], py); box[4 * c + 2] = Math.max(box[4 * c + 2], px); box[4 * c + 3] = Math.max(box[4 * c + 3], py); } });
  const one = new Uint8Array(cells), still = new Uint8Array(cells); for (let c = 0; c < cells; c += 1) if (pics[c] > 0.5 * all && box[4 * c + 2] - box[4 * c] + box[4 * c + 3] - box[4 * c + 1] > 3 * R) one[c] = cnt[c] > 0.6 * seen ? 2 : 1;
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) still[y * cw + x] = Math.max(still[y * cw + x], one[(y + b) * cw + x + a] ?? 0);
  return still; });
  const stillAt = (i: number) => { const p = stills[of[i]], x = slid[2 * i], y = slid[2 * i + 1]; if (!x && !y) return p; const o = new Uint8Array(cells); for (let Y = Math.max(0, y); Y < Math.min(ch, ch + y); Y += 1) { const a = Math.max(0, x), z = Math.min(cw, cw + x); o.set(p.subarray((Y - y) * cw + a - x, (Y - y) * cw + z - x), Y * cw + a); } return o; };
  const idx = heads.map((h, i) => (h && lines[i] ? i : -1)).filter((i) => i >= 0); if (idx.length < 2) return null;
  // (how long his parts are is learnt on the CLEAREST pictures: of some spread over the clip the ones a usual figure explains best - never a landing, a fold, a blur)
  const try1 = Math.min(21, idx.length), spread = [...new Set(Array.from({ length: try1 }, (_, k) => idx[Math.floor(((k + 0.5) * idx.length) / try1)]))], rough = await Promise.all(spread.map(async (i) => ((await pool.run({ kind: "poses", L: lines[i]!, head: heads[i]!, len: lensOf(USUAL[0], USUAL[1], USUAL[2], USUAL[3]), still: stillAt(i), most: 1, far: 10.5, quick: true })) as Pose[])[0]?.c ?? 60));
  const some = spread.map((i, k) => [i, rough[k]]).sort((p, q) => p[1] - q[1]).slice(0, 9).map((p) => p[0]);
  const len = await learnLens(some.map((i) => ({ L: lines[i]!, head: heads[i]!, still: stillAt(i) })), async (p, l, far, quick) => ((await pool.run({ kind: "poses", L: p.L, head: p.head, len: l, still: (p as { still?: Uint8Array }).still ?? null, most: 1, far, quick })) as Pose[])[0]?.c), poses: Pose[][] = Array.from({ length: count }, () => []);
  tick("lengths");
  await each(idx.length, async (k) => { const i = idx[k]; poses[i] = (await pool.run({ kind: "poses", L: lines[i]!, head: heads[i]!, len, still: stillAt(i), most: 36, floor: true })) as Pose[]; });
  tick("poses"); if (said.length) console.log("body:", said.join(", "), "ms");
  return { H, z: story.z / 2, R, len, story, poses, lines, colour: cols[0], plates, stills, of, slid };
}
export { bodyStory };

// ------------------------------------------------------------------------------------------------------------------------------
type Box = { x: number; y: number; w: number; h: number };
/** a place on the body: on the part from joint a to joint b, t of the way along it */
type Hook = { a: number; b: number; t: number };
const PARTS: readonly (readonly [number, number])[] = [[1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]], TIPS = new Set([5, 7, 9, 11]);
/** where his mark hangs: the nearest place of the body (a hand or a foot inside his mark = that) -> the place and how far off it is, in head sizes */
function hookOf(J: ArrayLike<number>, R: number, box: Box): { hook: Hook; off: number } | null {
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2; let best: Hook | null = null, bd = Infinity, off = Infinity;
  for (const [a, b] of PARTS) for (let k = 0; k <= 20; k += 1) {
    const t = k / 20, x = J[2 * a] + (J[2 * b] - J[2 * a]) * t, y = J[2 * a + 1] + (J[2 * b + 1] - J[2 * a + 1]) * t, e = Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h)), tip = k === 20 && TIPS.has(b);
    const d = e + 0.15 * Math.hypot(x - cx, y - cy) - (tip && e < 0.5 * R ? 0.45 * R : 0); if (d < bd) { bd = d; off = e / R; best = { a, b, t }; }
  }
  return best ? { hook: best, off } : null;
}
const turnOf = (J: ArrayLike<number>, h: Hook) => Math.atan2(J[2 * h.b + 1] - J[2 * h.a + 1], J[2 * h.b] - J[2 * h.a]), spotOf = (J: ArrayLike<number>, h: Hook): [number, number] => [J[2 * h.a] + (J[2 * h.b] - J[2 * h.a]) * h.t, J[2 * h.a + 1] + (J[2 * h.b + 1] - J[2 * h.a + 1]) * h.t];
const wrap = (v: number) => { let a = v % (2 * Math.PI); if (a > Math.PI) a -= 2 * Math.PI; if (a <= -Math.PI) a += 2 * Math.PI; return a; };

export type Figure = { head: Spot; colour: number[]; J: Float64Array | null };
/** every figure on ONE picture: round spots in the picture's main colours (never the paper's) that could be heads, each with the best body it could have (fast; W = 992) */
export async function figuresOn(sharp: SharpLike, file: (i: number) => string, own: number, near: Box, most = 7): Promise<{ z: number; H: number; all: Figure[] }> {
  const meta = await sharp(file(own)).metadata(), z = (meta.width ?? 0) / W; if (!z || !meta.height) return { z: 1, H: 0, all: [] };
  const H = 2 * Math.round(meta.height / (2 * z)), rgb = new Uint8Array(await sharp(file(own)).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer()), out: Figure[] = [], cx = (near.x + near.w / 2) / z, cy = (near.y + near.h / 2) / z;
  await headStory(sharp, file, 1 + own, own, (first, h, _z, spots) => {
    const all = new Map<string, { c: number[]; n: number }>(); for (let q = 0; q < first.length - 2; q += 12) { const c = [first[q], first[q + 1], first[q + 2]], k = c.map((v) => v >> 5).join(), o = all.get(k); if (o) o.n += 1; else all.set(k, { c, n: 1 }); }
    const cols = [...all.values()].sort((a, b) => b.n - a.n), paper = cols[0].c, cand: { s: Spot; c: number[] }[] = [];
    for (const { c: c0, n } of cols.slice(1, 16)) { const c = midOfColour(first, c0); if (n < 8 || Math.abs(c[0] - paper[0]) + Math.abs(c[1] - paper[1]) + Math.abs(c[2] - paper[2]) < 100) continue; for (const s of spots(c, 4)) if (s.round >= 0.58 && s.r < 0.22 * h && !cand.some((o) => Math.hypot(o.s.x - s.x, o.s.y - s.y) < 0.6 * Math.max(o.s.r, s.r))) cand.push({ s, c }); }
    cand.sort((a, b) => b.s.round + 0.08 * Math.log2(b.s.r) - a.s.round - 0.08 * Math.log2(a.s.r));
    for (const { s, c } of cand.slice(0, most)) { const hd = [2 * s.x, 2 * s.y, 2 * s.r] as const; if (Math.hypot(cx - hd[0], cy - hd[1]) > 14 * hd[2]) continue; out.push({ head: s, colour: c, J: posesOn(linesOf(rgb, H, [rimOf(first, h, s, c) ?? c], hd[2], hd), hd, lensOf(USUAL[0], USUAL[1], USUAL[2], USUAL[3]), null, 1)[0]?.J ?? null }); }
    return null;
  });
  return { z, H, all: out };
}
/** his mark on his picture: is it on a head, on a body, or on something else? Looked at on that ONE picture only. */
export async function whatIsThere(sharp: SharpLike, file: (i: number) => string, own: number, at: Box): Promise<{ kind: "head" | "body" | "thing"; head: Spot | null; colour: number[] }> {
  const { z, all } = await figuresOn(sharp, file, own, at), box: Box = { x: at.x / z, y: at.y / z, w: at.w / z, h: at.h / z }, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  let best = Infinity, got: { kind: "head" | "body" | "thing"; head: Spot | null; colour: number[] } = { kind: "thing", head: null, colour: [] };
  for (const f of all) {
    const hx = 2 * f.head.x, hy = 2 * f.head.y, R = 2 * f.head.r, head = Math.hypot(Math.max(box.x - hx, 0, hx - box.x - box.w), Math.max(box.y - hy, 0, hy - box.y - box.h)) / R, mid = Math.hypot(cx - hx, cy - hy) / R, body = f.J ? hookOf(f.J, R, box)?.off ?? 9 : 9;
    // (right at the head - on it or on top of it - is the head; lower down whatever is nearest)
    const above = cy < hy - 0.5 * R && Math.abs(cx - hx) < 1.2 * R, onHead = mid < 1.1 || (above && head < 1.6) || (head < 0.9 && (cy < hy - 0.5 * R || head < body)),   // (a hat may float a little above him)
      d = onHead ? 0.5 * Math.max(0, mid - 1) : body; if (d < best && (onHead || body < 1.4)) { best = d; got = { kind: onHead ? "head" : "body", head: f.head, colour: f.colour }; }
  }
  return got;
}

const read = keep("read bodies", () => new Map<string, Promise<BodyRead | null>>());
/** how much of these parts of him really lies on his lines on that picture (0..1) */
export function seenOn(b: BodyRead, i: number, J: ArrayLike<number>, parts: readonly (readonly [number, number])[]): number {
  const L = b.lines[i], h = b.story.at[i]; if (!L || !h) return 0; let n = 0, on = 0;
  for (const [p, q] of parts) for (let e = 0; e <= 8; e += 1) { const x = J[2 * p] + ((J[2 * q] - J[2 * p]) * e) / 8, y = J[2 * p + 1] + ((J[2 * q + 1] - J[2 * p + 1]) * e) / 8; n += 1; if ((x - 2 * h.x) ** 2 + (y - 2 * h.y) ** 2 < 4.8 * h.r * h.r) { on += 0.5; continue; } const X = x >> 1, Y = y >> 1; if (X < 0 || Y < 0 || X >= W >> 1 || Y >= b.H >> 1) continue; const r = L.dt[Y * (W >> 1) + X]; on += (r & 127) / 2 < 0.22 * b.R ? 1 : r > 127 ? 0.6 : 0; }
  return n ? on / n : 0;
}
/** the clip's reading for this figure, kept (three of them): his next mark or drag - on any picture - is answered at once */
export async function bodyOf(sharp: SharpLike, file: (i: number) => string, count: number, own: number, who: { head: Spot; colour: number[] }, key: string): Promise<BodyRead | null> {
  for (const [k, job] of read) { if (!k.startsWith(`${key}|${count}|`)) continue; const b = await job.catch(() => null), h = b?.story.at[own]; if (b && h && b.poses[own].length && Math.hypot(h.x - who.head.x, h.y - who.head.y) < 0.6 * h.r) return b; }
  const k = `${key}|${count}|${own}|${Math.round(who.head.x)},${Math.round(who.head.y)}`; let job = read.get(k);
  if (!job) { job = readBody(sharp, file, count, own, () => ({ head: who.head, colour: who.colour })); read.set(k, job); for (const o of [...read.keys()].slice(0, -3)) read.delete(o); job.catch(() => read.delete(k)); }
  return job;
}
/** which way his neck leaves the head on every picture (null = not surely seen): a hat turns with it through a flip, also when both arms leave the head on the other side */
export async function necksOf(sharp: SharpLike, file: (i: number) => string, count: number, own: number, who: { head: Spot; colour: number[] }, key: string): Promise<(number | null)[]> {
  const b = await bodyOf(sharp, file, count, own, who, key); if (!b) return [];
  return bodyStory(b.poses, b.R).map((J, i) => (J && seenOn(b, i, J, [[1, 2], [2, 3]]) > 0.6 ? Math.atan2(J[3] - J[1], J[2] - J[0]) : null));
}
/** (Dec 3, Fable's design A) DRAWING ALWAYS ADDS - but paint that runs along an arm, a leg or the body line means that limb: does it? stroke = points of his paint (picture pixels, x y x y).
 *  Nearly all of it lies on ONE limb, and it goes along a good part of it. A belt, a glove, a shoe, a watch do not. */
export function alongLimb(J: ArrayLike<number>, R: number, stroke: ArrayLike<number>, z: number): boolean {
  const n = stroke.length >> 1; if (n < 8) return false;
  for (const limb of [[4, 5, 1], [6, 7, 1], [8, 9, 3], [10, 11, 3], [2, 3, 1]]) {
    const at = [limb[2], limb[0], limb[1]], L = [0, 1].map((k) => Math.hypot(J[2 * at[k + 1]] - J[2 * at[k]], J[2 * at[k + 1] + 1] - J[2 * at[k] + 1])), all = L[0] + L[1]; if (all < R) continue;
    let on = 0; const got = new Uint8Array(24), side: number[] = [];
    for (let j = 0; j < n; j += 1) { const x = stroke[2 * j] / z, y = stroke[2 * j + 1] / z; let best = 1e9, u = 0; for (const k of [0, 1]) { const ax = J[2 * at[k]], ay = J[2 * at[k] + 1], dx = J[2 * at[k + 1]] - ax, dy = J[2 * at[k + 1] + 1] - ay; let t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-6); const over = k === 1 ? 1 + (0.5 * R) / (L[1] || 1) : 1; t = t < 0 ? 0 : t > over ? over : t; const d = Math.hypot(ax + t * dx - x, ay + t * dy - y); if (d < best) { best = d; u = ((k ? L[0] : 0) + Math.min(1, t) * L[k]) / all; } } if (best < 0.42 * R) { on += 1; got[Math.min(23, Math.floor(24 * u))] = 1; } side.push(best); }
    side.sort((a, b) => a - b); const long = got.reduce((a, b) => a + b, 0) / 24;
    if (on >= 0.86 * n && long >= 0.42 && side[side.length >> 1] < 0.26 * R) return true;
  }
  return false;
}
/** ... asked of every way his body may be on that picture */
export async function strokeOnLimb(sharp: SharpLike, file: (i: number) => string, count: number, own: number, who: { head: Spot; colour: number[] }, key: string, stroke: ArrayLike<number>): Promise<boolean> {
  // (a quick look at his one picture first: paint that does not even lie near his body needs no reading of the whole clip)
  { const n = stroke.length >> 1; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let j = 0; j < n; j += 1) { x0 = Math.min(x0, stroke[2 * j]); x1 = Math.max(x1, stroke[2 * j]); y0 = Math.min(y0, stroke[2 * j + 1]); y1 = Math.max(y1, stroke[2 * j + 1]); }
    const { z, all } = await figuresOn(sharp, file, own, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }), f = all.find((g) => Math.hypot(g.head.x - who.head.x, g.head.y - who.head.y) < 2), J = f?.J, R = 2 * who.head.r; if (!J) return false;
    let on = 0; for (let j = 0; j < n; j += 1) { const x = stroke[2 * j] / z, y = stroke[2 * j + 1] / z; if ([[1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]].some(([a, b]) => { const dx = J[2 * b] - J[2 * a], dy = J[2 * b + 1] - J[2 * a + 1]; let t = ((x - J[2 * a]) * dx + (y - J[2 * a + 1]) * dy) / (dx * dx + dy * dy + 1e-6); t = t < 0 ? 0 : t > 1.2 ? 1.2 : t; return (J[2 * a] + t * dx - x) ** 2 + (J[2 * a + 1] + t * dy - y) ** 2 < (0.8 * R) ** 2; })) on += 1; } if (on < 0.6 * n) return false; }
  const b = await bodyOf(sharp, file, count, own, who, key); if (!b || !b.poses[own]?.length) return false;
  const mine = bodyStory(b.poses, b.R)[own], c0 = b.poses[own][0].c; return [mine, ...b.poses[own].filter((p) => p.c < c0 + 6).slice(0, 3).map((p) => p.J)].some((J) => J && alongLimb(J, b.R, stroke, b.z));
}
/** the figure of this clip, if one is read (or being read): the scenery is measured without him */
export async function whoIsRead(count: number, key: string, wait = 8000): Promise<{ wide: number; R: number; J: (i: number) => ArrayLike<number> | null } | null> {
  for (const [k, job] of read) { if (!k.startsWith(`${key}|${count}|`)) continue; const b = await Promise.race([job.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), wait))]); if (!b) continue; const st = bodyStory(b.poses, b.R); return { wide: W, R: b.R, J: (i) => st[i] }; }
  return null;
}
/** Multi-Frame was turned on: the figure in the clip is read ahead, so his first mark has (almost) nothing to wait for */
export async function bodyAhead(sharp: SharpLike, file: (i: number) => string, count: number, key: string): Promise<void> {
  if ([...read.keys()].some((k) => k.startsWith(`${key}|${count}|`))) return;
  const meta = await sharp(file(0)).metadata(), all: Box = { x: 0, y: 0, w: meta.width ?? 0, h: meta.height ?? 0 };
  // (only a really round head: a joint of a robot arm, a ball, a wheel read ahead costs him twice the wait. A clear line at its neck is better, but a bag may hide that)
  let none: { i: number; g: Figure } | null = null;
  for (const i of [0, Math.floor(count / 3), Math.floor(count / 2)]) {
    const { all: f } = await figuresOn(sharp, file, i, all, 4), good = f.filter((g) => g.J && g.head.round >= 0.8).sort((a, b) => b.head.r - a.head.r), best = good.find((g) => g.head.lines.some(([, far]) => far > 1));
    if (good.length && (!none || good[0].head.r > 1.3 * none.g.head.r)) none = { i, g: good[0] }; if (!best || best.head.r < 0.6 * good[0].head.r) continue;   // (small round things beside a big one are joints, wheels, fists)
    await bodyOf(sharp, file, count, i, best, key); return;
  }
  if (none) await bodyOf(sharp, file, count, none.i, none.g, key);
}
/** Where his mark (its box on picture `own`, picture pixels) goes on every picture when it rides on the BODY of the head `head`:
 *  [picture, dx, dy, turned in degrees, times bigger] (times bigger 0 = another scene, not there). set = the places he set himself, the same numbers.
 *  Pictures where that part of the body is not surely seen are left out. key = the clip's own name (the reading is kept, so his next drag is answered at once). */
export async function bodyGuide(sharp: SharpLike, file: (i: number) => string, count: number, own: number, at: Box, who: { head: Spot; colour: number[] }, set: readonly (readonly number[])[], key: string): Promise<number[][]> {
  const b = await bodyOf(sharp, file, count, own, who, key); if (!b || !b.poses[own]?.length) return [];
  const { R, z } = b, box: Box = { x: at.x / z, y: at.y / z, w: at.w / z, h: at.h / z }, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  // on his own picture: the pose of the story, and if no part of it is near his mark, the best pose that has one there
  let mine = bodyStory(b.poses, R)[own], got = mine ? hookOf(mine, R, box) : null;
  if (!got || got.off > 0.5) for (const p of b.poses[own]) { const g = hookOf(p.J, R, box); if (g && (!got || g.off + 0.06 * (p.c - b.poses[own][0].c) < got.off - 0.2)) { got = g; mine = p.J; } }
  if (!got || !mine || got.off > 1.6) return [];
  // (a foot that stands on the ground is read in the MIDDLE of the ground's line, one in the air at its own end: the same place on the shoe for both)
  const spot = (J: ArrayLike<number>, i: number, h: Hook = got!.hook): [number, number] => { const p = spotOf(J, h), L = b.lines[i]; if (h.t < 1 || h.b < 8 || !L) return p; const l = Math.hypot(J[2 * h.b] - J[2 * h.a], J[2 * h.b + 1] - J[2 * h.a + 1]) + 1e-6; for (let k = 0; k < L.odd.length; k += 1) if (L.odd[k] === 1 && Math.abs(L.pts[2 * k] - p[0]) < 0.4 * R && Math.abs(L.pts[2 * k + 1] - p[1]) < 0.2 * R) return [p[0] - ((J[2 * h.b] - J[2 * h.a]) / l) * 1.2 * L.lw, p[1] - ((J[2 * h.b + 1] - J[2 * h.a + 1]) / l) * 1.2 * L.lw]; return p; };
  const hook = got.hook, [ox, oy] = spot(mine, own), t0 = turnOf(mine, hook), r0 = b.story.at[own]?.r ?? b.story.head.r, u = cx - ox, v = cy - oy;
  const size = (i: number) => { const r = b.story.at[i]?.r ?? r0, s = r / r0; return Math.abs(s - 1) < 0.08 ? 1 : s; }, put = (J: ArrayLike<number>, i: number, t = wrap(turnOf(J, hook) - t0)) => { const [x, y] = spot(J, i), s = size(i); return [x + (Math.cos(t) * u - Math.sin(t) * v) * s, y + (Math.sin(t) * u + Math.cos(t) * v) * s]; };
  // his own picture and every place he set are facts: the story is told again with them (that is what keeps the two arms apart)
  const pins = new Map<number, (J: Float64Array) => number>(), fact = (i: number, x: number, y: number) => pins.set(i, (J) => { const p = put(J, i); return 12 * Math.min(9, (4 * ((p[0] - x) ** 2 + (p[1] - y) ** 2)) / (R * R)); });
  { const m = mine; pins.set(own, (J) => { let d = 0; for (let j = 2; j < 24; j += 2) d = Math.max(d, Math.hypot(J[j] - m[j], J[j + 1] - m[j + 1])); return 12 * Math.min(9, (4 * d * d) / (R * R)); }); }
  // (no way his body could lie there has that part at his place - squashed, half hidden: then it says nothing about the rest of the story)
  const twin = (j: number) => (j < 4 ? j : j < 8 ? (j + 2 < 8 ? j + 2 : j - 2) : j + 2 < 12 ? j + 2 : j - 2), other: Hook = { a: twin(hook.a), b: twin(hook.b), t: hook.t };
  const could = (q: readonly number[]) => { const g = size(q[0]), t = (q[3] * Math.PI) / 180, x = cx + q[1] / z - (Math.cos(t) * u - Math.sin(t) * v) * g, y = cy + q[2] / z - (Math.sin(t) * u + Math.cos(t) * v) * g; return b.poses[q[0]].some((p) => [hook, other].some((h) => { const [a, c] = spot(p.J, q[0], h); return Math.hypot(a - x, c - y) < 0.8 * R; })); };
  for (const q of set) if (q[0] !== own && b.poses[q[0]]?.length && could(q)) fact(q[0], cx + q[1] / z, cy + q[2] / z);
  const st = bodyStory(b.poses, R, pins);
  if (process.env.BODY_DEBUG) (globalThis as { bodyLast?: unknown }).bodyLast = { st, hook, R };
  // is that part of him really seen there?
  const chain: [number, number][] = hook.a >= 4 ? [[hook.a < 8 ? 1 : 3, hook.a], [hook.a, hook.b]] : [[hook.a, hook.b]];
  const seen = (J: Float64Array, i: number) => seenOn(b, i, J, chain);
  const turn: number[] = new Array(count).fill(NaN), pos: ([number, number] | null)[] = new Array(count).fill(null);
  st.forEach((J, i) => { if (!J || (i !== own && seen(J, i) < 0.55)) return; pos[i] = spot(J, i); turn[i] = turnOf(J, hook); });
  // HE CORRECTED A PICTURE: the pictures around it that make the very SAME mistake (that part was read at the same place of the body) are corrected with it,
  // from his place outwards. It ends where the story agrees with him, where the old reading was something else, or at another place he set.
  if (set.length) {
    const first = bodyStory(b.poses, R, new Map([...pins].filter(([i]) => i === own))), told = new Set([own, ...set.map((q) => q[0])]), near = (p: readonly number[], x: number, y: number, r: number) => Math.hypot(p[0] - x, p[1] - y) < r * R;
    const root = hook.a >= 4 ? (hook.a < 8 ? 1 : 3) : 0, hold = (i: number): [number, number] | null => { const A = st[i], h = b.story.at[i]; return A ? [A[2 * root], A[2 * root + 1]] : h ? [2 * h.x, 2 * h.y] : null; };
    for (const q of set) {
      const k = q[0], J = first[k], at0 = hold(k); if (k === own || !q[4] || !at0) continue;
      const t = (q[3] * Math.PI) / 180, g = size(k), want = [cx + q[1] / z - (Math.cos(t) * u - Math.sin(t) * v) * g, cy + q[2] / z - (Math.sin(t) * u + Math.cos(t) * v) * g], old = J && seen(J, k) >= 0.55 ? spot(J, k) : null; if (old && near(old, want[0], want[1], 0.6)) continue;
      for (const d of [-1, 1]) for (let n = 1, i = k + d; n <= (old ? 12 : 3) && i >= 0 && i < count && !told.has(i); n += 1, i += d) {
        const a = hold(i); if (!a) break; const mx = a[0] - at0[0], my = a[1] - at0[1], p = pos[i], I = first[i], was = I && seen(I, i) >= 0.55 ? spot(I, i) : null; if (p && near(p, want[0] + mx, want[1] + my, 0.6)) break;
        if (old ? !was || !near(was, old[0] + mx, old[1] + my, 0.3 + 0.05 * n) : was) break; pos[i] = [want[0] + mx, want[1] + my]; turn[i] = wrap(t0 + t);
      }
    }
  }
  // (a little shake of the reading is taken out where he hardly moves; a fast swing stays as it is)
  const out: number[][] = [];
  for (let i = 0; i < count; i += 1) {
    const p = pos[i]; if (!p || i === own) continue; let x = 3 * p[0], y = 3 * p[1], c = 3 * Math.cos(turn[i]), s = 3 * Math.sin(turn[i]), w = 3;
    for (const [d, e] of [[-1, 2], [1, 2], [-2, 1], [2, 1]] as const) { const q = pos[i + d]; if (!q || Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.22 * R || Math.abs(wrap(turn[i + d] - turn[i])) > 0.25) continue; x += e * q[0]; y += e * q[1]; c += e * Math.cos(turn[i + d]); s += e * Math.sin(turn[i + d]); w += e; }
    const t = wrap(Math.atan2(s, c) - t0), g = size(i), X = x / w + (Math.cos(t) * u - Math.sin(t) * v) * g, Y = y / w + (Math.sin(t) * u + Math.cos(t) * v) * g;
    out.push([i, Math.round((X - cx) * z), Math.round((Y - cy) * z), Math.round((t * 1800) / Math.PI) / 10, Math.round(g * 1000) / 1000]);
  }
  for (const i of notThere(b.story)) if (!pos[i]) out.push([i, 0, 0, 0, 0]);
  return out;
}
