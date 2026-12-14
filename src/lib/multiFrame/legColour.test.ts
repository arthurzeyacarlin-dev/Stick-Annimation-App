// (Dec 7, Arthur on his robot's legs recoloured red: "the coloring is not perfect" - grey patches and grey strips stayed inside the legs
// where Meta's blocky outline had holes or stopped short of the leg's shaded side.) Recolour: the thing's own grey that the outline left out
// is coloured too; the next leg, same grey, is never touched.
import { test } from "node:test";
import assert from "node:assert/strict";
import { putThing } from "./putThing.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 90, H = 80;
const pic = () => { const d = new Uint8Array(W * H * 4); for (let i = 0; i < W * H; i += 1) { d[4 * i] = 255; d[4 * i + 1] = 255; d[4 * i + 2] = 255; d[4 * i + 3] = 0; } return { width: W, height: H, data: d }; };
const put = (p: ReturnType<typeof pic>, x: number, y: number, c: readonly number[]) => { const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; };
const LIGHT = [110, 115, 120], SHADE = [62, 64, 66], INK = [10, 10, 10];
// (a leg: black outline 2 px, light grey inside, its shaded side 2 px along the bottom)
const leg = (p: ReturnType<typeof pic>, x0: number, y0: number, x1: number, y1: number) => { for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
  const line = y < y0 + 2 || y > y1 - 2 || x < x0 + 2 || x > x1 - 2; put(p, x, y, line ? INK : y > y1 - 4 ? SHADE : LIGHT); } };
const red = (p: ReturnType<typeof pic>, x: number, y: number) => { const i = 4 * (y * W + x); return p.data[i] > p.data[i + 1] + 40; };
const same = (p: ReturnType<typeof pic>, b: Uint8Array, x: number, y: number) => { const i = 4 * (y * W + x); return p.data[i] === b[i] && p.data[i + 1] === b[i + 1] && p.data[i + 2] === b[i + 2]; };


test("a grey strip of another thing that touches the coloured thing but runs on into that thing's light grey is not coloured", () => {
  const p = pic();
  leg(p, 20, 20, 69, 31);
  for (let y = 32; y <= 45; y += 1) for (let x = 30; x <= 59; x += 1) put(p, x, y, y <= 33 ? SHADE : LIGHT);   // (another thing right below: its own shade on top, touching his leg's line)
  for (let x = 22; x <= 67; x += 1) for (const y of [30, 31]) put(p, x, y, SHADE);   // (no line between: his leg's shade runs into it)
  const before = new Uint8Array(p.data);
  const m = new Uint8Array(25 * 5).fill(1);
  putThing(p, { x0: 10, y0: 10, w: 25, h: 5, m, count: 125 }, [255, 32, 32], false, null);   // (Meta's outline: his leg down to y 29)
  for (let y = 34; y <= 45; y += 1) for (let x = 30; x <= 59; x += 1) assert.ok(same(p, before, x, y), `the other thing ${x},${y} touched`);
});

