// (Dec 2) READING THE BODY ON SEVERAL CORES: every picture is read by itself (bodyRead.ts), so helper threads do them side by side - the
// very same code, the very same answers. If a helper can't start or fails, it is done right here: never a different answer, only slower.
import { Worker } from "node:worker_threads";
import { cpus } from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { linesOf, posesOn, type Lens, type Lines, type Pose } from "./bodyRead.ts";
import { keep } from "./keep.ts";

const SRC = `
const { parentPort, workerData } = require("node:worker_threads");
const ready = import(workerData.read);
parentPort.on("message", async (m) => { try { const B = await ready; parentPort.postMessage({ id: m.id, out: B.bodyWork(m.job) }); } catch (e) { parentPort.postMessage({ id: m.id, error: String(e) }); } });
`;
export type BodyJob =
  | { kind: "lines"; rgb: Uint8Array; H: number; colours: number[][]; R: number; head: readonly [number, number, number]; plate: Uint8Array | null }
  | { kind: "poses"; L: Lines; head: readonly [number, number, number]; len: Lens; still: Uint8Array | null; most: number; far?: number; quick?: boolean; floor?: boolean };
/** the work itself, the same everywhere */
export function bodyWork(job: BodyJob): Lines | Pose[] {
  return job.kind === "lines" ? linesOf(job.rgb, job.H, job.colours, job.R, job.head, job.plate) : posesOn(job.L, job.head, job.len, job.still, job.most, job.far, job.quick, job.floor);
}

type Pool = { run: (job: BodyJob) => Promise<Lines | Pose[] | null>; size: number; stop: () => void };
/** one pool for the server's whole life (helpers are started once; an idle one never holds the server open) */
export const bodyPool = (): Pool => keep("body helpers", newPool, (old) => old.stop());
function newPool(): Pool {
  const file = process.env.BODY_SRC ?? join(process.cwd(), "src", "lib", "multiFrame", "bodyPool.ts"), size = Math.max(1, Math.min(Number(process.env.MF_POOL ?? 4), cpus().length - 2)), workers: Worker[] = [], waiting = new Map<number, (r: Lines | Pose[] | null) => void>(), busy = new Map<Worker, number>();
  let broken = !existsSync(file) || process.env.MF_NO_POOL === "1", id = 0;
  const fail = () => { broken = true; for (const p of waiting.values()) p(null); waiting.clear(); };
  if (!broken) try {
    for (let k = 0; k < size; k += 1) {
      const w = new Worker(SRC, { eval: true, workerData: { read: pathToFileURL(file).href }, resourceLimits: { maxYoungGenerationSizeMb: 16, maxOldGenerationSizeMb: 220 } });   // (small: throwaway things are cleared at once, the Mac keeps its memory)
      w.on("message", (m: { id: number; out?: Lines | Pose[]; error?: string }) => { const p = waiting.get(m.id); if (!p) return; waiting.delete(m.id); busy.set(w, (busy.get(w) ?? 1) - 1); if (!busy.get(w)) w.unref(); if (m.error && process.env.BODY_DEBUG) console.log(m.error); p(m.out ?? null); });
      w.on("error", fail); w.on("exit", fail); w.unref(); workers.push(w); busy.set(w, 0);
    }
  } catch { broken = true; }
  const run = async (job: BodyJob) => {
    if (!broken && workers.length) {
      const w = workers.reduce((a, b) => ((busy.get(b) ?? 0) < (busy.get(a) ?? 0) ? b : a)), me = ++id;
      const r = await new Promise<Lines | Pose[] | null>((resolve) => { waiting.set(me, resolve); busy.set(w, (busy.get(w) ?? 0) + 1); w.ref(); w.postMessage({ id: me, job }, job.kind === "lines" ? [job.rgb.buffer as ArrayBuffer] : []); });
      if (r || job.kind === "lines") return r;   // (null: the picture went with the helper, it is read again)
    }
    return bodyWork(job);
  };
  return { run, size: broken ? 1 : size, stop: () => { fail(); for (const w of workers) void w.terminate(); } };
}
