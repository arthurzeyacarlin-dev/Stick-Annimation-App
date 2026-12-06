# Tracker plan v2 (Dec 2, 2026, 12:21). Replaces MULTIFRAME_TRACKER_PLAN_DEC2.md. Nothing programmed.

## Yes or no?
**No**, not to "100% on literally anything, no AI, from one mark". Four no-AI ways were tried on real 3D and none came close. A yes today would be a guess.

## 3D exam: 12 things, 3 clips, 149 pictures each (1,788), one mark each (my marks, not Arthur's strokes)
| Way | Says sure | By eye (18 sampled pictures a thing) |
|---|---|---|
| App today | 640 | 298 of these are a giant circle over the tank (headlight, wheel). Dragon head turns into the tail. Dragon tail tip right. |
| OpenCV DIS motion + back check | 465 | good while in view; dog parts and turns lost |
| My general points + looks | 388 | mostly right where sure; 2 sampled wrong |
| One mark chained through the tank turn | about 31 pictures | its own check flagged where it went wrong |
Some "not sure" is right: the thing is hidden. How many was not counted.

## Arthur's cup test (3 identical cups, drawn by code, exact truth)
Easy 1200/1200. Fast 720/720. Crazy fast 153/720 (first version). Improved version, levels 3 to 7 with 3D spins: running, not known. 15 to 33 s a clip: too slow. The tracker was given all 3 cups on frame 0 and a plain background. Not an AI-made video.

## Existing systems to copy
- No AI: OpenCV motion (tested above). Network flow over the whole clip (Zhang 2008) and Globally Optimal Toon Tracking (2016): made for cartoon recolouring; only the abstract was read, no code seen. Roto Brush 1 / SnapCut: carries a cutout frame to frame.
- The highest-scoring published trackers use AI. Arthur ruled AI out, so they are not part of this plan. A guide to SAM 2 also lists look-alike neighbours, thin things and cuts as weak spots.

## The plan
1. **Exam first, exact truth.** Clips drawn by code (cups, ball under a cup, turning 3D things, crossing arms, half things, come and go) + his real strokes + the 12 above, marked by eye. Score right / not sure / WRONG. Today's app is measured first.
2. **Never sure and wrong.** Every answer is checked (size, colours, what it belongs to, back to his frame). First job: the giant circle, put in by the line brain on Dec 2.
3. **Still things** first (base and floor 154/154 in simulation).
4. **Look-alikes followed together**, several whole stories kept alive (the cups).
5. **Whole first, then part; one answer over the whole clip (network flow).**
6. **His marks are facts**, never refused.
Each step ships only if WRONG goes down and nothing right is lost. Keep what works today (whole coloured things, dragon tail tip).

## Expected, not proven
Still things, whole things, look-alikes at normal speed: good. Small parts on a turning 3D thing: many "not sure", so many marks. Not known how many.
