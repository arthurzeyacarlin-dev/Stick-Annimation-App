# Multi-Frame: audit against Arthur's noon goal, and the best 1.5-hour build (Dec 5, 2026, noon)

Audit and plan only. No code changed, no paid call, no Modal call, app not run.
**(checked)** = I read it in the code or on the web page myself. **(estimate)** / **(not checked)** = must be measured before anyone trusts it.

---
## PART 1 - PLAIN WORDS (for Arthur and Oliver)

**The goal (Arthur, 12:07):** "I draw the edit I want. I say how I want the edit to be. The edit is made afterwards, and it always looks good."

**Where we really are, point by point:**

| Goal point | Today | Why (short) |
|---|---|---|
| Uses my drawing | works | - |
| Recolours / erases the THING on its own | fails for a normal brush stroke | two old guesses decide before Meta is even asked (Part 2) |
| I say how I want it, and I understand the buttons | not met | the choice is small, late, and one hint says the opposite of what happens |
| My drawing follows in 3D | half: place + turn, **never size** | the size is written as a fixed 1 |
| One drag teaches the whole clip | not met | four separate causes (Part 4) |
| Free at 100,000 users | not met | Modal costs about 0.5-1 cent a change: 100,000 users x 20 changes a month = $10,000-20,000 a month |

**What I recommend:**
1. **Your stroke is an instruction, not paint.** Brush or Fill on a thing = "this thing gets this colour". Eraser on a thing = "this
   thing goes". "Keep my drawing" is the default only when you draw mostly on empty paper (a hat, antlers, an extra arm). Three big
   buttons right at your stroke, with the thing lit up on your own picture **before** anything runs, so you see what "the thing" is.
   Switching is free (Meta follows the same thing either way).
2. **One drag = Meta looks at the whole animation again, from your drag outwards**, and every box is replaced, not only the ones near it.
3. **Your drawing grows and shrinks with the thing** (towards / away from the camera). Squash when it turns sideways comes right after.
4. **Free at any scale = Meta runs in the user's own browser** (their graphics chip, our cost $0). This is real: Meta's tracker already
   exists as browser files. But it is **not** a 1.5-hour job and the speed on a normal laptop is **not measured by anyone I could find**.
   It is the first thing after the 1.5 hours, starting with a measurement, not a build.

**Honest limits.** The 1.5 hours fix points 1, 2 and 3 on the rented card; "free at 100,000 users" is **not** reached in 1.5 hours
by any route. A flat mask cannot see which way a round head faces while it spins (place, size, turn, squash: yes; front/back: no).
Two identical things crossing: one drag should fix it everywhere, but I have not run it; the identical-cups test decides.

---
## PART 2 - Q1: WHY "RECOLOUR / ERASE THE THING" FAILS FOR HIM AND PASSED IN MY TESTS

**Root cause A - the page decides "add" before Meta is asked (checked).** `V1FixBar.tsx` line 863:
`plainRef.current = said ? said === "add" : meansAdd(seenAs(), fresh.added, rubbed)`. `meansAdd.ts` says in its own comment
"DRAWING ALWAYS ADDS" (Dec 3). A stroke means "the thing" only when it is a pour: it covers 72% of one flat area, or half of the solid
shape with a margin. Every normal brush stroke returns "add" -> `show: true` -> "Add my drawing" is pre-pressed. For the eraser:
a rub inside a solid shape returns "add a hole"; only rubbing the whole thing away means "take it off".
**My offline tests used exactly the two inputs that take the other branch: Fill, and a whole-thing rub-out.** His hand never does that.

**Root cause B - even after he presses "Recolour the thing", his paint is pasted (checked).** `trackServer.ts` `candidatesOf`:
`(run.covers ?? 1) >= 0.5 ? "thing (all of it)" : "whole thing"`. Under half the thing painted = "whole thing" = `rideMark` = only his
strokes are recoloured, riding on the thing. The hint under the button (`V1FixBar.tsx` l.1639) says "Your paint is only an example: the
thing itself gets this colour". The page promises one thing and the server does the other. The one-tap flip from the Dec 5 review was
never built (it is listed as "still open" in the notes).

**Root cause C - three places answer "what did he mean" (checked):** `meansAdd` (page, pixels), `covers >= 0.5` (server), and the
Nov 29-Dec 2 recipes that run after the button (`attachRecipe`, `shapeRecipe`, `pieceRecipe`, `understand`, l.878-888). When none of
those recipes makes a track he gets "Put the blue box around the thing" (`teachFromBox`, a colour recipe, no Meta). (How often that
last path is hit: not checked.)

**Design: "instruction first".** One decision, made by him, with one honest default.

- **Default (free, on the page, no threshold tuned to a clip):** where is his paint? Mostly on drawn things -> the instruction is about
  the thing. Mostly on empty paper -> it is a new drawing. `meansAdd` already has `paperOf` / `isGround` for exactly this; the rest of
  `meansAdd` stops deciding.
  - brush / Fill on a thing -> **Colour the whole thing**
  - eraser on a thing -> **Take the whole thing off**
  - drawn mostly on empty paper -> **Keep my drawing on it**
- **He says how (the card, in place, at his stroke):** three buttons, one line each, always all three visible:
  "Colour the whole thing" / "Take the whole thing off" / "Keep my drawing (it rides on the thing)". Eyes or a stripe on a head are one
  tap on the third. His last pick for that tool is kept while Multi-Frame stays on, so he never flips the same thing twice.
- **He sees the thing first:** the card's first stream line already carries Meta's thing (`serve.py` emits `thing` + `covers`). The page
  tints that shape on his own picture at once ("this is what I will change"). Wrong thing = drag the box, as now.
- **The server obeys the button:** `FixRecolor.track` gets `amount: "all" | "paint"`; `candidatesOf` uses it and falls back to
  `covers` only when it is missing (old saved changes). The Meta run is cached by his mark, so flipping does not track again.
- **"Moves along / Stays there"** become "Goes with the thing (like a hat)" / "Stays in the scene (like a sign on a wall)", shown only
  for "Keep my drawing", with the same one-line hint that is there now.

---
## PART 3 - Q2: A HAT THAT FOLLOWS IN 3D

**Today (checked):** `samTrack.ts` `posePlaces` returns rows `[picture, dx, dy, turn, 1]`. The last number is the size and it is
always 1. Place = the thing's nearest end, turn = the thing's long axis. So a hat moves and tilts, but never grows when the figure
comes towards the camera. A hat on the figure's own round head does not use Meta at all: it goes through the old `headGuide` /
`bodyGuide` (`v1FixVersion.ts` `ridePlaces`), a second path with its own rules.

**What Meta's mask gives per picture, for free:** middle, area, long-axis direction, long and short length (all from the same sums
`posePlaces` and `addedPose` already compute).

| Motion | From the mask | In the 1.5 h |
|---|---|---|
| moves | middle | already |
| turns in the picture | long axis | already |
| towards / away | size = square root of (area now / area on his picture), smoothed with `placeSmooth` | **yes** |
| turns sideways (gets narrower) | short length / long length compared with his picture = squash along one axis | after (`applyFix` takes turn + one size today; needs a second size) |
| turns its back, mirrored | not in an outline | no |
| round head spinning on its own axis | the outline does not change | no |

**Honest limit:** a real 3D follow (hat brim going behind the head) needs points tracked inside the thing (a second free model,
CoTracker-style, heavy). Not now. For flat cartoons place + size + turn + squash is what the eye checks.
**Guard:** when the thing is cut by the picture edge or half hidden, its area lies. Size is then taken from the short length only, and
on a picture Meta calls gone the drawing is not put (already so).

---
## PART 4 - Q3: WHY ONE DRAG ONLY FIXES A FEW FRAMES

The server already re-runs Meta over the whole clip with his drag as a fact (`trackFromBox`, the `base.ai` branch, `samRun(... more)`,
and `serve.py` `add_new_mask` on that picture). Four things undo it:

1. **The page only replaces boxes up to the next frame he touched (checked).** `V1FixBar.tsx` `refine`: `lo = A + 1`, `hi = B - 1`
   (A, B = his nearest own frames, his first picture counts), and the loop `break`s at them. The server changed every picture; the page
   keeps showing the old boxes outside that window.
2. **Meta walks from his FIRST picture, not from his drag (checked in `serve.py` `order_of`, effect not checked by a run).** Walking
   forward it reaches his drag with its last memories all on the wrong twin. On his picture the fact wins; on the next pictures the
   recent memories are 5-6 wrong against 1-2 right, so it can slide back. That is "a few frames, then wrong again".
3. **The second look is switched off as soon as there is a drag (checked).** `serve.py`: `if mids and found and not more:`.
4. **For a "part" change the drag never reaches Meta (checked).** `trackFromBox`: `if (base.ai && !base.ai.small)`. When his paint
   rides on the thing (`small`), the drag falls through to the Nov 30 pixel followers and is followed only over `first..last`.

Also: the fact sent is the **old shape slid under his box**, not the real thing under his box; and nothing tells Meta "the one you
had there is a different thing".

**Design: "a drag is a fact, the clip is followed again from the facts".**

- `serve.py` `track_here`, for each fact in `more`: on that picture run `things_of` with the slid shape as the pointer -> the **real
  thing under his box** -> `add_new_mask(frame, obj 1)`. Same picker as his first stroke, no new rule.
- **"Not that one":** the mask Meta had on that picture before the drag, when it does not touch the new one, goes in as object 61 in
  the existing `other` group (`mine()` already gives a contested pixel to the surer object). This is what separates two identical motors.
- `order_of(facts, count)`: every fact owns the pictures nearer to it than to any other fact; Meta walks outwards **from each fact**
  over its own stretch. Memories near a fact come from that fact. Near pictures first, as now.
- Second look runs with facts too (remove `and not more`; a stretch that holds a "not on this frame" fact is skipped).
- `trackServer.ts` `trackFromBox`: the Meta branch also for `small` (facts go to the thing's track, then `rideMark` again); it returns
  every picture.
- `V1FixBar.tsx` `refine`: for a Meta track `lo = 0`, `hi = count - 1`, every box replaced except the ones he placed himself. The
  message says "I looked at the whole animation again from your box".
- Cost: one more card run per drag, about the same as the first (about 0.5 cent, about 14 s; less with read-ahead).

---
## PART 5 - Q4: FREE AT 100,000 USERS

**Facts (checked today on the web pages):**
- Meta's video tracker exists as browser files with the memory parts, for onnxruntime-web on WebGPU:
  `jax-image-tools/sam21-tiny-video-onnx` = SAM 2.1 **tiny**: encoder 104.4 MB + decoder 17.0 + memory attention 30.9 + memory encoder
  5.3 = **about 158 MB**, input 1024 x 1024, masks identical to PyTorch on its test (IoU 1.000), Apache-2.0. A second export
  (`square-zero-labs/sam2.1-tiny-video-onnx`) runs in a public in-browser tracker demo.
- `jax-image-tools/edgetam-video-onnx` = Meta's **EdgeTAM**: **62 MB** in all, 1024 input, Apache-2.0. Meta's paper: 16 pictures a
  second on an iPhone 15 Pro Max (CoreML, not a browser).
- **Base+ (the size we validated) as a video export: I found none.** Base+ image encoders exist as ONNX at about 280-340 MB.
- SAM 3 in the browser: encoder 1.7 GB, about 2.5 s a picture on an M1 Max, and **not** a free licence. Out.
- **No one publishes a browser speed for SAM 2 video tracking.** The only number near it is "about 40 ms a picture" for EdgeTAM on an
  unnamed device. Treat every browser speed below as an estimate.
- Our own finding (comment in `serve.py`): tiny "slid from the knee onto the chest"; base+ held it. That was at a small picture
  size, not 1024. Tiny at 1024 on our 11 clips: **not tested**.

| Route | Cost to us at 100k users | Speed, 118 pictures | Quality | Verdict |
|---|---|---|---|---|
| (a) Meta in the user's browser (WebGPU) | **$0**, model files from a CDN, cached once | estimate 10-40 s on an M-series / gaming laptop, 1-3 min on a weak one; unknown on phones | base+ = today's, if we export it ourselves; tiny / EdgeTAM lower, unmeasured | **the route** |
| (b) our own server, CPU | $ per core-hour, grows with users | base+ 1024 about 2-3 s a picture (estimate from the Mac's 0.6 s at 512) = 4-6 min | same | no: slow and still not free |
| (c) Modal card | 0.5-1 c a change = $10-20k a month at 100k x 20 | 21 s (measured) | validated | fallback only |
| (d) other free models (Cutie, XMem) | - | - | research licences / no browser build found (not checked in depth) | no |

**Recommendation: ONE route = (a), in two sizes, same code.** We export **base+** ourselves with the same four-file layout as the
public tiny export (the export scripts exist; Apache-2.0), half-precision, about 170 MB (estimate), downloaded once and kept by the
browser. The page measures the device on 3 pictures. Fast enough -> base+. Too slow -> EdgeTAM (62 MB) with the same picker, second
look and facts. No WebGPU at all (old phones, some Firefox) -> the Modal card, which then serves a small share of users, capped per
user per day. The read-ahead idea carries over: the browser reads the clip while he picks a colour, so pen-up only waits for the
light part. `serve.py`'s logic (`things_of`, `order_of`, second look) moves to one TypeScript file; the Node checks stay as they are.

**What must be measured before I would promise it (half a day, $0):** load the public tiny and EdgeTAM exports in a test page on this
8 GB Mac and one phone; time the encoder per picture and the follow per picture; run the 11 clips' marks through tiny-1024 and
EdgeTAM-1024 on the Mac (PyTorch, free) and count missed pictures against base+. If tiny-1024 passes the 11 clips, the browser route
needs no export work at all. Memory is the risk on 8 GB machines: read pictures are about 5-8 MB each (estimate), so they go to the
browser's disk store, not to memory.

---
## PART 6 - Q5: CAN AN AI MAKE THE EDIT ITSELF?

- **Meta (SAM) only says where the thing is; it cannot paint.** Recolour needs no AI: mask + flat colour + soft edge (`paintInk`) is exact for flat 2D.
- **Erase:** today the hole is filled from other pictures or the same picture's paper (`fillHole`, `goneStill`). For flat cartoons
  that is better than a generative filler, which invents texture and flickers from picture to picture. A free in-browser filler exists
  (MI-GAN, small) and is realistic **only** as a last fallback for the case "what is behind the thing is never seen on any picture and
  is not plain paper". After the browser route, not before.
- **Re-drawing a part with a free image model:** not realistic. Not flat, not the same from picture to picture, not free at scale.

---
## PART 7 - Q6: "DUMB" REPEATED-FAILURE PATTERNS IN THE CODE

1. **Three deciders for one question** (`meansAdd`, `covers >= 0.5`, the recipe chain). -> one: his button, one default.
2. **The hint says the opposite of the code** (l.1639 vs `candidatesOf`). -> fixed by 1.
3. **Tests only used the inputs that pass** (Fill, whole rub-out). -> the replays below use his real brush strokes (stripes, a scribble, a short rub).
4. **Seven ways to handle a drag** in `trackFromBox` (gone, body, jump, graph, label, limb, part, flow) behind the Meta branch. A
   drag on a Meta track must only ever be a Meta fact. -> the Meta branch returns for every Meta track; the rest stays for old tracks only.
5. **`restoreDrags` replays saved drags one by one**, and each one is a full Meta run on a Meta track (N drags = N card runs after a
   restart). -> collect them, one run with all facts.
6. **The put can fire Meta runs he never asked for (checked in the code, not run):** `makeFixVersion` l.1104-1110 and l.1140-1146 call
   `trackFromBox` for any picture whose page box is far from the server's mask. With stale page boxes (cause 1 in Part 4) that is a
   new "fact" he never gave, and a card run each. -> for a Meta track the server's answer is the answer; page boxes are display only.
7. **A comment says OFF, the code says ON:** `serve.py` l.248-249, `SAM_NEIGHBOURS` defaults to `"1"`, the comment and the notes say it
   is off. Neither start script nor `modal_app.py` sets it. -> check which is live and make the default say so. (+40-150% card time if on.)
8. **Rules written for the first run and never revisited when facts were added:** order always from his first picture, second look
   off with facts (Part 4, causes 2 and 3). Also: `seedKey` must include the new `amount`, or two modes share one cached answer.

---
## PART 8 - THE BUILD LIST

### In the first 1.5 hours (in this order; each is whole on its own)

**A. The stroke is an instruction (about 35 min).**
- `hand-editor/src/components/workspace/ai/v1/V1FixBar.tsx` l.863: default from "paint on things vs on paper" (new small
  `paintOnPaper(seen, added, rubbed)` exported from `lib/multiFrame/meansAdd.ts`, built on its `paperOf`); l.1632-1645: the
  three-button card + renamed "Goes with the thing / Stays in the scene"; last pick kept per tool in a ref; the thing tinted on his
  picture from the first stream line.
- `lib/ai/v1Animator/v1FixVersion.ts` `trackOf` (l.176) + the `FixRecolor["track"]` type: `amount`.
- `lib/multiFrame/trackServer.ts` `candidatesOf` + `seedKey`: obey `amount`.
- Test: `meansAdd.test.ts` gets his real strokes (4 stripes on a head, a scribble, a short rub on an arm, a hat on paper): expected
  default per case. Red-head replay (`scratchpad/mf/replay-redhead.mjs`) with STRIPES and `amount: "all"`: 118/118, whole head red.
  Same replay with a **thin line** and `amount: "all"`: whole head red (today: only the line). Fill replay unchanged.

**B. One drag teaches the whole clip (about 40 min).**
- `sam-test/serve.py`: `order_of(facts, ...)`, real thing under his box via `things_of`, the old pick as `other`, second look with facts.
- `trackServer.ts` `trackFromBox`: Meta branch for `small` too, returns all pictures; `restoreDrags`: one run for all saved drags.
- `V1FixBar.tsx` `refine`: whole range for a Meta track. `v1FixVersion.ts` l.1104-1110 / 1140-1146: no `trackFromBox` during the put for a Meta track.
- Test: the identical-cups clips with ground truth (`backups/mf-tools/mkcups.py` makes them with a `truth.json`; they are not on the
  disk now, making them again is free): mark one cup, find the first wrong picture by script, send one drag there, count wrong pictures
  before / after over the **whole** clip (pass = 0 after one drag on easy / fast; say the number on crazy). Then the knee clip.

**C. Size follows (about 15 min).**
- `lib/multiFrame/samTrack.ts` `posePlaces`: the fifth number = smoothed square root of the area ratio (short-length ratio when the
  thing touches the picture edge). Test: `posePlaces` unit test with a mask that doubles; `spin3d` clip (`mkspin.py`) and the `scoot`
  clip by eye on a contact sheet.

**After every card change (rule from this morning):** redeploy, restart doors 58791 / 58792, then
`backups/mf-tools/big/run.mjs` over the 11 clips through `scratchpad/mf/runset.sh` (pass = the same 10 x 0 missed, scooter 1 after
its cut, and the long ones - scooter 466, dig 360, apple 266 - finish), red-head + Fill-hat replays, then in the app copy in the
browser: brush on the head -> "Colour the whole thing" is pre-pressed and the head is tinted; eraser on an arm; a hat on paper; one
drag on the robot motors. Every picture counted by script before Arthur sees it.
**Honest time:** A + B + C are about 1.5 hours of building. The test round above is 30-40 minutes more, mostly the card clips.

### After the 1.5 hours (in this order)

1. **Measure the free browser route** (Part 5, half a day, $0). Then decide base+ export vs tiny, and build it. This is the only way
   to "costs nothing at 100,000 users"; nothing in the 1.5 hours changes the cost.
2. Squash when the thing turns sideways (`applyFix` gets a second size); hats on the figure's head through the same Meta pose path.
3. Delete the legacy drag branches for Meta tracks (pattern 4) once B has run a day without falling back.
4. MI-GAN filler as the last erase fallback, in the browser.

**Not sure of:** whether "walk from each fact" alone separates identical things or needs the "not that one" object too (both are in
B; the cups test says which did the work); whether the "on things vs on paper" default feels right for small details like eyes (one
tap either way, and it remembers); any browser speed.
