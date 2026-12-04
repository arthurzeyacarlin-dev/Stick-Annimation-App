import { test } from "node:test";
import assert from "node:assert/strict";
import { placeCard, ringFor } from "./place.ts";

const view = { width: 1280, height: 800 }, card = { width: 320, height: 110 };
const overlaps = (a: { left: number; top: number; width: number; height: number }, b: { left: number; top: number; width: number; height: number }) =>
  a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;

test("below a button near the top, above a button near the bottom, never over the button", () => {
  for (const rect of [{ left: 500, top: 10, width: 300, height: 36 }, { left: 40, top: 740, width: 60, height: 40 }, { left: 1200, top: 300, width: 60, height: 40 }]) {
    const at = placeCard(rect, card, view);
    assert.ok(!overlaps({ ...at, ...card }, ringFor(rect, view)), JSON.stringify(rect));
    assert.ok(at.left >= 12 && at.left + card.width <= view.width - 12 && at.top >= 12 && at.top + card.height <= view.height - 12);
  }
});
test("a target as big as the screen (the canvas): the card sits inside, on screen", () => {
  const at = placeCard({ left: 0, top: 0, width: 1280, height: 800 }, card, view);
  assert.ok(at.top + card.height <= view.height - 12 && at.top >= 12);
});
test("no target: centred near the bottom", () => {
  const at = placeCard(null, card, view);
  assert.equal(at.left, (1280 - 320) / 2);
});
