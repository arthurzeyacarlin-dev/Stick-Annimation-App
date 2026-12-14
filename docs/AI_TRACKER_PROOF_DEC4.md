# AI tracker proof on Arthur's own clip (Dec 4, 2026, 09:25)

Arthur's OK (09:15): download PyTorch, SAM 2 code and the SAM 2.1 tiny model; free test. Installed in `diamond-review/sam-test/` (own Python folder; torch 2.5.1 on Python 3.9, SAM 2 from Meta's GitHub, `sam2.1_hiera_tiny.pt` 156 MB from Meta's download site). Cost: $0.

**Clip:** Arthur's "man chops a tree" (`6eeabcc4/a00709f4`, v1, 156 frames, 1984x1116), the clip where Multi-Frame failed everything. Every 6th frame (26 frames), one click per thing, SAM 2 follows it forwards and backwards.

| Thing | One click on | Found | Pictures |
|---|---|---|---|
| Axe head | frame 122 (where Arthur painted it) | **24 of 26**, also every frame where the blade is in the trunk (30, 36, 60-78: where the old tracker failed). Missed 48 and 54 (axe high behind his head, fast; 6-frame gaps in this test) | `docs/sam_axe_arthurs_clip_dec4.jpg` |
| Tree | frame 0 (the trunk) | **26 of 26**, through the fall; after the cut it follows the falling top part, not the stump | `docs/sam_tree_arthurs_clip_dec4.jpg` |
| Background (paper) | frame 0 (empty paper) | **26 of 26**, everything except man, axe and tree | `docs/sam_bg_arthurs_clip_dec4.jpg` |

**Speed on this Mac's processor:** 2.4 s per frame for one thing, 3.9 s for two (the Mac's graphics chip failed on a number format; not needed). A 156-frame edit = about 6 minutes on this Mac: fine for testing, too slow for customers.

**Cost to run it for customers (under a penny):** on a rented graphics card that only runs while it works (for example Modal, L4 or A10 card, about $0.0002-0.0003 per second), a 156-360 frame edit takes about 10-30 s including start-up = about 0.2-0.8 cent. NOT measured yet: needs the account and a real run. A hosted per-frame service (fal SAM 3, $0.005 per 16 frames) = about 5 c per edit: over the limit.

**What it changes:** the thing is found as a WHOLE thing by an AI trained on millions of videos, not guessed from a few pixels by ~300 hand-set numbers. Its output is a mask per frame: the same thing the old trackers returned, so the painting code stays.

## In the real app (Chrome, Dec 4, 09:45-09:53, a COPY of Arthur's clip: "CLAUDE TEST 27 tree copy", his own project untouched)
Multi-Frame now asks the AI tracker first (`src/lib/multiFrame/samTrack.ts`, `trackServer.ts` trackOn, `v1FixVersion.ts` samPlaces); the service is `diamond-review/sam-test/serve.py` (127.0.0.1:58791, started by `backups/start-sam-service.sh`, launch entry "sam-service"). If the service is not running, Multi-Frame works as before.
1. **Axe colour (Fill blue on the axe head):** "Done: new colour on 156 frames". Blue on all 12 frames looked at, also 26-72 where it failed this morning (`docs/ai-tracker-axe-real-app-dec4.jpg`). AI: 156/156 in 62 s. Flaw: the panel first guessed "you added something" (one tap on Recolour the thing); his Fill also ran into the handle, which comes out blue on some frames and half on others.
2. **Leaves on the tree (Pencil scribble on frame 1):** "It rides along: 156 of 156". On top of the tree on all 11 frames looked at, turning with the fall, ending at the log's tip (`docs/ai-tracker-leaves-real-app-dec4.jpg`). The axe change before it stayed.
3. **Background colour (Fill on the empty paper):** the whole background turns that colour at once (the project's Background Color; before, the Fill tool cancelled it as "leaked" and nothing happened). Kept after saving.
**Speed:** about 1 minute per change on this Mac (free). Customers: a rented graphics card, ~0.2-0.8 c per change (not measured yet).
**Not done yet:** an exam on other new clips; the add-vs-recolour guess; production hosting under a penny.
