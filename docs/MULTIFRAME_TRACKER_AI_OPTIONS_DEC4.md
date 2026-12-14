# Multi-Frame's AI tracker: why it fails, and the cheapest AI that fixes it (Dec 4, 2026)

Research only. No app code changed, no paid calls, nothing downloaded. Numbers marked **(estimate)** are not measured yet.

## The simple answer

- **Why it goes wrong today:** we run the *smallest* Meta tracker (SAM 2.1 tiny) on *tiny, squashed pictures*
  (the 1984-wide frame is shrunk to 384 x 384). At that size a stick-figure line is about 1 pixel wide, so the AI
  barely sees it. And the AI's answer is a grid of only 96 x 96 squares, stretched over the whole picture:
  each square is about 20 pixels wide in the real frame. That grid is the **pixelation**. Because the grid
  edge jumps a whole square when the thing moves a little, the edge **flickers**. And because the small model sees
  so little, it mixes up look-alike things (every black line looks the same), so on frames where the thing is not
  there it grabs a look-alike and says "here it is": the **ghost**.
- **The fix (my top pick):** run the **big** Meta tracker (**SAM 2.1 large**, same family, free to use) at its
  **full picture size (1024)** on a **graphics card we rent by the second** (Modal, L4 card), and add three free
  clean-up steps on our side:
  1. **"Is it really there?" gate:** read the AI's own "is the thing on this frame" score (we ignore it today),
     ask for a clearly sure "yes", and check the found thing has the same colours and a similar size as the thing he
     marked. Otherwise: not there. Also stop at camera cuts and start fresh after them. This kills ghosts.
  2. **Sharp edges for free:** the AI decides *which* thing; the drawing decides *the exact edge*. Our clips are flat
     colours, so we snap the AI's rough edge to the drawing's own colour areas at **full size (1984 x 1116)**.
     This kills pixelation and the "bad bits" left after erasing.
  3. **Steady edges:** because the edge now follows the drawn line (which is the same from frame to frame), the
     flicker goes away; a small 3-frame "agree with your neighbours" step catches the rest.
- **Cost: about 0.4 to 0.8 cent per edit** of ~200 frames (estimate, see the maths below). Under Oliver's 1 cent.
  Modal gives $30 free every month, which is about 4,000 edits for free.
- **Not good enough / too expensive:** fal's SAM 3 = about **6.5 cents** per 200-frame edit (6x over the limit);
  keeping SAM 2.1 tiny on this Mac = cheap but stays pixelated and ghosty; the newest "fast phone" trackers
  (EdgeTAM, EfficientTAM) are *faster* but *not better* than what we have.
- **Plan B if large still makes ghosts on the exam:** Meta's newer **SAM 3 tracker** (better at hard clips, keeps only
  "sure" frames in its memory) on the same rented card: about **1 to 2 cents** (estimate). Slightly over the limit.

## The table

Quality numbers are "J&F" scores (higher = better, 100 = perfect) on public video tests made of real-life videos.
SA-V and MOSE are the hard ones (things disappear, look-alikes, crowds). There is **no public cartoon test**, so
only our own exam on Arthur's clips can prove it.

| Option | Quality (J&F) | Speed | Cost per edit (~200 frames) | What it fixes |
|---|---|---|---|---|
| **Today:** SAM 2.1 tiny, size 384, on this Mac | SA-V test 76.5, MOSE 71.8 at full size 1024; *lower* at 384 (not published) | 40-60 s per edit (measured) | $0 (but a customer can't use this Mac) | nothing - this is what fails |
| SAM 2.1 tiny at full size 1024, this Mac | 76.5 / 71.8 | ~2.4 s per frame = ~8 min (measured) | $0 | sharper and sees thin lines better; still a ghost risk; far too slow |
| SAM 2.1 small / base+ / large at 1024, this Mac | 76.6 / 78.2 / **79.5** (SA-V test); MOSE 73.5 / 73.7 / **74.6** | ~3 / ~5 / ~6-15 s per frame (estimate) = 10-50 min | $0 | better finding; far too slow on 8 GB |
| **SAM 2.1 large at 1024 on a rented L4 card (Modal) + our 3 clean-up steps** - **TOP PICK** | 79.5 / 74.6; DAVIS-17 90.7 | ~25-40 s per edit incl. start-up (estimate) | **~0.5-0.8 c** (estimate) | ghosts (gate + cuts), pixelation (full size + edge snap), flicker |
| SAM 2.1 base+ at 1024, rented L4 + clean-up | 78.2 / 73.7 | ~20-30 s (estimate) | **~0.4-0.6 c** (estimate) | same, slightly weaker finding; the cheaper fallback |
| DAM4SAM (free add-on memory for SAM 2.1 that ignores look-alikes) | beats SAM 2.1 on 13 tests, e.g. LVOS v2 85.5 vs 80.6, VOTS 0.711 vs 0.661 | ~10% slower than SAM 2.1 | +~0.05 c on top of SAM 2.1 | look-alike ghosts (exactly our black-lines problem); add if the gate is not enough |
| SAMURAI / SAM2Long (other free add-ons) | SA-V test 80.0 / 81.2; MOSE 72.6 / 75.2 | SAMURAI ~same; SAM2Long several paths = slower | +0-1 c | wrong-thing / lost-thing after hiding; SAMURAI's motion guess is risky with cartoon jumps and cuts |
| **SAM 3 tracker** (Meta, Nov 2025; 0.9 B parameters) on a rented card | **best:** SA-V test 84.4 (vs 78.4 for 2.1 large), MOSE v2 60.3 (vs 47.9), DAVIS-17 92.2 | ~2-3x slower than SAM 2.1 large (estimate) | ~1-2 c (estimate) | hard clips, ghosts (only "sure" frames go in its memory); over the limit; Plan B |
| fal SAM 3 video (hosted) | as SAM 3 | cloud, fast | **$0.005 per 16 frames = ~6.5 c** | everything SAM 3 does; 6x over the limit |
| fal SAM 3.1 video (hosted) | SAM 3 + faster with many things | cloud | **$0.01 per 16 frames = ~12.5 c** | same; 12x over |
| Replicate meta/sam-2-video (hosted, L40S card) | SAM 2 | "~27 s" typical | ~2-3 c (estimate: per-second price not shown) | same SAM 2 behaviour as ours (not checked whether it takes a mask of his marked thing); over the limit |
| EdgeTAM / EfficientTAM (Meta's fast phone versions) | EdgeTAM SA-V test 67-72; EfficientTAM-S 74.5, MOSE 71.4 | 16 frames/s on an iPhone; ~2x faster than tiny | $0 local | speed only. **Lower** quality than what we have; fixes nothing |
| Cutie (2024) | MOSE 68.3, DAVIS-17 88.8 | 36 frames/s on a V100 at 480p | ~0.3 c on a card | good at ignoring look-alikes, but works at 480p (pixelated) and is older/weaker than SAM 2.1 large |
| XMem (2022) / DEVA (2023) | MOSE 59.6 / 66.0 | 22-25 frames/s V100 | ~0.3 c | older and weaker; replaced by Cutie and SAM 2 |
| MatAnyone / MatAnyone 2 (video matting = soft see-through edges) | built for people and hair | heavy | ~1 c+ | gives soft fuzzy edges; our cartoons have *hard* flat edges, so edge-snapping to the drawing is better and free |

## The cost maths (top pick)

- Modal prices (Dec 2026): **L4 card $0.000206 per second**, A10 $0.000275, A100-40GB $0.000608. $30 free each month.
- SAM 2.1 large runs at 39.5 frames per second on an A100 (Meta). An L4 is roughly 3-4x slower, so about
  10-13 frames per second (estimate) = **~15-20 s** for 200 frames, plus **~10-15 s** start-up (card wakes up, model loads)
  = **~25-40 s x $0.000206 = 0.5-0.8 cent**. base+ (64 frames/s on A100) = ~0.4-0.6 cent.
- Watch-out: Modal keeps a card awake for a while after a job ("scaledown window") and that waiting time is billed too.
  It must be set short (a few seconds), or the cost per edit doubles.
- Sending the pictures: send the frames once as small JPEGs (about 200 x 100 KB = 20 MB) or better, send the clip's
  short video file; the card makes the frames itself.
- Must be **measured** with one real run before we trust it (needs Arthur/Oliver's OK: it is a paid account, even if the
  free $30 covers it).

## Why it goes wrong today (the technical part)

Read from our own `diamond-review/sam-test/serve.py` and Meta's SAM 2 code in `diamond-review/sam-test/sam2-code/`.

### 1. Pixelated edges
- `serve.py` shrinks each 1984 x 1116 frame to **640 x 360** JPEG, and SAM 2 then squashes it to a **384 x 384**
  square (`SAM_SIZE=384`). A 6-pixel stick-figure line becomes **~1.2 pixels** wide. SAM 2 was trained at 1024 x 1024;
  Meta's paper says higher input size "significantly improves" image and video results.
- SAM 2's mask comes out at **image size / 4** (`low_res_masks: [B,1,H*4,W*4]` in `sam2_base.py`, H = size/16).
  At 384 that is a **96 x 96 grid** over the whole frame: each grid square = **20.7 x 11.6 real pixels**.
  Our code then stretches that grid twice (to 640 x 360, then to 992 x 558) with smooth stretching. Smooth stretching
  of a coarse grid = round "blobby" edges that cut through lines and leave bits of the old drawing after erasing.
  Even at 1024 the grid is 256 x 256 (~8 x 4 real pixels per square), so **some edge refinement at full size is needed
  with any SAM model.**

### 2. Flicker
- Each frame's mask is cut at "score > 0" on that coarse grid, one frame at a time, with no look at its neighbours.
  When the thing moves a few pixels, the grid edge jumps a whole 20-pixel square on some frames and not on others:
  the edge "boils". The tiny model's scores are noisier near edges, which makes it worse.
- Meta's paper does not promise smooth edges over time; it lists thin and fast-moving parts as a known weakness.

### 3. Ghost masks (the thing is found where it is not)
- SAM 2 has an **"is the object on this frame?" head** (Meta paper: an extra token and a small network predict whether
  the object is visible). In the code, a frame counts as "there" when `object_score_logits > 0`, and then the mask is
  kept; otherwise it is wiped (`NO_OBJ_SCORE = -1024`). So a ghost means the score said "yes" by mistake.
- Why it says "yes" by mistake on our clips:
  - **Look-alikes.** Meta's own limits: SAM 2 "can confuse objects" among look-alikes, after long hiding, and across
    **shot changes** (camera cuts). In a flat cartoon *every* black line looks the same, so an arm, a leg and an axe handle
    are look-alikes. The tiny model at 384 sees too little to tell them apart.
  - **Greedy memory.** SAM 2 remembers only the marked frame plus the **last 6 frames** (`num_maskmem: 7`) and always
    keeps its newest guess. One wrong guess goes into memory and the next frames copy it (SAM2Long's paper calls this
    "error accumulation").
  - **We use a "0 = yes" line.** `serve.py` never reads the score; it takes every mask the model returns. A clearly-sure
    threshold plus a colour/size check (see below) would drop most ghosts.
  - **No cut handling.** A camera cut is exactly where SAM 2 fails most; we follow straight through cuts today.

## The free clean-up steps (they work with any of the AIs above)

1. **Presence gate** (kills ghosts). The score is saved per frame in
   `inference_state["output_dict_per_obj"][0]["non_cond_frame_outputs"][frame]["object_score_logits"]`.
   Keep a frame only if: the score is clearly positive (for example above +2, i.e. ~88% sure, to be tuned on the exam,
   not per clip), **and** the found part's colours match the colours of the thing he marked (flat cartoons have few
   colours, so this is a strong, cheap check that works on any clip), **and** its size is not wildly different from its
   neighbours. Use "hysteresis": once gone, it needs 2 sure frames in a row to come back.
2. **Camera-cut split.** Find cuts by how much the whole picture changes between two frames (a cut changes almost every
   pixel). Follow inside each shot; after a cut, the thing must be found again (the AI's one-picture mode on the new shot,
   checked with the same colour test), or the person marks it once in that shot.
3. **Edge snap at full size** (kills pixelation and leftover bits). Split the full 1984 x 1116 frame into its own flat
   colour areas (outlines and fills). An area belongs to the thing if most of it is inside the AI's rough mask. The
   final mask is made of whole drawn areas, so its edge is exactly the drawn edge: never a grid square, never half a line.
   The AI still decides *which* thing; the pixels only decide *where the edge is*.
4. **Neighbour vote** (kills the last flicker). For each drawn area, if the frames before and after both say "in" (or
   both "out"), follow them. Cheap, and it cannot drift because the AI decided each frame first.

## What I would do next (in order, each needs the PM's / Arthur's OK)

1. **Free, on this Mac, now:** add the presence gate, cut split and edge snap to the existing service (tiny model) and run
   the unseen-clip exam. This alone should remove most ghosts and all grid pixelation at $0.
2. **Free download (~900 MB, ask first):** SAM 2.1 large checkpoint; test it at size 1024 on ~20 frames of 2-3 unseen clips
   on this Mac (slow but $0) to see how much better it finds thin and look-alike things than tiny.
3. **One measured paid run (needs OK, covered by Modal's free $30):** SAM 2.1 large on an L4 card, a 200-frame edit, to
   measure seconds and real cost per edit. Pick large or base+ from that number.
4. Only if ghosts remain on the exam: try DAM4SAM's memory (free, ~10% slower), then SAM 3 tracker as Plan B.

## Sources

- Meta SAM 2 repository (SAM 2.1 table: sizes, A100 speeds, SA-V / MOSE / LVOS scores): https://github.com/facebookresearch/sam2
- SAM 2 paper (occlusion head, 6 recent frames in memory, 1024 input, limitations: shot changes, look-alikes, thin fast parts): https://arxiv.org/abs/2408.00714
- SAM 3 paper (VOS table: SAM 3 vs SAM 2.1 L, SAMURAI, SAM2Long, SeC; presence token; tracker memory keeps only confident frames): https://arxiv.org/abs/2511.16719
- SAM 3 model card (0.9 B parameters, gated, accepts point/box/mask prompts): https://huggingface.co/facebook/sam3
- SAM 3.1 (Mar 27, 2026, Object Multiplex, ~2x faster with many objects): https://raw.githubusercontent.com/facebookresearch/sam3/main/RELEASE_SAM3p1.md
- fal SAM 3 video, $0.005 per 16 frames: https://fal.ai/models/fal-ai/sam-3/video/llms.txt ; mask input + per-frame RLE: https://fal.ai/models/fal-ai/sam-3/video-rle/llms.txt
- fal SAM 3.1 video, $0.01 per 16 frames: https://fal.ai/models/fal-ai/sam-3-1/video/llms.txt
- Replicate meta/sam-2-video (L40S, ~27 s typical): https://replicate.com/meta/sam-2-video
- Modal GPU prices: https://modal.com/pricing
- EdgeTAM (CVPR 2025): https://arxiv.org/abs/2501.07256 ; EfficientTAM: https://arxiv.org/abs/2411.18933
- DAM4SAM, distractor-aware memory (Sep 2025): https://arxiv.org/abs/2509.13864
- SAM2Long (training-free memory tree): https://arxiv.org/abs/2410.16268 ; SAMURAI: https://arxiv.org/abs/2411.11922
- Cutie (CVPR 2024, Table 1 incl. XMem and DEVA): https://arxiv.org/abs/2310.12982
- MatAnyone (CVPR 2025): https://github.com/pq-yang/MatAnyone ; MatAnyone-E (high-res, built on MatAnyone 2): https://arxiv.org/abs/2610.35724
- "When Predicting Nothing Beats SAM 3" (Oct 2026: absent-object frames distort the usual scores, so our exam must count ghost frames separately): https://arxiv.org/abs/2610.02946

## PM's free test on this Mac (Dec 4, 17:30-17:40, Arthur OK'd the download)
- **Robot knee (Arthur's real edit):** tiny slides onto the chest while the robot transforms; **SAM 2.1 large stays on the knee through the whole transformation** (`docs/multiframe-meta-small-vs-large-knee-dec4.jpg`). Clear win.
- **Scooter (thin black lines in front of a stick figure, Arthur rubbed only parts of it):** tiny + mark follows only the rubbed bits; tiny + box grabs the MAN; large + box gets the scooter's stem/handlebar but also the man's legs early on and loses deck/wheels later. Better, not enough alone. Next: box from his rub MINUS the stick figure's own pixels (the app's body reader knows them) + large.
- **Speed:** large at size 768 on this Mac's CPU = 3.7-3.9 s per picture (a 200-picture clip ≈ 13 min): too slow here. For users it must run on a rented graphics card (~0.5-0.8 c/edit by the research) - a money/hosting decision for Oliver. Free middle step to test: SAM 2.1 base+ (~320 MB download).

## base+ test (Dec 4, 17:50-18:10, Arthur OK'd the download, free, this Mac)
- **SAM 2.1 base+ at size 512, standalone (every 4th picture):** stays on the robot knee, says "not there" (score 0) while the knee is hidden;
  0.6 s per picture (6x faster than large). With a box round the scooter it follows the whole scooter, also after it falls (sometimes takes the man's leg too).
- **Switched the app copy's Meta service to base+ 512** (`sam-test/serve.py`, SAM_MODEL=base; backup `serve.before-baseplus-dec4.py`).
- **In the app's own path (every picture):** no chest anymore, but the knee was found on only 80-82 of 201 pictures (missing on 20-100).
  Bigger input pictures (640 → 992) did not change it. Being checked now: Meta's own scores per picture, and every-picture vs every-4th-picture.
- **ROOT CAUSE FOUND (18:15):** not the model, not the picture size. With every picture, Meta's memory holds only the last 6 pictures in
  a row; after ~20 pictures of "box, no knee" its memory is all "nothing" and it never looks for the knee again on the thin robot.
  My standalone test fed every 4th picture, so its memory reached back further. **Fix (free, same speed):** Meta's own setting
  `memory_temporal_stride_for_eval=4` (remember every 4th picture). Measured on every picture: before = knee on 0-20 and 140-200 only;
  after = knee on 0-95 and 140-200, nothing on the box (100-135). Picture: `docs/multiframe-meta-memory-fix-knee-dec4.jpg`.
  Installed in `sam-test/serve.py` (SAM_STRIDE, default 4; backup `serve.before-stride-dec4.py`), copy in `docs/meta-tracker/serve.py`.
- **Jog text regression found and fixed (18:50):** base+ scores thin text ~1.6 everywhere; the fixed "under 1.5 = unsure" rule dropped
  text pictures, and the eraser then used them as the clean place behind and painted the text back (only the "i" went). Fix: unsure =
  under 1.5 AND under half the clip's usual score (`unsureBelow`, trackServer.ts, tested). Jog: 0 missed, whole text gone.
- **Speed (19:00):** base+ at 384 holds the knee like 512 in half the time. Now the default (SAM_SIZE 384; backup serve.before-384-dec4.py).
  App path: knee 56 s (512: 141 s), jog 75 s (124 s), tree 122 s (229 s; tiny was 76 s). Rest of the clip set running.
- **Clip set at 384 (19:18):** knee 1 missed, jog 0, tree 0, xball 0, xret 0, bp4 0, dig 4, xdog 0, apple 3 (all same or better than tiny).
  Time ~1.3-1.7x tiny (tiny can't hold the knee). TO CHECK NEXT: dig found on 192 of 360 (tiny: 360) - look at what his edit was.
  NEXT: xbox result, faint grey traces after the jog text erase (close-up), scooter red bits through the app path.
- **Scooter (19:27):** his rub = the red grip + the red back light (two small things far apart). Asked as ONE thing, Meta lost the back
  light when the scooter fell (found on 228 of 466). Fix in serve.py `pieces_of`: separate pieces of his mark (> 6 px apart, up to 6)
  are followed as separate things in the same pass and joined (SAM_PIECES, default on; backup serve.before-pieces-dec4.py).
  Now found on 416 of 466; the red bits are gone on 0/60/120/200/300/400. Re-running the whole clip set for regressions.
- **Clip set with pieces (19:44):** knee 1, jog 0, tree 0, xball 0, xret 0, bp4 0, dig 4 (now found on 360 of 360, was 192), xdog 0,
  apple 3, scooter 2 (red bits gone when it falls). No clip worse. xbox: see below / next session.
