# Meeting 2 — stick-figure parts (Nov 30, 11:28)

## Vector-graphics / line-art expert (ink skeleton way)

**Why it failed:** I read the code, and the cause is a routing decision, not a missing check. In teachFromBox.ts pieceRecipe() the stroke sits on black ink joined to a figure. The comment at about line 410 says "Black joined to a stick figure keeps the line way", so it returns null and the edit falls to shapeRecipe/greyThing. greyThing's THIN rule (GreyRule comment, Nov 29 16:53) says the thing is "every pixel of its brightness inside his box, wherever the box is on that picture". On every frame where both legs pass through the box, that rule erases all black in the box, which is exactly the straight strip (y 986-1031, x 695-1293). Nothing in that path knows what a foot is: it only knows black pixels and a rectangle. Meeting 1 made the motion brain safer, but stick-figure parts never reach the brain, so none of that work touched his case.

**Algorithm:**

Main idea: treat a stick figure as a drawing made of lines that meet at joints. A part is a piece of that line drawing, never a rectangle, and the only pixels that change are the ink pixels that belong to that piece.

New file src/lib/multiFrame/inkGraph.ts (pure TypeScript, per frame, half size like toHalf):
1. inkMask(f): ink = r+g+b < 3*110 and low colour (same test as segment()). The soft rim = pixels between ink and page brightness that touch ink, each with a coverage value a = (page - lum) / (page - inkLum).
2. thin(ink): Zhang-Suen thinning, run only inside the box around the figures (the union of last frame's figure boxes plus 60 px). This gives one-pixel centre lines.
3. graphOf(skel): ends (1 neighbour), joints (3 or more), chains between them. For every skeleton pixel, store the line radius from distanceTo() in shapeFollow.ts and the local direction (tangent).
4. ownerOf(ink, skel): a breadth-first spread from the skeleton over ink pixels, so every ink pixel and rim pixel gets the skeleton pixel it belongs to. Where two lines overlap (a foot on a leg, a hand on a hand), a pixel within both lines' radius is marked SHARED.
5. corners(chain): points where the line bends sharply (turn over 8 px of more than 35 degrees). An ankle is a corner, not a joint.

New file src/lib/multiFrame/limbTrack.ts:
6. pieceOf(frame, stroke): the selected skeleton pixels = skeleton pixels where at least 50% of their owned ink lies under his rub-out or paint. Group them into pieces (his feet stroke gives 2 to 4 pieces: one per foot). Each piece is stored as a graph address, not as a position: (a) the free end it reaches, (b) which corner or joint the cut is at, counted from that end (corner #1 = ankle), snapped when his stroke edge is within 25% of the corner, (c) its length along the line L, and (d) the chain path back to the nearest big joint (the hip: degree 3 or more where 2 legs leave).
7. stepPiece(prevPiece, nextGraph): (a) Predict where it goes: the hip joint moves to the nearest joint of the same degree in the next frame, using the motion from flowTrack's block motion. (b) Candidates = every chain from a free end inward over length L (+/-30%). When a chain hits an X crossing, keep going straight through it (pick the branch with the smallest change of direction). (c) Score each candidate by how close it is to the predicted line, how well its length matches, whether it leaves from the same hip, and whether the corner bends the same way. (d) Take the best only if it beats the second best by a clear margin. Otherwise mark the frame NOT SURE (grey box, left alone).
8. trackLimb(): go both ways from his frame like trackThingFlow. When several pieces move together (4 feet), match them one-to-one each frame (a tiny assignment problem) so two feet can never take the same line. If the best candidate is too far off, the piece is ABSENT on that frame and nothing is changed there. Look for a lost piece only near where it should be. His box drags (the multiframe-drags.json replay) set the hip joint and end directly.
9. applyLimb(pic, piece): changed pixels = ink plus rim owned by the piece's skeleton pixels, ending at a cut drawn ACROSS the line at the corner (perpendicular to the line direction), never a horizontal line. SHARED pixels are kept when removing, so the other line stays whole. Remove: the pixel becomes stillBehind (the seen place) or behindOf. On the white page it becomes page colour, with the rim blended by coverage a. Recolour: new = to*a + behind*(1-a), so the soft edges stay soft.

Wiring:
- teachFromBox.ts pieceRecipe: where it now returns null for ink joined to a figure, return kind "limb" with the piece addresses.
- trackServer.ts trackOn: send "limb" to trackLimb and cache per frame.
- v1FixVersion.ts makeFixVersion: a "limb" branch that calls applyLimb.
- Log every frame to flightLog.ts.
- greyThing's thin "everything in the box" rule is never used for edits.

The four cases:
- FEET (his case): each foot = the chain from a free end to the ankle corner. On every frame the matching end chain of the same leg is found and only its owned ink is cleared up to a cut across the line at the ankle. The leg above the ankle has different owners, so it is not touched. At the handshake the hands join the 2 figures into one component, but the feet are still free ends hanging off a hip, so nothing changes for them.
- EXTRA HAND on a few frames: it is an extra end chain off the arm. On frames where no candidate scores well (the extra hand is not drawn), the piece is ABSENT and nothing changes there. That is how it knows the hand is on 4 frames and not on 100.
- RECOLOUR AN ARM: the piece = the chain from the shoulder joint to the hand end. Owned ink plus rim get the colour with coverage blending, and crossings with other lines (SHARED) stay black.
- FIGURE CROSSING ANOTHER: the crossing becomes an X joint. Going straight through it keeps the arm or leg path whole, and the one-to-one matching stops a piece from jumping onto the other figure's line. When the two scores are too close, the frame is NOT SURE and left alone, never guessed.

**His handshake feet:** On his frame, his rub-out covers the 4 feet, so pieceOf gives 4 pieces. Each piece is stored as "from the free end to corner #1 (the ankle) on the chain to hip H, length L". On each of the 271 other frames, each figure's hip joint is followed. From that hip, the 2 leg chains are walked to their free ends, and the 4 pieces are matched one-to-one to the 4 candidate foot ends by predicted position, length and bend direction. Only the ink and soft rim owned by the skeleton between the ankle corner and the toe are cleared, ending at a cut across the leg's own direction. The legs, the bodies and the joined hands are owned by other skeleton pixels, so they are never touched. If a foot is hidden or crossed and can't be told apart, that frame is NOT SURE and left alone, not cut.

**Hours:** 7

## Pose-tracking expert (figure as a skeleton: head + limb chains, ends = hands/feet)

**Why it failed:** The app has no idea what a stick figure is. In teachFromBox.ts pieceRecipe, black ink joined to a figure is sent on purpose to the old line/box way (comment: Black joined to a stick figure keeps the line way). That way (shapeRecipe / greyThing regionThing) learns "the dark pixels inside his box" and moves the BOX from frame to frame. On the handshake his box (x 695-1293, y 986-1031) spans the bottom of both figures, so on every frame it cut a straight strip through whatever leg ink was inside it: half-cut feet and stumps. The brain (flowTrack) never ran and no log was written. Meeting 1 made the brain path safer, but this case never reaches the brain, so nothing meeting 1 built could change this result.

**Algorithm:**

New file src/lib/multiFrame/figureTrack.ts, pure TypeScript with no models. pieceRecipe (teachFromBox.ts) calls it in place of the "joined black ink -> line way" branch.

1. INK (per frame, half size via toHalf): ink = dark and colourless (r+g+b < 3*90, chroma < 40, the same test pieceRecipe already uses). A second, looser pass (L < 140) is kept only where it touches strong ink, so soft video edges don't break lines.
2. SKELETON: thin the ink to 1-pixel lines (Zhang-Suen) and prune spurs shorter than 4 half-pixels. The line half-width at each pixel comes from distanceTo() in shapeFollow.ts.
3. GRAPH: nodes = ends (1 neighbour) and junctions (3 or more neighbours). Edges = the pixel chains between them, each with its length.
4. HEADS: a closed ring (a hole in the ink that a flood-fill from the page can't reach) or a filled disc (distance value at least 2.5x the line half-width). One head = one figure.
5. FIGURES WHEN TOUCHING: each skeleton edge goes to the head that is nearest ALONG THE GRAPH (Dijkstra from every head). When two figures are joined at the handshake, the split falls at the middle of the joined hand chain. Feet are 2 junctions away from their own head and about 4 from the other head, so they are never confused.
6. NAMED PARTS: head -> neck chain -> first junction = SHOULDER; the torso chain leads to the next junction = HIP. Chains from the shoulder that end in an end = ARMS (end = HAND). Chains from the hip to an end = LEGS (end = FOOT). Any extra end chain = an EXTRA LIMB, recorded with where it joins, its direction and its length.
7. WHAT HE MEANT (his frame only): every erased or painted pixel is mapped to its nearest skeleton pixel. That gives, per stroke: figure, part (e.g. leg 1 of figure A), and an arc-length range on that chain counted from the end, stored as a share of the chain length (e.g. last 0 to 17 percent = the foot). This figure-relative recipe is what gets learned, never a box.
8. EVERY FRAME (both directions from his frame, like trackThingFlow): parse steps 1-6 again. Match figures to the previous frame by head position plus velocity (assignment by smallest total distance). Match limbs within a figure by end position plus the chain's direction from its junction. Where lines cross (an X junction, 4 neighbours, two chains running straight through), keep the straightest continuation. If the parse breaks (no head, wrong number of ends with no matching extra limb, a smeared blob): mark the frame UNSURE, show a grey box and change nothing.
9. THE CHANGE: the part mask = every ink pixel, at full size and including its soft rim, whose nearest skeleton pixel lies inside the stored arc range of that chain (a Voronoi split of the ink along the skeleton). Remove = fill only those pixels from stillBehind (pieceTrack.ts), or behindOf (shapeFollow.ts) when there is no still place, plus a 1-pixel rim blend. Recolour = paintGrey-style darkness-to-colour, so soft edges stay soft. Pixels within one line-width of a junction or crossing that also lie on another chain are protected and left as they are.
10. LEARNING FROM A BOX DRAG: a drag onto the right foot on frame i just re-picks which end is meant on that frame (the nearest end to the dropped box). That pick becomes the identity anchor for re-matching from i (trackFromBox), and it is saved in multiframe-drags.json as before.

**His handshake feet:** He rubs out the feet of both figures on one frame. Step 7 maps his erased pixels to the skeleton: they lie on the ends of 4 leg chains (2 per figure), last about X percent of each. Identity doesn't even matter here: all 4 feet are meant, and that is recorded as "every LEG chain of figure A and figure B, last X percent from the end". On each of the 272 frames, step 6 finds each figure's hip and its 2 leg chains with their foot ends, wherever the legs are (stepping, mid-stride, legs crossing). The mask is only the ink pixels nearest to the last X percent of each leg chain. Leg pixels above it belong to the leg part of the chain and are never in the mask. The hands touching in the handshake don't matter: the geodesic split happens up at the arms, far from the feet. Result: each foot is erased along its own line, at its own angle, on every frame. The legs end cleanly where his eraser stopped. A straight strip cut is impossible because there is no box anywhere in the mask. If a frame can't be parsed (motion smear), it gets a grey box and is left as it was, never half-cut.

**Hours:** 6

## Pragmatic engineer (smallest change that works this hour)

**Why it failed:** His feet rub-out never reached the motion brain. In teachFromBox.ts, pieceRecipe() calls thingOnOwn() (pieceTrack.ts line 85). That line skips any neutral black piece that runs on far outside his stroke. A stick figure is ONE black piece (feet + legs + body), so the feet were skipped, om0 came back null, and pieceRecipe returned null. Then V1FixBar.tsx had no "smart" understanding and fell back to the destroyer: wholeBox = true (line 296), so step = boxStep(l) with op.tidy (lines ~716-718). That erased the whole box around his rub-out (x 695-1293, y 986-1031, covering BOTH figures' feet) on every frame, and the box never moved. That is the straight strip. The `rub` path for frames he put a box on (line ~731) also uses boxStep(l).erase, so it makes strips too.

**Algorithm:**

New "figure part" way: one new function, partOfFigure() in pieceTrack.ts, plus one new branch in pieceRecipe(). Steps:
A. LEARN on his frame (pieceRecipe, before the om0 null-return). Work on the half-size picture.
 1. Take the black ink pixels inside his rubbed mask (r+g+b < 270, grey-ish). That is the PART, not the whole black piece.
 2. Split it into joined bits (8-connected). His two feet give 2 parts, and each is followed on its own.
 3. For each part, find its JOINT: the ink pixels just outside his rub that touch the part (where the leg goes on). Measure L = the farthest walking distance along the ink from the joint to the part's far end (the TIP, a BFS over ink pixels only). Also store the part's ink count and the angle joint->tip.
 4. Seed = the part's mask. Box = its tight box. track.kind = "part" and store {L, count, angle}.
B. FOLLOW each part (trackServer.trackOn -> flowTrack.trackThingFlow, already there, both directions from his frame). stepFlow's 8x8 block motion moves the part's mask from frame to frame. That gives only the predicted place, never the final pixels.
C. CUT on every frame (new partOfFigure(frame, predicted mask, L, count, angle)):
 1. Look in the predicted box + 24 px. Find ink "ends" (ink pixels with 1 ink neighbour after a quick 3x3 thinning).
 2. Pick the end nearest the predicted tip. If two ends are about equally near (feet overlapping, a crossing), mark the frame UNSURE (grey box) and leave it alone.
 3. The part = the ink pixels within walking distance L along the ink from that end (BFS on ink, at full resolution, so the cut follows the line and is never a straight row), plus the soft video edge (anti-aliased pixels within 2 px of those).
 4. Checks: ink count within 0.6x-1.6x of his frame's count, and joint->tip angle within 70 degrees of the previous frame's. If either fails, the frame is UNSURE and left alone. The tracked mask is replaced by this part mask, so the next frame is followed from the real foot.
D. APPLY (v1FixVersion.makeFixVersion, existing "track" branch -> pieceTrack.applyTracked). Remove = fill with stillBehind / behindOf from around the part only. Recolour = paint only the part mask. The leg past distance L is never in the mask, so it cannot be touched.

**His handshake feet:** His frame: the rub covers 2 feet, which become 2 parts (left figure's foot, right figure's foot). Each gets a joint at the ankle and a length L (about the foot's length along the line). On each of the 272 frames, block motion predicts where each foot went as the figures step. partOfFigure finds the ink end (toe) nearest the prediction and takes exactly L along the ink back toward the ankle. The foot goes in its own shape and the leg above the ankle is never in the mask. The two figures never share a foot, because each part is followed and cut separately. On frames where a foot is mid-step or hidden and no toe end matches (count or angle check fails), the frame gets a grey box and is left alone. His one drag on such a frame re-seeds it through trackFromBox (already built and saved in multiframe-drags.json). The fixed strip can't happen any more, because the whole-box fallback is gone.

**Hours:** 3

## Skeptic

**Why it failed:** His handshake run never used the motion brain. pieceRecipe (teachFromBox.ts, around line 409) gives "black joined to a stick figure" to the old line way. In v1FixVersion.ts, around lines 347-352, the old way calls shapePixels with poseOf(rc.box, move) and then removeShape. That takes the shape of his rub-out (a horizontal band), fits it onto whatever black ink sits in the box on each frame, and erases it. The two legs were the only black ink there, so it cut the same straight strip (y 986-1031) out of both figures on all 272 frames. It never knew what a foot is. It only knew that a band of black ink sat in a box.

The brain (flowTrack.stepFlow) would also fail on feet, for a different reason. A foot, a leg and the other figure are all the same black and all connected. The 8x8 block motion cannot tell which way a thin line slides along itself (the aperture problem). The per-place colour model sees no difference between foot and shin. Memory take-back and new-part growth can flood up the leg, or into the other figure's foot at the handshake when the two touch. Colour, flat pieces (segment) and "inside the box" can never separate parts of one black figure. Only the geometry of the line can: where the line ends and how far along it you are.

**Algorithm:**

Name: "along-the-line part" (geodesic tip tracking). New file src/lib/multiFrame/linePart.ts, used only for black or grey ink joined to a figure (the branch pieceRecipe now hands to the old line way).
1. Learn on his frame (learnLinePart). Ink = dark, grey-ish pixels (the existing isLine test). E = ink he erased; K = ink he kept that touches E.
   - The tips are the end pixels of E farthest from K, measured along the ink (BFS distance through ink pixels only). One tip per piece of E, so 4 feet of 2 figures = 4 separate seeds.
   - For each seed store: L = its arc-length from tip to ankle (where E meets K); line width w (from distanceTo in shapeFollow.ts); and the ankle's direction.
2. Follow each tip on the other frames (followTip), going both directions from his frame like trackThingFlow:
   - Predict the tip from the previous frames (motion of the figure's ink near the tip, with stepFlow's whole-thing shift restricted to a window of about 6w).
   - Snap to the nearest real line end or corner within reach whose path back along the ink reaches the same ankle side.
   - No candidate, or two candidates within 2w (the other figure's foot): "not sure", left alone.
3. Cut by arc-length, not by box (partMask). From the tip, BFS through ink up to distance L. The edge of that set is a cut ACROSS the line at the ankle, so it can never be a horizontal strip.
   - The walk stops at ink that is wider than 1.6w or that runs as a long straight line beyond the figure (a ground line).
   - Add the soft-edge pixels around it (withOutline R = 2).
4. Change: remove = fill those pixels from stillBehind / behindOf (page or background colour), as applyTracked already does. Recolour = paint and blend the edge. Nothing outside the mask is written, so legs above the ankle are byte-identical.
5. Log every frame to multiframe-log.jsonl: tip, L, the cut point, and the reason a frame was left alone.

**His handshake feet:** The 4 feet are 4 tips. Each is followed by its own tip track. Each frame removes only the ink within arc-length L of that tip, so the cut follows the line at the ankle, whichever way the foot points (arc-length does not change when the foot turns). The leg above the ankle is never in the mask.

Foot on the ground line: the walk stops where the ink widens or runs as a long straight line beyond the figure. If his frame shows that he kept the ground, that kept ink is a learned stop. Feet of the two figures close together or touching: each tip is claimed once, and if two tips come within 2w the frame goes grey and is left alone, never cut.

**Hours:** 5

## Critic: Critic, meeting 2. I read the brief and the live code (read-only): teachFromBox.ts pieceRecipe ~L405-417, pieceTrack.ts thingOnOwn ~L85-95, v1FixVersion.ts ~L340-357, 869-917, and V1FixBar.tsx L296-297 and L689-731.

What the code shows about his strip. V1FixBar.tsx L296 is `const wholeBox = true`, and its comment says "an erase: everything in the box goes". L716 sets `step = boxStep(l)` and L718 sets `op.tidy = true`. v1FixVersion.ts L917 then runs `applyFix(raw, op.erase, ..., op.move, op.tidy)` on every frame. The comment at L713 says it plainly: "a foot has another shape on every frame, the box he SEES on it is what is taken". His strip sat at the same place (y 986-1031, x 695-1293) on all 272 frames no matter where the legs were, and that is what a box that never moves would do. So the pragmatic engineer's cause is the right one. Members 1, 2 and 4 blame greyThing or shapePixels/removeShape. Those paths could also cut strips, but they fit the box to each frame's ink and do not explain one fixed strip on every frame. Their switch-offs only change pieceRecipe and makeFixVersion's shape branch, so they would leave V1FixBar's wholeBox/tidy path (and the `rub = boxStep(l).erase` at L731, applied at L915) working. With those three switch-offs, his test would most likely still cut the strip. No log was written for that run, so the cause still has to be confirmed by replaying his saved op offline. Nobody listed that as step 0.

9 minutes: no proposal can solve his goal in 9 minutes, and all four say so. The only thing that fits is a switch-off, and it needs Arthur's OK before any code change. Stopping the destroyer (no edit lands on other frames unless it is understood) is not the same as reaching the goal (the feet gone on every frame).

Two mistakes are shared by members 3 and 4. (a) "ink within walking distance L of the tip" is a ball that spreads along the ink, not a path. Wherever another line touches within L (an extra hand on a leg, a hand at the handshake, a crossing arm), the ball spreads onto that line. That is today's leg nick again. Member 4's "stop where ink is wider than 1.6w" does not stop it, because the leg is the same width. Member 3's 1.6x count check only catches big leaks. (b) Learning L from his rub copies how sloppy his rub was. Only member 1 snaps the cut to a real ankle corner.

**Vector-graphics / line-art expert (ink skeleton way)** — on his handshake: Assuming the strip path is also switched off (his switch-off does not cover V1FixBar wholeBox/tidy, so as written the strip comes back first). Frame by frame: on his frame the rub is split into 4 pieces: 4 end chains, each cut at corner #1, the ankle. On stepping frames, each hip is followed and 4 foot ends are matched one-to-one, so on clean frames each foot is cleared up to a cut across the leg at the ankle. Legs stay untouched and there is no strip. That is the best result of the four. Frames where one figure's legs cross mid-step: an X joint sits low on the leg. Going straight through it usually works, but where a foot crosses the other shin the scores tie and the frame is NOT SURE, so both feet of that figure stay on those frames. Expect a band of grey frames on every crossing of a step. Rounded toe with no ankle bend: the corner snap fails and it falls back to length L, so the cut may be a little high or low (a small stump or a bit of foot left). The hands touching at the handshake do not affect the feet, because the feet are far from the joined component. Soft video edges make spurs, and a pruned short foot can disappear from the graph, which makes that frame ABSENT, so the foot is left on it. Most likely outcome: feet gone on about 85-95% of frames, the rest grey and needing drags. No strips, no stumps. Not 100% in one go.
- still fails: His switch-off leaves the real strip path (V1FixBar.tsx L296 wholeBox, L716-718 boxStep+tidy, L731 rub, v1FixVersion L915/917 applyFix tidy) working, so as written the strip would most likely still happen; Ninja extra hand on 3 frames touching a black leg: on the touching frames the hand's end chain meets the leg at a junction. The SHARED pixels are kept, so a black stub of the hand stays where it lies on the leg. If the hand is a filled fist blob, its skeleton is several spurs, and length L +/-30% may fail, so the frame is NOT SURE and the hand stays. Good point: frames without the hand get 0 changes.; Recolour one arm while the figure spins: the arm shortens on screen as it points at the camera (length outside +/-30%), so it becomes NOT SURE on many spin frames and stays black there. When the arm crosses the torso or the other arm, one-to-one matching can swap left and right after the crossing, and then the WRONG arm gets painted on the frames after the crossing. Black stripes are left where it crosses (SHARED kept black).; Not in 9 minutes: about 7 h. Thinning plus the graph for 272 frames is guessed at about 10 s, which can break the 5-second blue box unless it is done progressively.

**Pose-tracking expert (figure as a skeleton: head + limb chains, ends = hands/feet)** — on his handshake: With the strip path also off (his switch-off names v1FixVersion/pieceRecipe, not V1FixBar wholeBox, so the strip probably stays). Heads are found (H3 draws filled discs or rings), and the geodesic split at the handshake works for the feet. The flaw: the recipe is 'last X percent of each LEG chain'. On frames where the two legs cross mid-step, the cross is a new junction, so the leg chain from that junction to the foot is much shorter. X percent of a short chain cuts too little (most of the foot is left), or, if the chain from the hip is used, too much. Its own check 2 (+/-3 px) would fail on those frames. If an ankle is drawn as an L that makes a small junction, or a foot touches the other figure's foot, the 'wrong number of ends' rule marks the frame UNSURE. Expected: clean on frames where the legs are apart, foot remnants or UNSURE on every crossing frame, and many UNSURE frames on smeared fast steps. No strips.
- still fails: The switch-off misses V1FixBar wholeBox/tidy, so the strip probably continues; A cut measured as a percent of the chain breaks whenever a crossing splits the chain. It must be an absolute arc length from the end.; Ninja extra hand touching a leg: the hand's end chain hangs off the leg (not near the right hand where it was learned), so 'joins within 1.5 line-widths of the same place' fails and the hand is NOT removed on the touching frames. On its own frame the parse can count 3 legs and call the extra hand a LEG, and then it goes wrong for the feet too.; Recolour arm while spinning: shoulder and hip come from 'neck chain -> first junction', but when an arm crosses the torso there are extra junctions, so the shoulder is found in the wrong place and the torso may get painted. Left and right arms swap on the spin (it says so itself).; Most rules of the four (head, shoulder, hip, 2+2 limbs): this is a hand-built stick-figure template, which goes against his 'never hard-coded' rule and breaks on weird-looking figures (ARTHUR_RULES: he can look however I want).; About 6 h; speed is an estimate, not measured.

**Pragmatic engineer (smallest change that works this hour)** — on his handshake: Switch-off: the only correct one. With wholeBox=false, no boxStep/tidy and rub=l.full.erase, the fixed strip cannot come from V1FixBar any more. That is confirmed against L296/716-718/731. Algorithm on the handshake: it says 'his rub covers 2 feet -> 2 parts', which is wrong: two figures have 4 feet. The 8-connected split of the ink inside the rub gives 4 parts if the feet are apart. On his frame, if one figure's feet touch or cross inside the rub, they are ONE part with two tips. Then 'pick the end nearest the predicted tip' plus the BFS ball of L takes one foot plus the other foot and some shin. The '3x3 thinning' is not real thinning, so soft toes give fake ends, and 'nearest end' can snap to a fuzzy spur, which leaves part of the foot. 8x8 block motion on thin lines has the aperture problem, so on fast steps the prediction slides along the leg and the nearest end may be the KNEE side of a crossing. Count 0.6-1.6x and angle 70 degrees catch some of it; the rest becomes a wrong cut. Expected: clean on most frames where the feet are apart, some wrong or partial feet on crossing or fast frames, and grey frames left alone.
- still fails: Says 2 feet; it must be 4 parts, and a merged part (feet touching on his frame) is not handled; The BFS ball from the tip leaks into any line that touches within L; Ninja extra hand touching a black leg: the ball from the hand's tip spreads onto leg pixels within L, which nicks the leg again. The count check (<1.6x) does not catch a small nick.; Recolour one arm while spinning: L from the hand end along the ink stays the same while the arm shortens on screen, so it runs past the shoulder into the torso and paints the body (it admits that if his stroke covers the body, that body ink becomes part of the arm). Left/right swap at the crossing.; 3 h is optimistic for the algorithm, but the switch-off part is small

**Skeptic** — on his handshake: Best definition of the part (a tip plus arc length, so turning the foot does not change it), and the best strip detector in its proof. Switch-off: it names pieceRecipe/makeFixVersion shapePixels, not V1FixBar wholeBox/tidy, so as written the fixed strip most likely continues. Algorithm: 4 tips, 4 seeds. 'Snap to the nearest line end or corner whose path back reaches the same ankle side' is good on frames where the legs are apart, and the foot goes with a cut across the line. On crossing steps, two candidates within 2w mean grey and left alone. Like member 1, but without a skeleton the 'corner' is guessed from a noisy edge. partMask is a BFS ball: at the ankle it stops near L, but where the toe touches the other foot or the ground line the ball spreads. The 'wider than 1.6w / long straight line' stop catches a ground line, but not a touching foot of the same width. Expected: feet gone on most frames, grey on crossings, a few frames with a nibble of the other foot when feet touch.
- still fails: The switch-off misses V1FixBar wholeBox/tidy and the rub path; BFS ball leak: same flaw as the pragmatic engineer; Ninja extra hand touching a black leg: 'within 2 line-widths of another path -> not sure' fires on every touching frame. So of the 3 frames, the touching ones are grey and the hand stays, and he must drag. If the check is missed, the ball nicks the leg. No leg damage only because it does nothing.; Recolour arm while spinning: L from the hand to the shoulder junction is fixed while the arm shortens on screen, so it paints the torso unless it marks the frame not sure, and on a spin most frames are crossings, so most are grey. In practice the arm is red on a few frames, and the rest are grey or wrong.; About 5 h, not 9 minutes

**Verdict:** The honest answer for Arthur: nothing gets his feet test fully right in 9 minutes, and anyone who promises that is making another plan that only sounds good. What CAN be done in about 9 minutes, after Arthur OKs it, is to stop the strip for real. Use the pragmatic engineer's switch-off, the only one that hits the real code: in V1FixBar.tsx set L296 wholeBox to false, drop boxStep/tidy at L716-718, and make L731 rub use l.full.erase. Also have applyFix in v1FixVersion refuse tidy for Multi-Frame ops (L915/917). Then anything not understood changes only his own frame and shows grey. Members 1, 2 and 4's switch-offs miss this path, so the strip would probably keep happening.

Before building anything else, one cheap offline check: replay his saved handshake op (v1 -> v2) and confirm the strip comes from boxStep+tidy. That run left no log, so the cause is the best reading of the code, not yet proven.

For the real fix (several hours, not minutes), build a hybrid:
- Member 4's definition of the part: a tip plus length along the line, learned from erased versus kept ink, 4 seeds for 4 feet.
- Cut along member 1's skeleton CHAIN, not a ball: walk only the tip's own chain, stop across the line at the snapped ankle corner, and keep pixels shared with another line. This fixes the leak into a touching leg.
- Member 1's one-to-one matching, so two feet never take the same line.
- Grey 'not sure' on ties.
- Reject member 2's named-figure template: too many hard-coded rules, and it breaks whenever a crossing splits a chain.

Still open in every proposal: recolouring an arm while it spins. Its length on screen changes and left and right arms swap, so expect many grey frames that need his drags. Tell Arthur this plainly.

Proof before Arthur sees it: all 272 frames, zero changed pixels outside the per-frame part masks, the strip detector (not the same row on more than 3 frames), the remaining leg length within +/-10%, 0 changes on the ninja frames without the hand, and a contact sheet I look at myself.

## Critic: Critic, meeting 2. I read the brief and the code (read-only) in /Users/arthurcarlin/Projects/diamond-review/hand-editor.

Plain answer first: no proposal can rub out his handshake feet on all 272 frames in 9 minutes, and all four say so honestly. The only thing that fits in 9 minutes is stopping the strip cut. Even that is only safe if it shuts off ALL the box-erase paths, and three of the four proposals name only one.

1. The diagnoses disagree. One proposal finds the likely real cause; the other three name paths that can stay switched on after their fix.
- V1FixBar.tsx line 296 has `const wholeBox = true` (it is always on). Line 716 uses `step = boxStep(l)` and line 718 sets `op.tidy = true`. boxStep (line 195) takes the rectangle around his whole rub-out plus 5 px and erases it on every other frame. A rub-out over both figures' feet gives a rectangle about x 695-1293, y 986-1031. If the box is not moved, the same rectangle is cut on every frame "wherever the legs are". That is exactly Arthur's strip. Line 731 (`rub = boxStep(l).erase`) does the same for frames where he placed the box. Only the Pragmatic engineer named this.
- The other two box paths are also real. The Vector and Pose proposals blame the greyThing "region" rule (teachFromBox.ts lines 50-52: "what is of its brightness INSIDE HIS BOX"). The Skeptic blames shapePixels(poseOf(rc.box)) and then removeShape (v1FixVersion.ts lines 347-352). They exist, but they are box-shaped erases that move with the box.
- No flight log was written, so I cannot be 100% sure which one ran. A fixed rectangle points most to boxStep plus tidy.
- So the switch-off must kill all three: boxStep/wholeBox/tidy/rub in V1FixBar.tsx, the region rule in line(), and the shapePixels-by-box remove. The Vector, Pose and Skeptic switch-offs only touch teachFromBox/makeFixVersion, which may leave the strip-cutter running.
- The routing itself is confirmed. teachFromBox.ts line 410 says "Black joined to a stick figure (an arm) keeps the line way". Line 416 returns null when thingOnOwn finds no piece of its own, which is what happens when the whole stick figure is one black piece.

2. What fits in 9 minutes: a 3-place switch-off plus a short replay.
- The 3 places: (a) set wholeBox to false and drop the boxStep/tidy/rub branches; (b) in line(), do not return the region recipe for ink joined to a figure; (c) the shapePixels-by-box remove gives "not sure" for joined ink.
- The replay: his exact handshake op on about 3 frames (his frame, one far frame, one contact frame). Pass means his frame is changed and the other frames are byte-identical to v1.
- This stops the damage. It does NOT reach his goal: the feet would be gone on his frame only.
- Side effect: boxStep was added on Nov 28 19:10 for his earlier feet test (multiframe-feet-removed-nov28.png). Turning it off may bring back the "bits left on other frames" for that kind of case. That must be said to Arthur, not hidden.

3. The real fix. The Pragmatic and Skeptic proposals are the same core idea: start at the foot's free end and take only the ink within a walking distance L along the line. That is the right one to build.
- Measuring along the line makes the cut go across the leg at the ankle, never a flat row.
- Use the Pragmatic routing plus the Skeptic's extras: each tip claimed only once, the ground-line stop, and protecting ink that belongs to two lines.
- Vector (ink graph, 7 h) and Pose (heads, hips, named limbs, 6 h) need a lot of joint/corner/head rules. On soft video edges those break often, so there would be many grey frames. Pose is also close to a hard-coded "this is a figure" rule, which breaks his never-hard-coded rule.

4. Hand-waving I found:
- "Quick 3x3 thinning" to find line ends is not a real algorithm. It needs real Zhang-Suen thinning plus spur pruning inside the search box.
- Block motion on thin lines cannot see a line sliding along itself (the Skeptic's point). Feet can move tens of pixels per frame at 1984 wide, so a 24 px search may lose them on fast steps. That is not measured.
- "Corner = ankle" (Vector, Skeptic) is fragile when a leg is straight or on tiptoe.
- The proofs that say "zero changed pixels outside the mask" mostly test the code against itself, because the mask comes from the same code. The independent checks are what count: the strip detector, the leg length after the edit compared with before, and contact sheets looked at by eye.

5. Speed and memory: all four are fine in TypeScript on the 8 GB Mac if they work only inside a small window around the figures and process one frame at a time. Thinning plus walking in that window is milliseconds per frame. None of them would break the 10 exam tests if the new path runs only for ink joined to a figure, but that has to be re-run, not assumed.

**Vector-graphics / line-art expert (ink skeleton way)** — on his handshake: The diagnosis is half right. It blames the greyThing region rule, but the fixed-rectangle strip fits V1FixBar boxStep plus tidy better (wholeBox = true at line 296, boxStep at lines 716-718). Its switch-off leaves boxStep running, so after the switch-off alone the strip could still appear.

If fully built, I predict:
- His frame: 4 foot pieces, correct.
- Standing frames: feet cut across at the ankle bend, legs untouched. This part is good.
- Stepping frames (legs crossing, a foot passing the other ankle): the joint/degree structure changes from frame to frame, the X-crossing straight-through pick is a coin toss, and many frames turn NOT SURE (grey), so the feet stay on those frames.
- Frames where a foot touches the ground line: the free end disappears into the ground line and the frame goes grey.
- Frames where a foot has no clear ankle bend: falls back to length L. That is fine.
- Handshake contact frames: the hip-joint following can mix up which joint belongs to which figure when the hands join the two figures into one component.

Net result: feet gone on most frames but not all, with patches of grey frames. No strips.
- still fails: The switch-off misses the V1FixBar boxStep/tidy/rub path, so the strip may still come back; Too much depends on a stable joint and corner structure on soft video edges: spurs, merged joints, and an ankle 'corner' that is not there on straight or tiptoe feet; Following the hip joint 'by nearest joint of the same degree' is hand-waving: the degree changes when the legs cross or the hands join; 7 h, cannot be done today together with the proof; Proof check (1) is circular (the mask comes from the same code)

**Pose-tracking expert (figure as a skeleton: head + limb chains, ends = hands/feet)** — on his handshake: Same diagnosis gap: it names the line/box way in teachFromBox and makeFixVersion but not V1FixBar boxStep/wholeBox, so its switch-off may not stop the strip.

If fully built, I predict:
- Frames where heads and hips parse cleanly: the last X% of each leg chain is erased along the line. Good.
- H3 frames with a filled-disc head, a coloured or thick body, motion smear, or legs crossing (wrong number of ends): UNSURE, so the feet stay there.
- The 'last X% of every leg chain' rule: when a leg is bent or crossed, the share-of-length cut moves along the leg. The cut is at a share of the chain, not at the real ankle, so on frames where H3 draws the leg longer or shorter it cuts into the shin or leaves part of the foot.

Net result: no strips, a fair number of grey frames, some stumps or leftovers on frames where the leg looks different.
- still fails: Head/shoulder/hip/arm/leg naming is a hand-built figure template, which leans toward hard-coded rules that break on non-standard H3 figures; The 'last X% of the chain' rule is not 'the foot' when the leg looks different on a frame; The switch-off misses the boxStep/tidy path in V1FixBar.tsx; Speed of 20-50 ms per frame is a guess, not measured; 6 h, not today

**Pragmatic engineer (smallest change that works this hour)** — on his handshake: The diagnosis matches the evidence best. wholeBox = true plus boxStep plus op.tidy erases the fixed rectangle around his whole rub-out (both figures' feet) on every frame, and line 731 does the same through rub. Its switch-off kills that path, but it should also explicitly block the greyThing region recipe and the shapePixels-by-box remove for ink joined to a figure.

If fully built, I predict:
- His frame: 2 parts, one joined foot-blob per figure. 'His two feet give 2 parts' undercounts if he rubbed 4 feet. The 8-connected split handles any number, which is fine.
- Standing and slow frames: each toe end is found and the ink within walking distance L is erased. The cut goes across the line at the ankle, and the legs are byte-identical. Correct.
- Fast steps: block motion along thin lines (the aperture problem) plus a 24 px search may lose the toe, and the frame goes grey.
- Mid-step, when the two feet of one figure pass each other: two ends equally near, so grey. Correct and safe.
- Foot on a ground line: the walk leaks into the ground until the count check flags it, then grey.
- Contact frames: the feet are far from the hands. Fine.

Net result: feet gone on most frames, a list of grey frames that need one drag each. No strips.
- still fails: The '3x3 quick thinning' for finding ends is hand-waving: it needs real thinning plus spur pruning; A 24 px nearest-end search is likely too small for fast steps at 1984 px wide (not measured); Extra black hand lying ON the arm: no protection for ink shared by both lines, so it erases the arm under the hand (the Skeptic and Vector proposals have that protection); The claim that the count check catches crossings is weak: a walk limited to L does not grow much, so a crossing inside L can slip through; The extra-hand case leans on the existing trackThingFlow lost/gap logic, which is the logic that already over-spread to about 100 frames; 3 h is optimistic; the proof adds more

**Skeptic** — on his handshake: The diagnosis names shapePixels(poseOf(rc.box)) plus removeShape in v1FixVersion. That box moves with the follow, so it does not easily explain a fixed y 986-1031 strip. The likelier culprit is V1FixBar boxStep plus tidy, and its switch-off (pieceRecipe/makeFixVersion) may leave that running.

If fully built (the same along-the-line core as the Pragmatic plan plus extras), I predict:
- Standing and slow frames: the foot is erased along the line up to distance L, and the legs are byte-identical.
- Ground line: the walk stops where the ink widens or runs on as a long straight line. That is better than the Pragmatic plan.
- Each tip claimed only once: no foot can take another foot's place.
- Feet within 2 line-widths at contact or mid-step: grey.
- Fast steps: the same prediction weakness. The 6w search window may lose the toe, and the frame goes grey.

Net result: the best expected outcome of the four, but still some grey frames that need drags.
- still fails: The switch-off likely misses the real strip path (wholeBox/boxStep/tidy/rub in V1FixBar.tsx); 'Snap to nearest line end OR corner' is vague: corners are fragile on soft edges; Tip prediction on thin lines is weak on fast steps (not measured); 5 h plus the proof, not 9 minutes

**Verdict:** No plan reaches Arthur's goal (feet gone on all 272 frames) in 9 minutes. Saying otherwise would be the "sounds cool" failure he is angry about.

1. NOW (fits in about 9 minutes):
- Switch off every box-erase for ink joined to a figure:
  - (a) V1FixBar.tsx: wholeBox to false, and remove the boxStep/op.tidy branch (lines 716-718) and the boxStep-based rub (line 731).
  - (b) teachFromBox line(): no greyThing region recipe for joined black ink.
  - (c) v1FixVersion shapePixels-by-box remove: gives "not sure" for joined ink.
- Prove it by replaying his exact handshake op on 3 frames, one at a time: his frame changed, the other frames byte-identical to v1.
- Tell Arthur plainly:
  - the strip can no longer happen;
  - the feet are removed only on the frame he edits until the real fix is built;
  - the earlier Nov 28 feet-box behaviour is turned off.

2. NEXT (one focused build, about 4-5 h): the along-the-line part method (start at the foot's free end, take only the ink within a walking distance L along the line).
- Base: the Pragmatic routing and wiring (pieceRecipe new branch, trackOn, applyTracked).
- Plus from the Skeptic: each tip claimed only once, the ground-line and wide-ink stop, and keeping ink that belongs to two lines (so an extra hand on an arm leaves the arm).
- Plus real Zhang-Suen thinning with spur pruning inside the search window only.
- Drop the Vector joint graph and the Pose head/hip template.

3. PROOF before Arthur sees it, offline, one job at a time, on his 272-frame handshake:
- 3a: strip detector: no changed-area edge sitting on one row across a leg.
- 3b: leg length from hip to cut is the same as on his frame ±10%. Measure the lengths with a separate simple check, not with the same code that makes the mask.
- 3c: no foot end left past the cut.
- 3d: count of grey frames listed and under about 10%.
- 3e: a contact sheet of before/after on every 17th frame plus the step and contact frames, looked at by eye.
- 3f: the 10-test exam still 10/10.
- 3g: then the extra-hand, arm-recolour and crossing cases.

Main unproven risk: losing the foot on fast steps (thin-line motion). Measure it first, on 20 frames, before building the rest.

## Critic: Critic, meeting 2 (read-only check of the hand-editor code; I ran nothing).

First, a fact check on WHY the strip happened. The four members name three different causes, and the code has all three paths that cut strips:
(a) V1FixBar.tsx line 296: `wholeBox = true`. boxStep(l) (line 195) turns his rub into the rectangle around it plus 5 px. Line 716 uses that rectangle as the step, line 718 sets op.tidy, line 689 uses it for the PREVIEW too, and line 731 uses it for `rub` on frames where he dragged the box. Then v1FixVersion.ts applyFix (line 142) erases that rectangle, and its tidy sweep also takes off nearby bits.
(b) v1FixVersion.ts lines 346-352: shapePixels(poseOf(rc.box, move)) then removeShape. This is the line way.
(c) Line 356: greyThing(greyBoxAt(rc.box)) then clearGrey, the "every pixel of its brightness in the box" rule.
The fact that matters most: the strip sat at the SAME y 986-1031 on all 272 frames, while the figures moved. That fits path (a) best: a fixed rectangle with move = 0 when nothing was understood. teachFromBox.ts line 416 returns null when thingOnOwn finds nothing (one joined black figure gets skipped), so nothing was understood.
Only the Pragmatic engineer names path (a). The switch-offs of the Line-art expert, the Pose expert and the Skeptic only touch (b) and (c). Ship any of those three alone and the same strip can come back.
The 9-minute switch-off must kill all of these: wholeBox, boxStep at lines 689, 716 and 731, op.tidy from Multi-Frame, the shapePixels/removeShape removal and the greyThing region removal for ink joined to a figure. Each path must also write a line to multiframe-log.jsonl, so a missing log can never again hide which path ran.

What all four share, and the risk none of them guards fully: on some frames a foot is foreshortened, hidden or drawn straight on with the leg. Then "the last L pixels along the ink from the end" is SHIN, not foot. Ink count, length and the 0.6-1.6x checks cannot catch this, because a piece of leg as long as the foot has the same ink count.
The one hard guard that makes it impossible: a frame is changed only if an ankle bend is found at arc length L +/-25%, bending the same way as on his frame, and the knee is never inside the mask. The knee is the next bend or a 3-way joint. The remaining leg (hip to cut) must keep at least 85% of its length on his frame. Otherwise the frame is not sure and left alone.

More guards every version needs, checked on each frame BEFORE writing anything:
- The mask is only thin ink plus a 2 px rim. Nothing outside it changes.
- Feet are matched one-to-one, so two foot tracks can never grab the same foot and leave the other one on.
- No mask may touch ink that leads to the other figure's head (graph ownership).
- The walk stops at ink wider than 1.6x the line width, or at a long straight line (a ground line).
- Shape check against the previous frame after the motion.

Honest limits:
- None of the four can be built and proven in 9 minutes. All four say so, and that is correct.
- A "less than 5-10% not sure" pass mark is about 14-27 grey frames out of 272. That breaks his "drag once, twice at most". So a drag must re-anchor every grey frame next to it, and the proof must count drags, not only grey frames.
- Feet left on only some frames means a flickering foot. It is not destroyed, but he will see it as a fail. The proof must show how many frames each foot is still on.
- Risk to the exam: the bike-wheel recolour passes on the line way today. If that wheel touches the rider's ink, switching the line way off for "ink joined to a figure" could break that exam test. Rerun the exam right after the switch-off.

**Vector-graphics / line-art expert (ink skeleton way)** — on his handshake: His frame gives 4 foot pieces, each stored as 'free end to corner #1, length L, on the chain to hip H'. On normal stepping frames: the right foot is found, the cut goes across the line at the ankle, and the legs and the joined hands are untouched. This is the best of the four. Frames where a foot points at the camera, or the leg is straight with no bend: its own risk list says the corner snap 'falls back to length L from the end'. That fallback erases L of shin. Corner #1 can also be the KNEE when the ankle bend is missing, which cuts away the whole shin. Frames where feet cross mid-step, or where the two figures' feet meet near the handshake: one-to-one matching plus the margin rule make them not sure (left alone, never cut). Spurs on soft edges can look like extra 'free ends', but the one-to-one match by length and bend direction mostly rejects them. With the old paths left on (wholeBox in V1FixBar is not in its switch-off), any case the new path refuses can still fall to the box strip.
- still fails: The 'fall back to length L' when no ankle corner is found erases shin. Remove the fallback: no corner means not sure.; Corner #1 can be the knee on a straight-foot frame. The corner must sit at L +/-25% and bend the same way as on his frame.; The switch-off only kills greyThing thin, not V1FixBar wholeBox/boxStep (lines 296, 689, 716, 731) or applyFix tidy. The strip can come back.; Not-sure frames on crossings and handshake contact need drags. It does not say one drag fixes the grey frames next to it.; 7 h estimate. The thinning spends a lot of time on every frame. The blue box under 5 s is not proven.

**Pose-tracking expert (figure as a skeleton: head + limb chains, ends = hands/feet)** — on his handshake: It finds each figure's head, shoulder and hip, then the 2 legs, and erases the last X% of each leg chain on every frame. On clean frames this works. But X% is a share of the WHOLE leg chain (hip to toe). When a leg bends at the knee or is foreshortened, its chain length changes, so X% hits the wrong spot: it erases part of the shin, or leaves part of the foot. If a foot is a separate short branch after an ankle joint, the 'leg chain' ends at the ankle, and X% eats the shin. The rule 'all 4 legs' would also take a foot he did NOT rub if his rub missed one. Strict parsing (wrong number of ends means UNSURE) on soft video edges and step smear likely makes many frames grey. Nothing gets destroyed there, but the feet stay on those frames, so they flicker and he must drag a lot. Head detection (ring or disc) plus Dijkstra splits the figures well at the handshake. The feet are far from the joined hands, so the wrong figure is not a real risk here.
- still fails: X% of chain length is not the foot when the leg bends or is foreshortened. Use arc length from the tip plus the ankle-bend guard instead.; 'Every leg chain' learns more than he did. If he rubbed out 3 feet, it takes 4.; The most hand-built rules (head, neck, shoulder, hip, 2+2 limbs). It breaks on non-standard figures and goes against his 'never hard-coded' rule.; Strict parsing makes many grey frames, so the drag count goes over his 'once, twice at most'.; Its switch-off misses the V1FixBar wholeBox/boxStep path and applyFix tidy.

**Pragmatic engineer (smallest change that works this hour)** — on his handshake: Its switch-off is the only correct and complete one. It kills wholeBox/boxStep, the rub path and tidy, which is the path that matches a strip at a fixed y 986-1031. Done alone, his feet rub-out would change only his own frame: nothing destroyed, goal not met. Its new 'figure part' way: block motion predicts the place, it snaps to the ink end nearest that prediction within 24 px, then takes the ink within walking distance L of that end. Ways it fails on the handshake: (1) While stepping, a figure's two feet are often within 24 px of each other. With no one-to-one match, both foot tracks can snap to the same foot, so one foot stays on, and the next frame follows from the wrong foot (the error carries on, because the mask replaces the track). (2) Feet move fast during steps, and block motion on thin black lines has the aperture problem. The end can move more than 24 px, so it is lost or picks the other foot. (3) On a foreshortened or straight-on foot frame, L of shin goes. The count check (0.6-1.6x) passes, because the same length of line has the same ink count. The 70-degree angle check is too loose to catch it. (4) A '3x3 quick thinning' is not real thinning. Fuzzy toes give fake ends.
- still fails: No one-to-one match between the 2-4 foot tracks. Two tracks can take the same foot, so a foot is left on, and the error carries on to the next frames.; The count and angle checks cannot tell foot from shin. It needs the ankle-bend-at-L guard plus a remaining-leg-length guard.; The 24 px nearest-end search during fast steps can grab the other foot.; Recolouring an arm depends on his stroke stopping at the shoulder, so the body can turn the arm's colour.; The 3 h estimate is too low for the guards it is missing.

**Skeptic** — on his handshake: Same core as the Line-art expert: tip plus arc length L, a cut across the line, each tip claimed once, the walk stops at ink wider than 1.6w or at a long straight line (good ground-line and joint guard), and not sure when two tips are within 2w. It is the best on the ground line and the other figure. 'Snap to the nearest real line end OR CORNER' is dangerous: on a frame where the toe end is hidden, the nearest corner can be the knee, and walking L from the knee eats the thigh or shin. Prediction from the 'motion of ink near the tip' still has the thin-line aperture problem. It has no hip or graph ownership, so at the handshake it can only tell the figures apart by distance (2w), not by which figure the ink belongs to. That is fine for the feet, but weak for recolouring an arm at the handshake. Its strip check (the same top row on more than 3 frames in a row) is a good proof check.
- still fails: Snapping to a 'corner' can snap to the knee. Only a free end may be the tip, and the ankle bend must be at L.; No ownership by figure. A hand-recolour at the handshake contact relies only on the 2w distance.; Its switch-off misses V1FixBar wholeBox/boxStep and applyFix tidy.; Its 'every 17th frame' proof sheet can miss the exact frames where a foot is foreshortened. It needs an automatic check on all 272 frames.

**Verdict:** The simple answer for Arthur: nobody can build and prove the real foot fix in 9 minutes. The honest estimate is about 5-7 hours plus the proof. Promising it in 9 minutes would be the next "sounds cool" fail.

What fits in 9 minutes and makes his animation never worse: the Pragmatic engineer's COMPLETE switch-off. Turn off wholeBox and every boxStep use (V1FixBar lines 296, 689, 716, 731), stop op.tidy from Multi-Frame (applyFix), and turn off the shapePixels/removeShape and greyThing region removal for ink joined to a figure (v1FixVersion lines 346-356). Each path also writes a log line. After that, a part of a stick figure the app does not understand changes ONLY his frame and says so plainly. Then rerun the 10-test exam, mainly for the bike-wheel recolour.

The build to choose afterwards: the Line-art expert's ink skeleton (graph ownership, one-to-one matching, a cut across the line, shared pixels kept, ABSENT and NOT SURE frames). Add the Skeptic's stop at wide ink or a straight ground line. Remove every fallback. Add these hard guards on every frame: the tip must be a real free end (never a corner); the ankle bend must be found at L +/-25%, bending the same way as on his frame; the knee is never in the mask; the remaining leg keeps at least 85% of its length; the mask is only thin ink plus a 2 px rim. If any guard fails, that frame is left alone.

Proof on all 272 handshake frames, automatic: zero changed pixels outside the mask, the strip check, the leg-length check, how many frames each foot is still on (flicker), and how many drags it needs (one drag must fix the grey frames next to it). Then a contact sheet that includes the foreshortened and handshake frames, looked at by the PM before Arthur sees anything.

## Chair's decision

CHAIR DECISION, MEETING 2 (Multi-Frame: stick-figure parts)

SIMPLE ANSWER
Nobody can build and prove "feet gone on all 272 frames" in 9 minutes. All 4 members and all 3 critics say so, and I agree. Promising it would be the "sounds cool" plan again. The one thing that fits in about 9 minutes is stopping the strip cut for real. That needs Arthur's OK before any code changes. After it, his feet rub-out changes only his own frame, and the other 271 frames stay exactly as they were. The real foot fix takes about 6-7 hours including the proof.

WHY IT FAILED (I checked the live code, read-only, in /Users/arthurcarlin/Projects/diamond-review/hand-editor)
- teachFromBox.ts pieceRecipe, about lines 409-416: "Black joined to a stick figure keeps the line way". thingOnOwn() (pieceTrack.ts about line 85) skips a black piece that runs far outside his stroke, and a stick figure is one piece. So om0 is null and the function returns null: nothing was understood.
- V1FixBar.tsx line 296: `const wholeBox = true`. Line 716: `step = boxStep(l)`. Line 718: `op.tidy = true`. boxStep (line 195) turns his rub into ONE fixed rectangle: its bounding box plus 5 px, about x 695-1293, y 986-1031. v1FixVersion.ts line 917 `applyFix(raw, op.erase, ..., op.tidy)` erases that rectangle on every frame. That is the fixed strip.
- The same boxStep is also used at V1FixBar line 689 (his own drawn layers) and line 731 (`rub = boxStep(l).erase`, applied at v1FixVersion line 915).
- Only the pragmatic engineer named this path. The other 3 switch-offs would have left the strip-cutter running.
- Two more box-shaped erases exist and can also cut into legs: v1FixVersion lines 346-352 (shapePixels with poseOf(rc.box), then removeShape) and line 356 (greyThing region, then clearGrey).

THE PLAN, IN ORDER

STEP 0. Confirm the cause (about 2 min, free: no node, no app)
- What: open his saved v2 version file for 4f20dd0a/15f1c2b5 and read its stored op.
- Pass: the op has `tidy: true` and one erase rectangle of about x 695, y 986, w 598, h 45, with no track recipe. That proves boxStep plus tidy cut the strip. It is not a guess any more.
- If it shows something else: stop and report to Arthur before Step 1.

STEP 1. Stop the destroyer (about 10 min of code plus about 15 min of proof; only after Arthur's OK; one heavy thing at a time; never restart the app copy)
- (a) V1FixBar.tsx line 296: wholeBox = false. This turns off boxStep at lines 689 and 716 and the tidy at line 718.
- (b) V1FixBar.tsx line 731: rub = l.full.erase (his exact rubbed pixels moved by his box drag), never boxStep(l).erase.
- (c) v1FixVersion.ts makeFixVersion: ignore op.tidy for Multi-Frame ops, as a second lock.
- (d) In makeFixVersion, a REMOVE whose recipe has no track (lines 346-356: shapePixels/removeShape and greyThing/clearGrey) changes NO frame except his own, and that frame is marked "not sure" (grey box). Recolour on the line way stays as it is, because the bike-wheel exam test passes on it today.
- (e) Every one of these paths writes a line to flightLog (multiframe-log.jsonl), so a run can never again leave no log.
- (f) The panel says plainly: "I can't follow stick-figure parts yet. Only this frame changed."
- Proof 1: replay his handshake op on 3 frames, one at a time: his frame, a far frame, a handshake-contact frame.
  - Pass: his frame has the feet gone, and the other 2 are byte-identical to v1.
- Proof 2: rerun the 10-test exam ALONE (no dev server). It must stay 10/10, and the bike-wheel recolour is the one to watch.
- Honest side effect: the Nov 28 19:10 feet-box behaviour (multiframe-feet-removed-nov28.png) is turned off. Tell Arthur.
- Result: no strip can happen again, but the feet are gone only on the frame he edits. GOAL NOT REACHED YET.

STEP 2a. Measure first, as a go/no-go (about 45 min, offline, 20 frames, one job)
- What: on 20 handshake stepping frames, measure two things:
  - how far a toe moves from one frame to the next (max px);
  - whether real Zhang-Suen thinning plus spur pruning gives a clean free end at every foot.
- Go: toes found on at least 18 of 20 frames, with movement inside the search radius.
- No-go: report to Arthur with the numbers. Do not build blind.

STEP 2b. Build the "along the line" foot (about 4-5 h)
This is the hybrid both critics settled on: the Skeptic's part definition, cut along the line-art expert's chain, with the hard guards. Reject the pose-template (named head/hip/limbs), because it means hard-coded rules and breaks when a crossing splits a chain.

New file src/lib/multiFrame/linePart.ts (pure TypeScript, half size via toHalf, only inside a window around the figures, one frame at a time, graphs thrown away after each frame):
1. inkMask: the same ink test pieceRecipe uses (r+g+b < 270, chroma < 40), plus soft rim pixels that touch ink, each with a coverage value a.
2. skeleton: real Zhang-Suen thinning. Prune spurs shorter than 1.5x the line radius (radius from distanceTo in shapeFollow.ts). Build the graph: free ends, junctions, chains with their length.
3. learnLinePart (his frame only):
   - E = ink he erased, K = ink he kept that touches E.
   - Each piece of E that contains a skeleton free end is one seed: 4 feet give 4 seeds; feet that touch on his frame give 2 tips, which means 2 seeds.
   - For each seed store: the tip (it must be a FREE END, never a corner); the cut point where E meets K, snapped to the ankle bend if one is within 25%; arc length L from tip to cut; the bend direction; the line width w.
4. followTip (both directions from his frame, like trackThingFlow):
   - Predict the tip from the last 2 frames' tip motion, with a search radius taken from the Step 2a numbers (not a fixed 24 px).
   - Candidates are free ends only.
   - The 4 tips are matched ONE-TO-ONE to candidates (small assignment), scored by distance, chain length and bend direction.
   - A tie (best not clearly better than second) or no candidate means NOT SURE: grey box, frame untouched.
5. partMask: walk ONLY the tip's own chain (not a BFS ball over all ink), up to arc length L.
   - The cut is drawn ACROSS the line direction at that point, never as a flat row.
   - Mask = that chain's own ink plus a 2 px rim. Pixels that also belong to another chain (SHARED) are kept.
   - The walk stops at ink wider than 1.6w or at a long straight line reaching beyond the figure (a ground line).
6. Hard guards, checked on every frame BEFORE anything is written. If any one fails, the frame is NOT SURE and left alone:
   - the tip is a real free end;
   - an ankle bend is found at L +/-25% and bends the same way as on his frame (no "fall back to length L": that is what eats shin);
   - the knee (the next bend or a junction) is never inside the mask;
   - the leg left after the cut keeps at least 85% of its length on his frame;
   - the mask holds no ink whose chain leads to the other figure's head.
7. A drag on a grey frame re-anchors that tip there (trackFromBox, saved in multiframe-drags.json) and re-follows the grey frames next to it, so one drag fixes a whole run of grey frames.

Wiring:
- pieceRecipe (teachFromBox.ts): the joined-black branch that returns null now returns kind "linePart".
- trackServer.ts trackOn: runs followTip progressively and caches it, so the first box shows in under 5 s.
- v1FixVersion.ts makeFixVersion, track branch: calls pieceTrack.applyTracked. Remove fills from stillBehind or behindOf with a coverage blend; recolour = new*a + behind*(1-a).
- flightLog: one line per frame (found / absent / not sure, and why).

STEP 3. Proof on his real 272-frame handshake, before Arthur sees anything (about 1 h, offline, one job, check free disk first)
- 3a. Zero changed pixels outside the per-frame mask (a whole-picture diff against v1).
- 3b. Strip detector: the changed area's top edge is never the same row on more than 3 frames in a row, and no changed band runs flat across a leg.
- 3c. Leg length from hip to cut equals his frame's +/-10%, measured by a SEPARATE simple checker, not the code that makes the mask (otherwise the check is circular).
- 3d. Re-skeletonize after the edit: no end chain longer than 6 px left past the cut.
- 3e. A flicker count: on how many frames each foot is still on. A drag count: how many drags turn every grey frame right. The target is at most 2 drags.
- 3f. A contact sheet that includes every foreshortened, crossing and handshake-contact frame. The PM looks at each one.
- 3g. The exam stays 10/10, then the cases below.

HOW IT HANDLES HIS OTHER CASES
- Extra black hand on a few frames: it is an extra free-end chain. On frames with no matching free end it is ABSENT and nothing changes. Proof: frames without it have 0 changed pixels. Where it lies on the black leg, the shared pixels are kept, or the frame is not sure. The leg is never nicked.
- Recolour one arm: the chain from the hand's free end to the shoulder junction, found from the graph each frame (not a fixed L), painted with the coverage blend, with shared crossings kept black.
  - Honest gap: while the figure spins, the arm shortens on screen and left and right can swap. Expect grey frames that need his drags. Tell Arthur this plainly.
- A figure crossing another: the crossing is an X junction. The path goes straight through it, the matching is one-to-one, and ties are not sure. The other figure's ink is never in the mask (checked by the head-ownership guard).

HONEST TIME
- Step 0: about 2 min.
- Step 1: about 25 min including the exam.
- Step 2a: about 45 min.
- Step 2b: about 4-5 h.
- Step 3: about 1 h.
- In total, about 6-7 h before Arthur gets the real foot fix.
- Expected result: feet gone on most frames, a short list of grey frames that 1-2 drags fix, never a strip, never a stump. 100% with zero drags is not promised.

WHY THIS PLAN WORKS WHERE THE LAST ONE DID NOT (6 plain lines)
1. Last time the app didn't know what a foot was, so it cut out a box shape in the same spot on every frame.
2. Meeting 1 fixed the "brain", but stick-figure feet never went to the brain, so that fix never touched your test.
3. First we unplug the box-cutter, all 4 places it was hiding, so it can never cut a strip again.
4. Then the app reads the figure like a drawing: it finds the toe at the end of the line and walks up the line to the ankle.
5. It erases only that piece of line, on every frame, wherever the leg moved, and never the leg above the ankle.
6. If it isn't sure on a frame, it leaves that frame alone and shows a grey box, and one drag from you fixes the frames around it.

Files read (read-only):
- /private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/MEETING_BRIEF.md
- /Users/arthurcarlin/Projects/diamond-review/hand-editor/src/components/workspace/ai/v1/V1FixBar.tsx (lines 195, 296, 689, 716-718, 731)
- /Users/arthurcarlin/Projects/diamond-review/hand-editor/src/lib/ai/v1Animator/v1FixVersion.ts (lines 346-356, 905-917)
- /Users/arthurcarlin/Projects/diamond-review/hand-editor/src/lib/multiFrame/teachFromBox.ts (lines 400-417)
- /Users/arthurcarlin/Projects/diamond-review/hand-editor/src/lib/multiFrame/pieceTrack.ts (lines 80-98)

Nothing was run or edited. Every code change above needs Arthur's OK first.
