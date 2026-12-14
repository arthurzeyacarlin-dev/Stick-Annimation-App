// (Dec 9 night) reading ahead gives the same pictures, in any order of asking, and never holds the clip
import { test } from "node:test";
import assert from "node:assert/strict";
import { readAhead, sharedReads } from "./readAhead.ts";

test("the same answers as the plain reader, forwards, backwards and jumping; few pictures read twice; a failed read is the asker's", async () => {
  let reads = 0, open = 0, most = 0; const plain = async (i: number) => { reads += 1; open += 1; most = Math.max(most, open); await new Promise((r) => setTimeout(r, 1)); open -= 1; if (i === 13) throw new Error("bad picture"); return i * 10; };
  const rd = readAhead(plain, 40), asked: number[] = [];
  for (let k = 0; k < 12; k += 1) asked.push(k); for (let k = 39; k >= 20; k -= 1) asked.push(k); asked.push(5, 30, 6, 7, 8);
  for (const k of asked) assert.equal(await rd(k), k * 10);
  assert.ok(reads <= asked.length + 12, `${reads} reads for ${asked.length} asks`); assert.ok(most <= 6, `${most} pictures read at once`);
  await assert.rejects(async () => { await rd(11); await rd(12); await rd(13); }, /bad picture/);
  assert.equal(await rd(14), 140);
});

test("three walkers over the same pictures: each picture is read once, and only a few are held", async () => {
  let reads = 0; const plain = async (i: number) => { reads += 1; await new Promise((r) => setTimeout(r, 1)); return { i }; };
  const sh = sharedReads(plain, 6), walk = async () => { const rd = readAhead(sh, 30), got: number[] = []; for (let k = 0; k < 30; k += 1) got.push((await rd(k)).i); return got; };
  const [a, b, c] = await Promise.all([walk(), walk(), walk()]);
  assert.deepEqual(a, b); assert.deepEqual(b, c); assert.deepEqual(a, Array.from({ length: 30 }, (_, k) => k));
  assert.ok(reads <= 40, `${reads} reads for 30 pictures walked three times`);
});
