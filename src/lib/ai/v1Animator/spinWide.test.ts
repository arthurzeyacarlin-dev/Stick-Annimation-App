// (Dec 5, Arthur: "a hat on a spinning figure turns with it") the change is squashed ACROSS (its own way) around its own middle while he
// spins; wide missing = exactly as before
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFix, readV1FixOps } from "./v1FixVersion.ts";

const W = 80, H = 40;
const blank = () => ({ data: Buffer.alloc(W * H * 4), width: W, height: H });
const bar = () => { const d = Buffer.alloc(20 * 4 * 4); for (let i = 0; i < 20 * 4; i += 1) { d[i * 4 + 3] = 255; } return { data: d, width: 20, height: 4, x: 20, y: 10 }; };   // 20 wide, middle at (30, 12)
const span = (p: { data: Buffer }) => { let a = W, z = -1; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (p.data[(y * W + x) * 4 + 3] > 128) { a = Math.min(a, x); z = Math.max(z, x); } return [a, z]; };

test("wide 0.5: half as wide around its own middle, as tall as before", () => {
  const p = blank(); applyFix(p, [], bar(), false, { dx: 0, dy: 0, rot: 0, scale: 1, wide: 0.5 });
  const [a, z] = span(p); assert.ok(z - a + 1 >= 9 && z - a + 1 <= 11, `width ${z - a + 1}`); assert.ok(Math.abs((a + z + 1) / 2 - 30) <= 1, "same middle");
});
test("no wide: exactly as before", () => {
  const p = blank(), q = blank(); applyFix(p, [], bar(), false, { dx: 3, dy: 2 }); applyFix(q, [], bar(), false, { dx: 3, dy: 2, wide: 1 });
  assert.deepEqual(span(p), [23, 42]); assert.ok(p.data.equals(q.data));
});
test("the server reads wide (0.2..1) and refuses a silly one", () => {
  const ops = readV1FixOps([{ picture: 1, draw: { x: 0, y: 0, png: "AAAA" }, move: { dx: 0, dy: 0, wide: 0.5 } }], 4, [W, H]);
  assert.ok(Array.isArray(ops) && ops[0].move?.wide === 0.5, JSON.stringify(ops));
  assert.equal(typeof readV1FixOps([{ picture: 1, draw: { x: 0, y: 0, png: "AAAA" }, move: { dx: 0, dy: 0, wide: 3 } }], 4, [W, H]), "string");
});
