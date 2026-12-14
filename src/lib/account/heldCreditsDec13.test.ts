// Dec 13 (Arthur): a plan nobody animated holds credits for one hour at most; a plan refused for credits holds nothing; both still
// count toward the daily limit. Run: node --test src/lib/account/heldCreditsDec13.test.ts (a throwaway folder, never the real credits file)
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

test("held credits let go after one hour, at once when the plan was refused, and never lock a person out", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "held-credits-")), home = process.cwd();
  process.chdir(dir);
  try {
    const c = await import("./aiCredits.ts");
    const now = Date.now(), min = 60_000, left = c.getAccountPlanStatus("u1", now).creditsLeft;
    const can = (cost: number, at = now) => { try { c.assertAiCreditAvailable("u1", 0, cost, at); return true; } catch { return false; } };
    assert.ok(left > 60 && can(left));
    c.noteUnchargedAiCost("u1", "plan:p1:t1", left - 10, "pending_plan", now);
    assert.equal(can(15), false, "held while it is fresh");
    assert.equal(can(15, now + 59 * min), false);
    assert.equal(can(15, now + 61 * min), true, "one hour later it lets go");
    c.settlePlanning("u1", "p1", "other"); assert.equal(can(15), false, "another answer's plan is not touched");
    c.settlePlanning("u1", "p1", "t1"); assert.equal(can(15), true, "refused for credits: holds nothing");
    c.noteUnchargedAiCost("u1", "pic", left - 10, "waiting_picture", now); assert.equal(can(15), false); assert.equal(can(15, now + 61 * min), true);
    c.noteUnchargedAiCost("u1", "flood", 100_000, "free_plan", now);
    assert.throws(() => c.assertAiCreditAvailable("u1", 0, 1, now), (e: any) => e.code === "daily_limit", "free planning still meets the daily limit");
  } finally { process.chdir(home); fs.rmSync(dir, { recursive: true, force: true }); }
});
