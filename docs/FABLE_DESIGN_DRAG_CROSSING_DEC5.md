# Fable design review: one drag fixes the whole clip (identical things) - Dec 5, 13:10-13:40

Goal point (Arthur's words, unchanged): when Meta confuses identical things, he drags the blue box ONCE onto the right one on one picture
and that one drag fixes the WHOLE animation. Never "a few frames", never teach 1,000 times, never worse.

## Short answer
- The real cause is not the drag. Meta's video tracker cannot tell identical things apart at all, and every fact we give it makes that worse.
- New design, built as a prototype and measured: when his thing has look-alikes, Meta is asked picture by picture "find every thing that
  looks like his", and ONE story is made for all of them together. His picture and every drag are fixed points of that story.
- Measured on the cups: all 6 cases are 0 wrong WITHOUT any drag, and a drag on B's failing pictures (crossings included) gives 0 wrong.
- It is OFF. Nothing live was changed. It is not ready to switch on: too slow (35 s per 120 pictures), not run on knee/scooter/dig or the motor robot.

## Root cause (measured, three parts)
1. **Meta's memory of a fact is a PLACE.** His picture and every drag are kept by Meta for the whole clip as "the thing is here, looking
   like this". With identical things the look says nothing, so only the place counts: whichever twin stands where his thing once stood is
   taken for it. Seen directly: crazy cup 0, a clean drag on picture 72 (cups well apart, the fact exactly on the right cup) - on picture 73
   the answer was already back on the twin standing in the old place. More drags = more places claimed. This is why B's "walk outwards from
   each fact" could not work and why results swing so wildly (1 -> 67, 2 -> 118).
2. **The drag's shape came from the old wrong answer.** On a wrong picture the old answer is often two cups or a scrap; that shape, slid under
   the box, was taught as "his thing" (fast cup 2, picture 117: the old answer held two cups -> 118 of 120 wrong after the drag).
3. **Meta's video tracker also swaps at a crossing by itself**, even with no far memory at all (tested: facts used only on the 8 nearest
   pictures -> still 6-37 wrong, and 43-91 grey because a lost thing is never found again).

So no handling of the drag inside Meta's video tracker can reach the goal. Tried and measured, all rejected: cleaner fact shape + every
look-alike on the drag picture as its own object (no change: 67 / 118 / 105 / 67 / 11 wrong), facts only near their picture (above).

## The design: "look-alikes, one story"
1. On his picture: find the things that look like his thing (its colours, about its size; Meta's single-picture model, one click each).
   None found = not a twin question = Meta follows as today, nothing changes.
2. Look-alikes found: the same search on every picture. Measured: every cup found on 118-120 of 120 pictures, both clips. Meta sees the
   things fine on each picture - only "who is who" was missing.
3. ONE story for all look-alikes together: each one goes to exactly one found thing per picture (or is hidden behind another), never two
   to the same thing, each moving on from where it was heading. The cheapest whole story wins.
4. His picture and every box he dragged are fixed points: the story must put his thing there. A drag therefore re-decides the whole clip,
   and it cannot teach a twin's pixels, because no pixels are taught - only "it is this one, here".
5. Safety gate: used only if the look-alikes are found steadily (as many as on his picture on 9 of 10 pictures) and the story holds his
   thing on 9 of 10 pictures. Otherwise Meta follows as today.

## Measured (rented card, test app only, test door 58792)
Wrong = the answer is clearly on another cup. Grey = no answer on that picture.

**A. Through the app's own code (trackOn, B's counter twin.ts), story ON, no drag:**

| case | today: before -> after one drag (B) | story ON, no drag |
|---|---|---|
| fast cup 0 | 1 -> 67 wrong | 0 wrong, 0 grey |
| fast cup 1 | 1 -> 0 | 0 wrong, 0 grey |
| fast cup 2 | (not in B's list; my count 2 -> 118) | 0 wrong, 0 grey |
| crazy cup 0 | 54 -> 17 (+16 grey) | 0 wrong, 6 grey |
| crazy cup 1 | 31 -> 50 | 0 wrong, 0 grey |
| crazy cup 2 | 41 -> 2 (+10 grey) | 0 wrong, 3 grey |

With the story on nothing was wrong, so B's counter never needed a drag.

**B. One drag forced on B's failing pictures** (asked straight at the door, not through the app's code; the same request the app sends,
shape taken from the old wrong answer; "before" = today's Meta):

| case, drag picture | before | today after the drag | story ON after the drag | right before -> wrong/grey after |
|---|---|---|---|---|
| fast cup 0, 103 (crossing) | 1 wrong | 67 wrong | 0 wrong, 1 grey | 1 |
| fast cup 2, 117 (old answer = two cups) | 2 wrong | 118 wrong | 0 wrong, 1 grey | 1 |
| crazy cup 0, 72 | 60 wrong | 105 wrong | 0 wrong, 0 grey | 0 |
| crazy cup 1, 99 | 64 wrong | 66 wrong | 0 wrong, 4 grey | 0 |
| crazy cup 2, 49 | 31 wrong | 13 wrong | 0 wrong, 1 grey | 1 |

Every wrong count after <= before, crazy ones at 0. NOT fully met: "no new grey on pictures that were right" - 1 picture each in three
cases, and 6 grey on crazy cup 0 in table A. These are pictures in the middle of a crossing where the cup is partly hidden.

Honest limits of this proof:
- With the story on, the cups were already right before any drag, so table B shows the drag does no harm and is obeyed, not that a drag
  rescues a wrong story. Offline, with deliberately bad story settings, a drag made a bad story worse (crazy cup 0: 3 -> 60 wrong): the
  search had already dropped the right story before reaching the drag. With the chosen settings this did not occur; it must be closed
  (search from the drag outwards / two passes) before switching on.
- The story settings were picked on these same 6 cases (12 combinations tried; 4 of them give 0 wrong on all 6). No other clip yet.
- Table B was not run through trackFromBox (the app's drag code).

## Regressions
- knee / scooter / dig: **NOT run** - I did not find the 11-clip script in time. The live card code (serve.py, diamond-sam) is untouched, so
  today's behaviour is unchanged by construction. They must be run with the switch on before it is turned on.
- Arthur's motor robot (6 motors): **NOT run** with the story.

## What code exists, what is on
- Live: nothing changed. serve.py, modal_app.py, the card app "diamond-sam", door 58791, the app copy 58696, hand-editor: untouched.
  No commit, no push.
- Prototype (new files in diamond-review/sam-test): `serve_fable.py` (copy of serve.py + the switches), `modal_app_fable.py`
  (same as modal_app.py, takes the serve file from SAM_SERVE). Deployed as a SEPARATE card app **diamond-sam-fable** (sleeps when unused,
  costs nothing idle): `SAM_APP=diamond-sam-fable SAM_SERVE=serve_fable.py SAM_IDLE=20 SAM_CARDS=1 venv/bin/modal deploy modal_app_fable.py`.
- Request switches in serve_fable.py, all default OFF: `story` (the design: hist_of, detect, story_of + the block in track_here),
  `twins` and `condwin` (the two rejected tries, can be deleted).
- Test door 58792 was restarted a few times for the tests and is back as it was (SAM_REMOTE=diamond-sam, no extras). To test the story:
  start it with `SAM_REMOTE=diamond-sam-fable SAM_REQ_EXTRA='{"story":true}'`.
- Scripts and logs: scratchpad/fdrag (h.py harness, story3.py settings table, base.log, tw.log, nodrag8.log, twin-story.log, storydrag.log).
- Card money spent: roughly 40 cents (my estimate from the run times, not read from the Modal bill).

## What is left before it can be switched on
1. Speed/cost: 33-37 s for 120 pictures (today 5-10 s) = over the penny rule. Cause: each picture is read a second time for the
   single-picture model and asked click by click. Fix: use what the card already read (FEATS), ask the clicks in one batch.
2. Run knee / scooter / dig and the 11 clips with the switch on (the gate must send them to today's Meta: missed unchanged).
3. Arthur's motor robot, 6 motors: does the look-alike search find motors (small, shaded, partly hidden)? Not known.
4. The story search must start from every fixed point (so a drag can always rescue a wrong story), and his picture must be allowed to be
   any picture (the prototype's characters are those of picture 0).
5. Grey at crossings: when his thing is partly hidden the part that shows should be given, not grey.
6. More than 3 look-alikes uses a cut-down search (2 nearest choices each); untested.
7. The app side: his mark as a PART of the thing (stripe on a cup) riding on the story's thing; trackFromBox with the story; then Chrome.

---

# BUILD ROUND (Dec 5, 13:40-14:35) - after Arthur's "Yes, build it"

## Short answer
- Built in full on the TEST card app and in the app's tracker files. **Not switched on live**: two of the proof points did not pass (below),
  and the instruction was "if something fails, report the numbers instead of switching it on".
- Cups: 0 wrong in all 6 cases, without a drag and after a forced drag, through the app's own code. 11-clip regression and the 5 replays: unchanged.
- **Arthur's motor robot: the story does not engage** (the motors are not found steadily), so the robot behaves exactly as today. The goal point
  on his own clip is therefore NOT reached by this build.

## What was built (the 4 build items)
1. **Speed.** The look-alike search uses what the card already read (the same reading as the video tracker, kept per clip) and asks all spots
   of a picture in one go. 120 pictures: **3.8-4.7 s** on the card when the pictures are read (5-8.5 s at the door); 12-15 s when the card
   must read them first, the same reading today's tracker pays. Was 33-37 s. A clip whose look-alikes come and go is sent back to today's
   tracker after 12 sample pictures (robot: 2.9 s).
2. **The story is told from every fixed point.** From his picture outwards both ways; each drag: told again FROM that picture, replacing the
   old telling from the drag until the two agree again (2 pictures in a row), to the end of the clip if they never do. A box dropped where his
   thing touches a look-alike (mid-crossing) decides those touching pictures only. The look-alike under his box is the one lying most inside it.
3. **His picture at any index** (offline: told from picture 60, same result as from 0). **More than 3 look-alikes**: cut-down search
   (2 nearest choices each); offline it is as good as the full search (wider searches gave no gain), 0.1-0.4 s per story.
4. **App side** (hand-editor, 2 files): samTrack.ts reads the card's "this was a story" flag; trackServer.ts skips its own "jumped to
   something else" grey check for a story run (a size change there is his thing half hidden, not a jump). The card sends the other
   look-alikes as "other", so finishing thin ends keeps off them. trackOn, trackFromBox, aiAgain, restoreDrags go through unchanged code
   paths (drags are sent as before; the card turns box drags into fixed points). V1FixBar needed no change.
   Also: his thing's exact size is taken from the single-picture model (his paint with paper in it made two overlapping cups pass as one);
   a half-hidden thing gets the part that shows (model first, else its own colours at the place the story puts it).

## Proof (test card app diamond-sam-fable, test door 58792)
**Cups through the app's own code** (trackOn, then ONE forced drag with trackFromBox on B's failing pictures; twinf.ts):

| case | no drag: wrong / grey | drag picture | after the drag: wrong / grey | right -> wrong or grey |
|---|---|---|---|---|
| fast cup 0 | 0 / 1 | 103 (3 cups in a column) | 1 / 0 | 0 |
| fast cup 1 | 0 / 0 | 63 | 0 / 0 | 0 |
| fast cup 2 | 0 / 0 | 117 | 0 / 0 | 0 |
| crazy cup 0 | 0 / 0 | 72 | 0 / 0 | 0 |
| crazy cup 1 | 0 / 2 | 99 | 0 / 2 | 0 |
| crazy cup 2 | 0 / 0 | 49 | 0 / 0 | 0 |

(Today: 1-54 wrong before, up to 118 after a drag.) Not perfect: 3 grey pictures and, on fast cup 0, the dragged picture itself (grey ->
wrong). All four are pictures with three cups in one column, where his cup shows only a strip between two others.
A drag takes 9-13 s through the app.

**11 clips** (runset.sh, story available): knee 0, jog 0, tree 0, xball 0, xret 0, bp4 0, dig 0, xdog 0, apple 0, xbox 0, scoot 1 missed
= the baseline. **Replays**: redhead, redA, fill, hat, blue: missed 0, changed 118 each. (Run before the last card change - sending
"other" in story runs - which touches story runs only.)

## What did NOT pass
1. **Arthur's motor robot** (894cc63e.../v1, 186 pictures, motors at (1384,716) and (1033,626) on picture 120):
   - motor 1: 7 look-alikes on his picture, but over the clip 1, 4, 5, 6, 7, 4, 7, 7, 4, 6, 7, 7 are found -> not steady -> today's tracker.
   - motor 2: the single-picture model does not see the motor as he marked it (overlap 0.00) -> today's tracker.
   - Result both: found 184 of 186, same as today. A drag on the robot still goes through B's old drag code, with the fault described
     at the top of this document. The robot has more than 7 joint discs, they are small, hidden behind legs, and folded away at the start.
2. **When a thing vanishes completely behind a twin** (my harsh made-up game, no model, six2.py): the story is a coin flip there and a drag
   can turn right pictures wrong. 3 things, swap every 10 pictures: 0 wrong. 3 things every 6: 736 wrong of 1800 before, 864 after one drag
   each (535 right -> wrong). 6 things every 10: 597 of 3600 -> 381 (270 right -> wrong). 6 things every 6: 2246 -> 1683 (347 right -> wrong).
   On the real cups this did not happen, because a strip of the hidden cup still shows and is found.
3. **The earlier "3 -> 60" case** (deliberately bad story settings): scale 4 / hide 1 / alpha 1 now gets better or stays (1 -> 0, 78 -> 54,
   69 -> 0 wrong; up to 5 new grey). With settings bad in another way (scale 4 / hide 1 / alpha 0) a drag still makes it worse
   (58 -> 80, 46 -> 68, 35 -> 89). With the settings in use, no cup case gets worse.
4. Not done: Chrome test in the app copy (the PM's step after the live switch), type-check of the two app files (they run under Node's
   type stripping in every test above).

## What is where
- **Live card and doors: unchanged.** sam-test/serve.py is byte-identical to before; diamond-sam was NOT redeployed; doors 58791 / 58793 not
  touched (same processes as at the start); door 58792 is back on diamond-sam. The app copy on 58696 was NOT restarted by me, but its
  process changed during this round (50979 at 13:09, 70706 at 14:33) - someone else restarted it, or it restarted after my two source
  edits at 13:53; worth a look.
- **Changed in the app copy's source** (hand-editor/src/lib/multiFrame): samTrack.ts, trackServer.ts - 4 small edits, inert unless the card
  says "story". Backup + UNDO.sh: backups/HAND-EDITOR-DEC5-STORY/.
- **The finished card code**: sam-test/serve_fable.py = serve.py + the story (sam-test/story_patch_dec5.py makes it from serve.py).
  On by default in that file; SAM_STORY=0 or request "story": false turns it off. Deployed only as the test app diamond-sam-fable.
- **To switch it on live** (only on Arthur's / the PM's word): `cp sam-test/serve_fable.py sam-test/serve.py`, then
  `SAM_IDLE=20 SAM_CARDS=1 venv/bin/modal deploy modal_app.py`, restart door 58791. To test first without touching live: start a door with
  `SAM_REMOTE=diamond-sam-fable`.
- Scripts and logs: scratchpad/fdrag (twinf.ts + twinf2.log, s4.log, story4.py/.log, six2.py/.log, spider.ts), scratchpad/mf/story-summary.txt.
- Card money, both rounds together: roughly 1 dollar (my estimate from run times, not read from the Modal bill).

## My recommendation
Switching it on is safe for today's clips (regression unchanged) and fixes cup-like cases (whole, separate, identical things). It does not
yet help the robot. For the robot the look-alike search itself must get better first (small discs, more than 7, partly hidden); until then
a drag on the robot should at least be made harmless (his drag kept on that picture only), which is a separate small change.

---

# ROUND 3 (Dec 5, 14:35-15:15) - LIVE, and the robot

## Short answer
- **Both parts are live on the card "diamond-sam"** (deployed 14:37 and 15:12, SAM_IDLE=20, SAM_CARDS=1, no GPU snapshot).
- **Robot: one drag now moves the whole stretch and touches nothing else** - measured through the app's code on his robot, on the live door.
- **Not proven: a real twin mix-up on the robot fixed by one drag.** I found no real mix-up between two visible motors; the proof is a made one.
- Door 58791 was NOT restarted: the Mac's half of the door did not change, and the live door already gives the new answers (checked).

## What changed for the robot (and every clip where the story cannot run)
The look-alike search could not be made steady on the robot in this round (small discs, more than 7, legs folded at the start), so the
robot does not use the story. Instead the drag itself was rebuilt - this is also the "a drag must never make other pictures worse" change:

**A box he dragged is followed as its own, new object.** It is never taught to his thing's memory any more (that was the fault: a second
"place" for his thing over the whole clip). His thing is followed exactly as before the drag. Then the thing under his box is followed alone,
from his picture outwards. The new answer replaces the old one from his drag, both ways, up to where the two agree again (half shared, 2
pictures in a row); pictures the two agree on are never touched; if they never agree again the new one runs to the end of the clip. Never
across his own picture or another drag. If the old answer already is the thing under his box, nothing changes.
(serve.py: `dragobjs` in track_here. Off: SAM_DRAGOBJ=0 or request "dragobj": false. No app file changed for this.)

## Measured
**Robot, through the app's code (trackOn + trackFromBox), motor at (1384,716) marked on picture 120:**

| test | pictures 0-120 | pictures 121-185 | time |
|---|---|---|---|
| before any drag | 119 on his motor, 2 grey | 65 of 65 on his motor | |
| ONE drag on picture 150 onto ANOTHER motor (as if Meta had the wrong one since 121) | unchanged: 119 + 2 grey | **65 of 65 on the dragged motor** (checked against that motor's own separate track) | 22 s |
| ONE drag on picture 150 onto the SAME motor (he confirms) | unchanged | unchanged: **0 pictures changed** | 19 s |
| the first test again through the LIVE door 58791 | 121 of 121 unchanged | 65 of 65 on the dragged motor | 22 s |

**Looking for a real mix-up:** 6 more joints followed from picture 120. One has a real twin jump: the joint at (737,508) is right on
pictures 9-185, but on pictures 1-8 Meta puts it on a hip disc on the other side (301 px away). On those 8 pictures the true joint is hidden
behind the backpack, so there is nothing to drag the box onto - the right answer there is "not on this picture" (rubbing it out). So no
drag proof from it. Others: 186/186, 186/186, 181/186, 178/186 with no jump; one lost on 54 pictures (132/186, not a twin question).

**Regression with both parts (test door, before going live):** 11 clips: all 0 missed, scoot 1 = baseline. Replays redhead, redA, fill, hat,
blue: missed 0, changed 118 each. Six cups through the app: the same table as in the build round (0 wrong without a drag; after a forced
drag 0 wrong except the dragged 3-in-a-column picture on fast cup 0; 0 right -> wrong or grey; drags 6.5-7.3 s).
**Through the live door after going live:** round 1 part: crazy cup 1 and fast cup 0 0 wrong, knee 0, scoot 1, dig 0 missed. After the
second part: knee 0 missed + the robot row above.

## What is NOT done / honest limits
1. The robot still does not use the story; identity on the robot is Meta's video tracker (right on 184-186 of 186 for 5 of 7 joints tried).
   A drag there is believed as far as Meta can follow the thing under the box - if Meta loses THAT object at a later crossing, that later
   stretch needs its own drag.
2. A drag on the robot takes about 20 s (two passes over 186 pictures) - under the 40 card-seconds, slower than the 6-7 s on the cups.
3. Hidden-not-gone: where a joint is hidden and Meta shows a twin instead (pictures 1-8 above), nothing here fixes it without his rub.
4. The limits from the build round stand (three-in-a-column pictures; things that vanish completely behind a twin).
5. Not tested in Chrome by me; no type-check run. The PM tests in the app copy.

## Files
- Live: sam-test/serve.py = serve.before-story-dec5.py + story_patch_dec5.py + story_patch2_dec5.py (serve_fable.py is the same file).
  Steps back: serve.before-dragobj-dec5.py (story only), serve.before-story-dec5.py (as this morning) - see backups/HAND-EDITOR-DEC5-STORY/UNDO.sh.
- Test card app diamond-sam-fable still exists (same code, sleeps when unused). Door 58792 is back on diamond-sam.
- Logs: scratchpad/fdrag (r2.json, r3.json, r2live.json, d1-d6.json, d5zoom.jpg), scratchpad/mf (r3-summary.txt, r3-replays.txt,
  live-summary.txt, live2-summary.txt).
- Card money, all three rounds: roughly 1.5 dollars (estimate from run times).

---

# ROUND 4 (Dec 5, 19:36-19:55) - the grey pictures after a drag on the robot (found by the PM in the app)

**Reproduced** with the app's own log (thin red line on the folded motor, picture 0; box dragged on picture 149), through trackOn + trackFromBox:
before 186 of 186; after the drag 137 found, 38 "not sure" (151-185 and around 100-105), 11 lost (1-8 ...), 61 s.

**Root causes (three, all in how the drag's answer was handled - the card had found the motor on 175 pictures):**
1. The grey on 151-185: the APP's own check "it jumped to something else" (a size change of 2.5x between pictures). On picture 150 the
   top joint is half behind the next leg (305 px against ~600-750), so every later picture was called a jump. Fix: a run with a dragged box
   is marked like a story run (who is who was decided on the card), the app does not apply that check to it.
2. "Lost in between" (around 101-105) and pictures 1-8: the dragged thing was followed once, with no second look, and where it was never
   found next to his own picture its "nothing" replaced the old answer. Fix: the same second look his thing gets; and towards his own
   picture (or another drag) the old answer stands on the pictures where the dragged thing is never found.
3. 61 s: every ask on this clip first searched look-alikes on all 186 pictures (12 s) and then gave up ("not steady", 0.87). Fix: that
   verdict is remembered per clip and picture; not searched again.

**After the fix (same case, app's code):**

| | found | not sure | lost | time |
|---|---|---|---|---|
| before the drag | 186 | 0 | 0 | |
| after ONE drag on 149, round 3 code | 137 | 38 | 11 | 61 s |
| after ONE drag on 149, fixed (test door) | 185 | 0 | 1 (picture 106) | 18.5 s |

Pictures 0-8 keep the old answer (the folded disc next to his mark); 9-185 follow the top joint he dragged the box onto; 150-185: no grey.
Not perfect: on about 6 pictures (104-110), where two legs pass each other, the answer wobbles 60-90 px off the joint and one is lost.
Note: in my replay the old answer sat on the LOWER joint on every picture from 9 on (also on 120), so 9-148 change too - the old and the
new answer are two different joints there, they never agree. If the PM's run really had the top joint on 120, those stay untouched by the rule.

**Regression (test door):** six cups through the app: unchanged (0 wrong without a drag; forced drags 0 right -> wrong or grey; drags
8.5-11 s). knee 0, scoot 1, dig 0 missed. The other 8 clips and the 5 replays were NOT re-run for this round (the change only touches asks
with a dragged box, the remembered verdict, and one flag).

**Live:** deployed to diamond-sam at 19:51 (SAM_IDLE=20, SAM_CARDS=1). Door 58791 not restarted (not needed). Back one step:
sam-test/serve.before-round4-dec5.py.
