import assert from "node:assert/strict";
import test from "node:test";
import { AI_ROLES_MAX, cleanAiNotes, notesForAi, rememberInto, ROLES_FULL } from "./aiRoles.ts";

// (Dec 13, Arthur: "what if I made 1 trillion roles? I might want to delete some" + "what if the roles are just gibberish")
const full = () => cleanAiNotes({ text: "", roles: Array.from({ length: AI_ROLES_MAX }, (_, i) => ({ id: `r${i}`, name: `Role ${i}`, text: "x" })), use: {} });

test("a full role list never silently throws his oldest role away", () => {
  assert.throws(() => rememberInto(full(), "p-new", "You're my Facebook AI animator PM"), (e: Error) => e.message === ROLES_FULL);
  const n = full();
  assert.equal(n.roles!.length, AI_ROLES_MAX);
  assert.equal(n.roles![0].id, "r0");
});

test("a project that already has a role still changes it when the list is full", () => {
  const n = { ...full(), use: { p1: "r3" } };
  const after = rememberInto(n, "p1", "Story creator");
  assert.equal(after.roles!.length, AI_ROLES_MAX);
  assert.equal(after.roles!.find((r) => r.id === "r3")!.text, "Story creator");
});

test("there is room = a new role is made and picked, nothing dropped", () => {
  const after = rememberInto(cleanAiNotes(null), "p1", "You're my Facebook AI animator PM");
  assert.equal(after.roles!.length, 1);
  assert.equal(after.use!.p1, after.roles![0].id);
});

test("the AI is told to ask only about roles that truly make no sense, never to refuse real ones", () => {
  const n = cleanAiNotes({ text: "", roles: [{ id: "a", name: "asdkjh qwe", text: "" }], use: { p: "a" } });
  const said = notesForAi(n, "p")!;
  assert.match(said, /truly make no sense/);
  assert.match(said, /never refuse it/);
  assert.match(said, /Facebook AI animator PM/);
});
