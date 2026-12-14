# For Dad: help Arthur finish Multi-Frame (Dec 2, 2026)

**Why you are here:** Arthur needs real help finishing the Multi-Frame tracker. Claude tried many versions and did not get it to his goal. You lead the technical work; Claude does the typing, the tests and the digging in this same chat.

**The goal:** he marks a thing on one picture, and the app finds that thing on every picture where it is.
- 2D and 3D, gone and back, half covered, half of a thing, identical things
- it doesn't say "not there" when it is there
- 1 to 2 drags at most, and it remembers them
- about 5 seconds, no lag on an 8 GB Mac
- **no AI, no SAM, no machine learning** (Arthur's fixed rule)

Tracker first. Editing comes after he passes the tracker.

## What to do, in order
**First: see the problem (about 10 minutes).** Arthur shows you on the app copy, http://127.0.0.1:58696: mark an arm, the eyes, a claw. Then replay his real marks through the same code:
`cd /Users/arthurcarlin/Projects/diamond-review/backups/mf-tools && node replaymark.cjs 22` (no number = list of marks; the sheet lands in `out/`).

**Second: build one fair test.** One command, his 16 marks, installed tracker and new tracker side by side, big pictures. It does not exist yet. Every Claude plan passed on clips Claude picked and then failed with Arthur.
*Done when:* both trackers run on all 16 marks and you two have agreed, by eye, on what is right.

**Third: agree on a short plan together.** Claude's proposal:
1. Marks in or on a head use the head reader.
2. Things with their own look: find them on every picture, then pick one path through the clip.
3. A drag is a fixed fact and is saved for the thing, not only for that mark.
4. Arms and legs start from the head.
5. Identical things are followed together.

**Fourth: program it, one part at a time, in the test copy.** Arthur has to say the word "program" before Claude writes app code. After each part, run the fair test. Keep a part only if it beats the installed tracker.

**Fifth: the app copy.** Backup and undo script first, then install, then Arthur tests.

## What to know before you start
- **The app copy has the 13:23 build.** Arthur: "horrible at tracking, it does not learn". No app code was changed after it.
- **Faults in it:** about 12 trackers and a chain of recipes that overrule each other (`V1FixBar.tsx`); paint on empty paper is thrown away (`thingOf` in `jumpTrack.ts`); his shape gets squashed; a drag teaches only one mark; old trackers fill gaps in 8 to 20 s.
- **Claude's simulations (scripts in `mf-tools/pup`, pictures sampled and judged by eye):**

| Part | Result | Script |
|---|---|---|
| Heads | about 740 of 800 right, 0.3 to 3.4 s | `head.mjs` |
| Trampoline eyes | 23 of 24 | `eyes.mjs` |
| Things with their own look | basketballs and dragon head 15 of 15; box and axe mostly missed | `find2.mjs` |
| Antenna flags | 6 of 6 in their shot | `find4.mjs` |
| Foot drawn on paper | about 6 of 15 | `find5.mjs` |
| Nunchucks arms | by look almost never found; body from the head about 15 of 24 | `find4.mjs`, `body3.mjs` |
| Two men / grey backpack figure | about 20 of 24 / mostly wrong; 9 to 18 s | `body3.mjs` |
| 3 cups, installed code, exact truth | flat right, 3D spin 90 of 360 wrong | `cupsapp.ts` |
| 3D cups, drags as facts, exact truth | one cup done after 8 perfect drags, one 119 of 120, one 82 of 120 | `drags2.mjs` |

- **Don't trust that table too much.** The scripts have different settings, were never joined into one tracker and never ran in the app. The basketball setting was tuned on those same basketballs.
- **The open risk:** limbs beside or behind other things, and identical things in 3D, are unsolved. Claude has no proof that 1 to 2 drags without AI is possible there. Look at that early.

## Where things are
| What | Where |
|---|---|
| App copy (running on port 58696) | `/Users/arthurcarlin/Projects/diamond-review/hand-editor`, branch `hand-editor-nov28`, 69 uncommitted changes |
| Test copy, same `src` | `/Users/arthurcarlin/Projects/diamond-review/hand-editor-mf` |
| Tracker | `src/lib/multiFrame/`, 24 files, 6,858 lines. Start in `trackServer.ts`: `trackOn`, `trackFromBox` |
| Called from | `src/lib/ai/v1Animator/v1FixVersion.ts`, `src/components/workspace/ai/v1/V1FixBar.tsx` |
| His animations and marks (read only) | `/Users/arthurcarlin/Projects/diamond-review/ltx-effects/out/app-v1/`, list in `mf-tools/out/allmarks.json` |
| Undo of the 13:23 build | `/Users/arthurcarlin/Projects/diamond-review/backups/HAND-EDITOR-DEC2-BEFORE-JUMP/UNDO.sh` (agree with Arthur first) |

## Rules that stay
Read `ARTHUR_RULES.md`. Don't restart the app copy or edit it while Arthur tests. One heavy job at a time (8 GB Mac, about 5 GB disk free). Leave the AI animator alone. No commit, push or deploy without an OK.

Every measurement: `MULTIFRAME_PLAN_WORKING_NOTES_DEC2.md`. What failed again and again: `MULTIFRAME_REPEATED_FAILURES_DEC2.md`.
