# Multi-Frame: why we are stuck, and the way out (Dec 2, 2026, 14:30)

Simulation and thinking only. NOTHING was programmed in the app or the test copy. No AI anywhere.

## 1. Why we are stuck
**Every tracker I built follows PIXELS. Arthur marks PLACES ON A CHARACTER.**
His own marks since this morning (16, from the app's record; picture wayout-6):
- 10 are places on a figure or a line: eyes in a plain black head (3), things he drew on (2 flags, 1 foot), arm (2), neck, lower leg.
- 3 are still things, 2 are things with a look of their own (ball, half ball), 1 is a claw among identical claws.
A plain head has no pixels to follow: the look of his "eye" also fits in 151 to 477 other places of the same picture. A foot that is not drawn yet has no pixels at all. So no pixel follower, old or new, can ever get those.
Second reason: a correction teaches only that ONE mark and is forgotten at the next one. That is "it does not learn".
Third: I proved my plans on things I picked (dragon, tank), not on what he marks.

## 2. What his last test showed (replayed exactly)
- Eyes on the trampoline head: lost the head until he dragged; then squashed the eyes and did not turn them when he flips.
- Foot he drew: the drawing on empty paper was thrown away, only a bit of the leg's end was kept, and it slid up the leg on some pictures.
- Claw: 62 of 186, 110 after his drag. Lower leg: 145 of 186, some on the body.

## 3. The way out: read the WHOLE BODY, once
One figure = 12 joints. On every picture the program looks for the pose that DRAWS this very picture: the bones lie on ink, the ink is explained, bones never get longer, movement is smooth, several whole stories are kept alive. It is the idea that worked for the cups.
Then a mark is not followed at all. It is a PLACE on the body, looked up on every picture.

### Simulated (scripts in diamond-review/backups/mf-tools/pup)
| Test | Result, judged by eye on small sampled pictures |
|---|---|
| Banana clip, joints given on 1 frame | 36 of 36 sampled right: walk, slip, fall, lying |
| Nunchucks clip, joints given on 1 frame | nearly all of 36; frame 96 is bad (not zoomed in on each) |
| Trampoline, joints given on 1 frame | frames 0 to 94 right on all but 1 sampled; the fast flip (about 100 to 116) is WRONG |
| **5 clips it had never seen, NO help at all** | about 110 of 120 sampled whole skeletons right (run, backflip, 2 jumps, beach) |
| His real eyes (trampoline) on the bones | on the head and turned with the neck on 18 of 18 sampled |
| His real neck mark | 18 of 18 sampled |
| His real arm marks (nunchucks) | WRONG: his own frame 97 was misread. His mark itself says where the limb is and must be used |
| Putting a mark on all pictures | 10 to 15 milliseconds |

It starts from 99 poses learnt from the first 3 clips (a list of poses, not AI).

### Honest weak spots (seen)
Left and right arm can swap in a fast run; a leg took the sand line on 3 beach pictures; the fast flip; and it is SLOW now: 5 to 23 s of thinking for 70 to 90 pictures on one core, 18 s for 274, 91 s for the trampoline.
NOT tested: two figures, coloured figures, the grey hollow figure with the backpack (the test was stopped). A simulation is not the app.

## 4. The plan
1. **Read once** when the animation opens, in the background: bones of every figure on every picture.
2. **His mark = a place:** in the head (turned with the neck), on a bone, at the end of a limb. What he draws on empty paper rides on the nearest limb. Never squashed.
3. **His correction fixes the BODY:** "this limb is here". The whole animation is worked out again from it, and every later mark on that animation uses it. Saved with the animation. That is learning.
4. **Not bodies:** still things (works), whole coloured things (works), look-alikes followed together (flat cups work; claws need turning too), the rest by look-alike pictures.
5. **Two stories about equally good = NOT SURE**, never a guess.
6. **Take out** what makes it dumb (below), each only when the new way is at least as good on the exam.

### What should come out of the code
- The chain of recipes that guess what a mark means, each overruling the last (grow, attach, understand, shape, piece).
- Throwing away paint on empty paper. Stretching his shape. Corrections that belong to one mark only.
- The line and limb followers the body reader replaces (limbTrack, labelTrack, graphTrack, inkPart, shapeFollow). Today: 23 files, 6,858 lines, about 12 ways to track.
- Waiting 8 to 20 s for an old tracker to fill gaps.

## 5. The proofs BEFORE any code (simulation only)
1. Two figures, coloured figures, grey and hollow figures.
2. The fast backflip.
3. Left and right never swap (in a walk or run the arm swings with the opposite leg).
4. Speed: about 5 s for a normal clip on this Mac, under 600 MB.
5. His mark corrects his own frame (nunchucks arm).
6. The claw, the antenna, half the ball.
7. All 16 of his marks, then 10 clips never used, every 5th picture looked at BIG, counted right / not sure / wrong.
If a proof fails, the plan changes before a line is written in the app.
