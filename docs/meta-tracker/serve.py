# (Dec 4, Arthur: "stop guessing on pixels... it has to work for ANY animation") THE AI TRACKER SERVICE for Multi-Frame.
# Meta's SAM 2.1 tiny keeps the model loaded; Multi-Frame sends what the person marked on ONE picture (a mask) and gets that whole thing back
# on EVERY picture. Free: runs on this computer (later on a rented graphics card, under a penny per edit). Listens on 127.0.0.1 only.
import os, sys, io, json, time, hashlib, base64, threading
import numpy as np, torch
from PIL import Image
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from sam2.build_sam import build_sam2_video_predictor
from sam2.sam2_image_predictor import SAM2ImagePredictor

HERE = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("SAM_PORT", "58791"))
MODEL = os.environ.get("SAM_MODEL", "base")   # (Dec 4, Arthur's robot: "tiny" slid from the knee onto the chest; base+ at 512 holds it, says "not there" when hidden, ~0.6 s a picture - free on this Mac)
SIZE = int(os.environ.get("SAM_SIZE", "384"))   # (Dec 4, 19:00: base+ at 384 holds the robot knee like 512, in half the time: 60 s vs 112 s)   # (Dec 4: 384 = 2.3x faster than 512, the axe found on 156 of 156)
JPG = int(os.environ.get("SAM_JPG", "992"))     # the pictures it reads (the masks are scaled back up to half the picture, smoothly)
CACHE = os.environ.get("SAM_CACHE", "/tmp/diamond-sam-frames")
# (Dec 4, Arthur's robot: with every picture Meta remembered only the last 6 in a row - all "box, no knee" - and never looked for the knee
# again on the thin robot (found on 82 of 201). Remembering every 4th picture instead: the knee on every picture where it is, none on the box; same speed)
STRIDE = int(os.environ.get("SAM_STRIDE", "4"))
torch.set_num_threads(int(os.environ.get("SAM_THREADS", "4")))
CFG = {"tiny": ("sam2.1_hiera_t.yaml", "sam2.1_hiera_tiny.pt"), "base": ("sam2.1_hiera_b+.yaml", "sam2.1_hiera_base_plus.pt"), "large": ("sam2.1_hiera_l.yaml", "sam2.1_hiera_large.pt")}[MODEL]
# (Dec 5, Oliver OK'd the rented graphics card) the SAME file runs on this Mac (cpu) and on Modal's card (SAM_DEVICE=cuda, see modal_app.py).
# With SAM_REMOTE set, this Mac loads no model at all: it makes the pictures, sends them once per clip, and passes the card's lines on.
DEVICE = os.environ.get("SAM_DEVICE", "cpu")
REMOTE = os.environ.get("SAM_REMOTE", "")   # the Modal app name, e.g. "diamond-sam"; empty = Meta runs on this Mac
CKPT = os.environ.get("SAM_CKPT", os.path.join(HERE, "ckpt"))
P = IP = None
READ_S = [0.0, 0]
FEATS = {}
FEATS_MAX = int(os.environ.get("SAM_FEATS_MAX", "240"))   # (Dec 5: 466 pictures kept on the card = out of memory, the job failed. At most this many kept)   # clip key -> {picture: (image, what Meta read)} - on the card only, the latest two clip versions
def feats_for(key):
    if key not in FEATS:
        while len(FEATS) >= 1: FEATS.pop(next(iter(FEATS)))   # (Dec 5: two long clips kept ran the card out of memory - one clip only)
        if DEVICE == "cuda": torch.cuda.empty_cache()
        FEATS[key] = {}
    return FEATS[key]
def read_ahead(d, key, count, at=0, budget=2.0):
    """(Dec 5) while he works: read the clip's pictures, outwards from the picture he is on, for about `budget` seconds (Meta's own loader and
    reader - the same pixels as during a mark). -> how many are read now"""
    from sam2.utils.misc import _load_img_as_tensor
    c = feats_for(key); t = time.time(); n = 0
    order = [at] + [x for k in range(1, count) for x in (at + k, at - k) if 0 <= x < count]
    mean = torch.tensor((0.485, 0.456, 0.406), dtype=torch.float32)[:, None, None]; std = torch.tensor((0.229, 0.224, 0.225), dtype=torch.float32)[:, None, None]
    with torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16, enabled=DEVICE == "cuda"):
        for i in order:
            if i in c: continue
            if time.time() - t > budget or len(c) >= FEATS_MAX: break
            img, _, _ = _load_img_as_tensor(os.path.join(d, f"{i:05d}.jpg"), P.image_size)
            img = ((img - mean) / std).to(DEVICE).float().unsqueeze(0)
            c[i] = (img, P.forward_image(img)); n += 1
    return n   # (Dec 5, Fable's step 0) seconds spent READING pictures (the image encoder) vs following, per job
def load_model():
    global P, IP
    P = build_sam2_video_predictor("configs/sam2.1/" + CFG[0], os.path.join(CKPT, CFG[1]), device=DEVICE,
                                   hydra_overrides_extra=([f"++model.image_size={SIZE}"] if SIZE != 1024 else []) + [f"++model.memory_temporal_stride_for_eval={STRIDE}"])
    _fi = P.forward_image
    def timed_forward_image(img_batch, _fi=_fi):
        if DEVICE == "cuda": torch.cuda.synchronize()
        t = time.time(); out = _fi(img_batch)
        if DEVICE == "cuda": torch.cuda.synchronize()
        READ_S[0] += time.time() - t; READ_S[1] += 1; return out
    P.forward_image = timed_forward_image
    # (Dec 5, Fable's speed design: half the card's time was READING pictures, again for every mark) what Meta read of a picture is KEPT per
    # clip version on the card: the next mark on the same version, and what the pings read ahead while he works, are not read again.
    _gif = P._get_image_feature
    def kept_image_feature(inference_state, frame_idx, batch_size, _gif=_gif):
        c = FEATS.get(inference_state.get("_clip"))
        if c is not None and frame_idx in c and frame_idx not in inference_state["cached_features"]:
            inference_state["cached_features"] = {frame_idx: c[frame_idx]}
        out = _gif(inference_state, frame_idx, batch_size)
        if c is not None and frame_idx not in c and len(c) < FEATS_MAX and frame_idx in inference_state["cached_features"]: c[frame_idx] = inference_state["cached_features"][frame_idx]
        return out
    P._get_image_feature = kept_image_feature
    IP = SAM2ImagePredictor(P); IP._bb_feat_sizes = [(SIZE // 4, SIZE // 4), (SIZE // 8, SIZE // 8), (SIZE // 16, SIZE // 16)]   # (sizes for the smaller picture size)
# (Dec 4) the same model, one picture: "which whole thing is this spot on?"
LOCK = threading.Lock()   # one clip at a time: the computer has little memory

def frames_dir(layers, count, hw, hh):
    """the clip's pictures on white, at the size the masks are wanted (half the picture), as numbered JPEGs (made once per clip version)"""
    key = hashlib.sha1(f"{layers}|{count}|{hw}x{hh}|{os.path.getmtime(layers)}".encode()).hexdigest()[:16]
    out = os.path.join(CACHE, key)
    if os.path.isdir(out) and len(os.listdir(out)) == count: return out
    os.makedirs(out, exist_ok=True)
    names = sorted(f for f in os.listdir(layers) if f.endswith(".png"))[:count]
    for i, n in enumerate(names):
        im = Image.open(os.path.join(layers, n)).convert("RGBA"); bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
        bg.convert("RGB").resize((hw, hh), Image.BILINEAR).save(os.path.join(out, f"{i:05d}.jpg"), quality=93)
    return out

def pack(m):
    ys, xs = np.nonzero(m)
    if len(xs) < 4: return None
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    c = m[y0:y1 + 1, x0:x1 + 1].astype(np.uint8)
    return {"x0": x0, "y0": y0, "w": x1 - x0 + 1, "h": y1 - y0 + 1, "count": int(c.sum()), "bits": base64.b64encode(np.packbits(c.ravel())).decode()}

def pieces_of(m, gap=6, least=20):
    """(Dec 4, Arthur's scooter: he rubbed its red grip AND its red back light - two small things far apart. Asked as ONE thing, Meta lost
    the back light when the scooter fell.) Separate pieces of his mark (more than `gap` pixels apart) are followed as separate things."""
    t = torch.from_numpy(m.astype(np.float32))[None, None]
    d = (torch.nn.functional.max_pool2d(t, 2 * gap + 1, stride=1, padding=gap)[0, 0] > 0).numpy()
    H, W = d.shape; lab = np.zeros((H, W), np.int32); n = 0
    for y0, x0 in zip(*np.nonzero(d)):
        if lab[y0, x0]: continue
        n += 1
        if n > 6: return [m]
        lab[y0, x0] = n; todo = [(y0, x0)]
        while todo:
            y, x = todo.pop()
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < H and 0 <= xx < W and d[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; todo.append((yy, xx))
    ps = [m & (lab == i) for i in range(1, n + 1)]; ps = [q for q in ps if q.sum() >= least]
    return ps if len(ps) >= 2 else [m]

# (Dec 5, Fable's design "thing first, amount after", docs/FABLE_REVIEW_WHICH_THING_DEC5.md) WHICH THING HE MEANT, picked on his picture before
# Meta starts: the model is asked with clicks spread over his paint, one click in its middle and the box round it (up to 9 answers); the
# answer used is the SMALLEST one that holds his paint (90% within one of Meta's grid squares) AND is a real thing of the picture (most of its
# outline lies on a visible edge: a slice of a plain black head is not). None does: his own paint, gaps under his brush width closed (logged).
# Meta then follows only real things - never his stripes or a thin scratch. How much of it changes is decided after, from `covers`.
_pool = lambda m, r: torch.nn.functional.max_pool2d(torch.from_numpy(m.astype(np.float32))[None, None], 2 * r + 1, 1, r)[0, 0].numpy() > 0
def _close(m, r): return m if r < 1 else ~_pool(~_pool(m, r), r)
def _spread(ys, xs, k):
    pts = np.stack([xs, ys], 1).astype(np.float32); c = pts.mean(0); i0 = int(np.argmin(((pts - c) ** 2).sum(1))); out = [i0]; d = ((pts - pts[i0]) ** 2).sum(1)
    while len(out) < min(k, len(pts)): i = int(np.argmax(d)); out.append(i); d = np.minimum(d, ((pts - pts[i]) ** 2).sum(1))
    return pts[out]
def things_of(img, paint, ps):
    """img = his picture (as Meta reads it), paint = his paint, ps = its separate pieces. -> ([thing per piece], covers 0..1, fallbacks)"""
    IP.set_image(img); H, W = paint.shape; grain = max(1, round(max(W, H) / (SIZE // 4)))
    g = img.astype(np.float32).mean(2); edge = _pool(np.maximum(np.abs(np.diff(g, axis=1, append=g[:, -1:])), np.abs(np.diff(g, axis=0, append=g[-1:, :]))) > 40, 2)
    edgy = lambda m: float((m & _pool(~m, 1) & edge).sum()) / max(1, (m & _pool(~m, 1)).sum())
    out, inside, total, fb = [], 0, 0, 0
    for pc in ps:
        ys, xs = np.nonzero(pc); n = len(xs); P = _spread(ys, xs, 7); best = None
        asks = ([dict(point_coords=P[1:], point_labels=np.ones(len(P) - 1))] if len(P) > 1 else []) + [dict(point_coords=P[:1], point_labels=np.ones(1)),
                dict(box=np.array([xs.min(), ys.min(), xs.max(), ys.max()], np.float32))]
        for a in asks:
            ms, sc, _ = IP.predict(multimask_output=True, **a)
            for m, q in zip(ms, sc):
                m = m > 0; k = int(m.sum())
                if not k or k >= 0.5 * m.size or (pc & _pool(m, grain)).sum() < 0.9 * n or edgy(m) < 0.5: continue
                if best is None or k < best[1] or (k == best[1] and q > best[2]): best = (m, k, float(q))
        brush = max(1, round(2 * pc.sum() / max(1, (pc ^ ~_pool(~pc, 1)).sum())))
        closed = _close(pc, brush // 2 + 1)
        th = best[0] if best else closed; fb += best is None
        # (Dec 5, his Fill on a figure with a hat just above it: the model's smallest answer was figure + hat.) His paint holds the thing AND the
        # thing is (almost) all his paint - 90% both ways: they are the same thing, and his paint is its exact outline. Then his paint is followed.
        if best is not None and (th & closed).sum() >= 0.9 * th.sum(): th = pc   # (exactly his paint: closing its gaps smeared it onto a hat touching the head)
        out.append(th); inside += int((th & closed).sum()); total += int(th.sum())
    return out, inside / max(1, total), fb

def neighbours_of(img, things, grain, most=1):
    """(Dec 5, his hat just above the head: when he bowed it touched the head and got the head's colour) a SEPARATE thing of the same
    colour lying right next to his thing on his picture - not joined to it, within 2 of Meta's grid squares, no bigger than it - is followed
    as its own object, so where they touch later Meta shares the pixels out and the hat stays a hat. Things joined to his thing (the body
    under a head) are not: they are told apart by their outline already. At most one: each object costs Meta time."""
    th = np.any(things, 0); H, W = th.shape
    if not th.any(): return []
    col = np.median(img[th].reshape(-1, 3).astype(np.float32), 0)
    same = (np.abs(img.astype(np.float32) - col).max(2) <= 60) & _pool(th, 6 * grain)
    lab = np.zeros((H, W), np.int32); comps = []; tclose = _pool(th, 1); near = _pool(th, 2 * grain)
    for y0, x0 in zip(*np.nonzero(same)):
        if lab[y0, x0]: continue
        n = len(comps) + 1; lab[y0, x0] = n; todo = [(y0, x0)]; px = 0; joined = False; close = False
        while todo:
            y, x = todo.pop(); px += 1; joined |= bool(tclose[y, x]); close |= bool(near[y, x])
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < H and 0 <= xx < W and same[yy, xx] and not lab[yy, xx]: lab[yy, xx] = n; todo.append((yy, xx))
        comps.append((px, joined, close))
    keep = [i for i, (px, joined, close) in enumerate(comps) if not joined and close and 30 <= px <= th.sum()]
    keep.sort(key=lambda i: -comps[i][0])
    return [lab == i + 1 for i in keep[:most]]

# (Dec 4, 20:30 review: one edit asked Meta 2-5 times over the whole clip, the asks queued behind each other and nobody ever stopped an old one)
# ONE PASS, NEWEST WINS, STREAMED. Every ask names its clip (the layers folder) and a job id. The newest job of a clip wins: an older one stops
# within one picture (also while it waits for its turn), so the line can never be longer than one. In ONE pass Meta follows, as separate
# objects: his mark's pieces ("mask"), the whole thing the model picks round it when that is 3x his mark or more ("whole"), and his mark with
# its holes filled when Node sends it ("filled"). Meta reads each picture once for all of them. Each picture is sent back as soon as it is found:
# his picture first, then 16 forwards, 16 backwards, ... so the pictures near his come first.
NEWEST = {}   # clip -> the job that may run
CHUNK = int(os.environ.get("SAM_CHUNK", "16"))
class Stopped(Exception): pass

def unbits(mk, hw, hh):
    bits = np.unpackbits(np.frombuffer(base64.b64decode(mk["bits"]), np.uint8))[: mk["w"] * mk["h"]].reshape(mk["h"], mk["w"])
    full = np.zeros((hh, hw), bool); y0, x0 = max(0, mk["y0"]), max(0, mk["x0"]); h, w = min(mk["h"], hh - y0), min(mk["w"], hw - x0)
    if h > 0 and w > 0: full[y0:y0 + h, x0:x0 + w] = bits[y0 - mk["y0"]: y0 - mk["y0"] + h, x0 - mk["x0"]: x0 - mk["x0"] + w].astype(bool)
    return full

def order_of(own, count, order):
    """the (start, length, reverse) chunks Meta follows the clip in: his picture, then 16 forwards, 16 backwards, ... ("sweep" = all forwards, then all backwards)"""
    if order == "sweep": return [(own, count, False), (own, count, True)]
    out, f, b = [(own, 0, False)], own + 1, own - 1
    while f < count or b >= 0:
        if f < count: n = min(CHUNK, count - f); out.append((f, n - 1, False)); f += n
        if b >= 0:
            n = b + 1 if b + 1 <= CHUNK + 1 else CHUNK   # (never a last chunk of picture 0 alone: Meta does not go backwards FROM picture 0)
            out.append((b, n - 1, True) if b > 0 else (1, 1, True)); b -= n   # (b = 0 only when his picture is 1: from his picture, which is only sent again)
    return out

def track(req, emit):
    if not REMOTE: return track_here(req, emit)
    sent = []
    def emit2(line): sent.append(1); emit(line)
    try: return track_remote(req, emit2)
    except Stopped: raise
    except Exception as e:
        if sent: raise
        # (Dec 5, no silent fallback: said in the log every time) the card cannot be reached (no internet, Modal down): this Mac does it, slower
        print(f"CARD NOT REACHED ({str(e)[:160]}): this Mac follows the thing instead (slower)", flush=True)
        with LOCK_LOAD:
            if P is None: load_model()
        return track_here(req, emit)
LOCK_LOAD = threading.Lock()

def track_here(req, emit, stop=None):
    """(stop: on the card, "has the Mac said stop?", asked once per 16 pictures)"""
    layers, count, own, hw, hh = req["layers"], int(req["count"]), int(req["own"]), int(req["hw"]), int(req["hh"])
    clip, job = req.get("clip") or layers, req.get("job") or os.urandom(6).hex()
    NEWEST[clip] = job   # (before waiting: an older job of this clip stops at its next picture, a waiting one never starts)
    live = lambda: NEWEST.get(clip) == job
    jw = min(hw, JPG); jh = round(hh * jw / hw); small = lambda m: m if (jw, jh) == (hw, hh) else np.array(Image.fromarray(m.astype(np.uint8) * 255).resize((jw, jh), Image.BILINEAR)) > 127
    big = lambda m: m if (jw, jh) == (hw, hh) else np.array(Image.fromarray(m.astype(np.uint8) * 255).resize((hw, hh), Image.BILINEAR)) > 127
    full = small(unbits(req["mask"], hw, hh)); filled = small(unbits(req["filled"], hw, hh)) if req.get("filled") else None
    t0 = time.time(); d = req.get("dir") or frames_dir(layers, count, jw, jh); t1 = time.time()
    while not LOCK.acquire(timeout=5):   # (waiting for another clip's job: a line now and then, so the asker knows it is alive)
        if not live(): emit({"stopped": True, "why": "newer"}); return
        emit({"wait": True})
    done = 0
    try:
        with torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16, enabled=DEVICE == "cuda"):
            if not live(): emit({"stopped": True, "why": "newer"}); return
            whole = None; more = req.get("more", []); groups = {}; thing = None; covers = None; fallback = 0
            split = lambda m: pieces_of(m) if os.environ.get("SAM_PIECES", "1") != "0" else [m]
            if not req.get("box") and not more and req.get("thing", True) and full.any():   # (Dec 5) the real thing(s) he meant, see things_of
                img = np.array(Image.open(os.path.join(d, f"{own:05d}.jpg")).convert("RGB"))
                thing, covers, fallback = things_of(img, full, split(full))
            st = P.init_state(video_path=d, offload_video_to_cpu=True, offload_state_to_cpu=False, async_loading_frames=DEVICE == "cuda")   # (Dec 5: the pictures on the card took ~6 GB on a 466-picture clip and the card ran out of memory - kept in normal memory)   # (card: Meta starts on his picture while the rest load)
            if DEVICE == "cuda": st["_clip"] = os.path.basename(d); feats_for(st["_clip"])   # (what was read before is used, and kept)
            if req.get("box"):   # (Dec 4, Arthur's scooter: thin black lines are a weak hint; a box round the thing is Meta's best kind of hint)
                P.add_new_points_or_box(st, frame_idx=own, obj_id=1, box=np.array([float(v) * jw / hw for v in req["box"]], dtype=np.float32)); groups["mask"] = [1]
            else:
                ps = thing if thing is not None else [full] if more else split(full)   # (Dec 5: Meta follows the things, not his paint)
                for j, q in enumerate(ps): P.add_new_mask(st, frame_idx=own, obj_id=j + 1, mask=q)
                groups["mask"] = list(range(1, len(ps) + 1))
            for extra in more:   # (his corrections on other pictures: facts, not hints)
                P.add_new_mask(st, frame_idx=int(extra["picture"]), obj_id=1, mask=small(unbits(extra, hw, hh)))
            # (Dec 5, measured: following next-door things as own objects kept a touching hat black, but made Meta 40-150% slower - over a
            # penny on long clips - and took pixels from the scooter (11 grey frames). OFF until a cheaper way: SAM_NEIGHBOURS=1 turns it on.)
            if thing is not None and os.environ.get("SAM_NEIGHBOURS", "1") == "1":
                nb = neighbours_of(np.array(Image.open(os.path.join(d, f"{own:05d}.jpg")).convert("RGB")), thing, max(1, round(max(jw, jh) / (SIZE // 4))))
                for j, q in enumerate(nb): P.add_new_mask(st, frame_idx=own, obj_id=61 + j, mask=q)
                if nb: groups["other"] = list(range(61, 61 + len(nb)))
            for name, base_id, m in (("filled", 41, None if thing is not None else filled),):   # (Dec 5: "whole" is gone - the thing IS what is followed)
                if m is None: continue
                ps = split(m)
                for j, q in enumerate(ps): P.add_new_mask(st, frame_idx=own, obj_id=base_id + j, mask=q)
                groups[name] = list(range(base_id, base_id + len(ps)))
            emit({"grid": SIZE // 4, "of": count, "groups": list(groups), "frames_s": round(t1 - t0, 1),
                  **({"thing": pack(big(np.any(thing, 0))), "covers": round(covers, 3), "fallback": fallback} if thing is not None else {})})
            idx = {name: [st["obj_id_to_idx"][i] for i in ids] for name, ids in groups.items()}
            # (Dec 4) Meta's own "is the thing on this picture?" score, per picture and per object group (the app drops pictures where it is unsure)
            def score(k, ixs):
                v = -99.0
                for i in ixs:
                    o = st["output_dict_per_obj"][i]; o = o["cond_frame_outputs"].get(k) or o["non_cond_frame_outputs"].get(k)
                    if o is not None and "object_score_logits" in o: v = max(v, round(float(o["object_score_logits"].max()), 2))
                return v
            oix = idx.get("other", [])
            def mine(lg, ixs):   # (Dec 5) a pixel his thing and a next-door thing both claim goes to the one Meta is surer of
                a = lg[ixs, 0].max(0).values
                if oix and ixs is not oix: a = torch.where(a >= lg[oix, 0].max(0).values, a, torch.full_like(a, -1.0))
                return (a > 0).cpu().numpy()
            t2 = time.time(); sent = set(); found, keep = set(), {}; READ_S[0] = 0.0; READ_S[1] = 0
            mids = groups.get("mask", [])
            def note(k, logits):   # (Dec 5) per picture: is the thing there (Meta's own score > 0), and its masks, kept small, for the second look
                ixs = idx.get("mask", [])
                if not ixs: return
                m = (logits[ixs, 0] > 0).cpu().numpy()
                if m.any() and score(k, ixs) > 0: found.add(k); keep[k] = (m.shape, np.packbits(m.ravel()))
            for start, n, rev in order_of(own, count, req.get("order", "chunks")):
                if stop and stop(): raise Stopped()
                for k, ids, logits in P.propagate_in_video(st, start_frame_idx=start, max_frame_num_to_track=n, reverse=rev):
                    if not live(): raise Stopped()
                    if int(k) in sent: continue
                    sent.add(int(k)); done += 1
                    lg = logits if (jw, jh) == (hw, hh) else torch.nn.functional.interpolate(logits.float(), size=(hh, hw), mode="bilinear", align_corners=False)
                    on = (lg[:, 0] > 0).cpu().numpy(); line = {"k": int(k)}
                    for name, ixs in idx.items():
                        line[name] = pack(mine(lg, ixs)); line[name + "_score"] = score(int(k), ixs)   # (all the pieces of one thing together)
                    line["s"] = round((time.time() - t2) / done, 3); emit(line); note(int(k), logits)
                    if not live(): raise Stopped()
            # (Dec 5, Arthur: "The only time there's a grey frame is if that thing clearly left. When that thing is gone, Meta has to know it."
            # His robot knee was "gone" on 100-105 and the apple head on 147-155 while plainly seen: Meta lost it going away from his picture
            # and only found it again much later.) THE SECOND LOOK, from the other end: every stretch called gone that has a found picture on
            # its far side is looked at again FROM that picture, towards his. A thing that truly left (a scene cut) stays gone; one that is
            # still there is found. Same job, a few seconds.
            if mids and found and not more:
                runs, k = [], 0
                while k < count:
                    if k in found: k += 1; continue
                    s0 = k
                    while k < count and k not in found: k += 1
                    runs.append((s0, k - 1))
                for s0, e0 in runs:
                    if stop and stop(): raise Stopped()
                    f, rev = (s0 - 1, False) if e0 < own else (e0 + 1, True) if s0 > own else (None, False)
                    if f is None or f < 0 or f >= count or f not in keep: continue
                    shape, bits = keep[f]; ms = np.unpackbits(bits)[: int(np.prod(shape))].reshape(shape).astype(bool)
                    for j, oid in enumerate(mids): P.add_new_mask(st, frame_idx=f, obj_id=oid, mask=ms[j])
                    got = 0
                    for k2, ids, logits in P.propagate_in_video(st, start_frame_idx=f, max_frame_num_to_track=e0 - s0 + 1, reverse=rev):
                        if not live(): raise Stopped()
                        k2 = int(k2)
                        if not (s0 <= k2 <= e0): continue
                        lg = logits if (jw, jh) == (hw, hh) else torch.nn.functional.interpolate(logits.float(), size=(hh, hw), mode="bilinear", align_corners=False)
                        on = (lg[:, 0] > 0).cpu().numpy(); line = {"k": k2, "again": True}
                        for name, ixs in idx.items(): line[name] = pack(mine(lg, ixs)); line[name + "_score"] = score(k2, ixs)
                        emit(line); note(k2, logits); got += k2 in found
                    print(f"second look from picture {f} over {s0}-{e0}: found on {got}", flush=True)
            print(f"split: reading pictures {READ_S[0]:.1f} s ({READ_S[1]} reads), following {time.time() - t2 - READ_S[0]:.1f} s", flush=True)
            emit({"done": True, "frames_s": round(t1 - t0, 1), "track_s": round(time.time() - t2, 1), "read_s": round(READ_S[0], 1), "reads": READ_S[1]})
    except Stopped:
        print(f"stopped job {job} ({os.path.basename(os.path.dirname(clip))}) after {done} pictures: {NEWEST.get(clip, 'nobody')} wins", flush=True)
        w = NEWEST.get(clip, "cancelled"); emit({"stopped": True, "why": w if w in ("cancelled", "gone") else "newer"})
    finally:
        try: P.reset_state(st)
        except Exception: pass
        LOCK.release()
        if NEWEST.get(clip) == job: NEWEST.pop(clip, None)

# (Dec 5) THE MAC'S HALF when Meta runs on the rented card: pictures made here once per clip version and sent once (Modal volume
# "diamond-sam-frames", folder = the same key as the cache here); the card streams its lines back; "newest wins" and "stop" still work:
# the Mac stops reading at once and writes "stop" for the card, which ends within 16 pictures (no card time paid for an old ask).
SENT, SENDING = set(), {}
def remote():
    import modal
    if "cls" not in SENT_STATE:
        SENT_STATE["vol"] = modal.Volume.from_name("diamond-sam-frames", create_if_missing=True)
        SENT_STATE["stops"] = modal.Dict.from_name("diamond-sam-stops", create_if_missing=True)
        SENT_STATE["cls"] = modal.Cls.from_name(REMOTE, "Tracker")
    return SENT_STATE
SENT_STATE = {}

def send_frames(d):
    key = os.path.basename(d); R = remote()
    lk = SENDING.setdefault(key, threading.Lock())
    with lk:
        if key in SENT: return key, 0.0
        t = time.time()
        try: have = {e.path.split("/")[-1] for e in R["vol"].listdir("/")}
        except Exception: have = set()
        if key + ".tar" not in have:   # (one bundle per clip: the card reads one file, not 200 - reading them one by one took 30 s)
            import tarfile; tp = d + ".tar"
            with tarfile.open(tp, "w") as tf:
                for n in sorted(os.listdir(d)): tf.add(os.path.join(d, n), arcname=n)
            with R["vol"].batch_upload(force=True) as b: b.put_file(tp, f"/{key}.tar")
            os.remove(tp)
        SENT.add(key); return key, round(time.time() - t, 1)

LAST_USE = [0.0]
RUNNING = [0]; PINGED = [0.0]; AWAKE_TODAY = {"day": "", "s": 0.0}
PREPARED = {"key": None, "count": 0}
def alive():
    """(Dec 5, Fable FABLE_REVIEW_MF_FAST_DEC5.md) the page says "he is active in Multi-Frame" every few seconds: the card gets a short ping, at
    most every 8 s and never while a job runs, so it does not fall asleep between his marks (asleep = 7-35 s waiting for a free card).
    Off unless SAM_AWAKE=1. A daily cap (SAM_AWAKE_CAP_S, default 2 h) - after it, the card may sleep again."""
    if not REMOTE or os.environ.get("SAM_AWAKE") != "1": return {"ok": True, "awake": False}
    now = time.time(); day = time.strftime("%Y-%m-%d")
    if AWAKE_TODAY["day"] != day: AWAKE_TODAY.update(day=day, s=0.0)
    if RUNNING[0] or now - PINGED[0] < 8: return {"ok": True, "awake": True}
    if AWAKE_TODAY["s"] > float(os.environ.get("SAM_AWAKE_CAP_S", "7200")): return {"ok": True, "awake": False, "cap": True}
    AWAKE_TODAY["s"] += min(20.0, now - PINGED[0]) if PINGED[0] else 20.0
    PINGED[0] = now
    try: remote()["cls"]().ping.spawn(PREPARED["key"], PREPARED["count"], int(req_at[0]))
    except Exception as e: print("could not wake the card:", str(e)[:200], flush=True)
    return {"ok": True, "awake": True}
req_at = [0]
def track_remote(req, emit):
    layers, count, hw, hh = req["layers"], int(req["count"]), int(req["hw"]), int(req["hh"])
    clip, job = req.get("clip") or layers, req.get("job") or os.urandom(6).hex()
    NEWEST[clip] = job; live = lambda: NEWEST.get(clip) == job
    jw = min(hw, JPG); jh = round(hh * jw / hw); t0 = time.time()
    key, up = send_frames(frames_dir(layers, count, jw, jh)); t1 = time.time()
    if not live(): emit({"stopped": True, "why": "newer"}); return
    LAST_USE[0] = time.time(); RUNNING[0] += 1; R = remote(); gen = R["cls"]().track.remote_gen({**{k: v for k, v in req.items() if k != "stream"}, "job": job, "dir": key})
    done, t2, first = 0, time.time(), None
    try:
        for line in (l for b in gen for l in (b if isinstance(b, list) else [b])):   # (the card sends small batches)
            if first is None: first = round(time.time() - t2, 1)
            if "done" in line: print(f"card job: pictures ready+sent {round(t1 - t0, 1)} s, first line {first} s (waking), all {round(time.time() - t2, 1)} s, {done} pictures", flush=True)
            if not live(): raise Stopped()
            if "grid" in line or "done" in line: line["frames_s"] = round(t1 - t0, 1)
            if "grid" in line: line["upload_s"] = up
            if "k" in line: done += 1
            emit(line)
    except Stopped:
        try: R["stops"].put(job, True)
        except Exception: pass
        print(f"stopped job {job} ({os.path.basename(os.path.dirname(clip))}) after {done} pictures: {NEWEST.get(clip, 'nobody')} wins", flush=True)
        w = NEWEST.get(clip, "cancelled"); emit({"stopped": True, "why": w if w in ("cancelled", "gone") else "newer"})
    finally:
        RUNNING[0] -= 1
        try: gen.close()
        except Exception: pass
        if NEWEST.get(clip) == job: NEWEST.pop(clip, None)

def track_once(req):
    """(the old way, one answer at the end - for an app copy that does not read the stream yet)"""
    out, scores, res = {}, {}, {}
    def emit(line):
        if "grid" in line and "whole" in line and req.get("whole"): res["whole"] = line["whole"]
        if "k" in line:
            g = "whole" if req.get("whole") and "whole" in line else "mask"
            if line[g]: out[str(line["k"])] = line[g]
            scores[str(line["k"])] = line[g + "_score"]
        if "done" in line: res.update(frames_s=line["frames_s"], track_s=line["track_s"])
        if "stopped" in line: res["error"] = "stopped: a newer job for this clip"
    track({**req, "whole": bool(req.get("whole"))}, emit)
    if "error" in res: raise RuntimeError(res["error"])
    return {"masks": out, "scores": scores, **res}

def prepare(req):
    """(read ahead, when Multi-Frame is turned on) the clip's pictures made ready, so his first change does not wait for them"""
    print(f"prepare {os.path.basename(os.path.dirname(req['layers']))}", flush=True)
    hw, hh = int(req["hw"]), int(req["hh"]); jw = min(hw, JPG); jh = round(hh * jw / hw); t = time.time()
    d = frames_dir(req["layers"], int(req["count"]), jw, jh)
    if REMOTE:   # (Dec 5) send the pictures to the card now, so his first mark does not wait for them
        k, _ = send_frames(d); PREPARED.update(key=k, count=int(req["count"]))
        # (and, when the card has not worked in the last minute - it is asleep - wake it and hold it 20 s, so his first mark starts at once.
        # Not after every new version: then it was just used. About 0.5 cent once per Multi-Frame session.)
        # (Dec 5, measured in the app: holding the card awake made his first mark wait 46 s instead of ~10 - Modal started a second card for it.
        # Off: SAM_WAKE=1 turns it back on.)
        if os.environ.get("SAM_WAKE") == "1" and time.time() - LAST_USE[0] > 60:
            LAST_USE[0] = time.time()
            try: remote()["cls"]().ping.spawn(hold=20); print("woke the card for his first mark (held 20 s)", flush=True)
            except Exception as e: print("could not wake the card:", str(e)[:200], flush=True)
    return {"ok": True, "s": round(time.time() - t, 1)}

class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def reply(self, code, res):
        data = json.dumps(res).encode(); self.send_response(code); self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data))); self.send_header("Connection", "close"); self.end_headers(); self.wfile.write(data)
    def do_GET(self):
        self.reply(200, {"ok": True})
    def do_POST(self):
        try: body = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
        except Exception as e: return self.reply(400, {"error": str(e)[:300]})
        if self.path == "/alive":   # (Dec 5, Fable's speed design) he is working in Multi-Frame: keep the card awake (a ping, never a held job)
            return self.reply(200, alive())
        if self.path == "/cancel":   # (the asker is gone: its clip's job stops at its next picture)
            c = body.get("clip") or body.get("layers"); job = body.get("job")
            if c in NEWEST and (not job or NEWEST[c] == job): NEWEST[c] = "cancelled"
            return self.reply(200, {"ok": True})
        if self.path == "/prepare" or not body.get("stream"):
            try: return self.reply(200, prepare(body) if self.path == "/prepare" else track_once(body))
            except Exception as e: return self.reply(500, {"error": str(e)[:300]})
        # (streamed: the headers go at once - Node's 300 s "no answer yet" give-up can never hit - then one line per picture)
        self.send_response(200); self.send_header("Content-Type", "application/x-ndjson"); self.send_header("Transfer-Encoding", "chunked")
        self.send_header("Connection", "close"); self.end_headers()
        def emit(line):
            data = (json.dumps(line) + "\n").encode()
            try: self.wfile.write(b"%x\r\n%s\r\n" % (len(data), data)); self.wfile.flush()
            except Exception:   # (the asker hung up: the job stops)
                c = body.get("clip") or body.get("layers")
                if NEWEST.get(c) == body.get("job"): NEWEST[c] = "gone"
                raise Stopped()
        try: track(body, emit)
        except Stopped: pass
        except Exception as e:
            try: emit({"error": str(e)[:300]})
            except Stopped: pass
        try: self.wfile.write(b"0\r\n\r\n"); self.wfile.flush()
        except Exception: pass
    def log_message(self, *a): pass

if __name__ == "__main__":
    if not REMOTE: load_model()
    print(f"sam tracker on 127.0.0.1:{PORT}, model {MODEL}, " + (f"on the rented card ({REMOTE}, its size is set in modal_app.py)" if REMOTE else f"size {SIZE}, on this Mac"), flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
