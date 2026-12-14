# Multi-Frame: ready for your review (Dec 6, 16:15)

The goal is not reached yet. This round is real progress, and nothing that worked before got worse (proof at the bottom).

## New since your 13:13 review (all tested by me in the app copy, 127.0.0.1:58696)
1. **Depth: a drawing on his body hides when something passes in front.** Red dot on the boxer's hip: shown on frames 0-108,
   hidden behind the glove on 112-144 (checked frame by frame). One frame early: 109 hides it before the glove arrives (being fixed).
   On your basketball replay the knee no longer disappears on frames where it should show.
2. **Recolour a black thing:** the stick figure's black head -> red: found on 208 of 208, red on all 208 saved pictures, the same size
   on every one (no flashing), no black rim round it.
3. **Undo** after a Multi-Frame change: the frames go back exactly as they were.
4. **"Found on N" is true** (it said every frame, and it was every frame).
5. **The app copy no longer restarts itself** (it used to every ~20 minutes): 30 minutes watched, no restart, memory steady.
6. **Free to the user, money safe:** each edit uses the free daily allowance, never credits. The builders' extra test allowance
   (+1,000) is removed, so the test account ("MF") now shows its real free-trial numbers (30 a day). It already used most of
   today's 30 in tests, so it may say "No changes left today" - use your own account for the review.

## Found in my test, not fixed yet
- **Meta sometimes grows to a bigger part.** Red on a hammer's head: Meta picked the head on your frame, but on 55 of 208 frames it
  took head + handle, and on a few only the handle. The colouring follows Meta exactly, so the fix is in Meta's follow.
  NOT caused by today's change (checked: the pick is the same with and without it); it is how Meta followed before too. Cause found:
  on one frame (49) Meta offers no "head only" answer, and every frame after that is followed from it. A first fix (pick by size) took
  the handle instead of the head on some frames, so it was thrown away. Next: keep the head in Meta's own memory.
- **Cost per edit - fixed in part (16:16):** a drawing riding on the body cost 2-3 free changes. Cause: the pictures Meta needs were
  made inside the counted time. Now they are made ahead, in the background, when Multi-Frame turns on. Measured: boxing 2 -> 1 change,
  basketball 2 -> 1; with something in front 3 -> 2 (getting that to 1 needs Meta to follow both in one run - next step).
- The step-2 text once said "on 103 of 145" while the result was 109 (being fixed with the frame-109 one).
- Recolour rim on thick black outlines: NOT saved. The fix keeps the yellow glove clean (0 px outside, was 24), but on 2 test pictures
  it was 1-4 px worse, so by the no-regression rule it stays out. A version without that fault is built and goes next.
  Your basketball's rim is found: the ball's own thin dark-brown outline is kept in some places and coloured in others (that is also
  the flash). Its fix needs a thickness test first, so it does not harm thick drawn lines.

## Not Multi-Frame - needs your OK to touch
- **Redo jumps to frame 1** (drawing part of the app).
- **A copied project can lose earlier AI edits:** my test project was a copy whose server copy had only the first version, so a
  Multi-Frame change was built from the plain clip and the page's earlier edits (red head, green handle) went away. Your own projects
  (not copies) keep every edit.

## Proof nothing got worse
- Saved test pictures from the card (the "guard": 5 clips + 2 loops): IDENTICAL after the depth save (16:03) and again on the
  final code at 16:23 (only the old baseline from before today's card change differs, as on every run since).
- Multi-Frame turned on in the app with the cost fix: no errors.
- Plain recolour / take-off: 942 put pictures byte-identical to before.
- Multi-Frame unit tests: 130 of 130 pass. Type check: no errors.
- Each new part has an off switch that restores today's 15:35 behaviour (MF_OWN=off, MF_RIDE=off, MF_DEPTH=off).
- Nothing committed or pushed; the live site is untouched.
