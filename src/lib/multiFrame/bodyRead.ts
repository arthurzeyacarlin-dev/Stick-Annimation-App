// (Dec 2, "arms and legs") THE BODY READER: a stick figure is a head, one body line and four limbs of two parts. On EVERY picture by itself
// every way the body could lie is tried on the lines that are there (nothing is followed from picture to picture), then ONE smooth story
// through the whole clip is picked, so an arm stays the same arm. No AI.
import { headStory, type HeadPick, type HeadStory, type SharpLike } from "./headGuide.ts";

const W = 992, QW = 496;
/** joints: 0 head, 1 shoulders, 2 middle of the body line, 3 hips, 4+5 elbow+hand, 6+7 the other arm, 8+9 knee+foot, 10+11 the other leg */
export const NJ = 12;
export type Pose = { J: Float64Array; c: number };
export type Lens = { neck: number; torso: number; ua: number; fa: number; th: number; sh: number };
type Limb = { ex: number; ey: number; tx: number; ty: number; c: number; bits: Uint32Array };
type Torso = { sx: number; sy: number; mx: number; my: number; hx: number; hy: number; c: number; bits: Uint32Array };

/** one picture as lines: the middle lines of his colour, how far every place is from one, and the loose ends */
export type Lines = { H: number; /** (half pixels, up to 63; +128 = something else is in front there: he could be behind it) */ dt: Uint8Array; pts: Int16Array; /** per point: 1 = part of the ground or another long straight line, 3 = worn on the head, 2 = much thicker than a line of his */ odd: Uint8Array; ends: Int16Array; lw: number };

// (the same working arrays are used again for every picture: a new set each time piled up to gigabytes before they were cleared away)
const kept = new Map<string, Uint8Array | Float32Array>();
const u8 = (k: string, n: number) => { let a = kept.get(k) as Uint8Array | undefined; if (!a || a.length !== n) { a = new Uint8Array(n); kept.set(k, a); } else a.fill(0); return a; };
const f32 = (k: string, n: number) => { let a = kept.get(k) as Float32Array | undefined; if (!a || a.length !== n) { a = new Float32Array(n); kept.set(k, a); } else a.fill(0); return a; };
const C12 = Array.from({ length: 12 }, (_, k) => Math.cos((k * Math.PI) / 6)), S12 = Array.from({ length: 12 }, (_, k) => Math.sin((k * Math.PI) / 6));
function thin(m: Uint8Array, w: number, h: number): void {
  const inB = u8("inB", w * h), edge: number[] = [], del: number[] = [];
  for (let q = w; q < w * (h - 1); q += 1) { if (!m[q]) continue; if (!m[q - w] || !m[q + w] || !m[q - 1] || !m[q + 1] || !m[q - w - 1] || !m[q - w + 1] || !m[q + w - 1] || !m[q + w + 1]) { inB[q] = 1; edge.push(q); } }
  for (let changed = true; changed;) { changed = false; for (let pass = 0; pass < 2; pass += 1) { del.length = 0;
    for (let e = 0; e < edge.length; e += 1) { const q = edge[e]; if (!m[q]) continue;
      const p2 = m[q - w], p3 = m[q - w + 1], p4 = m[q + 1], p5 = m[q + w + 1], p6 = m[q + w], p7 = m[q + w - 1], p8 = m[q - 1], p9 = m[q - w - 1], B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9; if (B < 2 || B > 6) continue;
      const A = (p2 < p3 ? 1 : 0) + (p3 < p4 ? 1 : 0) + (p4 < p5 ? 1 : 0) + (p5 < p6 ? 1 : 0) + (p6 < p7 ? 1 : 0) + (p7 < p8 ? 1 : 0) + (p8 < p9 ? 1 : 0) + (p9 < p2 ? 1 : 0); if (A !== 1) continue;
      if (pass === 0 ? !(p2 & p4 & p6) && !(p4 & p6 & p8) : !(p2 & p4 & p8) && !(p2 & p6 & p8)) del.push(q); }
    for (const q of del) m[q] = 0; if (del.length) changed = true;
    for (const q of del) for (const r of [q - w - 1, q - w, q - w + 1, q - 1, q + 1, q + w - 1, q + w, q + w + 1]) if (m[r] && !inB[r]) { inB[r] = 1; edge.push(r); } } }
}

/** the lines of a picture (rgb, W wide) in his colours; thick solid things (a car, a bag) are no lines; the head itself is left out */
/** how light (red + green + blue) a black man's line may be: 330, less when a big part of the picture is dark grey itself (a cave wall is not his line) */
export function darkOf(rgb: Uint8Array): number {
  const n = new Float32Array(26); let all = 0; for (let q = 0; q < rgb.length - 2; q += 21) { const r = rgb[q], g = rgb[q + 1], b = rgb[q + 2], v = r + g + b; all += 1; if (v < 384 && Math.max(r, g, b) - Math.min(r, g, b) < 40) n[v >> 4] += 1; }
  for (let e = 5; e < 24; e += 1) if (n[e] + n[e + 1] > 0.08 * all) return Math.min(330, Math.max(60, 0.6 * 16 * e)); return 330;
}
export function linesOf(rgb: Uint8Array, H: number, colours: readonly (readonly number[])[], R: number, head: readonly [number, number, number] | null, plate: Uint8Array | null = null): Lines {
  const N = W * H, ink = u8("ink", N), d = f32("d", N);
  const black = colours.map((c) => c[0] + c[1] + c[2] < 150), near1 = colours.map((c) => (Math.max(...c) - Math.min(...c) < 40 ? 75 : 130)); const plain1 = colours.map((c, k) => !black[k] && Math.max(...c) - Math.min(...c) < 16);   // (a grey man: blue-grey metal is not his line)
  // (a hollow head: an outline in his colour, another colour inside)
  let hollow = false; if (head) { const [hx, hy, hr] = head; let n = 0; for (let k = 0; k < 24; k += 1) { const q = 3 * (Math.min(H - 1, Math.max(0, Math.round(hy + 0.5 * hr * Math.sin((k * Math.PI) / 12)))) * W + Math.min(W - 1, Math.max(0, Math.round(hx + 0.5 * hr * Math.cos((k * Math.PI) / 12))))); if (colours.some((c) => Math.abs(rgb[q] - c[0]) + Math.abs(rgb[q + 1] - c[1]) + Math.abs(rgb[q + 2] - c[2]) < 90)) n += 1; } hollow = n < 12; }
  const light = !black.some(Boolean) && (hollow || plain1.some(Boolean));   // (a grey man, or one with a coloured outline: the rules below marked 'light' are for him only)
  const dark330 = black.some(Boolean) ? darkOf(rgb) : 330;
  for (let q = 0; q < N; q += 1) { const r = rgb[3 * q], g = rgb[3 * q + 1], b = rgb[3 * q + 2]; for (let k = 0; k < colours.length; k += 1) { const c = colours[k]; if (black[k] ? r + g + b < dark330 && Math.max(r, g, b) - Math.min(r, g, b) < 60 : Math.abs(r - c[0]) + Math.abs(g - c[1]) + Math.abs(b - c[2]) < near1[k] && (!plain1[k] || Math.max(r, g, b) - Math.min(r, g, b) < 20)) { ink[q] = 1; break; } } }
  // (the soft edge of a black line on white is grey too: right beside black it is no line of a lighter man)
  if (light) { const low = Math.min(...colours.map((c) => c[0] + c[1] + c[2])) - 170; if (low > 60) { const dark = u8("dark", N); for (let q = 0; q < N; q += 1) dark[q] = rgb[3 * q] + rgb[3 * q + 1] + rgb[3 * q + 2] < low ? 1 : 0; for (let y = 2; y < H - 2; y += 1) for (let x = 2; x < W - 2; x += 1) { const q = y * W + x; if (ink[q] && (dark[q - 1] || dark[q + 1] || dark[q - W] || dark[q + W] || dark[q - 2] || dark[q + 2] || dark[q - 2 * W] || dark[q + 2 * W] || dark[q - W - 1] || dark[q - W + 1] || dark[q + W - 1] || dark[q + W + 1])) ink[q] = 0; } } }
  for (let x = 0; x < W; x += 1) ink[x] = ink[N - W + x] = 0; for (let y = 0; y < H; y += 1) ink[y * W] = ink[y * W + W - 1] = 0;
  // (how deep inside: solid things thicker than half a head are taken out, all of them, edge too)
  for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const q = y * W + x; d[q] = ink[q] ? Math.min(d[q - 1] + 1, d[q - W] + 1, d[q - W - 1] + 1.41, d[q - W + 1] + 1.41) : 0; }
  for (let y = H - 2; y > 0; y -= 1) for (let x = W - 2; x > 0; x -= 1) { const q = y * W + x; if (ink[q]) d[q] = Math.min(d[q], d[q + 1] + 1, d[q + W] + 1, d[q + W + 1] + 1.41, d[q + W - 1] + 1.41); }
  const T = Math.max(5, 0.5 * R), hit = u8("hit", N), mass = u8("mass", N); let any = false; for (let q = 0; q < N; q += 1) if (d[q] > T) { hit[q] = 1; any = true; }
  if (any) { const far = f32("far", N).fill(1e6); for (let q = 0; q < N; q += 1) if (hit[q]) far[q] = 0;
    for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const q = y * W + x; far[q] = Math.min(far[q], far[q - 1] + 1, far[q - W] + 1, far[q - W - 1] + 1.41, far[q - W + 1] + 1.41); }
    for (let y = H - 2; y > 0; y -= 1) for (let x = W - 2; x > 0; x -= 1) { const q = y * W + x; far[q] = Math.min(far[q], far[q + 1] + 1, far[q + W] + 1, far[q + W + 1] + 1.41, far[q + W - 1] + 1.41); }
    for (let q = 0; q < N; q += 1) if (ink[q] && far[q] < T + 2) { ink[q] = 0; mass[q] = 1; }
    // (inside something dark - a grey mat, a dark car - what is clearly DARKER still is his line: a black leg on a dark grey mat)
    if (black.some(Boolean)) { const sums: number[] = []; for (let q = 0; q < N; q += 7) if (mass[q]) sums.push(rgb[3 * q] + rgb[3 * q + 1] + rgb[3 * q + 2]); sums.sort((a, b) => a - b); const mid = sums[sums.length >> 1] ?? 0; let back = 0;
      if (mid > 95) for (let q = 0; q < N; q += 1) if (mass[q] && rgb[3 * q] + rgb[3 * q + 1] + rgb[3 * q + 2] < mid - 65) { ink[q] = 1; mass[q] = 0; back += 1; }
      if (back) { for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const q = y * W + x; d[q] = ink[q] ? Math.min(d[q - 1] + 1, d[q - W] + 1, d[q - W - 1] + 1.41, d[q - W + 1] + 1.41) : 0; } for (let y = H - 2; y > 0; y -= 1) for (let x = W - 2; x > 0; x -= 1) { const q = y * W + x; if (ink[q]) d[q] = Math.min(d[q], d[q + 1] + 1, d[q + W] + 1, d[q + W + 1] + 1.41, d[q + W - 1] + 1.41); } } } }
  if (head) { const [hx, hy, hr] = head; let r = 1.12 * hr;
    // (an outlined head: its outline can lie just outside that circle. Ink nearly all the way round = the outline, never an arm)
    if (light && hollow) { const out: number[] = []; for (let k = 0; k < 48; k += 1) { let m = 0; for (let e = hr; e <= 1.36 * hr; e += 1) { const X = Math.round(hx + e * Math.cos((k * Math.PI) / 24)), Y = Math.round(hy + e * Math.sin((k * Math.PI) / 24)); if (X < 0 || Y < 0 || X >= W || Y >= H) { m = m || hr; break; } if (ink[Y * W + X]) m = e; } if (m) out.push(m); } if (out.length >= 30) { out.sort((p, q) => p - q); r = Math.max(r, out[Math.floor(0.9 * out.length)] + 3); } }
    for (let y = Math.max(0, Math.floor(hy - r)); y <= Math.min(H - 1, hy + r); y += 1) for (let x = Math.max(0, Math.floor(hx - r)); x <= Math.min(W - 1, hx + r); x += 1) if ((x - hx) ** 2 + (y - hy) ** 2 < r * r) ink[y * W + x] = 0; }
  const all = u8("all", N); all.set(ink); for (let q = 0; q < N; q += 1) if (d[q]) all[q] = 1;   // (everything of his colour)
  thin(ink, W, H);
  const sk: number[] = []; for (let q = W; q < N - W; q += 1) if (ink[q]) sk.push(q); sk.sort((a, b) => (a % W) - (b % W) || a - b);   // (the middle lines' points, left to right: all the looking below is only at them)
  const ends: number[] = []; for (const q of sk) if (ink[q - 1] + ink[q + 1] + ink[q - W] + ink[q + W] + ink[q - W - 1] + ink[q - W + 1] + ink[q + W - 1] + ink[q + W + 1] === 1) ends.push(q % W, (q / W) | 0);
  // (the OUTLINE of a thing has one colour on one side and another on the other side; a line of his has the same on both. The soft edge of a
  // line, two pixels round everything of his colour, is no colour of its own)
  const soft = (X: number, Y: number) => { for (let b = -2; b <= 2; b += 1) { const y = Y + b; if (y < 0 || y >= H) continue; for (let a = -2; a <= 2; a += 1) if (all[y * W + X + a]) return true; } return false; };
  const side = (x: number, y: number, r: number): boolean => { let r0 = 255, g0 = 255, b0 = 255, r1 = 0, g1 = 0, b1 = 0, n = 0; for (let k = 0; k < 12; k += 1) { const X = Math.round(x + r * C12[k]), Y = Math.round(y + r * S12[k]); if (X < 2 || Y < 0 || X >= W - 2 || Y >= H || soft(X, Y)) continue; const q = 3 * (Y * W + X), R1 = rgb[q], G = rgb[q + 1], B = rgb[q + 2]; n += 1; if (R1 < r0) r0 = R1; if (R1 > r1) r1 = R1; if (G < g0) g0 = G; if (G > g1) g1 = G; if (B < b0) b0 = B; if (B > b1) b1 = B; } return n >= 4 && r1 - r0 + g1 - g0 + b1 - b0 > 190; };
  // (a thin thing - a handle, a bow: its inside is too narrow for that, but its TINT shows right next to the line, on one side only. A black
  // line's own soft edge only makes the colour behind it darker, it never tints it)
  const tint = (x: number, y: number, r: number): boolean => { let a0 = 1, a1 = 0, b0 = 1, b1 = 0, n = 0; for (const e of [r, r + 1.2]) for (let k = 0; k < 12; k += 1) { const X = Math.round(x + e * C12[k]), Y = Math.round(y + e * S12[k]); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (all[q]) continue; const R1 = rgb[3 * q], B = rgb[3 * q + 2], t = R1 + rgb[3 * q + 1] + B; if (t < 210) continue; n += 1; const u = R1 / t, v = B / t; if (u < a0) a0 = u; if (u > a1) a1 = u; if (v < b0) b0 = v; if (v > b1) b1 = v; } if (n < 5 || a1 - a0 + b1 - b0 <= 0.1) return false;
    // (only where what is behind is mostly plain white or grey: a film's colours bleed at the edges on a blue sky)
    let plain = 0, m = 0; for (let k = 0; k < 12; k += 1) { const X = Math.round(x + (r + 7) * C12[k]), Y = Math.round(y + (r + 7) * S12[k]); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = Y * W + X; if (all[q]) continue; m += 1; const R1 = rgb[3 * q], G = rgb[3 * q + 1], B = rgb[3 * q + 2]; if (Math.max(R1, G, B) - Math.min(R1, G, B) < 22 && R1 + G + B > 300) plain += 1; } return plain >= 0.45 * m; }, inBlack = black.some(Boolean);
  const two = u8("two", N), off: number[] = []; for (const q of sk) { const x = q % W, y = (q / W) | 0; if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue; if (side(x, y, d[q] + 6) || (inBlack && tint(x, y, d[q] + 1.6))) { two[q] = 1; off.push(q); } }
  for (const q of off) { const x = q % W, y = (q / W) | 0; let n = 0, m = 0; for (let b = Math.max(0, y - 6); b <= Math.min(H - 1, y + 6); b += 1) for (let a = Math.max(0, x - 6); a <= Math.min(W - 1, x + 6); a += 1) { const e = b * W + a; if (ink[e]) { n += 1; m += two[e]; } } if (m < 0.6 * n) two[q] = 2; }
  for (const q of off) if (two[q] === 1) ink[q] = 0;
  // (crumbs: a few points by themselves are no line of his, and they spoil how thick his lines are)
  if (light) { const seen = u8("crumb", N), least = 0.28 * R; for (const q0 of sk) { if (!ink[q0] || seen[q0]) continue; const c = [q0]; seen[q0] = 1; for (let k = 0; k < c.length; k += 1) for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const o = c[k] + b * W + a; if (o >= 0 && o < N && ink[o] && !seen[o]) { seen[o] = 1; c.push(o); } } if (c.length < least) for (const o of c) ink[o] = 0; } }
  // (the ground: a line that goes on nearly level for much longer than a leg)
  const run = f32("run", N), ground = u8("ground", N), LONG = 7 * R;
  if (light) {
  // (short gaps are fine: something of another colour stands on it)
  const was = new Map<number, number>(); for (const q of sk) { if (!ink[q]) continue; let c = -1; for (const o of [q - 1, q - W - 1, q + W - 1]) if (ink[o] && (c < 0 || run[o] > run[c])) c = o; if (c < 0) for (let g = 2; g <= 1.3 * R && c < 0 && q % W > g; g += 1) for (let v = -2; v <= 2; v += 1) { const o = q - g + v * W; if (o >= 0 && o < N && ink[o] && run[o] > 8 && (c < 0 || run[o] > run[c])) c = o; } run[q] = 1 + (c < 0 ? 0 : run[c] + (q % W) - (c % W) - 1); if (c >= 0) was.set(q, c); }
  // (back along it, right to left; level: how far it goes up or down over its length - only the ones that are as good as straight count)
  { const seen = u8("seen", N); for (let e = sk.length - 1; e >= 0; e -= 1) { const s0 = sk[e]; if (seen[s0] || run[s0] <= LONG) continue; const way: number[] = []; let q = s0, met = false; for (;;) { if (seen[q]) { met = ground[q] === 1; if (met) break; } way.push(q); seen[q] = 1; const c = was.get(q); if (c === undefined) break; q = c; } const last = way[way.length - 1], long = (s0 % W) - (last % W); if (met ? Math.abs(((s0 / W) | 0) - ((q / W) | 0)) <= 0.12 * Math.max(8, (s0 % W) - (q % W)) : Math.abs(((s0 / W) | 0) - ((last / W) | 0)) <= 0.12 * long) for (const o of way) ground[o] = 1; } }
  } else {
  for (const q of sk) if (ink[q]) run[q] = 1 + Math.max(run[q - 1], run[q - W - 1], run[q + W - 1]);
  for (let e = sk.length - 1; e >= 0; e -= 1) { const q = sk[e]; if (ink[q] && (run[q] > LONG || ground[q + 1] || ground[q - W + 1] || ground[q + W + 1])) ground[q] = 1; }
  // (level: how far it goes up or down over its length; only the ones that are as good as straight count)
  { const seen = u8("seen", N); for (let e = sk.length - 1; e >= 0; e -= 1) { let q = sk[e]; const y = (q / W) | 0; if (!ground[q] || seen[q] || ground[q + 1] || ground[q - W + 1] || ground[q + W + 1]) continue; const way: number[] = []; for (;;) { way.push(q); seen[q] = 1; let c = -1; for (const o of [q - 1, q - W - 1, q + W - 1]) if (ink[o] && (c < 0 || run[o] > run[c])) c = o; if (c < 0) break; q = c; } const y1 = (way[way.length - 1] / W) | 0, steep = Math.abs(y1 - y) > 0.12 * way.length; if (steep) for (const o of way) ground[o] = 0; } }
  }
  // (and only where the scenery has that line too: a man lying on the ground is not the ground)
  if (plate) { const PW = W >> 2, PH = H >> 2; for (const q of sk) { if (!ground[q]) continue; const X = (q % W) >> 2, Y = ((q / W) | 0) >> 2; let dark = false; for (let b = -1; b <= 1 && !dark; b += 1) for (let a = -1; a <= 1; a += 1) { const e = 3 * ((Y + b) * PW + X + a); if (X + a < 0 || X + a >= PW || Y + b < 0 || Y + b >= PH) continue; if (colours.some((c, k) => (black[k] ? plate[e] + plate[e + 1] + plate[e + 2] < 480 : Math.abs(plate[e] - c[0]) + Math.abs(plate[e + 1] - c[1]) + Math.abs(plate[e + 2] - c[2]) < 160))) { dark = true; break; } } if (!dark) ground[q] = 0; } }
  const pts: number[] = [], odd: number[] = [], QH = H >> 1, dt = f32("dt", QW * QH).fill(400), wide: number[] = [];
  // (how thick HIS lines are: right below the head. A line much thinner than that - a bow string, the edge of a box - is not his)
  const neck: number[] = []; if (head) for (let y = Math.max(1, Math.floor(head[1] - 2 * R)); y < Math.min(H - 1, head[1] + 2 * R); y += 1) for (let x = Math.max(1, Math.floor(head[0] - 2 * R)); x < Math.min(W - 1, head[0] + 2 * R); x += 1) if (ink[y * W + x]) neck.push(d[y * W + x]);
  const his = neck.length >= (light ? 1 : 0.4) * R ? Math.min(0.13 * R, neck.sort((a, b) => a - b)[neck.length >> 1]) : 0;   // (a thick hoodie there says nothing about his legs)
  if (his > 1.9) for (const q of sk) if (ink[q] && d[q] < 0.5 * his) ink[q] = 0;
  sk.sort((a, b) => a - b); for (const q of sk) { if (!ink[q]) continue; const x = q % W, y = (q / W) | 0; if (!x || x === W - 1) continue; pts.push(x, y); wide.push(d[q]); odd.push(ground[q]); if ((y >> 1) < QH) dt[(y >> 1) * QW + (x >> 1)] = 0; }
  const w0 = his || (wide.length ? Float32Array.from(wide).sort()[wide.length >> 1] : 1.5); wide.forEach((v, k) => { if (v > 2 * w0 + 1 && !odd[k]) odd[k] = 2; });
  for (let y = 1; y < QH; y += 1) for (let x = 1; x < QW - 1; x += 1) { const q = y * QW + x; dt[q] = Math.min(dt[q], dt[q - 1] + 2, dt[q - QW] + 2, dt[q - QW - 1] + 2.83, dt[q - QW + 1] + 2.83); }
  for (let y = QH - 2; y >= 0; y -= 1) for (let x = QW - 2; x > 0; x -= 1) { const q = y * QW + x; dt[q] = Math.min(dt[q], dt[q + 1] + 2, dt[q + QW] + 2, dt[q + QW + 1] + 2.83, dt[q + QW - 1] + 2.83); }
  const near = new Uint8Array(QW * QH); for (let q = 0; q < near.length; q += 1) near[q] = Math.min(127, Math.round(2 * dt[q]));
  // (something solid in his own colour - a dark mat, a car: his lines in front of it can't be told from it)
  { const r2 = head ? (1.3 * head[2]) ** 2 : 0; for (let y = 0; y < QH; y += 1) for (let x = 0; x < QW; x += 1) if (mass[2 * y * W + 2 * x] && !(head && (2 * x - head[0]) ** 2 + (2 * y - head[1]) ** 2 < r2)) near[y * QW + x] |= 128; }
  // (a thing that is not the scenery and not his colour - a ball, a box he holds: what is behind it can't be seen. plate = the scenery, every 4th pixel)
  if (plate) { const PW = W >> 2, PH = H >> 2, v = new Uint8Array(PW * PH); for (let y = 0; y < PH; y += 1) for (let x = 0; x < PW; x += 1) { const q = 3 * ((4 * y + 2) * W + 4 * x + 2), e = 3 * (y * PW + x); if (!all[q / 3] && Math.abs(rgb[q] - plate[e]) + Math.abs(rgb[q + 1] - plate[e + 1]) + Math.abs(rgb[q + 2] - plate[e + 2]) > 120) v[y * PW + x] = 1; }
    for (let y = 1; y < PH - 1; y += 1) for (let x = 1; x < PW - 1; x += 1) { let n = 0; for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) n += v[(y + b) * PW + x + a]; if (n < 6) continue; for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) near[(2 * y + b) * QW + 2 * x + a] |= 128; } }
  return { H, dt: near, pts: Int16Array.from(pts), odd: Uint8Array.from(odd), ends: Int16Array.from(ends), lw: Math.max(2, 2 * w0) };
}

/** where the scenery is: a little map (one bit of ground = 4 x 4), so it can be sent to a helper */
export const stillFrom = (m: Uint8Array | null, sure = 1) => (m ? (x: number, y: number) => m[(y >> 2) * (W >> 2) + (x >> 2)] >= sure : null);   // (2 = there wherever he is)
const sq = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => { const dx = bx - ax, dy = by - ay; let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy + 1e-6); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = ax + t * dx - px, ey = ay + t * dy - py; return ex * ex + ey * ey; };
const pop = (v: number) => { v -= (v >>> 1) & 0x55555555; v = (v & 0x33333333) + ((v >>> 2) & 0x33333333); return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const NA = 48, CO = Array.from({ length: NA }, (_, k) => Math.cos((k * 2 * Math.PI) / NA)), SI = Array.from({ length: NA }, (_, k) => Math.sin((k * 2 * Math.PI) / NA));

/** An arm or a leg may lie on the ground, but a line that is NOT the ground is the better place for it: the long level lines well below his head (the
 *  ground, the rim of a trampoline) count as `worse` pixels away. A man lying down has his head down there too: nothing changes for him. */
function offFloor(L: Lines, below: number, worse: number, still: ((x: number, y: number) => boolean) | null): Uint8Array {
  // (still: what never moves while he does - the rim, also where its line is broken. Only where it runs LEVEL: the legs of a man who stands there for most of the clip never move either)
  const on = new Set<number>(); if (still) for (let k = 0; k < L.pts.length; k += 2) on.add((L.pts[k + 1] >> 1) * W + (L.pts[k] >> 1));
  const side = (x: number, y: number, d: number) => { let n = 0; for (let g = 2; g <= 7; g += 1) if (on.has(y * W + x + g * d) || on.has((y - 1) * W + x + g * d) || on.has((y + 1) * W + x + g * d)) n += 1; return n >= 5; };
  const low = (k: number) => { const x = L.pts[2 * k], y = L.pts[2 * k + 1]; return (y > below && L.odd[k] === 1) || (still !== null && still(x, y) && side(x >> 1, y >> 1, -1) && side(x >> 1, y >> 1, 1)); };
  let any = false; for (let k = 0; k < L.odd.length && !any; k += 1) any = L.odd[k] === 3 || low(k); if (!any) return L.dt;
  const QH = L.H >> 1, d = f32("floor", QW * QH).fill(400), out = new Uint8Array(QW * QH);
  for (let k = 0; k < L.odd.length; k += 1) { const x = L.pts[2 * k] >> 1, y = L.pts[2 * k + 1] >> 1; if (y >= QH || L.odd[k] === 3) continue;   // (3 = a hat, hair: never an arm)
    const q = y * QW + x; d[q] = Math.min(d[q], !low(k) ? 0 : L.pts[2 * k + 1] > below ? worse : 0.5 * worse); }   // (near his head's height he may well lie ON it: only a little worse there)
  for (let y = 1; y < QH; y += 1) for (let x = 1; x < QW - 1; x += 1) { const q = y * QW + x; d[q] = Math.min(d[q], d[q - 1] + 2, d[q - QW] + 2, d[q - QW - 1] + 2.83, d[q - QW + 1] + 2.83); }
  for (let y = QH - 2; y >= 0; y -= 1) for (let x = QW - 2; x > 0; x -= 1) { const q = y * QW + x; d[q] = Math.min(d[q], d[q + 1] + 2, d[q + QW] + 2, d[q + QW + 1] + 2.83, d[q + QW - 1] + 2.83); }
  for (let q = 0; q < out.length; q += 1) out[q] = Math.min(127, Math.round(2 * d[q])) | (L.dt[q] & 128);
  return out;
}
/** does the line this part lies on go on, level, past its end? (a leg ends at its foot: what goes on is the rim of something, a floor, a step) */
export function goesOn(L: Lines, R: number, ax: number, ay: number, bx: number, by: number): boolean {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) + 1e-6; if (Math.abs(dy) > 0.3 * Math.abs(dx)) return false; let n = 0;
  for (let k = 1; k <= 8; k += 1) for (const t of [0, -0.11, 0.11, -0.22, 0.22]) { const c = Math.cos(t), q = Math.sin(t), d = ((0.25 + 0.15 * k) * R) / l, X = (bx + (dx * c - dy * q) * d) >> 1, Y = (by + (dx * q + dy * c) * d) >> 1; if (X >= 0 && Y >= 0 && X < QW && Y < L.H >> 1 && (L.dt[Y * QW + X] & 127) < 8) { n += 1; break; } }
  return n >= 7;
}
/** every good way the body could lie on ONE picture (best first) */
export function posesOn(L: Lines, head: readonly [number, number, number], len: Lens, scenery: Uint8Array | null, most = 36, far = 1.1 * (len.neck + len.torso + Math.max(len.th + len.sh, len.ua + len.fa)), quick = false, floor = false): Pose[] {
  const [hx, hy, R] = head, { H } = L, QH = H >> 1, tau = Math.max(0.16 * R, 1.8 * L.lw), tau2 = tau * tau, still = stillFrom(scenery), dt = floor ? offFloor(L, hy + 3 * R, 0.5 * tau, stillFrom(scenery, 2)) : L.dt;
  const at = (x: number, y: number) => { const X = x >> 1, Y = y >> 1; return x < 0 || y < 0 || X >= QW || Y >= QH ? -1 : dt[Y * QW + X]; };
  // how badly a straight part lies on the lines, in head sizes of its length (0 = all of it on a line)
  const PAY = 0.3, seg = (ax: number, ay: number, bx: number, by: number, t2: number, inHead = 0.35) => { const l = Math.hypot(bx - ax, by - ay), m = Math.max(3, Math.ceil(l / 6)); let c = 0; for (let k = 0; k <= m; k += 1) { const x = ax + ((bx - ax) * k) / m, y = ay + ((by - ay) * k) / m; if ((x - hx) ** 2 + (y - hy) ** 2 < 1.2 * R * R) { c += inHead; continue; } const r = at(x, y); if (r < 0) { c += 0.3; continue; } const v = (r & 127) / 2, e = Math.min(1, (v * v) / t2); c += r > 127 && e > 0.3 ? 0.3 : e; } return (c / (m + 1)) * (l / R); };
  // the points of the lines round him that want explaining
  const reach = far * R, P: number[] = []; for (let k = 0; k < L.pts.length; k += 10) { const x = L.pts[k], y = L.pts[k + 1]; if (L.odd[k >> 1] || (x - hx) ** 2 + (y - hy) ** 2 > reach * reach || (still && still(x, y))) continue; P.push(x, y); }
  while (P.length > 1600) { const Q: number[] = []; for (let k = 0; k < P.length; k += 4) Q.push(P[k], P[k + 1]); P.length = 0; P.push(...Q); }
  const M = P.length / 2, WN = Math.max(1, Math.ceil(M / 32)), near = (1.2 * L.lw + 0.07 * R) ** 2, unit = M ? (L.pts.length / 2 / Math.max(1, L.pts.length / 10)) / R : 0;
  const bitsOf = (...s: number[]) => { const b = new Uint32Array(WN); for (let k = 0; k < M; k += 1) for (let e = 0; e < s.length; e += 4) if (sq(P[2 * k], P[2 * k + 1], s[e], s[e + 1], s[e + 2], s[e + 3]) < near) { b[k >> 5] |= 1 << (k & 31); break; } return b; };
  // ---- the body line: from the head down to the hips, bent a little or a lot
  const T: Torso[] = [], wide = (0.3 * R) ** 2, half = (len.torso * R) / 2;
  const AS = quick ? 2 : 1;   // (quick: coarser, enough to compare lengths)
  for (const nk of [0.65, 0.83, 1, 1.2]) for (let a = 0; a < NA; a += AS) { const sx = hx + CO[a] * len.neck * nk * R, sy = hy + SI[a] * len.neck * nk * R; for (let b = -10; b <= 10; b += 2) { const u = (a + b + NA) % NA; for (const f of [0.85, 1, 1.15]) { const mx = sx + CO[u] * half * f, my = sy + SI[u] * half * f, c1 = seg(sx, sy, mx, my, wide); if (c1 > 0.5 * len.torso * 0.6) continue; for (let e = -6; e <= 6; e += 2) { const v = (u + e + NA) % NA, x = mx + CO[v] * half * f, y = my + SI[v] * half * f, c = c1 + seg(mx, my, x, y, wide) + 0.012 * Math.abs(b) + 0.02 * Math.abs(e) + 3 * (f - 1) ** 2; if (c < 0.45 * len.torso) T.push({ sx, sy, mx, my, hx: x, hy: y, c, bits: null as never }); } } } }
  T.sort((p, q) => p.c - q.c); const torsos: Torso[] = [];
  for (const t of T) { if (torsos.some((o) => Math.hypot(o.hx - t.hx, o.hy - t.hy) + Math.hypot(o.sx - t.sx, o.sy - t.sy) < 0.8 * R)) continue; torsos.push(t); if (torsos.length >= (quick ? 6 : 17)) break; }
  const steps = [0.22 * R, 0.1 * R, 0.05 * R];
  for (const t of torsos) { const v = [t.sx, t.sy, t.mx, t.my, t.hx, t.hy], cost = () => seg(hx, hy, v[0], v[1], tau2, 0.05) + seg(v[0], v[1], v[2], v[3], tau2) + seg(v[2], v[3], v[4], v[5], tau2) + 1.5 * (Math.hypot(v[0] - hx, v[1] - hy) / R - len.neck) ** 2 + 1.2 * (((Math.hypot(v[2] - v[0], v[3] - v[1]) - half) / half) ** 2 + ((Math.hypot(v[4] - v[2], v[5] - v[3]) - half) / half) ** 2); let c = cost(); for (const s of steps) for (let it = 0; it < 3; it += 1) { let ok = false; for (let j = 0; j < 6; j += 2) for (let a = 0; a < 8; a += 1) { const ox = v[j], oy = v[j + 1]; v[j] += CO[a * 6] * s; v[j + 1] += SI[a * 6] * s; const n = cost(); if (n < c - 1e-4) { c = n; ok = true; } else { v[j] = ox; v[j + 1] = oy; } } if (!ok) break; } [t.sx, t.sy, t.mx, t.my, t.hx, t.hy] = v; { const a = Math.atan2(v[3] - v[1], v[2] - v[0]), b = Math.atan2(v[5] - v[3], v[4] - v[2]), g = Math.abs(a - b) % (2 * Math.PI), e = Math.min(g, 2 * Math.PI - g); t.c = c + 0.6 * Math.min(1.2, e * e); } t.bits = bitsOf(hx, hy, t.sx, t.sy, t.sx, t.sy, t.mx, t.my, t.mx, t.my, t.hx, t.hy); }
  if (!torsos.length) return [];
  // (a limb folded flat onto itself is rare: a little dearer than an open one)
  const fold = (px: number, py: number, v: number[], arm: boolean) => { const a = Math.abs(Math.atan2(v[3] - v[1], v[2] - v[0]) - Math.atan2(v[1] - py, v[0] - px)) % (2 * Math.PI), g = Math.min(a, 2 * Math.PI - a); return g > 2.5 ? (arm ? 0.7 : 1.25) * (g - 2.5) : 0; };   // (a shin laid back exactly along its own thigh hides for nothing: dear. A hand at the shoulder is usual)
  // ---- the limbs that could hang from a place: every bend
  const limbsAt = (px: number, py: number, l1: number, l2: number, arm: boolean): Limb[] => {
    const E: number[][] = [], out: { v: number[]; c: number }[] = [];
    for (const f of [0.75, 1, 1.2]) for (let a = 0; a < NA; a += AS) { const x = px + CO[a] * l1 * R * f, y = py + SI[a] * l1 * R * f, c = seg(px, py, x, y, wide); if (c < 0.55 * l1) E.push([x, y, c + 2 * (f - 1) ** 2]); }
    E.sort((p, q) => p[2] - q[2]);
    // (every direction gets its turn: the body line and an arm that hangs down must not push out the arm that waves beside the head)
    if (!arm) E.length = Math.min(34, E.length); else { const turn = new Map<number, number>(), best = E.slice(0, 34), more: number[][] = [], dir = (e: number[]) => Math.floor((Math.atan2(e[1] - py, e[0] - px) + Math.PI) / 0.35); for (const e of best) turn.set(dir(e), (turn.get(dir(e)) ?? 0) + 1); for (const e of E.slice(best.length)) { if ((e[0] - hx) ** 2 + (e[1] - hy) ** 2 < 1.3 * R * R) continue; const k = dir(e), n = turn.get(k) ?? 0; if (n < 3) { turn.set(k, n + 1); more.push(e); if (more.length >= (quick ? 10 : 16)) break; } } E.length = 0; E.push(...best, ...more); }
    for (const [x, y, c1] of E) for (const f of [0.75, 1, 1.2]) for (let a = 0; a < NA; a += AS) { const tx = x + CO[a] * l2 * R * f, ty = y + SI[a] * l2 * R * f, c = c1 + seg(x, y, tx, ty, wide) + 2 * (f - 1) ** 2; if (c < 0.4 * (l1 + l2)) out.push({ v: [x, y, tx, ty], c }); }
    // (listed two ways: lying best on lines, and lying on the MOST line - which of them it is, the whole body decides)
    const keep: { v: number[]; c: number }[] = [], list = (most: number) => { out.sort((p, q) => p.c - q.c); for (const o of out) { if (keep.some((k) => Math.hypot(k.v[0] - o.v[0], k.v[1] - o.v[1]) < 0.45 * R && Math.hypot(k.v[2] - o.v[2], k.v[3] - o.v[3]) < 0.55 * R)) continue; keep.push(o); if (keep.length >= most) break; } };
    list(quick ? 8 : 14); for (const o of out) o.c -= PAY * (Math.hypot(o.v[0] - px, o.v[1] - py) + Math.hypot(o.v[2] - o.v[0], o.v[3] - o.v[1])) / R; list(quick ? 12 : 22);
    if (arm) { const way = (v: number[]) => Math.floor((Math.atan2(v[1] - py, v[0] - px) + Math.PI) / 0.35), have = new Set(keep.map((k) => way(k.v))); let n = 0; for (const o of out) { if (n >= (quick ? 3 : 6)) break; const w = way(o.v); if (have.has(w) || (o.v[0] - hx) ** 2 + (o.v[1] - hy) ** 2 < 1.3 * R * R) continue; have.add(w); keep.push(o); n += 1; } }
    const full: { v: number[]; c: number }[] = [];
    for (const k of keep) { const run = (v: number[], fixed: boolean) => { const cost = () => fold(px, py, v, arm) + seg(px, py, v[0], v[1], tau2) + seg(v[0], v[1], v[2], v[3], tau2) + 2.4 * ((Math.hypot(v[0] - px, v[1] - py) / (l1 * R) - 1) ** 2 + (Math.hypot(v[2] - v[0], v[3] - v[1]) / (l2 * R) - 1) ** 2); let c = cost(); for (const s of steps) for (let it = 0; it < 3; it += 1) { let ok = false; for (let j = 0; j < (fixed ? 2 : 4); j += 2) for (let a = 0; a < 8; a += 1) { const ox = v[j], oy = v[j + 1]; v[j] += CO[a * 6] * s; v[j + 1] += SI[a * 6] * s; const n = cost(); if (n < c - 1e-4) { c = n; ok = true; } else { v[j] = ox; v[j + 1] = oy; } } if (!ok) break; } full.push({ v, c }); };
      run([...k.v], false); const last = full[full.length - 1].v; let b = -1, bd = 0.7 * R; for (let e = 0; e < L.ends.length; e += 2) { const g = Math.hypot(L.ends[e] - last[2], L.ends[e + 1] - last[3]); if (g < bd) { bd = g; b = e; } } if (b >= 0 && bd > 0.05 * R) { run([last[0], last[1], L.ends[b], L.ends[b + 1]], true); full[full.length - 1].c -= 0.12; } else if (b >= 0) full[full.length - 1].c -= 0.12; }
    full.sort((p, q) => p.c - q.c); const fin: Limb[] = [];
    for (const o of full) { if (fin.some((k) => Math.hypot(k.ex - o.v[0], k.ey - o.v[1]) < 0.3 * R && Math.hypot(k.tx - o.v[2], k.ty - o.v[3]) < 0.3 * R)) continue; fin.push({ ex: o.v[0], ey: o.v[1], tx: o.v[2], ty: o.v[3], c: o.c, bits: bitsOf(px, py, o.v[0], o.v[1], o.v[0], o.v[1], o.v[2], o.v[3]) }); if (fin.length >= (quick ? 11 : arm ? 24 : 20)) break; }
    return fin;
  };
  const memo = new Map<string, Limb[]>(), from = (x: number, y: number, arm: boolean) => { const k = `${arm}${Math.round(x / (0.26 * R))},${Math.round(y / (0.26 * R))}`; let v = memo.get(k); if (!v) { v = arm ? limbsAt(x, y, len.ua, len.fa, true) : limbsAt(x, y, len.th, len.sh, false); memo.set(k, v); } return v; };
  const all: { t: Torso; a: Limb; b: Limb; c: Limb; d: Limb; s: number }[] = [], UN = 1.5 * unit;
  for (const t of torsos) {
    // (he is more often upright than not: a little help where the lines leave it open)
    const up = 0.7 * (1 - (t.hy - hy) / (Math.hypot(t.hx - hx, t.hy - hy) + 1e-6));
    const A = from(t.sx, t.sy, true), G = from(t.hx, t.hy, false), pairs = (l: Limb[]) => { const o: { p: Limb; q: Limb; c: number; u: Uint32Array }[] = []; for (let i = 0; i < l.length; i += 1) for (let j = i; j < l.length; j += 1) { const u = new Uint32Array(WN); for (let w = 0; w < WN; w += 1) u[w] = l[i].bits[w] | l[j].bits[w]; o.push({ p: l[i], q: l[j], c: l[i].c + l[j].c + (i === j ? 0.15 : 0), u }); } return o; };
    const pa = pairs(A), pg = pairs(G), got: typeof all = []; let worst = Infinity;
    for (const x of pa) for (const y of pg) { const base = 1.3 * t.c + x.c + y.c; if (2 * base + up > worst) continue; let n = 0; for (let w = 0; w < WN; w += 1) n += pop(~(t.bits[w] | x.u[w] | y.u[w]) >>> 0); n -= WN * 32 - M; const s = 2 * base + UN * n + up; if (s < worst) { got.push({ t, a: x.p, b: x.q, c: y.p, d: y.q, s }); if (got.length > 60) { got.sort((p, q) => p.s - q.s); got.length = 24; worst = got[23].s; } } }
    got.sort((p, q) => p.s - q.s); all.push(...got.slice(0, 24));
  }
  all.sort((p, q) => p.s - q.s); const out: Pose[] = [], apart = (p: Float64Array, q: Float64Array) => { let d = 0; for (let j = 2; j < 24; j += 2) d = Math.max(d, Math.hypot(p[j] - q[j], p[j + 1] - q[j + 1])); return d; };
  // (and a few more of OTHER body lines: thirty ways to lay the arms along a wrong one must not push out the right one. Only ones that really lie on a line: behind a bag any of them is as good as the other)
  let more = most >= 36 ? 12 : 0; for (const g of all) { if (out.length >= most && !more) break; const J = Float64Array.of(hx, hy, g.t.sx, g.t.sy, g.t.mx, g.t.my, g.t.hx, g.t.hy, g.a.ex, g.a.ey, g.a.tx, g.a.ty, g.b.ex, g.b.ey, g.b.tx, g.b.ty, g.c.ex, g.c.ey, g.c.tx, g.c.ty, g.d.ex, g.d.ey, g.d.tx, g.d.ty); if (out.some((o) => apart(o.J, J) < 0.35 * R)) continue;
    if (out.length >= most) { if (g.t.c > 0.2 * len.torso || out.filter((o) => Math.hypot(o.J[4] - J[4], o.J[5] - J[5]) < 0.4 * R && Math.hypot(o.J[6] - J[6], o.J[7] - J[7]) < 0.5 * R).length >= 6) continue; more -= 1; } out.push({ J, c: g.s }); }
  return out;
}

export const lensOf = (n: number, t: number, a: number, l: number): Lens => ({ neck: n, torso: t, ua: a, fa: 1.03 * a, th: 0.97 * l, sh: l });
export const USUAL = [1.3, 3.4, 1.95, 2.5];   // (a usual stick figure: neck, body line, half an arm, half a leg)
/** how long THIS figure's parts are (in head sizes), learnt from pictures spread over the clip: the lengths that explain the most of the drawing */
export async function learnLens(pics: readonly { L: Lines; head: readonly [number, number, number] }[], bestOn: (p: { L: Lines; head: readonly [number, number, number] }, len: Lens, far: number, quick: boolean) => Promise<number | undefined>): Promise<Lens> {
  const of = lensOf, said = new Map<string, number>();
  let quick = true; const bad = async (v: number[]) => { const k = quick + v.map((x) => x.toFixed(2)).join(); let c = said.get(k); if (c === undefined) { const all = (await Promise.all(pics.map(async (p) => (await bestOn(p, of(v[0], v[1], v[2], v[3]), 10.5, quick)) ?? 60))).sort((x, y) => x - y); c = all.slice(0, Math.ceil(0.75 * all.length)).reduce((x, y) => x + y, 0) + 0.45 * all.length * v.reduce((x, y, j) => x + (Math.log(y / USUAL[j]) / 0.2) ** 2, 0); said.set(k, c); } return c; };
  let v = [...USUAL], best = await bad(v);
  for (const st of [0.14, 0.07]) for (let it = 0; it < 2; it += 1) { let any = false; for (const j of [3, 2, 1, 0]) for (const s of [1 + st, 1 / (1 + st)]) { const u = [...v]; u[j] *= s; const c = await bad(u); if (c < best - 0.02) { best = c; v = u; any = true; break; } } if (!any) break; }
  // (found roughly; once more, exactly, from there)
  quick = false; best = Infinity; for (const u of [v, [...USUAL]]) { const c = await bad(u); if (c < best - 0.02) { best = c; v = u; } }
  for (const st of [0.12, 0.06]) for (const j of [3, 1, 2, 0]) { const two = await Promise.all([1 + st, 1 / (1 + st)].map(async (m) => { const u = [...v]; u[j] *= m; return { u, c: await bad(u) }; })); for (const t of two) if (t.c < best - 0.02) { best = t.c; v = t.u; } }
  return of(v[0], v[1], v[2], v[3]);
}

/** ONE story through the clip: which of the poses on every picture, and which arm is which, which leg is which. pins = places he set himself: how badly a pose agrees with what he set on that picture */
export function bodyStory(poses: readonly (readonly Pose[])[], R: number, pins: ReadonlyMap<number, (J: Float64Array) => number> = new Map()): (Float64Array | null)[] {
  const n = poses.length, out: (Float64Array | null)[] = new Array(n).fill(null), worth = new Float64Array(n), rr = 1 / (R * R);
  const g = (a: Float64Array, b: Float64Array, i: number, j: number, w: number) => { const dx = a[2 * i] - b[2 * j], dy = a[2 * i + 1] - b[2 * j + 1], ex = dx - (a[0] - b[0]), ey = dy - (a[1] - b[1]); return w * Math.log(1 + 2 * Math.min(dx * dx + dy * dy, ex * ex + ey * ey) * rr); };
  const swapped = (J: Float64Array, w: number) => { const o = J.slice(); if (w & 1) { o.copyWithin(8, 12, 16); o.set(J.subarray(8, 12), 12); } if (w & 2) { o.copyWithin(16, 20, 24); o.set(J.subarray(16, 20), 20); } return o; };
  const pinned = (i: number, J: Float64Array) => pins.get(i)?.(J) ?? 0;
  for (let s = 0; s < n;) {
    while (s < n && !poses[s].length) s += 1; if (s >= n) break; let e = s; while (e < n && (poses[e].length || poses.slice(e, e + 6).some((p) => p.length))) e += 1;
    const idx: number[] = []; for (let i = s; i < e; i += 1) if (poses[i].length) idx.push(i);
    const own = (i: number) => { const b = poses[i][0].c, o = new Float64Array(poses[i].length * 4); poses[i].forEach((p, k) => { for (let w = 0; w < 4; w += 1) o[4 * k + w] = Math.min(14, p.c - b) + (pins.size ? pinned(i, swapped(p.J, w)) : 0); }); return o; };
    let cost = own(idx[0]); const back: Int32Array[] = [];
    for (let t = 1; t < idx.length; t += 1) { const A = poses[idx[t - 1]], B = poses[idx[t]], o = own(idx[t]), now = new Float64Array(B.length * 4), bk = new Int32Array(B.length * 4), q = 1 / Math.sqrt(idx[t] - idx[t - 1]);
      for (let b = 0; b < B.length; b += 1) { const best = [1e9, 1e9, 1e9, 1e9], w0 = [0, 0, 0, 0]; for (let a = 0; a < A.length; a += 1) { const p = B[b].J, r = A[a].J, body = g(p, r, 1, 1, 1.6) + g(p, r, 2, 2, 1.2) + g(p, r, 3, 3, 2), a0 = g(p, r, 4, 4, 1) + g(p, r, 5, 5, 0.9) + g(p, r, 6, 6, 1) + g(p, r, 7, 7, 0.9), a1 = g(p, r, 4, 6, 1) + g(p, r, 5, 7, 0.9) + g(p, r, 6, 4, 1) + g(p, r, 7, 5, 0.9), l0 = g(p, r, 8, 8, 1) + g(p, r, 9, 9, 0.9) + g(p, r, 10, 10, 1) + g(p, r, 11, 11, 0.9), l1 = g(p, r, 8, 10, 1) + g(p, r, 9, 11, 0.9) + g(p, r, 10, 8, 1) + g(p, r, 11, 9, 0.9);
        for (let wb = 0; wb < 4; wb += 1) for (let wa = 0; wa < 4; wa += 1) { const x = wa ^ wb, v = cost[4 * a + wa] + q * 1.6 * (body + (x & 1 ? a1 : a0) + (x & 2 ? l1 : l0)); if (v < best[wb]) { best[wb] = v; w0[wb] = 4 * a + wa; } } }
        for (let w = 0; w < 4; w += 1) { now[4 * b + w] = best[w] + o[4 * b + w]; bk[4 * b + w] = w0[w]; } }
      back.push(bk); cost = now; }
    let k = 0; for (let q = 1; q < cost.length; q += 1) if (cost[q] < cost[k]) k = q;
    for (let t = idx.length - 1; t >= 0; t -= 1) { out[idx[t]] = swapped(poses[idx[t]][k >> 2].J, k & 3); worth[idx[t]] = poses[idx[t]][k >> 2].c; if (t) k = back[t - 1][k]; }
    // (who is who once more, now with the SWING: an arm goes on the way it was going, it does not turn round when two arms cross. Pictures where he
    // could hardly be read - folded up in a landing, half hidden - have no say in it: what was before and what comes after is compared)
    const cs = idx.map((i) => worth[i]).sort((x, y) => x - y), fair = cs[cs.length >> 1] * 1.5 + 3, all = idx.slice(); for (let t = idx.length - 1; t >= 0; t -= 1) if (worth[idx[t]] > fair && !pins.has(idx[t])) idx.splice(t, 1);
    if (idx.length <= 3) { idx.length = 0; idx.push(...all); }
    if (idx.length > 3) { const V = idx.map((i) => [0, 1, 2, 3].map((w) => swapped(out[i]!, w))), from = (j: number) => [j < 8 ? 1 : 3, 0];   // (seen from where the limb hangs and from the head, half and half: a hip hidden behind a bag jumps about, the head does not. An arm never jumps across the body from one picture to the next: that is dear)
      const acc = (A: Float64Array, B: Float64Array, C: Float64Array, g1: number, g2: number) => { let c = 0; for (const [j0, j1] of [[4, 8], [8, 12]]) { let best = 0; for (const way of [0, 1]) { let s = 0; for (let j = j0; j < j1; j += 1) { const r = from(j)[way], k = 2 * j, e = 2 * r, u = (B[k] - B[e] - A[k] + A[e]) / g1, v = (B[k + 1] - B[e + 1] - A[k + 1] + A[e + 1]) / g1, x = (C[k] - C[e] - B[k] + B[e]) / g2 - u, y = (C[k + 1] - C[e + 1] - B[k + 1] + B[e + 1]) / g2 - v; s += Math.min(1.6, 3 * (x * x + y * y) * rr) * (j % 2 ? 1 : 0.8); } best += s / 2; } c += best; } return c; };
      const pos = (A: Float64Array, B: Float64Array) => { let c = 0; for (const [j0, j1] of [[4, 8], [8, 12]]) { let best = 0; for (const way of [0, 1]) { let s = 0; for (let j = j0; j < j1; j += 1) { const r = from(j)[way], x = A[2 * j] - A[2 * r] - B[2 * j] + B[2 * r], y = A[2 * j + 1] - A[2 * r + 1] - B[2 * j + 1] + B[2 * r + 1]; s += Math.min(3, 0.5 * (x * x + y * y) * rr); } best += s / 2; } c += best; } return c; }, pin = (t: number, w: number) => (pins.size ? pinned(idx[t], V[t][w]) : 0);
      let C = new Float64Array(16).fill(1e9); for (let a = 0; a < 4; a += 1) for (let b = 0; b < 4; b += 1) C[a * 4 + b] = pos(V[0][a], V[1][b]) + pin(0, a) + pin(1, b) + (pins.size || !a ? 0 : 1e6); const K: Uint8Array[] = [];
      for (let t = 2; t < idx.length; t += 1) { const N = new Float64Array(16).fill(1e9), kk = new Uint8Array(16), g1 = idx[t - 1] - idx[t - 2], g2 = idx[t] - idx[t - 1]; for (let b = 0; b < 4; b += 1) for (let c = 0; c < 4; c += 1) { const q = (g2 < 4 ? 0.7 : 1) * pos(V[t - 1][b], V[t][c]) + pin(t, c); for (let a = 0; a < 4; a += 1) { const v = C[a * 4 + b] + q + (g1 < 4 && g2 < 4 ? acc(V[t - 2][a], V[t - 1][b], V[t][c], g1, g2) : 0); if (v < N[b * 4 + c]) { N[b * 4 + c] = v; kk[b * 4 + c] = a; } } } K.push(kk); C = N; }
      let z = 0; for (let q = 1; q < 16; q += 1) if (C[q] < C[z]) z = q; let b = z >> 2, c = z & 3; for (let t = idx.length - 1; t >= 2; t -= 1) { out[idx[t]] = V[t][c]; const a = K[t - 2][b * 4 + c]; c = b; b = a; } out[idx[1]] = V[1][c]; out[idx[0]] = V[0][b];
      // (the ones left out take the names that fit their neighbours best, from both sides inwards)
      const named = new Set(idx); for (let left = all.filter((i) => !named.has(i)); left.length;) { const now: number[] = []; for (const i of left) { const k1 = all.indexOf(i), by = [all[k1 - 1], all[k1 + 1]].filter((j) => named.has(j)); if (!by.length) continue; let w0 = 0, best = Infinity; for (let w = 0; w < 4; w += 1) { const J = swapped(out[i]!, w), v = by.reduce((x, j) => x + pos(out[j]!, J), 0) + pinned(i, J); if (v < best) { best = v; w0 = w; } } out[i] = swapped(out[i]!, w0); now.push(i); } if (!now.length) break; for (const i of now) named.add(i); left = left.filter((i) => !named.has(i)); } }
    s = e;
  }
  return out;
}

export type { HeadPick, HeadStory, SharpLike };
export { headStory };
