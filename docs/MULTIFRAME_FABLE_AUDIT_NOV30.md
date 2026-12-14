# Multi-Frame: root-cause audit (Fable, Nov 30, 18:05)

Phase 1 only: what the root problem is, the proof, and how it could be solved. No app code was changed.
Everything marked MEASURED I ran myself on your real frames and looked at with my own eyes. Everything marked NOT PROVEN is a guess.

## 1. THE ROOT PROBLEM in plain words

1. Multi-Frame does not know what a THING is. It only knows patches of colour. A dragon's tail is not a patch of colour: it is the same green as the dragon, with no line between tail and body. So "the tail" exists only in your head and in your brush stroke.
2. It throws your brush stroke away. It swaps your stroke for "the colour patches under it". When your thing is only a part of a patch, it keeps almost nothing (measured: 5% of what you painted).
3. It follows by copying its own last guess. Frame 41 is guessed from frame 40, frame 42 from frame 41. A small mistake is never checked against anything fixed, so it grows until the thing is lost or it slides onto the wrong thing.
4. A box drag teaches it almost nothing. A drag is saved as "move by this much". Then the same guessing starts again from there. Nothing says "that other thing was WRONG, never pick it again".
5. Nobody checked whether it was RIGHT. The exam counts frames ("found on 171 of 186"). It does not look at whether the red is on the tail or on the hip. So each fix was tuned on one animation and broke another without anyone seeing.

Your colour idea is correct, but it is a symptom. Colour is the only thing the system has, and for a part of a same-coloured body, colour says nothing. The deeper cause is points 1 to 5.

## 2. The root problem, technically

There are four roots. R1 and R2 are about what the system knows. R3 is about how it learns. R4 is about how we worked.

### R1. A "thing" is a bag of pixels chosen by colour pieces. It has no structure, and the stroke is discarded.

- `pieceTrack.ts` `thingOnOwn()` turns his stroke into a mask by keeping whole pieces of `segment()`. A piece is kept only if the stroke covers at least 25% of it (50% for big pieces) and 60% of the piece lies near the stroke. Tiny pieces (12 px or less) are handled separately.
- So there are only two possible answers for a stroke on a part of a bigger same-colour thing: take the whole piece (the whole dragon), or drop it. The answer "the part of this piece that he painted" does not exist in the code. That is exactly what he told us.
- The data type is `HalfMask` (a box and a bit per pixel). Nothing records what the thing is joined to, where on the body it sits, which tip it ends in, or what must never be taken. Hand versus foot, tail versus hip, left glove versus right glove cannot be expressed.
- The only system that has structure is `inkPart.ts` (distance along the ink from the figure's middle, the part is a branch past a cut). It is the only part follower that worked by eye (handshake feet, 270 of 271). That is not a coincidence.

### R2. Following is a one-way chain of guesses with no anchor and no whole-clip decision.

- `flowTrack.ts` `trackThingFlow()` steps outward from his frame. Each step calls `stepFlow(A, maskA, B)`, where `maskA` is the previous step's output. After every accepted frame: `d.A = B; d.MA = got`. His own frame is never compared again, except as colour counts (`remember()`, a 12x12x12 histogram).
- Inside a flat-colour thing there is nothing to match. `stepFlow` only matches 8x8 blocks with texture (`tex >= 600`). Flat blocks copy their neighbours' motion. So the motion of a flat tail is invented from its outline blocks, and the cut between tail and body (no outline there) is carried by nothing at all.
- The edge is then reset by a colour vote place by place (`lf`/`lb` cells). A colour that both sides have gives weight 0, and "the carried shape decides". For a same-colour part, that is every pixel on the border that matters.
- The result on a thin, fast part: it shrinks a little every frame and never regrows, or it slides onto the body. Both are the same thing: errors pile up because nothing pins the chain.
- Decisions are made per frame, greedily, by about 180 hard-coded numbers in `flowTrack.ts` and about 240 in `pieceTrack.ts` (counted comparisons with constants). There is no step that looks at the whole clip and asks "which story is consistent from start to end".
- When the chain breaks, the re-find (`findByMakeup`) is by colour make-up only, and only for things with "their own colours". A part of a body never has its own colours, so it is never found again.

### R3. Learning is not learning. A drag restarts the same chain.

- `trackServer.ts` `trackFromBox()` receives `{picture, dx, dy}`. That is two numbers. It then looks for something "made like the thing" near the box (`findByMakeup`), or slides his frame's shape there, and runs `trackThingFlow` again from that frame.
- The "memory" it updates is `remember()`: it adds more colour counts. It only grows. If he corrects onto a spot with slightly other colours, more colours become "known", and the checks `looksLike` and `rimLike` get looser. This is why guiding it made it worse.
- Nothing stores a NO. The wrong pick's pixels are never marked as forbidden, so the next run can pick them again.
- Corrections live in a process `Map` (`corrections`, at most 4 things) and in a file that is replayed (`restoreDrags`). The base track is cached in `kept` (2 slots, keyed by the seed only, not by the drags). `correctedMask()` uses a correction only inside the frame range of that drag, and picks the nearest drag by frame number. Outside that range the old wrong track is used again. That is the "box teleports back" he saw.
- `makeFixVersion` (the put-on) asks `trackOn` and `correctedMask` again on its own (v1FixVersion.ts lines 915 to 943). The boxes he saw and the pixels that get changed come from two computations that can disagree.

### R4. The system was judged by counts and built as many separate ways.

- The exam (`exam.sh`, `base1730.txt`) prints "found on N of M". Horse passes with 1 of 259 and ninja with 1 of 293, because "left alone" counts as fine. The exam's strokes are rectangles, not a child's brush strokes. No test compares the changed pixels to the pixels that should have changed.
- There are about eight separate ways, each added for one failing animation: `teachFromBox`, `shapeRecipe`, `areaRecipe`, `growRecipe`, `pieceRecipe` (the brain), `inkPart`, `followLook`, `greyThing`, plus the hue recipe and the paste of his patch (`op.cover`) in `v1FixVersion.ts`. Which way runs is chosen by small tests on his stroke (`pieceRecipe`: "more ink than colour", "sn < 40"). A stroke that lands on the other side of one of those tests gets a completely different system.
- With no truth to measure against, every round moved thresholds for the animation on screen. That is the whack-a-mole of the last four days.

## 3. EVIDENCE

All on the green dragon (`a9cd6d9b.../3cd8503b.../v2`), one frame or a short range at a time, with the app's own code imported read-only.

**E1. The tail has no border with the body. MEASURED, looked at.**
Picture: `docs/multiframe-audit-1-tail-has-no-border-nov30.jpg` (top: frame 40, bottom: how big the colour step is at each pixel).
The outline round the dragon is strong and almost closed. Between tail and hip there is no line at all. The tail is an open tube into the body. No colour rule, palette, flood fill or outline rule can find a border that is not drawn.

**E2. On his own frame the system keeps 5% of his stroke. MEASURED.**
Picture: `docs/multiframe-audit-3-his-stroke-thrown-away-nov30.png` (left: my tail stroke in blue, what `thingOnOwn` kept in red; right: the app's pieces).
- Stroke on the tail: 3541 half-pixels.
- 86% of the stroke lies on ONE piece of 21,490 px. By eye that piece is the whole dragon body, cleanly separate from grass and bush.
- The stroke covers 14.1% of that piece. The rule needs 25%. The piece is dropped.
- `thingOnOwn` keeps 184 px (5.2%): a few specks at the outline.
So on this frame the segmenter did know "the dragon". The failure is that the code cannot say "this part of it".
Also measured: `segment()` cut this one frame into 37,382 pieces; 7.2% of all pixels are in pieces of 12 px or less. "Flat pieces" is only true for the big pieces.

**E3. Today's brain on the tail. MEASURED, looked at.**
Picture: `docs/multiframe-audit-2-today-tail-lost-nov30.png` (frames 40, 60, 80, 84, 88, 96).
With that stroke: found on 6 frames, lost from frame 46. Only red specks on frame 40, nothing after. This is "not on learning, not on scanning, not on editing what I want" in one picture.

**E4. A 20-minute prototype of the missing idea. MEASURED, looked at. Not a solution yet.**
Picture: `docs/multiframe-audit-4-prototype-part-of-whole-nov30.png` (frames 40, 60, 80, 86, 88; red = tail, blue = the whole piece).
Idea: the thing is "a place on the whole". The whole = the piece his stroke lies on. The part = everything within the same distance along the body from the same tip (the tail tip).
- On frames 40, 60, 80, 86 and 88 the red is on the tail, cut at the same place, never on the hip. On 86 and 88 the wing lies over part of the tail and the cut still holds.
- It answered on 14 of the 31 frames I stepped through (every second frame, 40 to 100). On the other 17 it said "tip not seen" and changed nothing.
- Why it stopped: on 48 to 56 and 84 the folded wing covers the tail root. After 88 the dragon takes off and my naive "which piece is the whole dragon" picker lost it. That picker was 5 lines. The brain already follows the whole dragon on 186 of 186 (your exam), so the weak link in the prototype is the part the app already has.
- Honest limits seen: the cut is a straight front, not his exact stroke edge. NOT PROVEN: frames 89 to 185, other animations, speed.

**E5. Code reading (no run needed).** The points in section 2 are read directly from `flowTrack.ts` (`stepFlow`, `trackThingFlow`, `remember`, `looksLike`), `pieceTrack.ts` (`segment`, `thingOnOwn`, `applyTracked`), `trackServer.ts` (`kept`, `corrections`, `trackFromBox`, `correctedMask`, `restoreDrags`), `teachFromBox.ts` (`pieceRecipe`) and `v1FixVersion.ts` (lines 726 to 750 and 862 to 960).

**E6. The exam.** `scratchpad/exam/base1730.txt`: horse "found on 1/259", ninja "found on 1/293", both listed with the others as the baseline. Counts, no correctness.

What I did not measure: the other four animations with the tracker (I only looked at one frame of each), speed of anything new, the real app path.

## 4. Why each past approach failed, traced to the roots

| Approach | What happened | Root |
|---|---|---|
| Colour rules per thing (hue cells) | Bushes recoloured with the dragon | R1: a thing was "all pixels of these colours". No whole, no place. |
| Line-shape fitting | Spread over 263 frames, bit the head | R1 + R2: a shape with no identity, matched frame by frame with no clip-wide check. |
| Piece map | Pole glued to sky, drift | R1: the thing must be whole pieces. R2: chain. |
| Motion brain + checks | Best so far, fails on parts and thin things | R2: flat interiors carry no motion, the border is decided by colour, the chain is never pinned. The checks (`looksLike`, `rimLike`) are colour again. |
| "Everything in the box" erase | Cut a strip out of both figures on 272 frames | R1: a box is not a thing. R4: shipped without a truth check. |
| Today 1: join neighbouring pieces | Leaked into grass | R1: tried to find the whole by colour from below. The whole was already one piece (E2). |
| Today 2: outline flood | Leaked through the soft wing | R1: border by colour step. Any one gap leaks. |
| Today 3: colour palette | Dragon greens = grass greens | R1: colour pooled over the picture says nothing about place. |
| Today 4: inside the outline per frame | Tail interior joined grass | Same as 2, and R2: each frame alone. |
| Today 5: velocity reach | No help | R2: the problem is not how far it looks. A flat tail has nothing to match. |
| Today 6: pixel-by-pixel follow | Tail shrank 406 to 81 px at the wing frames, never regrew | R2 in its purest form: a chain can only lose pixels it is unsure of. Nothing fixed says how big the tail is. |
| Today 7: known again by look (template) | 171 of 186 "found", on the hip and wing | R1: a flat green patch looks like any other flat green patch. R4: the count said success. |
| Today 8: motion difference | Only moving edges differ | R2: flat interiors do not show motion. |

All eight of today's attempts asked the same question: "where is the border of the tail in the pixels?" E1 shows there is none. The border is at "this far along the body from the tail tip". That is a question about the dragon's shape, not about colour.

## 5. What CAN and CANNOT be solved with pure pixel math

**Can (my judgement; proven only where marked):**
- Which pixels he means on HIS frame: take his stroke as the truth, cut to the whole thing it lies on. This is simple and exact. (E2 shows the pieces are there.)
- Following a whole thing that stands out from what is round it. The brain already does this on most of your tests.
- Following a part that STICKS OUT of the whole: tail, arm, leg, head, horn, wing, a held thing. By its place along the body from its tip. (E4 on 14 frames; `inkPart` on the handshake. NOT PROVEN beyond those.)
- Knowing when it does not know. A tip that is not seen, a whole that changed size, a track that disagrees coming from the left and from the right: all can be measured.
- Learning from a drag as a hard fact: "on this frame the thing is HERE and that other candidate is NOT it".
- Edits made from the frame's own pixels. `applyTracked` already does this. Its quality depends almost fully on the mask being right.

**Cannot, honestly:**
- Read his mind from a quick scribble. A scribble on the dragon can mean the tail, the dragon, or the scale under the brush. Pixel math cannot know. The stroke must be the answer: what he covers is the thing. A quick dab can only mean "the whole piece".
- See a part that is hidden behind something of the same colour (tail root under the green wing). The honest answer on those frames is: change the part that is visible, or leave the frame and show it grey.
- Follow a place INSIDE a flat area that has no line and no tip (a spot in the middle of the belly). It can be estimated from the body's shape, not known.
- Tell two identical things apart every time when they cross or swap (two black hands). A whole-clip check makes it rare. A drag fixes the rest.
- Handle H3's morphs: a thing that melts into another, or a limb that appears from nothing. It can be flagged as "not sure". It cannot be understood.
- Rebuild what was behind a removed thing if that place is never seen in any frame. It can only be filled smoothly.
- "Any animation, never wrong, zero drags." No pixel-math system does this. The teams that built the best non-AI tools for this exact job needed corrections from the user every few frames. What is reachable: right on most frames, grey instead of wrong on the rest, and one drag fixes a whole stretch for good.

The closest honest goal: **never silently wrong**. One limit stays even there: a clean change on the wrong look-alike (the other black hand) cannot be caught by any pixel check. Only the whole-clip decision and his drag protect against that.

## 6. Solution directions

### A. "A thing is a place on a whole" (one model, one decision, pinned by him)

What:
1. His stroke is the thing on his frame. Exactly his pixels, cut to the whole it lies on.
2. The whole is followed by today's brain (kept as is).
3. The part is stored as a place on the whole: which tip, how far along the body, how wide. On each frame the part is rebuilt from that frame's own whole. This is `inkPart`'s idea made general for filled shapes. A thing that is a whole on its own skips this step.
4. One decision over the whole clip, not frame by frame: followed from his frame and from every frame he fixed, both ways, and where the two runs disagree the frame is "not sure".
5. A drag is a pin: "here on this frame", plus "not that" for what was picked before. Pins are saved with the animation. Boxes, preview and put-on all read ONE saved answer.
6. One path. The old ways are unplugged for AI frames once the bench shows A is at least as good on each of their cases.

Needs: a truth bench first (see proof), the part layer, the pins, wiring one answer into boxes and put-on.
Proof before Arthur sees it:
- A bench where the right answer is known pixel by pixel: things pasted onto his real clips (so truth is exact), plus about 100 frames on 5 real clips where the PM marks the right pixels by hand.
- Scores: pixels changed outside the thing (must be 0), wrong pick (must be 0), frames grey, drags needed, seconds.
- Every sheet is looked at by eye. A count alone never passes.
- The same bench is run on today's code first, so we see honestly whether A is better.
Time: 2 hours for a go/no-go prototype on 5 clips (dragon tail, horse leg, ninja hand, frisbee, handshake foot), judged by eye. If it passes: about 2 working days for the build with the bench. NOT PROVEN until the prototype runs.
Risk: parts that do not stick out, and frames where the whole merges with something of its colour. Those go grey, and the bench will say how many.

### B. "He shows it twice" (keyframes, the math only fills in between)

What: he marks the thing on his frame. The app shows its boxes. Where a box is wrong he does not drag a box, he paints the thing again on that frame (one more stroke). The app only ever fills in BETWEEN two frames he marked, pinned at both ends, so drift is impossible by design: the error is zero at both ends and largest in the middle, where the app shows grey if the two sides disagree.
Needs: much less new math than A (the brain between two pins, plus the agreement check). More of his time on hard animations: maybe 3 to 6 marks on something like the dragon tail.
Proof: same bench as A.
Time: about 1 working day.
Honest: this is the most reliable and the least "smart". It does not meet "learns from 1 or 2 box drags" on hard cases. It is the safe floor.

### C. Keep the brain and add more checks (what we did for 4 days)

What: more rules on `stepFlow`, more ways.
Proof: none possible without the bench, and with the bench it is direction A's first step anyway.
Time: endless.
Honest: this cannot reach the goal. E1 and E2 show the missing thing is not a threshold.

## 7. Recommendation

Do A, with B's rule built in: every answer is pinned by what he showed, from both sides, and "not sure" is grey.

In this order:
1. Bench with known truth, and score today's code on it (about 3 hours). Without this, nothing else can be trusted.
2. The 2-hour prototype of "place on the whole" on 5 clips, judged by eye. If it fails by eye on stick-out parts, stop and take B. I do not expect that, but I have only seen it on 14 dragon frames.
3. Build A as one path with one saved answer.

What I am sure of: roots R1 to R4 are real and are in the code today. What I am not sure of: how many frames A leaves grey on your hardest animations. Step 2 answers that before any long build.

## 8. REPEATED FAILURES

Each kind of failure that came back three times or more, from the memory notes and the meeting plans. "Root" refers to R1 to R4 in section 2.

| # | Failure | When it came back | Root cause in the code | Root | What must be true in the new design | How we test it cannot come back |
|---|---|---|---|---|---|---|
| 1 | Does not learn from a box drag. Same mistake again, box drifts or teleports after he taught it. | Nov 29 (refine), Nov 30 09:34 ("guiding makes it mad"), Nov 30 council, today | `trackFromBox` gets only dx, dy. `remember()` only adds colours, never a NO. `correctedMask` applies a drag only inside its own frame range and falls back to the old track outside it. | R3 | A drag is a pin (here) plus a forbid (not that). Pins hold for the whole clip until the next pin. A pin can never make another frame worse. | Learn exam: a planted look-alike the tracker really drifts onto. After one drag: 0 wrong frames between pins, and the forbidden pick is never chosen on any frame. |
| 2 | Learning lost after a restart, and put-on uses a stale track. | Nov 30 09:54 ("server forgot a correction"), council step 2, Meeting 4 point 13 | `kept` cache: 2 slots, keyed by the seed, not by the drags. `corrections` is in memory (4 things). `restoreDrags` replays by running the tracker again. `makeFixVersion` computes its own answer (lines 915 to 943). | R3 | ONE saved answer per thing (masks per frame), keyed by stroke plus pins, on disk. Boxes, preview and put-on read that file. Put-on never tracks. | Hash test: boxes shown = pixels changed, on every frame. Kill the test process between find and put-on: same hashes. |
| 3 | Edits the WRONG thing: rider's leg (horse), bushes with the dragon, the head (ninja), the other figure, grass with the tail, a strip of both figures' legs. | Nov 28 (hue), Nov 29 (line shape), Nov 30 10:30 (horse), 12:20 (strip), 17:41 (hip instead of tail) | A thing is a colour bag or whole pieces (`thingOnOwn`, hue cells, `findByMakeup`). Checks are colour too (`looksLike`). A box was once treated as the thing (`wholeBox`). | R1 | The thing is his stroke on a whole, with a place. A pixel is changed only if it is in the solved mask. A candidate that fails the place test is not taken, however alike its colour. | Bench score "pixels changed outside the truth" = 0 on pasted cases and on the 100 hand-marked frames. Planted look-alike in every bench scene. |
| 4 | Does not know WHERE or WHEN it is: a thing on 3 frames treated as on about 100, boxes on frames where it is not, "left unchanged" where it is. | Nov 28 ("couldn't see it"), Nov 30 09:34 (extra hand), 09:54, 11:06 | Presence is decided per frame by the chain staying alive plus colour re-find (`canBeHere`). No clip-wide view. | R2 | Presence is decided over the whole clip: here, not here, or not sure. Not sure = frame untouched and shown grey. | Bench cases with a thing on frames 10 to 13 only, and a thing that leaves and returns. Box on an absent frame = 0. Absent and grey frames byte-identical. |
| 5 | Loses the thing: thin, fast, bending, hidden parts. Frisbee breaking. Things with no colour of their own never found again. | Nov 28 (feet of the backflip), Nov 29 (boat pole), Nov 30 (frisbee, tail, black hand) | Flat blocks have no motion to match (`tex < 600`). The border is a colour vote. The chain only shrinks. Re-find needs "own colours". | R2 + R1 | The part is rebuilt on every frame from the whole's shape, not carried from the last guess. Size is fixed by the place, so it cannot wear away. Re-find is by place on the whole. | Bench: thin whipping part, part hidden for 5 frames then back. Part area stays within a band of his frame's. Both-direction runs must agree. |
| 6 | Bad-looking edits: smears, leftovers, ghosts, half-cut feet, stumps, washed colours, hard rims, holes in backgrounds. | Nov 28 (dog, car), Nov 29 (dolphin, dust), Nov 30 (boat specks, strip) | Mostly a wrong or partial mask going into `applyTracked`. Also the see-through ink format (light colours are dark ink with low alpha) and filling from the wrong side. | R1 + R2, then edit code | The edit runs only on a mask that passed the checks. One checker after the edit: nothing changed outside the mask's spot, no leftover of the thing, rim unchanged. | An "oracle" run (edit with the true mask) separates bad mask from bad painting. Residue = 0, ghost = 0, each picture checked on white and on black. Worst frames looked at by eye. |
| 7 | Uses or pastes his own drawing, old stand-in paths. | Nov 28 21:17 (his words), Nov 30 council ("destroyer paths"), 12:23 | `op.cover` paste when the thing is not found. Several old ways still reachable through `pieceRecipe` returning null. | R4 | One path for AI frames. Not found = frame untouched. Only a genuinely NEW drawing (a hat) is his pixels. | Bench check: on a recolour or remove, no changed pixel equals his patch pixel outside his own frame. Code check: the paste branch is not reachable from the one path. |
| 8 | Slow: box over 5 s, put-on 15 to 50 s. | Nov 28 (82 s tank), Nov 29, Nov 30 (dragon 7.6 to 9.5 s, put-on up to 30 s) | Work is done twice (find, then put-on tracks again). Full-frame work where the thing is small. Whole-frame PNG writes. | R3 (two answers) + plain cost | Put-on reads the saved masks and only paints. Work is limited to the thing's area. | Bench prints seconds for first boxes, all boxes and put-on on an 8 GB Mac, one run at a time. A bar per number. NOT PROVEN what bars are reachable until measured. |
| 9 | A fix for one animation breaks another. | Every round, Nov 27 to 30 | About 8 ways and about 400 hand-set numbers, no truth to measure against. | R4 | One path. A change ships only if the bench score does not drop on any case. | The bench itself, run before and after every change, with the before numbers kept. |
| 10 | Offline test passes, real app fails. Counts lie ("Done" with nothing changed, "171 of 186" on the hip). | Nov 10 (rule written), Nov 30 10:30 (dash), 17:41 | The exam counts frames and uses rectangle strokes. The app path has its own cache and own put-on. | R4 + R3 | The bench drives the same two calls the app makes (find, put-on), with brush-like strokes, and scores pixels against truth. | Bench self-test: 10 planted faults (mask shifted 5 px, a strip, the wrong twin, a change on an absent frame and so on) must all be caught. Then one real in-app run per release, looked at. |
| 11 | Process: dev server restarts itself after many edits, tests ate the Mac's memory or disk, edits while he tested. | Nov 14, 23, 29 (twice), 30 | Editing the live copy. Heavy runs side by side. Job folders never cleaned. | Process | All building in the work copy (`hand-editor-mf`). His copy changes only by one copy step when he is not testing. One heavy thing at a time. Free disk checked first. | A checklist line in the plan. The bench reports its own peak memory. |
| 12 | "Thing made out" differs between the client's box and the server's track. | Nov 30 09:54, 11:06 | `thingOnOwn` runs in the browser for the box (`pieceRecipe`) and again on the server (`trackOn`), on pictures read two different ways. | R3 | The thing on his frame is computed once and saved. Everyone reads it. | Hash test of the own-frame mask: client box = server mask. |

The pattern across the table: rows 1, 2, 8, 10 and 12 are R3 (many answers instead of one saved answer). Rows 3 to 7 are R1 and R2 (no idea of the thing, a chain with no pin). Rows 9 to 11 are R4 (no truth, no single path). Fixing a row by itself is what the last four days did. Fixing the four roots removes the rows together.
