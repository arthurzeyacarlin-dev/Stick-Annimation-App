**Status 15:50: not programmed and not proven to reach the goal. Start from `BRIEFING_FOR_DAD_FINISH_MULTIFRAME_DEC2.md`.**

# Multi-Frame tracker: FINAL PLAN, CLOSED (Dec 2, 2026, 15:45)

This plan is finished. It is not changed again; only its results get filled in. No AI. No code until Arthur says "program".
Working notes and all measurements: `MULTIFRAME_PLAN_WORKING_NOTES_DEC2.md`.

## The system: one tracker
1. **Read** every picture once, small, in the background.
2. **Window:** it grows round the mark until nothing else on that picture looks like it. The mark rides in the window. A mark on empty paper holds on to the nearest line.
3. **Find** every place that could be it, on every picture, at any turn and size. Never follow.
4. **One story** through the whole clip, smooth, "not there" allowed. New looks are learnt when it turns in 3D.
5. **Readers inside it:** head (round spot + neck, face kept level), body from the head, identical things together (the app's twinTrack).
6. **Drags are facts:** the story is told again in under 0.1 s once the places are found, and saved with the animation.
7. **Two equally good stories = "not sure".**

## Measured (simulation, sampled pictures by eye unless truth is written)
| What | Result |
|---|---|
| Heads, 800 pictures | about 740 right, 16 wrong or missed, about 40 not callable |
| His trampoline eyes | 23 of 24 each |
| Balls, dragon head, dolphin head, tank gun tip | 15 of 15 each |
| Big dog head turning in 3D | 9 right, 6 missed, 0 wrong of 15 |
| His antenna flags (window grown) | 6 of 6 in their shot, not callable after the cut |
| His claw | on a claw on 13 of 15, which claw is not callable |
| His ball, backboard, pole base, neck | 52 right, 8 missed, 0 wrong of 60 |
| Foot he drew | about 6 right, 6 wrong, 3 missed |
| Nunchucks arms | by look 0 right; body from the head about 15 of 24 whole bodies |
| Two men, body from the head | about 20 of 24 |
| Grey backpack figure, body | wrong on most pictures |
| 3 cups by look alone | 237 of 720; app's code: flat right, 3D spin 90 of 360 wrong |
| Drags as facts on one 3D cup | 5 to 8 perfect drags, sometimes more |
| Box, axe | box 11 of 92, axe 46 of 222 |
| Time, memory | things 1 to 8 s, body 9 to 18 s; 230 to 1080 MB |

## What is sure and what is not
- Sure: any picture can be set by a drag, and it stays.
- NOT sure: that it reaches the whole goal (any thing, any animation, never confused, 1 to 2 drags). The numbers above do not show that. Cups, limbs hidden or beside black sticks, and line boxes are the weak ones.

## Building it (test copy only, after "program")
1. Finder, window and story, with the head reader. 2. Body from the head. 3. Drags as facts, saved. 4. Faster and lighter (about 5 s, under 600 MB). 5. Take out the old trackers it beats, and only those. 6. Replay all 16 marks in the real app. 7. Backup and undo, then his app copy.
My estimate: 2 to 3 hours, not one.
**Gate before he sees a link:** at least as good as the old tracker on every one of his marks, and wrong-but-sure close to zero. If it fails the gate, he gets the numbers, not a link.
