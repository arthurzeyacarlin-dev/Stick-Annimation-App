// (Dec 5 night) his part of a thing, kept by the thing's own shape on every picture
import { test } from "node:test";
import assert from "node:assert/strict";
import type { HalfMask } from "./pieceTrack.ts";
import { partInThing } from "./partInThing.ts";

const W = 240, H = 240;
/** a hammer: a handle (len x 10) from (cx, cy) along angle a, and a head (hw x hd) across its far end; -> [whole, handle] */
function hammer(cx: number, cy: number, a: number, len: number, hw = 44, hd = 22): [HalfMask, HalfMask] {
  const whole = new Uint8Array(W * H), handle = new Uint8Array(W * H), c = Math.cos(a), s = Math.sin(a); let nw = 0, nh = 0;
  for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) { const u = (x - cx) * c + (y - cy) * s, v = -(x - cx) * s + (y - cy) * c;
    const inHandle = u >= 0 && u < len && Math.abs(v) <= 5, inHead = u >= len && u < len + hd && Math.abs(v) <= hw / 2;
    if (inHandle || inHead) { whole[y * W + x] = 1; nw += 1; } if (inHandle) { handle[y * W + x] = 1; nh += 1; } }
  return [{ x0: 0, y0: 0, w: W, h: H, m: whole, count: nw }, { x0: 0, y0: 0, w: W, h: H, m: handle, count: nh }];
}
const both = (a: HalfMask, b: HalfMask) => { let n = 0; for (let i = 0; i < a.m.length; i += 1) if (a.m[i] && b.m[i]) n += 1; return n; };

test("the handle stays the handle when the hammer turns, flips and looks shorter", () => {
  const [w0, p0] = hammer(60, 120, 0, 90), wholes = new Map<number, HalfMask>(), truth = new Map<number, HalfMask>();
  const poses: [number, number, number, number][] = [[60, 120, 0, 90], [80, 150, 0.6, 90], [120, 190, -1.5, 90], [180, 120, Math.PI, 90], [120, 60, 1.6, 90], [70, 120, 0.2, 60], [70, 120, 0.3, 120]];
  poses.forEach(([x, y, a, l], i) => { const [w, p] = hammer(x, y, a, l); wholes.set(i, w); truth.set(i, p); });
  const got = partInThing(w0, p0, wholes, 0, poses.length);
  for (let i = 1; i < poses.length; i += 1) { const g = got.get(i), t = truth.get(i)!; assert.ok(g, `picture ${i} has a part`);
    assert.ok(both(g!, t) >= 0.9 * t.count, `picture ${i}: the handle is covered (${both(g!, t)} of ${t.count})`);
    assert.ok(both(g!, t) >= 0.93 * g!.count, `picture ${i}: nothing but the handle (${g!.count - both(g!, t)} px of the head)`); }
});

test("the hammer seen edge-on (head no wider than the handle): the pictures next to it are the guide", () => {
  const [w0, p0] = hammer(60, 120, 0, 90), wholes = new Map<number, HalfMask>(), truth = new Map<number, HalfMask>();
  // (the head gets narrower picture by picture, down to the handle's own width, and comes back)
  const heads = [44, 44, 36, 26, 14, 10, 10, 14, 26, 44, 44];
  heads.forEach((hw, i) => { const [w, p] = hammer(60 + 3 * i, 120, 0.05 * i, 90, hw); wholes.set(i, w); truth.set(i, p); });
  const got = partInThing(w0, p0, wholes, 0, heads.length);
  for (let i = 1; i < heads.length; i += 1) { const g = got.get(i), t = truth.get(i)!; assert.ok(g, `picture ${i} has a part`);
    assert.ok(both(g!, t) >= 0.8 * t.count && both(g!, t) >= 0.85 * g!.count, `picture ${i}: the handle, about (${both(g!, t)} shared, part ${g!.count}, handle ${t.count})`); }
});

test("only the head shows (the handle is hidden): nothing is changed there", () => {
  const [w0, p0] = hammer(60, 120, 0, 90), wholes = new Map<number, HalfMask>(); for (let i = 0; i < 8; i += 1) wholes.set(i, hammer(60 + i, 120, 0, 90)[0]);
  const head = new Uint8Array(W * H); let n = 0; for (let y = 98; y < 142; y += 1) for (let x = 150; x < 172; x += 1) { head[y * W + x] = 1; n += 1; }
  wholes.set(8, { x0: 0, y0: 0, w: W, h: H, m: head, count: n });
  const got = partInThing(w0, p0, wholes, 0, 9);
  assert.ok(!got.has(8) || got.get(8)!.count < 0.1 * n, "the head alone is not painted as the handle");
});

test("a third of a ball he painted stays that third (stripes)", () => {
  const ball = (cx: number, cy: number): [HalfMask, HalfMask] => { const m = new Uint8Array(W * H), p = new Uint8Array(W * H); let nm = 0, np = 0; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if ((x - cx) ** 2 + (y - cy) ** 2 <= 40 * 40) { m[y * W + x] = 1; nm += 1; if (x - cx < -14) { p[y * W + x] = 1; np += 1; } } return [{ x0: 0, y0: 0, w: W, h: H, m, count: nm }, { x0: 0, y0: 0, w: W, h: H, m: p, count: np }]; };
  const [w0, p0] = ball(80, 100), wholes = new Map<number, HalfMask>(), truth = new Map<number, HalfMask>();
  for (let i = 0; i < 6; i += 1) { const [w, p] = ball(80 + 12 * i, 100 + 6 * i); wholes.set(i, w); truth.set(i, p); }
  const got = partInThing(w0, p0, wholes, 0, 6);
  for (let i = 1; i < 6; i += 1) { const g = got.get(i), t = truth.get(i)!; assert.ok(g && both(g, t) >= 0.9 * t.count && both(g, t) >= 0.9 * g.count, `picture ${i}: the same third`); }
});

// (Dec 6, the thickness rule) whatever lays the part on a picture, it never takes ink of the other part's thickness
test("the hammer seen much shorter: the green never reaches into the head", () => {
  const [w0, p0] = hammer(60, 120, 0, 90), wholes = new Map<number, HalfMask>(), truth = new Map<number, HalfMask>();
  const lens = [90, 90, 84, 70, 56, 44, 40, 44, 56, 70, 84, 90, 90];
  lens.forEach((l, i) => { const [w, p] = hammer(60 + 4 * i, 120 + 2 * i, 0.06 * i, l); wholes.set(i, w); truth.set(i, p); });
  const got = partInThing(w0, p0, wholes, 0, lens.length);
  for (let i = 1; i < lens.length; i += 1) { const g = got.get(i), t = truth.get(i)!, w = wholes.get(i)!; assert.ok(g, `picture ${i} has a part`);
    assert.ok(g!.count - both(g!, t) <= 0.03 * (w.count - t.count), `picture ${i}: no head ink (${g!.count - both(g!, t)} px)`);
    assert.ok(both(g!, t) >= 0.7 * t.count, `picture ${i}: most of the handle (${both(g!, t)} of ${t.count})`); }
});

test("he coloured the HEAD: the handle stays, on every picture", () => {
  const head = (w: HalfMask, p: HalfMask): HalfMask => { const m = new Uint8Array(w.m.length); let n = 0; for (let i = 0; i < m.length; i += 1) if (w.m[i] && !p.m[i]) { m[i] = 1; n += 1; } return { ...w, m, count: n }; };
  const [w0, h0] = hammer(60, 120, 0, 90), wholes = new Map<number, HalfMask>(), heads = new Map<number, HalfMask>();
  const poses: [number, number, number, number][] = [[60, 120, 0, 90], [80, 150, 0.5, 90], [120, 180, -1.2, 80], [150, 120, 2.6, 70], [110, 70, 1.4, 60]];
  poses.forEach(([x, y, a, l], i) => { const [w, p] = hammer(x, y, a, l); wholes.set(i, w); heads.set(i, head(w, p)); });
  const got = partInThing(w0, head(w0, h0), wholes, 0, poses.length);
  for (let i = 1; i < poses.length; i += 1) { const g = got.get(i), t = heads.get(i)!; assert.ok(g, `picture ${i} has a part`);
    assert.ok(g!.count - both(g!, t) <= 0.05 * t.count, `picture ${i}: no handle ink (${g!.count - both(g!, t)} px)`);
    assert.ok(both(g!, t) >= 0.8 * t.count, `picture ${i}: the head (${both(g!, t)} of ${t.count})`); }
});
