// (Dec 4, Arthur: "stop guessing on pixels... Multi-Frame needs to work for ANY animation") THE AI TRACKER. What he marked on one picture goes,
// as it is (a mask, not a click), to Meta's SAM 2.1 (sam-test/serve.py, free, on this computer), which finds that WHOLE thing on every picture of
// the clip. It hands back the same thing the old followers did - a mask per picture at half size - so the painting code stays as it was.
// Proven on Arthur's own clip (axe 156/156, tree 26/26, background 26/26; docs/AI_TRACKER_PROOF_DEC4.md).
import { statSync } from "node:fs";
import { dirname } from "node:path";
import type { Half, HalfMask } from "./pieceTrack.ts";
import { mfCardEnd, mfCardStart } from "./mfMeter.ts";

const URL = process.env.SAM_URL ?? "http://127.0.0.1:58791";
type Packed = { x0: number; y0: number; w: number; h: number; count: number; bits: string };

const pack = (m: HalfMask): Packed => { const n = m.w * m.h, b = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i += 1) if (m.m[i]) b[i >> 3] |= 128 >> (i & 7); return { x0: m.x0, y0: m.y0, w: m.w, h: m.h, count: m.count, bits: Buffer.from(b).toString("base64") }; };
const unpack = (p: Packed): HalfMask => { const b = Buffer.from(p.bits, "base64"), n = p.w * p.h, m = new Uint8Array(n); let c = 0; for (let i = 0; i < n; i += 1) if (b[i >> 3] & (128 >> (i & 7))) { m[i] = 1; c += 1; } return { x0: p.x0, y0: p.y0, w: p.w, h: p.h, m, count: c }; };

// (Dec 6 night, Arthur's boxing clip: the glove touching the bag) "split": when his pick is joined to more of its own ink, the card follows HIS
// PICK itself with the rest of the bigger thing as its rival (serve2.py SPLIT), never the bigger thing cut by shape afterwards. MF_SPLIT=1 on.
const splitOn = (): boolean => process.env.MF_SPLIT === "1";
// (v2: the card still follows the whole thing as "mask"; his pick inside it comes back as "mine" on every picture. Not with his drags.)
/** is the AI tracker there? (asked quickly; when it is not, Multi-Frame works as before) */
export async function samReady(): Promise<boolean> {
  if (process.env.MF_SAM_OFF) return false;
  try { const r = await fetch(URL + "/", { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; }
}

/** (Dec 4, 20:30 review: one edit asked Meta two to five times over the whole clip, the asks queued and none was ever stopped) ONE RUN per mark.
 *  It starts at once and fills in as Meta sends picture after picture (his picture first, then outwards both ways). In the same pass Meta
 *  follows his mark, the whole thing round it (when the model finds one 3x his mark or more) and his mark filled in (when `filled` is given).
 *  Kept per clip + picture + mark: a second asker for the same mark waits on the same run. The newest run of a clip wins on the service:
 *  an older one stops within a picture (it then ends with `stopped`, and is forgotten here so a later ask starts it again). */
export type SamRun = { /** (Dec 6, the one path, serve2.py) Meta's own answers to his stroke, small to big, and the one that is followed; how many twins are followed with it as rivals */ levels?: { mask: HalfMask; sure: number }[]; level?: number; /** the level Meta follows (his pick, or the solid thing it is a part of) */ follows?: number; twins?: number;
  /** (Dec 5, Fable) the card told ONE STORY for his thing and its look-alikes (serve.py story_track): who is who is decided there */ story?: boolean;
  key: string; clip: string; of: number; own: number;
  masks: Map<number, HalfMask>; wholeMasks: Map<number, HalfMask>; filledMasks: Map<number, HalfMask>; /** (Dec 5) the things next door (a hat on the head), followed apart */ otherMasks: Map<number, HalfMask>; /** (Dec 6 night, split) his pick inside the whole thing, Meta's answer on every picture */ mineMasks: Map<number, HalfMask>;
  scores: Map<number, number>; wholeScores: Map<number, number>; filledScores: Map<number, number>;
  /** (Dec 5 night, a part of a thing: serve.py parts_of) Meta follows the WHOLE thing (`masks`); on his picture his part of it is `part`, the whole is `partof` */ part: HalfMask | null; partof: HalfMask | null; /** the card dropped its first answers and follows the whole thing */ switched?: boolean; /** ink of the thing's own colour is joined to it on his picture (a black hammer in a black hand): lines of that ink can run through it */ joined: boolean;
  whole: HalfMask | null; /** (Dec 5, "thing first") the real thing(s) he meant, on his picture, and how much of it his paint covers */ thing: HalfMask | null; covers: number | null; fallback: number; grid: number; groups: string[]; sPerPicture: number; frames: number; started: number;
  /** pictures answered so far (found or not there) */ found(): number;
  /** answered when every picture a..b is in (or the run ended) */ wait(a: number, b: number): Promise<void>;
  /** true = every picture answered; false = it failed, was stopped or there is no service */ done: Promise<boolean>;
  ok: boolean; stopped: boolean; ended: boolean; cancel(): void;
};
const runs = ((globalThis as { samRuns?: SamRun[] }).samRuns ??= []);   // (kept on the server itself: Next loads the code again, the runs stay)
const hashOf = (m: HalfMask | null | undefined): string => { if (!m) return "-"; let h = 2166136261; for (let i = 0; i < m.m.length; i += 1) if (m.m[i]) { h ^= i; h = Math.imul(h, 16777619); } return `${m.x0},${m.y0},${m.w}x${m.h},${m.count},${(h >>> 0).toString(36)}`; };
const stampOf = (file0: string): string => { try { return `${dirname(file0)}|${statSync(dirname(file0)).mtimeMs}`; } catch { return dirname(file0); } };

export function samRun(file: (i: number) => string, count: number, own: number, mark: HalfMask, hw: number, hh: number, opt: { more?: { picture: number; mask: HalfMask; kind?: "box" | "paint" | "rub"; not?: HalfMask | null; /** (Dec 5 night) the loop he drew round the thing there, half pixels [x, y, w, h]: Meta's own box question */ loop?: [number, number, number, number] }[]; filled?: HalfMask | null; box?: [number, number, number, number]; whole?: boolean;
  /** (Dec 5 night, cost) what Meta had on every picture before this drag (and the pictures of his earlier facts): the card follows only the thing under his new box, not the whole clip again */ have?: { masks: ReadonlyMap<number, HalfMask>; scores: ReadonlyMap<number, number>; fixed: number[]; stamp: string }; /** (Dec 6, the one path) which of Meta's levels is followed (not given: the surest) */ level?: number; /** (Dec 6, riding drawings, rideSeen.ts) the card's "sure" bar for this ask: 0 = always climb to the thing Meta can hold. Not given: the card's own */ sure?: number } = {}): SamRun {
  const clip = dirname(file(0)), stamp = stampOf(file(0)), more = opt.more ?? [], wantWhole = opt.whole !== false && !opt.box && !more.length;
  const split = splitOn() && !more.length, base = `${split ? "S|" : ""}${stamp}|${count}|${own}|${hw}x${hh}|${hashOf(mark)}|${opt.box?.join(",") ?? ""}|${more.map((x) => `${x.picture}:${hashOf(x.mask)}${x.kind ? `:${x.kind}` : ""}${x.not ? `:${hashOf(x.not)}` : ""}${x.loop ? `:L${x.loop.join(",")}` : ""}`).join(";")}${opt.have ? `|have:${opt.have.stamp}` : ""}${opt.level !== undefined ? `|level:${opt.level}` : ""}${opt.sure !== undefined ? `|sure:${opt.sure}` : ""}`;
  // (a run that already follows more than is asked is as good: the filled shape or the whole thing are extra objects of the same pass)
  const hit = runs.find((r) => r.key.startsWith(base + "|") && !r.stopped && (r.ok || !r.ended) && (!opt.filled || r.key.endsWith("|filled")) && (!wantWhole || !r.key.includes("|nowhole")));
  if (hit) return hit;
  // (the clip was built again: its old runs say nothing any more; 8 kept per clip)
  for (let i = runs.length - 1; i >= 0; i -= 1) if (runs[i].clip === clip && !runs[i].key.startsWith(stamp + "|")) runs.splice(i, 1);
  const key = `${base}|${wantWhole ? "whole" : "nowhole"}|${opt.filled ? "filled" : "plain"}`;
  const seen = new Set<number>(), waiters: { a: number; b: number; go: () => void }[] = [], ctl = new AbortController(), job = Math.random().toString(36).slice(2, 10);
  let finish: (v: boolean) => void = () => undefined;
  const run: SamRun = { key, clip, of: count, own, masks: new Map(), wholeMasks: new Map(), filledMasks: new Map(), otherMasks: new Map(), mineMasks: new Map(), scores: new Map(), wholeScores: new Map(), filledScores: new Map(),
    whole: null, part: null, partof: null, joined: false, thing: null, covers: null, fallback: 0, grid: 0, groups: [], sPerPicture: 0, frames: 0, started: performance.now(), found: () => seen.size,
    wait: (a, b) => new Promise<void>((go) => { const a2 = Math.max(0, a), b2 = Math.min(count - 1, b); let all = true; for (let i = a2; i <= b2 && all; i += 1) if (!seen.has(i)) all = false; if (all || run.ended) go(); else waiters.push({ a: a2, b: b2, go }); }),
    done: new Promise<boolean>((go) => { finish = go; }), ok: false, stopped: false, ended: false,
    cancel: () => { if (run.ended) return; ctl.abort(); void fetch(URL + "/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clip, job }), signal: AbortSignal.timeout(3000) }).catch(() => undefined); } };
  const end = (ok: boolean) => { if (run.ended) return; run.ended = true; run.ok = ok; for (const w of waiters.splice(0)) w.go(); if (!ok) { const k = runs.indexOf(run); if (k >= 0) runs.splice(k, 1); } finish(ok); };
  const tell = () => { for (let k = waiters.length - 1; k >= 0; k -= 1) { const w = waiters[k]; let all = true; for (let i = w.a; i <= w.b && all; i += 1) if (!seen.has(i)) all = false; if (all) { waiters.splice(k, 1); w.go(); } } };
  runs.push(run); { const mine = runs.filter((r) => r.clip === clip); for (const r of mine.slice(0, Math.max(0, mine.length - 8))) runs.splice(runs.indexOf(r), 1); } while (runs.length > 24) runs.shift();
  void (async () => {
    if (!(await samReady())) return end(false);
    // (Dec 6, Arthur: "I can't be losing money") the changes meter: asked BEFORE the card is called (no = the card is not called), and told
    // how long the card was kept when it answered, failed or was stopped. Nothing about the tracking itself is changed by it.
    const ticket = await mfCardStart(clip, job); if (!ticket) { console.log("[multi-frame] AI tracker: not started (no changes left for this account)"); return end(false); }
    const sent = performance.now();
    try {
      // (streamed: the reply starts at once, so Node's own 300 s "no answer" give-up can never hit; the lines come as Meta finds them)
      const r = await fetch(URL + "/track", { method: "POST", headers: { "Content-Type": "application/json" }, signal: ctl.signal,
        body: JSON.stringify({ stream: true, clip, job, layers: clip, count, own, hw, hh, whole: wantWhole, ...(split ? { split: true } : {}), ...(opt.level !== undefined ? { level: opt.level } : {}), ...(opt.sure !== undefined ? { sure: opt.sure } : {}), ...(opt.box ? { box: opt.box } : {}), mask: pack(mark), ...(opt.filled ? { filled: pack(opt.filled) } : {}), more: more.map((x) => ({ picture: x.picture, ...pack(x.mask), ...(x.kind ? { kind: x.kind } : {}), ...(x.not?.count ? { not: pack(x.not) } : {}), ...(x.loop ? { loop: x.loop } : {}) })),
          ...(opt.have ? { have: { masks: Object.fromEntries([...opt.have.masks].map(([k, m]) => [k, pack(m)])), scores: Object.fromEntries(opt.have.scores), fixed: opt.have.fixed } } : {}) }) });
      if (!r.ok || !r.body) { console.error("[multi-frame] AI tracker:", r.status, await r.text().catch(() => "")); return end(false); }
      const dec = new TextDecoder(); let buf = "", fin = false;
      type Line = { switch?: boolean; part?: Packed; partof?: Packed; grid?: number; of?: number; groups?: string[]; whole?: Packed; thing?: Packed; covers?: number; fallback?: number; k?: number; s?: number; done?: boolean; stopped?: boolean; why?: string; error?: string; frames_s?: number; track_s?: number; mask?: Packed | null; mask_score?: number; filled?: Packed | null; filled_score?: number } & Record<string, unknown>;
      const take = (j: Line) => {
        if (j.grid !== undefined) { run.story = j.story === true; run.grid = j.grid; run.groups = j.groups ?? []; run.whole = j.whole ? unpack(j.whole) : null; run.thing = j.thing ? unpack(j.thing) : null; run.covers = j.covers ?? null; run.joined = j.joined === true; run.fallback = j.fallback ?? 0; run.frames = j.frames_s ?? 0;
          if (Array.isArray(j.levels)) { run.levels = (j.levels as (Packed & { sure: number })[]).map((l) => ({ mask: unpack(l), sure: l.sure })); run.level = j.level as number; run.follows = (j.follows ?? j.level) as number; run.twins = j.twins as number; } return; }
        // (Dec 5 night) "his thing is a part of this whole thing": the lines are the WHOLE thing. When Meta followed his thing first and could not
        // keep it apart ("switch"), those first answers are dropped - every picture comes again; which part of it is his ("part" / "partof",
        // on his picture) comes when the whole thing has been followed
        if (j.switch) { run.masks.clear(); run.otherMasks.clear(); run.mineMasks.clear(); run.scores.clear(); seen.clear(); run.switched = true; return; }
        if (j.partof) { run.part = j.part ? unpack(j.part as Packed) : null; run.partof = unpack(j.partof as Packed); return; }
        if (j.k !== undefined) { const k = j.k;
          for (const [g, M, S] of [["mask", run.masks, run.scores], ["whole", run.wholeMasks, run.wholeScores], ["filled", run.filledMasks, run.filledScores], ["other", run.otherMasks, new Map<number, number>()], ["mine", run.mineMasks, new Map<number, number>()]] as const) {
            if (!(g in j)) continue; const p = j[g] as Packed | null; if (p) { const m = unpack(p); if (m.count >= 4) M.set(k, m); } S.set(k, j[`${g}_score`] as number); }
          if (j.s) run.sPerPicture = j.s; seen.add(k); tell(); return; }
        if (j.done) { fin = true; console.log(`[multi-frame] AI tracker: found on ${run.masks.size} of ${count} in ${((performance.now() - run.started) / 1000).toFixed(1)} s (frames ${j.frames_s} s, tracking ${j.track_s} s, one pass: ${run.groups.join(" + ")})${run.whole ? `, the whole thing ${run.whole.count} px for his ${mark.count}` : ""}${run.thing ? `, the thing ${run.thing.count} px for his ${mark.count}, his paint covers ${Math.round((run.covers ?? 0) * 100)}% of it${run.fallback ? `, ${run.fallback} piece(s) not a thing of the picture: his own paint` : ""}` : ""}`); return; }
        if (j.stopped) { run.stopped = true; console.log(`[multi-frame] AI tracker: stopped after ${seen.size} of ${count} pictures (${j.why === "newer" ? "a newer mark on this clip" : j.why ?? "cancelled"})`); return; }
        if (j.error) console.error("[multi-frame] AI tracker:", j.error);
      };
      for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) {
        buf += dec.decode(chunk, { stream: true }); let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) { const line = buf.slice(0, nl); buf = buf.slice(nl + 1); if (line.trim()) take(JSON.parse(line) as Line); }
      }
      if (buf.trim()) take(JSON.parse(buf) as Line);
      end(fin && !run.stopped);
    } catch (e) { if (!ctl.signal.aborted) console.error("[multi-frame] AI tracker failed:", e); else console.log("[multi-frame] AI tracker: stopped (the asker is gone)"); run.stopped = ctl.signal.aborted; end(false); }
    finally { void mfCardEnd(ticket, (performance.now() - sent) / 1000); }
  })();
  return run;
}

/** (the changes meter) is an answer of the card for pictures inside this folder still in memory, or on its way? Then a change that was found
 *  can be finished without asking the card again. */
export const samHas = (dir: string): boolean => runs.some((r) => r.clip.startsWith(dir) && !r.stopped && (r.ok || !r.ended));

/** how far the newest run of this clip (layers folder) is: for the page's counter ("Finding it… 64 of 242") */
export function samProgress(layers: string): { found: number; of: number; sPerPicture: number; done: boolean } | null {
  const r = [...runs].reverse().find((x) => x.clip === layers); return r ? { found: r.found(), of: r.of, sPerPicture: r.sPerPicture, done: r.ended } : null;
}

/** the thing he marked on picture `own` (a half-size mask), found on every picture. more = his corrections on other pictures. null = no tracker / it failed */
export async function samTrack(file: (i: number) => string, count: number, own: number, mark: HalfMask, hw: number, hh: number, more: { picture: number; mask: HalfMask }[] = []): Promise<Map<number, HalfMask> | null> {
  const run = samRun(file, count, own, mark, hw, hh, { more }); return (await run.done) ? run.masks : null;
}

/** (Dec 4) whole = true: the WHOLE thing his mark is on (picked by the model on his picture) is followed; it is handed back as `whole`.
 *  (Dec 4 one pass: read from the same run as samTrack - the whole thing is one more object of that pass) */
export async function samAsk(file: (i: number) => string, count: number, own: number, mark: HalfMask, hw: number, hh: number, more: { picture: number; mask: HalfMask }[], whole: boolean, box?: [number, number, number, number]): Promise<{ masks: Map<number, HalfMask>; whole: HalfMask | null; scores: Map<number, number> } | null> {
  const run = samRun(file, count, own, mark, hw, hh, { more, ...(box ? { box } : {}) }); if (!(await run.done)) return null;
  return whole && run.whole && run.groups.includes("whole") ? { masks: run.wholeMasks, whole: run.whole, scores: run.wholeScores } : { masks: run.masks, whole: null, scores: run.scores };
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
  // (Dec 5, Arthur: "a hat on a spinning figure... it's moving a lot, it's not going to look right") the drawing also GROWS and SHRINKS with
  // the thing (it comes closer, goes away): the square root of its area against his picture, smoothed; kept as it was while the thing is cut
  // by the picture's edge (then its area says nothing about its size).
  const area = (m: HalfMask) => m.count || 1, a0 = area(m0), cut = (m: HalfMask) => m.x0 <= 0 || m.y0 <= 0;
  for (const dir of [1, -1]) {
    let prev = th0, sz = 1;
    for (let i = own + dir; masks.has(i); i += dir) {
      const m = masks.get(i)!, p = pose(m); let th = p.th; while (th - prev > Math.PI / 2) th -= Math.PI; while (th - prev < -Math.PI / 2) th += Math.PI; prev = th;   // (the axis has no head: the one nearest the last picture)
      if (!cut(m)) sz = 0.6 * sz + 0.4 * Math.max(0.25, Math.min(4, Math.sqrt(area(m) / a0)));
      const e = ends(m, p.cx, p.cy, th), d = th - th0, c = Math.cos(d), s = Math.sin(d), nx = e.hiX + sz * (c * ox - s * oy), ny = e.hiY + sz * (s * ox + c * oy);
      rows.push([i, Math.round(2 * (nx - ax)), Math.round(2 * (ny - ay)), Math.round(((d * 180) / Math.PI) * 10) / 10, Math.round(sz * 100) / 100]);
    }
  }
  return rows.sort((a, b) => a[0] - b[0]);
}

/** (read ahead, when Multi-Frame is turned on) the AI tracker makes the clip's pictures ready, so his first change does not wait for them */
/** (Dec 5, Fable's speed design) he is working in Multi-Frame: the tracker keeps the rented card awake (only when switched on there) */
export async function samAlive(): Promise<void> {
  try { await fetch(URL + "/alive", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5000), body: "{}" }); } catch { /* (never in the way) */ }
}
export async function samPrepare(file: (i: number) => string, count: number, hw: number, hh: number): Promise<void> {
  if (!(await samReady())) return;
  try { await fetch(URL + "/prepare", { method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(5 * 60_000), body: JSON.stringify({ layers: dirname(file(0)), count, hw, hh }) }); } catch { /* made when it is first needed */ }
}

/** (Dec 4, Arthur's excavator: a tiny rub-out on its big yellow body was "found" on 119 of 360 pictures - a scratch is no thing to follow)
 *  is his mark only a PART of something bigger? Its own colour goes on past the edge of his mark (a scratch on a body), instead of stopping
 *  at an outline or the paper (a whole cup, a whole window he filled). 0..1 = the share of his mark's edge where it goes on. */
export function partOf(p: Half, mark: HalfMask): number {
  const W = p.w, H = p.h, on: number[] = [], at = (x: number, y: number) => x >= 0 && y >= 0 && x < mark.w && y < mark.h && mark.m[y * mark.w + x] === 1;
  for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) if (mark.m[y * mark.w + x]) { const X = mark.x0 + x, Y = mark.y0 + y; if (X >= 0 && Y >= 0 && X < W && Y < H) on.push(Y * W + X); }
  if (on.length < 12) return 0;
  const cs = [0, 1, 2].map((c) => { const v = on.map((q) => p.rgb[3 * q + c]).sort((a, b) => a - b); return v[v.length >> 1]; });
  if (cs[0] + cs[1] + cs[2] > 700) return 0;
  const like = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const q = 3 * (Y * W + X); return Math.abs(p.rgb[q] - cs[0]) + Math.abs(p.rgb[q + 1] - cs[1]) + Math.abs(p.rgb[q + 2] - cs[2]) < 70; };
  let edge = 0, goes = 0;
  for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) { if (!mark.m[y * mark.w + x]) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (at(x + dx, y + dy)) continue; edge += 1; if (like(mark.x0 + x + 2 * dx, mark.y0 + y + 2 * dy)) goes += 1; } }
  return edge ? goes / edge : 0;
}

/** (Dec 4) his small change rides on the tracked thing: on every picture it is looked for INSIDE that thing only (near where it was one
 *  picture before, and at its place in the thing's box), by how the THING looks round it (not what is behind it) - its place, its size and
 *  its turn (an excavator's boom swings). After a camera cut it is looked for over the whole thing. A picture where it does not look like
 *  itself is left out (said "not sure"), never guessed. poses: where it went (half pixels from where it was), size, turn in degrees. */
export async function rideMark(read: (i: number) => Promise<Half>, count: number, own: number, things: Map<number, HalfMask>, mark: HalfMask, poses?: Map<number, { cx: number; cy: number; s: number; a: number }>): Promise<Map<number, HalfMask>> {
  const box = (m: HalfMask) => { let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { x0: m.x0 + x0, y0: m.y0 + y0, x1: m.x0 + x1, y1: m.y0 + y1 }; };
  const t0 = things.get(own), out = new Map<number, HalfMask>([[own, mark]]); if (!t0) return out;
  const P0 = await read(own), W = P0.w, H = P0.h, b0 = box(t0), mcx = mark.x0 + mark.w / 2, mcy = mark.y0 + mark.h / 2;
  const pad = Math.max(6, Math.round(0.6 * Math.max(mark.w, mark.h))), half = Math.max(mark.w, mark.h) / 2 + pad;
  const inT = (t: HalfMask, X: number, Y: number) => { const x = X - t.x0, y = Y - t.y0; return x >= 0 && y >= 0 && x < t.w && y < t.h && t.m[y * t.w + x] === 1; };
  // (how the thing looks round his mark, on his picture: up to ~700 points, only on the thing)
  const all: number[] = [], on: number[] = []; const step = Math.max(1, Math.round((2 * half) / 26));
  for (let oy = -half; oy <= half; oy += step) for (let ox = -half; ox <= half; ox += step) { const X = Math.round(mcx + ox), Y = Math.round(mcy + oy); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = 3 * (Y * W + X), row = [ox, oy, P0.rgb[q], P0.rgb[q + 1], P0.rgb[q + 2]]; all.push(...row); if (inT(t0, X, Y)) on.push(...row); }
  const pts = on.length >= 100 ? on : all; if (pts.length < 100) return out;
  const few = pts.filter((_, j) => Math.floor(j / 5) % 4 === 0);
  const cost = (P: Half, cx: number, cy: number, s: number, a: number, ps = pts) => { const c = Math.cos(a) * s, n = Math.sin(a) * s; let d = 0, k = 0; for (let j = 0; j < ps.length; j += 5) { const X = Math.round(cx + c * ps[j] - n * ps[j + 1]), Y = Math.round(cy + n * ps[j] + c * ps[j + 1]); k += 1; if (X < 0 || Y < 0 || X >= P.w || Y >= P.h) { d += 255; continue; } const q = 3 * (Y * P.w + X); d += (Math.abs(P.rgb[q] - ps[j + 2]) + Math.abs(P.rgb[q + 1] - ps[j + 3]) + Math.abs(P.rgb[q + 2] - ps[j + 4])) / 3; } return d / k; };
  const onThing = (t: HalfMask, x: number, y: number) => { for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) if (inT(t, Math.round(x) + dx, Math.round(y) + dy)) return true; return false; };
  const place = (t: HalfMask, cx: number, cy: number, s: number, a: number): HalfMask => { const R = Math.ceil(Math.hypot(mark.w, mark.h) * s / 2) + 1, w = 2 * R + 1, x0 = Math.round(cx) - R, y0 = Math.round(cy) - R, m = new Uint8Array(w * w), c0 = Math.cos(-a) / s, n0 = Math.sin(-a) / s; let c = 0;
    for (let y = 0; y < w; y += 1) for (let x = 0; x < w; x += 1) { const dx = x0 + x - cx, dy = y0 + y - cy, u = Math.floor(mark.w / 2 + c0 * dx - n0 * dy), v = Math.floor(mark.h / 2 + n0 * dx + c0 * dy); if (u < 0 || v < 0 || u >= mark.w || v >= mark.h || !mark.m[v * mark.w + u]) continue; if (!onThing(t, x0 + x, y0 + y)) continue; m[y * w + x] = 1; c += 1; }
    return { x0, y0, w, h: w, m, count: c }; };
  type Pose = { c: number; cx: number; cy: number; s: number; a: number };
  const D = Math.PI / 180;
  for (const dir of [1, -1]) {
    let prev: Pose = { c: 0, cx: mcx, cy: mcy, s: 1, a: 0 }, last: Half = P0, trust = true, since = 0;
    for (let i = own + dir; i >= 0 && i < count; i += dir) {
      const t = things.get(i); if (!t) { trust = false; continue; }
      const P = await read(i), b = box(t), sw = (b.x1 - b.x0 + 1) / (b0.x1 - b0.x0 + 1), sh = (b.y1 - b.y0 + 1) / (b0.y1 - b0.y0 + 1), sb = Math.sqrt(sw * sh);
      // (a camera CUT: almost the whole picture changed from the last one - where it was before says nothing any more)
      { let d = 0, k = 0; for (let q = 0; q < W * H; q += 97) { d += Math.abs(P.rgb[3 * q] - last.rgb[3 * q]) + Math.abs(P.rgb[3 * q + 1] - last.rgb[3 * q + 1]) + Math.abs(P.rgb[3 * q + 2] - last.rgb[3 * q + 2]); k += 3; } if (d / k > 35) trust = false; }
      last = P;
      let best: Pose = { c: Infinity, cx: 0, cy: 0, s: 1, a: 0 };
      if (!trust && (since += 1) % 6 !== 1) continue;   // (lost after a cut: looked for over the whole thing every 6th picture, not guessed)
      for (const g of trust ? [prev, { c: 0, cx: b.x0 + (mcx - b0.x0) * sw, cy: b.y0 + (mcy - b0.y0) * sh, s: sb, a: prev.a }] : []) {
        const r = Math.max(4, Math.round(0.6 * half * g.s));
        for (const a of [g.a - 8 * D, g.a - 4 * D, g.a, g.a + 4 * D, g.a + 8 * D]) for (const s of [g.s * 0.93, g.s, g.s * 1.07]) for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) { const x = g.cx + dx, y = g.cy + dy; if (!onThing(t, x, y)) continue; const c = cost(P, x, y, s, a, few); if (c < best.c) best = { c, cx: x, cy: y, s, a }; }
      }
      // (Dec 4, his excavator: the camera cuts to a new shot, three times bigger) not found near where it was: looked for once over the whole thing
      if (!trust || (best.c > 40 && (out.has(i - dir) || (i - own) % 12 === 0))) {
        const stp = Math.max(2, Math.round(Math.min(b.x1 - b.x0, b.y1 - b.y0) / 40)); let wide: Pose = { c: Infinity, cx: 0, cy: 0, s: 1, a: 0 };
        for (let f = 0.6; f <= 1.45; f *= 1.15) { const s = sb * f, k = Math.max(stp, Math.round(2 * s)); for (let a = -60 * D; a <= 60.1 * D; a += 12 * D) for (let y = b.y0; y <= b.y1; y += k) for (let x = b.x0; x <= b.x1; x += k) { if (!inT(t, x, y)) continue; const c = cost(P, x, y, s, a, few); if (c < wide.c) wide = { c, cx: x, cy: y, s, a }; } }
        // (only when it is clearly THERE: on a plain yellow boom every place looks alike - then "not sure", and his one drag of the box fixes it)
        if (wide.c < best.c) { let other = Infinity; const far = Math.max(6, 0.5 * half * wide.s);
          for (let f = 0.6; f <= 1.45; f *= 1.15) { const s = sb * f, k = Math.max(stp, Math.round(2 * s)); for (let a = -60 * D; a <= 60.1 * D; a += 12 * D) for (let y = b.y0; y <= b.y1; y += k) for (let x = b.x0; x <= b.x1; x += k) { if (Math.hypot(x - wide.cx, y - wide.cy) < far || !inT(t, x, y)) continue; const c = cost(P, x, y, s, a, few); if (c < other) other = c; } }
          (globalThis as { RIDE_DEBUG?: unknown[] }).RIDE_DEBUG?.push({ i, wide: Math.round(wide.c), other: Math.round(other) });
          // (or two ways agree: where it looks like itself, and the same place in the thing's outline as on his picture - the fender after the cut)
          let g: Pose = { c: Infinity, cx: 0, cy: 0, s: 1, a: 0 }; { const gx = b.x0 + (mcx - b0.x0) * sw, gy = b.y0 + (mcy - b0.y0) * sh, r = Math.max(4, Math.round(0.6 * half * sb));
            for (const a of [-8 * D, -4 * D, 0, 4 * D, 8 * D]) for (const s of [sb * 0.93, sb, sb * 1.07]) for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) { const x = gx + dx, y = gy + dy; if (!onThing(t, x, y)) continue; const c = cost(P, x, y, s, a, few); if (c < g.c) g = { c, cx: x, cy: y, s, a }; } }
          const agree = g.c < 25 && Math.hypot(g.cx - wide.cx, g.cy - wide.cy) < Math.max(6, 0.06 * Math.max(b.x1 - b.x0, b.y1 - b.y0));
          (globalThis as { RIDE_DEBUG?: unknown[] }).RIDE_DEBUG?.push({ i, guess: Math.round(g.c), agree });
          best = wide.c < 25 && other > 1.5 * wide.c + 5 ? wide : agree ? g : { ...best, c: Infinity }; }
      }
      if (best.c === Infinity) continue;
      // (finer, with every point)
      best = { ...best, c: cost(P, best.cx, best.cy, best.s, best.a) };
      for (let round = 0; round < 2; round += 1) { const b2 = best; for (const a of [b2.a - 2 * D, b2.a, b2.a + 2 * D]) for (const s of [b2.s * 0.97, b2.s, b2.s * 1.03]) for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const c = cost(P, b2.cx + dx, b2.cy + dy, s, a); if (c < best.c) best = { c, cx: b2.cx + dx, cy: b2.cy + dy, s, a }; } }
      (globalThis as { RIDE_DEBUG?: unknown[] }).RIDE_DEBUG?.push({ i, ...best, box: b, sb });
      if (best.c > 45) continue;   // (it does not look like the place he changed: not sure)
      prev = best; trust = true; since = 0; poses?.set(i, { cx: best.cx - mcx, cy: best.cy - mcy, s: best.s, a: best.a / D }); const m = place(t, best.cx, best.cy, best.s, best.a); if (m.count >= 4) out.set(i, m);
    }
  }
  return out;
}
