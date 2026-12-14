// (Dec 7 21:05, Arthur: "coloring a strip, half color this, half color that" / "if it was using my drawing, it tracks it and puts it on
// the thing") THE CARRY: what he did to a PART of the thing goes on the same spots of it on every picture - moved, turned, bigger - and
// never outside Meta's outline; his drawing rides on it and hides where something passes in front of the thing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawOn, type Lay } from "./carry.ts";
import type { HalfMask } from "./pieceTrack.ts";

const HW = 300, HH = 200;
type T = { cx: number; cy: number; a: number; s: number };
// (a long bent thing: a fat bar with a knob on one end - not round, so its turn can be seen)
const body = (x: number, y: number) => (Math.abs(x) < 40 && Math.abs(y) < 10) || Math.hypot(x - 40, y) < 16;
const fwd = (t: T, x: number, y: number): [number, number] => [t.cx + t.s * (Math.cos(t.a) * x - Math.sin(t.a) * y), t.cy + t.s * (Math.sin(t.a) * x + Math.cos(t.a) * y)];
const back = (t: T, X: number, Y: number): [number, number] => { const x = (X - t.cx) / t.s, y = (Y - t.cy) / t.s; return [Math.cos(t.a) * x + Math.sin(t.a) * y, -Math.sin(t.a) * x + Math.cos(t.a) * y]; };
const maskOf = (inside: (X: number, Y: number) => boolean): HalfMask => { const m = new Uint8Array(HW * HH); let c = 0; for (let v = 0; v < HH; v += 1) for (let u = 0; u < HW; u += 1) if (inside(u + 0.5, v + 0.5)) { m[v * HW + u] = 1; c += 1; } return { x0: 0, y0: 0, w: HW, h: HH, m, count: c }; };
const thingAt = (t: T, hole?: (X: number, Y: number) => boolean) => maskOf((X, Y) => body(...back(t, X, Y)) && !hole?.(X, Y));
const poses: T[] = [{ cx: 100, cy: 100, a: 0, s: 1 }, { cx: 130, cy: 95, a: 0.5, s: 1.1 }, { cx: 160, cy: 100, a: 1.1, s: 1.25 }, { cx: 190, cy: 110, a: 1.7, s: 1.2 }];
// (where the thing on his picture is on picture k, exactly: handle pairs on the thing - what surface.ts gives from the point tracker)
const layFor = (k: number): Lay => { const a: number[] = [], b: number[] = []; for (let y = -10; y <= 10; y += 5) for (let x = -40; x <= 56; x += 6) if (body(x, y)) { a.push(...fwd(poses[0], x, y)); b.push(...fwd(poses[k], x, y)); }
  return { a: Float32Array.from(a), b: Float32Array.from(b) }; };

test("his drawing rides on the thing (moved, turned, bigger) and hides where something passes in front of it", () => {
  const ball = (X: number, Y: number) => Math.hypot(X - 175, Y - 120) < 14;   // (a ball in front of the thing on picture 2)
  const masks = new Map(poses.map((t, k) => [k, thingAt(t, k === 2 ? ball : undefined)] as [number, HalfMask]));
  // (his drawing, full size: a red patch lying on the thing from x = -30 to 30 along it, and a blue hat sticking out above it)
  const W = 2 * HW, H = 2 * HH, dw = 140, dh = 80, dx0 = 2 * 100 - 70, dy0 = 2 * 100 - 60, data = new Uint8Array(dw * dh * 4);
  for (let v = 0; v < dh; v += 1) for (let u = 0; u < dw; u += 1) { const X = (dx0 + u) / 2, Y = (dy0 + v) / 2, [x, y] = back(poses[0], X, Y), i = 4 * (v * dw + u);
    if (body(x, y) && Math.abs(x) < 30) { data[i] = 220; data[i + 3] = 255; } else if (y < -12 && y > -24 && Math.abs(x) < 10) { data[i + 2] = 220; data[i + 3] = 255; } }
  const drawn = { x: dx0, y: dy0, width: dw, height: dh, data };
  for (const k of [1, 2, 3]) {
    const pic = { width: W, height: H, data: new Uint8Array(W * H * 4).fill(255) };
    if (k === 2) for (let Y = 0; Y < H; Y += 1) for (let X = 0; X < W; X += 1) if (ball(Math.floor(X / 2) + 0.5, Math.floor(Y / 2) + 0.5)) { const i = 4 * (Y * W + X); pic.data[i] = 240; pic.data[i + 1] = 120; pic.data[i + 2] = 0; }   // (the ball, orange ink)
    drawOn(pic, drawn, masks.get(0)!, masks.get(k)!, layFor(k));
    let red = 0, redOk = 0, blue = 0, blueOk = 0, underBall = 0;
    for (let Y = 0; Y < H; Y += 1) for (let X = 0; X < W; X += 1) { const i = 4 * (Y * W + X), [x, y] = back(poses[k], (X + 0.5) / 2, (Y + 0.5) / 2);
      if (pic.data[i] === 220 && pic.data[i + 1] === 0 && pic.data[i + 2] === 0) { red += 1; if (body(x, y) && Math.abs(x) < 33) redOk += 1; if (k === 2 && ball(Math.floor(X / 2) + 0.5, Math.floor(Y / 2) + 0.5)) underBall += 1;   /* (the half-size cell the ball covers: Meta's outline is half size) */ }
      if (pic.data[i + 2] === 220 && pic.data[i] === 0) { blue += 1; if (y < -10 && y > -26 && Math.abs(x) < 12) blueOk += 1; } }
    assert.ok(red > 1000 && redOk / red > 0.95, `picture ${k}: the patch on the thing landed on it (${redOk} of ${red})`);
    assert.ok(blue > 150 && blueOk / blue > 0.9, `picture ${k}: the hat above it went with it (${blueOk} of ${blue})`);
    assert.ok(underBall <= 2, `picture ${k}: the patch was drawn over the ball in front of the thing (${underBall} pixels; 1-2 at its very edge = the half-size outline rounding)`);
  }
});
