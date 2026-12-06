# Multi-Frame: a part of a thing, the right thing, and lines in front (Fable, Dec 5 night)

Arthur's goal, his words: "I draw the edit I want. I say how I want the edit to be. The edit is made afterwards, and it always looks good."
Tonight's clip: his own hammer animation (208 pictures, everything black: stick figure, hammer, bike). He coloured only the hammer
HANDLE green on picture 51. Result: whole hammer green on some pictures, only the head on others, the arm on one, "a piece of the bike"
on 17, and the green always painted over his leg.

This file says what was MEASURED, what was built, and what is still not met. Nothing here is about hammers: every rule is about "a part
of a thing", "the ink joined to it" and "a line that runs through it".

## 1. What was measured (pixels and masks per picture, not guesses)

All numbers are Meta's own masks on his clip, half-size pixels, from the real pipeline on a copy of his clip.

| Question | Measured |
| --- | --- |
| What did Meta get asked to follow? | His paint exactly: "the thing 1210 px for his 1210, covers 100%" = the handle. Picking the thing was right. |
| What did Meta answer for the handle? | Pictures 0-39: ~2500 px = the WHOLE hammer. 40-48: ~1200 = the handle. 53-112: ~1450 = only the HEAD. 113-129: ~2000. 133-207: 2500-3500 = the whole hammer (the app's size check then called 76 pictures "not sure"). |
| "A piece of the bike turned green" (56-72) | Not the bike. It is the hammer's HEAD, lying in front of the bike after the hit. Same cause as the line above. |
| Green on the arm (50) | Meta's mask for that picture holds the arm line too (a line 3 px thick hanging off a handle 11 px thick). |
| Does it help to follow the head and the arm as rival objects (Meta's non-overlap)? | No. Tested on the card: handle + head + other ink as 3 objects, each pixel to the surest. Sizes stayed the same (2537, 2624, ... whole hammer on 0-35; head on 53-112). The "head" object was lost after 12 pictures. Cost: 2.7x the following time. |
| Can Meta follow the WHOLE hammer? | Yes, on all 208 pictures, to the pixel - after one more fix: on 53-87 it kept only the head (1400 px for 2500) until a second look from the far end. |
| Depth: does Meta give the leg's pixels to the figure where it crosses the hammer? | No. Followed next to the hammer, the "figure" object took the leg's crossing pixels on 0 pictures, and on later pictures it collapsed onto the hammer itself. The pixels are black for both; there is no depth in the picture and Meta has none to give. |

### Root cause 1 + 2 (part flips; "bike")
A black handle on a black head has no line round it. Meta's video memory keeps "what the thing looks like"; the handle looks like the head
and like the whole hammer, so its answer slides between the three. Meta is not failing at its job - it was asked for something that has
no look of its own. What it IS reliably good at here: the whole hammer.

### Root cause 3 (always in front)
The change was painted on every pixel of Meta's mask, and the mask rightly holds the crossing pixels (they are hammer AND leg). Nothing
in the pipeline knew that a line of the same ink that goes in on one side and comes out on the other is somebody else's line.

## 2. What was built

### On the card (sam-test/serve.py; tested as serve_fable.py on the test app "diamond-sam-fable")
1. **Is his thing a part of a bigger thing?** (`joined_ink`, `whole_of`, `parts_of`) On his picture: is there ink of the thing's own colour
   joined to it (at least half as much again), and does Meta's single-picture model give a bigger, SOLID thing that holds his thing - at
   least 1.5 times his thing, with the thing's ink shut inside it counted in (one of Meta's answers was the handle plus only the RIM of the
   head) - the whole hammer?
   A thing with nothing of its colour joined to it (a red ball, a hat above a head) is never a part: nothing changes for it.
2. **Meta decides itself whether it can keep the part apart.** His thing is followed first, as always. Only when Meta's answer is the WHOLE
   thing on a fifth of the 48 pictures nearest his (or a tenth of the clip) the whole thing is followed instead, in the same job, and the
   card says so (`part` + `partof` line). A head on a body, which Meta keeps apart fine, is followed exactly as before.
3. **He painted a share of a thing** (10% to 50% of it - a third of a ball): the thing is followed, his paint is the part (stripes).
4. **Second look for a thing that lost a piece of itself**: a stretch where the thing is under 0.7 of its usual size (or under 0.6 of its usual
   length) with a full picture on its far side is followed again from there; a picture's new answer is taken only when it is clearly more of
   the thing and never more than the thing ever is.
5. **The loop he draws ("Draw around it")** (`thing_in_loop`): the loop goes to Meta as its own BOX question on that picture plus clicks on
   the thing's ink inside it. Taken: the answer that holds what he circled and is nearest in size to the thing on his own picture.
6. **No look-alike pass for a part**, and a stricter quick look before any look-alike pass (the 12 sample pictures must show the look-alikes
   on 0.9 of them, as the whole clip must; it was 0.75) - see cost.
7. **Cost**: after 48 pictures the card switches to the whole thing without finishing the first pass; and with a dragged box the app hands
   Meta's last answer along (`have`), so the clip is not followed again - only the thing under his box.

### In the app copy (src/lib/multiFrame)
- **partInThing.ts** (new): his part of the thing on every picture, by the thing's own shape. The thing is read as slices across its long way;
  the slices of each picture are matched to the slices of his picture, narrow to narrow and wide to wide, in order. So the cut sits exactly
  where the head begins, also when the hammer turns in 3D and its handle looks shorter. Every picture is laid over HIS picture (no drift on
  a long clip). Where a picture does not fit his picture (hammer edge-on, head behind the bike) the nearest sure picture is the guide: the
  part is as long as it was a moment ago, from the same end, as wide as it was, and the cut snaps to where the width steps. Where even
  that cannot be said (only the head shows) the picture is left alone.
- **throughLines.ts** (new): `throughLines` - a line of the thing's own ink that touches the thing, is walked on straight through it and comes
  out on the far side as ink going the same way, stays as it is (the leg). A line that only ends at the thing (the arm holding it) and a blob
  (the head behind a raised handle) are not touched. `trimThin` - hair-thin lines hanging off Meta's thing (the arm on picture 50) are not
  the thing; "thin" is measured against HIS part.
- **trackServer.ts**: `shaped()` puts the three together after Meta's answer (first find and every drag); in part mode a drag is a fact for the
  WHOLE thing; the size self-check is off in part mode (the hammer half hidden is not "jumped to something else").
- **samTrack.ts**: reads the `part`/`partof` line; sends `loop` and `have`.
- **route.ts / v1AnimatorCore.ts / v1FixVersion.ts**: `sameOn.start.box` passes through.

### "Draw around it" - the shape settled on
`sameOn.start = { picture, dx, dy, box: [x, y, w, h] }` - picture pixels, 4 finite numbers, w and h > 4, x and y >= 0, inside 20000.
dx/dy as today (kept as the fallback and for the non-Meta followers). Without `box` everything is exactly as before.

## 3. Depth - the honest answer
There is no depth in a black-on-black picture, and Meta has none to give (measured). What the picture does say: a line that goes into the
thing and comes out the other side is one line. It stays untouched. So: recoloured, the hammer passes BEHIND the leg; taken off, the leg is
not cut in two. It can never be "in front on this picture, behind on the next" by Meta's mood. Where a leg runs INTO the handle and does not
come out (it merges with it for a few pictures) nobody could say where it is, and nothing is cut.

## 4. Proof (hammer, his real stroke replayed through the real pipeline on a copy of his clip)

Replay: `replay2.mjs <copy of his clip> hammer-find.json` through the test card (the same card code that is now `serve.py`).

- Log: "his thing is a part (1210 px) of a whole thing (2666 px) - Meta followed the whole, his part of it is on 208 pictures; a line
  runs through it on 46 pictures and stays as it is" - "found on 208 of 208, not sure on 0" - "missed 0 changed 208".
- Looked at every one of the 208 pictures, close up: the handle is green and only the handle, on all 208. Never the head, never the arm
  (picture 50 included), never the bike. Before: whole hammer on 0-39 and 133-207, head only on 53-112, arm on 50, 76 pictures "not sure".
- Green pixels per picture: 1499 to 6219 (middle 4425; small where the handle is half behind the bike), on 208 of 208 pictures.
- Leg: on 142-147 and 176-189 the leg lines stay black across the handle (the handle passes behind them).
- With his saved drag (picture 138) and with a drawn loop on 138: same result, "his loop on picture 138: Meta's thing in it, 2677 px for
  the thing's 2666", 0 pictures re-decided.
- Strips (every picture, close up): `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-fable-0-103.jpg`, `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-fable-104-207.jpg`; whole pictures every 8th:
  `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-fable-all.jpg`; the 208 result pictures: `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-fable-result/layers`.
- Unit tests: 108 of 108 pass (8 new: partInThing.test.ts, throughLines.test.ts).
- The 11 clips + 5 replays (checkall.sh), run on the test card (tag fabF) and again on the LIVE card after the deploy (tag night): equal to
  the evening baseline both times - 10 of 11 clips missed 0, scooter 1; the 5 replays "missed 0 changed 118"; found-counts per clip
  identical (knee 170/201, jog 153/153, tree 253/253, xball 191/191, xret 173/173, bp4 185/186, dig 360/360, xdog 157/157, apple 245/266,
  xbox 92/92, scoot 416/466). Result strips against the baseline strips: 9 clips pixel-identical, knee and tree differ by 35 and 28 pixels
  of 388,644 (the same size as the difference between two earlier baseline runs).

## 5. Cost on the card (hammer, 208 pictures)

From the card's own log ("split: reading pictures ... following ...") and the door's "card job" lines. L4 + 2 cores + 8 GB = about 0.025 cent a second.

| Job | Before tonight | Now |
| --- | --- | --- |
| First change on the clip (nothing read ahead) | look-alike pass 48.5 s + reading 7.5 s + following ~7 s = ~63 s = 1.6 c | reading 7.5 s + following 11.2 s = 18.7 s = 0.47 c |
| The same, pictures already read (he worked a few seconds in Multi-Frame first) | ~56 s | 11.2 s = 0.28 c |
| A dragged box / a drawn loop | whole clip followed twice, ~15 s (+ the look-alike pass again) | only the thing under his box: 5.9 s = 0.15 c |

Where the 48.5 s went (measured): the black handle "had 7 look-alikes" on his picture - his own arms and legs - and every job asked every
picture for all of them before throwing the answer away ("the story holds his thing on 147 of 208"). A part of a bigger thing of the same
ink is not one of several separate twins: no look-alike pass for it now, and a failed one is remembered for the clip.
Not in these numbers: waking the card (18-70 s measured tonight on the test app; the PM's memory-snapshot app brings it to ~0.3 s).
Still expensive, not touched tonight: a clip that really has look-alikes (cups, motors) pays the look-alike pass, ~0.23 s a picture.

## 6. Money spent tonight
About 7,000 card-seconds on the test app and the live app together (about 60 jobs, most of them cold starts of 60-90 s) = about $1.80
of the $5 allowed (estimate from the door logs, not from Modal's bill).

## 7. Not met / limits (honest list)

1. Depth is "the line stays, the thing passes behind it" - always. It is never "in front here, behind there" by understanding 3D, because
   a black-on-black picture holds no depth and Meta gives none (measured). Where the leg runs INTO the handle and merges with it
   (182-184) nothing is cut.
2. Lines through a thing are kept only (a) for a part whose whole Meta follows and (b) for a thing that is not itself a part of that ink.
   Not for a thing Meta keeps apart from a bigger same-ink thing (a knee on a leg: the leg "ran through" the knee and cut a hole in it -
   measured, taken out), and not when a whole thing is taken off (the backpack: specks stayed - measured, taken out).
3. A part is kept by SHAPE. That is right for stiff things (a hammer, a ball, a sign). For a part of something that bends (he paints one
   arm of a stick figure and the model's "thing" is the whole figure) the part is laid by the figure's outline and will be rough. Before
   tonight that case recoloured the whole figure; it was never right.
4. "He painted under half of a thing = that part" starts at one tenth: a scratch under a tenth of the thing still means "the whole thing"
   (his noon rule, and the excavator clip).
5. The look-alike pass itself is still ~0.23 s a picture when it runs (see cost).
6. Recolouring the WHOLE hammer (tested too: found on 207 of 208): the leg is kept in front on most crossing pictures (69 pictures), but
   not on all - where the leg only grazes the head's edge (about 154-157) or merges into the hammer it is painted over. On the thin
   handle the crossings were all caught. A leg kept on one picture and painted over on the next is a small flash; it is the weakest spot.
7. Not clicked through in Chrome by me: the PM is in the page file tonight. Everything above is the real pipeline (makeFixVersion) on a
   copy of his clip, not the page.

## 8. Dec 6, 01:30-02:30 - the look-alike pass, a pencil stroke on another picture (found by the PM in the app)

**Measured in the app (PM):** a pencil stroke over the handle on picture 29 (covering 42% of it) put the change on the BIKE's top tube on
pictures 60-180 and cost 50.6 s of card time.

**Root causes (three, each measured):**
1. The look-alike pass ran on a first find. A "look-alike" is only "same colours, same size": in an all-black drawing every bar is one. It
   took the bike's top tube for the handle's twin and said "holds his thing on 208 of 208".
2. A sloppy stroke was read as "he wants a share of the thing": he left the handle's ends and rims unpainted, so only that ragged line would
   have changed.
3. From picture 29 Meta's answer for the handle did not become the WHOLE hammer (my only test) - it became ANOTHER PART: the head, on 70
   pictures, with about as much ink as the handle. And Meta's whole hammer had the bike's seat post in it on 6 pictures (53-58).

**Changes:**
- Card: the look-alike story runs ONLY in a job that carries a box he dragged or a loop he drew (his word that it took the wrong one), and
  never for a thing with ink of its own colour joined to it. A first find is always plain following. The boxes of earlier drags come along
  as fixed points.
- Card: "a share" needs a real unpainted piece - what he left, in one piece, is a quarter of the thing or more (his paint made one brush
  wider first). Small leftovers are a sloppy "all of it".
- Card: "what changes" (his paint or the thing) and "what Meta follows" (his thing, or the bigger thing it is joined to) are two separate
  questions. Meta "could not keep his thing apart" now also counts pictures where its answer is another part: about as much ink, but 1.8
  times thicker or thinner.
- App (partInThing.ts): on pictures that do not fit his picture, his part is first FOUND AGAIN as it looked on the nearest sure picture
  (slid and turned until it lies in the thing and its free edge borders on paper again) - so a post across the handle is not under it; the
  better-fitting side wins; a slice much wider than the part usually is, is cut to the part's own band; a slid thin part is kept out of
  the thick rest.

**Proof (through door 58791 = the cheap card diamond-sam-cost, after deploying only that app):**
- Picture-29 pencil stroke (the PM's own, replayed): no look-alike pass; "his thing is a part (1144 px) of a whole thing (2443 px) ... his
  part of it is on 207 pictures", missed 1 (picture 114: Meta has only the head there). Looked at all 208: handle only; the bike's post on
  53-58 stays black; nothing on the bike's top tube. Blemish: on about 122-129 a thin green sliver runs a little way along the head's edge.
  Strips: `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-p29-0-103.jpg`, `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-p29-104-207.jpg`; pictures: `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mf/hammer-p29-result/layers`.
- Picture-51 stroke: still 208 of 208, handle only (`hammer-fable-0-103.jpg`, `hammer-fable-104-207.jpg`).
- Card-seconds, first find, nothing read ahead, from the card's own log: picture-29 stroke reading 7.6 + following 11.7 = 19.3 s;
  picture-51 stroke 7.5 + 12.6 = 20.1 s (following varied 10.4-12.7 s between runs of the same job). Was 50.6 s for the look-alike pass alone.
- Cups (twinf.ts, through the test card): after ONE drag every cup is right on 116-120 of 120 (fast 0: 1 wrong as before). BEFORE the drag
  the first find is now plain following: the "crazy" cups are on the wrong cup on 32-54 of 120 pictures until he drags once (with the
  look-alike pass on the first find it was 0). That is the price of "no change pays for the look-alike pass unless he asked".
  The look-alike pass on the drag: 4.4-5.6 s for 120 pictures.
- Robot motor (rb4.ts: the PM's thin red line on picture 0, one drag on 149): 186 of 186 before, 186 of 186 after, 16.7 s.
- checkall.sh on door 58791 (tag dawn): 10 of 11 missed 0, scooter 1; the 5 replays "missed 0 changed 118"; found-counts identical;
  result strips pixel-identical to the night and cheap runs on 10 clips. dig differed by 29 pixels: its 102-px light had been taken for
  "another part" - fixed (a shape is judged only when the thing is 8 grid squares long), then dig, xbox and knee re-run: 0 pixels differ.
  (The other 8 clips were not run again after that last narrowing.)
- Unit tests 108 of 108.


## 9. Dec 6, 02:30 - green on the hammer's head on 8 pictures (seen by the PM in the picture-29 result)

**Root cause (reproduced with the real pipeline's own masks):** the handle "found again by sliding" is as long as it was on the sure
picture it came from. On 115-129 the hammer is seen much shorter (it swings toward the viewer), so the slid handle reached into the head;
the clean-up after it only took out pixels deep inside the head, which left the head's rim - or, when that was more than half, nothing was
taken out at all (the solid block on 126-129). My earlier look at it ("a thin sliver") was wrong.

**Fix (app only, partInThing.ts):** his part found again never goes past where the thing's own shape says the other part begins. When his
part is one end of the thing up to a step in its width, the found part is cut at that step on this picture: the FIRST place, walking from his
part's end, where the width steps 1.4 times, looked for between a third of and one and a half times the length it had (it was 0.65-1.35,
too narrow for a hammer seen half as long), and that cut is handed on to the next picture.

**Proof:** both strokes replayed with the final code through door 58791, all 208 looked at for each: no green on the head on any picture.
Picture-29 stroke: 207 of 208 (picture 114 has no green: Meta has only the head there; on 116-121 the last fifth of the handle next to the
head stays black - cut early rather than late). Picture-51 stroke: 208 of 208. Unit tests 108 of 108. No card change.
Strips: `hammer-p29-final-0-103.jpg`, `hammer-p29-final-104-207.jpg`, `hammer-p51-final-0-103.jpg`, `hammer-p51-final-104-207.jpg`
(scratchpad/mf), pictures in `hammer-p29-final-result/layers` and `hammer-p51-final-result/layers`.


## 10. Dec 6, 02:43-04:30 - a general rule and a sweep over 21 start pictures (replaces the width-step cut of section 9)

**Why section 9 was not enough:** the cut "at the first step in width" was a per-case cut. A stroke on picture 11 leaked onto the head on
113-121 (the first step it met was the bike's post). And one start picture proves nothing: the sweep below found two more root causes.

**The general rule (app, partInThing.ts): THICKNESS.** On his own picture the thing has two kinds of ink: his part's thickness and the
rest's thickness (thickness of a pixel = the fattest square of the thing's ink that fits over it, grown 3 px so a rounded rim counts as
thick). If the two are clearly apart, that is the rule for the whole clip: **his part never takes ink of the rest's thickness** - however
the part was laid on a picture (fit, sliding, hand-on). The line is drawn per picture from that picture's own two thicknesses, so a hammer
seen smaller or bigger keeps working. It works both ways (he coloured the HEAD: the handle stays black - unit test). Where a picture shows
only one thickness (Meta has only the head, or a smear) nothing can be said and that picture is left alone rather than guessed.
The width-step cut and its fallbacks are no longer called.

**Root cause 2 (found by the sweep, starts 50/60/70: wrong thing on 180-200 pictures):** the "whole thing" was read from ONE picture - his
own. Where the hammer touches the bike or an arm there, the whole was hammer + bike. **Fix (card, serve.py):** the whole thing is taken
from the VIDEO: among Meta's own answers that are "more than his part", the size that stays the same over the clip (within 15% of the
median) nearest his picture is followed. Deployed to diamond-sam-cost only (03:03).

**Root cause 3 (start 120: 182 of 208 pictures got nothing):** on picture 120 the hammer lies in the wrecked bike and is seen short; almost
no other picture "fits his picture", and the hand-on from picture to picture reaches 24 pictures only. **Fix (app):** a picture that does
not fit his picture but where the thing has its usual size and plainly shows both thicknesses is as sure as a fit: his part there is the
thing's own piece of his thickness. (Only at the usual size, within a tenth: a bigger "thing" has something else in it - the bike post -
and its neighbours guide it instead. Tried without that limit: green on the post on 53-72 for five starts.)

**The sweep (final code, real jobs through door 58791, one per start picture, automatic check of every result picture against a hand-made
handle reference; "leak" = green outside the handle, "miss" = handle visible but no green):**

| start | leak pictures flagged | misses |
|---|---|---|
| 0 | 85 (real, small: green runs a little down a leg line that touches the handle) | 52, 126 |
| 10 | 52 (not a leak: green is on the smeared handle) | 114, 121, 122 |
| 20 | - | 52 |
| 30 | 52 (not a leak), 111 (not a leak: fuller handle than the reference) | - |
| 40 | 52 (not a leak) | - |
| 50 | 52 (not a leak) | 126 |
| 60 | 52 (not a leak) | - |
| 70 | 52 (not a leak) | 52 |
| 80 | 52 (not a leak) | 52 |
| 90, 100, 110 | - | 52, 113 |
| 120 | 52 (REAL, small: a bit of green on the head's top edge in the blur) | 52, 112, 169, 178, 180, 181 |
| 130 | - | 52 |
| 140 | 110 (real, small: green runs down a thin line below the handle) | 52 |
| 150 | - | 52, 126 |
| 160 | 52 (not a leak) | 52 |
| 170, 180, 190 | - | 52 |
| 200 | - | 52, 125, 126 |

Totals: 21 starts x 208 pictures = 4368 result pictures. Green on the hammer's HEAD: 1 picture (start 120, picture 52, the motion blur).
Green on a thin line touching the handle: 2 pictures (start 0 / 85, start 140 / 110). Misses: 32 pictures, 18 of them picture 52 (blur).
Before the two sweep fixes: start 120 missed 183, starts 50/60/70 were on the wrong thing on 180-200.

**Not met (said plainly):** the target was 0 leak pictures on every start - 3 of 21 starts have one small leak picture. Start 120 still
flashes at the end: 178, 180, 181 have no green between pictures that have it. Picture 52 (blur) is missed from most starts. 113/114 and
121-126 are missed from some starts where Meta has only the head. One clip only (Arthur's hammer) - the rule is general, the proof is not.
Strips of the two worst starts: scratchpad/mf/sweep-start120-*.jpg, sweep-start10-*.jpg. Unit tests 110 of 110.

**04:30 - a regression my 03:03 card change caused, found by the 11-clip check and fixed (card, serve.py, diamond-sam-cost only):** with
"taken from the video" I had also changed HOW the card decides that Meta could not keep his thing apart: "one and a half times his ink"
instead of "nearer the whole on his picture than his thing". That switched the knee patch (398 -> 606 px on 20 pictures: found 170 -> 157)
and the scooter part (found 416 -> 1) away from what he painted. Fixed: whether Meta kept it apart is judged exactly as before 03:00;
the bigger answers in the video are used only to say WHERE the whole thing is. Knee and scooter re-run: 170 of 201 and 416 of 466, strips
pixel-identical to the earlier run. The other 9 clips were pixel-identical or unchanged in found-count in the 04:27 run (dig: 360 of 360,
card log "Meta keeps his thing apart"; its strip was not compared again after this last fix). The sweep was run again after the fix.

**05:09 - the sweep after that last card fix: 20 of 21 starts as in the table above, START 170 NOW FAILS** (the whole hammer goes green on
197 pictures). With "judged as before 03:00" the card no longer notices on picture 170 that Meta took the whole hammer (the single-picture
whole there is hammer + legs, so "nearer the whole than his thing" is never reached). So the two ways of judging each break something:
"one and a half times his ink" = 21 of 21 starts but knee and scooter wrong; "nearer the whole on his picture" = knee and scooter right
but start 170 wrong. Deployed now: the second (the 11 clips are as before). OPEN, not solved: one test that is right for both - e.g.
the bigger answers count only when they agree in size over the clip AND his own picture's answer is clearly a part by thickness.
Backups of both card versions: sam-test/serve.before-gate-revert-dec6-0435.py (first), serve.py (second, deployed).

**05:25 - one test for both (card, serve.py `bad_on` + `part_by_thickness`):** a BIGGER answer of Meta's counts as "could not keep his
thing apart" only when (1) the bigger answers agree in size over the clip (one thing, not a leak that comes and goes) and (2) his thing is
plainly a PART of that bigger thing by thickness: the bigger thing has a real piece (a fifth of it) clearly thicker than his thing - the
hammer's head for its handle - or clearly thinner. The knee patch grown along the leg and the scooter part are more of the same
thickness: they stay his thing. The earlier test ("nearer the whole on his picture", or another part by shape) still counts as before.
Proof on the test card, then deployed to diamond-sam-cost (05:23): start 170 right again (0 leak pictures, 1 miss: 52); starts 50, 120,
160, 180 as in the table; knee 170 of 201 and scooter 416 of 466, strips pixel-identical. NOT re-run for money (Modal bill at $4.15 of $5):
the other 16 start pictures - for them this test only ADDS reasons to switch, and they switched already.
Still open: the 3 small real leaks (0/85 and 140/110: green down a thin line that touches the handle - same thickness as the handle, so
the thickness rule cannot tell them apart; 120/52: head edge in the motion blur), the flashing on start 120 (178, 180, 181), picture 52.
