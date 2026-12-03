// (Dec 3, Arthur moved the trampoline on frame 157: torn on half the clip) HIS FRAME IS NOT ALWAYS THE BEST ONE TO START FROM. After the camera moved, a thing that
// stood still for half the clip stands where it is on his frame on that one frame only; the place behind it is then guessed from frames where someone else lies
// there. So his thing is looked for, as it looks, on a few frames all over the clip: where most of them agree, the work starts. Nothing about what he did changes.
import type { Half } from "./pieceTrack.ts";

export type Better = { own: number; dx: number; dy: number; share: number };   // (half pixels: the thing on frame `own` lies at his place + dx, dy)

export async function betterFrame(read: (i: number) => Promise<Half>, count: number, own: number, his: (x: number, y: number) => boolean): Promise<Better | null> {
  if (count < 24) return null;
  const O = await read(own), { w: W, h: H } = O, d = O.rgb, pts: number[] = [], white = (q: number) => d[3 * q] + d[3 * q + 1] + d[3 * q + 2] > 725;
  // the points that tell: drawn, and where the picture changes (inside a plain dark mat everything looks the same)
  for (let y = 2; y < H - 2; y += 1) for (let x = 2; x < W - 2; x += 1) { if (!his(x, y)) continue; const q = y * W + x; if (white(q)) continue; let e = 0; for (const z of [q - 2, q + 2, q - 2 * W, q + 2 * W]) e = Math.max(e, Math.abs(d[3 * z] - d[3 * q]) + Math.abs(d[3 * z + 1] - d[3 * q + 1]) + Math.abs(d[3 * z + 2] - d[3 * q + 2])); if (e > 90) pts.push(x, y); }
  if (pts.length < 400) return null;   // (too small or too plain: the trackers)
  const some = (n: number) => { const s = Math.max(1, Math.floor(pts.length / 2 / n)), a: number[] = []; for (let k = 0; k < pts.length; k += 2 * s) a.push(pts[k], pts[k + 1]); return a; }, few = some(90), many = some(700);
  const like = (f: Half, p: number[], dx: number, dy: number, stop: number) => { let on = 0, n = 0; const all = p.length / 2; for (let k = 0; k < p.length; k += 2) { const x = p[k] + dx, y = p[k + 1] + dy; n += 1; if (x >= 0 && y >= 0 && x < W && y < H) { const a = 3 * (y * W + x), b = 3 * (p[k + 1] * W + p[k]); if (Math.abs(f.rgb[a] - d[b]) + Math.abs(f.rgb[a + 1] - d[b + 1]) + Math.abs(f.rgb[a + 2] - d[b + 2]) < 90) on += 1; } if (n === 30 && on < stop * 12) return 0; } return on / all; };
  const picks = [...new Set(Array.from({ length: 22 }, (_, k) => Math.round(((k + 0.5) * (count - 1)) / 22)))].filter((i) => i !== own), found: { i: number; dx: number; dy: number; s: number }[] = [], R = Math.round(0.62 * W);
  for (const i of picks) { const f = await read(i); if (f.w !== W || f.h !== H) continue; let best = { i, dx: 0, dy: 0, s: like(f, few, 0, 0, 0) }; if (best.s < 0.85) for (let dy = -24; dy <= 24; dy += 2) for (let dx = -R; dx <= R; dx += 2) { const s = like(f, few, dx, dy, 1); if (s > best.s) best = { i, dx, dy, s }; }
    { const c = best; let b = { ...c, s: -1 }; for (let v = -2; v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) { const s = like(f, many, c.dx + u, c.dy + v, 0); if (s > b.s) b = { i, dx: c.dx + u, dy: c.dy + v, s }; } best = b; } if (best.s >= 0.62) found.push(best); }
  const near = (a: { dx: number; dy: number }, b: { dx: number; dy: number }) => Math.abs(a.dx - b.dx) <= 4 && Math.abs(a.dy - b.dy) <= 4, home = found.filter((f) => near(f, { dx: 0, dy: 0 })).length;
  let top: typeof found = []; for (const f of found) { const g = found.filter((o) => near(f, o)); if (g.length > top.length) top = g; }
  if (process.env.MF_DEBUG) console.log("better frame:", { found: found.length, of: picks.length, home, top: top.length, at: top[0] ? [top[0].dx, top[0].dy] : null });
  if (top.length < 5 || top.length < 1.4 * home + 1) return null;
  const b = top.reduce((a, c) => (c.s > a.s ? c : a)); return { own: b.i, dx: b.dx, dy: b.dy, share: top.length / Math.max(1, picks.length) };
}

/** WHERE HIS THING STANDS ON EVERY FRAME, told by how it looks on his (half pixels: so far from its place there). Only a thing that keeps its look - a trampoline, a tree, a cart;
 *  null when it does not. Used by movePlace.ts: what looks like it there IS it, also where the place behind it could only be guessed. */
export async function seatsOf(read: (i: number) => Promise<Half>, count: number, own: number, his: (x: number, y: number) => boolean): Promise<Map<number, [number, number]> | null> {
  const O = await read(own), { w: W, h: H } = O, d = O.rgb, pts: number[] = [];
  for (let y = 2; y < H - 2; y += 1) for (let x = 2; x < W - 2; x += 1) { if (!his(x, y)) continue; const q = y * W + x; if (d[3 * q] + d[3 * q + 1] + d[3 * q + 2] > 725) continue; let e = 0; for (const z of [q - 2, q + 2, q - 2 * W, q + 2 * W]) e = Math.max(e, Math.abs(d[3 * z] - d[3 * q]) + Math.abs(d[3 * z + 1] - d[3 * q + 1]) + Math.abs(d[3 * z + 2] - d[3 * q + 2])); if (e > 90) pts.push(x, y); }
  if (pts.length < 400) return null;
  const some = (n: number) => { const s = Math.max(1, Math.floor(pts.length / 2 / n)), a: number[] = []; for (let k = 0; k < pts.length; k += 2 * s) a.push(pts[k], pts[k + 1]); return a; }, few = some(120), many = some(700);
  // (a part of it outside the picture counts for nothing, as long as a third is seen)
  const like = (f: Half, p: number[], dx: number, dy: number) => { let on = 0, n = 0; for (let k = 0; k < p.length; k += 2) { const x = p[k] + dx, y = p[k + 1] + dy; if (x < 0 || y < 0 || x >= W || y >= H) continue; n += 1; const a = 3 * (y * W + x), b = 3 * (p[k + 1] * W + p[k]); if (Math.abs(f.rgb[a] - d[b]) + Math.abs(f.rgb[a + 1] - d[b + 1]) + Math.abs(f.rgb[a + 2] - d[b + 2]) < 90) on += 1; } return n < p.length / 6 ? 0 : on / n; };
  const out = new Map<number, [number, number]>([[own, [0, 0]]]), R = Math.round(0.62 * W);
  const look = (f: Half, from: [number, number]): { at: [number, number]; s: number } => { let b = { at: from, s: like(f, few, from[0], from[1]) };
    if (b.s < 0.8) for (let v = -6; v <= 6; v += 2) for (let u = -30; u <= 30; u += 2) { const s = like(f, few, from[0] + u, from[1] + v); if (s > b.s) b = { at: [from[0] + u, from[1] + v], s }; }
    if (b.s < 0.6) for (let v = -24; v <= 24; v += 3) for (let u = -R; u <= R; u += 2) { const s = like(f, few, u, v); if (s > b.s + 0.05) b = { at: [u, v], s }; }
    const c = b.at; let g = { at: c, s: -1 }; for (let v = -2; v <= 2; v += 1) for (let u = -2; u <= 2; u += 1) { const s = like(f, many, c[0] + u, c[1] + v); if (s > g.s) g = { at: [c[0] + u, c[1] + v], s }; } return g; };
  for (const step of [1, -1]) { let at: [number, number] = [0, 0], lost = 0; for (let i = own + step; i >= 0 && i < count; i += step) { const f = await read(i); if (f.w !== W || f.h !== H) continue; if (lost > 4 && lost % 6) { lost += 1; continue; } const g = look(f, at); if (g.s >= 0.55) { out.set(i, g.at); at = g.at; lost = 0; } else lost += 1; } }
  if (process.env.MF_DEBUG) console.log("seats:", out.size, "of", count);
  return out.size >= 0.6 * count ? out : null;
}
