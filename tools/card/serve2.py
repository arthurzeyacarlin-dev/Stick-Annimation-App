# (Dec 6, Arthur 08:09: "Meta always tracks the thing that needs to be changed ... Don't build something bad for Meta. You gotta be
# building in the strong suit of Meta ... no friction.")   THE ONE PATH (docs/FABLE_AUDIT_MF_FULL_DEC6.md, Part 3 and 5).
#   PICK    Meta's own answers to his stroke on his picture, as levels. Default = Meta's SUREST answer that holds his stroke.
#   FOLLOW  ONE Meta video run from his picture, both ways, of that one whole mask. Meta's own same-size, same-shape things on his picture
#           (twins) are in the SAME run as rivals: a pixel belongs to only one of them (Meta's own non-overlapping rule, applied before each
#           picture is put into Meta's memory). There or gone = Meta's own object score. Nothing else decides.
#   FIX     a box / loop / paint / rub on any picture is a FACT: Meta's box answer there is put into the same run as a fixed picture and the
#           clip is followed again from it. Never refused.
# Whole / part and in front / behind are made in the app AFTER this (partInThing.ts, throughLines.ts): they never change what Meta follows.
# Same request and reply lines as serve.py (samTrack.ts reads them). The pictures, the read-ahead and the door are serve.py's own.
import os, sys, time, json, hashlib, fcntl, contextlib
import numpy as np, torch
from PIL import Image
import serve as S
from serve import pack, unbits, _pool, _spread, Stopped

FLOCK = os.environ.get("SAM_FLOCK", "")        # (this Mac, 8 GB: one Meta job at a time across every process that names the same file)
DISK = os.environ.get("SAM_FEATS_DISK", "")    # (this Mac only: what Meta read of a picture is kept on disk, so a second run does not read it again)
TWINS = int(os.environ.get("SAM_TWINS", "3"))  # at most this many rivals (each one costs Meta time on every picture)
CHUNK = 16
SAME = 0.8   # two answers of Meta are "one and the same answer" from here up (overlap in the pick, size from one picture to the next)
LEVEL = os.environ.get("SAM_LEVEL", "1") != "0"   # (same_level; 0 = off, for the exam to compare)
ALIKE = float(os.environ.get("SAM_ALIKE", "0.75"))
SNAP = os.environ.get("SAM_SNAP", "0") == "1"   # (his thing exact by colour: thing_of on his picture, snap_to on every other)
AGREE = os.environ.get("SAM_AGREE", "0") == "1"
SURE = float(os.environ.get("SAM_SURE", "0"))   # (0 = off. 0.8: a bigger answer is only followed in the pick's place when Meta is this sure it is a thing - the exam, 401 strokes: 0.95+ right 71%, under 0.80 right 8%.
# OFF: measured Dec 6 on Arthur's boxing clip from picture 50 - the glove itself is then followed and the forearm leak is gone, but with no twin
# visible on picture 50 Meta went over to the other glove on pictures 0-49. It may only go on together with a rival found off his picture.)
RIVAL = os.environ.get("SAM_RIVAL", "0") == "1"   # (no twin on his picture: looked for on the pictures near it - rivals_off)
LOOP = os.environ.get("SAM_LOOP", "0") == "1"     # (a loop round ANOTHER thing: the whole clip is followed again from it, the old thing is its rival - another())
LOOP_CAP = float(os.environ.get("SAM_LOOP_CAP", "0"))   # (card seconds one such loop may take; 0 = no cap)
class Capped(Exception): pass
ONE = os.environ.get("SAM_ONE", "0") == "1"       # (his paint lies on two things at once: nothing is followed, he is told "one edit at a time" - two_of)
SPLIT = os.environ.get("SAM_SPLIT", "0") == "1"   # (a pick joined to more of its own ink: followed ITSELF, with the rest as its rival - see track_here. A request may say "split")
THIN = os.environ.get("SAM_THIN", "0") == "1"   # (a thing that has no line sticking out of it on his picture: no line sticking out of it on any other - lines_off)
NEXT_DISK = [""]
STATE = {}   # the one run kept between two asks of the same thing: his next drag is added to the SAME run

@contextlib.contextmanager
def one_job():
    if not FLOCK: yield; return
    with open(FLOCK, "a") as f:
        fcntl.flock(f, fcntl.LOCK_EX)
        try: yield
        finally: fcntl.flock(f, fcntl.LOCK_UN)

class Lazy:
    """the clip's pictures read one at a time when Meta asks (on this Mac all of them at once do not fit in memory)"""
    def __init__(self, d, size):
        self.paths = [os.path.join(d, n) for n in sorted(os.listdir(d)) if n.endswith(".jpg")]; self.size = size
        self.mean = torch.tensor((0.485, 0.456, 0.406))[:, None, None]; self.std = torch.tensor((0.229, 0.224, 0.225))[:, None, None]
    def __len__(self): return len(self.paths)
    def __getitem__(self, i):
        from sam2.utils.misc import _load_img_as_tensor
        img, _, _ = _load_img_as_tensor(self.paths[i], self.size); return (img - self.mean) / self.std

def load_model():
    S.load_model(); P = S.P
    P.add_all_frames_to_correct_as_cond = True   # (Meta's own switch) his correction on a picture is a fixed picture, like his own
    if S.DEVICE == "cpu":
        import sam2.sam2_video_predictor as vp
        def lazy(video_path, image_size, **kw): L = Lazy(video_path, image_size); w, h = Image.open(L.paths[0]).size; return L, h, w
        vp.load_video_frames = lazy
    if DISK:
        _g = P._get_image_feature
        def disk_feature(inference_state, frame_idx, batch_size, _g=_g):
            st, k, bs = inference_state, frame_idx, batch_size; dd = st.get("_disk") or NEXT_DISK[0]; had = k in st["cached_features"]
            if dd and not had and os.path.exists(os.path.join(dd, f"{k:05d}.pt")):
                if "_pos" not in st: st["_pos"] = torch.load(os.path.join(dd, "pos.pt"))
                st["cached_features"] = {k: (torch.zeros(1, 3, 1, 1), {"backbone_fpn": [t.float() for t in torch.load(os.path.join(dd, f"{k:05d}.pt"))], "vision_pos_enc": st["_pos"]})}; had = True
            out = _g(st, k, bs)
            if dd and not had:
                bo = st["cached_features"][k][1]; os.makedirs(dd, exist_ok=True)
                if not os.path.exists(os.path.join(dd, "pos.pt")): torch.save([t.clone() for t in bo["vision_pos_enc"]], os.path.join(dd, "pos.pt"))
                torch.save([t.half() for t in bo["backbone_fpn"]], os.path.join(dd, f"{k:05d}.pt"))
            return out
        P._get_image_feature = disk_feature

def see(st, k):
    """Meta's single-picture model, set on picture k from what the video model already read of it (no picture is read twice) -> that reading"""
    P, IP = S.P, S.IP; P._get_image_feature(st, k, 1); bo = st["cached_features"][k][1]
    _, vf, _, _ = P._prepare_backbone_features(bo)
    if P.directly_add_no_mem_embed: vf[-1] = vf[-1] + P.no_mem_embed
    feats = [f.permute(1, 2, 0).view(1, -1, *fs) for f, fs in zip(vf[::-1], IP._bb_feat_sizes[::-1])][::-1]
    IP.reset_predictor(); IP._features = {"image_embed": feats[-1], "high_res_feats": feats[:-1]}; IP._is_image_set = True; IP._orig_hw = [(st["video_height"], st["video_width"])]
    return bo

def iou(a, b): u = int((a | b).sum()); return int((a & b).sum()) / u if u else 1.0

def levels(st, k, stroke, img):
    """PICK. Meta's own answers to his stroke on picture k (clicks spread over it, one click in its middle, the box round it; three answers
    each), those that hold his stroke, the same answer once -> ([(mask, how sure Meta is)] small to big, the index of the default, fallback)
    - Only his paint ON INK says which thing: a fast colouring-in spills onto the paper round the thing, and paper never decides (the paper is
      the picture's commonest colour). All of it on paper: then the paper is what he means, and all his paint counts.
    - (Tried and taken out, measured Dec 6 on the exam's 99 batch strokes: asking Meta also zoomed in on his stroke. Meta's surest answer was
      the key's thing on 27 of 99 without it and 27 of 99 with it - no gain.)"""
    IP = S.IP; H, W = stroke.shape; grain = max(1, round(max(W, H) / (S.SIZE // 4)))
    his = inked(stroke, img); n = int(his.sum()); C = []
    see(st, k); ys, xs = np.nonzero(his); pts = _spread(ys, xs, 7)
    for a in ([dict(point_coords=pts[1:], point_labels=np.ones(len(pts) - 1))] if len(pts) > 1 else []) + [dict(point_coords=pts[:1], point_labels=np.ones(1)), dict(box=np.array([xs.min(), ys.min(), xs.max(), ys.max()], np.float32))]:
        ms, sc, _ = IP.predict(multimask_output=True, **a)
        for m, v in zip(ms, sc):
            m = m > 0; c = int(m.sum())
            if c and c < 0.5 * m.size and (his & _pool(m, grain)).sum() >= 0.9 * n: C.append((m, float(v)))
    C.sort(key=lambda c: -c[1]); out = []; votes = []
    for m, v in C:
        j = next((j for j, (o, _) in enumerate(out) if iou(m, o) >= SAME), None)
        if j is None: out.append((m, v)); votes.append(1)
        else: votes[j] += 1
    if not out: return [(stroke, 0.0)], 0, 1   # (Meta gives no thing there - a hair-thin line: his own stroke is the thing, and is shown as such)
    # (the default: the surest. SAM_AGREE=1: the answer most of Meta's asks agree on, then the surest - the exam, 178 fair strokes: right at once 71.9%
    # against 69.1%; but on Arthur's spin clip it takes head and body (13840 px) where the surest is the head (7903 px, his proof 118 of 118): off)
    order = sorted(range(len(out)), key=lambda i: int(out[i][0].sum())); best = max(order, key=lambda i: (votes[i] if AGREE else 0, out[i][1]))
    return [out[i] for i in order], order.index(best), 0

def two_of(st, k, stroke, img, lv, fb):
    """ONE EDIT AT A TIME. His paint (on ink) lies in two or more separate pieces (apart at Meta's grain, each 15% of the paint or more), Meta
    has NO answer it is sure of (0.5: more likely a thing than not) that holds all of it, and every piece has an answer of its own that Meta
    is sure of and that does not hold half of any other piece: he painted two things in one go. Judged by Meta's own answers only.
    One thing painted in two strokes (two stripes of a shirt Meta knows as a thing) has a sure answer that holds both: not this."""
    his = inked(stroke, img); n = int(his.sum()); H, W = his.shape; grain = max(1, round(max(W, H) / (S.SIZE // 4)))
    if n < 8 or (not fb and max(q for _, q in lv) >= 0.5): return False
    lab = parts(_pool(his, grain)); ids, cnt = np.unique(lab[his], return_counts=True); ps = [his & (lab == i) for i, c in zip(ids, cnt) if c >= 0.15 * n]
    if len(ps) < 2: return False
    see(st, k)
    for p in ps:
        ys, xs = np.nonzero(p); pts = _spread(ys, xs, 7); best = 0.0
        for a in ([dict(point_coords=pts[1:], point_labels=np.ones(len(pts) - 1))] if len(pts) > 1 else []) + [dict(point_coords=pts[:1], point_labels=np.ones(1)), dict(box=np.array([xs.min(), ys.min(), xs.max(), ys.max()], np.float32))]:
            ms, sc, _ = S.IP.predict(multimask_output=True, **a)
            for m, v in zip(ms, sc):
                m = _pool(m > 0, grain)
                if (m.sum() < 0.5 * m.size and (p & m).sum() >= 0.9 * p.sum() and all((o & m).sum() < 0.5 * o.sum() for o in ps if o is not p)): best = max(best, float(v))
        if best < 0.5: return False
    return True
def joined_up(rt, dn):
    """numbers the parts of a picture that hang together: rt[y, x] = pixel (y, x) is joined to its right neighbour, dn[y, x] = to the one below.
    (Runs along each row first, then the runs joined downwards: a few thousand joins, not a walk over every pixel.)"""
    H, W = dn.shape[0] + 1, dn.shape[1]; cutx = np.ones((H, W), bool); cutx[:, 1:] = ~rt; run = np.cumsum(cutx.ravel()).reshape(H, W) - 1
    pairs = np.unique(np.stack([run[:-1][dn], run[1:][dn]], 1), axis=0); par = np.arange(run.max() + 1)
    while len(pairs):   # (every run takes the smallest number among the runs it is joined to, until nothing changes)
        a, b = par[pairs[:, 0]], par[pairs[:, 1]]; lo = np.minimum(a, b); n = par.copy(); np.minimum.at(n, a, lo); np.minimum.at(n, b, lo); np.minimum.at(n, pairs[:, 0], lo); np.minimum.at(n, pairs[:, 1], lo)
        for _ in range(8): n = n[n]
        if (n == par).all(): break
        par = n
    return np.unique(par[run], return_inverse=True)[1].reshape(H, W)
def pieces(img):
    """the picture's flat-colour pieces: every pixel's piece number; neighbours are one piece when no colour of theirs differs by more than one step (16)"""
    c = img.astype(np.int16); return joined_up(np.abs(c[:, 1:] - c[:, :-1]).max(2) <= 16, np.abs(c[1:] - c[:-1]).max(2) <= 16)
def parts(m):
    """the separate parts of a mask (and of what is not the mask), numbered"""
    return joined_up(m[:, 1:] == m[:, :-1], m[1:] == m[:-1])
def flat(img, g):
    """the FILLS of a (window of a) picture: the parts of its flat-colour pieces that are at least half Meta's grain wide (what is narrower is a
    line or a soft edge pixel; a black glove on its black arm line is a fill of its own, the line is not). -> fid (fill number per pixel, valid
    where wide), wide, wa (pixels per fill), col (its colour), edge (it runs out of the window: its true size is not known)"""
    lab = pieces(img); r = max(1, g // 2); k = 2 * r + 1; t = torch.from_numpy(lab)[None, None].float(); F = torch.nn.functional
    core = (F.max_pool2d(t, k, 1, r) == t) & (-F.max_pool2d(-t, k, 1, r) == t)   # (the whole k x k window round the pixel is this piece)
    core[..., :r, :] = core[..., -r:, :] = core[..., :, :r] = core[..., :, -r:] = False
    wide = (F.max_pool2d(torch.where(core, t, torch.full_like(t, -1.0)), k, 1, r) == t)[0, 0].numpy()
    fid = joined_up((lab[:, 1:] == lab[:, :-1]) & wide[:, 1:] & wide[:, :-1], (lab[1:] == lab[:-1]) & wide[1:] & wide[:-1])
    n = int(fid.max()) + 1; wa = np.bincount(fid[wide], minlength=n); f = img.astype(np.float64)
    col = np.stack([np.bincount(fid[wide], weights=f[..., c][wide], minlength=n) for c in range(3)], 1) / np.maximum(1, wa)[:, None]
    edge = np.zeros(n, bool); b = np.zeros(wide.shape, bool); b[0] = b[-1] = b[:, 0] = b[:, -1] = True; edge[fid[wide & b]] = True
    return fid, wide, wa, col, edge
def like(col, pal):
    """per fill: is its colour one of the colours in pal (no channel further than one step, 16)"""
    return (np.abs(col[:, None, :] - np.asarray(pal, np.float64).reshape(-1, 3)[None]).max(2) <= 16).any(1) if len(pal) else np.zeros(len(col), bool)
def window(M, pad):
    ys, xs = np.nonzero(M); H, W = M.shape; return max(0, ys.min() - pad), min(H, ys.max() + 1 + pad), max(0, xs.min() - pad), min(W, xs.max() + 1 + pad)
def edged(im, fid, wide, wa, col, edge, m, chosen, g, lines, ours=None):
    """the thing from its chosen fills (one that runs out of the window: only where Meta has it); ours (fills of the thing's colours): and
    Meta's pixels on those (the thing lies on something of its own colour - a black glove before a black body: colour cannot cut there,
    Meta's own edge stands); with the narrow pixels that are its own:
    - the pixels right at its fills' edge, and Meta's narrow pixels BETWEEN its fills (the seams of a ball);
    - lines = True (the thing has line-drawn parts): Meta's narrow pixels that hang on to its fills through Meta's narrow pixels (a limb is
      never cut off its body). lines = False (a thing with no thin part): no line that sticks out of it is the thing (the arm a glove sits on);
    - last the soft rim: an edge pixel that is no fill and whose colour is nearer to the left-out fill beside it than to the thing's pixels
      behind it is the paper showing through, not the thing (at most one grain comes off)."""
    F = torch.nn.functional; K = wide & chosen[fid] & (~edge[fid] | m)
    if ours is not None: K = K | (wide & m & ours[fid])
    drop = wide & ~K; narrow = ~wide
    hug = narrow & (_pool(K, 1) | (m & ~_pool(~_pool(K, g), g)))
    if lines:
        c = parts(K | (m & narrow)); has = np.zeros(int(c.max()) + 1, bool); has[c[K]] = True; hug = hug | (m & narrow & has[c])
    out = K | hug
    if drop.any():
        near = torch.where(torch.from_numpy(drop), torch.from_numpy(fid).float(), torch.full(fid.shape, -1.0))[None, None]; beside = F.max_pool2d(near, 3, 1, 1)[0, 0].numpy().astype(np.int64)
        for _ in range(g):
            o = torch.from_numpy(out)[None, None].float(); rim = out & ~K & (F.max_pool2d(1 - o, 3, 1, 1)[0, 0].numpy() > 0); inn = out & ~rim
            cnt = F.avg_pool2d(torch.from_numpy(inn)[None, None].float(), 3, 1, 1)[0, 0].numpy()
            A = np.stack([F.avg_pool2d(torch.from_numpy(im[..., c] * inn)[None, None], 3, 1, 1)[0, 0].numpy() for c in range(3)], 2) / np.maximum(cnt, 1e-6)[..., None]
            off = rim & (beside >= 0) & (cnt > 0) & (np.abs(im - col[np.maximum(beside, 0)]).sum(2) < np.abs(im - A).sum(2))
            if not off.any(): break
            out = out & ~off
    return out
def thing_of(img, M, his, part=None):
    """HIS THING ON HIS PICTURE, exact by colour (our clips are flat cartoons: the true edge is the colour edge). M = Meta's chosen answer, his =
    his paint on ink. -> (the thing, the thing as a WHOLE for Meta to follow, its palette = the colours of its fills, what was done, compact)
    - whole: the fills Meta has half of or more, and the fill most of his paint lies on;
    - a part (he painted half or more of some fills, kept his paint to them, and they are not nearly all of it - 85%; part = False: never,
      True: whenever he painted one): those fills and Meta's other fills of their colours. Meta still follows the whole; every picture is cut to
      the part's colours;
    - a fill fully enclosed by the whole thing belongs to it (the panels between a ball's seams when Meta answered with the seams) unless its
      colour also lies right outside the thing (then it is seen THROUGH the thing: the wall behind a hoop);
    - compact: the thing has no thin part (without Meta's lines it is still the same thing, 0.9 of it) - then no line is ever part of it;
    - no fill at all (a thing drawn in lines only): Meta's answer as it is, no palette - colour cannot tell it from the ink it touches."""
    if not M.any(): return M, M, [], "nothing", False
    H, W = M.shape; g = max(1, round(max(W, H) / (S.SIZE // 4))); y0, y1, x0, x1 = window(M | his, 2 * g + 2); m = M[y0:y1, x0:x1]; hs = his[y0:y1, x0:x1]; im = img[y0:y1, x0:x1].astype(np.float32)
    fid, wide, wa, col, edge = flat(img[y0:y1, x0:x1], g); n = len(wa); got = np.bincount(fid[wide & m], minlength=n); hp = np.bincount(fid[wide & hs], minlength=n)
    isin = (got * 2 >= wa) & (wa > 0); whole = isin.copy()
    if hp.max() > 0 and not edge[hp.argmax()]: whole[hp.argmax()] = True
    def full(mask):
        R = np.zeros_like(M); R[y0:y1, x0:x1] = mask; return R
    if not whole.any(): return M, M, [], "lines only: Meta's answer as it is", False
    Wm = edged(im, fid, wide, wa, col, edge, m, whole, g, True, like(col, col[whole])); mm = m
    # the fills the whole thing encloses
    c = parts(Wm); rim = np.zeros(int(c.max()) + 1, bool); rim[np.concatenate([c[0], c[-1], c[:, 0], c[:, -1]])] = True; hole = ~Wm & ~rim[c]; added = np.zeros(n, bool)
    if hole.any():
        outside = np.zeros(n, bool); outside[fid[wide & ~Wm & ~hole & _pool(Wm, g + 1)]] = True; hw_ = np.bincount(fid[wide & hole], minlength=n)
        added = (hw_ * 2 >= wa) & (wa > 0) & ~whole & ~like(col, col[outside])
        if added.any(): whole = whole | added; mm = m | hole; Wm = edged(im, fid, wide, wa, col, edge, mm, whole, g, True, like(col, col[whole]))
    Wc = edged(im, fid, wide, wa, col, edge, mm, whole, g, False, like(col, col[whole])); compact = bool(Wc.sum() >= 0.9 * Wm.sum())
    if compact: Wm = Wc
    painted = (hp * 2 >= wa) & (wa > 0) & whole; say = f"whole: {int(whole.sum())} fills" + (f", {int(added.sum())} of them enclosed by it" if added.any() else "") + (", no thin part" if compact else ", with lines")
    if part is not False and painted.any():
        mine = whole & like(col, col[painted])
        if part or (wa[mine].sum() < 0.85 * wa[whole].sum() and hp[mine].sum() >= 0.9 * hp[whole].sum()):
            return full(edged(im, fid, wide, wa, col, edge, m, mine, g, False)), full(Wm), [tuple(x) for x in col[mine]], f"a part: {int(mine.sum())} of its {int(whole.sum())} fills (he painted {int(painted.sum())})", True
    return full(Wm), full(Wm), [tuple(x) for x in col[whole]], say, compact
def others_of(img, pal):
    """the colours of the fills on his picture that are NOT of his thing's colours: what his own picture shows to be something else"""
    H, W = img.shape[:2]; fid, wide, wa, col, edge = flat(img, max(1, round(max(W, H) / (S.SIZE // 4)))); c = col[(wa > 0) & ~like(col, pal)]
    return [tuple(x) for x in np.unique((c // 8).astype(np.int64), axis=0) * 8 + 4] if len(c) else []
def snap_to(img, M, pal, others):
    """Meta's answer M on another picture, with what colour can say for sure taken off: a fill in a colour that on his own picture was something
    else (others) and is none of his thing's colours (pal) is not his thing - the hand on the ball, the other figure it touches. Colour only
    takes away, and only the smaller part (most of Meta's answer in such colours: Meta's answer stands as it is); a colour his picture did not
    show (a blurred picture) says nothing. Meta says WHERE the thing is and whether it is there. What is left in loose crumbs goes too."""
    if not len(pal) or not len(others) or not M.any(): return M
    H, W = M.shape; g = max(1, round(max(W, H) / (S.SIZE // 4))); y0, y1, x0, x1 = window(M, 2 * g + 2); m = M[y0:y1, x0:x1]
    fid, wide, wa, col, edge = flat(img[y0:y1, x0:x1], g); theirs = like(col, others) & ~like(col, pal); off = wide & m & theirs[fid]
    if not off.any() or off.sum() * 2 >= (wide & m).sum(): return M
    left = m & ~off; c = parts(left); has = np.zeros(int(c.max()) + 1, bool); has[c[left & wide]] = True; left = left & has[c]
    R = M.copy(); R[y0:y1, x0:x1] = left; return R
def lines_off(M):
    """Meta's answer without the lines that stick out of it (the arm a glove sits on): its core is what is left of it when everything narrower than
    half Meta's grain is worn away and grown back; a part outside the core that reaches further than one grain from it is a line sticking out
    and comes off; a tip or a bump that ends within the grain stays. -> (the answer without them, how many pixels came off)"""
    if not M.any(): return M, 0
    H, W = M.shape; g = max(1, round(max(W, H) / (S.SIZE // 4))); r = max(1, g // 2); y0, y1, x0, x1 = window(M, g + 2); m = M[y0:y1, x0:x1]
    core = _pool(~_pool(~m, r), r) & m
    if not core.any(): return M, 0
    stick = m & ~_pool(core, 1)
    if not stick.any(): return M, 0
    c = parts(stick); far = np.zeros(int(c.max()) + 1, bool); far[c[stick & ~_pool(core, g)]] = True; off = stick & far[c]
    if not off.any(): return M, 0
    R = M.copy(); R[y0:y1, x0:x1] = m & ~off; return R, int(off.sum())
def palette_of(img, M):
    """the colours of the fills M covers half of or more (his fact says they are the thing)"""
    if not M.any(): return []
    H, W = M.shape; g = max(1, round(max(W, H) / (S.SIZE // 4))); y0, y1, x0, x1 = window(M, 2 * g + 2); fid, wide, wa, col, edge = flat(img[y0:y1, x0:x1], g)
    got = np.bincount(fid[wide & M[y0:y1, x0:x1]], minlength=len(wa)); return [tuple(x) for x in col[(got * 2 >= wa) & (wa > 0)]]
def inked(stroke, img):
    """his paint on ink (the paper is the picture's commonest colour and never decides); all of it on paper: all his paint"""
    q = (img >> 4).astype(np.int32) @ np.array([256, 16, 1]); ink = q != np.bincount(q.ravel()).argmax(); return stroke & ink if (stroke & ink).sum() >= 8 else stroke
def thick(m):
    """a thing's half-thickness at its thickest: how many times it can be worn down by one pixel all round before nothing is left"""
    ys, xs = np.nonzero(m); c = np.pad(m[ys.min():ys.max() + 1, xs.min():xs.max() + 1], 1); n = 0
    while c.any(): c = ~_pool(~c, 1); n += 1
    return n
def joined(img, T, R):
    """is T JOINED to R with no line between them: along at least half of T's own width they touch in T's own unbroken ink (a handle running
    into its head: yes. A glove on its thin arm, a head on its neck line, two things with a line or paper between them: no) and R is of T's ink"""
    q = (img >> 4).astype(np.int32); bins = q[..., 0] * 256 + q[..., 1] * 16 + q[..., 2]; R = R & ~T
    if not T.any() or not R.any(): return False
    hT = np.bincount(bins[T], minlength=4096) / T.sum(); hR = np.bincount(bins[R], minlength=4096) / R.sum()
    ink = ~_pool(~(hT[bins] >= 0.02), 1)   # (T's ink with T's ink all round it: a line of another colour between two things breaks it)
    return int((_pool(T, 1) & R & ink).sum()) >= thick(T) and float(np.minimum(hT, hR).sum()) >= 0.5
def whole_of(img, lv, at, sure=None):
    """THE THING META CAN HOLD. A pick that is joined, with no line between, to the rest of Meta's next bigger answer (the black handle on its
    black head) has no outline of its own there: Meta's video model cannot keep it apart (measured: it grew to the whole hammer and flipped to
    the head). Then the bigger answer is the thing that is followed, and so on up Meta's levels until a level stands on its own (the hammer in
    the hand, the glove on its arm). His pick stays HIS PART of it: the app lays it into the thing on every picture AFTER Meta (partInThing.ts).
    Only a bigger answer that Meta itself is sure is a thing (SURE) can be that thing: on a picture where his glove lies before the black body,
    the bigger answers are glove-and-arm-and-body lumps Meta gives 0.46, 0.38, 0.23 for - following those laid his colour up the forearm.
    Decided once, here, on his picture, from Meta's own answers - never in the middle of following. -> the index of the level to follow"""
    j = at; sure = SURE if sure is None else sure   # (a request may bring its own: the anchor of an added drawing climbs to the whole figure, which Meta gives little for)
    while True:
        up = [i for i in range(j + 1, len(lv)) if (lv[i][0] & lv[j][0]).sum() >= 0.9 * lv[j][0].sum()]
        if not up or lv[up[0]][1] < sure or not joined(img, lv[j][0], lv[up[0]][0]): return j
        j = up[0]

def shape_of(m, n=20):
    """a thing's shape, whatever its place, size and turn: laid along its own long axis, measured in its own size, on a small grid"""
    ys, xs = np.nonzero(m); p = np.stack([xs, ys], 1).astype(np.float64); p -= p.mean(0); _, v = np.linalg.eigh(p.T @ p); q = p @ v[:, ::-1] / np.sqrt(len(p))
    g, _, _ = np.histogram2d(q[:, 0], q[:, 1], bins=n, range=[[-1.25, 1.25], [-1.25, 1.25]]); return g >= 0.5 * len(p) * (2.5 / n) ** 2
def alike(a, b): return max(iou(a, f) for f in (b, b[::-1], b[:, ::-1], b[::-1, ::-1]))   # (an axis has no head or tail: the best of the four ways round)

def twins(st, k, img, T, taken=()):
    """Meta's own things on picture k that look like T: its colours, its size (half to double) and its shape. No pixel of T or of `taken`."""
    hT, A = S.hist_of(img, T)
    if A < 24: return []
    L = S.Look(img, see(st, k), hT, A); sT = shape_of(T); used = torch.from_numpy(np.any([T, *taken], 0).ravel()).to(S.DEVICE); out = []
    for m in L.ask(L.spots()):
        c = int(m.sum())
        if c < 0.5 * A or c > 2 * A or int((m & used).sum()) > 0.1 * c or not L.fits(m, 0.5, 2.0): continue
        mm = (m & ~used).reshape(L.H, L.W).cpu().numpy(); a = alike(sT, shape_of(mm))
        # (a twin is ANOTHER thing: not a piece of the solid thing T belongs to. And the same shape: measured on the boxing clip the other glove is
        # 0.95 alike, the base of a stand of about its size 0.61 - three quarters is the bar until the exam sets it on the twin clips)
        if a < ALIKE or joined(img, T, mm) or joined(img, mm, T): continue
        out.append((a, mm)); used |= m
    return [m for _, m in sorted(out, key=lambda x: -x[0])[:TWINS]]   # (the most alike first)

def alikes(st, p, img, img0, T):
    """Meta's own things on picture p that look like his thing T of his picture (img0): its colours, its size (half to double), its shape"""
    hT, A = S.hist_of(img0, T)
    if A < 24: return []
    L = S.Look(img, see(st, p), hT, A); sT = shape_of(T); used = torch.zeros(L.H * L.W, dtype=torch.bool, device=S.DEVICE); out = []
    for m in L.ask(L.spots()):
        c = int(m.sum())
        if c < 0.5 * A or c > 2 * A or int((m & used).sum()) > 0.1 * c or not L.fits(m, 0.5, 2.0): continue
        mm = (m & ~used).reshape(L.H, L.W).cpu().numpy()
        if alike(sT, shape_of(mm)) >= ALIKE: out.append(mm); used |= m
    return out
def lands_on(st, p, A, own, T):
    """Meta's video model asked straight: the thing A of picture p - how much of his thing T does it cover on HIS picture? (a memory of A alone,
    one look at his picture; nothing of it is kept)"""
    P = S.P; mi = torch.from_numpy(A)[None, None].float().to(st["device"])
    mi = (torch.nn.functional.interpolate(mi, size=(P.image_size, P.image_size), align_corners=False, mode="bilinear", antialias=True) >= 0.5).float()
    od = {"cond_frame_outputs": {}, "non_cond_frame_outputs": {}}
    od["cond_frame_outputs"][p], _ = P._run_single_frame_inference(inference_state=st, output_dict=od, frame_idx=p, batch_size=1, is_init_cond_frame=True, point_inputs=None, mask_inputs=mi, reverse=False, run_mem_encoder=True)
    cur, pm = P._run_single_frame_inference(inference_state=st, output_dict=od, frame_idx=own, batch_size=1, is_init_cond_frame=False, point_inputs=None, mask_inputs=None, reverse=own < p, run_mem_encoder=False)
    m = (pm[0, 0] > 0).cpu().numpy(); Tl = np.array(Image.fromarray(T.astype(np.uint8) * 255).resize(m.shape[::-1], Image.BILINEAR)) > 127
    return float((m & Tl).sum()) / max(1, int(Tl.sum())) if float(cur["object_score_logits"].max()) > 0 else 0.0
def where_on(st, p, A, k):
    """Meta's video model asked straight: the thing A of picture p - where is it on picture k? (a memory of A alone, one look; nothing is kept)
    -> its mask at Meta's small size (empty when Meta says it is not there)"""
    P = S.P; mi = torch.from_numpy(A)[None, None].float().to(st["device"])
    mi = (torch.nn.functional.interpolate(mi, size=(P.image_size, P.image_size), align_corners=False, mode="bilinear", antialias=True) >= 0.5).float()
    od = {"cond_frame_outputs": {}, "non_cond_frame_outputs": {}}
    od["cond_frame_outputs"][p], _ = P._run_single_frame_inference(inference_state=st, output_dict=od, frame_idx=p, batch_size=1, is_init_cond_frame=True, point_inputs=None, mask_inputs=mi, reverse=False, run_mem_encoder=True)
    cur, pm = P._run_single_frame_inference(inference_state=st, output_dict=od, frame_idx=k, batch_size=1, is_init_cond_frame=False, point_inputs=None, mask_inputs=None, reverse=k < p, run_mem_encoder=False)
    m = (pm[0, 0] > 0).cpu().numpy(); return m if float(cur["object_score_logits"].max()) > 0 else np.zeros_like(m)
def rivals_off(st, own, count, T, rgb):
    """NO TWIN ON HIS PICTURE (the other glove is a blur there, or hidden): it is looked for on the pictures 1, 2, 4, 8, 16 away, both ways. On
    the nearest one where two or more things like his stand, one of them is HIS (by its place, else by Meta's video model: the one that lands
    on his thing on his picture, half of it or more, and no other does); the others are its rivals from that picture on - before the following
    starts, so it can never go over to them. -> (that picture, [rival masks], the shares, how it was told) or None"""
    img0 = rgb(own); d = 1
    while d <= 16:
        for p in (own - d, own + d):
            if not 0 <= p < count: continue
            c = alikes(st, p, rgb(p), img0, T)
            if len(c) < 2: continue
            # (which of them is his: the one that lies where his thing lies on his picture - half of the smaller of the two in the other, and
            # no other does. In a drawn clip a thing does not leave its place from one picture to the next; measured on the boxing clip,
            # pictures 49-50: his glove moves under 10 px while the other one is a blur streak - there Meta's video model alone answered
            # 0.98 for the WRONG glove. Only when place cannot tell is Meta's video model asked.)
            for how, on in (("place", [float((a & T).sum()) / max(1, min(int(a.sum()), int(T.sum()))) for a in c]), ("Meta", None)):
                if on is None: on = [lands_on(st, p, a, own, T) for a in c]
                b = int(np.argmax(on))
                if on[b] >= 0.5 and all(v < 0.5 for i, v in enumerate(on) if i != b): return p, [a for i, a in enumerate(c) if i != b][:TWINS], on, how, c[b]
        d *= 2
    return None
def stretch(facts, p, count):
    """the pictures a fixed picture owns: those nearer to it than to any other fixed picture"""
    fs = sorted(set(facts)); i = fs.index(p)
    return (0 if i == 0 else (fs[i - 1] + p) // 2 + 1), (count - 1 if i == len(fs) - 1 else (p + fs[i + 1]) // 2)
def outwards(p, lo, hi):
    """from p outwards, 16 forwards, 16 backwards, ...: the pictures next to his come first -> [(picture, backwards?)]"""
    out, f, b = [(p, False)], p + 1, p - 1
    while f <= hi or b >= lo:
        for _ in range(CHUNK):
            if f <= hi: out.append((f, False)); f += 1
        for _ in range(CHUNK):
            if b >= lo: out.append((b, True)); b -= 1
    return out

def same_level(st, k, co, rev):
    """THE SAME LEVEL OF THE THING, PICTURE AFTER PICTURE. At every spot Meta has several answers (a piece / the thing / the bigger thing); its video
    model takes the one it is surest of on each picture. When the thing runs into ink of its own colour (the hammer into the bike) the surest
    answer becomes a PIECE of it (the head alone) - or the thing and the next thing together. Measured Dec 6 on the hammer (pictures 60, 118,
    122, 131): asked on that very picture at that very spot, Meta's single-picture model still gives the whole hammer as one of its answers.
    So: when what the video model gives is no longer the same level as ONE PICTURE BEFORE (its size under 0.8 or over 1/0.8 of it - the same
    "one and the same answer" bar as in the pick), Meta's single-picture model is asked at that spot, and its answer that IS that level (0.8 to
    1/0.8 of the size before; the nearest one) is the thing on this picture. No such answer: Meta's video answer stands (the thing really is
    half hidden). A thing that slowly hides, turns or comes closer never triggers it.
    The answer is what is SHOWN for this picture; Meta's memory keeps its own video answer. (Card runs 3 and 4 put it into the memory: the
    hammer then slowly grew along the arm that holds it on 89-112, pictures that were right before.)  -> Meta's answer (small size) or None"""
    od = st["output_dict_per_obj"][0]; n = k + 1 if rev else k - 1; pv = od["cond_frame_outputs"].get(n) or od["non_cond_frame_outputs"].get(n)
    if pv is None: return None
    pm = st.get("_shown", {}).get(n); pm = (pv["pred_masks"][0, 0] > 0).cpu().numpy() if pm is None else pm
    m = (co["pred_masks"][0, 0] > 0).cpu().numpy(); was, now = int(pm.sum()), int(m.sum())
    if not was or not now or SAME * was <= now <= was / SAME: return None
    # (and only when it is also not the level of the thing on his own fixed pictures: a thing that was half hidden and comes back whole is not
    # "grown" - card run 5, hammer 133: the whole hammer came back from behind the wreck and was cut down to its handle again)
    fx = [int((o["pred_masks"] > 0).sum()) for o in od["cond_frame_outputs"].values()]
    if (now > was and now <= max(fx) / SAME) or (now < was and now >= SAME * min(fx)): return None
    # (it SHRANK a level: an answer that holds the piece. It GREW a level: asked where the thing stood the picture before, an answer inside what was taken)
    grew = now > was; spot = (m & pm) if grew and (m & pm).any() else m
    see(st, k); ys, xs = np.nonzero(spot); p = _spread(ys, xs, 1)[0]; H, W = st["video_height"], st["video_width"]
    _, _, low = S.IP.predict(point_coords=np.array([[(p[0] + 0.5) * W / m.shape[1], (p[1] + 0.5) * H / m.shape[0]]], np.float32), point_labels=np.ones(1), multimask_output=True, return_logits=True)
    best, gap = None, 9.0
    for c in low:
        on = c > 0; size = int(on.sum())
        if SAME * was <= size <= was / SAME and (on & m).sum() >= 0.9 * (size if grew else now) and abs(np.log(size / was)) < gap: best, gap = c, abs(np.log(size / was))
    return None if best is None else torch.from_numpy(best)[None, None].float().to(co["pred_masks"].device)

def step(st, k, rev):
    """ONE PICTURE, EVERY THING TOGETHER. Each thing is found by Meta from its own memory; then a pixel two of them claim goes to the one Meta
    is surer of (Meta's own _apply_non_overlapping_constraints; a thing that is FIXED on this picture keeps all of its pixels), and only then is
    the picture put into each thing's memory (Meta's own _run_memory_encoder) - so no thing can ever remember a pixel of its twin as its own.
    -> (masks [n, 1, h, w] as Meta scores them at its small size, [score per thing])"""
    P = S.P; n = P._get_obj_num(st); dev = st["device"]; lows, his, cos = [None] * n, [None] * n, [None] * n; fixed = []; shown = None
    gB = st.get("_gB"); A = [i for i in range(n) if not gB or i not in gB]; groups = [A] + ([list(gB)] if gB and gB[1] < n else [])   # (the thing and its rivals; a second pair beside them)
    for i in range(n):
        od = st["output_dict_per_obj"][i]
        if k in od["cond_frame_outputs"]: lows[i] = od["cond_frame_outputs"][k]["pred_masks"].to(dev); fixed.append(i); continue
        _, _, vf, vpe, fs = P._get_image_feature(st, k, 1)
        co = P.track_step(frame_idx=k, is_init_cond_frame=False, current_vision_feats=vf, current_vision_pos_embeds=vpe, feat_sizes=fs, point_inputs=None, mask_inputs=None,
                          output_dict=od, num_frames=st["num_frames"], track_in_reverse=rev, run_mem_encoder=False, prev_sam_mask_logits=None)
        if i == 0:
            st.setdefault("_shown", {}).pop(k, None); shown = same_level(st, k, co, rev) if LEVEL and float(co["object_score_logits"].max()) > 0 else None
            if shown is not None: st["_shown"][k] = (shown[0, 0] > 0).cpu().numpy(); st.setdefault("_level", set()).add(k)
        lows[i], his[i], cos[i] = co["pred_masks"], co["pred_masks_high_res"], co
    if RIVAL and n > 1 and 0 not in fixed:
        # (TWO THINGS ALIKE NEVER CHANGE PLACES BETWEEN TWO PICTURES. Measured, boxing from picture 50: with both gloves given right on 49, Meta
        # put his glove on 48 where the OTHER one stood on 49 - 0.51 of it there, 0.04 on its own place - and the other one off its own place,
        # 0.00. In the run proven from 137 this happens on no picture of 145. Then the two answers are each other's: they are given back.)
        q = k + 1 if rev else k - 1; sh = lambda a, b: float((a & b).sum()) / max(1, min(int(a.sum()), int(b.sum())))
        def at(i):
            od = st["output_dict_per_obj"][i]; o = od["cond_frame_outputs"].get(q) or od["non_cond_frame_outputs"].get(q)
            return None if o is None else (o["pred_masks"][0, 0] > 0).to(dev)
        h, hp = lows[0][0, 0] > 0, at(0)
        if hp is not None and bool(h.any()) and bool(hp.any()):
            for i in A[1:]:
                if i in fixed: continue
                r, rp = lows[i][0, 0] > 0, at(i)
                if rp is None or not bool(r.any()) or not bool(rp.any()): continue
                if sh(h, rp) >= 0.5 and sh(h, hp) < 0.5 and sh(r, rp) < 0.5 and sh(r, hp) > sh(r, rp):
                    lows[0], lows[i] = lows[i], lows[0]; his[0], his[i] = his[i], his[0]; cos[0], cos[i] = cos[i], cos[0]
                    shown = None; st.get("_shown", {}).pop(k, None); st.get("_level", set()).discard(k); st.setdefault("_swapped", []).append(k)
                    print(f"picture {k}: his thing and a rival had changed places (his {sh(h, rp):.2f} on the rival's last place, {sh(h, hp):.2f} on its own): given back", flush=True); break
    for G in groups:   # (each group alone, exactly as one group was before: the second pair never changes the thing's own answers)
        free = [i for i in G if i not in fixed]
        if not free: continue
        if G is not A and len(A) > 1:   # (the pair stays off the thing's look-alikes - one way only: the look-alikes are never changed by it.
            # Measured, his hammer head: without this the pair's head went onto the bike's black seat from 54 on, a look-alike the thing has as rival)
            tl = torch.cat([lows[i] for i in A[1:]], 0); onl = (tl > 0).any(0, keepdim=True)
            onh = (torch.nn.functional.interpolate(tl.float(), size=(P.image_size, P.image_size), mode="bilinear", align_corners=False) > 0).any(0, keepdim=True)
            for i in free: lows[i] = torch.where(onl, torch.clamp(lows[i], max=-10.0), lows[i]); his[i] = torch.where(onh, torch.clamp(his[i], max=-10.0), his[i])
        if len(G) > 1:
            def only_one(ms, size):   # (ms: per thing; a fixed thing's score is raised so that it keeps its pixels)
                a = torch.cat([(torch.nn.functional.interpolate(lows[i], size=size, mode="bilinear", align_corners=False) > 0).float() * 2048 - 1024 if i in fixed else ms[i] for i in G], 0)
                return P._apply_non_overlapping_constraints(a)
            hi = only_one(his, (P.image_size, P.image_size)); lo = only_one(lows, lows[free[0]].shape[-2:])
            for j, i in enumerate(G):
                if i in free: his[i], lows[i] = hi[j:j + 1], lo[j:j + 1]
        mf, mp = P._run_memory_encoder(st, k, len(free), torch.cat([his[i] for i in free], 0), torch.cat([cos[i]["object_score_logits"] for i in free], 0), False)
        for j, i in enumerate(free):
            st["output_dict_per_obj"][i]["non_cond_frame_outputs"][k] = {"maskmem_features": mf[j:j + 1], "maskmem_pos_enc": [x[j:j + 1] for x in mp], "pred_masks": lows[i].to(st["storage_device"]),
                                                                         "obj_ptr": cos[i]["obj_ptr"], "object_score_logits": cos[i]["object_score_logits"]}
    for i in range(n): st["frames_tracked_per_obj"][i][k] = {"reverse": rev}
    score = lambda i: float((st["output_dict_per_obj"][i]["cond_frame_outputs"].get(k) or st["output_dict_per_obj"][i]["non_cond_frame_outputs"][k])["object_score_logits"].max())
    out = torch.cat(lows, 0)
    if shown is not None:   # (what is shown for his thing: Meta's single-picture answer of its level, without the pixels a rival holds)
        out = out.clone(); out[0:1] = shown if len(A) == 1 else torch.where((out[A[1:]] > 0).any(0, keepdim=True), torch.clamp(shown, max=-10.0), shown)
    return out, [score(i) for i in range(n)]

# (Dec 7 21:30, Arthur: "it tracks the thing ... the edit afterwards is not good"; OK 21:05 to build the editor) CARRY: where each SPOT of his
# thing is on every picture, so a part he painted (a stripe, eyes) and a drawing he added ride on the thing - moved, turned, squashed with it.
# Meta says WHICH pixels are the thing on a picture; the point tracker (Google DeepMind's BootsTAPIR, Apache 2.0 code and weights) says
# where each spot of it went and whether it is seen there. Asked by the app ONLY for a part or a drawing, after Meta's run is done (a whole
# recolour or erase never pays for it). Spots are taken where the picture has something to follow: the thing's edge and its lines and
# details (measured Dec 7: inside a plain flat colour - a solid red bag, a black glove - the tracker slides to the edge; on edges and details
# 93% of the spots land on Meta's thing - the tank). The app lays Meta's outline over this: nothing outside it ever changes.
TAP = {}
def tap_model():
    if "m" not in TAP:
        from tapnet.torch import tapir_model
        m = tapir_model.TAPIR(pyramid_level=1); m.load_state_dict(torch.load(os.environ.get("SAM_TAP_CKPT", "/ckpt/bootstapir_v2.pt"), map_location="cpu")); TAP["m"] = m.eval()
    return TAP["m"]
def carry_spots(img, M, most=256):
    """the spots of his thing worth following on his picture: its edge, and inside it where the picture has a line or a detail -> [(x, y)]"""
    F = torch.nn.functional; g = img.astype(np.float32).mean(2); G = np.maximum(np.abs(np.diff(g, axis=1, prepend=g[:, :1])), np.abs(np.diff(g, axis=0, prepend=g[:1])))
    G = F.max_pool2d(torch.from_numpy(G)[None, None], 5, 1, 2)[0, 0].numpy(); Mt = torch.from_numpy(M)[None, None].float()
    near = F.max_pool2d(Mt, 5, 1, 2)[0, 0].numpy() > 0; edge = M & (F.max_pool2d(1 - Mt, 3, 1, 1)[0, 0].numpy() > 0)
    ys, xs = np.nonzero(near & (G > 30) | edge)
    if not len(xs): ys, xs = np.nonzero(M)
    if len(xs) > most: k = np.linspace(0, len(xs) - 1, most).astype(int); ys, xs = ys[k], xs[k]
    return np.stack([xs, ys], 1).astype(np.float32) + 0.5
def carry_here(req, emit):
    import base64
    count, own, hw, hh = int(req["count"]), int(req["own"]), int(req["hw"]), int(req["hh"]); jw = min(hw, S.JPG); jh = round(hh * jw / hw)
    t0 = time.time(); d = req.get("dir") or S.frames_dir(req["layers"], count, jw, jh)
    M = unbits(req["mask"], hw, hh)
    if (jw, jh) != (hw, hh): M = np.array(Image.fromarray(M.astype(np.uint8) * 255).resize((jw, jh), Image.NEAREST)) > 127
    rgb = lambda k: np.array(Image.open(os.path.join(d, f"{k:05d}.jpg")).convert("RGB"))
    q = carry_spots(rgb(own), M); TW = 512; TH = max(8, int(round(TW * jh / jw / 8)) * 8)
    v = np.stack([np.array(Image.open(os.path.join(d, f"{k:05d}.jpg")).convert("RGB").resize((TW, TH), Image.BILINEAR)) for k in range(count)]); t1 = time.time()
    m = tap_model(); dev = next(m.parameters()).device
    with torch.inference_mode():
        vid = torch.from_numpy(v).to(dev).float()[None] / 255 * 2 - 1
        Q = torch.tensor([[own, y * TH / jh, x * TW / jw] for x, y in q], dtype=torch.float32, device=dev)[None]
        o = m(vid, Q); tr = o["tracks"][0].float().cpu().numpy(); vis = ((1 - torch.sigmoid(o["occlusion"][0].float())) * (1 - torch.sigmoid(o["expected_dist"][0].float()))).cpu().numpy()
    sx, sy = jw / TW * hw / jw, jh / TH * hh / jh; tr[..., 0] *= sx; tr[..., 1] *= sy; q = q * np.array([hw / jw, hh / jh], np.float32)
    b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    emit({"carry": {"n": int(len(q)), "of": count, "own": own, "q": b64(np.round(q * 4).astype(np.int16)), "xy": b64(np.round(np.clip(tr, -8000, 8000) * 4).astype(np.int16)), "v": b64(np.round(np.clip(vis, 0, 1) * 255).astype(np.uint8))}})
    emit({"done": True, "frames_s": round(t1 - t0, 1), "track_s": round(time.time() - t1, 1), "read_s": 0, "reads": 0})
    print(f"carry: {len(q)} spots over {count} pictures, pictures {t1 - t0:.1f} s, tracker {time.time() - t1:.1f} s", flush=True)

# (Dec 8, Arthur OK 10:24: "Go program it, but get to my goal") THE SURFACE: where EVERY spot of his thing goes on every picture.
# Meta says where the thing is (frozen, untouched). The point tracker (BootsTAPIR, Apache 2.0) is run on a CUT-OUT THAT FOLLOWS THE THING:
# each picture is cropped round the thing there (the app sends Meta's box per picture) and scaled to SURF_RES, so the thing stays in the
# middle, barely moves, and its lines are as thick as the tracker was trained for. Spots are taken INSIDE the thing on a grid plus on its
# lines and details - on his picture and on up to 3 other pictures where the thing looks most different (so a side he never saw has spots
# too). Each spot says on every picture where it is and how sure it is seen there (hidden when it turns away or something is in front).
SURF_RES = int(os.environ.get("SURF_RES", "256"))
def surface_here(req, emit):
    import base64
    count, own, hw, hh = int(req["count"]), int(req["own"]), int(req["hw"]), int(req["hh"]); jw = min(hw, S.JPG); jh = round(hh * jw / hw); f = jw / hw
    t0 = time.time(); d = req.get("dir") or S.frames_dir(req["layers"], count, jw, jh)
    boxes = req["boxes"]   # (per picture [x0, y0, w, h] in half pixels, or None where Meta has no thing)
    known = [k for k in range(count) if boxes[k]]
    if not known: emit({"error": "no boxes"}); return
    cx = np.zeros(count); cy = np.zeros(count)
    for k in range(count):
        j = min(known, key=lambda q: abs(q - k)); b = boxes[j]; cx[k] = (b[0] + b[2] / 2) * f; cy[k] = (b[1] + b[3] / 2) * f
    sm = lambda a: np.array([np.median(a[max(0, k - 2): k + 3]) for k in range(count)])
    cx, cy = sm(cx), sm(cy)
    side = np.array([max(boxes[k][2], boxes[k][3]) * f for k in known]); Sd = max(48.0, float(np.percentile(side, 90)) * 1.3); R = SURF_RES; z = R / Sd
    def crop(k, img, mode=Image.BILINEAR, fill=(255, 255, 255)):
        x0, y0 = int(round(cx[k] - Sd / 2)), int(round(cy[k] - Sd / 2)); Si = int(round(Sd))
        c = Image.new(img.mode, (Si, Si), fill); c.paste(img.crop((max(0, x0), max(0, y0), min(img.width, x0 + Si), min(img.height, y0 + Si))), (max(0, -x0), max(0, -y0)))
        return c.resize((R, R), mode), x0, y0
    v = np.zeros((count, R, R, 3), np.uint8); org = np.zeros((count, 2))
    for k in range(count):
        im, x0, y0 = crop(k, Image.open(os.path.join(d, f"{k:05d}.jpg")).convert("RGB")); v[k] = np.array(im); org[k] = (x0, y0)
    # the spots: on each seed picture, a grid inside the thing (spacing so about `n` fall in it) + its lines and details
    Q = []
    for si, sd in enumerate(req["seeds"]):
        k = int(sd["k"]); M = unbits(sd["mask"], hw, hh)
        Mi = Image.fromarray(M.astype(np.uint8) * 255).resize((jw, jh), Image.NEAREST); Mc = np.array(crop(k, Mi, Image.NEAREST, 0)[0]) > 127
        if Mc.sum() < 4: continue
        want = int(sd.get("n", 600 if k == own else 150)); g = max(2.0, float(np.sqrt(Mc.sum() / max(1, want))))
        ys, xs = np.nonzero(Mc[int(g / 2)::int(round(g)), int(g / 2)::int(round(g))]); ys = ys * int(round(g)) + int(g / 2); xs = xs * int(round(g)) + int(g / 2)
        pts = list(zip(xs.tolist(), ys.tolist()))
        if k == own: pts += [(float(x), float(y)) for x, y in carry_spots(v[k], Mc, most=int(sd.get("detail", 300)))]
        Q += [(k, float(x) + 0.5 if isinstance(x, int) else float(x), float(y) + 0.5 if isinstance(y, int) else float(y)) for x, y in pts]
    t1 = time.time(); m = tap_model(); dev = next(m.parameters()).device
    with torch.inference_mode():
        vid = torch.from_numpy(v).to(dev).float()[None] / 255 * 2 - 1
        Qt = torch.tensor([[k, y, x] for k, x, y in Q], dtype=torch.float32, device=dev)[None]
        o = m(vid, Qt, query_chunk_size=int(os.environ.get("SURF_CHUNK", "256"))); tr = np.array(o["tracks"][0].float().cpu().numpy(), np.float64); vis = ((1 - torch.sigmoid(o["occlusion"][0].float())) * (1 - torch.sigmoid(o["expected_dist"][0].float()))).cpu().numpy()
        del vid, o
    if torch.cuda.is_available(): torch.cuda.empty_cache()
    # back to half pixels of each picture: x = (crop origin of that picture + x / z) / f
    tr[..., 0] = (org[None, :, 0] + tr[..., 0] / z) / f; tr[..., 1] = (org[None, :, 1] + tr[..., 1] / z) / f
    qk = np.array([k for k, _, _ in Q], np.int16); qxy = np.array([[(org[k, 0] + x / z) / f, (org[k, 1] + y / z) / f] for k, x, y in Q], np.float32)
    b64 = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    emit({"surface": {"n": int(len(Q)), "of": count, "own": own, "qk": b64(qk), "q": b64(np.round(qxy * 4).astype(np.int16)), "xy": b64(np.round(np.clip(tr, -8000, 8000) * 4).astype(np.int16)), "v": b64(np.round(np.clip(vis, 0, 1) * 255).astype(np.uint8)), "res": R, "scale": round(z * f, 3)}})
    emit({"done": True, "frames_s": round(t1 - t0, 1), "track_s": round(time.time() - t1, 1), "read_s": 0, "reads": 0})
    print(f"surface: {len(Q)} spots ({sum(1 for k, _, _ in Q if k == own)} on his picture) over {count} pictures, cut-out {R} px (x{z * f:.2f}), pictures {t1 - t0:.1f} s, tracker {time.time() - t1:.1f} s", flush=True)

# (Dec 8) WHAT WAS BEHIND, WHERE NO PICTURE EVER SHOWED IT: LaMa (big-lama, Apache 2.0) fills the hole ONCE on the app's background plate;
# the app uses that same fill on every picture, so nothing flickers. Loaded only the first time it is asked (most edits never need it).
LAMA = {}
def fill_here(req, emit):
    import base64, io
    t0 = time.time()
    if "m" not in LAMA:
        LAMA["m"] = torch.jit.load(os.environ.get("LAMA_CKPT", "/ckpt/big-lama.pt"), map_location="cuda" if torch.cuda.is_available() else "cpu").eval()
    t1 = time.time(); dev = "cuda" if torch.cuda.is_available() else "cpu"
    img = np.array(Image.open(io.BytesIO(base64.b64decode(req["png"]))).convert("RGB")); H, W = img.shape[:2]
    hole = np.unpackbits(np.frombuffer(base64.b64decode(req["hole"]), np.uint8))[: W * H].reshape(H, W).astype(np.float32)
    ph, pw = (8 - H % 8) % 8, (8 - W % 8) % 8
    im = np.pad(img, ((0, ph), (0, pw), (0, 0)), mode="symmetric"); hm = np.pad(hole, ((0, ph), (0, pw)), mode="symmetric")
    with torch.inference_mode():
        a = torch.from_numpy(im).to(dev).float().permute(2, 0, 1)[None] / 255; b = torch.from_numpy(hm).to(dev)[None, None]
        out = LAMA["m"](a, b)[0].permute(1, 2, 0).float().cpu().numpy()[:H, :W]
    out = np.clip(out * 255, 0, 255).astype(np.uint8); out[hole < 0.5] = img[hole < 0.5]
    buf = io.BytesIO(); Image.fromarray(out).save(buf, "PNG")
    emit({"fill": base64.b64encode(buf.getvalue()).decode(), "w": W, "h": H})
    emit({"done": True, "frames_s": 0, "track_s": round(time.time() - t1, 1), "load_s": round(t1 - t0, 1), "read_s": 0, "reads": 0})
    print(f"fill: {int(hole.sum())} px of a {W}x{H} picture in {time.time() - t1:.1f} s (model ready in {t1 - t0:.1f} s)", flush=True)

def track_here(req, emit, stop=None):
    """(stop: on the card, "has the Mac said stop?", asked once per 16 pictures)"""
    if req.get("carry"): return carry_here(req, emit)
    if req.get("surface"): return surface_here(req, emit)
    if req.get("fill"): return fill_here(req, emit)   # (Dec 7: never touches Meta's run, its state or which job is newest)
    layers, count, own, hw, hh = req["layers"], int(req["count"]), int(req["own"]), int(req["hw"]), int(req["hh"])
    clip, job = req.get("clip") or layers, req.get("job") or os.urandom(6).hex()
    S.NEWEST[clip] = job; live = lambda: S.NEWEST.get(clip) == job
    jw = min(hw, S.JPG); jh = round(hh * jw / hw)
    small = lambda m: m if (jw, jh) == (hw, hh) else np.array(Image.fromarray(m.astype(np.uint8) * 255).resize((jw, jh), Image.BILINEAR)) > 127
    big = lambda m: m if (jw, jh) == (hw, hh) else np.array(Image.fromarray(m.astype(np.uint8) * 255).resize((hw, hh), Image.BILINEAR)) > 127
    stroke = small(unbits(req["mask"], hw, hh)); t0 = time.time(); d = req.get("dir") or S.frames_dir(layers, count, jw, jh); t1 = time.time()
    rgb = lambda k: np.array(Image.open(os.path.join(d, f"{k:05d}.jpg")).convert("RGB"))
    while not S.LOCK.acquire(timeout=5):
        if not live(): emit({"stopped": True, "why": "newer"}); return
        emit({"wait": True})
    P = S.P; done = 0; key = f"{d}|{count}|{own}"
    try:
        with one_job(), torch.inference_mode(), torch.autocast("cuda", dtype=torch.bfloat16, enabled=S.DEVICE == "cuda"):
            if not live(): emit({"stopped": True, "why": "newer"}); return
            more = list(req.get("more", [])); sig = lambda x: json.dumps(x, sort_keys=True); t2 = time.time(); S.READ_S[0] = 0.0; S.READ_S[1] = 0
            # ONE RUN PER THING. The clip's state is kept; his stroke is PICKED on it (single picture, no following). When the thing that comes out
            # is the one already followed (the same answer of Meta: 0.9 of each lies in the other) and his facts go on from the ones in the run,
            # that run serves: a second stroke on the same thing, Smaller / Bigger back to it, his next drag cost no new following.
            Z = STATE.get("z") if STATE.get("key") == key else None
            if Z is None:
                if STATE.get("z"): P.reset_state(STATE["z"]["st"])
                STATE.clear()
                NEXT_DISK[0] = os.path.join(DISK, os.path.basename(d) + f"-{S.MODEL}{S.SIZE}") if DISK else ""
                st = P.init_state(video_path=d, offload_video_to_cpu=True, offload_state_to_cpu=False, async_loading_frames=S.DEVICE == "cuda")
                if S.DEVICE == "cuda": st["_clip"] = os.path.basename(d); S.feats_for(st["_clip"])
                if DISK: st["_disk"] = NEXT_DISK[0]
                Z = {"st": st, "facts": None, "fixed": [own], "res": {}, "thing": None, "twins": 0}
            st = Z["st"]
            # PICK
            lv, mine, fb = levels(st, own, stroke, rgb(own)) if stroke.any() else ([(stroke, 0.0)], 0, 1)
            if ONE and stroke.any() and req.get("level") is None and not more and two_of(st, own, stroke, rgb(own), lv, fb):
                print(f"PICK on picture {own}: his stroke {int(stroke.sum())} px lies on two things (each piece has its own sure answer of Meta, none holds them all): nothing is followed - one edit at a time", flush=True)
                emit({"stopped": True, "why": "two"}); return
            if req.get("level") is not None: mine = max(0, min(len(lv) - 1, int(req["level"])))
            at = whole_of(rgb(own), lv, mine, float(req["sure"]) if req.get("sure") is not None else None) if not fb and req.get("parent", True) else mine
            # (Dec 6 night, for the checks only: "pick_only" says what the PICK decided - his level, the level followed - and follows nothing)
            if req.get("pick_only"):
                up_ = [i for i in range(mine + 1, len(lv)) if (lv[i][0] & lv[mine][0]).sum() >= 0.9 * lv[mine][0].sum()]
                emit({"pick": {"level": mine, "follows": at, "fallback": fb, "sizes": [int(m.sum()) for m, _ in lv], "sure": [round(q, 2) for _, q in lv], "near": bool(at == mine and not fb and up_)}})
                emit({"done": True, "frames_s": round(t1 - t0, 1), "track_s": round(time.time() - t2, 1), "read_s": 0, "reads": 0}); return
            # (Dec 6 night, Arthur's boxing clip, picture 45: the black glove touches the black bag. whole_of climbed from the bag to bag + glove +
            # arm, Meta followed that, and the app cut the bag out of it by shape on every picture: on 44 and 46 only the top half of the bag went
            # red.) SPLIT: his pick is followed ITSELF and the rest of that bigger thing is its RIVAL in the same run. A pixel belongs to only one
            # of them on every picture (step: Meta's own non-overlapping rule), so the bag can never grow into the glove - the reason whole_of
            # climbed - and nothing is laid by shape afterwards. "If I can see the difference, so should Meta."
            # (v2, same night: following ONLY his pick made the guard's whole hammer 0.96 -> 0.44 - there the whole joined thing is what is
            # wanted. So the bigger thing stays what is followed and handed back as "mask", exactly as before; inside it his pick and the
            # rest are two things of Meta's, kept apart on every picture, and his pick alone comes back as "mine". Whole or only his part
            # is then the app's choice, and his part is Meta's answer on every picture - never cut by shape.)
            split = (bool(req.get("split")) if req.get("split") is not None else SPLIT) and at != mine and not fb and not more   # (with his drags: as before - they are facts for the whole thing)
            if split:
                nP = int(lv[mine][0].sum()); nR = int((lv[at][0] & ~lv[mine][0]).sum()); split = nR >= max(24, 0.05 * nP)
                if split: print(f"SPLIT on picture {own}: the bigger thing is followed as his pick ({nP} px) and the rest ({nR} px), two things kept apart", flush=True)
            # (same night, his hammer head - all black, joined to its handle, Meta not sure enough of the whole hammer to climb: on 50 Meta followed
            # the HANDLE, on 0-49 head and handle. The same remedy when nothing is climbed: the rest of the next bigger answer of Meta that holds his
            # pick and is joined to it in its own ink is followed beside it as a RIVAL, so his pick can never grow into it. What is handed back
            # ("mask") is his pick, as before.)
            near = None
            # (measured on the hammer head: the pair held the head on 0-52 where the thing grew, but swapped to the handle at 53 and stayed
            # there - not proven better, so it is only asked for by name: "near": true. Off by default.)
            if bool(req.get("near")) and at == mine and not fb and not more:
                up = [i for i in range(mine + 1, len(lv)) if (lv[i][0] & lv[mine][0]).sum() >= 0.9 * lv[mine][0].sum()]
                if up:   # (joined or not: his hammer head has a thin line between it and the handle, and Meta still grew into the handle)
                    R_ = lv[up[0]][0] & ~lv[mine][0]; nP = int(lv[mine][0].sum())
                    if int(R_.sum()) >= max(24, 0.05 * nP): near = R_; print(f"NEAR on picture {own}: his pick {nP} px is joined to the rest of a bigger thing ({int(R_.sum())} px): followed beside it as a rival", flush=True)
            T = lv[at][0]; had = Z["thing"]; same = had is not None and (T & had).sum() >= 0.9 * max(T.sum(), had.sum()) and Z["facts"] is not None and [sig(x) for x in more][:len(Z["facts"])] == Z["facts"] and bool(Z.get("rest")) == split and Z.get("near") == (near is not None)
            say = f"PICK on picture {own}: his stroke {int(stroke.sum())} px; Meta's answers that hold it: " + ", ".join(f"{int(m.sum())} px (sure {q:.2f})" for m, q in lv) + f" -> his pick {int(lv[mine][0].sum())} px" + (f", a part with no line round it of the thing {int(T.sum())} px: THAT is followed" if at != mine else ": it is followed") + (" (no answer of Meta holds it: his own stroke)" if fb else "")
            # SAM_SNAP - his thing exact by colour on his picture (thing_of): what is shown and laid, the whole of it for Meta, and its palette
            exact = thing_of(rgb(own), T, inked(stroke, rgb(own)), req.get("part")) if SNAP and not fb and T.any() else None
            if exact: say += f"; exact by colour: {int(exact[0].sum())} px ({exact[3]}; {len(exact[2])} colours)"
            if same: T = had; todo = []; first = False; print(say + "; it is the thing already followed: that run serves", flush=True)
            else:
                if had is not None: P.reset_state(st); st.pop("_level", None); st.pop("_shown", None)
                Tw = exact[1] if exact else T   # (SAM_SNAP: Meta is given the thing exact by colour, so its memory starts clean)
                tw = twins(st, own, rgb(own), Tw) if Tw.any() and req.get("twins", True) else []
                print(say + f"; twins on his picture: {[int(x.sum()) for x in tw]}", flush=True)
                P.add_new_mask(st, frame_idx=own, obj_id=1, mask=Tw)
                for j_, q in enumerate(tw): P.add_new_mask(st, frame_idx=own, obj_id=2 + j_, mask=q)
                if RIVAL and not tw and Tw.any() and req.get("twins", True):
                    r = rivals_off(st, own, count, Tw, rgb)
                    if r:
                        tw = r[1]; print(f"no twin on his picture; on picture {r[0]} stand {len(r[2])} things like his - {r[3]} says which is his ({[round(v, 2) for v in r[2]]}); the other {[int(x.sum()) for x in tw]} px: its rival from there", flush=True)
                        for j_, q in enumerate(tw): P.add_new_mask(st, frame_idx=r[0], obj_id=2 + j_, mask=q)
                        # (told by its place: his thing is given to Meta on that picture too - measured, boxing from 50: with only the rival
                        # given, Meta still put his glove on the rival's place on 49, lost it there, and the two changed over on 48)
                        if r[3] == "place": P.add_new_mask(st, frame_idx=r[0], obj_id=1, mask=r[4])
                # (v3, same night: the thing and its twins are followed EXACTLY as before - "mask" and "other" do not change by one pixel. BESIDE
                # them, a second pair of Meta's things: his pick and the rest of the joined thing, kept apart from each other only (step: the
                # non-overlap rule within each group). His pick of that pair comes back as "mine". v2 handed back pick + rest as "mask": the
                # guard's whole hammer went 0.969 -> 0.967 on average, 83 of 138 key pictures worse - so the thing itself is never touched.)
                gB = None
                if split: Pk, Rs = Tw & lv[mine][0], Tw & ~lv[mine][0]
                elif near is not None: Pk, Rs = Tw, near & ~Tw
                if (split or near is not None) and int(Pk.sum()) >= 24 and int(Rs.sum()) >= 24:
                    gB = (1 + len(tw), 2 + len(tw)); P.add_new_mask(st, frame_idx=own, obj_id=1 + gB[0], mask=Pk); P.add_new_mask(st, frame_idx=own, obj_id=1 + gB[1], mask=Rs)
                st["_gB"] = gB
                Z.update(thing=T, twins=len(tw), facts=[], fixed=[own], res={}, rest=gB, near=near is not None); todo = outwards(own, 0, count - 1); first = True
            Z.update(levels=lv, level=mine, follows=at, fallback=fb, pal=list(exact[2]) if exact else [], shown=exact[0] if exact else None, compact=bool(exact and exact[4]), others=others_of(rgb(own), exact[2]) if exact and exact[2] else [], snapped={})
            emit({"grid": S.SIZE // 4, "of": count, "groups": ["mask"] + (["other"] if Z["twins"] else []) + (["mine"] if Z.get("rest") else []), "pair": bool(Z.get("rest")), "frames_s": round(t1 - t0, 1), "thing": pack(big(exact[0] if exact else T)), "covers": round(float((T & stroke).sum()) / max(1, int(T.sum())), 3),
                  "fallback": Z["fallback"], "joined": False, "level": Z["level"], "follows": Z["follows"], "levels": [{**(pack(big(m)) or {}), "sure": round(q, 2)} for m, q in lv], "twins": Z["twins"]})
            if Z["follows"] != Z["level"]: emit({"part": pack(big(lv[Z["level"]][0] & T)), "partof": pack(big(T))})
            def out_of(k, low, sc):
                _, vid = P._get_orig_video_res_output(st, low)
                lg = vid if (jw, jh) == (hw, hh) else torch.nn.functional.interpolate(vid.float(), size=(hh, hw), mode="bilinear", align_corners=False)
                on = (lg[:, 0] > 0).cpu().numpy(); gB = Z.get("rest")
                if gB and gB[1] < len(on):   # (the second pair: "mine" = his pick of it; the thing and its rivals as ever)
                    rv = list(range(1, gB[0]))
                    Z["res"][k] = (on[0], round(sc[0], 2), np.any(on[rv], 0) if rv else None, small_of(low), on[gB[0]] if sc[gB[0]] > 0 else None, round(float(sc[gB[0]]), 2))   # (Meta's own score for his part, sent as mine_score)
                else: Z["res"][k] = (on[0], round(sc[0], 2), np.any(on[1:], 0) if len(on) > 1 else None, small_of(low))
                Z["snapped"].pop(k, None)
                # (THE EDGE, measured Dec 6 against the exam's key on 4 cases, 56 pictures - scratchpad/one/edge-test.log: cutting Meta's
                # score higher than 0, bringing it to full picture size before the cut, and asking Meta once more zoomed in on the thing were
                # all tried. None held the edge: each only traded pixels outside the thing for pixels missed. What lies outside is what
                # TOUCHES the thing in its own ink (the hand on the ball), not a fat edge. Meta's own answer is sent as it is.)
            small_of = lambda low: (low[:, 0] > 0).cpu().numpy()
            def shown(k):
                """what is handed back for picture k: Meta's answer; with SAM_SNAP cut exact by the thing's colours (on his own picture the thing as
                picked; on a picture he fixed himself his word as it is). Meta's memory keeps its own answer."""
                m = Z["res"][k][0]
                if not SNAP or not Z["pal"] or not m.any(): return m
                if k == own and Z["shown"] is not None and len(Z["fixed"]) == 1: return big(Z["shown"])
                if k in Z["fixed"]: return m
                if k not in Z["snapped"]: Z["snapped"][k] = big(snap_to(rgb(k), small(m), Z["pal"], Z["others"]))
                return Z["snapped"][k]
            def line(k):
                r = Z["res"][k]; sc, o = r[1], r[2]; m = shown(k)
                mn = ({"mine": pack(r[4]) if r[4] is not None else None, "mine_score": r[5] if len(r) > 5 else 0.0} if len(r) > 4 else {})
                return {"k": k, "mask": pack(m) if sc > 0 else None, "mask_score": sc, **({"other": pack(o), "other_score": 0.0} if o is not None else {}), **mn}
            def walk(todo, agree=None, until=0):
                """follows the pictures in `todo`; agree(k, masks) -> True = stop this direction here (what was there before stands)"""
                nonlocal done; P.propagate_in_video_preflight(st); halt = set()
                for n_, (k, rev) in enumerate(todo):
                    if rev in halt: continue
                    if (stop and n_ % 16 == 0 and stop()) or not live(): raise Stopped()
                    if until and time.time() > until: raise Capped()
                    low, sc = step(st, k, rev)
                    if agree and agree(k, rev, low): halt.add(rev); continue
                    out_of(k, low, sc); done += 1; emit({**line(k), "s": round((time.time() - t2) / done, 3)})
            STATE.update(key=key, z=Z)
            if first: walk(todo)
            def another(x, p, img, F, cur, ov, say):
                """SAM_LOOP - HIS LOOP IS ROUND ANOTHER THING than the one the run has on that picture (under half of the smaller lies in the other),
                or it is on his own picture: the thing starts again from his loop. Everything Meta remembered of the old thing is dropped; F on p
                is its one fixed picture; the OLD thing (what the run had on p, and his first pick on his own picture, less the new thing there)
                is a rival from now on, so the new telling can never go back to it; the rivals that stood elsewhere stay as they were given, one
                that stood on F is let go (it is his thing now). Then the WHOLE clip is followed again from p, both ways."""
                t3 = time.time(); n = P._get_obj_num(st); lows = Z["res"][p][3] if p in Z["res"] else None; hit = []
                up = lambda m: np.array(Image.fromarray(m.astype(np.uint8) * 255).resize((jw, jh), Image.BILINEAR)) > 127
                if lows is not None and n > 1:
                    Fl = np.array(Image.fromarray(F.astype(np.uint8) * 255).resize(lows.shape[::-1][:2], Image.BILINEAR)) > 127
                    hit = [i for i in range(1, n) if lows[i].any() and (lows[i] & Fl).sum() >= 0.5 * min(lows[i].sum(), max(1, Fl.sum()))]
                keep = {st["obj_idx_to_id"][i]: {f: (m[0, 0] > 0.5).cpu().numpy() for f, m in st["mask_inputs_per_obj"][i].items()} for i in range(1, n) if i not in hit}
                P.reset_state(st); st.pop("_level", None); st.pop("_shown", None)
                P.add_new_mask(st, frame_idx=p, obj_id=1, mask=F)
                for oid, fs in keep.items():
                    for f, m in fs.items(): P.add_new_mask(st, frame_idx=f, obj_id=oid, mask=m)
                R = {}
                if p == own: R[p] = T & ~F
                else: R[p] = cur & ~F; R[own] = T & ~up(where_on(st, p, F, own))
                R = {f: m for f, m in R.items() if int(m.sum()) >= 20}; ids = {1, *keep}; free = (i for i in range(2, 99) if i not in ids)
                if R:
                    rid = next(free); ids.add(rid)
                    for f, m in R.items(): P.add_new_mask(st, frame_idx=f, obj_id=rid, mask=m)
                # (a rival that stood on his loop is his thing now: it is simply let go. Measured on the card, boxing, loop on 137: looking for
                # "a twin of it that nobody has" there, as a same-thing fix does, took the HEAD for a rival - the old glove already is the rival)
                Z["res"].clear(); Z["snapped"].clear(); Z["shown"] = None; Z["fixed"] = [p]; Z["twins"] = P._get_obj_num(st) - 1; Z["rest"] = None
                walk(outwards(p, 0, count - 1), None, time.time() + LOOP_CAP if LOOP_CAP else 0)
                print(f"FIX on picture {p} (box): ANOTHER THING - {say}; it had {int(cur.sum())} px there (overlap {ov:.2f}); the old thing is its rival ({', '.join(f'{int(m.sum())} px on picture {f}' for f, m in R.items()) or 'nothing of it left to hold'}); {len(keep)} rival(s) stay, {len(hit)} that stood on his loop let go; followed again over ALL {count} pictures; card s: {time.time() - t3:.1f}", flush=True)
            # FIX: every fact he gave that is not in the run yet, in his order
            for x in more[len(Z["facts"]):]:
                p = int(x["picture"]); kind = x.get("kind", "box"); img = rgb(p); see(st, p)
                fm = small(unbits(x, hw, hh)) if x.get("bits") else np.zeros((jh, jw), bool); cur = big_small(shown(p), small) if p in Z["res"] else np.zeros((jh, jw), bool)
                if kind == "paint": F = cur | fm; say = "his paint is the thing too"
                elif kind == "rub": F = cur & ~fm; say = "what he rubbed is not the thing"
                else:
                    if x.get("loop"): s_ = jw / hw; lx, ly, lw_, lh = [v * s_ for v in x["loop"]]; bx = np.array([lx, ly, lx + lw_, ly + lh], np.float32)
                    else: ys, xs = np.nonzero(fm); bx = np.array([xs.min(), ys.min(), xs.max(), ys.max()], np.float32)
                    ins = np.zeros((jh, jw), bool); ins[max(0, int(bx[1]) - 2):int(bx[3]) + 3, max(0, int(bx[0]) - 2):int(bx[2]) + 3] = True
                    ms, scs, _ = S.IP.predict(multimask_output=True, box=bx); A = [(m > 0, float(q)) for m, q in zip(ms, scs) if (m > 0).any() and ((m > 0) & ins).sum() >= 0.5 * (m > 0).sum()]
                    if A: F, q = max(A, key=lambda a: a[1]); say = f"Meta's answer for his box: {int(F.sum())} px (sure {q:.2f}; all: {[(int((m > 0).sum()), round(float(q_), 2)) for m, q_ in zip(ms, scs)]})"
                    else:   # (Meta gives no thing in it: the ink inside what he drew is the thing - he drew it)
                        paper = np.bincount((img >> 4).astype(np.int32).reshape(-1, 3) @ np.array([256, 16, 1])).argmax(); F = ((img >> 4).astype(np.int32) @ np.array([256, 16, 1]) != paper) & (fm if fm.any() else ins); say = f"no answer of Meta lies in his box: the ink in it, {int(F.sum())} px"
                if LOOP and kind == "box" and F.any():
                    ov = float((F & cur).sum()) / max(1, min(int(F.sum()), int(cur.sum()))) if cur.any() else 1.0
                    if p == own or ov < 0.5: another(x, p, img, F, cur, ov, say); Z["facts"].append(sig(x)); continue
                # the rivals on that picture: one that stood on what he says is HIS thing is put on Meta's twin of it there that nobody has
                # (a rival that stands elsewhere on that picture stays where Meta has it - fixed there too, so the new telling starts from who is who)
                n = P._get_obj_num(st); lows = Z["res"][p][3] if p in Z["res"] else None; moved = []; stay = []
                if lows is not None and n > 1:
                    up = lambda m: np.array(Image.fromarray(m.astype(np.uint8) * 255).resize((jw, jh), Image.BILINEAR)) > 127
                    Fl = np.array(Image.fromarray(F.astype(np.uint8) * 255).resize(lows.shape[::-1][:2], Image.BILINEAR)) > 127
                    hit = [i for i in range(1, n) if lows[i].any() and (lows[i] & Fl).sum() >= 0.5 * min(lows[i].sum(), max(1, Fl.sum()))]
                    stay = [(i, up(lows[i]) & ~F) for i in range(1, n) if i not in hit and lows[i].any()]
                    if hit and F.any(): moved = list(zip(hit, twins(st, p, img, F, [m for _, m in stay])))
                lo, hi = stretch(Z["fixed"] + [p], p, count); old = {k: Z["res"][k][3][0] for k in range(lo, hi + 1) if k in Z["res"]}; stash = {}
                for i in range(n):
                    od = st["output_dict_per_obj"][i]
                    for k in range(lo, hi + 1):
                        if k in od["non_cond_frame_outputs"]: stash[(i, k)] = (od["non_cond_frame_outputs"].pop(k), st["frames_tracked_per_obj"][i].pop(k, None))
                P.add_new_mask(st, frame_idx=p, obj_id=1, mask=F)
                for i, q in moved + stay: P.add_new_mask(st, frame_idx=p, obj_id=st["obj_idx_to_id"][i], mask=q)
                seen = {False: 0, True: 0}; redone = set()
                def agree(k, rev, low):   # (the new telling and the old one on the same thing two pictures in a row: from here on they are one story)
                    if k == p or k not in old: seen[rev] = 0; redone.add(k); return False
                    seen[rev] = seen[rev] + 1 if iou((low[0, 0] > 0).cpu().numpy(), old[k]) >= 0.5 and old[k].any() else 0
                    if seen[rev] < 2: redone.add(k); return False
                    return True
                walk(outwards(p, lo, hi), agree)
                back = 0
                for (i, k), (o, ft) in stash.items():   # (pictures the walk did not come to: what was there stands)
                    od = st["output_dict_per_obj"][i]
                    if k not in redone and k not in od["cond_frame_outputs"]: od["non_cond_frame_outputs"][k] = o; back += i == 0
                    if k not in redone and ft is not None: st["frames_tracked_per_obj"][i][k] = ft
                Z["facts"].append(sig(x)); Z["fixed"].append(p)
                if SNAP and Z["pal"]:   # (the fills his fact covers are the thing's colours too)
                    more_ = [c for c in palette_of(img, F) if not like(np.array([c]), Z["pal"])[0]]
                    if more_: Z["pal"] += more_; Z["snapped"].clear()
                print(f"FIX on picture {p} ({kind}): {say}; {len(moved)} rival(s) put on its twin there; followed again over {len(redone)} pictures of {lo}-{hi}, {back} stand as they were", flush=True)
            if not first:
                for k in sorted(Z["res"], key=lambda k: abs(k - own)): emit(line(k))
            found = sum(1 for k in Z["res"] if Z["res"][k][1] > 0 and Z["res"][k][0].any())
            print(f"one path: his thing on {found} of {count}; reading pictures {S.READ_S[0]:.1f} s ({S.READ_S[1]} reads), following {time.time() - t2 - S.READ_S[0]:.1f} s; things followed together: {P._get_obj_num(st)}; kept on its level by Meta's single-picture answer on {len(st.get('_level', ()))} pictures {sorted(st.get('_level', ()))[:40]}", flush=True)
            emit({"done": True, "frames_s": round(t1 - t0, 1), "track_s": round(time.time() - t2, 1), "read_s": round(S.READ_S[0], 1), "reads": S.READ_S[1]})
    except Capped:
        STATE.clear(); print(f"a loop round another thing went over its {LOOP_CAP:.0f} card seconds: stopped, nothing of it stands", flush=True); emit({"stopped": True, "why": "cap"})
    except Stopped:
        STATE.clear(); w = S.NEWEST.get(clip, "cancelled"); emit({"stopped": True, "why": w if w in ("cancelled", "gone") else "newer"})
    except Exception:
        STATE.clear(); raise
    finally:
        S.LOCK.release()
        if S.NEWEST.get(clip) == job: S.NEWEST.pop(clip, None)
def big_small(m, small): return small(m)

if __name__ == "__main__":
    # (the door is serve.py's own: it calls this path. With SAM_REMOTE - the test card "diamond-sam-build", modal_app_build.py - this Mac loads
    # no model: serve.py's own remote half sends the pictures and passes the card's lines on)
    if S.REMOTE: S.track_here = track_here; S.load_model = load_model
    else: load_model(); S.track = track_here
    print(f"sam tracker, THE ONE PATH, on 127.0.0.1:{S.PORT}, model {S.MODEL}, " + (f"on the rented card ({S.REMOTE})" if S.REMOTE else f"size {S.SIZE}, on this Mac"), flush=True)
    S.ThreadingHTTPServer(("127.0.0.1", S.PORT), S.H).serve_forever()
