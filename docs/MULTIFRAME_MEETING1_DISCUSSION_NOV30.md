# Meeting 1 — the full discussion (Nov 30, 10:46)
9 AI members read the real Multi-Frame code. 5 proposed, 3 critics attacked every proposal, 1 chair decided.

## Member: Video-tracking / optical-flow expert

**Why it fails (root causes):**
- Plain answer first: the motion brain is the right idea, but it is built as a greedy one-way chain. Each frame is worked out from the frame before it and from nothing else, and about 20 fixed cut-offs decide the result. So small errors add up (drift). It never asks 'is this pixel on frame B really the thing, or something else that only looks the same?', and each frame decides 'is the thing there at all' alone, so one bad frame passes straight to the next.
- No forward-backward (uniqueness) check. In stepFlow, an 8x8 block of the thing counts as 'found' on B if its colour difference (SAD) is at most 75 per pixel and it beats the whole-thing move by 20% (line 94). Nothing checks that the pixels on B, matched back to A, land on the thing again. When an extra black hand disappears onto a black arm, the hand's blocks match the arm perfectly, and the arm on B would match back to the ARM on A, not the hand. That backward test is the missing signal. Without it the tracker 'claims' the arm for about 100 frames (the extra-hand bug), and with black on black it nicks the leg.
- The aperture problem on flat cartoon pictures. Blocks on a thin black line can slide along the line at no cost, and flat blocks (tex < 600, line 70) are skipped and simply take their neighbours' average move (lines 103-108). On cartoons most of the thing is flat colour or plain line, so most of the motion is guessed, not measured. The guess ignores the thing's edges, so the carried shape spills onto neighbours that touch it.
- Drift with no anchor. trackThingFlow sets d.A = B and d.MA = got after every frame (line 361). The template is always the last found mask, never checked against his own frame's shape. Once 10% of a neighbour gets in, it is carried on as 'the thing' for good. The only anchor is the colour histogram (memory), and that cannot tell two things of the same colour apart.
- 'Is it there at all' is decided by separate cut-offs with no idea of time: count >= 0.12*size, looksLike >= 0.5*look0, rimLike <= rimMax (lines 320-323, 351). Nothing compares 'the thing is here' against 'only the background is here'. stepFlow returns a mask whenever any pixel was carried (line 124), and the colour checks pass whenever the thing's colour is common (black). Nothing stops it flickering on and off, and nothing can say 'it appeared at frame k and left at frame k+4'.
- The edge of the mask is a long list of hand-made per-pixel rules: the sh/p/w blend with 0.88/0.08 (line 173), the 2-pixel rim rule, the memory take-back (49x, 0.35*count+30), new-part growth, hole fill, speck removal. Each one was added to fix one test. Together they disagree on new animations, and each one is a place where 'it ate the rider's leg' can come back. The strong black outlines of a cartoon, which are the natural places to cut, are never used as a cost for cutting.
- Finding the thing again after it was lost (findByMakeup over segment() pieces) works by colour make-up alone. It does not know what the thing is NOT. So whatever it was wrongly on before can be found again, and the same-green-bush mistake can come back.
- Learning is weak and short-lived. A box correction starts a separate re-follow from his box (trackFromBox), adds that frame's colours to the histogram, and is kept in an in-memory Map (corrections) that is lost when the server restarts, holds at most 4 seeds, and is picked by 'nearest correction'. The wrong place where the box was is never stored as 'not the thing', so the same mistake can come back on the next frames: 'it repeats mistakes'.
- Everything runs at half size (992x558). Thin parts are 1 pixel wide and soft video edges blur into neighbours. Half-size masks are scaled up for the edit, which gives smears or nibbled edges even when the tracking was right.

**Proposal:**

PLAIN SUMMARY: keep 'watch it move', but make it work the way trackers that hold up in practice do. (1) Every move is checked both ways, so it can tell 'the hand left' from 'the hand is now the arm'. (2) His frame and every box he corrects are fixed anchors, so it cannot drift. (3) Each frame's mask comes from one cut that weighs all the evidence, instead of 20 rules. (4) 'Is it there' is decided over the whole animation at once, as a few on/off runs, not frame by frame. (5) Every correction also records 'NOT here', so the same mistake cannot come back. This is the classic, free Tracking-Learning-Detection (TLD) pattern plus a graph cut. No AI and no models: pure pixel maths in TypeScript.

STEP 1: motion checked both ways (new file src/lib/multiFrame/flow2.ts, replacing the block search inside stepFlow)
- flowROI(A, B, roi): dense motion inside the thing's area plus a margin, coarse to fine (pyramid of 3 levels, DIS-style: Dense Inverse Search, patch 8, step 4, then smoothing that respects edges). Instead of raw colour difference it compares a census/ternary signature of each 5x5 patch, which survives soft video edges and slight colour shifts. It returns flow F_ab plus a confidence per pixel (how sharp the best match was against the second best).
- flowROI(B, A, roi') for the reverse direction. For each thing pixel p on A: q = p + F_ab(p). The pixel is 'carried' only if |q + F_ba(q) - p| <= 1.5 px (the forward-backward check). If it fails, the pixel is 'not seen on B' (covered or gone), not 'moved'.
- Uniqueness: for each pixel q on B, record which pixel of A claims it (from F_ba). If q's best match back on A is a background pixel (the arm), q is the arm's, even when the hand's forward match landed there. This settles 'extra hand gone onto the black arm' with motion alone.
- Parametric fit: fit one similarity/affine transform to the checked vectors inside the mask with RANSAC. If the inliers split into 2-3 clusters, fit one per cluster (frisbee breaking, wings, a tail). Pixels where the check failed take their cluster's transform. This replaces the 'flat blocks take their neighbours' average' guess.

STEP 2: one cut per frame (new segmentCut.ts with a Boykov-Kolmogorov max-flow of about 200 lines; replaces stepFlow lines 125-259)
- The area is the warped mask plus a 12 px band, about 40-80k pixels, so roughly 10-30 ms per frame.
- Cost of calling a pixel 'thing' combines three signals. Motion: the warped mask, weighted by the forward-backward confidence. Colour: likelihoods for 'thing' and 'local background', taken from his frame, the accepted frames and the anchor frames. The existing 16x16 per-place histograms (lf/lb) are reused but become probabilities, not cut-offs. Shape: his frame's mask warped by the RANSAC transform onto B, then blurred. The shape signal is what decides black on black.
- Cost of cutting between two neighbours: contrast-sensitive, exp(-|dI|^2/2s^2), so cuts fall on the cartoon's own outlines and colour edges. 'Specks', 'holes', 'enclosed eye' and 'grew a wing' then come out of the cut itself, and the rule blocks go.
- Output: the mask plus its cost, E_present.

STEP 3: is it there at all (presence), decided for the whole animation (new presence.ts; replaces looksLike/rimLike/count gates as separate yes/no tests)
- Per frame, two explanations of the area. H1, the thing is there: E_present plus the template score of the aligned reference (NCC or census distance from his frame's pixels, warped). H0, only background is there: how well the area matches the still background (stillBehind, extended to a per-area median of frames where the area is NOT the thing), OR how well B is explained by the background's own motion from A (the bgx/bgy camera move already in stepFlow), PLUS the uniqueness result from step 1 (the fraction of the thing's pixels that went unclaimed or were claimed by background). Score per frame: L_i = cost(H0) - cost(H1).
- Two-state Viterbi (present/absent) over all frames, with a switching cost, so it gives short present runs (extra hand: frames 52-55) instead of flicker, and no 100-frame claim. His frame is forced 'present'. Every box he corrects is forced present at its spot, and every box he drags away or deletes is forced absent.
- The grey/blue boxes are drawn from this, so 'not on this frame' is shown honestly.

STEP 4: anchors and fixing drift (rewrite trackThingFlow)
- Anchors: his frame plus every frame he corrected. Between two anchors, track forward from the left one and backward from the right one. On each frame keep the result whose total cost (forward-backward failures plus cut energy plus template score against the NEAREST ANCHOR, not the last frame) is lower. Where both agree (IoU >= 0.8) it is sure. Where they disagree, show a grey 'please check' box, never a silent guess.
- Templates: compare to the anchor first, to the last frame second (the classic fix for template-update drift). The last-frame template may only update its colours when the anchor score stays good.
- Keep: wholeShift as the first coarse guess, samePicture for H3's doubled pictures, the two-way progressive order, and trackServer's progressive waiters (the first boxes within 5 s).

STEP 5: finding it again with negatives (TLD detector; new detect.ts, replacing findByMakeup on the lost path)
- A detector stage. A colour gate (ownCol, as now) rules out frames fast. Then a sliding template search of the anchor pixels at 3 sizes x 5 turns, only inside a Kalman-predicted window (constant-speed prediction from the last 3 positions, window growing with the size of the gap).
- Accept a find only if its score against the positive anchors beats every stored NEGATIVE by a margin. Negatives are the patches where the box was wrong (the rider's leg, the black sun), saved when he drags a box away. This is the P-N learning step: a mistake becomes a negative and cannot happen again.

STEP 6: learning that lasts (trackServer.ts)
- Corrections go to disk (a JSON next to the version's frames: anchor frame, mask bits, negatives). They are not kept in a memory Map, so a restart loses nothing.
- After a correction, only the frames between the two anchors on each side are solved again (fast), and presence is re-run.

STEP 7: clean edges for the edit (pieceTrack.ts applyTracked)
- Make the final mask at FULL size: run the cut again in a 4 px band around the half-size mask, scaled up. For soft video edges, find a two-colour alpha: each edge pixel is split between the local thing colour and the local background colour (alpha = position along the line between them), and recolour/remove uses that alpha. No smears and no nibbled outlines.

WHAT GETS DELETED: the stepFlow per-pixel rule chain (sh/p/w blend, rim rule, memory take-back, new-part growth, hole fill), the presence cut-offs (0.12, 0.5*look0, rimMax), and findByMakeup as the lost-frame finder. That is roughly 20 magic numbers replaced by one cut cost and one on/off model.

**Risks they named:**
- Time: done properly this is several days of work, not something for the 39 minutes left on the go-live timer. Rushing it would just be another patch.
- Black on black with the SAME motion (a hand that stays fused to an arm and moves with it) is truly unclear from pixels alone. Then only the shape from his frame decides, and a large bend can fool it. The honest result there is a grey 'check this' box, not a guess.
- Fluid, smoke and things that break into many pieces do not follow 1-3 fitted movements. More motion clusters help, but very messy breaking may still need a correction.
- Speed: motion both ways plus a cut per frame costs more than the current single block search. It must stay inside the thing's area and stay progressive (frames near his first) to keep the first box under 5 s. Budget about 50 ms per frame, so 300 frames take about 15 s in the background.
- Memory on 8 GB: motion fields must not be stored for the whole animation. Compute them per area, on demand, and throw them away. Cap the frame cache as trackServer does now.
- H3 slowly changes how things look over long clips. If the anchor template is compared too strictly, the thing gets dropped far from his frame. The switching cost and the 'please check' boxes have to carry that, and the cost weights need tuning on the bench, not by eye.
- The still background used for 'only background here' is wrong when the camera moves a lot. In that case the background-motion explanation must take over.
- Arthur gave no specifics on the latest failure. Without logging his real attempts we could build the right thing and still miss his case.

## Member: Product designer (watches a first-time beta user), Multi-Frame council

**Why it fails (root causes):**
- 1. WHAT HE CHECKS IS NOT WHAT GETS CHANGED. On every frame but his own, the blue box is just his home rectangle moved by (dx,dy), maybe turned or resized (spotOf + placeAt in V1FixBar.tsx; findPlaces returns [picture,dx,dy,rot,scale]). The thing that really changes is a pixel mask he never sees (flowTrack masks inside trackOn / makeFixVersion). So 'the box sits on the thing' tells him nothing about which pixels change. The horse test shows it: the box was in the right place, the message said 'Done: gone on 76 frames', and it ate the rider's leg. A pencil shows its mark as it draws. Ours shows a stand-in, then marks somewhere he never looked.
- 2. PUTTING IT ON WORKS IT ALL OUT AGAIN. When he presses the button, the server runs trackOn / trackFromBox again (v1FixVersion.ts around lines 715-890), and his corrections live only in a Map in server memory (trackServer.ts `corrections`), which a restart empties. Then it takes 15-30 s. What he approved and what he gets can differ, and he only finds out by playing it back. To a user that is 'reckless'.
- 3. LEARNING IS HALF A LEARN, AND SOMETIMES IT UNLEARNS. (a) refine() sends only dx,dy from his drag. A turn or resize he made is not used for re-finding. (b) The re-follow from his box stops at the first frame where it loses the thing (`if (!q) break`). Past that point the OLD wrong guesses stay, so he sees the same mistake again a few frames later and says it 'repeats mistakes'. (c) Touching the box on HIS OWN frame calls teach(), which runs keysRef.current = new Set() and setMoves({}): every correction he made is silently thrown away. That is the 'it gets mad when I drag' feeling. (d) Dragging the box onto a thing it can't make out removes his key and says 'I leave this frame as it is'. He did the right thing and got told no.
- 4. THE BOX IS THE WRONG WAY TO POINT. A rectangle can't say 'the hand, not the leg it lies on'. It always holds both, plus background. A black hand on a black leg, a broken frisbee, a thing on a few frames: with a box, his only fix is moving a rectangle that will always be ambiguous. A click on the thing, or a quick stroke over it, says exactly what he means.
- 5. GREY HIDES TWO DIFFERENT THINGS, AND THE APP SOUNDS SURE WHEN IT ISN'T. 'Grey = not there' and 'I lost it' look almost the same. Low-confidence frames still get changed, and the message only counts them afterwards. There is no 'unsure' state shown before the change. With the extra hand on 3-4 frames, he saw boxes on ~100 frames: the app was confidently wrong, and that kills trust faster than being slow.
- 6. TOO MANY WAYS AND TOO MANY WORDS. There are three older flows ('It stays in place', 'It moves or spins', 'Follow it for me'), 'Exact/Normal/Wide' and 'Tight/Normal/Wide' settings, a turn handle, a size corner, frame sliders, and paragraph-long messages that change after every action. A 12-year-old can't build a feel for it. A pencil has one behaviour.

**Proposal:**

GOAL OF THE FLOW: what he sees on each frame is exactly what will happen there. He fixes a frame with one click, the fix spreads to the frames around it, and pressing the button only makes the preview real (fast, no surprises).

STEP 1: Show the real mask, not a box (preview = truth).
- Server: trackOn already holds `masks: Map<number, HalfMask>`. Add a light reply next to findPlaces (same controller route, v1FixVersion.ts followFixOps area) that returns, for each frame, the mask as run-length bits of its half-size bounding box, plus a confidence number. That is a few KB per frame, sent progressively: the 30 frames near his first, then the rest, as findAll does now.
- Client (V1FixBar.tsx): replace the moved-rectangle `fxb-spot` on other frames with a see-through overlay of the actual pixels: blue tint for 'this changes'. For a recolour, show the new colour itself at about 70%. Draw it on a canvas over the stage (pageOnScreen() already gives the mapping). The box stays only as a small label/handle near the mask.
- Add a thin filmstrip under the canvas: one cell per frame. Solid blue = sure, striped yellow = unsure, plain grey = not there. Clicking a cell goes to that frame. Pressing Space plays the PREVIEW (the overlay over the animation) so he can watch the change before it is made.

STEP 2: Correct by clicking the thing (one click), with 'not this' to throw a part away.
- On any frame: a click on the thing means 'this is it'. Server: new function `teachAt(picture, x, y)` in trackServer.ts. It uses findByMakeup near the click, or segment() plus thingOnOwn treating the click as a tiny stroke, then the looksLike/rimLike checks. The result becomes that frame's mask and a new ANCHOR.
- Holding Alt (or a small 'Not this' chip) and clicking a wrong part (the rider's leg) removes that piece from the mask on that frame. The removed look is also stored as a NEGATIVE example in Memory (flowTrack remember()), so the next frames reject pieces that look like it.
- For the hardest case (black on black), a 'paint the thing' mini-brush on that frame lets him paint the mask directly. That is a real pencil fallback, used on one frame, then followed from there.
- The box drag can stay for people who like it, but it goes through the same teachAt path, and turn and size are passed on too, not dropped.

STEP 3: Learning that never repeats and never unlearns.
- Anchors = his frame plus every frame he corrected. trackThingFlow runs from EVERY anchor out to the next anchor. Where two runs meet, keep the one with the higher looksLike score. Where a run breaks off, the frames beyond it become YELLOW (unsure), not the old guess. That kills 'it keeps doing the same mistake'.
- Memory (positive and negative looks) is updated from every anchor. That is what 'learns from one drag' means.
- teach() must NOT clear keysRef/moves. Only a really new stroke from him starts over.
- Anchors, memory and the final masks are written to a cache file in the version's own folder on the server (a cache next to the layers, not user data, not the saving system), keyed by seedKey. A restart then forgets nothing.

STEP 4: Pressing the button = apply the stored masks only.
- makeFixVersion's 'track' branch reads the stored, previewed masks (the same Map, from the same cache file) and only calls applyTracked per frame. No trackOn/trackFromBox again. Apply becomes pure per-frame pixel work: fast, and identical to the preview.
- Yellow frames are NEVER changed silently. The button says 'Put it on 140 frames · 6 unsure frames wait for you'. Clicking the count jumps to the first unsure frame. He can also press 'Put it on anyway' for those, only after looking at them.

STEP 5: One way, few words.
- Delete the old flows: 'It stays in place', 'It moves or spins', 'Follow it for me', the Exact/Normal/Wide and Tight/Normal/Wide settings, and the turn/size handles in the live flow.
- The panel becomes three lines: '1 Change one frame' -> '2 Check the blue on the strip: click the thing where it's wrong' -> '[Put it on N frames]'.
- Each message is one short sentence after an action, for example: 'Learned. Fixed 23 frames from your click.' or 'Not sure on frames 41-44: click your thing there.'
- The 'Done' message reports only what was in the preview he approved.

**Risks they named:**
- Sending masks to the browser: hundreds of frames x run-length bits could be heavy on 8 GB. Keep them half-size, cropped to the bounding box, sent progressively, and only the frames near the current one drawn. Check memory before scaling up.
- A click is still ambiguous where the thing touches the same colour (black hand on black leg). teachAt may grab both. The fallbacks are 'Not this' and the paint-the-thing brush on that frame, and the frame stays yellow until he confirms. Not fully solved by click alone.
- Writing anchors/masks to a cache file in the version folder must stay a cache, separate from saving and user data (project safety rule). If it's missing or corrupt, the app falls back to tracking again. It must never block a save.
- Showing the truth may at first make the tool LOOK worse to Arthur, because he will now see the wrong frames that used to be hidden until playback. The yellow 'unsure' state and the one-click fix must be good on day one, or this backfires.
- Removing the old flows (stays in place / moves or spins / follow for me, the reach and ring settings) could break his own-layer (l.own) path, which uses placed boxes. Keep the box path for own layers and only replace it for AI frames.
- Negative examples in Memory could reject the real thing on frames where it really does look like the wrong part. Keep negatives local to nearby frames, and check this with the simulated user's 'never gets worse' rule.
- Time: this is more than one 1.5 h task. Split it: (a) preview = applied masks + identity test, (b) filmstrip + yellow state, (c) click-to-teach + anchors + cache, (d) remove the old flows and shorten the messages. Each gets Arthur's OK before building.

## Member: Council member 4: image-editing / compositing expert (how the change is painted onto each frame, and how fast)

**Why it fails (root causes):**
- 1. The edit uses an ON/OFF mask on soft video pixels. H3 frames have soft edges about 2-4 px wide, and each edge pixel is a MIX of two colours: thing + sky, thing + outline, or thing + rider. applyTracked and paintArea treat each pixel as all-thing or not-thing. fullMask (pieceTrack.ts ~511) keeps an edge pixel only if its colour differs by 90 or less from its 2x2 half-pixel. So edge pixels either stay the old colour (a LEFTOVER RIM after recolour or remove) or are fully replaced (a hard, stair-step edge). paintArea also sets alpha to 255 and scales lightness by L/mid. A green-on-sky edge pixel therefore turns into a whitened version of the new colour, not new colour mixed with sky. That gives a halo.
- 2. The mask is made at HALF size (toHalf), so the thing's border is only known to 2 px. On a thin 2-3 px black stick-figure line, one half-pixel of error is a whole line width. That is where the NICKED LEGS and arms come from. Black-on-black (an extra hand on a leg) carries no colour clue at all, so no compositing rule can separate them. Only shape or motion can.
- 3. The remove fill (behindOf, shapeFollow.ts ~396) draws straight lines across each row and column and then box-blurs 9x9 (R=4). Where the area behind has two pieces (sky above, sea below, a horizon running through the hole), the fill mixes them into MUD. The blur leaves a soft SMEAR blob that looks different from H3's crisp flat pieces. The isBack, outsideColour and foreign tests use fixed limits (45, 60, 0.8*span, 90, at least 30 far pixels). Each limit is right on one test animation and wrong on another, so we get WRONG FILLS.
- 4. The 'still place' (stillBehind) copies raw pixels from one other frame without matching them to this frame. H3 frames differ a little in brightness, noise and block artefacts from frame to frame, so the pasted patch shows a faint SEAM, a GHOST rectangle or a flat patch. If the thing was missed on one of the 9 sample frames, the thing itself can get into the still place. sameAsHere only partly guards against that, and the result is a GHOST of the thing.
- 5. Each frame is filled on its own. Even when every single frame looks fine, the filled area changes slightly from frame to frame and SHIMMERS ('boils') when the animation plays. Arthur sees it moving, not as stills.
- 6. Grow (growShape) samples with Math.round (nearest pixel), so a bigger thing gets jagged, blocky edges. It also enlarges the thing's soft rim, which still holds the OLD background colour, so a ring of sky moves with the bigger thing. Fade mixes toward the blurred behindOf result, so 'more see-through' shows a smear through the thing instead of the real background.
- 7. Recolour, remove, fade and grow are four separate code paths (paintArea / behindOf+still / fadeShape / growShape), each with its own rules about outlines (withOutline R=4, r+g+b<210 limits). They do not behave the same at edges, so a fix to one does not fix the others. This is the 'band-aid' pattern Arthur's rules forbid.
- 8. SPEED (15-30 s): for every frame where the thing is, and for each of its up to 3 files (layers/, k####, s#### unless they share an inode), the code does all of this: decodes the whole 1984x1116 PNG into JS, makes a full 8.8 MB copy (seen() in seenOnPage.ts always does new Uint8ClampedArray(src), even when an area is given), runs back(), whose final write loop goes over all W*H pixels (seenOnPage.ts line 53), and then PNG-encodes the whole frame again. The JS loops are single-threaded, so the 4 'parallel' workers in makeFixVersion mostly queue behind each other. Frames that H3 shows twice but stores as separate files (not hard-linked) are edited twice.
- Honest top-level view: most of what Arthur calls 'destroyer' is WHICH pixels and WHICH frames (the brain and presence), and that belongs to the other members. But even a perfect mask gives rims, smears and shimmer with today's painter. Both halves must be fixed, and the painter half can be proven exactly with numbers.

**Proposal:**

MY IDEA: ONE "PEEL AND PUT BACK" PAINTER (a layer compositor), replacing the four paths. Every frame near the thing is treated as three layers: BEHIND (background), THE THING (colour T plus how much of each pixel it covers, alpha a from 0 to 1), and IN FRONT (a rider or another line that lies over it). The edit changes only the thing layer, and the pixel is rebuilt with the normal mixing formula. All four edits become one formula:
- remove: out = B
- recolour: out = a*T' + (1-a)*B (T' = new colour with the old light and dark kept)
- fade by t: out = B + (1-t)*a*(T-B)
- grow: a and T sampled smoothly (bilinear) from the enlarged thing, then out = a'*T' + (1-a')*B
- the IN FRONT layer is always put back on top, unchanged.

NEW FILE src/lib/multiFrame/peel.ts (pure TypeScript, no AI):

STEP 1 - matte(pic, hm, mk) -> { x0, y0, w, h, a: Float32Array, T: Float32Array(3/pixel) }. It works at FULL size, but only in a band of 3 px either side of the half-size mask edge; deep inside the mask a = 1, far outside a = 0. Cartoon rule: a soft edge pixel is a mix of at most TWO flat colours. For each band pixel: (a) take the pure colours near it within 4 px. These are pixels with tiny local change, sorted into 'thing' (inside the mask and like mk.cols), 'own outline' (mk dark tints) and 'other'. (b) Take the nearest pure thing colour F and the nearest pure other colour O. (c) a = projection of the pixel onto the line O->F, clamped to 0..1, with residual r = distance of the pixel from that line. (d) A large r means a third colour is there (a junction or a rider). Then try F against each other candidate and keep the pair with the smallest r. This is the standard 'colour-line' or two-colour unmixing. It is exact for flat cartoons and has ONE meaningful limit (r), not ten tuned ones. The thing's own tinted outline counts as thing (it goes with remove and grow, and is re-tinted on recolour by keeping its lightness and moving its hue part-way). Pure grey or black ink that is not in mk is 'other' (a figure's line), and it is protected.

STEP 2 - behind(pic, still, hole) -> B for the pixels where a > 0. Three sources, in order:
(i) STILL PLACE, MATCHED. Take stillBehind's pixels, but first fix their brightness to fit THIS frame: compute the difference (this frame minus still) on a 3 px ring just outside the hole, then spread that difference smoothly over the hole with a pull-push membrane. Pull-push = halve the image repeatedly, averaging only known pixels, then fill back up. It is O(n), takes ~1 ms per thing, and needs no Poisson solver. This is 'seamless cloning' made cheap: no seam, no ghost rectangle. Also refuse a still pixel if its colour is like the thing's (mk.cols) within the matte's own residual, which stops ghosts of the thing.
(ii) PIECE-AWARE FILL where the still place does not cover the hole. Do NOT blend colours across the hole. Instead extend the background PIECES: each hole pixel takes the label of the nearest outside background piece, using the existing distanceTo/edt1d in shapeFollow.ts on each label. Then each label is filled ONLY from its own known pixels with pull-push, which keeps the sky's gradient. Sky stays sky, sea stays sea, the horizon runs on straight through a thin pole (the edges of the nearest-label regions continue it), and nothing becomes mud. Only the seam between two labels inside the hole is softened, by 1-2 px, to match H3's softness.
(iii) LINE CARRY-THROUGH for black lines that pass behind the thing (the leg behind the extra hand). Find ink pixels outside the mask that touch the hole. Group them into line ends (direction from a short principal-axis fit, thickness = local width). Pair ends whose directions line up within 25 degrees and whose thickness is within 1.5x. Draw a soft capsule between each pair. Only pair when the hole is narrower than about 6x the line width; otherwise leave the gap filled by (ii) and FLAG the frame (see step 4).

STEP 3 - TIME-STEADY BEHIND. In a still-camera stretch (stillBehind's ok-rate is high), compute B ONCE on the frame where most of the hole is seen, and reuse it on the other frames: the same pixels plus each frame's own brightness fix from (i). That way the fill cannot shimmer. If the camera pans, warp the previous frame's B by flowTrack's block motion for that place before falling back to (ii).

STEP 4 - SELF-CHECK EVERY FRAME (the 'pencil, never reckless' part). After compositing a frame, measure:
- rim leftover = pixels in the band whose new colour is still closer to the OLD thing colour than to B, or to T' for recolour
- touched outside = pixels changed more than 6 px outside the matte (must be 0)
- seam = colour jump across the hole border compared with the frame's normal jump
- line cuts = ink pixels outside the mask whose value changed
If any measure is over its limit, that frame is NOT written silently. The blue box turns amber ('check me'), and the frame keeps its old pixels until he looks. This matches Arthur's rule that it must never guess.

WIRING (small changes in existing files):
- pieceTrack.ts applyTracked() becomes a thin call: f = fullMask -> m = peel.matte -> B = peel.behind -> peel.composite(edit) -> peel.check. paintArea, behindOf, fadeShape, withOutline and growShape stay ONLY for the older line-shape and colour-patch ways (teachFromBox shapeRecipe/areaRecipe) until those are retired. The brain path no longer uses them.
- trackServer.ts trackOn: still also stores, for each still stretch, the reusable B (step 3), cached by key the same way it is today.

SPEED PLAN (goal: put-on under 5 s for 300 frames):
(a) Do JS work only on the thing's area. In makeFixVersion (v1FixVersion.ts ~855), call sharp(source).extract({left, top, width, height}) with the thing box + 16 px, so only that region comes into JS as raw pixels. seenOnPage gets a real crop mode: copy the crop only, and drop the full W*H loop at line 53. Write back with sharp(source).composite([{ input: patchRaw, raw: {...}, left, top }]).png({ compressionLevel: 1, adaptiveFiltering: false }). Decoding, pasting and encoding then all run in libvips's native threads, and JS touches maybe 1/50th of the pixels.
(b) Edit each distinct picture ONCE. Hash each layers/ file (a fast hash of a decimated crop) once per animation, and hard-link the twins that H3 shows twice. Apply the k#### and s#### copies from the same patch, mirrored for the shape file, without re-running matte or fill.
(c) Write the frames nearest his current frame first, so what he is looking at updates in about 1 s while the rest finishes in the background. The UI progress line already exists. This does not change how saving works, only the order of writes.
(d) Keep the 4 workers, now actually parallel because the heavy part is native. Set the sharp concurrency to 2 per worker so the 8 GB Mac stays under about 1.2 GB.
Expected cost per frame: crop decode ~0 in JS (native extract, ~25 ms) + matte, fill and composite on ~40k pixels (~4 ms) + native composite and encode (~35 ms at level 1). That is about 300 x 65 ms / 4 = ~5 s, versus 15-30 s now. This must be MEASURED, not promised.

**Risks they named:**
- Two-colour unmixing breaks where three colours meet (thing + sky + rider at one pixel). The fix is to use the pair with the smallest residual and, if even that residual is high, treat the pixel as 'other' (protected) and let the self-check flag it. Some tiny junction pixels may keep the old colour. These are counted, not hidden.
- Black thing on black line (extra hand on a leg) is still not solved by compositing: there is no colour difference to unmix. Line carry-through can pair the wrong line ends. In that case the frame is flagged amber, not painted. The real separation must come from the brain's shape/motion (other members).
- The piece-aware fill invents what was never seen (a background hidden on every frame). It will be flat and plausible, not 'true'. For a big thing in front of detailed scenery it can still look plain. The still place is used first for this reason.
- Brightness-matched still place assumes a mostly still camera. On a pan or zoom, the warp by flowTrack's block motion can be off and leave a seam. The self-check's seam score catches it and falls back to the piece fill.
- The amber 'check me' frames are a new thing in the UI (V1FixBar.tsx) and must be explained by the screen itself (no tutorials). Too many amber frames would feel like failure, so the limits must be set on the exam animations, not guessed.
- The crop + native composite write path changes HOW the picture files are written (the same PNG files, same place, same names). Saving is a protected area under Arthur's rules, so this needs his OK as part of the plan, plus a byte check that unchanged areas stay byte-identical.
- Hashing to find twin frames: a false 'same' would copy an edit onto a frame that is slightly different. Compare the full pixels once before linking, never the hash alone.
- Timing numbers (~5 s) are estimates from the code shape and are NOT measured yet. Proof step 4 must confirm them on this Mac.
- This fixes how the change LOOKS. It does not fix WHICH frames and WHICH pixels the brain picks (the presence and learning complaints). If the brain picks the rider's leg, the new painter will paint the leg beautifully. It must ship together with the tracking fixes from the other members, and the self-check is the safety net between the two.

## Member: Interactive-segmentation / active-learning researcher

**Why it fails (root causes):**
- It only learns 'yes', never 'no'. Memory (flowTrack.ts remember()) only ever adds the thing's colours. When the box was wrong (on the rider's leg, on the black sun), the wrong pixels are never saved as 'NOT the thing'. Nothing stops the same mistake on the next frame, or the next time it re-follows. That is the 'it repeats mistakes / makes it mad' complaint.
- What it remembers is one colour count for the whole picture (12x12x12 colour bins, no position, no shape, no neighbours). Two things of the same colour (a black hand and a black leg, a green dragon and a green bush) look the same to it. Every fix so far (looksLike, rimLike, ownColoured, black inside the stroke) is a hand-made rule to get around this one blind spot, so each new animation finds a new hole.
- Dragging the box only sends a shift (dx, dy), not which pixels he means. trackFromBox then guesses the pixels under the box (findByMakeup / byOwnShape / the old mask) and merges that guess into memory as truth (base.memory = tr.memory). If the guess was wrong, the memory learns the wrong thing, and the next correction starts from a worse memory.
- A correction only re-follows a greedy chain, frame to frame, between the two nearest frames he placed (refine() lo..hi; trackThingFlow walks outwards and stops where it breaks). It never looks at all his corrections and all frames together, so it drifts. Frames between two good boxes can still disagree with both, and one correction can quietly undo another.
- There is no proper 'the thing is not on this frame' state, and the UI has no way for him to say 'not here'. Being absent is just 'every check failed', so a thing that is only on 3-4 frames (the extra hand) gets carried onto ~100 frames whenever the checks happen to pass.
- Corrections live in a 4-entry in-memory Map (trackServer.ts corrections, correctedMask). They get thrown out when a fifth seed comes in and lost when the server restarts. Learning that disappears is not learning.
- It never says 'I'm not sure'. Every frame gets either a confident box or grey, and the change goes on wherever the gates passed ('Done: gone on 76 frames', while it was really his leg). A pencil holds back when unsure. This tool guesses.
- Our exam is 10 pass/fail cases we tuned the code against. It never measures what Arthur feels: how many drags it takes to get every frame right, whether a fixed frame ever goes wrong again, whether a 'no' ever comes back. So it passes while he says it still doesn't work.

**Proposal:**

IDEA IN ONE LINE: turn Multi-Frame from 'follow, then patch with rules' into a small learner that keeps a saved list of his examples, both 'this is it' and 'this is NOT it'. It re-solves the whole animation at once with his frames fixed in place, and it knows when it is unsure (it asks, or holds back, instead of guessing). Everything is plain TypeScript pixel math, run on half-size pictures. This is the well-known free approach: Video SnapCut (Bai et al. 2009, local colour models along the edge, updated by corrections) plus keyframe tracking by dynamic programming (Buchanan and Fitzgibbon 2006, every user correction becomes a fixed point the whole track must pass through).

STEP 1: A SAVED LIST OF EXAMPLES (new file src/lib/multiFrame/labels.ts)
- type Label = { frame: number; pos?: RLEMask; neg?: RLEMask; absent?: boolean; source: 'stroke' | 'drag' | 'notHere' | 'accepted' }.
- Saved as JSON (masks run-length coded, about 1-5 KB each) in the edit's own folder (next to prevDir/layers, keyed by seedKey). This replaces the corrections Map and correctedMask() in trackServer.ts. It survives restarts and has no 4-seed limit.
- Where examples come from:
  (a) His stroke frame: pos = thingOnOwn() mask. neg = the 6-px ring around it, plus any flat piece that touches his stroke but that thingOnOwn left out.
  (b) A box drag on frame k: pos = the mask found under the new box (see step 2). neg = the mask that was wrong at the OLD box place, minus anything shared with pos. This is the key change: the mistake itself is saved.
  (c) 'Not here' (drag the box off the picture, or the grey X on it; one gesture, no extra button rows): absent = true, and neg = the mask that was wrongly shown there.
  (d) Frames he slid past without fixing (once he presses the blue button) count only as weak 'yes' examples, used for colour counts, never as fixed points.

STEP 2: THE THING MODEL, RE-TRAINED FROM ALL EXAMPLES EACH TIME (new file src/lib/multiFrame/thingModel.ts; it costs milliseconds because it only counts)
- Per-pixel features (cheap):
  c = colour bin (the existing 12^3 bin()).
  ctx = a hash of c with the coarse colours (4^3 levels) 3 px away in 4 directions, into a 2^16 table. So 'black next to skin' and 'black next to the red background' are different features.
  pos = where the pixel sits relative to the thing's centre and size on that frame (8 angle sectors x 3 distance rings).
- Counts: Fpos[c], Fneg[c], Cpos[ctx], Cneg[ctx], Ppos[pos], Pneg[pos]. Smoothed log-odds, added up (naive Bayes), give logit(x, y) for any pixel on any frame. Negatives are counted only from the 'no' masks and the near ring, not the whole picture, so the sky far away doesn't drown them.
- Local colour models along the edge (SnapCut): keep stepFlow's per-place lf/lb tables, but also feed his 'no' pixels into lb at their place relative to the thing. A correction then teaches exactly the spot where it went wrong (the place where the hand meets the leg).
- Shape bank: every 'yes' mask, shrunk to 48x48 around its centre. shapeScore(candidate) = best overlap (IoU) over the bank x 12 turns x 5 sizes (0.6-1.6). About 3600 tiny compares, around 1 ms.
- Mistake bank: every 'no' mask is stored the same way (48x48 shape + 64-bin colour count + place relative to the thing that carries it). like_negative(candidate) = it is closer to some 'no' than to every 'yes'. Then it is thrown out on every frame, not just the one he fixed. That is 'never repeat a corrected mistake' as a hard rule that comes from the data, not a hand-written rule.
- Better pixels under a dragged box: instead of findByMakeup's guess, take the candidate under the new box with the highest summed logit + shapeScore (from the existing makers: findByMakeup, byOwnShape, the shifted old mask, a stepFlow carry from the neighbour frame). Only add it to the 'yes' examples if its score margin is clear. If it is not clear, show its outline and say 'is this it?' instead of learning a guess.

STEP 3: SOLVE ALL FRAMES AT ONCE (new file src/lib/multiFrame/solveTrack.ts)
- Candidates per frame, about 8 at most:
  (a) stepFlow carries from EVERY fixed frame, forward and backward. A chain stops when it matches a candidate already found (IoU > 0.9) or the next fixed frame, so a correction only adds new chains locally.
  (b) Top-3 findByMakeup / own-colour re-finds.
  (c) The ABSENT state.
  Candidates are cached per frame per seed, so after a correction mostly only the scores are redone.
- Score for one frame (lower is better): −mean logit inside + 0.5·(mean logit on the 2-px rim) + λs·(1−shapeScore) + ∞ if like_negative, or if it overlaps a 'no' mask on a frame he labelled by more than 30%. The ABSENT state costs a constant tuned so that 'nothing looks like it' is cheaper than a weak match. That is what stops the extra hand spreading to 100 frames.
- Score between neighbour frames: (1 − IoU after the measured shift) + size jump, + switch cost for present↔absent (it allows leaving and coming back, but not flickering). Frames that are exact repeats (samePicture) are tied together.
- Frames he labelled are fixed (only their label is allowed). Run Viterbi over about 300 frames x 9 states: under 1 ms.
- Also run forward-backward to get a per-frame margin: how much worse the second-best choice is. That is the confidence.
- On only the frames that are both present and confident, refine the final pixel edge with a small graph cut in the area around the thing (Boykov-Kolmogorov max-flow, about 200x200 px per frame at half size, roughly 30-60 ms, run in the existing segPool workers). Its inputs are the per-pixel logits, the carried-shape distance (as in stepFlow), and colour-edge smoothness. This is what makes black-on-black edges follow the shape bank and the 'no' leg pixels instead of nicking the leg. It is optional and only goes in if the exam (below) shows it helps.

STEP 4: WIRE IT IN (small, local edits)
- trackServer.ts: trackOn(seed) = labels.load → thingModel.train → solveTrack. Keep the progressive onFrame streaming: show the frames near his frame first from the chains, then re-score them once the full solve finishes.
- trackFromBox(at) becomes labels.addDrag(k, newPos, oldWrongMask) → retrain → re-solve the WHOLE animation, not just lo..hi. Delete the memory merge.
- correctedMask() is deleted. v1FixVersion.ts makeFixVersion reads the solved masks plus confidence.
- V1FixBar.tsx refine(): send the 'not here' gesture. Show confident frames with a blue box and unsure frames with a dashed box. After each drag, the message says how many frames changed and jumps (one tap, no tour) to the MOST unsure frame left. That is the active-learning part: he is asked about the one frame that teaches the most, which is how 'two drags at most' becomes realistic.
- makeFixVersion: the change goes on only on confident present frames. Unsure frames are listed ('I left frames 41 and 77 for you to check'), never guessed. That is 'never reckless'.
- Keep stepFlow, segment, thingOnOwn, applyTracked, stillBehind, samePicture. looksLike / rimLike become score inputs, not hard gates.

STEP 5: SPEED BUDGET
- Train: under 20 ms.
- First box: the chains from his frame already reach the frames near it in under 1-2 s; the solve then gives the rest.
- A correction: new local chains (around 1-2 s) + re-score + Viterbi (around 50 ms).
- Apply: same as today, minus wasted work on frames it holds back on.

**Risks they named:**
- Correct answers are expensive to make, and if they are wrong the exam lies. Check them by eye, and keep the 3 animations we never tuned on as a fair test.
- Black-on-black touching things (a black hand on a black leg) stay truly unclear at pixel level. Shape bank + 'no' pixels + graph cut make it better, but some frames will honestly come back 'unsure'. The answer is to hold back and ask, not guess. Arthur has to accept a rare 'check frame 41'.
- The cost of the ABSENT state and the score weights are tuning knobs. Pick them on the exam, check them on the untuned animations, never per thing (his 'never hard-coded' rule).
- A wrong 'yes' example from a careless drag poisons the model. The fix is to learn a drag's pixels only when the margin is clear, otherwise show the outline and ask. Plus his newest example wins over an older one that contradicts it.
- Graph cut over about 300 frames could make putting it on slower. Run it only on confident present frames in the existing worker pool, and drop it if the exam doesn't show a clear gain.
- Re-solving everything after a correction could move frames he already looked at. Frames he labelled are fixed, and the exam measures 'frames getting worse = 0'.
- The 'not here' gesture is a UI change. It must not become an extra-clicks flow (drag off the picture is the natural move). It needs Arthur's OK.

## Member: Skeptical senior engineer (council member). Read-only review of /Users/arthurcarlin/Projects/diamond-review/hand-editor/src/lib/multiFrame/flowTrack.ts, trackServer.ts, pieceTrack.ts (thingOnOwn), teachFromBox.ts (pieceRecipe), src/lib/ai/v1Animator/v1FixVersion.ts (followFixOps, makeFixVersion track branch) and V1FixBar.tsx (refine). Nothing was run or edited.

**Why it fails (root causes):**
- THE PLAIN ANSWER: four days of fixes have not converged because each fix answers one of Arthur's complaints with one new rule, tuned on that one animation. The system has no idea how sure it is, so it is confident and wrong on frames he never looks at. That is what makes it a 'destroyer'. Better thresholds will not fix it. The design needs to change.
- FUNDAMENTALLY WRONG 1, errors build up along the chain. trackThingFlow carries the mask from frame i to frame i+1, and the guess becomes the starting point for the next frame, over 100+ frames. Nothing ever checks a guess against the truth (his frame) again. A 3-pixel slip on frame 20 is a different thing by frame 60. looksLike and rimLike only catch the slips that also change colour (the orange dab moving onto the black leg). A slip onto something of the same colour is never caught.
- FUNDAMENTALLY WRONG 2, 'not sure' and 'not there' are treated as the same. A frame is either in masks or in lost, and lost is decided by thresholds (count >= 0.12*size, <= 3x size, real()). Anything that passes is used. There is no third answer, 'unsure', so every borderline frame gets edited silently. The extra hand on about 100 frames and the rider's leg in 'Done: gone on 76 frames' both come from this.
- FUNDAMENTALLY WRONG 3, the colour search counts as proof. In trackThingFlow.step, when the motion following fails, findByMakeup searches the whole picture by colour mix (reach Infinity once d.gap > 0), and if real() passes, the result is accepted as the thing. Something else of the same colours (bushes, the rider) gets through. This is the old colour-pieces bug (history item 1) coming back through a side door.
- FUNDAMENTALLY WRONG 4, 'learning' is a temporary re-seed, not lasting truth. trackFromBox follows again from his box. The result sits in a module-level Map `corrections`, capped at 4 entries, and the `kept` cache holds 2. A server restart or a third edit forgets it. His correction does not limit the frames on the other side of it, and the mask under his box is worked out again by findByMakeup/byOwnShape guesses. So dragging the box can still pick the wrong pixels, and he 'repeats the same mistakes'. Learning has to mean: a frame he fixed is TRUE for good, on disk, and every guess is fitted between true frames.
- FUNDAMENTALLY WRONG 5, five different ways are chosen by guesswork. V1FixBar.refine runs teachFromBox, then growRecipe, shapeRecipe (colourPatch), then pieceRecipe, with overrides. makeFixVersion has branches for track, shape (followShape/followPieces), grey (greyThing), followLook and applyRecolor. The same kind of edit takes a different path depending on ink counts (`ink > sn || sn < 40`). Each path has its own failure style, so Arthur cannot learn what the tool will do, and a fix to one path does not help the others.
- FUNDAMENTALLY WRONG 6, the exam is the training set. All 10 offline tests are the animations the thresholds were tuned on, and each one is pass/fail on a hand-checked result. There are no reference masks drawn by hand, no score per frame, and no animations kept aside. Passing 10/10 and failing in his hands the same day is what overfitting looks like.
- FUNDAMENTALLY WRONG 7, we cannot see his failures. 'It still does not work (no specifics)' means we have no record of his strokes, box drags and per-frame results, so every round starts from a guess about what broke.
- TUNED WRONG, but fixable later: stepFlow's edge rule (the 0.88/0.08 colour-confidence ramp, SIG=4, BAND=6), memory regrow (49*bb, cap 0.35*count+30), block texture gate (tex<600, bc/px<=75), the 3x/0.12 size limits, segment tol=26. These are knobs. They are not the reason it fails to converge.
- OUT OF REACH, said honestly: a black hand over a black leg is not pixel-perfect with pure pixel math. The two share colour and edges, and there is no depth. No rule will make that 100%. The only honest pencil behaviour is to say 'unsure here' and not cut the leg.

**Proposal:**

CORE IDEA: change the promise from 'always right' to 'never wrong without saying so'. Fill the frames between TRUE frames (keyframes), check every guess in both directions, and make one tool path for every edit. A pencil feels safe because it never touches what you did not mean, not because it is clever.

STEP 1. Flight recorder first, before more fixing (small; no change to what the tool does).
- New file src/lib/multiFrame/flightLog.ts, called from V1FixBar.refine, followFixOps and makeFixVersion. It appends one JSON line per event to <versionDir>/multiframe/log.jsonl: his stroke (the seed bits), the recipe chosen, the first box per frame, every box drag (frame, dx, dy), the final per-frame mask boxes and counts, and timings.
- New script scripts/multiframe-replay.ts. It replays one log offline on one animation, one process, a short frame range (keeps to the 8 GB rule).
- Result: his next 'it doesn't work' becomes an exact case we can play again and add to the exam.

STEP 2. Frames he fixed are stored for good (this is the learning).
- New file src/lib/multiFrame/anchors.ts:
  - type Anchor = { frame, mask: HalfMask, from: 'his-edit' | 'his-box' | 'his-ok' }
  - load(versionDir, seedKey) and save(...) write <versionDir>/multiframe/<seedKey>.anchors.json (mask packed as base64 bits).
- Delete the volatile `corrections` Map and the use of correctedMask in trackServer.ts.
- His edit frame is anchor 0. Every box drag adds an anchor and saves it to disk at once, so a server restart forgets nothing.

STEP 3. One filler with a doubt state, replacing the trackThingFlow loop.
- New function propagate(load, anchors, first, last, memory) in src/lib/multiFrame/propagate.ts. It reuses stepFlow, remember, looksLike and rimLike unchanged.
- Each frame gets a state:
  - ANCHOR: he gave it.
  - SURE: the guess passed the two-way check (below).
  - UNSURE: there is a guess, but it failed a check.
  - GONE: the thing's own colours are positively absent from the frame (canBeHere is false AND motion carried nothing).
  - Nothing else counts as GONE. Unknown is UNSURE, never 'not there'.
- Between two anchors L and R: carry forward from L and backward from R with stepFlow. A frame is SURE only when both arrive and overlap well (IoU >= 0.8). If they disagree, it is UNSURE, holding the guess from the nearer anchor.
- Past the last anchor (open ends), check every step both ways: MB = stepFlow(A, MA, B), then back = stepFlow(B, MB, A). The step is SURE only if IoU(back, MA) >= 0.8 and real(B, MB). At the first failure, the next frames become UNSURE and carrying stops. No slip is used as the start for the next frame.
- Comes back after leaving: findByMakeup becomes a CANDIDATE finder only. The candidate stays UNSURE unless carrying it back toward the nearest anchor lands on that anchor's mask (IoU >= 0.7). Otherwise it is shown but never edited. This closes the bushes/rider side door.
- Bounded by keyframes, a 4-frame extra hand cannot spread to 100 frames. Past its last sure frame everything is UNSURE or GONE, and is not edited.

STEP 4. The server stores only states.
- trackServer.trackOn returns Map<frame, { state, mask }> and recomputes only the stretches next to a changed anchor. A box drag costs two short stretches, not the whole animation.
- trackFromBox becomes addAnchor(frame, dx, dy):
  - mask = stepFlow from the nearest SURE/ANCHOR frame, moved by his offset, then edge-refined by the same stepFlow edge pass.
  - If looksLike fails under his box, the answer is 'nothing like the thing is under your box'. The frame does NOT become an anchor.
  - Save, then re-fill the two neighbouring stretches.
- One edit at a time. The 5 s first box comes from filling the frames next to his first, as today.

STEP 5. Only sure frames are changed.
- v1FixVersion.makeFixVersion applies applyTracked ONLY on ANCHOR and SURE frames. UNSURE and GONE frames are left byte-identical.
- The message becomes: 'Changed on 64 frames. Not sure on 9 frames (orange boxes): drag one onto the thing or tap it if it is right.'
- followFixOps returns the state with each op.

STEP 6. Box colours in the UI, with no new buttons.
- In V1FixBar.tsx: blue solid = SURE or ANCHOR; orange dashed = UNSURE (guess shown); no box = GONE.
- Dragging any box makes an anchor. Tapping an orange box makes it 'his-ok', which is also an anchor.
- This follows his 'it draws the box, I only correct' rule, and he can see where the tool doubts itself.

STEP 7. Delete or freeze the other ways.
- One recipe: pieceRecipe gives the WHERE (seed via thingOnOwn). The edit kinds (recolour / remove / fade / grow from growRecipe and fadeOf) give the WHAT, kept apart from where.
- Removed from the path: teachFromBox colour rules, areaRecipe, shapeRecipe/colourPatch, greyThing, followShape/followPieces (shapeFollow.ts), followLook.ts, pieceTrack.trackThing, byOwnShape whole-picture search, and the many branches in makeFixVersion.
- Exception: if the bike-wheel line test fails on the single path, keep the line way only behind the SAME anchor/state contract, and delete it once the single path passes.

STEP 8. Edges at full size.
- applyTracked works on a half-size mask scaled up. Add an edge pass at full size: for pixels within 2 px of the mask edge, decide thing or background by colour distance to the inside and outside colours next to them in that frame.
- Keep stillBehind/behindOf for fills.

What to tune later, not now: the stepFlow constants. They only matter once the doubt state stops their mistakes from reaching his frames.

**Risks they named:**
- Too many orange boxes. The two-way check can mark fast motion (a frisbee throw, a tail whipping round, a spin) as UNSURE, which means more drags than his 'two at most'. To soften it: let the IoU bar drop on frames where the whole picture moves a lot. Measure coverage (d) honestly and show Arthur the real number. Never hide doubt to get fewer clicks.
- Arthur may hear 'not sure on 9 frames' as 'still broken'. It has to be explained once, in his words: a pencil does not draw where you did not put it. The screen should show this through the colours, not through a tutorial (his no-tours rule).
- Drawing true masks by hand takes hours (about 15 animations x 30 frames) and the go-live timer is running. Without them we are tuning on the test set again, which is what failed for 4 days. I would rather not ship than skip this.
- The two-way check roughly doubles the stepFlow cost per frame. Fix: check backward at the coarse level (wholeShift plus a mask-overlap check) except near the edge. Filling only between anchors also limits the work.
- Deleting the line way and greyThing can break the cases they passed (the bike wheel recolour). Keep them behind the same anchor/state contract until the single path passes those exact tests, then delete them.
- A black thing on black lines (an extra hand over a leg) stays mostly UNSURE. That is correct but will disappoint. Tell him plainly that pure pixel math cannot fully separate black on black without depth, and that the tool will ask rather than cut the leg.
- Anchors are stored on disk in the version folder. They must never go into .local/ or any user-data/account store (safety rules). They must be cleared when the version changes, or a stale anchor will misplace the thing.
- Process risk: the same habit of 'one complaint, one new rule' can come back inside propagate.ts. Rule for the team: any new threshold needs a failing reference-test case, and must not break the held-out five.

## Critic: Critic (hard-animation attacker). I read the brief and the live trackThingFlow and trackServer code (read-only). The five proposals agree on more than they seem to, and the agreement is the real finding. All five want: (a) his frame and his corrections kept as fixed anchors on disk, not the 4-entry `corrections` Map in trackServer.ts line 99; (b) a third answer, "unsure", next to "there" and "not there"; (c) mistakes saved as "NOT the thing"; (d) graded scores in place of the 0.12 / 0.5*look0 / rimMax cut-offs; (e) a fair exam with hand-made correct masks and animations nobody tuned on. That core is right, and it explains why 10/10 on the exam still fails in his hands. The exam is the training set, and the tool cannot say "I'm not sure".

One fact the proposals only hint at. A black thing (extra hand, black dash) has ownColoured = false, so canBeHere() always returns false and re-finding is off. The only path left is stepFlow + real(). black-on-black passes looksLike every time, so the hand is carried onto the arm for as long as the arm exists. That is the "100 frames" bug, and it is built into the design: the tool follows ONE thing and never asks whose pixels these are. None of the five fully fixes this. Proposals 1 and 4 come closest, and they still rely on edges or texture that flat black does not have.

A second fact all five skip. His own frame is made an anchor that can "never be wrong", but that anchor is thingOnOwn's guess from a messy stroke. A scribble that spills onto the leg gets locked in as truth on every frame, and anchoring makes that worse, not better. Anchor 0 has to be shown to him as a mask and confirmed or fixed first.

Timing: the go-live timer shows about 36 minutes left. Every proposal is several days of work. None of it should go into go-live. Multi-Frame should ship as it is today, or only as the record-and-measure step.

**On 1. Video-tracking / optical-flow expert (forward-backward flow + graph cut + presence Viterbi + TLD negatives):**
- would fix: Drift: the template is compared to the nearest anchor, not the last frame (replaces d.A = B / d.MA = got), so a 3-pixel slip can no longer grow into a different thing; Thing on 3 of 300 frames: a two-state present/absent Viterbi over the whole animation gives short runs, not a 100-frame claim, and frames he drags away are forced absent; Rider's leg / bushes: with a graph cut, the cut lands on the cartoon's own outlines, and the TLD negatives stop the corrected mistake from being found again; Camera pan: the 'only background, moved by the camera' explanation (bgx/bgy) is better than stillBehind alone; Learning survives a restart (corrections saved on disk)
- would still fail: Black hand crossing a black leg: inside flat black, census signatures are all the same, so the forward-backward check PASSES while being wrong. It is consistent because every black pixel matches every other. Uniqueness only works on the few textured rim pixels. The graph-cut smoothness term costs nothing anywhere inside one black blob, so only the warped shape from his frame decides. A hand that turns or bends breaks that shape, and the leg still gets nicked or the hand gets claimed; Thing on 3 frames: the switching cost that stops flicker also punishes a real 3-frame run. If the evidence is weak (a black dash, H3 showing each picture twice so it is really about 2 distinct pictures), Viterbi deletes the true run. The two goals pull against each other and have to be traded off on the exam; Spins 360 degrees: one RANSAC similarity fits a flat spin, but cartoon 'spins' are often 3D turns (a hand going edge-on, a cartwheel). Then the template score against his anchor falls and every far frame turns grey 'please check'; Breaks into 5 pieces: the plan has 2-3 motion clusters at most, and the forward-backward check fails on the pieces that fly off fast. Pieces 4 and 5 get no transform and become unsure or are lost; Fast motion with blur: census and flow both break on smear. Forward-backward fails, which is honest, but the result is a long run of grey frames in the middle of the action, exactly where he is looking; Two identical things side by side: the sliding-template detector scores both twins the same. If the other twin was saved as a negative, the real one is now equally close to a negative and gets thrown out too; Messy scribble: no change to thingOnOwn. A wrong seed becomes a forced-present anchor
- new problems: Two flows per frame, plus a pyramid, plus a max-flow, on an 8 GB Mac. The 50 ms per frame budget is a guess. A full-size cut in a band for every frame at apply time adds more; H0 needs a 'per-area median of frames where the area is NOT the thing'. That depends on the presence answer it is trying to compute (circular), so it needs an iteration that can go wrong; About 6 new weights (motion, colour, shape, switch, margin, alpha) replace about 20 thresholds. They are still knobs, and with 10 tuning animations they will overfit again unless the held-out set is enforced; It throws away the whole stepFlow rule chain at once. The 10 passing cases have nothing to fall back on while the new code is unproven

**On 2. Product designer (preview = truth, click-to-teach, apply stored masks, one way):**
- would fix: The biggest trust gap: today the blue box is his home rectangle moved by dx,dy, and the pixels that really change are never shown. A mask overlay plus a filmstrip makes 'Done: gone on 76 frames, but it was the rider's leg' visible BEFORE it happens; Apply = stored preview (no trackOn/trackFromBox at apply time): what he approved is what he gets, and putting it on becomes much faster; Real bugs it found: teach() clearing keysRef/moves (his corrections thrown away), refine() dropping turn/size, `if (!q) break` leaving old wrong guesses past the break. These are cheap fixes for the 'it gets mad / repeats mistakes' feeling; Messy scribble: the ONLY proposal that lets him see and fix the mask on his own frame, through the overlay and the paint-the-thing brush; Unsure frames are never changed silently
- would still fail: Black hand on black leg: teachAt uses findByMakeup / segment near the click, which is the same colour guess that grabs both. The click gives a point but not the line between them, so it falls back to the brush, and each brushed frame is one more click than his 'two at most'; Thing on 3 of 300 frames: nothing new decides presence. If the brain still claims 100 frames, the strip just SHOWS 100 blue frames. That is honest but still wrong; Two identical things: clicking the right twin on frame k doesn't stop findByMakeup jumping back to the other twin on frame k+5; Break into 5 pieces / fast blur / spin: tracking quality is unchanged. More frames turn yellow, which is honest, but it is more clicks; Camera pans: the painter is unchanged, so stillBehind ghosts are still possible
- new problems: Showing the truth will at first make the tool LOOK worse to Arthur. Every hidden error becomes visible, and if yellow frames pile up he will say 'destroyer' faster; The negatives in Memory are only a global colour histogram. A 'not this' on the black leg adds black to the negative bins, and the black hand is now rejected everywhere: the learning fights itself; Mask overlays in the browser for hundreds of frames, plus a playing preview, use real memory on his phone (the app must work on phones); Deleting 'Moves or spins / Stays in place' could break the own-layer (l.own) path, which the proposal itself admits

**On 3. Image-editing / compositing expert (one 'peel and put back' painter + speed):**
- would fix: Rims, halos and hard steps after recolour or remove: one two-colour alpha formula replaces paintArea's forced alpha=255 and lightness ratio; Mud across a horizon: a fill that keeps background pieces separate, instead of behindOf's row/column lines plus a 9x9 blur; Seams and ghost rectangles from stillBehind: the brightness fix with pull-push removes them; Speed: cropping with sharp extract/composite, and editing each twin picture once, attacks the real 15-30 s cost (the full 8.8 MB copy in seen() and the full W*H loop in back()); A per-frame self-check (touched-outside / line-cut counters) is a real safety net between the brain and the pixels; Round-trip and add-then-remove tests give EXACT scores, the best proof method in the whole council
- would still fail: Black hand on black leg: no colour difference means nothing to unmix. The proposal says so itself. Line carry-through can join the WRONG line ends where two black lines cross under the hand and draw a leg that never existed. That is a new kind of destroyer, not a fix; Fast motion with blur: a blurred edge is NOT a mix of two flat colours over 2-4 px. It is a long gradient along the motion. The band of 3 px either side misses it, so blurred frames keep a smeared ghost of the old colour, or the self-check flags all of them; Camera pan: the time-steady B is warped by block motion, which is weak on flat backgrounds (the same aperture problem). Seams come back and fall back to the invented piece fill; Thing on 3 frames / twins / rider's leg: WHICH pixels and WHICH frames are untouched. It will paint the rider's leg beautifully if the brain picks it
- new problems: Time-steady behind can ERASE OTHER THINGS. In a still-camera stretch, B is computed once and reused. If another character walks through that spot on frame 40, the reused B paints old background over that character. That is a destroyer the old code didn't have. Each reuse has to be checked against that frame's own pixels outside the thing's alpha; The sharp crop/composite write path changes how picture files are written (saving is protected under Arthur's rules) and needs his OK plus byte-identical checks; Two-colour unmixing on H3's compression noise and shading (soft gradients on a dolphin) gives noisy alpha, which can make the result look speckled; The 5 s speed figure is not measured

**On 4. Interactive-segmentation / active-learning researcher (saved yes/no examples, thing model, Viterbi over candidates, ask the most unsure frame):**
- would fix: 'Never repeat a corrected mistake' turns from a hope into data: the wrong place under the old box is stored as a 'no' (shape + colour + place) and rejected on every frame; The whole animation is solved at once with his frames fixed, so one correction cannot quietly undo another, and 'frames getting worse = 0' is measured; An ABSENT state with a cost stops the extra hand spreading to 100 frames; Context colour features (black next to skin vs black next to red) begin to tell same-colour things apart; Asking him about the frame that teaches the most is the realistic way to get to 'two drags at most'
- would still fail: Its biggest weakness: Viterbi can only choose among about 8 candidates per frame. If none of the makers (stepFlow chains, findByMakeup, byOwnShape) produced the right mask, for example the hand separated from the leg, the solve picks the least-bad wrong one with high confidence; Black hand on black leg: the shape bank uses IoU on whole masks, and the candidates are 'hand+arm blob' or 'nothing'. The optional graph cut is the only thing that could split them, and inside flat black it has no edge to cut on; Two identical things side by side: a 'no' on the twin is the SAME colour, shape and neighbour colours as the 'yes'. like_negative = 'closer to a no than to every yes' then rejects the real one on half the frames. Only the place feature differs, and it is relative to the thing itself, so it doesn't help; Breaks into 5 pieces: the candidates are single masks, and nothing builds 'the union of 5 scattered pieces', so the 5 pieces cannot be represented; A 2^16 neighbour-colour table filled from 1-3 frames is almost empty. Naive Bayes on sparse counts swings hard, which gives the confident wrong answers he hates; Messy scribble: the ring counts as 'no'. If the scribble spilled onto the leg, the leg is taken as 'yes' and the true background as 'no'
- new problems: The re-solve can still change frames he LOOKED at but did not label. 'Frames getting worse' can only be measured against correct masks, not felt by him live; Weights plus the ABSENT cost are knobs again; More moving parts (labels, model, candidates, solve, cut) means more places for a slow first box on long animations

**On 5. Skeptical senior engineer (flight recorder, anchors on disk, SURE/UNSURE/GONE, one path, only change sure frames):**
- would fix: The honest contract: only ANCHOR/SURE frames are edited, and the rest stay byte-identical. That alone ends 'destroyer' behaviour (rider's leg, 100-frame hand) even before tracking improves; The flight recorder is the only proposal that fixes 'it still doesn't work (no specifics)': his real strokes and drags become cases we can replay; findByMakeup with reach Infinity only gives candidates, and a candidate must carry back to an anchor. That closes the bushes side door; Removing the 'paste his own patch when not found' fallback (`if (!n && patch) applyFix`) removes a real destroyer path that breaks his 'message, not pasted drawing' rule; A held-out set run once at the end is the most important process rule
- would still fail: Black extra hand: GONE only when own colours are absent, and a black thing has no own colours, so it is NEVER gone. All ~296 frames without the hand turn ORANGE. That isn't reckless, but a strip that is almost all orange reads as 'broken'; The two-way check is stepFlow forward then stepFlow backward. Both carry the same shape prior and the same Memory, so on black-on-black they agree with each other while both are wrong. Agreeing with itself does not prove it is right; Fast motion, spin and 5 pieces: IoU(back, MA) >= 0.8 fails on fast or deforming motion, so coverage drops well below 80% and he needs more than 2 drags. The proposal admits this; Twins: a candidate that carries back to an anchor can still be the twin if both move together; Messy scribble: thingOnOwn stays the anchor-0 truth, and nothing shows it to him
- new problems: Deleting the line way, greyThing and followLook at once risks the bike-wheel and other cases that pass today; Between anchors, SURE needs both directions to arrive. With one anchor (the normal case) everything is open-ended and most frames rely on the self-consistency check alone; Hand-drawing 15x30 masks is hours of work (it is still the right call)

**Better idea:** PLAIN VERSION: stop following ONE thing alone. Follow the thing AND everything it touches (the arm it sits on, the rider, the twin next to it), and let them compete for every pixel. A pixel belongs to whichever object explains it best. That is how it can know 'his hand, not his foot'. The thing is 'there' only when, after the neighbours have taken their own pixels, enough is left over that looks like the thing. Combine that with proposal 5's honesty, proposal 2's 'preview = what gets changed', proposal 4's saved yes/no examples and proposal 3's painter. Build it in small, tested steps, and never during the go-live timer.

STEP 0 (now, small, safe): flight recorder (proposal 5's flightLog.ts to <versionDir>/multiframe/log.jsonl) and nothing else. Go-live ships Multi-Frame as it is.

STEP 1: make the starting frame right, because it is the anchor everything copies. On his frame, show the real mask from thingOnOwn as an overlay (proposal 2) before following. He can widen or narrow it with one stroke. A messy scribble gets fixed here, once, instead of being locked into 300 frames.

STEP 2: competing objects (new file src/lib/multiFrame/rivals.ts). At the seed, take every segment() piece that touches the thing's mask (within 3 px), plus the rest of the connected same-colour blob the thing sits in (the black arm/leg). Group them into 1-4 RIVAL objects. Also run findByMakeup on HIS OWN frame: any other place that scores close to the seed is a TWIN and becomes a rival. Track the thing and its rivals with the existing stepFlow, each with its own Memory. On every frame, settle shared pixels by competition: a pixel goes to the object whose carried shape (distance transform of each warped mask), colour and motion explain it best. One graph cut with several labels in the small area around them, or simply the closest carried shape where colours are the same.
- Extra black hand: the arm's own track keeps the arm. The hand exists only as LEFTOVER black outside what the arm explains. Leftover below 25% of the hand's size means GONE. That works with no own colour, which is the case proposals 1, 4 and 5 cannot handle.
- Rider's leg: the leg is a rival and claims itself.
- Twins: each keeps its identity because it continues its own motion. Re-finding by colour is turned off while a twin is close.

STEP 3: frame states and anchors (proposals 4 and 5). ANCHOR / SURE / UNSURE / GONE, saved on disk per version and seedKey. Each drag stores a 'yes' AND turns the wrongly-taken pixels into a 'no' that belongs to the RIVAL it really was ('that was the leg'). Adding it to the leg's model, not to a global negative histogram, avoids the 'twin = negative = positive' trap.

STEP 4: break-up and blur. When the carried mask splits into parts more than 6 px apart, each part becomes a child track with the same parent, and an edit on the parent applies to all children (frisbee, 5 pieces). The matte band and the unsure rule scale with the measured speed: the more it moves per frame, the wider the band. Above a speed limit the frame stays UNSURE.

STEP 5: apply = preview (proposal 2), only on ANCHOR/SURE frames (proposal 5), through proposal 3's matte compositor. Remove proposal 3's time-reused background (it erases characters walking through), or reuse it only where that frame's own pixels outside the alpha match it. Line carry-through only when exactly two line ends pair up without doubt; otherwise UNSURE.

STEP 6: UI with no tour. Blue = will change, orange = unsure and not touched, none = gone. One tap jumps to the most unsure frame (proposal 4's active learning).

HOW WE KNOW BEFORE ARTHUR SEES IT:
(a) Proposal 1's paste bench: real things cut from his frames, pasted onto his backgrounds along known paths, so the true mask is exact. One case per hard scenario: black hand crossing a black leg, on 3 of 300 frames, 360 spin, splitting into 5, fast with blur, camera pan, identical twins, messy scribble.
(b) Proposal 3's round-trip and add-then-remove tests for the painter.
(c) Correct masks made by hand on 15 real animations: the 10 old ones for tuning, and 5 new ones from his recorded logs held out and run ONCE.
(d) A pretend-Arthur script. Bars: wrong edits = 0, pixels changed outside the true mask under 0.5% of the thing's size, no frame getting worse after a drag, a corrected mistake never repeated (also after a restart), at most 2 drags, first box under 5 s.
(e) Report orange coverage honestly. If the black-hand case is mostly orange, tell Arthur in plain words that pixel math alone cannot always split black on black, and that the tool asks rather than cutting the leg.
Each step is its own task of 1.5 h or less with Arthur's OK, one heavy thing at a time, never with the dev server running, and never touching the app copy he is using.

## Critic: Skeptical feasibility critic (read-only; checked trackServer.ts, flowTrack.ts stepFlow, v1FixVersion.ts makeFixVersion lines 715-900, V1FixBar.tsx refine/teach). First, the plain answer: no proposal fits the 36 minutes left on the go-live timer, and only parts of members 2 and 5 fit in "a few hours". All five agree on three points, and the code confirms each one: (1) put-on works the tracking out again, so it can differ from what he checked. v1FixVersion.ts lines 860/876 call trackOn again, and line 887 calls trackFromBox again inside put-on. The `kept` cache holds only 2 results (trackServer.ts line 91), so a third edit tracks from scratch, which explains part of the 15-30 s. (2) Corrections are thrown away. The `corrections` Map keeps at most 4 seeds and lives only in memory. teach() at V1FixBar.tsx line 837 empties keysRef and moves. refine() stops at the first lost frame (line 814) and keeps the old wrong guesses past it. (3) There is no 'unsure' state, so borderline frames are changed without saying so. I also confirmed a destroyer path that member 5 found: at v1FixVersion.ts line 900, `if (!n && patch) applyFix(...)` pastes his own drawing onto any frame where the thing was not found. A big gap affects all five: Arthur gave no details, and nobody proposes first checking what his last test actually did (his newest version folders and server log exist on disk). Every plan below could be correct and still miss his case.

**On Video-tracking / optical-flow expert:**
- would fix: The forward-backward check really does separate 'hand gone' from 'hand is now the arm' when the hand and arm move differently, which is the extra-hand bug; Anchoring to his frame and his corrections (not d.A=B chaining) stops slow drift; A presence Viterbi with a switching cost gives runs like 'frames 52-55', not 100 frames of flicker; Saving negatives on disk stops repeated mistakes and survives restarts; The synthetic bench (his real cut-outs pasted along known paths onto his real backgrounds) is the cheapest way to get exact right answers. It is the best idea in any proposal for proving the tool.
- would still fail: The aperture problem is not solved by DIS flow or census: on a flat colour fill every census signature is the same, so the flow there is the smoothing prior (a guess) again, and the forward-backward check passes trivially because both directions guess alike. Most cartoon pixels are flat, so the 'checked' motion is still mostly unchecked.; A black hand fused to a black arm and moving with it: the forward-backward check passes for both, so the shape term decides, and they admit that bends fool it; A whole-animation Viterbi needs every frame's score first, which conflicts with 'box within 5 s'. The boxes would appear, then jump when the full solve lands, and to Arthur that is 'unreliable boxes' again.; 'About 20 magic numbers replaced by one cost' is hand-wavy. The cut needs weights for motion, colour, shape and contrast sigma, plus the H0/H1 costs, the switching cost, the FB tolerance (1.5 px), the IoU of 0.8 and the detector margin. That is about 10 new knobs, tuned on the same small bench.
- new problems: Several days of work: DIS pyramid flow plus census, RANSAC clusters, a BK max-flow, two-state Viterbi, a TLD detector with a Kalman window, full-size matting. It deletes the whole stepFlow rule chain at once, so all 10 exam passes are at risk on day 1, with no path that works part-way.; Two dense flows per frame per ROI in single-threaded JS at a 50 ms budget is not measured. With a 3-level pyramid on an 80k-pixel area both ways, plus the cut, 100-200 ms is more realistic. That makes about 60 s for 300 frames in the background, and ties up the CPU while he edits.; The detector's sliding template at 3 sizes x 5 turns breaks on bending and fluid things, which are exactly his 'any animation' cases.

**On Product designer:**
- would fix: Preview = truth: put-on applies the stored masks, so what he approved is what he gets. That fixes the 'reckless' feel, and put-on speed follows almost for free because no re-tracking happens.; The teach() bug that throws away his corrections, and refine() dropping turn/size and keeping stale guesses: real bugs that take minutes to fix; The pixel-identity test (applied pixels == previewed masks) is exact, cheap and cannot be fooled; A simulated-user script that counts clicks and checks 'no frame got worse' measures what Arthur actually feels
- would still fail: Tracking accuracy does not change at all, so the rider's leg is still eaten. The leg is now just visible beforehand.; A click on a black hand lying on a black leg is as ambiguous as the box, and the paint-the-mask brush is extra work, which goes against 'no extra clicks, he only corrects'; Yellow 'unsure' needs a confidence number, and the proposal does not say where it comes from. trackOn has none today (only masks/lost). It is the key missing piece, and it is assumed, not designed.
- new problems: A filmstrip, a see-through overlay, Alt-click, a 'Not this' chip and a paint brush are four new UI ideas, and his no-tours rule means the screen must explain each one. That is a lot of new surface right before go-live.; Deleting 'stays in place / moves or spins / follow for me' and the line way breaks the bike-wheel recolour exam unless those paths stay for own layers and line edits (the proposal half-admits this); Keeping half-size masks for 300 frames for both the preview and put-on: if the masks are not cropped to their bounding box, that is up to about 166 MB as Uint8 per seed, so memory must be checked before the cache file plan

**On Image-editing / compositing expert:**
- would fix: The speed plan is the most concrete and most likely to work in the whole meeting: sharp extract of the thing's box plus 16 px, edit only that crop in JS, native composite back, compressionLevel 1, and seenOnPage stops copying the whole frame. 15-30 s becoming roughly 5 s is plausible.; Two-colour unmixing is the right model for flat cartoon edges and fixes rims and halos on recolour; Colour-matching the still place on a ring around the hole (pull-push) removes seams and ghost rectangles for little cost; Reusing one background B across a still-camera stretch stops the shimmer, a real problem nobody else saw; Round-trip and add-then-remove tests give exact scores
- would still fail: It fixes how the change looks, not where it goes (they say so honestly). A beautiful edit on the wrong pixels is still the destroyer.; Black on black: nothing to unmix, and the line carry-through guesses
- new problems: Line carry-through (25 degrees, 1.5x thickness, 6x width) and the self-check limits (rim, seam, touched-outside 6 px) are new hand-tuned rules. That is the same 'one complaint, one rule' pattern member 5 warns about.; The new write path touches how the picture files are saved (a protected area): it needs Arthur's OK and a byte-identity check outside the crop; The full matte + piece-aware fill + line carry + steady B + self-check is several days. Only the speed part fits in a few hours.; Matching twins by hash needs a full pixel compare, which means decoding both frames. That eats part of the saving unless it is done once per animation and cached.

**On Interactive-segmentation / active-learning researcher:**
- would fix: Saved positive and negative examples on disk: real learning, survives restarts, no 4-seed cap; Saving the mistake itself (the mask at the old box place) as a negative directly targets 'repeats mistakes'; Candidates per frame (stepFlow chains from every anchor, re-finds, ABSENT) plus Viterbi over about 300x9 states is cheap (under 1 ms) and is the cleanest presence-and-continuity model offered. Frames he labelled are fixed, so they cannot get worse.; Asking him about the most unsure frame is how 'two drags at most' could become true
- would still fail: The hashed context features in naive Bayes still cannot tell a black hand from a black leg when the neighbouring colours match, and the shape bank is the only signal there; Whole-animation Viterbi has the same 5 s problem as member 1: frames near his frame come first from the chains, then get re-scored, so boxes may move after he has looked
- new problems: 'Infinity if like_negative' is a hard veto. On frames where the real hand overlaps the arm he marked 'no', the true answer partly IS like the negative, so it can reject the real thing on every frame. That is a new kind of 'it lost it'.; The ABSENT constant, lambda_s, the 0.5 rim weight and the 30% overlap are tuning knobs. Fine if the bench is honest, overfitting again if it is not.; Hand-labelling every 6th frame plus every appear/leave frame on 13 animations is many hours, and the timer is running. A synthetic bench is needed to start sooner.; Re-solving everything after each drag means chains from every anchor. Candidates cached per frame per seed in memory on 8 GB need a cap.

**On Skeptical senior engineer:**
- would fix: Flight recorder first: the only proposal that attacks 'no specifics given', and it is small and safe; Anchors on disk plus SURE/UNSURE/GONE plus 'apply only on SURE/ANCHOR': the shortest path to 'never wrong without saying so'; Finding the `if (!n && patch)` paste fallback (line 900, confirmed) and the findByMakeup reach-Infinity side door: concrete destroyer paths; Holding back 5 animations as a fair test is the right fix for 'the exam is the training set'
- would still fail: The open-end check IoU(back, MA) >= 0.8 is weak. stepFlow carries a colour model along, so a mask that slipped onto a same-colour neighbour tracks back to roughly the same slipped mask. A slow slip of 10% passes at 0.8, so drift onto same-colour neighbours is still not caught.; With only his frame as an anchor, which is the normal first case, nearly every frame is on the open-end path. The 'L and R agree' check only helps after his first drag.; GONE requires 'own colours positively absent', so for a black thing on a picture full of black lines it is never GONE, only UNSURE. The extra-hand case then becomes about 100 orange boxes instead of 100 blue ones: honest, but it breaks 'two drags at most'.
- new problems: Too many orange frames on fast motion (frisbee, spin) may read as 'still broken' to Arthur; Deleting the line way, greyThing, followLook and followShape in one go risks the bike-wheel and other exam passes. They do say to keep them behind the same contract.; Hand-drawing true masks with the app brush (15 x 30 frames) takes hours, again

**Better idea:** PLAIN VERSION: do not rewrite the brain before go-live. Fix the four proven 'reckless' bugs now. Then build ONE measuring bench and replace pieces only when the bench shows a gain.

STAGE 0, today, about 2 hours, no change to how the brain picks pixels (each piece needs Arthur's OK):
(a) Put-on = preview. Save trackOn's result (masks cropped to their box as run-length bits, plus his box corrections) to a cache file in the version's folder (cache only, never the saving system or user data). makeFixVersion's track branch reads it and only runs applyTracked. Drop the re-runs at v1FixVersion.ts lines 860/876/887. Add a test that the applied pixels equal the previewed masks exactly. This also removes most of the 15-30 s.
(b) V1FixBar.tsx: teach() stops clearing keysRef/moves. refine() sends turn/size. Past the frame where the re-follow breaks, old guesses are no longer kept: those frames become 'unsure'.
(c) Delete the `if (!n && patch) applyFix` fallback at line 900, which pastes his drawing where the thing was not found.
(d) Member 5's flight recorder (flightLog.ts writing to <versionDir>/multiframe/log.jsonl). Before any of this, read his newest version folders and the server log to rebuild what his last 'it doesn't work' test actually was.
(e) A cheap third state with signals we already have. A frame is UNSURE if it was reached by findByMakeup after a gap, if it lies past a break, or if looksLike/rimLike were within 20% of their limits. Put-on skips UNSURE frames, says how many, and draws their box dashed. No new buttons.

STAGE 1, the next day: the bench before the brain. Member 1's synthetic composites (his real cut-outs, with mattes, pasted onto his real backgrounds along known paths, including black-on-black, leaving and coming back, a 3-frame cameo, splitting, same-green bush) give exact right answers for free and fast. Add about 5 hand-labelled held-out real clips. Add member 2/4's pretend-Arthur script: drags counted, frames getting worse = 0, repeated 'no' = 0, destroyer pixels outside the truth. Measure today's brain first so every later change is a number, not a feeling.

STAGE 2: presence and learning, built as ONE design, member 4's solveTrack. The per-frame candidates are stepFlow chains from every anchor (his frame plus each drag, saved on disk with negatives), re-finds, and ABSENT. Viterbi with a switching cost gives presence. Forward-backward margins give SURE/UNSURE. Negatives are a large cost, not an infinite veto. Stream the chain results first and let the solve only downgrade a box to dashed, never move a box he has already looked at.

STAGE 3: the painter (member 3), speed part first (sharp crop plus native composite, only with OK on the write path), then the two-colour matte and the colour-matched still place.

Only if the bench shows stepFlow's edge is still the thing that fails: try member 1's graph cut inside the band. DIS flow and the TLD detector go last, maybe never.

Tell Arthur honestly that a black thing sitting on black lines and moving with them will sometimes come back 'not sure, check frame N'. The pencil promise becomes 'it never changes a frame it is not sure about'.

## Critic: Critic, judging from Arthur's side: he is 12, impatient, edits like a beta user, and judges by sliding through frames in the real app. I read the brief and spot-checked V1FixBar.tsx refine() and teach() (lines 787-860), trackServer.ts `corrections` (lines 99-134) and v1FixVersion.ts line 900. I ran and changed nothing.

Plain answer first: no single proposal would make him say "it finally works". The one that comes closest to what he FEELS is the product designer's: the preview shows the real pixels, and pressing the button puts on exactly what was previewed. Today he can watch a box sit perfectly on the thing, press the button, and still lose the rider's leg. That is the real "destroyer" feeling: the app sounds sure and is secretly wrong. Every other proposal improves the brain, but he would still be checking a stand-in rectangle. A better brain behind a box that doesn't show the real change is still a gamble to him.

Three things that apply to ALL five proposals, all from his side:
1. The "unsure" state is a trap if we over-use it. Three of the five (skeptic, researcher, designer) lean on yellow or orange "not sure, check me" frames. To Arthur, 9 orange frames means "it still doesn't know, and now I have to fix it frame by frame". That is repeating himself, which he has banned. Unsure has to be rare: we set a target, for example 5% of the frames the thing is on or less, measured on the exam. Frames the app is unsure about must be left untouched and simply counted, not turned into homework.
2. Asking him to correct with a different gesture than the one he used is friction. He made the edit by PAINTING. A box (all of today's proposals keep it), an Alt-click "not this" chip, or an "is this it?" question are all new things to learn. The pencil way to correct is to do the same thing again on the wrong frame: paint over the thing there, or rub out the part that shouldn't have been touched.
3. Code I checked shows destroyer paths that only the skeptic names, and partly at that:
   - v1FixVersion.ts:900, `if (!n && patch) applyFix(...)`, pastes his own drawing where the thing wasn't found.
   - V1FixBar.tsx:799: for a remove where the thing can't be made out, "there I rub out what is inside your box". That erases a rectangle, which is reckless by design.
   - teach() line 837 (`keysRef.current = new Set(); setMoves({})`) silently throws away every box he already placed whenever he touches the box on his own frame. That alone explains "it gets mad when I drag".
   - refine() sends only dx,dy, and stops at the first frame it can't follow (`if (!q) break`, line 814), so old wrong boxes stay beyond that point. That is "it repeats mistakes".
   These are cheap to remove and he feels them directly. They should go first, before any new brain.

Timing, honestly: the go-live timer shows about 36 minutes left. Every proposal is several days of work. Rushing any of them into that time is exactly the "one complaint, one new rule" habit that failed for 4 days. What can honestly happen before go-live: a flight recorder (no change to what the tool does), removing the destroyer paths, and saying plainly that Multi-Frame across AI frames is still being rebuilt. Nothing more.

**On Video-tracking / optical-flow expert:**
- would fix: Drift. Comparing to the nearest anchor (his frame or a frame he corrected) instead of the last frame really stops 'it slid onto the leg by frame 60'.; The extra hand claiming ~100 frames. Deciding 'is it there' over the whole animation (two-state Viterbi) with a switching cost gives short present runs, like 52-55, instead of flicker or a long claim.; The forward-backward uniqueness check is the right signal for 'the hand left' versus 'the hand became the arm', when the two move differently.; Corrections saved to disk plus negatives: a restart forgets nothing, and a corrected spot is not taken again.; Full-size edge refinement plus alpha stops the nibbled black lines.
- would still fail: Arthur never sees any of it. The blue box is still a moved rectangle, so a good mask and a bad mask look the same to him until playback. He keeps the 'press and pray' feeling.; A black hand fused to a black arm and moving with it is still decided by a warped shape prior. It gives grey 'please check' boxes, which he reads as 'broken'.; Fluid, smoke and pieces breaking apart do not fit 1-3 RANSAC movements, and his goal names those cases explicitly.; Corrections still go through the box, which can't say 'the hand, not the leg'.; Apply (15-30 s) isn't addressed. He still waits after pressing the button.
- new problems: Heaviest compute of all five: dense flow both ways (3-level census DIS) plus a max-flow cut per frame. On the 8 GB Mac, on 1984x1116 frames, with the dev server running, this risks the reboots he already suffered. The 50 ms/frame figure is a guess that hasn't been measured.; It replaces the stepFlow rule chain he called 'proud' this morning in one big swap. If the new cut weights are wrong on a case, every exam case can regress at once, and nothing is left to fall back to.; Many new weights (cut cost weights, Viterbi switching cost, H0/H1 balance). That is fewer magic numbers by name, but they are still tuning knobs that can be overfitted to the 10 tests.; A Kalman template detector at 3 sizes x 5 turns misses bending or deforming things (his 'bending' case) and can lock onto a lookalike with the same silhouette.

**On Product designer (watches a first-time beta user):**
- would fix: The biggest feel problem: preview = truth. A tint that shows the real pixels (the new colour itself at 70% for a recolour) means the horse-leg bite is visible BEFORE he presses. And applying the stored masks makes 'Done' match what he saw.; Apply speed. No re-tracking at apply, only pixel work, so 15-30 s drops to seconds.; teach() throwing away his placed boxes, and refine() dropping turn/size and stopping at the first break-off. These are real bugs I confirmed in the code (lines 814 and 837).; Too many flows, settings and paragraph-long messages: one way, few words.; A filmstrip under the canvas lets him find wrong frames without scrubbing 300 frames.
- would still fail: The tracking brain stays the same greedy chain. Showing the truth will show MORE wrong frames at first, so the tool will look worse to him on day one, as the proposal itself admits.; teachAt() by click uses findByMakeup/segment near the click, the same colour-make-up guess that confused bushes and the rider. For a black hand on a black leg, a click grabs both.; Without anchor-bounded filling and a presence model, the extra hand still spreads. Now it's shown as blue on 100 frames: honest, but still wrong.; Yellow 'unsure' frames that 'wait for you' turn into a checklist of frames for him to fix, which is repeating himself.
- new problems: Sending masks to the browser and drawing a tint on top of the stage canvas: memory and lag on phones (the whole app must work on phones) and on the 8 GB Mac. Lag is one of his earlier complaints.; Space-to-preview-playback plus filmstrip plus overlay is three new UI pieces. Under his no-tutorials rule, the screen has to explain all three by itself.; An Alt-click 'Not this' chip doesn't exist on phones and is a gesture a 12-year-old won't find on his own.; Deleting 'stays in place / moves or spins' could break his own-layer path; the proposal notes this but keeps the box path there, so two systems remain.

**On Image-editing / compositing expert:**
- would fix: Rims, halos and smears after a recolour or remove. Two-colour unmixing plus a composite over the background is the right maths for flat cartoons with soft video edges.; Mud fills across a horizon. A fill that carries the background pieces through the hole is a real improvement over the row/column fill plus 9x9 blur.; Shimmer. Working out the background once per still-camera stretch stops the fill 'boiling' during playback, which is how he actually judges it.; Apply speed. A sharp crop plus native compositing, and stopping the full-frame copy in seenOnPage, is concrete and believable, and it can be measured.; Four edit paths become one formula, which removes the 'fix one, break another' pattern.
- would still fail: The proposal says it honestly: if the brain picks the rider's leg, this paints the leg beautifully. Every WHERE and WHEN complaint (presence, learning, repeated mistakes, the extra hand) is untouched.; Black on black: no colour difference to unmix. Line carry-through can pair the wrong line ends.; Amber 'check me' frames are left with their old pixels. In playback he sees the thing flicker back on those frames, which looks MORE broken than a small rim.
- new problems: It changes how the picture files are written (sharp composite, compression level 1). That touches saving, a protected area under his rules, and needs his explicit OK. Compression level 1 also makes the files bigger on a disk that has already filled up before.; Hard-linking twin frames based on a hash is a correctness risk. The proposal does insist on a full pixel compare, and that compare must not be skipped.; The self-check limits (rim, seam, line cuts) are new tuning knobs, and the cartoon-specific unmixing classes (thing / own outline / other) can mislabel his own black ink as 'other' and protect it.

**On Interactive-segmentation / active-learning researcher:**
- would fix: 'It never learns no': a mistake bank built from the box's old wrong position is the right idea, and the drag itself carries that information.; Solving all frames at once with his frames fixed, plus an ABSENT state, stops the extra hand spreading, and one correction can't undo another.; Saved labels with no 4-seed limit that survive a restart.; Exam metrics that measure what he feels: drags until done, frames that get worse = 0, repeated mistakes = 0. These are the best proof metrics among the five.
- would still fail: The thing model is naive-Bayes colour, neighbour-colour and position counts. For a black hand next to a black leg, the colour and context features are almost the same, so it still leans on the shape bank. Small, noisy evidence at that spot.; The candidates per frame still come from stepFlow chains and findByMakeup. If none of the ~8 candidates is the right mask (a breaking frisbee, fluid), Viterbi can only pick the least-wrong one.; He still corrects with a rectangle drag, which can't separate the hand from the leg. The 'yes' pixels under the box are still a guess, and the proposal asks 'is this it?' when unsure, which means more clicks.; No change to how the edit is painted or to apply speed. Rims and smears stay.
- new problems: 'Jump to the MOST unsure frame' after every drag is a guided tour in disguise. He banned tours, and the app moving his frame on its own breaks the pencil feeling.; Solving the whole animation again after each correction can move boxes on frames he already looked at and approved, unless 'accepted' frames are pinned. Only frames he labelled are pinned.; The 2^16 context hash table plus the shape bank at 12 turns x 5 sizes on every candidate is fine for speed, but it adds a whole new layer of tuning (λs, the ABSENT cost, smoothing).

**On Skeptical senior engineer:**
- would fix: The flight recorder plus a replay script. This is the most important missing piece in the meeting: 'it still doesn't work (no specifics)' becomes an exact case we can replay, so he never has to explain it again.; Anchors on disk, and filling only between anchors with a check both ways, so a 4-frame hand cannot reach 100 frames.; findByMakeup becomes a candidate that must carry back to an anchor, which closes the side door for bushes and the rider.; Cutting the five guessed paths down to one, and deleting the `if (!n && patch)` fallback that pastes his drawing (confirmed at v1FixVersion.ts:900).; Hand-drawn true masks plus 5 held-out animations: the only honest way to stop overfitting to our 10 tests.
- would still fail: He still checks a moved box, not the real pixels, so he can't SEE whether a SURE frame is right.; Its own risk list says fast motion (a frisbee throw, a spin) fails the IoU >= 0.8 back-check, so throws and spins come back orange. Those are exactly his favourite animations, and 'Not sure on 9 frames' reads to him as 'still broken'.; GONE requires the thing's colours to be positively absent, so a black thing on a frame full of black lines is never GONE, only UNSURE. Lots of orange on stick-figure animations.; No change to rims, smears or apply speed.
- new problems: 'Tap an orange box to OK it' adds a job on every unsure frame, which is repeating himself.; Deleting the line way, greyThing and the other paths at once risks regressions on the bike wheel (the proposal does gate this behind the exam, which is good).; Drawing true masks by hand for 15 animations x 30 frames is hours of PM work. That is correct, but it puts this past go-live for certain.

**Better idea:** THE ONE I WOULD PUSH FOR: "WHAT YOU SEE IS WHAT YOU GET, AND YOU CORRECT WITH THE SAME PENCIL". It is built in this order, so Arthur feels an improvement at every step and nothing is a big-bang swap.

STEP 0 (today, before go-live, no change to what the tool does): flight recorder plus destroyer removal.
- New file src/lib/multiFrame/flightLog.ts (the skeptic's idea). It is called from V1FixBar.refine, followFixOps and makeFixVersion, and appends one JSON line per event to <versionDir>/multiframe/log.jsonl: his stroke bits, every box drag, the per-frame mask bounding boxes, and timings.
- Delete the paths that make it a destroyer: v1FixVersion.ts:900 `if (!n && patch) applyFix(...)`, and the V1FixBar.tsx:799 'rub out what is inside your box' remove branch. A frame where the thing isn't found is left alone.
- Fix teach() line 837 so it stops wiping keysRef and moves. That is the 'it gets mad when I drag' bug.
- Tell Arthur plainly: from now on, his next failure is recorded, so he never has to describe it again.

STEP 1: preview = truth (the designer's core idea, kept small).
- trackServer keeps the masks it already makes. followFixOps returns, with each frame's box, a run-length mask of its half-size bounding box.
- V1FixBar draws on the frame he is looking at (only that frame, so it is phone-safe) a light preview of the REAL change: the new colour at 70% for a recolour, a checker pattern for a remove.
- makeFixVersion's track branch applies those exact stored masks. It does not call trackOn or trackFromBox again. Proof: a pixel-identity test between the preview and the applied frames, which must differ by exactly 0 pixels.
- He immediately sees the leg bite on the frame before pressing, and applying gets fast.

STEP 2: correct with the same pencil.
- On any wrong frame he does what he did on frame 1. He paints over the thing there, or he rubs over a part that shouldn't change. Paint means 'this is it': thingOnOwn on that frame gives the anchor mask. Rub on the tinted area means 'not this': those pixels become a negative.
- No box needed and no new buttons. It works on a phone with a finger, and it solves the black hand on the black leg, because his paint stroke itself says where the hand ends. A rectangle never can.
- The box drag stays, but it goes through the same anchor path, with turn and size passed on.
- Anchors and negatives are saved to <versionDir>/multiframe/<seedKey>.anchors.json. This is a cache, never user data, never .local/, and it is cleared when the version changes.

STEP 3: fill between anchors, and decide 'is it there' once for the whole animation (taken from the flow expert, the researcher and the skeptic).
- Keep stepFlow as the one-step tool. Carry forward from the left anchor and backward from the right anchor. Score each frame's candidates (carried from both sides, plus a findByMakeup candidate that must carry back to an anchor) against the anchors, not the last frame. A candidate is thrown out if it overlaps a negative.
- A two-state present/absent Viterbi with a switching cost decides presence, so the extra hand gets frames 52-55, not 100.
- Unsure frames are NOT shown as orange homework. They are left unchanged, and the button counts them ('Put on 140 frames, 4 left alone'). Hard target, measured on the exam: unsure frames are 5% or less of the frames the thing is on. If we miss it, we fix the brain; we don't push the work onto him.

STEP 4: the painter (the compositing expert's peel.ts).
- Matte plus composite gives one formula for recolour, remove, fade and grow. Fill from the still place, brightness-matched, then the fill that carries background pieces through the hole. The background is worked out once per still-camera stretch, so it can't shimmer.
- The sharp crop write path goes in only with Arthur's explicit OK, because it touches how files are saved.

PROOF BEFORE ARTHUR SEES ANY OF IT:
(a) Golden masks drawn by hand: every 4th frame plus every frame where the thing appears or leaves, on the 10 exam animations, 5 held-out animations, and every case the flight log has recorded.
(b) A synthetic bench: real things cut out of his frames, pasted onto his backgrounds along known paths, so the true answer is known exactly.
(c) A pretend-Arthur script that corrects ONLY by painting or rubbing on the worst frame. Pass bars:
   - at most 2 corrections to reach IoU >= 0.9 on every frame;
   - 0 frames that get worse after a correction;
   - 0 repeated negatives;
   - 0 changed pixels outside the true mask plus 2 px;
   - 0 frames changed where the thing is absent;
   - unsure frames 5% or less;
   - first preview within 5 s, apply within 5 s.
(d) The held-out animations are run once and must pass with no tuning for them.
(e) Running rules: one animation at a time, no dev server at the same time, free disk checked first, never restart the app copy.
(f) Then screenshots from the real app copy, checked by the PM, before Arthur sees anything.

Why this is the one he would say 'it finally works' about:
- He sees the real change before it happens (no surprise).
- He fixes it with the pencil he already knows (no new gestures).
- A fix sticks and is never undone (anchors plus negatives, saved on disk).
- Applying is fast and identical to what he saw.
- Every remaining failure is recorded, so he never has to explain it twice.
Each step is a separate 30-90 minute task with its own OK from him.

## Chair's decision

CHAIR'S DECISION: FINAL MULTI-FRAME PLAN (about 3 hours of building, proven offline before Arthur sees it)

Short answer to "why is it still not right?"
The motion brain (flowTrack.ts) is the best we have had, but four things around it make it feel like a "destroyer":
1. It is never unsure. Every frame is either "changed" or "not there", so a wrong guess is changed silently.
2. What he checks is not what gets changed. Put-on works the tracking out again, so it can differ from what he saw:
   - v1FixVersion.ts makeFixVersion calls trackOn again and calls trackFromBox again inside put-on (about lines 860 to 887).
   - The `kept` cache holds only 2 results (trackServer.ts line 91).
3. His corrections do not stick:
   - The `corrections` Map in trackServer.ts holds at most 4 seeds and lives only in memory.
   - refine() in V1FixBar.tsx stops at the first lost frame (`if (!q) break`) and leaves the old wrong boxes beyond it.
   - teach() empties keysRef and moves.
4. There are real destroyer paths that paste or rub out by rectangle when the thing is not found:
   - v1FixVersion.ts about line 900: `if (!n && patch) applyFix(...)` pastes his own drawing.
   - The next line rubs out what is inside his box.
   - V1FixBar.tsx about line 799 tells him "I rub out what is inside your box".

None of this needs a new brain to fix. All three critics also agree that every big rewrite (DIS flow, graph cut, Viterbi, TLD, a new painter) is several days of work, would put the 10 passing exam cases at risk, and cannot be proven in 1-3 hours. So we keep the brain and make the tool honest and its learning permanent, then measure. Brain upgrades come next round, only where the bench shows a gain.

Go-live (timer ends 11:26): none of this goes into go-live. Multi-Frame ships exactly as it is today. Whether Multi-Frame on AI frames stays visible at go-live is Arthur's and his dad's call. Each step below still needs Arthur's OK before building (AGENTS.md workflow).

App copy: /Users/arthurcarlin/Projects/diamond-review/hand-editor. Never restart it. One heavy thing at a time, never alongside the dev server. Check free disk first.

---------------------------------------------------------------
STEP 0: Find out what his last failed test actually did (15 min, read-only)
---------------------------------------------------------------
- What: read his newest version folders under the app copy's output/ folder (layers/, k####/s#### and the fix version written), the server log lines from his last Multi-Frame run, and the client's existing `window.__fixLog` entries if a log copy exists.
- Goal: rebuild the exact case: which thing, which edit, which frames went wrong, how many drags.
- It becomes exam test #11 (and #12...).
- Which hard case this closes: "it still doesn't work (no specifics)". We stop guessing.
- Proof: a one-paragraph case description with frame numbers, checked against his pictures. If it cannot be rebuilt, we say so and Step 5's recorder catches the next one.

---------------------------------------------------------------
STEP 1: Remove the destroyer paths and the "unlearning" bugs (30 min)
---------------------------------------------------------------
Files: src/lib/ai/v1Animator/v1FixVersion.ts (makeFixVersion recolour branch) and src/components/workspace/ai/v1/V1FixBar.tsx (refine, teach).

a) No pasting his drawing. In makeFixVersion, `if (!n && patch) applyFix(raw, [], patch, ...)` must not run when the brain path is used (`op.recolor.track` set).
   - If the thing is not found, the frame stays byte-identical (hard-linked as today).
   - The older line way (bike wheel) is untouched.
b) No rubbing out by rectangle. The line after it, `if (!n && !over && op.rub?.length && op.recolor.to === null) applyFix(raw, op.rub, ..., true)`, gets the same rule on the brain path.
   - In V1FixBar.refine, the "remove, can't make it out" branch (about line 799) no longer says "I rub out what is inside your box".
   - It goes down the same path as recolour: the frame goes back to grey, and the message says it is left alone.
c) No old guesses past a break. In refine, at `const q = byPicture.get(pic(f)); if (!q) break;`, the frames from f up to the next frame he placed are deleted from `next` (their old boxes came from before his correction).
   - They now show as "left alone" (Step 3), never as the old wrong box.
   - Frames HE placed are never touched (that check is already there).
d) teach() keeps his work when the thing is the same.
   - Today: `foundFor.current = null; keysRef.current = new Set(); setMoves({})`.
   - New: clear keys and moves only when the newly taught thing is really different, meaning the new box overlaps the old home box by less than 50%.
   - Otherwise keep keysRef. When boxes are found again for the new seed, the placed frames stay as anchors (refine already treats `keys.has(f)` as a stop).
   - During the build we check in code that findAll respects keysRef. If it does not, it gets the same `keys.has` guard.
- Hard cases closed: "Done: gone on 76 frames" when it pasted or rubbed where it found nothing, "dragging makes it mad", "it repeats mistakes".
- Proof:
   - The 10 exam tests still pass.
   - New check on every exam test: on frames where the brain found nothing, the output file is byte-identical to the source (inode or byte compare).
   - Replay of the Step 0 case.

---------------------------------------------------------------
STEP 2: One answer, kept on disk, used by both the boxes and put-on (60 min)
---------------------------------------------------------------
File: src/lib/multiFrame/trackServer.ts, plus small edits in v1FixVersion.ts.

a) A new function `decided(file0, seed): Map<frame, {mask, state}>`, the single source of truth.
   - Start from trackOn's masks.
   - For each frame, take the mask from the nearest correction (today's correctedMask logic).
   - findPlaces (the box positions) and makeFixVersion BOTH read it.
b) Corrections go on disk instead of the 4-entry Map. Write <prevDir>/multiframe/<short hash of seedKey>.json with:
   - each correction: {at, dx, dy, first, last};
   - the corrected masks, run-length coded, cropped to their box (a few KB per frame);
   - the state per frame (Step 3).
   Rules for the file:
   - It is a cache next to the version's frames. It is not saving, not user data, and never .local/.
   - If it is missing or unreadable, we fall back to tracking again.
   - It is dropped when the version folder changes.
   - It is loaded on the first trackOn for that seed, so a server restart forgets nothing.
c) Put-on stops re-tracking.
   - Remove the trackFromBox call inside makeFixVersion.
   - trackOn stays only as a cache read (it is in memory or on disk already).
   - Where the box he left disagrees with decided() (the existing `agrees` test), the frame is NOT re-searched at put-on. It is left alone and counted: "frame 41 left as it was: your box and the thing disagreed there".
   - With corrections on disk, disagreement should be rare and is honest when it happens.
- Hard cases closed: "learning is lost when the server restarts", "what I approved is not what I got", and part of the 15-30 s put-on (no re-tracking).
- Proof (offline scripts, one at a time):
   - IDENTITY: on every exam test, the pixels changed by put-on lie inside decided()'s mask, dilated by 3 px at full size. Zero changed pixels outside it. If not, the build fails.
   - RESTART: script A runs trackFromBox for one drag and writes the file. A separate script B (fresh process, empty module memory) reads decided() and must give the identical mask for that frame and for the frames it re-followed.
   - TIMING: put-on time on the dragon and the frisbee, before and after, logged per phase. Reported as measured numbers, not promised.

---------------------------------------------------------------
STEP 3: An honest third state: "left alone" (45 min)
---------------------------------------------------------------
File: src/lib/multiFrame/flowTrack.ts trackThingFlow (record it only; stepFlow is unchanged). The state travels through trackServer to findPlaces, makeFixVersion and V1FixBar.

The rules use only signals we already compute. A found frame is UNSURE if any of these holds:
- it was reached by findByMakeup after a gap (d.gap > 0) or by the gap fill;
- looksLike(B, m) < 0.6 * look0 (the pass bar is 0.5 * look0: it passed, but only just);
- rimLike(B, m) > rim0 + 0.15. It is merged with more of its own colour than on his frame. This is the black-hand-on-black-leg signal, and it works even where the rimMax gate is off (rim0 > 0.6);
- the mask size jumped by more than 1.6x or less than 1/1.6 compared with the frame before;
- it lies past a break in a refine re-follow (Step 1c).

Everything else that was found is SURE. Not found is GONE (as today).

What each state does:
- Put-on changes ONLY SURE frames and frames he placed. UNSURE frames stay byte-identical and are counted on the button: "Put on 140 frames, 4 left alone".
- UNSURE boxes are drawn dashed. No new buttons and no tour.
- If he drags a dashed box, that frame becomes an anchor as today.
- Hard target, measured: unsure frames are at most 5% of the frames the thing is truly on, over the exam. If we miss it, the thresholds above are tuned on the 10 tuning tests only. We do not push the work onto him.
- Hard cases closed: confident-wrong frames (the rider's leg, the nicked black leg, re-finds onto the bushes or the twin) are no longer changed silently.
- Proof, on every exam test plus the Step 0 case:
   - (a) WRONG EDITS: frames changed where the thing is not there = 0;
   - (b) every frame the PM judges wrong on the contact sheet was UNSURE or GONE, never SURE;
   - (c) unsure rate at most 5%;
   - (d) ninja, horse and black dash: 0 changed pixels on the leg or the sun (contact sheet at 4x zoom).

---------------------------------------------------------------
STEP 4: Show the real change on the frame he is looking at (45 min; built only if Steps 1-3 pass)
---------------------------------------------------------------
- Server: a light reply next to findPlaces returns decided()'s mask for ONE frame (run-length coded, half size, cropped) plus its state.
- V1FixBar: draw it under the box on the current frame only, so it is safe on phones:
   - for a recolour, the new colour at 70%;
   - for a remove, a light checker pattern.
- This works on HIS OWN frame too, so a messy scribble that grabbed the leg is visible before anything is followed. Anchor 0 is no longer a hidden guess.
- The box stays exactly as it is now (his blue-box way).
- Hard cases closed: "the box looked right but it ate the rider's leg" becomes visible before he presses. A bad seed from a messy brush is caught on frame 1.
- Proof:
   - Screenshots in the real app copy (no restart, dev server already running, nothing else heavy) on the horse, ninja hand, frisbee and boat pole. Each shows the tint matching what put-on then changed.
   - The PM checks them before Arthur sees anything.

---------------------------------------------------------------
STEP 5: Flight recorder (20 min, anytime; changes nothing the tool does)
---------------------------------------------------------------
- New file src/lib/multiFrame/flightLog.ts, called from followFixOps, the box-correction route and makeFixVersion.
- It appends one JSON line per event to <prevDir>/multiframe/log.jsonl:
   - the seed bounding box and size;
   - each drag (frame, dx, dy);
   - the per-frame state counts and mask boxes;
   - timings.
- Hard case closed: his next "it doesn't work" becomes a test we can replay, so he never has to explain it again.
- Proof: one exam run produces a log, and a replay of it reproduces the same decided() masks.

---------------------------------------------------------------
THE BENCH (runs between steps, one script at a time)
---------------------------------------------------------------
- The 10 exam tests plus the Step 0 case(s), with these new numbers on each:
   - wrong edits = 0;
   - changed pixels outside decided() = 0;
   - byte-identical unfound and unsure frames;
   - unsure rate at most 5%;
   - first box within 5 s (unchanged path);
   - put-on time (measured).
- Three synthetic paste cases, built from his real frames. A real cut-out (the extra hand, the dash, the frisbee) is pasted with its known mask along a known path onto his real background frames, so the true mask is exact:
   1. a black hand crossing a black leg;
   2. on 3 of about 170 frames only;
   3. a same-colour twin nearby.
- Bars on the paste cases:
   - 0 frames changed where the pasted thing is absent;
   - on SURE frames, overlap with the truth at least 0.9;
   - changed pixels outside the truth + 2 px below 0.5% of the thing's size.
- Nothing goes to Arthur unless every bar passes. If a bar fails, we tell him the number plainly, not "done".

---------------------------------------------------------------
WHAT WE DELIBERATELY WILL NOT DO NOW, AND WHY
---------------------------------------------------------------
- DIS/census flow both ways, RANSAC clusters, graph cut, presence Viterbi, TLD detector (member 1): days of work, heavy on 8 GB, and it replaces the stepFlow chain in one swap. The critics showed that inside flat black it agrees with itself while wrong. Next round, only where the bench shows stepFlow is the thing that fails.
- The thing model with yes/no examples and a whole-animation solve (member 4): the best "learning" design. It is the NEXT round, built on Step 2's disk anchors. Negatives get a large cost, not an infinite veto, and belong to the rival they really were (the leg), never to a global colour histogram.
- The "peel and put back" painter, two-colour matte and piece-aware fill (member 3): it fixes how edits look, not where they go. Several days. Next after the learning round.
- The sharp crop/composite write path (member 3's speed plan): it changes how picture files are written, which touches saving (protected). Only with Arthur's explicit OK and a byte-identity check.
- Filmstrip, Alt-click "not this" chip, paint-the-mask brush, "jump to the most unsure frame": new UI that has to explain itself (no tours), and it is extra clicks. Paint-to-correct with the same pencil is the right next correction gesture, after Step 4 proves the tint.
- Competing "rival" tracks (critic 1: the arm and the rider track themselves, and leftover pixels decide whether the thing is there). This is the only real fix for black on black, but it needs a carry-only stepFlow mode (no new-part growth), or the host grows into the hand. Next round, tested on the paste bench first.
- Deleting the old flows (line way, greyThing, followLook, "stays in place / moves or spins"): they still pass the bike-wheel test and serve his own layers. They are retired only after the single path passes those exact tests.
- Hand-drawn true masks for 15 animations: hours of work. The paste bench plus his replayed cases start now; hand-drawn held-out masks come before any claim that it works on "any animation".

---------------------------------------------------------------
HONEST REMAINING RISKS
---------------------------------------------------------------
- This round makes it NEVER WRONG WITHOUT SAYING SO, and makes his corrections STICK. It does not yet make it understand every animation. Fluid, breaking into 5 pieces, 3D spins and fast blur will still sometimes be "left alone" or lost.
- A black thing on black lines that moves with them will often be UNSURE. That is honest, but it can feel like "it didn't do it". Pixel math alone cannot always split black on black. The tool will hold back rather than cut the leg.
- Too many "left alone" frames would read as broken. That is why the 5% bar exists, measured, with the thresholds tuned only on the tuning tests.
- The UNSURE rules (0.6 look, rim +0.15, size 1.6x) are new knobs. Each one needs a failing bench case to justify it and must not break the others.
- The disk cache must never be confused with saving or user data. If it is stale or missing, it falls back to tracking again.
- Showing the real change (Step 4) may at first make the tool look worse, because hidden errors become visible.
- The put-on speed gain is not measured yet.
- If Step 0 cannot rebuild his failure, we may fix the right things and still miss his exact case. The recorder fixes that for next time.

---------------------------------------------------------------
6-LINE SUMMARY FOR ARTHUR
---------------------------------------------------------------
1. The brain that follows your thing is good. The problem is that it never says "I'm not sure", so it changes frames it got wrong.
2. First we find exactly what went wrong in your last test, so you don't have to explain it again.
3. We remove the parts that paste or rub out a rectangle when it can't find your thing. If it can't find it, it leaves the frame alone.
4. When you drag the box, that answer is saved on disk and used for real, so it never forgets and never repeats that mistake.
5. Frames it is not sure about are left untouched and counted ("4 left alone"). What you see on a frame is exactly what changes.
6. We test all of this on your own animations, with numbers, before you see it, and the bigger brain upgrades come after.

