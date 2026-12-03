import assert from "node:assert/strict";
import test from "node:test";
import { followBox, type LookPic } from "./followLook.ts";

// a brown body with a dark outline and a purple band on it, drawn at (ox, oy) on an empty page
function scene(ox: number, oy: number): LookPic {
  const W = 400, H = 240, data = new Uint8ClampedArray(W * H * 4);
  const put = (x: number, y: number, c: number[]) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255; };
  for (let y = 0; y < 90; y += 1) for (let x = 0; x < 120; x += 1) {
    const rim = x < 4 || y < 4 || x >= 116 || y >= 86;
    put(ox + x, oy + y, rim ? [25, 10, 5] : x > 50 && x < 64 ? [120, 92, 88] : [170 - y, 110 - (y >> 1), 50 + (x >> 2)]);
  }
  return { width: W, height: H, data };
}

test("followBox: a box on a moving drawing is found again on every picture, forwards and backwards", async () => {
  const where = (i: number): [number, number] => [20 + i * 9, 30 + Math.round(18 * Math.sin(i / 2))];
  const own = 6, [x0, y0] = where(own);
  const out = await followBox(async (i) => scene(...where(i)), own, { x: x0 + 50, y: y0 + 20, w: 14, h: 40 }, 0, 12);
  assert.deepEqual(out.lostAt, []);
  for (let i = 0; i <= 12; i += 1) {
    const [x, y] = where(i), m = out.moves.get(i)!;
    assert.ok(Math.abs(m[0] - (x - x0)) <= 1 && Math.abs(m[1] - (y - y0)) <= 1, `picture ${i}: moved ${m} but the drawing moved ${[x - x0, y - y0]}`);
  }
});

test("followBox: when the drawing is gone it says so and keeps the last place", async () => {
  const out = await followBox(async (i) => (i >= 4 ? { width: 400, height: 240, data: new Uint8ClampedArray(400 * 240 * 4) } : scene(40 + i * 6, 60)), 0, { x: 90, y: 80, w: 14, h: 40 }, 0, 6);
  assert.deepEqual(out.lostAt, [4]);
  assert.deepEqual(out.moves.get(6), out.moves.get(3));
});

// (Nov 29, Arthur's dunk: "for a split second the basket was the basketball") an orange ball drops THROUGH a red hoop with a net
// that never moves: the box must stay on the ball, never stay behind on the hoop.
test("followBox: a ball going through a hoop is followed, not the hoop (the thing's own colour counts most)", async () => {
  const W = 360, H = 360, hoop = { x: 130, y: 150, w: 100 };
  const dunk = (ballY: number) => {
    const data = new Uint8ClampedArray(W * H * 4);
    const put = (x: number, y: number, r: number, g: number, b: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };
    // the net: dark grey diagonal lines under the rim; the rim: a thick red band
    for (let y = hoop.y; y < hoop.y + 70; y += 1) for (let x = hoop.x; x < hoop.x + hoop.w; x += 1) if ((x + y) % 14 < 2 || (x - y + 400) % 14 < 2) put(x, y, 70, 70, 70);
    // the ball: an orange disk with black seams
    const cx = 180, r = 26;
    for (let y = -r; y <= r; y += 1) for (let x = -r; x <= r; x += 1) { const d = Math.hypot(x, y); if (d > r) continue; if (d > r - 2.5 || Math.abs(x) < 1.5 || Math.abs(y) < 1.5) put(cx + x, ballY + y, 20, 20, 20); else put(cx + x, ballY + y, 235, 120, 30); }
    for (let y = hoop.y - 8; y < hoop.y; y += 1) for (let x = hoop.x - 6; x < hoop.x + hoop.w + 6; x += 1) put(x, y, 205, 40, 35);
    return { width: W, height: H, data };
  };
  const ys = Array.from({ length: 14 }, (_, i) => 90 + i * 14);   // (from above the hoop, through the net, out under it)
  const orange = (r: number, g: number, b: number) => r > 180 && g > 70 && g < 170 && b < 90;
  const out = await followBox(async (i) => dunk(ys[i]), 0, { x: 154, y: ys[0] - 26, w: 52, h: 52 }, 0, ys.length - 1, { isThing: orange });
  for (let i = 1; i < ys.length; i += 1) {
    const m = out.moves.get(i)!;
    assert.ok(!out.unseen.has(i), `picture ${i} is seen`);
    assert.ok(Math.abs(m[1] - (ys[i] - ys[0])) <= 6 && Math.abs(m[0]) <= 6, `picture ${i}: the box is on the ball (moved ${m[0]}, ${m[1]}; the ball moved 0, ${ys[i] - ys[0]})`);
  }
});
