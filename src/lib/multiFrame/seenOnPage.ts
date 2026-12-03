// (Nov 29, Arthur's tank: he painted a building and it came out washed, half of it skipped, the smoke ignored.)
// THE AI'S PICTURES KEEP LIGHT COLOURS AS DARK INK THAT IS PARTLY SEE-THROUGH: a light-grey wall is near-black ink at a third
// strength with the white page shining through, smoke is black at a quarter. Multi-Frame must work on WHAT HE SEES, not on the raw
// ink: here a picture is turned into that (each such pixel = its colour on the white page, solid), the change is made on it, and
// only the pixels the change touched are written back. Everything else keeps its bytes exactly.
// A see-through pixel at the EDGE of a drawing (the soft rim of a line) is something else - there the strength says how much of the
// pixel the line covers - and is left exactly as it is, as before.

export type SeenPicture = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };

const FAINT = 24;   // (ink weaker than this is the page)
const REACH = 3;    // (ink this many pixels to every side = inside a thing, not at its rim)

/** Is the pixel at i (x, y) see-through ink INSIDE a thing - one that is read as its colour on the white page? */
const inside = (src: Uint8ClampedArray | Uint8Array, W: number, H: number, x: number, y: number, i: number): boolean => {
  const a = src[i + 3];
  if (a === 255 || a <= FAINT) return false;
  return !((x >= REACH && src[i - REACH * 4 + 3] <= FAINT) || (x < W - REACH && src[i + REACH * 4 + 3] <= FAINT) || (y >= REACH && src[i - REACH * W * 4 + 3] <= FAINT) || (y < H - REACH && src[i + REACH * W * 4 + 3] <= FAINT));
};

/** (Nov 30, speed) only a part of the picture: [x0, y0, x1, y1] inclusive - the rest stays the raw copy */
type Area = readonly [number, number, number, number];
function seen(pic: SeenPicture, area?: Area): Uint8ClampedArray {
  const { width: W, height: H } = pic, src = pic.data, vis = new Uint8ClampedArray(src);
  const ax0 = area ? Math.max(0, area[0]) : 0, ay0 = area ? Math.max(0, area[1]) : 0, ax1 = area ? Math.min(W - 1, area[2]) : W - 1, ay1 = area ? Math.min(H - 1, area[3]) : H - 1;
  for (let y = ay0; y <= ay1; y += 1) for (let x = ax0, i = (y * W + ax0) * 4; x <= ax1; x += 1, i += 4) {
    if (!inside(src, W, H, x, y, i)) continue;
    const a = src[i + 3], f = a / 255, page = 255 - a;
    vis[i] = Math.round(src[i] * f + page); vis[i + 1] = Math.round(src[i + 1] * f + page); vis[i + 2] = Math.round(src[i + 2] * f + page); vis[i + 3] = 255;
  }
  return vis;
}

/** pic -> the same picture as it is SEEN on the white page (a copy; pic is not changed). back() writes what was changed on the
 *  copy since into pic and says how many pixels that was.
 *  (No second copy is kept to compare with - a whole-animation change runs on hundreds of big pictures, and this Mac has little
 *  memory: what a pixel was is worked out again from pic, which is only written once every pixel has been looked at.) */
export function seenOnPage<T extends SeenPicture>(pic: T, area?: Area): { pic: T; back: () => number } {
  // (area: only there can anything be changed - the rest of the picture is neither turned nor looked at again: much faster on a
  // whole animation of big pictures)
  const src = pic.data, vis = seen(pic, area), W = pic.width, H = pic.height;
  const ax0 = area ? Math.max(0, area[0]) : 0, ay0 = area ? Math.max(0, area[1]) : 0, ax1 = area ? Math.min(W - 1, area[2]) : W - 1, ay1 = area ? Math.min(H - 1, area[3]) : H - 1;
  return {
    pic: { ...pic, width: W, height: H, data: vis },   // (width / height by name: a canvas ImageData keeps them on its prototype)
    back: () => {
      const changed = new Uint8Array(Math.ceil((W * H) / 8)); let n = 0;
      for (let y = ay0; y <= ay1; y += 1) for (let x = ax0, i = (y * W + ax0) * 4, q = y * W + ax0; x <= ax1; x += 1, i += 4, q += 1) {
        let same: boolean;
        if (inside(src, W, H, x, y, i)) { const a = src[i + 3], f = a / 255, page = 255 - a; same = vis[i + 3] === 255 && vis[i] === Math.round(src[i] * f + page) && vis[i + 1] === Math.round(src[i + 1] * f + page) && vis[i + 2] === Math.round(src[i + 2] * f + page); }
        else same = vis[i] === src[i] && vis[i + 1] === src[i + 1] && vis[i + 2] === src[i + 2] && vis[i + 3] === src[i + 3];
        if (!same) { changed[q >> 3] |= 1 << (q & 7); n += 1; }
      }
      if (n) for (let q = 0, i = 0; q < W * H; q += 1, i += 4) if (changed[q >> 3] & (1 << (q & 7))) { src[i] = vis[i]; src[i + 1] = vis[i + 1]; src[i + 2] = vis[i + 2]; src[i + 3] = vis[i + 3]; }
      return n;
    },
  };
}

/** The picture as it is seen on the white page, for looking only. */
export const seenCopy = <T extends SeenPicture>(pic: T): T => ({ ...pic, width: pic.width, height: pic.height, data: seen(pic) });

/** (Nov 29, the still Background) A white backing for a picture: solid white under every pixel whose see-through ink is a light
 *  colour INSIDE a thing, nothing anywhere else. The picture drawn over it looks exactly as it does on the white page - a light
 *  wall is a wall again, not a tinted window onto the beach behind it - and the picture itself is not changed. */
export function seenBacking(pic: SeenPicture): Uint8ClampedArray {
  const { width: W, height: H } = pic, src = pic.data, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, i = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, i += 4) if (inside(src, W, H, x, y, i)) { out[i] = 255; out[i + 1] = 255; out[i + 2] = 255; out[i + 3] = 255; }
  return out;
}

/** (Nov 29, Arthur: "it's kind of blurry, glitchy") which pixels are open page: where the ink in the 5 x 5 around a pixel is faint
 *  on average. Faint smoke is made by the AI video with speckle and block noise; judged pixel by pixel its edge broke into blocks. */
function emptyPage(pic: SeenPicture): Uint8Array {
  const { width: W, height: H } = pic, d = pic.data, N = W * H, R = 2;
  const sum = new Uint32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y += 1) { let row = 0; for (let x = 0; x < W; x += 1) { row += d[(y * W + x) * 4 + 3]; sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row; } }
  const empty = new Uint8Array(N);
  for (let y = 0; y < H; y += 1) {
    const ya = Math.max(0, y - R), yb = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x += 1) {
      const xa = Math.max(0, x - R), xb = Math.min(W, x + R + 1), n = (yb - ya) * (xb - xa);
      const total = sum[yb * (W + 1) + xb] - sum[ya * (W + 1) + xb] - sum[yb * (W + 1) + xa] + sum[ya * (W + 1) + xa];
      if (total <= FAINT * n && d[(y * W + x) * 4 + 3] <= 4 * FAINT) empty[y * W + x] = 1;
    }
  }
  return empty;
}

/** (Nov 29, Arthur: "it's only supposed to replace the white background... imagine I click the white canvas with the fill tool:
 *  like that, but with the background") THE PAGE AROUND THE DRAWING, AND NOTHING ELSE, LETS THE BACKGROUND THROUGH.
 *  The AI's pictures are drawings on white paper whose white was made see-through - so ALL their light parts are see-through, also
 *  inside things. Here, IN PLACE, the picture becomes what it looks like on the white page, except the open page around the
 *  drawing: that is found like the Fill tool finds it - from the page's edges, through the empty page, never through a line (a
 *  gap of a pixel or two in an outline does not let it in). So a white shirt, a white wall or the inside of a ring stay white.
 *  The drawing's own edge keeps its softness: there each pixel gets the colour of the drawing right inside it, as much as it
 *  showed (no light halo round dark lines, no dark ring round light smoke).
 *  Seen on the white page nothing changes. -> how many pixels changed. */
export function pageCutout(pic: SeenPicture): number {
  const { width: W, height: H } = pic, d = pic.data, N = W * H;
  const empty = emptyPage(pic);
  // the page as the Fill tool would reach it: from the edges, through empty pixels that are not right beside a line
  const wide = (q: number) => {
    const x = q % W, y = (q - x) / W;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; if (!empty[ny * W + nx]) return false; }
    return true;
  };
  const core = new Uint8Array(N), stack = new Int32Array(N); let top = 0;
  const seed = (q: number) => { if (!core[q] && empty[q] && wide(q)) { core[q] = 1; stack[top++] = q; } };
  for (let x = 0; x < W; x += 1) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y += 1) { seed(y * W); seed(y * W + W - 1); }
  while (top) {
    const q = stack[--top], x = q % W, y = (q - x) / W;
    if (x > 0) seed(q - 1); if (x < W - 1) seed(q + 1); if (y > 0) seed(q - W); if (y < H - 1) seed(q + W);
  }
  // outside = that page, and the empty pixels right next to it
  const outside = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) {
    if (!empty[q]) continue;
    if (core[q]) { outside[q] = 1; continue; }
    const x = q % W, y = (q - x) / W;
    for (let dy = -1; dy <= 1 && !outside[q]; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && core[ny * W + nx]) { outside[q] = 1; break; } }
  }
  // the drawing's edge: drawn pixels right next to the page
  const rim = new Uint8Array(N);
  for (let q = 0; q < N; q += 1) {
    if (outside[q]) continue;
    const x = q % W, y = (q - x) / W;
    for (let dy = -1; dy <= 1 && !rim[q]; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && outside[ny * W + nx]) { rim[q] = 1; break; } }
  }
  const seenAt = (i: number, c: number) => { const a = d[i + 3]; return a === 255 ? d[i + c] : (d[i + c] * a) / 255 + 255 - a; };
  // the edge first (it reads the drawing inside it as it was), then the inside
  const edge: number[] = [];
  for (let q = 0; q < N; q += 1) {
    if (!rim[q]) continue;
    const i = q * 4, x = q % W, y = (q - x) / W, S = [seenAt(i, 0), seenAt(i, 1), seenAt(i, 2)];
    let fr = 0, fg = 0, fb = 0, fn = 0;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const n = ny * W + nx; if (outside[n] || rim[n]) continue;
      const j = n * 4; fr += seenAt(j, 0); fg += seenAt(j, 1); fb += seenAt(j, 2); fn += 1;
    }
    let F = S, a = 1;
    if (fn) {
      F = [fr / fn, fg / fn, fb / fn];
      let sum = 0, k = 0; for (let c = 0; c < 3; c += 1) if (255 - F[c] > 24) { sum += (255 - S[c]) / (255 - F[c]); k += 1; }
      a = k ? Math.max(0, Math.min(1, sum / k)) : 1;
    } else a = d[i + 3] / 255;
    edge.push(q, F[0], F[1], F[2], a);
  }
  let changed = 0;
  for (let q = 0, i = 0; q < N; q += 1, i += 4) {
    if (outside[q] || rim[q] || d[i + 3] === 255) continue;
    const a = d[i + 3], f = a / 255, page = 255 - a;
    d[i] = Math.round(d[i] * f + page); d[i + 1] = Math.round(d[i + 1] * f + page); d[i + 2] = Math.round(d[i + 2] * f + page); d[i + 3] = 255; changed += 1;
  }
  for (let k = 0; k < edge.length; k += 5) {
    const i = edge[k] * 4, r = Math.round(edge[k + 1]), g = Math.round(edge[k + 2]), b = Math.round(edge[k + 3]), al = Math.round(edge[k + 4] * 255);
    if (d[i] === r && d[i + 1] === g && d[i + 2] === b && d[i + 3] === al) continue;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = al; changed += 1;
  }
  return changed;
}

// ---- The same, without changing the picture (for the editor: its frame pictures are kept packed and must never be changed in
// place). pageOutside = where the open page is (one bit a pixel - an eighth of a byte, kept per picture); cutoutCopy = a copy
// that looks as it should over a background; cutoutBacking = white under what must be solid, for the frame the canvas draws itself.
/** The open page around the drawing, found like the Fill tool (see pageCutout): 1 bit per pixel. */
export function pageOutside(pic: SeenPicture): Uint8Array {
  const { width: W, height: H } = pic, N = W * H;
  const empty = emptyPage(pic);
  const wide = (q: number) => {
    const x = q % W, y = (q - x) / W;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; if (!empty[ny * W + nx]) return false; }
    return true;
  };
  const core = new Uint8Array(N), stack = new Int32Array(N); let top = 0;
  const seed = (q: number) => { if (!core[q] && empty[q] && wide(q)) { core[q] = 1; stack[top++] = q; } };
  for (let x = 0; x < W; x += 1) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y += 1) { seed(y * W); seed(y * W + W - 1); }
  while (top) { const q = stack[--top], x = q % W, y = (q - x) / W; if (x > 0) seed(q - 1); if (x < W - 1) seed(q + 1); if (y > 0) seed(q - W); if (y < H - 1) seed(q + W); }
  const bits = new Uint8Array((N + 7) >> 3);
  for (let q = 0; q < N; q += 1) {
    if (!empty[q]) continue;
    let out = core[q] === 1;
    if (!out) { const x = q % W, y = (q - x) / W; for (let dy = -1; dy <= 1 && !out; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H && core[ny * W + nx]) { out = true; break; } } }
    if (out) bits[q >> 3] |= 1 << (q & 7);
  }
  return bits;
}
const isOut = (bits: Uint8Array, q: number) => (bits[q >> 3] & (1 << (q & 7))) !== 0;
/** RGBA pixels (a copy of the picture's) made to look as on the white page except the open page; the drawing's own soft edge keeps
 *  its see-through-ness: a dark edge (the rim of a line) as it is, a light one (the rim of smoke) in its light colour. */
export function cutoutCopy(src: Uint8ClampedArray | Uint8Array, W: number, H: number, bits: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  for (let y = 0, q = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, q += 1) {
    const i = q * 4, a = out[i + 3];
    if (a === 255 || isOut(bits, q)) continue;
    const rim = (x > 0 && isOut(bits, q - 1)) || (x < W - 1 && isOut(bits, q + 1)) || (y > 0 && isOut(bits, q - W)) || (y < H - 1 && isOut(bits, q + W));
    const f = a / 255, page = 255 - a, r = out[i] * f + page, g = out[i + 1] * f + page, b = out[i + 2] * f + page;
    if (rim) { if (r + g + b < 384) continue; out[i] = r; out[i + 1] = g; out[i + 2] = b; continue; }
    out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = 255;
  }
  return out;
}
/** White under every pixel that must look solid (inside the drawing, not at its edge): the picture drawn over it looks as above. */
export function cutoutBacking(src: Uint8ClampedArray | Uint8Array, W: number, H: number, bits: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0, q = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, q += 1) {
    const i = q * 4; if (src[i + 3] === 255 || isOut(bits, q)) continue;
    if ((x > 0 && isOut(bits, q - 1)) || (x < W - 1 && isOut(bits, q + 1)) || (y > 0 && isOut(bits, q - W)) || (y < H - 1 && isOut(bits, q + W))) continue;
    out[i] = 255; out[i + 1] = 255; out[i + 2] = 255; out[i + 3] = 255;
  }
  return out;
}
