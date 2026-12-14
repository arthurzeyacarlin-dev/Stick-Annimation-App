// (Dec 9, Arthur: "erasing a strip of the head") A HOLE HE RUBBED, PUT ON EVERY PICTURE, LANDS EXACTLY ON THE DRAWING.
// "Just this hole": his rubbed strip rides along with the thing. It was laid a few pixels to one side on some pictures - and a thin arc of
// the head's edge stood at the end of the strip there (up to 10 pixels thick on his picture 70).
//   fitMove:   before the hole is laid, the place is set right: the drawing round the hole on this picture is laid over the drawing round
//              it on HIS picture, tried up to 10 pixels every way, and the best fit is where the hole goes. No fit clearly better = as it was.
//   hairWalls: after the hole is laid, a wall of ink under 4 pixels thin left standing between the hole and the paper goes with it (a
//              drawing is a pixel or two different from picture to picture; a hair like that is never his drawing).
// Pure pixel work on the two pictures. No AI, no card.
type Pic = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
type Box = { x0: number; y0: number; x1: number; y1: number };

const ink = (d: Uint8Array | Uint8ClampedArray, i: number) => d[i + 3] > 128 && !(d[i] >= 240 && d[i + 1] >= 240 && d[i + 2] >= 240);
const paper = (d: Uint8Array | Uint8ClampedArray, i: number) => d[i + 3] < 40 || (d[i] >= 240 && d[i + 1] >= 240 && d[i + 2] >= 240);

/** the box round all his rub-out marks (his picture's own pixels) */
export function eraseBox(erase: readonly { x: number; y: number; w: number; h: number }[]): Box | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const e of erase) { x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x + e.w - 1); y1 = Math.max(y1, e.y + e.h - 1); }
  return x1 >= x0 && y1 >= y0 ? { x0, y0, x1, y1 } : null;
}

/** how much further (ex, ey) the hole goes on this picture so the drawing round it lies as on his own picture */
export function fitMove(own: Pic, here: Pic, box: Box, move: { dx: number; dy: number }, reach = 10): { ex: number; ey: number } {
  const W = own.width, H = own.height; if (here.width !== W || here.height !== H) return { ex: 0, ey: 0 };
  const PAD = 20, wx0 = Math.max(0, box.x0 - PAD), wy0 = Math.max(0, box.y0 - PAD), wx1 = Math.min(W - 1, box.x1 + PAD), wy1 = Math.min(H - 1, box.y1 + PAD);
  const xs: number[] = [], ys: number[] = [], on: number[] = []; let inked = 0;
  for (let y = wy0; y <= wy1; y += 2) for (let x = wx0; x <= wx1; x += 2) { const v = ink(own.data, 4 * (y * W + x)) ? 1 : 0; xs.push(x); ys.push(y); on.push(v); inked += v; }
  if (inked < 20 || inked > xs.length - 20) return { ex: 0, ey: 0 };   // (nothing to lay it by: all ink or all paper round the hole)
  const cost = (ex: number, ey: number) => { let c = 0; for (let k = 0; k < xs.length; k += 1) { const x = xs[k] + move.dx + ex, y = ys[k] + move.dy + ey; const v = x >= 0 && y >= 0 && x < W && y < H && ink(here.data, 4 * (y * W + x)) ? 1 : 0; if (v !== on[k]) c += 1; } return c; };
  const c0 = cost(0, 0); let best = c0, bx = 0, by = 0;
  for (let ey = -reach; ey <= reach; ey += 1) for (let ex = -reach; ex <= reach; ex += 1) { if (!ex && !ey) continue; const c = cost(ex, ey); if (c < best || (c === best && Math.abs(ex) + Math.abs(ey) < Math.abs(bx) + Math.abs(by))) { best = c; bx = ex; by = ey; } }
  // (only a clearly better place counts: a tenth fewer pixels that differ, and at least 12 fewer)
  return best <= 0.9 * c0 && c0 - best >= 12 ? { ex: bx, ey: by } : { ex: 0, ey: 0 };
}

const NEAR: [number, number, number][] = []; for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) { const d = Math.hypot(dx, dy); if (d > 0 && d <= 4.01) NEAR.push([dx, dy, d]); } NEAR.sort((a, b) => a[2] - b[2]);

/** after the hole is laid on pic (before = the same picture before it): hair-thin walls between the hole and the paper go. Says how many pixels. */
export function hairWalls(before: Uint8Array | Uint8ClampedArray, pic: Pic, box: Box): number {
  const W = pic.width, H = pic.height, d = pic.data, PAD = 8, wx0 = Math.max(0, box.x0 - PAD), wy0 = Math.max(0, box.y0 - PAD), wx1 = Math.min(W - 1, box.x1 + PAD), wy1 = Math.min(H - 1, box.y1 + PAD);
  if (wx1 < wx0 || wy1 < wy0) return 0;
  const hole = (x: number, y: number) => { if (x < wx0 || y < wy0 || x > wx1 || y > wy1) return false; const i = 4 * (y * W + x); return before[i + 3] > 128 && !paper(before, i) && d[i + 3] < 40; };
  const page = (x: number, y: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return false; return paper(before, 4 * (y * W + x)); };
  const walls: number[] = [];
  for (let y = wy0; y <= wy1; y += 1) for (let x = wx0; x <= wx1; x += 1) { const i = 4 * (y * W + x); if (d[i + 3] <= 40 || paper(d, i)) continue;
    let hx = 0, hy = 0, hd = 0, px = 0, py = 0, pd = 0;
    for (const [dx, dy, dd] of NEAR) { if (!hd && hole(x + dx, y + dy)) { hx = dx; hy = dy; hd = dd; } if (!pd && page(x + dx, y + dy)) { px = dx; py = dy; pd = dd; } if (hd && pd) break; }
    if (!hd || !pd || hd + pd > 6) continue;
    if ((hx * px + hy * py) / (hd * pd) > -0.5) continue;   // (the hole on one side, the paper on the other: a wall - not a corner)
    walls.push(i); }
  for (const i of walls) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; }
  return walls.length;
}
