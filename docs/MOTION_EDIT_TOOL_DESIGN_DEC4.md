# The Motion tool: change HOW he moves, by hand (design, Dec 4, 2026)

**Paper design only.** No code was changed, nothing paid was used, nothing heavy was run. Nothing is built until Arthur says "program".
Asked by Oliver (relayed by Arthur): a human, hand-made tool that changes the MOTION of an animation that already exists
(lift an arm higher, jump higher, walk somewhere else, change timing), with or without AI, next to Multi-Frame.

---

## The simple answer

- **Build ONE new blue button, called "Motion", right under the Multi-Frame button.**
- When it is on, **round dots appear on the stick figure's joints** (head, elbows, hands, knees, feet, and one big dot on his hips).
- **You drag a dot on one frame.** Drag his hand up = the arm is lifted higher. Drag his hip dot up at the top of a jump = he jumps higher.
- **The app changes the frames around it by itself,** smoothly, so the whole move changes, not just one picture. A blue band on the
  timeline shows which frames changed. You press Play and look.
- **It uses no AI and costs nothing (0 cents).** It works with the body reader the app already has, and the background layer fills the
  place where the arm used to be.
- **Honest:** this is the third try of this idea. The Puppet / Bone tool (Nov 23-24) broke arms and Arthur stopped it. This design is
  different in 5 ways (section 5). It should be built **after Multi-Frame passes its exam** on new clips (the permanent goals file says so).
  About **4 to 5 days** of work.

---

## 1. What already exists (looked at first)

All in the app copy `diamond-review/hand-editor`, not live.

| Piece | What it does today | Use for the Motion tool |
|---|---|---|
| `lib/multiFrame/bodyRead.ts` + `bodyGuide.ts` | Reads every picture as a stick figure: **12 joints** (head, neck, middle, hips, 2 elbows + hands, 2 knees + feet), then picks **one smooth story** through the whole clip so the left arm stays the left arm. `bodyStory(..., pins)` already takes the user's drags as **facts**. Free, no AI. | **The skeleton.** The dots are its joints. A drag = a pin. |
| `bodyPart.ts` (`inkParts`) | For every pixel of the figure: **which body part it belongs to and how far along it** (e.g. "forearm, 70% of the way to the hand"). Hands, shoes and loose ink hang on the right part. | **Which pixels move.** Every pixel of the forearm rides on the forearm. |
| `manPart.ts` | The **whole man** on every picture (head, lines, shoes), without the trampoline he stands on. | Whole-body moves (jump higher). |
| `movePlace.ts`, `partPlace.ts`, `liftedThing.ts` | The blue box: lift a thing off every frame, **close the place behind it**, put it back moved / turned / bigger. Turned pictures are blended from 4 pixels (no stair steps). | Same "lift, close behind, put back" step. |
| `sceneGuide.ts`, `fillHole.ts`, `bodyBack.ts`, `behindHim.ts` | The scenery behind him (camera slide included); a hole completed from its surroundings; his body line drawn back where something was taken off him; what goes in front or behind. | **No gap behind the moved arm.** |
| `placeSmooth.ts` | Puts single-frame jumps of a place back on a smooth curve. | Smooth motion between key frames. |
| `samTrack.ts` (Meta SAM 2.1, free, on this Mac) | Finds a whole THING on every frame from one mark. | **The thing in his hand** (axe, ball) moves with his hand. |
| Editor: timeline, onion skin, Insert / Remove Frame, Undo | Onion skin shows the frames before and after. Timing works "as the last step" (V1 list row 16). | Onion dots show the new path. Timing stays with these tools. |
| `V1FixBar.tsx` + `DrawingToolBar.tsx` | The Multi-Frame switch: blue outlined button at the top of the tools, a divider line under it; ON = blue gradient with a slow glow. | The Motion button copies this look. |
| History: the **Puppet / Bone tool**, Nov 23-24 (`diamond-review/puppet`, `backups/puppet-*`, `bone-tool-nov24-*.patch`) | Arthur loved the first try ("I freaking love it"), then: arms broke, elbows bent the wrong way, feet cut off, pops at the edges, laggy, bent still things. Dropped Nov 24 09:50. | **Lessons**, section 5. |

The V1 list row 9 ("change the pose on many frames") is **NO, not built** today. The only way now is W6: ask the AI to make it again.

---

## 2. Three ways to build it

### Option A: "Key poses" (drag the joints) - RECOMMENDED

**How the user does it (3 steps):**
1. Press **Motion** (blue button under Multi-Frame). Dots appear on him.
2. On the frame you want, **drag a dot**: his hand up, his knee higher, his hip dot up for a higher jump. The frames around it change
   with it at once, and a **blue band** on the timeline shows which ones.
3. Press **Play** and look. Happy? Carry on (one Undo takes it all back). Want it longer or shorter? Drag the ends of the blue band.
   Want it exact somewhere else? Drag the dot on that frame too (it becomes a second key pose).

**What it does behind the scenes:**
- The drag is saved as a **turn of that body part at its joint** (forearm 40° higher at the elbow), not as pixels.
- On the frames between key poses the turn goes smoothly from one key to the next (ease in, ease out). At the band's ends it fades to zero,
  so the clip goes back into H3's own motion without a jump.
- **Smart band:** by itself the band runs to where that dot stops moving or turns (the start and end of that move: the lift-off and landing
  of a jump, the start and end of an arm swing), at most 1 second each side. Arthur never has to choose frames, but he can.
- On every changed frame: the part's own pixels are lifted, the place behind is filled from the background layer (or completed from the
  surroundings), and the pixels are put back **riding on the new bone**. Near a joint the pixels blend between the two bones (the way
  Spine and Toon Boom bend a drawn arm), so **the elbow can never tear open**. The hand, a glove, a shoe ride on their part.
- **The hip dot** moves the whole man (like the blue box does for a thing): that is "jump higher" and "walk a bit further left".
- **What he holds** (axe, ball): Meta's tracker finds it, it turns with his hand. What his hand does not hold stays.

**What makes it look good (the checks, every frame, before anything is put):**
- Every bone keeps **its own length on that frame** (H3's perspective stays), only its angle changes. No stretched arms.
- The elbow and knee **bend the same side** as before and never past straight (0 to 170°). No hyper-extended elbows.
- The line is **joined from shoulder to hand** after the move (no gap, no break).
- **No leftovers** of the old arm, no specks (the Dec 4 "no specks" check is used again).
- Each dot's path is smooth from frame to frame: no pops at the band's edges.
- **Nothing else changed:** outside the old and new place of that part, every pixel is the same as before (measured, must be 0).
- A frame that fails a check, or where the body reader is not sure, is **left alone and shown grey** on the band, with "drag the dot here".

**What it can't do:**
- Change WHAT he does (a kick instead of a punch, a flip instead of a jump): that is a new move. Use the AI edit (W6).
- Bend soft things (a dragon's tail, hair, a rope). Things with a hinge (an excavator arm, a car door) can be turned with the blue box's
  turn dot put on the hinge; that is the most it does for things.
- Turn him in 3D (front view to side view).
- **Timing** (faster, slower): not in this tool. Insert / Remove Frame does it as the last step (row 16).
- Moving the whole man on a walk: if the change is short, his feet can slide a little while it blends. The preview shows it; make the band longer.
- Wild parts where the body reader is lost (crash, horse, blurred fighters, row 12): those frames come out grey; drag them one by one or use W6.
- What was hidden behind the arm and never seen in any frame is guessed from its surroundings (same as Multi-Frame's removals).
- Phone: computer first, like Multi-Frame (row 24).

**Cost:** 0 cents per edit. Body reader and pixel work are free; Meta's tracker is free and runs on our own machine.
**Risk:** medium. The body reader is frozen and right on about 3 of 4 pictures fully (answer key: 334 of 441). Lower risk than it sounds,
because the user SEES the dots: a wrong dot is visible before he drags, a drag pins it, and unsure frames are grey, never silently wrong.
Second risk: Meta's tracker needs a machine on the server (same open question as Multi-Frame).
**Build time:** about **35 to 45 hours (4 to 5 days)**, including the exam on 10 clips nobody tuned on. Rough split: dots + drag on the
canvas 4 h; key poses, smooth band, smart band, limits 4 h; lift, fill behind, bend pixels on the new bones 8 h; thing in his hand 4 h;
self-checks + grey frames 3 h; timeline band, Undo, save, the AI keeps it 5 h; hinge turn for things 4 h; exam in Chrome + fixes 8 h.

### Option B: "Motion path" (drag the path)

**How the user does it (3 steps):**
1. Press Motion, click the man (or a thing). His path appears as a dotted line (one dot per frame, through his hips).
2. Drag the path: pull the top of the jump arc up, bend the walk to the left, move the ball's flight higher.
3. Play and look.

**What makes it look good:** the whole man (manPart) or thing (Meta's tracker) is lifted off every frame, the place behind is filled,
and he is put back moved along the new path (the blue box's code, `movePlace.ts`, with the path kept smooth by `placeSmooth.ts`).
Nothing inside him changes, so nothing can break.

**What it can't do:** **lift an arm, bend a knee, change a pose at all** - the main thing Oliver asked for. Feet slide when a walk is bent
(V1 list row 8: "the feet of someone standing on the moved thing"). Something he stands on or touches does not come along.
Timing by spacing the dots differently was looked at: it changes the clip length and fights Multi-Frame (row 16), so not in it.
**Cost:** 0 cents. **Risk:** low (reuses tested code). **Build time:** about 15 to 20 hours.
**Why not chosen:** half the goal. Option A's hip dot already does B's best case (jump higher, move him over), with the same code.
The dotted path is kept inside A as a picture only: the dragged dot shows its new path as onion dots, so you see the new arc.

### Option C: "AI re-makes the changed seconds" (H3 from his key pose)

**How the user does it (3 steps):** pose him on one frame (with A's dots), type "keep the rest the same", press Animate.
**What happens:** H3 Max Turbo makes the changed seconds again, starting at the frame before and ending at the frame after.
**What it can do that A can't:** a really new move (a flip, a different kick).
**What it can't do:** keep everything else the same. H3 redraws every pixel of those seconds: the look shifts a little, scenery moves,
and **Multi-Frame edits on those frames are lost**. H3 does not take a pose exactly; it may need 2 or 3 tries.
**Cost:** H3 Max Turbo is about 2.5 cents per second (480p). Even 2 seconds plus Sonnet is about 5 to 6 cents, and a try that fails
costs again: **5 to 15 times over Oliver's 1-cent rule.** No cheaper video AI that keeps a pose exactly is known.
**Risk:** high (cost, look changes, not exact). **Build time:** 6 to 10 hours, but most of it already exists as the AI edit (W6).
**Why not chosen:** it breaks the cost rule and "nothing else changes". It stays what it is today: W6, for big changes.

### Side by side

| | A: Key poses | B: Motion path | C: AI re-make |
|---|---|---|---|
| Lift an arm higher | yes | no | yes, roughly |
| Jump higher | yes (hip dot) | yes | yes, roughly |
| Walk somewhere else | yes (hip dot), feet may slide on short changes | yes, feet may slide | yes, roughly |
| Change the timing | no (Insert / Remove Frame) | no | yes |
| Nothing else changes | yes (measured on every frame) | yes | **no** |
| Cost per edit | 0 cents | 0 cents | 5 to 15 cents |
| Build time | 35 to 45 h | 15 to 20 h | 6 to 10 h |
| Risk | medium | low | high |

---

## 3. The recommendation: Option A, the "Motion" button

**Where:** in the tool bar on the left, **directly under the Multi-Frame button, above the divider line**. The two blue "special"
buttons sit together; the 8 normal tools (Select, Lasso, Pencil, Eraser, Fill, Text, Shape, Knife) stay below the line.
It belongs with Multi-Frame because both change many frames at once, both put their changes into the AI's own version of the clip
(so the next 15-second clip goes on from the new pose), and both use the same Undo.

```
  [ Multi-Frame ]   <- blue, as today
  [   Motion    ]   <- NEW, same blue family
  ---------------   <- the divider line
  [ Select ]
  [ Lasso  ]
  ...
```

**The icon (24 px, same style as the Multi-Frame icon):** a bent arm made of **3 round dots joined by 2 lines** (shoulder, elbow, hand),
with a **curved arrow** sweeping up from the hand. It means "drag a joint to change the move". It is not a stick figure (the app makes
any animation) and not a bone (Arthur's Nov 24 bone tool is gone). A small sparkle like Multi-Frame's, so the two look like a pair.

**Off:** blue outline, light blue icon, faint blue inside (exactly like Multi-Frame when it is off). Tooltip:
"Motion: drag a joint to change how he moves".
**On:** the same bright blue gradient and slow glow as Multi-Frame on. Tooltip: "Motion is on". On the canvas, **white dots with a blue
rim** sit on his joints (the hip dot is bigger). While dragging, the dot's new path shows as small onion dots. On the timeline, the
changed frames get a **blue band** (grey squares on frames left alone, "drag the dot here").
**Only one special mode at a time:** turning Motion on turns Multi-Frame off and puts the normal tools to sleep (the mouse grabs dots);
turning Multi-Frame on turns Motion off. Nothing is hidden, nothing is forced: press the button again and you are back.
**Teaching:** no tour. The first time, one short card in the Properties panel, the same 3 lines as section 2, Option A. It never comes back.
**Off by default** in every project, like Multi-Frame.

---

## 4. Goal statement for the permanent goals file (proposed - only Arthur or Oliver puts it in)

For `docs/GOAL_PERMANENT_MULTIFRAME_AND_TEACHING.md`, section 3:

> **3. The Motion tool (Oliver's idea, Arthur, Dec 4, 2026)**
> In short: "Whatever animation the AI made, I can change HOW he moves - lift his arm higher, make him jump higher, move where he goes -
> by dragging him on one frame. The whole move changes, it looks good on every frame, and nothing else changes."
>
> In detail - every one of these must hold, on clips nobody tuned on:
> 1. **As easy as possible:** press Motion, drag a dot, press Play. A beginner gets it in 3 steps, no tour.
> 2. **The whole move changes,** not one picture: the frames around it follow smoothly, with no jump where H3's motion starts again.
> 3. **It looks good:** no broken or stretched arms, no elbow bent the wrong way, no gap where the arm used to be, no specks, not pixelated, no pops.
> 4. **Nothing else changes:** other body parts, other things and the scenery stay exactly as they were. What he holds moves with his hand.
> 5. **Honest:** where it is not sure, it leaves that frame alone and shows it, never silently wrong.
> 6. **The next clip knows it:** the AI goes on from the new pose.
> 7. **Cost:** free, or under 1 cent per edit if an AI is ever used.
> 8. **Fast:** the change is seen while dragging; putting it on the frames takes seconds, not minutes.
> 9. Built only after Multi-Frame meets its goal.

---

## 5. Why this is not the Bone tool again (rule 2j: never bring a plan that already failed)

| Nov 23-24 Puppet / Bone tool failed because | The Motion tool is different because |
|---|---|
| It cut the drawing into hard pieces and turned them: **the arm tore at the elbow**, feet got cut off | The pixels **ride on the bones and blend at the joints**, so a joint can't tear; what is behind is filled from the background layer and `bodyBack.ts` |
| It guessed the bones fresh on every frame: **arms swapped, pops at the band's edges** | It uses the body reader's **one smooth story** for the whole clip, and every drag is a **fact** (`bodyStory` pins) |
| No limits: **elbows bent backwards, arms stretched** | Each frame keeps its own bone lengths; bend side kept; 0 to 170° only |
| **Bent still things** (ground line, vending machine) | Only pixels that `inkParts` says belong to that body part move; the scenery is never a body part |
| My test numbers passed but **his eye failed** | The checks measure what his eye saw (lengths, joint gaps, bend side, leftovers, pops, "nothing else changed"), and I look at contact sheets in Chrome myself before he ever sees it |

What is still the same and still a risk: it needs the body reader to find him. That is why unsure frames are grey and why the exam
is on clips nobody tuned on.

---

## 6. Before any programming (free proofs, about 2 to 3 hours, only after Arthur's OK)

1. **Offline, on 3 saved clips** (a walk, a jump, the axe chop): script one drag per clip (hand up 40°, hip up 80 px, knee higher), make the
   band, and look at a contact sheet of every changed frame. Pass = all checks of section 2 on every frame, by eye too.
2. **The unseen exam:** the same on Arthur's newest clip nobody tuned on. If the body reader fails there, the grey frames must say so.
3. Only then the plan goes to Arthur for "program".

## 7. Timing against go-live

Version 1 goes live at the end of December. Multi-Frame comes first (permanent goals file). If Multi-Frame passes its exam by about
**Dec 12**, the Motion tool (4 to 5 days) fits before go-live. If not, it is the first new thing after go-live, and row 9 of
`V1_EDITING_LIST.md` keeps W6 (ask the AI) as the workaround for version 1. **Oliver decides.**
