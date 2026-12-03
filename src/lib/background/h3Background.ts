// (Nov 29 16:05, Arthur: "H3 makes backgrounds, but they're not on a separate layer... It needs to be on its separate layer. Don't
// change how the AI animator makes and edits animations - that stays 100% unchanged.")
//
// H3 paints the place into every frame. The EDITOR shows it on a layer of its own, "Background", at the very back: the still place
// as it looks behind the action (each pixel's middle value over the frames of one camera shot). The AI's pictures are NEVER changed -
// not a byte: they are only DRAWN with the pixels that are that still place left see-through, so the Background layer shows there.
// Everything the AI Animator reads (its pictures, its versions, what he drew on the AI's layer) stays exactly as it was, and the
// AI's look at his own layers skips the Background layer. Pure pixel work, no AI, nothing paid.

export const BACKGROUND_LAYER_NAME = "Background";

export type Pic = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };

// ---- which layer holds the AI's animation (Multi-Frame knows it and tells it here)
let aiLayer: string | null = null;
const listeners = new Set<() => void>();
export const aiLayerForBackground = () => aiLayer;
export function setAiLayerForBackground(id: string | null) { if (aiLayer === id) return; aiLayer = id; for (const listener of listeners) listener(); }
export function subscribeAiLayerForBackground(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

const seen = (d: ArrayLike<number>, i: number, c: number) => { const a = d[i + 3]; return a >= 255 ? d[i + c] : (d[i + c] * a) / 255 + 255 - a; };

/** The still place behind the action, as it looks on the page: each pixel's middle value over these frames (up to 5 are enough -
 *  the figure is at a pixel on only some of them). null = the frames are drawn on the plain white page (no place to put on a layer). */
export function stillBackground(frames: readonly Pic[]): Uint8ClampedArray | null {
  const use = frames.slice(0, 9); if (!use.length) return null;
  const { width: W, height: H } = use[0]; if (use.some((p) => p.width !== W || p.height !== H)) return null;
  const n = use.length, out = new Uint8ClampedArray(W * H * 4), r = new Float64Array(n), g = new Float64Array(n), b = new Float64Array(n), keep: number[] = [];
  let filled = 0;
  // (Dec 3, Arthur: "when I play the animation, I see something totally different") A DARK SCENE - a cave, a night: dark is not the stick figure there. The whole wall
  // was "painted over" and the Background layer was streaks, which shone through while playing. There the place is the plain middle value, and only real black ink is closed.
  let darkOn = 0, drawnOn = 0; for (let q = 0; q < W * H; q += 7) { const i = q * 4; for (let k = 0; k < n; k += 1) { if (!use[k].data[i + 3]) continue; const R = seen(use[k].data, i, 0), G = seen(use[k].data, i, 1), B = seen(use[k].data, i, 2), hi = Math.max(R, G, B); if (R + G + B > 720) continue; drawnOn += 1; if (hi < 90 || (hi < 150 && hi - Math.min(R, G, B) < 60)) darkOn += 1; } }
  // (and it fills the page: a dark trampoline on white paper is no night)
  const night = darkOn > 0.3 * Math.max(1, drawnOn) && drawnOn > 0.45 * n * Math.ceil((W * H) / 7);
  for (let q = 0; q < W * H; q += 1) {
    const i = q * 4;
    let top = -1;
    for (let k = 0; k < n; k += 1) { r[k] = seen(use[k].data, i, 0); g[k] = seen(use[k].data, i, 1); b[k] = seen(use[k].data, i, 2); top = Math.max(top, r[k] + g[k] + b[k]); }
    // (the frames where something darker passes over this pixel - the figure, its soft edge - are left out: the place is what is
    // seen there the rest of the time; of those, the middle one)
    keep.length = 0; for (let k = 0; k < n; k += 1) if (night || r[k] + g[k] + b[k] >= top - 60) keep.push(k);
    keep.sort((p, q2) => r[p] + g[p] + b[p] - (r[q2] + g[q2] + b[q2]));
    const m = keep[keep.length >> 1];
    // (outside the page - nothing drawn there on any frame - stays empty)
    let any = false; for (let k = 0; k < n; k += 1) if (use[k].data[i + 3] > 0) { any = true; break; }
    if (!any) continue;
    out[i] = r[m]; out[i + 1] = g[m]; out[i + 2] = b[m]; out[i + 3] = 255;
    if (out[i] + out[i + 1] + out[i + 2] < 720) filled += 1;
  }
  // (how much of the drawn area is a place: measured over the box around everything drawn - a stick figure on the white page
  // fills little of it, a beach fills all of it)
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (out[(y * W + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const page = x1 < x0 ? 0 : (x1 - x0 + 1) * (y1 - y0 + 1);
  // (Dec 3: two trampolines low on white paper fill the strip round them, but not the page: no place either)
  if (filled < 0.3 * Math.max(1, page) || filled < 0.22 * W * H) return null;   // (less than a third of the page is a place: it is the white page with a few things)
  fillDark(out, W, H, night);
  return out;
}

/** (a figure that hardly moves stays in the middle value too - a ghost of it in the place) The dark ink - the stick figure's black,
 *  and its soft edge - is painted over with the colours on either side of it, across and up-down. Whatever is not the place stays on
 *  the AI's layer anyway (placeMask), so the picture always looks exactly as the AI made it. */
// (a half-dark, greyish pixel: the figure's soft edge mixed into the place)
const isGhost = (px: Uint8ClampedArray, i: number) => { const r = px[i], g = px[i + 1], b = px[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b); return hi < 150 && hi - lo < 60; };
function fillDark(px: Uint8ClampedArray, W: number, H: number, night = false) {
  const dark = new Uint8Array(W * H);
  for (let q = 0; q < W * H; q += 1) { const i = q * 4; if (px[i + 3] && (night ? Math.max(px[i], px[i + 1], px[i + 2]) < 14 : Math.max(px[i], px[i + 1], px[i + 2]) < 90 || isGhost(px, i))) dark[q] = 1; }
  // (its soft edge: 3 pixels around it)
  const hole = new Uint8Array(W * H), R = night ? 3 : 4;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (dark[y * W + x]) for (let dy = -R; dy <= R; dy += 1) { const yy = y + dy; if (yy < 0 || yy >= H) continue; for (let dx = -R; dx <= R; dx += 1) { const xx = x + dx; if (xx >= 0 && xx < W) hole[yy * W + xx] = 1; } }
  const across = new Float32Array(W * H * 3), down = new Float32Array(W * H * 3), hasA = new Uint8Array(W * H), hasD = new Uint8Array(W * H);
  const fill = (n: number, at: (k: number) => number, into: Float32Array, has: Uint8Array) => {
    let k = 0;
    while (k < n) {
      if (!hole[at(k)]) { k += 1; continue; }
      let e = k; while (e + 1 < n && hole[at(e + 1)]) e += 1;
      const a = k > 0 ? at(k - 1) : -1, b = e + 1 < n ? at(e + 1) : -1;
      for (let j = k; j <= e; j += 1) {
        const t = (j - k + 1) / (e - k + 2), q = at(j);
        for (let c = 0; c < 3; c += 1) { const va = a >= 0 ? px[a * 4 + c] : b >= 0 ? px[b * 4 + c] : 255, vb = b >= 0 ? px[b * 4 + c] : va; into[q * 3 + c] = va + (vb - va) * t; }
        has[q] = a >= 0 || b >= 0 ? 1 : 0;
      }
      k = e + 1;
    }
  };
  for (let y = 0; y < H; y += 1) fill(W, (k) => y * W + k, across, hasA);
  for (let x = 0; x < W; x += 1) fill(H, (k) => k * W + x, down, hasD);
  for (let q = 0; q < W * H; q += 1) {
    if (!hole[q] || !px[q * 4 + 3]) continue;
    const i = q * 4, n = hasA[q] + hasD[q];
    for (let c = 0; c < 3; c += 1) px[i + c] = n ? Math.round(((hasA[q] ? across[q * 3 + c] : 0) + (hasD[q] ? down[q * 3 + c] : 0)) / n) : 255;
  }
}

/** Which pixels of this frame ARE the still place (1 bit a pixel): those are drawn see-through over the Background layer.
 *  at = where this frame's own pixels sit on the still place's grid (a frame kept cropped sits at an offset in the stage). */
export function placeMask(pic: Pic, still: Uint8ClampedArray, at: { width: number; height: number; left: number; top: number } = { width: pic.width, height: pic.height, left: 0, top: 0 }): Uint8Array {
  const W = pic.width, H = pic.height, d = pic.data, bits = new Uint8Array((W * H + 7) >> 3);
  for (let y = 0; y < H; y += 1) {
    const sy = y + at.top; if (sy < 0 || sy >= at.height) continue;
    for (let x = 0; x < W; x += 1) {
      const sx = x + at.left; if (sx < 0 || sx >= at.width) continue;
      const q = y * W + x, i = q * 4, j = (sy * at.width + sx) * 4; if (!still[j + 3]) continue;
      const diff = Math.abs(seen(d, i, 0) - still[j]) + Math.abs(seen(d, i, 1) - still[j + 1]) + Math.abs(seen(d, i, 2) - still[j + 2]);
      if (diff <= 36) bits[q >> 3] |= 1 << (q & 7);
    }
  }
  return bits;
}
const isPlace = (bits: Uint8Array, q: number) => (bits[q >> 3] & (1 << (q & 7))) !== 0;

/** A COPY of the frame as it is drawn over the Background layer: the still place see-through, everything else exactly as it looks on
 *  the page (solid). The frame itself is not changed. */
export function cutCopy(pic: Pic, bits: Uint8Array): Uint8ClampedArray {
  const W = pic.width, H = pic.height, d = pic.data, out = new Uint8ClampedArray(W * H * 4);
  for (let q = 0; q < W * H; q += 1) {
    const i = q * 4;
    if (isPlace(bits, q)) continue;                                   // (see-through: the Background layer shows here)
    out[i] = seen(d, i, 0); out[i + 1] = seen(d, i, 1); out[i + 2] = seen(d, i, 2); out[i + 3] = 255;
  }
  return out;
}
