// (Dec 12) HIS LINE'S THREE READINGS, EACH ON ITS OWN CORE. lineStory.ts follows his line three times (the ink as given, a little stronger,
// a little weaker) - one after the other on one core that took over a minute on a long clip with many lines. Here each reading runs in a
// helper of its own: the very same code on the very same pictures, so the very same answer, only sooner. The pictures are read once, here,
// and handed over one by one (never the whole clip at once). A helper that can't start or fails: null, and the reading is done as before.
import { Worker } from "node:worker_threads";
import { existsSync } from "node:fs";
import { cpus } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { LineStory } from "./lineStory.ts";
import type { Half, HalfMask } from "./pieceTrack.ts";

const SRC = `
const { parentPort, workerData: d } = require("node:worker_threads");
const want = new Map();
parentPort.on("message", (m) => { const p = want.get(m.k); if (!p) return; want.delete(m.k); if (m.h) p.ok(m.h); else p.no(new Error("a picture could not be read")); });
const read = (k) => new Promise((ok, no) => { want.set(k, { ok, no }); parentPort.postMessage({ read: k }); });
import(d.file).then((L) => L.oneReading(read, d.count, d.own, d.stroke, d.ink)).then((out) => parentPort.postMessage({ done: true, out }), (e) => parentPort.postMessage({ error: String(e && e.stack || e) }));
`;
/** the readings side by side; null = it could not be done here (the caller does them itself) */
export async function readingsApart(read: (k: number) => Promise<Half>, count: number, own: number, stroke: HalfMask, inks: readonly (readonly number[])[]): Promise<(LineStory | null)[] | null> {
  const file = join(process.cwd(), "src", "lib", "multiFrame", "lineStory.ts"); if (process.env.MF_NO_POOL === "1" || process.env.MF_STORY_POOL === "0" || cpus().length < 4 || !existsSync(file)) return null;
  const workers: Worker[] = [];
  try {
    return await Promise.all(inks.map((ink) => new Promise<LineStory | null>((ok, no) => {
      const w = new Worker(SRC, { eval: true, workerData: { file: pathToFileURL(file).href, count, own, stroke: { x0: stroke.x0, y0: stroke.y0, w: stroke.w, h: stroke.h, m: stroke.m, count: stroke.count }, ink: [...ink] }, resourceLimits: { maxYoungGenerationSizeMb: 32, maxOldGenerationSizeMb: 400 } }); workers.push(w);
      w.on("message", (m: { read?: number; done?: boolean; out?: LineStory | null; error?: string }) => {
        if (m.read !== undefined) { const k = m.read; read(k).then((h) => w.postMessage({ k, h: { w: h.w, h: h.h, rgb: h.rgb } }), () => w.postMessage({ k })); return; }
        if (m.done) ok(m.out ?? null); else no(new Error(m.error ?? "a reading failed")); });
      w.on("error", no); w.on("exit", () => no(new Error("a helper stopped")));
    })));
  } catch (e) { console.warn("[multi-frame] the three readings could not run side by side, done one after the other:", e instanceof Error ? e.message : e); return null; }
  finally { for (const w of workers) void w.terminate(); }
}
