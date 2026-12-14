// (Nov 29 21:45) The piece map on the server: the thing followed over a version's pictures once (pieceTrack.ts), kept for the
// next look (the blue boxes, then putting the change on) so it is never worked out twice. Server only (sharp).
import { Worker } from "node:worker_threads";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { cpus } from "node:os";
import { looksLike, remember, trackThingFlow, type Memory } from "./flowTrack.ts";
import { partFromDrag, partOnFrame, partOnOwn, type PartModel } from "./partPlace.ts";
import { labelFollow, paletteOf, thingOwn, thingUnder } from "./labelTrack.ts";
import { brainOf, brainRun, mapsOf, type Brain } from "./graphTrack.ts";
import { jumpMapOf, jumpRun, stillRun, thingOf, type JumpFact, type JumpMap } from "./jumpTrack.ts";
import { twinRun, twinsOf } from "./twinTrack.ts";
import { cleanOf } from "./bodyGuide.ts";
import { goneStill } from "./goneStill.ts";
import { cameraOf, moves, slideMask, stillHalf, stillSeen } from "./cameraShift.ts";
import { paintDecides } from "./paintDecides.ts";
import { climbSure, inside, partOf, rideMark, samPrepare, samReady, samRun, type SamRun } from "./samTrack.ts";
import { finishAll } from "./finishThing.ts";
import { figureCands } from "./changeMap.ts";
import { partInThing } from "./partInThing.ts";
import { halfThick, throughLines, trimThin } from "./throughLines.ts";
import { headThing } from "./headPart.ts";
import { manThing } from "./manPart.ts";
import { betterFrame, seatsOf } from "./betterFrame.ts";
import { atEdge, liftOff, middles, thingColours, type Place, type PlaceHere, type Whole } from "./movePlace.ts";
import { bodyMasks, bodySet, bodyThing, type BodyThing } from "./bodyPart.ts";
import { limbFollow, limbFromMask, limbOnOwn, limbPlace, limbUnder, type LimbModel } from "./limbTrack.ts";
import { byOwnShape, fillInside, findByMakeup, makeupOf, segment, stillBehind, thingOnOwn, trackThing, midOf, type Half, type HalfMask, type Makeup, type Seg, type Still } from "./pieceTrack.ts";
import { firstThis, keep } from "./keep.ts";
import { strokeOf, thingAgain, thingTracked, withChoice } from "./thingTrack.ts";

// (Nov 29 22:30, "finding takes at most 5 seconds") the frames are cut into their pieces on a few helper threads, ahead of the
// following: the very same code (segment), only side by side. A helper that fails: cut right here as before - never another answer.
const SEG_SRC = `
const { parentPort } = require("node:worker_threads");
const segmentFn = ${segment.toString()};
parentPort.on("message", (m) => {
  try { const s = segmentFn({ w: m.w, h: m.h, rgb: m.rgb }); parentPort.postMessage({ id: m.id, s }, [s.lab.buffer, s.cnt.buffer, s.r.buffer, s.g.buffer, s.b.buffer]); }
  catch (e) { parentPort.postMessage({ id: m.id, error: String(e) }); }
});
`;
function segPool(size = Math.max(1, Math.min(3, cpus().length - 2))) {
  const workers: Worker[] = [], waiting = new Map<number, (s: Seg | null) => void>(); let next = 0, id = 0, broken = false;
  try { for (let k = 0; k < size; k += 1) { const w = new Worker(SEG_SRC, { eval: true }); w.on("message", (m: { id: number; s?: Seg }) => { const p = waiting.get(m.id); if (p) { waiting.delete(m.id); p(m.s ?? null); } }); const fail = () => { broken = true; for (const p of waiting.values()) p(null); waiting.clear(); }; w.on("error", fail); w.on("exit", fail); workers.push(w); } } catch { broken = true; }
  const seg = async (f: Half): Promise<Seg> => {
    if (!broken && workers.length) { const s = await new Promise<Seg | null>((resolve) => { const k = id++; waiting.set(k, resolve); try { workers[next++ % workers.length].postMessage({ id: k, w: f.w, h: f.h, rgb: f.rgb.slice() }); } catch { waiting.delete(k); resolve(null); } }); if (s && s.lab.length === f.w * f.h) return s; }
    return segment(f);
  };
  const close = () => { for (const w of workers) void w.terminate(); workers.length = 0; for (const p of waiting.values()) p(null); waiting.clear(); };
  return { seg, close };
}

export type TrackSeed = { own: number; x: number; y: number; w: number; h: number; bits: string; /** (Dec 6, the one path, thingTrack.ts) which of Meta's levels he chose with Smaller / Bigger (not said: Meta's surest); only what he painted of the thing; lines of its own ink that run through it stay */ level?: number; part?: boolean; behind?: boolean; /** (Dec 3) he rubbed it out: it goes */ gone?: boolean; /** (movePlace.ts) it is moved, made bigger or turned: a head is told by the head helper first */ moved?: boolean };
export type Tracked = { /** (movePlace.ts) the thing whole, as it is on his frame: for frames where a part of it lies outside the picture */ whole?: Promise<Whole | null>; colours?: Promise<Float32Array | null>; look?: Promise<{ x: number; y: number; w: number; h: number; data: Uint8Array } | null>; seats?: () => Promise<Map<number, [number, number]> | null>; /** (movePlace.ts) where the thing's middle is on every frame, how far it is turned and how much bigger it is against his frame, and whether someone stands in front of it */ mids?: Map<number, [number, number]>; turns?: Map<number, number>; bigs?: Map<number, number>; under?: boolean; /** painted as a black line or black shape (isInk) */ ink?: boolean; /** (Dec 3) a still thing that goes: the place it stands on, on the frames where it stands there */ gone?: Map<number, HalfMask>; /** (Dec 2) the jump tracker + the judge: what the one answer is made from */ way?: string; /** (Dec 2) it is a part of a body: an arm, a leg, the body line */ body?: BodyThing; jump?: { map: JumpMap; facts: JumpFact[]; old: Map<number, HalfMask>; still: boolean; /** it has look-alikes: followed together with them, by movement */ twins?: ReturnType<typeof twinsOf>; w: number; h: number }; graph?: { brain: Brain; inStroke: (x: number, y: number) => boolean }; label?: { pal: Uint8Array; dark: boolean }; limb?: LimbModel; part?: { model: PartModel; wholes: Map<number, HalfMask>; tips: Map<number, number>; w: number; h: number }; masks: Map<number, HalfMask>; lost: Set<number>; mid: number; mk?: Makeup; memory?: Memory; unsure?: Set<number>; still?: Promise<Still | null>; /** (Dec 4, cameraShift.ts) the camera on every picture from his picture (full pixels): the clean place slides along */ cam?: ({ x: number; y: number; fit: number } | null)[]; wait?: (a: number, b: number) => Promise<void>; done?: Promise<void>; live?: (i: number) => HalfMask | null; /** (Dec 4) the AI tracker: what was asked, and the facts he gave on other frames (his drags) */ ai?: AiAsk };
type SharpLike = (input: string) => { metadata(): Promise<{ width?: number; height?: number }>; flatten(o: { background: string }): { resize(w: number, h: number, o: object): { raw(): { toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> } } } };

const kept = keep("old tracks", () => [] as { key: string; value: Promise<Tracked | null> }[]);

/** his change on his frame, as a test of a half-size pixel: any of its 4 full pixels changed */
function seedTest(seed: TrackSeed): (x: number, y: number) => boolean {
  const bytes = Buffer.from(seed.bits, "base64");
  const at = (X: number, Y: number) => { const x = X - seed.x, y = Y - seed.y; if (x < 0 || y < 0 || x >= seed.w || y >= seed.h) return false; const i = y * seed.w + x; return (bytes[i >> 3] & (128 >> (i & 7))) !== 0; };
  return (x, y) => at(2 * x, 2 * y) || at(2 * x + 1, 2 * y) || at(2 * x, 2 * y + 1) || at(2 * x + 1, 2 * y + 1);
}

/** (Dec 1) his MARK on another frame: what he painted over (paint) or rubbed off (rub) there, 1 bit a picture pixel */
export type TrackMark = { kind: "paint" | "rub"; x: number; y: number; w: number; h: number; bits: string };
function markTest(mk: TrackMark): (x: number, y: number) => boolean { return seedTest({ own: 0, x: mk.x, y: mk.y, w: mk.w, h: mk.h, bits: mk.bits }); }

function trackOld(sharp: SharpLike, file: (i: number) => string, count: number, seed: TrackSeed, readSeen: (i: number) => Promise<{ width: number; height: number; data: Uint8ClampedArray | Uint8Array }>): Promise<Tracked | null> {
  const key = `${file(0)}|${seed.own}|${seed.x},${seed.y},${seed.w},${seed.h}|${seed.bits.length}|${seed.bits.slice(0, 64)}|${seed.bits.slice(-64)}`;
  const hit = kept.find((k) => k.key === key); if (hit) return hit.value;
  const value = (async (): Promise<Tracked | null> => {
    const meta = await sharp(file(seed.own)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2);
    const halves = new Map<number, Promise<Half>>();
    const read = (i: number) => sharp(file(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "linear", fit: "fill" }).raw().toBuffer({ resolveWithObject: true }).then((r) => {
      const n = r.info.width * r.info.height, rgb = new Uint8Array(n * 3), ch = r.info.channels;
      for (let q = 0; q < n; q += 1) { rgb[q * 3] = r.data[q * ch]; rgb[q * 3 + 1] = r.data[q * ch + 1]; rgb[q * 3 + 2] = r.data[q * ch + 2]; }
      return { w: r.info.width, h: r.info.height, rgb } as Half;
    });
    // (read a few pictures ahead of each of the two ways it goes; a picture gone past is not read again; the newest 40 are kept)
    const asked = new Set<number>();
    const load = (i: number) => {
      for (let k = -6; k <= 6; k += 1) { const j = i + k; if (j >= 0 && j < count && !asked.has(j)) { asked.add(j); halves.set(j, read(j)); } }
      if (!halves.has(i)) halves.set(i, read(i));
      const got = halves.get(i)!;
      if (halves.size > 40) for (const j of halves.keys()) { if (halves.size <= 40) break; if (Math.abs(j - i) > 8) halves.delete(j); }
      return got;
    };
    const own = await load(seed.own), seg = segment(own);
    // (Dec 2) his stroke on BLACK LINES that are part of a drawing - a stick figure's arm, hand, head, leg: the limb follower
    // (limbTrack.ts) reads the ink as lines and follows that stretch of line from its own end on every frame
    // (Dec 2) THE THING AND THE REST (labelTrack.ts): his stroke is a PART of more drawing of its own kind - an arm on a figure (solid
    // or blurred), a head on a horse. The thing and the rest it hangs on are followed together and compete for every pixel.
    const pal = paletteOf(own, seg), lab = thingOwn(own, pal, seedTest(seed));
    if (process.env.MF_DEBUG) console.log("trackOn way", { label: lab ? { part: lab.part, dark: lab.dark, n: lab.mask.count } : null });
    // (Dec 2, THE BRAIN - graphTrack.ts) a PART of a line drawing (an arm, a hand, a leg, the head, an extra hand): every frame read
    // by itself into a map of its lines (kept for this animation), his stroke made an address, and the thing found on ALL frames at
    // once - every other limb followed too, so a line can be only one thing, and where his is gone it is NOT THERE
    // (only a LINE-like thing - about as thick as a drawn line, not a solid shape like a dolphin or a head)
    const lineLike = lab ? lab.mask.count / Math.max(1, Math.hypot(lab.mask.w, lab.mask.h)) < 20 : false;
    // (a frame that is a quarter dark paint - a tank, a night - is no line drawing: reading its "lines" gave a giant circle, and took 26 s)
    let inky = 0; for (let q = 0; q < own.w * own.h; q += 5) { const r = own.rgb[q * 3], g = own.rgb[q * 3 + 1], b = own.rgb[q * 3 + 2]; if (r + g + b < 480 && Math.max(r, g, b) - Math.min(r, g, b) < 60) inky += 5; }
    if (lab?.part && lab.dark && lineLike && inky < 0.12 * own.w * own.h && !process.env.MF_NO_BRAIN) {
      const readAll = async (i: number) => { const r = await sharp(file(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "linear", fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
        const n = r.info.width * r.info.height, rgb = new Uint8Array(n * 3), ch = r.info.channels; for (let q = 0; q < n; q += 1) { rgb[q * 3] = r.data[q * ch]; rgb[q * 3 + 1] = r.data[q * ch + 1]; rgb[q * 3 + 2] = r.data[q * ch + 2]; } return { w: r.info.width, h: r.info.height, rgb } as Half; };
      const maps = await mapsOf(file(0), count, readAll);
      const inS = seedTest(seed), brain = brainOf(maps, seed.own, inS);
      if (brain) {
        const res = brainRun(brain, inS), om = res.masks.get(seed.own) ?? lab.mask;
        res.masks.set(seed.own, om); res.lost.delete(seed.own); res.unsure.delete(seed.own);
        const out: Tracked = { graph: { brain, inStroke: inS }, masks: res.masks, lost: res.lost, unsure: res.unsure, mid: midOf(own, om), mk: makeupOf(own, seg, om), wait: async () => undefined, done: Promise.resolve() };
        out.live = (i: number) => out.masks.get(i) ?? null;
        Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() {
          const p = (async () => { const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8));
            const frames = await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: out.masks.get(i) ?? null }))); return stillBehind(frames); })();
          Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
        if (process.env.MF_DEBUG) console.log("trackOn way: brain", { found: res.masks.size, lost: res.lost.size, unsure: res.unsure.size, ad: brain.ad });
        return out;
      }
    }
    if (lab?.part && lab.dark) {
      const om = lab.mask, masks = new Map<number, HalfMask>([[seed.own, om]]), lost = new Set<number>(), unsureLive = new Set<number>();
      let lo = seed.own, hi = seed.own, finished = false; const waiters: { a: number; b: number; go: () => void }[] = [];
      const tell = () => { for (let t = waiters.length - 1; t >= 0; t -= 1) if (finished || (lo <= waiters[t].a && hi >= waiters[t].b)) waiters.splice(t, 1)[0].go(); };
      const out: Tracked = { label: { pal, dark: lab.dark }, masks, lost, mid: midOf(own, om), mk: makeupOf(own, seg, om), unsure: unsureLive,
        wait: (a2: number, b2: number) => new Promise<void>((go) => { const a3 = Math.max(0, a2), b3 = Math.min(count - 1, b2); if (finished || (lo <= a3 && hi >= b3)) go(); else waiters.push({ a: a3, b: b3, go }); }) };
      const done = new Set<number>([seed.own]);
      const reached = () => { while (done.has(lo - 1)) lo -= 1; while (done.has(hi + 1)) hi += 1; tell(); };
      const all = labelFollow(load, seed.own, om, pal, 0, count - 1, (i, m) => { if (m) { masks.set(i, m); lost.delete(i); unsureLive.delete(i); } done.add(i); reached(); })
        .then((tr) => { for (const i of tr.lost) { lost.add(i); masks.delete(i); } for (const i of tr.unsure) { unsureLive.add(i); masks.delete(i); } for (const [i, m] of tr.masks) masks.set(i, m); })
        .then(() => undefined, () => undefined).then(() => { finished = true; lo = 0; hi = count - 1; halves.clear(); tell(); });
      out.done = all; out.live = (i: number) => masks.get(i) ?? null;
      Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() {
        const p = (async () => { await all; const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8));
          const frames = await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: masks.get(i) ?? null }))); return stillBehind(frames); })();
        Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
      return out;
    }
    const limb = limbOnOwn(own, seedTest(seed), seg);
    if (limb) {
      const om = limb.mask, masks = new Map<number, HalfMask>([[seed.own, om]]), lost = new Set<number>(), unsureLive = new Set<number>();
      let lo = seed.own, hi = seed.own, finished = false; const waiters: { a: number; b: number; go: () => void }[] = [];
      const tell = () => { for (let t = waiters.length - 1; t >= 0; t -= 1) if (finished || (lo <= waiters[t].a && hi >= waiters[t].b)) waiters.splice(t, 1)[0].go(); };
      const out: Tracked = { limb: limb.model, masks, lost, mid: midOf(own, om), mk: makeupOf(own, seg, om), unsure: unsureLive,
        wait: (a2: number, b2: number) => new Promise<void>((go) => { const a3 = Math.max(0, a2), b3 = Math.min(count - 1, b2); if (finished || (lo <= a3 && hi >= b3)) go(); else waiters.push({ a: a3, b: b3, go }); }) };
      // (frames are reached outwards from his, both ways at once: "reached" = everything between is known)
      const done = new Set<number>([seed.own]);
      const reached = () => { while (done.has(lo - 1)) lo -= 1; while (done.has(hi + 1)) hi += 1; tell(); };
      const all = limbFollow(load, seed.own, limb.model, 0, count - 1, (i, m) => { if (m) { masks.set(i, m); lost.delete(i); unsureLive.delete(i); } done.add(i); reached(); })
        .then((tr) => { for (const i of tr.lost) { lost.add(i); masks.delete(i); } for (const i of tr.unsure) { unsureLive.add(i); masks.delete(i); } for (const [i, m] of tr.masks) masks.set(i, m); })
        .then(() => undefined, () => undefined).then(() => { finished = true; lo = 0; hi = count - 1; halves.clear(); tell(); });
      out.done = all; out.live = (i: number) => masks.get(i) ?? null;
      Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() {
        const p = (async () => { await all; const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8));
          const frames = await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: masks.get(i) ?? null }))); return stillBehind(frames); })();
        Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
      return out;
    }
    // (SPEC-0034, 18:22) his stroke is a PART of one whole piece (the dragon's tail on the dragon): the part is a PLACE on that whole,
    // found again from each frame's own shape (partPlace.ts) - not a colour patch, not a chain of its own guesses
    const pmodel = partOnOwn(own, seg, seedTest(seed));
    const om = pmodel ? pmodel.part : thingOnOwn(own, seg, seedTest(seed));
    if (!om) return null;
    // (Nov 30) THE BRAIN (flowTrack.ts): the thing is carried on by how it moves, outwards from his frame both ways at once. A
    // frame is cut into its pieces only where the thing was gone and has to be known again. What is asked for (the frames near
    // his, for the first blue boxes) is answered as soon as THOSE frames are reached - the rest goes on meanwhile.
    const mk = makeupOf(own, seg, om), masks = new Map<number, HalfMask>([[seed.own, om]]), lost = new Set<number>();
    let lo = seed.own, hi = seed.own, finished = false; const waiters: { a: number; b: number; go: () => void }[] = [];
    const tell = () => { for (let t = waiters.length - 1; t >= 0; t -= 1) if (finished || (lo <= waiters[t].a && hi >= waiters[t].b)) waiters.splice(t, 1)[0].go(); };
    const unsureLive = new Set<number>();
    const out: Tracked = { masks, lost, mid: midOf(own, om), mk, memory: remember(own, om), unsure: unsureLive,
      wait: (a2: number, b2: number) => new Promise<void>((go) => { const a3 = Math.max(0, a2), b3 = Math.min(count - 1, b2); if (finished || (lo <= a3 && hi >= b3)) go(); else waiters.push({ a: a3, b: b3, go }); }) };
    const reached = (i: number) => { if (i < lo) lo = i; if (i > hi) hi = i; if (i === 0) lo = 0; if (i === count - 1) hi = count - 1; tell(); };
    const all = (pmodel
      ? (() => {
          // the brain follows the WHOLE thing; each frame's part is rebuilt from that frame's whole (the tip nearest where it was going)
          const near = new Map<number, { whole: HalfMask; tip: number }>([[seed.own, { whole: pmodel.whole, tip: pmodel.tip }]]);
          const wholes = new Map<number, HalfMask>([[seed.own, pmodel.whole]]), tips = new Map<number, number>([[seed.own, pmodel.tip]]);
          out.part = { model: pmodel, wholes, tips, w: own.w, h: own.h };
          // (the part must LOOK like his part - its own colours and marks: the other end of the body, a head where he painted a tail, is
          // never taken; such a frame is "not sure" and left alone)
          // (a finer look: how its colours are mixed, 4x4x4 shades - a head with a dark nose and eye is not a tail of the same fur)
          const mix = (F: Half, m: HalfMask) => { const hst = new Float64Array(64); let n = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const q = ((m.y0 + y) * F.w + m.x0 + x) * 3; hst[((F.rgb[q] >> 6) << 4) | ((F.rgb[q + 1] >> 6) << 2) | (F.rgb[q + 2] >> 6)] += 1; n += 1; } if (n) for (let k = 0; k < 64; k += 1) hst[k] /= n; return hst; };
          const mix0 = mix(own, pmodel.part), same = (a: Float64Array, b: Float64Array) => { let s2 = 0; for (let k = 0; k < 64; k += 1) s2 += Math.min(a[k], b[k]); return s2; };
          const partFor = (i: number, whole: HalfMask | null, F?: Half) => {
            if (i === seed.own) return;
            let j = -1, dj = Infinity; for (const k of near.keys()) { const d = Math.abs(k - i); if (d < dj) { dj = d; j = k; } }
            let got = whole && j >= 0 ? partOnFrame(pmodel, whole, own.w, own.h, near.get(j)!.whole, near.get(j)!.tip, Math.max(0, dj - 1)) : null;
            if (got && F && process.env.PART_DEBUG && i % 10 === 0) console.log("look", i, +same(mix0, mix(F, got.part)).toFixed(2));
            if (got && F && same(mix0, mix(F, got.part)) < 0.78) got = null;
            if (whole) wholes.set(i, whole);
            if (got && whole) { near.set(i, { whole, tip: got.tip }); tips.set(i, got.tip); masks.set(i, got.part); lost.delete(i); unsureLive.delete(i); } else { masks.delete(i); lost.add(i); unsureLive.add(i); }
          };
          const pend: Promise<void>[] = [];
          return trackThingFlow(load, seed.own, pmodel.whole, 0, count - 1, (i, f) => (i === seed.own ? seg : segment(f)), makeupOf(own, seg, pmodel.whole), (i, m) => { pend.push(load(i).then((F) => { partFor(i, m, F); reached(i); })); }, undefined, new Set<number>())
            .then(async (tr) => { await Promise.all(pend); for (let i = 0; i < count; i += 1) if (i !== seed.own && !near.has(i) && !lost.has(i)) partFor(i, tr.masks.get(i) ?? null, await load(i)); out.unsure = unsureLive; });
        })()
      : trackThingFlow(load, seed.own, om, 0, count - 1, (i, f) => (i === seed.own ? seg : segment(f)), mk, (i, m) => { if (m) { masks.set(i, m); lost.delete(i); } else lost.add(i); reached(i); }, undefined, unsureLive)
        .then((tr) => { for (const [i, m] of tr.masks) masks.set(i, m); for (const i of tr.lost) lost.add(i); out.memory = tr.memory; out.unsure = tr.unsure; }))
      .then(() => undefined, () => undefined)
      .then(() => { finished = true; halves.clear(); tell(); });
    out.done = all;
    // (while it goes on, its finds are seen as they come: the same map)
    out.live = (i: number) => masks.get(i) ?? null;
    // (the still place behind it: made only when the thing is taken off or made see-through, from 9 frames over the animation)
    out.still = undefined;
    Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() {
      const p = (async () => {
        await all;
        const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8));
        const frames = await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: masks.get(i) ?? null })));
        return stillBehind(frames);
      })();
      Object.defineProperty(out, "still", { value: p, enumerable: true }); return p;
    } });
    return out;
  })().catch(() => null);
  kept.unshift({ key, value }); while (kept.length > 2) kept.pop();
  return value;
}

// ------------------------------------------------------------------------------------------------------------------------------
// (Dec 2, Arthur: "the best tracker in your ability - just tracking") THE JUDGE. The jump tracker (jumpTrack.ts) says where the thing is
// or that it is not sure. The trackers made before it are kept for what they are good at (a fast whole ball, a stick figure's arm): they
// fill the frames the jump tracker leaves open - but only if they AGREED with it where both have an answer. One that disagreed (a giant
// circle over a tank, the man's arm for the foot of a pole) is thrown out. Nobody sure = NOT SURE, never a guess.
const centre = (m: HalfMask): [number, number, number] => { let x = 0, y = 0, n = 0; for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { x += u; y += v; n += 1; } return [m.x0 + x / Math.max(1, n), m.y0 + y / Math.max(1, n), n]; };
const agree = (a: HalfMask, b: HalfMask): boolean => { const [ax, ay, an] = centre(a), [bx, by, bn] = centre(b), size = Math.max(6, Math.hypot(a.w, a.h) / 2, Math.hypot(b.w, b.h) / 2); return Math.hypot(ax - bx, ay - by) < 0.45 * size && an < 3.2 * bn && bn < 3.2 * an; };
/** look-alikes: from each frame he showed, all of them followed together; between two such frames the nearer one counts, and where the two
 *  ways disagree the frame is not sure */
function byTwins(J: NonNullable<Tracked["jump"]>): ReturnType<typeof jumpRun> {
  const rs = J.facts.filter((f) => f.mask).map((f) => { const t = twinsOf(J.map, f.picture, f.mask!) ?? null; return { at: f.picture, r: t ? twinRun(J.map, f.picture, f.mask!, t, J.w, J.h) : jumpRun(J.map, [f], J.w, J.h, true) }; }), n = J.map.small.length, none = new Set(J.facts.filter((f) => !f.mask).map((f) => f.picture));
  const masks = new Map<number, HalfMask>(), lost = new Set<number>(), unsure = new Set<number>(); for (let i = 0; i < n; i += 1) { if (none.has(i)) { lost.add(i); continue; } const l = rs.map((q) => ({ d: Math.abs(q.at - i), m: q.r.masks.get(i) ?? null, u: q.r.unsure.has(i) })).sort((a, b) => a.d - b.d), m = l[0]?.m ?? null; if (m) masks.set(i, m); else { lost.add(i); if (l[0]?.u) unsure.add(i); } }
  return { masks, lost, unsure, claim: masks.size };
}
function judge(out: Tracked, count: number): void {
  const J = out.jump!, r = J.still && J.facts.length === 1 ? stillRun(J.map, J.facts[0].picture, J.facts[0].mask!) ?? jumpRun(J.map, J.facts, J.w, J.h) : J.twins ? byTwins(J) : jumpRun(J.map, J.facts, J.w, J.h), fact = new Map(J.facts.map((f) => [f.picture, f.mask]));
  out.masks.clear(); out.lost.clear(); out.unsure?.clear();
  let same = 0, not = 0; const wrong: number[] = []; for (const [i, m] of r.masks) { const o = J.old.get(i); if (!o) continue; if (agree(o, m)) same += 1; else { not += 1; if (fact.has(i)) wrong.push(i); } } for (const [i, m] of fact) if (!m && J.old.has(i)) { not += 1; wrong.push(i); }
  const trust = J.old.size > 0 && same >= 2 && same / Math.max(1, same + not) >= 0.8 && !J.still, size0 = J.facts[0].mask ? J.facts[0].mask.count : 1;
  // (where he showed the old one to be wrong, the whole stretch up to the next sure frame is not taken from it)
  const shut = new Set<number>(); for (const w of wrong) for (const d of [-1, 1]) for (let i = w; i >= 0 && i < count && (i === w || !r.masks.has(i)); i += d) shut.add(i);
  for (let i = 0; i < count; i += 1) {
    if (fact.has(i)) { const m = fact.get(i); if (m) out.masks.set(i, m); else out.lost.add(i); continue; }
    const m = r.masks.get(i) ?? null, o = J.old.get(i) ?? null;
    if (m) { out.masks.set(i, o && agree(o, m) ? o : m); continue; }
    if (o && trust && !shut.has(i) && o.count < 3.2 * size0 && size0 < 5 * o.count) { out.masks.set(i, o); continue; }
    out.lost.add(i); if (r.unsure.has(i) || (o && !J.still)) out.unsure?.add(i);
  }
  out.way = J.still && J.facts.length === 1 ? "still" : J.twins ? `${J.twins.at.length} look-alikes followed together` : trust ? `jump ${r.claim} + old` : `jump ${r.claim}, old thrown out (${same}/${same + not})`;
}
// (a version's folder that is built again and swapped in keeps its name: its time says it is another one)
export const stampOf = (file0: string): string => { try { return `${file0}|${statSync(dirname(file0)).mtimeMs}`; } catch { return file0; } };
const judged = keep("tracks", () => [] as { key: string; value: Promise<Tracked | null> }[]);
const halfReader = (sharp: SharpLike, file: (i: number) => string, hw: number, hh: number) => async (i: number): Promise<Half> => { const r = await sharp(file(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "linear", fit: "fill" }).raw().toBuffer({ resolveWithObject: true }); const n = r.info.width * r.info.height, rgb = new Uint8Array(n * 3), ch = r.info.channels; for (let q = 0; q < n; q += 1) { rgb[q * 3] = r.data[q * ch]; rgb[q * 3 + 1] = r.data[q * ch + 1]; rgb[q * 3 + 2] = r.data[q * ch + 2]; } return { w: r.info.width, h: r.info.height, rgb }; };
/** read the animation AHEAD (called when Multi-Frame is turned on): his first mark then has nothing to wait for */
export async function readAhead(sharp: SharpLike, file: (i: number) => string, count: number): Promise<void> { const meta = await sharp(file(0)).metadata(); void samPrepare(file, count, Math.floor((meta.width ?? 2) / 2), Math.floor((meta.height ?? 2) / 2));
  // (Dec 4, Arthur: "it's a little laggy and slow") the old motion read-ahead took up to 80 s and fought the AI tracker for the computer: with the AI tracker there it is only made when an old follower really needs it
  if (await samReady()) return; await jumpMapOf(stampOf(file(0)), count, halfReader(sharp, file, Math.floor((meta.width ?? 2) / 2), Math.floor((meta.height ?? 2) / 2))); }
/** (Dec 4, Arthur: "it's flashy a little") NEIGHBOUR VOTE. Meta cuts each picture's mask on its own coarse grid, so the edge of a
 *  thing that hardly moves jumps a square back and forth. Where a picture's mask and both neighbours' masks are nearly the same
 *  (they overlap 85% or more), each half pixel follows the majority of the three. A thing that really moves is left as it is. */
export function voteFlicker(found: Map<number, HalfMask>, count: number): number {
  const get = (m: HalfMask, X: number, Y: number) => { const x = X - m.x0, y = Y - m.y0; return x >= 0 && y >= 0 && x < m.w && y < m.h && m.m[y * m.w + x] === 1 ? 1 : 0; };
  const iou = (a: HalfMask, b: HalfMask) => { let both = 0; for (let y = 0; y < a.h; y += 1) for (let x = 0; x < a.w; x += 1) if (a.m[y * a.w + x] && get(b, a.x0 + x, a.y0 + y)) both += 1; return both / Math.max(1, a.count + b.count - both); };
  const next = new Map<number, HalfMask>(); let n = 0;
  for (let i = 1; i < count - 1; i += 1) { const a = found.get(i - 1), m = found.get(i), b = found.get(i + 1); if (!a || !m || !b) continue;
    if (iou(m, a) < 0.85 || iou(m, b) < 0.85) continue;
    const x0 = Math.min(a.x0, m.x0, b.x0), y0 = Math.min(a.y0, m.y0, b.y0), x1 = Math.max(a.x0 + a.w, m.x0 + m.w, b.x0 + b.w), y1 = Math.max(a.y0 + a.h, m.y0 + m.h, b.y0 + b.h), w = x1 - x0, h = y1 - y0, mm = new Uint8Array(w * h); let c = 0;
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (get(a, x0 + x, y0 + y) + get(m, x0 + x, y0 + y) + get(b, x0 + x, y0 + y) >= 2) { mm[y * w + x] = 1; c += 1; }
    if (c) { next.set(i, { ...m, x0, y0, w, h, m: mm, count: c }); n += 1; } }
  for (const [i, m] of next) found.set(i, m);
  return n;
}

/** (Dec 4, Arthur's robot: he coloured a knee joint; while the robot transformed, Meta slid onto the CHEST and the chest went red.
 *  "If I can see it, so should Meta.") THE SELF-CHECK: a thing never jumps to many times its size from one picture to the next. Walking
 *  out from his picture both ways, a picture whose mask is more than 2.5x bigger or smaller than the last trusted one is "not sure"
 *  (grey, left alone) - and the next pictures are compared with that last trusted one, so when Meta comes back to the real thing it is
 *  trusted again. -> the pictures to drop */
export function jumpyFrames(found: Map<number, { count: number }>, own: number, count: number, J = 2.5): Set<number> {
  const out = new Set<number>(), o = found.get(own); if (!o) return out;
  // (his own picture holds what HE marked - often only a part; the thing's real size is taken from the pictures right next to it)
  const near: number[] = []; for (let k = 1; k <= 5; k += 1) for (const i of [own - k, own + k]) { const m = found.get(i); if (m) near.push(m.count); }
  near.sort((a, b) => a - b); const start = near.length ? near[near.length >> 1] : o.count;
  for (const dir of [-1, 1]) { let ref = start;
    for (let i = own + dir; i >= 0 && i < count; i += dir) { const m = found.get(i); if (!m) continue;
      if (m.count > J * ref || m.count * J < ref) { out.add(i); continue; } ref = m.count; } }
  return out;
}

/** (Dec 4, an unseen clip: boxes drawn as black outlines on white - Meta gives the outlines, his rub took the white faces too, so only 41%
 *  of what he rubbed was "inside" Meta's answer and it was thrown away) the mask with every hole in it filled: a pixel the outside of the
 *  mask's box cannot reach without crossing the mask is the thing's own inside. Holes much bigger than the thing (a ring round a big
 *  space) stay open. */
export function withInside(m: HalfMask): HalfMask {
  const w = m.w + 2, h = m.h + 2, out = new Uint8Array(w * h), st: number[] = [0]; out[0] = 1;
  const on = (x: number, y: number) => x >= 1 && y >= 1 && x <= m.w && y <= m.h && m.m[(y - 1) * m.w + x - 1] === 1;
  while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const k = ny * w + nx; if (out[k] || on(nx, ny)) continue; out[k] = 1; st.push(k); } }
  let holes = 0; for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) if (!out[y * w + x] && !on(x, y)) holes += 1;
  if (!holes || holes > 4 * m.count) return m;
  const mm = new Uint8Array(m.w * m.h); let count = 0;
  for (let y = 1; y <= m.h; y += 1) for (let x = 1; x <= m.w; x += 1) if (!out[y * w + x]) { mm[(y - 1) * m.w + x - 1] = 1; count += 1; }
  return { ...m, m: mm, count };
}

/** (Dec 4, Arthur: "Meta sometimes freezes up" - his apple tree: the yellow head is only in the close-up shots, 94 of 266 pictures. Meta was
 *  right, but "under half the pictures" threw its answer away and the old slow followers ran too.) Meta's answer is used when it finds the
 *  thing on half the clip, OR on one unbroken stretch round his picture (one shot) that is long enough; the rest is then honestly "not found". */
/** (Dec 4) the score under which Meta is unsure on this clip: 1.5, or half of what the thing usually scores where it was found, if that is lower */
export function unsureBelow(_scores: ReadonlyMap<number, number>, _found: ReadonlyMap<number, unknown>): number {
  // (Dec 5, Arthur: "The only time there's a grey frame is if that thing clearly left. When that thing is gone, Meta has to know it.")
  // Meta's OWN line: a score above 0 = "it is there". A frame where Meta says it is there - only less sure than on other frames - is
  // changed (the dig light seen plainly on frames 30-39 was grey under the old "half the middle score" cut). Gone = Meta says gone, or the
  // size jumped onto something else (jumpyFrames). Was: Math.min(1.5, 0.5 * the middle score).
  return 0;
}
export function enoughFound(found: Map<number, unknown>, count: number, own: number): boolean {
  if (found.size >= 0.5 * count) return true;
  let run = found.has(own) ? 1 : 0; if (!run) return false;
  for (let i = own - 1; i >= 0 && found.has(i); i -= 1) run += 1;
  for (let i = own + 1; i < count && found.has(i); i += 1) run += 1;
  return run >= Math.max(12, 0.1 * count) && found.size >= Math.max(12, 0.15 * count);
}

/** (Dec 4) the AI tracker's question, kept on its answer: his drags on other frames go back to Meta as facts */
type AiAsk = { ask: HalfMask; mark: HalfMask; more: { picture: number; mask: HalfMask; kind?: "box" | "paint" | "rub"; not?: HalfMask | null; loop?: [number, number, number, number] }[]; hw: number; hh: number; small: boolean; part: number;
  /** (Dec 5, Fable B) when his mark rides on the thing (small): the thing Meta follows, on his picture and on every picture (his drags are facts for IT) */ thing?: HalfMask; things?: Map<number, HalfMask>;
  /** the thing changes all over: its thin ends are finished again after a drag, at Meta's grain */ all?: boolean; grain?: number;
  /** (Dec 5 night, partInThing.ts) his thing is a PART of a whole thing Meta follows: his part and the whole on his picture, the whole on every picture (his drags are facts for IT) */ partOf?: { part: HalfMask; whole: HalfMask; wholes: Map<number, HalfMask> };
  /** (cost) Meta's own answer on every picture, as it came: handed back to the card with his next drag, so the clip is not followed again */ raw?: { masks: Map<number, HalfMask>; scores: Map<number, number>; stamp: string }; /** ink of the thing's own colour is joined to it (samTrack) */ joined?: boolean };
const forgetTrack = (key: string): void => { for (let i = judged.length - 1; i >= 0; i -= 1) if (judged[i].key === key) judged.splice(i, 1); };
type Cand = { name: string; ask: HalfMask; masks: Map<number, HalfMask>; scores: Map<number, number> };
/** the three answers of one run, in the order they are tried: his mark first; when his mark is only a PART of something bigger (a scratch on
 *  an excavator's body, partOf >= 0.3) the whole thing first, as before */
function candidatesOf(run: SamRun, mark: HalfMask, filled: HalfMask | null, part: number, all?: boolean): Cand[] {
  // (Dec 5, Fable "thing first, amount after") the card picked the real thing he meant and Meta followed only it. He painted most of it (covers
  // >= 0.5): all of it changes, on every picture. Less: only his paint changes, riding on the thing ("whole thing" = the ride path).
  // (Dec 5, Arthur: "my drawing was just an example of what I want to change") Recolour / Take off = THE WHOLE THING, on every frame -
  // whatever share of it his paint covered. Only an old saved change (no "all") still goes by how much he painted.
  if (run.thing) return [{ name: all !== false || (run.covers ?? 1) >= 0.5 ? "thing (all of it)" : "whole thing", ask: run.thing, masks: run.masks, scores: run.scores }];
  const m: Cand = { name: "mark", ask: mark, masks: run.masks, scores: run.scores };
  const w: Cand | null = run.whole && run.groups.includes("whole") ? { name: "whole thing", ask: run.whole, masks: run.wholeMasks, scores: run.wholeScores } : null;
  const f: Cand | null = filled && run.groups.includes("filled") ? { name: "filled in", ask: filled, masks: run.filledMasks, scores: run.filledScores } : null;
  return (part >= 0.3 ? [w, m, f] : [m, f, w]).filter((c): c is Cand => c !== null);
}
/** (Dec 4, 20:30 review, step 3: "holds 0.04" on a thin line) does Meta's answer hold what he asked - judged at META'S OWN GRAIN. Meta answers
 *  on a coarse grid (at size 384 one square is ~5-10 half pixels), so a line thinner than a square comes back as a band, or not at all on his
 *  own picture (there Meta only echoes his mark on its grid). 0..1 = the share of what he asked that lies within one grid square (grow, half
 *  pixels) of Meta's answer on his picture - or, when that is empty or too thin, on the picture right next to it. Nothing hard-coded: the
 *  grid comes from the service. */
export function holdsOf(ask: HalfMask, t0: HalfMask | undefined, grow = 0, near: (HalfMask | undefined)[] = []): number {
  let best = 0; for (const t of [t0, ...near]) { if (!t?.count) continue; best = Math.max(best, inside(ask, grown(withInside(t), grow))); if (best >= 0.5) break; }
  return best;
}
/** the mask grown by r half pixels on every side (a square round every pixel) */
export function grown(m: HalfMask, r: number): HalfMask {
  if (r <= 0) return m;
  const w = m.w + 2 * r, h = m.h + 2 * r, row = new Uint8Array(w * m.h), out = new Uint8Array(w * h); let count = 0;
  // (a pixel x of the mask lights x .. x + 2r of the grown one: first along the rows, then down the columns)
  for (let y = 0; y < m.h; y += 1) { let until = -1; for (let x = 0; x < w; x += 1) { if (x < m.w && m.m[y * m.w + x]) until = x + 2 * r; if (until >= x) row[y * w + x] = 1; } }
  for (let x = 0; x < w; x += 1) { let until = -1; for (let y = 0; y < h; y += 1) { if (y < m.h && row[y * w + x]) until = y + 2 * r; if (until >= y) { out[y * w + x] = 1; count += 1; } } }
  return { x0: m.x0 - r, y0: m.y0 - r, w, h, m: out, count };
}
/** Meta's answer for one candidate, checked: not sure where Meta's own score is low (unsureBelow) or it jumped to something else
 *  (jumpyFrames) - those pictures are grey; the edges steadied (voteFlicker). Facts (his drags) are kept as he gave them. */
function checked(c: Cand, count: number, own: number, facts: { picture: number; mask: HalfMask }[] = [], story = false): { st: Map<number, HalfMask>; grey: Set<number> } {
  const st = new Map(c.masks), grey = new Set<number>(), fact = new Set(facts.map((f) => f.picture));
  const cut = unsureBelow(c.scores, st); for (const [i, v] of c.scores) if (i !== own && !fact.has(i) && v < cut && st.delete(i)) grey.add(i);
  const unsureSet = new Set(grey);
  // (Dec 5, Fable: look-alikes) in a story the card already decided who is who; a sudden change of size there is his thing half hidden behind a twin, not a jump
  const bad = story ? new Set<number>() : jumpyFrames(st, own, count); for (const i of bad) if (!fact.has(i)) { st.delete(i); grey.add(i); }
  if (process.env.MF_GREY_LIST) console.log("[multi-frame] per picture (count/score/why):", [...Array(count).keys()].map((i) => `${i}:${c.masks.get(i)?.count ?? "-"}/${c.scores.get(i) ?? "-"}${unsureSet.has(i) ? "U" : bad.has(i) ? "J" : ""}`).join(" "), "cut", cut.toFixed(2));
  if (bad.size) console.log("[multi-frame] AI tracker self-check: not sure on", bad.size, "pictures (it jumped to something else)");
  const v = voteFlicker(st, count); if (v) console.log("[multi-frame] AI tracker: steadied", v, "pictures");
  for (const f of facts) { if (f.mask.count) st.set(f.picture, f.mask); else st.delete(f.picture); grey.delete(f.picture); }
  return { st, grey };
}
/** (Dec 5 night, Arthur: "if the user only colored in the handle ... he wanted the handle changed" + "always in front of the screen")
 *  what Meta found, made into what CHANGES on every picture: when his thing is a part of a whole thing (partOf: Meta followed the whole),
 *  his part of it by the thing's shape (partInThing.ts), the thing first freed of hair-thin lines hanging off it; and, part or whole thing, the lines of
 *  the same ink that run THROUGH it (a leg in front of the hammer) stay as they are (throughLines.ts). -> the wholes (part mode) */
async function shaped(st: Map<number, HalfMask>, own: number, count: number, read: (i: number) => Promise<Half>, partOf: { part: HalfMask; whole: HalfMask } | null, joined: boolean): Promise<Map<number, HalfMask> | undefined> {
  let wholes: Map<number, HalfMask> | undefined;
  if (partOf) { const r = Math.floor(0.6 * halfThick(partOf.part)); wholes = new Map([...st].map(([i, m]) => [i, trimThin(m, r)])); wholes.set(own, partOf.whole);
    const parts = partInThing(partOf.whole, partOf.part, wholes, own, count); st.clear(); for (const [i, p] of parts) if (p.count >= 4) st.set(i, p); }
  // (only a thing with ink of its own colour joined to it on his picture - the card says so - can have such a line through it; any other thing is left
  // exactly as Meta gave it. Not when a whole thing is taken OFF: there what is behind it is put back by the taking-off itself - measured on the
  // backpack: the ground line "ran through" its legs' tips and black specks of them stayed on 2 pictures)
  let cut = 0; if (joined || partOf) for (const [i, m] of [...st]) { if (i === own) continue; const t = throughLines(await read(i), m, wholes?.get(i)); if (t !== m) { cut += 1; if (t.count >= 4) st.set(i, t); else st.delete(i); } }
  if (partOf || cut) console.log(`[multi-frame] AI tracker: ${partOf ? `his thing is a part (${partOf.part.count} px) of a whole thing (${partOf.whole.count} px) - Meta followed the whole, his part of it is on ${st.size} pictures` : "the whole thing"}${cut ? `; a line runs through it on ${cut} pictures and stays as it is` : ""}`);
  return wholes;
}
/** (Dec 4, 20:30 review) THE AI TRACKER'S ANSWER from one run. It is handed back as soon as his own picture is in: the pictures near his come
 *  as Meta finds them (wait / live); the checks that need the whole clip run when the run is done, and the pictures shown so far may then
 *  turn grey. undefined = Meta did not answer (the old way); null = the run was stopped by a newer mark (nobody waits for it). */
async function aiTracked(run: SamRun, o: { count: number; seed: TrackSeed; own: Half; mark: HalfMask; filled: HalfMask | null; part: number; read: (i: number) => Promise<Half>; readSeen: (i: number) => Promise<{ width: number; height: number; data: Uint8ClampedArray | Uint8Array }>; hw: number; hh: number; forget: () => void }): Promise<Tracked | null | undefined> {
  const { count, seed, own, mark } = o;
  await run.wait(seed.own, seed.own);
  if (!run.found()) return run.stopped ? null : undefined;
  const cands = candidatesOf(run, mark, o.filled, o.part), grain = run.grid ? Math.ceil(Math.max(o.hw, o.hh) / run.grid) : 0;
  const holds = (c: Cand) => holdsOf(c.ask, c.masks.get(seed.own), grain, [c.masks.get(seed.own - 1), c.masks.get(seed.own + 1)]);
  // (so far: the first answer that holds his mark on his own picture; the whole thing needs the whole clip for his mark to ride on it)
  { const nb = seed.own < count - 1 ? seed.own + 1 : seed.own - 1; await run.wait(nb, nb); }   // (the picture right after his comes next in the stream)
  const first = cands.find((c) => holds(c) >= 0.5) ?? cands[0], early = first.name !== "whole thing";
  const m00 = early ? first.ask : mark;   // (on his own picture what he marked is the fact)
  const out: Tracked = { way: "ai tracker", masks: new Map(), lost: new Set(), unsure: new Set(), mid: midOf(own, m00), mk: makeupOf(own, segment(own), m00), ...(seed.gone ? { gone: new Map<number, HalfMask>() } : {}) };
  const zone = { x0: mark.x0, y0: mark.y0, w: mark.w, h: mark.h, m: mark.m };
  // (taken off: the whole place goes back to what is behind it, and what he rubbed off on his picture goes with it - leftBits checks; own copies,
  // the run's masks are shared with every other asker of the same mark)
  const put = (i: number, m: HalfMask) => { const v = seed.gone ? { ...m, all: true, zone } : m; out.masks.set(i, v); out.gone?.set(i, v); };
  let final = false;
  out.done = (async () => {
    const ok = await run.done;
    const all = cands.map((c) => { const h = holds(c); return { c, h, ok: h >= 0.5 && enoughFound(c.masks, count, seed.own) }; });
    const best = all.find((x) => x.ok) ?? [...all].sort((x, y) => y.h - x.h || y.c.masks.size - x.c.masks.size)[0], held = best.h >= 0.5, small = best.c.name === "whole thing";
    // (a part of a whole thing: the whole may half hide - only the handle showing - without having jumped to something else; partInThing has its own checks)
    let { st, grey } = held ? checked(best.c, count, seed.own, [], run.story || Boolean(run.partof)) : { st: new Map<number, HalfMask>(), grey: new Set<number>() };
    if (!held) for (let i = 0; i < count; i += 1) if (i !== seed.own) grey.add(i);   // (it does not hold what he marked on his own picture: nothing else is trusted)
    // (Dec 5, Fable 3e: a whole figure filled red kept its arm TIP black on ~20 pictures - Meta's grid cuts thin ends) the drawing says where it ends
    const partOf = held && run.part && run.partof && best.c.name === "thing (all of it)" ? { part: run.part, whole: run.partof } : null;
    if (held && best.c.name === "thing (all of it)") { const t = performance.now(), added = await firstThis(() => finishAll(o.read, count, seed.own, st, partOf?.whole ?? best.c.ask, grain, run.otherMasks)).catch((e) => { console.error("[multi-frame] finish:", e); return 0; });
      if (added) console.log(`[multi-frame] AI tracker: finished its thin ends, ${added} px added on the pictures (${((performance.now() - t) / 1000).toFixed(1)} s)`); }
    // (the whole thing was followed: his mark rides on it, inside it only)
    const things = held && small ? new Map(st) : undefined;   // (Dec 5, Fable B: the thing itself, before his mark rides on it - his drags are facts for it)
    if (held && small) { const r = await firstThis(() => rideMark(o.read, count, seed.own, st, mark)).catch(() => null); if (r) { for (const i of st.keys()) if (!r.has(i)) grey.add(i); st = r; } }
    const wholes = held && best.c.name === "thing (all of it)" ? await firstThis(() => shaped(st, seed.own, count, o.read, partOf, run.joined && !seed.gone)).catch((e) => { console.error("[multi-frame] part:", e); return undefined; }) : undefined;
    const ask1 = partOf ? partOf.part : best.c.ask;
    st.set(seed.own, small || !held ? mark : ask1);   // (step 3: on his own picture what he marked is the fact, not Meta's coarse echo of it)
    out.masks.clear(); out.gone?.clear(); for (const [i, m] of st) put(i, m);
    out.lost.clear(); out.unsure!.clear();
    // (Meta said "not there" = not there; where it is not sure, or its whole answer is in doubt, the frame is grey - his drag there is a fact)
    for (let i = 0; i < count; i += 1) if (!st.has(i)) { if (grey.has(i) || !best.ok || !ok) out.unsure!.add(i); else out.lost.add(i); }
    const m0 = st.get(seed.own)!; out.mid = midOf(own, m0); out.mk = makeupOf(own, segment(own), m0);
    out.ai = { ask: small ? mark : ask1, mark, more: [], hw: o.hw, hh: o.hh, small, part: o.part, ...(things ? { thing: best.c.ask, things } : {}), all: held && best.c.name === "thing (all of it)", grain, joined: run.joined, ...(partOf && wholes ? { partOf: { ...partOf, wholes } } : {}), ...(ok && held && !small && !run.story ? { raw: { masks: new Map(best.c.masks), scores: new Map(best.c.scores), stamp: run.key.slice(-24) + Date.now().toString(36) } } : {}) };
    if (process.env.MF_GREY_LIST) console.log(`[multi-frame] grey ${JSON.stringify([...out.unsure!].sort((a, b) => a - b))} lost ${JSON.stringify([...out.lost].sort((a, b) => a - b))}`);
    final = true;
    console.log(`[multi-frame] AI tracker: ${ok ? "" : "stopped early - "}used the ${best.c.name} (holds ${best.h.toFixed(2)} at Meta's grain of ${grain} px on his picture${small ? `, his mark rides on it: ${st.size}` : ""}), found on ${st.size} of ${count}, not sure on ${out.unsure!.size}${o.part ? `, part ${o.part.toFixed(2)}` : ""}`);
    if (!ok) o.forget();   // (stopped or failed half-way: asked again next time)
  })().catch((e) => { console.error("[multi-frame] AI tracker check:", e); final = true; });
  // (before the whole clip is in: the pictures asked for, as Meta found them so far)
  // (a part of a whole thing: Meta's lines are the WHOLE thing - never shown as the answer before his part is cut out of it)
  const soFar = (i: number) => (early && !final && !run.partof && !run.switched ? (i === seed.own ? first.ask : first.masks.get(i)) : undefined);
  out.wait = async (a, b) => { const a2 = Math.max(0, a), b2 = Math.min(count - 1, b); await run.wait(a2, b2); if (final) return;
    if (!early || run.partof || run.switched || run.ended || (a2 === 0 && b2 === count - 1)) { await out.done; return; }
    for (let i = a2; i <= b2; i += 1) { const m = soFar(i); if (m) put(i, m); else if (run.found() && !out.masks.has(i)) out.lost.add(i); } };
  out.live = (i: number) => out.masks.get(i) ?? soFar(i) ?? null;
  Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() { const p = (async () => { await out.done; const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8)); return stillBehind(await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await o.readSeen(i), hm: out.masks.get(i) ?? null }))), true); })(); Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
  return out;
}

export function trackOn(sharp: SharpLike, file: (i: number) => string, count: number, seed: TrackSeed, readSeen: (i: number) => Promise<{ width: number; height: number; data: Uint8ClampedArray | Uint8Array }>): Promise<Tracked | null> {
  if (process.env.MF_NO_JUMP || count < 2) return trackOld(sharp, file, count, seed, readSeen);
  const key = `${stampOf(file(0))}|${seedKey(file(0), seed)}`, hit = judged.find((k) => k.key === key);
  if (hit) return process.env.MF_PATH === "one" ? hit.value.then(async (tr) => { if (tr) await withChoice(tr, seed, count); return tr; }) : hit.value;   // (the one path: whole / part, in front / behind are flipped on the track already made - no card)
  const value = (async (): Promise<Tracked | null> => {
    const meta = await sharp(file(seed.own)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2), read = halfReader(sharp, file, hw, hh), own = await read(seed.own), om = thingOf(own, seedTest(seed)); if (!om && !seed.gone) return trackOld(sharp, file, count, seed, readSeen);
    // (Dec 4, Arthur: "stop guessing on pixels... ANY animation") THE AI TRACKER FIRST: the whole thing he marked, found on every picture by
    // Meta's SAM 2.1 (samTrack.ts). Not running, or its answer does not hold what he marked: everything below, as before.
    if (!seed.moved) {
      const inS = seedTest(seed), mark = om ?? (() => { const W = own.w, H = own.h; let x0 = W, y0 = H, x1 = -1, y1 = -1; const on: number[] = []; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const q = y * W + x; if (inS(x, y) && own.rgb[3 * q] + own.rgb[3 * q + 1] + own.rgb[3 * q + 2] < 720) { on.push(q); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } } if (on.length < 12) return null; const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); for (const q of on) m[(((q / W) | 0) - y0) * w + (q % W) - x0] = 1; return { x0, y0, w, h, m, count: on.length } as HalfMask; })();
      // (Dec 4, 20:30 review: one edit asked Meta 2-5 times, and when its answer "did not hold" the old followers ran after a minute of Meta)
      // ONE run (samRun): his mark, the whole thing round it (his excavator: a scratch on a big body) and his mark filled in (boxes drawn as thin
      // outlines) are three objects of the same pass. Meta replied = this is the answer, always; the old followers only when Meta is not there.
      // (Dec 6, Arthur: "building in the strong suit of Meta ... no friction") MF_PATH=one: THE ONE PATH (thingTrack.ts + sam-test/serve2.py). His
      // stroke goes to the card as he drew it; Meta's surest answer to it is followed; no gate, no old follower behind his back.
      if (process.env.MF_PATH === "one") {
        const stroke = strokeOf(seed, hw, hh), lvl = (seed as { level?: number }).level; if (!stroke || !(await samReady())) { console.log("[multi-frame] one path: the card is not there"); return null; }
        // (Dec 10 19:05, cost) his figure's candidates on his picture go with the thing: the same card follows his body when the thing is done
        const body = process.env.MF_CARD_BODY !== "0" && process.env.MF_MAP_BODY !== "0" ? await (async () => { try { const r = await (sharp as unknown as (f: string) => { ensureAlpha(): { raw(): { toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number } }> } } })(file(seed.own)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const c = figureCands({ width: r.info.width, height: r.info.height, data: r.data }); return c.length ? c : undefined; } catch { return undefined; } })() : undefined;
        const behind = seed.gone ? { behind: true } : {}, ask = (level?: number) => samRun(file, count, seed.own, stroke, hw, hh, { whole: false, pair: true, ...behind, ...climbSure(), ...(level !== undefined ? { level } : {}), ...(body ? { body } : {}) }); let run = ask(lvl), took = lvl;
        // (Dec 12, his walking figure: he painted the body line and everything turned pink) his paint decides which of Meta's answers is his
        // thing (paintDecides.ts). Told from the card's first line, before the following: the first ask stops and the right answer is followed
        // (one change on the meter, as for any newer mark). MF_PAINT_DECIDES=0: as before.
        if (lvl === undefined && !seed.gone && seed.part === undefined && process.env.MF_PAINT_DECIDES !== "0") { await run.wait(seed.own, seed.own); const l = run.thing && !run.fallback ? paintDecides(run.levels, run.level, stroke, own) : null;
          if (l !== null) { console.log(`[multi-frame] his paint decides: he painted little of Meta's surest answer (level ${(run.level ?? 0) + 1}, ${run.thing?.count} px) and nearly all of level ${l + 1} (${run.levels?.[l].mask.count} px): that is his thing`); run = ask(l); took = l; } }
        // (Dec 7) his pick is followed as it is; where Meta cannot hold it steady, the thing it is part of (Meta's own climb, as before) - not when he chose a level himself
        const again = took === undefined && climbSure().sure !== undefined ? () => samRun(file, count, seed.own, stroke, hw, hh, { whole: false, pair: true, ...behind }) : undefined;
        const one = await firstThis(() => thingTracked(run, { again, count, seed: took === lvl ? seed : { ...seed, level: took }, own, stroke, read, readSeen, readRaw: async (i) => { const r = await (sharp as unknown as (f: string) => { ensureAlpha(): { raw(): { toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number } }> } } })(file(i)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { width: r.info.width, height: r.info.height, data: r.data }; }, hw, hh, forget: () => forgetTrack(key) })).catch((e) => { console.error("[multi-frame] one path:", e); return undefined; });
        if (!one) { forgetTrack(key); if (one === undefined) console.log("[multi-frame] one path: the card did not answer"); return null; }
        return one;
      }
      if (mark && (await samReady())) {
        const part = partOf(own, mark), fill = withInside(mark), filled = fill.count >= 1.3 * mark.count ? fill : null;
        const run = samRun(file, count, seed.own, mark, hw, hh, { filled });
        const ai = await firstThis(() => aiTracked(run, { count, seed, own, mark, filled, part, read, readSeen, hw, hh, forget: () => forgetTrack(key) })).catch((e) => { console.error("[multi-frame] AI tracker:", e); return undefined; });
        if (ai === null) { forgetTrack(key); return null; }   // (stopped: a newer mark on this clip - nobody waits for this one)
        if (ai) return ai;
        console.log("[multi-frame] AI tracker did not answer: the old way");
      }
    }
    // (Dec 3, big objects) he rubbed out a thing that stands still: what he rubbed is the thing
    // (Dec 3, Fill on a head) the head itself gets a colour, or goes
    const asHead = async (): Promise<Tracked | null> => { if (!om) return null; const hd = await firstThis(() => headThing(sharp as never, file, read, count, seed.own, om)).catch(() => null); if (process.env.MF_DEBUG) console.log("head:", hd?.masks.size ?? 0); if (hd) { const hm = hd.masks; const lost = new Set<number>(); for (let i = 0; i < count; i += 1) if (!hm.has(i)) lost.add(i);
      let k = 0; for (let y = 0; y < om.h; y += 1) for (let x = 0; x < om.w; x += 1) if (om.m[y * om.w + x]) { const q = 3 * ((om.y0 + y) * own.w + om.x0 + x); if (own.rgb[q] + own.rgb[q + 1] + own.rgb[q + 2] < 210) k += 1; } const dark = k > 0.6 * om.count;
      const out: Tracked = { mids: hd.mids, turns: hd.turns, bigs: hd.bigs, gone: hm, way: "head", ink: dark, masks: new Map(hm), lost, unsure: new Set(), mid: midOf(own, hm.get(seed.own)!), mk: makeupOf(own, segment(own), hm.get(seed.own)!), wait: async () => undefined, done: Promise.resolve(), live: (i: number) => hm.get(i) ?? null };
      Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() { const p = (async () => { const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8)); return stillBehind(await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: hm.get(i) ?? null })))); })(); Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
      return out; } return null; };
    { const h = seed.moved ? await asHead() : null; if (h) return h; }
    const gone = seed.gone ? await firstThis(async () => { const his = seedTest(seed), b = await betterFrame(read, count, seed.own, his); if (b) { const g = await goneStill(read, readSeen, count, b.own, (x, y) => his(x - b.dx, y - b.dy), null); if (g && g.share >= 0.95 && g.masks.has(seed.own)) return g; } return goneStill(read, readSeen, count, seed.own, his, om); }).catch((e) => { console.error("[multi-frame] goneStill:", e); return null; }) : null;
    // (Dec 4, Fable's camera review) the camera moves: the pictures laid as if it stood still on his picture, the same removal, and what it found slid back
    if (seed.gone && (!gone || gone.share < 0.95) && process.env.MF_CAMERA === "1") {   // (parked Dec 4: it saw camera moves on 8 still clips; FABLE_REVIEW_CAMERA_MOVES_DEC4.md)
      const cam = await firstThis(() => cameraOf(sharp as never, file, count, seed.own, stampOf(file(0)))).catch(() => null);
      if (cam && moves(cam)) {
        const g = await firstThis(() => goneStill(stillHalf(read, cam), stillSeen(readSeen, cam), count, seed.own, seedTest(seed), om)).catch((e) => { console.error("[multi-frame] goneStill (camera):", e); return null; });
        if (process.env.MF_DEBUG) console.log("gone (camera):", g?.masks.size, g?.share);
        if (g && g.share >= 0.95 && g.masks.has(seed.own)) {
          const M = new Map<number, HalfMask>(); for (const [i, m] of g.masks) { const s = slideMask(m, cam[i], hw, hh); if (s) M.set(i, s); }
          const own2 = M.get(seed.own)!, lost = new Set<number>(); for (let i = 0; i < count; i += 1) if (!M.has(i)) lost.add(i);
          return { under: g.under, gone: M, way: "a still thing goes (camera moves)", cam, masks: new Map(M), lost, unsure: new Set(), mid: midOf(own, own2), mk: makeupOf(own, segment(own), own2), still: Promise.resolve(g.still), wait: async () => undefined, done: Promise.resolve(), live: (i: number) => M.get(i) ?? null };
        }
      }
    }
    if (gone && gone.share >= 0.95) { const own2 = gone.masks.get(seed.own)!; const lost = new Set<number>(); for (let i = 0; i < count; i += 1) if (!gone.masks.has(i)) lost.add(i);
      let seats: Promise<Map<number, [number, number]> | null> | undefined;
      return { seats: () => (seats ??= seatsOf(read, count, seed.own, seedTest(seed)).catch(() => null)), under: gone.under, gone: gone.masks, way: "a still thing goes", masks: new Map(gone.masks), lost, unsure: new Set(), mid: midOf(own, own2), mk: makeupOf(own, segment(own), own2), still: Promise.resolve(gone.still), wait: async () => undefined, done: Promise.resolve(), live: (i: number) => gone.masks.get(i) ?? null }; }
    // (Dec 3 night) he filled a whole figure
    if (!seed.moved && !process.env.MF_NO_BODY) { const clean = cleanOf(file, count), mn = await firstThis(() => manThing(sharp as never, clean, count, seed.own, seedTest(seed), { x: seed.x, y: seed.y, w: seed.w, h: seed.h }, halfReader(sharp, clean, hw, hh), dirname(clean(0)), clean === file ? null : read, seed.gone === true)).catch((e) => { if (process.env.MF_DEBUG) console.log("man failed", e); return null; });
      if (mn) { const M = mn.masks; if (seed.gone) for (const m of M.values()) m.man = true; const m0 = M.get(seed.own)!, out: Tracked = { gone: M, way: "man", ink: mn.dark, masks: new Map(M), lost: mn.lost, unsure: new Set(), mid: midOf(own, m0), mk: makeupOf(own, segment(own), m0), wait: async () => undefined, done: Promise.resolve(), live: (i: number) => M.get(i) ?? null };
        Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() { const p = (async () => { const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8)); return stillBehind(await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: M.get(i) ?? null })))); })(); Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
        return out; } }
    if (!om) return trackOld(sharp, file, count, seed, readSeen);
    { const h = seed.moved ? null : await asHead(); if (h) return h; }
    // (Dec 2, "arms and legs") his stroke is on an arm, a leg or the body line of a figure: the body is read on every picture, and that part is it
    if (!process.env.MF_NO_BODY) {
      const clean = cleanOf(file, count), bt = await firstThis(() => bodyThing(sharp as never, clean, count, seed.own, seedTest(seed), { x: seed.x, y: seed.y, w: seed.w, h: seed.h }, hw, hh, halfReader(sharp, clean, hw, hh), dirname(clean(0)), clean === file ? null : read)).catch((e) => { if (process.env.MF_DEBUG) console.log("body failed", e); return null; });
      if (bt) { const g = await firstThis(() => bodyMasks(bt)), m0 = g.masks.get(seed.own); if (m0 && g.masks.size >= 2) {
        const out: Tracked = { body: bt, way: "body", masks: g.masks, lost: g.lost, unsure: new Set(), mid: midOf(own, m0), mk: makeupOf(own, segment(own), m0), wait: async () => undefined, done: Promise.resolve() }; out.live = (i: number) => out.masks.get(i) ?? null;
        Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() { const p = (async () => { const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8)); return stillBehind(await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: out.masks.get(i) ?? null })))); })(); Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
        return out; } }
    }
    const seg = segment(own), masks = new Map<number, HalfMask>([[seed.own, om]]), lost = new Set<number>(), unsure = new Set<number>();
    let ready = false, tellFirst: () => void = () => undefined; const first = new Promise<void>((go) => { tellFirst = go; });
    // (the frames near his are answered as soon as the jump tracker is sure of them; the old trackers are asked only when it left gaps)
    const out: Tracked = { ...(gone ? { gone: gone.masks, under: gone.under } : {}), masks, lost, unsure, mid: midOf(own, om), mk: makeupOf(own, seg, om), wait: async (a: number, b: number) => { await first; if (!ready) { for (let i = Math.max(0, a); i <= Math.min(count - 1, b); i += 1) if (!masks.has(i)) { await all; return; } } } };
    const all: Promise<void> = (async () => {
      const map = await jumpMapOf(stampOf(file(0)), count, read), twins = twinsOf(map, seed.own, om), still = !twins && stillRun(map, seed.own, om) !== null;   // (look-alikes first: another cup in its place is not "still there")
      out.jump = { map, facts: [{ picture: seed.own, mask: om }], old: new Map(), still, twins, w: hw, h: hh }; judge(out, count); tellFirst();
      if (still || out.jump.twins || masks.size >= 0.97 * count) return;
      const old = await trackOld(sharp, file, count, seed, readSeen).catch(() => null); if (!old) return; await old.done?.catch(() => undefined);
      if (old.graph) out.graph = old.graph; if (old.limb) out.limb = old.limb; if (old.label) out.label = old.label;
      // (a black line: the line trackers cut it out of the other ink exactly - their own frame is the better start then)
      const om0 = old.masks.get(seed.own) ?? null, J = out.jump!; if (!om0 || !agree(om0, om)) return;
      for (const [i, m] of old.masks) if (!old.unsure?.has(i)) J.old.set(i, m); if ((old.graph || old.limb) && J.facts.length === 1 && jumpRun(J.map, [{ picture: seed.own, mask: om0 }], hw, hh).claim >= jumpRun(J.map, J.facts, hw, hh).claim) J.facts[0] = { picture: seed.own, mask: om0 };
      judge(out, count);
    })().catch((e) => { if (process.env.MF_DEBUG) console.log("jump failed", e); }).then(() => { ready = true; tellFirst(); });
    out.done = all; out.live = (i: number) => masks.get(i) ?? null;
    if (gone) out.still = Promise.resolve(gone.still); else Object.defineProperty(out, "still", { configurable: true, enumerable: true, get() { const p = (async () => { await all; const pick: number[] = []; for (let k = 0; k < 9; k += 1) pick.push(Math.round((k * (count - 1)) / 8)); return stillBehind(await Promise.all([...new Set(pick)].map(async (i) => ({ pic: await readSeen(i), hm: masks.get(i) ?? null })))); })(); Object.defineProperty(out, "still", { value: p, enumerable: true }); return p; } });
    return out;
  })().catch(() => null);
  judged.unshift({ key, value }); while (judged.length > 8) judged.pop(); return value;   // (Dec 4: 8, not 2 - the painting never tracks again)
}

// (Nov 30, Arthur: "when the blue box starts drifting, I grab it and I put it on the thing... once, 2 tops. And the system instantly
// understands") HIS BOX IS THE TRUTH: on the frame where he put the box right, the thing is found under his box (its own shape from his
// frame, put where his box says, with the thing's colours in it), and followed from THERE over the frames around it. Kept, so the
// change is put on exactly where it was followed from his box - never back on the old guess.
const corrections = keep("corrections", () => new Map<string, { first: number; last: number; at: number; masks: Map<number, HalfMask> }[]>());
// (Dec 1) what he RUBBED off the box is NOT the thing - followed on its own over the whole animation and taken out of the thing on
// every frame, so the same wrong pick (a bush, the rider's leg, the other hand) never comes back anywhere
const bans = keep("bans", () => new Map<string, { at: number; masks: Map<number, HalfMask> }[]>());
const seedKey = (file0: string, seed: TrackSeed) => `${file0}|${seed.level !== undefined ? `level${seed.level}|` : ""}${seed.gone ? "gone|" : ""}${seed.moved ? "moved|" : ""}${seed.own}|${seed.x},${seed.y},${seed.w},${seed.h}|${seed.bits.length}|${seed.bits.slice(0, 64)}|${seed.bits.slice(-64)}`;
/** (Dec 6, Arthur 13:13: "every time I teach it, it never listens") on the one path his fact did not reach Meta: nothing was learned, the track stands as it was */
export const NO_ANSWER = "no answer" as const;
export async function trackFromBox(sharp: SharpLike, file: (i: number) => string, count: number, seed: TrackSeed, readSeen: (i: number) => Promise<{ width: number; height: number; data: Uint8ClampedArray | Uint8Array }>, at: { picture: number; dx: number; dy: number; mark?: TrackMark; /** (Dec 5 night, "Draw around it") the loop he drew round the thing there, picture pixels */ box?: [number, number, number, number] }, first: number, last: number): Promise<Map<number, HalfMask> | null | typeof NO_ANSWER> {
  const base = await trackOn(sharp, file, count, seed, readSeen); if (!base?.mk) return null;
  const keep = (masks: Map<number, HalfMask>, fromAt: number, toAt: number) => {
    const key = seedKey(file(0), seed), list = (corrections.get(key) ?? []).filter((c) => c.at !== at.picture);
    list.push({ first: fromAt, last: toAt, at: at.picture, masks }); corrections.set(key, list); if (corrections.size > 4) corrections.delete(corrections.keys().next().value!);
    if (!replaying) saveDrag(file(0), key, { picture: at.picture, dx: at.dx, dy: at.dy, first: fromAt, last: toAt, ...(at.mark ? { mark: at.mark } : {}) });
  };
  // (Dec 1) HIS MARK, rub: what the box took there is wrong where he rubbed. Nothing left = the thing is NOT on that frame - a fact,
  // kept like any other: that frame stays as it is, and the frames round it are only taken where both sides agree.
  const rubbedAway = (was: HalfMask | null): HalfMask | null => {
    if (!was || at.mark?.kind !== "rub") return was;
    const t = markTest(at.mark), m = was.m.slice(); let n = 0;
    for (let y = 0; y < was.h; y += 1) for (let x = 0; x < was.w; x += 1) { const q = y * was.w + x; if (m[q] && t(was.x0 + x, was.y0 + y)) m[q] = 0; if (m[q]) n += 1; }
    return n >= 6 ? { ...was, m, count: n } : null;
  };
  // (Dec 2, THE JUDGE) HIS CORRECTION IS A FACT, never refused: "it is here" (a box put on it, paint), "this bit is not it" (rub), "it is not on
  // this frame" (all rubbed away). It is one more frame the thing is known on, and the whole animation is worked out again with it.
  await base.done;
  // (Dec 4, 20:30 review) THE AI TRACKER: what he shows on a frame (the box put on it, paint, rub) is a FACT for Meta - one new run with every
  // fact he gave, so the frames round it are found again too (never a pixel follower after Meta)
  // (Dec 5, Fable B) also when his mark rides on the thing (the drag is a fact for the THING, his mark rides on it again), and every picture
  // of the clip is handed back: the whole clip was followed again from his drag
  if (base.ai) {
    if (at.mark?.kind === "paint" && !maskOfTest(markTest(at.mark), base.ai.hw, base.ai.hh)) return null;
    if (await aiAgain(sharp, file, count, seed, base, [at])) {
      if (!replaying) saveDrag(file(0), seedKey(file(0), seed), { picture: at.picture, dx: at.dx, dy: at.dy, first, last, ...(at.mark ? { mark: at.mark } : {}), ...(at.box ? { box: at.box } : {}) });
      return new Map(base.masks);
    }
  }
  // (Dec 6, Arthur's review: his three loops never reached Meta, the code ran on into the old "a thing that goes" branch below, which slid the
  // OLD wrong shape to his spot on that ONE picture, and the page said "Got it") THE ONE PATH HAS NO OTHER WAY: his fact reaches Meta, or it is
  // said plainly that it did not. None of the old followers below may answer in Meta's place.
  if (base.way === "one path" || process.env.MF_PATH === "one") return NO_ANSWER;
  // (Dec 2, "arms and legs") where he put the box or painted = that part of the body is THERE; rubbed all away = not on that frame. The whole story is
  // told again with everything he ever showed
  // (Dec 3, big objects) a big thing that goes: what he shows on a frame is what goes there
  if (base.gone && (base.gone.has(at.picture) || !base.jump)) {
    const G = base.gone, had = G.get(at.picture) ?? null, home = G.get(seed.own)!; let now: HalfMask | null = null;
    if (at.mark?.kind === "rub") { now = rubbedAway(had); if (now) now.all = true; }
    else if (at.mark?.kind === "paint") { const F = await readHalf(sharp, file, seed.own, at.picture), add = maskOfTest(markTest(at.mark), F.w, F.h); if (!add) return null; now = { ...(had ? unite(had, add) : add), all: true }; }
    else { const near = had ?? home, [hx, hy] = centre(home), [nx, ny] = centre(near); now = { ...near, x0: near.x0 + Math.round(hx + at.dx / 2 - nx), y0: near.y0 + Math.round(hy + at.dy / 2 - ny), keep: undefined, all: true }; }
    if (now) { G.set(at.picture, now); base.masks.set(at.picture, now); base.lost.delete(at.picture); } else { G.delete(at.picture); base.masks.delete(at.picture); base.lost.add(at.picture); }
    if (!replaying) saveDrag(file(0), seedKey(file(0), seed), { picture: at.picture, dx: at.dx, dy: at.dy, first, last, ...(at.mark ? { mark: at.mark } : {}) });
    const res = new Map<number, HalfMask>(); for (let i = Math.max(0, first); i <= Math.min(count - 1, last); i += 1) { const m = G.get(i) ?? base.masks.get(i); if (m) res.set(i, m); } return res;
  }
  if (base.body) {
    const B = base.body, had = base.masks.get(at.picture) ?? null, home = base.masks.get(seed.own); let to: [number, number] | null = null, own1: HalfMask | null | undefined;
    if (at.mark?.kind === "paint") { const m = maskOfTest(markTest(at.mark), B.hw, B.hh); if (!m) return null; const c = centre(m); to = [c[0], c[1]]; }
    else if (at.mark?.kind === "rub") own1 = rubbedAway(had);
    else { if (!home) return null; const c = centre(home); to = [c[0] + at.dx / 2, c[1] + at.dy / 2]; }
    if (own1 === undefined) bodySet(B, at.picture, to); else if (own1 === null) bodySet(B, at.picture, null);
    if (!own1) { const g = await bodyMasks(B); base.masks.clear(); base.lost.clear(); for (const [i, m] of g.masks) base.masks.set(i, m); for (const i of g.lost) base.lost.add(i); } else base.masks.set(at.picture, own1);
    if (!replaying) saveDrag(file(0), seedKey(file(0), seed), { picture: at.picture, dx: at.dx, dy: at.dy, first, last, ...(at.mark ? { mark: at.mark } : {}) });
    const res = new Map<number, HalfMask>(); for (let i = Math.max(0, first); i <= Math.min(count - 1, last); i += 1) { const m = base.masks.get(i); if (m) res.set(i, m); } return res;
  }
  if (base.jump) {
    const J = base.jump, had = base.masks.get(at.picture) ?? null, home = J.facts[0].mask; let fact: HalfMask | null = null;
    if (at.mark?.kind === "paint") { const F = await readHalf(sharp, file, seed.own, at.picture), add = thingOf(F, markTest(at.mark)) ?? maskOfTest(markTest(at.mark), J.w, J.h); if (!add) return null; fact = had && overlap(had, add) > 0 ? unite(had, add) : add; }
    else if (at.mark?.kind === "rub") fact = rubbedAway(had);
    else { if (!home) return null; const near = had ?? home, sx = Math.round(at.dx / 2), sy = Math.round(at.dy / 2), [hx, hy] = centre(home), [nx, ny] = centre(near), shape = had ? near : home; fact = { ...shape, x0: shape.x0 + Math.round(hx + sx - nx), y0: shape.y0 + Math.round(hy + sy - ny), keep: undefined }; }
    J.facts = [J.facts[0], ...J.facts.slice(1).filter((f) => f.picture !== at.picture)]; if (at.picture === seed.own) J.facts[0] = { picture: seed.own, mask: fact ?? home }; else J.facts.push({ picture: at.picture, mask: fact });
    J.still = false; judge(base, count);
    if (!replaying) saveDrag(file(0), seedKey(file(0), seed), { picture: at.picture, dx: at.dx, dy: at.dy, first, last, ...(at.mark ? { mark: at.mark } : {}) });
    const res = new Map<number, HalfMask>(); for (let i = Math.max(0, first); i <= Math.min(count - 1, last); i += 1) { const m = base.masks.get(i); if (m) res.set(i, m); } return res;
  }
  // (Dec 2, THE BRAIN) his box / his mark on a frame is a PIN there: "this is it" (paint, or the box put on it), "not this" (rub) or
  // "not on this frame" (rubbed all away). The whole animation is linked again with every pin he ever gave - a mistake he fixed never
  // comes back - and the one answer is updated everywhere.
  if (base.graph) {
    const br = base.graph.brain, pin = br.pins.get(at.picture) ?? {}, had = base.masks.get(at.picture) ?? null;
    if (at.mark?.kind === "paint") { const t = markTest(at.mark), m = maskOfTest(t, br.maps[at.picture].w, br.maps[at.picture].h); if (!m) return null; pin.force = m; }
    else if (at.mark?.kind === "rub") { const t = markTest(at.mark), left = rubbedAway(had);
      if (!left) pin.force = null; else { const cut = had ? cutOf(had, t) : null; if (cut) pin.ban = [...(pin.ban ?? []), cut]; } }
    else { const om0 = base.masks.get(seed.own); if (!om0) return null; const sx = Math.round(at.dx / 2), sy = Math.round(at.dy / 2); pin.force = { ...om0, x0: om0.x0 + sx, y0: om0.y0 + sy, keep: undefined }; }
    br.pins.set(at.picture, pin);
    const res = brainRun(br, base.graph.inStroke), own0 = base.masks.get(seed.own);
    base.masks.clear(); base.lost.clear(); base.unsure?.clear();
    for (const [i, m] of res.masks) base.masks.set(i, m); for (const i of res.lost) base.lost.add(i); for (const i of res.unsure) base.unsure?.add(i);
    if (own0) { base.masks.set(seed.own, own0); base.lost.delete(seed.own); base.unsure?.delete(seed.own); }
    if (!replaying) saveDrag(file(0), seedKey(file(0), seed), { picture: at.picture, dx: at.dx, dy: at.dy, first, last, ...(at.mark ? { mark: at.mark } : {}) });
    const out = new Map<number, HalfMask>(); for (let i = Math.max(0, first); i <= Math.min(count - 1, last); i += 1) { const m = base.masks.get(i); if (m) out.set(i, m); }
    return out;
  }
  // (Dec 2) THE THING AND THE REST: his box / his mark on that frame is the fact there - the drawing under it is the thing there (paint:
  // "this too"; rub: "not this" - and what he rubbed off is followed on its own and never taken again on any frame)
  if (base.label) {
    await base.done;
    const pal = base.label.pal, F = await readHalf(sharp, file, seed.own, at.picture), load = (i: number) => readHalf(sharp, file, seed.own, i);
    let startM: HalfMask | null = null;
    const had = decidedMask(file(0), seed, at.picture, base).m;
    if (at.mark?.kind === "paint") { const add = thingUnder(F, pal, markTest(at.mark)); if (!add) return null; startM = had ? unite(had, add) : add; }
    else if (at.mark?.kind === "rub") {
      startM = rubbedAway(had);
      if (had) { const banM = cutOf(had, markTest(at.mark));
        if (banM) { const tb = await labelFollow(load, at.picture, banM, pal, 0, count - 1).catch(() => null);
          const bk = seedKey(file(0), seed), bl = (bans.get(bk) ?? []).filter((b) => b.at !== at.picture), bmasks = tb ? tb.masks : new Map<number, HalfMask>();
          bmasks.set(at.picture, banM); bl.push({ at: at.picture, masks: bmasks }); bans.set(bk, bl); } }
      if (!startM) { keep(new Map(), at.picture, at.picture); return new Map(); }
    } else { const om0 = base.masks.get(seed.own); if (!om0) return null; const sx = Math.round(at.dx / 2), sy = Math.round(at.dy / 2);
      startM = thingUnder(F, pal, (x, y) => { const X = x - sx - om0.x0, Y = y - sy - om0.y0; return X >= 0 && Y >= 0 && X < om0.w && Y < om0.h && om0.m[Y * om0.w + X] === 1; }, 3); }
    if (!startM) return null;
    const tr = await labelFollow(load, at.picture, startM, pal, Math.max(0, first), Math.min(count - 1, last));
    tr.masks.set(at.picture, startM);
    keep(tr.masks, first, last);
    return tr.masks;
  }
  // (Dec 2) A LIMB-PART (black lines): his box / his mark on that frame is the fact there, and the same stretch of line is followed
  // from there both ways. What he rubbed off is followed too, and never taken again on any frame.
  if (base.limb) {
    await base.done;
    const F = await readHalf(sharp, file, seed.own, at.picture), load = (i: number) => readHalf(sharp, file, seed.own, i);
    let startM: HalfMask | null = null;
    const had = decidedMask(file(0), seed, at.picture, base).m;
    if (at.mark?.kind === "paint") { const add = limbUnder(F, markTest(at.mark)); if (!add) return null; startM = had ? unite(had, add) : add; }
    else if (at.mark?.kind === "rub") {
      startM = rubbedAway(had);
      if (had) { const t = markTest(at.mark), banM = cutOf(had, t);
        if (banM) { const bm = await limbFromMask(F, banM); const tb = bm ? await limbFollow(load, at.picture, bm, 0, count - 1).catch(() => null) : null;
          const bk = seedKey(file(0), seed), bl = (bans.get(bk) ?? []).filter((b) => b.at !== at.picture), bmasks = tb ? tb.masks : new Map<number, HalfMask>();
          bmasks.set(at.picture, banM); bl.push({ at: at.picture, masks: bmasks }); bans.set(bk, bl); } }
      if (!startM) { keep(new Map(), at.picture, at.picture); return new Map(); }
    } else startM = limbPlace(F, base.limb, at.dx / 2, at.dy / 2);
    if (!startM) return null;
    const model = await limbFromMask(F, startM); if (!model) return null;
    const tr = await limbFollow(load, at.picture, model, Math.max(0, first), Math.min(count - 1, last));
    tr.masks.set(at.picture, startM);
    keep(tr.masks, first, last);
    return tr.masks;
  }
  // (SPEC-0034 piece 3) A PART: his drag says "the part is HERE on this frame" and "the tip it had here is NOT it" - rebuilt from there
  // both ways from each frame's whole thing, kept (memory + disk), and read by the boxes, the preview and the change alike
  if (base.part) {
    await base.done;
    const om0 = base.masks.get(seed.own); if (!om0) return null;
    let cx = om0.x0 + om0.w / 2 + at.dx / 2, cy = om0.y0 + om0.h / 2 + at.dy / 2;
    if (process.env.MF_DEBUG) console.log("trackFromBox", { at: at.picture, mark: at.mark?.kind, part: Boolean(base.part) });
    if (at.mark?.kind === "rub") {
      // (a part he rubbed on another frame: that pick is NOT it there; with nothing left of it, the part is not on that frame)
      const was = decidedMask(file(0), seed, at.picture, base).m, left = rubbedAway(was);
      if (!left) { keep(new Map(), at.picture, at.picture); return new Map(); }
      cx = left.x0 + left.w / 2; cy = left.y0 + left.h / 2;
    } else if (at.mark) {
      // (a part he painted over on another frame: HERE is where it is - its middle)
      const t = markTest(at.mark); let sx = 0, sy = 0, n = 0;
      for (let y = at.mark.y >> 1; y < (at.mark.y + at.mark.h) >> 1; y += 1) for (let x = at.mark.x >> 1; x < (at.mark.x + at.mark.w) >> 1; x += 1) if (t(x, y)) { sx += x; sy += y; n += 1; }
      if (!n) return null; cx = sx / n; cy = sy / n;
    }
    // ("not that" = only the pick he moved the box AWAY from, on the frame he dragged on; right picks elsewhere stay right)
    const wrong = new Map<number, number>(); { const t = base.part.tips.get(at.picture), w2 = base.part.w; if (t !== undefined && Math.hypot((t % w2) - cx, ((t / w2) | 0) - cy) > 20) wrong.set(at.picture, t); }
    const masks = partFromDrag(base.part.model, base.part.wholes, base.part.w, base.part.h, at.picture, cx, cy, wrong, Math.max(0, first), Math.min(count - 1, last));
    if (!masks.size) return null;
    keep(masks, first, last);
    return masks;
  }
  const meta = await sharp(file(seed.own)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2);
  const read = (i: number) => sharp(file(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "linear", fit: "fill" }).raw().toBuffer({ resolveWithObject: true }).then((r) => {
    const n = r.info.width * r.info.height, rgb = new Uint8Array(n * 3), ch = r.info.channels;
    for (let q = 0; q < n; q += 1) { rgb[q * 3] = r.data[q * ch]; rgb[q * 3 + 1] = r.data[q * ch + 1]; rgb[q * 3 + 2] = r.data[q * ch + 2]; }
    return { w: r.info.width, h: r.info.height, rgb } as Half;
  });
  const halves = new Map<number, Promise<Half>>();
  const asked = new Set<number>();
  const load = (i: number) => { for (let k = -6; k <= 6; k += 1) { const j = i + k; if (j >= first && j <= last && !asked.has(j)) { asked.add(j); halves.set(j, read(j)); } } if (!halves.has(i)) halves.set(i, read(i)); const got = halves.get(i)!; if (halves.size > 40) for (const j of halves.keys()) { if (halves.size <= 40) break; if (Math.abs(j - i) > 8) halves.delete(j); } return got; };
  const own = await read(seed.own), om = base.masks.get(seed.own); if (!om) return null;
  // (near his box: what is MADE like the thing - in whatever pose it is in there; else its own shape where his box says)
  const F = await read(at.picture), SF = segment(F), cx = om.x0 + om.w / 2 + at.dx / 2, cy = om.y0 + om.h / 2 + at.dy / 2;
  // (Dec 1) HIS MARK is the truth on that frame - exactly, the same way his first stroke was read: what he painted over there IS the
  // thing there; what he rubbed is NOT. Followed from there both ways with the memory of his own frame.
  let markM: HalfMask | null | undefined;
  // (paint = MORE of it: what he painted over joins what the box already had there - a wing it missed; on a grey frame it is all)
  if (at.mark?.kind === "paint") { const add = thingOnOwn(F, SF, markTest(at.mark)); if (!add) return null; const had = decidedMask(file(0), seed, at.picture, base).m; markM = had ? unite(had, add) : add; }
  else if (at.mark?.kind === "rub") {
    const was = decidedMask(file(0), seed, at.picture, base).m;
    markM = rubbedAway(was);
    // (the rubbed-off bit, as a thing of its own: what the box took there that he says is NOT it)
    if (was) { const t = markTest(at.mark), m = new Uint8Array(was.w * was.h); let n = 0, x0 = was.w, y0 = was.h, x1 = -1, y1 = -1;
      for (let y = 0; y < was.h; y += 1) for (let x = 0; x < was.w; x += 1) { const q = y * was.w + x; if (was.m[q] && t(was.x0 + x, was.y0 + y)) { m[q] = 1; n += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      if (n >= 12) { const bw = x1 - x0 + 1, bh = y1 - y0 + 1, bm = new Uint8Array(bw * bh); for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) bm[y * bw + x] = m[(y0 + y) * was.w + x0 + x];
        const banM: HalfMask = { x0: was.x0 + x0, y0: was.y0 + y0, w: bw, h: bh, m: bm, count: n };
        const tb = await trackThingFlow(load, at.picture, banM, 0, count - 1, (_i, f) => segment(f), makeupOf(F, SF, banM), undefined, remember(F, banM)).catch(() => null);
        const bk = seedKey(file(0), seed), bl = (bans.get(bk) ?? []).filter((b) => b.at !== at.picture), bmasks = tb ? tb.masks : new Map<number, HalfMask>();
        bmasks.set(at.picture, banM); bl.push({ at: at.picture, masks: bmasks }); bans.set(bk, bl); } }
    if (process.env.MF_DEBUG && at.mark) { const t = markTest(at.mark); let inMark = 0, inBoth = 0; for (let y = at.mark.y >> 1; y < (at.mark.y + at.mark.h) >> 1; y += 1) for (let x = at.mark.x >> 1; x < (at.mark.x + at.mark.w) >> 1; x += 1) if (t(x, y)) { inMark += 1; if (was && x >= was.x0 && y >= was.y0 && x < was.x0 + was.w && y < was.y0 + was.h && was.m[(y - was.y0) * was.w + x - was.x0]) inBoth += 1; } console.log("mark px", inMark, "in thing", inBoth, "was box", was && [was.x0, was.y0, was.w, was.h], "mark", at.mark.x, at.mark.y, at.mark.w, at.mark.h, at.mark.bits.length); }
    if (process.env.MF_DEBUG) console.log("MARK rub", { was: was?.count, left: markM?.count, bans: bans.get(seedKey(file(0), seed))?.length, part: Boolean(base.part) });
    if (!markM) { keep(new Map(), at.picture, at.picture); return new Map(); }
  }
  const near = markM ? null : findByMakeup(F, SF, base.mk, { x: cx, y: cy }, base.mk.count, Math.max(om.w, om.h) / 2 + 20);
  const got = near ? null : byOwnShape(own, om, F, at.dx / 2, at.dy / 2, base.mk);
  let startM: HalfMask = markM ?? (near ? fillInside(F, near, base.mk) : got ? got.mask : { ...om, x0: om.x0 + Math.round(at.dx / 2), y0: om.y0 + Math.round(at.dy / 2) });
  // (Nov 30, the horse: what is under his box must LOOK like the thing - else it is not on this frame, and nothing there is taken)
  if (base.memory && !markM) { const mem = base.memory, own0 = await read(seed.own), bar = 0.5 * Math.max(0.3, looksLike(own0, om, mem)); if (looksLike(F, startM, mem) < bar) { const near0 = findByMakeup(F, SF, base.mk, { x: cx, y: cy }, base.mk.count, Math.max(om.w, om.h) + 20); const alt = near0 ? fillInside(F, near0, base.mk) : null; if (alt && looksLike(F, alt, mem) >= bar) startM = alt; else return null; } }
  // (what was already followed onto this frame lies right under his box - he only nudged it: that finer shape is the thing there)
  if (!markM) { const was = base.masks.get(at.picture);
    if (was) { const wx = was.x0 + was.w / 2, wy = was.y0 + was.h / 2; if (Math.abs(wx - cx) <= 0.25 * Math.max(was.w, 8) && Math.abs(wy - cy) <= 0.25 * Math.max(was.h, 8)) startM = was; } }
  const pool = new Map<number, Promise<Seg>>();
  const segOf = (i: number, f: Half) => { let p = pool.get(i); if (!p) { p = Promise.resolve(segment(f)); pool.set(i, p); } for (const j of pool.keys()) if (Math.abs(j - i) > 3) pool.delete(j); return p; };
  // (a mark: his frame's memory is used as it is - never loosened by what he showed elsewhere; a rub must never teach "more")
  const tr = await trackThingFlow(load, at.picture, startM, Math.max(0, first), Math.min(count - 1, last), segOf, base.mk, undefined, at.mark ? remember(F, startM, remember(own, om)) : base.memory);
  // (and what he showed there is kept: the next time he puts a box right, it is known from all of them)
  if (!at.mark) base.memory = tr.memory;
  tr.masks.set(at.picture, startM);
  // (Nov 30 council, step 2) his drag is kept ON DISK too, next to the animation: after a server restart it is used again, never lost
  keep(tr.masks, first, last);
  return tr.masks;
}

/** a frame at half size, as the following reads it */
const halfCache = keep("half pictures", () => new Map<string, Promise<Half>>());
function readHalf(sharp: SharpLike, file: (i: number) => string, own: number, i: number): Promise<Half> {
  const key = file(i); let p = halfCache.get(key); if (p) return p;
  p = (async () => { const meta = await sharp(file(own)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2);
    const r = await sharp(file(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "linear", fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
    const n = r.info.width * r.info.height, rgb = new Uint8Array(n * 3), ch = r.info.channels;
    for (let q = 0; q < n; q += 1) { rgb[q * 3] = r.data[q * ch]; rgb[q * 3 + 1] = r.data[q * ch + 1]; rgb[q * 3 + 2] = r.data[q * ch + 2]; }
    return { w: r.info.width, h: r.info.height, rgb } as Half; })();
  halfCache.set(key, p); while (halfCache.size > 40) halfCache.delete(halfCache.keys().next().value!);
  return p;
}
/** his mark as a half-size mask */
function maskOfTest(t: (x: number, y: number) => boolean, W: number, H: number): HalfMask | null {
  let x0 = W, y0 = H, x1 = -1, y1 = -1; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (t(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null; const w = x1 - x0 + 1, h = y1 - y0 + 1, m = new Uint8Array(w * h); let n = 0;
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (t(x0 + x, y0 + y)) { m[y * w + x] = 1; n += 1; }
  return { x0, y0, w, h, m, count: n };
}
/** the bit of a mask his mark covers (what he rubbed off it) */
function cutOf(was: HalfMask, t: (x: number, y: number) => boolean): HalfMask | null {
  const m = new Uint8Array(was.w * was.h); let n = 0, x0 = was.w, y0 = was.h, x1 = -1, y1 = -1;
  for (let y = 0; y < was.h; y += 1) for (let x = 0; x < was.w; x += 1) { const q = y * was.w + x; if (was.m[q] && t(was.x0 + x, was.y0 + y)) { m[q] = 1; n += 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  if (n < 12) return null; const bw = x1 - x0 + 1, bh = y1 - y0 + 1, bm = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) bm[y * bw + x] = m[(y0 + y) * was.w + x0 + x];
  return { x0: was.x0 + x0, y0: was.y0 + y0, w: bw, h: bh, m: bm, count: n };
}

let replaying = false;
const dragFile = (file0: string) => join(dirname(dirname(dirname(file0))), "multiframe-drags.json");
const versionOf = (file0: string) => basename(dirname(dirname(file0)));
type Drag = { picture: number; dx: number; dy: number; first: number; last: number; mark?: TrackMark; box?: [number, number, number, number] };
function saveDrag(file0: string, key: string, d: Drag) {
  if (process.env.MF_NO_LOG) return;
  try { const f = dragFile(file0); let all: Record<string, Drag[]> = {}; try { all = JSON.parse(readFileSync(f, "utf8")); } catch { all = {}; }
    const k = `${versionOf(file0)}|${key}`, list = (all[k] ?? []).filter((x) => x.picture !== d.picture); list.push(d); all[k] = list.slice(-40);
    writeFileSync(f, JSON.stringify(all)); } catch { /* (never in the way) */ }
}
/** (Dec 5, Fable B, Arthur: "Meta must learn it for the WHOLE animation") his drags on the AI tracker's thing are FACTS: one new Meta run over
 *  the whole clip that walks outwards from every fact (serve.py order_of); there the card takes the real thing under his box, and what it had
 *  there before (when that is something else) as "not that one". Every picture is replaced. false = Meta did not answer (the old ways go on). */
async function aiAgain(sharp: SharpLike, file: (i: number) => string, count: number, seed: TrackSeed, base: Tracked, drags: { picture: number; dx: number; dy: number; mark?: TrackMark; box?: [number, number, number, number] }[]): Promise<boolean> {
  // (Dec 5 night) his thing is a part of a whole thing: his drags are facts for the WHOLE thing (Meta follows it), his part is cut out again after
  if (process.env.MF_PATH === "one") return thingAgain(file, count, seed, base, drags);   // (Dec 6, the one path: his drags and loops are facts for the card, never refused)
  const A = base.ai!, PO = A.partOf, cur = PO ? PO.wholes : A.small ? A.things : base.masks, home = PO ? PO.whole : cur?.get(seed.own) ?? (A.small ? A.thing : A.ask); if (!cur || !home) return false;
  const none: HalfMask = { x0: 0, y0: 0, w: 1, h: 1, m: new Uint8Array(1), count: 0 };   // (all rubbed away: "it is not on this frame" - a fact too)
  const rubbed = (was: HalfMask | null, mk: TrackMark): HalfMask | null => { if (!was) return null; const t = markTest(mk), m = was.m.slice(); let n = 0;
    for (let y = 0; y < was.h; y += 1) for (let x = 0; x < was.w; x += 1) { const q = y * was.w + x; if (m[q] && t(was.x0 + x, was.y0 + y)) m[q] = 0; if (m[q]) n += 1; }
    return n >= 6 ? { ...was, m, count: n } : null; };
  let more = A.more, ask = PO ? PO.whole : A.small ? A.thing! : A.ask;
  for (const at of drags) {
    const had = cur.get(at.picture) ?? null; let fact: HalfMask | null;
    if (at.mark?.kind === "paint") { const add = maskOfTest(markTest(at.mark), A.hw, A.hh); if (!add) continue; fact = had ? unite(had, add) : add; }
    else if (at.mark?.kind === "rub") fact = rubbed(had, at.mark);
    // (a part: the box he moved is his PART's box - the whole thing as it is on his picture, moved the same way, so its part lands under his box)
    else if (PO) fact = { ...home, x0: home.x0 + Math.round(at.dx / 2), y0: home.y0 + Math.round(at.dy / 2) };
    else { const near = had ?? home, [hx, hy] = centre(home), [nx, ny] = centre(near); fact = { ...near, x0: near.x0 + Math.round(hx + at.dx / 2 - nx), y0: near.y0 + Math.round(hy + at.dy / 2 - ny), keep: undefined, all: undefined, zone: undefined }; }
    if (at.picture === seed.own) { if (fact && !PO) ask = fact; continue; }
    // (Dec 5 night) "Draw around it": the loop he drew goes to Meta as its own BOX question on that picture (half pixels) - Meta's best kind of
    // hint - and the card takes the thing in it. A part of a whole thing: the box he moved is round his part; the card finds the whole thing there.
    const lp: [number, number, number, number] | undefined = at.mark ? undefined : at.box ? [Math.floor(at.box[0] / 2), Math.floor(at.box[1] / 2), Math.ceil(at.box[2] / 2), Math.ceil(at.box[3] / 2)] : PO ? [PO.part.x0 + Math.round(at.dx / 2), PO.part.y0 + Math.round(at.dy / 2), PO.part.w, PO.part.h] : undefined;
    more = [...more.filter((f) => f.picture !== at.picture && f.picture !== seed.own), { picture: at.picture, mask: fact ?? none, kind: at.mark?.kind ?? "box", ...(!at.mark && had ? { not: had } : {}), ...(lp ? { loop: lp } : {}) }];
  }
  // (cost) only boxes he dragged / loops he drew, and Meta's last answer is still here: the card gets it along and follows only the new ones
  const fresh = more.filter((f) => drags.some((d) => d.picture === f.picture)), useHave = Boolean(A.raw) && fresh.length > 0 && drags.every((d) => !d.mark && d.picture !== seed.own);
  const run = samRun(file, count, seed.own, ask, A.hw, A.hh, useHave ? { more: fresh, whole: false, ...climbSure(), have: { ...A.raw!, fixed: more.filter((f) => !fresh.includes(f)).map((f) => f.picture) } } : { more, whole: false, ...climbSure() });
  if (!(await run.done)) return false;
  A.raw = run.story ? undefined : { masks: new Map(run.masks), scores: new Map(run.scores), stamp: run.key.slice(-24) + Date.now().toString(36) };
  // (a box he put on it: the card's own answer there IS the real thing under his box - kept as the fact; paint and rub as he gave them)
  const facts = more.map((f) => (f.kind === "box" && run.masks.get(f.picture)?.count ? { ...f, mask: run.masks.get(f.picture)! } : f));
  let { st, grey } = checked({ name: "mark", ask, masks: run.masks, scores: run.scores }, count, seed.own, facts, run.story || Boolean(PO)); st.set(seed.own, ask);
  const read = halfReader(sharp, file, A.hw, A.hh);
  if (A.all) await firstThis(() => finishAll(read, count, seed.own, st, ask, A.grain ?? 0, run.otherMasks)).catch(() => 0);
  if (A.all) { const wholes = await firstThis(() => shaped(st, seed.own, count, read, PO ? { part: PO.part, whole: PO.whole } : null, A.joined === true && !seed.gone)).catch(() => undefined); if (PO && wholes) { PO.wholes = wholes; st.set(seed.own, PO.part); } }
  let things: Map<number, HalfMask> | undefined;
  if (A.small) { things = new Map(st); const r = await firstThis(() => rideMark(read, count, seed.own, st, A.mark)).catch(() => null); if (r) { for (const i of st.keys()) if (!r.has(i)) grey.add(i); st = r; } st.set(seed.own, A.mark); }
  const zone = { x0: A.mark.x0, y0: A.mark.y0, w: A.mark.w, h: A.mark.h, m: A.mark.m };
  base.masks.clear(); base.lost.clear(); base.unsure?.clear(); base.gone?.clear();
  for (const [i, m] of st) { const v = seed.gone ? { ...m, all: true, zone } : m; base.masks.set(i, v); base.gone?.set(i, v); }
  for (let i = 0; i < count; i += 1) if (!st.has(i)) (grey.has(i) ? base.unsure : base.lost)?.add(i);
  A.more = facts; if (A.small) { A.thing = ask; A.things = things; } else if (!PO) A.ask = ask;
  console.log(`[multi-frame] AI tracker with his ${more.length} fact${more.length === 1 ? "" : "s"} (followed again from each, whole clip): found on ${st.size} of ${count}, not sure on ${grey.size}`);
  return true;
}
const restored = new Set<string>();
/** his drags saved on disk for this thing, followed again once after a restart (so the boxes and the change use them) */
export async function restoreDrags(sharp: SharpLike, file: (i: number) => string, count: number, seed: TrackSeed, readSeen: (i: number) => Promise<{ width: number; height: number; data: Uint8ClampedArray | Uint8Array }>): Promise<void> {
  const key = seedKey(file(0), seed); if (restored.has(key)) return; restored.add(key);
  if (corrections.get(key)?.length) return;
  let list: Drag[] = []; try { list = (JSON.parse(readFileSync(dragFile(file(0)), "utf8")) as Record<string, Drag[]>)[`${versionOf(file(0))}|${key}`] ?? []; } catch { list = []; }
  replaying = true;
  try {
    // (Dec 5, Fable B) the AI tracker: ONE Meta run with all his saved drags, not one per drag
    if (list.length) { const base = await trackOn(sharp, file, count, seed, readSeen); await base?.done;
      if (base?.ai) { const A = base.ai, ok = list.filter((d) => d.mark?.kind !== "paint" || maskOfTest(markTest(d.mark), A.hw, A.hh)); if (!ok.length || (await aiAgain(sharp, file, count, seed, base, ok).catch(() => false))) return; }
      // (the one path: Meta or nothing - its saved facts are never handed to the old followers below; they are tried again at his next question)
      if (base?.way === "one path") { restored.delete(key); return; } }
    for (const d of list) await trackFromBox(sharp, file, count, seed, readSeen, { picture: d.picture, dx: d.dx, dy: d.dy, ...(d.mark ? { mark: d.mark } : {}), ...(d.box ? { box: d.box } : {}) }, d.first, d.last).catch(() => null); }
  finally { replaying = false; }
}
/** (Dec 3) how his move, his size and his turn are made on this frame: round the thing's own middle there */
export function placeHere(base: Tracked, own: number, picture: number, hm: HalfMask, place: Place): PlaceHere {
  if (!base.mids) base.mids = middles(base.gone ? new Map([...base.masks, ...base.gone]) : base.masks, own);
  const home = base.gone?.get(own) ?? base.masks.get(own), turn = base.turns?.get(picture), big = base.bigs?.get(picture);
  // (said for the middle of what he lifted: for the thing's own middle it is this far)
  const at0 = home ? base.mids.get(own) ?? [2 * home.x0 + home.w, 2 * home.y0 + home.h] : null, t: [number, number] = place.from && at0 ? [place.t[0] + (place.m[0] - 1) * (at0[0] - place.from[0]) + place.m[1] * (at0[1] - place.from[1]), place.t[1] + place.m[2] * (at0[0] - place.from[0]) + (place.m[3] - 1) * (at0[1] - place.from[1])] : place.t;
  return { m: place.m, t, ...(place.copy ? { copy: true } : {}), at: base.mids.get(picture) ?? [2 * hm.x0 + hm.w, 2 * hm.y0 + hm.h], ...(turn ? { turn } : {}), ...(big && big !== 1 ? { big } : {}), ...(base.under ? { under: true } : {}), ...(home && picture !== own ? { shape: home, home: base.mids.get(own) ?? [2 * home.x0 + home.w, 2 * home.y0 + home.h] } : {}) };
}
/** the thing whole, lifted off his frame (once for a change) - only when it is asked for a frame where it touches the picture's edge */
export async function placeWhole(base: Tracked, seed: TrackSeed, picture: number, hm: HalfMask, place: Place, read: (i: number) => Promise<{ width: number; height: number; data: Uint8Array | Uint8ClampedArray }>): Promise<PlaceHere> {
  const own = seed.own; base.colours ??= read(own).then((pic) => thingColours(pic, seed)).catch(() => null); const colours = await base.colours; if (process.env.MF_DEBUG) console.log("place", picture, { gone: Boolean(base.gone), all: hm.all, colours: Boolean(colours), box: [hm.x0, hm.y0, hm.w, hm.h] });
  const at: PlaceHere = { ...placeHere(base, own, picture, hm, place), ...(colours ? { colours } : {}) }, home = base.gone?.get(own) ?? base.masks.get(own); if (!home || picture === own || !base.gone) return at;
  // (a thing that keeps its look: how it looks on his frame, and where it stands here)
  const seats = colours ? null : (await base.seats?.()) ?? null, seat = seats?.get(picture);
  if (seat) { base.look ??= read(own).then((pic) => { const bytes = Buffer.from(seed.bits, "base64"), data = new Uint8Array(seed.w * seed.h * 4); for (let y = 0; y < seed.h; y += 1) for (let x = 0; x < seed.w; x += 1) { const k = y * seed.w + x, X = seed.x + x, Y = seed.y + y; if (!(bytes[k >> 3] & (128 >> (k & 7))) || X < 0 || Y < 0 || X >= pic.width || Y >= pic.height) continue; const i = 4 * (Y * pic.width + X), a = pic.data[i + 3]; if (a < 12) continue; for (let c = 0; c < 3; c += 1) data[4 * k + c] = (pic.data[i + c] * a) / 255 + 255 - a; data[4 * k + 3] = 255; } return { x: seed.x, y: seed.y, w: seed.w, h: seed.h, data }; }).catch(() => null); const look = await base.look; if (look) { at.look = { ...look, dx: 2 * seat[0], dy: 2 * seat[1] }; const h0 = base.mids?.get(own); if (h0) at.at = [h0[0] + 2 * seat[0], h0[1] + 2 * seat[1]]; } }
  const still = (await base.still) ?? null; if (!still || !atEdge(hm, still.width, still.height) || atEdge(home, still.width, still.height)) return at;
  base.whole ??= read(own).then((pic) => liftOff(pic, home, { ...placeHere(base, own, own, home, place), ...(colours ? { colours } : {}) }, false, still, null)).catch(() => null);
  const whole = await base.whole; return whole ? { ...at, whole } : at;
}
/** where the thing is on a frame, as followed from a box HE put right (the nearest such frame), if any */
export function correctedMask(file0: string, seed: TrackSeed, picture: number): HalfMask | null {
  const list = corrections.get(seedKey(file0, seed)); if (!list) return null;
  let best: { d: number; m: HalfMask } | null = null;
  for (const c of list) { if (picture < c.first || picture > c.last) continue; const m = c.masks.get(picture); if (!m) continue; const d = Math.abs(picture - c.at); if (!best || d < best.d) best = { d, m }; }
  return best?.m ?? null;
}

const overlap = (a: HalfMask, b: HalfMask): number => {
  const x0 = Math.max(a.x0, b.x0), y0 = Math.max(a.y0, b.y0), x1 = Math.min(a.x0 + a.w, b.x0 + b.w), y1 = Math.min(a.y0 + a.h, b.y0 + b.h); let both = 0;
  for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (a.m[(y - a.y0) * a.w + x - a.x0] && b.m[(y - b.y0) * b.w + x - b.x0]) both += 1;
  return both / Math.max(1, a.count + b.count - both);
};
/** (Dec 1, Arthur's final plan) THE ONE ANSWER for a frame - the boxes, the preview and the change all read this.
 *  The frames he showed (his own frame, every mark, every box he dragged) are facts. A frame between two facts is taken only where
 *  BOTH sides find it in the same place (or both say it is not there); where they disagree, or only one side finds it, the frame is
 *  NOT SURE (grey) and left as it is - never a guess from one side. Past the last fact, the nearest one's following is used. */
export function decidedMask(file0: string, seed: TrackSeed, picture: number, base: Tracked): { m: HalfMask | null; grey: boolean } {
  { const g = base.gone?.get(picture); if (g) return { m: g, grey: false }; }
  // (the brain's answer already holds every pin he gave)
  if (base.graph || base.jump || base.body) return { m: base.masks.get(picture) ?? null, grey: Boolean(base.unsure?.has(picture)) };
  const d = decided0(file0, seed, picture, base);
  const bl = bans.get(seedKey(file0, seed)); if (!d.m || !bl?.length) return d;
  let m: HalfMask = d.m, cut = false;
  for (const b of bl) { const bm = b.masks.get(picture); if (!bm) continue; const mm = m.m.slice(); let n = 0;
    for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) { const q = y * m.w + x; if (!mm[q]) continue; const X = m.x0 + x - bm.x0, Y = m.y0 + y - bm.y0; if (X >= 0 && Y >= 0 && X < bm.w && Y < bm.h && bm.m[Y * bm.w + X]) { mm[q] = 0; cut = true; } if (mm[q]) n += 1; }
    m = { ...m, m: mm, count: n }; }
  if (!cut) return d;
  // (a wrong pick is something ATTACHED at the edge - a bush, a wing, the other hand. A ban never punches a hole INTO the thing: a
  // banned bit wholly inside it is the thing's own and goes back)
  { const w = m.w, h = m.h, out = new Uint8Array(w * h), st: number[] = [], orig = d.m!;
    const was = (x: number, y: number) => { const X = m.x0 + x - orig.x0, Y = m.y0 + y - orig.y0; return X >= 0 && Y >= 0 && X < orig.w && Y < orig.h && orig.m[Y * orig.w + X] === 1; };
    const push = (q: number) => { if (!m.m[q] && !out[q]) { out[q] = 1; st.push(q); } };
    for (let x = 0; x < w; x += 1) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y += 1) { push(y * w); push(y * w + w - 1); }
    // (outside = reachable from the edge through what is not the thing now AND was not the thing before; a ban cut that opens to the
    // outside lets the outside in - that is a bit at the edge, and it stays out)
    while (st.length) { const q = st.pop()!, x = q % w, y = (q / w) | 0; for (const [X, Y] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) { if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const r = Y * w + X; if (m.m[r] || out[r]) continue; if (!was(X, Y)) { out[r] = 1; st.push(r); } else { out[r] = 2; st.push(r); } } }
    const mm = m.m.slice(); let n = m.count;
    for (let q = 0; q < w * h; q += 1) if (!mm[q] && !out[q] && was(q % w, (q / w) | 0)) { mm[q] = 1; n += 1; }
    m = { ...m, m: mm, count: n }; }
  return m.count >= 6 ? { m, grey: false } : { m: null, grey: false };
}
function decided0(file0: string, seed: TrackSeed, picture: number, base: Tracked): { m: HalfMask | null; grey: boolean } {
  type A = { at: number; get: (i: number) => HalfMask | null | undefined };
  const fromBase = (i: number) => (base.unsure?.has(i) ? undefined : base.masks.get(i) ?? null);
  const anchors: A[] = [{ at: seed.own, get: fromBase }];
  for (const c of corrections.get(seedKey(file0, seed)) ?? []) anchors.push({ at: c.at, get: (i) => (i === c.at ? c.masks.get(i) ?? null : i >= c.first && i <= c.last ? (c.masks.get(i) ?? null) : undefined) });
  const exact = anchors.filter((a) => a.at === picture).pop(); if (exact) { const m = exact.get(picture); return { m: m ?? null, grey: m === undefined }; }
  // (what every fact he showed says about this frame; the nearest fact on each side)
  let L: A | null = null, R: A | null = null; const said: { a: A; m: HalfMask | null }[] = [];
  for (const a of anchors) { const m = a.get(picture); if (m === undefined && a.at !== seed.own) continue; if (m !== undefined) said.push({ a, m }); if (a.at < picture && (!L || a.at > L.at)) L = a; if (a.at > picture && (!R || a.at < R.at)) R = a; }
  const same = (x: HalfMask, y: HalfMask) => { const o = overlap(x, y), both = o * (x.count + y.count) / (1 + o); return both / Math.max(1, Math.min(x.count, y.count)) >= 0.5; };
  if (L && R) {
    // (between two facts: taken only where both sides find it in the same place, or both say it is not there)
    const l = L.get(picture), r = R.get(picture);
    if (l === undefined || r === undefined) return { m: null, grey: true };
    if (!l && !r) return { m: null, grey: false };
    if (!l || !r || !same(l, r)) return { m: null, grey: true };
  }
  // (the answer: the nearest fact's find, JOINED with every other fact's find of the same thing there - a mark that showed a wing adds
  // the wing; it never takes away what was already found right)
  const near = (L && R ? (picture - L.at <= R.at - picture ? L : R) : L ?? R); if (!near) return { m: null, grey: true };
  const m0 = near.get(picture); if (m0 === undefined) return { m: null, grey: true }; if (!m0) return { m: null, grey: false };
  let m = m0; for (const x of said) if (x.a !== near && x.m && same(m0, x.m)) m = unite(m, x.m);
  return { m, grey: false };
}

/** two masks as one (the box's thing + what he painted more) */
function unite(a: HalfMask, b: HalfMask): HalfMask {
  const x0 = Math.min(a.x0, b.x0), y0 = Math.min(a.y0, b.y0), x1 = Math.max(a.x0 + a.w, b.x0 + b.w), y1 = Math.max(a.y0 + a.h, b.y0 + b.h), w = x1 - x0, h = y1 - y0, m = new Uint8Array(w * h); let n = 0;
  for (const c of [a, b]) for (let y = 0; y < c.h; y += 1) for (let x = 0; x < c.w; x += 1) if (c.m[y * c.w + x]) { const q = (c.y0 + y - y0) * w + c.x0 + x - x0; if (!m[q]) { m[q] = 1; n += 1; } }
  return { x0, y0, w, h, m, count: n, ...(a.keep ?? b.keep ? { keep: a.keep ?? b.keep } : {}) };
}

/** (Dec 2) HOW THE THING MOVED from his frame to this one (where his added drawing must go): shifted as its middle moved, and turned
 *  as its long side turned (a long thing - a tail, an arm - only; a round one is not turned: its turn can't be seen). -> the move for
 *  applyFix: (dx, dy) of his drawing's middle, rot in degrees about that middle. */
export function addedPose(own: HalfMask, now: HalfMask, drawn: { x: number; y: number; width: number; height: number }): { dx: number; dy: number; rot: number } {
  const stats = (m: HalfMask) => { let n = 0, sx = 0, sy = 0; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { n += 1; sx += x; sy += y; }
    const cx = sx / Math.max(1, n), cy = sy / Math.max(1, n); let xx = 0, yy = 0, xy = 0;
    for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { xx += (x - cx) ** 2; yy += (y - cy) ** 2; xy += (x - cx) * (y - cy); }
    const tr = xx + yy, det = xx * yy - xy * xy, l1 = tr / 2 + Math.sqrt(Math.max(0, (tr * tr) / 4 - det)), l2 = tr / 2 - Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
    return { cx: (m.x0 + cx) * 2 + 1, cy: (m.y0 + cy) * 2 + 1, th: 0.5 * Math.atan2(2 * xy, xx - yy), long: l2 > 0 ? l1 / l2 : 99, len: 4 * 2 * Math.sqrt(Math.max(0, l1 / Math.max(1, n))) }; };
  const a = stats(own), b = stats(now);
  // (turned only with a thing long enough to show its turn - a tail it grows out of; a small bit of a body (a shoulder) only carries it)
  let th = 0; if (a.long > 2.5 && b.long > 2.5 && a.len >= 0.3 * Math.max(drawn.width, drawn.height)) { th = b.th - a.th; while (th > Math.PI / 2) th -= Math.PI; while (th <= -Math.PI / 2) th += Math.PI; }
  const C = [drawn.x + drawn.width / 2, drawn.y + drawn.height / 2], c = Math.cos(th), s = Math.sin(th), X = C[0] - a.cx, Y = C[1] - a.cy;
  const T = [b.cx + c * X - s * Y, b.cy + s * X + c * Y];
  return { dx: T[0] - C[0], dy: T[1] - C[1], rot: (th * 180) / Math.PI };
}
