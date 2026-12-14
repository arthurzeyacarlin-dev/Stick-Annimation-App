# Fable's audit: why Multi-Frame fails on a new clip, and the way out (Dec 4, 2026)

Read only: no code changed, no paid calls, no network, no whole-clip app runs. Nothing is built until Arthur says "program".
Marks: MEASURED (I ran it on his files), READ (in the code, file:line), THINK (my judgement).
Clip: man chops a tree, `a00709f4`, 156 frames, plain paper.

## The simple answer

The app never knows WHAT THINGS are in the clip. It looks at the few pixels under your stroke and sends them down a long chain of special-case followers, each tuned by hand on the clips we tested. A new clip is a new case, so it drops to the weakest follower, and that one puts the change on every frame without checking itself. On your clip a 30-line measure that looks at the WHOLE tree (all the brown) finds the tree top on every frame I sampled. The 12,000-line app missed it because it only looked at a small brown patch.

## 1. His three tries

**Leaves on the tree (v2): put on 154 frames, in the wrong place on most.**
- MEASURED (32 sampled frames, leaf centre against the true tree top): within about 100 px on 7 frames (0, 35, 45, 70, 75, 90, 130); 140 to 1,025 px off on the other 23; frames 1 and 2 got no leaves. From frame 140 the leaves sit near the stump, 1,025 px from the top, which now lies at the right.
- MEASURED: the tree does not move at all on frames 0 to 55 (top at 904 to 916, 112), yet the leaves jump up and down the trunk there. Every wrong place is ON the brown trunk.
- READ `v1FixVersion.ts:757-796` (`headPlaces` -> `ridePlaces`). The order is: limb? head? body? does the place stand still (`sceneGuide`)? a head near it (`headGuide`)? Last resort, line 794: `lookGuide`.
- THINK (the branch is not logged): "stands still" said no because the tree falls later, there is no head, so `lookGuide` did it. READ `lookGuide.ts:11-55`: it searches each frame for a small window that looks like the place under his mark, at any turn and 5 sizes. A trunk is the same brown all along, so every spot on it "looks like the tree top". A far jump costs at most 8 (line 44), so nothing stops the jumping.
- No log entry because `ridePlaces` never writes to the flight log (READ: `flightLog` is only called at `v1FixVersion.ts:856` and `:1171`, both need a tracked seed).

**Background colour: stopped on the page, before any tracking.**
- MEASURED: the paper in his frames is see-through (91.5% of frame 60; no opaque white). Fill on the paper paints about 90% of the frame.
- READ `V1FixBar.tsx:769-786`: a change bigger than 45% of the ink is "too big to be a fix"; nothing goes to the other frames (at best the message "That changed most of the drawing at once"). READ `:836-838`: by design, "Never the sky gets his colour". THINK: this is where it stopped. Multi-Frame has no idea "background" at all. Row 14 of the list says the Nov 29 background tool was never tested with today's code.

**Axe colour (v3): 116 of 156, and only because he dragged.**
- MEASURED: red is missing on frames 24 to 39 and 57 to 80 (40 frames). Those are the frames where the blade is stuck in the trunk.
- MEASURED on frames 30, 60, 70: the axe head is there, one solid grey blob of 1,758 to 3,035 px, and it is the ONLY solid grey thing in the picture. Colour alone finds it at once.
- READ the log: the first find got 74 of 155 (35 unsure). The swing frames 4 to 10 and 42 to 48 in the put are a straight line between his drags (steps of exactly -61, -27): that is in-between filling, not tracking. `trackOn` (`trackServer.ts:252`) follows the seed's 89 x 95 shape and motion; in the trunk the blade is half hidden (31 to 48 px wide), so it is "lost".

## 2. The root causes

1. **Wrong unit (READ).** Every follower starts from the patch under the stroke, not from the whole thing. A patch of a one-colour thing looks like every other patch of it (trunk), and changes when the thing is half hidden (blade).
2. **A chain of special cases (READ).** About 12 followers and about 300 hand-set numbers, each added for one clip. A new clip is a new mix (stands still, THEN falls; swings 600 px a frame; hides in the tree), falls through the chain, and lands on the weakest one.
3. **No check before putting (READ).** `lookGuide` returned 154 places and they were all painted. Nothing asks "does this path make sense?", nothing is shown first. Same cause as failures 2 and 8 in `MULTIFRAME_REPEATED_FAILURES_DEC2.md`.
4. **No exam on unseen clips (THINK).** Every proof was on the clips the numbers were tuned on. That measures memory, not skill. His clip was the first real exam.

## 3. The designs, honestly

What pixels alone CAN do: a solid thing with a colour of its own on plain paper (tree, axe head, ball), and the paper itself. What they CANNOT know: black on black (an arm against a black pole), two look-alikes that cross, a thing that is fully hidden, which end is which on a symmetric thing. No rule fixes those; the answer is not in the picture.

| | Reaches "any clip"? | Cost per edit | Hours | Risk | Cheapest proof |
|---|---|---|---|---|---|
| **(a) Pixels, redesigned around whole things** (thing = all connected pixels of its colour family; place = its centre, long axis and end; a self-check) | No. Coloured solid things yes; black-on-black and look-alikes no | 0 | 15-20 | It becomes follower no. 13 if gates creep back in | Offline on his 3 marks + the 21 logged marks; then 5 clips never used before |
| **(b) A video segmentation model (SAM 2 kind): one click, it returns the thing's mask on every frame** | Closest. Trained on millions of videos, so none of OUR numbers are in it. Weak on thin black limbs (THINK) | THINK, NOT PRICED: about 10-25 GPU seconds for 150-360 frames = roughly 0.3 to 0.8 cent on a rented GPU; a hosted per-frame price may be over 1 cent. Must be checked before anything is built | 25-30 | Price, 20-60 s cold start, a new server piece; unproven on flat cartoons | His axe, tree top, and the dragon tail and antenna from the failure list, on a free public demo (needs Arthur's OK: his clip leaves the Mac), or one priced run |
| **(c) H3 makes the clip in layers** | No. MEASURED: each block already has `shapes/` and `stick-figure/` folders, but both hold the same whole picture (manifest: "H3 only: one frame"). H3 is a video maker: one flat film. Making the man and the tree apart breaks "the axe hits the tree" and Arthur's rule that nothing repaints H3 | - | - | Not possible with H3 | None needed |
| **(d) Never tracked at all: background as its own layer; "stays there from frame X to Y"; key pictures (drag on a few frames, app fills between)** | Yes, because the person decides. Slower for the user | 0 | 8-12 | Low | Chrome, on his clip |

Key point for (b): its output is the same thing `trackOn` already returns (a mask per frame), so the put code stays. A correction click is a FACT for such a model, not a hint (failure 5).

## 4. Recommendation for version 1

"Any animation, fully by itself, never wrong" is not reachable by the end of December by any route. "Any animation can be edited, and the app is never silently wrong" is. In this order:

1. **Stop putting unchecked places (4-6 h).** Before anything is painted, show a strip of about 8 frames with the change on it. If the path jumps while the thing under it does not, say "I'm not sure" and open the blue box instead. This alone would have turned today's leaves from "154 wrong frames" into a question.
2. **Background colour = a colour layer under the clip (2-4 h).** Fill on empty paper means "background". No tracking. MEASURED: works for this clip, because the paper is see-through.
3. **Key pictures as the tested safety net (4-6 h, row W2/W4):** "stays there on frames 0 to 55" plus a few drags with turn over the fall. This is what makes ANY clip editable.
4. **Proof of (b) before building it (2-3 h, about $0):** the 4 marks above. If it passes and the price is under 1 cent, it REPLACES the follower chain for things (25-30 h) and the old followers are deleted, not kept beside it. If it fails, build (a) for coloured things only and keep 1 to 3.
5. **Freeze the body reader** (hats, arms, legs) as the Dec 3 review said. No more numbers.
6. **A real exam:** 10 clips nobody has tuned on. A change counts only if those get better. Never fix a number for one clip again.

**Honest workaround today, on his clip:**
- Leaves: draw them, press "Stays there" (right for frames 0 to 55), then on the fall drag the blue box on about 6 frames. Not tested by me today.
- Background: not possible with Multi-Frame today; ask the AI, or wait for step 2.
- Axe: after the 3 drags, go to a grey frame (60) and fill the axe there (W3), a few times.

Not checked: nothing was run in the app or Chrome; the `lookGuide` branch for the leaves is read from the code and fits the measured places, but is not logged; the (b) price is my estimate, not a quote.
