// (Dec 9 night, Arthur: "whenever I erase something, there's flashes"; "it would partially color that thing for only a few frames, then the
// animation would proceed with the fully colored thing")
// Measured on his tank clip, his cannon rubbed out (225 pictures): on the first four pictures Meta's answer for the cannon left out its
// muzzle - a fifth of it - and held all of it from the fifth picture on. The edit is made on each picture's own answer: the muzzle hung in
// the air for four pictures. A recolour does the same: a piece stays uncoloured for a few pictures.
// ONE RULE: A THING DOES NOT LOSE A PIECE FOR A FEW PICTURES WHILE THE PICTURE STILL SHOWS IT. Where a picture's answer is clearly smaller
// than on the pictures nearest to it, and those agree with each other on the thing's shape, their shape is laid on this picture where
// this picture's own answer fits into it. A piece of it that this picture's answer lacks is put in only when the PICTURE ITSELF shows it
// there: it looks the same as on the nearest whole picture, pixel for pixel, and its outline is drawn (the picture changes across it).
// So a piece that is hidden behind something, or one that only looks like what lies beside it, is never put in; a thing that bends, turns
// or shrinks (the pictures round it do not agree, or this answer does not fit into theirs) is left exactly as Meta gave it. His own
// picture is a fact and is never changed. MF_STEADY_TIME=0: as before.
import type { Half, HalfMask } from "./pieceTrack.ts";

const SPAN = 12, TOL = 2;
type Bits = { x0: number; y0: number; w: number; h: number; m: Uint8Array };

const centre = (b: Bits): [number, number] => { let sx = 0, sy = 0, n = 0; for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) if (b.m[y * b.w + x]) { sx += b.x0 + x; sy += b.y0 + y; n += 1; } return n ? [sx / n, sy / n] : [b.x0 + b.w / 2, b.y0 + b.h / 2]; };
/** grown by r every way (a square) */
function grow(b: Bits, r: number): Bits {
  const w = b.w + 2 * r, h = b.h + 2 * r, a = new Uint8Array(w * h), c = new Uint8Array(w * h);
  for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) if (b.m[y * b.w + x]) { const row = (y + r) * w + x; for (let k = 0; k <= 2 * r; k += 1) a[row + k] = 1; }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (a[y * w + x]) for (let k = -r; k <= r; k += 1) { const v = y + k; if (v >= 0 && v < h) c[v * w + x] = 1; }
  return { x0: b.x0 - r, y0: b.y0 - r, w, h, m: c };
}
const has = (b: Bits, x: number, y: number): boolean => { const u = x - b.x0, v = y - b.y0; return u >= 0 && v >= 0 && u < b.w && v < b.h && b.m[v * b.w + u] === 1; };
const moved = (b: Bits, dx: number, dy: number): Bits => ({ x0: b.x0 + dx, y0: b.y0 + dy, w: b.w, h: b.h, m: b.m });
const shared = (a: Bits, b: Bits): number => { const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h); let n = 0;
  for (let y = y0; y < y1; y += 1) { const ra = (y - a.y0) * a.w - a.x0, rb = (y - b.y0) * b.w - b.x0; for (let x = x0; x < x1; x += 1) if (a.m[ra + x] && b.m[rb + x]) n += 1; } return n; };
const px = (h: Half, x: number, y: number): number => (x < 0 || y < 0 || x >= h.w || y >= h.h ? -1 : 3 * (y * h.w + x));
const apart = (a: Half, i: number, b: Half, j: number): number => Math.abs(a.rgb[i] - b.rgb[j]) + Math.abs(a.rgb[i + 1] - b.rgb[j + 1]) + Math.abs(a.rgb[i + 2] - b.rgb[j + 2]);

/** every picture's answer, with the piece put back that it lost for a few pictures (see the rule above); the pictures it changed, and how many half pixels came */
export async function steadyMasks(st: ReadonlyMap<number, HalfMask>, own: number, read: (i: number) => Promise<Half>): Promise<{ st: Map<number, HalfMask>; changed: number[]; on: number }> {
  const out = new Map(st), changed: number[] = []; let on = 0;
  const keys = [...st.keys()].sort((a, b) => a - b), size = (i: number) => st.get(i)?.count ?? 0;
  for (const t of keys) { const m = st.get(t)!; if (t === own || m.count < 12) continue;
    // (the pictures round it: how big the thing is on them - on the bigger quarter of them)
    const round: number[] = []; for (let j = t - SPAN; j <= t + SPAN; j += 1) if (j !== t && size(j) >= 12) round.push(size(j));
    if (round.length < 4) continue; round.sort((a, b) => a - b); const hi = round[Math.floor(0.75 * (round.length - 1))];
    if (m.count >= 0.9 * hi || m.count < 0.4 * hi) continue;   // (as big as on them - or so much smaller that it is another matter: it goes out of sight)
    // (the nearest whole ones, up to three before and three after)
    const refs: number[] = []; for (const side of [-1, 1]) { let n = 0; for (let s = 1; s <= SPAN && n < 3; s += 1) { const j = t + side * s, c = size(j); if (c >= 0.95 * hi && c <= 1.1 * hi) { refs.push(j); n += 1; } } }
    if (refs.length < 2) continue; refs.sort((a, b) => Math.abs(a - t) - Math.abs(b - t));
    // (what most of them hold, each laid with its own middle on 0,0 - and do they agree with each other?)
    const mids = refs.map((j) => centre(st.get(j)!)), loc = refs.map((j, k) => moved(st.get(j)!, -Math.round(mids[k][0]), -Math.round(mids[k][1])));
    let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity; for (const b of loc) { gx0 = Math.min(gx0, b.x0); gy0 = Math.min(gy0, b.y0); gx1 = Math.max(gx1, b.x0 + b.w); gy1 = Math.max(gy1, b.y0 + b.h); }
    const gw = gx1 - gx0, gh = gy1 - gy0; if (gw <= 0 || gh <= 0 || gw * gh > 4_000_000) continue;
    const votes = new Uint8Array(gw * gh); for (const b of loc) for (let y = 0; y < b.h; y += 1) { const row = (b.y0 + y - gy0) * gw + b.x0 - gx0; for (let x = 0; x < b.w; x += 1) if (b.m[y * b.w + x]) votes[row + x] += 1; }
    const need = (refs.length >> 1) + 1, sm = new Uint8Array(gw * gh); let sc = 0; for (let q = 0; q < gw * gh; q += 1) if (votes[q] >= need) { sm[q] = 1; sc += 1; }
    if (sc < 12) continue; const S: Bits = { x0: gx0, y0: gy0, w: gw, h: gh, m: sm }, Sg = grow(S, TOL); let agree = 0;
    for (const b of loc) { const g = grow(b, TOL); let d = 0;
      for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) if (b.m[y * b.w + x] && !has(Sg, b.x0 + x, b.y0 + y)) d += 1;
      for (let y = 0; y < gh; y += 1) for (let x = 0; x < gw; x += 1) if (sm[y * gw + x] && !has(g, gx0 + x, gy0 + y)) d += 1;
      if (d <= Math.max(6, 0.05 * sc)) agree += 1; }
    if (agree < refs.length) continue;
    // (where their shape lies on this picture: where it holds most of this picture's own answer - looked for round where the nearest of them has it)
    const r0 = refs[0], reach = Math.min(24, 6 + 3 * Math.abs(t - r0)), sx = Math.round(mids[0][0]), sy = Math.round(mids[0][1]); let best = -1, bx = 0, by = 0, bd = Infinity;
    for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) { const n = shared(m, moved(S, sx + dx, sy + dy)), dist = Math.abs(dx) + Math.abs(dy); if (n > best || (n === best && dist < bd)) { best = n; bx = sx + dx; by = sy + dy; bd = dist; } }
    // (the piece this answer lacks: does the PICTURE show it there - the same look as on the nearest whole picture, and its outline drawn?
    // Looked at within 3 half pixels of that place too: the place that shows most of it is where it lies.)
    const Mg = grow(m, TOL), here = await read(t), there = await read(r0), lookAt = (bx: number, by: number) => { const P = moved(S, bx, by), Pg = grow(P, TOL), ox = sx - bx, oy = sy - by;   // (a pixel X,Y here is X+ox, Y+oy on the nearest whole picture)
      let outside = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x] && !has(Pg, m.x0 + x, m.y0 + y)) outside += 1;
      const add: [number, number][] = []; let lacks = 0, same = 0, rim = 0, drawn = 0;
      if (outside <= 0.05 * m.count) for (let y = 0; y < gh; y += 1) for (let x = 0; x < gw; x += 1) { if (!sm[y * gw + x]) continue; const X = P.x0 + x, Y = P.y0 + y; if (has(m, X, Y)) continue;
        const i = px(here, X, Y), j = px(there, X + ox, Y + oy), alike = i >= 0 && j >= 0 && apart(here, i, there, j) <= 60;
        if (alike) add.push([X, Y]); if (has(Mg, X, Y)) continue; lacks += 1; if (alike) same += 1;
        // (on the piece's own edge: the picture is another colour two pixels outside it than one pixel inside it)
        for (const [ex, ey] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const u = x + ex, v = y + ey; if (u >= 0 && v >= 0 && u < gw && v < gh && sm[v * gw + u]) continue;
          const a = px(here, X - ex, Y - ey), b = px(here, X + 2 * ex, Y + 2 * ey); if (a < 0 || b < 0) continue; rim += 1; if (apart(here, a, here, b) >= 40) drawn += 1; break; } }
      return { outside, add, lacks, same, rim, drawn }; };
    let look = lookAt(bx, by); if (look.outside > 0.05 * m.count) continue;   // (this answer does not fit into theirs: the thing itself changed)
    for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { if (!dx && !dy) continue; const l = lookAt(bx + dx, by + dy); if (l.outside <= 0.05 * m.count && l.same - l.lacks > look.same - look.lacks) look = l; }
    const { add, lacks, same, rim, drawn } = look;
    if (process.env.MF_DEBUG_STEADY) console.log(`[steady] ${t}: refs ${refs.join(",")} lacks ${lacks} same ${same} rim ${rim} drawn ${drawn} (thing ${sc}, here ${m.count})`);
    if (lacks < Math.max(12, 0.03 * sc) || same < 0.85 * lacks || rim < 8 || drawn < 0.6 * rim) continue;
    let x0 = m.x0, y0 = m.y0, x1 = m.x0 + m.w, y1 = m.y0 + m.h; for (const [X, Y] of add) { if (X < x0) x0 = X; if (Y < y0) y0 = Y; if (X + 1 > x1) x1 = X + 1; if (Y + 1 > y1) y1 = Y + 1; }
    const w = x1 - x0, h = y1 - y0, nm = new Uint8Array(w * h); let count = 0;
    for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { nm[(m.y0 + y - y0) * w + m.x0 + x - x0] = 1; count += 1; }
    for (const [X, Y] of add) { const q = (Y - y0) * w + X - x0; if (!nm[q]) { nm[q] = 1; count += 1; } }
    if (count > 1.15 * hi) continue;
    out.set(t, { ...m, x0, y0, w, h, m: nm, count }); changed.push(t); on += count - m.count;
  }
  return { st: out, changed, on };
}
