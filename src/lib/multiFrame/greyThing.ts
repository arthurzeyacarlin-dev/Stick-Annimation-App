// (Arthur, Nov 28 21:17: "instead of using my drawing, it draws its own... if I wanted these gloves to be red... instead of there
// being red stripes, he just wants a solid black punching bag") A THING THAT HAS NO COLOUR OF ITS OWN - a black boxing glove on a
// black stick figure, a grey band on a black punching bag - cannot be told apart by its hue (see colourCell: black and grey have
// none). It is told apart by what it IS on the picture: a patch of one brightness (black, or a grey), THICK (an arm's line is
// thin: it is not the glove), that lies where the thing is (the box - moved along with it from picture to picture).
//
// learnGrey() reads from his paint on one picture which thing(s) he means; followGrey() follows them through the pictures;
// greyThing() finds them on a picture; paintGrey() gives them the new colour. All plain pixel work on the picture's own pixels:
// the result has the thing's own shape on every picture, never the person's brush strokes. No canvas, no files, no AI.

export type GreyPic = { width: number; height: number; data: ArrayLike<number> & { [i: number]: number } };   // RGBA, not premultiplied
/** lo..hi = how bright the thing's own pixels are (0 black .. 255 white); neck = a part thinner than 2 x neck + 1 pixels is not
 *  the thing (a line that leads to it); ref = how bright it is on the picture he changed (its shading is kept against that);
 *  unit = how many thick pixels the main part of ONE such thing has there; many = he painted more than one of them (both gloves):
 *  then EVERY thing of that kind inside the box is meant - which is which does not matter, so none is ever mistaken for another. */
export type GreyRule = { lo: number; hi: number; neck: number; ref: number; unit: number; many?: number;
  /** how FAT the thing is at its fattest (pixels, with some room). Whatever of its brightness is fatter than that is something
   *  ELSE - the head a glove is held against, the punching bag it hits - and is taken out first: the thing is what sticks out of it,
   *  cut off along that other thing's own edge. */
  fat?: number;
  /** a second way of looking, with a THINNER neck (and the main part's size seen that way): a thing whose own see-through lines
   *  split it up when looked at thickly (a glove seen from behind) is still found thinly; what both ways find is put together. */
  neck2?: number; unit2?: number;
  /** (Nov 29 16:53, "I want his torso changed") a THIN thing joined to the rest of the drawing - a stick figure's body, an arm:
   *  the thing is every pixel of its brightness inside his box, wherever the box is on that picture (the box follows the
   *  drawing by its look). No thickness test, no outline kept: a thin line is coloured all the way through. */
  region?: boolean };
export type GreyFound = { x0: number; y0: number; w: number; h: number; mask: Uint8Array; count: number; box: [number, number, number, number] };

const SOFT = 40;   // (how far apart red, green and blue may be for a pixel to count as black / grey / white)

function distTo(mark: Uint8Array, w: number, h: number, edgeCounts: boolean): Int32Array {
  const d = new Int32Array(w * h), INF = 1 << 28;
  for (let q = 0; q < w * h; q += 1) d[q] = mark[q] ? 0 : INF;
  // (edgeCounts: what lies outside the piece looked at counts as marked too)
  if (edgeCounts) for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const e = 3 * (Math.min(x, y, w - 1 - x, h - 1 - y) + 1), q = y * w + x; if (e < d[q]) d[q] = e; }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; let v = d[q]; if (x > 0 && d[q - 1] + 3 < v) v = d[q - 1] + 3; if (y > 0) { if (d[q - w] + 3 < v) v = d[q - w] + 3; if (x > 0 && d[q - w - 1] + 4 < v) v = d[q - w - 1] + 4; if (x < w - 1 && d[q - w + 1] + 4 < v) v = d[q - w + 1] + 4; } d[q] = v; }
  for (let y = h - 1; y >= 0; y -= 1) for (let x = w - 1; x >= 0; x -= 1) { const q = y * w + x; let v = d[q]; if (x < w - 1 && d[q + 1] + 3 < v) v = d[q + 1] + 3; if (y < h - 1) { if (d[q + w] + 3 < v) v = d[q + w] + 3; if (x < w - 1 && d[q + w + 1] + 4 < v) v = d[q + w + 1] + 4; if (x > 0 && d[q + w - 1] + 4 < v) v = d[q + w - 1] + 4; } d[q] = v; }
  return d;
}
type Comp = { piece: number[]; n: number; cx: number; cy: number; runsOn: boolean; bx0: number; by0: number; bx1: number; by1: number };   // (bx0.. = its box, in the cut's own pixels)
type Cut = { x0: number; y0: number; w: number; h: number; M: Uint8Array; label: Int32Array; comps: Comp[]; r: number; deep: Uint8Array };
/** A piece of the picture (x0..x1, y0..y1) cut into the THICK patches of the rule's brightness. */
function cut(pic: GreyPic, x0: number, y0: number, x1: number, y1: number, rule: GreyRule, flip = false, block: readonly GreyPart[] = []): Cut | null {
  const W = pic.width, H = pic.height, d = pic.data, w = x1 - x0, h = y1 - y0, r = Math.max(1, Math.min(12, Math.round(rule.neck)));
  if (w < 2 * r + 3 || h < 2 * r + 3) return null;
  const M = new Uint8Array(w * h), lo3 = rule.lo * 3, hi3 = rule.hi * 3;
  for (let y = 0; y < h; y += 1) {
    const row = (y0 + y) * W, out = y * w;
    for (let x = 0; x < w; x += 1) {
      const i = (row + (flip ? W - 1 - (x0 + x) : x0 + x)) * 4; if (d[i + 3] <= 128) continue;
      const R = d[i], G = d[i + 1], B = d[i + 2], mx = R > G ? (R > B ? R : B) : G > B ? G : B, mn = R < G ? (R < B ? R : B) : G < B ? G : B; if (mx - mn > SOFT) continue;
      const L3 = R + G + B; if (L3 >= lo3 && L3 <= hi3) M[out + x] = 1;
    }
  }
  // (what is known to be something ELSE there - the head, the bag, laid where it is on this picture - is not the thing: taken out,
  // with 2 pixels around it)
  for (const o of block) for (let y = 0; y < o.h; y += 1) for (let x = 0; x < o.w; x += 1) if (o.mask[y * o.w + x]) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const X = o.x0 + x + dx - x0, Y = o.y0 + y + dy - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) M[Y * w + X] = 0; }
  // what is FATTER than the thing can be is something else (a head, a punching bag): taken out, along its own edge
  if (rule.fat && rule.fat > 2) {
    const not = new Uint8Array(w * h); for (let q = 0; q < w * h; q += 1) not[q] = M[q] ? 0 : 1;
    const inDist = distTo(not, w, h, false), R3 = Math.round(rule.fat * 3), heart = new Uint8Array(w * h); let any = false;
    for (let q = 0; q < w * h; q += 1) if (M[q] && inDist[q] >= R3) { heart[q] = 1; any = true; }
    if (any) { const out = distTo(heart, w, h, false); for (let q = 0; q < w * h; q += 1) if (M[q] && out[q] <= R3) M[q] = 0; }
  }
  // thick = every pixel within `neck` is of it too: lines fall away
  const S = new Int32Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { row += M[y * w + x]; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
  const full = (2 * r + 1) * (2 * r + 1), core = new Uint8Array(w * h);
  for (let y = r; y < h - r; y += 1) for (let x = r; x < w - r; x += 1) if (M[y * w + x] && S[(y + r + 1) * (w + 1) + x + r + 1] - S[(y - r) * (w + 1) + x + r + 1] - S[(y + r + 1) * (w + 1) + x - r] + S[(y - r) * (w + 1) + x - r] === full) core[y * w + x] = 1;
  // (thicker still - for telling a real small part, a thumb or a cuff, from the wedge where two lines meet)
  const r2 = Math.max(r, 6), full2 = (2 * r2 + 1) * (2 * r2 + 1), deep = new Uint8Array(w * h);
  for (let y = r2; y < h - r2; y += 1) for (let x = r2; x < w - r2; x += 1) if (core[y * w + x] && S[(y + r2 + 1) * (w + 1) + x + r2 + 1] - S[(y - r2) * (w + 1) + x + r2 + 1] - S[(y + r2 + 1) * (w + 1) + x - r2] + S[(y - r2) * (w + 1) + x - r2] === full2) deep[y * w + x] = 1;
  const label = new Int32Array(w * h), comps: Comp[] = [];
  for (let s0 = 0; s0 < w * h; s0 += 1) {
    if (!core[s0] || label[s0]) continue;
    const id = comps.length + 1, piece = [s0]; label[s0] = id; let sx = 0, sy = 0, runsOn = false, bx0 = w, by0 = h, bx1 = -1, by1 = -1;
    for (let k = 0; k < piece.length; k += 1) {
      const q = piece[k], x = q % w, y = (q - x) / w; sx += x; sy += y; if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      // (it runs on out of the piece looked at - unless that is the picture's own edge: it is part of something bigger)
      if ((x <= r + 1 && x0 > 0) || (y <= r + 1 && y0 > 0) || (x >= w - r - 2 && x1 < W) || (y >= h - r - 2 && y1 < H)) runsOn = true;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const m = ny * w + nx; if (core[m] && !label[m]) { label[m] = id; piece.push(m); } }
    }
    comps.push({ piece, n: piece.length, cx: x0 + sx / piece.length, cy: y0 + sy / piece.length, runsOn, bx0, by0, bx1, by1 });
  }
  return { x0, y0, w, h, M, label, comps, r, deep };
}

/** The thing(s) on this picture: a window of the picture and a mask in it - or null when nothing of it is there.
 *  box = where it is expected (x, y, w, h); flip = the picture is the left-right mirror of the one the rule was made on. */
export function greyThing(pic: GreyPic, box: readonly number[], rule: GreyRule, flip = false, block: readonly GreyPart[] = []): GreyFound | null {
  if (rule.region) return regionThing(pic, box, rule, flip);
  const W = pic.width, H = pic.height, [bx, by, bw, bh] = box, size = Math.max(bw, bh), rr = Math.max(1, Math.min(12, Math.round(rule.neck)));
  // (several things of a kind: looked for well around the box too - one of them may have shot out of it, in a punch)
  const one = Math.round(1.3 * Math.sqrt(Math.max(6, rule.unit))) + 12, wide = rule.many ? Math.round(1.8 * one) : 0;
  const pad = Math.round(size * 0.35) + rr + 8 + wide;
  const pick = (c: Cut, unitOf: number): Uint8Array | null => {
  const { x0, y0, w, h, M, label, comps, r, deep } = c, unit = Math.max(6, unitOf);
  const grow = rule.many ? wide : Math.round(size * 0.25), ix0 = bx - grow, iy0 = by - grow, ix1 = bx + bw + grow, iy1 = by + bh + grow;
  const inside = comps.map((p) => { let n = 0; for (const q of p.piece) { const x = x0 + (q % w), y = y0 + Math.floor(q / w); if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) n += 1; } return n; });
  // the MAIN part(s): thick patches about as big as the thing's main part, (mostly) where the thing is expected
  const mains: number[] = [];
  for (let k = 0; k < comps.length; k += 1) { const p = comps[k]; if (p.runsOn || p.n < 0.3 * unit || p.n > 1.9 * unit || inside[k] < 0.6 * p.n) continue; mains.push(k); }
  // (Nov 28 night, the boxer's punching glove seen from the side: its own see-through swirl cuts it in two) two thick patches,
  // each too small to be a thing, a LINE's width apart and together about one thing's size, are one thing
  {
    const halves: number[] = [], gapMax = 2 * r + 6;
    for (let k = 0; k < comps.length; k += 1) { const p = comps[k]; if (p.runsOn || p.n < 0.12 * unit || p.n >= 0.3 * unit || inside[k] < 0.6 * p.n) continue; let thick = 0; for (const q of p.piece) if (deep[q]) thick += 1; if (thick >= 8) halves.push(k); }
    const isHalf = new Uint8Array(comps.length + 1); for (const k of halves) isHalf[k + 1] = 1;
    const paired = new Set<number>();
    for (const k of halves) {
      const p = comps[k];
      for (const q of p.piece) {
        const x = q % w, y = (q - x) / w;
        if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && label[q - 1] === k + 1 && label[q + 1] === k + 1 && label[q - w] === k + 1 && label[q + w] === k + 1) continue;
        for (let ny = Math.max(0, y - gapMax); ny <= Math.min(h - 1, y + gapMax); ny += 1) for (let nx = Math.max(0, x - gapMax); nx <= Math.min(w - 1, x + gapMax); nx += 1) {
          const id = label[ny * w + nx]; if (!id || id === k + 1 || !isHalf[id]) continue;
          const sum = p.n + comps[id - 1].n; if (sum >= 0.3 * unit && sum <= 1.9 * unit) { paired.add(k); paired.add(id - 1); }
        }
      }
    }
    for (const k of paired) if (!mains.includes(k)) mains.push(k);
  }
  if (!mains.length) return null;
  if (!rule.many) { let best = mains[0]; for (const k of mains) if (inside[k] > inside[best]) best = k; mains.length = 0; mains.push(best); }
  const isMain = new Uint8Array(comps.length + 1); for (const k of mains) isMain[k + 1] = 1;
  const R0 = new Uint8Array(w * h); for (const k of mains) for (const q of comps[k].piece) R0[q] = 1;
  // the SMALL parts beside a main part (a glove's thumb, its cuff: a see-through line lies between): the thing's too, but only
  // when a main part is clearly the nearest bigger patch. Where something else is as near (the other glove held against it, the
  // head behind it) the small part is left alone: a part painted that is not the thing's is worse than one left as it was.
  // (how far: a see-through line - or two, with a narrow band between them: a glove's cuff - and what the thinning took off on both sides.
  // Nov 28 night: with one line's reach the boxer's right cuff was red on the frames it lay close and black on the others.)
  const far = 2 * r + 20, bigger = 0.2 * unit;
  for (let k = 0; k < comps.length; k += 1) {
    const p = comps[k]; if (isMain[k + 1] || p.runsOn || p.n < 6 || p.n >= 0.3 * unit || inside[k] < 0.5 * p.n) continue;
    if (!mains.some((m) => { const o = comps[m]; return p.bx0 <= o.bx1 + far && p.bx1 >= o.bx0 - far && p.by0 <= o.by1 + far && p.by1 >= o.by0 - far; })) continue;   // (nowhere near a main part)
    { let thick = 0; for (const q of p.piece) if (deep[q]) thick += 1; if (thick < 8) continue; }
    let toMain = Infinity, toOther = Infinity;
    for (const q of p.piece) {
      const x = q % w, y = (q - x) / w;
      // (only from its edge: a pixel with its own patch all around it is never the nearest)
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1 && label[q - 1] === k + 1 && label[q + 1] === k + 1 && label[q - w] === k + 1 && label[q + w] === k + 1) continue;
      for (let ring = 1; ring <= far && ring < Math.min(toMain, toOther); ring += 1) for (let t = -ring; t <= ring; t += 1) for (const [nx, ny] of [[x + t, y - ring], [x + t, y + ring], [x - ring, y + t], [x + ring, y + t]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const id = label[ny * w + nx]; if (!id || id === k + 1) continue;
        if (isMain[id]) { if (ring < toMain) toMain = ring; } else if (comps[id - 1].n >= bigger && ring < toOther) toOther = ring;
      }
    }
    if (toMain <= far && toMain + 3 <= toOther) for (const q of p.piece) R0[q] = 1;
  }
  // back out to its real edge (as far as the thinning took off, and one more), never beyond its own pixels
  const mask = R0; let front: number[] = []; for (let q = 0; q < w * h; q += 1) if (mask[q]) front.push(q);
  for (let step = 0; step <= r && front.length; step += 1) {
    const next: number[] = [];
    for (const q of front) { const x = q % w, y = (q - x) / w; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const m = ny * w + nx; if (M[m] && !mask[m]) { mask[m] = 1; next.push(m); } } }
    front = next;
  }
  return mask;
  };
  const X0 = Math.max(0, bx - pad), Y0 = Math.max(0, by - pad), X1 = Math.min(W, bx + bw + pad), Y1 = Math.min(H, by + bh + pad), w = X1 - X0, h = Y1 - Y0, x0 = X0, y0 = Y0;
  let mask: Uint8Array | null = null;
  for (const [neck, unitOf] of [[rule.neck, rule.unit], ...(rule.neck2 && rule.unit2 ? [[rule.neck2, rule.unit2]] : [])]) {
    const c = cut(pic, X0, Y0, X1, Y1, { ...rule, neck }, flip, block), m = c ? pick(c, unitOf) : null; if (!m) continue;
    if (!mask) mask = m; else for (let q = 0; q < w * h; q += 1) if (m[q]) mask[q] = 1;
  }
  if (!mask) return null;
  let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
  return { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] };
}

/** (region rule) every pixel of the thing's brightness inside the box: the thin thing he put the box around. */
function regionThing(pic: GreyPic, box: readonly number[], rule: GreyRule, flip: boolean): GreyFound | null {
  const W = pic.width, H = pic.height, d = pic.data;
  const x0 = Math.max(0, Math.round(box[0])), y0 = Math.max(0, Math.round(box[1])), x1 = Math.min(W, Math.round(box[0] + box[2])), y1 = Math.min(H, Math.round(box[1] + box[3])), w = x1 - x0, h = y1 - y0;
  if (w < 2 || h < 2) return null;
  const mask = new Uint8Array(w * h), lo3 = rule.lo * 3, hi3 = rule.hi * 3; let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const i = ((y0 + y) * W + (flip ? W - 1 - (x0 + x) : x0 + x)) * 4; if (d[i + 3] <= 128) continue;
    const R = d[i], G = d[i + 1], B = d[i + 2]; if (Math.max(R, G, B) - Math.min(R, G, B) > SOFT) continue;
    const L3 = R + G + B; if (L3 < lo3 || L3 > hi3) continue;
    mask[y * w + x] = 1; count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
  }
  // (a big filled shape the box touches - the head above a body - is not the thin thing: its pixels, and 7 around its solid middle,
  // are left out, also when that middle lies just outside the box. A line is never that thick.)
  { const R = 6, G = R + 7, P = 24, ex0 = Math.max(0, x0 - P), ey0 = Math.max(0, y0 - P), ex1 = Math.min(W, x1 + P), ey1 = Math.min(H, y1 + P), ew = ex1 - ex0, eh = ey1 - ey0;
    const S = new Int32Array((ew + 1) * (eh + 1));
    for (let y = 0; y < eh; y += 1) { let row = 0; for (let x = 0; x < ew; x += 1) { const i = ((ey0 + y) * W + (flip ? W - 1 - (ex0 + x) : ex0 + x)) * 4; let on = 0; if (d[i + 3] > 128) { const R0 = d[i], G0 = d[i + 1], B0 = d[i + 2], L3 = R0 + G0 + B0; if (Math.max(R0, G0, B0) - Math.min(R0, G0, B0) <= SOFT && L3 >= lo3 && L3 <= hi3) on = 1; } row += on; S[(y + 1) * (ew + 1) + x + 1] = S[y * (ew + 1) + x + 1] + row; } }
    let removed = false; const keep = mask.slice(), keepCount = count;
    for (let y = R; y < eh - R; y += 1) for (let x = R; x < ew - R; x += 1) {
      if (S[(y + R + 1) * (ew + 1) + x + R + 1] - S[(y - R) * (ew + 1) + x + R + 1] - S[(y + R + 1) * (ew + 1) + x - R] + S[(y - R) * (ew + 1) + x - R] !== (2 * R + 1) * (2 * R + 1)) continue;
      const cx = ex0 + x - x0, cy = ey0 + y - y0;   // (in the box's own pixels)
      for (let dy = -G; dy <= G; dy += 1) { const yy = cy + dy; if (yy < 0 || yy >= h) continue; for (let dx = -G; dx <= G; dx += 1) { const xx = cx + dx; if (xx >= 0 && xx < w && mask[yy * w + xx]) { mask[yy * w + xx] = 0; count -= 1; removed = true; } } }
    }
    // (the big shape is MOST of what is in the box - a head he put the box around, an arm touching it: then it IS the thing)
    if (removed && count < 0.5 * keepCount) { mask.set(keep); count = keepCount; removed = false; }
    if (removed) { mx0 = w; my0 = h; mx1 = -1; my1 = -1; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; } } }
  return count >= 20 ? { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] } : null;
}

/** The thing gets its new colour, on the picture's own pixels (in place). A BLACK thing made a real colour keeps a thin black
 *  outline (the drawing's own style: flat colour, clean outline) and the see-through lines drawn in it; a GREY thing keeps its
 *  light and dark. Its soft edge is taken along, so no rim of the old colour is left. -> how many pixels were painted. */
export function paintGrey(pic: GreyPic, found: GreyFound, rule: GreyRule, to: readonly number[], flip = false): number {
  const W = pic.width, d = pic.data, { x0, y0, w, h, mask } = found;
  const at = (x: number, y: number) => (y * W + (flip ? W - 1 - x : x)) * 4;
  const dark = rule.hi < 64, toDark = to[0] + to[1] + to[2] < 150;
  // (the outline: the thing with its thin see-through lines closed up, and what of it lies within 3 pixels of the outside of that)
  let rim: Uint8Array | null = null;
  if (dark && !toDark && !rule.region) {
    // (worked out only where the thing is - its own box and a little around it - not over everything that was looked at)
    const m = 10, cx0 = Math.max(0, found.box[0] - x0 - m), cy0 = Math.max(0, found.box[1] - y0 - m), cx1 = Math.min(w, found.box[0] - x0 + found.box[2] + m), cy1 = Math.min(h, found.box[1] - y0 + found.box[3] + m), cw = cx1 - cx0, ch = cy1 - cy0;
    const sub = new Uint8Array(cw * ch); for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) sub[y * cw + x] = mask[(cy0 + y) * w + cx0 + x] ? 1 : 0;
    const box = (src: Uint8Array, k: number, all: boolean) => {
      const S = new Int32Array((cw + 1) * (ch + 1)), out = new Uint8Array(cw * ch);
      for (let y = 0; y < ch; y += 1) { let row = 0; for (let x = 0; x < cw; x += 1) { row += src[y * cw + x]; S[(y + 1) * (cw + 1) + x + 1] = S[y * (cw + 1) + x + 1] + row; } }
      for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) {
        const ax = Math.max(0, x - k), ay = Math.max(0, y - k), bx = Math.min(cw, x + k + 1), by = Math.min(ch, y + k + 1);
        const n = S[by * (cw + 1) + bx] - S[ay * (cw + 1) + bx] - S[by * (cw + 1) + ax] + S[ay * (cw + 1) + ax];
        out[y * cw + x] = all ? (n === (2 * k + 1) * (2 * k + 1) ? 1 : 0) : n > 0 ? 1 : 0;
      }
      return out;
    };
    const closed = box(box(sub, 4, false), 4, true);                  // lines up to 8 pixels wide inside it are closed
    for (let q = 0; q < cw * ch; q += 1) if (sub[q]) closed[q] = 1;
    const inner = box(closed, 3, true);                               // ... and 3 pixels in from its outside
    rim = new Uint8Array(w * h); for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) if (sub[y * cw + x] && !inner[y * cw + x]) rim[(cy0 + y) * w + cx0 + x] = 1;
  }
  let n = 0;
  const colour = (i: number) => {
    if (dark) { d[i] = to[0]; d[i + 1] = to[1]; d[i + 2] = to[2]; return; }
    const L = (d[i] + d[i + 1] + d[i + 2]) / 3, f = toDark ? 1 : Math.max(0.6, Math.min(1.4, L / Math.max(1, rule.ref)));
    d[i] = Math.max(0, Math.min(255, Math.round(to[0] * f))); d[i + 1] = Math.max(0, Math.min(255, Math.round(to[1] * f))); d[i + 2] = Math.max(0, Math.min(255, Math.round(to[2] * f)));
  };
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!mask[q] || rim?.[q]) continue; colour(at(x0 + x, y0 + y)); n += 1; }
  // (a grey thing's soft edge: the pixels right beside it that are a mix of it and what it lies on)
  if (!dark) {
    const lo = Math.max(0, rule.lo - 56), hi = Math.min(255, rule.hi + 56);
    for (let pass = 0; pass < 3; pass += 1) {
      const add: number[] = [];
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
        const q = y * w + x; if (mask[q]) continue;
        let beside = false; for (let dy = -1; dy <= 1 && !beside; dy += 1) for (let dx = -1; dx <= 1 && !beside; dx += 1) { const nx = x + dx, ny = y + dy; beside = nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] > 0; }
        if (!beside) continue;
        const i = at(x0 + x, y0 + y); if (d[i + 3] <= 128) continue;
        const R = d[i], G = d[i + 1], B = d[i + 2], L = (R + G + B) / 3; if (Math.max(R, G, B) - Math.min(R, G, B) > SOFT || L < lo || L > hi || L < 24) continue;
        add.push(q);
      }
      for (const q of add) { mask[q] = 2; const x = q % w, y = (q - x) / w; colour(at(x0 + x, y0 + y)); n += 1; }
    }
  }
  return n;
}

/** The thing is taken off the picture (he rubbed it out): its pixels become empty page, its soft edge too. -> how many. */
export function clearGrey(pic: GreyPic, found: GreyFound, flip = false): number {
  const W = pic.width, d = pic.data, { x0, y0, w, h, mask } = found;
  const at = (x: number, y: number) => (y * W + (flip ? W - 1 - x : x)) * 4;
  let n = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { const i = at(x0 + x, y0 + y); d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; n += 1; }
  // (its soft edge: the half see-through pixels right beside it)
  for (let pass = 0; pass < 2; pass += 1) {
    const add: number[] = [];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const q = y * w + x; if (mask[q]) continue;
      let beside = false; for (let dy = -1; dy <= 1 && !beside; dy += 1) for (let dx = -1; dx <= 1 && !beside; dx += 1) { const nx = x + dx, ny = y + dy; beside = nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] > 0; }
      if (!beside) continue; const i = at(x0 + x, y0 + y); if (d[i + 3] > 0 && d[i + 3] < 230) add.push(q);
    }
    for (const q of add) { mask[q] = 2; const x = q % w, y = (q - x) / w, i = at(x0 + x, y0 + y); d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; n += 1; }
  }
  // (Nov 28 night, the backflip figure's feet rubbed out: a dotted outline of each foot stayed.) The crumbs of its edge: what is
  // still drawn within 3 pixels of where it was and hangs on nothing - a bit of at most 80 pixels. What hangs on the drawing
  // (the leg the foot was on) is the drawing: it stays.
  {
    const seen = new Uint8Array(w * h), H = pic.height;
    const inked = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && y0 + y < H && x0 + x < W && d[at(x0 + x, y0 + y) + 3] > 0;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      const q = y * w + x; if (mask[q] || seen[q] || !inked(x, y)) continue;
      let beside = false; for (let dy = -3; dy <= 3 && !beside; dy += 1) for (let dx = -3; dx <= 3 && !beside; dx += 1) { const nx = x + dx, ny = y + dy; beside = nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] > 0; }
      if (!beside) continue;
      const bit = [q]; seen[q] = 1; let whole = true;
      for (let k = 0; k < bit.length && whole; k += 1) {
        const bx = bit[k] % w, by = (bit[k] - bx) / w;
        if (bx === 0 || by === 0 || bx === w - 1 || by === h - 1) { whole = false; break; }   // (it runs on out of what is looked at)
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = bx + dx, ny = by + dy, m = ny * w + nx; if (seen[m] || mask[m] || !inked(nx, ny)) continue; seen[m] = 1; bit.push(m); if (bit.length > 80) { whole = false; break; } }
      }
      if (whole) for (const m of bit) { const bx = m % w, by = (m - bx) / w, i = at(x0 + bx, y0 + by); d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; n += 1; }
    }
  }
  return n;
}

export type GreyLearned = { rule: GreyRule; box: [number, number, number, number]; count: number; covered: number; around: [number, number, number] | null };
/** What his paint on one picture means, when what is under it has no colour of its own: the rule to find that thing by, where
 *  it is and how big - or null (it is not a thing he painted over: a few strokes ON something bigger are a drawing).
 *  painted = 1 where he painted (pw x ph pixels at px, py of the picture as it was BEFORE his paint).
 *  around = the colour of the drawing right around the thing (a grey band on a black bag: black), null = empty page. */
export function learnGrey(before: GreyPic, painted: Uint8Array, px: number, py: number, pw: number, ph: number): GreyLearned | null {
  const W = before.width, H = before.height, d = before.data, levels = new Float64Array(8); let n = 0, soft = 0, x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < ph; y += 1) for (let x = 0; x < pw; x += 1) {
    if (!painted[y * pw + x]) continue; const X = px + x, Y = py + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
    const i = (Y * W + X) * 4; if (d[i + 3] <= 128) continue;
    n += 1; const R = d[i], G = d[i + 1], B = d[i + 2]; if (Math.max(R, G, B) - Math.min(R, G, B) > SOFT) continue;
    soft += 1; levels[Math.min(7, Math.floor((R + G + B) / 3 / 32))] += 1;
    if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
  }
  if (n < 40 || soft < 0.7 * n) return null;
  // the brightness most of it has: black (the two darkest steps), or the three neighbouring steps of grey that hold the most
  let lo = 0, hi = 56, share = (levels[0] + levels[1] * 0.75) / soft;
  if (share < 0.6) {
    let best = 0, at = 2; for (let k = 1; k <= 5; k += 1) { const s = levels[k] + levels[k + 1] + levels[k + 2]; if (s > best) { best = s; at = k; } }
    share = best / soft; if (share < 0.6) return null;
    lo = Math.max(57, at * 32 - 8); hi = Math.min(255, (at + 3) * 32 + 7);
  }
  let ref = 0, refN = 0;
  for (let y = 0; y < ph; y += 1) for (let x = 0; x < pw; x += 1) { if (!painted[y * pw + x]) continue; const X = px + x, Y = py + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const i = (Y * W + X) * 4; if (d[i + 3] <= 128) continue; const L = (d[i] + d[i + 1] + d[i + 2]) / 3; if (L >= lo && L <= hi) { ref += L; refN += 1; } }
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, size = Math.max(bw, bh), on = (X: number, Y: number) => { const fx = X - px, fy = Y - py; return fx >= 0 && fy >= 0 && fx < pw && fy < ph && painted[fy * pw + fx] > 0; };
  // (how thin a part is that does not belong: tried from thin to thick - the first that leaves thing(s) he really painted over)
  const learn = (neck: number): GreyLearned | null => {
    const base: GreyRule = { lo, hi, neck, ref: refN ? Math.round(ref / refN) : Math.round((lo + hi) / 2), unit: 6 }, pad = Math.round(size * 0.35) + neck + 8;
    const c = cut(before, Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(W, x1 + 1 + pad), Math.min(H, y1 + 1 + pad), base); if (!c) return null;
    // the thick patches he painted over (at least 40% of each), biggest first; a patch far smaller than the biggest is a part, not a thing
    const hit = c.comps.filter((p) => !p.runsOn && p.n >= 30).map((p) => { let k = 0; for (const q of p.piece) if (on(c.x0 + (q % c.w), c.y0 + Math.floor(q / c.w))) k += 1; return { p, share: k / p.n }; }).filter((v) => v.share >= 0.4).sort((a, b) => b.p.n - a.p.n);
    if (!hit.length) return null;
    const mains = hit.filter((v) => v.p.n >= 0.4 * hit[0].p.n), unit = Math.round(mains.map((v) => v.p.n).sort((a, b) => a - b)[Math.floor(mains.length / 2)]);
    const rule: GreyRule = { ...base, unit, ...(mains.length > 1 ? { many: mains.length } : {}) };
    const found = greyThing(before, [x0, y0, bw, bh], rule); if (!found || found.count < 60) return null;
    let hitN = 0, an = 0; const bins = new Map<number, number[]>();
    for (let y = 0; y < found.h; y += 1) for (let x = 0; x < found.w; x += 1) {
      const X = found.x0 + x, Y = found.y0 + y;
      if (found.mask[y * found.w + x]) { if (on(X, Y)) hitN += 1; continue; }
      // (right around it: painted pixels 4 away from the thing)
      let nearIt = false; for (const [dx, dy] of [[4, 0], [-4, 0], [0, 4], [0, -4]]) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < found.w && ny < found.h && found.mask[ny * found.w + nx]) { nearIt = true; break; } }
      if (!nearIt) continue; const i = (Y * W + X) * 4; if (d[i + 3] > 128) { an += 1; const k = (d[i] >> 4 << 8) | (d[i + 1] >> 4 << 4) | (d[i + 2] >> 4), b = bins.get(k) ?? [0, 0, 0, 0]; b[0] += d[i]; b[1] += d[i + 1]; b[2] += d[i + 2]; b[3] += 1; bins.set(k, b); }
    }
    const covered = hitN / found.count; if (covered < 0.4) return null;
    let top: number[] | null = null; for (const b of bins.values()) if (!top || b[3] > top[3]) top = b;
    return { rule, box: found.box, count: found.count, covered, around: top && an >= Math.sqrt(found.count) && top[3] >= 0.5 * an ? [Math.round(top[0] / top[3]), Math.round(top[1] / top[3]), Math.round(top[2] / top[3])] : null };
  };
  // (how thin a part is that does not belong: thin first, to see the thing at all ...)
  let first: GreyLearned | null = null;
  for (const neck of [3, 5, 7, 2]) { first = learn(neck); if (first) break; }
  if (!first) return null;
  // (... then as thick as its size allows: a black thing lying against another black thing - a glove on the punching bag - is only
  // apart from it where the see-through line between them has no gap wider than this)
  const things = first.rule.many ?? 1, want = Math.max(3, Math.min(9, Math.round(0.09 * Math.sqrt(first.count / things))));
  let best = first;
  for (let neck = want; neck > first.rule.neck; neck -= 1) { const again = learn(neck); if (again && (again.rule.many ?? 1) === things && again.count >= 0.8 * first.count) { best = { ...again, rule: { ...again.rule, neck2: first.rule.neck, unit2: first.rule.unit } }; break; } }
  // (Nov 28 22:00, TRIED AND TAKEN OUT: setting `fat` here - cutting the thing off from anything fatter (a glove from the head it
  // is held against). On the boxer it painted slivers of the head and of the bag's bracket red and lost gloves it had before.
  // `fat` stays in the rule's type and in cut(), unused, for a better-proven version.)
  return best;
}

// ---- FOLLOWING such a thing through the pictures. Its LOOK changes (a glove turns, stretches out in a punch), so it is not
// followed by look: it is followed as what it is - a thick patch of its brightness and about its size - from picture to picture,
// to the patch NEAREST to where it was heading. Everything else that looks like it (the other glove) is followed too, only so
// that it is never taken for it; and where the two come together and it cannot be told which is which, the following STOPS
// there (ONE thing), or simply goes on with all of them (he painted them all: which is which does not matter).
export type GreyFollow = { moves: Map<number, [number, number, number]>; unseen: Set<number> };   // picture -> dx, dy, size (times) of the box
/** The thing(s) of picture `own` (in `box` there), followed through the pictures first..last. moves = how far the box is from
 *  where it was on `own` (and how many times bigger it has to be to hold them all), on every picture they were found on;
 *  unseen = the pictures it was not (or not surely) found on. */
export async function followGrey(load: (picture: number) => Promise<GreyPic>, own: number, box: readonly number[], rule: GreyRule, first: number, last: number): Promise<GreyFollow> {
  const [bx, by, bw, bh] = box, size = Math.max(bw, bh), unit = Math.max(6, rule.unit), moves = new Map<number, [number, number, number]>([[own, [0, 0, 1]]]), unseen = new Set<number>();
  const start = await load(own);
  const look = (pic: GreyPic, x0: number, y0: number, x1: number, y1: number) => (cut(pic, Math.max(0, Math.round(x0)), Math.max(0, Math.round(y0)), Math.min(pic.width, Math.round(x1)), Math.min(pic.height, Math.round(y1)), rule)?.comps ?? []).filter((p) => !p.runsOn && p.n >= 0.25 * unit && p.n <= 2.3 * unit);   // (0.25: a look-alike may be the smaller one of the two - the boxer's other glove - and has to be followed too, so it is never taken for his)
  const all = look(start, bx - size * 5, by - size * 5, bx + bw + size * 5, by + bh + size * 5);
  const inBox = (p: Comp) => p.cx >= bx && p.cx <= bx + bw && p.cy >= by && p.cy <= by + bh;
  const mine = all.filter((p) => inBox(p) && p.n >= 0.4 * unit).sort((a, b) => b.n - a.n).slice(0, rule.many ? Math.max(1, rule.many) : 1);
  if (!mine.length) { for (let i = first; i <= last; i += 1) if (i !== own) unseen.add(i); return { moves, unseen }; }
  const others = all.filter((p) => !mine.includes(p)).sort((a, b) => Math.hypot(a.cx - mine[0].cx, a.cy - mine[0].cy) - Math.hypot(b.cx - mine[0].cx, b.cy - mine[0].cy)).slice(0, 4 - Math.min(3, mine.length));
  // (the box around several things: each one's place, and that much around it)
  const half = 0.75 * Math.sqrt(unit) + 12, mid0: [number, number] = [bx + bw / 2, by + bh / 2];
  type Track = { at: [number, number]; speed: [number, number]; n: number; lost: number; mine: boolean };
  for (const dir of [1, -1]) {
    const tracks: Track[] = [...mine.map((p) => ({ p, m: true })), ...others.map((p) => ({ p, m: false }))].map(({ p, m }) => ({ at: [p.cx, p.cy], speed: [0, 0], n: p.n, lost: 0, mine: m }));
    let stopped = false;
    for (let i = own + dir; dir > 0 ? i <= last : i >= first; i += dir) {
      if (stopped) { unseen.add(i); continue; }
      const pic = await load(i);
      const plan = tracks.map((t) => ({ want: [t.at[0] + t.speed[0], t.at[1] + t.speed[1]] as [number, number], reach: size * (0.6 + 0.3 * Math.min(3, t.lost)) + 1.5 * Math.hypot(t.speed[0], t.speed[1]) + 16 }));
      let wx0 = Infinity, wy0 = Infinity, wx1 = -Infinity, wy1 = -Infinity;
      for (const q of plan) { wx0 = Math.min(wx0, q.want[0] - q.reach - size); wy0 = Math.min(wy0, q.want[1] - q.reach - size); wx1 = Math.max(wx1, q.want[0] + q.reach + size); wy1 = Math.max(wy1, q.want[1] + q.reach + size); }
      const found = look(pic, wx0, wy0, wx1, wy1);
      // pairs (one of them, a patch) from the nearest on; a patch two of them could be - and neither clearly nearer - is nobody's
      const pairs: { t: number; c: number; far: number }[] = [];
      for (let t = 0; t < tracks.length; t += 1) for (let c = 0; c < found.length; c += 1) { const p = found[c]; if (p.n < 0.4 * tracks[t].n || p.n > 2.3 * tracks[t].n) continue; const far = Math.hypot(p.cx - plan[t].want[0], p.cy - plan[t].want[1]); if (far <= plan[t].reach) pairs.push({ t, c, far }); }
      pairs.sort((a, b) => a.far - b.far);
      const got = new Array<number>(tracks.length).fill(-1), taken = new Set<number>(), spoiled = new Set<number>(), fought = new Set<number>();
      for (const pr of pairs) {
        if (got[pr.t] >= 0 || taken.has(pr.c) || spoiled.has(pr.c)) continue;
        // (between two of HIS it does not matter which is which; between his and another it does)
        const rival = pairs.find((o) => o.c === pr.c && o.t !== pr.t && got[o.t] < 0 && tracks[o.t].mine !== tracks[pr.t].mine);
        if (rival && pr.far > 0.6 * rival.far) { spoiled.add(pr.c); fought.add(pr.t); fought.add(rival.t); continue; }
        got[pr.t] = pr.c; taken.add(pr.c);
      }
      // (Nov 28 night, ONE glove painted: after it had been out of sight under the head, the OTHER glove came back to where it had
      // been and was taken for it - 3 frames with the wrong glove coloured.) ONE thing that was out of sight is only taken up again
      // when every look-alike is accounted for on this picture - each still followed without a break, on a patch of its own.
      // Otherwise the patch may just as well be one of them: it stays "not seen" (he shows where it is, and it goes on from there).
      if (!rule.many) for (let t = 0; t < tracks.length; t += 1) {
        if (!tracks[t].mine || got[t] < 0 || tracks[t].lost === 0) continue;
        if (tracks.some((o, k) => !o.mine && (got[k] < 0 || o.lost > 0))) { taken.delete(got[t]); got[t] = -1; }
      }
      let seen = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let t = 0; t < tracks.length; t += 1) {
        const tr = tracks[t];
        if (got[t] < 0) {
          // (ONE thing, lost while another that looks like it is right there: from here on it cannot be known which is which)
          // (a patch it and a look-alike were both after, or a look-alike right beside it when it went missing)
          if (tr.mine && !rule.many && (fought.has(t) || (tr.lost === 0 && tracks.some((o) => !o.mine && Math.hypot(o.at[0] - tr.at[0], o.at[1] - tr.at[1]) <= 1.6 * size)))) stopped = true;
          // (... or it and a look-alike are BOTH out of sight at once - a blurred frame: whichever comes back first could be either)
          if (tr.mine && !rule.many && tracks.some((o, k) => !o.mine && got[k] < 0)) stopped = true;
          tr.lost += 1; tr.speed = [tr.speed[0] * 0.5, tr.speed[1] * 0.5];
        } else {
          const p = found[got[t]];
          tr.speed = tr.lost ? [0, 0] : [(p.cx - tr.at[0]) * 0.8, (p.cy - tr.at[1]) * 0.8]; tr.at = [p.cx, p.cy]; tr.n = Math.round(0.7 * tr.n + 0.3 * p.n); tr.lost = 0;
          if (tr.mine) seen += 1;
        }
        if (tr.mine) { x0 = Math.min(x0, tr.at[0]); y0 = Math.min(y0, tr.at[1]); x1 = Math.max(x1, tr.at[0]); y1 = Math.max(y1, tr.at[1]); }
      }
      if (stopped || !seen) { unseen.add(i); continue; }
      if (!rule.many) { moves.set(i, [Math.round(tracks[0].at[0] - mine[0].cx), Math.round(tracks[0].at[1] - mine[0].cy), 1]); continue; }
      // (several: the box that holds them all on this picture - its middle, and how much bigger than on his picture it has to be)
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, need = Math.max((x1 - x0 + 2 * half) / bw, (y1 - y0 + 2 * half) / bh);
      moves.set(i, [Math.round(mx - mid0[0]), Math.round(my - mid0[1]), Math.round(Math.max(0.4, Math.min(6, need)) * 100) / 100]);
    }
  }
  return { moves, unseen };
}
/** A box moved (and sized around its middle) as a move says. */
export const greyBoxAt = (box: readonly number[], move: { dx: number; dy: number; scale?: number }): [number, number, number, number] => {
  const k = move.scale && move.scale > 0 ? move.scale : 1, w = Math.max(1, Math.round(box[2] * k)), h = Math.max(1, Math.round(box[3] * k));
  return [Math.round(box[0] + box[2] / 2 + move.dx - w / 2), Math.round(box[1] + box[3] / 2 + move.dy - h / 2), w, h];
};

// ---- LYING AGAINST SOMETHING (Nov 28 night: on 12 of the boxer's 116 frames one glove stayed black). On a picture where the
// thing lies AGAINST something big of its own brightness with no see-through line between (a glove tucked under the head) it
// cannot be cut out of that picture alone. But the big thing is known: on the picture where all was seen apart it has its whole
// shape (greyOthers). It is laid on this picture where its free edge fits (layGrey), taken out of what is looked at
// (greyThing's `block`), and the thing is what sticks out of it - in the shape it has HERE, cut along the big thing's edge.
export type GreyPart = { x0: number; y0: number; w: number; h: number; mask: Uint8Array; n: number };

const ofRule = (pic: GreyPic, rule: GreyRule) => {
  const W = pic.width, H = pic.height, d = pic.data, lo3 = rule.lo * 3, hi3 = rule.hi * 3;
  return (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= W || y >= H) return false;
    const i = (y * W + x) * 4; if (d[i + 3] <= 128) return false;
    const R = d[i], G = d[i + 1], B = d[i + 2]; if (Math.max(R, G, B) - Math.min(R, G, B) > SOFT) return false;
    const L3 = R + G + B; return L3 >= lo3 && L3 <= hi3;
  };
};
/** 1 where `src` has a 1 within k pixels (all = false), or where it is 1 all around within k pixels (all = true). */
function spread(src: Uint8Array, w: number, h: number, k: number, all: boolean): Uint8Array {
  const S = new Int32Array((w + 1) * (h + 1)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { row += src[y * w + x] ? 1 : 0; S[(y + 1) * (w + 1) + x + 1] = S[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const ax = Math.max(0, x - k), ay = Math.max(0, y - k), bx = Math.min(w, x + k + 1), by = Math.min(h, y + k + 1);
    const n = S[by * (w + 1) + bx] - S[ay * (w + 1) + bx] - S[by * (w + 1) + ax] + S[ay * (w + 1) + ax];
    out[y * w + x] = all ? (n === (2 * k + 1) * (2 * k + 1) ? 1 : 0) : n > 0 ? 1 : 0;
  }
  return out;
}
/** How well a big thing must fit - all of it on its brightness, times how much of the empty page around it (and of the
 *  see-through lines in it) is found again - to be laid on a picture. */
export const LAID_FIT = 0.75;
/** The big thing `part`, as it was on the picture `ref`, looked for on the picture `cur` within `reach` pixels of where it was.
 *  -> the part where it fits (its whole shape, moved) and how well (0..1) - or null when it fits nowhere well enough. */
export function layGrey(ref: GreyPic, part: GreyPart, cur: GreyPic, rule: GreyRule, reach: number): { part: GreyPart; fit: number; shift: [number, number] } | null {
  const isRef = ofRule(ref, rule), isCur = ofRule(cur, rule), m = 12, lw = part.w + 2 * m, lh = part.h + 2 * m;
  const A = new Uint8Array(lw * lh); for (let y = 0; y < part.h; y += 1) for (let x = 0; x < part.w; x += 1) if (part.mask[y * part.w + x]) A[(y + m) * lw + x + m] = 1;
  // its outline closed over its own see-through lines; those lines; and a ring of empty page right around it
  const hull = spread(spread(A, lw, lh, 5, false), lw, lh, 5, true); for (let q = 0; q < lw * lh; q += 1) if (A[q]) hull[q] = 1;
  const wideHull = spread(hull, lw, lh, 5, false), nearHull = spread(hull, lw, lh, 1, false);
  const ins: number[] = [], free: number[] = [];
  for (let y = 0; y < lh; y += 1) for (let x = 0; x < lw; x += 1) {
    const q = y * lw + x, X = part.x0 - m + x, Y = part.y0 - m + y;
    if (A[q]) ins.push(x, y);
    else if ((hull[q] || (wideHull[q] && !nearHull[q])) && !isRef(X, Y)) free.push(x, y);
  }
  if (ins.length < 2 * 60 || free.length < 2 * 80) return null;
  // this picture around where it was: 1 = of the thing's brightness (and: within a pixel of such / of not such)
  const R = Math.max(4, Math.round(reach)), cx0 = part.x0 - m - R - 2, cy0 = part.y0 - m - R - 2, cw = lw + 2 * R + 4, ch = lh + 2 * R + 4;
  const C = new Uint8Array(cw * ch), N = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y += 1) for (let x = 0; x < cw; x += 1) { const v = isCur(cx0 + x, cy0 + y); C[y * cw + x] = v ? 1 : 0; N[y * cw + x] = v ? 0 : 1; }
  const C1 = spread(C, cw, ch, 1, false), N1 = spread(N, cw, ch, 1, false), N2 = spread(N, cw, ch, 2, false);
  const thin = (pts: number[], k: number) => { const out: number[] = []; for (let i = 0; i < pts.length; i += 2) if (pts[i] % k === 0 && pts[i + 1] % k === 0) out.push(pts[i], pts[i + 1]); return out.length >= 40 ? out : pts; };
  // -> [how much of it lies on its brightness, how much of its free edge is free here] - null = clearly not here
  const score = (sx: number, sy: number, I: number[], F: number[], not: Uint8Array): [number, number] | null => {
    const base = (sy + R + 2) * cw + sx + R + 2; let hit = 0; const nI = I.length / 2, lost = Math.ceil(0.1 * nI);
    for (let i = 0; i < I.length; i += 2) { if (C1[base + I[i + 1] * cw + I[i]]) hit += 1; else if (i / 2 - hit > lost) return null; }
    if (hit < 0.9 * nI) return null;
    let ok = 0; for (let i = 0; i < F.length; i += 2) if (not[base + F[i + 1] * cw + F[i]]) ok += 1;
    return [hit / nI, ok / (F.length / 2)];
  };
  // roughly first (every 4th place, a part of the pixels, a pixel more of give), then exactly around the best
  const I4 = thin(ins, 3), F4 = thin(free, 2);
  let best: [number, number, number] | null = null;
  for (let sy = -R; sy <= R; sy += 4) for (let sx = -R; sx <= R; sx += 4) { const s = score(sx, sy, I4, F4, N2); if (s && (!best || s[0] * s[1] > best[2])) best = [sx, sy, s[0] * s[1]]; }
  if (!best) return null;
  let fine: [number, number, number, number] | null = null;
  for (let sy = Math.max(-R, best[1] - 4); sy <= Math.min(R, best[1] + 4); sy += 1) for (let sx = Math.max(-R, best[0] - 4); sx <= Math.min(R, best[0] + 4); sx += 1) { const s = score(sx, sy, ins, free, N1); if (s && (!fine || s[0] * s[1] > fine[2] * fine[3])) fine = [sx, sy, s[0], s[1]]; }
  if (!fine || fine[2] < 0.95 || fine[2] * fine[3] < LAID_FIT) return null;
  return { part: { ...part, x0: part.x0 + fine[0], y0: part.y0 + fine[1] }, fit: fine[2] * fine[3], shift: [fine[0], fine[1]] };
}
/** What was found, without its thin slivers (under 2k + 1 pixels): where a thing was cut free along another thing's edge, a
 *  sliver of that edge - between the head and the arm's line - may hang on it. */
export function trimGrey(found: GreyFound, k = 3): GreyFound {
  const { w, h } = found, open = spread(spread(found.mask, w, h, k, true), w, h, k, false), mask = new Uint8Array(w * h);
  let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x; if (!found.mask[q] || !open[q]) continue; mask[q] = 1; count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
  return count ? { ...found, mask, count, box: [found.x0 + mx0, found.y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] } : found;
}
/** What was found on a picture and what was found of it in a second look, as one. */
export function joinGrey(found: GreyFound | null, parts: readonly GreyPart[]): GreyFound | null {
  if (!parts.length) return found;
  let x0 = found ? found.x0 : Infinity, y0 = found ? found.y0 : Infinity, x1 = found ? found.x0 + found.w : -Infinity, y1 = found ? found.y0 + found.h : -Infinity;
  for (const p of parts) { x0 = Math.min(x0, p.x0 - 12); y0 = Math.min(y0, p.y0 - 12); x1 = Math.max(x1, p.x0 + p.w + 12); y1 = Math.max(y1, p.y0 + p.h + 12); }
  const w = x1 - x0, h = y1 - y0, mask = new Uint8Array(w * h);
  if (found) for (let y = 0; y < found.h; y += 1) for (let x = 0; x < found.w; x += 1) if (found.mask[y * found.w + x]) mask[(found.y0 - y0 + y) * w + found.x0 - x0 + x] = 1;
  for (const p of parts) for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) if (p.mask[y * p.w + x]) mask[(p.y0 - y0 + y) * w + p.x0 - x0 + x] = 1;
  let count = 0, mx0 = w, my0 = h, mx1 = -1, my1 = -1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { count += 1; if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y; }
  return { x0, y0, w, h, mask, count, box: [x0 + mx0, y0 + my0, mx1 - mx0 + 1, my1 - my0 + 1] };
}

/** The BIG things of the thing's own brightness around it on a picture where it was seen whole (a head, a punching bag): what it
 *  may lie against on another picture. Each in its real shape (as far as the piece looked at goes). */
export function greyOthers(pic: GreyPic, found: GreyFound, rule: GreyRule): GreyPart[] {
  const W = pic.width, H = pic.height, [bx, by, bw, bh] = found.box, far = Math.round(1.5 * Math.max(bw, bh)) + 40;
  const c = cut(pic, Math.max(0, bx - far), Math.max(0, by - far), Math.min(W, bx + bw + far), Math.min(H, by + bh + far), rule); if (!c) return [];
  const { x0, y0, w, h, M, comps, r } = c, unit = Math.max(6, rule.unit), out: GreyPart[] = [];
  const inFound = (X: number, Y: number) => { const fx = X - found.x0, fy = Y - found.y0; return fx >= 0 && fy >= 0 && fx < found.w && fy < found.h && found.mask[fy * found.w + fx] > 0; };
  for (const p of comps) {
    if (p.n < 0.5 * unit) continue;
    let own = 0; for (const q of p.piece) if (inFound(x0 + (q % w), y0 + Math.floor(q / w))) own += 1; if (own > 0.1 * p.n) continue;   // (the thing itself)
    // back out to its real edge, never into the thing
    const mask = new Uint8Array(w * h); let front = p.piece.slice(); for (const q of front) mask[q] = 1;
    for (let step = 0; step <= r && front.length; step += 1) {
      const next: number[] = [];
      for (const q of front) { const x = q % w, y = (q - x) / w; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const m = ny * w + nx; if (M[m] && !mask[m] && !inFound(x0 + nx, y0 + ny)) { mask[m] = 1; next.push(m); } } }
      front = next;
    }
    // (without the stubs of the lines that lead to it - a neck, an arm: on another picture they point elsewhere)
    { const open = spread(spread(mask, w, h, 5, true), w, h, 5, false); for (let q = 0; q < w * h; q += 1) if (!open[q]) mask[q] = 0; }
    let ax = w, ay = h, cx = -1, cy = -1, n = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (mask[y * w + x]) { n += 1; if (x < ax) ax = x; if (x > cx) cx = x; if (y < ay) ay = y; if (y > cy) cy = y; }
    if (n < 0.5 * unit) continue;
    const pw = cx - ax + 1, ph = cy - ay + 1, m2 = new Uint8Array(pw * ph); for (let y = 0; y < ph; y += 1) for (let x = 0; x < pw; x += 1) m2[y * pw + x] = mask[(ay + y) * w + ax + x];
    out.push({ x0: x0 + ax, y0: y0 + ay, w: pw, h: ph, mask: m2, n });
  }
  return out;
}
