// (Dec 4, Fable's camera review, row 7e) A THING THAT STANDS ON SCENERY WHILE THE CAMERA MOVES (a skate ring the camera pans past). Every picture is laid so that
// its scenery lies where it lies on his picture (cameraTrack.ts), the removal that knows only a still camera runs on those (goneStill.ts, unchanged), and what it
// finds is slid back onto each picture. The clean place behind the thing is one picture for the clip in HIS picture's place: on picture i it is slid along too.
import { cameraTrack } from "./cameraTrack.ts";
import type { Him, Slide } from "./sceneGuide.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";
import { keep } from "./keep.ts";

type SharpLike = Parameters<typeof cameraTrack>[0];
type Seen = { width: number; height: number; data: Uint8ClampedArray | Uint8Array };

const tracks = keep("camera track", () => new Map<string, Promise<Slide[]>>());
/** the camera on every picture from picture `own` (full pixels), measured once per clip (key = its folder and time) */
export function cameraOf(sharp: SharpLike, file: (i: number) => string, count: number, own: number, key: string, him?: Him | null): Promise<Slide[]> {
  const k = `${key}|${count}|${own}|${him ? 1 : 0}`; let job = tracks.get(k);
  if (!job) { job = cameraTrack(sharp, file, count, own, him); tracks.set(k, job); job.catch(() => tracks.delete(k)); for (const o of [...tracks.keys()].slice(0, -4)) tracks.delete(o); }
  return job;
}
/** the camera moves in this clip: somewhere more than a few pixels */
export const moves = (cam: Slide[]): boolean => cam.some((s) => s !== null && Math.hypot(s.x, s.y) > 40);

/** half-size pictures as if the camera stood still on his picture. Outside of what picture i shows = white paper; another scene = white paper */
export function stillHalf(read: (i: number) => Promise<Half>, cam: Slide[]): (i: number) => Promise<Half> {
  return async (i) => { const p = await read(i), s = cam[i], { w, h } = p, o = new Uint8Array(w * h * 3).fill(255); if (!s) return { ...p, rgb: o };
    const dx = Math.round(s.x / 2), dy = Math.round(s.y / 2); for (let y = 0; y < h; y += 1) { const Y = y + dy; if (Y < 0 || Y >= h) continue; const x0 = Math.max(0, -dx), x1 = Math.min(w, w - dx); if (x1 > x0) o.set(p.rgb.subarray(3 * (Y * w + x0 + dx), 3 * (Y * w + x1 + dx)), 3 * (y * w + x0)); }
    return { ...p, rgb: o }; };
}
/** the same for the full pictures (RGBA): outside = see-through */
export function stillSeen(read: (i: number) => Promise<Seen>, cam: Slide[]): (i: number) => Promise<Seen> {
  return async (i) => { const p = await read(i), s = cam[i], W = p.width, H = p.height, o = new Uint8Array(W * H * 4); if (!s) return { width: W, height: H, data: o };
    const dx = Math.round(s.x), dy = Math.round(s.y); for (let y = 0; y < H; y += 1) { const Y = y + dy; if (Y < 0 || Y >= H) continue; const x0 = Math.max(0, -dx), x1 = Math.min(W, W - dx); if (x1 > x0) o.set(p.data.subarray(4 * (Y * W + x0 + dx), 4 * (Y * W + x1 + dx)), 4 * (y * W + x0)); }
    return { width: W, height: H, data: o }; };
}
/** a place found in HIS picture's place, slid onto picture i (half pixels), cut to the picture. null = nothing of it is in view */
export function slideMask(m: HalfMask, s: Slide, w: number, h: number): HalfMask | null {
  if (!s) return null; const dx = Math.round(s.x / 2), dy = Math.round(s.y / 2), x0 = Math.max(0, m.x0 + dx), y0 = Math.max(0, m.y0 + dy), x1 = Math.min(w, m.x0 + dx + m.w), y1 = Math.min(h, m.y0 + dy + m.h);
  if (x1 <= x0 || y1 <= y0) return null; const W = x1 - x0, H = y1 - y0, o = new Uint8Array(W * H); let n = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (m.m[(y0 + y - m.y0 - dy) * m.w + x0 + x - m.x0 - dx]) { o[y * W + x] = 1; n += 1; }
  return n ? { ...m, x0, y0, w: W, h: H, m: o, count: n } : null;
}
export { slideStill } from "./pieceTrack.ts";
