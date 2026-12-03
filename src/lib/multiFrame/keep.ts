// (Dec 3: "the second question took 41 seconds") WHAT THE SERVER REMEMBERS about a clip - the read body, the tracks, the helper threads. Next's test
// server loads the code again when it compiles another page, and everything in a plain `const` was forgotten: the clip was read a second time and the
// old helper threads stayed behind. Kept on the server itself it survives that. New code never gets old memories: the time of the code is part of the name.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const stamp = (() => { try { const d = join(process.cwd(), "src", "lib", "multiFrame"); return Math.max(...readdirSync(d).filter((f) => f.endsWith(".ts")).map((f) => statSync(join(d, f)).mtimeMs)); } catch { return 0; } })();
const all = (globalThis as { multiFrameKept?: Map<string, { stamp: number; value: unknown; drop?: (old: never) => void }> }).multiFrameKept ??= new Map();
export function keep<T>(name: string, make: () => T, drop?: (old: T) => void): T {
  const was = all.get(name); if (was && was.stamp === stamp) return was.value as T;
  if (was) { try { was.drop?.(was.value as never); } catch { /* it is gone anyway */ } }
  const value = make(); all.set(name, { stamp, value, drop: drop as never }); return value;
}

/** A person waits for an answer: what is only read AHEAD steps aside until it is there (both use all the Mac's cores). */
const asking = keep("asking", () => ({ n: 0 }));
export async function firstThis<T>(work: () => Promise<T>): Promise<T> { asking.n += 1; try { return await work(); } finally { asking.n -= 1; } }
export const someoneWaits = (): boolean => asking.n > 0;
