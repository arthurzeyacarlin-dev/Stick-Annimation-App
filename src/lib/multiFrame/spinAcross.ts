// (Dec 5, Arthur: "a hat on a spinning figure turns with it") Fable's design docs/FABLE_DESIGN_3D_TURN_DEC5.md (stick-animation-app).
// A stick figure's head is a ball: it never tells the turn. The turn shows in the ARMS: the width of his ink just under the head swings
// wide (face-on) - narrow (side-on) - wide while he spins, and the ink gets LESS at the narrow pictures (a limb pointing at us is
// shorter; an arm that only goes down is not). Only then is a drawing on his head squashed across ("across" < 1), in step with the
// spin. Everywhere else across = 1: exactly what it is today. Free: plain pixel counting, no AI.

/** one picture, half size: is there ink at q (= y * w + x)? */
export type InkPic = { w: number; h: number; ink: (q: number) => boolean };

/** the arm band's width (span) and his ink below the head (ink), both in head-radii. head = the head's middle and radius, half pixels.
 *  null = nothing to measure (no head, nothing under it). */
export function bandsOf(p: InkPic, head: { x: number; y: number; r: number }): { span: number; ink: number; up: number } | null {
  const { w: W, h: H } = p, hx = head.x, hy = head.y, R = head.r; if (!(R > 2)) return null;
  // (the ground line: a row with ink over more than half the picture - not him. Only below the arm band: arms held wide out are no ground)
  let gy = H; for (let y = H - 1; y > hy + 3.2 * R; y -= 1) { let c = 0; for (let x = 0; x < W; x += 4) if (p.ink(y * W + x)) c += 1; if (c > (0.5 * W) / 4) gy = y; }
  const band = (ya: number, yb: number) => { let a = W, z = -1, c = 0; const x0 = Math.max(0, Math.round(hx - 6.5 * R)), x1 = Math.min(W, Math.round(hx + 6.5 * R));
    for (let y = Math.max(0, Math.round(ya)); y < Math.min(gy - 4, Math.round(yb)); y += 1) for (let x = x0; x < x1; x += 1) if (p.ink(y * W + x)) { if (x < a) a = x; if (x > z) z = x; c += 1; }
    return z < 0 ? null : { span: (z - a) / R, c }; };
  const arm = band(hy + 0.8 * R, hy + 3.2 * R), all = band(hy + R, gy); if (!arm || !all) return null;
  // (Dec 5, found on the basketball clip: a jump with both arms UP leaves the arm band too - narrow, less ink below - but that is no
  // turn. In a spin the arms stay at shoulder height: almost nothing of his colour above his head)
  let up = 0; for (let y = Math.max(0, Math.round(hy - 6 * R)); y < Math.round(hy - 0.3 * R); y += 1) for (let x = Math.max(0, Math.round(hx - 6.5 * R)); x < Math.min(W, Math.round(hx + 6.5 * R)); x += 1) if (Math.hypot(x - hx, y - hy) >= 1.2 * R && p.ink(y * W + x)) up += 1;
  return { span: arm.span, ink: all.c / R, up: up / R };
}

const SWING = 2.5, GAP = 12, DROP = 0.92, DEEP = 0.42, FLOOR = 0.4, UP = 3;
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/** across for every picture (1 = as drawn). keep = pictures that stay exactly as he drew them (his own picture, pictures he dragged). */
export function acrossOf(span: readonly (number | null)[], ink: readonly (number | null)[], keep: readonly number[] = [], up?: readonly (number | null)[], said?: ReadonlySet<number>): number[] {
  const n = span.length, out = new Array<number>(n).fill(1);
  // (the turning points: wide = +1, narrow = -1; a swing must be at least SWING head-radii)
  const ex: { i: number; v: number; k: 1 | -1 }[] = []; let dir = 0, cur = -1, hi = -1, lo = -1;
  for (let i = 0; i < n; i += 1) { const v = span[i]; if (v === null || v === undefined) continue;
    if (dir === 0) { if (hi < 0 || v > span[hi]!) hi = i; if (lo < 0 || v < span[lo]!) lo = i;
      if (span[hi]! - span[lo]! >= SWING) { if (hi > lo) { ex.push({ i: lo, v: span[lo]!, k: -1 }); dir = 1; cur = hi; } else { ex.push({ i: hi, v: span[hi]!, k: 1 }); dir = -1; cur = lo; } }
      continue; }
    if (dir === 1) { if (v > span[cur]!) cur = i; else if (span[cur]! - v >= SWING) { ex.push({ i: cur, v: span[cur]!, k: 1 }); dir = -1; cur = i; } }
    else { if (v < span[cur]!) cur = i; else if (v - span[cur]! >= SWING) { ex.push({ i: cur, v: span[cur]!, k: -1 }); dir = 1; cur = i; } }
  }
  if (dir !== 0) ex.push({ i: cur, v: span[cur]!, k: dir as 1 | -1 });
  // (runs of turning points close together: a real spin turns again and again)
  const runs: (typeof ex)[] = []; let run: typeof ex = [];
  for (const e of ex) { if (run.length && e.i - run[run.length - 1].i > GAP) { runs.push(run); run = []; } run.push(e); } if (run.length) runs.push(run);
  for (const r of runs) {
    // (the animation's own words say he spins here: ONE turn is enough - face, side, back, side, face shows one narrow inside at least)
    const inner = r.slice(1, -1), narrow = inner.filter((e) => e.k === -1), told = said !== undefined && r.every((e) => said.has(e.i));
    if (told ? r.length < 3 || narrow.length < 1 : r.length < 5 || narrow.length < 2) continue;
    // (gate 2: the ink drops at the narrow pictures - not just an arm going down)
    let s = 0, c = 0; for (let j = 1; j < r.length - 1; j += 1) { if (r[j].k !== -1) continue; const a = ink[r[j].i], b = ink[r[j - 1].i], d = ink[r[j + 1].i]; if (a == null || b == null || d == null || b + d <= 0) continue; s += a / ((b + d) / 2); c += 1; }
    if (!c || s / c > DROP) continue;
    // (gate 3: deep swings)
    const nv = median(r.filter((e) => e.k === -1).map((e) => e.v)), wv = median(r.filter((e) => e.k === 1).map((e) => e.v)); if (!(wv > 0) || nv / wv > DEEP || wv - nv <= 0) continue;
    const from = r.find((e) => e.k === 1)?.i ?? r[0].i, to = [...r].reverse().find((e) => e.k === 1)?.i ?? r[r.length - 1].i;
    // (gate 4: his arms stay at shoulder height - a jump with the arms up is no spin)
    if (up) { const u = up.slice(from, to + 1).filter((v): v is number => v != null); if (u.length && median(u) > UP) continue; }
    for (let i = from; i <= to; i += 1) { const v = span[i]; if (v == null) continue; out[i] = Math.max(FLOOR, Math.min(1, (v - nv) / (wv - nv))); }
    // (a picture with nothing to measure inside the spin: between its neighbours)
    for (let i = from + 1; i < to; i += 1) if (span[i] == null) { let a = i - 1, b = i + 1; while (b < to && span[b] == null) b += 1; out[i] = (out[a] + out[b]) / 2; }
  }
  // (his own picture is as he drew it: the rest is against it, never wider than his drawing)
  const own = keep.length ? out[keep[0]] : 1;
  if (own < 1) for (let i = 0; i < n; i += 1) out[i] = Math.min(1, out[i] / own);
  for (const k of keep) if (k >= 0 && k < n) out[k] = 1;
  return out.map((v) => Math.round(v * 100) / 100);
}

/** (Dec 5, the 93-clip check: a crouch on a skateboard, pumping arms in a run and whipping nunchucks also swing the arms like a spin)
 *  the second witness: the animation's OWN words. A hat may turn only inside a part whose words say the FIGURE spins or turns around
 *  ("spins really fast on the spot", "spins his whole body around once") - not "the sticks spinning", not "spins them". */
export const SPIN_WORDS = /\b(?:spins?|spinning|twirls?|twirling)\s+(?!them\b|it\b|the\b|a\b|an\b)(?:[a-z]+\s+){0,4}?(?:around|round|on (?:the spot|his feet|one foot|his heels?|the ground)|in (?:place|a circle)|like a (?:spinning )?top|really fast|very fast|fast)\b|\bturn(?:s|ing)? (?:all the way |right )?a?round\b|\bspinning top\b|\bpirouettes?\b/i;
export function spinPictures(blocks: readonly { firstFrame?: number; frames?: number; sentence?: string; moves?: readonly string[] }[] | undefined): Set<number> {
  const out = new Set<number>(); let n = 0;
  for (const b of blocks ?? []) { const first = b.firstFrame ?? n, frames = b.frames ?? 0, words = [b.sentence ?? "", ...(b.moves ?? [])].join(" ");
    if (SPIN_WORDS.test(words)) for (let i = first; i < first + frames; i += 1) out.add(i); n = first + frames; }
  return out;
}
