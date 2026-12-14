// (Dec 8, Arthur: "There are 0 damn blue boxes ... Only pixel outlines ... I never want to see a box in a million years.")
// Fails the moment a box, a box handle, a box tag or a "box" sentence comes back into Multi-Frame.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (p: string) => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8");
const bar = read("src/components/workspace/ai/v1/V1FixBar.tsx");
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[\s;,)\]}])\/\/[^\n]*/g, "$1");
const said = (src: string) => [...code(src).matchAll(/"([^"\\]|\\.)*"|`([^`\\]|\\.)*`|>[^<>{}]+</g)].map((m) => m[0]).filter((t) => !t.includes("/lib/") && !t.startsWith('"@'));

test("no box handles, tags or turn/size squares in Multi-Frame", () => {
  for (const c of ["fxb-h", "fxb-turn", "fxb-size", "fxb-tag", "fxb-grip", "data-teach"]) assert.ok(!new RegExp(`["\\s.]${c}["\\s{,]`).test(bar), `${c} is back`);
});
test("the Multi-Frame spot draws no border, fill or shadow", () => {
  const css = bar.match(/\.fxb-spot \{[^}]*\}/)?.[0] ?? ""; assert.match(css, /border: none/); assert.match(css, /background: none/); assert.match(css, /box-shadow: none/);
  assert.ok(!/\.fxb-spot[^{]*\{[^}]*border: 1/.test(bar), "a border on .fxb-spot");
});
test("nothing he reads in Multi-Frame says box", () => {
  const bad = said(bar).filter((t) => /\bblue box\b|\bthe box\b|\byour box\b|\bDrag the box\b/i.test(t));
  assert.deepEqual(bad, []);
  for (const p of ["src/lib/learn/tutorial.ts", "src/lib/learn/brain.ts"]) assert.deepEqual(said(read(p)).filter((t) => /blue box/i.test(t)), [], p);
  assert.ok(!/Multi-Frame panel shows a blue box/.test(read("src/lib/assistant/assistantKnowledge.ts")));
});
test("(Dec 8, found in Chrome) no React hook after the bar's early return (the editor crashed: 'Rendered more hooks')", () => {
  const i = bar.indexOf('if (typeof document === "undefined" || !showing) return null;'); assert.ok(i > 0);
  assert.deepEqual(code(bar.slice(i)).match(/\buse(Ref|State|Effect|LayoutEffect|Callback|Memo)\(/g) ?? [], []);
});
