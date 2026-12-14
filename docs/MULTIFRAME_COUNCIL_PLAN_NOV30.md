CHAIR'S DECISION: FINAL MULTI-FRAME PLAN (about 3 hours of building, proven offline before Arthur sees it)

Short answer to "why is it still not right?"
The motion brain (flowTrack.ts) is the best we have had, but four things around it make it feel like a "destroyer":
1. It is never unsure. Every frame is either "changed" or "not there", so a wrong guess is changed silently.
2. What he checks is not what gets changed. Put-on works the tracking out again, so it can differ from what he saw:
   - v1FixVersion.ts makeFixVersion calls trackOn again and calls trackFromBox again inside put-on (about lines 860 to 887).
   - The `kept` cache holds only 2 results (trackServer.ts line 91).
3. His corrections do not stick:
   - The `corrections` Map in trackServer.ts holds at most 4 seeds and lives only in memory.
   - refine() in V1FixBar.tsx stops at the first lost frame (`if (!q) break`) and leaves the old wrong boxes beyond it.
   - teach() empties keysRef and moves.
4. There are real destroyer paths that paste or rub out by rectangle when the thing is not found:
   - v1FixVersion.ts about line 900: `if (!n && patch) applyFix(...)` pastes his own drawing.
   - The next line rubs out what is inside his box.
   - V1FixBar.tsx about line 799 tells him "I rub out what is inside your box".

None of this needs a new brain to fix. All three critics also agree that every big rewrite (DIS flow, graph cut, Viterbi, TLD, a new painter) is several days of work, would put the 10 passing exam cases at risk, and cannot be proven in 1-3 hours. So we keep the brain and make the tool honest and its learning permanent, then measure. Brain upgrades come next round, only where the bench shows a gain.

Go-live (timer ends 11:26): none of this goes into go-live. Multi-Frame ships exactly as it is today. Whether Multi-Frame on AI frames stays visible at go-live is Arthur's and his dad's call. Each step below still needs Arthur's OK before building (AGENTS.md workflow).

App copy: /Users/arthurcarlin/Projects/diamond-review/hand-editor. Never restart it. One heavy thing at a time, never alongside the dev server. Check free disk first.

---------------------------------------------------------------
STEP 0: Find out what his last failed test actually did (15 min, read-only)
---------------------------------------------------------------
- What: read his newest version folders under the app copy's output/ folder (layers/, k####/s#### and the fix version written), the server log lines from his last Multi-Frame run, and the client's existing `window.__fixLog` entries if a log copy exists.
- Goal: rebuild the exact case: which thing, which edit, which frames went wrong, how many drags.
- It becomes exam test #11 (and #12...).
- Which hard case this closes: "it still doesn't work (no specifics)". We stop guessing.
- Proof: a one-paragraph case description with frame numbers, checked against his pictures. If it cannot be rebuilt, we say so and Step 5's recorder catches the next one.

---------------------------------------------------------------
STEP 1: Remove the destroyer paths and the "unlearning" bugs (30 min)
---------------------------------------------------------------
Files: src/lib/ai/v1Animator/v1FixVersion.ts (makeFixVersion recolour branch) and src/components/workspace/ai/v1/V1FixBar.tsx (refine, teach).

a) No pasting his drawing. In makeFixVersion, `if (!n && patch) applyFix(raw, [], patch, ...)` must not run when the brain path is used (`op.recolor.track` set).
   - If the thing is not found, the frame stays byte-identical (hard-linked as today).
   - The older line way (bike wheel) is untouched.
b) No rubbing out by rectangle. The line after it, `if (!n && !over && op.rub?.length && op.recolor.to === null) applyFix(raw, op.rub, ..., true)`, gets the same rule on the brain path.
   - In V1FixBar.refine, the "remove, can't make it out" branch (about line 799) no longer says "I rub out what is inside your box".
   - It goes down the same path as recolour: the frame goes back to grey, and the message says it is left alone.
c) No old guesses past a break. In refine, at `const q = byPicture.get(pic(f)); if (!q) break;`, the frames from f up to the next frame he placed are deleted from `next` (their old boxes came from before his correction).
   - They now show as "left alone" (Step 3), never as the old wrong box.
   - Frames HE placed are never touched (that check is already there).
d) teach() keeps his work when the thing is the same.
   - Today: `foundFor.current = null; keysRef.current = new Set(); setMoves({})`.
   - New: clear keys and moves only when the newly taught thing is really different, meaning the new box overlaps the old home box by less than 50%.
   - Otherwise keep keysRef. When boxes are found again for the new seed, the placed frames stay as anchors (refine already treats `keys.has(f)` as a stop).
   - During the build we check in code that findAll respects keysRef. If it does not, it gets the same `keys.has` guard.
- Hard cases closed: "Done: gone on 76 frames" when it pasted or rubbed where it found nothing, "dragging makes it mad", "it repeats mistakes".
- Proof:
   - The 10 exam tests still pass.
   - New check on every exam test: on frames where the brain found nothing, the output file is byte-identical to the source (inode or byte compare).
   - Replay of the Step 0 case.

---------------------------------------------------------------
STEP 2: One answer, kept on disk, used by both the boxes and put-on (60 min)
---------------------------------------------------------------
File: src/lib/multiFrame/trackServer.ts, plus small edits in v1FixVersion.ts.

a) A new function `decided(file0, seed): Map<frame, {mask, state}>`, the single source of truth.
   - Start from trackOn's masks.
   - For each frame, take the mask from the nearest correction (today's correctedMask logic).
   - findPlaces (the box positions) and makeFixVersion BOTH read it.
b) Corrections go on disk instead of the 4-entry Map. Write <prevDir>/multiframe/<short hash of seedKey>.json with:
   - each correction: {at, dx, dy, first, last};
   - the corrected masks, run-length coded, cropped to their box (a few KB per frame);
   - the state per frame (Step 3).
   Rules for the file:
   - It is a cache next to the version's frames. It is not saving, not user data, and never .local/.
   - If it is missing or unreadable, we fall back to tracking again.
   - It is dropped when the version folder changes.
   - It is loaded on the first trackOn for that seed, so a server restart forgets nothing.
c) Put-on stops re-tracking.
   - Remove the trackFromBox call inside makeFixVersion.
   - trackOn stays only as a cache read (it is in memory or on disk already).
   - Where the box he left disagrees with decided() (the existing `agrees` test), the frame is NOT re-searched at put-on. It is left alone and counted: "frame 41 left as it was: your box and the thing disagreed there".
   - With corrections on disk, disagreement should be rare and is honest when it happens.
- Hard cases closed: "learning is lost when the server restarts", "what I approved is not what I got", and part of the 15-30 s put-on (no re-tracking).
- Proof (offline scripts, one at a time):
   - IDENTITY: on every exam test, the pixels changed by put-on lie inside decided()'s mask, dilated by 3 px at full size. Zero changed pixels outside it. If not, the build fails.
   - RESTART: script A runs trackFromBox for one drag and writes the file. A separate script B (fresh process, empty module memory) reads decided() and must give the identical mask for that frame and for the frames it re-followed.
   - TIMING: put-on time on the dragon and the frisbee, before and after, logged per phase. Reported as measured numbers, not promised.

---------------------------------------------------------------
STEP 3: An honest third state: "left alone" (45 min)
---------------------------------------------------------------
File: src/lib/multiFrame/flowTrack.ts trackThingFlow (record it only; stepFlow is unchanged). The state travels through trackServer to findPlaces, makeFixVersion and V1FixBar.

The rules use only signals we already compute. A found frame is UNSURE if any of these holds:
- it was reached by findByMakeup after a gap (d.gap > 0) or by the gap fill;
- looksLike(B, m) < 0.6 * look0 (the pass bar is 0.5 * look0: it passed, but only just);
- rimLike(B, m) > rim0 + 0.15. It is merged with more of its own colour than on his frame. This is the black-hand-on-black-leg signal, and it works even where the rimMax gate is off (rim0 > 0.6);
- the mask size jumped by more than 1.6x or less than 1/1.6 compared with the frame before;
- it lies past a break in a refine re-follow (Step 1c).

Everything else that was found is SURE. Not found is GONE (as today).

What each state does:
- Put-on changes ONLY SURE frames and frames he placed. UNSURE frames stay byte-identical and are counted on the button: "Put on 140 frames, 4 left alone".
- UNSURE boxes are drawn dashed. No new buttons and no tour.
- If he drags a dashed box, that frame becomes an anchor as today.
- Hard target, measured: unsure frames are at most 5% of the frames the thing is truly on, over the exam. If we miss it, the thresholds above are tuned on the 10 tuning tests only. We do not push the work onto him.
- Hard cases closed: confident-wrong frames (the rider's leg, the nicked black leg, re-finds onto the bushes or the twin) are no longer changed silently.
- Proof, on every exam test plus the Step 0 case:
   - (a) WRONG EDITS: frames changed where the thing is not there = 0;
   - (b) every frame the PM judges wrong on the contact sheet was UNSURE or GONE, never SURE;
   - (c) unsure rate at most 5%;
   - (d) ninja, horse and black dash: 0 changed pixels on the leg or the sun (contact sheet at 4x zoom).

---------------------------------------------------------------
STEP 4: Show the real change on the frame he is looking at (45 min; built only if Steps 1-3 pass)
---------------------------------------------------------------
- Server: a light reply next to findPlaces returns decided()'s mask for ONE frame (run-length coded, half size, cropped) plus its state.
- V1FixBar: draw it under the box on the current frame only, so it is safe on phones:
   - for a recolour, the new colour at 70%;
   - for a remove, a light checker pattern.
- This works on HIS OWN frame too, so a messy scribble that grabbed the leg is visible before anything is followed. Anchor 0 is no longer a hidden guess.
- The box stays exactly as it is now (his blue-box way).
- Hard cases closed: "the box looked right but it ate the rider's leg" becomes visible before he presses. A bad seed from a messy brush is caught on frame 1.
- Proof:
   - Screenshots in the real app copy (no restart, dev server already running, nothing else heavy) on the horse, ninja hand, frisbee and boat pole. Each shows the tint matching what put-on then changed.
   - The PM checks them before Arthur sees anything.

---------------------------------------------------------------
STEP 5: Flight recorder (20 min, anytime; changes nothing the tool does)
---------------------------------------------------------------
- New file src/lib/multiFrame/flightLog.ts, called from followFixOps, the box-correction route and makeFixVersion.
- It appends one JSON line per event to <prevDir>/multiframe/log.jsonl:
   - the seed bounding box and size;
   - each drag (frame, dx, dy);
   - the per-frame state counts and mask boxes;
   - timings.
- Hard case closed: his next "it doesn't work" becomes a test we can replay, so he never has to explain it again.
- Proof: one exam run produces a log, and a replay of it reproduces the same decided() masks.

---------------------------------------------------------------
THE BENCH (runs between steps, one script at a time)
---------------------------------------------------------------
- The 10 exam tests plus the Step 0 case(s), with these new numbers on each:
   - wrong edits = 0;
   - changed pixels outside decided() = 0;
   - byte-identical unfound and unsure frames;
   - unsure rate at most 5%;
   - first box within 5 s (unchanged path);
   - put-on time (measured).
- Three synthetic paste cases, built from his real frames. A real cut-out (the extra hand, the dash, the frisbee) is pasted with its known mask along a known path onto his real background frames, so the true mask is exact:
   1. a black hand crossing a black leg;
   2. on 3 of about 170 frames only;
   3. a same-colour twin nearby.
- Bars on the paste cases:
   - 0 frames changed where the pasted thing is absent;
   - on SURE frames, overlap with the truth at least 0.9;
   - changed pixels outside the truth + 2 px below 0.5% of the thing's size.
- Nothing goes to Arthur unless every bar passes. If a bar fails, we tell him the number plainly, not "done".

---------------------------------------------------------------
WHAT WE DELIBERATELY WILL NOT DO NOW, AND WHY
---------------------------------------------------------------
- DIS/census flow both ways, RANSAC clusters, graph cut, presence Viterbi, TLD detector (member 1): days of work, heavy on 8 GB, and it replaces the stepFlow chain in one swap. The critics showed that inside flat black it agrees with itself while wrong. Next round, only where the bench shows stepFlow is the thing that fails.
- The thing model with yes/no examples and a whole-animation solve (member 4): the best "learning" design. It is the NEXT round, built on Step 2's disk anchors. Negatives get a large cost, not an infinite veto, and belong to the rival they really were (the leg), never to a global colour histogram.
- The "peel and put back" painter, two-colour matte and piece-aware fill (member 3): it fixes how edits look, not where they go. Several days. Next after the learning round.
- The sharp crop/composite write path (member 3's speed plan): it changes how picture files are written, which touches saving (protected). Only with Arthur's explicit OK and a byte-identity check.
- Filmstrip, Alt-click "not this" chip, paint-the-mask brush, "jump to the most unsure frame": new UI that has to explain itself (no tours), and it is extra clicks. Paint-to-correct with the same pencil is the right next correction gesture, after Step 4 proves the tint.
- Competing "rival" tracks (critic 1: the arm and the rider track themselves, and leftover pixels decide whether the thing is there). This is the only real fix for black on black, but it needs a carry-only stepFlow mode (no new-part growth), or the host grows into the hand. Next round, tested on the paste bench first.
- Deleting the old flows (line way, greyThing, followLook, "stays in place / moves or spins"): they still pass the bike-wheel test and serve his own layers. They are retired only after the single path passes those exact tests.
- Hand-drawn true masks for 15 animations: hours of work. The paste bench plus his replayed cases start now; hand-drawn held-out masks come before any claim that it works on "any animation".

---------------------------------------------------------------
HONEST REMAINING RISKS
---------------------------------------------------------------
- This round makes it NEVER WRONG WITHOUT SAYING SO, and makes his corrections STICK. It does not yet make it understand every animation. Fluid, breaking into 5 pieces, 3D spins and fast blur will still sometimes be "left alone" or lost.
- A black thing on black lines that moves with them will often be UNSURE. That is honest, but it can feel like "it didn't do it". Pixel math alone cannot always split black on black. The tool will hold back rather than cut the leg.
- Too many "left alone" frames would read as broken. That is why the 5% bar exists, measured, with the thresholds tuned only on the tuning tests.
- The UNSURE rules (0.6 look, rim +0.15, size 1.6x) are new knobs. Each one needs a failing bench case to justify it and must not break the others.
- The disk cache must never be confused with saving or user data. If it is stale or missing, it falls back to tracking again.
- Showing the real change (Step 4) may at first make the tool look worse, because hidden errors become visible.
- The put-on speed gain is not measured yet.
- If Step 0 cannot rebuild his failure, we may fix the right things and still miss his exact case. The recorder fixes that for next time.

---------------------------------------------------------------
6-LINE SUMMARY FOR ARTHUR
---------------------------------------------------------------
1. The brain that follows your thing is good. The problem is that it never says "I'm not sure", so it changes frames it got wrong.
2. First we find exactly what went wrong in your last test, so you don't have to explain it again.
3. We remove the parts that paste or rub out a rectangle when it can't find your thing. If it can't find it, it leaves the frame alone.
4. When you drag the box, that answer is saved on disk and used for real, so it never forgets and never repeats that mistake.
5. Frames it is not sure about are left untouched and counted ("4 left alone"). What you see on a frame is exactly what changes.
6. We test all of this on your own animations, with numbers, before you see it, and the bigger brain upgrades come after.
