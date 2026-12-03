// (Dec 3, Oliver: "big objects") A BIG HOLE IN A DRAWING, COMPLETED FROM ITS SURROUNDINGS. A boat, a hoop, a tree goes: what was behind it was never seen.
// Every little patch at the hole is laid over the most similar patch of the known picture (found by PatchMatch: good finds are passed on to the neighbours,
// the rest is tried at random nearby), from coarse to fine, until it fits together: a ground line goes on, the horizon goes on, grass stays grass.
// Pure pixel work on the server: no AI, nothing paid. The same hole always gets the same filling (its own little random numbers), so nothing flickers.

const P = 3;   // (patches of 7 x 7)
type Level = { w: number; h: number; c: Float32Array; hole: Uint8Array; src: Uint8Array };

const smaller = (L: Level): Level => {
  const w = L.w >> 1, h = L.h >> 1, c = new Float32Array(w * h * 3), hole = new Uint8Array(w * h), src = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { let n = 0, s = 0; const v = [0, 0, 0], q = y * w + x;
    for (let b = 0; b < 2; b += 1) for (let a = 0; a < 2; a += 1) { const k = (2 * y + b) * L.w + 2 * x + a; if (L.hole[k]) { hole[q] = 1; continue; } if (L.src[k]) s += 1; n += 1; for (let i = 0; i < 3; i += 1) v[i] += L.c[3 * k + i]; }
    for (let i = 0; i < 3; i += 1) c[3 * q + i] = n ? v[i] / n : 0; src[q] = s === 4 ? 1 : 0; }
  return { w, h, c, hole, src };
};

/** A thin line that goes into the hole on the left and comes out on the right (the ground line, a rail) is drawn through first: it is too thin to be seen on
 *  the coarse levels. Its pixels become part of what is known (hole off, but never a place to copy from). */
function throughLines(L: Level): void {
  const { w, h, c, hole, src } = L, apart = (p: number, q: number) => Math.abs(c[3 * p] - c[3 * q]) + Math.abs(c[3 * p + 1] - c[3 * q + 1]) + Math.abs(c[3 * p + 2] - c[3 * q + 2]);
  // (2 pixels out of the hole it is known, and 5 and 10 pixels on it is still there; something else lies close above and below)
  // (a tuft of grass right at the edge: looked for a little further out)
  const line = (x: number, y: number, s: number): number => { for (let o = 0; o <= 24; o += 6) { const q = line1(x + s * o, y, s, o ? 34 : 10); if (q >= 0) return q; } return -1; };
  const line1 = (x: number, y: number, s: number, long: number): number => { let q = -1; for (let k = 2; k <= long; k += 4) { const X = x + s * k; if (X < 0 || X >= w) return -1; let f = -1; for (const d of [0, 1, -1]) { const g = (y + d) * w + X; if (y + d < 0 || y + d >= h || hole[g] || !src[g]) continue; if (q < 0 || apart(q, g) < 70) { f = g; break; } } if (f < 0) return -1; if (q < 0) q = f; }
    for (const d of [-1, 1]) { let other = false; for (let k = 2; k <= 7 && !other; k += 1) { const Y = y + d * k; if (Y < 0 || Y >= h) break; const g = Y * w + (q % w); if (hole[g]) break; other = apart(q, g) > 110; } if (!other) return -1; } return q; };
  const draw: [number, number, number, number, number, number][] = [];
  const left: [number, number, number][] = [], right: [number, number, number][] = [];
  for (let y = 0; y < h; y += 1) { let a = -1, b = -1; for (let x = 0; x < w; x += 1) if (hole[y * w + x]) { if (a < 0) a = x; b = x; } if (a < 0) continue; const l = line(a, y, -1), r = line(b, y, 1); if (l >= 0) left.push([a, y, l]); if (r >= 0) right.push([b, y, r]); }
  // (the rows of one line on the left go with the rows of one line on the right: in order, from its top)
  const groups = (v: [number, number, number][]) => { const g: [number, number, number][][] = []; for (const e of v) { const t = g.at(-1); if (t && e[1] - t.at(-1)![1] <= 1) t.push(e); else g.push([e]); } return g.filter((t) => t.length <= 8); };
  const G = groups(left), K = groups(right), used = new Set<number>();
  for (const g of G) { let best = -1, bd = 1e9; K.forEach((k, i) => { if (used.has(i)) return; const len = k[0][0] - g[0][0], dy = Math.abs(k[0][1] - g[0][1]); if (dy > 3 + 0.06 * len || apart(k[k.length >> 1][2], g[g.length >> 1][2]) > 90 || Math.abs(k.length - g.length) > 3) return; if (dy < bd) { bd = dy; best = i; } });
    if (best < 0) continue; used.add(best); const k = K[best], n = Math.max(g.length, k.length); for (let i = 0; i < n; i += 1) { const u = g[Math.min(g.length - 1, i)], v = k[Math.min(k.length - 1, i)]; draw.push([u[0], u[1], u[2], v[0], v[1], v[2]]); } }
  for (const [xa, ya, p, xb, yb, q] of draw) for (let x = xa; x <= xb; x += 1) { const t = xb > xa ? (x - xa) / (xb - xa) : 0, g = Math.round(ya + (yb - ya) * t) * w + x; if (!hole[g] && !(src[g] === 0)) continue; const near = t < 0.5 ? p : q; for (let i = 0; i < 3; i += 1) c[3 * g + i] = c[3 * p + i] * (1 - t) + c[3 * q + i] * t; hole[g] = 0; src[g] = 0; from.set(L, (from.get(L) ?? new Map()).set(g, near)); }
}
const from = new WeakMap<Level, Map<number, number>>();   // (a line's pixel -> the pixel it continues)

/** rgb = the picture (w x h), hole = what is to be filled, src = where may be copied from. -> for every hole pixel, the pixel it is copied from (-1 = could not be filled). */
export function fillHole(rgb: ArrayLike<number>, w: number, h: number, hole: Uint8Array, src: Uint8Array): Int32Array | null {
  const out = new Int32Array(w * h).fill(-1); let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (hole[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < 0) return null;
  // (only the surroundings: as far again as the hole is big)
  const m = Math.max(40, Math.round(0.9 * Math.max(x1 - x0, y1 - y0))), X0 = Math.max(0, x0 - m), Y0 = Math.max(0, y0 - m), X1 = Math.min(w - 1, x1 + m), Y1 = Math.min(h - 1, y1 + m), W = X1 - X0 + 1, H = Y1 - Y0 + 1;
  const first: Level = { w: W, h: H, c: new Float32Array(W * H * 3), hole: new Uint8Array(W * H), src: new Uint8Array(W * H) };
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const a = y * W + x, b = (Y0 + y) * w + X0 + x; for (let i = 0; i < 3; i += 1) first.c[3 * a + i] = rgb[3 * b + i]; first.hole[a] = hole[b]; first.src[a] = src[b] && !hole[b] ? 1 : 0; }
  throughLines(first);
  // (only colours that are found right round the hole: never a piece of beach in the sky)
  const rim = new Float32Array(512); let rn = 0; { const near = new Uint8Array(W * H), R = 7; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (first.hole[y * W + x] && ((x && !first.hole[y * W + x - 1]) || (x + 1 < W && !first.hole[y * W + x + 1]) || (y && !first.hole[y * W + x - W]) || (y + 1 < H && !first.hole[y * W + x + W]))) for (let b = Math.max(0, y - R); b <= Math.min(H - 1, y + R); b += 1) near.fill(1, b * W + Math.max(0, x - R), b * W + Math.min(W - 1, x + R) + 1);
    for (let q = 0; q < W * H; q += 1) if (near[q] && first.src[q]) { rn += 1; const v = [0, 1, 2].map((i) => first.c[3 * q + i] / 32 - 0.5); for (let k = 0; k < 8; k += 1) { const t = v.map((z, i) => Math.max(0, Math.min(7, Math.floor(z) + ((k >> i) & 1)))); rim[t[0] * 64 + t[1] * 8 + t[2]] += 1; } } }
  const known = (c: Float32Array, q: number) => rim[(Math.min(255, Math.max(0, c[3 * q])) >> 5) * 64 + (Math.min(255, Math.max(0, c[3 * q + 1])) >> 5) * 8 + (Math.min(255, Math.max(0, c[3 * q + 2])) >> 5)] >= 0.01 * rn;
  const levels = [first]; while (levels.length < 7 && Math.min(levels.at(-1)!.w, levels.at(-1)!.h) > 44 || (levels.length < 8 && Math.min(levels.at(-1)!.w, levels.at(-1)!.h) > 26 && Math.max(x1 - x0, y1 - y0) / 2 ** (levels.length - 1) > 12)) levels.push(smaller(levels.at(-1)!));
  let seed = 12345; const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  let nn: Int32Array | null = null, up: Level | null = null;
  for (let l = levels.length - 1; l >= 0; l -= 1) {
    const L = levels[l], N = L.w * L.h, good: number[] = [], ok = new Uint8Array(N);
    // (where a patch may be taken from: all of it known)
    const sum = new Int32Array((L.w + 1) * (L.h + 1)); for (let y = 0; y < L.h; y += 1) { let row = 0; for (let x = 0; x < L.w; x += 1) { row += L.src[y * L.w + x]; sum[(y + 1) * (L.w + 1) + x + 1] = sum[y * (L.w + 1) + x + 1] + row; } }
    for (let y = P; y < L.h - P; y += 1) for (let x = P; x < L.w - P; x += 1) { const a = y - P, b = y + P + 1, c = x - P, d = x + P + 1, s = L.w + 1; if (sum[b * s + d] - sum[a * s + d] - sum[b * s + c] + sum[a * s + c] === 49) { ok[y * L.w + x] = 1; good.push(y * L.w + x); } }
    { const g = good.filter((q) => known(L.c, q)); if (g.length >= 60) { for (const q of good) ok[q] = 0; for (const q of g) ok[q] = 1; good.length = 0; for (const q of g) good.push(q); } }
    if (good.length < 60) continue;
    // (a place runs on sideways or up and down: the sea, a ground line, a trunk. A piece is only taken from the same height or the same column, and rather
    // from close by - never half a dragon from the other end of the picture.)
    const size = Math.max(x1 - x0, y1 - y0) / (W / L.w), tol = Math.max(1.5, 0.03 * L.h), far = (q: number, f: number): number => { const dx = Math.abs((f % L.w) - (q % L.w)), dy = Math.abs(((f / L.w) | 0) - ((q / L.w) | 0)); return Math.min(dx, dy) > tol ? 1e9 : 2500 * ((Math.max(dx, dy) / Math.max(4, size)) ** 2) + 400 * Math.min(dx, dy); };
    // (every patch that touches the hole has to fit)
    const todo: number[] = [], near = new Uint8Array(N); for (let y = 0; y < L.h; y += 1) for (let x = 0; x < L.w; x += 1) if (L.hole[y * L.w + x]) for (let b = Math.max(0, y - P); b <= Math.min(L.h - 1, y + P); b += 1) for (let a = Math.max(0, x - P); a <= Math.min(L.w - 1, x + P); a += 1) near[b * L.w + a] = 1;
    for (let q = 0; q < N; q += 1) if (near[q]) todo.push(q);
    const cur = new Int32Array(N).fill(-1), dist = new Float32Array(N).fill(1e30);
    if (nn && up) for (const q of todo) { const x = q % L.w, y = (q / L.w) | 0, u = Math.min(up.h - 1, y >> 1) * up.w + Math.min(up.w - 1, x >> 1), f = nn[u]; if (f >= 0) { const X = (f % up.w) * 2 + (x & 1), Y = ((f / up.w) | 0) * 2 + (y & 1), g = Y * L.w + X; if (X < L.w && Y < L.h && ok[g]) cur[q] = g; } }
    for (const q of todo) if (cur[q] < 0) { const x = q % L.w, y = (q / L.w) | 0; let f = -1; for (let k = 0; k < 60 && f < 0; k += 1) { const c = k % 2 ? rnd(L.h) * L.w + x : y * L.w + rnd(L.w); if (ok[c]) f = c; } cur[q] = f < 0 ? good[rnd(good.length)] : f; }
    // (how the hole looks to begin with: from the coarser level, or the colours from its rim inwards)
    if (nn) { for (const q of todo) if (L.hole[q]) for (let i = 0; i < 3; i += 1) L.c[3 * q + i] = L.c[3 * cur[q] + i]; }
    else { const left = new Set(todo.filter((q) => L.hole[q])), known = new Uint8Array(N); for (let q = 0; q < N; q += 1) known[q] = L.hole[q] ? 0 : 1;
      while (left.size) { const now: [number, number[]][] = []; for (const q of left) { const x = q % L.w, y = (q / L.w) | 0; let n = 0; const v = [0, 0, 0]; for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (a >= 0 && b >= 0 && a < L.w && b < L.h && known[b * L.w + a]) { n += 1; for (let i = 0; i < 3; i += 1) v[i] += L.c[3 * (b * L.w + a) + i]; } if (n) now.push([q, v.map((z) => z / n)]); }
        if (!now.length) break; for (const [q, v] of now) { left.delete(q); known[q] = 1; for (let i = 0; i < 3; i += 1) L.c[3 * q + i] = v[i]; } } }
    // (what lies near the rim is surer than what lies deep inside: it has the say, and passes it on inwards)
    const sure = new Float32Array(N).fill(1); { const deep = new Int32Array(N); for (let q = 0; q < N; q += 1) deep[q] = L.hole[q] ? 1e6 : 0; for (let q = 0; q < N; q += 1) { const x = q % L.w; if (x) deep[q] = Math.min(deep[q], deep[q - 1] + 1); if (q >= L.w) deep[q] = Math.min(deep[q], deep[q - L.w] + 1); } for (let q = N - 1; q >= 0; q -= 1) { const x = q % L.w; if (x + 1 < L.w) deep[q] = Math.min(deep[q], deep[q + 1] + 1); if (q + L.w < N) deep[q] = Math.min(deep[q], deep[q + L.w] + 1); } for (let q = 0; q < N; q += 1) sure[q] = 1.3 ** -Math.min(40, deep[q]); }
    const C = L.c, apart = (q: number, f: number, best: number): number => { const x = q % L.w, y = (q / L.w) | 0; let e = far(q, f); if (e >= best) return e;
      for (let b = -P; b <= P; b += 1) { const yy = y + b; if (yy < 0 || yy >= L.h) continue; for (let a = -P; a <= P; a += 1) { const xx = x + a; if (xx < 0 || xx >= L.w) continue; const u = 3 * (yy * L.w + xx), v = 3 * (f + b * L.w + a), r = C[u] - C[v], g = C[u + 1] - C[v + 1], bl = C[u + 2] - C[v + 2]; e += (r * r + g * g + bl * bl) * (L.hole[yy * L.w + xx] ? 1 : 3); } if (e >= best) return e; }
      return e; };
    const rounds = l === 0 ? 2 : l <= 2 ? 4 : 10;
    for (let r = 0; r < rounds; r += 1) {
      for (const q of todo) dist[q] = apart(q, cur[q], 1e30);
      for (let pass = 0; pass < 2; pass += 1) { const s = pass ? 1 : -1; for (let k = 0; k < todo.length; k += 1) { const q = todo[pass ? todo.length - 1 - k : k], x = q % L.w, y = (q / L.w) | 0;
        const take = (f: number) => { if (f < 0 || f >= N || !ok[f] || f === cur[q]) return; const d = apart(q, f, dist[q]); if (d < dist[q]) { dist[q] = d; cur[q] = f; } };
        if (x + s >= 0 && x + s < L.w && cur[q + s] >= 0) take(cur[q + s] - s); if (y + s >= 0 && y + s < L.h && cur[q + s * L.w] >= 0) take(cur[q + s * L.w] - s * L.w);
        for (let R = Math.max(L.w, L.h); R >= 1; R = R >> 1) { const cx = cur[q] % L.w, cy = (cur[q] / L.w) | 0, a = cx - R + rnd(2 * R + 1), b = cy - R + rnd(2 * R + 1); if (a >= 0 && b >= 0 && a < L.w && b < L.h) take(b * L.w + a);
          const u = k % 2 ? y * L.w + Math.max(0, Math.min(L.w - 1, cx - R + rnd(2 * R + 1))) : Math.max(0, Math.min(L.h - 1, cy - R + rnd(2 * R + 1))) * L.w + x; take(u); } } }
      // (each hole pixel: what the patches lying over it say, the well fitting ones loudest)
      const next = new Float32Array(N * 3), wg = new Float32Array(N), all = todo.map((q) => dist[q]).sort((a, b) => a - b), s2 = Math.max(200, all[Math.floor(0.6 * all.length)]);
      for (const q of todo) { const x = q % L.w, y = (q / L.w) | 0, f = cur[q], g = sure[q] * (Math.exp(-dist[q] / s2) + 1e-6); for (let b = -P; b <= P; b += 1) for (let a = -P; a <= P; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= L.w || Y >= L.h) continue; const t = Y * L.w + X; if (!L.hole[t]) continue; const v = 3 * (f + b * L.w + a); wg[t] += g; for (let i = 0; i < 3; i += 1) next[3 * t + i] += g * C[v + i]; } }
      for (const q of todo) if (L.hole[q] && wg[q]) for (let i = 0; i < 3; i += 1) C[3 * q + i] = next[3 * q + i] / wg[q];
    }
    nn = cur; up = L;
  }
  if (!nn || up !== first) return null;
  for (const [g, f] of from.get(first) ?? []) out[(Y0 + ((g / W) | 0)) * w + X0 + (g % W)] = (Y0 + ((f / W) | 0)) * w + X0 + (f % W);
  // (the pixel itself is copied - never mixed: lines stay sharp. Of the patches over it the one whose pixel looks most like what they all agreed on)
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (!first.hole[q]) continue; let best = 1e30, from = -1;
    for (let b = -2; b <= 2; b += 1) for (let a = -2; a <= 2; a += 1) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H || nn[Y * W + X] < 0) continue; const f = nn[Y * W + X] - b * W - a; if (f < 0 || f >= W * H || !first.src[f]) continue; let e = 0; for (let i = 0; i < 3; i += 1) e += (first.c[3 * f + i] - first.c[3 * q + i]) ** 2; e += 4 * (a * a + b * b); if (e < best) { best = e; from = f; } }
    if (from >= 0) out[(Y0 + y) * w + X0 + x] = (Y0 + ((from / W) | 0)) * w + X0 + (from % W); }
  return out;
}
