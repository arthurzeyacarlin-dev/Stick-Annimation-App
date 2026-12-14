# Multi-Frame: why "which thing did he mean" keeps failing, and the one design that ends it (design review, Dec 5, 2026)

Plan only. No code changed, nothing run on the card, no paid calls, no server started. I read the code, the flight log and the
clip-set logs. **(checked)** = I read it in the code or the logs myself. **(not checked)** = needs a run to prove.

---

## PART 1 - PLAIN WORDS (for Arthur and Oliver)

**Why it keeps failing.** When you paint on a thing, the app has to answer two different questions:

1. **Which thing are you pointing at?** (the head)
2. **How much of it do you want changed?** (all of it, or only where your paint is)

Today the app does not ask these two questions. It mixes them into one guess, and it makes the guess **before** Meta starts:
"is the thing the model found at least 3 times bigger than his paint? Then follow the thing. If not, follow his paint."

That is why the head failed. Your four red stripes were about as big as the head, so the app told Meta: "follow these stripes".
But there are no stripes in the picture. There is a plain black head. Meta was asked to follow a shape that does not exist, got
unsure, and lost it on 38 of 118 pictures. With the thin line the app happened to hand Meta the real thing, and Meta found it on
118 of 118. Same head, same clip. The only difference was what we handed to Meta.

The "3 times" number is not a rule about pictures. It was added on Dec 4 to stop a different mistake (the apple-tree head), and
that mistake had its own cause that was never fixed: when the model offers several things under your paint, the code takes the
**biggest** one. On the apple clip the "whole thing" it picked was 136,880 pixels for a 14,053-pixel head **(checked, in the
apple log)**: it picked the tree, not the head. So one wrong choice (biggest) was covered by a second guess (3 times), and the
second guess broke the head. That is patch on patch, which is why it keeps coming back.

**The permanent design, in three sentences.**

1. **Meta always follows a real thing, never your paint.** On your picture the model is asked for the things under your paint,
   and the app takes the **smallest thing that holds your paint** (the head, not head + hat, not the whole man).
2. **How much to change is decided afterwards, for free:** if your paint covers most of that thing (gaps thinner than your brush
   count as painted), all of it changes; if not, only your paint changes and it rides on the thing (this part already exists).
3. **You see the choice on your own picture and can flip it with one tap** ("All of it" / "Only my paint"). Flipping costs
   nothing and needs no second run, because Meta followed the same thing either way.

**What each of your cases becomes:**

| What you do | Thing Meta follows | What changes |
|---|---|---|
| Thin line across the head | the head | your line, riding on the head |
| Thick stripes over the head, gaps between | the head | the whole head |
| Paint only a sleeve | the sleeve if the picture shows it as its own part, else the shirt | the sleeve / your paint riding on the shirt |
| Paint two separate things | each one separately (already works this way) | each one |
| Hat sitting on the head, you paint the head | the head (smallest thing that holds your paint) | the head only |
| Thing leaves and comes back | the real thing, so Meta's "not there" is trustworthy | only pictures where it is |

**The black arm tip (the Fill test, v4 -> v5).** Meta draws on a coarse grid, so it cuts the thin end off an arm. Today the
paint only reaches 3 pixels past Meta's mask, so the tip stays black. Fix: Meta's mask says **which** thing; the **drawing
itself** says where the thing ends. On every picture the mask is finished along the thing's own connected colour, as long as
the thing does not become bigger than it was on the picture before (so a body joined to a head, or a ground line the foot
lands on, is never swallowed). One finished mask is used by the box, the preview and the paint.

**The frozen "about 6 seconds".** The page writes that text once, from a made-up 0.08 s a picture, and never updates it. The
real speed was 0.3 s a picture (35 s). Fix: a real counter ("41 of 118") like the one the finding step already has.

**Cost and time:** the same or a little less. Meta follows one thing instead of up to three in the same pass. Still one card
run, about 15-25 s, about 0.4-0.6 cent. The one-tap flip is free. **Work: about 4-5 hours including the tests.**

**Honest limits.** (1) A part with no visible edge (a sleeve the same colour as the shirt, no outline) cannot be a "thing" for
any model; there your paint rides on the shirt. (2) I have not run it: the proof is the test plan in Part 5, which must pass
before Arthur sees it.

---

## PART 2 - ROOT CAUSE, WITH THE CODE

Files: `sam-test/serve.py` (card), `hand-editor/src/lib/multiFrame/trackServer.ts`, `samTrack.ts`,
`hand-editor/src/lib/ai/v1Animator/v1FixVersion.ts`, `hand-editor/src/components/workspace/ai/v1/V1FixBar.tsx`.

**Root cause: three different things are stored in one mask.** His stroke (a gesture), the thing he meant (an object in the
picture) and the area to change are all "the mark". Every rule below exists to guess one from another:

| Rule | Where | Added for | What it really is |
|---|---|---|---|
| take the biggest model answer under 30% of the picture | `serve.py` `track_here`: `for m in sorted(..., key=lambda m: -m.sum())` | excavator scratch | wrong direction: biggest = head+hat, the tree, the whole man |
| whole thing only if `>= 3 * n` | `serve.py`, same loop | apple-tree head | a patch for the line above |
| one click at the centre of his stroke | `serve.py`: `point_coords=[[xs.mean(), ys.mean()]]` | - | the centre of two things, a ring or a C-shape is not on the thing |
| `partOf >= 0.3` puts "whole" first | `trackServer.ts` `candidatesOf` | excavator | colour test standing in for "is it a part?" |
| "filled" only if `>= 1.3x` | `trackServer.ts` `trackOn` | outline boxes clip | hole-filling standing in for "the thing" |
| first candidate that "holds" `>= 0.5` and `enoughFound` | `trackServer.ts` `aiTracked` | several | picks AFTER a full paid run among up to 3 tracked objects |

Each number was right for the clip it was added for. That is per-clip tuning, spread over six places.

**The red-head case, step by step (checked in the flight log and the code):**
- Picture 1984 x 1116. Head box `[888,130,192,184]`. Case (a) seed: one stroke 137 x 34. Case (b) seed: 207 x 157, four bands
  with empty rows between them (decoded from the log's bits).
- (a) `partOf` is high (black goes on past the stroke) so order is whole, mark. Whole is 15,125 px, 42x his 360: followed.
  Meta gets a real object. 118/118. `rideMark` then carries his line on it.
- (b) His stripes cover about the head, so whole `< 3 * n` and is dropped on the card. `withInside` adds nothing (the gaps are
  open at the sides, so they are not holes). The gaps are under 6 half-pixels so `pieces_of` keeps one piece. Meta's only
  object is a **striped disc** laid on a uniform black disc. A mask prompt that does not match any visible edge gives low,
  wobbly object scores: 104/118 found, then `unsureBelow` and `jumpyFrames` (correctly) distrust 24 more.
- So the checks after Meta are not the problem. They are honest about a bad question.

**Not traced (not checked):** "found on 80 but only 54 of 79 changed" is a second loss inside `applyTracked` / the paint route.
With a head-shaped mask it may disappear; the replay in Part 5 must print found vs changed. If they still differ, that is its
own bug with its own root cause - it must not be folded into this fix.

---

## PART 3 - THE DESIGN: "THING FIRST, AMOUNT AFTER"

One sentence: **on his picture, pick the object; Meta follows only the object; whole-or-part is a free local decision he can flip.**

### 3a. Picking the thing (card, his picture only, about 0.1 s)

New function `thing_of(img, piece, ink, grain)` in `serve.py`, called once per separate piece of his stroke (`pieces_of`, kept
as is, so two separate things are two things):

1. **Ask the model properly.** Instead of one click at the centre: up to 6 clicks spread evenly over the piece's ink
   (farthest-point pick, so they are always ON his paint), plus one ask with the single click nearest the middle of the ink,
   plus one ask with the box round the ink. Each ask returns 3 answers (`multimask_output=True`): up to 9 candidates, from
   small part to big whole. The picture is read once (`IP.set_image`, already done today).
2. **Take the smallest candidate that holds his paint:** at least 90% of the ink under his stroke lies inside the candidate,
   judged at Meta's grain (one grid square, same idea as `holdsOf`). Smallest = head, not head+hat, not the man. Ties: the
   model's own quality score.
3. **No candidate holds it** (he painted on empty paper, or across things the model will not join): the thing is his own ink
   with gaps under a brush width closed. This is today's "mark" path, kept as the honest fallback, and it is logged as
   "fallback" so the tests count how often it happens.

The numbers here are not tuned to clips: "smallest that holds it" has no size ratio in it; 90% at one grid square is only
"all of it, allowing for the grid".

### 3b. What Meta follows

Only the thing(s): one object per piece, group name `thing`. The groups `mask`, `whole`, `filled` and the `3 * n` line go.
The first stream line carries, per piece: the thing's mask, `covers` (below) and `fallback`. Corrections on other pictures
(`more`, used by `trackFromBox`) stay as they are, as facts on the same object.

### 3c. Whole or part (Node, free, after or during the run)

- `brush` = his brush width. Best: the page sends it with the seed. Fallback: 2 x area / outline length of the stroke.
- `closed` = his stroke with every gap narrower than one brush width counted as painted.
- `covers` = share of the thing that lies inside `closed`.
- `covers >= 0.5` (he painted most of it) -> **All of it**: each picture's change area is Meta's mask of the thing
  (today's "mark" path through `checked()`).
- else -> **Only my paint**: `rideMark` on the thing's masks (today's "whole thing, his mark rides on it" path).
- 0.5 is "most of it", not a tuned number, and it is not final: the page shows the reading and he can flip it. In the tests
  `covers` is recorded for every case; I expect two clear groups (near 0 and near 1). If any case sits between 0.35 and 0.65
  that is reported, not hidden.

### 3d. What he sees (page)

As soon as the first line is in (before tracking ends): the thing's outline on his picture (the existing preview bits) and a
small two-way switch "All of it / Only my paint", preset by 3c. Flipping re-derives the answer in `aiTracked` from the same
run: no card time. Nothing else new on screen.

### 3e. The thing's thin ends: the mask is finished by the drawing (free, on the Mac)

**Why the tip stays black (checked):** `applyTracked` sends an all-dark thing to `paintInk`, which colours ink only within
`D = to ? 3 : ...` picture pixels of the mask. `leftBits` (reach 12) runs only on the rub-out and non-ink routes. Meta's grain
at 1024 is 4 half-pixels = 8 picture pixels, and a raised arm's end is cut by 20-40. So 3 (or 12) can never reach it. Both are
fixed distances standing in for one missing idea: **the mask's edge is only as exact as Meta's grid; the drawing's edge is exact.**

New function `finishThing(half, mask, refCount, grain)` in `pieceTrack.ts`, called for every picture in `aiTracked` right
after `checked()` ("All of it" mode only), walking outwards from his picture like `jumpyFrames`:
1. Left-out bits = connected pieces of the picture that are the thing's own colour (taken from the mask's own pixels on that
   picture), touch the mask, and are not inside the mask.
2. They are added smallest first, **while the thing stays no bigger than on the last trusted picture plus one grid band**
   (`refCount` + outline length x grain). On his own picture the size is exact (his Fill / the picked thing).
3. A bit that would overshoot is something else (the body under a head, the ground line under a foot, a same-colour thing it
   bumps into) and stays out. Bits already known as another thing (`hm.keep`, `hm.lines`) stay out as today.
No fixed pixel distance: the limits are the thing's own size and Meta's own grid. The finished mask is THE mask (boxes,
preview, recolour, rub-out all read it), so `paintInk`'s 3 pixels then only has to cover the soft edge, which is its real job.
`leftBits` stays for now; once the rubbed-out-text clip passes with `finishThing` alone it can go (one rule instead of two).
Honest limit: a same-colour thing that touches the thing AND is smaller than what Meta cut off would be taken. Rare; it shows
in the preview before he presses.

### 3f. Why this is permanent and not a seventh rule

- Meta is never again handed a shape that is not in the picture (stripes, a thin scratch, half a blob). That was the cause on
  the head, and it is the same cause as the Dec 4 "thin line vanishes" problem seen from another side.
- The whole/part choice can no longer make tracking fail, because it is not an input to tracking any more.
- Where his paint already IS the thing (apple head, tree, ball...) the smallest holding candidate is that same shape, so Meta
  gets nearly the same mask as today. That is checked for free before any card run (Part 5, step 1).
- Six thresholds in two files become one rule on the card and one switch he can see.

---

## PART 4 - EXACTLY WHAT CHANGES

| File / function | Change |
|---|---|
| `sam-test/serve.py` `track_here` | Delete the "whole" block (centre click, biggest-first loop, `3 * n`). Add `thing_of()` per piece (3a). Add each thing with `add_new_mask` as group `thing`. First line: `things: [{mask, covers_input, fallback}]`. Stream lines: `thing`, `thing_score`. Accept `brush` in the request. `filled` request field ignored. About +45 / -15 lines. `modal_app.py`: redeploy only, no change. |
| `samTrack.ts` `samRun` / `SamRun` | One mask map + one score map (`thing`), `run.thing`, `run.fallback`. `wholeMasks` / `filledMasks` and the `whole` / `filled` options go. `samAsk(..., whole)` reads the same map. `partOf` is no longer used by the tracker path. |
| `trackServer.ts` `trackOn` | Stop computing `part` and `filled`. Send `brush`. |
| `trackServer.ts` `candidatesOf` | Deleted. |
| `trackServer.ts` `aiTracked` | One candidate. `covers` (3c) picks: masks = `checked(thing)` or `rideMark(checked(thing), mark)`. Early pictures can now stream in both modes. `out.ai.ask` = the thing (so corrections go back on the right object); new `out.ai.all: boolean` and `out.setAll(v)` for the flip. `holdsOf`, `checked`, `unsureBelow`, `jumpyFrames`, `voteFlicker`, `enoughFound` unchanged. |
| `v1FixVersion.ts` `makeFixVersion` (track branch, about line 896) | Box size fix, Part 6. Pass the flip through `op.recolor.track`. `samPlaces`: use the thing instead of its own "ink piece then whole" two-step. |
| `V1FixBar.tsx` | The two-way switch (3d); send brush width in the seed; the box reads the fixed size. |
| `pieceTrack.ts` new `finishThing` | 3e, about 35 lines; called from `aiTracked` (it already has `o.read` for half-size pictures; about 1-3 s for 118 pictures, free). |
| `V1FixBar.tsx` line 1015 + `makeFixVersion` | The apply counter. Today: one fixed string, `n * 0.08` s (79 x 0.08 = "about 6 seconds"), never updated; measured 35 s for 118 = 0.3 s a picture. Change: `makeFixVersion` counts pictures written (same pattern as `samProgress`), the page polls it and shows "Working... 41 of 118" with time left from the measured rate. No guessed constant left. Why a picture takes 0.3 s is **not checked** (likely `paintInk`'s behind-the-line fill at full size plus PNG writing); measure with one timed replay before changing anything there. |
| `pieceTrack.ts` `applyTracked` | No change planned. (Only if the replay still shows found != changed, and then as its own fix.) |

Not touched: the old followers (`trackOld`, `jumpTrack`, `graphTrack`) stay as the path when the tracker is not reachable;
saving, accounts, the AI animator, export.

Backups before editing (the folder's habit): `serve.before-thing-dec5.py`, and a copy of the four TS files.

---

## PART 5 - HOW TO TEST IT, IN THIS ORDER

Runner: `backups/mf-tools/big/run.mjs` through `scratchpad/mf/runset.sh` (cases knee, jog, tree, xball, xret, bp4, dig, xdog,
apple, xbox, scoot), plus the red head through `replay-redhead.mjs` with the two seeds from the flight log (lines 3 and 7).

**Step 1 - the picker alone, on the Mac, free, no card (about 2-3 minutes, nothing else running: 8 GB rule).**
A small script loads only the image model at size 1024, and for all 13 cases prints: the thing's size, `covers`, `fallback`,
and overlap (IoU) with today's mark. It also writes one picture per case with the thing outlined. Pass =
- red head (a) and (b): **the same thing both times** (IoU of the two things >= 0.9), and it is the head without the hat;
  (a) `covers` near 0.05, (b) near 0.9+.
- apple, tree, xball, xret, bp4, xdog, xbox, jog (today "used the mark" with 0 missed): thing IoU with today's mark >= 0.8,
  `covers` >= 0.5. That means Meta gets nearly today's input: no regression by construction.
- dig (today whole + ride), knee, scoot: thing and `covers` printed and looked at by eye on the outline pictures.
- No case between 0.35 and 0.65 `covers`; no `fallback` on a case whose thing is plainly visible.
- Whole-figure Fill (the v4 -> v5 case, seed from the flight log): the model's candidates will likely not hold a thin-line
  figure; expected `fallback` = his exact fill. That is correct and is the one case where fallback is the right answer.
If step 1 fails, stop: no card money is spent on a wrong picker.

**Step 2 - the clip set on the card (needs Oliver's OK: 13 runs, about 5-8 cents in total).**
Same runner, tag `thing1024`. Pass = every case misses no more than today: knee <= 1, dig <= 4, scoot <= 1, all others 0.
Red head (a) 118/118 as today; red head (b) found on 118/118 (or equal to (a)), **and changed = found**.
Whole-figure Fill: found on every picture, and an automatic check on every output picture: **zero** pixels of the thing's old
colour still joined to the changed area (today that check fails on about 20 pictures: 14-16, 20-22, 25-27, 32-34, 37-39,
43-47); the hat stays black on all. The same check runs on all 13 cases, so "nothing left in the old colour" is a number.
`finishThing` must not change any case that has 0 missed today (compare output pictures before/after).
Log per run: card seconds, to confirm under 40 card-seconds (1 cent).

**Step 3 - the flip.** In the replay, flip (a) to "All of it" and (b) to "Only my paint": no new card job in `card-serve.log`,
answer within a few seconds, pictures as expected.

**Step 4 - Chrome, on the app copy,** before Arthur: the red-head clip (a) and (b), a hat-on-head case (paint the hat only,
then the head only), the whole-figure Fill (arm tips red, real counter moving), a sleeve, two separate things in one stroke, and one clip nobody has used yet. Box size checked on
frames far from his own (Part 6).

Things that count as failure even if the numbers pass: any new threshold added to make one clip pass; a second card run per edit.

---

## PART 6 - THE BLUE BOX DRAWN AT 2.72x

**Where the number comes from (checked):** `v1FixVersion.ts`, track branch of the find, about line 896:

```
grow = max(m.w / ownM.w, m.h / ownM.h);  scale = clamp(grow, 0.25, 6)   // sent when it differs from 1 by more than 0.12
```

`ownM` is the mask on his picture, `m` the mask on the other picture. It goes out as `places[..][4]`
(`v1AnimatorCore.ts` line 1941), becomes `pose[1]`, and `V1FixBar.tsx` line 1577 draws the box with `scale(pose[1])`.

**Why it is wrong (checked in the code):** it compares two masks of different kinds by their outer boxes.
1. On his picture the mask is **his mark**; its box is the box of his whole stroke, paper included (`thingOf` takes the box
   over every pixel under the stroke). On other pictures it is **Meta's mask** or `rideMark`'s result.
2. `rideMark`'s `place()` returns a padded **square** (side = the mark's diagonal + 3), not a tight box. For the thin line of
   case (a) (69 x 18 half-pixels) that square is 75 wide: 75 / 18 = 4.2 for a line that did not change at all.
3. A box is not steady: one stray speck of Meta's mask, or a thing that only turns (a bow), changes the box and not the size.
4. The page then applies that ratio to a **third** rectangle, the thing's box (`thingBox` = `recolor.box`, 192 x 184 here).

So the head did not grow; the code divided the box of one kind of mask by the box of another. **Which pair gave exactly 2.72
on which picture is not checked:** the masks of that run are not saved anywhere I could read. By the arithmetic above case (a)
should show about 4.2, so 2.72 most likely came from case (b): Meta's striped mask reaching onto something next to the head
(for example 215 half-pixels tall against his 79). The replay should print `ownM` and `m` sizes for one far picture to close this.

**The fix (part of the same change, about 10 lines):** the box size on a picture = the thing's size there against the
**thing's** size on his picture - same kind of mask on both sides (this falls out of Part 3: his picture now has the thing
too). Size = the thing's length along its own long axis, measured from the 2nd to the 98th percentile of its pixels. That does
not change when the thing turns, ignores specks, still grows when a thing breaks in two (the Nov 30 frisbee reason for this
line), and is 1.00 for a head that only bows. In "Only my paint" mode the size is `rideMark`'s own `s` (it already returns
it in `poses`), not a box ratio.

I believe this is a display fault only (the paint uses the mask, not the box) - **not checked**; step 4 looks at it.

---

## PART 7 - COST, TIME, RISK

- **Card:** about 0.025 cent a second (from `modal_app.py`). Today's measured jobs: 28-55 s wall including waking for 153-466
  pictures. The picker adds about 0.1 s. Following one object instead of two or three per pass saves card time (estimate
  10-25% of the tracking part; to be measured in step 2). So: same or cheaper, under 1 cent for clips up to about 250 pictures
  as today. Clips of 400+ pictures are already near or over 40 card-seconds today; this change does not fix that and does not
  make it worse.
- **Flip:** 0 cents, about 1-3 s on the Mac (`rideMark` reads the pictures locally).
- **Risk 1:** the model does not offer the right small thing (hat touching head, both black). Then the smallest holding
  candidate is head+hat. Step 1 shows this on the red-head picture before anything is paid for. If it happens: add the
  negative-click ask (clicks on his paint, one "not this" click on the candidate's far side) to 3a - same function, no new rule.
- **Risk 2:** "Only my paint" on a plain one-colour thing has nothing to hold on to (every place looks the same); `rideMark`
  then keeps its place inside the thing's box, as in case (a) today. Not worse than today; said here so nobody is surprised.
- **Risk 3:** one more control on screen. It is one small switch that only appears while a Multi-Frame change is open.

## The one-line answer

Stop asking Meta to follow his paint. Ask the model for the smallest real thing under his paint, follow that, and decide
"all of it or only my paint" afterwards where it is free and he can see and flip it. One rule replaces six, and the 3x number goes.
