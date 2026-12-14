# Fable design: an added drawing follows a 3D turn (Dec 5)

Goal point (Arthur's words, unchanged): "drawings he adds follow the thing in 3D - a hat on a spinning figure turns with it".
Design only. Nothing was programmed. Measured on Arthur's spin clip `bf2a53f8…/12dd5411…` (89 pictures; v1 = clean, v4 = his hat).

## The short answer

Build ONE thing now: **squash across, driven by a spin detector** (free, no AI, a few ms per clip).
Do NOT build mirror-by-facing or hide-behind now: I measured them and they are not reliable enough (numbers below).

Proof picture (today above, design below, pictures 4-43):
`/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/fable3d/preview.jpg`
On the side-on pictures the hat's two ears pull in to the head, in step with the spin; on face-on pictures it is exactly his drawing.

## What the pictures say (measured)

- The head is a ball: its radius stays 41-46 half-pixels on all 89 pictures. Front and back look the same. So the head itself
  never tells the turn, and for a stick figure "facing left or right" cannot be read during a spin (a person can't either).
- The turn shows in the ARMS: the width of his ink in the band just under the head (0.8 to 3.2 head-radii below the head's
  middle, at most 6.5 radii to each side) swings between about 2.9 (side-on) and 8.4 (face-on) head-radii, 30 swings on
  pictures 0-57. One full turn = about 9 pictures.
- The body reader cannot give this: it fits limbs of fixed length (arm 3.4-4.1 on every picture), so it never shows a limb
  getting shorter. Use the ink width, not the 12 places.

## The signal and the three gates (all must hold, else across = 1 = exactly today)

`span[i]` = that band width in head-radii; `ink[i]` = his ink below the head, divided by the head radius.
1. **Swings**: span goes wide-narrow-wide-narrow, each swing >= 2.5 head-radii, neighbours <= 12 pictures apart,
   at least 5 turning points with 2 narrow ones inside. (Arms lowered once: 28ce = no run. Jump 4442, jog, 9a51, a6cb = no run.)
2. **Ink drops at the narrow pictures** (a limb pointing at us gets shorter; a lowered arm does not):
   mean of ink(narrow) / ink(wide neighbours) <= 0.92. Spin clip 0.84. Running clip 7c78 (arms swing, passes gate 1) 1.03 = rejected.
   Arthur's own arm-lowering at pictures 60-71: ink goes UP 141 -> 171 = never squashed.
3. **Deep**: median narrow / median wide <= 0.42. Spin 0.35; running 0.47.

Inside an accepted stretch, from its first wide picture to its last wide picture:
`across = clamp((span - narrow) / (wide - narrow), 0.40, 1)`; everywhere else 1. His own picture and every picture he dragged stay 1
(if his own picture is inside the stretch, divide by its value and cap at 1). Floor 0.40 so the hat never becomes a sliver.
The squash is about the HEAD's middle line: the drawing's own middle moves in by the same factor (do this in the row's dx/dy).

## Where it plugs in

- New pure file `src/lib/multiFrame/spinAcross.ts`: `acrossOf(span[], ink[]) -> number[]` + its test.
- `v1FixVersion.ts` `headPlaces` / `ridePlaces` (hat and on-the-body paths only, where `on.head` is a round head): measure span/ink
  from the head story (headGuide) and his line colour, then add a **6th value** to each row: `[picture, dx, dy, turn, bigger, across]`.
- The 6th value is safe: every reader uses `q[3] ?? 0, q[4] ?? 1`, so old rows and old saved changes read as 1.
  `smoothPlaces` only touches columns 1-4; keep it that way (the across swing is real and fast, never smooth it).
- Two renderers must both take it: the page preview (`V1FixBar.tsx`: Place 4 -> 5 values at ~lines 256-274, 1071, 1125, 1200, 1238,
  1275, 1285, and `applyOwnStep`) and the server `applyFix` (`v1FixVersion.ts` ~line 210: `move.wide`; divide the look-back x by
  `scale * wide`; validation at ~line 107: accept 0.2..1). The 4-pixel blend already there keeps it smooth.
- Another helper is editing these files now: plug in after he is done.

## Tests (pass numbers)

1. Spin clip v1 + his hat: stretch found = pictures 8-57; across <= 0.5 on at least 15 pictures; = 1 on 0-7 and 58-88.
2. Never worse: across = 1 on EVERY picture of 28ce, 4442, 7c78, jog, jog2, 9a51, a6cb and the 11 Multi-Frame clips (0 pictures changed vs today).
3. The other spin clips (86f3 hoop, 8ce7 green figure, one spin each): run before handover; if a single slow turn does not pass gate 1,
   the hat stays as today there (not worse) - say so in the goal table, do not loosen the gates to catch it.
4. In Chrome on the review copy: his hat on the spin clip, played; and a hat on 28ce while the arms go up and down (must not move).

## What NOT to do

- No squash from the figure's or Meta mask's width alone (arms lowering narrows it: 28ce goes 8.0 -> 1.2 with no turn).
- No mirror from the silhouette: on the spinning dog clip (78ec…, 275 pictures) "like itself minus like its mirror" was only
  -0.28..+0.21 on pictures where the dog truly faces the other way, and -0.16..+0.25 where it does not. Not separable. Would flip wrongly.
- No hide-behind for ride-along drawings: flat pictures carry no depth; the squash already tucks the far ear into the head.
- No AI call, no change to the body reader, the tracker or Meta's masks. Gates were set on 2 clips with small margins (0.84 vs 1.03,
  0.35 vs 0.47): they are the honest weak point; test 2 is the guard.
