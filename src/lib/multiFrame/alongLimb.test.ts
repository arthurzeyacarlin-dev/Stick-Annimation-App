import assert from "node:assert/strict";
import { test } from "node:test";
import { alongLimb } from "./bodyGuide.ts";

// a man in a 992 wide picture: head, neck, back, hip, elbow, hand, elbow, hand, knee, foot, knee, foot
const R = 32, J = [300, 100, 305, 150, 300, 200, 295, 250, 260, 190, 240, 240, 350, 185, 400, 170, 280, 310, 260, 370, 320, 310, 330, 370], z = 2;
const along = (pts: number[][], wide = 10) => { const o: number[] = []; for (let k = 0; k + 1 < pts.length; k += 1) for (let e = 0; e <= 12; e += 1) for (const s of [-1, 0, 1]) { const [a, b] = [pts[k], pts[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; o.push(z * (a[0] + ((b[0] - a[0]) * e) / 12 - (s * wide * (b[1] - a[1])) / (2 * l)), z * (a[1] + ((b[1] - a[1]) * e) / 12 + (s * wide * (b[0] - a[0])) / (2 * l))); } return o; };
test("paint along an arm, a leg or the body line means that limb", () => {
  assert.ok(alongLimb(J, R, along([[305, 150], [260, 190], [240, 240]]), z)); assert.ok(alongLimb(J, R, along([[350, 185], [402, 168]]), z)); assert.ok(alongLimb(J, R, along([[295, 250], [320, 312], [332, 372]]), z)); assert.ok(alongLimb(J, R, along([[305, 152], [300, 200], [296, 248]]), z));
});
test("a hat, a glove, a belt, a shoe, a sword or a badge is a drawing", () => {
  for (const p of [[[260, 70], [340, 70]], [[235, 230], [245, 250]], [[270, 225], [325, 225]], [[250, 372], [290, 372]], [[400, 170], [470, 110]], [[300, 190], [306, 196]], [[380, 150], [410, 190]]]) assert.ok(!alongLimb(J, R, along(p), z), JSON.stringify(p));
});
