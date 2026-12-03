// (Dec 3, Oliver: "big objects") HE RUBBED OUT A THING THAT STANDS STILL: a hoop, a boat, a target on a tree. What he rubbed out IS the thing - it is not guessed
// again from its colours (the target became the trunk, the cart lost its wheels). On every frame where it still stands there, the whole place is put back to how
// it looks without it (one picture of the place for the whole clip: pieceTrack.stillBehind + fillHole.ts), and only what passes IN FRONT of it stays:
// what looks neither like the thing nor like the place behind it. Frames where it moves are left to the trackers. No AI, nothing paid.
import { segment, stillBehind, type Half, type HalfMask, type Still } from "./pieceTrack.ts";

type Seen = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };
export type Gone = { masks: Map<number, HalfMask>; still: Still; /** on how many of the pictures it stands there */ share: number; /** (movePlace.ts) someone passes in front of it: he stays in front when it is moved */ under: boolean };

const grow = (m: Uint8Array, w: number, h: number, r: number): Uint8Array => { let a = m; for (let k = 0; k < r; k += 1) { const b = a.slice(); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!a[q] && ((x && a[q - 1]) || (x + 1 < w && a[q + 1]) || (y && a[q - w]) || (y + 1 < h && a[q + w]))) b[q] = 1; } a = b; } return a; };
const shrink = (m: Uint8Array, w: number, h: number, r: number): Uint8Array => { const n = new Uint8Array(m.length); for (let q = 0; q < m.length; q += 1) n[q] = m[q] ? 0 : 1; const g = grow(n, w, h, r); for (let q = 0; q < m.length; q += 1) g[q] = g[q] ? 0 : 1; return g; };

/** A rough rub-out also takes sky, sea or wall beside the thing: those pieces run on outside it over a long stretch of its edge. They stay, the rest is the thing.
 *  (A leg that is cut off only touches the edge with its width: that is the thing.) Half of a big thing rubbed out: only the piece with the longest edge is background. */
export function trimRub(O: Half, R: Uint8Array): Uint8Array {
  const W = O.w, H = O.h, d = O.rgb, lab = new Int32Array(W * H).fill(-1), area: number[] = [], edge: number[] = [], col: number[][] = []; let n = 0;
  const apart = (p: number, q: number) => Math.abs(d[3 * p] - d[3 * q]) + Math.abs(d[3 * p + 1] - d[3 * q + 1]) + Math.abs(d[3 * p + 2] - d[3 * q + 2]);
  for (let s = 0; s < R.length; s += 1) { if (!R[s]) continue; n += 1; if (lab[s] >= 0) continue; const l = area.length, st = [s], c = [0, 0, 0]; let a = 0, e = 0; lab[s] = l;
    while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; a += 1; for (let i = 0; i < 3; i += 1) c[i] += d[3 * q + i]; let out = false;
      for (const z of [x ? q - 1 : -1, x + 1 < W ? q + 1 : -1, y ? q - W : -1, y + 1 < H ? q + W : -1]) { if (z < 0 || apart(q, z) > 16 || Math.abs(d[3 * z] - c[0] / a) + Math.abs(d[3 * z + 1] - c[1] / a) + Math.abs(d[3 * z + 2] - c[2] / a) > 110) continue; if (!R[z]) { out = true; continue; } if (lab[z] < 0) { lab[z] = l; st.push(z); } }
      if (out) e += 1; }
    area.push(a); edge.push(e); col.push(c.map((v) => v / a)); }
  const cut = (back: (l: number) => boolean) => { const T = new Uint8Array(R.length); let c = 0; for (let q = 0; q < R.length; q += 1) if (R[q] && !back(lab[q])) { T[q] = 1; c += 1; } return { T, c }; };
  const long = (l: number) => edge[l] >= 12 && edge[l] >= 0.6 * Math.sqrt(area[l]), a = cut(long); if (a.c >= 0.15 * n) return a.T;
  let top = 0; for (let l = 1; l < edge.length; l += 1) if (edge[l] > edge[top]) top = l;
  const b = cut((l) => long(l) && Math.abs(col[l][0] - col[top][0]) + Math.abs(col[l][1] - col[top][1]) + Math.abs(col[l][2] - col[top][2]) < 60); return b.c >= 0.15 * n ? b.T : R;
}

export async function goneStill(read: (i: number) => Promise<Half>, readSeen: (i: number) => Promise<Seen>, count: number, own: number, rubbed: (x: number, y: number) => boolean, thing: HalfMask | null): Promise<Gone | null> {
  const t0 = performance.now(), O = await read(own), { w: W, h: H } = O; let R: Uint8Array = new Uint8Array(W * H), n = 0; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (rubbed(x, y)) { R[y * W + x] = 1; n += 1; }
  if (n < 400) return null;   // (a small thing, a line: the trackers)
  // what he means: what he rubbed - or, when that was only a scribble on it (hardly any of its pieces is really covered), the thing made out under it as well
  // (rubbed out in stripes: the gaps between the strokes are meant too)
  const rub = square(square(R, W, H, 8), W, H, -8); for (let q = 0; q < R.length; q += 1) if (R[q]) rub[q] = 1; R = trimRub(O, rub); n = 0; for (let q = 0; q < R.length; q += 1) n += R[q]; if (n < 400) return null;
  const seg = segment(O), hit = new Int32Array(seg.n); for (let q = 0; q < R.length; q += 1) if (R[q]) hit[seg.lab[q]] += 1;
  let covered = 0; for (let l = 0; l < seg.n; l += 1) if (hit[l] && hit[l] >= 0.8 * seg.cnt[l]) covered += hit[l];
  const T = R.slice(); if (covered < 0.35 * n && thing) for (let y = 0; y < thing.h; y += 1) for (let x = 0; x < thing.w; x += 1) if (thing.m[y * thing.w + x]) T[(thing.y0 + y) * W + thing.x0 + x] = 1;
  // (a piece he nearly rubbed out whole: the bit he missed, close by)
  const close = square(T, W, H, 12); for (let q = 0; q < T.length; q += 1) if (!T[q] && close[q] && hit[seg.lab[q]] >= 0.5 * seg.cnt[seg.lab[q]] && seg.cnt[seg.lab[q]] < 0.5 * n) T[q] = 1;
  // (the edge he missed: what hangs together with it close by, in colours that it has much of and the rest of the picture hardly any)
  { const near = square(T, W, H, 18), bin = (q: number) => ((O.rgb[3 * q] >> 5) << 6) | ((O.rgb[3 * q + 1] >> 5) << 3) | (O.rgb[3 * q + 2] >> 5), a = new Float32Array(512), b = new Float32Array(512); let an = 0, bn = 0;
    for (let q = 0; q < T.length; q += 1) if (T[q]) { an += 1; a[bin(q)] += 1; } else if (!near[q]) { bn += 1; b[bin(q)] += 1; }
    const st: number[] = [], mine = (q: number) => { const k = bin(q); return k !== 511 && a[k] >= 0.01 * an && b[k] / Math.max(1, bn) < (0.02 * a[k]) / an; }; for (let q = 0; q < T.length; q += 1) if (T[q]) st.push(q);
    while (st.length) { const q = st.pop()!, x = q % W, y = (q / W) | 0; for (let v = -2; v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) { const X = x + u, Y = y + v, z = Y * W + X; if (X < 0 || Y < 0 || X >= W || Y >= H || T[z] || !near[z] || !mine(z)) continue; T[z] = 1; st.push(z); } } }
  // (its pale shadow: too light to be noticed as rubbed out. A pale patch that touches it and lies nearly all inside the place he rubbed goes with it)
  { let a0 = W, b0 = H, a1 = -1, b1 = -1; for (let q = 0; q < rub.length; q += 1) if (rub[q]) { const x = q % W, y = (q / W) | 0; if (x < a0) a0 = x; if (x > a1) a1 = x; if (y < b0) b0 = y; if (y > b1) b1 = y; }
    const inside = (q: number) => { const x = q % W, y = (q / W) | 0; return x >= a0 - 4 && x <= a1 + 4 && y >= b0 - 4 && y <= b1 + 4; }, pale = (q: number) => { const s = O.rgb[3 * q] + O.rgb[3 * q + 1] + O.rgb[3 * q + 2]; return s < 740 && s > 560; }, touch = square(T, W, H, 3), seen = new Uint8Array(W * H);
    for (let y = Math.max(0, b0); y <= b1; y += 1) for (let x = Math.max(0, a0); x <= a1; x += 1) { const s = y * W + x; if (T[s] || seen[s] || !touch[s] || !pale(s)) continue; const st = [s], all: number[] = []; seen[s] = 1; let n1 = 0, white = 0, other = 0; while (st.length && all.length < 60000) { const q = st.pop()!, X = q % W; all.push(q); if (inside(q)) n1 += 1; for (const z of [X ? q - 1 : -1, X + 1 < W ? q + 1 : -1, q - W, q + W]) if (z >= 0 && z < seen.length && !T[z]) { if (pale(z)) { if (seen[z]) continue; } else { if (O.rgb[3 * z] + O.rgb[3 * z + 1] + O.rgb[3 * z + 2] >= 740) white += 1; else other += 1; continue; } if ( Math.abs(O.rgb[3 * z] - O.rgb[3 * q]) + Math.abs(O.rgb[3 * z + 1] - O.rgb[3 * q + 1]) + Math.abs(O.rgb[3 * z + 2] - O.rgb[3 * q + 2]) < 24) { seen[z] = 1; st.push(z); } } }
      if (all.length >= 60 && white > other && n1 >= 0.85 * all.length) for (const q of all) T[q] = 1; } }
  const core: number[] = []; for (let q = 0; q < T.length; q += 1) if (T[q]) core.push(q);
  let x0 = W, y0 = H, x1 = -1, y1 = -1; const near = grow(square(square(T, W, H, 9), W, H, -9), W, H, 3); for (let q = 0; q < T.length; q += 1) if (T[q]) near[q] = 1; for (let q = 0; q < near.length; q += 1) if (near[q]) { const x = q % W, y = (q / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, box: HalfMask = { x0, y0, w, h, m: new Uint8Array(w * h), count: 0 }; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (near[(y0 + y) * W + x0 + x]) { box.m[y * w + x] = 1; box.count += 1; }
  const apart = (A: Uint8Array, p: number, B: Uint8Array, q: number) => Math.abs(A[3 * p] - B[3 * q]) + Math.abs(A[3 * p + 1] - B[3 * q + 1]) + Math.abs(A[3 * p + 2] - B[3 * q + 2]);
  const like = (rgb: Uint8Array, q: number, r: number, tol: number) => { const x = q % W, y = (q / W) | 0; if (apart(rgb, q, O.rgb, q) < tol) return true; for (let b = -r; b <= r; b += 1) for (let a = -r; a <= r; a += 1) if ((a || b) && x + a >= 0 && y + b >= 0 && x + a < W && y + b < H && T[q + b * W + a] && apart(rgb, q, O.rgb, q + b * W + a) < tol) return true; return false; };
  // does it stand there? (its rim tells: inside a plain thing everything looks the same)
  const inner = shrink(T, W, H, 2), rim = core.filter((q) => !inner[q]), step = Math.max(1, Math.floor(rim.length / 3000)), ask = rim.filter((_, k) => k % step === 0), there = new Float32Array(count);
  const each = async (work: (i: number) => Promise<void>) => { let k = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (k < count) { const i = k; k += 1; await work(i); } })); };
  await each(async (i) => { if (i === own) { there[i] = 1; return; } const f = await read(i); if (f.w !== W || f.h !== H) return; let y = 0; for (const q of ask) if (like(f.rgb, q, 1, 70)) y += 1; there[i] = y / Math.max(1, ask.length); });
  const stands: number[] = []; for (let i = 0; i < count; i += 1) if (there[i] >= 0.72) stands.push(i); const still4 = stands.length >= Math.max(8, 0.35 * count);
  if (process.env.MF_DEBUG) console.log("gone: rubbed", n, "thing", core.length, "stands", stands.length, "of", count, Array.from(there, (v) => (v * 9.99) | 0).join(""));
  // (a small thing that moves - a hand, a leg of a figure: the trackers know bodies better)
  if (n < 2500 && stands.length < 0.95 * count) return null;
  // (a stick figure that moves is made of lines, not of solid pieces: not here)
  if (!still4) { const t = square(T, W, H, -3); let k = 0; for (let q = 0; q < t.length; q += 1) k += t[q]; if (k < 0.6 * core.length) return null; }
  // the place without it, once for the whole clip
  const small = (still: Still): Uint8Array => { const P = new Uint8Array(W * H * 3); for (let q = 0; q < W * H; q += 1) { const x = q % W, y = (q / W) | 0; for (let i = 0; i < 3; i += 1) { let v = 0; for (let k = 0; k < 4; k += 1) { const g = 4 * ((2 * y + (k >> 1)) * still.width + 2 * x + (k & 1)); v += (still.data[g + i] * still.data[g + 3]) / 255 + 255 - still.data[g + 3]; } P[3 * q + i] = v / 4; } } return P; };
  const pick = still4 ? [...new Set([own, ...Array.from({ length: 8 }, (_, k) => stands[Math.round((k * (stands.length - 1)) / 7)])])] : [...new Set([own, ...Array.from({ length: 9 }, (_, k) => Math.round((k * (count - 1)) / 8))])];
  // (a thing that sways a little: with room for that round it)
  const room: HalfMask = still4 ? box : (() => { const g = square(near, W, H, 24), m: HalfMask = { x0: 0, y0: 0, w: W, h: H, m: g, count: 0 }; for (let q = 0; q < g.length; q += 1) m.count += g[q]; return m; })();
  let still: ReturnType<typeof stillBehind> = stillBehind(await Promise.all(pick.map(async (i) => ({ pic: await readSeen(i), hm: room }))), true); if (process.env.MF_DEBUG) console.log("gone: same place on", still?.same.toFixed(2)); if (!still || (!still4 && still.same < 0.6)) return null;   // (the camera moves)
  let P = small(still);
  // (where nothing of its own colours is anywhere on the picture: it is not there)
  const box0 = new Uint8Array(W * H); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (box.m[y * w + x]) box0[(y0 + y) * W + x0 + x] = 1;
  const absent = new Set<number>(), masks = new Map<number, HalfMask>([[own, { ...box, all: true }]]);
  // (colours of everything else on his frame. A small spot of a colour that is nowhere else - the light wood of the cut - belongs to the thing)
  const others = new Float32Array(4096), bin4 = (d: Uint8Array, q: number) => ((d[3 * q] >> 4) << 8) | ((d[3 * q + 1] >> 4) << 4) | (d[3 * q + 2] >> 4); let on = 0; for (let q = 0; q < T.length; q += 1) if (!T[q] && O.rgb[3 * q] + O.rgb[3 * q + 1] + O.rgb[3 * q + 2] < 725) { on += 1; others[bin4(O.rgb, q)] += 1; }
  // (where it stands: the whole place goes back, only what passes in front stays)
  let fronts = 0; const standing = async (i: number): Promise<void> => { const f = await read(i); { let off = 0; for (let q = 0; q < W * H; q += 3) if (!box0[q] && apart(f.rgb, q, P, q) > 90) off += 3; if (off > 0.13 * W * H) return; }   // (another scene: an X-ray picture that flashes up)
    const front = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const k = y * w + x, q = (y0 + y) * W + x0 + x; if (box.m[k] && apart(f.rgb, q, P, q) > 70 && !like(f.rgb, q, 2, 75)) front[k] = 1; }
    // (specks - the thing is drawn a little differently on every frame - are no one passing: only what is 4 wide somewhere, or long)
    const solid = grow(shrink(front, w, h, 1), w, h, 2), seen = new Uint8Array(w * h), keep = new Uint8Array(w * h);
    for (let k = 0; k < front.length; k += 1) { if (!front[k] || seen[k]) continue; const st = [k], all = [k]; seen[k] = 1; let core2 = 0, a = w, b = h, c = -1, d = -1; while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; if (solid[q]) core2 += 1; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; for (let v = -1; v <= 1; v += 1) for (let u = -1; u <= 1; u += 1) { const X = x + u, Y = y + v, z = Y * w + X; if (X < 0 || Y < 0 || X >= w || Y >= h || seen[z] || !front[z]) continue; seen[z] = 1; st.push(z); all.push(z); } }
      if ((core2 >= 30 && all.length >= 50) || Math.max(c - a, d - b) >= 22) { let el = 0, edge = false; for (const q of all) { const x = q % w, y = (q / w) | 0; if (others[bin4(f.rgb, (y0 + y) * W + x0 + x)] >= 0.002 * on) el += 1; if (!x || !y || x === w - 1 || y === h - 1 || !box.m[q - 1] || !box.m[q + 1] || !box.m[q - w] || !box.m[q + w]) edge = true; }
        if (all.length < 0.06 * box.count && el < 0.3 * all.length && !edge) continue; for (const q of all) keep[q] = 1; } }
    { let k = 0; for (let q = 0; q < keep.length; q += 1) k += keep[q]; if (k > 0.004 * box.count) fronts += 1; }
    const stay = grow(shrink(grow(keep, w, h, 2), w, h, 2), w, h, 1), m = box.m.slice(); let cnt = 0; for (let k = 0; k < m.length; k += 1) { if (stay[k]) m[k] = 0; if (m[k]) cnt += 1; }
    if (cnt > 0) masks.set(i, { x0, y0, w, h, m, count: cnt, all: true }); };
  const round = async (every: number) => { await each(async (i) => { if (i !== own && there[i] >= 0.72) await standing(i); }); const got = new Set(masks.keys()); if (got.size < count || stands.length < 0.95 * count) await moved(read, count, own, O, T, rub, P, still!, masks, there, every, absent); return got; };
  await round(3);
  if (stands.length < 0.95 * count) {
    // (now that it is known where it is on the others: the place once more - what it covered on one frame is seen on another - and once more where it is)
    const found = [...masks.keys()].sort((a, b) => a - b), seenOn = [...new Set([own, ...Array.from({ length: 10 }, (_, k) => found[Math.round((k * (found.length - 1)) / 9)])])];
    // (where it stands, its whole place is covered - by it or by who passes in front: that is never the place behind it)
    const covering = (m: HalfMask, st: boolean): HalfMask => { if (!st) return m; const a: HalfMask = { x0: 0, y0: 0, w: W, h: H, m: new Uint8Array(W * H), count: 0 }; for (const k of [m, box]) for (let y = 0; y < k.h; y += 1) for (let x = 0; x < k.w; x += 1) if (k.m[y * k.w + x]) a.m[(k.y0 + y) * W + k.x0 + x] = 1; return a; };
    const again = stillBehind(await Promise.all(seenOn.map(async (i) => ({ pic: await readSeen(i), hm: covering(masks.get(i)!, there[i] >= 0.45) }))), true); if (again) { still = again; P = small(again); masks.clear(); absent.clear(); masks.set(own, { ...box, all: true }); await round(1); } else if (masks.size < count) await round(1);
    // (a few left over: as if it stood there. More than a few: the trackers look for it)
    if (masks.size + absent.size >= 0.95 * count) for (let i = 0; i < count; i += 1) if (!masks.has(i) && !absent.has(i) && there[i] >= 0.45) await standing(i);
  }
  const areas = [...masks.values()].map((m) => m.count).sort((a, b) => a - b), mid = areas[areas.length >> 1]; if (process.env.MF_DEBUG) console.log("gone: found on", masks.size, "and not there on", absent.size, "of", count, "middle size", mid, "his", box.count);
  if (!still4 && (masks.size + absent.size < 0.6 * count || masks.size < 8 || mid < 0.5 * box.count || mid > 2 * box.count)) return null;
  if (process.env.MF_DEBUG) console.log("gone: took", ((performance.now() - t0) / 1000).toFixed(1));
  return { masks, still, share: (masks.size + absent.size) / count, under: fronts >= 3 };
}

/** grown by a square (r < 0: shrunk): quick, whatever r */
function square(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const a = new Uint8Array(m.length), b = new Uint8Array(m.length), want = r > 0 ? 1 : 0, R = Math.abs(r);
  for (let y = 0; y < h; y += 1) { let last = -1e9; for (let x = 0; x < w + R; x += 1) { if (x < w && m[y * w + x] === want) last = x; if (x >= R && x - R < w) a[y * w + x - R] = x - last <= 2 * R ? 1 : 0; } }
  for (let x = 0; x < w; x += 1) { let last = -1e9; for (let y = 0; y < h + R; y += 1) { if (y < h && a[y * w + x]) last = y; if (y >= R && y - R < h) b[(y - R) * w + x] = y - last <= 2 * R ? 1 : 0; } }
  if (!want) for (let q = 0; q < b.length; q += 1) b[q] = b[q] ? 0 : 1; return b;
}

/** The frames where it does not stand there (a bag that swings, a tree that falls, a saw that comes down): everything that looks different from the clean place is
 *  taken apart into solid pieces (a stick figure's lines fall away); the piece that lies where it was a frame ago - or is as big and coloured like it - is the thing. */
async function moved(read: (i: number) => Promise<Half>, count: number, own: number, O: Half, T: Uint8Array, rub: Uint8Array, P: Uint8Array, still: Still, masks: Map<number, HalfMask>, there: Float32Array, every: number, absent: Set<number>): Promise<void> {
  const W = O.w, H = O.h, N = W * H, at = new Set(masks.keys()), okP = new Uint8Array(N); for (let q = 0; q < N; q += 1) okP[q] = still.ok[2 * ((q / W) | 0) * still.width + 2 * (q % W)] ? 1 : 0;
  // its colours - and of those the ones that are ITS OWN: much of it, and little of everything else on his frame (teal of a crystal, not the black it shares with the figure)
  const pal = new Float32Array(4096), mine = new Float32Array(4096), else1 = new Float32Array(4096), its = new Uint8Array(4096); let size = 0, en = 0; const bin = (d: Uint8Array, q: number) => ((d[3 * q] >> 4) << 8) | ((d[3 * q + 1] >> 4) << 4) | (d[3 * q + 2] >> 4);
  for (let q = 0; q < N; q += 1) { const b = bin(O.rgb, q); if (O.rgb[3 * q] + O.rgb[3 * q + 1] + O.rgb[3 * q + 2] > 725) continue; if (T[q]) { size += 1; mine[b] += 1; } else if (!rub[q]) { en += 1; else1[b] += 1; } }
  for (let b = 0; b < 4096; b += 1) { if (!mine[b]) continue; const r = b >> 8, g = (b >> 4) & 15, c = b & 15; for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (let k = -1; k <= 1; k += 1) if (r + i >= 0 && r + i < 16 && g + j >= 0 && g + j < 16 && c + k >= 0 && c + k < 16) pal[((r + i) << 8) | ((g + j) << 4) | (c + k)] += mine[b]; }
  let own1 = 0; for (let b = 0; b < 4096; b += 1) if (pal[b] >= 0.004 * size && b !== 4095 && else1[b] / Math.max(1, en) < (0.3 * Math.max(mine[b], 0.2 * pal[b])) / size) { its[b] = 1; own1 += mine[b]; }
  const special = own1 >= 0.68 * size; if (process.env.MF_DEBUG) console.log("gone: own colours", (own1 / Math.max(1, size)).toFixed(2)); if (!special) for (let b = 0; b < 4096; b += 1) its[b] = pal[b] >= 0.005 * size && b !== 4095 && else1[b] / Math.max(1, en) <= 2 * (pal[b] / size) ? 1 : 0;
  const asMask = (i: number): Uint8Array | null => { const m = masks.get(i); if (!m) return null; const a = new Uint8Array(N); for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) a[(m.y0 + y) * W + m.x0 + x] = 1; return a; };
  // (the next pictures are read while this one is looked at)
  const coming = new Map<number, Promise<Half>>(), next = (i: number): Promise<Half> => { for (let k = i; k < Math.min(count, i + 4); k += 1) if (!coming.has(k)) coming.set(k, read(k)); for (const k of coming.keys()) if (k < i - 1 || k > i + 4) coming.delete(k); return coming.get(i)!; };
  const one = async (i: number, before: Uint8Array): Promise<Uint8Array | null> => {
    nothing = false; const f = await next(i); if (f.w !== W || f.h !== H) return null; let sn = 0, sy = 0, bx0 = W, by0 = H, bx1 = -1, by1 = -1;
    const off = (q: number) => Math.abs(f.rgb[3 * q] - P[3 * q]) + Math.abs(f.rgb[3 * q + 1] - P[3 * q + 1]) + Math.abs(f.rgb[3 * q + 2] - P[3 * q + 2]);
    for (let q = 0; q < N; q += 13) if (okP[q] && !before[q] && !(its[bin(f.rgb, q)] && off(q) > 60) && P[3 * q] + P[3 * q + 1] + P[3 * q + 2] < 735) { sn += 1; if (off(q) < 60) sy += 1; }
    { let o = 0; for (let q = 0; q < N; q += 3) if (okP[q] && !before[q] && off(q) > 90 && !its[bin(f.rgb, q)]) o += 3; if (o > 0.13 * N) return null; }   // (another scene)
    if (sn > 40 && sy < (sn < (0.06 * N) / 13 ? 0.1 : 0.6) * sn) return null;   // (the camera stands somewhere else)
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (before[y * W + x]) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    // (looked for round where it was; all over the picture only when it is not there)
    const M = 44, a = look1(f.rgb, before, off, Math.max(0, bx0 - M), Math.max(0, by0 - M), Math.min(W - 1, bx1 + M), Math.min(H - 1, by1 + M)); if (a && !(special && count1(a) < 0.6 * size)) return a;
    const b = look1(f.rgb, before, off, 0, 0, W - 1, H - 1); return b ?? a;
  };
  let nothing = false; const count1 = (a: Uint8Array) => { let c = 0; for (let q = 0; q < a.length; q += 1) c += a[q]; return c; };
  const look1 = (rgb: Uint8Array, before: Uint8Array, off: (q: number) => number, X0: number, Y0: number, X1: number, Y1: number): Uint8Array | null => {
    const w = X1 - X0 + 1, h = Y1 - Y0 + 1, n = w * h, D = new Uint8Array(n), mineD = new Uint8Array(n), was = new Uint8Array(n), at0 = (k: number) => (Y0 + ((k / w) | 0)) * W + X0 + (k % w), all0 = w === W && h === H;
    for (let k = 0; k < n; k += 1) { const q = at0(k); was[k] = before[q]; if (okP[q] && off(q) > 60) { D[k] = 1; if (its[bin(rgb, q)]) mineD[k] = 1; } }
    // (its solid pieces: what is different from the place and has its colours, small gaps closed)
    const joined = square(square(mineD, w, h, 2), w, h, -2); for (let k = 0; k < n; k += 1) if (!D[k]) joined[k] = 0;
    const core = square(joined, w, h, -3), lab = new Uint8Array(n), G = new Uint8Array(n), lost: number[][] = []; let got = 0;
    for (let s = 0; s < n; s += 1) { if (!core[s] || lab[s]) continue; const st = [s], all: number[] = []; lab[s] = 1; let on = 0, like = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; all.push(q); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (was[q]) on += 1; if (mineD[q]) like += 1; for (const z of [x ? q - 1 : -1, x + 1 < w ? q + 1 : -1, q - w, q + w]) if (z >= 0 && z < n && core[z] && !lab[z]) { lab[z] = 1; st.push(z); } }
      const full = all.length + 3 * 2 * (x1 - x0 + y1 - y0 + 2);   // (about: with the rim that was taken off)
      if (on >= 0.3 * all.length && like >= 0.5 * all.length) { for (const q of all) G[q] = 1; got += all.length; } else if (all.length >= 60 && full >= 0.25 * size && like >= 0.8 * all.length) lost.push(all); }
    if (!all0 && got < 20) return null; nothing = all0 && got < 20 && !lost.length;
    // (it is not where it was a frame ago: a piece as big, with its own colours, is it. It broke in two - a tree that is cut - the other piece too)
    if (special || got < 20) for (const all of lost) { for (const q of all) G[q] = 1; got += all.length; }
    if (got < 20) return null;
    // (its edge, and its thin parts: what is different right round it. A thin line that runs on away from it - an arm on the bag - is someone else's)
    const body = square(G, w, h, 5), Z = square(G, w, h, 9), B = square(was, w, h, 5); for (let q = 0; q < n; q += 1) if (B[q]) Z[q] = 1;
    const far = square(Z, w, h, 8), out = new Uint8Array(n), seen = new Uint8Array(n); for (let q = 0; q < n; q += 1) if (body[q] && D[q]) out[q] = 1;
    for (let s = 0; s < n; s += 1) { if (!D[s] || !Z[s] || out[s] || seen[s]) continue; const st = [s], all: number[] = []; seen[s] = 1; let away = 0; while (st.length) { const q = st.pop()!, x = q % w; if (Z[q]) all.push(q); else if (else1[bin(rgb, at0(q))] < 0.002 * en && all.length < 0.1 * size) all.push(q); else if (!far[q]) { away += 1; if (away > 60) continue; } for (const z of [x ? q - 1 : -1, x + 1 < w ? q + 1 : -1, q - w, q + w]) if (z >= 0 && z < n && D[z] && !seen[z] && !out[z]) { seen[z] = 1; st.push(z); } } if (away <= 12) for (const q of all) out[q] = 1; }
    // (too much of its colours left right round it - the camera has moved a little, only half of it is made out: the trackers)
    const round = square(out, w, h, 14); let left = 0, took = 0, rest = 0, gone = 0; for (let q = 0; q < n; q += 1) { if (mineD[q]) { if (out[q]) took += 1; else if (round[q]) left += 1; } if (D[q]) { if (out[q]) gone += 1; else if (B[q]) rest += 1; } } if (left > 0.25 * took || rest > 0.3 * gone) return null;
    // (never over someone else's line close by)
    const wide = square(out, w, h, 2), a = new Uint8Array(N); for (let q = 0; q < n; q += 1) if (wide[q] && !(D[q] && !out[q] && !body[q])) a[at0(q)] = 1; return a;
  };
  const put = (i: number, a: Uint8Array) => { let x0 = W, y0 = H, x1 = -1, y1 = -1, c = 0; for (let q = 0; q < N; q += 1) if (a[q]) { const x = q % W, y = (q / W) | 0; c += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (!c) return; const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) m[y * w + x] = a[(y0 + y) * W + x0 + x]; masks.set(i, { x0, y0, w, h, m, count: c, all: true }); };
  // (from every frame where it is known, on into the frames where it is not: forward, then backward for what is still missing)
  // (where it stands, but a little askew - a bag that sways: what sticks out beside its place as well)
  for (let i = 0; i < count; i += 1) if (at.has(i) && i !== own && i % every === 0) { const b = asMask(i)!, a = await one(i, b); if (!a && there[i] < 0.9) { masks.delete(i); at.delete(i); } if (a) { for (let q = 0; q < N; q += 1) if (b[q]) a[q] = 1; put(i, a); } }
  for (const step of [1, -1]) { let before: Uint8Array | null = null, away = 0; for (let i = step > 0 ? 0 : count - 1; i >= 0 && i < count; i += step) { if (at.has(i) || masks.has(i)) { before = asMask(i); away = 0; continue; } if (!before || (away > 12 && !special) || i % every || absent.has(i)) continue; const a = await one(i, before); if (a) { put(i, a); before = a; away = 0; } else { away += 1; if (special && nothing) absent.add(i); } } }
}
