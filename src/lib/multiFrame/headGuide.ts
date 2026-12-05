import { acrossOf, bandsOf, spinPictures } from "./spinAcross.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
// (Dec 2, Oliver: "a simple way ... apply it to the frames that need it") THE HEAD HELPER: something he adds on or near a head (a hat, eyes,
// hair) rides on that head. No AI and nothing is followed from picture to picture: on EVERY picture the round spots of the head's colour are
// found, then ONE smooth path through the whole clip is picked ("not there" allowed). The neck gives the turn.
export type SharpLike = (input: string) => { metadata(): Promise<{ width?: number; height?: number }>; flatten(o: { background: string }): { resize(w: number, h: number, o: { kernel: "linear"; fit: "fill" }): { removeAlpha(): { raw(): { toBuffer(): Promise<Buffer> } } } } };
export type Spot = { x: number; y: number; r: number; round: number; lines: [number, number][] };
const W = 496, TOL = 100;

/** (Dec 3, a black man before a dark cave wall: head and wall were "one colour") how far a colour may be off and still be HIS: less where a big part of the
 *  picture has nearly his colour. Nearly every clip: TOL, as always. */
export function nearOf(rgb: Uint8Array, c: readonly number[]): number {
  const n = new Float32Array(4096), step = 5, all = rgb.length / 3 / step; for (let q = 0; q < rgb.length - 2; q += 3 * step) n[((rgb[q] >> 4) << 8) | ((rgb[q + 1] >> 4) << 4) | (rgb[q + 2] >> 4)] += 1;
  let least = 1e9; for (let k = 0; k < 4096; k += 1) if (n[k] > 0.05 * all && (k >> 8) + ((k >> 4) & 15) + (k & 15) < 21) { const d = Math.abs(((k >> 8) & 15) * 16 + 8 - c[0]) + Math.abs(((k >> 4) & 15) * 16 + 8 - c[1]) + Math.abs((k & 15) * 16 + 8 - c[2]); if (d > 60 && d < least) least = d; }
  return least < 160 ? Math.min(TOL, 0.6 * least) : TOL;
}
/** ... and then the middle of that colour counts, not the first pixel of it that came along (a dark crack in the wall) */
export function midOfColour(rgb: Uint8Array, c: readonly number[]): number[] {
  if (nearOf(rgb, c) >= TOL) return [...c]; const n = new Map<number, number>(); for (let q = 0; q < rgb.length - 2; q += 6) { if (rgb[q] >> 5 !== c[0] >> 5 || rgb[q + 1] >> 5 !== c[1] >> 5 || rgb[q + 2] >> 5 !== c[2] >> 5) continue; const k = ((rgb[q] >> 2) << 12) | ((rgb[q + 1] >> 2) << 6) | (rgb[q + 2] >> 2); n.set(k, (n.get(k) ?? 0) + 1); }
  let top = 0, k = -1; for (const [v, m] of n) if (m > top) { top = m; k = v; } return k < 0 ? [...c] : [((k >> 12) & 63) * 4 + 1, ((k >> 6) & 63) * 4 + 1, (k & 63) * 4 + 1];
}
function roundSpots(rgb: Uint8Array, H: number, c: readonly number[], least: number, hole = 1.1 * Math.PI * least * least, rim: readonly number[] | null = null, like = 0, near = nearOf(rgb, c)): Spot[] {
  const D = new Float32Array(W * H), on = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && D[y * W + x] > 0, d2 = Math.SQRT2;
  // (a head with an outline: the neck has the outline's colour, not the head's)
  const line = (x: number, y: number) => on(x, y) || (rim !== null && x >= 0 && y >= 0 && x < W && y < H && Math.abs(rgb[3 * (y * W + x)] - rim[0]) + Math.abs(rgb[3 * (y * W + x) + 1] - rim[1]) + Math.abs(rgb[3 * (y * W + x) + 2] - rim[2]) < 0.45 * TOL);
  for (let q = 0; q < W * H; q += 1) D[q] = Math.abs(rgb[3 * q] - c[0]) + Math.abs(rgb[3 * q + 1] - c[1]) + Math.abs(rgb[3 * q + 2] - c[2]) < near ? 1e6 : 0;
  // (eyes or a mouth rubbed or drawn into a head: small holes inside the colour count as the head)
  const seenAt = new Uint8Array(W * H), most = Math.max(60, hole), st: number[] = [];
  for (let q0 = 0; q0 < W * H; q0 += 1) {
    if (D[q0] || seenAt[q0]) continue;
    const part: number[] = []; let edge = false; st.push(q0); seenAt[q0] = 1;
    while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; if (part.length <= most) part.push(q); if (!x || !y || x === W - 1 || y === H - 1) edge = true; for (const n of [x ? q - 1 : -1, x < W - 1 ? q + 1 : -1, y ? q - W : -1, y < H - 1 ? q + W : -1]) if (n >= 0 && !D[n] && !seenAt[n]) { seenAt[n] = 1; st.push(n); } }
    if (!edge && part.length <= most) for (const q of part) D[q] = 1e6;
  }
  // how far every pixel of the colour is from the edge of its patch
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (D[q]) D[q] = Math.min(D[q], (x ? D[q - 1] : 0) + 1, (y ? D[q - W] : 0) + 1, (x && y ? D[q - W - 1] : 0) + d2, (y && x < W - 1 ? D[q - W + 1] : 0) + d2); }
  for (let y = H - 1; y >= 0; y -= 1) for (let x = W - 1; x >= 0; x -= 1) { const q = y * W + x; if (D[q]) D[q] = Math.min(D[q], (x < W - 1 ? D[q + 1] : 0) + 1, (y < H - 1 ? D[q + W] : 0) + 1, (x < W - 1 && y < H - 1 ? D[q + W + 1] : 0) + d2, (y < H - 1 && x ? D[q + W - 1] : 0) + d2); }
  // the lines that leave a spot (the neck is one of them): the angle, and how far out it goes on
  const linesAt = (x: number, y: number, r: number): [number, number][] => {
    const N = 60, hit = Array.from({ length: N }, (_, k) => line(Math.round(x + 1.42 * r * Math.cos((k * 2 * Math.PI) / N)), Math.round(y + 1.42 * r * Math.sin((k * 2 * Math.PI) / N)))), s0 = hit.indexOf(false), lines: [number, number][] = []; let run: number[] = [];
    if (s0 >= 0) for (let k = 1; k <= N; k += 1) { if (hit[(s0 + k) % N]) { run.push(s0 + k); continue; } if (run.length) { const a = ((run[0] + run[run.length - 1]) * Math.PI) / N; let far = 0; for (const m of [1.65, 1.9, 2.2]) if ([-0.25, 0, 0.25].some((e) => line(Math.round(x + m * r * Math.cos(a + e)), Math.round(y + m * r * Math.sin(a + e))))) far += 1; if (run.length <= 18 && far) lines.push([a, far]); run = []; } }
    return lines;
  };
  const tops: [number, number, number][] = [];
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const v = D[y * W + x]; if (v < least) continue; let top = true; for (let b = -1; b <= 1 && top; b += 1) for (let a = -1; a <= 1; a += 1) if (D[(y + b) * W + x + a] > v) { top = false; break; } if (top) tops.push([x, y, v]); }
  tops.sort((a, b) => b[2] - a[2]);
  const out: Spot[] = [];
  for (const [x, y, r] of tops) {
    if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 0.8 * o.r)) continue;
    let free = 0; for (let k = 0; k < 24; k += 1) { const a = (k * Math.PI) / 12; if (!on(Math.round(x + 1.22 * r * Math.cos(a)), Math.round(y + 1.22 * r * Math.sin(a)))) free += 1; }
    const round = free / 24; if (round < 0.4) continue;
    out.push({ x, y, r, round, lines: linesAt(x, y, r) }); if (out.length >= 12) break;
  }
  // (an eye right at the edge of a head, a hand in front of it: then it is no whole circle any more. like = how big HIS head is: when nothing good of that
  // size was found, a disc of that size that is mostly his colour and free nearly all round is looked for)
  if (like > 5 && !out.some((o) => o.round >= 0.7 && Math.abs(Math.log(o.r / like)) < 0.2)) {
    const ang = Array.from({ length: 24 }, (_, k) => [Math.cos((k * Math.PI) / 12), Math.sin((k * Math.PI) / 12)]), all: [number, number, number, number, number][] = [], st2 = Math.max(1, Math.round(like / 8));
    // (what lies outside the page can't be seen: only the rest is counted, when it is at least half)
    const look = (x: number, y: number, r: number, m: number): [number, number] => { let n = 0, hit = 0; for (let k = 0; k < 24; k += 1) { const X = Math.round(x + m * r * ang[k][0]), Y = Math.round(y + m * r * ang[k][1]); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; n += 1; if (on(X, Y)) hit += 1; } return [n, hit]; };
    for (const r of [0.88 * like, like, 1.12 * like]) for (let y = Math.round(-0.35 * r); y < H + 0.35 * r; y += st2) for (let x = Math.round(-0.35 * r); x < W + 0.35 * r; x += st2) {
      const [n0, h0] = look(x, y, r, 0.45); if (n0 < 8 || h0 < 0.6 * n0) continue; const [n1, h1] = look(x, y, r, 0.88), [n2, h2] = look(x, y, r, 1.2); if (n1 < 11 || n2 < 10) continue;
      const full = h0 / n0, edge = h1 / n1, free = 1 - h2 / n2; if (edge < 0.62 || free < (full > 0.9 && edge > 0.9 ? 0.5 : 0.66)) continue; all.push([x, y, r, full + edge + free - 0.2 * (1 - n2 / 24), Math.min(free, 0.5 * (full + edge) + 0.1)]);
    }
    all.sort((p, q) => q[3] - p[3]); for (const [x, y, r, , round] of all) { if (out.some((o) => Math.hypot(o.x - x, o.y - y) < 0.5 * r && o.round >= 0.6)) continue; const near = out.findIndex((o) => Math.hypot(o.x - x, o.y - y) < 0.8 * r); if (near >= 0 && out[near].r >= 0.85 * like) continue; if (out.filter((o) => Math.abs(o.r - r) < 1e-6).length >= 3) break; out.push({ x, y, r, round, lines: linesAt(x, y, r) }); }
  }
  return out;
}
// a face stays level while he leans, lies flat when he lies, and is upside down on his head: people rest in those four. Only while he really
// spins (fast) does it turn along with the neck
const faceOf = (neck: number, fast: boolean): number => {
  let f = (neck - Math.PI / 2) % (2 * Math.PI); if (f > Math.PI) f -= 2 * Math.PI; if (f <= -Math.PI) f += 2 * Math.PI;
  const a = Math.abs(f), q = Math.PI / 2, g = a < 0.7 ? 0 : a > 2.64 ? Math.PI : fast ? (Math.PI * (a - 0.7)) / 1.94 : a < 0.83 ? 0 : a < 2.31 ? q : Math.PI;
  return f < 0 ? -g : g;
};
/** The outline colour of a head (null = it has none): the colour right round it, when that is not simply what is behind him. */
export function rimOf(rgb: Uint8Array, H: number, s: { x: number; y: number; r: number }, c: readonly number[]): number[] | null {
  const ring = (m: number) => { const got: number[][] = []; for (let k = 0; k < 48; k += 1) { const x = Math.round(s.x + m * s.r * Math.cos((k * Math.PI) / 24)), y = Math.round(s.y + m * s.r * Math.sin((k * Math.PI) / 24)); if (x >= 0 && y >= 0 && x < W && y < H) got.push([0, 1, 2].map((e) => rgb[3 * (y * W + x) + e])); } return got; };
  const off = (a: readonly number[], b: readonly number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]), mid = (g: number[][]) => [0, 1, 2].map((e) => g.map((v) => v[e]).sort((a, b) => a - b)[g.length >> 1] ?? 255), back = mid(ring(1.5));
  for (const m of [1.06, 1.12, 1.18, 1.25]) { const g = ring(m), v = mid(g); if (g.length >= 30 && off(v, back) > TOL && off(v, c) > TOL && g.filter((e) => off(e, v) < TOL / 2).length >= 0.6 * g.length) return v; }
  return null;
}

/** the colours of a picture, roughly: how much of it is each one (a pan or a move hardly changes this, another scene does) */
function coloursOf(rgb: Uint8Array): Float32Array { const n = new Float32Array(512), step = 5; for (let q = 0; q < rgb.length - 2; q += 3 * step) n[((rgb[q] >> 5) << 6) | ((rgb[q + 1] >> 5) << 3) | (rgb[q + 2] >> 5)] += (3 * step) / rgb.length; return n; }
const otherScene = (a: Float32Array, b: Float32Array) => { let d = 0; for (let k = 0; k < 512; k += 1) d += Math.abs(a[k] - b[k]); return d / 2 > 0.12; };

/** one story of a head through the whole clip: where it is on every picture (null = not there), its colour and outline, its neck and its turn. All in pictures W = 496 wide. */
export type HeadStory = { H: number; z: number; head: Spot; colour: number[]; rim: number[] | null; at: (Spot | null)[]; neck: number[]; face: number[]; scene: Float32Array[] };
export type HeadPick = (first: Uint8Array, H: number, z: number, spots: (c: readonly number[], least: number) => Spot[]) => { head: Spot; colour: number[] } | null;
export async function headStory(sharp: SharpLike, file: (i: number) => string, count: number, own: number, pick: HeadPick, necks: readonly (number | null)[] = []): Promise<HeadStory | null> {
  const meta = await sharp(file(own)).metadata(), z = (meta.width ?? 0) / W; if (!z || !meta.height || own < 0 || own >= count) return null;
  const H = Math.round(meta.height / z), read = async (i: number) => new Uint8Array(await sharp(file(i)).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer());
  const first = await read(own), got = pick(first, H, z, (c, least) => roundSpots(first, H, c, least, 320)); if (!got) return null;
  const { head, colour } = got;
  const R = head.r, rim = rimOf(first, H, head, colour), close = nearOf(first, colour), C: Spot[][] = new Array(count), scene: Float32Array[] = new Array(count); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const rgb = i === own ? first : await read(i); scene[i] = coloursOf(rgb); C[i] = i === own ? [(rim ? roundSpots(first, H, colour, 4, 320, rim).find((s) => Math.hypot(s.x - head.x, s.y - head.y) < 2) : null) ?? head] : roundSpots(rgb, H, colour, 0.5 * R, undefined, rim, R, close); } }));
  // one path: smooth in place and size, "not there" allowed
  const self = (s: Spot) => (Math.abs(Math.log(s.r / R)) < 0.12 ? 2.4 : 5) * (1 - s.round) + 2 * Math.max(0, Math.abs(Math.log(s.r / R)) - 0.25)   /* (exactly his head's size: arms round it don't speak against it) */, step = (a: Spot, b: Spot) => { const d = Math.hypot(a.x - b.x, a.y - b.y) / (0.5 * (a.r + b.r)); return Math.min(9, 0.7 * d * d) + Math.min(6, (Math.log(a.r / b.r) / 0.09) ** 2); };
  const from: number[][] = []; let prev: number[] | null = null;
  for (let i = 0; i < count; i += 1) { const cost: number[] = [], back: number[] = []; for (let j = 0; j <= C[i].length; j += 1) { const none = j === C[i].length; let best = prev ? Infinity : 0, w = -1; if (prev) for (let p = 0; p < prev.length; p += 1) { const was = p === prev.length - 1, t = none ? (was ? 0 : 4) : was ? 4 : step(C[i - 1][p], C[i][j]); if (prev[p] + t < best) { best = prev[p] + t; w = p; } } cost.push(best + (none ? (i === own ? 1e6 : 1.5) : self(C[i][j]))); back.push(w); } from.push(back); prev = cost; }
  const at: (Spot | null)[] = new Array(count).fill(null); let j = prev!.indexOf(Math.min(...prev!)); for (let i = count - 1; i >= 0; i -= 1) { at[i] = C[i][j] ?? null; j = from[i][j]; }
  // the neck: ONE smooth turn through the whole clip that agrees with as many of the lines that leave the head as it can. A stub (a strap, a
  // shoulder) on some pictures can't pull it away, and where no neck is seen it goes on from what is known before and after
  const apart = (a: number, b: number) => { const d = Math.abs(a - b) % (2 * Math.PI); return Math.min(d, 2 * Math.PI - d); }, B = 72, V = 10, N = 2 * V + 1, angle = (b: number) => (b * 2 * Math.PI) / B;
  // (a turn has a SPEED: in a flip it is fast, but it changes slowly from one picture to the next. State = where the neck points x how fast it turns, 5 degrees a step)
  let run = new Float64Array(B * N).fill(0), seenNeck = 0; const back: Int8Array[] = [];
  at.forEach((s, i) => {
    const known = necks[i] ?? null, c: [number, number][] = known === null ? s?.lines ?? [] : [[known, 3]], now = new Float64Array(B * N)   /* (the body was read: it knows the neck) */, w = new Int8Array(B * N), say = new Float64Array(B); if (c.some(([, far]) => far > 1)) seenNeck += 1;
    for (let b = 0; b < B; b += 1) { let v = 0; for (const [a, far] of c) v = Math.max(v, (far > 1 ? 1.2 * far : 0.4) * Math.exp(-((apart(a, angle(b)) / 0.16) ** 2))); say[b] = -v + (c.length ? 0.4 * (1 - Math.sin(angle(b))) : 0); }
    for (let b = 0; b < B; b += 1) for (let v = -V; v <= V; v += 1) { const from = (b - v + B) % B; let best = Infinity, k = 0; for (let u = Math.max(-V, v - 4); u <= Math.min(V, v + 4); u += 1) { const x = run[from * N + u + V] + 0.11 * (v - u) ** 2; if (x < best) { best = x; k = u; } } now[b * N + v + V] = best + 0.014 * v * v + say[b]; w[b * N + v + V] = k; }
    back.push(w); run = now;
  });
  const neck = new Array<number>(count).fill(Math.PI / 2); { let k = 0; for (let q = 1; q < run.length; q += 1) if (run[q] < run[k]) k = q; let b = Math.floor(k / N), v = (k % N) - V; for (let i = count - 1; i >= 0; i -= 1) { neck[i] = angle(b); const u = back[i][b * N + v + V]; b = (b - v + B) % B; v = u; } }
  // (the neck is hardly ever seen = nothing is known about his turn: everything stays upright)
  const known = seenNeck >= 0.15 * at.filter(Boolean).length, held = known ? neck : neck.map(() => Math.PI / 2), raw = held.map((v, i) => faceOf(v, apart(held[Math.min(count - 1, i + 3)], held[Math.max(0, i - 3)]) > 0.85));
  // (a short lean that never gets near lying down is only a lean: level)
  for (let i = 0; i < count; i += 1) { if (!raw[i]) continue; let e = i, top = 0; while (e < count && raw[e]) { top = Math.max(top, apart(held[e], Math.PI / 2)); e += 1; } if (e - i < 30 && top < 1.2) for (let q = i; q < e; q += 1) raw[q] = 0; i = e; }
  const face = raw.map((_, i) => { let x = 0, y = 0; for (let e = -2; e <= 2; e += 1) { const v = raw[Math.max(0, Math.min(count - 1, i + e))], w = 3 - Math.abs(e); x += w * Math.cos(v); y += w * Math.sin(v); } return Math.hypot(x, y) < 0.5 ? raw[i] : Math.atan2(y, x); });
  return { H, z, head, colour, rim, at, neck: held, face, scene };
}

/** the pictures of another scene (an X-ray between two cuts): not found, and it looks different from where it was last found and is found next */
export function notThere({ at, scene }: HeadStory): number[] {
  const count = at.length, out: number[] = [];
  for (let i = 0; i < count; i += 1) { if (at[i]) continue; let a = i, b = i; while (a >= 0 && !at[a]) a -= 1; while (b < count && !at[b]) b += 1; if ((a < 0 || otherScene(scene[i], scene[a])) && (b >= count || otherScene(scene[i], scene[b]))) out.push(i); }
  return out;
}

/** Where a mark (its box on picture `own`, picture pixels) goes on every picture when it rides on the head next to it:
 *  [picture, dx, dy, turned in degrees, times bigger]; times bigger 0 = another scene (an X-ray picture between two cuts): it is NOT there. Pictures where the head is not found are left out; no head near the mark = []. */
export async function headGuide(sharp: SharpLike, file: (i: number) => string, count: number, own: number, box: { x: number; y: number; w: number; h: number }, necks: readonly (number | null)[] = []): Promise<number[][]> {
  let mx = 0, my = 0;
  const story = await headStory(sharp, file, count, own, (first, H, z, spots) => {
    mx = (box.x + box.w / 2) / z; my = (box.y + box.h / 2) / z; const half = Math.max(box.w, box.h) / (2 * z), look = Math.max(24, 3 * half);
    // the head next to the mark: the ROUNDEST spot close to it, in one of the colours there (a patch of sky is bigger than a head, never rounder)
    const seen = new Map<string, { c: number[]; n: number }>();
    for (let y = Math.max(0, Math.round(my - look)); y < Math.min(H, my + look); y += 2) for (let x = Math.max(0, Math.round(mx - look)); x < Math.min(W, mx + look); x += 2) { const q = 3 * (y * W + x), c = [first[q], first[q + 1], first[q + 2]]; if (c[0] + c[1] + c[2] > 700) continue; const k = c.map((v) => v >> 5).join(), s = seen.get(k); if (s) s.n += 1; else seen.set(k, { c, n: 1 }); }
    let head: Spot | null = null, colour: number[] = [], top = -Infinity;
    // (never the paper's own colour: the empty inside of a drawn hat is round too)
    const all = new Map<string, { c: number[]; n: number }>(); for (let q = 0; q < first.length - 2; q += 33) { const c = [first[q], first[q + 1], first[q + 2]], k = c.map((v) => v >> 4).join(), o = all.get(k); if (o) o.n += 1; else all.set(k, { c, n: 1 }); }
    const paper = [...all.values()].sort((a, b) => b.n - a.n)[0].c, isPaper = (c: readonly number[]) => Math.abs(c[0] - paper[0]) + Math.abs(c[1] - paper[1]) + Math.abs(c[2] - paper[2]) < TOL;
    for (const c of [...seen.values()].filter((v) => v.n >= 6).map((v) => ({ n: v.n, c: midOfColour(first, v.c) })).filter((v) => !isPaper(v.c)).sort((a, b) => b.n - a.n).slice(0, 12).map((v) => v.c)) for (const s of roundSpots(first, H, c, 4, 320)) {
      const d = Math.hypot(s.x - mx, s.y - my) / (1.6 * s.r + half), good = s.round - 0.3 * d + 0.08 * Math.log2(s.r);
      if (s.round >= 0.58 && s.r < 0.3 * H && d < 1 && good > top) { head = s; colour = c; top = good; }
    }
    return head ? { head, colour } : null;
  }, necks);
  if (!story) return [];
  const { head, at, face, scene, z } = story, R = head.r;
  const across = process.env.MF_NO_SPIN ? null : await spinOf(sharp, file, count, own, story).catch(() => null);
  const out: number[][] = [];
  for (let i = 0; i < count; i += 1) { const s = at[i]; if (!s || i === own) continue; let t = face[i] - face[own]; if (t > Math.PI) t -= 2 * Math.PI; if (t < -Math.PI) t += 2 * Math.PI; const big = Math.abs(s.r / R - 1) < 0.08 ? 1 : s.r / R, a = across?.[i] ?? 1, u = (mx - head.x) * big * a, v = (my - head.y) * big; const row = [i, Math.round((s.x + Math.cos(t) * u - Math.sin(t) * v - mx) * z), Math.round((s.y + Math.sin(t) * u + Math.cos(t) * v - my) * z), Math.round((t * 1800) / Math.PI) / 10, Math.round(big * 1000) / 1000]; if (a < 1) row.push(a); out.push(row); }
  for (const i of notThere(story)) out.push([i, 0, 0, 0, 0]);
  return out;
}

/** (Dec 5, Arthur: "a hat on a spinning figure turns with it" - Fable's design FABLE_DESIGN_3D_TURN_DEC5.md) how much a drawing on his head is
 *  squashed across on every picture while he SPINS (1 = as drawn; only inside a real spin, see spinAcross.ts). Read from his own line colour
 *  round the head the story found: the arms get short and narrow when he is side-on. */
async function spinOf(sharp: SharpLike, file: (i: number) => string, count: number, own: number, story: HeadStory): Promise<number[] | null> {
  const { at, H, colour } = story; if (at.filter(Boolean).length < 12) return null;
  // (only where the animation's own words say he spins: the arms alone also swing in a crouch, a run, a nunchuck whirl)
  let words: Set<number>; try { words = spinPictures((JSON.parse(readFileSync(join(dirname(dirname(file(0))), "report.json"), "utf8")) as { blocks?: [] }).blocks); } catch { return null; }
  if (!words.size) return null;
  const span: (number | null)[] = new Array(count).fill(null), ink: (number | null)[] = new Array(count).fill(null), up: (number | null)[] = new Array(count).fill(null); let next = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const s = at[i]; if (!s) continue;
    const rgb = new Uint8Array(await sharp(file(i)).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer());
    const got = bandsOf({ w: W, h: H, ink: (q) => Math.abs(rgb[3 * q] - colour[0]) + Math.abs(rgb[3 * q + 1] - colour[1]) + Math.abs(rgb[3 * q + 2] - colour[2]) < TOL }, s);
    if (got) { span[i] = got.span; ink[i] = got.ink; up[i] = got.up; } } }));
  const a = acrossOf(span, ink, [own], up, words).map((v, i) => (words.has(i) ? v : 1)); return a.some((v) => v < 1) ? a : null;
}
