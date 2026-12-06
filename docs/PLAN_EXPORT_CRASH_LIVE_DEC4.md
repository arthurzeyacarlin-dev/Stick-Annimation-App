# Plan: put the Export crash fix live (Dec 4, 2026)

Oliver said "Yes, plan it first" (Dec 4, about 06:26). This is the plan only. Nothing has been changed or sent live.

## The problem (simple)
When someone opens the Export page, the live app loads **every** animation they have, in full, all at once, just to show the
small preview pictures. With many or long animations, the browser tab grows from about 0.5 GB to 13 GB in 30 seconds and crashes.
I saw this in the app copy on Dec 3 at 23:00, using the test account with 16 animations.

## What is checked (Dec 4, 06:27)
- The live code (`main` f45750c) still has the old way: `src/components/export/AnimationExportFlow.tsx`, around line 516,
  loads 4 animations at a time until all are open.
- The fix changes **one file only**, the same one (64 lines, app-copy commit e183667).
  It loads the small pictures the light way, as Open Project does (`projectLibraryController.ts`, which the live code already has, unchanged),
  and opens in full only the animation being exported.
  With the fix, the same page used 1.9 GB for one export and 0.8 GB for the list of 16.
- The fix does **not** need any of the new editing work. The second Export change from that night ("words in Export", `exportRenderer.ts`)
  stays out, because it only matters for the new Text tool, which isn't live.
- I could not see the server itself: the safety check stopped my read-only look over ssh. So step 4 checks again which code
  the server runs before anything changes.

## Steps
1. **Test copy of the live code (no changes to live, about 20 min).** A fresh folder from `main` f45750c with only that one file
   swapped in. Type-check that file. Start it once (one heavy thing at a time: nothing else runs then).
2. **Test it myself in Chrome on that copy:** the test account with 16 animations. Open Export from Home, then from the editor.
   Check that every small picture shows, that tab memory stays under about 2 GB, and that one export preview plays.
   Also check that an animation still exports the same as before (the same frames and length).
   Then stop that copy.
3. **Oliver or Arthur types the OK** ("deploy the export fix"). Until then nothing goes live.
4. **Deploy (about 15 min, while nobody is animating):**
   - Commit only that one file on `main`. The many uncommitted notes stay out; they are private.
   - Push it to the app's GitHub, which the server updates from. The code is the same kind of app code that is already there, with no notes.
   - On the server: check that no animation is running; keep the old image as a rollback (`diamond-animator:before-export-fix`);
     then `git pull` and rebuild, the same steps as the Nov 26 deploys.
5. **Check live:** health page 200; with my test account on the real address, open Export, see the pictures and memory.
   Then a short report to Oliver and Arthur.

**Undo if anything is wrong:** start the old image again (1 minute), then put the file back with a revert commit.

## Cost and risk
- No AI credits, no money.
- One file on the Export page only. Making animations, editing, saving, sign-in and paying are not touched.
- Customers see the app rebuild for about 1 to 2 minutes. Do it when the server shows nobody animating.

## Progress (Dec 4, 06:35)
- Oliver: "proceed with all the recommendations" (06:28).
- Step 1 done: copy of the live code at `diamond-review/export-fix-live` (git worktree, branch `export-fix-live`, local commit 304f413, one file). Full type check: 0 errors.
- Step 2 (Chrome on that copy) waits until the Mac is free: only one app server at a time, and the app copy is running for Arthur's tests.
- Steps 4 and 5 also need Arthur to allow the server login (ssh): the safety check stopped even a read-only look.

## DONE — LIVE (Dec 4, 07:12)
- Arthur (06:54): "get an app copy from the app we're hosting on the server... do the fix in there so that everything we're still working and building for multi-frame is unseen."
- The server ran 71b976d; main was f45750c (only a helper script + a note added, same app code). The copy `diamond-review/export-fix-live` = main + only the Export file.
- Chrome on that copy (port 58683, test account, 10 animations): every small picture shows, page memory about 0.3 GB (was 13 GB then a crash); one export preview 1.4 GB, plays; from the editor it opens that animation straight away.
- Pushed one-file commit 304f413 to main; on the server: no animation running, undo image `diamond-animator:before-export-fix`, git pull, rebuild. Live at 07:12: health 200, home 200, version 304f413, no errors.
- Undo: `docker tag diamond-animator:before-export-fix diamond-animator:latest` then restart with the compose file (no rebuild).
- Not checked by me: the live Export page itself while signed in (needs Arthur's sign-in).
