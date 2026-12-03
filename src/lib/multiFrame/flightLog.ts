// (Nov 30 council, step 5) THE FLIGHT RECORDER: every Multi-Frame look and every put-on is written down, one line each, next to the
// animation (multiframe-log.jsonl in the animation's folder), with exactly what was asked (his seed, his box drags) and what came out
// (found / lost / not sure, timings). His next "it doesn't work" can be replayed exactly - he never has to explain it again.
// Writing it can never break Multi-Frame: any failure here is ignored. It changes nothing the tool does.
import { appendFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const MAX = 5 * 1024 * 1024;   // (a log bigger than 5 MB is not added to: the disk on this Mac is small)
export function flightLog(versionDir: string, event: Record<string, unknown>): void {
  if (process.env.MF_NO_LOG) return;   // (offline tests on his animations never write into his folders)
  try {
    const file = join(dirname(versionDir), "multiframe-log.jsonl");
    try { if (statSync(file).size > MAX) return; } catch { /* (not there yet) */ }
    appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), version: versionDir.split("/").pop(), ...event }) + "\n");
  } catch { /* (never in the way) */ }
}
