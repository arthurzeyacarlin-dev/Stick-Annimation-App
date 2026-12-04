import { test } from "node:test";
import assert from "node:assert/strict";
import { enoughFound } from "./trackServer.ts";

const range = (a: number, b: number) => new Map(Array.from({ length: b - a + 1 }, (_, k) => [a + k, 1]));
test("(Dec 4, his apple tree) found on one whole shot round his picture (94 of 266) is used - no slow second follower", () => {
  assert.equal(enoughFound(range(172, 265), 266, 184), true);
});
test("(Dec 4) found on half the clip is used, as before", () => { assert.equal(enoughFound(range(0, 140), 266, 10), true); });
test("(Dec 4) not found on his own picture, or only a few scattered pictures: not used", () => {
  assert.equal(enoughFound(range(172, 265), 266, 100), false);
  assert.equal(enoughFound(new Map([[184, 1], [185, 1], [190, 1], [200, 1]]), 266, 184), false);
});
