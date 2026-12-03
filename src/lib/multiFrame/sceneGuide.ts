// (Dec 3, Fable's design E: "a red line on the trampoline jumped between five places") WHAT STANDS STILL: a mark on the scenery goes where the scenery
// goes, and that is only where the camera slides. Nothing is searched by look. A map of the scenery seen so far is laid together, picture by picture,
// outwards from his picture. The man is taken out first. Upright edges say left and right, level edges say up and down: a ground line looks the same
// wherever it slides, so it says nothing about left and right. Nothing to go by = the camera stands still. A picture where none of the scenery is = "not there".
import { keep } from "./keep.ts";
type SharpLike = (input: string) => { metadata(): Promise<{ width?: number; height?: number }>; flatten(o: { background: string }): { resize(w: number, h: number, o: { kernel: "linear"; fit: "fill" }): { removeAlpha(): { raw(): { toBuffer(): Promise<Buffer> } } } } };
const W = 496, BX = 10, BY = 6, breathe = () => new Promise<void>((r) => setImmediate(r));
export type Slide = { x: number; y: number; fit: number } | null;
/** him on a picture, as the body reader has it: 12 places (head, neck, back, hip, elbow, hand, elbow, hand, knee, foot, knee, foot) and his head's radius, in a picture `wide` pixels wide */
export type Him = { wide: number; R: number; J: (i: number) => ArrayLike<number> | null };
const BONES = [[0, 1], [1, 2], [2, 3], [1, 4], [4, 5], [1, 6], [6, 7], [3, 8], [8, 9], [3, 10], [10, 11]];

/** Where the camera is on every picture, in picture pixels, from picture `own` (the scenery there is at x on own, at x + slide on i). null = another scene. */
async function measure(sharp: SharpLike, file: (i: number) => string, count: number, own: number, him?: Him | null): Promise<Slide[]> {
  const meta = await sharp(file(own)).metadata(), z = (meta.width ?? 0) / W, at: Slide[] = new Array(count).fill(null); if (!z || !meta.height) return at;
  const H = Math.round(meta.height / z), size = W * H;
  // a picture's edges: first the upright ones, then the level ones. 255 = he is there
  const edges = (p: Uint8Array, i: number): Uint8Array => {
    const g = new Float32Array(2 * size), o = new Uint8Array(2 * size);
    for (let y = 0; y < H - 1; y += 1) for (let x = 0; x < W - 1; x += 1) { const k = 3 * (y * W + x); let a = 0, b = 0; for (let c = 0; c < 3; c += 1) { a = Math.max(a, Math.abs(p[k + c] - p[k + 3 + c])); b = Math.max(b, Math.abs(p[k + c] - p[k + 3 * W + c])); } g[y * W + x] = Math.min(100, a); g[size + y * W + x] = Math.min(100, b); }
    for (let y = 1; y < H - 1; y += 1) for (let x = 1; x < W - 1; x += 1) { const q = y * W + x; o[q] = Math.min(200, (2 * g[q] + g[q - 1] + g[q + 1]) * 0.6); const r = size + q; o[r] = Math.min(200, (2 * g[r] + g[r - W] + g[r + W]) * 0.6); }
    const J = him?.J(i); if (J && him) { const f = W / him.wide, R = him.R * f, out = (x: number, y: number, r: number) => { for (let Y = Math.max(0, Math.ceil(y - r)); Y <= Math.min(H - 1, y + r); Y += 1) for (let X = Math.max(0, Math.ceil(x - r)); X <= Math.min(W - 1, x + r); X += 1) if ((X - x) ** 2 + (Y - y) ** 2 <= r * r) { o[Y * W + X] = 255; o[size + Y * W + X] = 255; } };
      out(J[0] * f, J[1] * f, 1.35 * R); for (const [a, b] of BONES) { const x0 = J[2 * a] * f, y0 = J[2 * a + 1] * f, x1 = J[2 * b] * f, y1 = J[2 * b + 1] * f, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (0.4 * R))), r = (a === 8 || a === 10 || a === 4 || a === 6 ? 0.65 : 0.45) * R; for (let e = 0; e <= n; e += 1) out(x0 + ((x1 - x0) * e) / n, y0 + ((y1 - y0) * e) / n, e === n && r > 0.5 * R ? 0.95 * R : r); } }
    // (what is joined to him - claws on his back, a bike, a horse - moves with him and is no scenery either. Only on white paper, and never along the ground line)
    if (J && him) {
      const ink = new Uint8Array(size); let n = 0; for (let k = 0; k < size; k += 1) if (p[3 * k] + p[3 * k + 1] + p[3 * k + 2] < 690) { ink[k] = 1; n += 1; }
      if (n < 0.25 * size) {
        const run = new Uint16Array(size), back = new Uint16Array(size), up = (r: Uint16Array, k: number) => Math.max(r[k], k >= W ? r[k - W] : 0, k + W < size ? r[k + W] : 0);
        for (let x = 1; x < W; x += 1) for (let y = 0; y < H; y += 1) { const k = y * W + x; if (ink[k]) run[k] = 1 + up(run, k - 1); } for (let x = W - 2; x >= 0; x -= 1) for (let y = 0; y < H; y += 1) { const k = y * W + x; if (ink[k]) back[k] = 1 + up(back, k + 1); }
        const ground = (k: number) => { if (run[k] + back[k] < 0.3 * W) return false; let t = 1; for (let q = k - W; q >= 0 && ink[q] && t < 9; q -= W) t += 1; for (let q = k + W; q < size && ink[q] && t < 9; q += W) t += 1; return t < 8; };
        const st: number[] = [], got = new Uint8Array(size); for (let k = 0; k < size; k += 1) if (o[k] === 255 && ink[k] && !ground(k)) { got[k] = 1; st.push(k); }
        while (st.length) { const k = st.pop()!, x = k % W; for (const q of [x ? k - 1 : -1, x < W - 1 ? k + 1 : -1, k - W, k + W]) if (q >= 0 && q < size && ink[q] && !got[q] && !ground(q)) { got[q] = 1; st.push(q); } }
        let left = false, right = false, big = 0; for (let k = 0; k < size; k += 1) big += got[k]; for (let y = 0; y < H; y += 1) { if (got[y * W + 2]) left = true; if (got[y * W + W - 3]) right = true; }   // (from edge to edge: that is the floor he stands on)
        if ((!left || !right) && big < 0.13 * size) for (let k = 0; k < size; k += 1) if (got[k]) for (let v = -2; v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) { const q = k + v * W + u; if (q >= 0 && q < size) { o[q] = 255; o[size + q] = 255; } }
      }
    }
    return o;
  };
  const E: Uint8Array[] = new Array(count), small: Uint8Array[] = new Array(count); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const p = new Uint8Array(await sharp(file(i)).flatten({ background: "#ffffff" }).resize(W, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer()), t: number[] = []; for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) { const k = 3 * (y * W + x); t.push(p[k], p[k + 1], p[k + 2]); } small[i] = Uint8Array.from(t); E[i] = edges(p, i); await breathe(); } }));
  // the map: nine pictures wide, three high, his picture in its middle
  const MW = 9 * W, MH = 3 * H, ox = 4 * W, oy = H, M = MW * MH, mean = [new Float32Array(M), new Float32Array(M)], seen = new Uint8Array(M);
  const lay = (e: Uint8Array, x: number, y: number) => { for (let Y = 2; Y < H - 2; Y += 1) { const b = (Y + oy - y) * MW + ox - x; if (Y + oy - y < 0 || Y + oy - y >= MH) continue; for (let X = 2; X < W - 2; X += 1) { const q = Y * W + X; if (e[q] === 255) continue; const k = b + X; if (ox - x + X < 0 || ox - x + X >= MW) continue; const n = (seen[k] = Math.min(16, seen[k] + 1)); mean[0][k] += (e[q] - mean[0][k]) / n; mean[1][k] += (e[size + q] - mean[1][k]) / n; } } };
  type Pts = { x: Int16Array; y: Int16Array; v: Float32Array; w: Float32Array; q: Uint8Array; n: number; blocks: number };
  /** the scenery in view from there: the map's edges that stay where they are, [upright, level]. Every part of the picture has its say, not only the busiest */
  const scenery = (x: number, y: number, few: number): Pts[] => mean.map((m) => {
    const px: number[] = [], py: number[] = [], v: number[] = [], bl: number[] = [], sum = new Float32Array(BX * BY); for (let Y = 3; Y < H - 3; Y += 1) { const r = Y + oy - y; if (r < 0 || r >= MH) continue; for (let X = 3; X < W - 3; X += 1) { const c = ox - x + X; if (c < 0 || c >= MW) continue; const k = r * MW + c; if (seen[k] < few || m[k] < 24) continue; const q = BX * ((BY * Y / H) | 0) + ((BX * X / W) | 0); px.push(X); py.push(Y); v.push(m[k]); bl.push(q); sum[q] += m[k]; } }
    const st = Math.max(1, Math.ceil(px.length / 2600)), n = Math.ceil(px.length / st), P: Pts = { x: new Int16Array(n), y: new Int16Array(n), v: new Float32Array(n), w: new Float32Array(n), q: new Uint8Array(n), n, blocks: 0 }; for (let j = 0; j < n; j += 1) { const k = j * st; P.x[j] = px[k]; P.y[j] = py[k]; P.v[j] = v[k]; P.w[j] = v[k] / Math.sqrt(sum[bl[k]]); P.q[j] = bl[k]; } for (const s of sum) if (s > 400) P.blocks += 1; return P;
  });
  /** how much of that scenery is there when the camera slides by dx, dy more. Behind him or out of the picture = it says nothing */
  const there = (P: Pts, e: Uint8Array, off: number, dx: number, dy: number, st: number): number => { let a = 0, b = 0, all = 0; for (let j = 0; j < P.n; j += st) { const w = P.w[j]; all += w; const X = P.x[j] + dx, Y = P.y[j] + dy; if (X < 2 || Y < 2 || X >= W - 2 || Y >= H - 2) continue; const q = e[off + Y * W + X]; if (q === 255) continue; b += w; a += w * Math.min(1, q / P.v[j]); } return b > 0.3 * all && b > 0 ? a / b : 0; };
  const both = (P: Pts[], e: Uint8Array, dx: number, dy: number, st: number) => { const f = [P[0].blocks > 1 ? 1 : 0.0, P[1].blocks > 1 ? 1 : 0.0], t = f[0] + f[1]; return t ? (f[0] * (f[0] ? there(P[0], e, 0, dx, dy, st) : 0) + f[1] * (f[1] ? there(P[1], e, size, dx, dy, st) : 0)) / t : 0; };
  /** the camera slides only when the WHOLE scenery does: every part of the picture that shows some has one vote (and it must reach over a good part of the picture: not a bat someone lifts, not a tree that falls: the ground beside it says no) */
  const agreed = (P: Pts[], e: Uint8Array, dx: number, dy: number): boolean => { let yes = 0, no = 0, l = 99, r = -1; for (const t of [0, 1]) { const p = P[t], off = t ? size : 0, a = new Float32Array(BX * BY), b = new Float32Array(BX * BY), w = new Float32Array(BX * BY); for (let j = 0; j < p.n; j += 1) { const X = p.x[j] + dx, Y = p.y[j] + dy; if (X < 2 || Y < 2 || X >= W - 2 || Y >= H - 2) continue; const m = e[off + Y * W + X], s = e[off + p.y[j] * W + p.x[j]]; if (m === 255 || s === 255) continue; const q = p.q[j], v = p.v[j]; w[q] += v; a[q] += Math.min(v, m); b[q] += Math.min(v, s); } for (let q = 0; q < w.length; q += 1) if (w[q] > 60) { const g = (a[q] - b[q]) / w[q], u = Math.min(1, w[q] / 400); if (g > 0.05) { yes += u; l = Math.min(l, q % BX); r = Math.max(r, q % BX); } else if (g < -0.05) no += u; } } return yes > 2 && r - l > 2 && yes > 1.7 * no; };
  const much = (e: Uint8Array) => { let c = 0; for (let k = 0; k < 2 * size; k += 3) if (e[k] > 40 && e[k] < 255) c += 1; return c; }, usually = much(E[own]);
  /** a cut: a good part of the picture is another colour at once. Two men who fight on white paper are no cut */
  const cut = (i: number, j: number) => { const a = small[i], b = small[j]; let c = 0; for (let k = 0; k < a.length; k += 3) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 90) c += 3; return c > 0.09 * a.length; };
  for (let n = 0; n < 3; n += 1) lay(E[own], 0, 0); at[own] = { x: 0, y: 0, fit: 1 };
  for (const dir of [1, -1]) {
    let x = 0, y = 0, vx = 0, vy = 0, n = 0, away = false, vain = 0;
    for (let i = own + dir; i >= 0 && i < count; i += dir) {
      const e = E[i], P = scenery(x, y, 3), canX = P[0].blocks > 1; n += 1; if (n % 4 === 0) await breathe();
      const stay = both(P, e, 0, 0, 1); let b = [0, 0, stay]; const beats = (v: number, than: number) => v > than + 0.035 && v > 1.06 * than;
      if (P[0].blocks + P[1].blocks < 2) { at[i] = { x: x * z, y: y * z, fit: 0 }; lay(e, x, y); continue; }   // (nothing but him on white paper)
      const climb = (sx: number, sy: number, r: number) => { let t = [sx, sy, both(P, e, sx, sy, 1)]; for (const s of r > 2 ? [4, 2, 1] : [2, 1]) for (let k = 0; k < 12; k += 1) { const [a, c] = t; let ok = false; for (const [ux, uy] of [[s, 0], [-s, 0], [0, s], [0, -s], [s, s], [-s, -s], [s, -s], [-s, s]]) { if (!canX && ux) continue; const v = both(P, e, a + ux, c + uy, 1); if (v > t[2] + 1e-4) { t = [a + ux, c + uy, v]; ok = true; } } if (!ok) break; } return t; };
      const near = climb(0, 0, 2); if (beats(near[2], stay)) b = near; if (vx || vy) { const c = climb(vx, vy, 2); if (beats(c[2], stay) && c[2] > b[2] + 0.005) b = c; }
      if (b[2] < 0.6 && (vain < 5 || n % 6 === 0 || cut(i, i - dir))) { vain += 1; const far: number[][] = [], jump = away || cut(i, i - dir), rx = !canX ? 0 : jump ? Math.round(0.6 * W) : 48, ry = jump ? Math.round(H / 3) : 24; for (let dy = -ry; dy <= ry; dy += 4) for (let dx = -rx; dx <= rx; dx += 4) far.push([dx, dy, both(P, e, dx, dy, 5)]);   /* (a camera never leaps from one picture to the next, only a cut does) */ far.sort((p, q) => q[2] - p[2]); for (const [dx, dy] of far.slice(0, 8)) { const c = climb(dx, dy, 4); if (c[2] > b[2] + 0.12 && c[2] > 1.3 * b[2] && c[2] > 0.5) { b = c; vain = 0; } } }
      if ((b[0] || b[1]) && (b[2] < 0.42 || !agreed(P, e, b[0], b[1]))) b = [0, 0, stay];
      if (b[2] < 0.22 && !away && !cut(i, i - dir) && much(e) < 0.5 * usually) { at[i] = { x: x * z, y: y * z, fit: 0 }; vx = 0; vy = 0; continue; }   // (it went away and nothing came instead: words that fade, a car that left. The camera is where it was)
      if (b[2] < 0.22 && P[0].blocks + P[1].blocks > 4 && (away || cut(i, i - dir))) { away = true; vx = 0; vy = 0; continue; }   // (none of the scenery is there: a cut, another scene)
      away = false; vx = b[0]; vy = b[1]; x += b[0]; y += b[1]; at[i] = { x: x * z, y: y * z, fit: b[2] }; lay(e, x, y);
    }
  }
  return at;
}

const found = keep("camera", () => new Map<string, Promise<Slide[]>>());
/** the same, measured once for a clip (key = its folder) and asked from any of its pictures */
export async function slidesOf(sharp: SharpLike, file: (i: number) => string, count: number, own: number, him?: Him | null, key = ""): Promise<Slide[]> {
  if (!key) return measure(sharp, file, count, own, him);
  const take = (k: string, from: number) => { let job = found.get(k); if (!job) { job = measure(sharp, file, count, from, him); found.set(k, job); job.catch(() => found.delete(k)); for (const o of [...found.keys()].slice(0, -6)) found.delete(o); } return job; };
  const name = `${key}|${count}|${him ? 1 : 0}|`, a = await take(name + "0", 0), o = a[own]; return o ? a.map((s) => (s ? { x: s.x - o.x, y: s.y - o.y, fit: s.fit } : null)) : take(name + own, own);   // (his picture lies in another scene than the first one: measured from there)
}

/** Where a mark on the scenery (its box on picture `own`, picture pixels) goes on every picture: [picture, dx, dy, 0, 1]. [picture, 0, 0, 0, 0] = the scenery is not there
 *  (a cut), or it is out of the picture. null = what is under the mark is no scenery: it moves by itself, or it is gone for most of the clip. sure = only when it
 *  stands still on practically every picture (asked when something that looks a little like a head - a facet of a rock - is near). */
export async function sceneGuide(sharp: SharpLike, file: (i: number) => string, count: number, own: number, box: { x: number; y: number; w: number; h: number }, him?: Him | null, key = "", sure = false): Promise<number[][] | null> {
  const cam = await slidesOf(sharp, file, count, own, him, key), meta = await sharp(file(own)).metadata(), FW = 992, z = (meta.width ?? 0) / FW; if (!z || !meta.height || own < 0 || own >= count) return null;
  const H = Math.round(meta.height / z), cx = (box.x + box.w / 2) / z, cy = (box.y + box.h / 2) / z, a = Math.min(220, Math.max(50, box.w / (2 * z) + 28)), b = Math.min(220, Math.max(50, box.h / (2 * z) + 28));
  const read = async (i: number) => new Uint8Array(await sharp(file(i)).flatten({ background: "#ffffff" }).resize(FW, H, { kernel: "linear", fit: "fill" }).removeAlpha().raw().toBuffer());
  const seg = (J: ArrayLike<number>, f: number) => BONES.map(([p, q]) => [J[2 * p] * f, J[2 * p + 1] * f, J[2 * q] * f, J[2 * q + 1] * f]), isHim = (i: number) => { const J = him?.J(i); if (!J || !him) return () => false; const f = FW / him.wide, R = him.R * f, S = seg(J, f), hx = J[0] * f, hy = J[1] * f; return (x: number, y: number) => { if ((x - hx) ** 2 + (y - hy) ** 2 < 1.8 * R * R) return true; for (const [x0, y0, x1, y1] of S) { const ux = x1 - x0, uy = y1 - y0, t = Math.max(0, Math.min(1.2, ((x - x0) * ux + (y - y0) * uy) / (ux * ux + uy * uy || 1))); if ((x - x0 - t * ux) ** 2 + (y - y0 - t * uy) ** 2 < 0.16 * R * R) return true; } return false; }; };
  // what is round his mark, without him: points, the ones at an edge count most
  const p0 = await read(own), h0 = isHim(own), T: number[] = []; let look = 0;
  for (let y = Math.ceil(cy - b); y <= cy + b; y += 2) for (let x = Math.ceil(cx - a); x <= cx + a; x += 2) { if (x < 2 || y < 2 || x >= FW - 2 || y >= H - 2 || h0(x, y)) continue; const k = 3 * (y * FW + x); let g = 0; for (let c = 0; c < 3; c += 1) g = Math.max(g, Math.abs(p0[k + c - 6] - p0[k + c + 6]), Math.abs(p0[k + c - 6 * FW] - p0[k + c + 6 * FW])); const w = 0.04 + Math.min(1, g / 120); if (w > 0.4) look += 1; T.push(x, y, p0[k], p0[k + 1], p0[k + 2], w); }
  const n = T.length / 6, out: number[][] = [], put = (i: number, x: number, y: number) => { const X = cx + x, Y = cy + y; if (X > -box.w / z && Y > -box.h / z && X < FW + box.w / z && Y < H + box.h / z) out.push([i, Math.round(x * z), Math.round(y * z), 0, 1]); else out.push([i, 0, 0, 0, 0]); }, none = (i: number) => out.push([i, 0, 0, 0, 0]);   // (0 times as big = surely not there: never filled in)
  if (look < 25) { if (sure) return null; cam.forEach((s, i) => { if (i === own) return; if (s) put(i, s.x / z, s.y / z); else none(i); }); return out; }   // (an empty wall, paper: it goes with the camera)
  // (the pictures are read a few ahead, on the way)
  const ahead = new Map<number, Promise<Uint8Array>>(), next = (i: number, dir: number) => { for (let k = 0; k < 4; k += 1) { const j = i + k * dir; if (j >= 0 && j < count && cam[j] && !ahead.has(j)) { const r = read(j); r.catch(() => undefined); ahead.set(j, r); } } const r = ahead.get(i)!; ahead.delete(i); return r; };
  // (what is UNDER his mark must stay too, not only what is round it: a ball in front of a wall)
  const under: number[] = []; for (let j = 0; j < n; j += 1) if (Math.abs(T[6 * j] - cx) <= Math.max(6, (0.55 * box.w) / z) && Math.abs(T[6 * j + 1] - cy) <= Math.max(6, (0.55 * box.h) / z)) under.push(6 * j); let same = 0, asked = 0;
  let fits = 0, all = 0;
  for (const dir of [1, -1]) {
    let x = 0, y = 0, was = cam[own]!;
    for (let i = own + dir; i >= 0 && i < count; i += dir) {
      const s = cam[i]; if (!s) { none(i); continue; } if (i % 5 && (Math.abs(x) > 1.6 * FW)) { none(i); x += (s.x - was.x) / z; y += (s.y - was.y) / z; was = s; continue; } const gx = x + (s.x - was.x) / z, gy = y + (s.y - was.y) / z; was = s;
      const p = await next(i, dir), him2 = isHim(i), fit = (dx: number, dy: number, st: number): [number, number] => { let e = 0, w = 0, t = 0; for (let j = 0; j < n; j += st) { const k = 6 * j, X = Math.round(T[k] + dx), Y = Math.round(T[k + 1] + dy), v = T[k + 5]; t += v; if (X < 0 || Y < 0 || X >= FW || Y >= H || him2(X, Y)) continue; const q = 3 * (Y * FW + X), d = Math.max(Math.abs(p[q] - T[k + 2]), Math.abs(p[q + 1] - T[k + 3]), Math.abs(p[q + 2] - T[k + 4])); w += v; e += v * Math.min(1, d / 100); } return [w > 0.3 * t ? 1 - e / w : -1, w / (t || 1)]; };
      const st = Math.max(1, Math.floor(n / 900)), start = fit(gx, gy, st); let best = [gx, gy, start[0]];
      if (start[0] >= 0) { all += 1; if (start[0] < 0.97) for (const [u, v] of [[gx, gy], [x, y], [s.x / z, s.y / z]]) { let t = [u, v, fit(u, v, st)[0] - (u === gx && v === gy ? 0 : 0.03)]; for (const r of [4, 2, 1]) for (let k = 0; k < 4; k += 1) { let ok = false; const [tx, ty] = t; for (const [ex, ey] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { if (Math.abs(tx + ex - u) > 12 || Math.abs(ty + ey - v) > 12) continue; const f = fit(tx + ex, ty + ey, st)[0]; if (f > t[2] + 0.004) { t = [tx + ex, ty + ey, f]; ok = true; } } if (!ok) break; } if (t[2] > best[2] + 0.03) best = t; } const cf = fit(s.x / z, s.y / z, st)[0]; if (cf > 0.72 && cf > best[2] - 0.08) best = [s.x / z, s.y / z, cf];   // (the camera's own place, as good: never off with a thing that passes)
        if (best[2] > (sure ? 0.78 : 0.55)) { fits += 1; let on = 0, of = 0; for (const k of under) { const X = Math.round(T[k] + best[0]), Y = Math.round(T[k + 1] + best[1]); if (X < 0 || Y < 0 || X >= FW || Y >= H || him2(X, Y)) continue; const q = 3 * (Y * FW + X); of += 1; if (Math.max(Math.abs(p[q] - T[k + 2]), Math.abs(p[q + 1] - T[k + 3]), Math.abs(p[q + 2] - T[k + 4])) < 70) on += 1; } if (of > 0.5 * under.length && of > 5) { asked += 1; if (on > 0.5 * of) same += 1; } } else best = [gx, gy, best[2]]; }
      [x, y] = best; put(i, x, y); if (i % 3 === 0) await breathe();
    }
  }
  // (Dec 3 night: a sun in the empty sky dipped each time the mat far below it bent) nothing at all under his mark, only paper or plain wall: the camera alone says where it goes
  const bare = !under.some((k) => T[k + 5] > 0.3), still = bare ? out.map((q) => { const s = cam[q[0]]; return s && q[4] ? [q[0], Math.round(s.x), Math.round(s.y), 0, 1] : q; }) : out;
  return (all && fits < (sure ? 0.96 : 0.7) * all) || (sure && (all < 5 || same < 0.96 * asked)) || (asked > 4 && same < 0.6 * asked) || !out.some((q) => q[4] > 0) ? null : still;
}
