// (Arthur, Nov 28: "whether the animation was made by the AI or by you, who cares: the tool always works") MULTI-FRAME ON THE PERSON'S
// OWN DRAWINGS. Pure pixel work, no canvas and no network: what he changed on one frame of his own layer (the drawing before, next to
// the drawing now - the very same pixels the app keeps, so nothing is resampled or blurred), and that same change put on another
// drawing: moved, turned and sized the way he showed.
//
// A drawing is kept as a box of pixels CENTRED in a big fixed space (compactRasterBitmap.ts: the smallest centred box that holds
// every painted pixel). So every position here is first turned into that space's own coordinates, then into "page pixels": the
// space's pixels counted from the page's top-left corner (`origin`), which is what the blue box on the screen uses.

export type OwnPic = { width: number; height: number; data: Uint8ClampedArray };
export type OwnSpace = { width: number; height: number };
type Mark = { x: number; y: number; w: number; h: number; m: Uint8Array };
type Patch = { x: number; y: number; w: number; h: number; data: Uint8ClampedArray };
export type OwnStep = { erase: Mark[]; draw: Patch | null };
/** dx, dy (page pixels), turned (degrees, clockwise), size (times) */
export type OwnPlace = readonly [number, number, number, number, number?];   // dx, dy, turned, size, across (Dec 5: squashed while he spins)

const centre = (full: number, size: number) => Math.floor(full / 2) - Math.floor(size / 2);
const ALPHA_STEP = 24;   // a pixel is "changed" when it is clearly more or less solid than it was
const COLOUR_STEP = 96;  // ... or solid both times and clearly another colour

/** What changed between two drawings of the same frame. null = nothing (worth repeating). Positions are page pixels. */
export function ownDiff(before: OwnPic | null, after: OwnPic | null, space: OwnSpace, origin: readonly [number, number]): { step: OwnStep; changed: number } | null {
  const box = (p: OwnPic | null) => (p ? { x: centre(space.width, p.width), y: centre(space.height, p.height), w: p.width, h: p.height } : null);
  const b = box(before), a = box(after);
  if (!b && !a) return null;
  const x0 = Math.min(b ? b.x : Infinity, a ? a.x : Infinity), y0 = Math.min(b ? b.y : Infinity, a ? a.y : Infinity);
  const x1 = Math.max(b ? b.x + b.w : -Infinity, a ? a.x + a.w : -Infinity), y1 = Math.max(b ? b.y + b.h : -Infinity, a ? a.y + a.h : -Infinity);
  const W = x1 - x0, H = y1 - y0;
  if (W <= 0 || H <= 0 || W * H > 80_000_000) return null;
  const kind = new Uint8Array(W * H);   // 1 = rubbed out, 2 = drawn
  const ex = [W, H, -1, -1], dr = [W, H, -1, -1];
  let changed = 0;
  for (let y = 0; y < H; y += 1) {
    const fy = y0 + y, by = b ? fy - b.y : -1, ay = a ? fy - a.y : -1;
    const bRow = b && by >= 0 && by < b.h, aRow = a && ay >= 0 && ay < a.h;
    if (!bRow && !aRow) continue;
    for (let x = 0; x < W; x += 1) {
      const fx = x0 + x, bx = b ? fx - b.x : -1, ax = a ? fx - a.x : -1;
      const bi = bRow && bx >= 0 && bx < b!.w ? (by * b!.w + bx) * 4 : -1, ai = aRow && ax >= 0 && ax < a!.w ? (ay * a!.w + ax) * 4 : -1;
      const a0 = bi >= 0 ? before!.data[bi + 3] : 0, a1 = ai >= 0 ? after!.data[ai + 3] : 0;
      if (a0 === 0 && a1 === 0) continue;
      let k = 0;
      if (a1 + ALPHA_STEP < a0) k = 1;
      else if (a1 > a0 + ALPHA_STEP) k = 2;
      else if (a1 > 128 && a0 > 128 && Math.abs(after!.data[ai] - before!.data[bi]) + Math.abs(after!.data[ai + 1] - before!.data[bi + 1]) + Math.abs(after!.data[ai + 2] - before!.data[bi + 2]) > COLOUR_STEP) k = 2;
      if (!k) continue;
      kind[y * W + x] = k; changed += 1;
      const e = k === 1 ? ex : dr;
      if (x < e[0]) e[0] = x; if (y < e[1]) e[1] = y; if (x > e[2]) e[2] = x; if (y > e[3]) e[3] = y;
    }
  }
  if (!changed) return null;
  const step: OwnStep = { erase: [], draw: null };
  if (ex[2] >= 0) {
    const w = ex[2] - ex[0] + 1, h = ex[3] - ex[1] + 1, m = new Uint8Array(w * h);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (kind[(ex[1] + y) * W + ex[0] + x] === 1) m[y * w + x] = 1;
    step.erase.push({ x: x0 + ex[0] - origin[0], y: y0 + ex[1] - origin[1], w, h, m });
  }
  if (dr[2] >= 0 && a) {
    const w = dr[2] - dr[0] + 1, h = dr[3] - dr[1] + 1, data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      if (kind[(dr[1] + y) * W + dr[0] + x] !== 2) continue;
      const s = ((y0 + dr[1] + y - a.y) * a.w + (x0 + dr[0] + x - a.x)) * 4, o = (y * w + x) * 4;
      data[o] = after!.data[s]; data[o + 1] = after!.data[s + 1]; data[o + 2] = after!.data[s + 2]; data[o + 3] = after!.data[s + 3];
    }
    step.draw = { x: x0 + dr[0] - origin[0], y: y0 + dr[1] - origin[1], w, h, data };
  }
  return { step, changed };
}

/** The box around a whole change (page pixels), or null. */
export function ownStepBox(step: OwnStep): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of [...step.erase, ...(step.draw ? [step.draw] : [])]) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  return x1 > x0 ? { x0, y0, x1, y1 } : null;
}

/** The same change put on another drawing (null = an empty one): moved, turned and sized around the change's own middle. Returns a
 *  NEW centred box of pixels (the drawing given is never touched), or null when the result is empty. */
export function applyOwnStep(dest: OwnPic | null, step: OwnStep, place: OwnPlace, space: OwnSpace, origin: readonly [number, number]): OwnPic | null {
  const box = ownStepBox(step);
  if (!box) return dest ? { width: dest.width, height: dest.height, data: new Uint8ClampedArray(dest.data) } : null;
  const [dx, dy, rot, scale] = place, wide = place[4] ?? 1, turned = Math.abs(rot) > 0.05 || Math.abs(scale - 1) > 0.002 || wide < 0.995;
  // where the change lands, in the space's own pixels
  const cx = (box.x0 + box.x1) / 2 + origin[0], cy = (box.y0 + box.y1) / 2 + origin[1];
  const half = turned ? (Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2) * scale + 2 : 0;
  const lx0 = Math.max(0, Math.floor(turned ? cx + dx - half : box.x0 + origin[0] + dx)), ly0 = Math.max(0, Math.floor(turned ? cy + dy - half : box.y0 + origin[1] + dy));
  const lx1 = Math.min(space.width, Math.ceil(turned ? cx + dx + half : box.x1 + origin[0] + dx)), ly1 = Math.min(space.height, Math.ceil(turned ? cy + dy + half : box.y1 + origin[1] + dy));
  // the new drawing's box: centred, holding the old drawing and (when something is drawn) the place the change lands on
  const mx = Math.floor(space.width / 2), my = Math.floor(space.height / 2);
  let hw = dest ? Math.ceil(dest.width / 2) : 0, hh = dest ? Math.ceil(dest.height / 2) : 0;
  if (step.draw && lx1 > lx0 && ly1 > ly0) { hw = Math.max(hw, mx - lx0, lx1 - mx); hh = Math.max(hh, my - ly0, ly1 - my); }
  const w = Math.min(space.width, Math.max(2, hw * 2)), h = Math.min(space.height, Math.max(2, hh * 2));
  if (!dest && !step.draw) return null;
  const ox = centre(space.width, w), oy = centre(space.height, h);
  const data = new Uint8ClampedArray(w * h * 4);
  if (dest) {
    const sx = centre(space.width, dest.width) - ox, sy = centre(space.height, dest.height) - oy;
    for (let y = 0; y < dest.height; y += 1) {
      const ty = y + sy; if (ty < 0 || ty >= h) continue;
      const from = Math.max(0, -sx), to = Math.min(dest.width, w - sx); if (to <= from) continue;
      data.set(dest.data.subarray((y * dest.width + from) * 4, (y * dest.width + to) * 4), (ty * w + from + sx) * 4);
    }
  }
  const th = (rot * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th), draw = step.draw;
  for (let Y = ly0; Y < ly1; Y += 1) for (let X = lx0; X < lx1; X += 1) {
    const tx = X - ox, ty = Y - oy; if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
    // the pixel of his change this pixel comes from (page pixels)
    let px: number, py: number;
    if (turned) { const ux = X + 0.5 - (cx + dx), uy = Y + 0.5 - (cy + dy); px = Math.floor((ux * cos + uy * sin) / (scale * wide) + cx - origin[0]); py = Math.floor((-ux * sin + uy * cos) / scale + cy - origin[1]); }
    else { px = X - dx - origin[0]; py = Y - dy - origin[1]; }
    const i = (ty * w + tx) * 4;
    for (const m of step.erase) if (px >= m.x && py >= m.y && px < m.x + m.w && py < m.y + m.h && m.m[(py - m.y) * m.w + (px - m.x)]) { data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0; break; }
    if (draw && px >= draw.x && py >= draw.y && px < draw.x + draw.w && py < draw.y + draw.h) {
      const q = ((py - draw.y) * draw.w + (px - draw.x)) * 4, sa = draw.data[q + 3] / 255; if (sa <= 0) continue;
      const da = data[i + 3] / 255, a = sa + da * (1 - sa);
      for (let c = 0; c < 3; c += 1) data[i + c] = Math.round((draw.data[q + c] * sa + data[i + c] * da * (1 - sa)) / a);
      data[i + 3] = Math.round(a * 255);
    }
  }
  return { width: w, height: h, data };
}
