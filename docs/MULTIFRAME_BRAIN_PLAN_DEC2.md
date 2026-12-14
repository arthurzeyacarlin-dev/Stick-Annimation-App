# Multi-Frame brain plan (Dec 2, 2026)

Plan only. Nothing here is programmed in the app. Programming starts only when Arthur says "program".

## The goal (Arthur's, unchanged)

Edit one frame and the same thing changes on every frame that has it. Multi-Frame knows where the thing is, and when it is and is not there. It understands the edit from what Arthur did (recolour, glow, remove, add, bigger, longer, see-through). Only that thing changes. It is fast (5 s to learn, 5 s to edit all frames, 10 s tops), looks good, can be edited again, learns from corrections, is free, uses no AI, and works for any animation.

## Why every version so far failed

All of them follow the thing one step at a time: his frame, then the next frame, then the next. At the first big change (fast move, blur, a turn) the thing is lost, and it never comes back.

Proof on his nunchucks clip: the arm he rubbed on frame 97 is on almost all 241 frames. The step-by-step followers found it on 17 (in his own test: 11 and 0).

## The brain: five parts

### 1. See every frame by itself (once per animation)

When Multi-Frame is turned on, every frame is read on its own and turned into a map. The map is kept, so later edits do not read the frames again.

- Coloured things: each patch of one colour, where it is, how big, what it touches. (This part exists already.)
- Line drawings, and the shape of each coloured thing: a line map. Every place where lines meet, every line end, and the lines between them.
- The body's trunk: the way from the biggest part (the head of a stick figure, the body of an animal) to the farthest end.
- Blur: each grey smear and which line it hangs on.

### 2. Understand his mark as an address

His stroke on his frame is turned into an address that does not depend on where the thing is on the screen:

- a whole coloured thing: "this colour piece"; or
- a part of something: "this branch of this body, leaving the trunk here, from this far to this far along it".

What he did (paint a colour, rub out, draw something on) says which edit it is. This part exists already.

### 3. Find it on all frames at once

For every frame the brain lists every place the thing could be (every way along the lines that fits the address, every colour piece that fits) and also "not there". Then it picks one answer per frame so that the whole animation makes the best story:

- the answer fits the address;
- the thing moves little between neighbouring frames;
- the body's trunk can never be picked as a branch;
- his branch and its twin (the other arm) are followed as a pair and can never be the same branch.

Because "not there" is a choice on every frame, a thing that is hidden or blurred for a while is simply picked up again when it is back.

### 4. Learn from his corrections (pins)

Every correction (he drags the box, paints more, rubs something out, says "not here") becomes a pin on that frame. Part 3 runs again with the pin fixed. Pins are never thrown away, so the same mistake cannot come back.

### 5. Change only its pixels

On each frame, every bit of ink belongs to the nearest line of the map. The thing's pixels are the ink of its stretch of line, plus the blur hanging on it. Where another line crosses it, that crossing stays whole. Then the painter (exists already) does the edit: recolour with soft edges kept, remove and show what is behind, see-through, bigger, longer, or an added drawing carried along.

## Proof, step by step

| Goal | How the plan gets there | What has been seen |
|---|---|---|
| Knows where it is on every frame | Parts 1 to 3 | Simulation on his clip, his stroke: the same arm on frames 6–78 and 84–240 of 241 (old way: 17). Checked every 6th frame. |
| Knows when it is not there | "Not there" is a choice on every frame | Not shown yet. The simulation wrongly said "not there" on frames 80–83. |
| Crossings, hand on hip, loops | The line map in part 1 | The map was drawn for frames 97, 132 and 168 and reads them correctly. Finding with the map has not been run. |
| Only that thing changes | Part 5 | Not shown yet. The simulation's red spilled on about 12 of 41 frames; part 5 is the answer to that. |
| Learns, never repeats | Part 4 | Not shown yet. |
| Fast | Read once, then instant | Read 241 frames in 6.4 s (once per animation). Find on all frames: 0.12 s. |
| Free, no AI | Only maths on his Mac | True for everything above. |
| Whole coloured things | Colour pieces | Exists; dragon and messy clips found on 186 of 186 frames. |
| Part of a coloured animal (horse head, dragon tail) | The same line map, made from the animal's shape | Not shown yet. |
| Looks good | The existing painter | His first rub came off cleanly on the 17 frames it reached. His second rub nibbled the body line. |

## When it counts as reached

Not when Claude says so. Only when pictures of Arthur's own clips, with his own strokes, are right on every frame, and then the same in the app with a hand stroke. Until then nothing goes into the app copy and no link is given.

## Pictures

- `docs/multiframe-plan-line-map-dec2.png`: how the brain reads three of his frames.
- `docs/multiframe-plan-simulation2-nunchucks-dec2.jpg`: the arm found across his clip.
- `docs/multiframe-plan-his-clip-all-frames-dec2.jpg`: his whole clip.
