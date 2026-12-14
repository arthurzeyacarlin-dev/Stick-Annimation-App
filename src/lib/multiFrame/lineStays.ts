// (Dec 10 morning, a black forearm rubbed out on the hammer man: Meta held the forearm for 83 pictures; from the picture the hand takes
// the hammer its thing was forearm + hammer, five times as much - and the hammer vanished with the forearm for 40 pictures.)
// A THIN LINE DOES NOT SUDDENLY DOUBLE. Only for a whole thing that is a thin line on his own picture (the caller asks lineThick).
// Walking away from his picture, both ways: a picture where Meta's answer is over 2.2 times his line on his own picture AND over 1.5
// times what it was on the last pictures taken (their middle value - a line that grows slowly as the camera comes closer passes) has
// something joined to it: "not sure" there, the picture stays as it was - never the neighbour edited. A line that gets smaller (partly
// hidden) or comes back to its size is taken as ever. Meta's answer itself is not touched. MF_LINE_STAYS=0: as before.
import type { HalfMask } from "./pieceTrack.ts";

/** the pictures where his thin line has suddenly more than doubled (something joined it) */
export function lineGrew(masks: ReadonlyMap<number, HalfMask>, own: number, ownCount: number): number[] {
  const out: number[] = []; if (process.env.MF_LINE_STAYS === "0" || ownCount < 12) return out;
  const keys = [...masks.keys()].sort((a, b) => a - b);
  for (const way of [1, -1]) { const last: number[] = []; const order = keys.filter((k) => (way > 0 ? k > own : k < own)); if (way < 0) order.reverse();
    for (const k of order) { const n = masks.get(k)!.count, mid = last.length ? last.slice().sort((a, b) => a - b)[last.length >> 1] : ownCount;
      if (n > 2.2 * ownCount && n > 1.5 * mid) { out.push(k); continue; }
      last.push(n); if (last.length > 5) last.shift(); } }
  return out.sort((a, b) => a - b);
}

/** (Dec 10, real app, his forearm with the hammer: after the pictures above were set aside, picture 114 ALONE kept Meta's answer between
 *  30 "not sure" pictures and 9 more - the hammer vanished for one picture, a flash.) What is left standing ALONE - 1 or 2 pictures with
 *  an answer, and 2 or more without one on each side - is "not sure" too. His own picture always stays. */
export function loneIslands(has: (i: number) => boolean, count: number, own: number): number[] {
  const out: number[] = [];
  for (let a = 0; a < count; a += 1) { if (!has(a)) continue; let b = a; while (b + 1 < count && has(b + 1)) b += 1;
    if (b - a + 1 <= 2 && !(a <= own && own <= b) && a >= 2 && b <= count - 3 && !has(a - 2) && !has(b + 2)) for (let k = a; k <= b; k += 1) out.push(k);
    a = b; }
  return out;
}
