import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readSonnetBrain, readSonnetChatBrain } from "./v1LunaBook.ts";
import { REAL_LUNA_BOOK } from "./__fixtures__/v1TestRoot.ts";

// (Dec 11, Arthur's split test) the chat / planning brain has its own model and price; the director (the animation maker) keeps its own
const bookWith = (chat: unknown) => {
  const b = JSON.parse(readFileSync(REAL_LUNA_BOOK, "utf8"));
  if (chat === undefined) delete b.brains.sonnet.chat; else b.brains.sonnet.chat = chat;
  const p = join(mkdtempSync(join(tmpdir(), "chat-brain-")), "luna-book.json");
  writeFileSync(p, JSON.stringify(b));
  return p;
};

test("no chat key: the chat brain is brains.sonnet itself", () => {
  const p = bookWith(undefined);
  assert.deepEqual(readSonnetChatBrain(p, "/root", {}), readSonnetBrain(p, "/root", {}));
});

test("a chat key: only the chat's model and price change; the director's model stays", () => {
  const p = bookWith({ model: "claude-opus-5-5", price_usd_per_million: { in: 4, out: 20 } });
  const director = readSonnetBrain(p, "/root", {}), chat = readSonnetChatBrain(p, "/root", {});
  assert.equal(director.model, "claude-sonnet-5-5");
  assert.equal(chat.model, "claude-opus-5-5");
  assert.equal(chat.priceIn, 4); assert.equal(chat.priceOut, 20);
  assert.equal(chat.ledger, director.ledger); assert.equal(chat.ledgerWho, director.ledgerWho);
});

test("a broken chat key is a loud error, never a guessed price", () => {
  assert.throws(() => readSonnetChatBrain(bookWith({ model: "claude-opus-5-5" }), "/root", {}));
});
