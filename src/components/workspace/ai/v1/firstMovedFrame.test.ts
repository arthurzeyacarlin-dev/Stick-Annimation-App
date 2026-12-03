import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

// (V1FixBar.tsx is a page part and can't be loaded here: the rule itself is taken out of it and run)
const code = readFileSync(new URL("./V1FixBar.tsx", import.meta.url), "utf8"), from = code.indexOf("export function firstMovedFrame"), body = code.slice(from, code.indexOf("\n}\n", from) + 2).replace("export function firstMovedFrame(states: readonly number[] | undefined, count: number, same: (frame: number) => boolean): { frame: number; place: number } | null", "return function (states, count, same)");
const moved = new Function(body)() as (s: number[], n: number, same: (f: number) => boolean) => { frame: number; place: number } | null;
const never = () => false;
test("the timing as it was made is left alone", () => { assert.equal(moved([50, 51, 52, 53], 4, never), null); assert.equal(moved([50, 51, 52, 53, 900], 4, never), null); assert.equal(moved([50, 50, 52, 52], 4, (f) => f % 2 === 1), null); });
test("a held, an added and a removed frame are noticed", () => { assert.deepEqual(moved([50, 51, 51, 52, 53], 4, never), { frame: 2, place: 1 }); assert.deepEqual(moved([50, 51, 900, 52, 53], 4, never), { frame: 2, place: 850 }); assert.deepEqual(moved([50, 52, 53], 4, never), { frame: 1, place: 2 }); assert.deepEqual(moved([50, 51, 52], 4, never), { frame: 2, place: 3 }); });
