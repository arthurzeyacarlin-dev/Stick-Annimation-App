// (Dec 3: "the second question took 41 seconds") WHAT THE SERVER REMEMBERS about a clip - the read body, the tracks, the helper threads. Next's test
// server loads the code again when it compiles another page, and everything in a plain `const` was forgotten: the clip was read a second time and the
// old helper threads stayed behind. Kept on the server itself it survives that. New code never gets old memories: the time of the code is part of the name.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// (Dec 10 14:20: read ONCE, the time stayed the server's start time - keep.ts itself never changes, so it is never loaded again - and the
// helper threads made at 6:39 painted every edit all day with the morning's code. Now the time of the code is read again, at most every 2 s.)
const codeTime = (): number => { try { const d = join(process.cwd(), "src", "lib", "multiFrame"); return Math.max(...readdirSync(d).filter((f) => f.endsWith(".ts")).map((f) => statSync(join(d, f)).mtimeMs)); } catch { return 0; } };
let stampAt = 0, stampWas = 0; const stampNow = (): number => { const t = Date.now(); if (t - stampAt > 2000) { stampAt = t; stampWas = codeTime(); } return stampWas; };
const all = (globalThis as { multiFrameKept?: Map<string, { stamp: number; value: unknown; drop?: (old: never) => void }> }).multiFrameKept ??= new Map();
export function keep<T>(name: string, make: () => T, drop?: (old: T) => void): T {
  const stamp = stampNow(), was = all.get(name); if (was && was.stamp === stamp) return was.value as T;
  if (was) { try { was.drop?.(was.value as never); } catch { /* it is gone anyway */ } }
  const value = make(); all.set(name, { stamp, value, drop: drop as never }); return value;
}

/** A person waits for an answer: what is only read AHEAD steps aside until it is there (both use all the Mac's cores). */
const asking = keep("asking", () => ({ n: 0 }));
export async function firstThis<T>(work: () => Promise<T>): Promise<T> { asking.n += 1; try { return await work(); } finally { asking.n -= 1; } }
export const someoneWaits = (): boolean => asking.n > 0;
