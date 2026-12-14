# Fable audit of Multi-Frame after Arthur's review (Dec 6, 13:13)

Audit and plan only. No app code, card or deploy was touched. Arthur's goal is in `docs/GOAL_MULTIFRAME_ARTHUR_DEC6.md` and is not reworded here.

All file paths below are in the app copy: `/Users/arthurcarlin/Projects/diamond-review/hand-editor/` (the card's file is
`/Users/arthurcarlin/Projects/diamond-review/sam-test/serve2.py`).

What I looked at, besides the code: Arthur's own review session, as the app and the card wrote it down.
- his basketball clip (171 pictures): `ltx-effects/out/app-v1/78c638d3-.../f295a496-.../` (multiframe-log.jsonl, multiframe-drags.json, v1 to v5)
- his boxing clip (145 pictures): `ltx-effects/out/app-v1/4691b6ed-.../95603316-.../`
- the card's own log of that hour (read only, no card run), saved at
  `/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/audit/card.log`

---

## The simple answer

1. **Learning.** His three loops never reached Meta at all. The card's log has no line for them. The app quietly fell back to an
   old one-picture rule and still said "Got it". And even when a loop does reach Meta, three more things limit it (own-picture loops
   are thrown away, only half the clip is followed again, the old wrong pick stays a fact, nothing is remembered for the next stroke).
2. **Identity and gone.** The glowing knee was never followed by Meta. Added drawings on a figure go to the old body reader (pixel
   maths), which jumps to the elbow or the other knee. In the Meta path, nothing checks that what comes back after hiding is the same
   thing. The false "only on N frames" came from the app's own part step after Meta, not from Meta (Meta: 171 of 171, app: 149).
3. **Depth.** An added drawing is pasted on top of every picture. Nothing asks what is in front of the thing it rides on. The same
   hole exists in recolour: the net in front of his ball was painted red.
4. **Rim and flashing.** Meta's edge stops inside the ball's own dark outline, and the put only finishes 1 pixel outward. Measured on
   his clip: old-colour pixels left on 138 of 171 pictures, swinging from 2 to 262 from one picture to the next. That swing is the flash.
5. **Wrong thing.** With the card's "sure" bar off, his pick climbed to a bigger lump Meta was only 0.39 sure of (his own session).
   For 1 stroke in 5, none of Meta's levels is the thing, so Smaller / Bigger can never fix it. Only the loop can, and the loop was broken.
6. **FPS.** Every time the AI's pictures are put on the canvas again, they are re-sampled to the project's FPS. 145 pictures x 10 / 24 = 60.
   It is the placer, not Multi-Frame's edit. The FPS box itself changes nothing; the next put, Undo, Redo or "timing" button does.
7. **Two edits.** Two things painted at once go to Meta as one stroke. Meta then takes a lump that holds both, or his raw paint.
   Safe choice now: say "one edit at a time".

What is good stays good: every step below says how the pixel outline tracking is protected. The rule is one frozen set of his clips
whose masks must come out identical, bit for bit, before and after each step (section "The guard").

---

## 1. LEARNING (worst)

### What happened in his session (proof)

Clip 78c638d3, version v1. He painted on picture 37 (a take-off), then drew loops on pictures 131, 29 and 41.

- The card log shows `PICK on picture 37 ... one path: his thing on 171 of 171`, and the next line is already his next edit
  (`PICK on picture 70`). There is **no** `FIX on picture 131 / 29 / 41` line. Meta never saw the loops.
- `multiframe-drags.json` kept the three loops **without their `box`**. Only the old one-picture branch saves a drag without the box
  (`src/lib/multiFrame/trackServer.ts:592`). The Meta branch saves it with the box (`trackServer.ts:579`).
- The flight log shows the three loop answers for pictures `38-170`, `0-36`, `38-130`. When Meta follows again the answer is always
  the whole clip `0-170` (`src/lib/ai/v1Animator/v1FixVersion.ts:891`). It was not.

So the path was: `V1FixBar.tsx:1535 drawnAround` -> `:1237 refine` -> `v1AnimatorController.ts:955 findPlaces` -> `route.ts:138-144`
-> `v1FixVersion.ts:889 trackFromBox` -> `trackServer.ts:578 aiAgain` -> `thingTrack.ts:146 thingAgain` returned **false** before
asking the card -> fell through to `trackServer.ts:586-593`: the old "a thing that goes" branch, which only slides the OLD (wrong)
shape to his spot on that ONE picture. That is exactly "it ignores it, except that one frame I drew on".

### Root causes, in the order they bite

**A. A silent fallback hides every failure of the Meta path.** `trackServer.ts:578`: when `thingAgain` says false, the code runs on
into five old branches (`:586` gone, `:595` body, `:605` jump, `:618` graph, then the old box follower). None of them is the one path.
The page then prints "Got it ..." (`V1FixBar.tsx:1279-1280`) whatever happened.

**B. Why `thingAgain` said false.** `thingTrack.ts:147`: `const o = ones.get(base) ... if (!o ...) return false`. `ones`
(`thingTrack.ts:100`) is plain module memory. The tracks themselves are kept on the server through `keep()` (`trackServer.ts:253`,
`keep.ts`: "Next loads the code again when it compiles another page, and everything in a plain const was forgotten"). So after any
reload of the code the track is still there but its Meta run is forgotten, and every loop, box drag, Smaller / Bigger answer and
"only his part" flip on that track fails silently. This is the most likely trigger (not provable after the fact: the dev server's
own output was not kept). A card that does not answer gives the same silent result (`thingTrack.ts:162`). Fix A covers both.
The same lost memory also empties `pickOf` / `choiceOf` (`thingTrack.ts:131-134`), so the answer has no `pick`, and the page's old
refusal fires: "What you drew around doesn't look like your thing, so I leave this frame as it is" (`V1FixBar.tsx:1256-1261`).
His Dec 6 08:16 words say a loop is never refused.

**C. A loop on the picture he painted on is thrown away, twice.** `v1FixVersion.ts:879` (`start.picture !== op.picture`, else the
loop is dropped) and `thingTrack.ts:150` (`if (at.picture === seed.own && !at.mark) continue`). Drawing around the right thing on
the very frame where the wrong outline shows is the most natural thing to do. Today it does nothing on the server, and the page
still says "Got it: ... the other frames already agree" (`V1FixBar.tsx:1280`).

**D. When a loop does reach the card, the old wrong pick still wins on its half of the clip.** `serve2.py:495-540` (FIX):
- `serve2.py:517` `stretch(...)` (`:326-329`): only the pictures nearer to the loop than to any other fixed picture are followed
  again. Loop on 131, first picture 37: pictures 0-84 are never looked at again.
- His first picture stays a fixed picture of the SAME object (`serve2.py:434, 458`: `fixed=[own]`; the loop is added with
  `add_new_mask(... obj_id=1 ...)` at `:522`). When the loop says "it is the hand, not the foot", Meta's object 1 now has two fixed
  pictures that show two different things. The old thing is never made a rival, so it can always come back.
- "One run per thing" (`serve2.py:32, 426`) never helps on the card: the log shows `Restoring Function from memory snapshot` before
  every PICK, so every request starts cold and follows the whole clip again anyway (7-10 s of card time per loop, about 0.2 cent).

**E. Nothing is remembered past this one stroke.** The lesson is stored under version + stroke (`trackServer.ts:553 seedKey`,
`:785-791 saveDrag`). A new stroke, Smaller / Bigger (the level is in the key), or the next version after the put all start from
zero. "Make sure that mistake never happens again" has no code today.

### The fix: a loop is a new pick, for the whole clip, and it is kept

One design, four small parts. All of it uses Meta's own tools (box question, video run, rivals); no pixel rule is added.

1. **No silent fallback** (`trackServer.ts:570-582`, `thingTrack.ts:146-166`). On the one path, a fact either reaches the card or
   the page says plainly "Meta did not answer, draw it once more". The old branches are not reachable when `MF_PATH=one`. Keep the
   run on the track itself (or through `keep()`), not in a plain module map, so a reload cannot lose it. If it is lost anyway: build
   it again from the stroke plus the saved facts (one card job), never give up quietly.
2. **Own-picture loops count** (remove the two drops at `v1FixVersion.ts:879` and `thingTrack.ts:150`).
3. **On the card, a loop that shows ANOTHER thing replaces the pick** (`serve2.py` FIX). Meta's box answer inside the loop is `F`.
   - Same thing as what the run had there (they overlap by half or more): today's behaviour, a fixed picture (drift or edge repair).
   - Another thing (overlap under half), or the loop is on his own picture: the object starts again. `F` on that picture is the one
     truth for object 1; the first pick is no longer a fixed picture; what the run had there before (the wrong thing) and the old
     pick on his picture become RIVALS in the same run (Meta's own "a pixel belongs to only one" rule, `serve2.py:389-393`), so the
     mistake cannot come back; the WHOLE clip is followed again from the loop outward (`outwards(p, 0, count-1)`), no `stretch`.
   - The card sends back the thing as it now is on his own picture; the app must use that (today `thingTrack.ts:76` puts the OLD
     pick back on his picture: `st.set(seed.own, thing)`).
4. **Remember it for this animation** (new small file next to `multiframe-drags.json`, keyed by the animation, not by version or
   stroke): for each lesson the picture, the looped thing `F`, and the thing that was wrongly taken `R`. At every later pick on this
   animation the card asks Meta itself, with the function that already exists (`serve2.py:301-310 lands_on`): does my default pick
   land where `R` was, and does his stroke lie on where `F` lands? Then the default is `F`'s thing and `R` is its rival. Up to 5
   lessons, two single-picture looks each. A lesson about the same thing is also passed along as a fixed picture, so a drift he
   repaired never returns after the put.

The page only says "I learned ..." with the card's own numbers ("followed again over N pictures"), never on its own.

### How to prove it

- **Replay his session**: clip 78c638d3 v1, his stroke on 37 (the seed is in multiframe-log.jsonl), his loops on 131, 29, 41 with
  his boxes. Pass = the card log has three FIX lines, the answers cover `0-170`, the drags file holds the boxes, and on 131, 29, 41
  at least 90% of the mask lies inside his loop.
- **Wrong-thing drill, 10 clips x 2** (loop on his own picture, loop on another picture): pick thing A by stroke, loop thing B.
  Clips: boxing (the other glove), basketball clip (knee area / ball), hammer, spin, and the exam's twin clips (the `-drag` cases in
  `tools/mf-exam`). Pass on every case = on every key picture where B is visible the mask is B (overlap 0.8 or more with the key)
  and it is on A on 0 pictures.
- **Never again**: after the put, paint the same spot again in the new version with no loop: the default pick must be B. 10 of 10.
- **Reload test**: make the dev server load its code again between the find and the loop: the loop still reaches the card.
- Click-through in the app copy by the PM (draw, loop, slide through every frame, put, undo, draw again).

### The guard
With no loop sent, nothing in the FIX code runs. The frozen set (below) must give identical masks. The exam's picker numbers must
not move (right at once 72%, within one tap 79% on the fair set).

### The risk
A sloppy loop round a bigger area could be read as "another thing". Kept small by using Meta's own box answer and by showing the
new outline at once. Each loop is one whole-clip follow on the card (about 0.2 cent): still far under Arthur's half cent, but it is
his money, so the count of card seconds per loop is logged and capped.

---

## 2. IDENTITY AND GONE

### Root causes

**A. The glowing knee was not followed by Meta at all.** The card log has no request for that edit. A drawing added on the figure's
body goes to the old body reader: `v1FixVersion.ts:833` (`on?.kind === "body" && on.head` -> `return { body: on }`) and `:844`
`bodyGuide(...)` (`src/lib/multiFrame/bodyGuide.ts:214-238`). It reads a skeleton by pixel maths and tells a "story" of where each
limb is. When the knee is hidden, the story puts the joint where another limb reads best (its own "twin" limb, `bodyGuide.ts:229`).
That is the jump to the elbow or the other knee. Meta's knowledge of "gone" is not used here.

**B. In the Meta path nothing guards identity after hiding.** There or gone is Meta's own score (`serve2.py:482`,
`mask ... if sc > 0`), which is right. But rivals are only the look-alikes Meta finds on HIS picture (`serve2.py:449`, `:275-288`),
and only whole things of the same size and shape. If the twin is hidden or blurred on his picture there is no rival
(`SAM_RIVAL` is off, `serve2.py:29, 453`). After pictures with score 0 or less, Meta's memory can lock on to the look-alike, the
score goes above 0 again, and it is shown as found. Nobody asks "is this the same thing that left?".

**C. The false "only on N frames".** In his session Meta said 171 of 171; the app showed 149 (and 5 of 16 right next to his
picture). The loss is the app's part step after Meta: `thingTrack.ts:86-89` (`partInThing`, then `.filter(p.count >= 4)`), and
`thingTrack.ts:95` then calls those pictures "not there". It ran because the pick had climbed (item 5): pick 718 px (sure 0.92)
-> "a part ... of the thing 4146 px" (sure 0.39). A pixel rule after Meta decided "gone". The header of both files says only
Meta's score may decide that.

### The fix

1. **Added drawings ride on a thing Meta follows** (replace the `bodyGuide` call when `MF_PATH=one`). The anchor is Meta's thing
   under the drawing (for a knee: the leg, with the other leg and the arms as rivals, which Meta's twins already finds as things of
   the same shape). The drawing's place on the leg is the part-in-thing placement that already exists. Gone = Meta says the leg is
   gone, or the place of the drawing on it is covered (item 3). **Measure first**: 30 minutes on the card with 3 figure clips (his
   basketball clip, boxing, spin), counting pictures where the knee is right against a hand-checked list, before any code is kept.
   If Meta cannot hold a leg apart from the body on stick figures, the body reader stays for the pose, but its "gone" and its
   identity are taken from Meta's leg mask, never from the story.
2. **A check when a thing comes back** (card, `serve2.py` walk): when the score rises above 0 after a gap, Meta is asked once, with
   `lands_on`, whether what came back is the thing that left (does it land on his thing on the last picture before the gap). No:
   it stays gone, and what it landed on becomes a rival from there. Two single-picture looks per return, nothing clip-wide (the
   clip-wide look-alike "story" is failure 13 in the never-repeat list and is not brought back).
   Coordinate with the twin fix already being built (twins by neighbour overlap): one mechanism, not two.
3. **Only Meta says gone** (`thingTrack.ts:86-95`): a picture where Meta says "there" is never dropped by the part step. If his
   part cannot be cut there, the picture is told as "not sure of the part here", in plain words, and counted apart from "gone".

### How to prove it
- His clip, stroke on 37: app "found" = card "found" (171).
- Exam keys: pictures called gone while the key says visible = 0; pictures edited while the key says not there = 0.
- Hiding drill on 5 clips (knee behind the ball, glove behind the body, ball in the net, hammer behind the wreck, spin): after
  every hiding the mask is on the same thing; `firstTwin` is empty in every exam twin case.

### The guard
The return check only runs after a gap. On the frozen set, clips with no gap must give identical masks; clips with gaps must be
equal or better picture by picture against the key (never one picture worse).

### The risk
A thing that truly changes its look while hidden (a 3D turn behind something) could fail the return check and stay "gone". The
loop (item 1) is the way out, and it is counted in the proof drill.

---

## 3. DEPTH FOR ADDED DRAWINGS

### Root cause
A riding drawing is a paste. `app/api/ai-animator/v1/route.ts:146-166` makes one copy of his drawing per picture with a move
(`{ ...plain, picture: p, move: at(p) }`), and `v1FixVersion.ts:1187` `applyFix(raw, op.erase, shown, ..., op.move)` lays it over
whatever is there. The attach route does the same (`v1FixVersion.ts:1159-1161`). A place is only `[dx, dy, turn, size]`, or
"gone" for the whole drawing. There is no way to say "this part of the anchor is hidden here", so the anchor's hidden pixels are
never used. Only drawings on the scenery get an in-front test (`v1FixVersion.ts:1181-1186`, `behindHim.ts`).

The same hole is in recolour. Measured on his clip, pictures 127-130: the net is in front of the ball, and the put painted the net
red (`src/lib/multiFrame/putThing.ts:127`: dark lines stay only within 4 pixels of the mask's edge; deeper ones "are the thing").
The "lines that cross in front stay in front" switch exists (`thingTrack.ts:90`, `throughLines.ts`) but is off unless ticked.

### The fix
"What is in front of the anchor hides the drawing", asked from Meta:
- On each picture the anchor's mask is compared with where it should be (its shape on his picture, carried by the same move).
  Where a real piece is missing and there is ink, the card is asked one single-picture question at those pixels: "what thing is
  here?" Its answer is the thing in front. The drawing's pixels inside it are not drawn. Anchor fully gone: nothing is drawn (as today).
- The cut drawing goes through the door that `behindHim` already uses (`shown` at `v1FixVersion.ts:1181-1187`), so no new paste code.
- Recolour and take-off: the same "thing in front" mask is left untouched by the put. Until that is measured, try the existing
  through-lines rule switched on by default, on the exam's basketball-in-the-net key (86f34089 k1) and keep it only if the net's
  pixels change on 0 pictures and nothing else gets worse.

### How to prove it
- His case again in the app copy: glow on the knee, ball passes in front. Count, per picture, the drawing's pixels that lie on the
  ball: must be 0 on every picture. Knee fully hidden: no drawing; back: on the same knee.
- Exam 86f34089 k1 (ball in the net): pixels of the net changed = 0 on every picture.

### The guard
The step only runs on pictures where the anchor lost a piece. Pictures with nothing in front must come out byte for byte as today.

### The risk
A thing that only turned (3D) looks smaller too. The drawing is only hidden when Meta names a separate thing there with a sure
score (0.8 or more); otherwise it is drawn as today.

---

## 4. EDIT NOT FULL, AND FLASHING

### What I measured on his own clip (basketball recolour, v2 -> v3, all 171 pictures)
Scripts: scratchpad `audit/rim.py`, `audit/strip.py`.
- Old-colour pixels left just outside the change (within 4 px): middle value 46 per picture, most 262, 20 or more on 138 of 171.
- From one picture to the next it swings between 2 and 262. A rim that changes every picture is seen as a flash.
- Pictures 126-130 (ball at the hoop): ragged red specks at the edge, and the net in front painted over (item 3).
- No picture was left unchanged on this clip.

### Root causes
1. **The rim.** Meta's edge lands inside the thing's own darker outline. The put finishes outward by 1 pixel of alike ink only
   (`putThing.ts:31 REACH = 1`, the growth at `:96`), and the outline is too different from the fill to count as "alike". So the
   outer half of the outline stays, in arcs, and which arcs depends on where Meta's edge fell on that picture. The exam says the
   same: basketball take-off, "only 96.0% of the thing got the edit; a ring of the old colour" on 156 of 190 pictures
   (`tools/mf-exam/data/exam/one-c/86f34089-...rub-out_take-off`), and on perfect masks the put still leaves a ring on 178 pictures
   (scratchpad `put/tune3.log`).
2. **A picture without the edit between two with it** has three sources: (a) the part step drops pictures Meta found (item 2 C);
   (b) the put gives up and changes nothing (`putThing.ts:67` under 4 pixels, `:118` `if (!light) return 0`; 12 such pictures in
   tune3 on the 34f6475b black part case); (c) the card swaps in a single-picture answer on lone pictures
   (`serve2.py:340-368 same_level`; card log: "kept on its level ... on 7 pictures [4, 116-121]"), which changes the size on just
   those pictures.

### The fix
- **The outline belongs to the thing, taught to Meta on his picture.** Give Meta the thing WITH its own outline as the first mask
  (the code is there: `serve2.py:172-205 thing_of`, used as the seed at `:448`), on his picture only. Meta's memory then holds the
  outline, and every picture's mask includes it. No colour rule on the other pictures (that was measured today and lost).
  Test it against the other candidate (let the put finish through the outline's own colour up to the outline's thickness as
  measured on his picture) on the 190-picture basketball case; keep the one that brings ring pictures to 0 with 0 new pixels outside.
- **Never a silent miss**: where Meta says "there" and the put would change 0 pixels, the plain mask is changed and it is logged.
- 2 (a) is fixed by item 2; 2 (c): the single-picture swap must hold for a run of pictures or not at all (measure on hammer 60,
  118, 122, 131, the clips it was made for).

### How to prove it
- His clip: old-colour pixels left 5 or fewer on every picture, and the swing between neighbours 5 or fewer.
- Exam: point 1 at 97% and no ring on every picture of 86f34089 k1 and b8789f2c k1; point 2 (outside pixels) not higher than
  today's number on any case; put on perfect masks from 82% up to 95% or more.

### The guard
"Pixels changed outside the thing", per picture, on every frozen clip, may not rise by one. The put change does not touch the
masks; the seed change does, so it goes through the frozen mask set and the picture-by-picture key compare.

### The risk
An outline that touches other ink of the same colour (a hand on the ball) could pull a little of it in. The "touching other ink"
exam class is the test; today it stands at 88-100% and may not drop.

---

## 5. WRONG THING PICKED

### Root causes
- The default is Meta's surest answer (`serve2.py:108`). Then `whole_of` (`serve2.py:255-267`) may climb to the next bigger answer.
  On the build card the "sure" bar is off (`SURE = 0`, `serve2.py:26`), so it climbs to lumps Meta itself doubts. In his session:
  picture 37, pick 718 px (0.92) -> 4146 px (0.39); picture 74, 2761 px (0.80) -> 4221 px (0.75). Two of his seven strokes.
- Exam, fair set (`tools/mf-exam/data/picker-tuning-score-fair.txt`): right at once 67-72%, within one tap 74-79%, and
  "some level right" only 78.9%. For 1 stroke in 5 NONE of Meta's levels is the thing (27 of the 53 failures: "all bigger").
  Smaller / Bigger cannot fix those. Only a loop can.

### The fix
1. `SAM_SURE = 0.8` together with the twin fix now being built (not repeated here).
2. **The loop is the correction, offered right at the pick**: "Not this? Draw around it", on his own frame. The card answers the
   pick alone first (one picture, about a second), the new outline shows, then the clip is followed. This is item 1.
3. **Learned picks** (item 1, part 4): the same correction is never needed twice on an animation.
4. When Meta is unsure (surest under 0.8, or two levels within 0.05), show the outline and wait for his OK before following the
   whole clip. A second of his time instead of a wrong thing followed perfectly and paid for.

### How to prove it
- Exam fair set: right at once not under 72%. New column "right within one correction (tap or loop)": the loop is simulated with
  the key's own box. Target 100% wherever the thing is clearly visible on the start picture.
- His session's strokes (37 and 74) picked again: no climb.

### The guard
The default pick on the frozen strokes (spin head 118 of 118, boxing glove, hammer) keeps the same level and the same mask.

### The risk
SURE 0.8 alone made a twin choice go wrong at a blur (known). It only goes on together with the twin fix and after the frozen set.

---

## 6. FPS BUG

### Root cause
It is not Multi-Frame's edit and not the FPS box. It is the canvas placer, and it bites at the NEXT time the version is put on the canvas.

- The FPS box only sets a number: `src/components/workspace/DrawingWorkspace.tsx:7987-7990` (`setTimelineFps`). Playback speed
  reads it (`:9122`). No frame is touched there.
- Every placement of an AI version re-samples its pictures to the project's FPS:
  `src/components/workspace/ai/v1/v1CanvasPlacer.ts:42-45` (`v1PlacementFps`: the project's FPS wins),
  `:169-171` (`placeNow`), then `src/lib/ai/engineBlocks/engineBlockScene.ts:64` -> `:32-36`
  `resampleIndex`: `count = round(sourceCount * fps / sourceFps)`. 145 x 10 / 24 = **60**. (His 145-picture boxing clip, edited by
  Multi-Frame at 12:18. The 171 clip would give 71.) The layer is replaced with those 60 (`v1CanvasPlacer.ts:177`).
  This was built on Nov 11 for a NEW animation in a 12 FPS project. It was never meant to run again on an animation already there.
- What puts the version on the canvas again after he changed the FPS:
  every Multi-Frame put (`v1AnimatorController.ts:1002`), Undo / Redo, the "timing" button (`V1FixBar.tsx:1782` ->
  `v1AnimatorController.ts:934-937`), and the open-project check (`:946`).
- Multi-Frame's own frame counting has the same mistake: `V1FixBar.tsx:631` and `:710` take `shownFps` from the live FPS box, so
  after the change it believes the animation has 60 frames and can show its "timing changed" button (`:712-731`), which then
  rewrites the timeline.

### The right behaviour
FPS = playback speed only. The number of frames never changes because of it. Pictures are only re-timed (a) once, when a NEW
animation is first laid, and (b) when he asks for it with the AI's own speed / FPS request.

### The fix
- The placer remembers how each animation was laid (its "laid FPS"; saved with the layer id and count the server already keeps in
  animation.json) and uses that, not the live FPS box, for every later placement of the same animation. It does not set the
  project's FPS on a re-placement (`v1CanvasPlacer.ts:171`).
- `V1FixBar.tsx:631, 710` use the same laid FPS. An FPS-only change is never "timing changed".

### How to prove it
- Unit test on the placer: lay 145 pictures at 24 -> 145 frames; set the project to 10; place again as fix, undo, redo, timing ->
  145 every time, project FPS still 10. A new animation in a 12 FPS project still gets 73 (his Nov 11 wish stays).
- In the app copy, his own steps on the boxing clip: Multi-Frame edit, FPS 24 -> 10, another Multi-Frame edit, Undo, Redo, reload.
  145 frames each time; playing takes 14.5 s.

### The guard
The placer's existing tests, plus the new one. No Multi-Frame tracking code is touched.

### The risk
It changes how the AI's pictures are put on the canvas, which is on the safety list ("drawing ... outside the approved plan").
It needs Arthur's OK as its own small step. Projects saved while they were at 60 frames stay at 60 until the version is placed
again; the "timing" button brings the 145 back.

---

## 7. MULTIPLE EDITS

### What happens today
- Two things painted in one go are one stroke for the card. `serve2.py:93-99`: an answer only counts if it holds 90% of all his
  paint. So Meta's answer is a lump that holds both things, or, when there is none, "his own stroke is the thing"
  (`serve2.py:105`), and his raw paint is followed. That is failure 3 of the never-repeat list. The one path does not split a
  stroke into things (the old `serve.py` did).
- A second stroke on another frame, while the first edit waits: near the thing and in his colour it is taken as "this too" /
  "not this" for the SAME thing (`V1FixBar.tsx:899-906`); anywhere else it replaces the waiting edit without a word.
- One edit after the other (put, then the next) works: each is its own version.

### Recommendation: one edit at a time, said plainly
Two trackers at once double the card time and bring back "which box is which", the very place where learning gets hard (his words).
So:
- The card notices two separate pieces of paint whose surest answers are different things and says so; the page prints
  "One edit at a time: I took the thing I outlined. Put it, then do the next one."
- A new stroke far from the thing while an edit waits: the same sentence, with "Put this one first" and "Start over with the new one".
Two things in one go can come later as two runs one after the other, once items 1-5 hold. It is not needed for the goal's proof.

### Proof, guard, risk
Proof: 6 two-stroke drills in the app copy (two things far apart, two twins, a thing and its part): the message shows, exactly
one thing is outlined, the put changes only it. Guard: a single stroke with gaps on ONE thing (a scribble that lifts) must not
trigger it: the exam's scribble strokes, 0 false messages. Risk: low; it only adds a message.

---

## The guard for what is already perfect (used by every step)

Arthur: tracking one thing with the blue pixel outline, pixel by pixel, 3D turns included, with no leak, must never get worse.

1. **Frozen mask set, made before step 1 and never tuned on**: his clips (boxing 145, spin + hat 118, hammer 208, basketball 171
   and 191, dig 360, scooter 466, apple 266, the 6-motor robot) with his real strokes from the flight logs. For each: Meta's mask
   on every picture, saved as it comes from today's card.
2. **After every step, the same strokes are run again and every mask must be identical** (same bits). A step that is meant to
   change masks (the outline seed in item 4, the return check in item 2) must instead be equal or better on every single picture
   against the exam key, with a list of the pictures that changed, looked at by the PM.
3. Leak number: "pixels changed outside the thing" per picture may not rise on any clip.
4. The long clips are always in the run (never-repeat rule 7), and every step is clicked through in the app copy (rule 11).
Card cost of one full guard run: about 3 minutes of card time, a few cents; inside the $5 Arthur allowed for tests.

---

## Build plan, one fix at a time

Each step: build, frozen set identical, its own proof numbers, click-through in the app copy, then the next. No step starts
while the one before is not proven.

0. **Freeze the guard set** (no code in the app): save today's masks and leak numbers for his clips. 20 minutes.
1. **Learning A: the loop always reaches Meta.** No silent fallback, the run kept safe from reloads, own-picture loops sent, honest
   words on the page. (`trackServer.ts:570-582`, `thingTrack.ts:100, 146-166`, `v1FixVersion.ts:879`, `V1FixBar.tsx:1256-1280`.)
   Proof: replay of his three loops shows three FIX lines on the card.
2. **FPS bug** (separate, small, needs Arthur's OK because it is the canvas placer). `v1CanvasPlacer.ts`, `V1FixBar.tsx:631, 710`.
   Can be built by a second builder at the same time as step 1: no shared file except two lines of V1FixBar.
3. **Learning B: a loop is a new pick for the whole clip** (card: `serve2.py` FIX; app: the thing on his picture from the card).
   Proof: wrong-thing drill 20 of 20.
4. **Learning C: remembered for the animation** (lesson file + the pick asks Meta with `lands_on`). Proof: never-again 10 of 10.
5. **Pick**: SURE 0.8 with the twin fix (already in work), loop offered at the pick, OK asked when Meta is unsure, and
   "one edit at a time" said (item 7). Proof: exam fair set, new "within one correction" column.
6. **Only Meta says gone** (part step never drops a picture Meta found) and **the check when a thing comes back**.
   Proof: app found = card found; hiding drill; exam gone / there numbers.
7. **Rim and flash**: outline in Meta's first mask (or the measured second choice), never a silent miss. Proof: his clip 5 pixels
   or fewer, exam ring = 0.
8. **Depth**: the thing in front, asked from Meta, hides added drawings and is left alone by recolour and take-off; added
   drawings ride on a thing Meta follows (measured first on 3 figure clips). Proof: glowing knee and ball-in-net counts = 0.
9. **The locked exam on clips nobody tuned on, then Arthur's final test** (3D, spinning, busy background), as the goal file says.

Steps 1-4 are the learning he called the worst. Step 2 is the FPS bug. Nothing in 1, 2, 4, 5 (message part) changes a mask;
steps 3, 6, 7, 8 only run their new code on loops, gaps, outlines and pictures with something in front, and each is held by the
frozen set.

## Not proven, said plainly
- Why exactly the app forgot its Meta run in his session (reload of the code, or the card not answering) could not be read back:
  the dev server's output was not kept. What IS proven: the loops never reached the card, and the old one-picture branch answered.
  Step 1 closes both ways and adds the log line that will tell them apart next time.
- The knee-on-a-leg design (item 2, fix 1) is a design until the 3-clip measurement is done.
- I ran no card job and no Meta on the Mac. All numbers above are from saved data, the card's log and his own clip's pictures.
