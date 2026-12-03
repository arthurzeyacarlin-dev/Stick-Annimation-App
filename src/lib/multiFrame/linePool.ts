// (Nov 29 19:05, Arthur: "finding takes at most 5 seconds") The frames' line maps made on a few helper threads at once (server only):
// the same maps, the same numbers (the very same code, shapeFollow.ts), only side by side instead of one after another. If a helper
// thread can't start or fails, the map is made right here as before - never a different answer, only slower.
import { Worker } from "node:worker_threads";
import { cpus } from "node:os";
import { distanceTo, edt1d, lineDistanceFromGrey, type LineRule } from "./shapeFollow.ts";

type LineMap = { w: number; h: number; d: Float32Array; lum: Uint8Array };

const SRC = `
const { parentPort } = require("node:worker_threads");
${edt1d.toString()}
${distanceTo.toString()}
const edt1dFn = ${edt1d.name}, distanceFn = ${distanceTo.name};
parentPort.on("message", (m) => {
  try {
    const { id, grey, w, h, lo, hi } = m, on = new Uint8Array(w * h);
    for (let j = 0; j < w * h; j += 1) { const g = grey[j]; on[j] = g >= lo && g <= hi ? 1 : 0; }
    const d = distanceFn(on, w, h);
    parentPort.postMessage({ id, d }, [d.buffer]);
  } catch (e) { parentPort.postMessage({ id: m.id, error: String(e) }); }
});
`;

/** A few helper threads for line maps; close() when done. */
export function linePool(size = Math.max(1, Math.min(3, cpus().length - 2))) {
  const workers: Worker[] = [], waiting = new Map<number, { resolve: (d: Float32Array | null) => void }>();
  let next = 0, id = 0, broken = false;
  try {
    for (let k = 0; k < size; k += 1) {
      const w = new Worker(SRC, { eval: true });
      w.on("message", (m: { id: number; d?: Float32Array; error?: string }) => { const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id); p.resolve(m.d ?? null); });
      w.on("error", () => { broken = true; for (const p of waiting.values()) p.resolve(null); waiting.clear(); });
      w.on("exit", () => { broken = true; for (const p of waiting.values()) p.resolve(null); waiting.clear(); });
      workers.push(w);
    }
  } catch { broken = true; }
  const lines = async (grey: Uint8Array, w: number, h: number, rule: LineRule): Promise<LineMap> => {
    if (!broken && workers.length) {
      const lum = new Uint8Array(grey);   // (kept here; the copy goes to the helper)
      const d = await new Promise<Float32Array | null>((resolve) => { const k = id++; waiting.set(k, { resolve }); try { workers[next++ % workers.length].postMessage({ id: k, grey: lum.slice(), w, h, lo: rule.lo, hi: rule.hi }); } catch { waiting.delete(k); resolve(null); } });
      if (d && d.length === w * h) return { w, h, d, lum };
    }
    return lineDistanceFromGrey(grey, w, h, rule);
  };
  const close = () => { for (const w of workers) void w.terminate(); workers.length = 0; for (const p of waiting.values()) p.resolve(null); waiting.clear(); };
  return { lines, close };
}
