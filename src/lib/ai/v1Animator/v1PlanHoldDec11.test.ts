import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createV1UsageMeter } from "./v1UsageMeter.ts";

// (Dec 11, Arthur's Chrome test: "149 credits left" yet a 114-credit story was refused) $0: a local test account store only.
test("(Dec 11) a free plan answer holds only its WARM cost: the one-time rulebook load never holds the user's credits", async () => {
  process.chdir(mkdtempSync(join(tmpdir(), "v1-usage-warm-hold-")));
  const { accountAiCreditGate, getCreditUseEvents } = await import("../../account/aiCredits.ts");
  const meter = createV1UsageMeter({ credits: accountAiCreditGate, recorder: () => undefined as never, withOwner: (_o, a) => a(),
    readLedger: () => ({ ledger: null, exceptWho: null }), pricingVersion: "test" });
  const free = (who: string) => { let n = 0; while (n < 400 && meter.creditsShort!(who, n + 1) === null) n++; return n; };
  // two fresh 300-credit trials (a real account exists before it plans, like dad's Nov 26 test)
  assert.equal(free("cold"), 300); assert.equal(free("warm"), 300);
  // 5 projects planned with a COLD rulebook each (real cost 5.5x the warm one) and never animated...
  for (let p = 0; p < 5; p++) meter.turnAnswered!({ ownerId: "cold", projectId: `cold-${p}`, turnId: `tc-${p}`, costUsd: 0.1, realCostUsd: 0.55, free: true });
  // ...hold exactly what 5 warm plans hold: the one-time load is ours, never held from the user's credits
  for (let p = 0; p < 5; p++) meter.turnAnswered!({ ownerId: "warm", projectId: `warm-${p}`, turnId: `tw-${p}`, costUsd: 0.1, realCostUsd: 0.1, free: true });
  assert.equal(getCreditUseEvents("cold").length, 0, "nothing charged");
  assert.equal(free("cold"), free("warm"));
  assert.ok(free("cold") < 300, "the warm planning still holds: never free planning without end");
});
