# Multi-Frame: the full audit, and the plan that reaches the goal (Fable, Dec 6, 2026)

Arthur's goal, his words, unchanged: **"I draw the edit I want. I say how I want the edit to be. The edit is made afterwards, and it always looks good."**
Recolour or erase the thing on its own. Meta finds it on every frame, 2D or 3D, any length. Drawings follow the thing in 3D. Nothing else
changes. One drag fixes identical things. Works for any animation. Plus the night list: depth, part edits, never leaking / flashing /
blurring / duplicating, under half a cent a change, Meta on a rented card.

This file is analysis and a plan only. No app code, no card code, nothing deployed, no card money spent. Every number below was measured
this morning (the scripts and pictures are listed at the end).

---

## PART 0 - THE SHORT ANSWER, IN PLAIN WORDS

**You were right. On your boxing clip Multi-Frame edited one picture out of 145.** Here is exactly what happened, measured:

1. You put a small dab of red on the left glove (picture 137). The dab landed on the glove's little white thumb line.
2. The app turned your dab into 23 pixels, 18 of them the white line. That is what was sent to the card.
3. On the card, Meta was asked "what thing is here?" and gave 9 answers. **One of them was the whole glove, and it was the answer Meta
   was surest of (0.95 out of 1).** Our own rule threw it away, because our rule says "take the SMALLEST answer". The smallest was the
   glove's **thumb tip: 64 pixels**. So the app followed a thumb tip, not your glove. (The blue box you saw was drawn round the glove by a
   second, different picker in the page. Two pickers, two answers.)
4. Meta lost the thumb tip going backwards at picture 113. A rule made last night for your hammer then said "Meta could not keep his thing
   apart on 108 of 140 pictures" and switched to following a bigger thing "as Meta has it on picture 113" - 24 pictures away from yours.
5. That bigger thing was not your glove on your own picture (it held 6% of what you marked). A third rule then said "it does not hold his
   mark: trust nothing" and greyed all 144 other pictures. Result: **1 of 145.**
6. You drew a loop round the glove on picture 122. A fourth rule compared what was in your loop with the 64-pixel thumb, found the glove
   "too big to be the thing", wrote "no thing made out in it - the old way" and slid a thumb-sized scrap into your loop. Result: **24 of 145.**

Nothing in that chain is Meta failing. **Meta had your glove in its first answer.** (One more thing I measured: even started on the
glove, Meta followed alone swaps your glove with its identical twin where they cross - 84 pictures. The fix is to follow both
gloves together so they can never share a pixel. That is in the plan.) Four of our own hand-made rules, each written for one
earlier clip, passed your stroke from one to the next until almost nothing was left.

**Why this keeps happening (the real cause, not the symptom):**

- **There has never been an answer key.** We wrote this down on Dec 2 ("no answer key, so 'better' was never measured"), again on Dec 4
  ("no exam on unseen clips ... never fix a number for one clip again"), and never built it. Every "it works" was the app checking its own
  answer, or me looking at strips, on 11 clips with ONE fixed stroke each. You have 101 clips on disk. Last night's work was proven on one.
- **So every failure got a new rule, tuned on the clip that failed.** In 9 days: 274 dated patches in the Multi-Frame folder, 52 in the
  card file, 166 hand-set numbers in the card file, 31 saved "before" copies of the card file. Each rule fixes its clip and quietly breaks
  an older promise (the Dec 5 design said "whole-or-part can no longer make tracking fail"; the Dec 5-night hammer rules put it back into
  tracking, and that is what broke your boxing clip).
- **One stroke can travel about 20 different paths** (map in Part 2). Several of them end in "1 picture" by design.

**How we WILL get to your goal (the plan, Part 3-5), in five sentences:**

1. **Build the exam first, before any more Multi-Frame code.** An automatic test on all 101 of your real clips, thousands of simulated
   strokes (things, parts, small things, twins, limbs, recolour and erase, from many start pictures), with a real answer key and a judge
   that looks at every pixel of every picture. The pass bar is your goal, word for word. Two thirds of the clips are locked away and never
   used while building; the goal is only "reached" when those pass.
2. **One path instead of twenty:** pick the thing -> you see it outlined on your picture -> Meta follows that one whole thing -> your
   drag or loop is a fact that is never thrown away -> the edit is made. Whole-or-part and in-front-or-behind are your choice, made in the
   app after Meta is done, so they are free, instant, and can never break the following again.
3. **Delete, not add:** the rules that broke your boxing clip (smallest thing, the switch, the all-or-nothing gate, the loop size check)
   go. The ~10 old pixel followers that still sit behind Meta go. No rule that is tuned on a clip is ever allowed back: the exam refuses it.
4. **You only get it to test when the locked exam passes and I have clicked through it in Chrome** (the list is in Part 4).
5. **Four points of the goal have a hard limit in the picture itself** (Part 3.8): real depth in an all-black drawing, a part that has no
   line round it on a thing that bends, and which of two identical things is which after they fully cross. For each one I say what you get
   instead (one tap or one drag), so that the result is still always right.

Time: about 5 working days. Money: the exam can run on this Mac for free (slow, overnight) or on the card for about $1-2 a round;
at most $15 in total (nothing is spent without your OK). It is a rebuild of the finding part, not another patch (Part 5).

---

## PART 1 - WHY WE KEEP FAILING: THE ROOT CAUSES, WITH THE EVIDENCE

### 1.1 Your boxing clip, measured step by step

Clip: 145 pictures, 1984 x 1116. A black stick figure, two identical black gloves each joined to a black arm, a black punching bag the
gloves touch. Your picture: 137.

| Step | What happened | Measured |
|---|---|---|
| Your stroke | The seed the page sent is 22 x 18 picture pixels at (742, 762): the thin thumb line of the left glove | decoded from `multiframe-log.jsonl` |
| The server's "mark" | `trackServer.trackOn` -> `jumpTrack.thingOf` keeps the pixels whose colour is "more his paint than its surroundings": on a black glove that is the WHITE line. 33 half-pixels under your paint -> **23 kept: 18 light, 5 dark** | re-run of `thingOf` on picture 137 |
| The page's blue box | `teachFromBox.pieceRecipe` (a different picker, in the page) drew the box 672,678,98,108 = **the whole left glove** | his log, `recolor.box` |
| Meta's answers on the card | 9 answers. One click: **2067 px, the glove, sure 0.95** (box 334,338-384,396, the same glove the page boxed). Spread clicks: 2222 px (0.82), 3632 px, 11201 px. Box of his paint: 83, **69** and 100 px (sure 0.38, 0.69, 0.71) | image model at size 1024 on this Mac, same code as the card |
| The card's pick | `serve.py things_of`: "the SMALLEST answer that holds his paint" -> **the thumb tip, 69 px here, 64 px on the card** ("the thing 64 px for his 23, his paint covers 30% of it") | card log + re-run |
| "A part?" | `parts_of`: "he painted 19 px of a thing of 64 px: his part of it changes; joined to more of the same ink, a whole thing of 102 px" | card log, line 4 |
| First follow | Meta followed the thumb from 137. Found on 114-144 and 0-5, lost on 6-113. "second look from picture 5 over 6-113: found on 108" - what it found there is 2003 px, not 64 | card log |
| The switch (made Dec 6, 03:00-05:25 for the hammer) | `bad_on` + `part_by_thickness`: "his thing 64 px half-thick 3, the bigger thing 2003 px: thicker piece True" -> "Meta could not keep his thing apart on **108 of 140** pictures: the whole thing (2003 px, **as Meta has it on picture 113**) is followed from there" | card log |
| The gate | `trackServer.aiTracked`: Meta's answer on his own picture holds **0.06** of the 64-px thing -> `if (!held)` every other picture is greyed -> "found on **1 of 145**, not sure on 144" | app log + code |
| His loop on 122 (box 622,675,153,128) | `thing_in_loop` only accepts an answer 0.4 to 2.2 times "the thing" = 26 to 141 px. A glove is ~2000 px -> "**his loop on picture 122: no thing made out in it - the old way**". A thumb-sized shape was slid into his loop and followed as its own object: "126 pictures re-decided", the app kept **24 of 145** | card log + app log |
| Card time | first job 5.2 s reading + 16.1 s following (the clip was followed twice); loop job 5.2 + 14.4 s. About 0.55 c and 0.5 c | card log |

Two things I checked because I had guessed them wrong at first:

- **It was not "the thing is too small for Meta".** Offline, Meta follows the 69-px thumb tip on all 24 pictures 121-144 (59-66 px each,
  score 4.0-4.6, holds 1.00 on 136-138). The 1-of-145 came from the switch and the gate, not from Meta's eyesight.
- **Can Meta follow the GLOVE itself (its own surest answer) over the whole clip?** Measured offline (same model and
  size as the card), seeded with the glove on your picture 137:
  - **A glove is found on 144 of 145 pictures** (not on 80). On your standing pictures 114-144 it is your glove, clean, all 31.
  - Weak pictures in the punches: 3-7, 19-22, 50-52, 63-64 (fast punch, motion blur, half behind the body): 165 to 1500 px of about 2000.
  - **But it is not always the SAME glove.** I followed the other glove too, from the same picture. On 85-144 the two tracks are on two
    different gloves (0-5 px shared). **On pictures 0-84 both tracks sit on one and the same glove (84 pictures, the masks are equal to
    the pixel)** - so one of them jumped to its twin where the gloves cross at 80-88. Followed one at a time, Meta cannot keep two
    identical joined things apart through a crossing. That is the second real cause on this clip, and the design answers it (3.3: twins
    are followed together and can never share a pixel).

### 1.2 The structural root causes

**Root cause A - no answer key, no exam. (Named Dec 2 and Dec 4. Never built.)**
- `docs/MULTIFRAME_REPEATED_FAILURES_DEC2.md`: "No answer key, so 'better' was never measured."
- `docs/FABLE_AUDIT_ANY_CLIP_DEC4.md`: "No exam on unseen clips. Every proof was on the clips the numbers were tuned on. That measures memory,
  not skill." and "A real exam: 10 clips nobody has tuned on ... Never fix a number for one clip again."
- What exists instead: `scratchpad/mf/checkall.sh` -> `backups/mf-tools/big/run.mjs`: **11 clips, one fixed stroke each** (8 of the 11
  strokes are big boxes over big things: 125x130 up to 560x240 px), the change is put on **6 or 7 sample pictures** per clip, and the
  "judge" is the app's own `missed` count (= pictures where the app itself says it missed). It cannot see "the wrong thing was changed".
  "Pixel-identical to the baseline" compares the app with its own earlier output.
- The hammer sweep (`scratchpad/sweep/check.mjs`): the "truth" is the handle taken from one of the app's own results; a leak only counts
  from 100 green pixels more than 8 px away; a miss only when under 30% of the handle is green. One clip.
- On disk: **101 clips, 20,014 pictures** (`ltx-effects/out/app-v1/*/*/v1`). The checks use 11% of the clips, 1 stroke each.

**Root cause B - so every failure became a new hand rule, proven on the clip that failed.**
- Dated patches: Multi-Frame folder 274 in 9 days (Nov 28: 8, Nov 29: 36, Nov 30: 28, Dec 1: 5, Dec 2: 35, Dec 3: 44, Dec 4: 62, Dec 5: 51,
  Dec 6: 5); `serve.py` 52 in 3 days; `V1FixBar.tsx` 125; the two fix files 79.
- `serve.py`: 166 numbers with a decimal point (0.9, 1.5, 0.6, 2.2, 0.15, 1.8 ...), 22 environment switches, 20 request switches,
  31 saved "serve.before-*.py" copies. 1117 lines for what is, at its core, three calls to Meta.
- Each rule breaks an earlier promise. Dec 5 design (`FABLE_REVIEW_WHICH_THING_DEC5.md` 3f): "The whole/part choice can no longer make
  tracking fail, because it is not an input to tracking any more." Dec 5 night: `parts_of`, `whole_of`, `bad_on`, the switch put it back
  into tracking. Dec 6 03:03 the switch broke the knee and the scooter; 04:35 the fix broke hammer start 170; 05:25 a third test "right
  for both". Two hours later it broke the boxing clip.

**Root cause C - "which thing" is decided twice, by guess, and you never see what will be followed.**
- The page decides with `understand` -> `shapeRecipe` -> `pieceRecipe` (`thingOnOwn`, `limbOnOwn`, `thingOwn`) and draws the blue box.
- The server reshapes the stroke (`thingOf`: 33 px -> 23 px, mostly the white line).
- The card decides again (`things_of`: smallest answer that holds the paint; then `parts_of`: share between 10% and 50% with a quarter
  left unpainted; then `whole_of`).
- On your clip: page = glove, card = thumb tip. What you were shown is not what was followed.

**Root cause D - Meta is asked things it cannot hold, and rules then "repair" its answer from far away.**
- Parts with no line round them (the hammer handle, measured Dec 5: Meta gave the whole hammer on 40 pictures, the head on 60).
- The repair is to re-seed Meta from another picture with a mask that some rule derived (the switch, "taken from the video"). On your clip
  that mask came from picture 113 and was the wrong thing on picture 137. **A mask you never saw, from a picture you were not on.**

**Root cause E - all-or-nothing gates.** One number on one picture throws away the clip:
- `aiTracked`: holds < 0.5 on his picture -> all other pictures grey (your 1 of 145).
- `enoughFound`, `jumpyFrames` (size jumps 2.5x = "jumped to something else"), the look-alike story's 0.9 "steady" gate, `got < 0.9 * count`.
  Each was added to stop one wrong result; each can turn a mostly-right answer into nothing.

**Root cause F - your correction is treated as a hint and can be thrown away.**
- Dec 2 list, point 5: "Corrections do not stick or are refused (5)". Today: your loop was refused by a size window measured against the
  wrong thing. The code path has 7 more ways to handle a drag behind the Meta one (`trackFromBox`: gone, body, jump, graph, label, limb, flow).

**Root cause G - nothing was ever deleted.** The Dec 4 audit said: if Meta passes, "it REPLACES the follower chain ... and the old
followers are deleted, not kept beside it." They are all still there (Part 2): 46 files, about 12,000 lines, and they run whenever Meta
does not answer in time or the change is a move.

**About the method (honest):** last night I worked the way that causes this. One clip (your hammer), 21 start pictures, a new general-
sounding rule after each failure, proof on that same clip, a status page that said "Met" for things proven on one to eleven clips. The
rules were written as general ("thickness", "taken from the video"), but a rule is only general when it has been run on clips it was
not written for. That check did not exist.

---

## PART 2 - THE MAP: EVERY MULTI-FRAME FILE, AND EVERY PATH A STROKE CAN TAKE

### 2.1 The paths of one stroke

```
YOUR STROKE on one picture (V1FixBar.tsx)
 |
 |-- 0. is it a change at all?  exampleDiff: only what is NEW since the last kept change counts ("fresh")
 |-- 1. what does it mean?      paintOnPaper / meansAdd      -> "a new drawing" (kept on this frame only)            [ends on 1 frame by design]
 |                              attachRecipe                 -> "added to a thing" -> guides: headGuide / bodyGuide / lookGuide / sceneGuide / samPlaces
 |                              growRecipe / liftedThing     -> "moved, bigger, turned" -> movePlace (Meta is NOT used: seed.moved)
 |                              understand (v1FixFrames)     -> colour rule ("recolor.from")  -> applyRecolor on every picture, no tracking
 |                              shapeRecipe                  -> line shape -> shapeFollow / greyThing (followGrey)
 |                              pieceRecipe                  -> "a thing" with a seed -> THE TRACK PATH (below)       <- your boxing stroke
 |                              none of them                 -> "I can't tell that thing apart": paint kept on 1 frame [ends on 1 frame]
 |
 THE TRACK PATH (route.ts -> v1AnimatorCore.fix -> v1FixVersion.followFixOps -> trackServer.trackOn)
 |-- Meta answers (samTrack.samRun -> the door serve.py -> the card):
 |     card: pieces_of -> things_of (smallest holding)      -> fallback "his own paint" when no answer holds it
 |           parts_of: share (10-50%)? joined ink? whole_of?
 |           [look-alike story: only with a drag, only if the thing stands alone, only if steady on 0.9]   -> or "Meta follows as before"
 |           follow his thing -> second look (gone stretches) -> second look (lost a piece)
 |           bad_on / part_by_thickness -> SWITCH to "the whole thing" from another picture                 <- boxing: wrong thing
 |           neighbours as rival objects (on by default, +40-150% card time)
 |     app:  candidatesOf -> holdsOf >= 0.5 ?  no -> EVERYTHING GREY                                         <- boxing: 1 of 145
 |           checked: unsure (score), jumpyFrames (size 2.5x) -> grey
 |           "thing (all of it)" -> finishAll -> shaped: partInThing (part mode) + throughLines + trimThin
 |           "whole thing" (old saved changes) -> rideMark (his paint rides on the thing)
 |-- Meta does not answer / stopped / card not reached -> "the old way", in this order:
 |     headThing -> goneStill (+betterFrame) -> camera (parked) -> manThing -> bodyThing
 |     -> jump tracker (jumpTrack + twinTrack + stillRun) judged against trackOld:
 |          graphTrack ("the brain") -> labelTrack -> limbTrack -> partPlace + flowTrack -> flowTrack
 |
 YOUR DRAG / LOOP / PAINT / RUB on another picture (trackFromBox)
 |-- Meta track: aiAgain -> card: thing_in_loop (size window 0.4-2.2 of "the thing")  no -> "the old way": his thing's shape slid there  <- boxing: 24 of 145
 |                                things_of under his box (size window 0.6-1.6) ; dragged box = its own object, spliced where the two agree
 |                                paint / rub = a fact mask ; "not that one" object
 |-- any other track: 7 different handlers (gone, body, jump, graph, label, limb/flow)
 |
 THE PUT (v1FixVersion.makeFixVersion -> applyPool -> pieceTrack.applyTracked)
 |-- decidedMask (+corrections, bans) -> recolour / take off (stillBehind, fillHole, bodyBack) -> finish
```

Counting the ends: a stroke can take about 20 distinct routes. At least five of them end on one picture or on nothing without it being
your choice: "can't tell that thing apart", the holds gate, `enoughFound`, the story's "not steady", and a refused correction.

### 2.2 Every file

**The page**
| File | What it does | Verdict |
|---|---|---|
| `src/components/workspace/ai/v1/V1FixBar.tsx` (2017 lines, 230 KB) | The whole panel and client flow: reads your stroke, runs 6 "recipes" to guess its meaning, asks the server to find, shows outline / progress, sends drags, loops, marks, puts the change | Keep the panel. The guessing of "which thing" moves out of it (one picker, on the card) |
| `src/components/workspace/ai/v1/v1AnimatorController.ts` | `findPlaces`, `keepFix`, `fixPictures`: the calls to the server | Keep |
| `src/lib/multiFrame/teachFromBox.ts` (532) | `teachFromBox`, `shapeRecipe`, `areaRecipe`, `growRecipe`, `pieceRecipe`, `attachRecipe`: turns a stroke or box into a "recipe" | `pieceRecipe` is the second picker (drew the glove box while the card followed the thumb). Goes for Meta changes |
| `src/lib/multiFrame/meansAdd.ts`, `ownFrames.ts`, `liftedThing.ts` | "is it a new drawing or a change", Multi-Frame on your own drawings, what the Lasso did | Keep (not tracking) |

**The server (Node)**
| File | What it does | Verdict |
|---|---|---|
| `app/api/ai-animator/v1/route.ts` | The "fix" action: checks the request, passes `sameOn` (follow / start / box) on | Keep |
| `src/lib/ai/v1Animator/v1AnimatorCore.ts` (`fix`) | Versions, saving, calls `followFixOps` / `makeFixVersion` | Keep, untouched (saving rules) |
| `src/lib/ai/v1Animator/v1FixVersion.ts` (1239) | `followFixOps` (find + flight log), `makeFixVersion` (the put on every picture), guides for added drawings | Keep the put. The find gets one path |
| `src/lib/ai/v1Animator/v1FixFrames.ts` (630) | `exampleDiff`, `understand`, `recolorOf` (colour-rule recipes) | Keep for colour rules (background colour). Not a tracker |
| `src/lib/multiFrame/trackServer.ts` (950) | The switchboard: `trackOn` (Meta first, then 10 old ways), `aiTracked` (candidates, holds gate, checks, shaping), `trackFromBox` / `aiAgain` (drags), `decidedMask` | Rebuilt small: Meta path only, no gate (Part 3) |
| `src/lib/multiFrame/samTrack.ts` (236) | Talks to the door: `samRun` (one streamed run), `posePlaces` (a drawing rides on a thing), `rideMark`, `partOf` | Keep `samRun`, `posePlaces`. `partOf`, `rideMark`, `samAsk`, the "whole"/"filled" groups are left-overs of two earlier designs |
| `partInThing.ts` (303) | His part of a whole thing on every picture, by slices and thickness | Keep as THE part tool, but only run in the app after Meta, on your word (Part 3.5) |
| `throughLines.ts` (89) | A same-ink line that runs through the thing stays (the leg in front of the hammer) | Keep as THE depth tool for same-colour ink (Part 3.6) |
| `finishThing.ts` (112) | Finishes thin ends that Meta's grid cuts | Keep, replaced by the full-size snap if the exam says the snap is better |
| `spinAcross.ts`, `headGuide.ts`, `bodyGuide.ts`, `bodyRead.ts`, `bodyPool.ts`, `lookGuide.ts`, `sceneGuide.ts`, `behindHim.ts`, `placeSmooth.ts` | Where an ADDED drawing goes on every picture (hat on a head, glove on a hand, on scenery), the 3D turn | Keep for now (the hat turn was checked on 93 clips). The exam gets its own cases for them; they are not part of "which thing" |
| `pieceTrack.ts` (1192) | Types, `segment`, `applyTracked` (the actual recolour / take-off), `stillBehind`, plus the Nov 29 piece follower | Keep `applyTracked` and the take-off. The follower part is old |
| `seenOnPage.ts`, `applyPool.ts`, `fillHole.ts`, `bodyBack.ts`, `keep.ts`, `flightLog.ts`, `linePool.ts`, `movePlace.ts` | The put: what he sees, helper threads, filling what was behind, memory, the log, moves | Keep |
| `flowTrack.ts`, `limbTrack.ts`, `labelTrack.ts`, `graphTrack.ts`, `jumpTrack.ts`, `twinTrack.ts`, `partPlace.ts`, `shapeFollow.ts`, `followLook.ts`, `greyThing.ts`, `inkPart.ts`, `goneStill.ts`, `betterFrame.ts`, `headPart.ts`, `manPart.ts`, `bodyPart.ts`, `cameraShift.ts`, `cameraTrack.ts` | The 12 pixel followers of Nov 28 - Dec 3 and their helpers ("the old way") | **Dead weight on the Meta path, still alive as silent fall-backs.** They give a different, worse answer exactly when the card hiccups. Unhooked from Multi-Frame in the rebuild; deleted once the exam passes |

**The card**
| File | What it does | Verdict |
|---|---|---|
| `sam-test/serve.py` (1117) | The door on the Mac AND the code on the card. Pictures to JPEG, `things_of`, `parts_of`, `whole_of`, the look-alike story, the follow, two second looks, the switch, dragged boxes, read-ahead, pings | Rebuilt to about a third: pick, follow, correct (Part 3). `story_*` and the splice for dragged boxes are kept as they are measured to work on the cups and the robot |
| `sam-test/modal_app_cost.py` (104) | The live cheap card "diamond-sam-cost": L4, 2 cores, 8 GB, memory snapshot, sleeps after 4 s, at most 2 cards | Keep as is |
| `backups/start-sam-service.sh` | Starts the door on 58791 pointing at "diamond-sam-cost" | Keep |
| `sam-test/modal_app.py`, `modal_app_fable.py`, `serve_fable.py`, 31 `serve.before-*.py`, `story_patch*.py` | Earlier and test versions | Archive out of the folder after the rebuild (confusing: which one is live?) |

Conflicts found while reading:
- `serve.py` line 669: next-door things are followed as rival objects **by default** (`SAM_NEIGHBOURS` defaults to "1") while the comment
  above it says OFF ("made Meta 40-150% slower - over a penny on long clips"). Flagged on Dec 5 noon, still so.
- Two pickers (page and card) and one re-shaper between them (Part 1, root cause C).
- `candidatesOf` still carries three old answer kinds ("mark", "whole thing", "filled in") next to "thing (all of it)".
- The page's hint text and the server's rule for whole-or-part are decided in three places (`covers >= 0.5`, `share` on the card, the buttons).

---

## PART 3 - THE DESIGN THAT REACHES THE WHOLE GOAL, FOR ANY ANIMATION

One path. Each step is something Meta is measured to be good at, or something you decide. Nothing in it is tuned on a clip, and the exam
(Part 4) is what keeps it that way.

```
1 PICK    your stroke -> the card asks Meta "what things are here?" -> the levels it gives (small part / the thing / the bigger thing)
2 SHOW    the picked thing is outlined on YOUR picture at once, in the new look.  [Smaller] [Bigger]  step through Meta's levels
3 FOLLOW  Meta follows that ONE whole thing, from YOUR picture, over the whole clip. Never a part, never a mask from another picture
4 FIX     a drag / loop / rub on any picture is a fact: the thing in your loop is taken as Meta gives it, followed from there, and
          joined to the rest. Never refused, never "the old way"
5 EDIT    recolour / take off / only-what-I-painted / in front or behind: made in the app from Meta's thing, at full picture size
```

### 3.1 PICK - which thing (the step that failed on the boxing clip)

- **One picker, on the card, using only Meta's own answers.** The page's pickers and the server's re-shaping of the stroke are not used
  for Meta changes. Your stroke goes to the card as it is.
- The card asks Meta's single-picture model with clicks on your stroke and the box round it (as today) and keeps the answers that hold
  your stroke, **ordered as levels**: the small part, the thing, the bigger thing it belongs to.
- **Default = decided by the exam, not by me.** Today's rule is "the smallest". On your boxing stroke the smallest is the thumb tip (69 px,
  sure 0.69) and Meta's surest is the glove (2067 px, sure 0.95). On your hammer stroke (the handle coloured in, picture 51) both rules
  give the handle (1202 px / 1305 px, sure 0.96), with the whole hammer (2663 px) as the next level up. On your thin red line on the
  spinning head both give the head (7903 px, sure 0.98). So "surest" is right on all three of your real strokes and "smallest" on two.
  **Three strokes prove nothing** - that is this audit's own lesson - so the exam runs both rules over thousands of simulated strokes
  on the tuning clips and the better one becomes the default. The numbers that matter: "default right" and "right within one tap".
- **You always see it before anything is followed** (step 2). The outline on your picture IS what Meta follows. If it is the thumb, you
  see a thumb and tap [Bigger] once. No second picker can disagree, because there is none.
- Small strokes, thin limbs, joined same-colour ink, twins: all go through the same step. A thin limb that Meta gives no answer for
  falls back to "your own ink under the stroke, joined along the line" and is shown the same way.

### 3.2 FOLLOW - Meta on every frame

- Meta's video model follows **one whole thing**, seeded on **your** picture with the mask you saw. Both ways over the whole clip.
- Kept from today, because they are general and measured: reading at size 1024; the second look from the far end of a "gone" stretch
  (your rule: grey only when it clearly left); newest job wins; the streamed answer and the progress bar.
- Removed: `parts_of` / `whole_of` on the card, `bad_on`, `part_by_thickness`, the switch, "taken from the video", the second look "it
  lost a piece of itself" (it re-seeds from a derived mask), neighbours by default.
- **No all-or-nothing gate.** Each picture is one of three things: found (Meta's own score says there), not there (Meta says gone), not
  sure (flagged, shown to you on the timeline). A doubt on one picture never greys another picture.
- Which Meta model: today's (SAM 2.1 base+ at 1024) is the start. The exam then compares it on the tuning clips with the larger model
  that is already on disk (`ckpt/sam2.1_hiera_large.pt`) and with newer ways of keeping identity among look-alikes. Your rule stands:
  switch only if equal-and-cheaper or better, measured.

### 3.3 FIX - one drag, one loop

- A box you drag or a loop you draw on a picture is a **fact**. The thing in your loop is what Meta's box question gives there - no size
  window against "the thing" (that is what refused your glove). If Meta gives nothing sensible in the loop, the ink inside your loop is
  the thing: you drew it.
- From your picture the thing under the loop is followed outwards as its own track and replaces the old answer up to where the two agree
  again, or to the end of the clip when they never agree (today's "dragged box = its own object, spliced"; measured on your 6-motor robot:
  one drag at 150 -> 186 of 186; cups: one drag -> 116-120 of 120). That mechanism is kept.
- **Identical things (twins): who is who is one story for all of them together.** Measured on the cups (Dec 6): plain following was on
  the wrong cup on 32-54 of 120 pictures; with the look-alike story (`story_of`: every twin is followed, each moves on from where it
  was heading, no two on the same one) it was 0. The story was then switched off for first finds, because its test for "a twin" was only
  "same colours, same size" - on the all-black hammer that made twins of arms, legs and a bike tube, and cost 48 s. In the new path a
  twin is **a thing Meta itself gives on your picture with the picked thing's size and shape** (the second glove: yes; a bike tube next
  to a handle: no). Only then the story runs, on pictures that are already read (measured 4.4-5.6 s for 120 pictures, about 0.15 c).
  The twins are followed **in the same Meta pass as rival things: a pixel can belong to only one of them.** Measured today on your
  gloves: followed one at a time, both tracks ended on the same glove on 84 of 145 pictures - with rivals that cannot happen, and the
  story decides who is who at each crossing. Not yet measured: that the story gets every glove crossing right. Where it does not, one
  drag re-decides from there (your goal line), and the exam counts the drags.
- Rub = "not this", paint = "this too": masks given as they are.
- Cost: only the stretch from your drag is followed (today 5.9 s on the hammer = 0.15 c).

### 3.4 EDIT - recolour, take off

- The thing on each picture comes from Meta at half size. The edit is made at **full picture size on the drawing's own pixels**: a pixel
  changes when it belongs to the flat region / ink that Meta's thing covers, with the drawing's own soft edge kept. That is what makes it
  not pixelated and not blurred, and it is the same rule on every picture, so it cannot flash.
- Take off: what was behind comes from other pictures where the place is free, else from the paper round it (today's code, kept, with
  last night's three fixes for the ring on the head).
- "Nothing else changes" is not a hope: the exam counts changed pixels outside the thing on every picture. The bar is zero.

### 3.5 PART EDITS - "only the handle", "a third of a ball"

- Two kinds of part, told apart on YOUR picture, where you can see it:
  - **A part Meta gives as a thing of its own** (the glove on its arm, a head on a body, a knee patch): it is simply the picked thing.
    Meta follows it (measured today: the glove, 144 of 145 from your picture).
  - **A part with no line round it** (the black handle on the black head; "a third of a ball"; your paint on a share of a thing): Meta
    cannot hold it (measured Dec 5: handle -> whole hammer on 40 pictures, head on 60). **Meta follows the whole thing** - the next
    level up, the one [Bigger] shows - and your part is laid in it on every picture in the app, by the thing's own shape
    (`partInThing.ts`: slices and thickness, last night's work, kept).
- Which kind it is, is decided once, at the pick, and the outline shows it (your part solid, the whole thing it sits in as a thin
  line). The test for "Meta cannot hold it" is chosen by the exam from two candidates: last night's thickness test, used at the pick
  instead of in the middle of a job; or "there and back again" (Meta follows it to the end of the clip and back, and must arrive on
  your mask). What is gone for good: switching in the middle of a job to a mask from another picture - that is what followed the wrong
  thing on the boxing clip.
- "The whole thing" or "only what I painted" is made in the app after Meta: flipping it is **free and instant**, no new card job, and
  it can never again make the following fail.
- Default: "the whole thing" (your noon rule: "my drawing was just an example"). When your paint clearly fills one region of the thing
  and leaves another (the exam sets how to tell, on the tuning clips), "only what I painted" is pre-chosen. Either way the outline shows
  it on your picture before you press the button, and one tap flips it.

### 3.6 DEPTH - behind what is in front

- A choice you see: **"In front" / "Behind what crosses it"**. Default "Behind" for same-colour ink.
- Different colours: the picture already shows who is in front (the leg's colour covers the hammer); Meta's thing does not include the
  leg, so nothing is painted over it.
- Same ink (black leg over black hammer): the line that goes in one side and comes out the other is kept (`throughLines.ts`, kept).

### 3.7 ADDED DRAWINGS - a hat that follows in 3D

- Kept as built and checked on 93 clips: the drawing rides on the thing (place, turn, size from Meta's thing; `posePlaces`), and narrows
  with a spin read from the figure (`spinAcross.ts`).
- New: the exam gets "added drawing" cases with a key (where the drawing must be on every picture), so this is a number too.

### 3.8 What the picture itself cannot say - exactly which points, why, and what you get instead

| Goal point | The hard limit | What you get | What would lift the limit |
|---|---|---|---|
| Depth | In an all-black drawing there is no depth in the pixels (measured Dec 5: Meta gives none). Where a leg runs INTO the handle and does not come out, nobody can say which is in front | The line-through rule + your In front / Behind choice. Right whenever the line passes through; where it melts in, the thing's shape from the nearest free picture decides | The animator saying which thing is in front when it makes the clip (it knows; today it draws one flat film) |
| A part with no line round it, on a thing that BENDS (one arm of an all-black figure when "the thing" is the whole figure) | The part has no look of its own, and the shape changes | Limbs are picked as their own thing by the line they are (step 3.1 fall-back); for a part of a bending blob the part is rough. Named, tested in the exam as its own class, shown before the put | A model that follows points on a body (a point tracker) on the card - to be measured in the exam, only if this class fails |
| Identical things after they fully cross (two black gloves on top of each other) | For those pictures the two are one black shape; which comes out where is not in the picture | Meta's best guess, and **one drag** fixes the rest of the clip (your own goal line). The exam's bar: never more than one drag | Nothing needed: this is the goal as you wrote it |
| Stripes on a ball that ROLLS | A plain ball shows no roll | The stripes move, grow and turn with the ball's outline, not with a roll nobody can see | A ball with any mark on it rolls correctly already (the mark is followed) |

Everything else in the goal has no such limit and must pass at 100% in the exam.

### 3.9 Cost - under half a cent

Measured on the live card (L4 + 2 cores + 8 GB = about 0.0266 c a second):
- Reading a picture 0.036 s (5.2 s for 144; 7.5 s for 208). Following one thing 0.054 s a picture (11.2 s for 208). Together 0.09 s a picture.
- One path = the clip is followed once. Your boxing job followed it twice (thumb, then the switch): 21.3 s. One pass: about 13 s = **0.35 c**.

| Clip length | First change (nothing read) | A drag / loop after it |
|---|---|---|
| 100 pictures | 0.24 c | under 0.1 c |
| 145 (boxing) | 0.35 c | about 0.15 c |
| 208 (hammer) | 0.50 c | 0.15 c (measured) |
| 361 (your longest v1 clip) | 0.86 c | about 0.3 c |

- Honest: cost grows with the number of pictures. **66 of your 101 clips are under half a cent for the first change today; 35 are over**
  (the middle clip, 195 pictures: 0.47 c). Whole-or-part, in-front-or-behind, Smaller/Bigger back to a level already followed: 0 c.
- To bring the long clips under half a cent the reading (40% of the time) must not be paid again for the second, third ... change on the
  same clip. Two levers, both to be measured in step 5 of the build, quality unchanged: read the pictures in batches on the card; and keep
  the card for the few seconds between two changes in a row instead of 4 s (it then pays for itself from the second change on).
- Meta stays on the rented card, never on the user's computer. No AI is added to the edit itself.

---

## PART 4 - THE PROOF THAT DECIDES "GOAL REACHED"

### 4.1 The answer key (this is the piece that was always missing) - $0, offline

- **Colour is the key.** 66 of the 101 clips have coloured things (473 colour entries in their `colours.json`, measured by the animator
  itself). On those clips a thing's exact pixels on every picture are known from its colour.
- **The hard cases are made from the same clips:** an all-black copy of the clip (every drawn pixel made black). Now the red ball is a
  black ball on a black hand, the two cups are identical twins, the handle has no line round it - exactly your boxing and hammer
  situation - and the key still knows every pixel, because it was read from the coloured original. Real clips, real motion, real H3
  drawing; nothing is tuned.
- **Your four own clips** (boxing, hammer, spin + hat, 6-motor robot) and the 35 all-black clips get hand-checked keys: made once with
  Meta plus corrections, every picture looked at in close-up strips by the PM, then frozen. (The hammer's handle key exists already.)
- Copies only. Your folders are read, never written.

### 4.2 The simulated strokes

For every keyed thing, from 5 start pictures spread over the clip (first, last, middle, one where it is small, one where it touches
something): a small dab (like your boxing dab), a dab on an inner detail line, a thin scribble across it, a sloppy colouring-in that
misses the edges, a full Fill, a rub-out. For parts: the stroke fills one coloured region of a two-colour thing (handle / head) in the
all-black copy. For twins: the stroke is on one of them. For limbs: a short stroke on an arm or leg. Each as recolour and as take-off.
That is roughly 100 clips x 2-4 things x 5 starts x 6 strokes = **6,000 to 12,000 cases**; a first round samples 1,000.

### 4.3 The automatic judge - every picture, every pixel

Per case, the result pictures are compared with the "perfect edit" made from the key:
1. **Every frame where the thing is visible gets the edit:** at least 97% of the thing's pixels changed, on every such picture.
2. **Nothing else changes:** zero changed pixels more than 2 px outside the thing, on every picture; zero changed pixels on pictures where
   the thing is not there.
3. **No flash:** no picture without the edit between two that have it (follows from 1, counted on its own).
4. **Looks good:** no ring of the old colour, no specks (no wrong blob of 12 px or more), the soft edge kept.
5. **Twins:** when the result goes onto a twin, the test drags the box onto the right one at the first wrong picture - once - and judges
   again. More than one drag = fail.
6. **Cost and time:** card seconds per case from the card's own log; over 20 s (half a cent) is listed.

A case passes only when ALL its pictures pass. No "missed 1 is fine".

### 4.4 The pass bar = the goal

- Clips are split once, by clip, before any code: **one third "tuning"** (I may look at failures and fix root causes there) and **two
  thirds "locked"** (never opened while building). Your four own clips (boxing, hammer, spin, robot) and the 11 old test clips are
  tuning clips: they have all been looked at and tuned on already, so passing them proves nothing by itself - they must pass, and
  then the locked clips decide.
- **Goal reached = every case on the locked clips passes**, except cases of the four named limits in 3.8, which are listed one by one with
  the picture numbers and must pass with their "what you get instead" (one tap or one drag).
- A change to Multi-Frame only counts if the tuning number goes up and nothing that passed starts failing. The locked run is done when
  tuning passes - not after every change, so it stays a real exam.
- The 11 old clips and 5 replays stay as a quick smoke test, not as proof.

### 4.5 The click-through I do in Chrome, on a project copy, before you see anything

1. Boxing: your dab on the glove at 137 -> the outline is the glove -> Colour it -> slide all 145 -> counted by script from the result pictures.
2. Boxing: the other glove; a loop round a glove on another picture; Take it off.
3. Hammer: handle only (from 3 start pictures), whole hammer, Behind / In front at the leg.
4. Spin clip: thin red line on the head -> whole head; Take the whole thing off; the hat follows and turns.
5. Robot: one motor, one drag at the swap.
6. One long clip (300+ pictures), one clip from the locked set that I have never opened.
7. Every button: Smaller / Bigger, whole / only what I painted, Undo, Undo then draw again, slide while it is finding, the progress bar,
   close and reopen Multi-Frame. Draw, put, undo, draw again (the Dec 5 bugs were all found only by clicking).

---

## PART 5 - THE REBUILD, STEP BY STEP

### 5.0 What is rebuilt, what stays, what goes (concrete)

**New (small, written fresh):**
| New file | Replaces | What is in it |
|---|---|---|
| `sam-test/serve2.py` (about 350 lines; becomes `serve.py` when the exam passes) | `serve.py` (1117) | `frames_dir`, `read_ahead`, the door and streaming (copied as they are). `levels(picture, stroke)` = Meta's answers that hold the stroke, as levels. `twins(picture, thing)` = Meta's own things of the same size and shape. `follow(things)` = one Meta pass from his picture, the thing and its twins as rivals (a pixel to the surest one), second look from the far end of a gone stretch. `fix(picture, loop or box)` = levels inside the loop, followed as its own track, spliced (today's code, kept). `story_of` (kept as it is) for who-is-who among twins. No `things_of` "smallest", `parts_of`, `whole_of`, `bad_on`, `part_by_thickness`, switch, "lost a piece" look, neighbours, `thing_in_loop` size window |
| `src/lib/multiFrame/thingTrack.ts` (about 250 lines) | the Meta half of `trackServer.ts` (`aiTracked`, `candidatesOf`, `holdsOf`, `checked`, `enoughFound`, `jumpyFrames`, `aiAgain`) | One function: stroke -> the card's levels -> the run -> per picture "found / not there / not sure". No gate over the whole clip. Drags and loops go to the card as facts. Whole / part / depth applied after, from `partInThing.ts` and `throughLines.ts` |
| `tools/mf-exam/` : `keys.mjs`, `strokes.mjs`, `judge.mjs`, `run.mjs`, `split.json` | `checkall.sh`, `runset.sh`, `sweep/check.mjs` as proof | Part 4 |

**Stays as it is:** `samTrack.ts` (`samRun`, `posePlaces`), `partInThing.ts`, `throughLines.ts`, `finishThing.ts`, `pieceTrack.ts`
(`applyTracked`, take-off, types), `seenOnPage.ts`, `applyPool.ts`, `fillHole.ts`, `bodyBack.ts`, `keep.ts`, `flightLog.ts`, `movePlace.ts`,
the added-drawing guides (`headGuide`, `bodyGuide`, `bodyRead`, `bodyPool`, `lookGuide`, `sceneGuide`, `behindHim`, `spinAcross`,
`placeSmooth`), `meansAdd.ts`, `ownFrames.ts`, `liftedThing.ts`, `v1FixFrames.ts`, `route.ts`, `v1AnimatorCore.ts` (saving untouched),
`v1FixVersion.ts` (the put; its find calls `thingTrack`), `modal_app_cost.py`, `start-sam-service.sh`.

**Changed:** `V1FixBar.tsx` - for a change on a thing, the stroke goes to the server as drawn (the whole stroke on that picture, not only
what is new since the last keep); the outline, [Smaller] / [Bigger], whole / only-what-I-painted, in front / behind come from the
server's answer. `pieceRecipe`, `shapeRecipe`, `understand` no longer decide "which thing" for these changes.

**Goes (unhooked in step 3, deleted in step 6 when the locked exam passes):** `flowTrack`, `limbTrack`, `labelTrack`, `graphTrack`,
`jumpTrack`, `twinTrack`, `partPlace`, `shapeFollow`, `followLook`, `greyThing`, `inkPart`, `goneStill`, `betterFrame`, `headPart`,
`manPart`, `bodyPart`, `cameraShift`, `cameraTrack`, `linePool`, the old half of `trackServer.ts`, `rideMark` / `partOf` / `samAsk` in
`samTrack.ts`, and out of `sam-test/`: the 31 `serve.before-*.py`, `serve_fable*.py`, `story_patch*.py`, `modal_app.py`,
`modal_app_fable.py`, the 5 `modal_app.before-*.py` (archived, not lost). A thing Meta cannot find is then SAID ("draw around it"),
never handed to an old follower behind your back.

### 5.1 The steps

Nothing below starts without your "program". Times are working time; card money is an estimate from the measured 0.0266 c a second.

| Step | What is built | What it proves before the next step | Time | Card money |
|---|---|---|---|---|
| 0 | **The exam:** answer keys (colour + all-black copies + your 4 clips), the stroke simulator, the judge, the tuning / locked split. All offline | The judge is right: run on hand-made perfect and hand-made wrong results, it must pass the first and fail the second | 1 day | $0 |
| 1 | **Where we really are:** today's Multi-Frame, untouched, through the exam on the tuning clips (1,000 cases) | The first true number, and the list of failures by kind and size - what to fix is no longer a guess | 0.5 day | about $1 on the card, or $0 on the Mac (4 nights) |
| 2 | **The picker, alone:** levels from Meta, default rule chosen by the exam, on the Mac, single pictures only | "Default right" and "right within one tap" on the tuning clips. Stop here if under 100% within one tap | 0.5 day | $0 |
| 3 | **One path on the card** (`serve.py` rebuilt small: pick, follow, fix) + **the server** (`trackServer` Meta path without gates) + the page (outline from the card, Smaller / Bigger). Old followers unhooked | FIRST, on the Mac, free: both gloves followed together as rivals with the story - every crossing of the boxing clip right (today: 84 pictures wrong). Then boxing, hammer, spin, robot replayed from your real strokes: all four right. The 11 old clips: no worse | 1.5 days | about $2 |
| 4 | **Edit at full size; whole / part and in front / behind as free choices** | Judge points 2 and 4 (nothing else changes, looks good) on the tuning clips | 0.5 day | about $2 |
| 5 | **The loop:** exam on tuning -> take the biggest failure class -> find the root cause -> one general fix -> the whole tuning set again. Includes the Meta model comparison and the cost levers | Tuning set at the bar. Every fix proven on every tuning clip, not on one | 1 day (could be more: said the moment it is) | about $5-8 |
| 6 | **The locked exam, once** + the Chrome click-through (4.5) + delete the old followers and the old card copies | Goal reached, or the exact list of what is not, with pictures | 0.5 day | about $2, or $0 on the Mac (a week of nights) |

Total: about 5 working days. Step 0 and step 2 cost nothing and already show whether the plan holds.

**Free on this Mac, or cents on the card (your choice per step).** Measured today: Meta on this Mac follows at about 4 s a picture
(73 pictures in 285-295 s, 1.6-2.1 GB of memory, one job at a time, clips over ~75 pictures in halves). The card: 0.09 s a picture.
- The picker exam (thousands of strokes, single pictures): about 3 s a picture on the Mac - **free, always on the Mac.**
- The follow exam: one follow per thing and start picture; every stroke that picks that thing shares it. Tuning round: about 33 clips
  x 2 things x 3 starts = 200 follows. **Mac: about 13 minutes each = 43 hours (4 nights), $0. Card: about 0.5 c each = about $1.**
- The locked exam (67 clips, about 400 follows): **Mac about 88 hours (a week of nights), $0. Card: about $2.**
- So the money column in the table is the upper end; with the card for full rounds and the Mac for everything small, the whole plan
  is about $10-15. With the Mac only it is $0 and about two weeks longer. My recommendation: card for the full rounds (cents), Mac for
  the picker and for single clips.

What is different from every plan before (your rule: never the same plan twice):
- The exam comes first and decides. Before: the code came first, the proof was one clip.
- Rules are removed. Before: every plan added one.
- You see the thing before it is followed, and whole / part is free after. Before: guessed on the card, hidden, and able to break the following.
- "Reached" is said by a locked exam on clips nobody tuned on. Before: by me.

---

## PART 6 - RISKS, AND WHAT I NEED FROM YOU

Risks, honestly:
1. **Identical same-colour things that touch and cross (your gloves) are the hardest class there is.** Measured
   today: followed alone, Meta put both gloves' tracks on one glove for 84 pictures. The design follows twins together as rivals with
   one story; that this gets EVERY crossing of your boxing clip right is not proven yet - it is the first thing step 3 must show, on
   this Mac, for free, before anything else is built on it.
   The goal's own line "one drag fixes identical things" is the bar there, and the exam tests it on every twin clip.
2. **Black on black with no line between** (a glove on the black bag, a handle on a leg): at the pictures where they touch, the edge is
   not in the picture. The design leans on the thing's shape from its free pictures. This is where I expect the most work in step 5.
3. **The first true number (step 1) will be low and uncomfortable.** That is the point of it.
4. **Half a cent on long clips** is not met today for 35 of 101 clips on the first change (linear cost). The two levers are plain
   engineering but unmeasured.
5. **Step 5 has no fixed end by nature.** The guard: every fix must be general on the whole tuning set, and I report the number after each round.
6. **The page file is 230 KB with 125 dated patches;** taking the pickers out of it must not disturb saving, Undo, or the tutorial. Clicked
   through in Chrome after every change to it.

What I need from you (three things, nothing else):
1. **Your "program"** for steps 0-6 as one plan.
2. **Card money: up to $15** for the exam runs, spent step by step as in the table (steps 0 and 2 are $0) - or say "Mac only": $0, about two weeks longer.
3. **One decision:** the default when your paint fills one region of a thing - "only what I painted" pre-chosen (your night words) or
   "the whole thing" (your noon words). You can always flip it with one tap; this is only which one is pre-chosen.

---

## APPENDIX - where the measurements are

All in `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/audit6/`:
- `m1.py` -> which thing the card's picker chose on picture 137 (Meta's 9 answers, sizes, scores); `m1.png` = your mark in red, the picked
  thumb tip in blue.
- `m2.py thumb` -> Meta's video model on the thumb tip, pictures 121-144.
- `m2.py glove` -> Meta's video model on the glove, all 145 pictures (`m2_glove.log`, `glove-strip.jpg`).
- `m4.py` -> smallest vs surest pick on your saved real strokes (`m4.log`).
- `m2.py glove2` -> the other glove followed from the same picture: where the two tracks land on one glove (`m2_glove2.log`); close-ups `glove-cross1.jpg`, `glove-cross2.jpg`.
- `cardlog.txt` -> the live card's own log of your two jobs this morning (read with `modal app logs diamond-sam-cost`; reading logs
  costs nothing).
- `sheet.jpg` -> every 6th picture of the boxing clip.
The offline runs use the same model file and size as the card (SAM 2.1 base+, 1024) on this Mac's processor; the card computes in a
shorter number format, so sizes differ by a few pixels (69 px here, 64 px on the card).
