import { test } from "node:test";
import assert from "node:assert/strict";
import { enoughFound } from "./trackServer.ts";

const range = (a: number, b: number) => new Map(Array.from({ length: b - a + 1 }, (_, k) => [a + k, 1]));
test("(Dec 4, his apple tree) found on one whole shot round his picture (94 of 266) is used - no slow second follower", () => {
  assert.equal(enoughFound(range(172, 265), 266, 184), true);
});
test("(Dec 4) found on half the clip is used, as before", () => { assert.equal(enoughFound(range(0, 140), 266, 10), true); });
test("(Dec 4) not found on his own picture, or only a few scattered pictures: not used", () => {
  assert.equal(enoughFound(range(172, 265), 266, 100), false);
  assert.equal(enoughFound(new Map([[184, 1], [185, 1], [190, 1], [200, 1]]), 266, 184), false);
});

import { jumpyFrames } from "./trackServer.ts";
test("(Dec 4, Arthur's robot) the knee mask that jumps to the whole chest is dropped; the real knee later is trusted again", () => {
  const f = new Map<number, { count: number }>(); for (let i = 0; i < 40; i += 1) f.set(i, { count: i >= 10 && i < 20 ? 2000 : 200 + i });
  const bad = jumpyFrames(f, 30, 40);
  for (let i = 10; i < 20; i += 1) assert.ok(bad.has(i), `chest frame ${i} dropped`);
  assert.ok(!bad.has(5) && !bad.has(25), "knee frames kept");
});
test("(Dec 4) a thing that grows slowly (comes closer) is kept", () => {
  const f = new Map<number, { count: number }>(); for (let i = 0; i < 60; i += 1) f.set(i, { count: 100 * Math.pow(1.05, i) });
  assert.equal(jumpyFrames(f, 0, 60).size, 0);
});

import { voteFlicker } from "./trackServer.ts";
test("(Dec 4, 'flashy') an edge that jumps one square on one picture of a still thing follows its neighbours", () => {
  const sq = (x0: number, extra: boolean) => { const w = 21, h = 20, m = new Uint8Array(w * h); let c = 0; for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (x < 20 || extra) { m[y * w + x] = 1; c += 1; } return { x0, y0: 0, w, h, m, count: c }; };
  const f = new Map([[0, sq(0, false)], [1, sq(0, true)], [2, sq(0, false)]]);
  voteFlicker(f as never, 3);
  const m = f.get(1)!; let extra = 0; for (let y = 0; y < m.h; y += 1) if (m.m[y * m.w + 20 - (m.x0 - 0)]) extra += 1;
  assert.equal(extra, 0, "the one-picture bump is voted away");
});
test("(Dec 4, Arthur's scooter) his mark covers part of the thing, Meta grabs the whole thing next picture: nothing is dropped", () => {
  const f = new Map<number, { count: number }>(); for (let i = 0; i < 50; i += 1) f.set(i, { count: i === 0 ? 300 : 2000 + 5 * i });
  assert.equal(jumpyFrames(f, 0, 50).size, 0);
});

import { unsureBelow } from "./trackServer.ts";
test("(Dec 5, Arthur: a grey frame only if the thing clearly left) only Meta's own 'not there' (score <= 0) greys a frame", () => {
  const text = new Map<number, number>(), light = new Map<number, number>(), all = new Map<number, unknown>();
  for (let i = 0; i < 100; i += 1) { text.set(i, 1.45 + (i % 5) * 0.06); light.set(i, i >= 26 && i < 40 ? 1.2 : 3); all.set(i, 1); }
  const cutT = unsureBelow(text, all), cutL = unsureBelow(light, all);
  assert.ok([...text.values()].every((v) => v >= cutT), "no text picture is dropped");
  assert.ok([...light.values()].every((v) => v >= cutL), "the dig light, seen but less sure (1.2), is kept");
  assert.ok(-0.5 < cutL, "a picture Meta calls gone (score -0.5) still goes");
});
