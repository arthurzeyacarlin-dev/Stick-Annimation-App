# AI Animator: why the 3 problems happen, and the fix plan (Dec 4, 2026)

Read-only check. No code was changed, no paid AI was called, no app or dev server was started.
Every number here comes from Arthur's real past clips saved on the Mac.

---

## The short answer (for Arthur)

**1. Slow motion.** On the last video of every animation, the app asks H3 for **one extra second**, and nothing tells
H3 what to do with that second. H3 never leaves time empty: it stretches the moves over the extra second.
A 2-second run was sent as 3 seconds, and H3 kept running slowly for all 3.
In a kick clip, the forward swing of the leg took about half a second. A real kick takes about a fifth of a second.
This happened in **64 of the 68** saved clips. A short animation like "kicking a ball" gets 30–65% more time than planned.

**2. The camera-cut part is too short.** After H3 makes a video, the app cuts off still, boring pictures at the
start and the end. To decide what is "still", it only looks at dark lines on white paper. A cut-away that fills the
whole screen with colour (a sunset sky, the inside of a tank) looks like one big dark blob to it. When the sun slowly
sinks, it sees nothing moving, so it thinks the shot is frozen and cuts it off.
- Apple tree: you asked for **3 s** of sunset. H3 drew **4 s**. You saw about **1 s**.
- Trampoline X-ray: H3 drew about 1.2 s. You saw **none** of it.
- Another clip: 4 s were asked and you saw 1.9 s.
- Tank: the same blind spot cut the first **2 seconds of the tank driving**.

**3. It forgets how things looked after a cut.** The part after "the camera cuts back" is made as a **new H3 video**.
That new video must start from a picture of the main view (the boy on the branch), so H3 can see what everything
looks like. The app looks for the moment of the cut to find that picture. It missed the cut in the apple-tree clip:
H3 faded slowly into a full-screen sunset, and the cut-finder is blind to full-screen colour. Then the app fell back
to the last picture, which was the **sunset**. So H3 started "back on the branch" from a picture of the sunset.
It had to invent the boy, the tree and the camera again from words alone. That is why everything looked different:
a yellow head, a different tree, a new camera spot.
The tank story had the same failure: its comeback started from the cockpit picture.
The trampoline story worked, because its main view is white paper.

**The fix = 3 small, exact changes, all in the step that turns H3's video into pictures.** Sonnet, the card, the
words sent to H3, the editing system, Multi-Frame and the player stay the same.
1. Ask H3 for exactly the seconds on the card. Stop adding the hidden extra second.
2. Never cut away time the card asked for when the cutter can't see well: clips with a camera cut, or clips full of colour.
3. Find the cut by **colour** as well, so the comeback starts from the real main-view picture.
   I tested this offline on the saved pictures. It picks the boy on the branch where the app picked the sunset, and
   the tank on the grass where it picked the cockpit.

**Cost to prove it:** about **50 cents**, and at most about **$1.20**, in 2 paid runs. Nothing is paid until you say OK.

Pictures (in `docs/`):
- `ai-animator-tree-cut-clips-dec4.jpg`: the tree clip. The bottom-left picture is the first picture of the "cut back"
  video, and it is the sunset.
- `ai-animator-cutback-start-old-vs-new-dec4.jpg`: the picture the app picked (old) vs. the picture the colour
  finder picks (new), for the tree and the tank.
- `ai-animator-kick-every-quarter-second-dec4.jpg`: one 4-second kick clip, a picture every quarter second.
- `ai-animator-trampoline-tank-cuts-dec4.jpg`: the X-ray cut-away that never reached the timeline, and the tank
  cockpit comeback.

---

## Where the work happens (one path, checked in the code)

The app (`diamond-review/hand-editor`) runs the engine, and the engine runs these steps:
`ltx-effects/seedance/make.py` → `seedance/h3_scene.py` → **`diamond-review/kimodo/wan.py`**.

`wan.py` is where:
- the card's steps are grouped into H3 videos (`card()`, line 574);
- H3 is asked for a length (`ask()`, line 620; `make()`, line 113);
- H3's video becomes the timeline pictures (`frames_in()`, line 286);
- the "back in the main view" start picture is chosen (`main_pic()`, line 668).

All 3 fixes are in this file, plus one number in `ltx-effects/v1k/passed_engine_book.json`.
**Warning:** `kimodo/wan.py` is shared by every app copy that uses this engine folder. Back it up before changing it,
and check whether the live server has its own copy. (I did not check the live server.)

---

## Problem 1: slow motion

### Root cause (proven in the code and on saved clips; one part is not proven)

**A. The app adds an extra second with no words, and H3 fills it with the same moves.**
- Book `ltx-effects/v1k/passed_engine_book.json` line 70: `ai_checker.wan.settle_s = 1`
  (Nov 19, to stop endings looking cut off).
- `kimodo/wan.py:688`: the last video of a new animation or add-on gets `ending = settle_s`.
- `kimodo/wan.py:620`: H3 is asked for `card seconds + settle`.
- The words sent to H3 don't change. Nothing tells H3 that the extra second is a rest.
- Measured on all 68 different H3 videos in Arthur's saved app projects (`ltx-effects/out/app-v1/`):
  **64 were asked for more than the card said.**
- Measured on the timeline, short animations are longer than the card:

  | Card | Asked of H3 | On the timeline |
  |---|---|---|
  | 1.5 s | 2.5 s | +19% to +39% longer |
  | 2.0 s | 3.0 s | +25% to +50% longer |
  | 2.2 s | 3.21 s | +53% longer |
  | 2.5 s | 3.5 s | +45% to +48% longer |

- H3 really does stretch the moves, not rest. Project `7c783507` ("Animate a stick figure running"), clip
  `kimodo/live-cache/wan/bb12243c6c64ab62.mp4`:
  - The card said 2.0 s, and H3 was asked for 3.0 s.
  - The figure moved in every half-second of all 3 s (the change per picture stayed around 0.8), so H3 used none of
    the extra second to rest.
  - Asked to run "across the picture", he crossed only **272 of 1344 pixels (about 20%)**.
  - His step rhythm stayed normal (3.3 steps a second), so H3 stretched how far and how fast he travels, not his legs.
- The app's own notes saw the same thing: `wan.py:618` (Nov 20) says "H3 filled every asked second with motion".
  The book's PACE rule (`luna-book.json` `kimodo_steps.rules[20]`, Nov 15) quotes Arthur on an edit that was given
  spare seconds: "I see slow motion".

**B. A kick, measured picture by picture.** Clip `kimodo/live-cache/wan/b011c4916323bc7d.mp4` (Nov 25, "swings his
right leg back, then forward, and his foot hits the red ball"), asked for 4.0 s:
- 0–0.5 s: he stands still.
- About 0.5 s: the forward swing. A real kick swing takes about 0.15–0.2 s, so this is about 2.5× too slow.
- After the kick: the ball rolls slowly (median 0.34 picture-widths a second).
- The last ~2 s: he stands still.

The same slow ball shows in two more saved kick clips (`b1ea76c1…`, `beae1885…`: median 0.13–0.18 picture-widths a second).

**C. (Seen, not changed in this plan) Sonnet often gives fast moves more seconds than its own book says.**
- The book says a whole-body move such as a kick is about 1 s.
- The saved plans give single kicks 1.5–3.5 s.
- Changing Sonnet's words needs Arthur's "old vs new on his own requests" test first (memory rule
  "Arthur's set = the door"), so this plan doesn't touch it. Fix A first, measure, then decide.

**Checked and NOT the cause:**
- **Placing pictures on the timeline:** `v1CanvasPlacer.ts:42-45` + `engineBlockScene.ts:32-36` keep the same
  length in seconds at any project frame rate.
- **The player:** `timelinePlayback.ts:7-11` catches up on late pictures.
- **The 12/15/18 fps caps in `timelinePlayback.ts:13-15`:** they belong to an older AI path
  (`DrawingWorkspace.tsx:9654`), not the AI Animator.

**Not proven:**
- There is no saved "kicking a ball" clip from Arthur's own recent test, so I measured older kick clips.
- I can't prove that removing the extra second fixes all of the slow look. H3 may also be slow by its own nature.
  Fix 1 removes our part, and the A/B run below measures what is left.

### The fix (Fix 1)

- Ask H3 for **exactly the card's seconds** on the last video too: in `kimodo/wan.py:620`, stop adding `settle` to
  the asked length.
- Keep `settle` in `frames_in()` (`wan.py:310`). It still keeps up to 1 s of H3's own ending after the last move.
  H3 already returns **0.1–0.6 s more than asked** by itself (asked 2.5 → got 3.04 s, 4.0 → 4.46 s, 9.5 → 10.13 s,
  measured on 9 clips), so a natural ending is still there.
- It is one small change, and it is broad: it applies to every animation, with no word lists and no per-clip numbers.

### Why it can't make the animator worse

- Only the asked length of the last H3 video changes, and it becomes the length the card already shows Arthur.
- The words, the start picture, the scene video and the editing system are untouched. Edits don't use this path:
  `ending` is 0 when `words` is set.
- **The one risk is the Nov 19 complaint, "endings look cut off".** The proof run checks exactly that. If an ending
  looks cut off, the fix is not shipped.

### Proof with the fewest paid clips

- **One request:** Arthur's own words, "Animate a stick figure kicking a ball", in a CLAUDE TEST copy of a project.
- **The runs:** one Sonnet plan (about 1–3¢, not measured here), one scene video of 3 s (12¢), then the same plan made
  twice: old way (card + 1 s) and new way (card only).
- **Cost:** with a 2 s card, 12¢ + 8¢ for the two H3 videos. **Total about 35¢.**
  (H3 Max Turbo 768P = 4¢ a second, book `_usd_nov8`.)
- **Pass:**
  - the new kick swing and the new ball are faster on the $0 meters used here (leg swing in pictures, ball speed,
    seconds standing still);
  - the ending is not cut off;
  - Arthur agrees by eye.

---

## Problem 2: the camera-cut part is too short (and the cut timing is off)

### Root cause (proven on the saved clips)

`frames_in()` cuts H3's still start and end away:
- `wan.py:302`: a picture counts as "moving" only if more than 2% of its ink changed (`STILL_SHARE`, `wan.py:64`).
- `wan.py:303`: it keeps at least 75% of the asked pictures (`SLOW_FLOOR`).

"Ink" means pixels clearly darker than white paper (`_ink`, `wan.py:161`). That works for a black stick figure on
white paper. It is **blind** when a picture is full colour:
- A sunset sky, a cockpit or a background counts as 100% ink.
- A sinking sun changes almost none of that ink.
- So the meter reads 0 motion, and the trimmer thinks the cut-away is a frozen ending and cuts it.

Also, `card()` (`wan.py:589`) starts a new H3 video at every "Back in the main view" step. So **every cut-away that
is followed by a cut back is the last shot of its video**, which is exactly where the end-trim cuts.

Measured on every saved app clip that has a camera cut (6 different H3 videos; the same videos are copied in many
duplicated projects):

| Clip | Card asked for the cut-away | H3 drew | You saw on the timeline |
|---|---|---|---|
| Apple tree (`1be8cee6…`, project `34f6475b`) | 3.0 s sunset | ~4.0 s | **~1.0 s** (171 of 243 pictures kept; motion meter = 0.000 from 6.5 s on) |
| Trampoline X-ray (`1d75efe2…`) | 0.5 s | ~1.2 s | **0 s** (pictures end right at the cut) |
| Sits inside… (`bed6c06b…`, project `7f92973f`) | 4.0 s | ~5.4 s | **~1.9 s** (kept 144 = exactly the 75% floor) |
| Tank (`3b691de2…`, project `2505627e`) | 2.0 s cockpit | kept | Cut-away kept, but **the first ~2.1 s of the tank driving were thrown away** (timeline picture 0 = H3 frame 51; meter blind on the full-colour scene) |
| Inside the hole (`673f4830…`) | 3.0 s | kept | OK: the cut-away was in the middle, with moving things |
| `70215b95…` | 4.0 s | kept | OK: moving things in the cut-away |

So in 4 of the 6, the trimmer threw away time the card asked for.

H3's own cut timing is fine. It cut within ~0.1–0.4 s of the asked time: the tree was asked for 6.5 s and H3 cut at
about 6.2–6.35 s. The "cut is off" feeling comes from the trimmed cut-away. The cut back then comes far too early.

### The fix (Fix 2)

One rule in `frames_in()`:

> **The trim never cuts time the card asked for when its meter can't see.**

In code: keep at least **all** the asked pictures (floor 1.0 instead of 0.75) when either:
- (a) the video's card has a camera-cut step (the existing `CUT_TO` marker, `wan.py:597`); or
- (b) the picture is full colour (more than half of it is "ink", so the meter is blind).

Every other video stays exactly as today. The trim still removes H3's own extra frames beyond the card's time.

Arithmetic from the code's own lines (a simulation, not run in the app):

| Clip | Today | With Fix 2 | Card asked |
|---|---|---|---|
| Tree sunset | ~1.0 s | ~3.4 s | 3 s |
| Trampoline X-ray | 0 s | ~1.0 s | 0.5 s |
| Sits inside… cut-away | 1.9 s | ~3.9 s | 4 s |
| Tank, start lost | 2.1 s | ≤0.6 s | — |

### Why it can't make the animator worse

- Black-on-white clips without a cut stay exactly the same (the same frames are kept).
- The change only keeps pictures H3 really drew, up to the time the card asked. Nothing is repeated, re-timed,
  repainted or added. This is closer to Arthur's rule "nobody shortens H3's video" (memory note, Nov 14).

### Proof

- **$0 first:** replay the new trim on the 6 saved cut videos above and on 5 white-paper clips without cuts.
  The white-paper clips must keep the same pictures, picture for picture.
- **Then:** the same paid run as Problem 3 (one run proves both).

---

## Problem 3: no memory of how things looked after a cut

### Root cause (proven by re-running the app's own cut-finder on the saved pictures)

- The step "Back in the main view: …" always becomes a **new H3 video** (`card()`, `wan.py:589`, added Nov 20 after a
  "third axe" appeared in a one-video cut-back).
- That new video starts from one picture: `main_pic()` (`wan.py:668-679`) looks for the cut near the asked time with
  `cut_near()` (`wan.py:528-548`).
- `cut_near()` compares **outlines** (`_overlap`, `wan.py:550-553`). A full-screen colour picture overlaps everything,
  and H3 often **fades** instead of cutting. So it finds nothing.
- Then the fallback at **`wan.py:677`** returns `last`, the last picture of the video before, which is **the
  cut-away itself**.
- The new video is also sent without the "where everything is" sentence, by design (`wan.py:686`), because the start
  picture was supposed to carry the look.
- So H3 gets a sunset picture plus "he sits on the thick branch of the apple tree…" and draws a new figure, a new tree
  and a new camera.

Evidence (re-run offline on the saved pictures in `…/34f6475b…/d91a386b…/v1/blocks/b1/…-layers/shapes/`, using
`wan.py`'s own functions):
- `cut_near(at, 156, 1, 170)` → **None**. `_overlap(picture 170, picture 155)` = **1.0**.
- Around the fade, the picture-to-picture overlap never drops below 0.79. The drawn share jumps
  0.553 → 0.985 at picture 148, but the overlap there is 0.999, so the jump test never fires.
- So the comeback video `9abe302b4ce59891.mp4` **starts on the sunset** (its frame 0 = sunset; frames 12–106 = a new,
  zoomed-in tree and a yellow-headed figure on white).
- **Tank:** the comeback `12cc0021…` frame 0 is the **cockpit** (the cut-away). The tank, the mountains and the
  waterfall then came back different.
- **Trampoline:** the comeback `549ad20e…` correctly starts on the main view (a white-paper scene), so the finder
  works there.
- **Inside one video H3 does remember:** in the Nov 18 kick clip `34324d32…` (cut to the ball, cut back), the same
  stick figure came back. The camera came back a little closer, though.

About "it was no longer sunset": the main view was never at sunset. The sunset was only the cut-away. H3 drew the main
view on white paper, because the style sentence says "plain white background" (`wan.py:17-31`, `STYLE` / `SAID`).
Fix 3 brings back the same tree, the same figure and the same camera, but not sunset light on the main view.
Lighting the main view at sunset is a separate decision for Arthur (how Sonnet words the comeback step, or the
background rules). This plan does not include it.

### The fix (Fix 3)

In `cut_near()`: **when the outline test finds no cut**, look at **colour** too.
- Take the biggest colour jump between neighbouring pictures, nearest the asked cut time, searching from the start of
  the shot before the cut.
- Step back over a fade while the colour keeps changing a lot.
- Return the picture just before it.

In the fallback at `wan.py:677`: never return a picture from after the asked cut time (never the cut-away). If nothing
is found at all, use the picture before the asked time.

Tested offline ($0, saved pictures, a quick prototype, not the final code):

| Story | Today's pick | Colour finder's pick |
|---|---|---|
| Apple tree | picture **170 = sunset** | picture **146 = the boy sitting on the branch** |
| Tank | picture **191 = cockpit** | picture **139 = the tank on the grass, mountains and waterfall** |
| Trampoline | 143 | **143** (the same correct picture as today) |

See `docs/ai-animator-cutback-start-old-vs-new-dec4.jpg`.

**Fix 2 matters for Fix 3:** the tank's 2.1 s start trim shifted the clip's clock, so its cut sat 1.7 s away from
the asked time. That is why the search covers the shot before the cut, not just ±1.5 s.

### Why it can't make the animator worse

- The colour test only runs when today's finder finds nothing. Every story where it works today (white-paper
  scenes like the trampoline) gets the same picture as today.
- It only changes the case that is wrong today: returning the cut-away picture as "the main view".
- No words, no Sonnet, no card and no editing change.

### Proof with the fewest paid clips (covers Fix 2 and Fix 3)

- **$0:** replay `main_pic()` with the colour test on the 3 saved comeback stories (tree, tank, trampoline).
- **One paid run:** re-make Arthur's **own saved apple-tree plan** (`…/d91a386b…/v1/input.plan.json`) in a CLAUDE TEST
  copy.
  - The scene video and video 1 have the same words, start picture and seconds, so they come from the saved cache
    for **$0**.
  - Only the comeback video is new: 3 s × 4¢ = **12¢**.
  - If the way the PM re-runs it makes Sonnet plan again and the cache misses: about 3 s scene + 9.5 s + 3 s = 15.5 s
    × 4¢ = **62¢**, plus 1–3¢ for Sonnet.
- **Pass:**
  - the sunset shows about 3 s;
  - the comeback starts on the boy on the branch;
  - the same tree and figure, the same camera;
  - Arthur agrees by eye.

---

## Total cost to prove all 3 fixes

| Run | Cost |
|---|---|
| Kick A/B | ~35¢ |
| Apple-tree re-run | 12¢ (from cache) to 62¢ |
| **Total** | **about 50¢, at most about $1.20 including Sonnet** |

Arthur must say OK before any paid run.

The memory rule "Arthur's set = the door" asks for his own requests old vs new before anything that changes what H3
is sent reaches him. These two runs are his own requests: kicking a ball, and his apple tree.
- **Fix 1** changes what H3 is sent (its length), so it needs both.
- **Fixes 2 and 3** change nothing that is sent to H3.

## Order of work (after Arthur's clear "program")

1. Back up `kimodo/wan.py` and the book.
2. Fix 2 and Fix 3 first (same step, nothing sent to H3 changes), then the $0 replays.
3. Fix 1. Only the H3 length changes.
4. The two paid runs, PM tests in Chrome, then Arthur reviews.

One fix is tested at a time, as AGENTS.md asks. Don't edit while Arthur has a test tab open.

## What I could not prove

- That Fix 1 removes **all** of the slow look. H3 may also be slow by nature. Sonnet's seconds for single kicks
  (1.5–3.5 s vs. the book's ~1 s) may add to it. Not changed here.
- Arthur's own "kicking a ball" clip is not saved on disk. I measured older kick clips (Nov 18–25).
- The Fix 2 numbers are arithmetic from the code, and the Fix 3 picks come from a quick offline prototype.
  **Nothing was run in the real app.**
- The tank's start-trim (picture 0 = H3 frame 51) is a best match by picture comparison (difference ≈4 of 255), not
  read from a log.
- Memory between 15-second parts (`b1` → `b2` of a long story) was not seen failing in the saved runs and was not
  studied further.
- Whether the live server uses this same `kimodo/wan.py`.

---

## Proof results (Dec 4, ~13:30)

**Short version:**
- The 3 fixes are built behind a switch. The switch is **OFF everywhere**.
- With the switch off, the code behaves exactly like before on every saved clip I checked.
- With the switch on, all the $0 checks pass. The apple tree's comeback now starts on the boy on the branch, not the sunset.
- **Paid runs (after Arthur's "Yes, run them" in this session): 52¢ spent.**
  - The apple tree passes: about 3.4 s of sunset; the cut back has the same tree, figure and camera.
  - The kick is faster: the ball is 2× faster and there is less standing; the ending is not cut off. It is still not
    snappy (H3's own pace for a 3-second card).
  - Details at the end of this section.

### What was built (switch OFF unless `WAN_FIX_DEC4=1` is set for one process)

- **Backups:**
  - `diamond-review/kimodo/wan.py.backup-before-fix-dec4`
  - `diamond-review/ltx-effects/v1k/passed_engine_book.json.backup-before-fix-dec4`
  - The book was not changed (same checksum as its backup).
- **`kimodo/wan.py`**, every change guarded by `FIX_DEC4 = os.environ.get("WAN_FIX_DEC4") == "1"`:
  - **Fix 1** (`ask()`): H3 is asked for the card's own seconds. No extra settle second.
  - **Fix 2** (`frames_in()`, new `keep_all` argument from `chain()`): the trim keeps at least all the asked pictures
    when the clip's card has a camera cut, or when more than half of its first picture is ink (full colour).
  - **Fix 3** (`colour_cut()`, a new function, called from `main_pic()` only when the outline finder finds nothing):
    - Within ±1.5 s of the asked cut, it takes the biggest colour change over half a second.
    - It counts that as a new view only when the change is 15 of 255 or more. Measured on the saved clips: cuts are
      50–91; the camera following the tree climb reaches 41 at most, but only before the 1.5-second window around
      the cut; a run with no cut gives none.
    - If it finds nothing, the fallback is the picture before the asked cut time, never the cut-away.
  - The first prototype (a single-picture jump, whole clip) **failed on the tree**: the fade is gradual and the
    camera moved during the climb. That is why it was replaced by the half-second, windowed version above.
- **Nothing in any app copy was edited.** `WAN_FIX_DEC4` is not set in `hand-editor` or the engine. No dev server was
  started or restarted.

### $0 check 1: with the switch OFF, nothing changes

The old file (backup), the new file with the switch off, and the new file with the switch on were run on the same
saved H3 videos (`kimodo/live-cache/wan/`). The pictures kept are the timeline's pictures:

| Clip | Saved timeline | Old code | Switch OFF = old? | Switch ON |
|---|---|---|---|---|
| Tree, clip 1 (cut to sunset) | 171 | 171 (raw 1–171) | **identical** | **228** (raw 1–228): sunset ≈ 3.4 s instead of ≈ 1 s |
| Tree comeback | 95 | 95 | **identical** | 95 |
| Trampoline, clip 1 (cut to X-ray) | 145 | 145 | **identical** | **168**: the X-ray now shows (≈ 1 s) |
| Trampoline comeback | 50 | 50 | **identical** | 50 |
| Tank, clip 1 (cut to cockpit) | 192 | 192 (raw 51–242) | **identical** | 228 (raw 15–242): start loss 2.1 s → 0.6 s |
| Tank comeback | 157 | 157 | **identical** | 157 |
| "Sits inside" (cut, last clip) | 144 | 144 | **identical** | **192**: cut-away 1.9 s → ≈ 3.9 s |
| Cut with a moving cut-away | 327 | 327 | **identical** | 327 (unchanged) |
| Excavator, cut in the middle | 360 | 360 | **identical** | 360 (unchanged) |
| White paper: run | 72 | 72 | **identical** | 72 (unchanged) |
| White paper: jog | 153 | 153 | **identical** | 153 (unchanged) |
| White paper: punching bag | 187 | 187 | **identical** | 187 (unchanged) |
| White paper: horse | 259 | 259 | **identical** | 259 (unchanged) |
| White paper: walk cycle | 140 | 140 | **identical** | 140 (unchanged) |

- The old code rebuilds every saved timeline exactly (same picture count), so the replay matches what the app really did.
- With the switch on, all 5 white-paper clips without a cut keep exactly the same pictures.

### $0 check 2: the comeback start picture (`main_pic`)

| Story | Old code | Switch OFF | Switch ON |
|---|---|---|---|
| Apple tree | 170 = **sunset** (old fallback) | 170, identical | **146 = the boy sitting on the branch** (colour finder) |
| Tank | 191 = **cockpit** (old fallback) | 191, identical | **139 = the tank on the grass, mountains and waterfall** (colour finder) |
| Trampoline | 143 (outline finder, already right) | 143, identical | 143 (unchanged) |

### $0 dry run in the real engine path (cache only, switch on, the app's own engine call and clean environment)

- I ran `passed_engine.py` on Arthur's saved apple-tree plan (copied to `ltx-effects/out/claude-test-dec4/tree/`)
  with `--cache-only`, `H3_CAMERA=moves`, `WAN_FIX_DEC4=1`.
- The scene video and video 1 came **from the cache ($0)**, and video 1 now keeps **228** pictures (171 before).
- The engine stopped only at the comeback video, which is not in the cache. That is the one paid clip: **3 s × 4¢ = 12¢**.
- On those 228 pictures, the comeback start picture is **146, the boy on the branch**. Today it would be 170, the sunset.
  - Picture: `docs/ai-animator-fix-tree-comeback-start-dec4.jpg`. Left: the new start. Middle: what today's code would
    use. Right: the last sunset picture, now kept, with the sun half behind the ground as the card asked.

### Paid proof runs (Dec 4, ~14:00, after Arthur said "Yes, run them" in this session)

**Spent: 52¢ in total** (the fal ledger went from $647.6312 to $648.1512).
- Apple tree: 12¢, as expected.
- Kick, old way: 28¢, as expected.
- Kick, new way: 12¢, as expected.

The ledger records the book's price (4¢ a second); I did not read fal's own page.

All 3 runs used the app's own engine call (`passed_engine.py --director-dir`, the app's clean environment). The
switch was set only for that one process, and the output went to `ltx-effects/out/claude-test-dec4/` (426 MB), not
into any app project.

**1. Apple tree (Arthur's own saved plan, switch on): PASS**
- Picture: `docs/ai-animator-proof-tree-after-fix-dec4.jpg`.
- The scene video and video 1 came from the cache. Only the comeback video was new.
- **The sunset now shows for about 3.4 s** (pictures ≈147–227, 6.1 s → 9.5 s). The sun sinks until it is half behind
  the ground, as the card asked. Before, it showed for about 1 s.
- **The cut back starts on the boy sitting on the branch** (start picture 146). It keeps the **same tree, the same
  black stick figure, the same apples and the same camera spot**, and he reaches out and takes an apple.
  - Before: a sunset start, a new zoomed-in tree and a yellow-headed figure.
- The comeback was asked for 3.0 s (before: 4.0 s). H3 drew 3.04 s, and all 72 pictures were kept.
- The cut back is a clean hard cut (picture 227 sunset → picture 228 tree).
- Not fixed, as said in the plan: the main view is on white paper, not sunset-lit, because it never was.

**2. Kick A/B (the same words, the same scene, the same seed; only the asked length differs)**
- Pictures, one every quarter second:
  - `docs/ai-animator-proof-kick-OLD-every-quarter-second-dec4.jpg`
  - `docs/ai-animator-proof-kick-NEW-every-quarter-second-dec4.jpg`

| | Old way (switch off) | New way (switch on) |
|---|---|---|
| Asked of H3 | 4.0 s (3 s card + 1 s settle) | 3.0 s (the card) |
| On the timeline | 4.33 s (104 pictures) | 3.00 s (72 pictures) |
| Foot hits the ball | ~1.25 s | ~1.0 s |
| Ball's top speed | 0.96 picture-widths a second | **1.96** picture-widths a second (2× faster) |
| Body movement per picture (median, during the kick) | 0.15–0.33 | 0.24–0.40 (about 20–50% more per picture) |
| Standing still at the end | ~1.5 s (from ~2.8 s to 4.3 s) | ~0.5 s (from ~2.5 s to 3.0 s) |
| Ending | he stands still for a long time | he finishes the kick, steps back to rest and stands: not cut off |

**Verdict for the kick: better, but not "finished".**
- Removing the hidden extra second made H3's kick faster: the ball is twice as fast, the motion is livelier and there
  is a third less standing.
- The ending still looks complete.
- But the wind-up is still about half a second, so the kick is not yet snappy. That remaining slowness is H3's own pace
  for a 3-second card. The next lever is Sonnet's seconds: the book says a kick takes about 1 s, but Sonnet's saved kick
  card used 3 s.
- That is a Sonnet change. It needs Arthur's own requests run old vs new first ("Arthur's set = the door"), so it is
  **not** done here.
- This is one A/B on one request. H3 varies from take to take, so it shows the direction, not a guarantee.

### State after the proof

- **The switch is still OFF everywhere.** `WAN_FIX_DEC4` is not set in any app copy, the engine or the shell.
  With it unset, `wan.py` gives the same pictures and choices as before (proven above on 14 clips + 3 comebacks).
- No app copy was edited. No dev server was started. No commits, no pushes.
- **To turn it on for everyone, Arthur must decide**, and the PM then tests it in Chrome in a CLAUDE TEST copy.
  The way to do that is to remove the switch (make the fixes always-on), not to set an environment variable.
- **To undo all of it:** copy `wan.py.backup-before-fix-dec4` back over `wan.py`.
- **Test output to delete later if you want the space back (426 MB):** `ltx-effects/out/claude-test-dec4/` and the 3
  new clips in `kimodo/live-cache/wan/` (`96f14d7f…`, `b5cd4beb…`, `0688442…`). Nothing was deleted.

### Switched ON (Dec 4, 14:19, Arthur: "switch it on so I can test in the app copy")
- `kimodo/wan.py` line 71: `FIX_DEC4 = os.environ.get("WAN_FIX_DEC4", "1") != "0"` - ON by default on this Mac (every local app copy). `WAN_FIX_DEC4=0` = the old way.
- The live server is NOT changed. The switched-off file is kept as `kimodo/wan.py.switch-off-dec4`; the file before any fix as `kimodo/wan.py.backup-before-fix-dec4`.
- Still open: the kick's slow wind-up (Sonnet gives a kick 3 s; needs Arthur's own requests old vs new before any Sonnet change).

---

## Slow motion, part 2: why Sonnet gives moves too many seconds (Dec 4, ~14:25)

**Short version:** Sonnet's rule book tells it to write "about 25 to 30 words for each second". So the length of a
step's *description* sets its seconds, not the length of the *move*. A kick takes about 1 second, but described well
in 80 words it gets 3 seconds, and H3 then plays it slowly to fill the time.

### Root cause (proven on Sonnet's own saved plans)

**The rule:** `ltx-effects/v1k/luna-book.json` line 1184, `new_animation_guide.rules[2]`:
> "Say every beat in full, concrete detail - … - about 25 to 30 words for each second"

- This guide is sent on **every new animation**, and it says it wins over everything above it, including the book's
  own PACE rule (`kimodo_steps.rules[20]`: a kick or a jump ≈ 1 s, a small gesture ≈ 0.5 s).
- The same coupling is in `edit.rules[31]` (every edit that writes a step new): "about 30 words for each second of
  the step".
- It came from a good goal (Nov 19: detailed prompts to H3), but it turned a *detail* target into a *clock*.

**Measured on all 181 different steps in Arthur's saved new animations** (`ltx-effects/out/app-v1/*/*/v1/input.plan.json`):
- Sonnet wrote a median of **26.5 words per second** (middle half 21–33), exactly the rule.
- Seconds follow word count (correlation 0.58).
- Examples:
  - "each snap the fingers of their right hand once" (a fraction of a second): **3.0 s**, because its sentence had 45 words.
  - A run-up, high leap and flip: 3.0 s.
  - Picking up an arrow and shooting it: 5.0 s.

**How it reaches Arthur's code:**
- Arthur's app copy (`hand-editor`, running) uses `DIAMOND_ENGINE_ROOT=…/diamond-review`, with no book override, so it
  reads this shared book on **every turn** (`v1AnimatorServer.ts:41`, `readLunaBook(config.lunaBook)`).
- The book is unchanged since Nov 22, so every saved run since then used it.

### The fix (built, OFF, waiting for the set test)

- **Backup:** `ltx-effects/v1k/luna-book.json.backup-before-pace-fix-dec4` (same checksum as the live book; the live
  book was NOT changed).
- **The fix is a separate book file:** `ltx-effects/v1k/luna-book.pace-fix-dec4.json`.
- **The switch:** an app uses the fix only if `DIAMOND_V1_LUNA_BOOK` points at that file. Nothing points at it, so it
  is **OFF** for every app copy.
- **Exactly 2 values differ** (checked key by key):
  1. `new_animation_guide.rules[2]`:
     - "about 25 to 30 words for each second" is removed.
     - Added in its place: "THE WORDS NEVER SET THE TIME (…measured on 181 saved steps…): a step's seconds are only
       how long its moves really take when done with energy (the PACE rule in KIMODO STEPS), however many words
       describe them. Every beat gets the time it naturally needs, never squeezed and never stretched."
     - The full-detail instruction stays word for word, so H3 still gets detailed prompts.
  2. `edit.rules[31]`: "about 30 words for each second of the step" → "Its seconds are only how long its moves really
     take when done with energy (the PACE rule in KIMODO STEPS), never set by how many words it has."
- This is broad: no per-move list and no numbers in code. It removes a wrong link and points to the book's existing
  PACE rule.
- The app's own `readLunaBook()` loads both books. Only the fixed one has the new rule.
- **Why it is the smallest fix:** it touches no code, no card format and no gate; only Sonnet's words about time.
  The kick A/B showed what extra seconds do: with 1 s less, H3's ball went 2× faster.

### Arthur's set (memory "Arthur's set = the door"): old vs new on his own requests

**Old** = the saved runs already made in the app with the old book and the old `wan.py` (Nov 30 – Dec 4): **$0**.
**New** = the fixed book + the `wan.py` fix on, run fresh in the real app path.

| # | Kind | Arthur's request (saved project) | Old card |
|---|---|---|---|
| 1 | Short | "Animated stick figure jogging." (`9843bfee`) | 1 step, 5.0 s |
| 2 | Kick | "Animate a stick figure kicking a ball." (his complaint; no saved run, so old is run fresh too) | — |
| 3 | With things | "Animate a stick figure holding an axe, and he uses it to chop down a tree. Chop, chop." (`6eeabcc4`) | 3 steps, 5.5 s |
| 4 | Story | "…opening and eating a banana. He throws away the peel and slips on it when he walks." (`247b6c18`) | 5 steps, 10.5 s |
| 5 | Camera cut | the apple-tree climb, sunset, cut back (`34f6475b`) | 5 steps, 12.5 s, cameraMoves |
| 6 | Place + cut, the longest | the tank on grass with mountains, cut to cockpit (`2505627e`) | 5 steps, 14.5 s, cameraMoves |
| 7 | Edit | the Desert Eagle shot, then "After he shoots the target, I want him to throw away the desert eagle." (`7470a54f`) | 2 steps, 4.0 s, then the edit |

No saved story is longer than 15 s, so #6 is the longest real one.

**Compared on every row:**
- the words Arthur must read (card lines + Sonnet's message);
- stops before making (questions);
- the credits on the gate;
- what H3 was sent (words + seconds);
- the video side by side (contact sheets);
- H3 dollars.

A row is "worse" if any of these is worse (for example, a move skipped or rushed, more words to read, or more credits).

**How it runs:**
- A small node script calls the app's own core: `v1Animator()` → `turn()` → the gate → Animate.
- It uses the same code as the app, with `DIAMOND_V1_OUT_DIR` set to a CLAUDE TEST folder and fake test owner and
  project ids.
- No dev server, no app UI, and Arthur's projects are not touched.

**One thing Arthur must do:**
- Sonnet's key is read only from `ANTHROPIC_API_KEY` in the environment (`generateV1SonnetTurn.ts:17`), and I may not
  read `.env` files.
- So Arthur pastes one command into a Terminal tab that gives the key to that one process.
- Before any paid call, I check that usage recording can't reach the account database without its environment,
  and that no keep-warm pings start.

### Exact expected cost

- **Sonnet:**
  - 9 turns: 7 new creates + 1 new edit + 1 old kick create, at a median of 9¢ each (ledger
    `harness-phase4/review/claude-spend.json`, 21 calls since Dec 2: median 8.7¢, max 50¢).
  - Plus about 21¢ once, to write the prompt cache for the new book.
  - ≈ **$1.00**.
- **H3 at 4¢ a second** (new rows; upper bound = the old cards' seconds + the 3 s scene video each):
  - jog 32¢
  - kick ~20¢
  - axe 34¢
  - banana 54¢
  - tree 62¢
  - tank 70¢
  - Desert Eagle 28¢ + its edit, which re-animates the whole short animation (book edit rule 37), 28¢
  - = **≤ $3.28**. Expected about 20–40% less, because the cards get shorter.
- **Old kick, fresh:** about 28¢ H3.
- **Total: expected about $3.70. Worst case $1.00 + $3.28 + $0.28 = $4.56. Hard cap $4.75: stop before any call that
  would pass it.**
- Nothing is spent until Arthur says OK.

### Arthur's set: the OLD side, measured ($0, Dec 4 ~14:55; the PM runs the NEW side in the app copy)

Measured from Arthur's saved app runs by `set_compare.py` (in my scratchpad):
- "H3 asked" includes the 3 s scene video and the 1 s settle second. H3 $ is that at 4¢ a second.
- "Read" is the words of Sonnet's answers he reads.

| Request | Steps | Card (s) | Step seconds | Words/s | H3 asked (s) | H3 $ | On timeline (s) | Read (words) |
|---|---|---|---|---|---|---|---|---|
| jogging `9843bfee` | 1 | 5.0 | 5.0 | 13.0 | 9.0 | 0.36 | 6.38 | 37 |
| axe chop `6eeabcc4` | 3 | 5.5 | 1.5, 1.5, 2.5 | 30.4 | 9.5 | 0.38 | 6.50 | 74 |
| banana slip `247b6c18` | 5 | 10.5 | 2.0, 3.0, 1.0, 2.0, 2.5 | 24.9 | 14.5 | 0.58 | 11.42 | 63 |
| apple tree `34f6475b` | 5 | 12.5 | 3.5, 1.0, 2.0, 3.0, 3.0 | 22.7 | 16.5 | 0.66 | 11.08 | 80 |
| tank `2505627e` | 5 | 14.5 | 3.5, 1.5, 2.5, 2.0, 5.0 | 30.5 | 18.5 | 0.74 | 14.54 | 80 |
| Desert Eagle `7470a54f` v1 | 2 | 4.0 | 1.5, 2.5 | 37.0 | 8.0 | 0.32 | 4.88 | 114 |
| … after the edit (v3–v5) | 3 | 6.0 | 1.5, 2.5, 2.0 | 36.8 | 11.0 | 0.44 | 7.38 | (same chat) |
| kick | — | — | — | — | — | — | — | no saved old run (the PM runs it) |

Notes:
- Jogging: one 5 s step at 13 words/s, on the timeline as 6.38 s (H3 + the settle second).
- The apple tree's old timeline (11.08 s) is shorter than its card, because the trim cut the sunset.

## Arthur's-set proof, run by the PM in the app copy (Dec 4, 14:54 onwards)
Arthur's yes ("Yes, spend it", $3.70, cap $4.75) was given to the PM directly; the helper stood down. Book switched to the pace fix at 14:54
(`luna-book.json` = `luna-book.pace-fix-dec4.json`; the original is `luna-book.json.backup-before-pace-fix-dec4`), wan fix ON.
Run through the real app copy (Home → plan card → first picture → Make), test account "Teach" (dev credits only), one request at a time.
Old = Arthur's saved runs (old book + old wan.py). Pictures: `ai-animator-set-*-old-vs-new-dec4.jpg` (top two rows old, bottom new, one picture every 0.5 s; the kick every 0.25 s).

| # | Request | Card (old → new) | Timeline (old → new) | Verdict |
|---|---|---|---|---|
| 1 | jogging | 5 s → 5 s, 66 cr | 6.4 s → 4.6 s | about the same; new jogs a bit less (2.5 s vs 4.5 s) and stands ~1.5 s. Not better. |
| 2 | kick a ball | 3 s → 3 s, 58 cr | 4.3 s → 3.0 s | better: foot hits at 1.0 s (was 1.5), ~1.2 s standing (was ~2 s). Ball black + rolls a shorter way (H3 varies). |
| 3 | axe chop | 5.5 s → 5.6 s (1.2 s per chop), 69 cr | 6.5 s → 5.7 s | chops snappier, BUT H3 drew the tree white (outline only). Neither plan names the tree's colour; old got brown by chance. Old weak spot, not from these fixes; seen in the first picture before paying. |
| 4 | banana slip | 10.5 s → 9.5 s, 84 cr | 11.4 s → 10.0 s | better: same story, no dead time, the odd early peel drop is gone. |
| 5 | apple tree + cuts | 12.5 s → 12.5 s, 108 cr | 11.1 s → 13.0 s | **clear pass**: sunset ~4.5 s with the sun really sinking (was ~1 s); after the cut the SAME black-headed boy on the same branch, same tree, same camera, picks an apple (was a yellow head in another tree). |
| 6 | tank + cockpit cut + circle | 14.5 s → 15 s, 106 cr | 14.5 s → 15.0 s | **WORSE**: good = cockpit now its full 2 s, comeback same tank + place. Bad = (a) the first 5.5 s the tank stands still by the crate (H3 drew no driving; Fix 2 "never trim a clip with a cut" kept that dead start; the old trimmer would cut it); (b) the last part "camera circles the tank" is the background sliding with WHITE empty edges (10.5-14 s). Must be fixed before the switch goes fully on. |
| 7 | Desert Eagle + edit "throw it away" | 4.9 s → 3.5 s (73 cr); edit 2.5 s → 1.5 s (40 cr) | 7.4 s → 5.2 s | better: shot at 2.5 s (was ~4 s), throw + landing in 1.5 s; small jump where the edit part starts (old had one too); ends right as the gun lands. First try of the edit failed: "NameError _fills" = the helper's half-finished wan.py edit was live (not the fix itself); retried OK after wan.py was put back. |

**Verdict so far (15:44):** apple tree clear pass; banana, kick, Desert Eagle better; jog about the same; axe white tree = H3 colour guess (old weak spot). **Tank WORSE** (dead 5.5 s start + white edges) → the helper is fixing it in `kimodo/wan_tankfix.py` ($0, saved videos). The switch stays ON only on this Mac's app copy; it is NOT handed to Arthur as done until the tank passes.

## Tank fix (Dec 4, ~15:45, $0): built in a COPY, `kimodo/wan_tankfix.py`; the live `wan.py` is the 14:19 version

**Incident:** I first edited the live `wan.py`. For a moment it called `_fills` before it was defined, and the PM's
Desert Eagle run failed with a NameError at 15:36. `wan.py` was put back to the 14:19 version
(= `wan.py.backup-before-tank-fix-dec4`, sha 53aeec0e). All tank work is now only in `wan_tankfix.py`, which the PM
installs while no animation is running.

### (a) Dead start: root cause, and what the fix can and cannot do

**Cause:**
- H3 drew no driving. It stands at the crate for about 5.5 s, then fires.
- Fix 2 ("keep every asked picture when the card has a camera cut") kept all of that.

**What I measured:**
- The idle start is not frozen: the waterfall and background move about 1.4% of the picture per frame.
- The tree's slowly sinking sun moves less, about 0.5%.
- So no motion meter can cut the tank's idle start without also cutting a real slow sunset. The meter alone can't
  separate "H3 didn't do the asked move" from "a slow shot"; only judging H3's content could, and Arthur's rules
  forbid that.

**The fix (switch only):**
1. **The meter sees colour.**
   - On a full-colour picture (over half of it is ink), a frame also counts as moving when 2% of the whole picture
     changed colour.
   - Black-on-white pictures keep the old meter exactly.
   - Effect: real motion in colour scenes is no longer cut by mistake. The OLD tank's drive is now kept: it lost 2.1 s
     before.
2. **The end of a clip whose LAST card step is a cut-away is never cut** (the sunset, the X-ray, the cockpit).
   - This replaces "keep every picture of a clip with a cut".
   - The START is trimmed again, by the normal rule (the 75% floor).

**Result on the PM's tank video:**
- The dead start goes from 5.5 s to about 2.9 s: the tank fires at about 3 s instead of 5.5 s.
- That is the most the floor allows (at most 25% of the asked time may be trimmed), and the same amount the old code
  would cut from this video.
- **Not fully gone.** Cutting all of it means letting the trimmer shorten H3's video by more than 25%. Arthur's rule
  is "nobody shortens H3's video", so that is Arthur's call, not done here.
- Pictures:
  - before: `docs/ai-animator-tank-start-BEFORE-pm-run-dec4.jpg` (one picture a second; fire at 5.5 s)
  - after: `docs/ai-animator-tank-start-AFTER-tankfix-dec4.jpg` (fire at about 3 s; the cockpit kept whole)

### (b) White edges: root cause and fix

**Cause:**
- **The white is in H3's own video** (raw clip `5555081b…`, frames 12–96, white walls beside the place). We put it there.
- The style sentence H3 gets on every clip ends with "Plain white background". Places have been allowed since Nov 29,
  but `wan.py`'s style line was never changed.
- The comeback now (correctly) starts from the full-colour main-view picture. When the camera circles to parts H3
  hasn't seen, it fills them with white, as told.
- In the old run, the comeback started from the cockpit, so H3 drew a whole new place: no white, but a different look.

**Fix (switch only, in `make()`):**
- When the start picture is a whole place (under 10% white paper), the words "plain white background" are replaced by:
  "the place in the first picture fills the whole picture edge to edge, and wherever the camera moves or turns the
  place goes on in the same look past the first picture's edges, so no part of the picture is ever white or empty paper".
- Such clips get their own cache key, so the old white-edged clip is never handed back.

**Which pictures get the new words (measured):**

| Start picture | White paper | New words? |
|---|---|---|
| Tank scenes | 1.6% | **yes** |
| Apple tree (white sky) | 45–80% | no |
| Trampoline | 91% | no |
| Kick, jog | 96–97% | no |

So the passed apple-tree comeback and all white-paper stories get exactly today's words.

**Not proven:**
- Whether H3 now fills the circle without white needs one new H3 clip of the tank comeback: 5 s × 4¢ = **20¢**.
  This was not run (this job was $0).
- Nothing in our code may repaint or crop H3's pictures (Arthur's rule), so "never white" can only come from H3
  following the words. One paid clip will show whether it does.

### $0 replays on the copy (old file vs the copy with the switch off vs on)

**Switch OFF: identical** to the old code on all 16 clips (the 14 before + the 2 new tank clips) and all 3 comeback
choices.

**Switch ON:**

| Clip | Pictures kept (switch on) | Change |
|---|---|---|
| Tree clip 1 | 242 | the whole sunset (~4 s) |
| Tree comeback | 106 | was 95: its first 0.5 s is no longer cut, because the colour meter sees motion there |
| Trampoline X-ray | 173 | X-ray 1.2 s |
| Old tank | 242 | the drive is kept |
| "Sits inside" | 225 | H3's whole 5.4 s cut-away |
| NEW tank clip 1 | 180 | starts at H3 frame 63 |
| Excavator and the moving cut-away | unchanged | — |
| All 5 white-paper clips | unchanged | — |

**Comeback pictures:** tree = 146 (the boy on the branch), tank = 139 (the tank on the grass), trampoline = 143.

### Tank after the tank fix (installed 15:47 from wan_tankfix.py; re-made 15:50, 98 cr)
Picture: `ai-animator-set-tank-after-fix-dec4.jpg` (top = first new run, bottom = after the fix).
- White edges GONE: white share ≤ 3% on every 0.5 s (was up to 74%). The closing circle shows the real tank from other sides.
- Cockpit cut full 2 s; comeback same tank, same place.
- Start: ~3 s standing before the shot (was 5.5 s). H3 drew no driving; trimming more = cutting H3's video by > 25% → Arthur's rule "H3's video length is untouched" → his call.
- Total spend for the whole set incl. the tank re-make: H3 ≈ $2.82 + Sonnet ≈ $0.9 ≈ **$3.70** (cap $4.75).
**Verdict:** no row is worse than the old app any more except the tank's ~3 s still start (the old one instead lost the drive and jumped straight to the shot). Switch stays ON in the app copy.
