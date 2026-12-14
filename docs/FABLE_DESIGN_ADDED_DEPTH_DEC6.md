# Fable design: added drawings that ride, hide and never switch (Dec 6, after Arthur's 13:13 review)

Read, measured and planned only. No app code, no card code, no deploy, no card run, no dev server. Arthur's goal is in
`docs/GOAL_MULTIFRAME_ARTHUR_DEC6.md` and is not reworded here. This is the design for items 2 and 3 of
`docs/FABLE_AUDIT_MF_REVIEW_DEC6.md` (added drawings + depth).

App copy: `/Users/arthurcarlin/Projects/diamond-review/hand-editor/`. Card: `/Users/arthurcarlin/Projects/diamond-review/sam-test/serve2.py`.
My scripts, sheets and request files: `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/depth/`.

---

## The simple answer

**Cause.** His glowing knee was never shown to Meta. The old body reader said where the knee is, and the drawing was pasted on top of
every one of the 171 pictures. Nothing asked "is the knee seen here?" and nothing stopped a jump to another joint.

**Design, one rule:** *a drawing is shown on a picture only where the thing it rides on is SEEN there, as Meta sees it, and it never
moves further in one picture than the thing it rides on allows.* Seen = Meta gives those pixels to the thing. Covered = Meta gives them
to another thing; that other thing is in front, and the drawing is cut by it. Not seen at all = the drawing is gone on that picture and
the picture is left exactly as it was. A jump is never followed: gone until it is back where it left.

**Measured on the card (7 runs, Dec 6 14:36, section "Card results"):** Meta cannot hold a knee on its own (1 or 2 pictures of
118 to 171, on all three clips). Meta holds the whole figure on every picture of all three clips, and the knee's ink is on Meta's
figure mask on 148 of 148 pictures where the knee is visible. Meta's ball covers the knee's place on exactly the 19 pictures where the
picture itself shows red there. So the design stands as written: Meta follows the figure and the ball; they give seen / covered / gone;
the place inside the figure comes from the reader Arthur already likes when the knee is visible.

---

## C. What I measured, free (no card, no Meta on the Mac)

### 1. His own clip, his own glowing knee (78c638d3 / f295a496, 171 pictures; v4 = before the drawing, v5 = with it)
Scripts `dot.py`, `m2.py`; sheets `knee-000.jpg`, `z1.jpg`.

| what | pictures |
|---|---|
| drawing pasted | 171 of 171 (never "gone") |
| it lies on the ball, 10% of it or more | 8: 22, 26, 27, 28, 29, 41, 46, 47 |
| it lies on the ball, 90% or more (floating) | 5: 26, 27, 28, 46, 47 |
| it lies on bare paper (under 5% ink under it) | 2: 4, 11 |
| it jumped to another joint | 3 to 9 (191 px in ONE picture, while he stands still; back by 161 px on 10) and 41 to 45 (46 px sideways) |
| wrong in some way | about 23 of 171 |

Two things that matter for the design (corrected with the card runs: I first read 8 and 9 as "ball at his feet"; Meta's ball mask
and the picture's own red both say the ball covers the knee's place there):
- On 5, 11, 42 and 43 the knee is visible and nothing covers it, but the reader had the drawing on another joint. So "never switch"
  cannot be done by depth alone. It needs its own rule (A4 below).
- On 10 the knee is seen but the ball covers the thigh right above it; the glow overlaps the ball's rim. So "in front" must be read
  right round the drawing, not only under its middle.

### 2. Boxing clip, gloves crossing (saved Meta runs: `scratchpad/one/box137-h-card.ndjson`, `box50-h-card.ndjson`, `loop78-card.ndjson`)
Script `occ.py`. His glove and the rival glove are in the same Meta run.
- Glove A in front on 19-21, 62-64, 98-100: A keeps its size (about 2,100 px), B shrinks to 886-1,003.
- Glove B in front on 41-44 and 79-84: B keeps its size, A shrinks to 594-1,480.
- The run that follows the OTHER glove (loop78) says the same five crossings the other way round. Two separate Meta runs agree.
- **Meta's score never said "gone" on any of these** (145 of 145 "there"), even with 28% of the glove seen, and once with 14 px left
  (score 0.85). So the score alone cannot hide a drawing. The SEEN part of the mask is the signal.

So for solid things Meta already gives depth: a pixel belongs to only one thing (`serve2.py:388-430`), and the thing behind is the one
that loses pixels.

### 3. Hammer clip (saved run `scratchpad/one/hammer-h-card.ndjson`, 208 pictures; sheet `ham.jpg`)
"There" on 208 of 208. On 130-132 the mask drops from about 2,600 px to 833-917: the black head runs into the black wreck and Meta keeps
only the handle. Black on black: the picture itself holds no depth there (the same finding as `throughLines.ts:1-7`, Dec 5).
A drawing on the handle stays; a drawing on the head needs the rule for "pixels Meta gives to nobody" (B3 below).

### 4. Recolour painted the net (same clip, v2 -> v3, all 171 pictures)
Dark line pixels that the recolour turned red: usually about 1,100 per picture (the ball's own outline); on 127-134 it is
2,250 to 3,445. About 1,100 to 2,300 net pixels were painted red on each of those 8 pictures.

### 5. What earlier measurements say about Meta and a part with no line round it
- Dec 4, a knee-sized mark on a stick leg (`scratchpad/knee-scores.txt`): "found on 82 of 201", the score fell from 8.3 to under 0
  after 20 pictures. (An older model setting, not today's card.)
- Dec 5, the all-black hammer handle (`partInThing.ts:1-9`): "Meta cannot follow a part that has no line round it".
- Dec 5, leg over hammer (`throughLines.ts:1-7`): followed as a rival next to the figure, Meta still gave the crossing pixels to the hammer.
No saved Meta run exists for a limb of a stick figure on today's card. That is the missing measurement.

---

## A. The anchor: what the drawing rides on

**A1. The anchor is Meta's own pick under the drawing.** The drawing's footprint on ink is the stroke; the one path's PICK answers
(`serve2.py:88-112 levels`, `:258-270 whole_of`). No new rule:
- the pick stands on its own (a glove, a ball, a head, a hat): that thing is the anchor;
- the pick has no line round it (a knee on a figure, a spot on a handle): `whole_of` already climbs to the thing Meta can hold (the
  figure, the hammer). That is the anchor, and the knee is the drawing's PLACE in it.
Twins are rivals exactly as for the glove (`twins`, `rivals_off`, the change-places rule at `serve2.py:404-421`). Nothing is added there.

**A2. The footing.** On his picture: the anchor's pixels under the drawing and within one drawing-size round it. This is what must be
seen for the drawing to be shown. (For the knee: the bend and a short piece of thigh and shin.)

**A3. Where the drawing goes on each picture.**
- Anchor = the pick itself: from Meta's mask alone. Middle + long-axis turn (`trackServer.ts:958 addedPose`, `samTrack.ts:135 posePlaces`),
  size from the mask, and squashed across when it turns in 3D (`wide`, already carried by `route.ts:155`). Size and turn are only read
  on pictures where the anchor is whole (nothing of Meta touches it); on a covered picture the last whole reading is kept, so a
  half-hidden glove does not shrink its drawing.
- Anchor is bigger than the pick: the place INSIDE Meta's thing. For a figure the reader that Arthur likes when the knee is visible
  (`bodyGuide.ts`); for anything else `rideMark` (`samTrack.ts:191`), which already says "not sure" instead of guessing. Both are
  fenced by Meta: a place whose footing is not on Meta's anchor is not believed (A5).

**A4. Never switches (the jump on 3-9 and 41-45). CHANGED after the offline try on the card's masks (Dec 6 14:45).**
The first idea ("its place, carried by the anchor's move, must touch its place on the picture before") was tried on his clip and is
wrong for fast limbs: while he runs, the knee moves up to 18 half-pixels a picture against the figure's middle, and the jump to the
other joint on 41 was only 23. No step bar separates them (it called 121 of 171 "gone"). What does separate them: every wrong stretch
on his clip starts on a picture where the footing is not on Meta's figure. So the rule is:
- the footing = Meta's anchor pixels within two thirds of the drawing's size of its middle;
- GONE when under half of the footing is there, or when the drawing leaves by more than twice its size while the place it left is
  covered;
- BACK only where it left (carried by the anchor's own move), with its footing seen, two pictures in a row. What the reader says in
  between is not used. A place he set himself is a fact and starts again there.
It only takes pictures away; it never moves a place. Tried offline with the card's real masks (`depth/src/try.mjs`, `try2.mjs`):
- his clip, his real places: gone on 21 (3-11, 22, 26-29, 41-47); wrong pictures still shown 0; right pictures taken away 0;
  covered pictures score 0.00 to 0.38, right ones 0.54 and up (two at 0.54 and 0.57): the gap to the half bar is thin there;
- boxing, a mark on his glove (145): gone on 0, lowest share 0.88; spin, a mark on the head and a hat on its top (118): gone on 0,
  lowest 0.98 and 0.95; hammer (208): gone on 0, lowest 0.83. (Solid things ride on Meta's own mask; nothing is taken away.)

**A5. Gone.** On a picture the drawing is not drawn, and the picture stays byte for byte as it was, when
- Meta says the anchor is not there (score 0 or less), or
- less than half of the footing is seen (B below), or
- the chain of A4 is broken.
Rows stay `[picture, dx, dy, turn, size]` with size 0 for gone, the form the page already shows as a grey frame.

**3D turns, said plainly.** While the anchor turns, the drawing turns and squashes with Meta's mask. When the anchor turns so far that
the drawing's own side faces away (a badge on the far side of a spinning head), a mask cannot know it. This design does not solve that.
His rub on those pictures is the fact. It is listed in the proof drill, not hidden.

---

## B. Depth: what is in front of the anchor

One question per footing pixel on each picture, answered in this order:

1. **Meta gives it to the anchor: seen.**
2. **Meta gives it to another thing: covered, and that thing is in front.** The drawing's pixels inside that thing's mask are not drawn.
   (Boxing: measured, both runs agree.)
3. **Meta gives it to nobody** (a thin line under Meta's grain, or black running into black): the picture decides for that pixel only.
   It still shows the anchor's own ink as on his picture: seen (the hammer head in front of the wreck keeps its drawing; two black legs
   crossing keep it too, there is no depth in the picture). It shows something else (red over a black knee): covered by a thing Meta
   was not following yet.

**Naming the thing in front (case 3, covered).** On the first picture of such a stretch Meta is asked what is there: an ordinary PICK
with the covered footing pixels as the stroke (single picture, Meta's surest answer that is not the anchor). That thing is then followed
like any thing (the ball: Meta held it on 171 of 171 in his session), so its edge is Meta's steady pixel outline on every picture and
the cut does not flash. From then on it is case 2. At most 2 such things per drawing. If Meta gives no thing there, the drawing is
hidden on the pictures where over half the footing is covered, and shown whole on the others. Hidden is the safe side: never floating.

**When is a touching thing behind, not in front?** When the footing is fully seen and none of the anchor round the drawing is covered by
it, the thing is behind (or beside) and the drawing is drawn on top, as today. (Picture 10: the thigh inside the footing is covered by
the ball, so the ball is in front and the glow's top is cut by the ball's edge.)

**Why this way and not "the mask shrinking".** Shrinking says something is in front but not where its edge is, so a glow that is wider
than the leg could not be cut right. Two Meta masks give the edge to the pixel, and Meta's own rule decides each pixel.
No colour rule is laid over a pixel Meta has claimed.

**The same rule for recolour and take-off (the net over his ball).**
- A solid thing in front (a hand, the other glove): already right, Meta does not give those pixels to his thing.
- A thin thing in front (net lines, a leg line): Meta's mask runs through it. The rule that exists and was measured on Dec 5 is
  `throughLines.ts` ("a line that goes in on one side and comes out on the other is not his thing"; a ball's own seams end at its rim
  and are not touched). Today it only runs when he ticks "behind" (`thingTrack.ts:93`). New default, learned from his own picture: if
  no line runs through his thing on HIS picture, then a line that runs through it on another picture is something in front, and it is
  left alone. If a line already runs through it on his picture, nothing changes and the tick decides as today.
  The same through-lines over the footing also cut an added drawing.

---

## D. The build plan: one fix at a time, each behind a switch

The frozen tracking guard (`hand-editor/tools/mf-exam/guard`, 12 baselines) must print IDENTICAL after every step.
Steps 1-3 change no card code, so the masks cannot move; the guard is still run each time.

**Step 0. Measure (card runs below, about 2-3 card minutes).** No code. Decides A1's two cases with numbers.

**Step 1. Seen, gone and never-switch for riding drawings.** Switch `MF_RIDE=meta` (off = today's code, untouched).
- New small file `src/lib/multiFrame/rideSeen.ts`: footing, seen share, the chain of A4. Input: places + Meta's anchor masks. Output: places.
- One call in `ridePlaces` (`src/lib/ai/v1Animator/v1FixVersion.ts` about 833-846), after the places are known and before they are
  returned. The anchor masks come from the call that exists (`samAsk(..., whole = true)`, as `samPlaces` at about 800 does). One card
  job of 7-25 card seconds.
- Not touched: the hat / head helper (a drawing surely on his head, approved on the spin clip), `smoothPlaces`, the page.
- No silent fallback: if Meta does not answer, the page is told (the `noAnswer` form that exists), never a paste on every picture.

**Step 2. Depth for riding drawings.** Switch `MF_DEPTH=1`.
- `rideSeen.ts`: the three-case question, the PICK for the thing in front (an ordinary request, no card change), the hide mask per picture.
- The cut goes through the one door that exists: `shown` at `v1FixVersion.ts` about 1181-1187 (where `behindHim` already cuts a drawing).
  The hide masks are kept on the server with `keep()` under version + drawing box + his picture, and built again from the same
  request when lost. If they cannot be had at put time, the put says so; it never pastes uncut.
- Card seconds are logged per edit. If two follows go over the 40 card-second bar on long clips, the thing in front goes into the SAME
  run as one more object (a card change behind `SAM_ALSO`, guard identical when not sent). Not built unless the log shows it is needed.

**Step 3. Thin things in front for recolour and take-off.** Switch `MF_FRONT=1`.
- `src/lib/multiFrame/thingTrack.ts` about 90-93: through-lines on by default under the "learned from his picture" condition.
  `putThing.ts` is not touched.
- Gate: the exam's put numbers (pixels outside the thing may not rise on any case; 86f34089 k1 net pixels changed = 0);
  pictures with no through-line come out byte for byte as today (`throughLines` hands back the same mask).

**Step 4. Proof in the app copy (PM click-through, counted with `dot.py` / `m2.py`).**
- His clip, his steps: glow on the knee, find, slide through all 171, put. Pass: drawing pixels on the ball = 0 on every picture;
  jumps = 0; on bare paper = 0; on the roughly 148 pictures that were right today it is within 3 px of today's place (what he liked
  does not get worse); gone only where the knee is covered or the legs are one line.
- Boxing: a mark on one glove. Pass: never on the other glove (145 of 145); cut by the other glove on 41-44 and 79-84; whole on 19-21,
  62-64, 98-100.
- Hammer: a mark on the handle (208 of 208) and one on the head (kept on 130-132).
- Spin + hat: the hat rides exactly as today (118 of 118, same pixels with the switches on).
- Net: recolour the ball again; dark pixels made red on 127-134 fall to the clip's usual number.
- A 3D drill (a mark on the spinning head's side) is run and reported as it is.

---

## Card results (main ran the 7 requests on the build card, 9.7 to 15.8 card seconds each)

Outputs: scratchpad `depth/out/<name>-card.ndjson`. Scripts: `own.py` (who owns the knee's pixels), numbers in `own.json`.

**1. Can Meta hold the knee on its own? No, on all three clips.**

| clip | Meta's smallest level at the knee | followed as it is |
|---|---|---|
| his basketball clip, 171 | 79 px (sure 0.75) | there on 2 of 171 |
| boxing, 145 | 81 px (sure 0.78) | there on 1 of 145 |
| spin, 118 | 123 px (sure 0.55) | there on 1 of 118 |

Meta says "not there" almost at once. It does not jump to the other knee; it lets go. So a joint is never the anchor.

**2. What does the default pick hold? The whole figure, every picture.**

| clip | Meta's levels at the knee (half-size px, how sure) | followed | there |
|---|---|---|---|
| basketball | 79 (0.75), 83, 97, 841, 870, **3,823 (0.55)**, 6,121, 6,422, 8,282 | 3,823 | 171 of 171, size 2,870 to 4,025 |
| boxing | 81 (0.78), 101, 109, 726, 2,862, 4,871, **10,945 (0.09)**, 13,567 | 10,945 | 145 of 145, size 9,180 to 11,449 |
| spin | 123, 152 (0.74), 2,518, 3,174, 5,433, **6,919 (0.72)**, 13,641 | 6,919 | 118 of 118, size 6,226 to 7,669 |

No leg level exists that Meta is sure of (841 / 870 at 0.15 / 0.48; 726 at 0.68; 2,518 at 0.39), so "the leg with the other leg as its
rival" is not available either. The anchor for a joint is the figure.

**A warning for the other builders.** Meta is NOT sure of the figure as a thing (0.55, 0.09, 0.72). If `SAM_SURE=0.8` goes on,
`whole_of` stops climbing and a knee pick would be followed as the 79 px patch: 2 of 171. The anchor ask for a riding drawing must keep
climbing to the thing Meta can hold whatever SURE is (a request field, read as `req.get("sure", SURE)`; not sent = today's bytes).

**3. Who owns the knee's pixels, picture by picture (his clip; figure run + ball run).**
- The 148 pictures where the knee is visible: Meta gives the knee's ink (within 28 px) to the figure. Lowest share 0.73, middle 1.00,
  under half on 0 pictures. Thin legs are not patchy in Meta's mask. No false "gone".
- Meta's ball covers part of the drawing's place on 19 pictures: 3, 4, 6, 7, 8, 9, 10, 22, 25, 26, 27, 28, 29, 40, 41, 44, 45, 46, 47.
  The picture's own red is in the drawing's place on the same 19 pictures, and on no other. (My free count from the pasted drawing
  had only 8 of them, because on the others the reader had already moved the drawing somewhere else.)
- By the rule: gone (over half covered) on 14: 3, 4, 7, 8, 9, 22, 26, 27, 28, 29, 41, 45, 46, 47. Cut by the ball's edge on 5:
  6, 10, 25, 40, 44. Shown whole on the other 152.
- Meta's ball against the picture's red: 89% to 91% agreement at the worst picture (the half-size edge).
- **One thing to settle in the build:** the figure run and the ball run are two separate runs, so both claim some pixels: up to 612
  (full size) on 99 pictures. In one run Meta's own "a pixel belongs to only one" rule would decide. With two runs, a pixel both claim
  is decided by rule B3 (does the picture still show the anchor's ink there). That is the only place the picture is asked.
- The ball was held on 171 of 171 (1,496 to 2,310 px, sure 0.97 at the pick).

**4. What it changes in the design.** Nothing in the rule. It fixes the choices:
- A1: for a joint the anchor is always the figure (measured, 3 clips). The first case of A3 is for things with their own outline only.
- A4 is needed (pictures 5, 11, 42, 43) and is separate from depth.
- B3 ("Meta gives it to nobody") is hardly used on thin legs (lowest share 0.73); it stays for black on black (hammer head) and for
  pixels two runs both claim.

## Final build order (after Arthur's OK; one at a time, guard IDENTICAL after each)

1. **Step 1, `MF_RIDE=meta`: seen, gone, never-switch.** App only (`rideSeen.ts` + one call in `ridePlaces`), plus the one-line request
   field so the anchor climbs whatever SURE is. Proof on his clip: jumps 0 (3-9 and 41-45 fixed), bare paper 0, the 148 right pictures
   within 3 px of today. One card job per drawing (measured 9.7 to 15.8 card seconds).
2. **Step 2, `MF_DEPTH=1`: the thing in front.** A second ordinary run for the ball, the cut through the `shown` door. Proof: drawing
   pixels on the ball 0 on all 171; gone on the 14, cut on the 5, whole on 152 (list above). Two runs = about 20 to 30 card seconds,
   under the 40 bar on these clips; `SAM_ALSO` (one run, Meta's own only-one rule) only if the log on long clips says so.
3. **Step 3, `MF_FRONT=1`: thin things in front for recolour and take-off** (the net). Separate from 1 and 2, can be built by another
   builder at the same time (only `thingTrack.ts` 90-93).
4. **Step 4: the app-copy proof drills** of section D, counted with the same scripts.

## The card runs (done)


Request files, in the form `guard-door.mjs` reads, are in
`/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/depth/requests/`.
Run each as `node guard-door.mjs <request.json> <out.ndjson>` on the build door, and keep the card's log lines (the PICK line lists
Meta's levels and how sure it is).

| file | clip, picture | what it asks |
|---|---|---|
| `depth-knee-ball55.json` | his basketball clip v4, 55 | the knee, exactly his drawing's footprint; default pick (what `whole_of` follows) |
| `depth-knee-ball55-l0.json` | same | the same, Meta's SMALLEST level followed as it is (`level 0`, `parent false`) |
| `depth-ball55.json` | same | the ball (the thing in front) on all 171 |
| `depth-knee-box137.json`, `-l0.json` | boxing, 137 | his front knee: default, and smallest level |
| `depth-knee-spin60.json`, `-l0.json` | spin, 60 | his left knee: default, and smallest level |

What each answer decides:
- **Smallest level holds the knee / leg** (there and on the right leg on every picture where the knee is visible; on no picture on the
  other leg or an arm; smaller or gone on 26-28 and 46-47): the knee is a thing for Meta, A3's first case is used for it.
- **It does not** (expected from section C5): the default run must hold the whole figure on every picture, and the footing must be on
  Meta's figure mask on the pictures where the knee is visible. If thin legs are patchy in Meta's mask, case B3 carries them, and the
  numbers say how often.
- **Ball run + figure run together**: on each picture, are the footing pixels the figure's, the ball's, or nobody's? That is the whole
  depth rule, checked against my free count (covered on 22, 25-29, 40-41, 46-47) before a line of code is written.
The hammer and the boxing gloves need no new run; the saved runs were enough.
