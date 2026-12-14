// (Dec 8, Arthur: "the edits need to actually look good") WHAT WAS BEHIND AN ERASED THING, FROM AROUND IT.
// After an erase, each emptied pixel looks along 4 lines (across, down, and the 2 slants) to where the hole ends on both sides.
// When both ends are the same colour, something passes behind the thing there (a frame bar behind a leg, the floor behind a pole,
// a torso line behind an arm): the pixel gets that colour (blended between the two ends, so shading stays smooth).
// Of all the lines that match, the shortest wins; but the colour all round the hole (the background) wins over another colour unless
// that one is clearly shorter (so a ball between two hands becomes background, not a black bar).
// Where no line matches, the pixel stays as the erase left it. On a see-through layer the ends are see-through, so nothing is painted.
// Math only, free.

const DIRS: [number, number][] = [[1, 0], [0, 1], [1, 1], [1, -1]];

/** the fill for `hole` (pixel indices, i = 4*(y*W+x)); `skip` = pixels already finished by someone else. Returns [i, r, g, b, a]. */
export function fillAround(d: Uint8ClampedArray | Uint8Array, hole: Iterable<number>, W: number, skip: ReadonlySet<number> = new Set()): [number, number, number, number, number][] {
  const H = Math.floor(d.length / (4 * W)), inH = new Uint8Array(W * H), list: number[] = [];
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (const i of hole) { const p = i >> 2; if (inH[p]) continue; inH[p] = 1; list.push(p); const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!list.length) return [];
  // (the colour all round the hole, 1-2 px out: the background it sits on)
  const q = (p: number) => { const k = 4 * p; return d[k + 3] < 8 ? -1 : ((d[k] >> 4) << 8) | ((d[k + 1] >> 4) << 4) | (d[k + 2] >> 4); };
  const votes = new Map<number, number>();
  for (const p of list) { const x = p % W, y = (p / W) | 0;
    for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const n = Y * W + X; if (inH[n] || inH[(y + Math.sign(dy)) * W + x + Math.sign(dx)]) continue; const c = q(n); votes.set(c, (votes.get(c) ?? 0) + 1); } }
  let bg = -2, bn = 0; for (const [c, n] of votes) if (n > bn) { bn = n; bg = c; }
  const same = (a: number, b: number) => { const A = 4 * a, B = 4 * b; if (d[A + 3] < 8 && d[B + 3] < 8) return true;
    return Math.abs(d[A] - d[B]) + Math.abs(d[A + 1] - d[B + 1]) + Math.abs(d[A + 2] - d[B + 2]) + 2 * Math.abs(d[A + 3] - d[B + 3]) < 70; };
  // (per pixel: the best matching line so far - its span, its two ends and where the pixel sits on it, and whether it is the background)
  const N = list.length, idx = new Int32Array(W * H).fill(-1); list.forEach((p, k) => { idx[p] = k; });
  const span = new Float32Array(N).fill(Infinity), bgSpan = new Float32Array(N).fill(Infinity), ea = new Int32Array(N), eb = new Int32Array(N), tt = new Float32Array(N), isBg = new Uint8Array(N);
  const bgea = new Int32Array(N), bgeb = new Int32Array(N), bgt = new Float32Array(N), nbD = new Float32Array(N).fill(Infinity), nb = new Int32Array(N);   // (+ the nearest background end, for a pixel no line matches)
  for (const [dx, dy] of DIRS) {
    const step = Math.hypot(dx, dy), seen = new Uint8Array(N);
    for (const p of list) { const k0 = idx[p]; if (seen[k0]) continue;
      // walk back to the start of this run, then forward to its end (one run of hole pixels along the line)
      let x = p % W, y = (p / W) | 0; while (true) { const X = x - dx, Y = y - dy; if (X < 0 || Y < 0 || X >= W || Y >= H || !inH[Y * W + X]) break; x = X; y = Y; }
      const run: number[] = []; let X = x, Y = y; while (X >= 0 && Y >= 0 && X < W && Y < H && inH[Y * W + X]) { run.push(Y * W + X); X += dx; Y += dy; }
      for (const r of run) seen[idx[r]] = 1;
      const Ax = x - dx, Ay = y - dy; if (Ax < 0 || Ay < 0 || Ax >= W || Ay >= H || X < 0 || Y < 0 || X >= W || Y >= H) continue;
      // (each end is read 2 pixels out, past a soft rim, and must be SOLID there - the same colour a pixel further on - so a line that only
      // grazes an edge or a corner never counts)
      const end = (x1: number, y1: number, sx: number, sy: number) => { const ok = (u: number, v: number) => u >= 0 && v >= 0 && u < W && v < H && !inH[v * W + u];
        const p1 = y1 * W + x1, p2 = ok(x1 + sx, y1 + sy) ? (y1 + sy) * W + x1 + sx : -1, p3 = p2 >= 0 && ok(x1 + 2 * sx, y1 + 2 * sy) ? (y1 + 2 * sy) * W + x1 + 2 * sx : -1;
        return p2 < 0 ? { e: p1, solid: false } : { e: p2, solid: p3 >= 0 && same(p2, p3) }; };
      const ea0 = end(Ax, Ay, -dx, -dy), eb0 = end(X, Y, dx, dy), a = ea0.e, b = eb0.e, aBg = q(a) === bg, bBg = q(b) === bg;
      if (aBg || bBg) run.forEach((r, j) => { const k = idx[r], da = (j + 2) * step, db = (run.length - j + 1) * step;
        if (aBg && da < nbD[k]) { nbD[k] = da; nb[k] = a; } if (bBg && db < nbD[k]) { nbD[k] = db; nb[k] = b; } });
      if (!ea0.solid || !eb0.solid || !same(a, b)) continue;
      const len = (run.length + 3) * step, back = q(a) === bg && q(b) === bg;
      run.forEach((r, j) => { const k = idx[r], t = (j + 2) / (run.length + 3);
        if (len < span[k]) { span[k] = len; ea[k] = a; eb[k] = b; tt[k] = t; isBg[k] = back ? 1 : 0; }
        if (back && len < bgSpan[k]) { bgSpan[k] = len; bgea[k] = a; bgeb[k] = b; bgt[k] = t; } });
    }
  }
  const out: [number, number, number, number, number][] = [];
  for (let k = 0; k < N; k += 1) { const p = list[k], i = 4 * p; if (skip.has(i)) continue;
    if (span[k] === Infinity) { if (nbD[k] === Infinity) continue; const e = 4 * nb[k]; if (d[e + 3] < 8) { if (d[i + 3] >= 8) out.push([i, 0, 0, 0, 0]); continue; } out.push([i, d[e], d[e + 1], d[e + 2], d[e + 3]]); continue; }   // (no line matches: the background nearest it)
    let A = ea[k], B = eb[k], t = tt[k];
    if (!isBg[k] && bgSpan[k] !== Infinity && span[k] > 0.8 * bgSpan[k]) { A = bgea[k]; B = bgeb[k]; t = bgt[k]; }
    const a4 = 4 * A, b4 = 4 * B, mix = (o: number) => Math.round(d[a4 + o] * (1 - t) + d[b4 + o] * t);
    if (d[a4 + 3] < 8 && d[b4 + 3] < 8) { if (d[i + 3] >= 8) out.push([i, 0, 0, 0, 0]); continue; }
    out.push([i, mix(0), mix(1), mix(2), mix(3)]);
  }
  return out;
}
