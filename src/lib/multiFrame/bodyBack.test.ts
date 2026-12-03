// (Dec 4, row 7f) a thing taken off him: his body line and head come back where it covered them, and only there
import { test } from "node:test";
import assert from "node:assert/strict";
import { bodyBack } from "./bodyBack.ts";

const W = 300, H = 300;
const blank = () => ({ width: W, height: H, data: new Uint8Array(W * H * 4).fill(255) });
const dot = (p: ReturnType<typeof blank>, x: number, y: number, c: number[]) => { const i = 4 * (y * W + x); p.data[i] = c[0]; p.data[i + 1] = c[1]; p.data[i + 2] = c[2]; p.data[i + 3] = 255; };
/** a grey man: ring head (middle 150,60, radius 30), body line 150,90 -> 150,200, two legs */
const man = () => { const p = blank(); for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const r = Math.hypot(x - 150, y - 60); if (r <= 30 && r >= 26) dot(p, x, y, [120, 120, 120]); else if (r < 26) dot(p, x, y, [210, 210, 210]); if (Math.abs(x - 150) <= 2 && y >= 90 && y <= 200) dot(p, x, y, [120, 120, 120]); for (const s of [-1, 1]) if (y > 200 && y < 280 && Math.abs(x - (150 + s * (y - 200) * 0.3)) <= 2) dot(p, x, y, [120, 120, 120]); } return p; };
const him = { wide: W, R: 30, J: () => [150, 60, 150, 90, 150, 150, 150, 200, 150, 120, 150, 140, 150, 120, 150, 140, 126, 240, 126, 280, 174, 240, 174, 280] };

test("the body line and the bottom of the head come back where a thing was taken off", () => {
  const before = man(); for (let y = 70; y < 180; y += 1) for (let x = 110; x < 190; x += 1) dot(before, x, y, [40, 60, 80]);   // (a backpack over him)
  const after = man(); for (let y = 70; y < 180; y += 1) for (let x = 110; x < 190; x += 1) dot(after, x, y, [255, 255, 255]);   // (taken off: paper)
  const n = bodyBack(before, after, him, 0);
  assert.ok(n > 100, `came back: ${n}`);
  const g = (x: number, y: number) => after.data[4 * (y * W + x)];
  assert.ok(g(150, 130) < 160, "the body line is there again");
  assert.ok(g(150, 89) < 200, "the head's rim is there again");
  assert.equal(g(175, 130), 255, "nothing beside him");
});
test("nothing taken off: nothing changes", () => { const a = man(), b = man(); assert.equal(bodyBack(a, b, him, 0), 0); });
