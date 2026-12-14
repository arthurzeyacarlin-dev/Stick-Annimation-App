// (Dec 10, Arthur: "Edits take under 10 seconds" - his carrot leaves took 126 s.) Measured on his clip: "what is behind the thing"
// (fillBehind.ts) took 0.3-1.4 s a picture for his four leaf bunches, 259 pictures, all of it on the server's ONE thread - 158 s of work
// that also held up everything else the server did (reading and writing the pictures waited behind it).
// WHAT IS BEHIND IT, ON SEVERAL CORES. Helper threads do that work side by side - the very same code (they load fillBehind.ts and
// mendBehind.ts themselves), the very same pixels. The pictures' cut-outs are SHARED with the helpers (not copied: they are up to
// 700 MB for a big thing). If a helper cannot start or stops, the picture is worked out right here as before: never a different
// answer, only slower - and the helpers are started again for the next one. MF_BEHIND_POOL=0: as before.
import { Worker } from "node:worker_threads";
import { cpus } from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { HalfMask, Still } from "./pieceTrack.ts";
import type { Behind } from "./fillBehind.ts";
import { keep } from "./keep.ts";

type Crop = { x0: number; y0: number; w: number; h: number; data: Uint8Array };
export type BehindThing = { count: number; masks: ReadonlyMap<number, HalfMask>; crops: ReadonlyMap<number, Crop>; still: Still | null };
export type BehindJob = { i: number; hm: HalfMask; own?: number; cam?: [number, number] | null };
type Pool = { /** what is behind the thing on one picture; undefined = no helper could say (work it out here) */ run: (key: object, thing: () => BehindThing, job: BehindJob) => Promise<{ v: Behind | null; ms: number } | undefined>; forget: (key: object) => void; stop: () => void; size: number };

const SRC = `
const { parentPort, workerData } = require("node:worker_threads");
const things = new Map();
const ready = Promise.all([import(workerData.fill), import(workerData.mend), import(workerData.piece)]);
parentPort.on("message", async (m) => {
  if (m.forget) { things.delete(m.forget); return; }
  if (m.thing) { const t = m.thing; things.set(t.id, { count: t.count, masks: new Map(t.masks), crops: new Map(t.crops.map(([i, c]) => [i, { x0: c.x0, y0: c.y0, w: c.w, h: c.h, data: new Uint8Array(c.data) }])),
    still: t.still ? { width: t.still.width, height: t.still.height, data: new Uint8ClampedArray(t.still.data), ok: new Uint8Array(t.still.ok) } : null, col: null, not: null }); return; }
  try {
    const [F, M, P] = await ready, T = things.get(m.tid); if (!T) throw new Error("the thing is not known here");
    const t0 = performance.now();
    const st = T.still && m.cam && (m.cam[0] || m.cam[1]) ? P.slideStill(T.still, m.cam[0], m.cam[1]) : T.still;
    if (m.own !== undefined && T.not === null) { const oc = T.crops.get(m.own), om = T.masks.get(m.own); T.not = oc && om ? M.onlyThingColours(oc, om) : undefined; }
    let v = F.behindOn(m.i, T.count, new Map(T.masks).set(m.i, m.hm), T.crops, st, T.not);
    if (m.own !== undefined && process.env.MF_MEND !== "0") { const hc = T.crops.get(m.i), oc = T.crops.get(m.own), om = T.masks.get(m.own);
      if (hc && oc && om) { if (!T.col) T.col = M.thingColours(oc, om); try { v = M.mendBehind(hc, m.hm, T.col, v); } catch (e) {} } }
    const move = v && v.data.byteLength && v.ok.byteLength && v.data.buffer !== v.ok.buffer ? [v.data.buffer, v.ok.buffer] : [];
    parentPort.postMessage({ id: m.id, v, ms: performance.now() - t0 }, move);
  } catch (e) { parentPort.postMessage({ id: m.id, error: String(e) }); }
});
`;

const plain = (m: HalfMask): HalfMask => ({ x0: m.x0, y0: m.y0, w: m.w, h: m.h, m: m.m, count: m.count });

/** One pool for the server's whole life (the helpers are started once). */
export const behindPool = (): Pool => keep("behind helpers", newPool, (old) => old.stop());
function newPool(): Pool {
  const root = join(process.cwd(), "src", "lib", "multiFrame"), fill = join(root, "fillBehind.ts"), mend = join(root, "mendBehind.ts"), piece = join(root, "pieceTrack.ts");
  const never = !existsSync(fill) || !existsSync(mend) || !existsSync(piece) || process.env.MF_BEHIND_POOL === "0";
  const size = Math.max(1, Math.min(Number(process.env.MF_BEHIND_HELPERS ?? 3), cpus().length - 2));
  const workers: Worker[] = [], waiting = new Map<number, (r: { v: Behind | null; ms: number } | undefined) => void>(), busy = new Map<Worker, number>();
  let broken = never, stopped = false, id = 0, next = 0, gen = 0, died = 0, starts = 0, thingN = 0;
  let ids = new WeakMap<object, number>(); const known: { id: number; key: WeakRef<object> }[] = [];
  const start = () => { const mine = ++gen; starts += 1; broken = false; workers.length = 0; busy.clear(); ids = new WeakMap(); known.length = 0;
    try {
      for (let k = 0; k < size; k += 1) {
        const w = new Worker(SRC, { eval: true, workerData: { fill: pathToFileURL(fill).href, mend: pathToFileURL(mend).href, piece: pathToFileURL(piece).href } });
        w.on("message", (m: { id: number; v?: Behind | null; ms?: number; error?: string }) => { const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id); busy.set(w, (busy.get(w) ?? 1) - 1); if (!busy.get(w)) w.unref();
          if (m.error) { console.error(`[multi-frame] a behind helper could not say (${m.error}): worked out here`); p(undefined); return; }
          const v = m.v ?? null; p({ v: v ? { x0: v.x0, y0: v.y0, w: v.w, h: v.h, data: new Uint8Array(v.data.buffer, v.data.byteOffset, v.data.byteLength), ok: new Uint8Array(v.ok.buffer, v.ok.byteOffset, v.ok.byteLength) } : null, ms: m.ms ?? 0 }); });
        const fail = (why: unknown) => { if (mine !== gen) return; if (!broken) console.error(`[multi-frame] a behind helper stopped (${why instanceof Error ? why.message : `exit ${String(why)}`}): its pictures are worked out here, the helpers are started again`); broken = true; died = Date.now(); for (const p of waiting.values()) p(undefined); waiting.clear(); for (const ww of workers) void ww.terminate().catch(() => undefined); };
        w.on("error", fail); w.on("exit", fail);
        w.unref(); workers.push(w);
      }
    } catch { broken = true; died = Date.now(); } };
  if (!never) start();
  /** the thing's pictures and masks are told to every helper once (the cut-outs shared, not copied); only the newest 2 things are held */
  const tell = (key: object, thing: () => BehindThing): number => { const had = ids.get(key); if (had) return had;
    const t = thing(), tid = ++thingN; ids.set(key, tid);
    const crops = [...t.crops].map(([i, c]) => { let data = c.data; if (!(data.buffer instanceof SharedArrayBuffer)) { const s = new Uint8Array(new SharedArrayBuffer(data.byteLength)); s.set(data); data = s; } return [i, { x0: c.x0, y0: c.y0, w: c.w, h: c.h, data }] as const; });
    let still: { width: number; height: number; data: SharedArrayBuffer; ok: SharedArrayBuffer } | null = null;
    if (t.still) { const d = new SharedArrayBuffer(t.still.data.byteLength), o = new SharedArrayBuffer(t.still.ok.byteLength); new Uint8Array(d).set(t.still.data); new Uint8Array(o).set(t.still.ok); still = { width: t.still.width, height: t.still.height, data: d, ok: o }; }
    const masks = [...t.masks].map(([i, m]) => [i, plain(m)] as const);   // (only the mask itself goes over)
    try { for (const w of workers) w.postMessage({ thing: { id: tid, count: t.count, masks, crops, still } }); } catch (e) { ids.delete(key); throw e; }
    known.push({ id: tid, key: new WeakRef(key) });
    while (known.length > 2) { const old = known.shift()!, k = old.key.deref(); if (k) ids.delete(k); for (const w of workers) w.postMessage({ forget: old.id }); }
    return tid; };
  const run: Pool["run"] = async (key, thing, job) => {
    if (broken && !never && !stopped && starts < 7 && Date.now() - died > 1500) start();
    if (broken || !workers.length) return undefined;
    let tid: number; try { tid = tell(key, thing); } catch (e) { console.error("[multi-frame] behind helpers:", e); return undefined; }
    const w = workers[next++ % workers.length], me = ++id;
    return new Promise((resolve) => { waiting.set(me, resolve); busy.set(w, (busy.get(w) ?? 0) + 1); w.ref(); w.postMessage({ id: me, tid, i: job.i, hm: plain(job.hm), own: job.own, cam: job.cam ?? null }); });
  };
  const forget = (key: object) => { const tid = ids.get(key); if (!tid) return; ids.delete(key); const k = known.findIndex((x) => x.id === tid); if (k >= 0) known.splice(k, 1); for (const w of workers) w.postMessage({ forget: tid }); };
  return { run, forget, size, stop: () => { stopped = true; gen += 1; broken = true; for (const p of waiting.values()) p(undefined); waiting.clear(); for (const w of workers) void w.terminate(); } };
}
