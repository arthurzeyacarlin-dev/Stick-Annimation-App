// (Dec 3 night, row 6b) a drawing on the scenery lies behind a figure that walks in front of it, and stays whole where he isn't
import { test } from "node:test";
import assert from "node:assert/strict";
import { behindHim, farFromHim, onScenery, isOnScenery, type OnScenery } from "./behindHim.ts";

const W = 200, H = 120;
/** white paper; a black upright line (his body) from (x, 10) to (x, 110), with a head at (x, 10) */
const picOf = (x: number | null) => { const d = new Uint8Array(W * H * 4).fill(255); if (x !== null) for (let y = 0; y < H; y += 1) for (let u = -2; u <= 2; u += 1) { const i = 4 * (y * W + x + u); d[i] = d[i + 1] = d[i + 2] = 0; } return { width: W, height: H, data: d }; };
const J = (x: number) => [x, 10, x, 20, x, 60, x, 100, x, 40, x, 60, x, 40, x, 60, x, 105, x, 110, x, 105, x, 110];
const where = [150, 150, 160, 170, 40, 50, 160, 165, 170, 175];   // (picture 4: he walks through the drawing)

test("the drawing is left out where he is, and stays whole elsewhere", async () => {
  const him = { wide: W, R: 6, J: (i: number) => J(where[i]) }, places = where.map((_, i) => [i, 0, 0, 0, 1]).filter((q) => q[0] !== 0);
  const m: OnScenery = { own: 0, box: { x: 20, y: 40, w: 40, h: 30 }, him, places };
  const drawn = { width: 40, height: 30, x: 20, y: 40, data: new Uint8Array(40 * 30 * 4) }; for (let k = 0; k < 40 * 30; k += 1) { drawn.data[4 * k] = 40; drawn.data[4 * k + 1] = 120; drawn.data[4 * k + 2] = 255; drawn.data[4 * k + 3] = 255; }
  const read = async (i: number) => picOf(where[i]);
  const out = await behindHim(m, drawn, picOf(40), 4, { dx: 0, dy: 0 }, read);
  const a = (x: number, y: number) => out.data[4 * ((y - 40) * 40 + x - 20) + 3];
  assert.equal(a(40, 55), 0, "on his line the drawing is gone");
  assert.equal(a(25, 55), 255, "beside him it is there");
  assert.equal(a(55, 55), 255);
  const away = await behindHim(m, drawn, picOf(160), 2, { dx: 0, dy: 0 }, read);
  assert.equal(away, drawn, "he is far away: nothing changes");
});
test("how far from him, in head radii", () => {
  const f = farFromHim({ wide: W, R: 6, J: () => J(100) }, 0, W)!;
  assert.ok(f(100, 50) <= 0.01); assert.ok(f(130, 50) > 4);
});
test("places found for the scenery are known as such", () => { const p = [[1, 0, 0, 0, 1]]; assert.equal(isOnScenery(p), false); onScenery(p); assert.equal(isOnScenery(p), true); });
