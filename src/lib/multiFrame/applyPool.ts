// (Nov 30 22:05, Arthur: "10 times faster") PUT-ON ON SEVERAL CORES. Making the change on each picture (seenOnPage -> applyTracked ->
// back) is heavy pixel work that ran on ONE core while the others waited. Here helper threads do it side by side - the very same
// code (they load pieceTrack.ts and seenOnPage.ts themselves), so the very same pixels. If a helper can't start or fails, that
// picture is done right here as before: never a different answer, only slower.
import { Worker } from "node:worker_threads";
import { cpus } from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { applyTracked, isOnePut, slideStill, type HalfMask, type Still } from "./pieceTrack.ts";
import { seenOnPage } from "./seenOnPage.ts";
import { keep } from "./keep.ts";

type Pic = { width: number; height: number; data: Uint8Array | Uint8ClampedArray };
export type ApplyJob = { area?: [number, number, number, number]; hm: HalfMask; edit: Parameters<typeof applyTracked>[2]; flip: boolean; still: Still | null; /** (Dec 4) the camera moved by this on this picture: the clean place slides along */ shift?: [number, number] };

/** The work itself, the same everywhere: the change made on the picture as he sees it, written back into pic.data. */
export function applyHere(pic: Pic, job: ApplyJob): { n: number; changed: boolean } {
  // (Dec 6, the one path: putThing.ts works on the picture's own raw pixels - every pixel keeps its strength)
  if (isOnePut(job.hm, job.edit)) { const n = applyTracked(pic as never, job.hm, job.edit, job.flip, job.still && job.shift ? slideStill(job.still, job.shift[0], job.shift[1]) : job.still); return { n, changed: n > 0 }; }
  const seen = seenOnPage(pic as never, job.area);
  const n = applyTracked(seen.pic as never, job.hm, job.edit, job.flip, job.still && job.shift ? slideStill(job.still, job.shift[0], job.shift[1]) : job.still);
  return { n, changed: Boolean(seen.back()) };
}

const SRC = `
const { parentPort, workerData } = require("node:worker_threads");
const stills = new Map();
const ready = Promise.all([import(workerData.piece), import(workerData.seen)]);
parentPort.on("message", async (m) => {
  if (m.drop) { stills.delete(m.drop); return; }
  if (m.held) { parentPort.postMessage({ id: m.held, n: stills.size }); return; }
  if (m.still) { stills.set(m.still.id, { width: m.still.width, height: m.still.height, data: new Uint8ClampedArray(m.still.data), ok: new Uint8Array(m.still.ok) }); return; }
  try {
    const [P, S] = await ready;
    const pic = { width: m.width, height: m.height, data: new Uint8Array(m.buf) };
    const one = P.isOnePut(m.hm, m.edit), seen = one ? null : S.seenOnPage(pic, m.area);
    const st = m.stillId ? stills.get(m.stillId) : null;
    const n = P.applyTracked(one ? pic : seen.pic, m.hm, m.edit, m.flip, st && m.shift ? P.slideStill(st, m.shift[0], m.shift[1]) : st);
    const changed = one ? n > 0 : seen.back();
    parentPort.postMessage({ id: m.id, n, changed, buf: m.buf }, [m.buf]);
  } catch (e) { parentPort.postMessage({ id: m.id, error: String(e) }); }
});
`;

type Pool = { run: (pic: Pic, job: ApplyJob) => Promise<{ n: number; changed: boolean }>; stop: () => void; /** (for the test) how many clean places each helper holds now */ held: () => Promise<number[]> };
/** (Dec 6: the helpers kept every clean place they were ever sent, 11 MB each, for the server's whole life) the helpers hold the clean places
 *  of the last 8 things only (as many as trackServer keeps tracks). An older one is dropped in every helper; needed again, it is sent again -
 *  the same pixels, so never a different answer. */
const STILLS = 8;

/** One pool for the server's whole life (helpers are started once). */
export const applyPool = (): Pool => keep("paint helpers", newPool, (old) => old.stop());
function newPool(): Pool {
  const root = join(process.cwd(), "src", "lib", "multiFrame"), piece = join(root, "pieceTrack.ts"), seen = join(root, "seenOnPage.ts");
  const size = Math.max(1, Math.min(Number(process.env.MF_POOL ?? 4), cpus().length - 2));
  const workers: Worker[] = [], waiting = new Map<number, (r: { n: number; changed: boolean; buf?: ArrayBuffer } | null) => void>();
  let broken = !existsSync(piece) || !existsSync(seen) || process.env.MF_NO_POOL === "1", id = 0, next = 0;
  const stillIds = new WeakMap<Still, number>(); let stillN = 0; const sent: { id: number; still: WeakRef<Still> }[] = [];
  // (a helper with work keeps the server awake until it answers; an idle one never holds it open)
  const busy = new Map<Worker, number>();
  if (!broken) {
    try {
      for (let k = 0; k < size; k += 1) {
        const w = new Worker(SRC, { eval: true, workerData: { piece: pathToFileURL(piece).href, seen: pathToFileURL(seen).href } });
        w.on("message", (m: { id: number; n?: number; changed?: boolean; buf?: ArrayBuffer; error?: string }) => { const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id); busy.set(w, (busy.get(w) ?? 1) - 1); if (!busy.get(w)) w.unref(); p(m.error ? null : { n: m.n ?? 0, changed: Boolean(m.changed), buf: m.buf }); });
        const fail = () => { broken = true; for (const p of waiting.values()) p(null); waiting.clear(); };
        w.on("error", fail); w.on("exit", fail);
        w.unref();
        workers.push(w);
      }
    } catch { broken = true; }
  }
  const run = async (pic: Pic, job: ApplyJob): Promise<{ n: number; changed: boolean }> => {
    if (!broken && workers.length) {
      const w = workers[next++ % workers.length];
      let stillId = 0;
      if (job.still) {
        stillId = stillIds.get(job.still) ?? 0;
        if (!stillId) {
          stillId = ++stillN; stillIds.set(job.still, stillId);
          const data = new SharedArrayBuffer(job.still.data.byteLength), ok = new SharedArrayBuffer(job.still.ok.byteLength);
          new Uint8Array(data).set(job.still.data); new Uint8Array(ok).set(job.still.ok);
          for (const ww of workers) ww.postMessage({ still: { id: stillId, width: job.still.width, height: job.still.height, data, ok } });
          sent.push({ id: stillId, still: new WeakRef(job.still) });
          // (a job already sent to a helper stands before the drop in that helper's line: it still finds its clean place)
          while (sent.length > STILLS) { const old = sent.shift()!, st = old.still.deref(); if (st) stillIds.delete(st); for (const ww of workers) ww.postMessage({ drop: old.id }); }
        } else { const k = sent.findIndex((s) => s.id === stillId); if (k >= 0 && k < sent.length - 1) sent.push(sent.splice(k, 1)[0]); }   // (used again: the newest again)
      }
      const buf = new Uint8Array(pic.data).buffer, me = ++id;   // (a copy goes to the helper; the picture comes back changed)
      const r = await new Promise<{ n: number; changed: boolean; buf?: ArrayBuffer } | null>((resolve) => {
        waiting.set(me, resolve); busy.set(w, (busy.get(w) ?? 0) + 1); w.ref();
        w.postMessage({ id: me, width: pic.width, height: pic.height, buf, area: job.area, hm: job.hm, edit: job.edit, flip: job.flip, stillId, shift: job.shift }, [buf]);
      });
      if (r && r.buf) { pic.data.set(new Uint8Array(r.buf)); return { n: r.n, changed: r.changed }; }
    }
    return applyHere(pic, job);   // (no helper: right here, the same as before)
  };
  const held = (): Promise<number[]> => Promise.all(workers.map((w) => new Promise<number>((resolve) => { if (broken) return resolve(-1); const me = ++id; waiting.set(me, (r) => resolve(r ? r.n : -1)); busy.set(w, (busy.get(w) ?? 0) + 1); w.ref(); w.postMessage({ held: me }); })));
  return { run, held, stop: () => { broken = true; for (const p of waiting.values()) p(null); waiting.clear(); for (const w of workers) void w.terminate(); } };
}
