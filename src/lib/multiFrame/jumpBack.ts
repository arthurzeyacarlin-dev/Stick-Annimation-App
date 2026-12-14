// (Dec 10 morning, Arthur: "Instead of doing the head, it does the hand for a few frames. And I clearly seen that the pixels were nowhere
// near the hand ... Remove those rare appearances so it's impossible.")
// THE THING DOES NOT JUMP AWAY AND COME BACK. Meta holds the thing picture after picture; then for a few pictures (5 or fewer) its answer
// lies somewhere else - over three times the thing's size away from where it just was - and after them it is back where it was (within
// twice its size). When, on every one of those pictures, the answer is also plainly ANOTHER thing - over twice or under half as much as
// the thing was just before, or Meta's own score there under half of its score just before and just after - those pictures are "not
// sure": never the hand edited instead of the head. (A fist that punches out and back keeps its size and Meta's score: it stays.) Where
// the thing itself is still seen there, its own pixels say so afterwards (seenAgain). Meta's answer itself is not touched. MF_JUMP=0: off.
import type { HalfMask } from "./pieceTrack.ts";

/** the pictures where Meta's answer jumped away onto another thing for a few pictures and came back */
export function jumpsAway(masks: ReadonlyMap<number, HalfMask>, own: number, scores?: ReadonlyMap<number, number> | null): number[] {
  const out: number[] = []; if (process.env.MF_JUMP === "0") return out;
  const cx = (m: HalfMask) => m.x0 + m.w / 2, cy = (m: HalfMask) => m.y0 + m.h / 2, far = (a: HalfMask, b: HalfMask) => Math.hypot(cx(a) - cx(b), cy(a) - cy(b));
  const keys = [...masks.keys()].sort((a, b) => a - b), last = keys.length ? keys[keys.length - 1] : -1;
  for (let a = keys.length ? keys[0] + 1 : 0; a <= last; a += 1) { const p = masks.get(a - 1), m = masks.get(a); if (!p || !m || p.count < 4 || a === own) continue;
    const S = Math.max(p.w, p.h, 6); if (far(m, p) <= 3 * S) continue;
    let b = a; while (b - a < 5 && b !== own && masks.has(b) && far(masks.get(b)!, p) > 3 * S) b += 1;
    const back = masks.get(b); if (b === a || b === own && !back || !back || far(back, p) > 2 * S) continue;   // (it did not come back within 5 pictures: it really moved, or it left)
    const sp = scores?.get(a - 1), sb = scores?.get(b), low = sp !== undefined && sb !== undefined ? 0.5 * Math.min(sp, sb) : null;
    let other = true; for (let k = a; k < b && other; k += 1) { const n = masks.get(k)!.count, sk = scores?.get(k); if (!(n > 2 * p.count || n < 0.5 * p.count || (low !== null && sk !== undefined && sk < low))) other = false; }
    if (!other) continue; for (let k = a; k < b; k += 1) out.push(k); a = b; }
  return out;
}
