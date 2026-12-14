import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { AssistantError, CATALOG_VERSION, type AssistantRequest } from "@/src/lib/assistant/assistantContracts";
import { generateClaudeAssistantReply as generateAssistantReply } from "@/src/lib/assistant/assistantClaude";   // (Dec 13, Arthur: "all the AIs are the same. Raw Claude.")
import { requireAccountRequest, isTrustedAccountRequest } from "@/src/lib/account/access";
import { withAccountUsageOwner } from "@/src/lib/account-usage/accountUsageStore";
import { DailyCount, HELP_ASK, helpMessage } from "@/src/lib/learn/helpAsk";

// (Dec 4, Arthur: help on demand "almost like an AI"; PM decision 4) HELP ME'S QUESTION BOX. One question, one short answer from the
// app's existing Help assistant (gpt-5.6-luna, low reasoning, NO web search), with a short note of what is on his screen
// (brain.stateNote: no personal data). Free: 20 a day per account, never credits. Each answer is recorded in the usage journal
// like every Help assistant answer (the provider does that). A failed answer is given back to the day's count.
export const runtime = "nodejs";
const kept = globalThis as typeof globalThis & { diamondHelpMeCount?: DailyCount };
const count = kept.diamondHelpMeCount ??= new DailyCount(HELP_ASK.perDay);
const respond = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } });
const newId = () => randomUUID().replace(/-/g, "").slice(0, 24);

export async function POST(request: Request) {
  const access = await requireAccountRequest(request);
  if ("response" in access) return access.response;
  if (!isTrustedAccountRequest(request)) return respond({ error: "Help is limited to this app." }, 403);
  let body: { question?: unknown; screen?: unknown };
  try {
    const text = await request.text();
    if (text.length > 4_000) throw new Error("too big");
    body = JSON.parse(text) as typeof body;
  } catch { return respond({ error: "The question could not be read." }, 400); }
  const question = typeof body.question === "string" ? body.question.trim() : "";
  const screen = typeof body.screen === "string" ? body.screen : "";
  if (!question) return respond({ error: "Type a question first." }, 400);
  const owner = access.session.user.id;
  if (!count.take(owner)) return respond({ error: `That's all ${HELP_ASK.perDay} free questions for today. Talk to a person (free), or use the full Help chat.`, left: 0 }, 429);
  const ask: AssistantRequest = { schema: "diamond-assistant-request/v1", jobId: newId(), sessionId: newId(), turnId: newId(), message: helpMessage(question, screen),
    reasoningLevel: "low", recentConversation: [], catalogVersion: CATALOG_VERSION, clientSessionRevision: 1 };
  try {
    const result = await withAccountUsageOwner(owner, () => generateAssistantReply(ask, Object.assign({ signal: AbortSignal.timeout(40_000) }, { localOnly: true })));
    const out = { answer: result.reply.answer, left: count.left(owner) };
    // (development only: what it really cost, to check it stays under 1 cent)
    return respond(process.env.NODE_ENV === "production" ? out : { ...out, cost: { usd: result.usage.estimatedCostUsd, inputTokens: result.usage.inputTokens, outputTokens: result.usage.outputTokens } });
  } catch (error) {
    count.giveBack(owner);
    if (process.env.NODE_ENV !== "production") console.warn("[help-me]", error instanceof Error ? `${error.name}: ${error.message}` : error);
    const said = error instanceof AssistantError && ["configuration", "input", "privacy", "network"].includes(error.code) ? error.message : "No answer came back. Try again, or talk to a person.";
    return respond({ error: said, left: count.left(owner) }, 502);
  }
}
