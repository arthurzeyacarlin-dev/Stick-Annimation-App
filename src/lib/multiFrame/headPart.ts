// (Dec 3, Fill on a head: found on 104 of 195 frames, while a hat rode on that very head through the flip) HIS CHANGE IS ON THE HEAD ITSELF: where the head is on
// every picture is told by the head helper (headGuide.ts), and its pixels there are the round spot's own colour. No AI, nothing paid.
import { headStory, midOfColour, type SharpLike, type Spot } from "./headGuide.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

export async function headThing(sharp: SharpLike, file: (i: number) => string, read: (i: number) => Promise<Half>, count: number, own: number, thing: HalfMask): Promise<{ masks: Map<number, HalfMask>; mids: Map<number, [number, number]>; turns: Map<number, number>; bigs: Map<number, number> } | null> {
  if (thing.count < 60) return null; const O = await read(own), k = O.w / 496;
  // (his thing's colour: its middle one)
  const all: number[][] = []; for (let y = 0; y < thing.h; y += 1) for (let x = 0; x < thing.w; x += 1) if (thing.m[y * thing.w + x]) { const q = 3 * ((thing.y0 + y) * O.w + thing.x0 + x); all.push([O.rgb[q], O.rgb[q + 1], O.rgb[q + 2]]); }
  const mid = [0, 1, 2].map((c) => all.map((v) => v[c]).sort((a, b) => a - b)[all.length >> 1]);
  // (the round spot it lies in, and covers at least about half of)
  const story = await headStory(sharp, file, count, own, (first, _H, _z, spots) => { const colour = midOfColour(first, mid); let best: Spot | null = null, top = 0;
    for (const s of spots(colour, 4)) { if (s.round < 0.58) continue; let on = 0; for (let y = 0; y < thing.h; y += 1) for (let x = 0; x < thing.w; x += 1) if (thing.m[y * thing.w + x] && Math.hypot(thing.x0 + x - s.x * k, thing.y0 + y - s.y * k) <= 1.15 * s.r * k) on += 1; const share = on / thing.count, cover = on / (Math.PI * (s.r * k) ** 2); if (share >= 0.75 && cover >= 0.4 && share * cover > top) { top = share * cover; best = s; } }
    return best ? { head: best, colour } : null; });
  // (a head has a neck: a ball that flies about is the trackers')
  if (!story || story.at.filter((s) => s?.lines.some(([, far]) => far > 1)).length < 0.1 * story.at.filter(Boolean).length) return null;
  const masks = new Map<number, HalfMask>(), like = (f: Half, q: number) => Math.abs(f.rgb[3 * q] - mid[0]) + Math.abs(f.rgb[3 * q + 1] - mid[1]) + Math.abs(f.rgb[3 * q + 2] - mid[2]) < 150;
  let next = 0; await Promise.all(Array.from({ length: 4 }, async () => { for (;;) { const i = next; next += 1; if (i >= count) return; const s = story.at[i]; if (!s) continue; const f = await read(i), X = s.x * k + 0.5, Y = s.y * k + 0.5, R = s.r * k * 1.04 + 1.2, x0 = Math.max(0, Math.floor(X - R)), y0 = Math.max(0, Math.floor(Y - R)), x1 = Math.min(f.w - 1, Math.ceil(X + R)), y1 = Math.min(f.h - 1, Math.ceil(Y + R)), w = x1 - x0 + 1, h = y1 - y0 + 1; if (w < 4 || h < 4) continue;
    const m = new Uint8Array(w * h); let c = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (Math.hypot(x0 + x - X, y0 + y - Y) <= R && like(f, (y0 + y) * f.w + x0 + x)) { m[y * w + x] = 1; c += 1; }
    if (c > 0.3 * w * h) masks.set(i, { x0, y0, w, h, m, count: c }); } }));
  if (masks.size < 0.5 * count || !masks.has(own)) return null;
  // (moved or made bigger: round the head's own middle, turned as he turns - in a flip "up" is where his crown is)
  const mids = new Map<number, [number, number]>(), turns = new Map<number, number>(), bigs = new Map<number, number>(), home = story.at[own]!; for (const i of masks.keys()) { const s = story.at[i]!; mids.set(i, [2 * (s.x * k + 0.5), 2 * (s.y * k + 0.5)]); turns.set(i, story.face[i] - story.face[own]); bigs.set(i, Math.abs(s.r / home.r - 1) < 0.08 ? 1 : s.r / home.r); }
  return { masks, mids, turns, bigs };
}
