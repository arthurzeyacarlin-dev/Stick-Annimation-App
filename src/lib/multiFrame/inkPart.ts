// (Nov 30 12:25, Arthur: "program what the plan said", Meeting 4 "who is who") A stick-figure PART he rubbed out (a foot, a hand, an
// arm, the head...) is known on every picture by WHERE IT SITS ALONG THE FIGURE'S OWN LINES: the distance along the ink from the
// figure's centre. On each picture the figure's ink is read again, the branch that lies past the same cut and ends nearest to where
// the part was going is the part. Only when that is CLEAR (one branch near, the next far away, same length, same size, plain page
// round it) is it taken off - else the picture stays exactly as it was. Never his stroke moved about, never a box. Free, no AI.
export type InkRaw = { width: number; height: number; data: Uint8Array | Uint8ClampedArray | Buffer };
export type InkErase = { x: number; y: number; w: number; h: number; bits: string };

const isInk = (d: InkRaw["data"], o: number) => d[o + 3] >= 128 && d[o] + d[o + 1] + d[o + 2] < 240;

type Half = { w: number; h: number; ink: Uint8Array; alpha: Uint8Array };
function toHalfInk(r: InkRaw): Half {
  const w = r.width >> 1, h = r.height >> 1, ink = new Uint8Array(w * h), alpha = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let n = 0, a = 0;
    for (let k = 0; k < 4; k += 1) { const o = (((y * 2 + (k >> 1)) * r.width) + x * 2 + (k & 1)) * 4; if (isInk(r.data, o)) n += 1; if (r.data[o + 3] >= 30 && r.data[o] + r.data[o + 1] + r.data[o + 2] >= 400) a = 255; }
    ink[y * w + x] = n >= 2 ? 1 : 0; alpha[y * w + x] = a;
  }
  return { w, h, ink, alpha };
}

// geodesic distance through the ink (8 neighbours, steps of 1), only inside `inside`
function bfs(h: Half, inside: Uint8Array, starts: number[]): Int32Array {
  const d = new Int32Array(h.w * h.h).fill(-1), q = new Int32Array(h.w * h.h); let a = 0, b = 0;
  for (const s of starts) if (inside[s] && d[s] < 0) { d[s] = 0; q[b++] = s; }
  while (a < b) {
    const p = q[a++], x = p % h.w, y = (p / h.w) | 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const nx = x + dx, ny = y + dy; if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= h.w || ny >= h.h) continue;
      const n = ny * h.w + nx; if (inside[n] && d[n] < 0) { d[n] = d[p] + 1; q[b++] = n; }
    }
  }
  return d;
}
const farthest = (d: Int32Array) => { let m = -1, at = -1; for (let i = 0; i < d.length; i += 1) if (d[i] > m) { m = d[i]; at = i; } return at; };

type Figure = { comp: Uint8Array; area: number; dC: Int32Array; centre: number; cx: number; cy: number; other?: Uint8Array };
function figureOf(h: Half, seed: number[], inside: Uint8Array = h.ink): Figure | null {
  const c0 = bfs(h, inside, seed); const comp = new Uint8Array(h.w * h.h); let area = 0, any = -1;
  for (let i = 0; i < c0.length; i += 1) if (c0[i] >= 0) { comp[i] = 1; area += 1; any = i; }
  if (area < 40 || any < 0) return null;
  const a = farthest(bfs(h, comp, [any])), da = bfs(h, comp, [a]), b = farthest(da), db = bfs(h, comp, [b]), D = da[b];
  let best = -1, bs = 1e9; for (let i = 0; i < comp.length; i += 1) if (comp[i]) { const s = Math.abs(da[i] - db[i]) + (da[i] + db[i] - D); if (s < bs) { bs = s; best = i; } }
  let sx = 0, sy = 0; for (let i = 0; i < comp.length; i += 1) if (comp[i]) { sx += i % h.w; sy += (i / h.w) | 0; }
  return { comp, area, dC: bfs(h, comp, [best]), centre: best, cx: sx / area, cy: sy / area };
}

function grow(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  let cur = m.slice();
  for (let k = 0; k < r; k += 1) { const nx = cur.slice(); for (let i = 0; i < cur.length; i += 1) if (cur[i]) { const x = i % w; if (x > 0) nx[i - 1] = 1; if (x < w - 1) nx[i + 1] = 1; if (i >= w) nx[i - w] = 1; if (i < cur.length - w) nx[i + w] = 1; } cur = nx; }
  return cur;
}

type Branch = { pix: number[]; tip: number; tipD: number };
function branchesOf(h: Half, f: Figure, cut: number): Branch[] {
  const past = new Uint8Array(h.w * h.h); for (let i = 0; i < past.length; i += 1) if (f.comp[i] && f.dC[i] >= cut) past[i] = 1;
  const seen = new Uint8Array(h.w * h.h), out: Branch[] = [];
  for (let s = 0; s < past.length; s += 1) if (past[s] && !seen[s]) {
    const pix: number[] = [s]; seen[s] = 1; let tip = s;
    for (let k = 0; k < pix.length; k += 1) {
      const p = pix[k], x = p % h.w, y = (p / h.w) | 0; if (f.dC[p] > f.dC[tip]) tip = p;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= h.w || ny >= h.h) continue;
        const n = ny * h.w + nx; if (past[n] && !seen[n]) { seen[n] = 1; pix.push(n); }
      }
    }
    out.push({ pix, tip, tipD: f.dC[tip] });
  }
  return out;
}

function eraseHalf(h: Half, erase: InkErase[]): number[] {
  const out = new Set<number>();
  for (const e of erase) {
    const bytes = Buffer.from(e.bits, "base64");
    for (let i = 0; i < e.w * e.h; i += 1) if (bytes[i >> 3] & (128 >> (i & 7))) {
      const X = (e.x + (i % e.w)) >> 1, Y = (e.y + ((i / e.w) | 0)) >> 1;
      if (X >= 0 && Y >= 0 && X < h.w && Y < h.h && h.ink[Y * h.w + X]) out.add(Y * h.w + X);
    }
  }
  return [...out];
}

// full-size mask: the branch's pixels and their soft rim (2 px), never a pixel next to the ink that stays
function fullMask(r: InkRaw, h: Half, part: Uint8Array): Uint8Array {
  const W = r.width, H = r.height, m = new Uint8Array(W * H);
  // (only round the part: the rest of the picture is never looked at - fast)
  let bx0 = h.w, bx1 = -1, by0 = h.h, by1 = -1;
  for (let i = 0; i < part.length; i += 1) if (part[i]) { const x = i % h.w, y = (i / h.w) | 0; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
  if (bx1 < 0) return m;
  const X0 = Math.max(0, bx0 * 2 - 6), X1 = Math.min(W - 1, bx1 * 2 + 7), Y0 = Math.max(0, by0 * 2 - 6), Y1 = Math.min(H - 1, by1 * 2 + 7);
  for (let y = Y0; y <= Y1; y += 1) for (let x = X0; x <= X1; x += 1) {
    const X = Math.min(h.w - 1, x >> 1), Y = Math.min(h.h - 1, y >> 1); if (part[Y * h.w + X]) m[y * W + x] = 1;
  }
  const out = m.slice();
  for (let y = Y0; y <= Y1; y += 1) for (let x = X0; x <= X1; x += 1) {
    const i = y * W + x; if (m[i] || r.data[i * 4 + 3] === 0) continue;
    let near = false, keep = false;
    for (let dy = -3; dy <= 3 && !keep; dy += 1) for (let dx = -3; dx <= 3; dx += 1) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const n = ny * W + nx; if (m[n]) near = true; else if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) { const c = Math.min(h.h - 1, ny >> 1) * h.w + Math.min(h.w - 1, nx >> 1); if (h.ink[c] && !part[c]) { keep = true; break; } }
    }
    if (near && !keep) out[i] = 1;
  }
  return out;
}

/** Follow the part he rubbed out on picture `own` over all pictures. Result: picture -> full-size mask of what goes. A picture that
 *  is not in the result is NOT SURE (or the part is not there) and must stay exactly as it was. Empty map = not a part we can follow. */
export async function followInkPart(load: (i: number) => Promise<InkRaw>, total: number, own: number, erase: InkErase[], opts: { recolour?: boolean } = {}): Promise<Map<number, Uint8Array>> {
  // (several parts in one rub-out - "all the feet": each separate bit of ink he rubbed is its own part, followed on its own)
  const cache = new Map<number, Promise<InkRaw>>(), load1 = (i: number) => { let p = cache.get(i); if (!p) { p = load(i); cache.set(i, p); if (cache.size > 24) cache.delete(cache.keys().next().value as number); } return p; };
  const r0 = await load1(own), h0 = toHalfInk(r0), all = eraseHalf(h0, erase), inAll = new Set(all), groups: number[][] = [], seen = new Set<number>();
  for (const s0 of all) if (!seen.has(s0)) {
    const g = [s0]; seen.add(s0);
    for (let k = 0; k < g.length; k += 1) { const x = g[k] % h0.w, y = (g[k] / h0.w) | 0; for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const n = (y + dy) * h0.w + x + dx; if (inAll.has(n) && !seen.has(n)) { seen.add(n); g.push(n); } } }
    if (g.length >= 6) groups.push(g);
  }
  const out = new Map<number, Uint8Array>();
  // (one part after the other: side by side took 1.4 GB on this 8 GB Mac)
  const ones: Map<number, Uint8Array>[] = []; for (const g of groups.slice(0, 6)) ones.push(await followOnePart(load, total, own, r0, h0, g, Boolean(opts.recolour)));
  for (const one of ones) for (const [i, m] of one) { const was = out.get(i); if (!was) out.set(i, m); else for (let k = 0; k < m.length; k += 1) if (m[k]) was[k] = 1; }
  return out;
}

async function followOnePart(load: (i: number) => Promise<InkRaw>, total: number, own: number, r0: InkRaw, h0: Half, p0: number[], recolour = false): Promise<Map<number, Uint8Array>> {
  const out = new Map<number, Uint8Array>();
  const dbg = (...a: unknown[]) => { if (process.env.INK_DEBUG) console.log(...a); };
  dbg('p0', p0.length); if (p0.length < 6) return out;
  const f0 = figureOf(h0, p0); if (!f0) return out;
  const ds = p0.map((p) => f0.dC[p]).filter((v) => v >= 0).sort((a, b) => a - b);
  if (!ds.length) return out;
  const cut = ds[Math.floor(ds.length * 0.03)], tipD0 = ds[ds.length - 1], L = tipD0 - cut;
  dbg('cut', cut, 'tipD0', tipD0, 'area', f0.area); if (L < 4) return out;
  const b0 = branchesOf(h0, f0, cut).find((b) => b.pix.some((p) => f0.dC[p] === tipD0 && p0.includes(p))) ?? null;
  if (!b0) return out;
  const inP0 = new Set(p0); let covered = 0; for (const p of b0.pix) if (inP0.has(p)) covered += 1;
  dbg('branch', b0.pix.length, 'covered', covered); if (covered < 0.7 * b0.pix.length) return out;   // (his rub is not the END of a line - the middle of a leg: not a part)
  const A0 = b0.pix.length, W = h0.w;
  const xy = (p: number) => [p % W, (p / W) | 0] as const;
  const mid = (b: Branch) => { let x = 0, y = 0; for (const p of b.pix) { x += p % W; y += (p / W) | 0; } return [x / b.pix.length, y / b.pix.length] as [number, number]; };
  // (the part = the last L of the line, counted from ITS OWN tip: the figure's centre wobbles a few pixels from picture to picture)
  const trim = (h: Half, f: Figure, b: Branch, len: number): Branch | null => { const pix = b.pix.filter((p) => f.dC[p] >= b.tipD - len); return pix.length ? { pix, tip: b.tip, tipD: b.tipD } : null; };
  for (const dir of [1, -1]) {
    let last = mid(b0), vel = [0, 0], miss = 0, lastC = [f0.cx, f0.cy], prevComp = f0.comp, prevOther: Uint8Array | null = null;
    for (let i = own + dir; i >= 0 && i < total; i += dir) {
      const r = await load(i); if (r.width !== r0.width || r.height !== r0.height) { miss += 1; continue; }
      const h = toHalfInk(r), Rs = Math.min(140, 30 + 1.5 * Math.hypot(vel[0], vel[1]) + 15 * miss);
      const pred = [last[0] + vel[0] * (miss + 1), last[1] + vel[1] * (miss + 1)];
      // the figure: the ink near where the part was going
      // (each ink piece near there is a figure candidate: the one whose CENTRE is where this figure's centre was - never the
      // other figure next to it, even when it looks the same)
      const R2 = (Rs + 2 * L) ** 2, taken = new Uint8Array(h.w * h.h); let f: Figure | null = null, fd = 1e9;
      for (let p = 0; p < h.ink.length; p += 1) if (h.ink[p] && !taken[p]) {
        const [x, y] = xy(p); if ((x - pred[0]) ** 2 + (y - pred[1]) ** 2 > R2) continue;
        const g = figureOf(h, [p]); if (!g) { taken[p] = 1; continue; }
        for (let k = 0; k < g.comp.length; k += 1) if (g.comp[k]) taken[k] = 1;
        dbg('   comp', g.area, Math.round(g.cx), Math.round(g.cy));
        if (g.area > 1.4 * f0.area) {
          // (two figures touching = one ink piece: split it - each pixel goes to the figure it is nearer to ALONG THE INK, counted
          // from where this figure was on the last sure picture and from the ink that was not this figure)
          const nearPrev = grow(prevComp, h.w, h.h, 6), A: number[] = [], B: number[] = [];
          // (the other figure: where it was on the last picture, when known - else the ink well away from this figure)
          for (let k = 0; k < g.comp.length; k += 1) if (g.comp[k]) { if (prevComp[k]) A.push(k); else if (prevOther ? prevOther[k] : !nearPrev[k]) B.push(k); }
          if (!A.length || !B.length) continue;
          const dA = bfs(h, g.comp, A), dB = bfs(h, g.comp, B), mine = new Uint8Array(g.comp.length); let first = -1;
          for (let k = 0; k < g.comp.length; k += 1) if (g.comp[k] && dA[k] >= 0 && (dB[k] < 0 || dA[k] < dB[k])) { mine[k] = 1; if (first < 0) first = k; }
          const g2 = first >= 0 ? figureOf(h, [first], mine) : null; if (!g2) continue;
          g2.other = new Uint8Array(g.comp.length); for (let k = 0; k < g.comp.length; k += 1) if (g.comp[k] && !mine[k]) g2.other[k] = 1;
          dbg('   split', g2.area); if (g2.area < 0.7 * f0.area || g2.area > 1.4 * f0.area) continue;
          const d2 = Math.hypot(g2.cx - lastC[0], g2.cy - lastC[1]); if (d2 < fd) { fd = d2; f = g2; }
          continue;
        }
        if (g.area < 0.7 * f0.area) continue;
        const d = Math.hypot(g.cx - lastC[0], g.cy - lastC[1]);
        if (d < fd) { fd = d; f = g; }
      }
      dbg('frame', i, 'fig', f?.area, 'fd', fd);
      if (f && fd > 50 + 20 * miss) f = null;
      let ok: Branch | null = null;
      if (f) {
        const cands = branchesOf(h, f, Math.max(1, cut - L)).map((b) => trim(h, f, b, L)).filter((b): b is Branch => Boolean(b))
          .map((b) => { const [x, y] = mid(b); return { b, d: Math.hypot(x - pred[0], y - pred[1]) }; }).sort((a, b) => a.d - b.d);
        const c = cands[0], c2 = cands[1];
        dbg('  cands', cands.slice(0, 3).map((q) => [Math.round(q.d), q.b.pix.length, q.b.tipD]), 'Rs', Rs, 'A0', A0, 'tipD0', tipD0);
        if (c && c.d <= Rs && (!c2 || c2.d >= Math.max(2 * c.d, c.d + 12)) && c.b.pix.length > 0.6 * A0 && c.b.pix.length < 1.6 * A0 && Math.abs(c.b.tipD - tipD0) <= 0.25 * tipD0 + 3) {
          // plain page round it (no drawn background behind the part: a hole there would show)
          const part = new Uint8Array(h.w * h.h); for (const p of c.b.pix) part[p] = 1;
          let ring = 0, clear = 0;
          for (const p of c.b.pix) { const [x, y] = xy(p); for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= h.w || ny >= h.h) continue; const n = ny * h.w + nx; if (part[n] || h.ink[n]) continue; ring += 1; if (h.alpha[n] < 30) clear += 1; } }
          dbg('  ring', ring, clear);
          // (taking it OFF needs plain page round it - a hole in a drawn background would show; a recolour needs none)
          if (recolour || (ring && clear >= 0.9 * ring)) { ok = c.b; out.set(i, fullMask(r, h, part)); }
        }
      }
      if (ok && f) { lastC = [f.cx, f.cy]; prevComp = f.comp; prevOther = f.other ?? null; const t = mid(ok); vel = [(t[0] - last[0]) / (miss + 1), (t[1] - last[1]) / (miss + 1)]; last = t; miss = 0; }
      else { miss += 1; if (miss > 12) break; }   // (lost for long: the rest stays as it was - never a guess far away)
    }
  }
  return out;
}
