import { test } from "node:test";
import assert from "node:assert/strict";
import { smoothPlaces } from "./placeSmooth.ts";

const rows = (f: (i: number) => [number, number, number?]) => Array.from({ length: 30 }, (_, i) => { const [x, y, t = 0] = f(i); return [i, x, y, t, 1]; });

test("(Dec 4) a steady move or a steady curve stays exactly where it was found", () => {
  const line = rows((i) => [5 * i, -3 * i]), curve = rows((i) => [2 * i, i * i]);
  assert.deepEqual(smoothPlaces(line, new Set()), line);
  assert.deepEqual(smoothPlaces(curve, new Set()).map((r) => r.slice(0, 3)), curve.map((r) => r.slice(0, 3)));
});
test("(Dec 4) one picture that jumps away while both sides agree is put back on the curve (Arthur: 'it teleports a little')", () => {
  const r = rows((i) => [4 * i, 0]); r[12][2] = 16;
  const s = smoothPlaces(r, new Set());
  assert.ok(Math.abs(s[12][2]) <= 2, `jump left: ${s[12][2]}`);
});
test("(Dec 4) a real sudden move (it goes on after) is kept; his own drags and his picture never move", () => {
  const step = rows((i) => [i < 15 ? 0 : 60, 0]), s = smoothPlaces(step, new Set());
  assert.ok(s.slice(15).every((q) => q[1] >= 40), "the step stays a step");
  const r = rows((i) => [4 * i, 0]); r[12][2] = 16; r[5][1] = 99;
  const k = smoothPlaces(r, new Set([12, 5]));
  assert.equal(k[12][2], 16); assert.equal(k[5][1], 99);
});
test("(Dec 4) a turn across 180 / -180 is smoothed as one turn, not as a spin", () => {
  const r = rows((i) => [0, 0, i % 2 ? 179 : -179]), s = smoothPlaces(r, new Set());
  for (const q of s) assert.ok(Math.abs(Math.abs(q[3]) - 180) <= 2, `turn ${q[3]}`);
});
