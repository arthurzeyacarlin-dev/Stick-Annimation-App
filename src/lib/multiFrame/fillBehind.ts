// (Dec 8 17:45, Arthur: "you would be headless" - his head rubbed out in front of the vending machine. No AI.)
// WHAT IS BEHIND IT, FROM THE PICTURES NEAREST IN TIME. For every picture, what the thing covers is taken from the pictures just before and
// after it where the thing has moved off that spot (Meta says where it is on every picture). Each of those pictures is first laid onto this one
// by what is drawn round the hole (the camera may slide), and a pixel is taken only where several of them agree - a can that passes once is
// not painted in. Where no picture ever showed it, nothing is taken (the hole stays as before). One still picture for the whole clip mixed
// the camera's places and the passing can (measured on his clip: the can's green inside his head's hole on frame 120).
import type { HalfMask } from "./pieceTrack.ts";

type Raw = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
/** what lies behind the thing on one picture: a full-size patch; ok[q] = 1 where it is known */
export type Behind = { x0: number; y0: number; w: number; h: number; data: Uint8Array; ok: Uint8Array };
type Crop = { x0: number; y0: number; w: number; h: number; data: Uint8Array };

const SPAN = 40, MARGIN = 120, HOLE = 32, RING = 40, SHIFT = 24, MOST = 5;

/** the part of every picture that can ever be needed (round where the thing is on the pictures near it), read once */
export async function readCrops(count: number, masks: ReadonlyMap<number, HalfMask>, read: (i: number) => Promise<Raw>): Promise<Map<number, Crop>> {
  const out = new Map<number, Crop>(); let next = 0;
  const one = async (j: number) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = Math.max(0, j - SPAN); k <= Math.min(count - 1, j + SPAN); k += 1) { const m = masks.get(k); if (!m) continue; x0 = Math.min(x0, 2 * m.x0); y0 = Math.min(y0, 2 * m.y0); x1 = Math.max(x1, 2 * (m.x0 + m.w)); y1 = Math.max(y1, 2 * (m.y0 + m.h)); }
    if (x0 === Infinity) return;
    const r = await read(j), W = r.width, H = r.height;
    const cx0 = Math.max(0, x0 - MARGIN), cy0 = Math.max(0, y0 - MARGIN), cx1 = Math.min(W, x1 + MARGIN), cy1 = Math.min(H, y1 + MARGIN), w = cx1 - cx0, h = cy1 - cy0;
    if (w <= 0 || h <= 0) return;
    const data = new Uint8Array(new SharedArrayBuffer(w * h * 4)); for (let y = 0; y < h; y += 1) data.set(r.data.subarray(4 * ((cy0 + y) * W + cx0), 4 * ((cy0 + y) * W + cx0 + w)), 4 * y * w);   // (Dec 10: shared with the behind helpers - behindPool.ts - never copied)
    out.set(j, { x0: cx0, y0: cy0, w, h, data });
  };
  await Promise.all(Array.from({ length: 3 }, async () => { for (let j = next++; j < count; j = next++) await one(j); }));
  return out;
}

/** (Dec 10, speed: his carrot leaves took 0.3-1.4 s a picture here, 259 pictures on one thread) a picture's grown mask is made once, not again for each of the 80 pictures that look at it - the very same answer */
const covers = new WeakMap<HalfMask, (X: number, Y: number) => boolean>();
function coverOf(m: HalfMask): (X: number, Y: number) => boolean { let c = covers.get(m); if (!c) { c = coverMade(m); covers.set(m, c); } return c; }
/** a mask grown by R half pixels, as a test at full size */
function coverMade(m: HalfMask, R = 3): (X: number, Y: number) => boolean {
  const w = m.w + 2 * R, h = m.h + 2 * R, c = new Uint8Array(w * h); let a: Uint8Array | null = new Uint8Array(w * h);
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) for (let dx = -R; dx <= R; dx += 1) a[(y + R) * w + x + R + dx] = 1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (a[y * w + x]) for (let dy = -R; dy <= R; dy += 1) { const v = y + dy; if (v >= 0 && v < h) c[v * w + x] = 1; }
  a = null; const mx = m.x0 - R, my = m.y0 - R;
  return (X, Y) => { const x = (X >> 1) - mx, y = (Y >> 1) - my; return x >= 0 && y >= 0 && x < w && y < h && c[y * w + x] === 1; };
}

const seen = (d: Uint8Array, i: number, c: number) => (d[i + c] * d[i + 3]) / 255 + 255 - d[i + 3];
const at = (cr: Crop, X: number, Y: number) => { const x = X - cr.x0, y = Y - cr.y0; return x < 0 || y < 0 || x >= cr.w || y >= cr.h ? -1 : 4 * (y * cr.w + x); };

/** (Dec 10, speed) how deep every pixel lies in the hole: the number of steps (any of the 8 ways) to the nearest pixel that is not the hole, or to
 *  the box's edge. A look that walks straight across the hole may jump that many steps less one at once - every place it would have trodden on is
 *  the hole (a step never moves further than one pixel) - so it comes out at the very same place, after the very same count of steps. */
function depthIn(hole: Uint8Array, bw: number, bh: number): Uint16Array {
  const d = new Uint16Array(bw * bh), at = (x: number, y: number) => (x < 0 || y < 0 || x >= bw || y >= bh ? 0 : d[y * bw + x]);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { if (!hole[y * bw + x]) continue; d[y * bw + x] = Math.min(65534, Math.min(at(x - 1, y), at(x - 1, y - 1), at(x, y - 1), at(x + 1, y - 1)) + 1); }
  for (let y = bh - 1; y >= 0; y -= 1) for (let x = bw - 1; x >= 0; x -= 1) { const q = y * bw + x; if (!d[q]) continue; const m = Math.min(at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1)) + 1; if (m < d[q]) d[q] = m; }
  return d;
}

/** the hole closed from this picture alone (see MF_FILL_MOVES below): smooth colour where the drawing stands round a pixel, nothing where paper does */
function smoothFill(here: Crop, bx0: number, by0: number, bw: number, bh: number, inHole: (q: number) => boolean, notHere?: (d: Uint8Array | Uint8ClampedArray, k: number) => boolean): Behind {
  const N = bw * bh, data = new Uint8Array(N * 4), ok = new Uint8Array(N), L = bw + bh, DIRS = 16, cs: number[] = [], sn: number[] = [];
  for (let t = 0; t < DIRS; t += 1) { cs.push(Math.cos((2 * Math.PI * t) / DIRS)); sn.push(Math.sin((2 * Math.PI * t) / DIRS)); }
  const drawn = (X: number, Y: number): number => { const k = at(here, X, Y); if (k < 0 || here.data[k + 3] < 128 || notHere?.(here.data, k)) return -1; return seen(here.data, k, 0) + seen(here.data, k, 1) + seen(here.data, k, 2) > 690 ? -1 : k; };
  // (read once: where the hole is, and what is drawn at every place of the box)
  const hole = new Uint8Array(N), dr = new Int32Array(N); for (let q = 0; q < N; q += 1) { hole[q] = inHole(q) ? 1 : 0; dr[q] = hole[q] ? -1 : drawn(bx0 + (q % bw), by0 + ((q / bw) | 0)); }
  const drAt = (u: number, v: number) => (u >= 0 && v >= 0 && u < bw && v < bh ? dr[v * bw + u] : drawn(bx0 + u, by0 + v));
  const L4 = L + 5, ox = new Int32Array(DIRS * L4), oy = new Int32Array(DIRS * L4); for (let t = 0; t < DIRS; t += 1) for (let st = 1; st < L4; st += 1) { ox[t * L4 + st] = Math.round(st * cs[t]); oy[t * L4 + st] = Math.round(st * sn[t]); }   // (Dec 10, speed: each direction's steps are worked out once - the same places)
  const deep = depthIn(hole, bw, bh);
  // (Dec 10, his carrot leaves held in front of his legs: the legs, the carrot and the soil round a pixel counted as "the drawing stands round
  // it" together, and their colours were mixed - a brown smear in the air.) ONE SURFACE: a thin line is no surface - a look passes through it
  // (under 24 pixels of drawing along the look; the lines are joined again by mendBehind.ts) - and a pixel is closed only where ONE colour of
  // drawing stands in more than half the ways round it, in that colour alone. One surface all round: the very same as before. MF_FILL_ONE=0: as before.
  const DBGP = process.env.MF_FILL_DBG ? process.env.MF_FILL_DBG.split(",").map(Number) : null;
  const ONE = process.env.MF_FILL_ONE !== "0", DEEP = 24, hk = new Int32Array(DIRS), hwt = new Float64Array(DIRS), grp = new Int32Array(DIRS), hdir = new Int32Array(DIRS);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (!hole[q]) continue; let hits = 0, sw = 0, r = 0, g = 0, b = 0;
    for (let t = 0; t < DIRS; t += 1) { const o = t * L4; for (let st = 1; st <= L; st += 1) { const u = x + ox[o + st], v = y + oy[o + st]; if (u < 0 || v < 0 || u >= bw || v >= bh) break; const p = v * bw + u; if (hole[p]) { if (deep[p] > 2) st += deep[p] - 2; continue; }
        // (where the hole ends this way: is the drawing there? its colour is read a few pixels further in - not on the line that may run along the hole's edge)
        let k = dr[p]; if (k < 0) break;
        if (ONE) { let run = 1, open = false; const f0 = seen(here.data, k, 0), f1 = seen(here.data, k, 1), f2 = seen(here.data, k, 2); for (; run < DEEP; run += 1) { if (st + run >= L4) { open = true; break; } const uu = x + ox[o + st + run], vv = y + oy[o + st + run], inside = uu >= 0 && vv >= 0 && uu < bw && vv < bh; const kk = inside ? dr[vv * bw + uu] : drawn(bx0 + uu, by0 + vv); if (kk >= 0) { if (Math.abs(seen(here.data, kk, 0) - f0) + Math.abs(seen(here.data, kk, 1) - f1) + Math.abs(seen(here.data, kk, 2) - f2) < 90) continue; break; }   /* (another ink goes on behind it: a line in front of a surface) */ if (!(inside && hole[vv * bw + uu]) && at(here, bx0 + uu, by0 + vv) < 0) open = true; break; }   // (open: the picture's crop ends there - what stands beyond is not known, it counts as before)
          if (run < DEEP && !open) { st += run - 1; continue; } }   // (a line: passed through)
        const k2 = drAt(x + ox[o + st + 4], y + oy[o + st + 4]); if (k2 >= 0) k = k2;
        const wgt = 1 / (st * st); hk[hits] = k; hwt[hits] = wgt; hdir[hits] = t; hits += 1; sw += wgt; r += wgt * seen(here.data, k, 0); g += wgt * seen(here.data, k, 1); b += wgt * seen(here.data, k, 2); break; } }
    if (DBGP && bx0 + x === DBGP[0] && by0 + y === DBGP[1]) console.log(`[fill dbg] ${DBGP} hits ${hits}: ` + Array.from({ length: hits }, (_, a) => `d${hdir[a]} ${Math.round(1 / Math.sqrt(hwt[a]))}px ${seen(here.data, hk[a], 0) | 0},${seen(here.data, hk[a], 1) | 0},${seen(here.data, hk[a], 2) | 0}`).join(" | "));
    if (!hits) continue; let round = hits, across = false;
    if (ONE) { let best = -1; round = 0; for (let a = 0; a < hits; a += 1) grp[a] = -1;
      for (let a = 0; a < hits; a += 1) { if (grp[a] >= 0) continue; grp[a] = a; let n = 1; const ka = hk[a], a0 = seen(here.data, ka, 0), a1 = seen(here.data, ka, 1), a2 = seen(here.data, ka, 2);
        for (let c = a + 1; c < hits; c += 1) { if (grp[c] >= 0) continue; const kc = hk[c], c0 = seen(here.data, kc, 0), c1 = seen(here.data, kc, 1), c2 = seen(here.data, kc, 2), sa = a0 + a1 + a2, sc = c0 + c1 + c2, near = Math.abs(c0 - a0) + Math.abs(c1 - a1) + Math.abs(c2 - a2);
          // (one surface: the same colour lighter or darker - a soil's light and dark bands - or plainly the same ink)
          if (near < 90 || (sa >= 90 && sc >= 90 && Math.abs(sa - sc) < 260 && Math.abs(c0 / sc - a0 / sa) + Math.abs(c1 / sc - a1 / sa) + Math.abs(c2 / sc - a2 / sa) < 0.16)) { grp[c] = a; n += 1; } }
        if (n > round) { round = n; best = a; } }
      // (the surface stands on BOTH sides of the pixel, straight across it: it runs on behind the thing there - the soil left and right of
      // the leaves - though the thing's hole is open above. Above a surface's edge, or beside its round end, nothing stands across.)
      if (round >= 5 && round <= DIRS / 2) { let m = 0; for (let a = 0; a < hits; a += 1) if (grp[a] === best) m |= 1 << hdir[a]; for (let t = 0; t < DIRS / 2 && !across; t += 1) if (m & (1 << t) && (m & ((1 << (t + 7)) | (1 << (t + 8)) | (1 << ((t + 9) % DIRS))))) across = true; }
      if (round < hits) { sw = 0; r = 0; g = 0; b = 0; for (let a = 0; a < hits; a += 1) { if (grp[a] !== best) continue; const wgt = hwt[a], ka = hk[a]; sw += wgt; r += wgt * seen(here.data, ka, 0); g += wgt * seen(here.data, ka, 1); b += wgt * seen(here.data, ka, 2); } } }
    data[4 * q] = Math.round(r / sw); data[4 * q + 1] = Math.round(g / sw); data[4 * q + 2] = Math.round(b / sw); data[4 * q + 3] = 255; if (round > DIRS / 2 || across) ok[q] = 1; }
  // (a clean edge: a pixel goes with most of the hole's pixels round it - no specks left out inside, none hanging outside)
  for (let pass = 0; pass < 2; pass += 1) { const was = ok.slice(); for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (!hole[q] || !data[4 * q + 3]) continue; let n = 0, on = 0;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const k = v * bw + u; if (!hole[k]) { if (dr[k] >= 0) { n += 1; on += 1; } continue; } n += 1; if (was[k]) on += 1; }
      ok[q] = 2 * on > n ? 1 : 0; } }
  // (one patch: loose bits under a tenth of the biggest piece are left out, and a hole the patch closes all round is part of it)
  { const lab = new Int32Array(N), size: number[] = [0], stack: number[] = []; let big = 0;
    for (let q0 = 0; q0 < N; q0 += 1) { if (!ok[q0] || lab[q0]) continue; const id = size.length; let n = 0; lab[q0] = id; stack.push(q0);
      while (stack.length) { const q = stack.pop()!, x = q % bw, y = (q / bw) | 0; n += 1; if (x > 0 && ok[q - 1] && !lab[q - 1]) { lab[q - 1] = id; stack.push(q - 1); } if (x < bw - 1 && ok[q + 1] && !lab[q + 1]) { lab[q + 1] = id; stack.push(q + 1); } if (y > 0 && ok[q - bw] && !lab[q - bw]) { lab[q - bw] = id; stack.push(q - bw); } if (y < bh - 1 && ok[q + bw] && !lab[q + bw]) { lab[q + bw] = id; stack.push(q + bw); } }
      size.push(n); if (n > big) big = n; }
    for (let q = 0; q < N; q += 1) if (ok[q] && size[lab[q]] < 0.1 * big) ok[q] = 0;
    // (what the patch does not close in: reached from the box's edge, or from a place of the box that is not the hole, without crossing the patch)
    const out = new Uint8Array(N); for (let q = 0; q < N; q += 1) { if (ok[q] || out[q]) continue; const x = q % bw, y = (q / bw) | 0; if (hole[q] && x > 0 && y > 0 && x < bw - 1 && y < bh - 1) continue; out[q] = 1; stack.push(q); }
    while (stack.length) { const q = stack.pop()!, x = q % bw, y = (q / bw) | 0; if (x > 0 && !ok[q - 1] && !out[q - 1]) { out[q - 1] = 1; stack.push(q - 1); } if (x < bw - 1 && !ok[q + 1] && !out[q + 1]) { out[q + 1] = 1; stack.push(q + 1); } if (y > 0 && !ok[q - bw] && !out[q - bw]) { out[q - bw] = 1; stack.push(q - bw); } if (y < bh - 1 && !ok[q + bw] && !out[q + bw]) { out[q + bw] = 1; stack.push(q + bw); } }
    for (let q = 0; q < N; q += 1) if (hole[q] && !ok[q] && !out[q] && data[4 * q + 3]) ok[q] = 1; }
  let x0 = bw, y0 = bh, x1 = -1, y1 = -1; for (let q = 0; q < N; q += 1) { if (!ok[q]) { data[4 * q + 3] = 0; continue; } const x = q % bw, y = (q / bw) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return { x0: bx0, y0: by0, w: 0, h: 0, data: new Uint8Array(0), ok: new Uint8Array(0) };
  // (made even: twice the middle of each pixel and the laid pixels round it)
  for (let pass = 0; pass < 2; pass += 1) { const src = data.slice(); for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const q = y * bw + x; if (!ok[q]) continue; let n = 0, r = 0, g = 0, b = 0;
      for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const k = v * bw + u; if (!ok[k]) continue; n += 1; r += src[4 * k]; g += src[4 * k + 1]; b += src[4 * k + 2]; }
      data[4 * q] = Math.round(r / n); data[4 * q + 1] = Math.round(g / n); data[4 * q + 2] = Math.round(b / n); } }
  const cw = x1 - x0 + 1, chh = y1 - y0 + 1, cd = new Uint8Array(cw * chh * 4), co = new Uint8Array(cw * chh);
  for (let y = 0; y < chh; y += 1) { cd.set(data.subarray(4 * ((y0 + y) * bw + x0), 4 * ((y0 + y) * bw + x0 + cw)), 4 * y * cw); co.set(ok.subarray((y0 + y) * bw + x0, (y0 + y) * bw + x0 + cw), y * cw); }
  return { x0: bx0 + x0, y0: by0 + y0, w: cw, h: chh, data: cd, ok: co };
}

/** what is behind the thing on picture i (null: nothing could be said) */
export function behindOn(i: number, count: number, masks: ReadonlyMap<number, HalfMask>, crops: ReadonlyMap<number, Crop>, /** (Dec 9) the clip's one still place (already slid to this picture's camera): it fills what the nearest pictures never showed, under the same rules */ still?: { width: number; height: number; data: Uint8Array | Uint8ClampedArray; ok: Uint8Array } | null, /** (Dec 10) the thing's own colours (mendBehind.onlyThingColours): never taken as what is behind it */ not?: Uint8Array | null): Behind | null {
  const notHere = (d: Uint8Array | Uint8ClampedArray, k: number) => Boolean(not) && process.env.MF_FILL_NOT_THING !== "0" && not![(((seen(d as Uint8Array, k, 0) | 0) >> 4) << 8) | (((seen(d as Uint8Array, k, 1) | 0) >> 4) << 4) | ((seen(d as Uint8Array, k, 2) | 0) >> 4)] === 1;
  const m = masks.get(i), here = crops.get(i); if (!m || !here) return null;
  const bx0 = Math.max(here.x0, 2 * m.x0 - HOLE), by0 = Math.max(here.y0, 2 * m.y0 - HOLE), bx1 = Math.min(here.x0 + here.w, 2 * (m.x0 + m.w) + HOLE), by1 = Math.min(here.y0 + here.h, 2 * (m.y0 + m.h) + HOLE), bw = bx1 - bx0, bh = by1 - by0;
  if (bw <= 0 || bh <= 0) return null;
  const mine = coverOf(m), T = process.env.MF_DEBUG_FILL ? [performance.now()] : null, tick = () => { if (T) T.push(performance.now()); };
  // (Dec 8, his frame 130: on white paper the only thing round his head was his own neck and body - the pictures were laid on HIM as he moved,
  // and a bit of his neck came into the hole) the pictures are laid on each other by the SCENERY only: what is drawn solid (the machine), never a
  // thin line (a stick man's neck, arms, legs). Nothing solid round it: the pictures are taken as they are.
  const paper = (X: number, Y: number) => { const k = at(here, X, Y); return k < 0 || seen(here.data, k, 0) + seen(here.data, k, 1) + seen(here.data, k, 2) > 720; };
  const thin = (X: number, Y: number) => { const run = (dx: number, dy: number) => { let n = 0; for (let s = 1; s <= 8; s += 1) { if (paper(X + s * dx, Y + s * dy)) break; n += 1; } return n; };
    return run(1, 0) + run(-1, 0) < 16 || run(0, 1) + run(0, -1) < 16; };
  // (the ring round the hole that lines the pictures up: what is drawn there and is not the thing)
  const ring: number[] = [];
  for (let Y = by0 - RING; Y < by1 + RING; Y += 4) for (let X = bx0 - RING; X < bx1 + RING; X += 4) { if (X >= bx0 && X < bx1 && Y >= by0 && Y < by1 && mine(X, Y)) continue; if (mine(X, Y)) continue; const k = at(here, X, Y); if (k < 0) continue; if (paper(X, Y)) continue; if (thin(X, Y)) continue; ring.push(X, Y); }
  if (ring.length > 3000) { const keep: number[] = [], step = ring.length / 2 / 1500; for (let t = 0; t < 1500; t += 1) { const r = 2 * Math.floor(t * step); keep.push(ring[r], ring[r + 1]); } ring.length = 0; ring.push(...keep); }   // (1,500 points are enough to line two pictures up)
  // (the pictures nearest in time first)
  const order: number[] = []; for (let s = 1; s <= SPAN; s += 1) for (const j of [i - s, i + s]) if (j >= 0 && j < count && masks.has(j) && crops.has(j)) order.push(j);
  const N = bw * bh, got = new Uint8Array(N), samp = new Int32Array(N * MOST), from = new Int32Array(N * MOST);   // (up to MOST takes per pixel: where in its picture, which picture)
  // (Dec 10, speed) the hole is read once into a list; and the other pictures' takes are only looked up where they can matter: in the hole and
  // 33 pixels round it (a take-off empties the thing and its soft edge, never further out than 24 pixels; the tests look 8 pixels far). The same pixels laid.
  const mineA = new Uint8Array(N), needA = new Uint8Array(N); let open = 0; for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) if (mine(bx0 + x, by0 + y)) { mineA[y * bw + x] = 1; open += 1; }
  { const t = new Uint8Array(N), R9 = 33; for (let y = 0; y < bh; y += 1) { let last = -1e9; for (let x = 0; x < bw; x += 1) { if (mineA[y * bw + x]) last = x; if (x - last <= R9) t[y * bw + x] = 1; } last = 1e9; for (let x = bw - 1; x >= 0; x -= 1) { if (mineA[y * bw + x]) last = x; if (last - x <= R9) t[y * bw + x] = 1; } }
    for (let x = 0; x < bw; x += 1) { let last = -1e9; for (let y = 0; y < bh; y += 1) { if (t[y * bw + x]) last = y; if (y - last <= R9) needA[y * bw + x] = 1; } last = 1e9; for (let y = bh - 1; y >= 0; y -= 1) { if (t[y * bw + x]) last = y; if (last - y <= R9) needA[y * bw + x] = 1; } } }
  const hereAt = new Float64Array((ring.length >> 1) * 3); for (let r = 0, t = 0; r < ring.length; r += 2, t += 3) { const h = at(here, ring[r], ring[r + 1]); for (let c = 0; c < 3; c += 1) hereAt[t + c] = h < 0 ? NaN : seen(here.data, h, c); }
  const shiftOf = (them: Crop, cover: (X: number, Y: number) => boolean, near: [number, number] | null): [number, number] | null => {
    if (ring.length < 60) return [0, 0];   // (nothing drawn round it: the paper lies the same)
    // (Dec 9 night, speed: this picture's colours at the ring's points are read once - hereAt - not again for every place tried. The same sums.)
    const td = them.data, tx0 = them.x0, ty0 = them.y0, tw = them.w, th = them.h, score = (dx: number, dy: number) => { let n = 0, y = 0; for (let r = 0, t = 0; r < ring.length; r += 2, t += 3) { const X = ring[r] + dx, Y = ring[r + 1] + dy, u = X - tx0, v = Y - ty0; if (u < 0 || v < 0 || u >= tw || v >= th || cover(X, Y)) continue; n += 1; const k = 4 * (v * tw + u); let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(hereAt[t + c] - seen(td, k, c)); if (e < 60) y += 1; } return n < 30 ? -1 : y / n; };
    let best = -1, bx = 0, by = 0;
    if (near) { for (let dy = near[1] - 3; dy <= near[1] + 3; dy += 1) for (let dx = near[0] - 3; dx <= near[0] + 3; dx += 1) { const s = score(dx, dy); if (s > best + 1e-9) { best = s; bx = dx; by = dy; } } if (best >= 0.6) return [bx, by]; best = -1; }
    for (let dy = -SHIFT; dy <= SHIFT; dy += 3) for (let dx = -SHIFT; dx <= SHIFT; dx += 3) { const s = score(dx, dy); if (s > best + 1e-9 || (Math.abs(s - best) < 1e-9 && Math.abs(dx) + Math.abs(dy) < Math.abs(bx) + Math.abs(by))) { best = s; bx = dx; by = dy; } }
    const cx = bx, cy = by; for (let dy = cy - 2; dy <= cy + 2; dy += 1) for (let dx = cx - 2; dx <= cx + 2; dx += 1) { const s = score(dx, dy); if (s > best + 1e-9) { best = s; bx = dx; by = dy; } }
    return best >= 0.6 ? [bx, by] : null;   // (another place: the scene changed or the camera jumped - that picture says nothing)
  };
  let full = 0, tried = 0, used = 0, shifted = 0; const last = new Map<number, [number, number]>();   // (used, shifted: of the pictures laid on this one, how many had to be moved to fit - the scenery round the hole moves)
  for (const j of order) {
    if ((full >= open && open > 0) || tried >= 24) break; tried += 1;
    const side = Math.sign(j - i), them = crops.get(j)!, cover = coverOf(masks.get(j)!), sh = shiftOf(them, cover, last.get(side) ?? null); if (!sh) continue; last.set(side, sh); used += 1; if (Math.abs(sh[0]) + Math.abs(sh[1]) >= 2) shifted += 1;   // (a pixel's wobble is not moving scenery)
    for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const q = y * bw + x; if (!needA[q] || got[q] >= MOST) continue; const X = bx0 + x + sh[0], Y = by0 + y + sh[1]; if (cover(X, Y)) continue; const k = at(them, X, Y); if (k < 0 || notHere(them.data, k)) continue;
      samp[q * MOST + got[q]] = k; from[q * MOST + got[q]] = j; got[q] += 1; if (got[q] === 3 && mineA[q]) full += 1; }
  }
  tick();
  // (each pixel: the take most of the others agree with; equal - the nearest in time. One take alone: only when no other picture saw it)
  const data = new Uint8Array(N * 4), ok = new Uint8Array(N); let told = 0, apartN = 0;   // (of the hole's pixels two or more pictures show something drawn for: how many, and on how many they do not all agree)
  for (let q = 0; q < N; q += 1) { const g = got[q]; if (!g) continue; let best = 0, bs = -1;
    for (let a = 0; a < g; a += 1) { const A = crops.get(from[q * MOST + a])!.data, ka = samp[q * MOST + a]; let s = 0;
      for (let b = 0; b < g; b += 1) { if (a === b) continue; const B = crops.get(from[q * MOST + b])!.data, kb = samp[q * MOST + b]; let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(A, ka, c) - seen(B, kb, c)); if (e < 60) s += 1; }
      if (s > bs) { bs = s; best = a; } }
    if (g >= 2 && mineA[q]) { const A = crops.get(from[q * MOST + best])!.data, ka = samp[q * MOST + best], drawn = seen(A, ka, 0) + seen(A, ka, 1) + seen(A, ka, 2) <= 690; if (drawn || bs < g - 1) { told += 1; if (bs < g - 1) apartN += 1; } }
    if (g >= 3 && bs < 1) continue;   // (every picture shows something else there: nothing is sure)
    const src = crops.get(from[q * MOST + best])!.data, k = samp[q * MOST + best]; for (let c = 0; c < 4; c += 1) data[4 * q + c] = src[k + c]; ok[q] = 1; }
  // (Dec 9 night, Arthur: "whenever I erase something, there's flashes" - his tank's cannon rubbed out) WHAT IS LAID IN MUST BE CLEAN.
  // While the tank turned, what was behind the cannon (the hull) moved and turned with it: the nearest pictures could not be laid on this
  // one, every pixel took its bit from another picture, and the hole came out as a noisy patch - olive specks with holes and bits of
  // lines in it, another patch on every picture; on the first pictures a smear of it hung in the air where the cannon had been. Counted
  // above: the pixels of the hole for which the pictures do NOT all show the same thing. Scenery that stands still (the machine behind his
  // head) has few. On nearly a third of them or more = what is behind it MOVES: nothing of the other pictures is laid
  // in; the hole is closed from THIS picture alone - where the drawing stands round a pixel of the hole on more than half of all sides, it
  // takes the colours that stand there (the nearer, the more), smooth; where it does not (paper behind it), it stays empty. MF_FILL_MOVES=0: as before.
  const moves = process.env.MF_FILL_OPEN !== "0" && used >= 1 && 2 * shifted > used;
  if (process.env.MF_DEBUG_FILL) { tick(); console.log(`[fill] picture ${i}: told ${told}, apart ${apartN}, laid on it ${used}, moved ${shifted}, ms ${T!.slice(1).map((t, k) => Math.round(t - T![k])).join("/")} (line up + takes / choose), box ${bw}x${bh}`); }
  // (where the scenery round the hole moves, the pictures laid on it are a few pixels off anyway: there, a tenth of them is enough)
  if (process.env.MF_FILL_MOVES !== "0" && (moves ? apartN >= 40 && apartN > 0.2 * told : apartN >= 300 && apartN > 0.3 * told)) return smoothFill(here, bx0, by0, bw, bh, (q) => mineA[q] === 1, notHere);
  // (Dec 9, his hat rubbed off his head: black dashes stood beside the head - the head itself, where it was on the pictures just before and
  // after) WHAT IS BEHIND IT STANDS STILL. Something drawn that is taken from the nearest pictures is checked on pictures further away in time
  // (up to 8 of them, spread over the span): where more of those show something else there than show the same, it is a thing that moves - it
  // is not "behind", and it is left out. Scenery (the machine, a ground line) is the same on all of them and stays.
  if (process.env.MF_FILL_STATIC !== "0") { const far: { them: Crop; cover: (X: number, Y: number) => boolean; sh: [number, number] }[] = [];
    for (const off of [10, 20, 30, 40]) for (const j of [i - off, i + off]) { if (j < 0 || j >= count || !masks.has(j) || !crops.has(j)) continue; const them = crops.get(j)!, cover = coverOf(masks.get(j)!), sh = shiftOf(them, cover, last.get(Math.sign(j - i)) ?? null); if (sh) far.push({ them, cover, sh }); }
    if (far.length >= 2) for (let q = 0; q < N; q += 1) { if (!ok[q] || seen(data, 4 * q, 0) + seen(data, 4 * q, 1) + seen(data, 4 * q, 2) > 690) continue; const x = q % bw, y = (q / bw) | 0; let same = 0, other = 0;
      for (const f of far) { const X = bx0 + x + f.sh[0], Y = by0 + y + f.sh[1]; if (f.cover(X, Y)) continue; const k = at(f.them, X, Y); if (k < 0 || notHere(f.them.data, k)) continue; let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(data, 4 * q, c) - seen(f.them.data, k, c)); if (e < 90) same += 1; else other += 1; }
      if (other > same) ok[q] = 0; } }
  if (still && process.env.MF_FILL_STILL !== "0") for (let q = 0; q < N; q += 1) { if (ok[q]) continue; const X = bx0 + (q % bw), Y = by0 + ((q / bw) | 0); if (!mineA[q] || X >= still.width || Y >= still.height) continue; const p = Y * still.width + X; if (still.ok[p] !== 1 && still.ok[p] !== 2) continue; if (notHere(still.data, 4 * p)) continue;   /* (the still place mixes many pictures: a piece of the thing one of them left out is no background) */ for (let c = 0; c < 4; c += 1) data[4 * q + c] = still.data[4 * p + c]; ok[q] = 1; }
  // (his frame 130: the head bobbed up on the pictures next to it, and the top of his own neck showed there - it came into the hole as a stub)
  // A thin line taken from the other pictures stays only when it runs ACROSS the hole (in on one side, out on another: a ground line behind
  // the head). A thin bit that only comes in from one side is a part of him: it is left out. Solid scenery (the machine) always stays.
  const ink = (q: number) => ok[q] === 1 && seen(data, 4 * q, 0) + seen(data, 4 * q, 1) + seen(data, 4 * q, 2) <= 690;
  const solid = (q: number) => { const x = q % bw, y = (q / bw) | 0, run = (dx: number, dy: number) => { let n = 0; for (let s = 1; s <= 8; s += 1) { const u = x + s * dx, v = y + s * dy; if (u < 0 || v < 0 || u >= bw || v >= bh || !ink(v * bw + u)) break; n += 1; } return n; };
    return run(1, 0) + run(-1, 0) >= 16 && run(0, 1) + run(0, -1) >= 16; };
  // (Dec 9, his hat rubbed off: black dashes and bars stood in the air beside his head - bits of other pictures) what is laid into the hole must
  // CARRY ON SOMETHING THAT IS DRAWN ROUND THE HOLE ON THIS VERY PICTURE, in its colour: solid scenery that joins it anywhere, a thin line that
  // joins it on two sides. A bit that joins nothing on this picture, or a thin bit that hangs on one side only, is not behind it: left out.
  const joins = (q: number, u: number, v: number) => { const k = at(here, bx0 + u, by0 + v); if (k < 0 || here.data[k + 3] < 128) return false; let e = 0; for (let c = 0; c < 3; c += 1) e += Math.abs(seen(here.data, k, c) - seen(data, 4 * q, c)); return e < 120 && seen(here.data, k, 0) + seen(here.data, k, 1) + seen(here.data, k, 2) <= 690; };
  const inHole = (q: number) => mineA[q] === 1, seenC = new Uint8Array(N), far = Math.max(12, Math.min(m.w, m.h));
  for (let q0 = 0; q0 < N; q0 += 1) { if (seenC[q0] || !inHole(q0) || !ink(q0)) continue;
    const comp: number[] = [q0]; seenC[q0] = 1; let thick = false, ex0 = Infinity, ey0 = Infinity, ex1 = -Infinity, ey1 = -Infinity;
    for (let t = 0; t < comp.length; t += 1) { const q = comp[t], x = q % bw, y = (q / bw) | 0; if (!thick && solid(q)) thick = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { if (!dx && !dy) continue; const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= bw || v >= bh) continue; const r = v * bw + u;
        if (!inHole(r)) { if (joins(q, u, v)) { ex0 = Math.min(ex0, u); ey0 = Math.min(ey0, v); ex1 = Math.max(ex1, u); ey1 = Math.max(ey1, v); } continue; }
        if (!seenC[r] && ink(r)) { seenC[r] = 1; comp.push(r); } } }
    if (ex1 >= ex0 && (thick || Math.hypot(ex1 - ex0, ey1 - ey0) >= far)) continue;
    for (const q of comp) ok[q] = 0; }
  // (Dec 9, the bars beside his head hung on to the head's own top and came through with it) EVERY PIXEL laid in must be carried on BOTH WAYS:
  // looked at from it in 16 directions, straight across the hole, this picture's own drawing in its colour is met where the hole ends in at
  // least two directions well over a quarter turn apart (scenery is met all round; a line behind it, on its two sides). His fist of other
  // pictures, where the hat's brim now is, is met by nothing above or below it: it is not laid in.
  // (Dec 9 night, his cannon rubbed out while the tank drove: olive specks hung in the air beside the turret - bits of the turret as it
  // stood on other pictures, a few pixels off) WHERE THE SCENERY ROUND THE HOLE MOVES from picture to picture, a pixel is laid in only
  // where this picture's own drawing stands round it on more than half of all sides: it lies INSIDE the scenery. Out in the open, beside
  // the scenery's edge, nothing is laid. Scenery that stands still is laid in as before. MF_FILL_OPEN=0: as before.
  const moving = process.env.MF_FILL_OPEN !== "0" && used >= 1 && 2 * shifted > used;
  const stands = (u: number, v: number) => { for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const U = u + a, V = v + b; if (U < 0 || V < 0 || U >= bw || V >= bh || inHole(V * bw + U)) continue; const k = at(here, bx0 + U, by0 + V); if (k >= 0 && here.data[k + 3] >= 128 && seen(here.data, k, 0) + seen(here.data, k, 1) + seen(here.data, k, 2) <= 690) return true; } return false; };
  if (process.env.MF_FILL_SIDES !== "0") { const drop: number[] = [], L = bw + bh, ox = new Int32Array(16 * (L + 1)), oy = new Int32Array(16 * (L + 1));
    for (let t = 0; t < 16; t += 1) { const dx = Math.cos((t * Math.PI) / 8), dy = Math.sin((t * Math.PI) / 8); for (let st = 1; st <= L; st += 1) { ox[t * (L + 1) + st] = Math.round(st * dx); oy[t * (L + 1) + st] = Math.round(st * dy); } }
    let deep: Uint16Array | null = null;
    const meets = (q: number, u: number, v: number) => { for (let b = -1; b <= 1; b += 1) for (let a = -1; a <= 1; a += 1) { const U = u + a, V = v + b; if (U < 0 || V < 0 || U >= bw || V >= bh || inHole(V * bw + U)) continue; if (joins(q, U, V)) return true; } return false; };
    for (let q = 0; q < N; q += 1) { if (!ok[q] || !inHole(q) || !ink(q)) continue; const x = q % bw, y = (q / bw) | 0; let hits = 0, round = 0; deep ??= depthIn(mineA, bw, bh);
      for (let t = 0; t < 16; t += 1) { const o = t * (L + 1);
        for (let st = 1; st <= L; st += 1) { const u = x + ox[o + st], v = y + oy[o + st]; if (u < 0 || v < 0 || u >= bw || v >= bh) break; const p = v * bw + u; if (mineA[p]) { if (deep[p] > 2) st += deep[p] - 2; continue; } if (meets(q, u, v)) hits |= 1 << t; if (moving && stands(u, v)) round += 1; break; } }
      if (moving && round <= 8) { drop.push(q); continue; }
      let both = false; for (let t = 0; t < 16 && !both; t += 1) if (hits & (1 << t)) for (let k = 5; k <= 11; k += 1) if (hits & (1 << ((t + k) % 16))) { both = true; break; }
      if (!both) drop.push(q); }
    for (const q of drop) ok[q] = 0; }
  // (Dec 10, his carrot leaves held still in front of his legs and the soil for a hundred pictures: no picture shows what is behind them -
  // the soil had a white hole where the leaves were.) WHERE NO PICTURE TELLS what is behind a pixel, it is closed from this picture alone -
  // only where ONE surface stands round it in more than half the ways (smoothFill's rule: soil in the soil, nothing in the air, never a
  // line). What the other pictures tell stays as it is. MF_FILL_UNTOLD=0: as before.
  if (process.env.MF_FILL_UNTOLD !== "0" && process.env.MF_FILL_ONE !== "0") { let un = 0, all = 0; for (let q = 0; q < N; q += 1) if (mineA[q]) { all += 1; if (!ok[q]) un += 1; }
    if (un >= 200 && un > 0.05 * all) { const sm = smoothFill(here, bx0, by0, bw, bh, (q) => mineA[q] === 1, notHere); let laid = 0;
      for (let y = 0; y < sm.h; y += 1) for (let x = 0; x < sm.w; x += 1) { if (!sm.ok[y * sm.w + x]) continue; const q = (sm.y0 - by0 + y) * bw + sm.x0 - bx0 + x; if (!mineA[q] || ok[q]) continue; const k = 4 * (y * sm.w + x); data[4 * q] = sm.data[k]; data[4 * q + 1] = sm.data[k + 1]; data[4 * q + 2] = sm.data[k + 2]; data[4 * q + 3] = sm.data[k + 3]; ok[q] = 1; laid += 1; }
      if (process.env.MF_DEBUG_FILL) console.log(`[fill] picture ${i}: ${un} of ${all} pixels no picture tells; closed from this picture alone: ${laid}`); } }
  // (Dec 9, the server's memory: 84 of these are kept while he looks at the outline) only the part that holds something drawn is given back -
  // paper behind it lays nothing in. Nothing drawn at all: an empty answer (the hole stays empty; it is still an answer).
  let ix0 = bw, iy0 = bh, ix1 = -1, iy1 = -1; for (let q = 0; q < N; q += 1) { if (!ok[q] || !ink(q)) continue; const x = q % bw, y = (q / bw) | 0; if (x < ix0) ix0 = x; if (x > ix1) ix1 = x; if (y < iy0) iy0 = y; if (y > iy1) iy1 = y; }
  if (ix1 < 0) return { x0: bx0, y0: by0, w: 0, h: 0, data: new Uint8Array(0), ok: new Uint8Array(0) };
  const cw = ix1 - ix0 + 1, chh = iy1 - iy0 + 1, cd = new Uint8Array(cw * chh * 4), co = new Uint8Array(cw * chh);
  for (let y = 0; y < chh; y += 1) { cd.set(data.subarray(4 * ((iy0 + y) * bw + ix0), 4 * ((iy0 + y) * bw + ix0 + cw)), 4 * y * cw); co.set(ok.subarray((iy0 + y) * bw + ix0, (iy0 + y) * bw + ix0 + cw), y * cw); }
  return { x0: bx0 + ix0, y0: by0 + iy0, w: cw, h: chh, data: cd, ok: co };
}
