import assert from "node:assert/strict";
import { test } from "node:test";
import { titleOnFrames, titleRun } from "./wordsOnFrames.ts";
import type { DrawingTextObject } from "./drawingText.ts";

const T = (id: string, text: string, x = 10): DrawingTextObject => ({ id, text, x, y: 20, width: 100, flipX: false, flipY: false, rotation: 0, fontFamily: "Verdana", fontSize: 30, color: "#000000", bold: false, italic: false });
const empty = (n: number): DrawingTextObject[][] => Array.from({ length: n }, () => []);
const on = (w: DrawingTextObject[][], text: string) => w.flatMap((l, f) => (l.some((t) => t.text === text) ? [f] : []));

test("typed on one frame, shown on 5 to 9", () => { const w = empty(20); w[6] = [T("a", "THE END")]; assert.deepEqual(on(titleOnFrames(w, 6, w[6][0], 5, 9), "THE END"), [5, 6, 7, 8, 9]); });
test("changed on one frame, put on all of them again", () => { let w = empty(20); w[6] = [T("a", "THE END")]; w = titleOnFrames(w, 6, w[6][0], 5, 9); const n = { ...w[7][0], text: "THE START", color: "#ff0000" }; w[7] = [n]; assert.deepEqual(titleRun(w, 7, n), [5, 9]); const o = titleOnFrames(w, 7, n, 5, 9); assert.deepEqual(on(o, "THE START"), [5, 6, 7, 8, 9]); assert.deepEqual(on(o, "THE END"), []); });
test("a shorter time: gone from the other frames", () => { let w = empty(20); w[6] = [T("a", "Hi")]; w = titleOnFrames(w, 6, w[6][0], 2, 15); assert.deepEqual(on(titleOnFrames(w, 6, w[6][0], 4, 8), "Hi"), [4, 5, 6, 7, 8]); });
test("another title on the same frames, and the same words much later, stay", () => { const w = empty(20); w[6] = [T("a", "Hi"), T("b", "Name", 300)]; w[15] = [T("c", "Hi", 10)]; const o = titleOnFrames(w, 6, w[6][0], 5, 7); assert.equal(o[6].length, 2); assert.deepEqual(on(o, "Name"), [6]); assert.deepEqual(on(o, "Hi"), [5, 6, 7, 15]); assert.equal(o[10], w[10]); });
