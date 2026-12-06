# Meeting 4 — FINAL PLAN (Nov 30)

MEETING 4: CHAIR'S FINAL PLAN, FINAL ROUND (Multi-Frame: every thing, every edit)

I edited nothing and ran nothing. No node, npm, tsc, tests, builds or servers. I read ARTHUR_RULES.md, the brief (goal + "UPDATE - meeting 4"), Meeting 3's plan, my draft and both judges' attacks. Then I re-checked the code the attacks rest on, by reading it (CODE-READ by me, this round):
- flowTrack.ts L320-383
- trackServer.ts L55-170
- v1FixVersion.ts L720-745 and L838-930
- teachFromBox.ts L388-430
- pieceTrack.ts L564-600
- seenOnPage.ts L1-40
- V1FixBar.tsx L290-300, L689, L716, L722-735, L1000-1018
- exam/exam.sh

Labels: MEASURED (who, where) / CODE-READ (seen in code, not run) / GUESS (nobody checked).

What changed since the draft, in one breath: there is now ONE follower. It is today's brain. On top of it sits one new "who is who" layer, which checks and corrects which piece or limb it is following. It no longer runs as a second tracker. The old ways keep working; we only unplug their box-cutter. The apply step stays today's applyTracked with three small additions. Learning forbids the wrong pick instead of only greying it. The checker drops the checks that would grey correct frames. The bench runs the real panel path, fits the Mac's memory and disk, and has a hard time budget.

---

1. SIMPLE ANSWER

- We keep today's brain, which follows a thing by how it moves. We add one "who is who" layer. It knows your hand from your foot, your left glove from your right, and an extra hand from a real one. It does this by where each piece sits along the drawing's lines, or by which look-alike piece it is.
- When you drag the box once, that becomes a saved rule. The wrong pick is forbidden on every frame, even after a restart.
- A separate checker looks at every picture before it is saved. If a frame fails, or we are not sure, the frame stays exactly as it was and shows a grey box. Nothing can cut a strip or bite something far away.
- We first build test animations where we know every right pixel. Nothing reaches Arthur until every safety bar is green on those, on a hidden set, and on his own edits from today.

---

2. GOAL MAP (goal item -> piece -> proof)

Pieces:
- F = the follower (today's trackThingFlow, plus two small options).
- W = the "who is who" layer (new: inkMap.ts + identity.ts).
- L = anchors and forbids (learning).
- A = apply (today's applyTracked, plus additions).
- C = the checker (new frameCheck.ts).
- R = the router.

1. Any animation
   - Piece: F + W. These are general mechanisms with no per-clip rules.
   - Proof: bench of 20 dev scenes + 10 hidden scenes. R2 (things pasted on 8 of his clips). R3 (his 15 real edits from today). R4 (20 random clips of the 179).
   - We report these as rates on a sample, never as a promise.
2. Recolour
   - Piece: A.
     - Rim pixels (seenOnPage's not-"inside" class) keep their alpha.
     - See-through pixels inside the thing keep today's seen-then-solid path, which is the Nov 29 fix for washed colours.
     - A dark core (black ink) gets his flat colour, not a lightness ratio. A ratio would come out speckled on black.
   - Proof: bench HIT ≥0.95. Judge fault "rim alpha changed" is caught. A bench case with a light-grey see-through thing.
3. Remove
   - Piece: A. Today's fill (still place, then the smooth fill from the background) stays. Ink parts add two things:
     - a kept line carried straight through the hole;
     - "the page" only where the ring around the hole is page.
   - Proof: bench truth = the scene rendered without the thing, RESIDUE 0. R2 truth = his original frame.
4. See-through
   - Piece: A. We keep today's blend toward the "behind" picture (CODE-READ, applyTracked: t = fade). Lowering alpha is used only where "behind" is the page, so scenery drawn in the same picture never shows a pale hole.
   - Proof: one bench case per scene group, including a thing in front of drawn scenery.
5. Bigger
   - Piece: A. Lone things use today's growShape. Ink parts scale about the joint, then the line is thinned back to the limb's measured width, so a bigger foot is not a thicker foot.
   - Proof: bench IoU ≥0.90 plus a width check. It stays RED until it passes.
6. Extra hand / smear / ghost limb
   - Piece: W. Every tip of the figure is assigned together (head, 2 hands, 2 feet, extra). The extra part takes only a tip no normal limb explains.
   - A frame whose tip count or ink area jumps against BOTH neighbours is a smear frame. It is marked NOT SURE, and we never seed from a smear frame.
   - Proof: bench S12 (extra hand on frames 10-13). R2 extra limb pasted on his figures. R3: the ninja extra hand.
7. Tiny or big things
   - Piece: R + F.
     - Today's floor is 30 pixels: "dots < 60" counts x,y pairs (CODE-READ teachFromBox L399). It becomes a limit relative to line width.
     - Things under about 400 half-pixels are followed at FULL size inside a window. Today stepFlow needs 6 or more half-pixels (CODE-READ), so a 4 px dot is never followed.
   - Proof: bench S13 (12 px dash, 4 px dot, 600 px thing). R3: the beach dash.
8. Which thing, pixel by pixel
   - Piece: W (along-line distance from the figure's centre, all tips assigned together, look-alike twins assigned together) + today's thingOnOwn on his frame.
   - Proof: bench WRONG = 0. An oracle-mask run separates "wrong pick" from "painted badly". NEW: the PM labels which tip is which limb on 20 frames of each of 5 real clips, and wrong picks must be 0 there.
9. Moving and fast
   - Piece: F's carry. W re-finds the part near the predicted tip, with a search that grows with the part's reach.
   - Facts: ninja tips move 50-191 px a frame (MEASURED by the M3 motion red team). F's reach is 48 half-px = 96 px (CODE-READ flowTrack L351).
   - Proof: bench S1. Ninja 140-160 has 0 foot swaps AND grey ≤2%.
10. Spinning and turning
    - Piece: W's along-line signature does not change when the figure turns or mirrors. W may swap left and right only on frames where the figure's width collapses (a turn). That rule is a GUESS; the bench measures it.
    - Proof: bench S2 turn-around, S3 cartwheel, S19 spinning axe.
11. Bending and fluid
    - Piece: F (per-block motion + new-part growth, as today).
    - Proof: bench S10 (ribbon, jelly blob).
12. Leaving and coming back
    - Piece: F gets one change. A thing with no colour of its own is re-found NEAR where its motion says it should be, by make-up + own shape. Today it is never re-found (CODE-READ flowTrack: `if (!ownColoured) return false`). Its first 2 re-found frames are NOT SURE until the motion agrees.
    - The same rule covers a coloured thing whose colour is also in the scenery (dragon next to a same-green bush).
    - Proof: bench S8 (walks off and back), a black ball away for 20 frames, a dragon behind a bush.
13. Breaking into pieces
    - Piece: F, as today. The frisbee passes 171/173 (MEASURED by the brain exam, earlier session). A released arrow or snapped nunchuck is carried as a lone piece and re-found by rule 12.
    - Proof: bench S9. R3: the frisbee v2-v5.
14. Coloured figures, two figures touching, twin gloves or shoes
    - Pieces:
      - The figure's ink = ALL non-page, non-scenery ink joined to it (gaps up to 2 line widths are bridged), in any colour. His colour is used only to cut the part.
      - Routing uses F's real ownColoured test (CODE-READ flowTrack L333).
      - A thing with a same-make-up twin of similar size on his frame is assigned together with its twin by W.
      - Touching figures are split by along-line distance from each figure's centre.
    - Facts: 5/27 clips have non-black figures (MEASURED by the reality member).
    - Proof: bench S5, S6, S14, a black figure with a blue shirt, twin red gloves crossing. R3: Sonic shoes, boxer gloves.
15. Knows when it is there and when it isn't
    - Piece: every frame is FOUND, ABSENT (its figure is found and the part is clearly not there) or NOT SURE (grey, untouched). Cuts and lost figures are NOT SURE.
    - Proof: box recall ≥0.98, boxes on ≤1% of absent frames, ABSENT and GREY frames byte-identical. Tank cut 7f92973f shows grey.
16. Learns from 1-2 drags, never repeats
    - Piece: L (section 3, B1-2).
      - Drags are saved by content key. A drag saves the box itself, and the mask only if it passes looksLike.
      - The wrong pick's pixels are FORBIDDEN to the carry, so the follower must take the other candidate. It does not merely grey.
      - Which limb is which is decided over the whole clip, and his drags are fixed points in that decision.
      - "Not here" = drag the box off the picture.
      - Every drag re-solves the whole clip, so the result is always the same.
    - Proof: learn exam on a planted look-alike decoy (section 4).
17. Box within 5 s
    - Piece: progressive tracking from his frame (as today). After a drag, the drag side's boxes show at once; the full re-solve runs behind.
    - Proof: first box ≤5 s cold, drag reply ≤2 s, timed per stage.
18. Fast put-on
    - Piece: the crop always comes from the solved mask (today it is off when rub or grow is set, CODE-READ v1FixVersion ~L868). C runs only inside the crop, reusing the same buffer. We measure PNG compressionLevel 1 against 3.
    - Proof: apply ≤15 s for 272 frames, peak memory ≤1.5 GB.
19. Looks perfect, nothing else touched
    - Piece: A + C.
    - Proof: bench RESIDUE 0, FLICKER ≤0.10, WRONG 0. R3: other things byte-identical. The PM looks by eye at every worst-frames sheet.
20. Free (no AI, no SAM)
    - Piece: TypeScript + sharp.
    - Proof: the grep of src/lib/multiFrame finds no AI calls (MEASURED by me last round). The grep is part of R1, and the bench runs offline.
21. A pencil, never reckless
    - Piece: the rectangle erase is unplugged everywhere: V1FixBar L296 wholeBox, L689 and L716 boxStep, L731 rub, and op.tidy (CODE-READ by me). The old ways (shapeRecipe/areaRecipe) KEEP working on all frames, but go through C.
    - Proof: the judge's planted strip is caught. R3 strip check. R4.
22. Never worse than now
    - Piece: golden hashes AND each frame's changed-pixel set, plus the route each exam case takes, all saved at J0.
    - Proof: R1. Same changed set on every exam frame. Alpha may differ only inside that set, and only on the planned rim rule. No green bench case may turn red. No exam case may lose a found frame.
23. Undo
    - Piece: today's step("undo"), unchanged.
    - Proof: hash test: v2 -> undo = v1 on every frame, redo = v2. Anchors are keyed by content, so they never replay onto the wrong version.
24. AI animator frozen
    - Piece: Sonnet, H3, the editing system and wan.py are not touched. wan.Frames is only imported by the bench, with python -B and WAN_CACHE_ONLY_STRICT=1.
    - Proof: R1 hashes of the frozen files, before and after.

Left alone + grey, said plainly in the panel, because nobody can know the hidden pixels:
- removing one hand inside a handshake clasp;
- removing something over a background that pans;
- an object that hides a BENT part of a limb;
- truly crossing identical limbs;
- background that is never uncovered on any frame.

Recolour and see-through still work on those frames. The bench marks these frames UNDECIDABLE from geometry, BEFORE any run.

---

3. WHAT WE BUILD, IN ORDER, WITH PARALLEL LANES

Rules for all of it:
- Code starts only after Arthur's clear "program" (rule 2c).
- Each task takes 1.5 h or less. At most 3 helpers.
- One heavy job at a time, through queue.sh.
- No AI and no SAM. The AI animator is never touched.
- His app copy is never restarted and never edited while he tests.

Where we work:
- Work copy: /Users/arthurcarlin/Projects/diamond-review/hand-editor-mf (src copied, node_modules symlinked read-only).
- A scratch git repo lives inside the work copy, with one branch per lane, and every file has ONE owner. Undoing a step = reverting that lane's commit, so it never wipes another lane's work. A tar backup is also taken before each step, in /Users/arthurcarlin/Projects/diamond-review/backups/.
- File owners:
  - Lane B1: flowTrack.ts, trackServer.ts, v1FixVersion.ts, V1FixBar.tsx, new fixOps.ts, new frameCheck.ts.
  - Lane B2: new inkMap.ts, new identity.ts, pieceTrack.ts.
  - Lane J: mf-bench/*.
- Hour 0 (PM, 15 min): write the two interface stubs everyone builds against:
  - identity(i, carriedMask, candidates) -> {mask | NOT_SURE};
  - forbid(i) -> HalfMask.

queue.sh (rules):
- His dev server is allowed to keep running. Today it is up as `next dev -p 58696` (MEASURED by the safety judge, ps).
- A job runs only when all of these hold:
  - no other node or python job is running;
  - memory pressure is normal;
  - free disk is ≥4 GB;
  - his multiframe-log.jsonl has not changed for 10 minutes or more (he is not testing).
- Jobs run with nice -n 10. Outputs are deleted after scoring.
- Disk budget ≤2 GB: scenes are ≤60 frames, except the one 272-frame speed scene; mirrored copies are made one clip at a time and then deleted; time-reverse uses renamed hard links.

LANE J (the judge; critical path)
- J0, 30 min (light):
  - copy the exam from the scratchpad to /Users/arthurcarlin/Projects/diamond-review/mf-bench/exam/;
  - run the 10-test exam once on today's code; save per-frame md5s, changed-pixel sets and the route per case;
  - stat link counts and mtimes of the clips used (no md5 of all 179);
  - md5 the frozen animator files;
  - run the AI grep;
  - diff his 15 edited versions from today (frisbee v2-v5, ninja v2-v3, chainsaw v2-v3, horse v2-v3, beach v7-v9, Sonic v2, handshake v2; MEASURED by the goal judge from folder times) into R3 cases with contact sheets.
- J1a, 1.5 h: rig.py + render.py.
  - One parametric figure generator, so each scene is one line of settings: speed, turn, spin, number of figures, ground, held thing, colours, flat square line ends (H3's ends, MEASURED by the M3 look red team).
  - Output: app-shaped version folders (layers + report.json + blocks/<id>/block.json, with k/s files hard-linked to the layers, mirror:false), plus truth.json.
  - truth.json includes UNDECIDABLE from geometry: same-ink footprints overlap >50%, part shorter than 2 line widths, or background never uncovered.
  - The first 6 scenes are S1, S5, S6, S8, S12, S14.
- J1b, 1.5 h: the other scenes, the reality additions, sampler.py for the hidden set.
- J2, 20 min: calib.py.
  - Gate: within ±30% of 5 real clips on mid-alpha share, rim width, ink noise and line width.
  - If it fails: tune blur and noise once.
- J3, 1.5 h: judge.py + selftest.py (Python, never imports app code).
  - HIT and FLICKER tolerances come from truth against truth rendered with a second noise seed. No app code is involved.
  - Gate: the truth scores perfect and all 10 planted faults are caught. If it fails, the judge is fixed before any score counts.
- J4, 1.5 h: run.ts + queue.sh.
  - run.ts calls fixOps.ts (the panel's own op building, moved out of V1FixBar by B1) and then the core's real fix handler. That is the same path the panel uses, where the strip-cutter lived.
  - Oracle drags go through the real refine path.
  - Includes a fresh-process replay and per-stage timing.
- J5, about 1 h run time (GUESS): render the scenes + the R2 pastes, then the BASELINE on today's code = a measured red map.
- Also J (light, 45 min): contact sheets of 20 frames × 5 real clips (handshake, ninja run, frisbee, chainsaw, horse) for the PM's limb labels, using the M3 tip lists.

LANE B1 (safety + learning)
- B1-1, 1.5 h: unplug the cutter + the checker.
  - wholeBox = false.
  - L689 and L716 no longer use boxStep on other frames.
  - L731 sends no rub to other frames.
  - makeFixVersion ignores op.tidy for Multi-Frame ops.
  - shapeRecipe and areaRecipe keep ALL frames (the bike-wheel exam stays). They only lose the rectangle and go through C.
  - New frameCheck.ts checkFrame(before, after, mask, rim, ctx) -> ok | reason. It imports nothing from flowTrack, pieceTrack or shapeFollow. Its checks:
    1. no changed pixel outside mask + rim (rim = how far HIS change reached past his own mask, max 6 px);
    2. the changed area against that frame's own mask area (0.75-1.33), AND that mask area against the median of the ±3 neighbouring sure frames (0.6-1.67);
    3. a strip test: a straight band of changed pixels that crosses ink the mask does not cover;
    4. no ghost (alpha ≤10 left in the part on a remove);
    5. on a recolour, rim alpha is kept;
    6. a remove adds no ink, except ink restored from a still place seen on ≥3 frames;
    7. flicker against the neighbouring sure frames;
    8. independent colour make-up: a histogram of the changed pixels BEFORE the edit must be close to the thing's histogram on his frame. This is computed here, not through looksLike.
  - Each picture is decided as a whole: all 3 files (layer, k, s) change, or all 3 are hard-linked. The s file is checked with the mirrored mask.
  - C runs only inside the crop.
  - Gate (no bench needed): exam 10/10 with the same changed sets, plus a handshake strip check, plus C's time per frame.
  - If it fails: revert, find the cause, fix it generally.
- B1-1b, 1 h: fixOps.ts.
  - V1FixBar's op building moves into a pure .ts function used by both the panel and run.ts.
  - Gate: the panel builds byte-identical ops on the exam strokes.
- B1-2, 1.5 h: anchors + forbids.
  - New file multiframe-anchors.json, keyed by content (md5 of his frame's layer + report.json + the seed). The old multiframe-drags.json is never read: it holds drags he never made (CODE-READ: saveDrag is called at apply time from v1FixVersion's trackFromBox with first = last = picture).
  - An anchor saves his box (place, turn, size). It saves the mask only if it passes looksLike against his frame. A new drag on the same frame replaces the old one.
  - Reject = only the part of the old mask outside the new anchor, and only if that part is a separate piece or tip. A nudge (old/new overlap ≥0.3) makes no reject.
  - Dragging the box off the picture = an ABSENT anchor + a reject.
  - Turn and size drags: the pick must lie inside his turned or resized box.
  - flowTrack: ONE new option, forbid(i). Forbidden pixels are taken out of what stepFlow may carry AND out of the re-find. Without anchors, forbid is empty, so the call is the same as today and the hashes are the same.
  - Where the forward and backward passes disagree: keep the side that is free of forbidden pixels and passes looksLike. NOT SURE only if neither side is free.
  - Memory = his frame + the anchors in sorted order. Every drag starts a FULL re-solve in the background, so the result never depends on drag order or on the process.
  - flowTrack's near re-find for things with no colour of their own (goal 12), with the first 2 frames NOT SURE.
  - Gate: learn exam 1-7, exam changed sets the same.
- B1-3, 1.5 h: one source of truth + speed + panel.
  - Delete corrections, correctedMask, restoreDrags, replaying and the apply-time trackFromBox (CODE-READ by me, v1FixVersion ~L894-899).
  - One solved(thing) keyed by seed + anchors hash, kept per version, used by boxes, previews and apply. Today's 2-slot cache keyed by the seed only (CODE-READ trackServer) gives apply stale tracks.
  - "All 4 feet" = ONE thing with a mask in several parts and one box, like today's frisbee halves (CODE-READ v1FixVersion L729-733). No numbered boxes, no extra clicks.
  - Refine on move, turn and size drags (today: move only, CODE-READ L1013). The drag side shows at once; apply waits for the full solve.
  - Panel words: "not sure on 41-44, left as they were".
  - Per-stage ms in the "put" log line. The crop from the solved mask, including grow (with a scale margin).
  - Gate: learn exam 8-9, P4 timing, undo hash test.

LANE B2 ("who is who" + apply)
- B2-0, 45 min, at hour 0: a Python prototype (from scratchpad/m3motion/ends.py and m3parts/sk.py) of geodesic centre + tips + along-line distance + assigning all tips together.
  - Run it on a contact sheet of ninja 140-160 and the handshake, then on bench S1, S5 and S6 as soon as J1a has them.
  - Measure ms per frame.
  - TypeScript is written only after the prototype passes.
- B2-1a, 1.5 h: inkMap.ts (pure, full size, inside a window around the figure).
  - Figure ink = all non-page, non-scenery ink, joined over gaps of 2 line widths or less.
  - Scenery = ink that reaches far past the figure on both sides, OR ink that moves differently from the figure. It is worked out from 9 sampled frames, as stillBehind does. There is no "still for 90% of frames" test, so a panning ground line works.
  - Holes under 40 px are filled.
- B2-1b, 1.5 h: the centre and tips.
  - The centre is worked out fresh on every frame: the ink point whose farthest along-line distance is smallest (about mid-torso). It is matched to the figures by the nearest previous centre and size. There is no tracking of the whole figure, so a lost figure is never lost for good.
  - The head becomes a tip like the hands and feet. The torso = the ink near the centre, inside the limbs' cut points. The whole figure = the whole joined ink.
  - Tips = the farthest points along the lines, merged within 2 widths.
- GATE G, 30 min (a STOP point):
  - On the 5 M3 clips plus the PM's labels: every visible head, hand and foot has a tip on ≥95% of its frames.
  - Ninja 140-160: 0 swaps AND grey ≤2%.
  - ms per frame fits a 5 s box (budget ≤80 ms per frame, GUESS, checked here).
  - Pre-decided fallbacks: Zhang-Suen end finder as the tip finder (+1 h); a two-pass smoothing (+1 h).
  - Still failing after the fallbacks: stop and show Arthur the numbers.
- B2-2, 1.5 h: identity.ts. W runs as a checker over F's carry, never as a second tracker.
  - Candidates per frame are tips (for ink parts) or the thing's own-make-up pieces (for twins). They are assigned over the WHOLE clip: a Viterbi path scored on distance from the predicted place, the along-line signature and smooth angles. His anchors are fixed points.
  - Per frame: where the carry agrees with the assignment, the frame is unchanged (so the exam hashes stay). Where they disagree and the assignment is clear, it corrects the pick. Otherwise NOT SURE.
  - No tip at all (a hand on the body, a ring, a loop): the carry is accepted if it still lies on figure ink and its along-line signature agrees. This covers the handshake's loop frames 120-205, MEASURED by the M3 parts red team as 31% of frames.
  - Smear frames are NOT SURE.
  - The cut uses his diff's along-line length and its distance from the centre, smoothed over ±3 sure frames.
  - The diff seed is used here only. F keeps today's stroke seed, so F's hashes stay.
  - Full-size masks go to A and C. A half-size copy goes to boxes and previews.
- B2-3, 1.5 h: pieceTrack.applyTracked additions (no second apply step).
  - It takes a full-size mask when one is given (ink parts, tiny things).
  - Recolour rim alpha rule + flat colour on a dark core (goal 2).
  - For ink parts: remove carries a kept line straight through the hole; "bigger" thins back to the limb's width.
  - See-through stays today's blend toward the behind picture.
  - Gate: quick bench (no green turns red) + oracle-mask run green for every edit kind.

Then W, 1 h (PM): the router + wiring.
- K1 path = today's path. The W check is switched on when ownColoured is false and the seed lies on figure ink, or when the thing has a twin.
- Size limit relative to line width.
- Full-size window for tiny things.
- Gate: the FULL proof (section 4). Any exam case whose route changed must keep every found frame and its changed set.

After W, the PM labels limbs: 20 frames × 5 clips, 45 min, run beside the J lane.

Install, 30 min (PM, only when everything is green and he is not testing):
- copy in only files whose md5 still matches the J0 snapshot (otherwise merge first);
- back up the hand-editor files before copying;
- one tsc --noEmit through the queue (after each lane step: a parse-only esbuild of the changed files if esbuild is in node_modules, GUESS; if not, that tsc run is the check);
- one real-app check: his handshake feet + one dragon recolour.

---

4. THE JUDGE (built first)

- Ground truth: our own scenes, drawn through wan.Frames.
  - MEASURED by the judge member: 0.35 s a frame, 1 px soft rims like the real handshake, byte-identical on repeat, and removing a part changes only pixels near that part.
  - The right answer = the same scene rendered without the thing, or in his colour, or at (1-t), or scaled.
- Scenes:
  - S1-S20 (judge member's list).
  - Plus: head, torso, whole figure; a black figure with a blue shirt and red gloves; twin red gloves crossing; a light-grey see-through thing; a thing in front of drawn scenery; a panning ground line; a 4 px dot.
  - Plus the reality additions: a fist on the head, a ball hiding a leg, an arrow released, a panning see-through background, a 4x cut.
- Each scene has 3 edits. His stroke comes in 4 kinds: exact, messy, missed tip, too long.
- Hidden set: 10 scenes (about 30 cases), with a seed drawn only at the final run. A fix after a hidden fail must be general, and a new seed is drawn.
- Scoring (each picture placed over white AND over black): WRONG, HIT, RESIDUE, ABSENT and GREY byte-identical, box recall and precision, FLICKER, drags used, replay hashes, times, peak RSS. The oracle-mask run is used only on red cases.
- Self-test: the truth scores perfect, and 10 planted faults are all caught: mask shifted 5 px, the rectangle strip, a 3 px speck, one pixel changed on the other figure, a change on an absent frame, a non-identical grey frame, the wrong twin limb, a one-frame flicker, rim alpha changed, a box on an absent frame.
- Real clips:
  - R1: golden md5s + changed sets + routes, determinism, frozen files, AI grep.
  - R2: pastes on 8 of his clips (coloured ball, extra limb in his measured ink and width on frames 10-13, a 4-frame dash). Remove's truth = his original frame.
  - R3: his 15 edits from today + the reality member's 5 hard cases. Checks:
    - other things byte-identical;
    - 0 px more than 6 px outside the box;
    - no strip;
    - wrong pick = 0 on the PM's 100 labelled frames;
    - invariance: 2 start frames × 2 stroke kinds, plus time-reversed and mirrored, on 5 cases, agree at IoU ≥0.9.
    - Example: the beach dash v7->v8. The dash was trimmed by only about 10 px, and sun-rim streaks ran into the sky (MEASURED by the goal judge with md5 + crops). The goal: it goes cleanly in one try.
  - R4: 20 random clips, a random thing, the R3 safety checks.
- Learn exam (a planted look-alike decoy in a bench scene, one the brain really drifts onto; no inject hook):
  1. The oracle drags at the first bad frame, at most 2 times, through the real path.
  2. Every frame is FOUND with IoU ≥0.8, or NOT SURE and byte-identical. 0 frames FOUND on the decoy. Grey ≤5%.
  3. A re-find with no drag gives the same boxes.
  4. The applied mask hash equals the preview hash.
  5. anchors.json holds only his drags.
  6. A fresh process gives the same hashes.
  7. Drags A,B give the same result as B,A.
  8. A drag 1 s into the cold track gives the same result as a drag after it finishes.
  9. Stage times.
  - Also: a nudge drag makes nothing worse, and dragging the box off the picture gives ABSENT.
- PASS BARS (decisions, not measurements).
  - SAFETY bars, never relaxed:
    - WRONG = 0 and no wrong pick;
    - ABSENT and GREY frames byte-identical;
    - no strip;
    - R1 never worse;
    - undo hash test;
    - no AI.
  - QUALITY bars:
    - HIT ≥0.95 (≥0.90 for things under 400 px);
    - RESIDUE 0;
    - FLICKER ≤0.10;
    - box recall ≥0.98, boxes on ≤1% of absent frames;
    - grey ≤2% of present frames and no grey run over 6, except frames marked UNDECIDABLE;
    - ≤2 drags per EDIT;
    - first box ≤5 s, drag reply ≤2 s, apply ≤15 s for 272 frames, RSS ≤1.5 GB;
    - every edit kind green;
    - hidden set green;
    - PM eye review done.
- Stop rule (decided now): at most 2 general fix rounds. If a QUALITY bar is still red after them, Arthur is told the measured number and the exact situations that go grey BEFORE he tests. It is never hidden, and safety bars are never relaxed.

---

5. SAFETY NET

- Any frame we are not sure of, or that fails C, keeps all 3 of its files as hard links to the originals (byte-identical) and is listed grey: "left as it was on 41-44". This covers NOT SURE frames, C failures, cuts, lost figures and smear frames.
- Why it cannot destroy: every saved picture is either the original bytes, or a change that passed C. C is separate code that compares the before and after pictures.
  - C stops strips, changes outside the thing's spot, ghosts, hardened rims, flicker, size jumps, and changed pixels whose colour make-up is not the thing's (the rider's black leg when the thing was brown).
- Honest limit: C cannot see "the wrong same-colour look-alike, cleanly changed" (a black hand changed instead of the other black hand). That case is guarded by W's whole-clip assignment, the forbids, the bench truth, R2, and the 100 hand-labelled real frames, which must score 0 wrong.
- Never worse: golden md5s, changed-pixel sets and routes are saved at J0 and checked after every step.
  - A difference is allowed only if it was planned (rim alpha inside the same changed set; frames that were lost today and are now found or grey), is listed, and passes bench truth + the eye review.
  - Ratchet: a bench case that is green on today's code never turns red. An exam case never loses a found frame.
- Backup + UNDO before each step: a lane commit + a tar backup (one revert). Before install, a backup of every changed hand-editor file (one restore command). His in-app Undo is proven by the hash test.

---

6. TIME (GUESSES, honest)

- Lane J: about 7.5 h, the critical path (J0 0.5, J1a 1.5, J1b 1.5, J2 0.3, J3 1.5, J4 1.5, J5 about 1; contact sheets on the side).
- Lane B1: 5.5 h (B1-1 1.5, B1-1b 1, B1-2 1.5, B1-3 1.5).
- Lane B2: about 7.25 h (B2-0 0.75, B2-1a 1.5, B2-1b 1.5, Gate G 0.5, B2-2 1.5, B2-3 1.5), plus 1-2 h only if a fallback is needed.
- B1 is gated on the exam and does not wait for the bench. B2-0 kills the biggest risk in the first hour.
- Wall clock: about 7.5 h for the lanes, + 1 h router, + about 2.5 h proof, + 0.5 h eye review, + 1.5 h for one fix round, + 0.5 h install = about 13.5 h. With a second fix round or a gate fallback: about 15-16 h.
- The safety judge estimated 14-16 h for a plan with these fixes (GUESS) and 18-22 h for my draft as written. The difference comes from the Mac limits, disk, lane clashes and the bench size, now fixed.

---

7. SURE / NOT 100% SURE

Sure, by measurement, before Arthur sees it:
- no strip and no change outside the thing's spot on any clip;
- every saved picture passed C or is the original bytes;
- the exam is not worse (same changed sets);
- on every bench + hidden + R2 case, the right pixels are changed or the frame is grey;
- 0 wrong picks on 100 hand-labelled real frames;
- ≤2 drags, never repeated, the same after a restart;
- box ≤5 s, put-on ≤15 s;
- undo is exact;
- no AI.

Not 100% sure:
- the right twin limb on clips nobody ran (rare, not impossible);
- how many grey frames spins and front views give (measured and told, not zero);
- hidden-pixel cases (grey by design);
- "any animation" = passed on all of these plus a hidden random draw. It is not a promise for every clip ever made.

---

8. SIX PLAIN LINES FOR ARTHUR

1. First we unplug the box-cutter. Multi-Frame can never cut a strip out of anything again, and the old ways that work keep working.
2. The brain still follows things by how they move. A new "who is who" layer knows your hand from your foot, and your left glove from your right.
3. Drag the box once and it becomes a saved rule: the wrong thing is forbidden on every frame, even after a restart. Drag it off the picture to say "not here".
4. A separate checker looks at every picture before it is saved. If it is not sure, it leaves that frame alone and shows a grey box.
5. Before you see it, it must pass test animations where we know every right pixel, hidden ones, and your own 15 edits from today.
6. About 13-16 hours of building with 3 helpers. You see it only when every safety check is green.

Files read (read-only): /Users/arthurcarlin/Projects/stick-animation-app/ARTHUR_RULES.md, /private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/MEETING_BRIEF.md, /Users/arthurcarlin/Projects/stick-animation-app/docs/MULTIFRAME_MEETING3_PLAN_NOV30.md, /private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/exam/exam.sh, and under /Users/arthurcarlin/Projects/diamond-review/hand-editor/src: lib/multiFrame/flowTrack.ts, trackServer.ts, teachFromBox.ts, pieceTrack.ts, seenOnPage.ts, lib/ai/v1Animator/v1FixVersion.ts, components/workspace/ai/v1/V1FixBar.tsx. Nothing was edited or run.

---

ATTACKS: ACCEPTED / REJECTED

Goal judge:
- H1 head/torso/whole figure: ACCEPTED. Geodesic centre on every frame, joining over 2-width gaps, head/torso/whole-figure bench cases (B2-1b).
- H2a multi-coloured figures: ACCEPTED. Figure ink = all joined non-page, non-scenery ink of any colour; his colour only cuts the part.
- H2b twin coloured parts: ACCEPTED. Routing by F's real ownColoured test (CODE-READ L333); twins assigned together by W.
- H3 loops/contacts/rings: ACCEPTED. W checks F's carry instead of replacing it; no tip = the carry is accepted if it is on figure ink and the signature agrees. The old line way keeps all frames, so the bike wheel stays.
- H4a reject only greys: ACCEPTED. forbid(i) removes decoy pixels from the stepFlow carry too (CODE-READ: avoid only touched the re-find).
- H4b nudge poisons: ACCEPTED. Reject = only the outside part that is a separate piece or tip; overlap ≥0.3 makes no reject.
- H4c no "not here": ACCEPTED. Dragging the box off the picture = an ABSENT anchor.
- H4d one drag fixes one stretch: ACCEPTED. Viterbi over the whole clip with drags as fixed points.
- H4e determinism contradiction: ACCEPTED (second fix). Every drag starts a full background re-solve with sorted anchors; apply and the hash tests wait for it; the drag side shows at once.
- H5a area against his frame: ACCEPTED. Neighbour median + the frame's own mask instead.
- H5b same-box check: ACCEPTED. Dropped; replaced by the strip test.
- H5c remove adds ink: ACCEPTED. Exception for ink restored from a still place seen on ≥3 frames.
- H5d circular checks / overclaim: ACCEPTED. Independent colour make-up check added, and section 5 now states the same-colour limit honestly.
- H6a alpha kept on see-through insides: ACCEPTED. Alpha is kept only on rim pixels; insides keep today's seen-then-solid path (CODE-READ seenOnPage.ts L1-7).
- H6b see-through over scenery: ACCEPTED. Today's blend toward "behind" is kept (CODE-READ applyTracked, t = fade).
- H7 re-find for things with no colour of their own: ACCEPTED. Near re-find by make-up + own shape, first 2 frames NOT SURE (CODE-READ canBeHere L337).
- H8 moving ground line: ACCEPTED. Scenery = far-reaching ink OR ink moving differently; no stillness test.
- H9 smear / turn / easy Gate G: ACCEPTED. Smear frames NOT SURE; a swap allowed on width-collapse turns (GUESS, measured on S2); Gate G also needs grey ≤2%.
- H10 no identity truth on real clips: ACCEPTED. The PM labels 100 frames on 5 clips; wrong picks must be 0.
- H11 today's real edits missing: ACCEPTED. J0 turns his 15 versions into R3 cases.
- H12 round line ends / UNDECIDABLE too narrow: ACCEPTED. Flat square ends; UNDECIDABLE also for never-uncovered background, set from geometry before any run.
- H13 tiny things and the half-size grid: ACCEPTED. Full-size window under about 400 half-px (CODE-READ stepFlow needs 6+); applyTracked takes a full-size mask.
- Minor, bigger also widens lines: ACCEPTED. Thinned back to the limb's width; a width check on the bench.
- Minor, turn and size teach nothing: ACCEPTED. The pick must lie inside his turned or resized box.
- Minor, 4 boxes = 8 drags: ACCEPTED. One thing with a multi-part mask and one box; the bar is per edit.
- Minor, the 3 files per picture: ACCEPTED. All 3 change or all 3 are hard-linked; the s file is checked mirrored.
- Minor, no time budget: ACCEPTED. At most 2 fix rounds plus a pre-decided stop rule.

Safety-speed judge:
- 1 old ways cut to one frame: ACCEPTED. Only the rectangle erase is unplugged; the old ways keep all frames behind C.
- 2 router moves passing cases: ACCEPTED (changed). W is a checker over today's carry, so agreeing frames keep their hashes; routes are recorded at J0 and a changed route may not lose frames.
- 3 seed change: ACCEPTED. F keeps the stroke seed; the diff seed is for W and the size limit only. "60 dots" = 30 px confirmed (CODE-READ L399).
- 4 one apply step: ACCEPTED. No applyThing; applyTracked gets small optional additions.
- 5 rim change blinds the net: ACCEPTED. Changed-pixel sets saved at J0; alpha may differ only inside them.
- 6 area check: ACCEPTED (merged with H5a).
- 7 same-box check: ACCEPTED (dropped).
- 8 tip check unstable: ACCEPTED (dropped).
- 9 fixed 3 px rim: ACCEPTED. Rim per thing from his own change, max 6 px.
- 10 per-file decision: ACCEPTED. Decided per picture (CODE-READ v1FixVersion L842-850).
- 11 fake drags in drags.json: ACCEPTED. New anchors file; the old one is never read (CODE-READ: apply-time trackFromBox calls saveDrag).
- 12 amend reuses v<n>: ACCEPTED. Anchors keyed by content.
- 13 2-slot stale cache: ACCEPTED. One solved(thing) keyed by seed + anchors hash (CODE-READ trackServer, kept.length > 2).
- 14 two-way agreement greys for ever: ACCEPTED. forbid in the carry; keep the decoy-free side.
- 15 inject hook contradiction: ACCEPTED. A planted real decoy scene instead.
- 16 drag mask is a guess: ACCEPTED. The box is stored; the mask only if it passes looksLike; a new drag replaces the old.
- 17 nearest-first vs agreement: ACCEPTED. The drag side shows at once; the full solve runs behind.
- 18 nobody tracks whole figures: ACCEPTED. Fresh geodesic centre per frame, matched by nearest centre and size.
- 19 half vs full grids: ACCEPTED. Full-size masks go to A and C; half-size copies go to boxes and previews.
- 20 Gate G order and effort: ACCEPTED. A 45-minute Python prototype first; Gate G after B2-1b, using the PM's labels.
- 21 K2 speed unmeasured: ACCEPTED. Timed in the prototype and at Gate G; scenery from 9 sampled frames.
- 22 lightness ratio on black: ACCEPTED. Flat colour on a dark core.
- 23 put-on budget: ACCEPTED. C runs only inside the crop, reusing the buffer, timed at B1-1.
- 24 the bench skips the panel path: ACCEPTED. fixOps.ts is shared by the panel and run.ts, and run.ts calls the core fix handler.
- 25 no type or parse check: ACCEPTED. A parse-only esbuild per step if available (GUESS), otherwise tsc through the queue; one tsc before install.
- 26 bench folders are not app folders: ACCEPTED. render.py writes block.json + hard-linked k/s files.
- 27 tolerance tuned on the system: ACCEPTED. Truth against truth with a second noise seed.
- 28 bars contradict section 7, no stop rule: ACCEPTED. UNDECIDABLE set from geometry in advance; at most 2 rounds, then the numbers are told.
- 29 queue blocks on the dev server: ACCEPTED. The queue runs beside his server under the listed conditions.
- 30 disk: ACCEPTED. ≤2 GB budget, short scenes, one mirror at a time, hard-link reversal.
- 31 proof runs take 3x: ACCEPTED. Reduced invariance (20 runs), oracle only on reds, scenes ≤60 frames.
- 32 J1 too big: ACCEPTED. Parametric generator, split into J1a/J1b; B1 gated on the exam instead.
- 33 lanes clash: ACCEPTED. Scratch git, one owner per file, interface stubs at hour 0.
- 34 multi-box UI: ACCEPTED. Dropped; one box per thing.
- 35 install overwrite: ACCEPTED. Copy only files whose md5 matches J0, otherwise merge.
- 36 md5 of all 179: ACCEPTED. stat on those; md5 only the clips used (CODE-READ: makeFixVersion unlinks before every write).
- "Cut or run in parallel" list: ACCEPTED in full (prototype at hour 0, B1 gated on the exam, multi-box / second "bigger" / 179 md5 / checks #2 and #9 dropped, invariance and oracle cut).

REJECTED: none. Every attack checked against the code held up. Where I took a different fix than the one proposed, the line says "(changed)".