// (Dec 5, Arthur: "a hat on a spinning figure turns with it") measured on his own spin clip + clips that must never change
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { acrossOf, bandsOf, SPIN_WORDS, spinPictures } from "./spinAcross.ts";

const rows = (f: string) => JSON.parse(readFileSync(new URL("./testdata/" + f, import.meta.url), "utf8")) as { arm?: number; ink?: number }[];
const run = (f: string, keep: number[] = []) => { const r = rows(f); return acrossOf(r.map((q) => q.arm ?? null), r.map((q) => q.ink ?? null), keep); };

test("Arthur's spinning figure: the hat turns with the spin (pictures 8-57), as drawn before and after", () => {
  const a = run("spin-arthur.json");
  assert.ok(a.filter((v) => v <= 0.5).length >= 15);
  for (let i = 0; i <= 7; i += 1) assert.equal(a[i], 1);
  for (let i = 58; i < a.length; i += 1) assert.equal(a[i], 1);
  assert.ok(Math.min(...a) >= 0.4);
});
test("never worse: arms going down, running, jogging - the drawing is exactly as today", () => {
  for (const f of ["nospin-28ce.json", "nospin-7c78.json", "nospin-jog.json"]) assert.ok(run(f).every((v) => v === 1), f);
});
test("his own picture and pictures he dragged stay exactly as he drew them", () => {
  const a = run("spin-arthur.json", [12, 30]);
  assert.equal(a[12], 1); assert.equal(a[30], 1); assert.ok(a.every((v) => v <= 1));
});
test("bandsOf: a figure with arms out is wide, arms in is narrow", () => {
  const W = 200, H = 160, pic = (arm: number) => { const m = new Uint8Array(W * H); const on = (x: number, y: number) => { m[y * W + x] = 1; };
    for (let y = 30; y < 50; y += 1) for (let x = 90; x < 110; x += 1) if (Math.hypot(x - 100, y - 40) <= 10) on(x, y);
    for (let y = 50; y < 130; y += 1) on(100, y); for (let x = 100 - arm; x <= 100 + arm; x += 1) on(x, 60);
    return { w: W, h: H, ink: (q: number) => m[q] === 1 }; };
  const wide = bandsOf(pic(60), { x: 100, y: 40, r: 10 })!, narrow = bandsOf(pic(10), { x: 100, y: 40, r: 10 })!;
  assert.ok(wide.span > 10 && narrow.span < 3 && wide.ink > narrow.ink);
});
test("a jump with both arms UP (basketball clip, 112-148) is no spin: the hat stays as drawn", () => {
  const r = rows("spin-arthur.json"), a = acrossOf(r.map((q) => q.arm ?? null), r.map((q) => q.ink ?? null), [], r.map(() => 20));
  assert.ok(a.every((v) => v === 1));
  const b = acrossOf(r.map((q) => q.arm ?? null), r.map((q) => q.ink ?? null), [], r.map(() => 0));
  assert.ok(b.filter((v) => v <= 0.5).length >= 15, "arms at shoulder height: still a spin");
});
test("the animation's own words: only where the FIGURE spins", () => {
  const yes = ["A black stick figure spins really fast on the spot, turning around and around on his feet", "He goes wild: he spins his whole body around once on the spot", "He spins around once on the spot, turning his whole body all the way round", "The green stick figure spins once all the way around on his feet"];
  const no = ["the two sticks spinning end over end as they rise", "spins them around his body like Bruce Lee", "rolls to the right across the flat concrete floor with his arms out for balance", "he leans forward, pumps his arms and drives his legs in long running strides"];
  for (const s of yes) assert.ok(SPIN_WORDS.test(s), s); for (const s of no) assert.ok(!SPIN_WORDS.test(s), s);
  assert.deepEqual([...spinPictures([{ firstFrame: 0, frames: 3, sentence: "He walks in." }, { firstFrame: 3, frames: 2, sentence: "He spins around once on the spot." }])], [3, 4]);
});
test("ONE turn counts only where the animation's words say he spins (the green fighter's spin kick)", () => {
  // face (wide) - side (narrow, shorter arms) - face (wide), arms at shoulder height
  const span = [8, 8, 8, 6, 3, 2.5, 3, 6, 8, 8, 8], ink = span.map((v) => (v < 4 ? 70 : 100)), up = span.map(() => 0);
  assert.ok(acrossOf(span, ink, [], up).every((v) => v === 1), "no words: one turn is not enough");
  const said = new Set(span.map((_, i) => i)), a = acrossOf(span, ink, [], up, said);
  assert.ok(a[5] <= 0.5 && a[0] === 1, JSON.stringify(a));
});
