import assert from "node:assert/strict";
import { test } from "node:test";
import { v1ChatMemory, V1_EARLIER_HEAD, type V1MemoryLine } from "./v1AnimatorController.ts";
import { normalizeV1Conversation } from "../../../../lib/ai/v1Animator/v1AnimatorCore.ts";

// (Dec 11, Arthur: "I set a role to him ... he has no clue") a role he gave long ago is still sent with every turn
const chat = (n: number, long = 40): V1MemoryLine[] => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `${i % 2 ? "reply" : "ask"} ${i} ${"x".repeat(long)}` }));

test("a short chat is sent whole, unchanged", () => {
  const all = chat(6);
  assert.deepEqual(v1ChatMemory(all), all);
});

test("a long chat: the last 30 lines in full, and his earlier words (the role) in one first item", () => {
  const all: V1MemoryLine[] = [{ role: "user", content: "Your role is a YouTube expert for my funny stick figure channel." }, { role: "assistant", content: "Got it." }, ...chat(60)];
  const mem = v1ChatMemory(all);
  assert.equal(mem.length, 31);
  assert.equal(mem[0].role, "user");
  assert.ok(mem[0].content.startsWith(V1_EARLIER_HEAD));
  assert.match(mem[0].content, /Your role is a YouTube expert/);
  assert.doesNotMatch(mem[0].content, /reply/, "only HIS earlier words, not the AI's");
  assert.deepEqual(mem.slice(1), all.slice(-30));
  assert.ok(normalizeV1Conversation(mem), "the server accepts it");
});

test("very long lines never pass the server's limits", () => {
  const all = chat(80, 9000);
  const mem = v1ChatMemory(all);
  assert.ok(mem.length <= 40);
  assert.ok(mem.reduce((n, l) => n + l.content.length, 0) <= 72_000);
  assert.ok(normalizeV1Conversation(mem), "the server accepts it");
});
