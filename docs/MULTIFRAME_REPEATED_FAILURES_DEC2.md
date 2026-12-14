# Multi-Frame: failures that happened more than 3 times (Nov 28 to Dec 2, 2026)

Counted from dated notes and from multiframe-log.jsonl. Only cases that can be pointed to. There may be more that nobody wrote down.
From the log: 21 different marks by Arthur (Nov 30 to Dec 2); 15 were "found" on fewer than 90% of the pictures, 11 on fewer than 20%. Some of those marks were things that really are on only a few pictures. 11 corrections, 6 refused.

## Tracking
1. **A part that is joined to something of the same colour (9):** torso line refused (Nov 29); boat pole / brown hull (Nov 29-30); dragon tail, 8 ways tried (Nov 30); dog tail (Nov 30); dragon wing (Dec 1); beach arm 2 of 89 (Dec 2); nunchucks arm (Dec 2); half a ball 23 of 153 (Dec 2); pole base (Dec 2).
2. **Marks or changes the wrong thing (9):** stuck on the hoop instead of the ball (Nov 29); figure's arms erased with the dolphin (Nov 29); boat pole smears (Nov 29); pink band on the grass (Nov 29); rider's leg erased on 75 frames (Nov 30); red dash taken instead of the black thing (Nov 30); body line marked instead of the arm (Dec 2); bite out of the head (Dec 2); man's arm coloured with the pole base (Dec 2).
3. **Follows from frame to frame, loses it at a big move, turn or cut, never gets it back (6):** dragon tail from frame 86 (Nov 30); dog tail after 18 (Nov 30); dragon wing after about 5 frames (Dec 1); nunchucks arm 17 of 241, and 11 and 0 in his own test (Dec 2); tank antenna 35 of 348 (Dec 2); tank antenna foot after 31 frames in my simulation (Dec 2).
4. **Thin things lost (6):** torso line, boat pole, bike spokes, dragon wing edge, arms of stick figures, tank antenna.
5. **Corrections do not stick or are refused (5):** his complaints Nov 29 17:48, Nov 30 06:56 and Dec 2 07:32; a short rub-out ignored and then one that wiped good frames (Dec 2 10:23); 6 antenna drags refused (Dec 2 10:56 to 11:05).

## How I (Claude) worked
6. **Built yet another follower instead of one that checks itself (10):** followLook, greyThing/regionThing, shapeFollow, pieceTrack, flowTrack, inkPart, partPlace, limbTrack, labelTrack, graphTrack. An 11th (the "map") was dropped on Dec 1. The same trap would be a 12th.
7. **Fixing one thing broke another (7):** "change memory" 10 times slower, taken back (Nov 29); colour rule broke the dolphin (Nov 29); black-line rule broke rock and dolphin outlines (Nov 29); neighbour-look rule went onto the dog's head (Nov 30); labelTrack broke dragon and dolphin (Dec 2); the joint-tracking bans broke the extra hand (Dec 2); the "whole arm" rule bit the head (Dec 2).
8. **Took "found on N frames" or "Done" as proof (6):** dragon tail "171 of 186" was on the wing (Nov 30); "gone on 76" was the rider's leg (Nov 30); dash "Done", nothing changed (Nov 30); "the arm only exists on 84-100" (Dec 2); a 10-test exam that never touched the brain (Dec 2); the 10:38 report (Dec 2).
9. **Tested my own easy version, not his real use (5):** engine only, not the app (Nov 10); dab in a badge failed in the app (Nov 28); my ellipses instead of his strokes (Dec 2 07:32); no hand test in the app (Dec 2 10:38); antenna detector made by hand for one antenna (Dec 2).
10. **Told him it was finished, or better than it was (4):** partial morning report (Dec 2 06:05); app copy link with a can/can't list, both his tests failed (07:32); the 10:38 report (corrected 10:55); "100% of the goal before a link", then a link while it was not (10:39, he asked for the copy).
11. **Too slow (6):** tank building 82 s (Nov 29); change memory (Nov 29); 5 s rule broken (Nov 30); dolphin 27 s (Nov 30); big things 8 to 17 s (Nov 30); line maps 7 to 14 s (Dec 2). (Put-on was made faster Nov 30 and Dec 2.)
12. **The Mac overloaded during my tests (4 noted):** Nov 14, Nov 15, Nov 23, Nov 29. (Dec 2 10:59: cause not known.)

## Part 2 (editing, later)
13. **Ugly leftovers after a change (7):** dolphin smears, boat pole smears, rider ghost, dolphin outline arcs, white holes in blur, arm stumps, nicks beside the extra hand.

## Root causes behind most of them
- One frame's look decides everything; nothing checks the answer (1, 2, 4, 8).
- Memory of the last frame instead of the whole animation (3).
- A correction is treated as a hint, not as a fact (5).
- No answer key, so "better" was never measured (6, 7, 8, 9, 10).
