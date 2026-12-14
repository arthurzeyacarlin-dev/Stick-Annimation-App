# Multi-Frame: ONE TRACKER FOR EVERYTHING (Dec 2, 2026, 15:24)

Arthur 15:15: it has to work for any animation, 2D and 3D, know when the thing is there and when not, be fast, no lag. No programming until the plan gets to the goal. No AI.

## The rule
**Do not follow. FIND it on every picture, then pick the ONE STORY that fits the whole animation.**
Old trackers followed from picture to picture: one bad picture and everything after it was lost. Finding has no "after".

## The tracker, one machine, same steps for any mark
1. **Read** every picture once, small.
2. **Understand the mark:** what it looks like (colours, shape, size) and what it sits on. Eyes sit in a head, a hand sits on an arm. The mark rides on that.
3. **Find** every place on every picture that could be it, at any turn and size.
4. **One story** through all pictures: smooth in place, turn and size, and "not there" is allowed.
5. **Learn new looks by itself** when it turns slowly in 3D.
6. **Look-alikes** (cups, two identical men, claws): all of them followed together, each place used once.
7. **His drag** = a fixed place plus a new look. The story is told again around it, and it is saved for the next mark.
8. **Two stories equally good = "not sure"**, never a guess.

## Measured today (simulation, small pictures, judged by eye, marks chosen by me, no drags)
| What | Right | Wrong | Missed / not callable | Time |
|---|---|---|---|---|
| 50 heads, 800 pictures | about 740 | 16 wrong or missed | about 40 not callable | 0.3 to 3.4 s |
| 12 things, 180 pictures | 120 | 7 | 53 missed | 1.3 to 5.3 s, one core |
| 3D and flat cups by look alone, 720 pictures | 237 | almost all the rest | | 1 to 2 s |

Full marks in the 12 things: dragon head 15/15, dolphin head 15/15, tank gun tip 15/15. Bad: basketballs 2/15 each, axe 3/15, spinning blue ball 4/15 (too strict, it says "none").
Not judged by eye: the first 8 things with the newer version (box found on 1 of 92 pictures, big dog head 4 of 275).
Memory went up to 690 MB with one process for many things; the target is under 600.

## What is still open, in this order. All of it is proven in simulation BEFORE any code
1. Small turning things (balls, axe, box): looser on thin lines, strict on colour and size.
2. Big 3D turns (dog head): needs more looks, learnt picture by picture.
3. Arms, legs, hands: bones started from the right head (bones alone passed 4 of 10 new animations).
4. Cups and identical men: look alone fails, so followed together. The app's code has the flat cups right, the 3D spin 90 of 360 wrong.
5. Drags, "not sure", and all 16 of his own marks, looked at big.

Pass line before "program": his 16 marks, the 52 animations, the cups flat and 3D; wrong-but-sure close to zero; at most 2 drags; about 5 s; under 600 MB.

## Honest limit
"Never confused, in any scenario" cannot be promised. If two things look the same and one is hidden, the pictures do not always hold the answer. There the tracker has to say "not sure".

## Update 15:33 (simulation, judged by eye on sampled pictures)
- Looser limit when nothing else in the clip looks like the thing (`find2.mjs`): basketballs 2/15 -> 15/15 each. Dog head 9 right, 6 missed, 0 wrong. Box still found on 11 of 92, axe on 46 of 222.
- His own marks: pass = whole ball, backboard square, pole base, neck (52 right, 8 missed, 0 wrong of 60), eyes #25 #26. Fail = both nunchucks arms, both antenna flags, the foot he drew. Not callable = half ball, claw, lower leg, #13 eyes (two men). Not tested = floor line.
- Body from the head (`body3.mjs`): two men with nunchucks about half -> about 20 of 24. Nunchucks clip about 15 of 24. Grey figure with backpack still wrong on most pictures, also with his mark as a fact spread outwards.
- Cups followed together, my new version (`cups2.mjs`): best 212 of 360 flat, 122 of 360 in the 3D spin. DROPPED, worse than the code already in the app (flat right, 3D 90 of 360 wrong).
- Time: things 1 to 8 s on one core; body 9 to 18 s; memory 735 to 1080 MB for the body. Over target.

Not ready to program. Open: limbs behind things or beside black sticks, a drawing on empty paper (flags, foot), the 3D cups, body speed and memory.

## Update 15:36: the drags, measured with the new way (simulation, `drags2.mjs`, exact truth, perfect drags in the middle of the worst stretch)
- One cup followed by find + one story, his drags as facts, 120 pictures. Working out the story again after a drag takes 5 to 70 ms (the finding is done once before).
- 3D spin, steadiness 3: cup 0 = 34 right with no drag, 119 after 8. Cup 1 = 19, 82 after 8 (98 after 7). Cup 2 = 63, 120 after 8. Steadiness 6: cup 2 = 120 after 5 drags, cups 0 and 1 worse (109 and 95 after 8).
- Flat: two easy cups 120 after 4, the third easy cup 101 after 8; fast shuffle not finished after 8 (62 to 107).
- So drags are instant and mostly move it forward, but 1 to 2 drags is NOT enough on identical cups. Following all 3 together is still needed (the app's flat-cup code does that).

### The system (project manager's decision)
One tracker: find on every picture -> one story -> drags as facts. Special readers inside it: head, body, look-alikes together. One pass line, above. No code before it passes.
