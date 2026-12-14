# Multi-Frame: THE ONE PLAN (Dec 1, 2026, 20:10)

This is the plan. Everything below this box is how we got here: the tests and the ideas that were dropped.
Arthur's two rules: the AI animator (Sonnet, H3, the editing system) is untouched; reach his Multi-Frame goal.

**What he does:** paint or rub over the thing on any frame, like today.

**What the app does:**
1. **Finds it on every frame fast.** Today's follower: no spills on 186/186 dragon frames (tested Dec 1). For a part (tail, arm, head) it uses the place on the body (Nov 30).
   - The first boxes come in 1-2 s, nearest frames first.
   - Put-on runs on 4 cores and is under 5 s (already built).
2. **Shows exactly what will change** before he presses: blue box + preview. Grey = not there, or not sure, and left untouched. Nothing changes until he presses.
3. **Learns from marks, not drags.** Paint to add, or rub to remove, on any frame.
   - That frame becomes exactly his mark.
   - The frames between two marks are followed from BOTH marks. Where the two agree, it is done. Where they disagree, the frame is grey and the panel jumps him there ("Not sure here: paint or rub once").
   - Marks are saved on disk with the animation, so they survive restarts and are never forgotten.
   - A rub-off bans that wrong thing on every frame.
4. **One saved answer.** Boxes, preview and put-on all read it, so what he sees is what changes.
5. **Edits in the thing's own shape on every frame:** recolour, remove, see-through, bigger, longer, extra limb. His drawing guides; it is never pasted.

**Guaranteed by how it is built:**
- It never changes what he didn't see.
- Any frame he marks is exact.
- A mistake he fixed never comes back.
- No big memory use (no reboot).
- No paid calls.

**The one limit, said straight:** with no AI, hard things (a thin far wing flapping behind a rider, two identical hands crossing) take a few marks instead of zero. Easy and normal things take none. Every animation can be made exactly right.

**VERIFICATION TESTS (Dec 1, 20:25; test copy only, by eye):**
- **Code check:**
  - "bigger" exists (applyTracked `grow`). "Longer" and "extra limb" do not exist yet.
  - Box drags exist (trackFromBox / refine). Marks on other frames do not: V1FixBar (1422 lines) reads strokes inside the box as moving or resizing the box. That has to change.
- **Two marks on the far wing (frames 80 and 100; in between, the wing folds and hides):**
  - 0 of 19 frames in between agreed: 10 grey and 9 followed from one side only.
  - The one-side frames were WRONG (they followed the horns, not the wing).
  - Picture: multiframe-proof-two-marks-wing-dec1.jpg.
  - Tweak: "one side only" must be grey, never sure.
- **Find the part again on each frame by its colours + its place on the followed dragon (no chain):**
  - On the frames where the wing shows, it partly found it. Where the wing hides, it found nothing, which is right.
  - But the soft video breaks the wing into many small pieces. A first try picked up the rider; a second try found only 101 px.
  - Not ready. Making it work is the same patch-by-patch work as the last 4 days.
- **Verdict:**
  - Marks + both sides works for whole things, objects, stick figures, tails and heads (tested Nov 30 + tonight).
  - For a thin part that flaps and hides every few frames, NO way tested (5 so far) follows it by itself without AI. It needs a mark every ~5-10 frames.

**ROUND 3 TESTS (Dec 1, 20:35) + Fable's independent audit:**
- **Colour regions (palette) per frame:** the far wing merged with the whole dragon (75,862 px, one region). Fable predicted this from the code: same-colour parts have no region of their own. Dropped.
- **Whole-clip choice (Viterbi) over per-frame candidates:** this is sound, and Fable agrees: it is the right way to decide "here / not here / not sure" over the whole clip. But it can only pick from candidates, and for the far wing no candidate was right.
- **Pose look-up (Fable's idea), 1 mark on f80:**
  - f64 is mostly right.
  - Hidden frames (50, 70, 84) are correctly grey.
  - f60, f96 and f100 spill onto the head and horns.
  - Flight frames (110, 140) are grey although the wing shows.
  - Promising for repeating motion, but rough. Picture: multiframe-proof-pose-lookup-dec1.jpg.
- **Fable's verdict, independent of mine:** with no AI, it CANNOT reach "a thin same-colour part that flaps, hides and is overlapped, with zero marks". There is no drawn border to find (E1). Everything else is reachable.
- **7 ways tested tonight.** All say the same thing. The limit is the information in the pixels, not effort.

**Order: 3 hours at most (Arthur, Dec 1 20:22: "programming under an hour, tops 3").** The deep testing was done tonight. Most pieces already exist (follower, place on the body, 4-core put-on, preview, saved drags).
- **Hour 1 (program):**
  - marks: paint or rub on any frame = an exact pin;
  - follow from both marks, grey where they disagree;
  - a rub-off bans that thing on every frame;
  - one saved answer on disk.
- **Hour 2 (program):**
  - panel: a stroke on another frame = a mark;
  - the "not sure here, paint or rub once" jump;
  - put-on reads the saved answer;
  - longer / extra limb on top of the existing bigger.
- **Hour 3 (check + install):**
  - the existing exam (no worse than the baseline);
  - picture sheets looked at by eye on the dragon, horse, frisbee and handshake;
  - one real run in the test copy;
  - install into his app copy with a backup.

---

# Multi-Frame rebuild plan (Dec 1, 2026 night)

Arthur's two rules: (1) the AI animator (Sonnet, H3, the editing system) stays untouched; (2) reach his Multi-Frame goal.
Everything else in the app copy stays the same. No code until Arthur says go.

## 1. Why we kept failing (the honest answer)

1. **It started from zero every time.** Each time he drew, the app had to work out his thing frame by frame: frame 41 from frame 40, then 42 from 41. That is slow (8–17 s), because frames can only be done one after another. It also piles up mistakes, because every guess is built on the last guess, never on his own frame.
2. **It didn't know what "a part of a thing" is.** A dragon's tail is the same green as the dragon, with no line between them. The app only knew colour patches, so it took the whole dragon, or a few specks, or the grass.
3. **A drag taught it two numbers, not a fact.** "Move 40 px" was saved. "That other thing is WRONG, never take it" was never saved. So it made the same mistake again.
4. **Eight different ways.** Every bad animation got its own new way plus new magic numbers (about 400 of them). A fix for the dolphin broke the dragon. We patched for days.
5. **We judged by counts, not by truth.** "Found on 171 of 186" passed, while the red was really on the hip. We built first and checked by eye afterwards.

None of these is a missing number. They are how the system is built. So we rebuild it, not patch it.

## 2. The new design in one sentence

**Understand the whole animation ONCE, in the background, and save it. After that, every edit is a quick look-up, not a new search.**

### A. The map (built once per animation, saved to disk)
- When he opens Multi-Frame on an animation, the server cuts every frame into pieces (flat colour areas). Tiny noise pieces are joined to their neighbour.
- It links each piece to "the same piece" in the next frame and the frame before. The link uses three things together: where the piece moved (its speed so far), its size, and its colours.
- **Every pair of frames is done on its own**, so 4 cores work at the same time, and no frame waits for another. There is no chain, so no pile-up of mistakes.
- Measured tonight on the dragon (one frame of 1984×1116): reading + cutting into pieces = 95 ms. So 186 frames ≈ 18 s on one core, or about 5–8 s on 4 cores with the links. This happens while he looks at his animation. After that it is saved, so the next time it is instant.
- Only the changed frames are redone when a frame changes.

### B. The thing = what he drew, exactly
- On his frame, the thing is the pixels he drew over. His drawing is never thrown away (the old code kept only 5% of it).
- If his drawing covers a whole piece, the thing is that piece. If it covers only the END of a bigger same-colour thing (tail, arm, head, horn), the thing is stored as **a place on the whole**: "from this tip, this far along the body". That works for filled creatures and for stick-figure ink, so it is ONE way, not eight.
- The length is stored as a share of the body, not in pixels. So when a 3D T-Rex turns and its tail looks shorter or bigger, the tail still keeps its place on the body.

### C. Following = walking the map, checked against HIS frame
- From his frame, the app walks the saved links forward and backward. On every frame it checks the thing against **his own frame** (place on the body, size, colours), never against the last guess. So it can't drift.
- **Breaks in two** (bat, frisbee): the link splits, both pieces are kept, and the box grows to hold both.
- **Hidden or off screen**: no link. The box turns grey and says "not here". **Comes back**: a new piece that matches his thing (look, size, near where it left, or found coming back from the other side). The box turns blue again.
- **Touches something of the same colour** (tail on the grass): the pieces join into one big piece. The app keeps only the part where the thing should be (from the frames before and after). If that isn't clear, the frame is grey, never wrong.
- **Both directions must agree.** The walk from his frame and the walk back from the far frames must give the same answer. Where they disagree, the box goes grey ("not sure") and that frame is left untouched. It is never silently wrong.

### D. Learning = pins that are saved for good
- A drag means two facts: "it is HERE on this frame" and "NOT that one". Both are saved with the animation on disk, and survive restarts.
- Because the map knows every piece's identity over the whole clip, "not that one" bans that wrong thing **on every frame**, not just the dragged one. That is "never repeats a mistake".
- After a drag, the walk is redone with the pin in a fraction of a second, both ways, until the next pin.

### E. One answer for everything
- The blue boxes, the preview and the put-on all read the same saved answer. What he sees is exactly what changes.
- Put-on only paints, on 4 cores (already built tonight: the dragon in under 5 s). It never searches again.

### F. The edit itself ("an H stays a professional H")
- Recolour, remove and see-through use each frame's OWN pixels of the thing. His drawing only says what to do, and it is never pasted. This already looks good when the mask is right. Every bad-looking edit we saw came from a wrong mask.
- Bigger, longer tail and extra limb: done in the thing's own shape on each frame, using its place on the body. A longer tail is stretched along its own direction from the tip. Bigger grows from where it joins the body, and the background behind is filled from other frames. An extra limb: his drawn limb is pinned to a spot on the body and moves and turns with that spot on every frame he picks.

### G. What is thrown away
- The eight old ways, the frame-by-frame chain as the main engine, and the "found on N frames" exam.
- Kept and reused: the piece cutter, the 4-core painter, the recolour/remove painters, the "place on the body" code from Nov 30 (partPlace, inkPart), and the background fill.

## 3. Built in our heads first: hard cases

| Case | What the new system does | Where it could go wrong, and what happens then |
|---|---|---|
| Recolour a dragon's tail (same green as the body) | Place on the body from the tail tip, on every frame | Wing covers the tail root: only the visible tail is recoloured. Whole tail hidden: grey. |
| T-Rex turns toward the camera (3D) | Neighbouring frames barely change, so the links hold. The tail length is a share of the body. | Tail goes behind the body: grey, then blue when it comes back. |
| Two black stick figures fight and cross | Pieces join while they touch. When they split, each goes to the figure whose movement and size it continues. | If both are equally likely: grey, ask with one drag. The pin then fixes the rest of the clip. |
| Remove one extra hand on 3 frames | No link before or after those frames, so the box is grey on all the others and only those 3 change. | — |
| A bat snaps in half | The link splits, both halves are kept, and the box grows. | — |
| A frisbee leaves the screen and comes back | Grey while it's gone, then picked up again by its look and size. | A look-alike enters at the same time: grey until one drag. |
| A fast sword swing (moves 60 px a frame) | The link uses the sword's speed, not overlap. | Video blur smears it: the size check allows the smear, and if it's too smeared, grey. |
| A spinning wheel | It turns in place, so the links hold every frame. | — |
| Car turns 180° (other side has other colours) | Colours change a little each frame, and the links use place + size + colour together. | — |
| Horse head on a white horse (see-through inside) | The see-through inside is filled when recoloured (built Nov 30). | — |
| Dog tail wagging hard | Place on the body from the tail tip, on every frame. | The tail curls onto the body: grey on those frames. |
| H3 melts one thing into another (smoke, a morph) | The size jumps or the link breaks, so those frames go grey. | Left untouched, never smeared. |
| He drags the box once on frame 130 | Pin + ban. The walk is redone both ways in under a second. | The banned thing is never picked again on any frame. |
| Server restarts | The map, his strokes and his pins are on disk, so the same answer comes back. | — |

What this means for his goal, said straight: on most frames it is right by itself. On a frame it can't be sure of, it goes grey and touches nothing, instead of guessing wrong. One drag then fixes that whole stretch for good. That is exactly his goal: "it learns from 1–2 drags and never repeats a mistake".

## 4. How we prove it BEFORE Arthur sees it

- **Truth bench.** We paste known things onto his real clips, so we know the right answer pixel by pixel. We also mark about 100 real frames by hand on 5 clips: dragon tail, horse head, a ninja hand, the frisbee and a handshake foot.
- **Scores:**
  - pixels changed outside the thing: must be 0;
  - wrong thing picked: must be 0;
  - grey frames, and how many drags it needs;
  - seconds: first box, all boxes, put-on.
- **Every result sheet is looked at by eye.** A count alone never passes.
- **Today's code runs on the same bench first**, so we see honestly that the new one is better.
- **Speed bars on this 8 GB Mac:**
  - first box under 1 s once the map is ready;
  - all boxes under 2 s;
  - put-on under 5 s;
  - map built in the background in about 10 s.

## 4b. How sure are we? (Arthur asked: "think harder, be 100% sure", Dec 1 night)

**Sure by how it is built.** These are not hopes. The design makes them true:
1. **The box comes in under a second once the map is made.** It is a look-up. Cutting frames into pieces was measured at 95 ms per frame.
2. **No drift.** Every frame is checked against HIS frame, never against the last guess.
3. **Learning sticks.** A drag = HERE + NOT THAT, saved on disk. The banned thing is banned on every frame by its identity in the map.
4. **Nothing changes until he presses, and what he sees is what changes.** Boxes, preview and put-on read one saved answer. So even a wrong pick is visible as a box on the wrong thing BEFORE anything is changed. One drag fixes it for the whole clip.
5. **His drawing is never pasted.** It is never used as the result.
6. **The AI animator is untouched.**

**Not sure by thinking alone.** These are the same two places where every old plan broke after sounding sure:
- **A. How often the map's links are right by themselves** on the hardest clips: thin fast parts, blur, same-colour touching, 3D turns. That decides how many grey frames and drags he gets. H3 frames are soft video with no fixed palette (checked colours.json), and the pieces change a little every frame.
- **B. Whether "longer tail", "bigger" and "extra limb" look professional** on every frame.

**How A and B become sure without touching the app:** a proof test on his real clips (dragon tail, horse head, ninja hand, frisbee, handshake foot, plus one long animation of about 700+ frames), in the scratchpad or work copy only, judged by eye on picture sheets, about 2–3 h.
- If it passes, the build starts with proof, not hope.
- If it fails, we know exactly where, before a single hour of building is wasted.

**Holes found while thinking harder, now added to the plan:**
- **Unstable small pieces.** The walk follows the big, stable WHOLE (the dragon is one 21k-px piece). A part is rebuilt from the whole on every frame, never by trusting one small link.
- **Long animations (772 frames).** The map is built nearest-first from where he is, so boxes near him come at once and far frames fill in after. Labels are compressed on disk, because only 7 GB is free.
- **3D turns swap which side a tip is on.** The tip is followed by continuity. If it isn't clear, the frame is grey, never a guess.

## 4c. QUICK TESTS (Dec 1, ~20:00): test copy only, nothing built into the app

Tested on the green dragon (186 frames), throwaway code in the scratchpad, judged by eye:

| Test | Result (seen by eye) | Picture |
|---|---|---|
| The NEW "map" follower (section 2A), simple version | Follows the dragon all 186 frames, wings fuller. BUT spills onto a bush (f140), a little tree (f40), and a square of sky (f185). The back-check did NOT catch the spills. Map: 33 s on one core, **1 GB of memory for 186 frames** (a 700-frame clip would be ~4 GB = reboot risk). | multiframe-proof-new-map-spills-dec1.jpg |
| + "keep only what's joined to the body" | Bush and sky spills gone; little tree still there. | (scratchpad) |
| TODAY's follower (the brain) | No spills on any frame, 186/186, 9 s. BUT misses the tips of the unfolding wings (f40, f80, f140). | multiframe-proof-today-brain-dec1.jpg |
| Far wing behind the rider, marked on ONE frame | Lost within ~5 frames both ways: thin, flapping and half hidden. | multiframe-proof-farwing-lost-dec1.jpg |

**What the tests prove:**
1. Rebuilding the follower from scratch (section 2A) would REPEAT the failure: spills plus a memory danger. That idea is dropped. Today's follower stays as the engine.
2. With no AI, a thin, flapping, half-hidden part (a far wing) is not followed by itself by ANY way we tried, old or new. The answer is in how he corrects, not in a better guess.
3. A box drag cannot fix "too little" (a missed wing) or "too much" (a bush). It only moves. The correction must be a **mark**: paint more or rub off on any frame.

**The plan after the tests (replaces 2A):**
- **Engine = today's follower** (no spills, proven), plus the place-on-the-body for parts (Nov 30, dragon tail 161/186 right).
- **Marks = the learning.** On any frame he paints to add or rubs to take away.
  - That frame becomes EXACTLY his mark.
  - Frames between two marks are followed from BOTH marks, and where the two disagree the frame is grey.
  - The more he marks a hard part, the closer every frame gets. Any frame he marks is exact.
  - That is the guaranteed floor: every frame of any animation CAN be made right.
- Saved on disk, and boxes, preview and put-on read one answer (2C–2E stay as planned).
- **Speed:**
  - First boxes in 1–2 s near his frame. The rest fills in while he looks.
  - Put-on on 4 cores is already built (dragon under 5 s).
  - No big in-memory map, so no reboot risk.
- **Not reachable without AI (proven tonight): zero marks on every hard animation.** Easy things take 0 marks. Hard things (flapping, half-hidden, look-alikes) take a few marks.

## 5. Order and time (my estimate, not a promise)

1. **Truth bench + the map + the walk**, tested on the 5 clips by eye (about 5 h). **Gate:** if the walk on the map isn't clearly better than today's code by eye, we stop there and rethink. We find out at hour 5, not day 5.
2. **Place on the body, pins and bans, and one saved answer** (about 5 h).
3. **Wire it into the app** so boxes, grey/blue, preview and put-on all read the one answer, and remove the old ways (about 4 h).
4. **Bigger, longer and extra limb** (about 3 h).
5. **His 15 real edits from Nov 30**, plus tests in the real app copy, judged by eye (about 3 h).

Total: about 20 working hours. That is inside his 24–38 h window. It is all built in the work copy (hand-editor-mf) and moved into his app copy only when it passes, with a backup.
