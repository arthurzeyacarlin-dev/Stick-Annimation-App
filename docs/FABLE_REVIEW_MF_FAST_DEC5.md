# Multi-Frame "fast": why it is slow and the one design that makes it fast (design review, Dec 5, 2026)

Plan only. No code changed, nothing run on the card, no paid calls, app not started.
**(measured)** = from today's logs or the code, read by me. **(estimate)** = worked out, must be measured before anyone trusts it.

---

## PART 1 - PLAIN WORDS (for Arthur and Oliver)

**Why it is slow.** Every time you lift the pen, the rented card **starts from zero**:

1. **It is asleep.** It goes to sleep 5 seconds after each job, so almost every mark has to wake it: 5 to 35 seconds
   **(measured, 45 jobs)**. Only about 2 of those seconds are the card itself; the rest is waiting in Modal's line for a free card.
2. **It reads the whole clip only after your mark.** For every picture the card does two things: first it *reads* the picture
   (the heavy part, about two thirds of the work **(estimate)**), then it *follows your thing* on it (the light part). The
   reading has nothing to do with your mark. The pictures are known from the moment you turn Multi-Frame on, but the card
   only starts reading them when you lift the pen. And it reads them all again for your next mark, and again for the "second look".
3. **Unpacking the pictures on the card is nearly as slow as the card.** The card's 2 small processor cores unpack 22-24
   pictures a second **(measured)**; the card follows 13-16 a second **(measured)**. They get in each other's way at the start.
4. **The Mac's checks wait until the very end** (3-5 s), although they could start while pictures come in.

**Why the three attempts failed.** Sizes 512 and 768 made the *pictures* worse to save time, and thin things got lost. That
attacks quality, not waste. Size 1024 stays, for good. "Wake + hold" kept the card busy with a sleeping job, so your mark could
not get in. (It was also tested right after a new upload of the card code. Every upload throws away the card's saved ready
state, and the first start after that takes a full slow boot. The log shows this at 09:13 and 10:03 **(measured)**. That this
caused the 46.5 s is likely, **not proven**.)

**The one design: "the card reads ahead while you work".**

- While you are working in Multi-Frame, the card is **awake**, and it **already reads the clip** (starting at the picture you
  are looking at, going outwards). This happens while you pick a colour and draw.
- When you lift the pen, only the light part is left: follow your thing. Boxes near your picture in about **2 seconds**, a
  118-picture clip fully found in about **5 seconds**, a 466-picture clip in about **12-16 seconds** **(all estimates)**.
- When you stop for 20 seconds, the card goes to sleep by itself. Nothing can be left running and costing money.
- The model, the size (1024), the pictures it sees and the order it follows them in are **exactly the same as today**. So the
  quality is the same by construction, and we prove it by comparing every mask with today's.

**What it costs.** An awake card costs about 1.5 cents a minute. Today's 0.5-1 cent per edit becomes about **0.8-1.3 cents**
**(estimate)**, because the card is awake while you think. That is the price of "boxes in 5 seconds". Oliver decides (Part 7).

**Honest limits.**
1. If the card is asleep when you lift the pen (you paused more than 20 s, or you draw within a few seconds of turning
   Multi-Frame on), you wait for Modal's wake-up: 5-35 s today. The design starts the wake-up the moment your pen goes
   *down*, which wins back 1-3 s, and Part 7 has one more thing to try. It cannot be made zero without paying for a card that never sleeps.
2. The "put" step (6-8 s on 118 pictures) is on the Mac and is not changed by this design. It grows with the clip: on a
   466-picture clip it is probably 25-30 s **(estimate)**. So "whole change well under 20 s" is reached for clips up to about
   250 pictures; for longer clips the put step is the next thing to look at, as its own root cause. I did not review it here.

---

## PART 2 - ROOT CAUSE, WITH THE EVIDENCE

Files: `diamond-review/sam-test/modal_app.py`, `sam-test/serve.py`, `sam-test/sam2-code/sam2/` (Meta's code, not ours),
logs in the session scratchpad `mf/card-serve.log`, `mf/card-logs5.txt`.

| Stage (118-picture clip) | Today (measured) | Cause |
|---|---|---|
| Pictures for a new version | 0-6 s | already read ahead; fine |
| Card "waking" | 4.9-34.8 s, middle about 9 s | `scaledown_window=5` in `modal_app.py`: the card is asleep for nearly every mark. Restore from the saved state is ~2 s (log: "Restoring Function" to "pictures ready" = 1-2 s); the rest is Modal finding a free L4 |
| Card tracking | 9-25 s (13-16 pictures/s, one thing) | per picture, in `propagate_in_video`: read the picture (`_get_image_feature` -> `forward_image`), then follow. Meta keeps only the **last one** read picture (`cached_features = {frame_idx: ...}`, `sam2_video_predictor.py` line 717), so the second look reads its pictures again, and so does every new mark |
| Unpacking pictures on the card | 22-24 pictures/s, one thread, 2 cores | `AsyncVideoFrameLoader` (`utils/misc.py`): one Python thread, goes 0,1,2..., while the tracker starts at his picture and has to unpack its own pictures in between |
| Mac checks | 3-5 s (finish 2-3 s) | `aiTracked` in `trackServer.ts`: `finishAll` reads the half-size pictures only after `run.done` |
| Put | 6-8 s | `makeFixVersion`, already on helper threads; not reviewed here |

One sentence: **nothing is prepared before the mark, and nothing is kept after it.** Wake, unpack, read, follow, check all
start at pen-up, one after the other, and are thrown away at the end.

Why smaller sizes can never be the fix: the reading is where thin lines are seen. Cutting it cuts quality (knee missed 4 at
768, apple missed 1 at 512). Moving it *earlier* costs nothing in quality.

---

## PART 3 - THE DESIGN: "AWAKE WHILE HE WORKS, READ AHEAD, FOLLOW ON THE MARK"

Three rules. No model change, no size change, no new threshold.

### 3a. The card is awake while he works, and sleeps by itself
- `scaledown_window` 5 -> **20** s. `max_containers` 2 -> **1**. No `@modal.concurrent`, no "hold" job.
- **Why one card:** with two allowed, any job that arrives while the card is busy makes Modal start a second, cold card
  (5-35 s). That is the same trap as "wake + hold", and today it also hits a second mark drawn while the first is still being
  followed. With one card, a new job simply waits for the old one to stop (it stops within 16 pictures, as now).
- **Kept awake by tiny pings, never by a long job.** A ping answers in milliseconds and leaves the card *free*; each ping
  restarts the 20-second sleep clock. The app sends "he is active" (pointer down, tool or colour picked, frame changed, while
  Multi-Frame is on and the tab is visible), at most once every 8 s. The Mac's `serve.py` passes it on as a ping, but **never
  while a job runs** (the job keeps the card awake itself).
- **Pen DOWN = wake now.** If the card is asleep, the wake-up starts when the stroke starts, not when it ends.
- **Money safety, by construction:** no pings = asleep after 20 s. Mac crashes, tab closed, he walks away: the card sleeps.
  Plus a daily cap in `serve.py` (suggest 2 hours of awake card = about $1.80): over it, no more pings, said in the log.
  `min_containers=1` is **not** used: it would bill about $21 a day if anything forgot to turn it off.

### 3b. The card reads the clip ahead, once per clip version
- New card method `prepare(key, count, near)`: unpacks the clip's bundle (moved out of `track`), starts a **reader** inside
  the card, and returns at once. The reader (a) unpacks pictures with 3-4 threads (same Meta code, `_load_img_as_tensor`, so
  the pixels are identical), outwards from picture `near` (the one he is looking at), and (b) reads each one with the model
  (`forward_image`, one at a time, same bfloat16 setting as the tracker) and **keeps the result on the card**.
- Meta's `_get_image_feature` is wrapped (in `serve.py`, Meta's files untouched): it looks in the reader's store first; if the
  picture is not read yet it reads it itself and stores it, exactly as today.
- So: the first mark, the second look, a second mark on the same version, and his box corrections (`more`) all reuse the same
  reading. After a change is put (new version), `prepare` runs again for the new pictures (it is already called then).
- Memory: about 8.4 MB per picture kept **(estimate)** -> a 466-picture clip is about 4 GB of the card's 22 GB. The
  position tables are the same for every picture and are kept once. Above about 2,000 pictures **(estimate)** the store keeps
  the pictures nearest his and reads the far ones on the fly (today's speed for those). The unpacked pictures are no longer
  kept on the card after reading (today they take about 12.6 MB each: a 1,700-picture clip would not fit at all **(estimate)**).
- Only the newest clip version is kept; a new `key` drops the old store.
- `cpu` 2 -> 4 for the unpack threads (+ about 0.003 c/s **(estimate)**).
- If the reader does not keep running between jobs on Modal (**not checked**): the same reading is done in 2-second slices
  inside the pings. Same design, same numbers, the card is then "busy" at most 2 s at a time.

### 3c. On his mark: only follow; nearest pictures first; checks start early
- `track_here` is unchanged in what it does (pick the thing, chunks of 16 outwards, second look). It just finds the pictures
  already read. The reader re-orders itself outwards from his picture and stays ahead; where the tracker catches up it reads
  that picture itself.
- First boxes: his picture + 16 each side are the first three chunks (already so). The page already asks for the near
  frames first.
- Mac checks: while lines stream in, `aiTracked` already starts loading the half-size pictures `finishAll` will need
  (`o.read` for each arrived picture). The checks that need the whole clip (`checked`, `enoughFound`, `finishAll`) keep their
  logic and run at `done`, now without waiting on disk.
- One log line per edit with every stage's seconds (Part 6).

### What is deliberately NOT in the design
- **Smaller size, smaller model, every-other-picture:** quality levers. Out.
- **Compiling the model** (`vos_optimized`, `torch.compile`): Meta's full compile re-compiles whenever a shape changes (first
  pictures, corrections, second look) and each re-compile stalls for many seconds: unsafe for "any clip". Compiling only the
  picture reader is safe in principle and may give 20-30% **(estimate)**, but only if the saved ready state keeps it
  (**not checked**). A possible later step, one fix at a time; not needed for the numbers below.
- **Two cards, one forwards and one backwards:** no gain when his picture is the first or last one, two wake-ups. Out.
- **Following next-door things:** stays off, as decided.

---

## PART 4 - WHAT CHANGES, FILE BY FILE

| File / function | Change |
|---|---|
| `sam-test/modal_app.py` `Tracker` | `scaledown_window=20`, `max_containers=1`, `cpu=4.0`. New method `prepare(req)` (unpack bundle, start reader, return). `ping()` returns `{read, of, key, up_s}` (pictures read so far; seconds this card has been up, for the money log). `track`: bundle unpacking moves to a shared helper (still done there if `prepare` was skipped) |
| `sam-test/serve.py`, card side | New `Reader` (about 70 lines): unpack pool, the read-ahead thread, the store, `near` re-ordering, memory cap. A picture list object with Meta's loader interface (`__getitem__`, `__len__`, `video_height/width`) handed to `init_state` instead of `AsyncVideoFrameLoader`. Wrapped `P._get_image_feature`. `track_here`: tells the reader "outwards from `own`"; nothing else |
| `sam-test/serve.py`, Mac side | `prepare()`: after `send_frames`, calls the card's `prepare` with the picture he is on. New `POST /alive` -> ping (throttled 8 s, never during a job, daily cap, every skip logged). `SAM_WAKE` / `hold` code removed. `track_remote`: stage stamps in its log line |
| `hand-editor/src/lib/multiFrame/samTrack.ts` | `samPrepare(..., near)`; new `samAlive(layers, near)`; the "found on" log line gets first-line / first-33 / all seconds |
| `hand-editor/src/components/workspace/ai/v1/V1FixBar.tsx` | "He is active" signal (pointer down and tool/colour/frame change in Multi-Frame, at most every 8 s) through the same dry-question route as the existing read-ahead one. Nothing visible changes |
| `hand-editor/src/lib/multiFrame/trackServer.ts` `aiTracked` | Warm the half-size picture cache as pictures arrive. No check logic changed |
| `v1FixVersion.ts` `makeFixVersion` | Only a seconds line in the log. No behaviour change |

Not touched: Meta's code in `sam2-code/`, the model, size 1024, stride 4, `things_of`, the second look, `checked`,
`finishThing`, `rideMark`, the painting, saving, accounts, the AI animator. Backups first, the folder's habit:
`serve.before-readahead-dec5.py`, `modal_app.before-readahead-dec5.py`.

---

## PART 5 - EXPECTED SECONDS AND CENTS

Card awake and clip read (the normal case while he works). All new numbers are **estimates** until Part 6 measures them.

| Stage | Today, 118 pictures (measured) | Design, 118 | Design, 466 |
|---|---|---|---|
| Pen up -> first boxes (his picture + 16 each side) | 8-40 s | **1.5-2.5 s** | 1.5-2.5 s |
| -> all pictures found | 20-40 s | **4-6 s** | 12-16 s |
| Mac checks | 3-5 s | 1-2 s | 3-6 s |
| Put | 6-8 s | 6-8 s (unchanged) | about 25-30 s (unchanged) |
| **Whole change** | 26-48 s | **about 12-16 s** | about 40-50 s (put is most of it) |

- Following speed with the reading done: 35-50 pictures a second **(estimate; the first measurement in Part 6 settles it)**.
- Read-ahead speed: about 22-25 pictures a second **(estimate)**: 118 pictures in about 5 s, 466 in about 20 s. If he marks
  before it is done, the near pictures are already read (boxes still fast) and the rest come at today's speed.
- Card asleep at pen-up: Modal's wake (5-35 s measured) minus his stroke time, then as above at today's speed.

**Cents** (card + 4 cores + 8 GB, about 0.027 c per second **(estimate from Modal's price list; today measured 0.025)**):
- Working steadily, one edit every 30-45 s: the card is awake the whole time: **0.8-1.2 c per edit**.
- Slow, with pauses over 20 s: per edit about read-ahead (5-20 s) + 20 s before sleep + following (5-15 s) = 30-50 s: **0.8-1.4 c**.
- A 466-picture clip: up to about 1.5 c.
- Turning Multi-Frame on and never marking: read-ahead + 20 s: about 0.7-1.1 c, once.
- $30 free a month is about 110,000 card-seconds: roughly **2,300-3,700 edits** (today: about 3,000-6,000).

---

## PART 6 - KEEPING THE QUALITY, AND HOW TO MEASURE

**Quality is kept by construction, then proven.** Same model file, same size, same pixels in, same bfloat16, same order of
following. The only difference is *when* a picture is read. Proof, in this order (needs Oliver's OK for the card runs, about
10-15 cents in total):

0. **Split measurement (about 1 cent).** One 118-picture run with timers round "read picture" and "follow" (with
   `torch.cuda.synchronize()`), and the unpack rate. This settles the "two thirds" estimate. If reading is under half of the
   time, stop and bring the numbers: the design would then give less than promised.
1. **Throw away the first two calls after every upload** (the saved state is rebuilt; see Part 1). All timings start after that.
2. **Mask identity.** The 11-clip set with a new switch that saves every mask. New way against today's way, per picture:
   the same found / not found on every picture, and overlap of 0.999 or more. Then the usual numbers must be exactly
   today's: 0 missed everywhere, scooter 1 (its post-cut picture), red-head (a) and (b) 118/118, grey frames only where the
   thing is gone. Any difference = a bug in the wiring, not something to tune.
3. **Warm proof (the thing attempt 3 could not show).** Ping, wait 10 s, mark: the first line must come in under 2 s and
   Modal's log must show **no** new "Restoring" line. Ten times. Then: mark while a job runs: the old one stops, the new one
   starts on the same card, no "Restoring" line.
4. **Sleep proof.** Stop all activity: 20-25 s later the card is gone in Modal's dashboard. Kill the Mac's `serve.py`
   mid-session: same.
5. **Chrome, real app copy, stopwatch + the stage log line:** the 118-picture clip, 10 edits at a normal pace, then a
   clip of 400+ pictures, then **two clips nobody tuned on**. Per edit: first boxes, all found, checks, put, whole change.
   Pass: first boxes within 5 s on every edit made while the card was awake; all found within 10 s (118) / 20 s (466); whole
   change within 20 s on clips up to about 250 pictures. Cold edits are written down separately, not hidden.
6. **Cents:** the card's `up_s` summed per session by the Mac, divided by the edits; checked once against Modal's dashboard.

Fails even if the numbers pass: any size or model change to make a time; any long job used to keep the card awake; a second
card run per edit.

---

## PART 7 - WHAT OLIVER MUST DECIDE

1. **The money for an awake card (the real decision).** About 1.5 c per minute while Arthur is actively working in
   Multi-Frame, asleep 20 s after he stops. Expected 0.8-1.3 c per edit instead of 0.5-1 c **(estimate)**. My recommendation:
   **yes, 20 seconds**, measured over a 10-edit session. If the measured average is over the limit Oliver sets, the knob is
   the 20 s (10 s = cheaper, more cold starts); nothing else changes.
2. **The daily cap** on awake-card time (suggest 2 hours a day, about $1.80).
3. **May the cold start be tried on a second card type?** Modal accepts a list (`gpu=["L4", "A10G"]`): if no L4 is free it
   takes an A10G (about 1.4x the price per second, about 1.6x faster **(estimate)**, so about the same per edit). This could
   shorten the 5-35 s wait when the card *is* asleep. **Not checked:** whether the saved ready state works with a list. It
   is one 10-minute test after the design is in, and it is the only thing I know that attacks the cold case without paying
   for a card that never sleeps.
4. **No paid plan and no always-on card are needed.**

Before customers (not for this step): the read pictures live on one card, so each active user needs their own card. Modal
does that with a class parameter per user (each value gets its own card). **Not checked**; to be designed before go-live,
it does not change anything above.

## The one-line answer

The card should not start from zero at pen-up: keep it awake while he works (pings, never a held job, one card), let it read
the clip while he draws, and keep that reading for every mark on the same version. Same model, same size, same masks; the
wait moves from after the mark to before it.
