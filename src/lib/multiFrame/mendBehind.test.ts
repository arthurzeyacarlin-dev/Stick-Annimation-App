// (Dec 10) what is not the thing stays, and a line the thing cut is joined again (mendBehind.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { mendBehind, thingColours } from "./mendBehind.ts";

type Pic = { x0: number; y0: number; w: number; h: number; data: Uint8Array };
const page = (w: number, h: number): Pic => ({ x0: 0, y0: 0, w, h, data: new Uint8Array(w * h * 4).fill(255) });
const dot = (p: Pic, x: number, y: number, c: readonly [number, number, number]) => { if (x < 0 || y < 0 || x >= p.w || y >= p.h) return; const k = 4 * (y * p.w + x); p.data[k] = c[0]; p.data[k + 1] = c[1]; p.data[k + 2] = c[2]; p.data[k + 3] = 255; };
const rect = (p: Pic, x0: number, y0: number, x1: number, y1: number, c: readonly [number, number, number]) => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) dot(p, x, y, c); };
const disc = (p: Pic, cx: number, cy: number, r: number, c: readonly [number, number, number]) => { for (let y = cy - r; y <= cy + r; y += 1) for (let x = cx - r; x <= cx + r; x += 1) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) dot(p, x, y, c); };
/** a half-size mask of a full-size rectangle */
const maskOf = (x0: number, y0: number, x1: number, y1: number) => { const w = ((x1 - x0) >> 1) + 1, h = ((y1 - y0) >> 1) + 1; return { x0: x0 >> 1, y0: y0 >> 1, w, h, m: new Uint8Array(w * h).fill(1), count: w * h }; };
const BLACK = [0, 0, 0] as const, GREEN = [80, 160, 50] as const;
const at = (b: { x0: number; y0: number; w: number; h: number; data: Uint8Array; ok: Uint8Array }, X: number, Y: number) => { const x = X - b.x0, y = Y - b.y0; if (x < 0 || y < 0 || x >= b.w || y >= b.h || !b.ok[y * b.w + x]) return null; const k = 4 * (y * b.w + x); return [b.data[k], b.data[k + 1], b.data[k + 2], b.data[k + 3]]; };

/** his own picture: the green thing alone (its colours are read there) */
const ownPic = () => { const p = page(400, 400); rect(p, 120, 160, 280, 240, GREEN); return { p, m: maskOf(120, 160, 280, 240) }; };

test("a body line hidden behind the thing is joined again: from its stump straight on to his head", () => {
  const { p: own, m: ownM } = ownPic(), col = thingColours(own, ownM);
  const p = page(400, 400); disc(p, 200, 90, 50, BLACK); rect(p, 195, 130, 204, 380, BLACK);   // (his head, and his body down from it)
  rect(p, 120, 160, 280, 240, GREEN);   // (the thing he holds, in front of his body)
  const back = mendBehind(p, maskOf(120, 160, 280, 240), col, null);
  assert.ok(back, "something is laid in");
  for (const y of [170, 200, 230]) { const c = at(back!, 200, y); assert.ok(c && c[0] < 60 && c[3] > 200, `the body is drawn again at y ${y}`); }
  assert.equal(at(back!, 150, 200), null, "nothing is drawn beside the body");
  assert.equal(at(back!, 250, 200), null, "nothing is drawn beside the body");
});

test("what shows of him inside the outline, not in the thing's colours, stays", () => {
  const { p: own, m: ownM } = ownPic(), col = thingColours(own, ownM);
  const p = page(400, 400); rect(p, 120, 160, 280, 240, GREEN); rect(p, 195, 100, 204, 380, BLACK);   // (his body runs IN FRONT of the thing here: Meta's outline holds it)
  const back = mendBehind(p, maskOf(120, 160, 280, 240), col, null);
  assert.ok(back); const c = at(back!, 200, 200); assert.ok(c && c[0] < 40, "his body's own pixels are laid back");
});

test("a line that only ENDS at the thing is not drawn on (an arm that holds it)", () => {
  const { p: own, m: ownM } = ownPic(), col = thingColours(own, ownM);
  const p = page(400, 400); rect(p, 120, 160, 280, 240, GREEN); rect(p, 195, 20, 204, 165, BLACK);   // (an arm comes down to the thing and holds it: nothing of him on the other side)
  const back = mendBehind(p, maskOf(120, 160, 280, 240), col, null);
  assert.equal(back ? at(back, 200, 200) : null, null);
});

test("a thing in the same ink as what holds it: nothing is kept, nothing is drawn (as before)", () => {
  const own = page(400, 400); rect(own, 120, 160, 280, 240, BLACK); const m = maskOf(120, 160, 280, 240), col = thingColours(own, m);
  const p = page(400, 400); rect(p, 120, 160, 280, 240, BLACK); rect(p, 195, 20, 204, 380, BLACK);
  assert.equal(mendBehind(p, m, col, null), null);
});

test("what the other pictures said is behind it is kept under the mend", () => {
  const { p: own, m: ownM } = ownPic(), col = thingColours(own, ownM);
  const p = page(400, 400); disc(p, 200, 90, 50, BLACK); rect(p, 195, 130, 204, 380, BLACK); rect(p, 120, 160, 280, 240, GREEN);
  const base = { x0: 130, y0: 170, w: 2, h: 2, data: new Uint8Array([9, 99, 199, 255, 9, 99, 199, 255, 9, 99, 199, 255, 9, 99, 199, 255]), ok: new Uint8Array([1, 1, 1, 1]) };
  const back = mendBehind(p, maskOf(120, 160, 280, 240), col, base);
  assert.deepEqual(at(back!, 130, 170), [9, 99, 199, 255]); assert.ok(at(back!, 200, 200));
});
