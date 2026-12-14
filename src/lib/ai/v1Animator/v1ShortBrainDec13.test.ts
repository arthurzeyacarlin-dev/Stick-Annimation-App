import test from "node:test";
import assert from "node:assert/strict";
import { SHORT_PAGE, SHORT_TOOLS, shortTurn } from "./v1ShortBrain.ts";
import { readEngineWords, readLunaBook, readSonnetChatBrain, readSonnetEffort } from "./v1LunaBook.ts";
import { createV1SonnetTurnGenerator, isRulebookUse } from "../../anthropic/generateV1SonnetTurn.ts";
import { createV1UsageMeter } from "./v1UsageMeter.ts";

const step = { text: "He throws a punch.", brief: "Punch", seconds: 1 };
test("the page is short: about 2,000 tokens, never a bible again", () => assert.ok(SHORT_PAGE.length < 10_500, String(SHORT_PAGE.length)));
test("talking is plain text, no form", () => assert.deepEqual(shortTurn([{ type: "text", text: "Hey! What should happen?" }], "hello"), { intent: "conversation", say: "Hey! What should happen?" }));
test("a whole story and its first part come in one answer", () => {
  const t = shortTurn([{ type: "text", text: "The Last Cookie" }, { type: "tool_use", name: "animate", input: { story: "Two figures fight over a cookie.", scene: "Two stick figures and a cookie.", steps: [step], cameraMoves: true } }], "cool story");
  assert.ok(t && t !== "edit"); assert.equal(t.intent, "create"); assert.equal(t.kimodoSteps?.[0].text, step.text); assert.equal(t.cameraMoves, true); assert.equal(t.askedDetails?.[0].said, "cool story");
});
test("a change goes to the editing rulebook; that door is only there when there is an animation", () => {
  assert.equal(shortTurn([{ type: "tool_use", name: "change_animation", input: {} }], "make him red"), "edit");
  assert.equal(SHORT_TOOLS(false).length, 2); assert.equal(SHORT_TOOLS(true).length, 3);   // animate + remember (+ change)
});
test("an empty or broken answer is not used", () => { assert.equal(shortTurn([], "x"), null); assert.equal(shortTurn([{ type: "tool_use", name: "animate", input: { story: "a", steps: [] } }], "x"), null); });

const books = () => { const b = "book/luna-book.json", root = ".."; return { book: readLunaBook(b), words: readEngineWords("../ltx-effects/v1k/passed_engine_book.json"), brain: { ...readSonnetChatBrain(b, root), short: true }, effort: readSonnetEffort(b) }; };
const request = (current: unknown) => ({ jobId: "j", turnId: "t", projectId: "p", message: "hello", recentConversation: [], current, checkerSaid: null, playback: null }) as never;
const run = async (answers: unknown[], current: unknown = null) => {
  const sent: Record<string, never>[] = []; let i = 0, booked = 0;
  const gen = createV1SonnetTurnGenerator({ env: { ANTHROPIC_API_KEY: "test", CLAUDE_TEST_BUDGET_USD: "1000" }, ledger: { read: () => ({ total: 0, calls: [] }), write: () => { booked += 1; } },
    fetch: (async (_u: string, init: { body: string }) => { sent.push(JSON.parse(init.body)); return { ok: true, status: 200, headers: { get: () => "application/json" }, json: async () => ({ id: "m", model: "x", usage: { input_tokens: 500, cache_read_input_tokens: 3000, output_tokens: 40 }, content: answers[i++] }) }; }) as never });
  return { out: await gen(request(current), books()), sent, booked };
};
test("hello: one small request without the rulebook, under 2 cents", async () => {
  const { out, sent } = await run([[{ type: "text", text: "Hey!" }]]);
  assert.ok(out.ok); assert.equal(out.turn.say, "Hey!"); assert.equal(sent.length, 1); assert.ok(JSON.stringify(sent[0]).length < 20_000, String(JSON.stringify(sent[0]).length)); assert.ok(out.usage.estimatedCostUsd! < 0.02);
});
test("a change: the editing rulebook answers, and both answers are counted", async () => {
  const current = { blocks: [{ id: "b1", sentence: "A stick figure waves.", seed_bump: 0, steps: [{ text: "He waves.", seconds: 2 }] }], colour: "#111111", look: "plain", mirror: false };
  const { out, sent, booked } = await run([[{ type: "tool_use", name: "change_animation", input: {} }], [{ type: "tool_use", name: "diamond_v1_turn", input: { intent: "edit", say: "Red now.", ops: [{ op: "colour", colour: "#dc2626" }] } }]], current);
  assert.ok(out.ok, JSON.stringify(out)); assert.equal(out.turn.intent, "edit"); assert.equal(sent.length, 2); assert.equal(booked, 2); assert.ok(JSON.stringify(sent[1]).length > 100_000);
});
test("small talk takes no credits and holds none", () => {
  const took: string[] = [], noted: string[] = [];
  const meter = createV1UsageMeter({ credits: { spend: () => { took.push("x"); }, noteCost: (_o: string, _j: string, _c: number, why: string) => { noted.push(why); } } as never, recorder: (() => {}) as never, withOwner: (_o, a) => a(), readLedger: () => ({ ledger: null, exceptWho: null }), pricingVersion: "t" });
  for (const free of [true, false]) meter.turnAnswered!({ ownerId: "o", projectId: "p", turnId: "t", costUsd: 0.006, realCostUsd: 0.03, free });
  assert.deepEqual(took, []); assert.deepEqual(noted, ["free_plan", "free_plan"]);
});
test("a chat on the short page never counts as 'the rulebook is loaded'", () => {
  assert.equal(isRulebookUse({ cache_read_input_tokens: 8_634 } as never), false);
  assert.equal(isRulebookUse({ cache_creation_input_tokens: 61_172 } as never), true);
});

test("he asks it to remember something: the whole new list is saved, and a remember-only answer still says something", async () => {
  const { rememberedNotes, notesBlock } = await import("./v1ShortBrain.ts");
  const content = [{ type: "tool_use", name: "remember", input: { notes: "Role: YouTube Shorts PM for a ninja channel." } }];
  assert.equal(rememberedNotes(content), "Role: YouTube Shorts PM for a ninja channel.");
  assert.equal(rememberedNotes([{ type: "text", text: "hi" }]), null);
  const t = shortTurn(content, "remember this"); assert.ok(t && t !== "edit"); assert.equal(t.intent, "conversation"); assert.ok(t.say.length > 0);
  assert.match(notesBlock("Role: PM"), /Role: PM/); assert.ok(notesBlock(null).length > 0, "never an empty block");
});
