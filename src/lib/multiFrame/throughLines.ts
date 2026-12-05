// (Dec 5 night, Arthur: the green hammer is "always in front of the screen", never behind his leg) LINES THAT RUN THROUGH THE THING STAY.
// Measured on his clip: where the black leg crosses the black hammer the pixels are black for both - there is no depth in the picture, and
// Meta gives those pixels to the hammer however it is asked (followed next to the figure as a rival object, the hammer still took them on
// every picture). But the picture does say one thing: a line of the same ink that goes INTO the thing on one side and comes OUT on the other
// side, straight on, is one line - the leg - and it was never part of what he changed. So it stays as it is: recoloured, the hammer passes
// behind the leg; taken off, the leg is not cut in two. A line that only ENDS at the thing (the arm that holds it) is not touched, and
// neither is a blob (the head behind a raised handle). Nothing here is about hammers or legs: any thing, any line.
import type { Half, HalfMask } from "./pieceTrack.ts";

/** pic = the picture (half size); m = what changes on it; whole = the whole thing m is a part of (its ink is no "line running through").
 *  -> m without the lines that run through it (m itself when there are none) */
export function throughLines(pic: Half, m: HalfMask, whole?: HalfMask | null): HalfMask {
  if (m.count < 12) return m;
  const W = pic.w, H = pic.h, pad = 14, x0 = Math.max(0, m.x0 - pad), y0 = Math.max(0, m.y0 - pad), x1 = Math.min(W, m.x0 + m.w + pad), y1 = Math.min(H, m.y0 + m.h + pad), w = x1 - x0, h = y1 - y0; if (w < 3 || h < 3) return m;
  const inM = new Uint8Array(w * h), inT = new Uint8Array(w * h);
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const X = m.x0 + x - x0, Y = m.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) { inM[Y * w + X] = 1; inT[Y * w + X] = 1; } }
  if (whole) for (let y = 0; y < whole.h; y += 1) for (let x = 0; x < whole.w; x += 1) if (whole.m[y * whole.w + x]) { const X = whole.x0 + x - x0, Y = whole.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < h) inT[Y * w + X] = 1; }
  // (the thing's own ink: the middle colour of what changes)
  const cs = [0, 1, 2].map((c) => { const v: number[] = []; const step = Math.max(1, Math.floor(m.count / 400)); let k = 0; for (let i = 0; i < w * h; i += 1) if (inM[i] && (k += 1) % step === 0) v.push(pic.rgb[3 * ((y0 + ((i / w) | 0)) * W + x0 + (i % w)) + c]); v.sort((a, b) => a - b); return v[v.length >> 1] ?? 0; });
  if (cs[0] + cs[1] + cs[2] > 600) return m;   // (a thing as light as the paper: no ink to tell lines by)
  const ink = new Uint8Array(w * h); for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = 3 * ((y0 + y) * W + x0 + x); if (Math.max(Math.abs(pic.rgb[q] - cs[0]), Math.abs(pic.rgb[q + 1] - cs[1]), Math.abs(pic.rgb[q + 2] - cs[2])) <= 70) ink[y * w + x] = 1; }
  // (where ink outside the whole thing touches what changes: each joined stretch of such ink right at its edge is one "contact")
  const lab = new Uint8Array(w * h), cut = new Uint8Array(w * h); let cutN = 0;
  const nearM = (x: number, y: number) => { for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h && inM[Y * w + X]) return true; } return false; };
  const inkAt = (X: number, Y: number) => X >= 0 && Y >= 0 && X < w && Y < h && ink[Y * w + X] === 1, thingAt = (X: number, Y: number) => X >= 0 && Y >= 0 && X < w && Y < h && inT[Y * w + X] === 1;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = y * w + x; if (lab[i] || !ink[i] || inT[i] || !nearM(x, y)) continue;
    const st = [i], edge: number[] = []; lab[i] = 1;
    while (st.length) { const k = st.pop()!, kx = k % w, ky = (k / w) | 0; edge.push(k);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const X = kx + dx, Y = ky + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (lab[j] || !ink[j] || inT[j] || !nearM(X, Y)) continue; lab[j] = 1; st.push(j); } }
    let ex = 0, ey = 0; for (const k of edge) { ex += k % w; ey += (k / w) | 0; } ex /= edge.length; ey /= edge.length;
    // (the line behind this contact: the ink outside the thing joined to it, within 16 pixels - its direction and its width)
    const R = 16, seen = new Set<number>(edge), fl = [...edge], pts: number[] = [];
    while (fl.length) { const k = fl.pop()!, kx = k % w, ky = (k / w) | 0; pts.push(kx, ky);
      for (const [X, Y] of [[kx + 1, ky], [kx - 1, ky], [kx, ky + 1], [kx, ky - 1]]) { if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (seen.has(j) || !ink[j] || inT[j] || (X - ex) * (X - ex) + (Y - ey) * (Y - ey) > R * R) continue; seen.add(j); fl.push(j); } }
    const n = pts.length / 2; if (n < 10) continue;
    let mx = 0, my = 0; for (let k = 0; k < n; k += 1) { mx += pts[2 * k]; my += pts[2 * k + 1]; } mx /= n; my /= n; let a = 0, b = 0, c = 0;
    for (let k = 0; k < n; k += 1) { const u = pts[2 * k] - mx, v = pts[2 * k + 1] - my; a += u * u; b += u * v; c += v * v; } a /= n; b /= n; c /= n;
    const th = 0.5 * Math.atan2(2 * b, a - c); let dx = Math.cos(th), dy = Math.sin(th); const l1 = a * dx * dx + 2 * b * dx * dy + c * dy * dy, l2 = Math.max(0.08, a + c - l1);
    if (l1 < 4 * l2) continue;   // (a line: at least twice as long as wide in that little window; a blob or a corner is no line)
    if ((ex - mx) * dx + (ey - my) * dy < 0) { dx = -dx; dy = -dy; }   // (pointing INTO the thing)
    const half = Math.sqrt(12 * l2) / 2 + 0.75;
    // (the line is walked on, straight, through the thing: does it come out on the far side as ink that goes on the same way?)
    // (its direction is read off a short piece, so it may be a few degrees off: on the far side it is looked for a little to each side too -
    // the further through the thing, the wider - and it must then go on for 8 pixels the same way)
    const free = (X: number, Y: number) => inkAt(X, Y) && !thingAt(X, Y); let out = 0, ox = 0, oy = 0;
    for (let t = 2; t <= 90 && !out; t += 1) { const X = Math.round(ex + dx * t), Y = Math.round(ey + dy * t); if (X < 0 || Y < 0 || X >= w || Y >= h) break; if (thingAt(X, Y)) continue;
      const reach = Math.round(2 + 0.12 * t); let hit = false;
      for (let o = 0; o <= reach && !hit; o += 1) for (const sg of o ? [1, -1] : [1]) { const bx = ex + dx * t - dy * o * sg, by = ey + dy * t + dx * o * sg; if (!free(Math.round(bx), Math.round(by))) continue;
        let on = 0; for (let u = 1; u <= 8; u += 1) if ([0, 1, -1, 2, -2].some((q) => free(Math.round(bx + dx * u - dy * q), Math.round(by + dy * u + dx * q)))) on += 1;
        if (on >= 6) { out = t; ox = bx; oy = by; hit = true; break; } }
      if (!hit && t > 4 && !thingAt(Math.round(ex + dx * (t + 1)), Math.round(ey + dy * (t + 1))) && !thingAt(Math.round(ex + dx * (t + 2)), Math.round(ey + dy * (t + 2)))) break; }   // (out of the thing, and no line there)
    if (out) { const L2 = Math.hypot(ox - ex, oy - ey); dx = (ox - ex) / L2; dy = (oy - ey) / L2; out = Math.round(L2); }   // (the line as it really runs: from where it went in to where it came out)
    if (out < 3) continue;   // (it only ENDS at the thing - the arm that holds it)
    // (a "line" as big as a third of the thing is no line running through it: it is the thing)
    const mine: number[] = []; for (let yy = 0; yy < h; yy += 1) for (let xx = 0; xx < w; xx += 1) { if (!inM[yy * w + xx]) continue; const px = xx - ex, py = yy - ey, t = px * dx + py * dy; if (t < -1.5 || t > out + 1.5) continue; if (Math.abs(px * dy - py * dx) <= half) mine.push(yy * w + xx); }
    if (mine.length > 0.35 * m.count) continue;
    for (const k of mine) if (!cut[k]) { cut[k] = 1; cutN += 1; } }
  if (!cutN || cutN > 0.7 * m.count) return m;
  const mm = m.m.slice(); let c = 0;
  for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { if (!mm[y * m.w + x]) continue; const X = m.x0 + x - x0, Y = m.y0 + y - y0; if (X >= 0 && Y >= 0 && X < w && Y < h && cut[Y * w + X]) mm[y * m.w + x] = 0; else c += 1; }
  return { ...m, m: mm, count: c };
}

/** how deep each pixel of m lies inside it (steps to the nearest pixel outside), on m's box with a 1-pixel border */
function depths(m: HalfMask): { d: Uint16Array; w: number; h: number } {
  const w = m.w + 2, h = m.h + 2, d = new Uint16Array(w * h);
  for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) if (m.m[(y - 1) * m.w + x - 1]) d[y * w + x] = Math.min(d[y * w + x - 1], d[(y - 1) * w + x], d[(y - 1) * w + x - 1], d[(y - 1) * w + x + 1]) + 1;
  for (let y = m.h; y >= 1; y -= 1) for (let x = m.w; x >= 1; x -= 1) if (d[y * w + x]) d[y * w + x] = Math.min(d[y * w + x], d[y * w + x + 1] + 1, d[(y + 1) * w + x] + 1, d[(y + 1) * w + x + 1] + 1, d[(y + 1) * w + x - 1] + 1);
  return { d, w, h };
}
/** half the thickness of a shape, in pixels (the depth 9 of 10 of its pixels do not go beyond) */
export function halfThick(m: HalfMask): number {
  const { d } = depths(m), v: number[] = []; for (let i = 0; i < d.length; i += 1) if (d[i]) v.push(d[i]); v.sort((a, b) => a - b); return v.length ? v[Math.floor(0.9 * (v.length - 1))] : 0;
}
/** (the same night: on 5 pictures Meta's hammer had the ARM in it - a line a third as thick as the handle, hanging off it; on the picture
 *  next to his own the green ran down his arm) the thing without the hair-thin lines hanging off it: what is at most 2r pixels thick and
 *  reaches out of the thing's solid body goes. r is given by the caller from HIS part (0.6 of half its thickness): no part of the thing
 *  he could mean is that thin. Never more than a good third of the thing: then it was no hanging line. */
export function trimThin(m: HalfMask, r: number): HalfMask {
  if (m.count < 30 || r < 2) return m; const { d, w, h } = depths(m);
  // (the solid body: pixels deeper than r; everything within r + 1 steps of it stays)
  const keep = new Uint8Array(w * h), q: number[] = [], dist = new Uint16Array(w * h);
  for (let i = 0; i < w * h; i += 1) if (d[i] > r) { keep[i] = 1; q.push(i); }
  if (!q.length) return m;
  for (let k = 0; k < q.length; k += 1) { const i = q[k]; if (dist[i] > r) continue; const x = i % w, y = (i / w) | 0;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const j = (y + dy) * w + x + dx; if (!d[j] || keep[j]) continue; keep[j] = 1; dist[j] = dist[i] + 1; q.push(j); } }
  const mm = new Uint8Array(m.w * m.h); let c = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (keep[(y + 1) * w + x + 1]) { mm[y * m.w + x] = 1; c += 1; }
  return c >= 0.6 * m.count && c < m.count ? { ...m, m: mm, count: c } : m;
}
