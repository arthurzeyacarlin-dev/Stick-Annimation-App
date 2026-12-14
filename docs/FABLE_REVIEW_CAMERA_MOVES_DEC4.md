# Fable's review: everything where the camera moves (Dec 4, 2026)

Read only: no code changed, no paid calls, no whole-clip runs. Nothing is built until Arthur / Oliver say so.
Marks: MEASURED (I ran it), READ (in the code, file:line), THINK (my judgement).
Code read: `diamond-review/hand-editor-mf/src/lib/multiFrame/`.

## Recommendation first (simple)

The app does not have ONE answer to "where is the camera on this picture?". It has three different answers in three places, and each one says "the camera did not move" whenever it is unsure. On a clip where the camera really moves, they are wrong together, and every tool built on top breaks in its own way. That is why we keep fixing it and it keeps coming back.

**Do this:** build one camera measure for the whole clip, prove it on its own, and make every tool ask that one. Do NOT tune the old numbers again.

**For version 1:** build and prove the camera measure (3 to 4 hours), then wire it into "remove a big thing" (4 to 6 hours). Leave "feet stay" out of version 1 and keep the workaround (move the man too).

## The root cause

**1. Three camera measures, none shared.**
- READ `sceneGuide.ts:14-75` (`measure`): used for drawings on scenery and "behind him".
- READ `bodyGuide.ts:69-77` (`slid`): a second, separate measure, used by the body reader and by `manPart.ts:31,52,55,71,74` and `bodyPart.ts:22` (what is him, what is the thing he stands on).
- READ `goneStill.ts:58` and `pieceTrack.ts:535-537` (`stillBehind`): removal uses NO camera at all. It compares the same pixel spot on every picture. When that fails it gives up: `goneStill.ts:70`, comment "(the camera moves)". No tool in the removal path imports `slidesOf` (READ: only `sceneGuide.ts`, `behindHim.ts`, `v1FixVersion.ts:21,764,766` do).

**2. Both measures fall back to "camera stands still" when unsure.**
- READ `sceneGuide.ts:68`: `b = [0, 0, stay]` if the fit is under 0.42 or the blocks do not "agree".
- READ `bodyGuide.ts:70,74`: `return [0, 0]`.
- These gates were set on clips with a still camera and clean lines. Soft shading (a gradient sky, a shaded ring) gives a low fit, so the gate says "still".

**MEASURED on the skate ring clip (4762), first 61 pictures:** the app's own `slidesOf` says the camera is at x = 0 on every picture (fit 0.35 to 0.45, under the gate). A plain brute-force check (slide each picture over the one 5 before it, try every shift, take the best; 40 lines, no gates) says:

| picture | 20 | 40 | 60 |
|---|---|---|---|
| true slide (px) | -612 | -1212 | -1724, and 132 down |
| app says | 0 | 0 | 0, 12 |

By eye on the contact sheet the ring's edge moves about -625 and -1180: the brute-force number is right. Caveat: I ran it without the body reading (`him = null`); the app passes it, but that only hides the man, it does not loosen the gates.

**How this explains the three repeats:**
- **Row 7e (ring):** removal looks for the ring at the same spot (READ `goneStill.ts:58`); it is 612 px away on picture 20, so "not found". THINK: the pale smear on his own frame is a second, smaller thing: the test rub-out box ends at x = 1540 but the ring's floor shadow reaches about x = 1740, and the shadow rule (`goneStill.ts:45-49`) only works on white paper, not on a grey floor.
- **Feet stay:** the dropped patch split "him" from "the thing" with `b.slid` (READ `feet-stay-dec3.patch`, `manPart.ts`). `slid` is wrong on 145-156 of the trampoline clip, right where the trampoline was moved (picture 157). THINK: wrong camera = scenery cells land on his feet = debris and rim pieces. Even with the right camera, feet touching a thing are hard to separate.
- **Point E (`slid` 175 of 195):** same fallback to zero. Not re-measured today (a whole-clip run is not allowed in this review); the PM's number stands.

## The one design

**One camera track per clip, measured once, asked by everyone.**

1. **Measure (replaces the inside of `measure` in `sceneGuide.ts`; `slidesOf` and its per-clip cache at lines 77-83 stay).** For each picture: hide the man (already done, line 22), then try EVERY shift against the picture before it on a small copy, and take the best. No hill-climb from zero, no "stay" default. Add them up along the clip.
2. **Check itself instead of gates.** Also measure picture i against picture i-5 directly. If the chain and the direct jump disagree by more than a few pixels, that stretch is marked "not sure" (fit 0), never silently 0. A cut stays `null` as today.
3. **The one real trap (THINK):** a man on white paper with only a ground line. A ground line looks the same wherever it slides, so a full search could follow the man. Keep today's rule (`sceneGuide.ts:52,65` `canX`): left-right only counts when upright scenery edges exist in more than one part of the picture.
4. **Everyone asks it:**
   - `goneStill.ts:58` and `stillBehind`: compare spot q on his picture with q + slide on picture i. The clean place is filled once (`fillHole`) and slid along, so it cannot flicker.
   - `bodyGuide.ts`: fill `slid` from the track (divide by 4 for its cells) and delete `slide()`. This changes the body reader, so it needs the 37-clip exam.
   - `sceneGuide`, `behindHim`: already use it.

Not covered: zoom and turning cameras (shift only). There the honest answer is "not there, left alone".

## Cheapest proof (offline, camera only, small pictures, one clip at a time)

1. Ring clip: within 8 px of -612 / -1212 on pictures 20 / 40, and the ring's edge by eye on 60.
2. Trampoline clip (t22v2): within 8 px on all 195 pictures, including 94-102 and 145-156.
3. Every clip in `big/dirs.txt` with a still camera: stays at 0 (within 8 px) on every picture. This is the test that the new measure does not invent slides.
4. Only then one removal run: `ring` case in `run.mjs`, pictures 0, 20, 40, 60: ring gone on all four.

Pass = all four. If 3 fails on white-paper clips, stop and say so; do not add gates one by one.

## Size and version 1

| Piece | Hours | Version 1? |
|---|---|---|
| One camera measure + proofs 1 to 3 | 3-4 | Yes |
| Removal uses it (row 7e) + proof 4 + Chrome test | 4-6 | Yes, if proofs 1 to 3 pass first time |
| Body reader uses it (`slid`) + 37-clip exam | 3-4 | Only if the exam shows no clip gets worse |
| Feet stay on a moved thing | unknown, 6+ | No |

**Honest workarounds to show users if it is not built:**
- Camera moves + big removal: "The camera moves in this clip, so this only changed this frame. Remove it on a few more frames, or ask the AI to make the clip again without it."
- Feet: "Move the figure too" (already the workaround in row 8).

THINK: Sonnet already asks H3 for a still camera (ARTHUR_RULES section 1), so moving-camera clips are the minority. That is why the first piece (3 to 4 hours, proven alone) is the safe bet, and the rest follows only if it passes.


## PM result of the build (Dec 4, 07:35) — proof 3 FAILED, parked
Built in the test copy only (`hand-editor-mf/src/lib/multiFrame/cameraTrack.ts`, `cameraShift.ts`, wired into `trackServer.ts` / `v1FixVersion.ts` / `applyPool.ts`; NOT installed in the app copy).
- Proof 1 (ring 4762): PASS. Frame 20 -628 (eye -625), 40 -1220, 60 -1744/136 (Fable -1724/132). Old measure: 0.
- Proof 2 (trampoline t22v2): PASS, 195/195 within 8 px of the old good measure, also across the one X-ray picture (a scene that comes back after a cut).
- Proof 3 (still clips stay still): FAIL on 8 clips by eye (contact sheets): 1a2e horse, 4105 punching bag, 4442 jump, 8ce7 two fighters, ee2c flip, f456 fight, leg17 two men, 79c6 runner; a9cd dragon gets a false cut. People and animals that move by themselves pull the measure (offline it runs without the body reading; one rule was added - every part of the picture votes - which fixed a banana and a walker, not these).
- As Fable said: no more gates one by one. Parked. Workaround for version 1: the honest message on a moving-camera removal. Next attempt, if ever: measure only on what is NOT a figure (the body reader's masks for every person, not only "him"), or Fable round 2 with these 8 sheets.
