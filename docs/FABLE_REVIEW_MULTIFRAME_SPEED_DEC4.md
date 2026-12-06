# Multi-Frame: why it was "too slow, too laggy, too bad" and how it reaches the whole goal (design review, Dec 4, 2026, 20:30)

Plan only. No app code changed, nothing restarted, no paid calls, nothing downloaded.
What I measured myself is marked **(measured)**. What still has to be measured is marked **(estimate)**.

---

## PART 1 - THE SHORT VERSION (for Arthur)

**Why it was so slow.** One edit of yours did not ask Meta once. It asked Meta **two to five times**, each time over all
242 pictures, and Meta can only do one of those at a time. Every time you drew again, a new line of requests was added
behind the old ones, and **nobody ever told the old ones to stop**. At 20:19, five minutes after you gave up, Meta was
still working flat out on your old, useless requests. When a request waited longer than 5 minutes the app gave up on it
and switched to the old slow code, which made the Mac even hotter. And the app told you "about 20 seconds", which was
never true.

**Why it was bad (found on 9 of 242 pictures).** To be fast on this Mac, Meta looks at a very small, squashed copy of
each picture. On that small copy a thin black line is thinner than one square of Meta's grid, so the line **vanishes**.
I checked the maths in Meta's own code: at today's setting a standing-up line must be about **20 pixels thick** before
Meta can even hand your own mark back. Your stick-figure lines are thinner. So Meta lost it, and the app threw the
answer away.

**The honest answer.** These are two different problems and they need two different fixes:

1. **The traffic jam** is our own code. It is fixed for free: one edit = **one** Meta run, the newest edit wins and the
   old one stops within half a second, pictures near you show up first, and the app shows a real counter
   ("found on 64 of 242"). This works on the Mac too.
2. **The thin lines** cannot be fixed on this Mac. Meta needs big pictures to see thin lines, and big pictures on this
   Mac take 4 to 13 minutes per edit. Also: your customers cannot use your Mac at all. Meta has to run on a **rented
   graphics card**, paid by the second. My estimate is **about half a cent to one cent per edit** on a 240-picture clip,
   about **20 to 30 seconds** per edit, first boxes after about **5 seconds**. That is dad's decision (money), and there
   is a free $30 a month to test with.

**What you will get when it is built:**

| | Today | After the free fixes (Mac only) | With the rented graphics card |
|---|---|---|---|
| First blue boxes near your frame | 67 s to 5 min | about 5-10 s | **about 5 s** |
| All 242 pictures found | 67 s to never | about 70-90 s | **about 20-30 s** |
| Thin black lines | lost | still lost (honestly said) | **found** |
| You draw again before it is done | everything piles up | old one stops, new one starts | same |
| What you see while waiting | a spinner and a wrong number | a real counter and bar | same |
| Cost per edit | free | free | about 0.5-1 cent (to be measured) |
| Works for customers | no | no | **yes** |

**My pick:** build the free fixes first (they are needed either way), then put Meta on a rented graphics card.
Nothing else reaches all 7 points of your goal. About 14-16 hours of work in total.

---

## PART 2 - ROOT CAUSES, WITH THE CODE THAT PROVES THEM

App copy = `/Users/arthurcarlin/Projects/diamond-review/hand-editor`, Meta service = `/Users/arthurcarlin/Projects/diamond-review/sam-test/serve.py`.

### Failure 1: too slow, too laggy

**1a. One edit = several full-clip Meta runs.**
- `src/lib/ai/v1Animator/v1FixVersion.ts` `samPlaces()`: line 791 `samTrack(...)` (run 1), then line 796
  `samAsk(..., true)` (run 2, the "whole thing") whenever run 1 held on under 90% of the pictures.
- `ridePlaces()` can reach `samPlaces()` from three places: lines 826, 831 and 835. Each is two runs.
- `src/lib/multiFrame/trackServer.ts` `trackOn()`: line 330 `askMeta(mark)` (one run), and line 336 asks **again** with
  `withInside(mark)` when the first answer "does not hold".
- A run on 242 pictures is 67 s when nothing else is running (0.28 s a picture). Two to five runs = 2 to 6 minutes
  for one edit, before anything is painted.

**1b. They queue, and nothing is ever cancelled.**
- `serve.py` line 26 `LOCK = threading.Lock()`, line 73 `with LOCK, torch.inference_mode():`. The server is a
  `ThreadingHTTPServer` (line 131), so every request is accepted and then **waits in line**. The time the app logs
  ("found on 242 of 242 in 292.4 s") includes the waiting.
- There is no job number, no cancel, and the loop at line 95-98 never looks up. A request whose asker is long gone is
  still run to the end.
- The page does the right thing on its side and makes it worse on the server side: `V1FixBar.tsx` lines 1093-1096
  drop the old answer when he draws again **and start the finding again for the new mark** - the old request keeps
  running on the server. `v1AnimatorController.ts` `findPlaces()` (line 956) has no abort signal.
- Proof it happened tonight **(measured, 20:19)**: `serve.py` (pid 18851) was at 369% CPU, 106 minutes of CPU used in
  55 minutes of life, five minutes after Arthur stopped testing.

**1c. After 5 minutes the app gives up and makes it worse.**
- `samTrack.ts` line 30 sets `AbortSignal.timeout(15 * 60_000)`, but Node's own `fetch` gives up when no reply has
  **started** within 300 s (`UND_ERR_HEADERS_TIMEOUT`; seen by the PM at 20:19: "AI tracker failed: TypeError: fetch
  failed ... HeadersTimeoutError"). `serve.py` sends nothing until the whole clip is done, so any request that queued
  for 5 minutes is thrown away by the app **while the service still runs it**.
- `samAsk` then returns `null`, and `trackOn` drops into the old followers (lines 362-420). Line 407
  `jumpMapOf(...)` is the "read ahead: read 2.9 s, motion 69.7 s" in the log (`jumpTrack.ts` line 171, six readers at
  once). So the old slow code and Meta fight for the same 8 cores.
- The same happens when Meta's answer "does not hold" (failure 2): the old followers run after the minute(s) Meta took.

**1d. Results are forgotten too soon.** `trackServer.ts` line 421: `while (judged.length > 2) judged.pop()`. Only the
last two marks are remembered. The painting (`v1FixVersion.ts` lines 1069, 1081, 1115) calls `trackOn` again; if he
tried two other marks in between, the whole clip is tracked again at apply time.

**1e. The page promises a wrong time and shows nothing real.** `V1FixBar.tsx` line 198 `firstWait`: 242 pictures x
0.077 s = "about 20 seconds". The real number is 0.28 s a picture x the number of runs. Lines 1110-1116 ask for the
"30 frames near his first", but with the AI tracker nothing comes back before the whole clip is done (the AI path's
`wait` is `async () => undefined`, trackServer.ts line 355), so "near first" shows nothing early.

### Failure 2: found on 9-12 of 242, "answer not used: holds 0.04-0.06"

**Verified, not assumed: the 384 setting makes thin lines vanish, and 512 was already too small for them.**

The chain, in the code:
1. `serve.py` line 14: `SIZE = 384`. Every picture (992 x 558 after `JPG = 992`) is squashed to a 384 x 384 square.
   Sideways the picture shrinks 2.6 times, up-and-down only 1.45 times. Standing-up lines suffer most.
2. Meta's `add_new_mask` (`sam-test/sam2-code/sam2/sam2_video_predictor.py` lines 320-328): his mark is shrunk to
   384 x 384 and every square that is less than half covered is **dropped** (`>= 0.5`).
3. Meta's `_use_mask_as_output` (`sam2/modeling/sam2_base.py` lines 421-430): on his own picture the answer is his
   mark shrunk **again, four times**, to a 96 x 96 grid. One grid square = 10.3 half-size pixels wide (20.7 real pixels).
4. `trackServer.ts` line 332: the answer is used only if `inside(ask, withInside(t0)) >= 0.5`, that is: half of his
   mark must still be inside what came back on his own picture.

I ran exactly steps 2-4 as arithmetic (no model, a few milliseconds) **(measured)**. Share of a straight line that
survives; the app needs 0.50:

| line thickness (half-size px; x2 = real px) | standing line 384 | 512 | 768 | 1024 | lying line 384 | 512 | 768 | 1024 |
|---|---|---|---|---|---|---|---|---|
| 3 | 0.00 | 0.00 | 0.05 | 0.30 | 0.00 | 0.19 | 0.58 | 0.96 |
| 4 | 0.00 | 0.00 | 0.20 | 0.56 | 0.18 | 0.43 | 0.97 | 0.99 |
| 5 | 0.00 | 0.13 | 0.53 | 0.91 | 0.34 | 0.78 | 0.99 | 0.99 |
| 6 | 0.11 | 0.30 | 0.75 | 0.98 | 0.58 | 0.93 | 0.99 | 1.00 |
| 8 | 0.28 | 0.72 | 0.96 | 0.97 | 0.90 | 0.96 | 1.00 | 1.00 |
| 10 | 0.50 | 0.95 | 0.98 | 0.98 | 0.92 | 0.97 | 1.00 | 1.00 |

So at 384 a standing line must be 10 half-pixels (20 real pixels) thick to pass; at 512, 8; at 1024, 4. The log's
"holds 0.04-0.06" on a 1064-pixel mark is exactly a thin-line mark at 384. And "found on 9-12 of 242" is the same
thing on the other pictures: the model cannot hold a thing that is thinner than its own grid.

Two honest notes:
- Going back to 512 does **not** fix it (see the table), it only doubles the time. The size Meta was trained on is 1024.
- Even at 1024 a standing line of 3 half-pixels (6 real pixels) is at the limit. So the "holds" test itself is also
  wrong: it asks a coarse grid to give back a thin line exactly. It must be judged at the grid's own coarseness
  (change 3 below). On his own picture, his mark is the fact anyway.
- The number in the log line ("holds: 0.04", line 360) is worked out without `withInside`, the real test (line 332)
  with it. Small thing, but the log should print what was really tested.

---

## PART 3 - WHAT A GOOD EDIT FEELS LIKE (the target)

For one edit on a 240-picture clip, on a clip nobody tuned on:

| Moment | Target (rented card) | Stopgap on this Mac |
|---|---|---|
| He turns Multi-Frame on | pictures are sent and the card wakes up in the background; he notices nothing | pictures made ready (as today) |
| He lifts the pen | at once: "Finding it… 0 of 242" with a bar | same |
| Blue boxes on the frames near his | **5 s or less** (20 s if the card was asleep) | 10 s or less |
| All pictures found | **30 s or less** | 90 s or less |
| While waiting | counter and bar moving every second, boxes appear outwards from his frame, he can scrub and look; time left is worked out from the real speed, never a fixed guess | same |
| He draws again before it is done | old job stops within 1 s, the counter starts again for the new mark; nothing queues | same |
| He presses the button | no new Meta run (the found result is reused); only the painting time | same |
| Meta is not sure on some pictures | those frames are grey, one line says "not sure on 14 frames - drag the box on one", his drag goes back to Meta as a fact | same |
| Meta is not reachable | old way, with a line that says so | same |

Never again: a spinner with a made-up number, a silent switch to the old slow code, a request nobody is waiting for.

---

## PART 4 - THE THREE ROADS, COMPARED HONESTLY

**(a) Everything on this Mac's CPU.**
Speed today: base+ at 384 = 0.28 s a picture (67 s per run), 512 = 0.55 s (2.2 min), 768 about 1.2 s **(estimate)**
(5 min), large at 768 = 3.7 s (15 min). Thin lines need 768-1024. So on this Mac it is either fast and blind to thin
lines, or sees them and takes 5-15 minutes. And the live app runs on a small server with no graphics card; customers
cannot use Arthur's Mac. **Does not reach points 1, 2 and 6 of the goal. Good only as the free place to build and test
the plumbing.**
One free thing worth 20 minutes: this Mac is an M1 and PyTorch's "mps" (the Mac's own graphics chip) is available
**(measured: `torch.backends.mps.is_available()` = True)**, and `serve.py` uses `device="cpu"`. Nobody has tried it.
It may be 2-3 times faster **(estimate)**, or unstable on 8 GB. Test on 20 pictures only. It would help testing, it
does not change the pick.

**(b) Meta on a rented graphics card.**

| Where | Cost for one edit, 242 pictures | Time | Keeps our fixes (memory stride, pieces, scores, whole thing, stream, cancel) | Verdict |
|---|---|---|---|---|
| **Modal, L4 card, our own `serve.py`, SAM 2.1 base+ at 1024** | **about 0.4-0.8 c (estimate)** | about 12-16 s + start **(estimate)** | yes, all | **pick, start here** |
| Modal, L4, SAM 2.1 large at 1024 | about 0.6-1.2 c **(estimate)** | about 20-27 s + start **(estimate)** | yes, all | use if base+ misses things and the measured cost is under 1 c; else Oliver decides |
| fal `fal-ai/sam2/video` | listed today as "$0 per compute second" (seen on fal's page Dec 4; may change) | unknown | **no**: takes a start mask (`mask_url`) and a video, gives back a video; no scores (ghost gate), no memory-stride setting (the robot-knee failure), no pieces, no stream, no cancel; model size not said | plan B; worth one free 30-minute test with Arthur's OK (it is a provider call) |
| fal SAM 3 video | $0.005 per 16 pictures = **about 7.6 c** | fast | no | over the limit |
| fal SAM 3.1 video | $0.01 per 16 pictures = about 15 c | fast | no | over the limit |
| Replicate SAM 2 video | about 2-3 c **(estimate)** | about 27 s | no | over the limit |
| A card rented all month (for example about $120 a month) | fixed; cheaper than per-second only above roughly 15,000 edits a month | fastest, never asleep | yes | later, when there are many users |

Cost maths for the pick (prices: L4 $0.000222 a second, T4 $0.000164, A10 $0.000306, CPU and memory a little on top,
so about $0.00025 a second all in; $30 free each month):
- Tracking: Meta's own speeds (64 pictures a second for base+, 39.5 for large, on an A100) and an L4 being 3-4 times
  slower give about 16-20 pictures a second for base+ and 9-13 for large **(estimate)**. 242 pictures = 12-16 s (base+)
  or 19-27 s (large).
- Start-up when the card was asleep: about 8-20 s **(estimate)**; it is billed.
- The card stays awake a little after a job and that is billed too. **This is the trap:** with a 60-second wait the
  waiting costs more than the edit. Set it to about 20 seconds.
- So: an edit while it is awake = 12-16 s x $0.00025 = **0.3-0.4 c** (base+), 0.5-0.7 c (large). An edit from asleep,
  with a 20 s wait after = about 45-55 s = **about 1.1-1.4 c** in the worst case. Turning Multi-Frame on wakes the card,
  so edits in a row share one start. A fair average for a real session: **about 0.5-0.9 c** (base+) **(estimate)**.
- This is close to dad's limit, not far under it. It must be **measured with one real run** before anyone trusts it.
  If the measured number is over 1 cent: (1) base+ instead of large, (2) size 768 (1.8 times faster; see the thin-line
  table, 768 is the lowest that still holds 5-6 pixel lines), (3) a shorter wait. If it is still over: Oliver decides.
- A 480-picture clip costs twice as much. The cost is per picture, about 0.002-0.004 c **(estimate)**.

**(c) Anything else.**
- **No AI (pixel followers).** This is what failed for five weeks, clip by clip (58 files, 10,000 lines in
  `src/lib/multiFrame/`). It is the "tuned on the clips we had" problem itself. Not a road to "any animation".
- **A different AI.** SAM 3 is better on hard clips but 2-3 times slower and over the cost limit hosted. Cutie /
  XMem / EdgeTAM are faster but work at 480 pixels or lower quality: worse on thin lines, which is exactly our failure.
  DAM4SAM (a free add-on to SAM 2.1 that ignores look-alikes) stays the next step **if** ghosts on look-alike black
  lines remain after 1024; it plugs into the same service.
- **Meta in the user's own browser (WebGPU).** Free per edit, but every user's device is different (phones, old
  laptops) and video tracking in the browser is not solid yet. Not for version 1.

**The pick: (b), our own `serve.py` on a per-second card, base+ at 1024 first.** Why: it is the only road where
(1) thin lines are seen (size 1024), (2) every fix found today stays (they live in our `serve.py`), (3) customers can
use it, (4) the cost can be under a penny, and (5) the app barely changes - `samTrack.ts` line 9 already reads the
service address from `SAM_URL`.

How each goal point is reached:
1. **Any animation** - one general model at its trained size; no per-clip code. Proof only on new clips (Part 6).
2. **Knows the thing, no ghosts** - 1024 + Meta's own score per picture (`unsureBelow`), the size-jump check
   (`jumpyFrames`), the memory stride. All already installed, all kept.
3. **Every frame** - one pass over the whole clip, both directions, his corrections go back as facts (`more`).
4. **Looks good** - Meta says which thing; the drawing gives the exact edge (`snapToLines`, `paintInk`,
   `voteFlicker`, `closeSpecks` - already there, untouched). At 1024 Meta's grid is 2.7 times finer than today.
5. **Nothing else changes** - the painting code only touches the mask; untouched by this plan.
6. **Fast, not laggy** - Part 3 targets; one pass, newest wins, stream, counter.
7. **Cost** - about 0.5-0.9 c **(estimate)**, measured in step 5, Oliver decides if over.

---

## PART 5 - THE BUILD, IN ORDER (the PM can build from this)

Steps 1-4 are free, on the Mac, and needed whichever card or provider is chosen. Step 5 needs Oliver's OK (an account
and a card on file; inside the free $30 for testing). Each step: build, then the Chrome test, then the next.
Rule for every step: copy of the project, `sam-test/serve.py` backed up as `serve.before-<step>-dec4.py` like today.

### Step 1 - One pass, newest wins, results stream out (about 3 h)
Files: `sam-test/serve.py`, `src/lib/multiFrame/samTrack.ts`.

`serve.py`:
- `/track` takes two new fields: `job` (a random id) and `clip` (the layers folder). A dict `NEWEST[clip] = job` is set
  **before** waiting for `LOCK`. Inside the loop at line 96, after every picture: `if NEWEST.get(clip) != job: stop`.
  A waiting request checks the same when it gets the lock and leaves at once. Add `POST /cancel {clip}`.
  Result: an old job stops within one picture; the queue can never be longer than one.
- **One pass gives every asker what it needs.** Today `whole` *replaces* what is followed (line 84). Instead, in one
  `init_state` add as separate objects: his mark's pieces (ids 1..n, as today), **and** the whole thing the model
  picks (id 90) when it is at least 3 times his mark, **and** his mark filled in (id 91) when
  `withInside(mark)` is at least 1.3 times his mark (send it from Node as `filled`). One `propagate_in_video` then
  returns `masks` (pieces joined), `whole_masks`, `filled_masks`, and a score per picture for each. Meta shares the
  heavy part (reading the picture) between objects, so three objects cost far less than three runs
  (**estimate: +20-35% each; measure**).
- **Stream.** Reply with `Transfer-Encoding: chunked`, one JSON line per picture as it is found
  (`{"k":17,"mask":…,"whole":…,"filled":…,"score":…}`), first line `{"grid": SIZE // 4, "of": count, "s_per_picture": …}`,
  last line `{"done":true,"track_s":…}`. Order: his picture, then 16 forwards, 16 backwards, 16 forwards… using
  `propagate_in_video(start_frame_idx=…, max_frame_num_to_track=16, reverse=…)` (already in Meta's code, line 550).
  **Check first with a 30-picture script that the chunked order gives the same masks as today's two long sweeps**
  (it should: each chunk continues from the stored memory). If it does not, keep two long sweeps and still stream.
- Scores are read per picture from `st["output_dict_per_obj"]` as they are made (same field as lines 101-105).

`samTrack.ts`:
- One function `samRun(file, count, own, mark, hw, hh, { more, filled })` that returns at once an object
  `{ masks, whole, wholeMasks, filledMasks, scores, grid, found(): number, wait(a, b): Promise<void>, done: Promise<void>, cancel() }`,
  filled in as lines arrive. It is **kept per clip + mark** (`stampOf(file(0))` + own + a hash of the mark), the
  promise itself is kept, so a second asker for the same mark waits on the same run instead of starting one.
  Keep 8 per clip; forget them when the clip's stamp changes.
- `samTrack` and `samAsk` become two small readers of `samRun` (same return types as today, so
  `v1FixVersion.ts samPlaces` lines 791 and 796 now share one run without any other change there).
- Streaming means headers arrive in under a second, so the 300 s give-up can no longer hit. Keep an
  `AbortController`; `cancel()` aborts and posts `/cancel`.

Chrome test (real app copy, a fresh copy of the 242-picture skateboard clip, stopwatch, server log open):
1. Erase the skateboard. Log shows **exactly one** "AI tracker: found on …" line for the edit. Before: 2-5.
2. Draw a different mark 5 s after the first. Within 2 s `serve.py` CPU drops and rises again for the new job
   (`ps -o %cpu -p <pid>`), and the log shows one "stopped" line for the old job.
3. Stop drawing and wait: 10 s after the last job ends `serve.py` is under 5% CPU. Before: 369% for minutes.
4. No "fetch failed", no "HeadersTimeoutError" anywhere in the log.

### Step 2 - Meta answers, or says honestly that it is not sure. No silent old code. (about 2 h)
File: `src/lib/multiFrame/trackServer.ts`, `trackOn()` lines 325-361.
- One `samRun`. `judge` (line 331) looks at the three candidates from that one run (his mark, the whole thing, his
  mark filled in) and takes the first that holds. Line 336 (the second ask) goes.
- When `samReady()` is true and Meta replied, **the function returns here, always**: if no candidate holds, it returns
  the best one with every picture it is not sure of in `lost` / `unsure` (grey frames in the page) - never the old
  followers after a minute of Meta. The old followers (lines 362-420) run only when the service is not reachable.
  This also removes the 70-second "read ahead motion" (line 407) from every AI edit.
- The returned `Tracked` gets real `wait(a, b)`, `live(i)` and `done` from `samRun` (today line 355 fakes them), so
  `followFixOps` (`v1FixVersion.ts` line 876 `await tr.wait?.(a, b)`) answers as soon as the pictures asked for are in.
  The checks that need the whole clip (`unsureBelow`, `jumpyFrames`, `voteFlicker`, `enoughFound`) run when `done`;
  until then the boxes shown are "so far" and may turn grey - that is honest and matches the counter.
- `judged` (line 421): keep 8, not 2, so the painting never tracks again.
- **Before changing it, find out which clips of the PM's set lean on the old followers today:** run the set once and
  grep the log for "answer not used". Those clips are the regression risk of this step; each must be as good or
  better afterwards (same pass rule as today: no clip worse).

Chrome test: same clip, erase the skateboard, then recolour a thin limb.
1. Log: zero "answer not used" followed by old-follower lines; zero "read ahead: … motion".
2. Where Meta is unsure the frames are grey and one line says how many; dragging the box on one grey frame starts
   one new run (one log line) and more frames turn blue.
3. Press the button: no new "AI tracker: found" line (the result is reused).
4. The PM's clip set: no clip worse than the 19:44 numbers in `MULTIFRAME_TRACKER_AI_OPTIONS_DEC4.md`.

### Step 3 - The "does it hold his mark" test at Meta's own grain (about 1 h)
File: `trackServer.ts` line 332 (+ a unit test next to `enoughFound.test.ts`).
- On his own picture his mark is the fact: after judging, `st.set(seed.own, mark)` (or the whole thing with his mark).
- `holds` = share of his mark that lies within **one grid square** of Meta's answer on his picture (grow `t0` by
  `ceil(hw / grid)` half-pixels before `inside`), `grid` coming from the service's first line. Nothing hard-coded:
  at 384 one square is 11 half-pixels, at 1024 it is 4.
- The test: the table in Part 2 becomes a unit test (a 4-pixel standing line must hold at every size).
- Fix the log line 360 to print the number that was really tested.
- Honest: on the Mac at 384 this stops good answers being thrown away, but it does **not** make Meta find a thin
  line on the other pictures. That is what step 5 is for. Until then the page says "found on 9 of 242" after one run
  (about 70 s) instead of failing after five minutes.

Chrome test: the skateboard clip, mark a thin standing line (a leg). Log shows `holds` at or above 0.5 on his picture.
A thick thing (the board, a coloured shape) behaves exactly as before.

### Step 4 - The page tells the truth (about 2-3 h)
Files: `src/components/workspace/ai/v1/V1FixBar.tsx` (the finding text only), `v1AnimatorController.ts findPlaces`.
- Remove `firstWait` (line 198). While finding, show **"Finding it… 64 of 242"** with a bar. The number comes from
  one tiny extra dry question (`{ progress: true }`, same shape as the existing `{ readAhead: true }` one at line 549)
  asked once a second while `finding` is true; the server answers from `samRun.found()` in a millisecond.
  Time left = pictures left x the real seconds per picture from the service. Never a fixed guess.
- "Near first" (lines 1108-1114): ask for 8 frames each side first (not 30), then 30, then all. With step 2 these
  now really come back early.
- `findPlaces` gets an `AbortController`; a new mark aborts the old question. (The server side already stops by
  "newest wins" from step 1, so this is only tidiness.)
- The button stays off until `done`, as today.

Chrome test, timed with a stopwatch on the skateboard copy:
1. Pen up → the counter is on screen within 1 s and moves at least every 2 s.
2. Boxes on the 8 frames each side within 10 s (Mac) - scrub to check they are on the thing.
3. The time-left number is within 20% of the real time.
4. Draw again at 10 s: the counter restarts from 0 within 2 s; total time for the second mark is the same as for a
   first mark (nothing queued).
5. The sentence "about 20 seconds" is gone everywhere (search the page text).

### Step 5 - Meta on the rented card (about 4-5 h; needs Oliver's OK first)
Oliver's OK is for: a Modal account, a card on file, a monthly limit he sets (suggest $10), and the first measured run.
- New file `sam-test/modal_app.py`: wraps the same `serve.py` functions. Image: torch + sam2, the checkpoint baked in.
  GPU L4. Wait-after-job about 20 s. `device="cuda"`, `SAM_SIZE=1024`, `SAM_MODEL=base` first, half-precision
  (`torch.autocast("cuda", dtype=torch.bfloat16)`, Meta's own way). `serve.py` gets `DEVICE = os.environ.get("SAM_DEVICE", "cpu")`
  so one file serves both places.
- The card cannot read the Mac's disk. `/prepare` changes from "here is a folder" to: Node asks "do you have clip
  `<hash>`?"; if not, Node makes the 992-wide JPEGs with sharp (as `frames_dir` does: on white, quality 93) and sends
  them in one upload (about 10-25 MB **(estimate)**: 3-10 s from home internet, under 1 s from the live server).
  This happens when Multi-Frame is turned on (`V1FixBar.tsx` line 549 → `readPicturesAhead`), which also wakes the card.
- A shared secret header (`SAM_TOKEN`) and `SAM_URL` in `.env.local` - never committed, never printed.
- Safety on money: a job stops itself after 90 s of card time and says so; every edit logs its card seconds and cents
  to the server log (not to the app's usage recording - that is not touched). Whether users pay credits for it is
  Oliver's later decision, not in this plan.
- **The measured run** (the gate): the 242-picture skateboard copy, three edits. Write down: seconds to first boxes,
  seconds to done, asleep and awake; cents per edit from Modal's dashboard. Pass: first boxes ≤ 5 s awake (≤ 20 s
  asleep), done ≤ 30 s, **≤ 1.0 c per edit on average over the three**. If it fails on cost or time: try size 768,
  then decide large vs base+ by the clip set; if still over 1 c, stop and bring Oliver the numbers.
- Then the PM's clip set at 1024 (no clip worse), and the scooter and skateboard thin-line marks, which must now be
  found.
- Plan B if Oliver says no to Modal: one free test of fal's `fal-ai/sam2/video` (with Arthur's OK): does a start mask
  on his frame work, how many seconds, does the returned video give clean masks, does the robot knee survive without
  the memory-stride setting. If any of those fail, it is not a road.

### Step 6 - The exam the PM passes before Arthur sees anything (about 1.5 h)
In Chrome, in the real app copy, on **three clips nobody tuned on** (fresh copies; none of the PM's ten): one with a
thin black-line thing in front of the stick figure (the skateboard), one with a coloured thing that leaves the picture
and comes back, one with a camera cut. On each, timed with a stopwatch, written into a table:

| Check | Pass |
|---|---|
| Recolour a thing: first boxes | ≤ 5 s (awake) |
| … all pictures found | ≤ 30 s per 240 pictures |
| Erase a thing | same times; no specks at 400% zoom on 5 frames |
| Add a drawing on top of a thing | same times; it rides without jumping |
| A second mark before the first is done | counter restarts ≤ 2 s; no extra wait |
| An edit right after an edit (new version) | same times as the first |
| Frames where the thing is not in the picture | no box, nothing painted (no ghost) |
| Everything that is not the thing, 5 frames at 400% | unchanged |
| Edges at 400% | follow the drawn line, no blocks, no flicker when played |
| Server log per edit | exactly one "AI tracker: found" line; no "answer not used"; no "read ahead … motion"; no "fetch failed" |
| Cents per edit (Modal dashboard) | ≤ 1.0 |
| The Mac while editing | fan quiet; the app stays smooth (Meta is no longer on it) |

Only when every row passes on all three clips does Arthur get one test. If a row fails: root cause, one fix, the whole
exam again.

### Hours
Step 1: 3 h. Step 2: 2 h. Step 3: 1 h. Step 4: 2-3 h. Step 5: 4-5 h. Step 6: 1.5 h. **About 14-16 hours**, in blocks of
at most 1 h 30. Steps 1-4 (about 8-9 h) need no money and make the app copy testable on the Mac for thick things.
The whole goal - thin lines, customers, 30 seconds - is only reached with step 5.

---

## PART 6 - WHAT MUST NOT CHANGE

- **The AI animator** (Sonnet, H3, the making path in `v1AnimatorCore.ts`, the Dec 4 fixes): not touched. The only
  thing near it is a new tiny dry question handled next to the existing `readAhead` one (line 1913); nothing in making.
- **Saving, login / accounts, money, credits, usage recording, export, the AI's replies:** not touched.
- **The painting** (`pieceTrack.ts applyTracked`, `paintInk`, `snapToLines`, `closeSpecks`, `applyPool.ts`): not
  touched. The tracker still hands back one half-size mask per picture, as today.
- **Today's Meta fixes** stay exactly as they are: memory stride 4, `pieces_of`, `unsureBelow`, `jumpyFrames`,
  `voteFlicker`, `enoughFound`, `withInside`.
- **The old followers** stay in the code for when the service is not reachable. They are deleted later, in one go,
  after the exam has passed for a week - not during this work.
- **Never restart the app copy** to test this; `serve.py` may be restarted (it is a separate small service), one heavy
  thing at a time, watch the disk (`/tmp/diamond-sam-frames` is 317 MB now).

## PART 7 - WHAT I DID NOT VERIFY (so nobody takes it as proven)

- Card speeds and cents are worked out from Meta's published speeds and today's price lists, **not measured**. Step 5's
  first run measures them.
- I did not read Arthur's own server log (the file was not where I could find it); the timeline is from the PM's
  quotes plus the code. The thin-line maths is measured; that his 1064-pixel mark was a thin line is the reading that
  fits "holds 0.04", not something I saw.
- How long the **painting** of 242 frames takes after the button is pressed was not part of this review. If it is over
  30 seconds it is the next thing to measure.
- That chunked tracking (16 forwards, 16 back) gives the same masks as two long sweeps: to be checked with a
  30-picture script in step 1.
- fal's "$0 per compute second" for SAM 2 video is what fal's page showed today; I did not call it.

Sources for prices: [Modal pricing](https://modal.com/pricing), [fal SAM 2 video](https://fal.ai/models/fal-ai/sam2/video),
and the Dec 4 research in `docs/MULTIFRAME_TRACKER_AI_OPTIONS_DEC4.md`.
