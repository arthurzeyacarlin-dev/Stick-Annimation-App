# Fable's design review of the five repeats (Dec 3, 2026, 06:40)

Read only: no code changed, no paid calls. Waits for Oliver's / Arthur's OK before anything is built.
Marked by Fable: MEASURED, READ (in the code), THINK.

**Recommendation first:** stop tuning the body reader. Order: (1) answer key, (2) E scenery rule, (3) A "drawing adds", (4) B "check here" taps, (5) C not for version 1. The whole approach will not reach "any clip, never wrong" in five days. It can reach "ordinary one-figure clips right, and honest where it cannot tell", if the reader is frozen and the rest goes into honesty and one-tap repairs.

| | Root cause | Design | Cheapest proof | Size |
|---|---|---|---|---|
| **D** one clip better, another worse | No truth to measure against. MEASURED: between `base` and `now19` 1,840 of 7,139 pictures (26%) have an arm or leg elsewhere, nobody knows which are better. READ: about 148 hand-set numbers in bodyRead, 84 bodyGuide, 65 bodyPart | Answer key + one rule: the total goes up and no clip loses more than 1 picture. Save the candidate poses, report "right pose among the candidates" and "did the story pick it" separately. One offline page, 12 pictures per clip (444), reading drawn in, only wrong hands and feet dragged; 40 to 60 min once | Score base, now9, now19: must rank as the by-eye notes did | 4-5 h |
| **E** drawn on scenery drifts | READ: everything not head or body goes to lookGuide, which searches the whole picture by look at any turn and size and knows no camera. MEASURED on the mat: camera still on 0 to 92, yet the line sits at five places (962 to 1180 px), 56 of 95 pictures off, also on the X-ray 144 | Mark on scenery = his place + the camera's slide, no search; a picture whose scenery does not fit = not there. lookGuide only for moving things | Within 8 px of Fable's slide on every picture | 4-6 h |
| **A** add or recolour | READ: guessed from the pixels under the stroke (V1FixBar:665, meansAdd:56-79, about 15 thresholds). It can't know the hat is his own | Drawing always adds. Recolour only when the stroke lies along a limb the body reader has read, or by the button | The saved 27+14+11 cases: only "scribble over a whole object" may flip | 3-4 h |
| **B** which limb is which | READ: two arms are the same line; names come from smoothness only. Where limbs coincide the name is not in the picture. MEASURED: few such places, median 2 for arms and 2 for legs per clip, worst 10 | Keep the story, mark those places "check here"; one tap "other arm from here" | With the key: 90% of swaps within 3 pictures of a mark | 6-8 h |
| **C** what is him | READ: about ten cues stacked in linesOf, offFloor, goesOn, each for one clip | Take the slid scenery out first, unknown = him, delete per-clip cues | with the key | 10-12 h, NOT for V1 |

**Overall (THINK):** per-picture poses plus one story is a sound design and right on most ordinary clips. Horse, dragon, bike, blurred fighters and the crash won't close in five days by hand-set costs: there say "couldn't make it out, left alone". No AI call helps for A or B: it sees the same lines.

## PM check of two points (06:41)
- **The camera's slide:** my own measure in `bodyGuide` (`slid`) agrees with Fable's within 8 px on only **175 of 195** pictures of the trampoline clip. Wrong: 94, 96, 97, 99 to 102, 145 to 156 (0 instead of up to -484). So E can't be built on it as it is: first a slide that passes on every picture (Fable's bottom-strip estimate does here), then the body reader gets the better one too.
- **Caveat confirmed:** 4 of the saved readings (75cd, 7f92, 894c, aeb3) are copied files, not part of the 37-clip exam. Other clips with "0 change" were really re-run.

## PM's view
I agree with the order. Two notes: (1) the key: I pre-check all pictures, a person only fixes what I can't call; (2) B's "check here" is a new thing on the screen, so decide it after the key says how many swaps are left.
