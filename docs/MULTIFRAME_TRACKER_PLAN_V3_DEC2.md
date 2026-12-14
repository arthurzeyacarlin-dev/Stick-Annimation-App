# THE BEST TRACKER (plan v3, Dec 2, 2026, 12:33). Tracking only. Replaces v1 and v2. Nothing programmed.

Job: the blue box sits on the thing he marked. 2D, 3D, moving a lot, gone and back. No AI, about 5 s, no reboot, never the hand when he marked the head.

## The new core idea: JUMP BETWEEN PICTURES THAT LOOK ALIKE
Old trackers go picture to picture in time; one bad moment ruins the rest. Now every picture is linked to its neighbours AND to pictures elsewhere in the clip that look alike. The mark travels over the safest links. Every link is checked backwards. Three separate routes must agree, or it says NOT SURE.

## Tested
12 hard things on tank / dog / dragon, one mark each, 1,788 pictures (my marks):
| Tracker | says sure | by eye on the sampled pictures (18 a thing) |
|---|---|---|
| App today | 640 | giant circle 298 times; dragon head turns into tail |
| OpenCV motion in time order | 465 | loses dog parts and turns |
| My point tracker | 388 | loses most |
| Jump, round 1 | 1436 | dragon and rider heads and horns right; tank parts often sure but WRONG |
| Jump, round 2 (3 routes agree) | 960 | dragon head, horns, rider's head right on all 18; ear, collar, top gun mostly right; WRONG: wheel on about 5 of 8, dragon tail tip on 1 or more; a few dog ears doubtful; muzzle, headlight, dog tail tip and paw mostly "not sure" |

His real marks (round 3):
| Mark | Jump | App today (its own count) |
|---|---|---|
| Pole base, floor line (still) | 154/154, 154/154 | 84, 126 |
| Backboard square (still) | 145/154 | 153 |
| Neck | 117/274, right on samples up to 128, then not sure | 271 |
| Whole ball | 35/154 | 153 |
| Half ball | 28/154 | 23 |
| Nunchucks arm | 14/241 | 11 (his test), line brain 179 with wrong ones |
| Antenna | 138/349, but on the mountain beside it: WRONG | 35 |
Cups: easy 1200/1200, fast 720/720, crazy fast 153/720. The better version was stopped after 12 minutes: too slow, no result. 3D cups NOT tested.

## The tracker: specialists + one judge
1. **Read once**, when the animation is made or opened, in the background, saved on disk: cuts, still parts, whole coloured things, lines, look-alike links with motion.
2. **What did he mark?** still / whole coloured thing / part of something with texture / line part / one of several look-alikes.
3. **Specialists each give their answer on every picture:** still check; today's colour tracker (fast whole things); jump links (textured parts, 3D, gone and back); line brain (ONLY on pure line drawings: that stops the giant circle); look-alikes followed together (cups).
4. **The judge** picks the best story over the whole clip, with "not there" as a choice. It throws out any answer whose size, colours or place on its owner do not fit (head is not tail). No agreement = NOT SURE, never a guess.
5. **His correction = a new starting point** on the map. Never refused.

## Speed and safety (measured in a Python test, one thing at a time)
- Per mark, after the reading: 0.1 to 1.3 s.
- Reading + map: 14 to 40 s per animation. NOT 5 s. So it must be ready before he marks; first-time 5 s is the big open job (4 helpers, smaller pictures, nearest pictures first).
- Memory: motion stored 8 times smaller after round 2 (about 2 GB before); whole test still peaked at 1.5 GB. Limit for the app: 600 MB, checked in the exam.

## Order (on his word "program"), each step must pass by eye
1. Exam: cups and other clips drawn by code (exact truth), his real marks, the 12 things. Score right / not sure / WRONG.
2. Take out the giant circle. 3. Still things. 4. Reading once, fast and small. 5. Jump links. 6. The judge. 7. Cups and arms that cross. 8. Corrections. 9. Clips never used before.
The motion part comes from OpenCV (no AI); its licence and how to put it in the app must be checked first.

## Not solved yet
Thin fast lines on paper (arm, antenna), crazy-fast look-alikes, small parts that turn away and come back from another side (wheel), first-time 5 s. Two things that look the same and hide at the same moment need one mark from him.

## Added 12:42 (plan v4 = v3 + this)
Cups, new fast version (mf-tools/cups3.py: peel the cups front to back, then one story over the clip). ONE clip per level, drawn by code, all 3 cups given on frame 0:
fast 240/240, crazy fast 240/240 (older version 153/720 over 3 clips), 3D spin 193/240, 3D spin + fast 178/240. About 7 to 8 s a clip. More clips were started and stopped by Arthur: no result.
So look-alikes = this version. Still open: 3D spin, 5 s, more clips, real AI videos.
Verdict: yes to programming this plan step by step, each step checked by eye before the next. NOT a promise of 100% on anything. Disk must be freed first.

# BUILT AND INSTALLED IN THE APP COPY (Dec 2, 13:23, 36 minutes)
New: src/lib/multiFrame/jumpTrack.ts (jump links, still test, "what did he mark"), twinTrack.ts (look-alikes followed together), the judge in trackServer.ts, read-ahead (V1FixBar -> core -> readPicturesAhead). Own code, no OpenCV, no AI. Undo: diamond-review/backups/HAND-EDITOR-DEC2-BEFORE-JUMP/UNDO.sh
Exam (mf-tools/exam.ts, cupsapp.ts, teach.ts, boxes.ts), picture multiframe-tracker-11-BUILT-dec2.jpg. 18 sampled pictures a thing were looked at, not every picture.
- Right on every sampled green: dragon head + horns + rider's head 149/149; ball 154/154; neck 272/274; base, floor 154/154; backboard 146/154; dragon tail 129/149; ear 64, collar 85, muzzle 33, headlight 36, wheel 32, top gun 42 of 149. Grey = left alone.
- Weak: dog tail tip + paw 1/149; half ball 31/154; antenna 7/349; nunchucks arm 179/241 as before (old line brain, some wrong).
- Cups (code-drawn, 120 pictures, 3 cups each marked): easy 354 right 0 wrong, fast 299 / 1, crazy 353 / 2, 3D spin 158 right 112 not sure 90 WRONG (of 360). Old tracker: right 77, 82, 53, 56.
- His 5 drags that had been refused: all held, but the box may sit beside the antenna.
- Speed: read ahead 5 to 9 s for about 150 pictures, 10 s for 274, 15 to 23 s for 349 (once, when Multi-Frame turns on); then first boxes 0.1 to 1 s, neck 10 s (old line tracker), dog parts 8 to 15 s, cups about 5 s a mark. Memory of the test process about 0.5 to 0.9 GB.
NOT done: no click-through in the app (signed out), no full type check (too heavy next to the dev server), no 3D-spin fix, editing with these masks not checked.
