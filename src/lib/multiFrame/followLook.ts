// (Arthur, Nov 28 15:55: "the stuff my AI animator makes has complicated colors... too much movement... the multi-frame button has
// to be way better") MULTI-FRAME FOLLOWS BY ITSELF. A change made on one picture of an animation has to ride along with the thing it
// was made on - a dog runs across the whole page, jumps and lands - without the person placing anything frame by frame.
//
// How: the place of the change (a box on one picture) is looked for on the next picture, near where it was (and where it was
// heading), by how the pictures LOOK there: the piece of picture around the box is laid over the next picture at every nearby spot
// and the spot where the two differ least wins. First on small pictures (fast, far), then on the real ones (exact). Picture by
// picture, forwards and backwards from the picture he changed. Pure pixel work: no canvas, no files, no AI.
//
// This is for H3's COLOURED, shaded drawings, where a piece of the picture is unlike its neighbours. It reports how sure it is on
// every picture, so the caller can stop following (and say so) instead of guessing.

export type LookPic = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };   // RGBA, not premultiplied
export type LookBox = { x: number; y: number; w: number; h: number };
export type FollowStep = { dx: number; dy: number; score: number };

type Small = { w: number; h: number; k: number; px: Uint8Array };   // RGB over white, k real pixels per small pixel
/** (Nov 29, Arthur's basketball: "for a split second the basket was the basketball") WHAT COUNTS when two pieces are compared. The
 *  piece is the box plus some of what is around it; around the box only counts a little, the box a lot, and a pixel of the THING'S
 *  OWN COLOUR (isThing, from what he changed) most of all. Without this a ball going through a hoop was "found" on the hoop: the hoop
 *  filled most of the piece and it does not move. x0..x1, y0..y1 = the box inside the piece (piece pixels; small pixels for Small). */
export type Weigh = { x0: number; x1: number; y0: number; y1: number; isThing?: (r: number, g: number, b: number) => boolean };
const weightOf = (wg: Weigh | undefined, x: number, y: number, ink: boolean, r: number, g: number, b: number) => {
  if (!wg) return ink ? 3 : 1;
  if (x < wg.x0 || x >= wg.x1 || y < wg.y0 || y >= wg.y1) return ink ? 1 : 0.5;
  return ink && wg.isThing?.(r, g, b) ? 9 : ink ? 3 : 1;
};
const MOST_WEIGHT = 9;

/** A picture made k times smaller (each small pixel = the average of k x k real ones), laid over white. */
export function shrink(pic: LookPic, k: number): Small {
  const w = Math.floor(pic.width / k), h = Math.floor(pic.height / k), px = new Uint8Array(w * h * 3), n = k * k;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < k; j += 1) {
      let i = ((y * k + j) * pic.width + x * k) * 4;
      for (let t = 0; t < k; t += 1, i += 4) { const a = pic.data[i + 3]; r += 255 + ((pic.data[i] - 255) * a) / 255; g += 255 + ((pic.data[i + 1] - 255) * a) / 255; b += 255 + ((pic.data[i + 2] - 255) * a) / 255; }
    }
    const o = (y * w + x) * 3; px[o] = r / n; px[o + 1] = g / n; px[o + 2] = b / n;
  }
  return { w, h, k, px };
}

/** How unlike two pieces are: the piece of `a` at (ax, ay) and the piece of `b` at (bx, by), both tw x th. Painted pixels count
 *  three times as much as empty page (the shape matters most). Infinity when nothing painted is in the piece. `step` = look at
 *  every step-th pixel. */
function unlike(a: Small, ax: number, ay: number, b: Small, bx: number, by: number, tw: number, th: number, step: number, stopAt: number, wg?: Weigh): number {
  let sum = 0, weight = 0;
  for (let y = 0; y < th; y += step) {
    const ya = ay + y, yb = by + y;
    if (ya < 0 || ya >= a.h) continue;
    for (let x = 0; x < tw; x += step) {
      const xa = ax + x, xb = bx + x;
      if (xa < 0 || xa >= a.w) continue;
      const i = (ya * a.w + xa) * 3, ink = a.px[i] < 244 || a.px[i + 1] < 244 || a.px[i + 2] < 244, wgt = weightOf(wg, x, y, ink, a.px[i], a.px[i + 1], a.px[i + 2]);
      let d: number;
      if (xb < 0 || yb < 0 || xb >= b.w || yb >= b.h) d = ink ? 255 * 3 : 0;   // (off the picture: empty page)
      else { const j = (yb * b.w + xb) * 3; d = Math.abs(a.px[i] - b.px[j]) + Math.abs(a.px[i + 1] - b.px[j + 1]) + Math.abs(a.px[i + 2] - b.px[j + 2]); }
      sum += d * wgt; weight += wgt * 3;
    }
    if (sum > stopAt) return Infinity;   // (already worse than the best spot so far)
  }
  return weight ? sum / weight : Infinity;
}
/** The same, on the pictures as they are (RGBA, laid over white as it goes): no smaller copy is made. */
function unlikeReal(a: LookPic, ax: number, ay: number, b: LookPic, bx: number, by: number, tw: number, th: number, step: number, wg?: Weigh): number {
  let sum = 0, weight = 0;
  for (let y = 0; y < th; y += step) {
    const ya = ay + y, yb = by + y;
    if (ya < 0 || ya >= a.height) continue;
    for (let x = 0; x < tw; x += step) {
      const xa = ax + x, xb = bx + x;
      if (xa < 0 || xa >= a.width) continue;
      const i = (ya * a.width + xa) * 4, aa = a.data[i + 3], ink = aa > 24;
      const ar = 255 + ((a.data[i] - 255) * aa) / 255, ag = 255 + ((a.data[i + 1] - 255) * aa) / 255, ab = 255 + ((a.data[i + 2] - 255) * aa) / 255;
      const wgt = weightOf(wg, x, y, ink, ar, ag, ab);
      let d: number;
      if (xb < 0 || yb < 0 || xb >= b.width || yb >= b.height) d = ink ? 255 * 3 : 0;
      else { const j = (yb * b.width + xb) * 4, ba = b.data[j + 3]; d = Math.abs(ar - (255 + ((b.data[j] - 255) * ba) / 255)) + Math.abs(ag - (255 + ((b.data[j + 1] - 255) * ba) / 255)) + Math.abs(ab - (255 + ((b.data[j + 2] - 255) * ba) / 255)); }
      sum += d * wgt; weight += wgt * 3;
    }
  }
  return weight ? sum / weight : Infinity;
}

type Prepared = { pic: LookPic; small: Small };
/** How big the piece is that is laid over (the box and some of what is around it), and how much smaller the far look is made: a
 *  BIG thing (a whole car) is looked for on a much smaller picture, so following costs the same whatever the size of the thing. */
function plan(box: LookBox): { pad: number; k: number } {
  const size = Math.max(box.w, box.h), pad = Math.min(120, Math.max(24, Math.round(size * 0.3)));
  return { pad, k: Math.max(4, Math.ceil((size + 2 * pad) / 44)) };
}

/** the weights of a piece made around `box` (pad on every side), on the real pictures and on the small ones */
function weighs(box: LookBox, pad: number, k: number, isThing?: Weigh["isThing"]): { real: Weigh; small: Weigh } {
  return {
    real: { x0: pad, x1: pad + Math.round(box.w), y0: pad, y1: pad + Math.round(box.h), isThing },
    small: { x0: Math.floor(pad / k), x1: Math.ceil((pad + box.w) / k), y0: Math.floor(pad / k), y1: Math.ceil((pad + box.h) / k), isThing },
  };
}
/** (Nov 29) the ANCHOR: how the thing looked where he made the change (or put his box). Every spot is also held against that, so a
 *  slow slide onto something else that looks a bit alike (frame by frame, each step a small one) can not happen. */
export type Anchor = { pic: Prepared; box: LookBox };

/** Where the box of picture `from` is on picture `to`. guess = where to start looking (how far it moved the step before).
 *  -> how far it moved (real pixels) and how unlike the two pieces still are there (0 = the same; above ~40 = not found). */
export function followOnce(from: Prepared, to: Prepared, box: LookBox, guess: readonly [number, number] = [0, 0], reach = 48, isThing?: Weigh["isThing"], anchor?: Anchor): FollowStep {
  const { pad } = plan(box), k = from.small.k;
  const bx = Math.round(box.x - pad), by = Math.round(box.y - pad), bw = Math.round(box.w + 2 * pad), bh = Math.round(box.h + 2 * pad);
  const wg = weighs(box, pad, k, isThing);
  // (about 2500 points of the piece are compared, however big it is)
  const stride = Math.max(1, Math.ceil(Math.sqrt((bw * bh) / 2500)));
  // (the anchor's piece: where he made it, the same size)
  const ax = anchor ? Math.round(anchor.box.x - pad) : 0, ay = anchor ? Math.round(anchor.box.y - pad) : 0;
  const real = (dx: number, dy: number) => {
    const near = unlikeReal(from.pic, bx, by, to.pic, bx + dx, by + dy, bw, bh, stride, wg.real);
    return anchor ? 0.6 * near + 0.4 * unlikeReal(anchor.pic.pic, ax, ay, to.pic, bx + dx, by + dy, bw, bh, stride, wg.real) : near;
  };
  // 0) it did not move at all (a parked car, a standing figure): seen at once
  const still = real(0, 0);
  if (still <= 1.2) return { dx: 0, dy: 0, score: still };
  // 1) far and fast, on the small pictures
  const sx = Math.floor(bx / k), sy = Math.floor(by / k), sw = Math.max(4, Math.ceil(bw / k)), sh = Math.max(4, Math.ceil(bh / k));
  const gx = Math.round(guess[0] / k), gy = Math.round(guess[1] / k), r = Math.max(2, Math.ceil(reach / k));
  const asx = anchor ? Math.floor(ax / k) : 0, asy = anchor ? Math.floor(ay / k) : 0;
  let best = Infinity, bdx = gx, bdy = gy;
  const total = (sw * sh * 3 * MOST_WEIGHT);   // (the biggest weight a piece can have: used to stop early)
  for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
    let s = unlike(from.small, sx, sy, to.small, sx + gx + dx, sy + gy + dy, sw, sh, 1, best === Infinity ? Infinity : (anchor ? 1.7 : 1) * best * total, wg.small);
    if (anchor && s !== Infinity) s = 0.6 * s + 0.4 * unlike(anchor.pic.small, asx, asy, to.small, sx + gx + dx, sy + gy + dy, sw, sh, 1, Infinity, wg.small);
    // (of two equally good spots, the one nearer to where it was heading)
    if (s < best - 1e-9 || (Math.abs(s - best) <= 1e-9 && Math.abs(dx) + Math.abs(dy) < Math.abs(bdx - gx) + Math.abs(bdy - gy))) { best = s; bdx = gx + dx; bdy = gy + dy; }
  }
  if (best === Infinity) return { dx: guess[0], dy: guess[1], score: Infinity };
  // 2) exact, on the real pictures: from that spot, in steps that halve (the 9 spots around, the best one, again with half the step)
  let fx = bdx * k, fy = bdy * k, fine = real(fx, fy);
  for (let step = Math.max(1, Math.ceil(k / 2)); step >= 1; step = step > 1 ? Math.ceil(step / 2) : 0) {
    let moved = true;
    for (let round = 0; round < 3 && moved; round += 1) {
      moved = false; let nx = fx, ny = fy;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const s = real(fx + dx * step, fy + dy * step);
        if (s < fine - 1e-9) { fine = s; nx = fx + dx * step; ny = fy + dy * step; moved = true; }
      }
      fx = nx; fy = ny;
    }
  }
  // (staying where it was fits as well as the best spot found: then it stayed)
  if (still <= fine + 0.15) return { dx: 0, dy: 0, score: still };
  return { dx: fx, dy: fy, score: fine };
}

/** (Nov 28 19:40, his backflip: the feet are lost in the air and are back on the ground 20 pictures later) THE THING IS LOOKED FOR
 *  AGAIN on a picture where it was lost: the piece of the picture he changed is laid over EVERY spot of this picture (small
 *  pictures, every second spot, then closer and closer). Only a spot that looks nearly the same counts (stricter than following
 *  from picture to picture: a wrong place is worse than "not seen"). -> how far it is from where he made it, or null. */
export function findAgain(from: Prepared, to: Prepared, box: LookBox, lost = 42, isThing?: Weigh["isThing"]): FollowStep | null {
  const { pad } = plan(box), k = from.small.k, a = from.small, b = to.small, wg = weighs(box, pad, k, isThing);
  const bx = Math.round(box.x - pad), by = Math.round(box.y - pad), bw = Math.round(box.w + 2 * pad), bh = Math.round(box.h + 2 * pad);
  const sx = Math.floor(bx / k), sy = Math.floor(by / k), sw = Math.max(4, Math.ceil(bw / k)), sh = Math.max(4, Math.ceil(bh / k));
  // 1) everywhere, coarsely
  let best = Infinity, px = sx, py = sy;
  const most = Math.ceil(sw / 2) * Math.ceil(sh / 2) * 3 * MOST_WEIGHT;
  for (let y = -Math.floor(sh / 2); y <= b.h - Math.ceil(sh / 2); y += 2) for (let x = -Math.floor(sw / 2); x <= b.w - Math.ceil(sw / 2); x += 2) {
    const s = unlike(a, sx, sy, b, x, y, sw, sh, 2, Math.min(best, lost) * most, wg.small);   // (a spot worse than "lost" is dropped as soon as that shows)
    if (s < best) { best = s; px = x; py = y; }
  }
  if (!(best <= lost)) return null;
  // 2) around that spot, every small pixel
  let near = Infinity, qx = px, qy = py;
  for (let y = py - 2; y <= py + 2; y += 1) for (let x = px - 2; x <= px + 2; x += 1) { const s = unlike(a, sx, sy, b, x, y, sw, sh, 1, Infinity, wg.small); if (s < near) { near = s; qx = x; qy = y; } }
  if (!(near <= lost * 0.8)) return null;
  // 3) exact, on the real pictures (steps that halve)
  const stride = Math.max(1, Math.ceil(Math.sqrt((bw * bh) / 2500)));
  let fx = (qx - sx) * k, fy = (qy - sy) * k, fine = unlikeReal(from.pic, bx, by, to.pic, bx + fx, by + fy, bw, bh, stride, wg.real);
  for (let step = Math.max(1, Math.ceil(k / 2)); step >= 1; step = step > 1 ? Math.ceil(step / 2) : 0) {
    let moved = true;
    for (let round = 0; round < 3 && moved; round += 1) {
      moved = false; let nx = fx, ny = fy;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const s = unlikeReal(from.pic, bx, by, to.pic, bx + fx + dx * step, by + fy + dy * step, bw, bh, stride, wg.real);
        if (s < fine - 1e-9) { fine = s; nx = fx + dx * step; ny = fy + dy * step; moved = true; }
      }
      fx = nx; fy = ny;
    }
  }
  return fine <= lost * AGAIN ? { dx: fx, dy: fy, score: fine } : null;
}
const AGAIN = 0.6;   // (how much stricter "found again" is than "still following")

/** unseen = every picture the thing could not be seen on (lostAt = only the first of each stretch) */
export type FollowResult = { moves: Map<number, [number, number]>; lostAt: number[]; scores: Map<number, number>; unseen: Set<number> };

/** The box of picture `own`, followed through the pictures first..last (inclusive). `load` gives a picture's pixels.
 *  moves = how far the box is from where it was made, on every picture it could be followed to; lostAt = the pictures where it
 *  could not be seen any more (from there on, in that direction, it keeps its last place). */
export async function followBox(load: (picture: number) => Promise<LookPic>, own: number, box: LookBox, first: number, last: number, opts: { lost?: number; reach?: number; again?: boolean; trace?: (picture: number, what: string, score: number) => void; isThing?: Weigh["isThing"] } = {}): Promise<FollowResult> {
  const lost = opts.lost ?? 42, reach = opts.reach ?? 48, K = plan(box).k;
  // (the pictures are read a few AHEAD of where the following is: reading them is most of the time it takes)
  const ahead = new Map<number, Promise<LookPic>>();
  const want = (i: number) => { if (i !== own && (i < first || i > last)) return; if (!ahead.has(i)) { const p = load(i); p.catch(() => undefined); ahead.set(i, p); } };
  const prep = async (i: number, dir = 0): Promise<Prepared> => {
    want(i); if (dir) for (let k = 1; k <= 3; k += 1) want(i + k * dir);
    const p = await ahead.get(i)!; ahead.delete(i);
    return { pic: p, small: shrink(p, K) };
  };
  const moves = new Map<number, [number, number]>([[own, [0, 0]]]), scores = new Map<number, number>([[own, 0]]), lostAt: number[] = [], unseen = new Set<number>();
  const start = await prep(own);
  for (const dir of [1, -1]) {
    let prev = start, at: [number, number] = [0, 0], speed: [number, number] = [0, 0], gone = false;
    for (let i = own + dir; dir > 0 ? i <= last : i >= first; i += dir) {
      if (gone) {
        // (lost: is it back on this picture, looking as it did where he changed it? Then the following goes on from here)
        // (every second picture is enough: a thing that is back stays for more than one picture, and looking is most of the time)
        if (opts.again !== false && (i - lostAt[lostAt.length - 1]) % 2 === 0) {
          const next = await prep(i, dir), back = findAgain(start, next, box, lost, opts.isThing);
          opts.trace?.(i, back ? "again" : "unseen", back ? back.score : Infinity);
          if (back) {
            // (the picture skipped just before: was it there already?)
            const skipped = i - dir;
            if (unseen.has(skipped) && skipped !== lostAt[lostAt.length - 1]) { const was = findAgain(start, await prep(skipped), box, lost, opts.isThing); if (was) { unseen.delete(skipped); moves.set(skipped, [was.dx, was.dy]); scores.set(skipped, was.score); } }
            gone = false; at = [back.dx, back.dy]; speed = [0, 0]; moves.set(i, [at[0], at[1]]); scores.set(i, back.score); prev = next; continue;
          }
        }
        moves.set(i, [at[0], at[1]]); unseen.add(i); continue;
      }
      const next = await prep(i, dir);
      const here: LookBox = { x: box.x + at[0], y: box.y + at[1], w: box.w, h: box.h };
      // (Nov 29) a COLOURED thing is also held against how it looked where he made it (the anchor): no slow slide onto a look-alike
      const anchor: Anchor | undefined = opts.isThing ? { pic: start, box } : undefined;
      let step = followOnce(prev, next, here, speed, reach, opts.isThing, anchor);
      // (not found where it was heading: looked for once more all around, in case it stopped or turned back)
      if (step.score > lost) { const again = followOnce(prev, next, here, [0, 0], reach * 2, opts.isThing, anchor); if (again.score < step.score) step = again; }
      if (step.score > lost) { gone = true; lostAt.push(i); unseen.add(i); moves.set(i, [at[0], at[1]]); scores.set(i, step.score); continue; }
      at = [at[0] + step.dx, at[1] + step.dy]; speed = [step.dx, step.dy];
      moves.set(i, [at[0], at[1]]); scores.set(i, step.score);
      prev = next;
    }
  }
  return { moves, lostAt: lostAt.sort((a, b) => a - b), scores, unseen };
}
