import assert from "node:assert/strict";
import { test } from "node:test";
import { createV1Animator, storyBlockNote, type Spawner, type V1LunaCall } from "./v1AnimatorCore.ts";
import { priceOf } from "./v1Price.ts";
import { v1EngineConfig } from "./v1EngineCli.ts";
import { normalizeV1LunaTurn, readEngineWords, readLunaBook } from "./v1LunaBook.ts";
import { fakeLuna, fakeSpawner, makeTestRoot, playEngineOk } from "./__fixtures__/v1TestRoot.ts";

// (Dec 11, Arthur: "I just wanted Sonnet to say, hey, we animate one part, then we animate the next" - making and editing unchanged)
// A plan of more than one part says so honestly. $0: fake engine + fixture answers only.
const ME = { ownerId: "owner-1", projectId: "project-1" };
function root() {
  const { env } = makeTestRoot();
  const config = v1EngineConfig(env)!;
  return { config, book: readLunaBook(config.lunaBook), words: readEngineWords(config.engineBook) };
}

test("(Dec 12) a story longer than one block: the plan says so honestly, Animate makes and charges ONLY block 1", async () => {
  const { config, book, words } = root();
  const raw = { intent: "create", say: "Here's your UFC story. It's about 40 seconds in all.", blocks: [{ sentence: "A stick figure trains and fights." }], colour: null, ops: null,
    kimodoSteps: [
      { text: "He hits the heavy bag again and again.", seconds: 8, travels: false, part: 1 },
      { text: "He skips rope fast.", seconds: 8, travels: false, part: 1 },
      { text: "He steps into the cage and raises his fists.", seconds: 10, travels: false, part: 2 },
      { text: "He knocks the champion down and lifts the belt.", seconds: 10, travels: false, part: 2 },
    ], askedDetails: [{ said: "ufc story", step: 1 }] };
  const luna: V1LunaCall = async () => { const turn = normalizeV1LunaTurn(raw, words, book); return turn ? { ok: true, turn } : { ok: false, failure: "bad_answer", detail: "fixture" }; };
  const { spawn, calls } = fakeSpawner((call) => playEngineOk(call.args));
  const app = createV1Animator({ config: () => config, books: () => ({ book, words }), luna, spawn: spawn as Spawner, gate: true });
  const out = await app.turn({ ...ME, animationId: null, message: "make a cool ufc story", recentConversation: [] });
  assert.ok(out.ok && !out.started && out.gate, "a plan card, nothing made");
  const say = out.ok ? out.turn.say : "";
  assert.match(say, /^Here's your UFC story\./, "his plan's own words come first");
  assert.doesNotMatch(say, /40 seconds in all/, "the AI's own length sentence is taken out: the note is the only length");
  assert.match(say, /about 36 seconds - that's too long for me to animate in one go\. I can animate one block of about 15 seconds at a time/);
  assert.match(say, /Animate makes \*\*block 1\*\* now \(16 s\): He hits the heavy bag again and again, then he skips rope fast\. The price on the card is for this block only/);
  assert.match(say, /say \*\*"next part"\*\*/);
  assert.match(say, /\*\*Block 2\*\* \(20 s\): He steps into the cage/);
  assert.doesNotMatch(say, /Part 1 of/);
  const card = out.ok && out.gate ? out.gate : null;
  assert.ok(card, "the card");
  assert.ok(!JSON.stringify(card).includes("cage"), "the card shows block 1 only, never block 2");
  assert.equal(card?.credits, priceOf({ newSeconds: 16, chat: true }).credits, "the price is block 1's only (16 s), never the whole 36 s");
  assert.equal(calls.length, 0, "nothing was made");
});

test("a one-part plan has no block note", async () => {
  const { config, book, words } = root();
  const { luna } = fakeLuna((raw) => normalizeV1LunaTurn(raw, words, book), "create_jacks_flip");
  const { spawn } = fakeSpawner((call) => playEngineOk(call.args));
  const app = createV1Animator({ config: () => config, books: () => ({ book, words }), luna: luna as V1LunaCall, spawn: spawn as Spawner, gate: true });
  const out = await app.turn({ ...ME, animationId: null, message: "jacks then a front flip", recentConversation: [] });
  assert.ok(out.ok);
  assert.doesNotMatch(out.ok ? out.turn.say : "", /one go|block 1|next part/);
});

test("storyBlockNote: 3 blocks, block 1 now, the others listed for \"next part\"", () => {
  const { book } = root();
  const step = (text: string, seconds: number) => ({ text, seconds, travels: false });
  const note = storyBlockNote([[step("He runs.", 10)], [step("He jumps!", 12)], [step("He bows", 5.4)]], book);
  assert.match(note, /about 27 seconds/);
  assert.match(note, /block 1\*\* now \(10 s\): He runs\./);
  assert.match(note, /\*\*Block 2\*\* \(12 s\): He jumps\.\n- \*\*Block 3\*\* \(5 s\): He bows\./);
  const briefed = storyBlockNote([[step("A black stick figure squats a heavy barbell three times, driving up hard.", 6), step("He punches the bag.", 4)], [step("x", 5)]], book,
    (s) => s.text.startsWith("A black") ? "Three heavy squats" : "");
  assert.match(briefed, /block 1\*\* now \(10 s\): Three heavy squats, then he punches the bag\./, "the AI's short brief, else the step's text");
});
