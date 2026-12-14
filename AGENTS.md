**THE GOAL FOR VERSION 1 (Oliver, Dec 2, 2026): easy editing. Read `docs/GOAL_V1_EASY_EDITING.md` before any editing or Multi-Frame work, and test it yourself in the Chrome browser.**

## How we operate now (Oliver, Arthur's dad, Dec 2, 2026)

1. **Test it yourself in the Chrome browser, like Arthur would.** Pick something on the page, edit it, and look at the real result across the frames. Never make Arthur find the errors. Work in a duplicate of a project (Open Project, the ... menu, Duplicate, name it "CLAUDE TEST ..."), never in his own animation.
2. **Write every error down with its root cause, then fix ONE item at a time.** Test the same thing again in Chrome after each fix. No second tracker or rewrite while the first fault is still open.
3. **A simulation or an offline replay is not proof.** Say "simulation" when it is one. Keep a fixed set of Arthur's real marks and judge old and new on the same set.
4. **AI in editing is allowed when it is cheap:** less than 1 cent per edit, and it clearly helps. (Oliver: the old "no AI in Multi-Frame" rule was about cost.) Never an edit that costs like remaking the clip. Measure the cost before building on it. A paid test call still needs an OK for that call.
5. **Be the project manager.** Decide, explain in a few plain words, keep the turns short. Don't hand Arthur choices that are yours to make. If a goal can't be met, say so early, with the numbers.
6. **Watch the disk.** This Mac is nearly full, and each saved clip version takes 70 to 150 MB. Check `df -h /System/Volumes/Data` before big jobs, and delete nothing without an OK (say what and how big first).
7. **Three times the same failure = Fable (Oliver, Dec 3).** Keep a count of failures that come back. At 3 or more, stop patching: one Fable does a design review first, and Oliver is told which item went there.
8. **Arthur only tests what the PM has already tested in Chrome with the same installed code** (Oliver, Dec 3). Speed matters, but quality is never traded for it.
9. **Keep `docs/V1_EDITING_LIST.md` up to date (Oliver, Dec 3).** It lists every kind of edit: works, partly, no or not tested, the workaround, the plan and the hours. Say limits early. Version 1 goes live by the end of December, so each limit gets fixed or gets a tested workaround.
10. **Tests for Arthur are written as simple numbered steps:** what to click, what to look for, what to tell us.

## How We Work (simple workflow — Arthur, 2026-10-03)

Arthur replaced the old multi-role workflow (Spec Executor → Control Plane Architect → separate publication task, proof-manifest hash seals, ten-part packets) with a short loop:

1. **Short plan.** Before any non-trivial change, write a short plan (about one page): goal, what will change, what will not change, how it will be tested. Arthur says OK before building.
2. **Build.** Make the narrowest change that achieves the goal.
3. **Test.** Run the automated checks and try the real flow in the real app.
4. **Arthur reviews.** Arthur tries the result. If he rejects it, fix it and repeat.
5. **Save.** After Arthur approves, commit and push to GitHub only when Arthur says to.

One person (Claude) owns a task from plan to finish. No separate executor/architect hand-offs, hash-sealed proof manifests, or byte-identity proof scripts are required. Small obvious fixes (typos, one-line bugs) don't need a written plan; just say what changed.

Arthur's latest instruction always wins, including where a task is done (main checkout or a separate worktree).

## Required Working Method

On every implementation task:

1. Understand the exact goal.
2. Read the live code before changing anything, and trace the real execution path.
3. Patch narrowly.
4. Re-read the touched code after patching.
5. Verify in the real app (browser) when the change is visible.
6. Check for regressions in nearby flows.
7. Keep looping (analyze → patch → verify) until the goal is actually achieved — not just "it compiles" or "one check passed".

## Safety Rules (keep these)

- **Protected systems:** don't change login/logout, account ownership, saving/recovery, user projects/data, AI replies/search/dictation, notifications, usage recording, the drawing engine or the export engine unless the current plan says so.
- **Money:** no paid AI/provider calls, purchases, or new paid services without Arthur's OK for that specific thing. Real keys and payment accounts are set up by Arthur's dad, not by Claude.
- **Publishing:** no commit, push, deploy, or public launch unless Arthur says to.
- **Data:** never delete or move user work or accounts without a verified backup and Arthur's OK. Never commit secrets, `.env*` files, account databases, or `.local/` recovery data.
- **Honesty:** say exactly what was tested and what wasn't. Don't call something done or working without trying it.

## Done Report (short)

When a task is finished, give Arthur a short, plain-language report:

1. What changed (and the files touched)
2. What did NOT change
3. How it was tested, and what passed
4. Anything not tested or still risky

Keep it easy to understand. Technical detail can go below the short version.

## Project Memory

`docs/` is the project's memory. Read these at the start of a task: `docs/README.md`, `docs/CURRENT_STATE.md`, `docs/TODO.md`, `docs/SESSION_HANDOFF.md`, and the spec for the current work in `docs/specs/`. Treat docs as context; the live code and real app are the truth.

After a meaningful change, update only what actually changed: the spec's status, `CURRENT_STATE.md`, `TODO.md`, `SESSION_HANDOFF.md` (next starting point), and `DECISIONS.md` for real decisions. Keep entries short. Don't create competing notes files elsewhere.

## Source of Truth

- **What we should build:** Arthur's latest instruction → this file → the approved spec and decisions.
- **What the app actually does:** the live code and real-app behavior → `docs/CURRENT_STATE.md` / `SESSION_HANDOFF.md` (dated snapshots) → older docs and `diamond-animator-docs/` (history/reference only).

If docs and code disagree, say so and check the real app rather than silently picking one.

## Handoff at 60% chat memory (dad, 2026-10-16)

When a project manager chat reaches 60% context (check with get_usage), write everything into the docs/board/memory, refresh the handoff message and the board's green Handoff button (see docs/SESSION_HANDOFF.md top section), and hand off. Monitor Mac CPU as well as RAM.

