// (Dec 4, Fable's camera review: "three camera guesses, and each says 'the camera stands still' when it is unsure") ONE camera track for a clip.
// Every picture is laid over the one before it at EVERY shift (small first, then finer), the man taken out. Nothing starts from "it stood still":
// still only wins when it is as good as the best shift. Where a ground line looks the same wherever it slides, that way says nothing and stays 0.
// The chain checks itself against a direct jump of 5 pictures; where they disagree the stretch is "not sure" (fit 0), never a silent 0.
import type { Him, Slide } from "./sceneGuide.ts";
type SharpLike = (input: string) => { metadata(): Promise<{ width?: number; height?: number }>; flatten(o: { background: string }): { resize(w: number, h: number, o: { kernel: "linear"; fit: "fill" }): { removeAlpha(): { raw(): { toBuffer(): Promise<Buffer> } } } } };
const W = 496, OUT = 255, breathe = () => new Promise<void>((r) => setImmediate(r));
const BONES = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]];
type Level = { e: Uint8Array; w: number; h: number };

/** edges of a picture (0..100), OUT where he is; and the same at half and a quarter of the size */
function levels(p: Uint8Array, H: number, J: ArrayLike<number> | null | undefined, him: Him | null | undefined): Level[] {
  const e = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const k = 3 * (y * W + x); let g = 0; for (let c = 0; c < 3; c += 1) g = Math.max(g, Math.abs(p[k + 3 + c] - p[k - 3 + c]), Math.abs(p[k + 3 * W + c] - p[k - 3 * W + c])); e[y * W + x] = Math.min(100, g); }
  if (J && him) { const f = W / him.wide, R = him.R * f, out = (x: number, y: number, r: number) => { for (let Y = Math.max(0, Math.ceil(y - r)); Y <= Math.min(H - 1, y + r); Y += 1) for (let X = Math.max(0, Math.ceil(x - r)); X <= Math.min(W - 1, x + r); X += 1) if ((X - x) ** 2 + (Y - y) ** 2 <= r * r) e[Y * W + X] = OUT; };
    out(J[0] * f, J[1] * f, 1.5 * R); for (const [a, b] of BONES) { const x0 = J[2 * a] * f, y0 = J[2 * a + 1] * f, x1 = J[2 * b] * f, y1 = J[2 * b + 1] * f, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (0.4 * R))); for (let s = 0; s <= n; s += 1) out(x0 + ((x1 - x0) * s) / n, y0 + ((y1 - y0) * s) / n, 0.7 * R); } }
  const L: Level[] = [{ e, w: W, h: H }];
  for (let d = 0; d < 2; d += 1) { const a = L[L.length - 1], w = a.w >> 1, h = a.h >> 1, o = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { let m = 0, s = 0, n = 0; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const q = a.e[(2 * y + v) * a.w + 2 * x + u]; if (q === OUT) m += 1; else { s = Math.max(s, q); n += 1; } } o[y * w + x] = m >= 2 || !n ? OUT : s; } L.push({ e: o, w, h }); }
  return L;   // [496, 248, 124]
}
/** how well picture a, slid by dx, dy, lies on picture b (0..1), and how much there was to go by */
function score(a: Level, b: Level, dx: number, dy: number, st: number): [number, number] {
  let s = 0, n = 0; const { w, h } = a;
  for (let y = Math.max(1, 1 - dy); y < Math.min(h - 1, h - 1 - dy); y += st) for (let x = Math.max(1, 1 - dx); x < Math.min(w - 1, w - 1 - dx); x += st) { const u = a.e[y * w + x], v = b.e[(y + dy) * w + x + dx]; if (u === OUT || v === OUT) continue; if (u < 12 && v < 12) continue; s += Math.min(u, v); n += Math.max(u, v); }
  return [n ? s / n : 0, n * st * st];
}
/** the parts of the picture (8 x 5) vote: does the slide lay that part better than standing still? Yes must come from far apart, and outweigh no */
function agreed(a: Level, b: Level, dx: number, dy: number): boolean {
  const { w, h } = a, BX = 8, BY = 5, s1 = new Float32Array(BX * BY), n1 = new Float32Array(BX * BY), s0 = new Float32Array(BX * BY), n0 = new Float32Array(BX * BY);
  for (let y = 1; y < h - 1; y += 1) for (let x = 1; x < w - 1; x += 1) { const u = a.e[y * w + x]; if (u === OUT) continue; const q = BX * ((BY * y / h) | 0) + ((BX * x / w) | 0);
    const v0 = b.e[y * w + x]; if (v0 !== OUT && (u >= 12 || v0 >= 12)) { s0[q] += Math.min(u, v0); n0[q] += Math.max(u, v0); }
    const X = x + dx, Y = y + dy; if (X < 1 || Y < 1 || X >= w - 1 || Y >= h - 1) continue; const v = b.e[Y * w + X]; if (v !== OUT && (u >= 12 || v >= 12)) { s1[q] += Math.min(u, v); n1[q] += Math.max(u, v); } }
  let yes = 0, no = 0, l = 99, r = -1, t = 99, bo = -1;
  for (let q = 0; q < BX * BY; q += 1) { if (n0[q] < 300 || n1[q] < 300) continue; const g = s1[q] / n1[q] - s0[q] / n0[q]; if (g > 0.04) { yes += 1; l = Math.min(l, q % BX); r = Math.max(r, q % BX); t = Math.min(t, (q / BX) | 0); bo = Math.max(bo, (q / BX) | 0); } else if (g < -0.04) no += 1; }
  return yes >= 3 && yes > 1.7 * no && (dx === 0 || r - l >= 3) && (dy === 0 || bo - t >= 2 || r - l >= 3);
}
/** the best slide from picture a to picture b: every shift on the smallest copy, then finer. [dx, dy (in 496 pixels), fit, sure in x, sure in y] */
function best(A: Level[], B: Level[], reach: number): [number, number, number, boolean, boolean] {
  const a = A[2], b = B[2], rx = Math.ceil(reach / 4), ry = Math.ceil(reach / 8); let t = [0, 0, -1], mass = 0; const grid = new Map<string, number>();
  for (let dy = -ry; dy <= ry; dy += 1) for (let dx = -rx; dx <= rx; dx += 1) { const [f, m] = score(a, b, dx, dy, 1); grid.set(`${dx},${dy}`, f); if (dx === 0 && dy === 0) mass = m; if (f > t[2]) t = [dx, dy, f]; }
  if (mass < 150) return [0, 0, 0, false, false];   // (nothing but him on white paper)
  // (a ground line looks the same wherever it slides: if a slide 3 steps along x is as good, x says nothing. Same for y)
  const at = (dx: number, dy: number) => grid.get(`${dx},${dy}`) ?? 0, flat = (u: number, v: number) => Math.min(at(t[0] + u, t[1] + v), at(t[0] - u, t[1] - v)) > t[2] - 0.03;
  let sx = !flat(3, 0), sy = !flat(0, 3); let x = sx ? t[0] : 0, y = sy ? t[1] : 0;
  // finer: half, then full size, 2 steps round
  for (const L of [1, 0]) { x *= 2; y *= 2; let c = [x, y, -1]; for (let v = -2; v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) { if ((!sx && u) || (!sy && v)) continue; const [f] = score(A[L], B[L], x + u, y + v, L ? 1 : 2); if (f > c[2]) c = [x + u, y + v, f]; } x = c[0]; y = c[1]; t = [x, y, c[2]]; }
  // (still wins when it is as good: a camera that stands still must not creep)
  const [still] = score(A[0], B[0], 0, 0, 2); if (still >= t[2] - 0.015) return [0, 0, still, sx, sy];
  // (the camera slides only when the WHOLE scenery does: every part of the picture that shows something votes. A banana thrown, a man who walks, a horse the
  //  camera follows over an empty page: only their own parts say yes, the rest says nothing or no)
  if (!agreed(A[1], B[1], x >> 1, y >> 1)) return [0, 0, still, sx, sy];
  return [x, y, t[2], sx, sy];
}

/** Where the camera is on every picture, in picture pixels, from picture `own` (the scenery at x on own is at x + slide on i). null = another scene (a cut). */
export async function cameraTrack(sharp: SharpLike, file: (i: number) => string, count: number, own: number, him?: Him | null): Promise<Slide[]> {
  const meta = await sharp(file(own)).metadata(), z = (meta.width ?? 0) / W, at: Slide[] = new Array(count).fill(null); if (!z || !meta.height || own < 0 || own >= count) return at;
  const H = Math.round(meta.height / z), P: Level[][] = new Array(count), small: Uint8Array[] = new Array(count); let next = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const p = new Uint8Array(await sharp(file(i)).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer()); const t: number[] = []; for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) { const k = 3 * (y * W + x); t.push(p[k], p[k + 1], p[k + 2]); } small[i] = Uint8Array.from(t); P[i] = levels(p, H, him?.J(i), him); if (i % 8 === 0) await breathe(); } }));
  /** a cut: a good part of the picture is another colour at once */
  const cut = (i: number, j: number) => { const a = small[i], b = small[j]; let c = 0; for (let k = 0; k < a.length; k += 3) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 90) c += 3; return c > 0.09 * a.length; };
  const reach = Math.round(0.2 * W);   // (a camera never moves more than a fifth of the picture from one picture to the next)
  const X = new Float64Array(count), Y = new Float64Array(count), fit = new Float32Array(count), scene = new Int32Array(count), SX = new Float64Array(count), SY = new Float64Array(count); fit[0] = 1;
  // (1) picture to picture. A cut = another colour at once AND the slide lays them together far worse than usual (a camera that pans over a coloured wall is
  //     no cut). After a cut an earlier scene can come back (one X-ray picture in the middle): then the picture goes on from that scene's last picture
  const members: number[][] = [[0]], usualOf: number[][] = [[]], typical = (r: number[], f: number) => (r.length ? [...r].sort((p, q) => p - q)[r.length >> 1] : f);
  for (let i = 1; i < count; i += 1) {
    const s0 = scene[i - 1], [dx, dy, f] = best(P[i - 1], P[i], reach);
    let to = s0, from = i - 1, step = [dx, dy, f];
    if (cut(i - 1, i)) {
      let back = -1, bf = 0, bt = step; for (let s = members.length - 1; s >= Math.max(0, members.length - 4); s -= 1) { if (s === s0) continue; const j = members[s][members[s].length - 1], t = best(P[j], P[i], reach); if (t[2] >= 0.5 * typical(usualOf[s], t[2]) && t[2] > Math.max(bf, f + 0.1)) { back = s; bf = t[2]; bt = [t[0], t[1], t[2]]; from = j; } }
      if (back >= 0) { to = back; step = bt; }
      else if (f < 0.5 * typical(usualOf[s0], f) || !usualOf[s0].length) { to = members.length; members.push([]); usualOf.push([]); step = [0, 0, 1]; from = -1; }
    }
    scene[i] = to; members[to].push(i); fit[i] = step[2]; if (from >= 0) { SX[i] = step[0]; SY[i] = step[1]; if (step[2] > 0) { usualOf[to].push(step[2]); if (usualOf[to].length > 10) usualOf[to].shift(); } } if (i % 6 === 0) await breathe();
  }
  // (2) steps of one picture round off a little every time and it adds up. A jump of 5 (in one scene) measured straight is the anchor; the steps share
  //     what is left over. Where the jump and the steps disagree a lot, those pictures are not sure (fit 0)
  for (const list of members) {
    if (!list.length) continue; X[list[0]] = 0; Y[list[0]] = 0;
    for (let u = 0; u + 1 < list.length; ) {
      const v = Math.min(list.length - 1, u + 5), a0 = list[u], b0 = list[v]; let sx = 0, sy = 0; for (let k = u + 1; k <= v; k += 1) { sx += SX[list[k]]; sy += SY[list[k]]; }
      const [jx, jy, f, okx, oky] = best(P[a0], P[b0], Math.round(0.45 * W)), tx = f && okx ? jx : sx, ty = f && oky ? jy : sy;
      if (Math.abs(tx - sx) > 8 || Math.abs(ty - sy) > 8) for (let k = u + 1; k <= v; k += 1) fit[list[k]] = 0;
      let cx = 0, cy = 0; for (let k = u + 1; k <= v; k += 1) { const j = list[k]; cx += SX[j]; cy += SY[j]; const r = (k - u) / (v - u); X[j] = X[a0] + cx + (tx - sx) * r; Y[j] = Y[a0] + cy + (ty - sy) * r; }
      u = v; if (u % 30 === 0) await breathe();
    }
  }
  for (let i = 0; i < count; i += 1) if (scene[i] === scene[own]) at[i] = { x: (X[i] - X[own]) * z, y: (Y[i] - Y[own]) * z, fit: i === own ? 1 : fit[i] };
  return at;
}

/** (for the proofs) the slide straight from picture a to picture b, in 496 pixels */
export async function directSlide(sharp: SharpLike, a: string, b: string, reach = 0.45): Promise<[number, number, number]> {
  const m = await sharp(a).metadata(), H = Math.round(((m.height ?? 0) * W) / (m.width ?? 1)), rd = async (f: string) => levels(new Uint8Array(await sharp(f).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer()), H, null, null);
  const [dx, dy, f] = best(await rd(a), await rd(b), Math.round(reach * W)); return [dx, dy, f];
}
