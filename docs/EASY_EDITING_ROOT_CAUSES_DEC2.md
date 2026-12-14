# Easy editing: what fails, why, and the one-week path (Dec 2, 2026, 16:25)

Goal: `GOAL_V1_EASY_EDITING.md`. Method: the PM used the tool in Oliver's Chrome, in a copy of the trampoline animation (195 frames), no program changes. Fable did a separate read-only audit; its claims marked (F) were not all re-checked.

## What I did in Chrome and what happened
| # | What I did | What the tool did | Root cause | Fix idea |
|---|---|---|---|---|
| 1 | Drew a hat above the head | "Understood: a new colour for this thing", on 1 of 195 frames | It guesses the meaning of a stroke; paint on empty paper belongs to nothing | Ask with big buttons: Add, Recolour, Remove |
| 2 | Dragged the hat box on frame 62 | 1 -> 17 of 195; frame 31, between the two set frames, still "Not here" | A drag is a hint to the tracker, not a fixed place | Fill in between the frames the user set |
| 3 | Rubbed out an arm | Found on 11 of 195 | A bending black line has no look of its own to follow | Set it on a few frames, filled in between |
| 4 | Rubbed two eyes into the head | Frames 1-98 of 195, sampled frames look right, stopped at the flip | Follows frame to frame, does not find it again | Head finder (simulated 740 of 800), then drags |
| 5 | Read the words on screen | "This part goes. Take it off 98 frames" for adding eyes; box label covers the turn handle | Wording written for one case | Plain words, the action first |
| 6 | Waited | About 10 s to find, and the button was still "Working" after 10 s | Old trackers and full-size files for every frame | One light path |
| 7 | Looked at the disk | 74 to 150 MB for each version of this 8-second clip; 2.1 GB free | Full pictures saved again per version | Save only the changed frames |

Also in the app's own log, from the family's test at 16:01-16:04: a mark on the trampoline pole was found on 193 of 194 other frames, a mark on the head on 0 of 194. The white gap on frame 1 is in the copy of that project as well.

## What the code says
- A change of moves on an animation of 15 s or less with 10 steps or fewer makes the WHOLE animation again (checked: v1AnimatorCore.ts 754, 1794-1803). Fable's price for a 15 s clip: 94 credits (F).
- A hand fix is written into the picture files the video AI is shown (checked: v1FixVersion.ts 859-868). The next clip starts from the last picture of the current version (F: wan.py 637, 659-689). So a hand edit CAN carry over if it is on the AI layer and visible in that last picture. Not tested with a real clip.
- Lost: anything on the user's own drawing layers (F), edits not in the last picture, and the words to Sonnet (checked: the fix version copies the old plan with no edits).
- The first picture on the plan card cannot be changed by hand today (F).

## The one-week path (recommendation)
1. **Set it on a few frames, the app fills in between** (2-3 days). No guessing, so it works for any object, more drags for bending limbs.
2. **Head helper** (1 day): eyes, face, hat, hair ride on the head by themselves. Simulated, not in the app.
3. **Three clear buttons, Add / Recolour / Remove, instead of guessing** (about 1 day).
4. **Tell Sonnet about the hand edits** (1-2 days), and ONE paid test that the next clip keeps them. Touches the AI system: needs Arthur's OK. The paid clip needs an OK too (Fable: about 94 credits).
5. Plain words, speed, disk (about 1 day).
Estimates, not promises. NOT in the week: track anything automatically.

## Decide together, Oliver and Arthur
AI that follows a marked object (video segmentation) is what AI is good at, and it conflicts with Arthur's "no AI in Multi-Frame" rule. Cost per edit not verified (F guessed a few cents). It was not tested.

## Step 1, built in the TEST COPY (Dec 2, 17:00): "Set it myself on a few frames"
One file: `hand-editor-mf/src/components/workspace/ai/v1/V1FixBar.tsx` (backup + undo: `diamond-review/backups/HAND-EDITOR-DEC2-BEFORE-STEP1`).
- A button in the Multi-Frame panel. The user's own change goes where they put the box on a few frames, in a straight line between two of them. Frames before the first and after the last are left alone. Nothing is guessed or followed. The server already worked this way.
- Root cause it answers: the fill-in only worked when nothing else had a place, and drags only steered the tracker.
- Checked: syntax only. NOT tried in the browser: the test copy is source code only and cannot run; a second app server would not fit in the Mac's memory. It has to go into the app copy to be tested.
- Limits: straight lines, so bouncing or bending needs more set frames; a rubbed-out arm leaves bits where its shape is different.
- It copies the user's own drawing to other frames. Arthur ruled against that on Nov 29 ("never use my drawing"); for an ADDED thing like a hat there is no other way. Arthur should hear this before it goes in.

## Disk (read-only audit, nothing deleted): 195 of 228 GB used, about 2 GB free
Old Adobe versions 19.5 GB (Photoshop 2026, Animate 2024, Media Encoder 2025 and 2026); viewer-magnet 6.5 GB; Claude's own sandbox image 14 GB and chat history 5.6 GB; app-v1 clip versions 8.5 GB; caches 2.6 GB; stick-animation-app_before_restore 0.6 GB. Roughly 60 GB could not be accounted for: Desktop and Downloads could not be read.

## RESULT in Chrome (Dec 2, 17:45): "Set it myself" + the head helper work on the trampoline clip
Installed in the app copy AND the test copy (same code). Undo: `diamond-review/backups/HAND-EDITOR-DEC2-BEFORE-STEP1/UNDO.sh`. Not committed. Only syntax checked, no type check. Tested by the PM in Chrome on duplicates "CLAUDE TEST ..."; Arthur's own project not touched.
| Edit, 195 frames | Old way | New way |
|---|---|---|
| Hat above the head | 1 | 163 with no drag; sampled frames right except the slant when he lies and frames 99-108 and 125-146 empty (head was looked for on pictures that had Arthur's eyes) |
| Small line on the head ("feather") | 1 | 187 with no drag, 195 after ONE drag; frame 104 not callable |
Pictures: `set-it-myself-hat-no-drag-dec2.jpg`, `set-it-myself-feather-one-drag-dec2.jpg`.

How it works: `src/lib/multiFrame/headGuide.ts` (round spot of the head's colour on every picture, one smooth path, neck for the turn; on the pictures BEFORE any hand edit), called by `headAt` in `v1AnimatorCore.ts` / `headPlaces` in `v1FixVersion.ts`; `V1FixBar.tsx`: `show`, `setMyself`, `ride`, `rideMoves`.
Root causes fixed: (1) the page froze for good when a frame was looked at again while it was being saved (old bug, `look` / `flying`); (2) the change jumped to the frame he slid to; (3) a straight line needed 18 to 22 drags on a bouncing figure; (4) hats and eyes on a head hid the head from the helper.

Not done / not tested: an arm or leg (still straight lines between set frames, more drags); two people in one clip; other animations in the app; a thing far from a head; the paid "next clip keeps the edit" test; a full type check; the button moves down when the old finding ends; read-ahead takes 15 to 19 s and runs twice; the old wording ("Take it off 195 frames") is still there for the old way.
How a user does it: Multi-Frame on -> draw or rub one thing on one frame -> "Set it myself on a few frames" -> "Show me where I lost it" -> drag the box -> the blue button. Undo takes it back.

Disk: Toon Boom Harmony removed (Oliver's OK), my cup test pictures removed. Old Adobe versions still there: they need Arthur's/Oliver's Mac password (Creative Cloud > uninstall). Desktop and Downloads: the folder switches are on, the Claude app must restart before they can be read.

## NEWEST STATE (Dec 2, 18:45). Replaces the 17:45 "How a user does it" and "Not done" lists above
Same code in the app copy (`hand-editor`) and the test copy (`hand-editor-mf`). Not committed, not live. Syntax checked only, no full type check (dev server + type check together is too heavy for the Mac).

**How a user does it now (no extra button any more)**
1. Open an AI animation, go to a clear frame, press Multi-Frame.
2. Draw something new ON or NEXT TO a thing (hat, flag), or rub eyes / a mouth into a solid head.
3. About 10 seconds later the panel says how many frames it is on. "Show me where I lost it" -> drag the blue box.
4. The blue button "Put it on N frames". Press play. Undo (button or arrow) goes back one step at a time.
The two buttons under "Frame 1 changed" switch it when the app understood it wrong: Add my drawing / Recolour the thing, or Add this hole / Take the thing off.

**Real-app results in Chrome, trampoline clip, 195 frames (copies only)**
| Edit | Old way | Now, no drags | Drags |
|---|---|---|---|
| Hat, four lines | 1 | 187, applied, 30 sampled frames looked at: on his head on all but the 8 lost ones; when he lies down it is tilted about 40 degrees | - |
| Two rubbed eyes | 98 | 187 | 195 after 4 drags, applied, clean; frames 103 and 107 have an eye touching the head's edge |
| Flag beside the head | not tried | 185, applied | - |
| Mouth, small line at the head's edge | not tried | 185 and 186, applied, NOT looked at frame by frame | - |
| Arthur's own drawn foot (backpack, 186 frames) | failed all day | 186 after 3 drags, only about 18 of 24 sampled right | - |
Pictures: `easy-edit-hat-real-app-no-corrections-dec2.jpg`, `easy-edit-eyes-real-app-dec2.jpg`, `easy-edit-eyes-flip-real-app-dec2.jpg` (from frame 99 Arthur's own older eyes are also in the clip).
From frame 117 the eyes are double for that reason.

**Objects (offline, same code, 15 sampled pictures each, NOT tried in the app):** basketballs, dragon head, punching bag, crystal, dolphin head 15 of 15; tank gun tip 12 right 2 missed; chainsaw 12 right 2 wrong 1 missed; frisbee and shovel mostly right; banana right until it is thrown; identical boxes mixed up.

**Arms and legs: the app does NOT find them** (marks on hand, elbow and knee: 0 places). The user sets frames by hand, straight lines in between. Counted on 4 clips for a joint within 16 px: about 8 to 27 set frames for most joints on a walk or bounce (48 for one hand), 38 to 59 of 72 frames on a fast run. Letting them ride with the head or hip saves only a few. Not worth it: an arm change belongs to the AI (costs like remaking the clip, 94 credits on Fable) or to a later step.

**Found and fixed 18:00 to 18:45 (root causes)**
1. Undo went in circles for ever. Two histories (canvas and saved version) fought: each canvas Undo made Multi-Frame put the pictures on the canvas again, which added a new undo step. Now the version only follows the canvas (`v1AnimatorController.step(action, onCanvas)`).
2. Undo left the user's drawing behind on his frame: it was saved into the version BEFORE. Now it goes in the same version as the other frames (`ownClean`).
3. A second Undo was taken for a Redo: only the last change was remembered and the direction was guessed. Now every change since the page opened is remembered and the real direction is used (`appliedAll`, `checkPlaced`).
Tested in Chrome: one change Undo / Redo; two changes, three Undo one by one and three quick Redo: versions 9-8-8-7-9 and the canvas agreed. Old way "Take the thing off" after fix 3: Undo, Undo, Redo, Redo = versions 10-9-9-10, right on the canvas (Redo jumps to frame 1).
4. "It isn't on the other 100 frames" was false (it was there, not found). Now: "I didn't find it".
5. A black scratch in a rubbed eye: gone, checked in the app. 6. Head helper reach widened (1.3 to 1.6 head radius).

**Open**
- "Take the thing off" found the flag on 95 of 195 frames. For a thing you added yourself use Undo.
- Something drawn beside an ADDED thing (a feather on the hat) is not followed: the helper looks at the pictures without hand edits.
- Two people in one clip, other animations in the app, identical objects, Arthur's own drawing layers with the new Undo: not tested.
- The app copy's dev server restarts itself at its memory limit (2 GB setting), seen 2 times in 20 minutes of heavy testing: the page jumps to Home. Press Continue; the drawing was still there and Multi-Frame offered it again. The live app was not looked at for this.
- Each applied change saves a new version, 70 to 155 MB on the Mac.
- Paid test "the next clip keeps the edit" (needs an OK), and telling Sonnet about hand edits (touches the AI: needs Arthur's OK).

**This working state is kept in** `diamond-review/backups/HAND-EDITOR-DEC2-1845-WORKING/src`.

**Undo of the code:** `diamond-review/backups/HAND-EDITOR-DEC2-1830-BEFORE-UNDO-FIX/UNDO.sh` = 18:30 state (both copies). `HAND-EDITOR-DEC2-BEFORE-STEP1/UNDO.sh` = before all easy editing (app copy).

**Disk (18:42): 5.0 GB free.** Done with Oliver's OK: Toon Boom, 3 CLAUDE TEST copies, 6 installers (2.2 GB) moved to the Trash (not emptied). Waiting: old Adobe versions (about 19.5 GB, Mac password), emptying the Trash. My copies CLAUDE TEST 4, 5 and 6 still exist (ask before deleting).

---
# NEWEST STATE (Dec 2, 20:25) — after Arthur's "Yes. One test."
**The next clip keeps the edits (one paid test, 69 credits).** CLAUDE TEST 7 (copy of the trampoline clip): hat added by hand, then "what happens next: he wakes up, stands up, walks, turns, waves". The hat and eyes were never mentioned. 216 new frames: hat and eyes right on every sampled picture (36 looked at); from the side one eye, from the front two. Why it works: the fix is written into the picture files themselves and H3 starts from the last one; Sonnet is also given that picture. Sonnet's steps did not mention them. Pictures: `easy-edit-next-clip-keeps-hat-and-eyes-dec2.jpg`, `easy-edit-hat-through-flip-dec2.jpg`.

## Found by using it, and fixed (both copies; not committed, not live)
| Error | Root cause | Fix |
|---|---|---|
| Box was empty on the other frames: you guess where the hat goes | nothing drew it | `ghostOf` in V1FixBar: his own drawing (or rubbed hole) inside the box, turned with it |
| Moving the box threw away the turn; a small correction threw away the whole stretch | "moved over 40 picture pixels = wrong thing" (14 pixels on the screen) | `farOf`: further than 1.2 times the thing's own size; a turn he made stays |
| A quick drag didn't move the box | on letting go, the place was read before the page had drawn it | place kept at once in `dragMove` |
| Tag covered the turn handle | both above the box | tag always level, under the box |
| No head at all on the beach, the skateboard loop and the saw run | picked the BIGGEST roundish patch (sky), not the roundest | roundness + closeness; never the paper's colour. 0 → 241/242, 360/361, 274/293 |
| Hat and eyes leaned; lying hat 57° instead of 90° | neck angle used raw; on an outlined head the neck wasn't seen | outline colour, one smooth neck turn for the whole clip, people rest at upright / lying / upside down |
| Black eyes drawn ON a head were read as "recolour" | only the empty background counted as "add" | `meansAdd`: the same colour all round and less than a fifth covered = added |
| Hat floated beside the X-ray picture | short gaps are filled in by a straight line | `otherScene`: another scene is left alone (checked offline only: frame 145) |
| "Show me where I lost it" missing for long lost stretches | only gaps of a few frames counted | `lostRuns`: the middle of every lost stretch |

## Numbers
- Real app: trampoline hat 186/195 by itself, 195 after one lost frame was set (turn + move). 36 sampled frames in the hardest part: 32 right; 101, 104, 107 (head half off the page in the flip) and 145 (X-ray, fixed after) wrong.
- Real app: backpack hat and eyes 186/186 with no drag (old lean; the lean was fixed after and checked offline).
- Real app: two clips in a row with hat and eyes on him: 364/411.
- Offline: 13 clips, head found on nearly every picture; on a sampled sheet the place is right, the turn wrong on some (bike crash lying on the ground line, two moments in the skateboard loop).

## Still open
- Arms and legs. A thing on an added thing. Two people. Identical things. No full type check was run (memory).
- A robot-fast second pencil stroke got lost once (no gap between strokes); with half a second it never did.
- An old scrap beside a new drawing was copied along (backpack hat).
- The test server restarts itself at its 2 GB limit, on long clips this throws the page to Home or reloads it (three times tonight; the drawing and clip survived). The live app is not that kind of server; not checked there.
- Undo: `backups/HAND-EDITOR-DEC2-2005-BEFORE-TURN-AND-BOX/UNDO.sh` (both copies, back to 20:05). Working state: `backups/HAND-EDITOR-DEC2-2020-WORKING/src`.
- **Dec 2, 21:59: CLAUDE TEST 4, 5 and 6 deleted** (yes in the chat, through the app's own menu). TEST 7 kept as the proof, its files unchanged; 8.6 GB free.
- **Correction (21:59):** the paid clip's eyes are NOT normal on every picture: they are thin lines on 197, 204, 235, 241, 285 and 348 of the pictures looked at (blinking is a guess; 235, 241 and 348 looked at again, 285 is half closed). The hat is right on them.
- 20:22, real app: a black mouth drawn on the grey backpack head: read as "Add my drawing" by itself, 186/186, level on frame 167 (the older eyes there were put on before the lean fix). Undone again.

---
# NEWEST STATE (Dec 3, 00:05) — ARMS AND LEGS, after Arthur's "Yes, program it" (Dec 2, 22:10)
Same code in the app copy (`hand-editor`) and the test copy (`hand-editor-mf`). Not committed, not live, no paid clip, no AI in the edit. **This replaces "Arms and legs: the app does NOT find them" above.**

**How a user does it (Multi-Frame on, one clear frame)**
- Draw something on or beside a hand, foot, knee, belt: it rides along.
- Paint along an arm, a leg or the body line: that line gets the colour.
- Rub along an arm or leg: it goes away.
- The answer is there in about 5 to 9 s. Look through the frames, drag the box where it is wrong, then the blue button (about 9 s to put on).

**How it works (root cause fixed: a thin bending line has no look of its own, so following it can never work)**
1. `headGuide.ts` (`headStory`): the head through the whole clip.
2. `bodyRead.ts`: every picture becomes his lines (outlines of things, tints, the ground, thin lines and solid things are left out). Every possible stick body is tried on each picture BY ITSELF: body line + 4 two-part limbs, with the lengths learnt from this clip.
3. `bodyStory`: one story through the clip, arms and legs kept apart. A picture that can't be read has no say in who is who. What the user sets is a fact.
4. `bodyPool.ts`: up to 4 helper threads. `bodyGuide.ts`: places for an added thing, read on the clip as the AI made it (before hand edits). `bodyPart.ts`: paints or rubs out one limb on every picture; an earlier coloured limb proves which is which.
5. `meansAdd.ts` `alongLine`: paint or a rub along a line for its whole length means that line.

**Real app (Chrome, trampoline clip, 195 frames, copies TEST 8 and TEST 9)**
| Edit | Frames by itself | Looked at by eye |
|---|---|---|
| Glove on a hand, no drags | 184 | 40 pictures: 34 right, 3 wrong (130, 135, 140), 2 missing (100, 105), X-ray correctly left alone |
| Red arm | 183 to 185 | right on the sampled pictures, a few coloured rim crumbs at landings |
| Blue leg | 184 to 186 | same |
| Green sword in the hand | 184 | 48 pictures: rides in the hand through bounce, flip and lying; 100, 104, 108 bare; 133 unclear |
Pictures: `arms-glove-real-app-no-drags-dec2.jpg`, `arms-glove-and-red-arm-real-app-dec2.jpg`, `arms-legs-glove-real-app-dec2.jpg`, `arms-legs-sword-real-app-dec3.jpg`. Offline: `arms-nunchucks-red-arm-offline-dec2.jpg`.

**Offline, 37 clips, 12 pictures each, by eye, no exact count:** most whole bodies right (fights, flips, basketball, nunchucks, archer, chainsaw, beach). Weak: box carriers, skateboard, horse, spider backpack arms, parts of the bike and dragon clips. Two people: works for the figure he marks. A badge on the chest took the arm lying over it.

**Checks:** the editing part passes the type check (0 errors, 11 old ones before), the 51 hand-fix tests pass, Add-or-recolour cases 27 of 29 and 14 of 14. Not done: full type check of the whole app, a unit test for the body reader.

**Open**
- Deep in the flip (about 99 to 108) the head is lost, so the body is too. Squashed arms at the crash (130 to 140).
- The trampoline rim gets coloured on a few landings.
- "A couple of frames couldn't be made out" on each put-on.
- Dragging one frame right does not repair its wrong neighbours when they read as sure.
- The badge / thing on the chest. A glove's corner goes when the arm under it is rubbed out.
- Other clips, backgrounds and two people were NOT tried in the app. Next clip with a red arm: not tested (needs a paid clip).

**Undo:** `diamond-review/backups/HAND-EDITOR-DEC2-2303-BEFORE-ARMS-AND-LEGS/UNDO.sh` (both copies back to 23:03). Working state: `HAND-EDITOR-DEC2-2330-ARMS-WORKING/src`. Test tools: `backups/mf-tools/limb/`.
**Mac:** Adobe Photoshop 2026, Animate 2024, Media Encoder 2025 and 2026 uninstalled, Trash emptied by Oliver: 62 GB free. `CLAUDE TEST 8` is my messy copy and may go.

## Night of Dec 3 (00:05 to 01:27): one error at a time, found by using the app, each with its root cause
Both copies, not committed, not live, no paid clip, no AI. Undo to 00:12: `backups/HAND-EDITOR-DEC3-0012-BEFORE-NIGHT-FIXES/UNDO.sh` (arms and legs stay, the night's fixes go). The newest saved state is named in the next section.
| Found by | Root cause | Fix | Result |
|---|---|---|---|
| A shoe drawn on a foot standing on the ground was "Recolour" | the ground line counted as a thing he paints along | `meansAdd`: thin lines that run far left and right are the ground; the paper is never a line | real strokes: shoes and sword = add, legs and arm = recolour; 27+14+11 old cases unchanged |
| A red leg turned purple while drawing in blue | the old colour preview was shown in the new colour | `V1FixBar` clears it | gone in Chrome |
| The shoe stayed stuck to the ground (backpack man) | the body reader took blue-grey metal and the soft edge of black outlines for his grey lines; crumbs, hollow head's outline, hip jitter | `bodyRead` rules for a man who is NOT black; "who is who" also seen from the head | shoe right on 32 of 32 looked at, no drag (before 5) |
| The red leg was ragged | found by the old way | now the body reader paints it, one thickness (`ribbon`) | clean on 32 of 32 looked at |
| A piece of the ground travelled along with the shoe ("old scrap") | "ink under his stroke is his" forgot to check the colour and measured the brush too wide | `exampleDiff` in `v1FixFrames.ts` + a test that fails with the old code | gone |
| Shins lay along the trampoline's rim on landings | lying on the ground line cost nothing | `offFloor` in `bodyRead` (only well below his head) | 13 of 14 landings right (before about 5) |
| One drag fixed one frame, its neighbours stayed wrong | nothing carried the correction on | `bodyGuide`: neighbours with the very same mistake are corrected too | 1 drag on 139 = 136 to 143 (offline) |
| Hat + eyes clip with a next clip (411 pictures): no head on 111 | an eye at the head's rim = no whole circle | `headGuide`: second look for a mostly filled disc of his head's size | 398 of 411 bodies (before 300) |
| Same clip: one scenery for several camera places | median over the whole clip | `bodyGuide`: one scenery for every camera place (`plates`, `stills`, `of`) | the landings there are right; the box carrier 1d42 12 of 12 looked at (before 0) |
Exam: 37 clips against yesterday's final code, looked at by eye where they differ: better on 1d42, b728, f456, 4f20, 9a51, 4762, f29b, names on 07c1, 4105, 3cf2, a6cb, 1a2e; a little worse on 2 to 3 pictures of a6cb, 3 of 8ad3, 1 of a3d3.
Tried and taken back: leaving the ground out in the look helper (`lookGuide`, objects got much worse).
Checks: 131 files type-checked, 0 errors; 53 tests pass (new: `bodyRead.test.ts`, the shoe test in `v1FixFrames.test.ts`).

## Night of Dec 3, part 2 (01:27 to 05:10): READ THIS FOR THE NEWEST STATE
Both copies (`hand-editor` = the app copy, `hand-editor-mf` = the test copy) are the same. Not committed, not live, no paid clip, no AI.
Newest saved state: `backups/HAND-EDITOR-DEC3-0518-NIGHT/src`. Undo to 02:31: `backups/HAND-EDITOR-DEC3-0231-NIGHT/UNDO.sh`. Undo to 00:12: `backups/HAND-EDITOR-DEC3-0012-BEFORE-NIGHT-FIXES/UNDO.sh`. They delete nothing.

| Found by | Root cause | Fix | Result |
|---|---|---|---|
| 17 s clip: the second question took 41 s, putting on 60 s | the test server compiles another page and forgets what it read, and leaves helper threads behind | `keep.ts` (new): readings and helpers live in one shared place; reading ahead steps aside when somebody waits | second question 63 ms, putting on 22.5 s (TEST 12) |
| Red arm swapped to the other arm at a landing | jumping across the body cost too little | `bodyStory`: a jumping limb is dear | same arm through the jumps |
| Deep in the flip no head, no hat | neck had no speed limit; a head half off the page was no circle | `headGuide`: turning speed, second look; neck taken from the body (`necksOf`) | heads on 194 of 195, the hat makes the somersault |
| TEST 13: scraps of paint on the trampoline's rim, red on the body line on frames 31 and 32 | what never moves was only known while the camera stood still | `bodyGuide`: the camera's slide is measured per picture (`slide`, `slid`; checked against scenery away from him) | landings right |
| same | his own standing legs counted as "never moving" | the never-moving map has 2 grades: 1 = most of the time, 2 = also wherever he is. The floor penalty (`offFloor`) and the paint use grade 2 only | 88ef: all legs were refused before, now 235 of 235 |
| same | the list of 36 readings was full of near copies of a wrong one | 12 more with other body lines, only ones that really lie on a line | archer, skater, chainsaw clearly better |
| TEST 14: the blue leg changed legs at frame 31 | a leg folded back exactly on itself cost nothing | folded legs are dearer (1.25) | same leg on all 24 landings looked at (TEST 15) |
| TEST 14: paint on the rim | a shin read on the rim | `goesOn`: a level line that goes on past the foot is never painted | gone |
| TEST 15: REPAIR. I painted the arm on frame 32 again and the whole body became red everywhere | on frame 32 arm and body line were read on the same line | `bodyThing`: a reading where his line is two parts at once loses | it is the arm |
| TEST 15: after that repair BOTH arms were red after the flip | "an earlier edit is proof" looked at the colours on his own picture only | `byColour`: colours from the pictures around it, and it looks for the rare colour | one red arm on 50 of 50 looked at |
| TEST 16: backpack clip, first answer 41 s | the app read a round robot joint ahead instead of his head | `bodyAhead`: only really round, big things | 9 s; real head on all 18 clips checked |
| 17 s clip offline, lying man with a hat: the hat was painted | the hat touches the ground line, so it counted as hanging on his body | `headWear`, second look: most of the hat seen at its place on the head = the hat | 59 of 60 pictures the hat is left alone (before about 50), the lying arm is right |
| Panel said only "Working…" | the text existed but was not shown | `V1FixBar`: "Working on 195 frames… about 16 seconds", "The first time on a clip can take about 15 seconds." | seen in Chrome |

**Real app, Chrome, copies only (looked at by eye):**
- TEST 15 (Arthur's trampoline clip): red arm, blue leg, sword, hat, each drawn ONCE on frame 20, no drags. 50 pictures looked at, sword and hat included: good except the crash (132 to 150 can't be called) and no sword on 104. One repair on frame 32 worked. Undo worked 3 times. Picture: `docs/red-arm-blue-leg-sword-hat-real-app-dec3.jpg`.
- TEST 16 (backpack man): red leg + blue shoe, 40 of 40, no drags; the app guessed "Add my drawing" by itself. Picture: `docs/backpack-red-leg-blue-shoe-real-app-dec3.jpg`.
- Times: first answer 9 to 16 s (8 s clip), later ones 1 to 10 s, putting on 15 to 19 s.

**Offline:** painting along every arm and leg on 14 clips at 3 places: 146 of 168 came back as that same limb before the 88ef fix (6 more after it). Tool: `mf-tools/limb/strokes.mjs`.

**Open:** horse, dragon, bike; fighters' blurred arms; the crash itself; each hand edit keeps 100 to 150 MB on the disk and nothing ever cleans old versions (decide before customers use it); no full type check of the whole app.

**Lessons for the next session:** compare readings only with `mf-tools/limb/base`, `now9` (02:30) or `now19` (05:18, the installed code), always by eye; a change that helps one clip hurts another, so run `wide.sh` (6 to 7 min) after every change in `bodyRead`/`bodyGuide`; also test REPAIRS in the app, not only first strokes.

## Morning of Dec 3 (06:08 to 06:40): real tries with the installed 05:18 code
- **A person's own try in CLAUDE TEST 15 (06:08, 06:11):** a yellow stripe on the added hat rides along on 40 of 40 pictures looked at, flip included, but the app first guessed "Recolour". A red line on the trampoline MAT is wrong: it jumps between places on the mat and lands on the X-ray picture too (v11 against v10).
- **My pass in CLAUDE TEST 13:** painting along the sword arm was guessed "Add my drawing" (wrong, one press on "Recolour the thing"), then orange on 193 of 195, right on 40 looked at except the crash (136) and the X-ray. Red and orange never mixed.
- **Repeats of 3 or more, sent to Fable for a design review (06:36, read only):** A add or recolour guessed wrong (5 times: eyes, blue shoe, green shoe, hat stripe, sword arm), B which limb is which, C what is him and what is not, D one clip better, another worse (hand-set numbers, no answer key), E things drawn on scenery or objects drift.
- **Also repeating, not for Fable:** the Claude app stops the app copy when idle (3 times Dec 2, once Dec 3). No setting for it. Next time it is off, start it from the Terminal panel instead of the preview.
- **Fable's review is in:** `docs/FABLE_DESIGN_REVIEW_DEC3.md` (waits for an OK before building).

## Dec 3, 06:45 to 07:55: "Yes, build" 1, 2 and 3 (Fable's plan)
Both copies, installed, not committed, not live, no paid calls. Undo to 05:18: `backups/HAND-EDITOR-DEC3-0720-BEFORE-SCENERY/UNDO.sh`. Newest state: `backups/HAND-EDITOR-DEC3-0752-SCENERY-AND-ADDS/src`. 58 tests pass, type check of the editing part clean.
1. **Answer key** (`backups/mf-tools/key/`, README there): 441 pictures of 37 clips judged by eye by the PM. base 314, now9 330, now19 (installed) 334. Same ranking as by eye. New: dragon 7 -> 1 and horse 8 -> 3 since base, so the night's rules cost them. RULE: total up, no clip loses more than 1.
2. **Scenery** (`sceneGuide.ts`, new): a map of the scenery laid together picture by picture; him and what is joined to him taken out; upright edges decide left/right, level edges up/down; every part of the picture votes; a leap only after a cut; then the scenery right round the mark decides the last pixels; what is under the mark must stay too, or it is "moving by itself" (then `lookGuide`, as before). Trampoline: slide right on every picture looked at, X-ray = not there. (Fable's own measure was up to 24 px off at the end: checked with crosses on the picture.)
   Faults on the way: it followed the man (ground line looks the same everywhere); the bat and the falling tree; fights on white paper = "another scene"; a leap of 600 px; the claws dragged it 100 px (found in Chrome); the black foot of the trampoline taken for a head by `headGuide` (scenery now comes first when no figure is near); the panel filled the X-ray (now said as "0 times as big").
3. **Drawing always adds** (`meansAdd.ts`, `bodyGuide.alongLimb`): recolour only when the paint runs along an arm, a leg or the body line the body reader has read (the server tells, place on picture -1), or Fill poured into one whole area, or the button. Fault found in Chrome: the answer for one change stuck to the frame and decided for the next ones (`kindRef`); now it counts for one change only.
**Chrome:** TEST 13: yellow line on the mat 194 of 195, pink body line 194, blue stripe on a trampoline leg 194; hat stripe and watch understood as "add". TEST 16: grass 186 of 186, hat brim 186 of 186. Undo one by one worked. Address: http://127.0.0.1:58696 (`localhost` is another sign-in without the CLAUDE TEST projects).
**Open:** what is drawn on scenery lies on top of him; a curved arm in one stroke not tried with the new way (only straight strokes with the test mouse); Fill not tried in Chrome.

## Dec 3, 08:03 to 08:45: export, two people, a coloured clip (Chrome)
Copies CLAUDE TEST 17 (two people) and 18 (mine) are in Arthur's own sign-in (`localhost`), made from his projects, originals untouched. Undo to 07:52: `backups/HAND-EDITOR-DEC3-0827-BEFORE-DARK-AND-UNDO/UNDO.sh`. Newest: `backups/HAND-EDITOR-DEC3-0835-DARK-AND-UNDO/src`. 58 tests pass. Not committed, not live, no paid calls.
| Found | Root cause | Fix | Proof |
|---|---|---|---|
| Export | - | none needed | 40 frames of the mp4 looked at |
| Headband hung on the wall in the dark mine | `headGuide` / `figuresOn`: colours within 100 are "one colour", and the first pixel of a colour group was taken (a dark crack, 18) instead of his black; `linesOf`: everything under 330 is his line | `nearOf`, `midOfColour` (headGuide), `darkOf` (bodyRead, bodyPart): only where a big dark area is near his colour. None of the 37 key clips is touched | body 24 of 24, headband 40 of 40 in Chrome |
| Stripe on the rock jumped to the cart | a round facet of the rock was a "head" (0.71) | a doubtful head (under 0.8) asks the scenery first, strictly (`sceneGuide` sure) | 24 of 24 in Chrome |
| "Looking..." for a minute | the whole clip was read for the "body" of the rock to see whether the stripe is an arm | quick look at his one picture first (`strokeOnLimb`), the body is never waited for longer than 8 s | 10 s offline |
| Undo walked on the spot in the mine project | `layoutBackground` (our Background layer, Nov 29) added an undo step after every Undo, and did not know its own layer again after opening (saved cropped), so it was built new each time | it changes the step he is on; the layer is compared where it lies | Undo grey at opening; 2 Undos: version 4 to 3, stroke gone, Redo lit |
| Chrome tab 5.6 to 9.7 GB, Mac swapped 8 GB | FOUND 10:15: the Nov 14 packer gives up on coloured pictures, so every version stays raw; + 3 downloads per edit | FIXED 12:25: `MEMORY_FIX_PLAN_DEC3.md` | 7.0 -> 2.2 GB in Chrome |

## Dec 3, 12:24 to 13:00: Arthur's own two tests (rubbed-out leg, claw joint)
Undo to 12:25: `backups/HAND-EDITOR-DEC3-1245-BEFORE-LEG-AND-CLAW/UNDO.sh`. New tools in `backups/mf-tools/`: `replayput.mjs` (puts a logged change on some pictures again, old or new code with CODE=...), `decided.mjs` (where a logged mark is found, with his drags).
| Found | Root cause | Fix | Proof |
|---|---|---|---|
| White hole in the shadow, torn ground line, smudge on the X-ray | `stillBehind` was made of 9 pictures from the whole clip and the brightest won; the camera moves in this clip, so white paper won | only pictures of the same spot (75 % of what is drawn lies on the same place); believed only where it matches THIS picture right round the thing (`applyTracked`, `believed`) | replay of Arthur's rub-out; Chrome, 40 pictures |
| Ground line gone where the leg stood | the smooth fill looked only left-right and up-down | `joinAcross`: 120 directions, two ends that look the same; a line that goes in and out comes before the flat place | same |
| First version of it: 556 ms a picture | every pixel walked its own rays | each line is walked once: 24 ms (old fill 9 ms) | timed |
| Claw joint grey on frames 98 to 114 | `refine` in `V1FixBar.tsx` threw away every box beyond the first frame without an answer (rule of Nov 30); the server had found it on nearly all | each frame gets the server's answer; only a frame without one is left alone | Chrome: 100 -> 174 of 186 with one drag |
| Claw joint grey on 7 more frames | a grey disc counted as a grey LINE (`label.dark`), and the line painter found none in it | `isInk`: grey and thick = an area | replay 16 of 16 |
Tests: `removeBehind.test.ts`. Compared old and new on 4 other recorded removals and 3 made-up ones: the same or a little better. **Not better:** big still objects (list row 7).

## Dec 3, 13:09 to 15:25: removing BIG objects (list row 7)
Undo to 12:56: `backups/HAND-EDITOR-DEC3-1445-BEFORE-BIG-OBJECTS/UNDO.sh`. Installed now: `backups/HAND-EDITOR-DEC3-1525-INSTALLED-NOW/`. 175 tests pass, type checks clean. Not committed, not live, no paid calls. Test tool: `backups/mf-tools/big/run.mjs out.jpg case,case` (17 rough rub-outs; `STRIPES=1` = rubbed in stripes, `CODE=` = other code, `ZOOM=n` = one picture big, `MF_DEBUG=1` = what it found).
**The idea** (`multiFrame/goneStill.ts`): what he rubbed out IS the thing. One clean picture of the place is made for the whole clip (`stillBehind(..., true)`: what most pictures show), what was never seen is completed from its surroundings (`fillHole.ts`, PatchMatch, always the same result), and the thing is found on every frame as what differs from the clean place and has its own colours. Lines of someone behind it are joined up (`joinSomeone`).
| Found | Root cause | Fix |
|---|---|---|
| Target became the trunk, cart lost its wheels | the thing was guessed again from its colours | his rub-out is the thing; sky, sand, wall beside it stay (`trimRub`) |
| Bag and saw never counted as standing still | they wobble 1 to 4 pixels | found against the clean place, frame by frame (`moved`) |
| Sea filled into the sky | pixels where the figure passed counted as "never seen", so no sky could be copied | their middle value is used (ok = 3), only for big things |
| Ground line wiped out of the clean place | the brightest pixel won | the middle of the pictures wins (`most`) |
| Head and arms went too | colours shared with the figure | only colours that are the thing's own decide |
| Chrome: "found on 1 of 208" after a stripy rub-out | the gaps between strokes did not count, so it fell under the small-thing limit | gaps closed, missed edges of its own colour taken along |
| Chrome: the panel said nothing for the whole trampoline | `V1FixBar`: more than 45 % of the drawing changed = "too big to be a fix" | a rub-out with something left on the frame is a message (`isBigRubOut`) |
| Chrome: half a rub-out was saved as a one-frame change, then Undo looked like a new drawing | not understood for a moment (springs, black lines), saved after 0.6 s | a big rub-out is always understood (`pieceRecipe`, `meansAdd`); rubbing waits 2.5 s |
| Chrome: white trampoline shape in the X-ray picture | the page puts a box between two frames, the server believed it | for big removals only a real drag counts; a frame of another scene is refused |
| Putting on took 42 s for 195 frames | `joinAcross` walked every line of a big hole | only where someone's line touches it: 9.9 s |
| The pale shadow stayed | too light for the panel to count as rubbed | a pale patch on white paper inside the rubbed place goes along |
**Small things keep the old way** (under 2500 half-size pixels, unless they stand still on 95 % of the frames). Two of Arthur's old removals (leg, red head) gave byte-for-byte the same picture as before; after that only code of the big-object way was changed, and the red-head one was compared again at 15:16.
**Times in Chrome:** finding 16 to 23 s the first time, putting on 10 s (trampoline), 32 s (mine, before the speed fix).
**Open:** rows 7d and 7e; crumbs named in row 7. CLAUDE TEST 9 is left with the trampoline gone as proof. Pictures: `big-object-trampoline-gone-real-app-dec3.jpg`, `big-object-crystal-gone-real-app-dec3.jpg`.

## Dec 3, 15:34 to 16:10: the rows nobody had tested (backpack, Lasso, Fill, words, timing)
Undo to 15:25: `backups/HAND-EDITOR-DEC3-1540-BEFORE-PANEL-FIXES/UNDO.sh`. Installed now: `backups/HAND-EDITOR-DEC3-1610-INSTALLED-NOW/`. 177 tests pass. Not live, no paid calls.
| Found in Chrome | Root cause | Fix |
|---|---|---|
| Backpack rubbed out: "I'm not sure which thing you mean" | the eraser's soft edge on dark parts counted as something he drew | a big rub-out with hardly anything drawn is only a rub-out (`onlyRub`) |
| Undo after that: "You added something" | the change had been kept (in a version, or in place), the canvas went back, the kept picture did not | put back quietly (`a kept change was undone`), or the version goes back with it (`keptOne`; this second way has not been seen to run in Chrome) |
| Fill on a head: 104 of 195 | the trackers lose a black head in the flip | `headPart.ts`: the head helper of the hats knows where it is; a black head is painted as ink (`Tracked.ink`) |
| Insert Frame, then Multi-Frame: frames 31 and 50 "changed" and saved | frames and pictures were matched by their place only | placed frames are numbered in a row (`info().states`): `firstMovedFrame` + a look at the neighbour picture; nothing is kept, the panel says so |
**Seen once, not found again:** the second of seven fast eraser strokes left nothing on the frame (TEST 10, frame 2, 15:35), though Undo had a step for it. Watch for it: any stroke must stick.
**Left behind in my copies:** TEST 10 version 4 has frame 2 without the backpack; TEST 8 version 9 has the orange head and wrong pictures on frames 31 and 50.
Test trick: a Lasso needs a round path; pointer events sent from the page (`window.__path`) work. Heads of 10 clips: `backups/mf-tools/big/heads.mjs`.
**Not tested yet:** GIF and Pictures export, "same place on frames X to Y" (W4), copy and slow down, Background (14).
**Saved:** branch `easy-editing-dec3` in the PRIVATE repository `arthurzeyacarlin-dev/diamond-work-private` (remote `private`), made Dec 3 with Oliver's OK. The app's own repository is PUBLIC (the server clones it): never push this branch, notes or engine code there.

## Dec 3, 16:30 to 17:55: MOVE, RESIZE, TURN, DUPLICATE ("Yes, build it")
Undo to 16:10: `backups/HAND-EDITOR-DEC3-1650-BEFORE-MOVE-RESIZE/UNDO.sh`. Installed now: `backups/HAND-EDITOR-DEC3-1755-INSTALLED-NOW/`. 187 tests pass. Not live, no paid calls.
**How:** the drawing tool says what was lifted and where it is now (window event `diamond:selection-moved`, a message only). The panel checks that it really lies there (`liftedThing.ts`: `landed`), sends `recolor.place`. On every frame the thing's own pixels are lifted off the clean place and put back (`movePlace.ts`: `placeThing`).
| Found in Chrome (offline all was fine) | Root cause | Fix |
|---|---|---|
| Trampoline moved: "that changed most of the drawing" | the piece was told in pixels of the kept part of the drawing world, the page map counts the whole world | whole world (`tellLiftedPiece`) |
| No blue preview | the page's style squeezes a picture into its parent, which had no width | `maxWidth: none` |
| The blue box lay on the Lasso's own handles | shown on his frame too | no box on his frame for a move |
| After Undo of the button it complained again | the move was forgotten once the button was done | kept per version; looked at in its colours |
| Undone move + new move were added together | the old one counted as "done before" | tried together, alone, then the earlier ones (Undo can bring any back) |
| Moved a thing AND drew a hat: the hat would be lost | the recipe holds one change | "One thing at a time" (`besides`) |
| Cut edge where the camera had pushed the trampoline half out of the picture | those pixels do not exist there | taken from his frame, laid exactly over (`madeWhole`, 91% match) |
| Grey shards on the mine's wall | the rock breaks behind the crystal; that difference was carried along | what crosses the loop's edge is what lies round it: learned as colours (`thingColours`); only full-colour scenes |
| Frame 21's picture landed on frame 1 | the Lasso still held the piece while the new pictures came | the button goes one frame over and back first: the app puts it down |
**Rule learned:** the page clips showed 9 faults that no offline test could show. Always the whole thing in Chrome, also Undo, Redo, two in a row, something else in between.
**Open:** 6 of the 208 mine frames (near the end) stay small; first answer on a new full-colour clip 61 s; row 23c. Pictures: `move-trampoline-real-app-dec3.jpg`, `resize-head-real-app-dec3.jpg`, `resize-crystal-real-app-dec3.jpg`.
**My copies:** TEST 8: frame 20 has a moved trampoline left over. TEST 18: canvas and AI version differ (my forced reload). TEST 19 mine (localhost, Arthur's sign-in) and TEST 20 (127.0.0.1) are clean, for Arthur.
Test tricks: `ELL=1` in `big/run.mjs` = a round loop; after an install the server renews itself again about 30 s later: wait 60 s, check 200 twice, then open the page.

## Dec 3, 18:37 to 19:55: ARTHUR'S OWN TEST (TEST 19, TEST 20): 5 faults, all repeated and fixed
Undo to 17:55: `backups/HAND-EDITOR-DEC3-1855-BEFORE-ARTHURS-5/UNDO.sh`. Installed now: `backups/HAND-EDITOR-DEC3-1955-INSTALLED-NOW/`. 193 tests pass. Not live, no paid calls.
| Arthur said | Root cause | Fix |
|---|---|---|
| "When I play the animation, I see something totally different" | the Background layer the app makes: `fillDark` painted over everything dark (dark = the stick figure); in a cave that is the wall, so streaks, seen through while playing | `h3Background.ts`: a dark scene (`night`) takes the plain middle value, only black ink is closed; a place must fill 22% of the page. 40 clips checked: only the mine changes. After an edit the layer is brought up to date, his own drawing on it stays (`fresh`) |
| "I erased the stick figure and background" | on the AI frame he is on, a full white page lay under the AI's picture | white only under what is still drawn (`whitePlateFor`): the Background layer shows where he erased |
| Trampoline moved: torn to pieces | his frame was 157, after the camera moved: there the thing stands on 1 of 195 frames, and the guessed place behind it held the man who lies there later | `betterFrame.ts`: start from the frame where most agree; `seatsOf` + `look`: what looks like it there IS it |
| Duplicate "flipped out" | an "Add my drawing" offer for another frame was still open, and everything done on any other frame was ignored; on top, a canvas that shows an older version counted as his change | the newest thing he did wins (`acted`); `staleCanvas`; a move is remembered per version and frame (`liftsBefore`) |
| "The crystal was sort of destroyed" | his loop was tight and touched the tips: the crystal's own teal counted as surroundings; its white tips counted as empty paper | `thingColours`: a colour is surroundings only with as much of it on the rim as inside; `liftSeed`: white counts in a full-colour scene; outline and tips go along. Also 20 s instead of 45 s |
| "It almost added like a paint on top of it" | paint over most of a black head was guessed "Add my drawing" (the head hangs on black lines, so it covered "little"); and a black rim stayed round the colour, a bigger head had stairs | `meansAdd.ts`: only what is solid counts; `headPart.wholeHead`; black dot in the middle of a big dark head gone |
**Found on the way:** Fill on a head colours the whole man (row 3b). Full-colour clip: first answer 30 to 60 s, putting on 60 to 90 s.
**Lesson:** Arthur works on ANY frame (157, 195), with tight loops and with an old offer still open. My tests were all on frame 20 with a clean round loop. Every new thing is tested on an early, a middle and the last frame, with a tight loop, and with something else still open.
**The log now keeps `place` and `to`** for every button press. `run.mjs` takes `SEED=file.json` (a real loop from a log), `TO=r,g,b`, `PP=frames`.
**My copies:** TEST 21 (localhost, mine, crystal bigger) and TEST 22 (127.0.0.1, trampoline, undone). Disk 11 GB: ask before making more copies.

## Dec 3, 21:00 to 22:45: the whole man, words, duplicates (night work, Oliver asleep; all in the app copy, not live)
| What was wrong | Root cause | Fix |
|---|---|---|
| Fill on a head: trampoline, bag, crystal coloured instead of him (6 of 6 clips wrong offline) | a whole figure was never asked for: the thing trackers got "a lot of black" | `manPart.ts` (new): which figure does the colour cover (head + body lines)? Then his ink on every picture from the body reader. `bodyPart.ts` `inkParts(..., whole)` says which other ink may be his (`loose`), what surely is not (`not`: the ground's line, followed along) |
| his second arm, shoes, a lying man stayed black | rules made for ONE arm ("the other line is not it", "what stays is scenery") | scenery only counts when it is ALSO there while he is away (`stood`, 18 pictures looked at) |
| Take a whole person out: only parts went | same | `pieceTrack.ts` `manGoes`: lines off, joined up from both sides, the place from other pictures where the camera stood the same; what he holds stays |
| every change took 3 times as long in my test copies, the disk filled up | duplicating a project (`adopt`, cpSync) cut the links: one picture became 3 files in every version | `projectCopy` (pictures shared), `makeFixVersion` takes files with the same bytes for one |
| typing in the Text box lost letters | the box showed the timeline's state, which comes after the next key on a long clip | `WordsField` keeps what he types |
| words vanished with every new AI picture | `placeAnimatorScene` made new frames without them | kept, frame by frame |
| canvas and AI version apart | Undo, then left; nobody looked | one look after opening (`V1FixBar.tsx`), `bringTogether` in the controller |
| Export crashed the tab (0.5 -> 13 GB) | `AnimationExportFlow` loaded every project whole, four at a time, and kept them all for the small pictures. The Library page was repaired for this on Nov 14, Export was forgotten. **The same code is probably in the live app** | small pictures the light way, only the chosen one whole |
| words not in Export, jumping in another window size | their numbers are screen pixels of the window they were typed in | `world` is saved with them; `textInWorld` (drawingText.ts), `wordsIn` (DrawingWorkspace.tsx), `exportRenderer.ts` |

Files: `multiFrame/manPart.ts`, `bodyPart.ts`, `pieceTrack.ts` (`manGoes`), `trackServer.ts`, `workspace/wordsOnFrames.ts` (+ test), `DrawingCanvas.tsx` (`WordsOnFramesField`, `WordsField`), `DrawingWorkspace.tsx` (`showWordsOnFrames`), `V1FixBar.tsx`, `v1AnimatorController.ts`, `v1FixVersion.ts` (`projectCopy` + test). Backup with UNDO: `backups/HAND-EDITOR-DEC3-2155-BEFORE-WHOLE-MAN`. Offline: `backups/mf-tools/big/manall.mjs out.jpg [ids]` (a Fill into the head of every clip), `run.mjs` with `FLOOD=60`, `MAN_DEBUG=frames`.

## Dec 4, 00:30 — drawings behind him (rows 6b, 6c)

- **What was wrong:** a drawing on the scenery was pasted on top of every frame. Nothing knew where the man is in front of it.
- **Fix (`multiFrame/behindHim.ts`):** the empty scenery under the drawing is worked out as a middle value over about 15 frames, without the man (his read body is left out). On each frame, what differs from that and hangs on him (or is a solid thing like a ball) is in front. There the drawing is left out, and his soft edges are mixed with the drawing's colour.
- **Who decides "scenery":** the app guesses. New buttons **Moves along** / **Stays there** let the user say it in one tap (row 6c). The page sends `scenery: <his frame>` WITH the change, and the server works the places out again. Nothing depends on what the server remembers.
- **Root cause of the first failures in Chrome (offline was fine):** (1) the server's "remember it was scenery" note could be lost between finding and putting on; (2) on frames where the camera stands still, the place is 0,0, and the server drops a 0,0 move (`op.move` is undefined), so my check `op.move && ...` skipped exactly those frames. Lesson: the real app's request differs from the offline tool. Replay the exact request (log it in the page) before guessing.
- **Also:** a sun in empty sky dipped when the mat far below bent. With nothing under the mark, only the camera counts now (`sceneGuide.ts`, `bare`).
- **Dropped:** "feet stay when you move the thing he stands on" (row 8). About 6 tries, each fixed one place and broke another (debris under the mat, rim pieces). Kept in `diamond-review/backups/mf-tools/tried/feet-stay-dec3.patch`.

## Dec 4, 01:00 — taking off what he wears (row 7f)

- **What was wrong:** removing a backpack also tore out his body behind it (gaps in the body line, a nibbled head).
- **Fix (`multiFrame/bodyBack.ts`):** after a thing is taken off (not when he himself is taken out), his head is made round again from its own rim, and his neck-to-hip line is drawn again in his colour (taken from his head's outline, since a leg may be painted another colour). It is drawn only where something went and no long piece of his real line is still there, so never two lines. Thickness is measured where his line is unbroken.
- **Bug on the way:** a Node `Buffer.slice()` is NOT a copy, so "before" and "after" were the same picture and nothing came back. Use `new Uint8Array(buf)`.
- **Checked:** crystal, punching bag and whole-trampoline removals are byte-identical to before. Chrome TEST 10: 9 of 12 clean.
