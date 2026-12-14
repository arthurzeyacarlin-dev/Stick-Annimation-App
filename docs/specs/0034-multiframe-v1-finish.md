# SPEC-0034 — Multi-Frame: finish it for version 1

Status: Draft, waiting for Arthur's yes or no
Owner: Arthur
Implementer: Fable (one owner from start to end, rule 2d), up to 2 helpers
Created: 2026-11-30
Last updated: 2026-11-30
Decision links: docs/MULTIFRAME_FABLE_AUDIT_NOV30.md (the audit this plan is built on)
TODO IDs: none
Baseline: app copy `diamond-review/hand-editor` as of Nov 30 17:41 (uncommitted; backup `backups/HAND-EDITOR-NOV30-1741-RECOLOUR-ANY-BG`)
Last verified: unverified. Nothing in this spec is built yet.

## 0. ONE SCREEN FOR ARTHUR

**What we build.** Multi-Frame gets one new way of thinking, used for everything:
1. What you paint or rub is the thing. Exactly your pixels. No more guessing from colour patches.
2. A part (a tail, a hand, a foot) is remembered as "this far along the body from its tip". On every frame it is found again from the body's shape on that frame. It is not copied from the frame before.
3. The app decides over the whole animation at once: here, not here, or not sure. Not sure is shown grey and that frame is not touched.
4. When you drag the box, it is saved as two facts: "the thing is HERE on this frame" and "that other thing is NOT it". Both hold for the whole stretch, even after a restart.
5. The box you see, the preview, and the change itself all read one saved answer. They can never disagree again.

**Why this fixes the 4-day problems.** Every failure came from four roots: it did not know what a thing is, it copied its own last guess, a drag taught it nothing, and nobody checked whether it was right. Points 1 to 5 answer those roots. Step 1 of the build is a test with known right answers, so "right" is measured before you see anything.

**What you will see.** Blue box on the thing. Grey box with "not sure, left alone" where it cannot know. One drag fixes a whole stretch. "Put it on frames" finishes fast because the work is already done.

**What it will not do.** It will not be right on every frame of every animation with zero drags. No pixel-math tool can. It will be right on most frames, grey instead of wrong, and one drag fixes a stretch for good.

**How long, honestly.** Not a few hours. The full plan is about 17 hours of work. With 3 lanes side by side that is about 9 to 11 hours on the clock, if both gates pass. It fits before go-live, with little room to spare.
In the first 4 hours you get the truth test, today's code scored on it, and a yes or no on the new idea on 5 of your clips, by eye. If that is a no, the fallback is decided now (section 10, "Plan B") and takes about 6 hours.

**Your decision.** Yes to the full plan, or yes only to the first 4 hours (the test and the go/no-go), or no.

## 1. Exact Goal

Arthur's goal, in his words: change ONE frame by hand, and Multi-Frame knows pixel by pixel which thing he means, finds it on every other frame, makes the same change from that frame's own pixels, learns from 1 or 2 box drags and never repeats a mistake, box in 5 seconds, any animation, free, no AI.

The honest reachable version for V1: **right on most frames, grey instead of wrong, one drag fixes a stretch for good.**

### V1 WILL
- Take his stroke as the thing on his frame, exactly.
- Follow whole things that stand out (today's brain, kept).
- Follow parts that stick out of a body, in any colour, also the same colour as the body: tail, arm, leg, hand, foot, head, horn, wing, a held thing. Stick figures and drawn creatures.
- Say "not sure" and leave the frame byte-for-byte unchanged, shown grey.
- Save a drag as "here" plus "not that" for the whole stretch, kept after a restart.
- Change exactly the pixels the blue box and preview showed.
- Do recolour, remove, see-through and bigger on whatever it followed.
- Be undoable as one step (unchanged from today).

### V1 WILL NOT
- Guess what a quick scribble means. A stroke means what it covers. A small dab means the whole flat piece under it.
- Change a part while it is hidden behind something of its own colour. Those frames are grey.
- Follow a spot in the middle of a flat area that has no line and no tip (a patch on a belly). It is done on his frame only, and the panel says so.
- Promise that two identical things that cross (two black hands) are never swapped. It checks the whole clip, and a drag fixes it.
- Understand H3 morphs (a thing melting into another). Those frames are grey.
- Reach "any animation, never wrong, zero drags".
- Promise the speed numbers before they are measured. The targets are in section 11.

## 2. Current Behavior and Evidence

See the audit, section 3. In short, all measured on the dragon:
- His tail stroke: `thingOnOwn` keeps 5.2% of it (`docs/multiframe-audit-3-his-stroke-thrown-away-nov30.png`).
- Today's follow on that stroke: lost from frame 46 (`docs/multiframe-audit-2-today-tail-lost-nov30.png`).
- Tail and body have no drawn border (`docs/multiframe-audit-1-tail-has-no-border-nov30.jpg`).
- A 20-minute prototype of "a place on the whole" put red on the tail and never on the hip on the 5 frames looked at; it answered on 14 of 31 frames (`docs/multiframe-audit-4-prototype-part-of-whole-nov30.png`). Not proven further.

## 3. Root Cause

Four roots (audit section 2):
- R1: a thing is a bag of colour pieces; the stroke is thrown away; no structure.
- R2: following is a one-way chain of guesses with nothing pinning it.
- R3: a drag is two numbers and a restart of the same chain; several answers exist at once.
- R4: judged by counts; about 8 separate ways.

## 4. Scope

Only Multi-Frame on AI frames, in `src/lib/multiFrame/`, the Multi-Frame parts of `src/lib/ai/v1Animator/v1FixVersion.ts`, and `src/components/workspace/ai/v1/V1FixBar.tsx`. All work in the work copy `diamond-review/hand-editor-mf`.

## 5. Non-Goals

- H3, Sonnet, making, the AI editing system: untouched.
- His own drawn layers and the phone card: unchanged old way.
- Adding something genuinely new (a hat): stays his drawing moved with the box, as today.
- Deleting the old ways' code. They are unplugged for AI frames, not removed (smaller, safer change).
- Rewriting `inkPart.ts`. It is kept and called through the new front door.
- Backgrounds, the Workflow row, teaching cards.

## 6. Canonical User Flow

1. He opens an AI animation, turns Multi-Frame on, paints over or rubs out a thing on one frame.
2. Within a few seconds the blue box is on the thing on the frames near his. The rest follow.
3. The panel says "On N of M frames. On the grey frames it is not there or I am not sure, so they stay."
4. A box is wrong: he drags it onto the thing. The stretch between his frames is redone. The wrong thing is never picked again.
5. He presses "Put it on frames". The change is made from the saved answer. Grey frames stay exactly as they were.
6. Undo takes it all back in one step.

## 7. The design: four roots, four pieces, one path

### Piece 1 (answers R1): THE THING = his stroke on a whole, with a place

New file `thing.ts`, function `thingFromStroke(frame, strokeBits)`.
- The whole = the flat piece (from today's `segment()`) or the ink figure (from `inkPart.ts`'s `figureOf`) that most of his stroke lies on.
- The thing on his frame = his stroke's pixels that lie on that whole, plus the soft rim. Never less than he covered, never another piece.
- Kind, decided by measurement, not by a list:
  - WHOLE: the stroke covers most of the whole (or is a small dab on it). The thing is the whole.
  - PART: the stroke covers one end of it. Saved as a place: which tip, how far along the body from that tip (from his stroke), how wide.
  - SPOT: neither (the middle of a flat area). Done on his frame only in V1; the panel says so.
- Nothing here is per animation. It uses only his stroke and the frame.

### Piece 2 (answers R2): FOUND FROM THE SHAPE ON EACH FRAME, DECIDED OVER THE WHOLE CLIP

New files `placeOnWhole.ts` and `solve.ts`.
- The whole is followed by today's brain (`trackThingFlow`), unchanged. For ink figures, by `inkPart.ts`'s own figure finder.
- A PART is rebuilt on every frame from that frame's whole: the tips of its shape are found, the tip that matches (nearest to where it should be, same distance from the middle, same side) is taken, and the part is everything within the saved distance from that tip. Its size is set by the place, so it cannot wear away or grow.
- If no tip matches clearly, or two match equally, the frame is NOT SURE. It never takes the second-best.
- `solve()` runs from every pin (his frame and every frame he dragged) in both directions. Between two pins, a frame is SURE only if the run from the left and the run from the right agree. Before the first pin and after the last, a frame is sure only while the tip is seen and the size stays in its band.
- Each frame ends as one of three: HERE (with a mask), NOT HERE, NOT SURE.

### Piece 3 (answers R3): A DRAG IS "HERE" + "NOT THAT", AND THERE IS ONE SAVED ANSWER

New file `answerStore.ts`. Changes in `trackServer.ts`, `v1FixVersion.ts`.
- A drag saves a pin: frame, where his box is, its size. The thing under his box is found by place (which tip or which whole lies under the box), not by colour.
- The same drag saves a forbid: what was picked on that frame before (its tip, or its whole). `solve()` may not pick that candidate on any frame of the stretch.
- Pins and forbids are saved next to the animation, keyed by the picture's content, so they never replay onto another version.
- After every solve the answer (HERE mask, NOT HERE, NOT SURE, for every frame) is saved to one file, keyed by stroke + pins. The boxes, the preview and "Put it on frames" all read that file. Put-on never follows anything; it only paints.
- The memory-only caches (`kept`, `corrections`) and the old `multiframe-drags.json` are no longer read on this path.

### Piece 4 (answers R4): ONE PATH, AND A TRUTH BENCH

- One front door: `solveThing(stroke, pins)`. `pieceRecipe` and the ink path in `V1FixBar` both call it. For AI frames, `shapeRecipe`, `areaRecipe`, `followLook`, `greyThing`, the hue recipe and the paste of his patch (`op.cover`) are unplugged. Not found = frame untouched.
- Inside the door there are two shape readers with the same idea: filled pieces (new `placeOnWhole.ts`) and ink lines (today's `inkPart.ts`, kept). Honest note: they are two files in V1, behind one door, giving one answer format.
- A truth bench (section 10, step 1) scores pixels against known right answers. No change ships if any case gets worse.
- A checker after each painted frame (`frameCheck.ts`): nothing changed outside the mask's spot, nothing of the thing left on a remove, the rim not hardened. A frame that fails is put back and shown grey.

### How each edit is done

| Edit | How | Open question |
|---|---|---|
| Recolour | Today's `applyTracked` paint on the solved mask: new colour, the thing's own light and dark kept, outline kept. | None new. |
| Remove a whole thing | Today's way: what is behind it from frames where that place is seen, else a smooth fill from the background. | None new. |
| Remove a part joined to a body (tail, foot) | The part's pixels go; the cut end is closed with the body's own colour and a short piece of its outline colour. Ink parts: today's `inkPart` cut. | The look of the closed end on filled creatures is NOT PROVEN. Checked by eye at step 8. |
| See-through | Today's fade on the solved mask. | None new. |
| Bigger / longer | A whole: today's `growShape`. A part: scaled from its cut line, so it stays joined; "longer" = scaled along the body's direction only. | Part growth is NOT PROVEN. If it fails by eye at step 8, V1 does bigger for whole things only and says so. |
| Extra limb H3 drew for a few frames | It is a PART that is HERE on a few frames. `solve()` marks the other frames NOT HERE; remove works as above. | Bench case decides. |
| Adding a limb | His own drawing, moved with the blue box, as today. Not part of this path. | None. |

## 8. Data, AI, Cost, Security, and Privacy Impact

- AI calls: none. Paid calls: none.
- New files next to each animation version: `multiframe-pins.json`, `multiframe-answer-<key>` (masks, a few hundred KB). Written only by Multi-Frame. Old `multiframe-drags.json` is left on disk and ignored.
- Accounts, saving, credits, export: not touched.
- Disk: the bench writes pictures. Free space is checked before each run; output is deleted after it is looked at.

## 9. Touch Matrix

| File | Change | Why | Protected |
|---|---|---|---|
| `multiFrame/thing.ts` (new) | stroke to thing, kind, place | R1 | none (new) |
| `multiFrame/placeOnWhole.ts` (new) | part from a whole's shape | R1, R2 | none (new) |
| `multiFrame/solve.ts` (new) | whole-clip decision, pins, forbids | R2, R3 | none (new) |
| `multiFrame/answerStore.ts` (new) | one saved answer | R3 | none (new) |
| `multiFrame/frameCheck.ts` (new) | check after paint | R4 | none (new) |
| `multiFrame/flowTrack.ts` | not changed | whole follower | the cases it passes today |
| `multiFrame/inkPart.ts` | exports its per-frame result in the answer format; no logic change | one door | handshake feet 270/271 |
| `multiFrame/pieceTrack.ts` | `applyTracked` gets the cut-end close for parts; nothing else | edit of parts | recolour / remove of whole things |
| `multiFrame/trackServer.ts` | `trackOn` / `trackFromBox` become thin calls to `solveThing`; caches removed from this path | R3 | first boxes fast |
| `v1FixVersion.ts` | `followFixOps` and `makeFixVersion` read the answer; paste branch unreachable on this path | R3, R4 | own layers, phone, undo |
| `V1FixBar.tsx` | sends stroke + pins, shows three states, words | R3 | everything else in the panel |
| `teachFromBox.ts` | `pieceRecipe` calls the door; other recipes not called for AI frames | R4 | own layers |

## 10. Implementation Plan (in order; each step 1.5 h or less)

Rules for every step: work copy `hand-editor-mf` only. One heavy node job at a time. `df -h` before any run that writes pictures. `MF_NO_LOG=1` offline. Never touch his app copy while he tests. Backup + UNDO script before the one install at the end (path given in prose, never as a runnable block).

Lanes: **F** = Fable (design owner), **H1** = helper 1 (bench), **H2** = helper 2 (store + wiring). The PM marks truth and looks at every sheet.

| # | Lane | Time | What, where | Done looks like | Gate, and what if it fails |
|---|---|---|---|---|---|
| 0 | F | 15 min | Backup of both copies. Two interface stubs everyone builds against: `solveThing(stroke, pins) -> answer` and the answer file format. | Stubs compile on their own. | none |
| 1a | H1 | 1.5 h | Truth bench, offline tool outside the app. Things pasted onto his real clips (so the right pixels are known exactly): a coloured ball, a same-colour part on a body, an extra limb on frames 10 to 13, a 4-frame dash, a look-alike twin. Brush-like strokes, not rectangles. Scores: pixels changed outside truth, wrong pick, missed, grey, drags needed, seconds, peak memory. | Truth scores perfect on itself. 10 planted faults (shifted mask, a strip, wrong twin, change on an absent frame, and so on) are all caught. | If a planted fault is not caught, the bench is fixed before anything else. |
| 1b | PM | 1 h, beside 1a | Real-clip truth: on dragon tail, handshake feet, ninja extra hand, horse, frisbee, dash, boat: the PM marks the right pixels by hand on about 15 frames each. | About 100 marked frames. | none |
| 1c | H1 | 1 h (heavy run, alone) | Score TODAY'S code on 1a + 1b through the same two calls the app makes (find, put-on). | A red/green map of today, with sheets. This is the number everything is compared with. | none; it is a measurement |
| 2 | F | 1.5 h + 30 min looking | GO / NO-GO prototype of pieces 1 and 2, offline, on 5 clips: dragon tail, horse (the thing he changed), ninja extra hand, frisbee, handshake foot. Every frame, both directions. | Sheets of every 5th frame per clip. | **GO** if, by eye and on 1b's marked frames: 0 frames with the change on the wrong thing, and at most about a third of the frames grey on the dragon tail, fewer on the others. **NO-GO** = any wrong-thing frame that cannot be turned grey by the "no clear tip" rule within this step. Then Plan B below, at once, no second try. |
| 3 | F | 1 h | `thing.ts` for real, with tests on his frames. | Own-frame mask = his stroke on the whole, on all 7 clips, by eye. | Fails by eye: fix here, 30 min cap, else SPOT kind for that case. |
| 4 | F | 1.5 h | `placeOnWhole.ts` for real (filled pieces). | Bench part cases: wrong pick 0. | Wrong pick above 0: the candidate rule is tightened so the frame goes grey. Never loosened. |
| 5 | F | 1.5 h | `solve.ts`: both directions, three states, pins, forbids. | Learn exam on the bench: a planted look-alike it really drifts onto; after ONE drag, 0 wrong frames in the stretch and the forbidden pick never chosen. | If one drag is not enough on the planted case: stop, show the PM the sheet. |
| 6 | H2, beside 3 to 5 | 1.5 h | `answerStore.ts`; `followFixOps`, preview and `makeFixVersion` read it; put-on never follows. Built against the stub. | Hash test: boxes shown = pixels changed on every frame. Kill the process between find and put-on: same result. | Hash differs: no install until it is equal. |
| 7 | H2 | 1 h | `inkPart.ts` behind the door: its result written in the answer format, so ink parts get blue boxes, grey frames, preview, pins. | Handshake: 4 feet still 270/271 by eye, now with boxes. | Any change in its pixels vs today: put back, ink keeps today's wiring, noted as open. |
| 8 | F | 1.5 h | Edits on parts: cut-end close in `applyTracked`, part growth, `frameCheck.ts`. | Sheets by eye: tail red, tail gone, tail see-through, tail longer; foot gone. | Part growth looks wrong: V1 = bigger for whole things only. Cut end looks wrong: one 30-min fix round, else remove of creature parts is "this frame only" and the panel says so. |
| 9 | H2 | 1 h | `V1FixBar.tsx`: three box states, the count line, drag sends a pin, words. No new buttons. | Seen in the work copy's app. | none |
| 10 | H1 | 1.5 h (heavy, alone) | Full bench on the new code. Compare with 1c. | Every case equal or better than today. Outside-pixels 0, wrong pick 0. | Any case worse: fix round 11. |
| 11 | F | up to 1.5 h, at most twice | General fix round, only on what the bench shows. No per-animation rule. | Bench re-run green. | Still red after 2 rounds: Arthur gets the measured number and the exact situations that go grey, before he tests. No bar is relaxed. |
| 12 | F + PM | 1 h | Real-app run in the work copy on dragon tail, handshake foot, frisbee. Then backup + UNDO, install into `hand-editor` when Arthur is not testing. | PM has looked at every frame of the three. | Anything wrong in the app that the bench missed: it becomes a bench case first, then is fixed. |

### Plan B (decided now, used only if step 2 says NO-GO)

"He shows it twice." Pieces 1, 3 and 4 are built exactly as above. Piece 2 is replaced: no new part layer. A part is followed by today's brain only BETWEEN two frames he marked, from both sides, and a frame is changed only where the two sides agree; everything else is grey. Stick-figure parts keep `inkPart.ts`. On a hard part he marks it on a few more frames instead of dragging a box.
Steps: 3, 5 (simpler), 6, 7, 9, 10, 12. About 6 hours on the clock.
Honest: reliable, less smart. On something like the dragon tail he may need 3 to 6 marks.

### What runs side by side

- Hours 0 to 2: F on step 2 (light), H1 on 1a (light), PM on 1b. H1's heavy run 1c starts when F's prototype runs are done.
- Hours 2 to 7: F on 3, 4, 5. H2 on 6, 7, 9. H1 keeps the bench and builds the learn exam.
- Then 8, 10, 11, 12 one after the other, because 10 and 12 are heavy.
- Never more than 3 helpers. Never two heavy node jobs at once.

## 11. Acceptance Criteria

Safety bars. These are never relaxed:
- Pixels changed outside the truth: 0 on the pasted cases and on the 100 hand-marked frames.
- Wrong pick: 0 on the same.
- NOT HERE and NOT SURE frames: all files byte-identical to before.
- Boxes shown = pixels changed (hash equal), also after a restart.
- After one drag on the learn exam: 0 wrong frames in that stretch, forbidden pick never chosen.
- Undo gives back every frame byte-identical.

Quality targets. Measured and reported, told to Arthur as numbers before he tests:
- Grey frames: as few as possible; the number per clip is reported. No target is promised before step 2.
- Speed on the 8 GB Mac: first boxes within 5 s, put-on within 10 s. NOT PROVEN until step 10 measures them.
- Every case of step 1c: equal or better than today's code.

By eye, by the PM, on his real clips, every time: dragon tail, handshake feet, ninja extra hand, horse, frisbee, dash, boat.

## 12. Regression Matrix: every repeated failure, the piece that kills it, the test

| ID | Repeated failure (audit section 8) | Piece / rule that kills it | Test that proves it |
|---|---|---|---|
| REG-01 | Does not learn from a drag; drifts or teleports after he taught it | Piece 3: pin + forbid, used by `solve()` for the whole stretch | Learn exam with a planted look-alike (step 5) |
| REG-02 | Learning lost after a restart; put-on uses a stale track | Piece 3: one answer file; pins on disk keyed by content; put-on never follows | Hash test + kill-between test (step 6) |
| REG-03 | Edits the wrong thing (leg, bush, head, other figure, grass, strip) | Piece 1 (stroke on a whole) + piece 2 (candidate must match the place, else grey) + `frameCheck` | Outside-pixels 0 and wrong pick 0 on bench and 100 marked frames (steps 4, 10) |
| REG-04 | Does not know where or when it is | Piece 2: three states decided over the whole clip from both sides | Bench: thing on frames 10 to 13 only; thing that leaves and returns; box on an absent frame = 0 |
| REG-05 | Loses thin, fast, bending, hidden parts; no own colour = never found again | Piece 2: part rebuilt from the shape every frame; size fixed by the place; found again by place, not colour | Bench: thin whipping part, part hidden 5 frames; part area stays in band; dragon tail by eye |
| REG-06 | Bad-looking edits (smears, ghosts, stumps, holes) | Edits run only on SURE masks; `frameCheck` after paint; failed frame put back and grey | Oracle run (edit with the true mask) separates mask from paint; residue 0; worst frames by eye, on white and on black (step 8, 10) |
| REG-07 | Pastes his drawing; old stand-in paths | Piece 4: one door; paste branch unreachable; not found = untouched | Bench check: no changed pixel equals his patch outside his frame; a code check that the door is the only caller |
| REG-08 | Slow | Piece 3: put-on only paints from the saved answer; work limited to the thing's area | Bench prints seconds and peak memory (step 10) |
| REG-09 | A fix for one animation breaks another | Piece 4: bench before and after every change; no per-animation rule | Step 10 compared with step 1c, numbers kept |
| REG-10 | Offline passes, real app fails; counts lie | Bench drives the app's own two calls with brush strokes and scores pixels, not frame counts | 10 planted faults caught (step 1a); in-app run looked at (step 12) |
| REG-11 | Server restarts after edits; memory or disk full; edits while he tests | Work copy only; one heavy job at a time; one install, with backup + UNDO, when he is not testing | Checklist at the top of section 10; bench reports peak memory |
| REG-12 | The browser's box and the server's track see a different thing | Piece 1 computed once on the server and saved; the box reads it | Hash test of the own-frame mask (step 6) |

Protected and retested: recolour / remove of whole things (dolphin, rock, wheel, boat cases of today's exam, now scored on pixels), handshake feet, undo. Not retested, because outside the path: own drawn layers, phone card, H3, Sonnet, saving, export.

## 13. Verification Plan

- Fast checks: unit tests for `thing.ts`, `placeOnWhole.ts`, `solve.ts`, `answerStore.ts` on single frames.
- Bench: offline, one run at a time, `MF_NO_LOG=1`, output in the scratchpad, sheets copied to `docs/` only when they are proof.
- Real app: work copy's own server, never his. One animation open at a time.
- No type check of the whole project while a server or a bench run is going.
- No external calls of any kind.

## 14. Honest time

- Total work: about 17 hours (steps 0 to 12, with one fix round).
- On the clock with 3 lanes: about 9 to 11 hours if both gates pass. About 13 if both fix rounds are needed.
- "A few hours" is not realistic for the whole thing. Saying otherwise would be a promise I cannot keep.
- What IS possible in the first 4 hours: the truth bench, today's code scored, and the go/no-go by eye on 5 clips. After that we know, with pictures, which of plan A or plan B finishes it and how many frames stay grey.
- Minimum that could be ready for go-live in about 20 hours:
  - If step 2 says GO: the full plan fits, with about 7 hours of room.
  - If step 2 says NO-GO: Plan B, about 10 hours on the clock from now in total.
  - If something outside this plan eats the time: the smallest safe install is steps 3, 6 and 9 with today's brain (his stroke exact on his frame, one saved answer, grey when unsure, about 5 hours). It removes "wrong thing" and "stale put-on". It does not follow same-colour parts.
- What would come after go-live: merging `inkPart.ts` and `placeOnWhole.ts` into one file, SPOT things on other frames, deleting the unplugged old ways.

## 15. Implementation Record

Not started.

## 16. Verification Record

Not started.

## 17. Final State and Handoff

Draft. Nothing is built. Next step: Arthur's yes or no on section 0.
