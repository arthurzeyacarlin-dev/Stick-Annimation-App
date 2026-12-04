// (Dec 4, Arthur: "stop guessing on pixels... Multi-Frame needs to work for ANY animation") THE AI TRACKER. What he marked on one picture goes,
// as it is (a mask, not a click), to Meta's SAM 2.1 (sam-test/serve.py, free, on this computer), which finds that WHOLE thing on every picture of
// the clip. It hands back the same thing the old followers did - a mask per picture at half size - so the painting code stays as it was.
// Proven on Arthur's own clip (axe 156/156, tree 26/26, background 26/26; docs/AI_TRACKER_PROOF_DEC4.md).
import { dirname } from "node:path";
import type { HalfMask } from "./pieceTrack.ts";

const URL = process.env.SAM_URL ?? "http://127.0.0.1:58791";
type Packed = { x0: number; y0: number; w: number; h: number; count: number; bits: string };

const pack = (m: HalfMask): Packed => { const n = m.w * m.h, b = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i += 1) if (m.m[i]) b[i >> 3] |= 128 >> (i & 7); return { x0: m.x0, y0: m.y0, w: m.w, h: m.h, count: m.count, bits: Buffer.from(b).toString("base64") }; };
const unpack = (p: Packed): HalfMask => { const b = Buffer.from(p.bits, "base64"), n = p.w * p.h, m = new Uint8Array(n); let c = 0; for (let i = 0; i < n; i += 1) if (b[i >> 3] & (128 >> (i & 7))) { m[i] = 1; c += 1; } return { x0: p.x0, y0: p.y0, w: p.w, h: p.h, m, count: c }; };

/** is the AI tracker there? (asked quickly; when it is not, Multi-Frame works as before) */
export async function samReady(): Promise<boolean> {
  if (process.env.MF_SAM_OFF) return false;
  try { const r = await fetch(URL + "/", { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; }
}

/** the thing he marked on picture `own` (a half-size mask), found on every picture. more = his corrections on other pictures. null = no tracker / it failed */
export async function samTrack(file: (i: number) => string, count: number, own: number, mark: HalfMask, hw: number, hh: number, more: { picture: number; mask: HalfMask }[] = []): Promise<Map<number, HalfMask> | null> {
  if (!(await samReady())) return null;
  const t = performance.now();
  try {
    const r = await fetch(URL + "/track", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(15 * 60_000),
      body: JSON.stringify({ layers: dirname(file(0)), count, own, hw, hh, mask: pack(mark), more: more.map((x) => ({ picture: x.picture, ...pack(x.mask) })) }) });
    const j = (await r.json()) as { masks?: Record<string, Packed>; error?: string; frames_s?: number; track_s?: number };
    if (!r.ok || !j.masks) { console.error("[multi-frame] AI tracker:", j.error ?? r.status); return null; }
    const out = new Map<number, HalfMask>(); for (const [k, p] of Object.entries(j.masks)) { const m = unpack(p); if (m.count >= 4) out.set(Number(k), m); }
    console.log(`[multi-frame] AI tracker: found on ${out.size} of ${count} in ${((performance.now() - t) / 1000).toFixed(1)} s (frames ${j.frames_s} s, tracking ${j.track_s} s)`);
    return out;
  } catch (e) { console.error("[multi-frame] AI tracker failed:", e); return null; }
}

/** how much of a lies inside b (0..1) */
export function inside(a: HalfMask, b: HalfMask): number {
  let n = 0; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) { if (!a.m[y * a.w + x]) continue; const X = a.x0 + x - b.x0, Y = a.y0 + y - b.y0; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h && b.m[Y * b.w + X]) n += 1; }
  return a.count ? n / a.count : 0;
}

/** (Dec 4, Arthur: leaves on a tree that falls) where a drawing that rides on a tracked thing goes on every picture: it keeps its place and its
 *  angle against the thing's END nearest to it (the top of the trunk - also when the trunk is cut and only its top part falls).
 *  anchor = the drawing's middle on picture `own`, half pixels. Rows [picture, dx, dy, turn, 1] in picture pixels (half x 2). */
export function posePlaces(masks: Map<number, HalfMask>, own: number, ax: number, ay: number): number[][] {
  const pose = (m: HalfMask) => { let n = 0, sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { n += 1; sx += m.x0 + x; sy += m.y0 + y; } const cx = sx / n, cy = sy / n; let a = 0, b = 0, c = 0;
    for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const u = m.x0 + x - cx, v = m.y0 + y - cy; a += u * u; b += u * v; c += v * v; }
    return { cx, cy, th: 0.5 * Math.atan2(2 * b, a - c) }; };
  const ends = (m: HalfMask, cx: number, cy: number, th: number) => { const ex = Math.cos(th), ey = Math.sin(th); let lo = Infinity, hi = -Infinity; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const t = (m.x0 + x - cx) * ex + (m.y0 + y - cy) * ey; if (t < lo) lo = t; if (t > hi) hi = t; } return { hiX: cx + hi * ex, hiY: cy + hi * ey, loX: cx + lo * ex, loY: cy + lo * ey }; };
  const m0 = masks.get(own); if (!m0) return [];
  const p0 = pose(m0); let th0 = p0.th; const e0 = ends(m0, p0.cx, p0.cy, th0);
  // (the end nearest his drawing; the axis is turned so that end is "hi")
  if (Math.hypot(e0.loX - ax, e0.loY - ay) < Math.hypot(e0.hiX - ax, e0.hiY - ay)) th0 += Math.PI;
  const E0 = ends(m0, p0.cx, p0.cy, th0), ox = ax - E0.hiX, oy = ay - E0.hiY;
  const rows: number[][] = [[own, 0, 0, 0, 1]];
  for (const dir of [1, -1]) {
    let prev = th0;
    for (let i = own + dir; masks.has(i); i += dir) {
      const m = masks.get(i)!, p = pose(m); let th = p.th; while (th - prev > Math.PI / 2) th -= Math.PI; while (th - prev < -Math.PI / 2) th += Math.PI; prev = th;   // (the axis has no head: the one nearest the last picture)
      const e = ends(m, p.cx, p.cy, th), d = th - th0, c = Math.cos(d), s = Math.sin(d), nx = e.hiX + c * ox - s * oy, ny = e.hiY + s * ox + c * oy;
      rows.push([i, Math.round(2 * (nx - ax)), Math.round(2 * (ny - ay)), Math.round(((d * 180) / Math.PI) * 10) / 10, 1]);
    }
  }
  return rows.sort((a, b) => a[0] - b[0]);
}

/** (read ahead, when Multi-Frame is turned on) the AI tracker makes the clip's pictures ready, so his first change does not wait for them */
export async function samPrepare(file: (i: number) => string, count: number, hw: number, hh: number): Promise<void> {
  if (!(await samReady())) return;
  try { await fetch(URL + "/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5 * 60_000), body: JSON.stringify({ layers: dirname(file(0)), count, hw, hh }) }); } catch { /* made when it is first needed */ }
}
