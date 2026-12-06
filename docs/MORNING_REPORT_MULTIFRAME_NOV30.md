# Morning report: Multi-Frame (night of Nov 29)

## Did I reach your goal? **No.**

Your two real tests from last night now work better, and one of them works fully. But "any animation, always works, box in 5 seconds" is not true yet, so the answer is **No**.

## What I found first

I looked at the two tests you ran last night (on your disk, nothing changed there):

1. **Dolphin: "take the dolphin away."** It took away only bits of it, erased the stick figure's arms, and smeared the rest.
2. **Beach boat: the front pole.** Diagonal smears on every frame.

There were two causes:
- A **grey** thing, like the dolphin, never got the colour way. The app treated it like stick-figure lines.
- Taking something away **filled the hole by smearing** the colours next to it.

## What is better now (tested on your real animations, through the app's real code, offline)

| Test | Before | Now |
|---|---|---|
| Dolphin taken away (201 frames) | smeared, half there, figure's arms gone | **gone on all 201 frames, both stick figures whole, no smears** |
| Rock on the bike taken away | a bit left on frame 60 | **gone from frame 40 to the end; frames before it rolls in are untouched** |
| Bike wheel recoloured | worked | still works (same) |
| Dragon recoloured, careful brush | worked | still works (same) |
| Taking things away, any coloured thing | streaky smears | **smooth fill, no streaks** |

How the new way works (the "piece map"):
- Every frame is cut into its flat-colour pieces.
- The thing is the pieces your stroke covers.
- They are followed from frame to frame.
- What's behind the thing is taken from frames where that spot is actually seen.

No AI and no money.

Proof pictures (top row = the AI's frames, bottom row = after Multi-Frame):
- `docs/multiframe-dolphin-removed-piece-map-nov29.png`
- `docs/multiframe-rock-removed-piece-map-nov29.png`
- `docs/multiframe-bike-wheel-still-works-nov29.png`

## What is still wrong (honest list)

1. **Boat pole.** A thin part the same colour as the boat (the pole on the brown boat) is still only partly caught.
2. **Dragon with a messy brush.** If your brush spills past the dragon onto the grass, a faint pink band shows on the far grass strip on the first frames. With a careful brush it's clean.
3. **Speed.**
   - The blue box takes **6.4 s** for the big dolphin (goal: 5 s or less). It was 13 s earlier in the night. The dragon takes 3.5 s.
   - Putting the change on all frames takes **about 20 s** for the dolphin (it was 37 s) and **about 33 s** for the dragon.
4. **Small leftovers.** A faint thin outline line under the dolphin on a few of its lying-down frames.
5. **Not tested in the app on a grey thing.** I tested in the real app copy on my own beach project: Multi-Frame found the thing on 89 of 89 frames in 1.8 s, with no errors. But that's a coloured thing. Your dolphin and boat are in your account, so I didn't touch them.

## What did NOT change

- H3, Sonnet and the AI editing system: not touched.
- Only Multi-Frame's own files changed. I checked file by file.
- Nothing is committed or pushed. No money was spent.
- The app copy is running at http://127.0.0.1:58696/

## Try it

Open your dolphin animation and turn on Multi-Frame. Rub the dolphin out with the Eraser on one frame and press the button to put it on the frames.

## Next step, if you say go

Fix the 4 open points above in this order:
1. The pole (thin parts).
2. The messy-brush band.
3. Speed (box under 5 s, putting it on under 10 s).
4. The leftovers.

Each fix is measured on your same tests before and after, and kept only if nothing gets worse.

---

# Update, Nov 30 morning (05:53 to 06:38)

## Did I reach your goal? **No, not for every animation yet.** But what you can see got clearly better and nothing that worked broke.

## Why your app copy did not work this morning
The desktop app had switched the app copy off overnight. It is running again: http://127.0.0.1:58696/

## The real root cause I found and fixed
On your OWN frame, Multi-Frame could not see the thing properly. H3's frames are soft video: a brown pole fades into the orange sky in tiny steps, so the "piece cutter" glued pole + sky into one piece. Now pieces only join when they are the same COLOUR (a light and dark grey dolphin stays one piece; brown pole and orange sky never join).

## What changed (all free pixel math, no AI)
| | Before this morning | Now |
|---|---|---|
| Boat pole taken away | found on 19 of 242 frames, smeared | **found on 242 of 242**, pole gone, sky and sea filled in (faint shadow + a few specks left at the bow) |
| Dolphin taken away | gone, faint grey outline arcs left | **gone on all 201, the arcs are gone too** |
| You drag a drifting blue box onto the thing | the piece map ignored your drag | **it learns from your drag**: finds the thing under your box (any pose), follows it from there to the frames around it, and the change goes there (tested: box 25 px off on frame 120 -> it snapped onto the dolphin, 41 frames re-followed in 3.4 s, all clean) |
| The fill behind a removed thing | copied the thing's own edge colours (stripes, mud) | **only copies the background around it** (the sky, the sea) |
| Red rider sitting ON the dolphin | erased with it | **mostly kept** (legs stay; on one frame his body still goes) |
| Bike rock, bike wheel, dragon (careful and messy) | worked | same, no worse |

## Still not right (honest list)
1. Messy-brush dragon: faint pink band on far grass on first frames (unchanged).
2. Rock: a faint grey outline of the rock stays (was there before too).
3. Red rider: on the frame where he sits deepest on the dolphin, his body is still erased.
4. Speed: blue box 7-9 s for big things (goal 5 s); putting it on: dolphin ~30 s, dragon ~35 s, boat 14 s.
5. Not yet run by me in the app on YOUR dolphin/boat projects (your account) - only offline through the app's real code. The app compiles the new code with no errors.

Tests: 51 of 51 pass. Types clean. Nothing committed. H3, Sonnet and the AI editing system untouched.
Backup: diamond-review/backups/HAND-EDITOR-NOV30-0637-cutter-fill-correction.patch

---

# Update 2, Nov 30 08:04: Multi-Frame has a new brain

Multi-Frame no longer guesses by looks. It **watches the thing move**: your stroke is carried pixel by pixel from frame to frame, and it remembers what the thing is made of from your frame and from every box you drag.

| | This morning | Now |
|---|---|---|
| First blue boxes (around your frame) | 7-9 s | **0.5 to 2.2 s** |
| All boxes: boat / rock / dolphin / dragon | 8.5 / 5 / 7.5 / 15 s | **2.1 / 2.4 / 3.5 / 7.6 s** |
| Dragon in front of green bushes | old colour way, pink band with a messy brush | brain: no bush, no band, wings followed, careful and messy brush the same |
| Boat pole | faint shadow, cap left | gone with its cap, sky and sea filled |
| Dolphin | arcs and specks | clean on every frame |
| You drag the box (40 px off on purpose) | ignored | snaps to the thing, 61 frames re-followed in 1.7 s |
| Quick scribble on a thing | found on 44 of 89 frames | found on 89 of 89, box tight on the thing |
| Click another frame while it is finding | stuck on "Finding..." for ever | carries on by itself |

Checked in the real app copy (my test beach): scribble on the sun -> found on all 89 frames -> sun black on every frame, nothing else touched. 51 of 51 tests pass. Nothing committed. H3, Sonnet, the AI editing system untouched.

Still open: the dragon's whole animation takes 7.6 s (its first boxes 2 s); putting a change on takes 15-30 s; strokes on black stick-figure lines still use the older line way; not run by me on your own projects.

Proof picture: `docs/multiframe-brain-dolphin-dragon-boat-nov30.png`
