# Memory on coloured clips: cause found, fix planned (Dec 3, 2026, 10:15)

**Status (Dec 3, 12:25): BUILT, INSTALLED in the app copy, TESTED in Chrome. Not committed, not live.** Backup of the result: `backups/HAND-EDITOR-DEC3-1300-INSTALLED-NOW/` (`src` + `route.ts`). Undo: `backups/HAND-EDITOR-DEC3-1030-BEFORE-MEMORY/UNDO.sh` (close the app's tabs first).

## Result, measured in Chrome with the installed code (8 GB Mac, development build)
| Mine (coloured, 208 pictures) | Before | Now |
|---|---|---|
| All pictures packed | no (1,700 MB) | yes (351 MB) |
| More for each edit on all frames | 1,700 MB | about 10 to 30 MB |
| Tab after 1 edit, settled | 7.0 GB | 2.2 GB |
| Tab after 4 edits in one session | not possible | 3.1 GB |
| Highest moment | 8.7 GB | 3.4 to 3.7 GB (4.4 in one session that had another project open before) |
| First answer after a drawing | about 45 s | about 1 to 8 s when the clip was read ahead |
| Downloaded for one drawing | about 600 MB, three times | 2 MB, and the clip once when it is put on |
| Putting it on | 56 to 76 s, page dead about 30 s | 41 to 51 s, longest freeze 0.8 s (4 s before the camera-cut fix) |
| Playing | 14 to 20 pictures a second | 19 to 20 (asked: 24). Not solved |

| Two people (white paper, 279 pictures) | Before | Now |
|---|---|---|
| Freeze while putting on | 5.7 s | 0.3 s |
| Pictures packed | 60 MB | 38 MB |
| Playing | - | 24.1 a second |

Undo x4, Redo x4, save, close, open and Watch: right (two people), the same on the mine except the Redo bug below, which was found there and then fixed.

## What was built
1. `framePictureStore.ts`: one exact packer (QOI-like, bands of 65,536 pixels, equal bands held once). `letPixelsGo` / `transfer(0)`: memory goes back AT ONCE. `transfer()` without 0 frees it only at the browser's next clean-up (that was 7 to 9 GB in one long step).
2. The hand editor asks ONE picture at a time (`onePicture` in `v1AnimatorCore.ts`, `&picture=K&of=N` in the route, `load` in `fixPictures`). TRAP: his next strokes are added to the SAME version's folder on the server (amend), so a picture once read is remembered and never asked again.
3. Every clip is made for the canvas picture by picture while it comes in (`ahead` in `v1CanvasPlacer.ts`, `makeEnginePictureAhead` in `engineBlockScene.ts`, `makePicture` on the bridge); small stand-ins are placed, so placing takes 15 to 60 ms. If the page got another shape meanwhile, the placing throws once and the next try is the old way.
4. `adoptSnapshot` keeps a packed picture packed (it took the unpacked stand-in and put all frames back raw). `cameraShots` (Background layer) takes its sample points once per picture.
5. **Redo bug (older than today):** after Undo, the app's Redo put the change back on the canvas but the AI's version stayed behind, because the check was skipped when the panel showed step 2 and Redo went to another frame. Fixed in `V1FixBar.tsx`, tested 6 -> 4 -> 6.
Tried and taken back: keeping the cut-out of the Background layer packed (240 MB more on the dark mine, not smoother).

## Still open
- Mine plays 19 to 20 a second instead of 24: the page's own work per picture was 29 ms, with the cut-out kept 16 ms, and the speed stayed the same, so something else is the limit (the Mac was swapping). Test on another computer.
- Opening the mine freezes the page for 3.6 + 2.7 s.
- The app server stands at 2.5 to 5 GB in the development build. Of that about 0.8 GB is what Multi-Frame remembers on purpose (1 to 3 clips). Measure the production build.
- 31 to 43 s of "putting on" is the server writing 208 pictures (21 to 30 s when the Mac is calm). 600 MB per edit is also a long download for a customer with slow internet: not tested.
- Disk: one coloured version is 310 to 411 MB (list row 22).

(Below: the plan as it was before building.)

## What was measured (Chrome, app copy, CLAUDE TEST 18 "mine", 208 pictures, 1 small edit)
| | Mine (coloured) | TEST 17 (279 pictures, white paper) |
|---|---|---|
| Pictures in memory after opening | 1,700 MB | 77 MB |
| After ONE edit on every frame | 3,400 MB | not measured |
| Tab, opened / after one edit | 2.6 GB / 7.0 GB | about 2.0 GB (the same tab, just after the mine) |
| Graphics process after one edit | 2.1 GB | 0.6 GB |

## The causes
1. **The packer of Nov 14 gives up on coloured pictures** (`framePictureStore.ts`, `packPixelData`: saves less than half = left raw). It only packs runs of one colour. Simple clips get to 2 to 6 % (up to 30 %), the mine only to 62 %. 3 of the 37 key clips are left raw (3cf2, a9cd, ca46 = mine). So every edit adds the whole clip again, raw (1.7 GB), and the Undo steps keep them all.
2. **The clip is downloaded as text 3 times per edit** (opening Multi-Frame, putting on, after it): about 600 MB each time. `v1AnimatorController.ts` keeps at most 200 MB of it (`V1_KEPT_PICTURE_TEXT`), so a coloured clip is never kept and is asked again. It is probably also a part of the 40 s.
3. **The placer keeps the 208 decoded images** (`v1CanvasPlacer.ts` `decoded`): 572 MB of text, up to 1.8 GB decoded, after they are on the canvas.
4. Ready-made canvases for playing: up to 400 MB, paid twice (tab + graphics process). Budget of Nov 14, works as planned.

**Not a growing leak:** the last closed project stays in memory until the next one is open, then it goes (279 pictures live after opening and closing twice, not 558). Only seen in the development build.
**Not explained yet:** the app server stands at 3.4 to 3.8 GB while idle. It builds those 600 MB answers; must be measured on the real (production) server.
**Disk, worse than written before:** one version of the mine is 310 to 411 MB on the disk (white-paper clips 33 to 113 MB).

## The fix (simple, exact)
1. A second packer for pictures the first one gives up on: QOI-like (about 40 lines), in bands of 64 rows; equal bands are kept once (the same sharing as now). Lossless.
2. Ask the server for a version's pictures once per edit; let go of the decoded images and the text after placing.
3. Pack while placing, so the peak of placing is lower.
4. Playing: a band picture takes 14 ms to unpack here (slowest 30; a frame at 24 a second has 41 ms). On a slow computer that can be too much: the next pictures are unpacked ahead while playing.

## Simulated (`backups/mf-tools/memory/bands.mjs`, every 8th picture, multiplied up; every band came back exact)
| Clip | Raw, all versions | New way | Per extra edit |
|---|---|---|---|
| Mine, 5 versions | 8,445 MB | about 461 MB | 3 to 57 MB instead of 1,689 |
| TEST 16 (grass), 4 versions | 6,044 MB | about 172 MB | 3 to 48 MB |

## Gate before Arthur sees it
All tests; mine clip in Chrome: 5 edits, Undo and Redo through all of them, save, close, open, export, play at 24 a second; every picture pixel for pixel the same as before. Goal: the tab under 2 GB after 5 edits (a goal, not proven: placing itself still has a short peak). Estimate 5 to 7 hours with testing.

## Tools
`backups/mf-tools/memory/`: `packtest.mjs` (which clips stay raw), `codec.mjs` (the packer), `bands.mjs` (the simulation), `mem.sh` (tab, graphics process, server, swap). Paths inside point to the session's scratch folder (`d3.txt` is beside them).
