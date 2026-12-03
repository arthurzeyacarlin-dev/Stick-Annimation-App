// (Dec 2 2026, Arthur: "the best tracker in your ability - just tracking") THE JUMP TRACKER. No AI: only motion and look.
// Every picture is linked to its neighbours in time AND to pictures elsewhere in the animation that LOOK ALIKE. His mark travels from
// his frame over the safest links first, so one bad moment (a blur, a turn) is gone round instead of ruining everything after it.
// Every link is checked backwards. Several routes that each miss other links must agree, or the frame is NOT SURE - never a guess.
// His corrections are more starting points (facts). The links are worked out once per animation and kept small.
import { Worker } from "node:worker_threads";
import { cpus } from "node:os";
import type { Half, HalfMask } from "./pieceTrack.ts";
import { keep, someoneWaits } from "./keep.ts";

/** the small grey picture the motion is worked out on: a quarter of the frame's width, with its colour kept beside it */
export type Small = { w: number; h: number; g: Uint8Array; rgb: Uint8Array };
/** the motion a -> b and b -> a on a grid of STEP small pixels, in 1/16 small pixel */
type Link = { f: Int16Array; b: Int16Array };
export type JumpMap = { w: number; h: number; gw: number; gh: number; small: Small[]; links: Map<number, Link>; near: number[][]; cuts: Set<number>; scale: number };

const STEP = 4;

export function smallOf(f: Half): Small {
  const w = f.w >> 1, h = f.h >> 1, g = new Uint8Array(w * h), rgb = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const q = (2 * y * f.w + 2 * x) * 3, r = q + f.w * 3, o = y * w + x; let s = 0;
    for (let c = 0; c < 3; c += 1) { const v = (f.rgb[q + c] + f.rgb[q + 3 + c] + f.rgb[r + c] + f.rgb[r + 3 + c] + 2) >> 2; rgb[o * 3 + c] = v; s += v * (c === 1 ? 5 : c === 0 ? 3 : 2); }
    g[o] = (s / 10) | 0;
  }
  return { w, h, g, rgb };
}

/** dense motion from A to B (inverse search, coarse to fine - the well-known "DIS" way): one self-contained function, so a helper thread
 *  can run the very same code. `ox, oy` = where to start looking (a whole that stands somewhere else). */
export function flowOf(A: Uint8Array, B: Uint8Array, W: number, H: number, ox = 0, oy = 0, low = 0): Int16Array {
  const STEPF = 4, PS = 8, half = (a: Uint8Array, w: number, h: number) => { const w2 = w >> 1, h2 = h >> 1, o = new Uint8Array(w2 * h2); for (let y = 0; y < h2; y += 1) for (let x = 0; x < w2; x += 1) { const q = 2 * y * w + 2 * x; o[y * w2 + x] = (a[q] + a[q + 1] + a[q + w] + a[q + w + 1] + 2) >> 2; } return o; };
  const pa = [A], pb = [B], ws = [W], hs = [H]; while (pa.length < 5 && (ws[ws.length - 1] >> 1) >= 24 && (hs[hs.length - 1] >> 1) >= 14) { const k = pa.length - 1; pa.push(half(pa[k], ws[k], hs[k])); pb.push(half(pb[k], ws[k], hs[k])); ws.push(ws[k] >> 1); hs.push(hs[k] >> 1); }
  let pu: Float32Array | null = null, pv: Float32Array | null = null, pgw = 0, pgh = 0;
  for (let L = pa.length - 1; L >= low; L -= 1) {
    const a = pa[L], b = pb[L], w = ws[L], h = hs[L], gw = Math.floor((w - PS) / STEPF) + 1, gh = Math.floor((h - PS) / STEPF) + 1, u = new Float32Array(gw * gh), v = new Float32Array(gw * gh), er = new Float32Array(gw * gh), sc = 1 / (1 << L);
    const T = new Float32Array(64), Gx = new Float32Array(64), Gy = new Float32Array(64);
    const cost = (x: number, y: number, du: number, dv: number): number => { const X = Math.round(x + du), Y = Math.round(y + dv); if (X < 0 || Y < 0 || X + PS > w || Y + PS > h) return 1e9; let s = 0, m = 0; for (let j = 0; j < PS; j += 1) { const q = (y + j) * w + x, r = (Y + j) * w + X; for (let i = 0; i < PS; i += 1) m += b[r + i] - a[q + i]; } m /= 64; for (let j = 0; j < PS; j += 2) { const q = (y + j) * w + x, r = (Y + j) * w + X; for (let i = 0; i < PS; i += 1) { const d = b[r + i] - a[q + i] - m * 0.5; s += d < 0 ? -d : d; } } return s; };
    for (let pass = 0; pass < 2; pass += 1) for (let k0 = 0; k0 < gw * gh; k0 += 1) {
      const k = pass ? gw * gh - 1 - k0 : k0, gx = k % gw, gy = (k / gw) | 0, x = gx * STEPF, y = gy * STEPF;
      if (!pass) { let iu = ox * sc, iv = oy * sc; if (pu && pv) { const px = Math.min(pgw - 1, gx >> 1), py = Math.min(pgh - 1, gy >> 1), q = py * pgw + px; iu = pu[q] * 2; iv = pv[q] * 2; } u[k] = iu; v[k] = iv; er[k] = cost(x, y, iu, iv); if (L === pa.length - 1) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const c = cost(x, y, iu + dx, iv + dy) + 6 * (Math.abs(dx) + Math.abs(dy)); if (c < er[k]) { er[k] = c; u[k] = iu + dx; v[k] = iv + dy; } } }
      const d = pass ? 1 : -1; for (const q of [gx + d >= 0 && gx + d < gw ? k + d : -1, gy + d >= 0 && gy + d < gh ? k + d * gw : -1]) if (q >= 0) { const c = cost(x, y, u[q], v[q]); if (c < er[k] - 4) { er[k] = c; u[k] = u[q]; v[k] = v[q]; } }
      // (the exact place: a few steps down the slope)
      let hxx = 0.5, hxy = 0, hyy = 0.5; for (let j = 0; j < PS; j += 1) for (let i = 0; i < PS; i += 1) { const xx = x + i, yy = y + j, q = yy * w + xx, t = j * PS + i, gX = (a[yy * w + Math.min(w - 1, xx + 1)] - a[yy * w + Math.max(0, xx - 1)]) / 2, gY = (a[Math.min(h - 1, yy + 1) * w + xx] - a[Math.max(0, yy - 1) * w + xx]) / 2; T[t] = a[q]; Gx[t] = gX; Gy[t] = gY; hxx += gX * gX; hxy += gX * gY; hyy += gY * gY; }
      const det = hxx * hyy - hxy * hxy; if (hxx + hyy < 160 || det < 1) continue; let cu = u[k], cv = v[k]; const su = cu, sv = cv;
      for (let it = 0; it < (L === 0 ? 4 : 5); it += 1) { const X = x + cu, Y = y + cv; if (X < 0 || Y < 0 || X + PS >= w || Y + PS >= h) break; const X0 = Math.floor(X), Y0 = Math.floor(Y), fx = X - X0, fy = Y - Y0, w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy; let bx = 0, by = 0, m = 0, gxs = 0, gys = 0; for (let j = 0; j < PS; j += 1) for (let i = 0; i < PS; i += 1) { const r = (Y0 + j) * w + X0 + i, t = j * PS + i, e = b[r] * w00 + b[r + 1] * w10 + b[r + w] * w01 + b[r + w + 1] * w11 - T[t]; m += e; gxs += Gx[t]; gys += Gy[t]; bx += e * Gx[t]; by += e * Gy[t]; } m = (m / 64) * 0.5; bx -= m * gxs; by -= m * gys; const du = (hyy * bx - hxy * by) / det, dv = (hxx * by - hxy * bx) / det; cu -= du; cv -= dv; if (du * du + dv * dv < 0.002) break; }
      if ((cu - su) ** 2 + (cv - sv) ** 2 < 36) { const c = cost(x, y, cu, cv); if (c <= er[k] + 6) { u[k] = cu; v[k] = cv; er[k] = c; } }
    }
    pu = u; pv = v; pgw = gw; pgh = gh;
  }
  // (a look-alike far away in time: stopped one step earlier - 4 times less work - and laid out on the fine grid)
  if (low > 0) { const GW = Math.floor((W - PS) / STEPF) + 1, GH = Math.floor((H - PS) / STEPF) + 1, o = new Int16Array(GW * GH * 2); for (let y = 0; y < GH; y += 1) for (let x = 0; x < GW; x += 1) { const fx = Math.max(0, Math.min(pgw - 1.001, ((x * STEPF + 3.5) / 2 - 3.5) / STEPF)), fy = Math.max(0, Math.min(pgh - 1.001, ((y * STEPF + 3.5) / 2 - 3.5) / STEPF)), X = fx | 0, Y = fy | 0, ax = fx - X, ay = fy - Y, q = Y * pgw + X, k = y * GW + x; const g = (z: Float32Array) => z[q] * (1 - ax) * (1 - ay) + z[q + 1] * ax * (1 - ay) + z[q + pgw] * (1 - ax) * ay + z[q + pgw + 1] * ax * ay; o[2 * k] = Math.max(-32000, Math.min(32000, Math.round(g(pu!) * 32))); o[2 * k + 1] = Math.max(-32000, Math.min(32000, Math.round(g(pv!) * 32))); } return o; }
  const out = new Int16Array(pgw * pgh * 2); for (let k = 0; k < pgw * pgh; k += 1) { out[2 * k] = Math.max(-32000, Math.min(32000, Math.round(pu![k] * 16))); out[2 * k + 1] = Math.max(-32000, Math.min(32000, Math.round(pv![k] * 16))); }
  return out;
}

const SRC = `const { parentPort } = require("node:worker_threads"); const flowOf = ${flowOf.toString()}; const S = new Map();
parentPort.on("message", (m) => { if (m.pics) { for (const [i, g] of m.pics) S.set(i, new Uint8Array(g)); return; }
  try { const a = S.get(m.i), b = S.get(m.j); const f = flowOf(a, b, m.w, m.h, m.ox, m.oy, m.low), r = flowOf(b, a, m.w, m.h, -m.ox, -m.oy, m.low); parentPort.postMessage({ id: m.id, f, r }, [f.buffer, r.buffer]); } catch (e) { parentPort.postMessage({ id: m.id, error: String(e) }); } });`;

const keyOf = (i: number, j: number) => (i < j ? i * 100000 + j : j * 100000 + i);
const boxOf = (s: Small): [number, number, number, number] => { let n = 0, x0 = s.w, y0 = s.h, x1 = 0, y1 = 0; for (let y = 0; y < s.h; y += 2) for (let x = 0; x < s.w; x += 2) { const q = (y * s.w + x) * 3; if (765 - s.rgb[q] - s.rgb[q + 1] - s.rgb[q + 2] > 60) { n += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } } return n > 8 && n * 4 < 0.4 * s.w * s.h ? [x0, y0, x1 + 1, y1 + 1] : [0, 0, s.w, s.h]; };

/** the whole animation read once: scene cuts, which pictures look alike, and the motion over every link (on helper threads) */
export async function jumpMap(small: Small[]): Promise<JumpMap> {
  const n = small.length, { w, h } = small[0], boxes = small.map(boxOf), D = 24, E = 14;
  const th = small.map((s, i) => { const [x0, y0, x1, y1] = boxes[i], o = new Float32Array(D * E * 3), c = new Uint16Array(D * E); for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) { const k = Math.min(E - 1, (((y - y0) * E) / (y1 - y0)) | 0) * D + Math.min(D - 1, (((x - x0) * D) / (x1 - x0)) | 0), q = (y * w + x) * 3; o[k * 3] += s.rgb[q]; o[k * 3 + 1] += s.rgb[q + 1]; o[k * 3 + 2] += s.rgb[q + 2]; c[k] += 1; } for (let k = 0; k < D * E; k += 1) for (let z = 0; z < 3; z += 1) o[k * 3 + z] /= Math.max(1, c[k]); return o; });
  const dist = (a: Float32Array, b: Float32Array) => { let s = 0; for (let k = 0; k < a.length; k += 1) { const d = a[k] - b[k]; s += d * d; } return Math.sqrt(s / a.length); };
  const cuts = new Set<number>(); for (let i = 1; i < n; i += 1) { let c = 0, t = 0; for (let q = 0; q < w * h; q += 7) { t += 1; if (Math.abs(small[i].g[q] - small[i - 1].g[q]) > 28) c += 1; } if (c / t > 0.35) cuts.add(i); }
  const near: number[][] = Array.from({ length: n }, () => []), jobs = new Map<number, [number, number]>(), join = (i: number, j: number) => { const k = keyOf(i, j); if (jobs.has(k)) return; jobs.set(k, i < j ? [i, j] : [j, i]); near[i].push(j); near[j].push(i); };
  for (let i = 1; i < n; i += 1) if (!cuts.has(i)) { join(i, i - 1); if (i > 1 && !cuts.has(i - 1) && i % 2 === 0) join(i, i - 2); }
  const far = n > 400 ? 2 : n > 260 ? 3 : 4; for (let i = 0; i < n; i += 1) { const l: [number, number][] = []; for (let j = 0; j < n; j += 1) if (Math.abs(i - j) > 4) l.push([dist(th[i], th[j]), j]); l.sort((a, b) => a[0] - b[0]); const got: number[] = []; for (const [d, j] of l) { if (d > 85 || got.length >= far) break; if (got.every((g) => Math.abs(g - j) > 4)) { got.push(j); join(i, j); } } }
  const links = new Map<number, Link>(), size = Math.max(1, Math.min(5, cpus().length - 2)), list = [...jobs.entries()];
  const start = (i: number, j: number): [number, number] => { if (Math.abs(i - j) <= 2) return [0, 0]; const a = boxes[i], b = boxes[j]; return [(b[0] + b[2] - a[0] - a[2]) / 2, (b[1] + b[3] - a[1] - a[3]) / 2]; };
  let next = 0; const here = (k: number, i: number, j: number) => { const [ox, oy] = start(i, j), low = Math.abs(i - j) <= 2 ? 0 : 1; links.set(k, { f: flowOf(small[i].g, small[j].g, w, h, ox, oy, low), b: flowOf(small[j].g, small[i].g, w, h, -ox, -oy, low) }); };
  await Promise.all(Array.from({ length: size }, () => new Promise<void>((done) => {
    let wk: Worker | null = null, cur: [number, [number, number]] | null = null; const has = new Set<number>();
    let held = 0; const go = () => { if (next >= list.length) { void wk?.terminate(); done(); return; } if (someoneWaits() && held < 400) { held += 1; setTimeout(go, 150); return; } cur = list[next]; next += 1; const [k, [i, j]] = cur; const need = [i, j].filter((q) => !has.has(q)); if (need.length) { wk!.postMessage({ pics: need.map((q) => [q, small[q].g]) }); need.forEach((q) => has.add(q)); } const [ox, oy] = start(i, j); wk!.postMessage({ id: k, i, j, w, h, ox, oy, low: Math.abs(i - j) <= 2 ? 0 : 1 }); };
    const self = () => { void wk?.terminate(); wk = null; const run = () => { if (cur) { here(cur[0], cur[1][0], cur[1][1]); cur = null; } if (next >= list.length) { done(); return; } cur = list[next]; next += 1; setImmediate(run); }; run(); };
    try { wk = new Worker(SRC, { eval: true }); wk.on("message", (m: { id: number; f?: Int16Array; r?: Int16Array }) => { if (!m.f || !m.r) { console.warn("[multi-frame] a helper thread could not read, going on here:", (m as { error?: string }).error); self(); return; } links.set(m.id, { f: m.f, b: m.r }); cur = null; go(); }); wk.on("error", self); go(); } catch { self(); }
  })));
  return { w, h, gw: Math.floor((w - 8) / STEP) + 1, gh: Math.floor((h - 8) / STEP) + 1, small, links, near, cuts, scale: 2 };
}

type Pts = { p: Float32Array; conf: number };
const at = (M: JumpMap, f: Int16Array, x: number, y: number, k: 0 | 1): number => { const gx = Math.max(0, Math.min(M.gw - 1.001, (x - 3.5) / STEP)), gy = Math.max(0, Math.min(M.gh - 1.001, (y - 3.5) / STEP)), X = gx | 0, Y = gy | 0, fx = gx - X, fy = gy - Y, q = Y * M.gw + X; return (f[2 * q + k] * (1 - fx) * (1 - fy) + f[2 * q + 2 + k] * fx * (1 - fy) + f[2 * (q + M.gw) + k] * (1 - fx) * fy + f[2 * (q + M.gw) + 2 + k] * fx * fy) / 16; };

/** the best "moved, turned, stretched" that carries the points a to b (wrong ones are left out again and again): [a b c d tx ty] */
export function affineOf(a: Float32Array, b: Float32Array, ok: Uint8Array): number[] | null {
  const n = ok.length, w = new Float64Array(n); for (let k = 0; k < n; k += 1) w[k] = ok[k]; let M: number[] | null = null;
  for (let it = 0; it < 6; it += 1) {
    let s = 0, ax = 0, ay = 0, bx = 0, by = 0; for (let k = 0; k < n; k += 1) if (w[k]) { s += w[k]; ax += w[k] * a[2 * k]; ay += w[k] * a[2 * k + 1]; bx += w[k] * b[2 * k]; by += w[k] * b[2 * k + 1]; } if (s < 5) return null; ax /= s; ay /= s; bx /= s; by /= s;
    let xx = 0.02 * s, xy = 0, yy = 0.02 * s, ux = 0.02 * s, uy = 0, vx = 0, vy = 0.02 * s; for (let k = 0; k < n; k += 1) if (w[k]) { const x = a[2 * k] - ax, y = a[2 * k + 1] - ay, u = b[2 * k] - bx, v = b[2 * k + 1] - by; xx += w[k] * x * x; xy += w[k] * x * y; yy += w[k] * y * y; ux += w[k] * u * x; uy += w[k] * u * y; vx += w[k] * v * x; vy += w[k] * v * y; }
    const d = xx * yy - xy * xy; if (d < 1e-6) return null; const A = (ux * yy - uy * xy) / d, B = (uy * xx - ux * xy) / d, C = (vx * yy - vy * xy) / d, D = (vy * xx - vx * xy) / d; M = [A, B, C, D, bx - A * ax - B * ay, by - C * ax - D * ay];
    for (let k = 0; k < n; k += 1) if (ok[k]) { const ex = M[0] * a[2 * k] + M[1] * a[2 * k + 1] + M[4] - b[2 * k], ey = M[2] * a[2 * k] + M[3] * a[2 * k + 1] + M[5] - b[2 * k + 1]; w[k] = 1 / (1 + (ex * ex + ey * ey) / 0.6) ** 2; }
  }
  return M;
}
const stretch = (M: number[]): [number, number] => { const [a, b, c, d] = M, s = (a * a + b * b + c * c + d * d) / 2, t = Math.sqrt(Math.max(0, s * s - (a * d - b * c) ** 2)); return [Math.sqrt(s + t), Math.sqrt(Math.max(0, s - t))]; };

export type JumpFact = { picture: number; mask: HalfMask | null };
export type JumpResult = { masks: Map<number, HalfMask>; lost: Set<number>; unsure: Set<number>; claim: number };

/** his mark (and every correction he gave) carried over the whole animation */
export function jumpRun(M: JumpMap, facts: JumpFact[], W: number, H: number, timeOnly = false): JumpResult {
  const n = M.small.length, masks = new Map<number, HalfMask>(), lost = new Set<number>(), unsure = new Set<number>(), none = new Set(facts.filter((f) => !f.mask).map((f) => f.picture)), src = facts.filter((f) => f.mask) as { picture: number; mask: HalfMask }[];
  const start = src.map((f) => { const all: number[] = []; for (let y = 0; y < f.mask.h; y += 1) for (let x = 0; x < f.mask.w; x += 1) if (f.mask.m[y * f.mask.w + x]) all.push((f.mask.x0 + x) / 2, (f.mask.y0 + y) / 2); const m = all.length / 2, c = Math.min(110, m), p = new Float32Array(2 * c); for (let k = 0; k < c; k += 1) { const q = Math.floor(((k + 0.5) * m) / c); p[2 * k] = all[2 * q]; p[2 * k + 1] = all[2 * q + 1]; } return p; });
  const colours = (i: number, p: Float32Array) => { const s = M.small[i], o = new Float32Array((p.length / 2) * 3); for (let k = 0; k < p.length / 2; k += 1) { const q = (Math.max(0, Math.min(M.h - 1, Math.round(p[2 * k + 1]))) * M.w + Math.max(0, Math.min(M.w - 1, Math.round(p[2 * k])))) * 3; o[3 * k] = s.rgb[q]; o[3 * k + 1] = s.rgb[q + 1]; o[3 * k + 2] = s.rgb[q + 2]; } return o; };
  const mixOf = (c: Float32Array) => { const h = new Float32Array(64), m = c.length / 3; for (let k = 0; k < m; k += 1) h[((c[3 * k] >> 6) << 4) | ((c[3 * k + 1] >> 6) << 2) | (c[3 * k + 2] >> 6)] += 1 / m; return h; };
  type Got = Pts & { s: number };
  const route = (r: number): Map<number, Got> => {
    const got = new Map<number, Got>(), heap: { c: number; j: number; v: Got }[] = [], push = (e: { c: number; j: number; v: Got }) => { heap.push(e); let k = heap.length - 1; while (k) { const u = (k - 1) >> 1; if (heap[u].c >= heap[k].c) break; [heap[u], heap[k]] = [heap[k], heap[u]]; k = u; } }, pop = () => { const t = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let k = 0; for (;;) { const a = 2 * k + 1, b = a + 1; let m = k; if (a < heap.length && heap[a].c > heap[m].c) m = a; if (b < heap.length && heap[b].c > heap[m].c) m = b; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return t; };
    const open = (i: number, j: number) => { if (Math.abs(i - j) === 1) return true; let x = (keyOf(i, j) * 2654435761 + r * 40503) >>> 0; x = ((x ^ (x >>> 15)) * 2246822519) >>> 0; return x % 100 < 62; };
    const spread = (i: number) => { const g = got.get(i)!, p = g.p, m = p.length / 2, ci = colours(i, p), p0 = start[g.s], c0 = colours(src[g.s].picture, p0), h0 = mixOf(c0); let ex = 0, ey = 0; { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let k = 0; k < m; k += 1) { a = Math.min(a, p0[2 * k]); b = Math.max(b, p0[2 * k]); c = Math.min(c, p0[2 * k + 1]); d = Math.max(d, p0[2 * k + 1]); } ex = b - a; ey = d - c; } const lim = 0.75 + 0.02 * Math.max(ex, ey);
      for (const j of M.near[i]) { if (got.has(j) || none.has(j) || !open(i, j) || (timeOnly && Math.abs(i - j) > 2)) continue; const L = M.links.get(keyOf(i, j)); if (!L) continue; const F = i < j ? L.f : L.b, R = i < j ? L.b : L.f, q = new Float32Array(2 * m), ok = new Uint8Array(m); let c = 0;
        for (let k = 0; k < m; k += 1) { const x = p[2 * k], y = p[2 * k + 1], X = x + at(M, F, x, y, 0), Y = y + at(M, F, x, y, 1), bx = X + at(M, R, X, Y, 0) - x, by = Y + at(M, R, X, Y, 1) - y; q[2 * k] = X; q[2 * k + 1] = Y; if (X > 0 && Y > 0 && X < M.w - 1 && Y < M.h - 1 && bx * bx + by * by < lim * lim) { ok[k] = 1; c += 1; } }
        // (most of it not seen again = it is going out of sight: never made up)
        const seen = c / m; if (c < Math.min(8, 0.6 * m) || seen < 0.4) continue; const A = affineOf(p, q, ok); if (!A) continue; const [s1, s2] = stretch(A); if (s1 > 1.5 || s2 < 0.6) continue;
        let off = 0; for (let k = 0; k < m; k += 1) { const X = A[0] * p[2 * k] + A[1] * p[2 * k + 1] + A[4], Y = A[2] * p[2 * k] + A[3] * p[2 * k + 1] + A[5]; if (!ok[k] || Math.hypot(q[2 * k] - X, q[2 * k + 1] - Y) > 1 + 0.12 * Math.max(ex, ey)) { if (ok[k]) off += 1; q[2 * k] = X; q[2 * k + 1] = Y; } } if (off > 0.4 * c) continue;
        const one = new Uint8Array(m).fill(1), T = affineOf(p0, q, one); if (!T) continue; const [t1, t2] = stretch(T); if (t1 > 2.2 || t2 < 0.3 || t1 * t2 < 0.2) continue;   // (edge-on, or smeared out)
        const cj = colours(j, q); let dc = 0; for (let k = 0; k < cj.length; k += 1) dc += Math.abs(cj[k] - ci[k]); dc /= cj.length; const hj = mixOf(cj); let same = 0; for (let k = 0; k < 64; k += 1) same += Math.min(h0[k], hj[k]); if (same < 0.35) continue;
        const v = g.conf * Math.min(1, 0.3 + 0.85 * seen) * Math.max(0, 1 - dc / 60) ** 0.35 * (same > 0.7 ? 1 : same > 0.5 ? 0.92 : 0.75); if (v > 0.1) push({ c: v, j, v: { p: q, conf: v, s: g.s } }); } };
    src.forEach((f, s) => got.set(f.picture, { p: start[s], conf: 1, s })); for (const f of src) spread(f.picture);
    while (heap.length) { const e = pop(); if (got.has(e.j)) continue; got.set(e.j, e.v); spread(e.j); } return got; };
  const R = [0, 1, 2].map(route), mid = (p: Float32Array) => { let x = 0, y = 0; for (let k = 0; k < p.length; k += 2) { x += p[k]; y += p[k + 1]; } return [(2 * x) / p.length, (2 * y) / p.length]; }; let claim = 0;
  const fact = new Map(src.map((f) => [f.picture, f.mask]));
  for (let i = 0; i < n; i += 1) { if (none.has(i)) { lost.add(i); continue; } const own = fact.get(i); if (own) { masks.set(i, own); claim += 1; continue; }
    const v = R.map((r) => r.get(i)).filter(Boolean) as Got[]; if (!v.length) { lost.add(i); continue; } let best: Got | null = null, bn = 0;
    for (const g of v) { const [x, y] = mid(g.p), m = start[g.s]; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (let k = 0; k < m.length; k += 2) { a = Math.min(a, m[k]); b = Math.max(b, m[k]); c = Math.min(c, m[k + 1]); d = Math.max(d, m[k + 1]); } const tol = Math.max(1.5, 0.2 * Math.max(b - a, d - c)); let k = 0; for (const u of v) { const [X, Y] = mid(u.p); if (Math.hypot(X - x, Y - y) < tol) k += 1; } if (k > bn || (k === bn && best && g.conf > best.conf)) { bn = k; best = g; } }
    if (!best || bn < 3 || best.conf < 0.18) { unsure.add(i); lost.add(i); continue; }
    const m = maskBy(src[best.s].mask, affineOf(start[best.s], best.p, new Uint8Array(best.p.length / 2).fill(1)), W, H); if (!m) { lost.add(i); continue; } masks.set(i, m); claim += 1; }
  return { masks, lost, unsure, claim };
}

/** his thing's own shape, moved / turned / stretched to where its points went (points are on the small picture, masks on the half one) */
export function maskBy(m: HalfMask, A: number[] | null, W: number, H: number): HalfMask | null {
  if (!A) return null; const [a, b, c, d] = A, tx = A[4] * 2, ty = A[5] * 2, det = a * d - b * c; if (Math.abs(det) < 0.05) return null; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of [[m.x0, m.y0], [m.x0 + m.w, m.y0], [m.x0, m.y0 + m.h], [m.x0 + m.w, m.y0 + m.h]]) { const X = a * x + b * y + tx, Y = c * x + d * y + ty; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1) + 1); y1 = Math.min(H, Math.ceil(y1) + 1); const w = x1 - x0, h = y1 - y0; if (w < 2 || h < 2) return null; const o = new Uint8Array(w * h); let n = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const X = x0 + x - tx, Y = y0 + y - ty, u = Math.round((d * X - b * Y) / det) - m.x0, v = Math.round((a * Y - c * X) / det) - m.y0; if (u >= 0 && v >= 0 && u < m.w && v < m.h && m.m[v * m.w + u]) { o[y * w + x] = 1; n += 1; } }
  return n >= 6 ? { x0, y0, w, h, m: o, count: n } : null;
}

/** WHAT HE MARKED: of the pixels under his stroke, those that are the thing and not what it lies on (colours that are more at home under
 *  his stroke than just round it). A part of the same colour as the rest: everything under his stroke that is drawing, not paper. */
export function thingOf(f: Half, inS: (x: number, y: number) => boolean): HalfMask | null {
  const W = f.w, H = f.h, on: number[] = []; let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (inS(x, y)) { on.push(y * W + x); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (on.length < 6) return null;
  const cell = (q: number) => ((f.rgb[q * 3] >> 5) << 6) | ((f.rgb[q * 3 + 1] >> 5) << 3) | (f.rgb[q * 3 + 2] >> 5), inn = new Float64Array(512), rim = new Float64Array(512), set = new Uint8Array(W * H); for (const q of on) set[q] = 1;
  const R = Math.max(3, Math.min(9, Math.round(Math.min(x1 - x0, y1 - y0) * 0.25))); let nr = 0; for (const q of on) inn[cell(q)] += 1 / on.length; const seen = new Uint8Array(W * H);
  for (const q of on) { const x = q % W, y = (q / W) | 0; if (x > 0 && x < W - 1 && y > 0 && y < H - 1 && set[q - 1] && set[q + 1] && set[q - W] && set[q + W]) continue; for (let v = -R; v <= R; v += 2) for (let u = -R; u <= R; u += 2) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const r = Y * W + X; if (set[r] || seen[r]) continue; seen[r] = 1; nr += 1; rim[cell(r)] += 1; } }
  // (noise: a colour is compared together with the colours next to it)
  const soft = (a: Float64Array) => { const o = new Float64Array(512); for (let r = 0; r < 8; r += 1) for (let g = 0; g < 8; g += 1) for (let b = 0; b < 8; b += 1) for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (let k = -1; k <= 1; k += 1) { const R2 = r + i, G = g + j, B = b + k; if (R2 < 0 || G < 0 || B < 0 || R2 > 7 || G > 7 || B > 7) continue; o[(r << 6) | (g << 3) | b] += a[(R2 << 6) | (G << 3) | B] * (i || j || k ? 0.35 : 1); } return o; }, inS2 = soft(inn), rimS = soft(rim);
  const paper = (q: number) => f.rgb[q * 3] + f.rgb[q * 3 + 1] + f.rgb[q * 3 + 2] > 690; let keep = on.filter((q) => inS2[cell(q)] > 1.3 * (rimS[cell(q)] / Math.max(1, nr)) && !(paper(q) && rim[511] / Math.max(1, nr) > 0.2)); { const k = new Uint8Array(W * H); for (const q of keep) k[q] = 1; const c = keep.filter((q) => { let n = 0; for (const d of [-W - 1, -W, -W + 1, -1, 1, W - 1, W, W + 1]) n += k[q + d] ?? 0; return n >= 3; }); if (c.length >= 0.6 * keep.length) keep = c; } if (keep.length < Math.max(8, 0.12 * on.length)) keep = on.filter((q) => !paper(q)); if (keep.length < 8) keep = on;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); for (const q of keep) m[(((q / W) | 0) - y0) * w + (q % W) - x0] = 1; return { x0, y0, w, h, m, count: keep.length };
}

/** does the place he marked look the same on most pictures? then it is STILL: there on every one of them, covered on the others */
export function stillRun(M: JumpMap, own: number, m: HalfMask): JumpResult | null {
  const n = M.small.length, q: number[] = []; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const X = (m.x0 + x) >> 1, Y = (m.y0 + y) >> 1; if (X < M.w && Y < M.h) q.push((Y * M.w + X) * 3); } const px = [...new Set(q)]; if (px.length < 4) return null;
  const O = M.small[own].rgb, like = M.small.map((s) => { let k = 0; for (const p of px) if (Math.abs(s.rgb[p] - O[p]) + Math.abs(s.rgb[p + 1] - O[p + 1]) + Math.abs(s.rgb[p + 2] - O[p + 2]) < 80) k += 1; return k / px.length; });
  // (a plain patch looks the same everywhere: what is marked must stand out from what is round it)
  let a = 0, b = 0, g = 0, c = 0; for (const p of px) { a += O[p]; b += O[p + 1]; g += O[p + 2]; } a /= px.length; b /= px.length; g /= px.length; let out = 0; const X0 = (m.x0 >> 1) - 4, Y0 = (m.y0 >> 1) - 4, X1 = ((m.x0 + m.w) >> 1) + 4, Y1 = ((m.y0 + m.h) >> 1) + 4; for (let y = Math.max(0, Y0); y < Math.min(M.h, Y1); y += 1) for (let x = Math.max(0, X0); x < Math.min(M.w, X1); x += 1) { const u = 2 * x - m.x0, v = 2 * y - m.y0; if (u >= 0 && v >= 0 && u < m.w && v < m.h && m.m[v * m.w + u]) continue; const p = (y * M.w + x) * 3; c += 1; if (Math.abs(O[p] - a) + Math.abs(O[p + 1] - b) + Math.abs(O[p + 2] - g) > 90) out += 1; }
  if (c && out / c < 0.35) return null; let lo = own, hi = own; while (lo > 0 && !M.cuts.has(lo)) lo -= 1; while (hi < n - 1 && !M.cuts.has(hi + 1)) hi += 1; let k = 0; for (let i = lo; i <= hi; i += 1) if (like[i] > 0.85) k += 1; if (hi - lo < 8 || k / (hi - lo + 1) < 0.6) return null;
  const masks = new Map<number, HalfMask>(), lost = new Set<number>(); for (let i = 0; i < n; i += 1) if (i >= lo && i <= hi && like[i] > 0.6) masks.set(i, m); else lost.add(i); return { masks, lost, unsure: new Set(), claim: masks.size };
}

const maps = keep("jump maps", () => new Map<string, Promise<JumpMap>>());
/** kept for the newest animation only (small on purpose: 8 GB Macs) */
export function jumpMapOf(key: string, count: number, read: (i: number) => Promise<Half>): Promise<JumpMap> {
  const hit = maps.get(key); if (hit) return hit; maps.clear();
  const p = (async () => { const t0 = Date.now(); const s: Small[] = new Array(count); let k = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (k < count) { const i = k; k += 1; s[i] = smallOf(await read(i)); } })); const t1 = Date.now(), m = await jumpMap(s); console.log(`[multi-frame] read ahead: read ${((t1 - t0) / 1000).toFixed(1)} s, motion ${((Date.now() - t1) / 1000).toFixed(1)} s, ${m.links.size} links`); return m; })();
  maps.set(key, p); p.catch(() => maps.delete(key)); return p;
}
