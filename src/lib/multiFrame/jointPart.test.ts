// (Dec 8 night, Arthur's red leg on the walking stick man: "body / arm / other thigh turned red at the hip", and from picture 110 on
// the arms and body red, the leg black - the infection) His part of a LINE thing: Meta's own follow of it, cut exactly at the joints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { atJoints, lineFollow, lineParts, lineThick, nearCount, netOf, sweptBetween } from "./jointPart.ts";
import type { HalfMask } from "./pieceTrack.ts";

const W = 200, H = 200;
type Seg = [number, number, number, number];
/** thick lines drawn on a 200 x 200 sheet (each a row of round dabs), as a mask over the whole sheet */
const draw = (segs: Seg[], thick = 5, blobs: [number, number, number][] = []): HalfMask => { const m = new Uint8Array(W * H), r = thick / 2;
  const dab = (cx: number, cy: number, rr: number) => { for (let y = Math.max(0, Math.floor(cy - rr)); y <= Math.min(H - 1, Math.ceil(cy + rr)); y += 1) for (let x = Math.max(0, Math.floor(cx - rr)); x <= Math.min(W - 1, Math.ceil(cx + rr)); x += 1) if ((x - cx) ** 2 + (y - cy) ** 2 <= rr * rr) m[y * W + x] = 1; };
  for (const [x0, y0, x1, y1] of segs) { const n = Math.ceil(2 * Math.hypot(x1 - x0, y1 - y0)); for (let i = 0; i <= n; i += 1) dab(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, r); }
  for (const [cx, cy, rr] of blobs) dab(cx, cy, rr);
  let count = 0; for (let i = 0; i < m.length; i += 1) count += m[i]; return { x0: 0, y0: 0, w: W, h: H, m, count }; };
const both = (a: HalfMask, b: HalfMask): number => { let c = 0; for (let i = 0; i < a.m.length; i += 1) if (a.m[i] && b.m[i]) c += 1; return c; };
const less = (a: HalfMask, b: HalfMask): number => a.count - both(a, b);
const moved = (m: HalfMask, dx: number, dy: number): HalfMask => ({ ...m, x0: m.x0 + dx, y0: m.y0 + dy });

// a stick man: body down to the hip at (100, 100), two legs from the hip, two arms from the shoulder at (100, 50), a head
const BODY: Seg = [100, 50, 100, 100], LEG_L: Seg = [100, 100, 70, 180], LEG_R: Seg = [100, 100, 130, 180], ARM_L: Seg = [100, 50, 60, 80], ARM_R: Seg = [100, 50, 140, 80];
const man = () => draw([BODY, LEG_L, LEG_R, ARM_L, ARM_R], 5, [[100, 32, 14]]);
const legL = () => draw([LEG_L]), legR = () => draw([LEG_R]);

test("lineThick: a stick figure's leg is lines; a box, a thick handle and a speck are not", () => {
  assert.equal(lineThick(legL()), 5);
  assert.equal(lineThick(draw([[20, 20, 180, 20]], 3)), 3);
  assert.equal(lineThick(draw([], 1, [[100, 100, 30]])), null);              // a blob
  assert.equal(lineThick(draw([[20, 100, 180, 100]], 11)), null);            // a hammer's handle: thicker than lines
  assert.equal(lineThick(draw([[100, 100, 104, 100]], 3)), null);            // a speck
  assert.equal(lineThick(draw([LEG_L, LEG_R, ARM_L])), 5);                   // several lines are lines too
});

test("netOf: the stick man's middle lines meet at a hip and a shoulder", () => {
  const n = netOf(draw([BODY, LEG_L, LEG_R, ARM_L, ARM_R]), 5), joints = n.joints.filter((j) => !j.end), ends = n.joints.filter((j) => j.end);
  assert.equal(joints.length, 2);
  assert.equal(ends.length, 4);
  assert.equal(n.lines.filter((l) => l.px.length > 10).length, 5);
});

test("at the hip the top of the OTHER thigh is not his (the infection on his own picture)", () => {
  const whole = man(), stub = draw([[100, 100, 105.6, 115]]), raw: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && (legL().m[i] || stub.m[i]) ? 1 : 0)), count: 0 };
  raw.count = raw.m.reduce((a, v) => a + v, 0);
  assert.ok(less(stub, legL()) > 30, "the stub is really there in what the follower gave");
  const r = atJoints(whole, raw, { thick: 5 });
  // (the other thigh below the place where the two thighs part is not his any more; his own leg is all there)
  const farR = draw([[105, 113, 130, 180]]), ownLeg = draw([[94, 116, 70, 180]]);
  assert.ok(both(raw, farR) > 6, "the stub reaches past the place where the two thighs part");
  assert.ok(both(r.part, farR) <= 6, `the other thigh is clean (${both(r.part, farR)} px left)`);
  assert.equal(less(ownLeg, r.part), 0);
  assert.equal(both(r.part, draw([ARM_L, ARM_R, [100, 50, 100, 90]])), 0);
});

test("a bit of his own line left out right at the joint is his from the joint on", () => {
  const whole = man(), part = draw([[95, 113.3, 70, 180]]), raw: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && part.m[i] ? 1 : 0)), count: 0 }; raw.count = raw.m.reduce((a, v) => a + v, 0);
  const r = atJoints(whole, raw, { thick: 5 }), gapPiece = draw([[97, 108, 96, 110.5]], 2);
  assert.equal(less(gapPiece, r.part), 0, "the left-out bit is filled");
  assert.ok(both(r.part, draw([[105, 113, 130, 180]])) <= 6, "and nothing of the other leg came with it");
});

test("along a line: a speck of his on another line goes, a short gap in his own line is filled", () => {
  const whole = man(), speck = draw([[118, 148, 118.4, 149]]), hole = draw([[82, 148, 81.6, 149]]), leg = legL();
  const raw: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && ((leg.m[i] && !hole.m[i]) || speck.m[i]) ? 1 : 0)), count: 0 }; raw.count = raw.m.reduce((a, v) => a + v, 0);
  assert.ok(both(raw, speck) > 10 && less(hole, raw) > 10);
  const r = atJoints(whole, raw, { thick: 5 });
  assert.equal(both(r.part, draw([[112, 132, 130, 180]])), 0, "the speck on the other leg is gone");
  const stretch = draw([[90, 127, 72, 175]]); let open = 0; for (let i = 0; i < W * H; i += 1) if (stretch.m[i] && whole.m[i] && !r.part.m[i]) open += 1;
  assert.equal(open, 0, "the hole in his leg is filled");
});

test("at a free end his part runs to the very tip", () => {
  const whole = man(), part = draw([[100, 100, 72, 174]]), raw: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && part.m[i] ? 1 : 0)), count: 0 }; raw.count = raw.m.reduce((a, v) => a + v, 0);
  const r = atJoints(whole, raw, { thick: 5 });
  assert.equal(less(draw([[72, 175, 70, 180]]), r.part), 0);
});

test("his own line running straight on through a crossing stays his on both sides; the line it crosses does not become his", () => {
  const up: Seg = [100, 20, 100, 180], across: Seg = [30, 100, 170, 100], whole = draw([up, across]), his = draw([up]);
  const raw: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && his.m[i] ? 1 : 0)), count: 0 }; raw.count = raw.m.reduce((a, v) => a + v, 0);
  const r = atJoints(whole, raw, { thick: 5 });
  assert.equal(less(draw([[100, 20, 100, 90]]), r.part), 0);
  assert.equal(less(draw([[100, 110, 100, 180]]), r.part), 0);
  assert.equal(both(r.part, draw([[30, 100, 90, 100]])) + both(r.part, draw([[110, 100, 170, 100]])), 0);
});

test("a thick place (the head) is left exactly as the follower gave it", () => {
  const whole = man(), half = draw([], 1, [[100, 32, 14]]), raw: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && half.m[i] && i % W < 100 ? 1 : 0)), count: 0 }; raw.count = raw.m.reduce((a, v) => a + v, 0);
  const r = atJoints(whole, raw, { thick: 5 }); let diff = 0; for (let i = 0; i < W * H; i += 1) if (half.m[i] && (i / W | 0) < 40 && r.part.m[i] !== raw.m[i]) diff += 1;
  assert.equal(diff, 0);
});

test("THICK PLACES: his line running into a thick thing (his leg in behind the hammer's head) takes no bite out of it, and a speck inside it is not his", () => {
  // (a head-like blob, his leg coming down out of it, another limb on the far side so that the blob is no end of his line alone)
  const LEG: Seg = [100, 60, 100, 180], OTHER: Seg = [118, 50, 150, 170], whole = draw([LEG, OTHER], 5, [[100, 36, 26]]), blob = draw([], 1, [[100, 36, 26]]);
  // (Meta's follow of the leg: the leg, 5 pixels on into the blob, and a speck in the middle of the blob)
  const raw = draw([[100, 59.5, 100, 180]], 5, [[100, 30, 2]]), r = atJoints(whole, raw, { thick: 5 });
  let inBlob = 0, legKept = 0, leg = 0; const pure = draw([[100, 68, 100, 180]]);
  for (let i = 0; i < W * H; i += 1) { const x = i % W, y = (i / W) | 0; if (r.part.m[i] && Math.hypot(x - 100, y - 36) <= 24) inBlob += 1; if (pure.m[i]) { leg += 1; if (r.part.m[i]) legKept += 1; } }
  assert.equal(inBlob, 0, "nothing of the blob is his: no bite at its edge, no speck inside");
  assert.equal(legKept, leg, "his leg is his right up to the blob"); assert.ok(blob.count > 1500);
});

test("THICK PLACES: his limb lying along another limb (two legs side by side, one thick stripe) - his is what the follower holds of it, the other stays", () => {
  // (two legs 6 apart: one stripe 11 wide, no line; above them a body, below nothing)
  const L1: Seg = [100, 80, 100, 180], L2: Seg = [106, 80, 106, 180], whole = draw([L1, L2, [103, 30, 103, 80]]), raw = draw([L1]), r = atJoints(whole, raw, { thick: 5 });
  const mine = draw([L1]), other = draw([L2]); let his = 0, onOther = 0, all = 0, otherOnly = 0;
  for (let i = 0; i < W * H; i += 1) { const y = (i / W) | 0; if (y < 90 || y > 172) continue; if (mine.m[i]) { all += 1; if (r.part.m[i]) his += 1; } if (other.m[i] && !mine.m[i]) { otherOnly += 1; if (r.part.m[i]) onOther += 1; } }
  assert.ok(his >= 0.9 * all, `his leg is his (${his} of ${all})`); assert.ok(onOther <= 0.1 * otherOnly, `the leg beside it is not (${onOther} of ${otherOnly})`);
});

test("THICK PLACES: his own fist at the end of his arm is his - the follower holds a real share of it", () => {
  const ARM: Seg = [60, 100, 130, 100], whole = draw([ARM, [60, 100, 60, 40], [60, 100, 30, 150]], 5, [[138, 100, 9]]), raw = draw([[66, 100, 130, 100]], 5, [[138, 100, 9]]), r = atJoints(whole, raw, { thick: 5 });
  const fist = draw([], 1, [[138, 100, 9]]); assert.ok(both(r.part, fist) >= 0.95 * fist.count, `the fist is his (${both(r.part, fist)} of ${fist.count})`);
});

test("lineParts: every picture is tidied; a picture where only slips were his is left out, his own picture never", () => {
  const whole = man(), leg = legL(), stub = draw([[100, 100, 105.6, 115]]), speckOnly = draw([[118, 148, 118.4, 149]]);
  const raw1: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && (leg.m[i] || stub.m[i]) ? 1 : 0)), count: 0 }; raw1.count = raw1.m.reduce((a, v) => a + v, 0);
  const raw2: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && speckOnly.m[i] ? 1 : 0)), count: 0 }; raw2.count = raw2.m.reduce((a, v) => a + v, 0);
  const out = lineParts(new Map([[1, whole], [2, whole]]), new Map([[0, raw1], [1, raw1], [2, raw2]]), 0, whole, 5);
  assert.equal(out.parts.has(2), false); assert.equal(out.dropped, 1);
  assert.ok(both(out.parts.get(1)!, draw([[105, 113, 130, 180]])) <= 6);
  assert.ok(both(out.parts.get(0)!, draw([[105, 113, 130, 180]])) <= 6, "his own picture is cut at the joint too");
});

test("lineFollow: Meta's own follow is his part where it lies inside the thing - whatever the spots said", () => {
  const whole = man(), leg = legL(), garbage = draw([ARM_L, ARM_R]);
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>(), cut = new Map<number, HalfMask>();
  for (let k = 1; k <= 10; k += 1) { found.set(k, moved(whole, k, 0)); mine.set(k, moved(leg, k, 0)); cut.set(k, moved(garbage, k, 0)); }
  const r = lineFollow(found, mine, 0, whole, leg, cut, new Set(cut.keys()))!;
  assert.equal(r.kept, 10); assert.equal(r.left, 0); assert.equal(r.outside, 0);
  for (let k = 1; k <= 10; k += 1) assert.equal(r.parts.get(k), mine.get(k));
  assert.equal(r.parts.get(0), leg);
});

test("lineFollow: a follow that grew into the rest of the thing is not his part; the spots only where they were sure, else what lies where his part lay before AND after", () => {
  const whole = man(), leg = legL(), grown = draw([BODY, LEG_L, LEG_R, ARM_L, ARM_R]);
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>(), cut = new Map<number, HalfMask>();
  for (let k = 1; k <= 10; k += 1) { found.set(k, whole); mine.set(k, k === 4 || k === 5 ? grown : leg); cut.set(k, legR()); }
  const r = lineFollow(found, mine, 0, whole, leg, cut, new Set([4]))!;
  assert.equal(r.kept, 8); assert.equal(r.left, 0);
  assert.equal(r.parts.get(4), cut.get(4));     // (sure: the spots)
  // (Dec 9: picture 5 is not left out any more - his leg lies where it lay on 3 and on 6: that is his part there, nothing of the body or the other leg)
  assert.deepEqual([...r.between], [5]); assert.equal(less(leg, r.parts.get(5)!), 0); assert.equal(less(r.parts.get(5)!, leg), 0);
  // (and tidied at the joints it is the very same leg as on the pictures beside it: no red hip on that one picture)
  const tidy = lineParts(r.wholes, r.parts, 1, whole, 5, r.between).parts; assert.equal(tidy.get(5)!.count, tidy.get(3)!.count); assert.equal(less(tidy.get(5)!, tidy.get(3)!), 0);
  // (MF_BETWEEN=off: left out, as before)
  process.env.MF_BETWEEN = "off"; try { const off = lineFollow(found, mine, 0, whole, leg, cut, new Set([4]))!; assert.equal(off.left, 1); assert.equal(off.parts.has(5), false); } finally { delete process.env.MF_BETWEEN; }
});

test("lineFollow BETWEEN: a limb that moved too far between the two pictures is not placed, and a limb beside his is never taken for it", () => {
  const whole = man(), leg = legL(), grown = draw([BODY, LEG_L, LEG_R, ARM_L, ARM_R]);
  // (his leg jumps 40 to the side between 4 and 6: on 5 nobody can say where it is)
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>();
  for (let k = 1; k <= 10; k += 1) { found.set(k, k <= 5 ? whole : moved(whole, 40, 0)); mine.set(k, k === 5 ? grown : k < 5 ? leg : moved(leg, 40, 0)); }
  const r = lineFollow(found, mine, 0, whole, leg, new Map(), null)!;
  assert.equal(r.left, 1); assert.equal(r.parts.has(5), false);
  // (the thing has no leg where his lay on 4 and 6 - it let go of it there: the other leg and the body beside that place are not his part)
  const noLeg = draw([BODY, LEG_R, ARM_L, ARM_R], 5, [[100, 32, 14]]), f2 = new Map<number, HalfMask>(), m2 = new Map<number, HalfMask>();
  for (let k = 1; k <= 10; k += 1) { f2.set(k, k === 5 ? noLeg : whole); if (k !== 5) m2.set(k, leg); }
  const r2 = lineFollow(f2, m2, 0, whole, leg, new Map(), null)!;
  assert.equal(r2.left, 1); assert.equal(r2.parts.has(5), false);
});

test("sweptBetween: a leg that swings - the strip it swung through, its hip end exact; a leg that slides along itself - what both pictures share", () => {
  const whole = man(), hip: [number, number] = [100, 100];
  // (the leg swings about the hip: its foot at x 64 before, 76 after; between them the leg with its foot at x 70 - LEG_L)
  const a = draw([[hip[0], hip[1], 64, 180]]), c = draw([[hip[0], hip[1], 76, 180]]), sw = sweptBetween(whole, a, c)!;
  assert.equal(less(legL(), sw) < 0.12 * legL().count, true, `his leg between the two is his (${less(legL(), sw)} of ${legL().count} left out)`);
  const body = draw([BODY]), other = draw([LEG_R]); let onBody = 0, onOther = 0; sw.m.forEach((v, i) => { if (!v || legL().m[i]) return; if (body.m[i]) onBody += 1; else if (other.m[i]) onOther += 1; });
  assert.equal(onBody + onOther <= 2, true, `nothing of the body or the other leg beside the hip (${onBody} + ${onOther})`);
  // (the leg slides 10 down along itself: only what both pictures share - never the 10 above it, where the body is on the picture between)
  const up: Seg = [100, 100, 100, 180], thing = draw([[100, 50, 100, 105], [100, 105, 100, 185]]), a2 = draw([up]), c2 = moved(a2, 0, 10), sl = sweptBetween(thing, a2, { ...draw([[100, 110, 100, 190]]) })!;
  let above = 0; sl.m.forEach((v, i) => { if (v && ((i / W) | 0) < 106) above += 1; }); assert.equal(above, 0, "nothing above where both lie"); assert.ok(sl.count > 300 && c2.count > 0);
  // (too far: a leg 30 to the side on the picture after)
  assert.equal(sweptBetween(whole, legL(), moved(legL(), 30, 0)), null);
});

test("lineFollow: a follow half inside the thing - what lies inside is his part there when it lies where his part lay a picture before; never what lies outside", () => {
  const whole = man(), leg = legL();
  // (on 5 the follow holds the leg and as much again beside the figure, on something else)
  const beside = draw([[60, 100, 60, 150]]), both2: HalfMask = { ...whole, m: whole.m.map((v, i) => (leg.m[i] || beside.m[i] ? 1 : 0)), count: 0 }; both2.count = both2.m.reduce((a, v) => a + v, 0);
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>();
  for (let k = 1; k <= 10; k += 1) { found.set(k, whole); mine.set(k, k === 5 ? both2 : leg); }
  const share = (() => { let b = 0; both2.m.forEach((v, i) => { if (v && whole.m[i]) b += 1; }); return b / both2.count; })();
  assert.ok(share >= 0.5 && share < 0.8, `the test's follow is ${share.toFixed(2)} inside`);
  const r = lineFollow(found, mine, 0, whole, leg, new Map(), null)!;
  assert.equal(r.left, 0); assert.equal(r.between.size, 0);
  assert.equal(both(r.parts.get(5)!, beside), 0, "nothing outside the thing"); assert.equal(less(leg, r.parts.get(5)!), 0, "the leg is his part");
});

test("lineFollow: where Meta's thing lost his part (the leg behind the bike) the follow is his part and the thing is the thing plus it", () => {
  const whole = man(), leg = legL(), noLeg = draw([BODY, LEG_R, ARM_L, ARM_R], 5, [[100, 32, 14]]);
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>();
  for (let k = 1; k <= 20; k += 1) { found.set(k, k >= 8 && k <= 10 ? noLeg : whole); mine.set(k, leg); }
  const r = lineFollow(found, mine, 0, whole, leg, new Map(), null)!;
  assert.equal(r.kept, 20); assert.equal(r.outside, 3); assert.equal(r.left, 0);
  assert.ok(r.wholes.get(9)!.count > noLeg.count + 0.8 * less(leg, noLeg));
  assert.equal(r.wholes.get(3), whole);
});

test("lineFollow: a follow that jumped onto something else far away is never believed (his hammer handle: the bike's seat)", () => {
  const whole = man(), leg = legL(), noLeg = draw([BODY, LEG_R, ARM_L, ARM_R], 5, [[100, 32, 14]]), away = moved(leg, 400, 0);
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>();
  for (let k = 1; k <= 20; k += 1) { found.set(k, k >= 8 && k <= 10 ? noLeg : whole); mine.set(k, k >= 8 && k <= 10 ? away : leg); }
  const r = lineFollow(found, mine, 0, whole, leg, new Map(), null)!;
  assert.equal(r.kept, 17); assert.equal(r.outside, 0); assert.equal(r.left, 3);
  assert.equal(r.parts.has(9), false);
});

test("lineFollow: when Meta's follow holds on under 60% of the pictures it is not this clip's follower (null: all goes the way it did)", () => {
  const whole = man(), leg = legL(), away = moved(leg, 400, 0);
  const found = new Map<number, HalfMask>(), mine = new Map<number, HalfMask>();
  for (let k = 1; k <= 20; k += 1) { found.set(k, whole); mine.set(k, k <= 9 ? leg : away); }
  assert.equal(lineFollow(found, mine, 0, whole, leg, new Map(), null), null);
});

test("nearCount: how much of one mask lies within r of another", () => {
  const a = draw([[10, 10, 60, 10]], 3), b = moved(a, 0, 6);
  assert.equal(nearCount(a, b, 8), a.count);
  assert.equal(nearCount(a, b, 2), 0);
});

test("lineThick reads a line the same whichever way it points (it was thinner slanted than upright)", () => {
  const up = lineThick(draw([[100, 20, 100, 180]], 7)), flat = lineThick(draw([[20, 100, 180, 100]], 7)), slant = lineThick(draw([[30, 30, 170, 170]], 7)), other = lineThick(draw([[30, 60, 170, 140]], 7));
  assert.ok(up !== null && flat === up && slant !== null && other !== null);
  assert.ok(Math.abs(slant! - up!) <= 1 && Math.abs(other! - up!) <= 1, `upright ${up}, slanted ${slant} and ${other}`);
});

test("lineThick: a figure's limbs up to 9 thick are lines; a short strip INSIDE a thick place (his dab on an excavator's boom) is not one of the thing's lines", () => {
  assert.ok(lineThick(draw([[100, 20, 100, 180]], 9)) !== null);
  const strip = draw([[70, 100, 130, 100]], 7), boom = draw([[40, 100, 160, 100]], 50), figure = man();
  assert.ok(lineThick(strip) !== null, "on its own it reads as a short line");
  assert.equal(lineThick(strip, undefined, boom), null);
  assert.equal(lineThick(legL(), undefined, figure), 5);   // (a leg of the stick man is one of his lines)
});

test("WHOLE LINES: a stretch of his limb the follower left out is his again - a limb he painted whole is whole on every picture", () => {
  const whole = man(), leg = legL(), lower = draw([[88, 132, 70, 180]]);
  const cutTo = (p: HalfMask): HalfMask => { const r: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; r.count = r.m.reduce((a, v) => a + v, 0); return r; };
  const own = cutTo(leg), part = cutTo(lower);
  assert.ok(less(leg, part) > 100, "the follower left the thigh out");
  const out = lineParts(new Map([[1, whole]]), new Map([[0, own], [1, part]]), 0, whole, 5);
  assert.ok(out.whole !== null && out.whole > 70, "his part on his own picture is whole lines");
  assert.equal(out.filled, 1);
  assert.equal(less(draw([[97, 108, 70, 180]]), out.parts.get(1)!), 0, "his whole leg, from the hip to the foot");
  assert.equal(both(out.parts.get(1)!, draw([[105, 113, 130, 180]])), 0, "nothing of the other leg");
  assert.equal(both(out.parts.get(1)!, draw([ARM_L, ARM_R, [100, 50, 100, 90]])), 0, "nothing of the body or the arms");
});

test("WHOLE LINES: his part never gets longer than he painted it - a body that runs on from his leg in one line is not taken", () => {
  // (seen from the side: the two legs lie on each other, so the body runs straight on into the leg with no joint between)
  const BODY2: Seg = [100, 40, 100, 100], LEG: Seg = [100, 100, 100, 180], ARM: Seg = [100, 40, 60, 70], ARM2: Seg = [100, 40, 140, 70];
  const front = man(), side = draw([BODY2, LEG, ARM, ARM2]), legSide = draw([[100, 95, 100, 180]]);
  const cutTo = (w: HalfMask, p: HalfMask): HalfMask => { const r: HalfMask = { ...w, m: w.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; r.count = r.m.reduce((a, v) => a + v, 0); return r; };
  const out = lineParts(new Map([[1, side]]), new Map([[0, cutTo(front, legL())], [1, cutTo(side, legSide)]]), 0, front, 5);
  assert.ok(out.whole !== null);
  assert.equal(both(out.parts.get(1)!, draw([[100, 40, 100, 85]])), 0, "the body is not his");
  assert.equal(less(draw([[100, 100, 100, 180]]), out.parts.get(1)!), 0, "his leg is");
});

test("WHOLE LINES is only for a part that is whole lines on his own picture: half a shin stays half a shin", () => {
  const whole = man(), shin = draw([[85, 140, 70, 180]]);
  const cutTo = (p: HalfMask): HalfMask => { const r: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; r.count = r.m.reduce((a, v) => a + v, 0); return r; };
  const out = lineParts(new Map([[1, whole]]), new Map([[0, cutTo(shin)], [1, cutTo(shin)]]), 0, whole, 5);
  assert.equal(out.whole, null); assert.equal(out.filled, 0);
  assert.equal(both(out.parts.get(1)!, draw([[98, 106, 90, 127]])), 0, "the thigh above it is not his");
});

// (Dec 9, Arthur's red leg in the app: while the hammer head lay over the knee - 30 of 208 pictures - the thigh above it stayed black)
const holed = (m: HalfMask, x0: number, y0: number, x1: number, y1: number): HalfMask => { const r: HalfMask = { ...m, m: m.m.map((v, i) => (v && !(i % W >= x0 && i % W <= x1 && ((i / W) | 0) >= y0 && ((i / W) | 0) <= y1) ? 1 : 0)), count: 0 }; r.count = r.m.reduce((a, v) => a + v, 0); return r; };
const inside = (whole: HalfMask, p: HalfMask): HalfMask => { const r: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; r.count = r.m.reduce((a, v) => a + v, 0); return r; };

// (Dec 9 night: OFF by default - on Arthur's saved edits it was right on 1 picture and painted the OTHER leg on 24. The rule is still tested, switched on.)
const cutTwo = <T,>(f: () => T): T => { process.env.MF_CUT_TWO = "on"; try { return f(); } finally { delete process.env.MF_CUT_TWO; } };
test("CUT IN TWO is OFF: a piece of his limb the follower does not hold is never taken from where his part lay a picture before", () => {
  const whole = man(), own = inside(whole, legL()), cut = holed(whole, 60, 126, 99, 150), lower = inside(cut, draw([[81, 151, 70, 180]]));
  const out = lineParts(new Map([[1, cut], [2, cut]]), new Map([[0, own], [1, lower], [2, lower]]), 0, whole, 5);
  assert.equal(out.bridged, 0);
  for (const k of [1, 2]) { assert.ok(less(lower, out.parts.get(k)!) < 12, "what the follower holds is his"); assert.ok(less(out.parts.get(k)!, lower) < 12, "and nothing more"); }
});

test("CUT IN TWO: something passes in front of his leg - the thigh beyond it, cut off from what the follower holds, is his again", () => cutTwo(() => {
  const whole = man(), own = inside(whole, legL()), cut = holed(whole, 60, 126, 99, 150), lower = inside(cut, draw([[81, 151, 70, 180]]));
  assert.ok(lower.count > 60 && less(inside(cut, legL()), lower) > 80, "the follower holds only the piece below what passes in front");
  const out = lineParts(new Map([[1, cut]]), new Map([[0, own], [1, lower]]), 0, whole, 5);
  assert.equal(out.bridged, 1);
  assert.equal(less(inside(cut, draw([[96, 110, 90, 124]])), out.parts.get(1)!), 0, "the thigh above it is his");
  assert.equal(less(lower, out.parts.get(1)!), 0, "and what the follower held stays his");
  assert.equal(both(out.parts.get(1)!, draw([[105, 113, 130, 180]])), 0, "nothing of the other leg");
  assert.equal(both(out.parts.get(1)!, draw([ARM_L, ARM_R, [100, 50, 100, 92]])), 0, "nothing of the body or the arms");
}));

test("CUT IN TWO goes on from picture to picture while the thing is in front, and stops when the follower holds the whole leg again", () => cutTwo(() => {
  const whole = man(), own = inside(whole, legL()), cut = holed(whole, 60, 126, 99, 150), lower = inside(cut, draw([[81, 151, 70, 180]]));
  const out = lineParts(new Map([[1, cut], [2, cut], [3, whole]]), new Map([[0, own], [1, lower], [2, lower], [3, own]]), 0, whole, 5);
  assert.equal(out.bridged, 2);
  assert.equal(less(inside(cut, draw([[96, 110, 90, 124]])), out.parts.get(2)!), 0, "still his a picture later");
  assert.deepEqual([...out.parts.keys()], [0, 1, 2, 3], "handed back in the order they came");
  assert.deepEqual(out.parts.get(3)!.m, out.parts.get(0)!.m, "the whole leg, as on his own picture");
}));

test("CUT IN TWO: a line that does not lie where his part lay a picture before is never taken, and two lines that both do are left alone", () => cutTwo(() => {
  const whole = man(), own = inside(whole, legL()), cut = holed(whole, 60, 126, 140, 150), lower = inside(cut, draw([[81, 151, 70, 180]]));
  // (his part a picture before lay far away: nothing here is where it was)
  const far = atJoints(cut, lower, { thick: 5, prev: { part: moved(own, -70, 0), len: 80, ref: 80 } });
  assert.equal(far.bridged, 0); assert.equal(less(far.part, lower) < 12, true);
  // (a picture before BOTH legs were his part's place - both thighs lie there now: which one is his cannot be told)
  const two = atJoints(cut, lower, { thick: 5, prev: { part: inside(whole, draw([LEG_L, LEG_R])), len: 80, ref: 80 } });
  assert.equal(two.bridged, 0); assert.equal(less(two.part, lower) < 12, true);
  // (ANOTHER limb's cut-off piece, lying where his part is said to have lain - 60 away from what the follower holds: the gap is wider than
  // anything in front of his leg could hide)
  const other = atJoints(cut, lower, { thick: 5, prev: { part: moved(own, 60, 0), len: 80, ref: 80 } });
  assert.equal(other.bridged, 0); assert.equal(both(other.part, draw([[105, 113, 130, 180]])), 0);
  // (the follower lost his part altogether - only a speck is left: nothing is brought back from the picture before)
  const speck = atJoints(whole, inside(whole, draw([[118, 148, 118.4, 149]])), { thick: 5, prev: { part: own, len: 80, ref: 80 } });
  assert.equal(speck.bridged, 0);
  // (and with nothing missing - the follower holds the whole leg - nothing is looked for at all)
  const all = atJoints(whole, own, { thick: 5, prev: { part: own, len: 80, ref: 80 } }), plain = atJoints(whole, own, { thick: 5 });
  assert.equal(all.bridged, 0); assert.deepEqual(all.part.m, plain.part.m);
}));

// (Dec 9 night, his grey leg 1ad2, 9 thick: its top flashed 40 pixels up and down - a strip the follower held on into the hip was under the
// "real piece" size, which grows with the line's thickness squared; Meta's leaks do not grow with it)
test("THICK PLACES: a strip the follower holds that GOES ON from his thick line into a thick place is his; a bite, a sliver and a speck are not", () => {
  // (a 9-thick leg coming down out of a big blob, another limb on the far side)
  const LEG: Seg = [100, 70, 100, 180], OTHER: Seg = [125, 50, 160, 170], whole = draw([LEG, OTHER], 9, [[100, 36, 30]]);
  const inBlob = (p: HalfMask, f: (x: number, y: number) => boolean) => { let n = 0; for (let i = 0; i < W * H; i += 1) { const x = i % W, y = (i / W) | 0; if (p.m[i] && Math.hypot(x - 100, y - 36) <= 28 && f(x, y)) n += 1; } return n; };
  const withBox = (x0: number, y0: number, x1: number, y1: number): HalfMask => { const r = draw([LEG], 9); for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) if (whole.m[y * W + x]) r.m[y * W + x] = 1; r.count = r.m.reduce((a, v) => a + v, 0); return r; };
  // the follower: the leg and a strip 5 wide going 13 on into the blob (65 pixels: far under 14 x 9 = 126)
  const strip = withBox(98, 52, 102, 68), a = atJoints(whole, strip, { thick: 9 }), got = inBlob(a.part, (x, y) => x >= 98 && x <= 102 && y >= 52 && y <= 62);
  assert.ok(got >= 0.9 * 55, `the strip is his (${got} of 55)`); assert.equal(inBlob(a.part, (x) => x < 96 || x > 104), 0, "nothing else of the blob");
  process.env.MF_THICK_ON = "off"; try { assert.equal(inBlob(atJoints(whole, strip, { thick: 9 }).part, (_x, y) => y <= 62), 0, "MF_THICK_ON=off: as before"); } finally { delete process.env.MF_THICK_ON; }
  // a bite (9 wide, 4 deep), a sliver (2 wide, 15 long) and a speck: Meta's coarse edge, not his line
  assert.equal(inBlob(atJoints(whole, withBox(96, 60, 104, 68), { thick: 9 }).part, (_x, y) => y <= 62), 0, "a bite is not his");
  assert.equal(inBlob(atJoints(whole, withBox(100, 50, 101, 68), { thick: 9 }).part, (_x, y) => y <= 62), 0, "a sliver is not his");
  const leg = draw([[100, 80, 100, 180]], 9); assert.ok(both(a.part, leg) >= 0.98 * leg.count, "his leg is his");
});

// (Dec 9 night, his red leg, picture 35: the carried shape cut the foot off. The part says where it is sure, and the shape takes nothing out there)
test("sure: a part that is lines is SURE far from the rest of the thing - its free end, not its joint", () => {
  const whole = man(), r = atJoints(whole, legL(), { thick: 5 }), s = r.part.sure; assert.ok(s, "the part says where it is sure"); const k = { x0: r.part.x0 + s.dx, y0: r.part.y0 + s.dy, w: s.w, h: s.h, m: s.m }; assert.deepEqual([...s.of], [r.part.w, r.part.h, r.part.count], "made for this very mask");
  const at = (x: number, y: number) => { const u = x - k.x0, v = y - k.y0; return u >= 0 && v >= 0 && u < k.w && v < k.h && k.m[v * k.w + u] === 1; };
  assert.ok(at(71, 177), "the foot is sure"); assert.ok(at(85, 140), "the shin is sure"); assert.ok(!at(98, 105), "at the hip it is not: the shape still shapes his part's end there");
  let outside = 0, sure = 0; for (let v = 0; v < k.h; v += 1) for (let u = 0; u < k.w; u += 1) if (k.m[v * k.w + u]) { sure += 1; if (!r.part.m[(k.y0 - whole.y0 + v) * W + k.x0 - whole.x0 + u]) outside += 1; }
  assert.equal(outside, 0, "only what is his"); assert.ok(sure >= 0.7 * r.part.count && sure < r.part.count, `most of the leg, not all (${sure} of ${r.part.count})`);
  // (a part with nothing of the thing beside it is sure everywhere; MF_CLIP_KEEP=0: nothing is said)
  const alone = atJoints(legL(), legL(), { thick: 5 }); assert.ok(alone.part.sure); assert.equal(alone.part.sure.m.reduce((s, v) => s + v, 0), alone.part.count);
  process.env.MF_CLIP_KEEP = "0"; try { assert.equal(atJoints(whole, legL(), { thick: 5 }).part.sure, undefined); } finally { delete process.env.MF_CLIP_KEEP; }
});

// (Dec 9 night, his red leg painted down to the ankle: read on the thing's own ink, leg and foot are one line - the foot turned red)
test("THE TIP HE LEFT OUT: a leg painted down to the ankle never takes the foot; a leg painted with its foot keeps it", () => {
  const SHIN: Seg = [100, 100, 66, 190], FOOT: Seg = [66, 190, 86, 190], STUB: Seg = [66, 190, 44, 190], head: [number, number, number][] = [[100, 32, 14]];
  // (his own picture: a bit of the ground line hangs on the ankle too, so the ankle is a joint there; on the other picture leg and foot are one line)
  const ownThing = draw([BODY, SHIN, FOOT, STUB, LEG_R, ARM_L, ARM_R], 5, head), thing = draw([BODY, SHIN, FOOT, LEG_R, ARM_L, ARM_R], 5, head);
  const leg = draw([SHIN]), legFoot = draw([SHIN, FOOT]), footEnd = draw([[76, 190, 86, 190]], 3), shin = draw([[97, 108, 69, 182]], 3);
  const r0 = atJoints(ownThing, leg, { thick: 5 }); assert.ok(r0.wholeLines, "his leg is whole lines"); assert.ok(r0.tipOut >= 16, `the foot is a tip he left out (${r0.tipOut})`);
  const run = (own: HalfMask) => lineParts(new Map([[1, thing]]), new Map([[0, own], [1, leg]]), 0, ownThing, 5).parts.get(1)!;
  const a = run(leg); assert.equal(both(a, footEnd), 0, "the foot is not his"); assert.equal(less(shin, a), 0, "the whole shin is his");
  // MF_TIP=off: as before - the foot is taken with the line
  process.env.MF_TIP = "off"; try { const b = run(leg); assert.ok(both(b, footEnd) > 0.8 * footEnd.count, `(off) the foot was taken (${both(b, footEnd)}/${footEnd.count})`); } finally { delete process.env.MF_TIP; }
  // he painted the leg WITH its foot: the foot the follower let go of is his again, as before
  assert.equal(atJoints(ownThing, legFoot, { thick: 5 }).tipOut, 0, "nothing was left out");
  const c = run(legFoot); assert.ok(both(c, footEnd) > 0.8 * footEnd.count, `his foot is his again (${both(c, footEnd)}/${footEnd.count})`); assert.equal(less(shin, c), 0, "and the whole shin");
});

// (Dec 9 night, his red leg at the hip: the cut was the outline's squares - steps, and a hook of red on the other leg)
test("rest: the rest of the thing's ink beside his part rides with it - only when the lines were read on the thing's own ink", () => {
  const whole = man(), r = atJoints(whole, legL(), { thick: 5, rest: true }), rs = r.part.rest; assert.ok(rs, "the part carries the rest of the thing beside it");
  assert.deepEqual([...rs.of], [r.part.w, r.part.h, r.part.count], "made for this very mask");
  const at = (x: number, y: number) => { const u = x - r.part.x0 - rs.dx, v = y - r.part.y0 - rs.dy; return u >= 0 && v >= 0 && u < rs.w && v < rs.h && rs.m[v * rs.w + u] === 1; };
  let bad = 0, n = 0; for (let v = 0; v < rs.h; v += 1) for (let u = 0; u < rs.w; u += 1) if (rs.m[v * rs.w + u]) { n += 1; const i = (r.part.y0 + rs.dy + v - whole.y0) * W + r.part.x0 + rs.dx + u - whole.x0; if (!whole.m[i] || r.part.m[i]) bad += 1; }
  assert.equal(bad, 0, "only the thing's ink that is not his"); assert.ok(n > 100);
  let top = H; for (let i = 0; i < r.part.m.length; i += 1) if (r.part.m[i]) top = Math.min(top, r.part.y0 + ((i / r.part.w) | 0));
  assert.ok(at(100, top - 3), "the body just above his part"); assert.ok(at(108, 122), "the top of the other leg"); assert.ok(!at(100, 32), "not the head, far from his part");
  assert.equal(atJoints(whole, legL(), { thick: 5 }).part.rest, undefined, "not asked for: nothing");
  process.env.MF_JOINT_CUT = "off"; try { assert.equal(atJoints(whole, legL(), { thick: 5, rest: true }).part.rest, undefined); } finally { delete process.env.MF_JOINT_CUT; }
  // (lineParts hands it on for every picture when the lines were read on the thing's own ink)
  const cutTo = (p: HalfMask): HalfMask => { const c: HalfMask = { ...whole, m: whole.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; c.count = c.m.reduce((a, v) => a + v, 0); return c; };
  const on = lineParts(new Map([[1, whole]]), new Map([[0, cutTo(legL())], [1, cutTo(legL())]]), 0, whole, 5, undefined, true), off = lineParts(new Map([[1, whole]]), new Map([[0, cutTo(legL())], [1, cutTo(legL())]]), 0, whole, 5);
  assert.ok(on.parts.get(0)!.rest && on.parts.get(1)!.rest); assert.equal(off.parts.get(1)!.rest, undefined); assert.deepEqual(on.parts.get(1)!.m, off.parts.get(1)!.m, "his part itself is the same");
});

// (Dec 9 night, his red leg, picture 177: the top of his thigh was behind the hammer's handle, so his lines were short and the cap had room -
// his foot, the ground between the feet and the OTHER SHIN, one line with no joint between, turned red)
test("WHOLE LINES: a long stretch at a line's END that runs back alongside his own line is another limb - never made his", () => {
  const cutTo = (wh: HalfMask, p: HalfMask): HalfMask => { const c: HalfMask = { ...wh, m: wh.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; c.count = c.m.reduce((a, v) => a + v, 0); return c; };
  // his leg has swung to the left; the top of his thigh is behind what passes in front (a gap in the thing's own ink, a stub left at the hip);
  // his foot runs on along the ground to the other foot, and the other shin goes back up beside his leg - one line, no joint between
  const STUB: Seg = [100, 100, 95, 109], LOW: Seg = [87, 122, 56, 172], GROUND: Seg = [56, 172, 46, 172], SHIN2: Seg = [46, 172, 63.2, 143.9], THIGH2: Seg = [100, 100, 120, 130];
  const shin2 = () => draw([[49.1, 166.9, 61.6, 146.4]]), lower = () => draw([[80.8, 132, 62.2, 162]]);
  const p1 = draw([BODY, ARM_L, ARM_R, STUB, LOW, GROUND, SHIN2, THIGH2], 5, [[100, 32, 14]]);
  const follow = cutTo(p1, draw([LOW]));   // (what the follower holds: his leg below the hidden piece)
  const run = (k: number) => lineParts(new Map([[k, p1]]), new Map([[0, cutTo(man(), legL())], [k, follow]]), 0, man(), 5).parts.get(k)!;
  const out = lineParts(new Map([[1, p1]]), new Map([[0, cutTo(man(), legL())], [1, follow]]), 0, man(), 5);
  assert.ok(out.whole !== null, "his part on his own picture is whole lines");
  assert.equal(both(out.parts.get(1)!, shin2()), 0, "the other shin is not his");
  assert.ok(less(lower(), out.parts.get(1)!) <= 3, "his leg below the hidden piece is");
  // (with no picture tidied before it within three, there is no "where it lay": a stretch that runs back is still not his)
  assert.equal(both(run(5), shin2()), 0, "no picture before it: the other shin is not his either");
  // (by where it lay alone - MF_WHOLE_BACK=off - such a picture let the other shin through)
  process.env.MF_WHOLE_BACK = "off"; try { assert.ok(both(run(5), shin2()) > 100, "MF_WHOLE_BACK=off, no picture before it: the other shin was taken"); assert.equal(both(run(1), shin2()), 0, "MF_WHOLE_BACK=off, a picture before it: refused by where it lay"); } finally { delete process.env.MF_WHOLE_BACK; }
  // (without the rule the cap alone lets it through - the test bites)
  process.env.MF_WHOLE_END = "off"; try { assert.ok(both(run(1), shin2()) > 100, "MF_WHOLE_END=off: as before, the other shin was taken"); } finally { delete process.env.MF_WHOLE_END; }
});

// (Dec 9, 02:30, his green leg, pictures 95-97: the foot stood still and the hip moved - the top of his thigh lay 23 from where it had been a
// picture before, was refused by "where it lay" alone, and the two pictures after it, read against that one, lost it too)
test("WHOLE LINES: a long stretch at a line's END that goes on from his line is his, even where it does not lie where his part lay a picture before", () => {
  const cutTo = (wh: HalfMask, p: HalfMask): HalfMask => { const c: HalfMask = { ...wh, m: wh.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; c.count = c.m.reduce((a, v) => a + v, 0); return c; };
  // the man has leaned over: his foot stands where it stood, the hip is 25 further right; the follower holds his leg from the foot up to the knee only
  const B2: Seg = [125, 50, 125, 100], L2: Seg = [125, 100, 70, 180], R2: Seg = [125, 100, 155, 180], AL2: Seg = [125, 50, 85, 80], AR2: Seg = [125, 50, 165, 80], thigh = () => draw([[118, 110, 108, 125]]);
  const p1 = draw([B2, L2, R2, AL2, AR2], 5, [[125, 32, 14]]);
  const follow = cutTo(p1, draw([[104.4, 130, 70, 180]]));
  const out = lineParts(new Map([[1, p1]]), new Map([[0, cutTo(man(), legL())], [1, follow]]), 0, man(), 5);
  assert.ok(out.whole !== null, "his part on his own picture is whole lines");
  assert.ok(less(thigh(), out.parts.get(1)!) <= 3, "the top of his thigh is his");
  assert.equal(both(out.parts.get(1)!, draw([[131, 116, 150, 166]])), 0, "the other leg is not");
  // (by where it lay alone - MF_WHOLE_BACK=off - it was left out: the flash)
  process.env.MF_WHOLE_BACK = "off"; try { const o2 = lineParts(new Map([[1, p1]]), new Map([[0, cutTo(man(), legL())], [1, follow]]), 0, man(), 5); assert.ok(both(o2.parts.get(1)!, thigh()) < 10, "MF_WHOLE_BACK=off: as before, the top of his thigh was left out"); } finally { delete process.env.MF_WHOLE_BACK; }
});

// (Dec 9 night, the real app, his all-black man with a hammer: Meta's follow of the arm he painted left the arm for the hammer's handle -
// the same ink, held in the hand - and the handle had his colour on a hundred pictures, the arm none)
test("THIN STAYS THIN: his thin line does not come back thick out of nowhere - a thick handle of the same ink is never taken for his arm", () => {
  const plus = (a: HalfMask, b: HalfMask): HalfMask => { const m = new Uint8Array(W * H); let count = 0; for (let i = 0; i < m.length; i += 1) if (a.m[i] || b.m[i]) { m[i] = 1; count += 1; } return { x0: 0, y0: 0, w: W, h: H, m, count }; };
  const cutTo = (wh: HalfMask, p: HalfMask): HalfMask => { const c: HalfMask = { ...wh, m: wh.m.map((v, i) => (v && p.m[i] ? 1 : 0)), count: 0 }; c.count = c.m.reduce((x, v) => x + v, 0); return c; };
  // the man holds a hammer in his right hand: its handle 15 thick, the same ink - one thing
  const handle = () => draw([[146, 84, 196, 110]], 15), thing = () => plus(man(), handle()), armR = () => draw([ARM_R]);
  const arm = cutTo(thing(), armR()), onHandle = cutTo(thing(), handle());
  // his picture (0): the arm. 1 and 2: the follower holds the arm. 3 - 5: it holds nothing. 6: it holds the handle.
  const wholes = new Map([1, 2, 6].map((k) => [k, thing()] as [number, HalfMask]));
  const run = () => lineParts(wholes, new Map([[0, arm], [1, arm], [2, arm], [6, onHandle]]), 0, thing(), 5).parts;
  const p = run(); assert.ok(p.has(1) && p.has(2) && both(p.get(2)!, armR()) > 0.8 * arm.count, "his arm, where the follower holds it");
  assert.ok(!p.has(6), "the handle - thick, no picture of his arm near it: left out, not sure");
  process.env.MF_THIN_STAYS = "off"; try { assert.ok(both(run().get(6)!, handle()) > 100, "MF_THIN_STAYS=off: the handle was taken, as before"); } finally { delete process.env.MF_THIN_STAYS; }
  // the slide: on the very next picture the follower holds the handle - thick, and not where his arm lay
  const slid = lineParts(new Map([[1, thing()]]), new Map([[0, arm], [1, onHandle]]), 0, thing(), 5).parts; assert.ok(!slid.has(1), "the handle right after his arm: left out");
  // thick WHERE HIS LIMB LAY a picture before (two legs side by side read as one thick band): still his
  const fat = () => plus(draw([BODY, LEG_R, ARM_L, ARM_R], 5, [[100, 32, 14]]), draw([LEG_L], 15));
  const kept = lineParts(new Map([[1, fat()]]), new Map([[0, cutTo(man(), legL())], [1, cutTo(fat(), draw([LEG_L], 15))]]), 0, man(), 5).parts;
  assert.ok(kept.has(1) && both(kept.get(1)!, legL()) > 0.8 * legL().count, "a thick band where his leg lay a picture before: his");
});
