# Multi-Frame, part 1: THE TRACKER (plan, Dec 2, 2026, 11:45)

The goal is unchanged. Arthur split it in two: **1. track, 2. edit**. This plan is only part 1. Nothing is programmed in the app; programming starts on his word "program".

**Part 1 done means:** he marks anything on one frame (colour, erase, draw). The tracker shows where that thing is on every frame, or that it is not there. 2D or 3D, a few frames or all, half of a thing or the whole. Fast, no lag, no AI.

## What his own test showed (Dec 2, app log)
| His mark | App today | Why |
|---|---|---|
| Whole basketball | 153/153 | A whole coloured thing works. Keep it. |
| Small rub on half the ball | 23/153 | A part is looked for as if it were a thing of its own |
| Backboard square | 153/153 | fine |
| Pole base (never moves) | 84/153, then 65 after a correction, man's arm turned red | Never asks "is it still?"; black lines touch, so it walked along the ink to the man |
| Floor line (never moves) | 126/153, "moved" up to 418 px | same |
| Neck | 271/273 | (found count only; not checked by eye) |
| Tank antenna (3 scenes, 3D) | 35/348, 6 corrections refused | follows step by step; a correction that matches nothing is thrown away |

Cause: trackOn() picks ONE of five trackers from his frame alone, and nothing checks the answer.

## The tracker
1. **Read the animation once**, when Multi-Frame is opened: scene cuts, what stays still, the coloured pieces, the lines. Marks are then quick.
2. **Is it still?** Same place on every frame of the scene. Something in front = "covered", never "moved". Per stretch of frames, because things rest and then move.
3. **What is it?** A whole thing / a part of a thing / a line / something he drew on. Remember: its look, its shape, WHAT IT STANDS ON or belongs to, and what is BESIDE it.
4. **Whole first, then the part inside it** (ball, then the half; head, then the eyes; body, then the arm).
5. **Recognise it on every frame by itself**, not by following from the last frame. So a cut, a hiding or a turn does not lose it for good.
6. **One story for the whole animation**: all places on all frames compared at once on ONE scale, with "not there" as an answer.
7. **It checks itself**: SURE / NOT THERE / NOT SURE. A wrong answer is the worst answer; not sure is shown, never hidden.
8. **His corrections are facts.** Never refused. His mark becomes a new example of how the thing looks, and the story is worked out again.

Whole coloured things keep today's tracker until the new one beats it on the exam (no regression).

## Simulations (scripts in diamond-review/backups/mf-tools)
| Idea | Result | Honest note |
|---|---|---|
| Is it still? | base 154/154, floor 154/154, backboard 146/154 (8 frames differ; not looked at why). Ball, neck, antenna correctly "moves" | camera moves not tested |
| Whole ball first | 154/154, read + work 1.6 s | found by its orange colour |
| Half inside the ball | sure on 63/154 | in fast spins the AI redraws the ball's lines, so there may be no right answer |
| Ride on the turret | 128/140 in scene 1, "no" after the cut | turret spot picked by hand; antenna sways on its own |
| Follow one mark through the 3D turn | right for about 31 frames, then lost | its self-check flagged it at frame 317, where it went wrong |
| Recognise by shape + stands on + beside (one mark on frame 0) | 42 sampled frames by eye: 31 right, 6 right "not there", 5 missed (one is his own frame), 0 wrong. App today 35/348 | made and tuned by hand for THIS antenna; tank colour spot picked by hand; only 42 of 349 looked at; often only part of its length |

So: the ideas work on his clips one by one. One tracker doing all of it, for anything, is NOT proven yet.

## What can stay hard without AI
- Two identical black arms after they cross or the figure turns. It must say NOT SURE there, and one correction settles it.
- The exact half of a fast spinning ball.
- A thing seen from a side it was never seen from, if its shape changes too. One mark in that scene teaches it.
(Fable 5.2 reviewed the idea, thought only: still things first; one scale, not five trackers; corrections must become candidates; it expected the antenna after the cut to be impossible - the simulation found it on most sampled frames there.)

## Order of building (test copy; app copy only when a step passes)
0. **The answer key**: his real strokes (the 7 above, nunchucks, beach arm, extra hand; the last two must be rebuilt), right places checked BY EYE. Score: right / not sure / wrong. The old 10-test exam is gone and never tested the brain.
1. Read once + still things + covered. Must pass: base, floor, backboard; nothing on the man.
2. Corrections never refused. Must pass: his 6 refused antenna corrections.
3. Whole first, part inside. Must pass: half ball, eyes, neck.
4. Recognise on every frame + one story + self-check. Must pass: antenna in all 3 scenes.
5. Arms that cross. Must pass: nunchucks with 0 wrong frames; not sure allowed, then 1-2 corrections.
6. Clips never used while building. Only this shows it works for "anything".
Speed: reading 349 frames took 4 to 7 s here, so it must happen when Multi-Frame opens; thinking took 0.3 to 1.8 s.
