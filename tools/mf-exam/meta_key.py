# MF EXAM - HAND-CHECKED KEYS for clips with no colour to read (Arthur's boxing, hammer, spin, robot): Meta follows the named things on this Mac,
# then EVERY picture is looked at in close-up strips (node keys.mjs strip) and corrected (spec "fix" / "unknown") before the key is frozen.
#   python meta_key.py spec.json           spec = {clip, dir, things:[{k, name, group, kind, own, click:[x,y] (half-picture px), px:[min,max]}],
#                                                  fix:[{picture, k, click, px}], unknown:[{k, from, to}], frozen:false}
# Things of one spec are followed TOGETHER and a pixel belongs to only one of them. Writes only under data/. One Meta job at a time (shared lock).
import os, sys, json, time, fcntl
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.environ.get("MF_EXAM_DATA", "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data") + "/data"
os.environ.update(SAM_SIZE="1024", SAM_MODEL="base", SAM_DEVICE="cpu", SAM_THREADS="3", SAM_REMOTE="", SAM_CACHE=DATA + "/meta-frames")
spec = json.load(open(sys.argv[1])); clip = spec["clip"]; base = f"{DATA}/keys/{clip}"; os.makedirs(base + "/labels", exist_ok=True); os.makedirs(base + "/meta", exist_ok=True)
if os.path.exists(base + "/key.json") and json.load(open(base + "/key.json")).get("frozen"): sys.exit("this key is frozen")
LOCK = "/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mac-meta.lock"
lock = open(LOCK, "a"); print("waiting for the Mac's Meta lock ...", flush=True); fcntl.flock(lock, fcntl.LOCK_EX); print("lock held", flush=True)
sys.path.insert(0, "/Users/arthurcarlin/Projects/diamond-review/sam-test")
import numpy as np, torch; from PIL import Image; import serve
layers = spec["dir"] + "/layers"; count = len([f for f in os.listdir(layers) if f.endswith(".png")]); W0, H0 = Image.open(layers + "/0000.png").size; W, H = W0 // 2, H0 // 2
def half(i):
    im = Image.open(f"{layers}/{i:04d}.png").convert("RGBA"); bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im); return np.array(bg.convert("RGB").resize((W, H), Image.BILINEAR))
serve.load_model(); P, IP = serve.P, serve.IP
def ask(i, t):
    with torch.inference_mode():
        IP.set_image(half(i)); kw = dict(box=np.array(t["box"], np.float32)) if "box" in t else dict(point_coords=np.array([t["click"]], np.float32), point_labels=np.ones(1))
        ms, sc, _ = IP.predict(multimask_output=True, **kw)
    c = [(float(q), m > 0) for m, q in zip(ms, sc) if t["px"][0] <= (m > 0).sum() <= t["px"][1]]
    if not c: sys.exit(f"thing {t['k']} on picture {i}: no answer of {t['px']} px; Meta gave {[int((m > 0).sum()) for m in ms]}")
    q, m = max(c, key=lambda x: x[0]); print(f"thing {t['k']} ({t.get('name')}) on picture {i}: {int(m.sum())} px, sure {q:.2f}", flush=True); return m
facts = {}   # picture -> {k: mask}
for t in spec["things"]: facts.setdefault(t["own"], {})[t["k"]] = ask(t["own"], t)
for f in spec.get("fix", []): facts.setdefault(f["picture"], {})[f["k"]] = (np.zeros((H, W), bool) if f.get("gone") else ask(f["picture"], f))
ks = [t["k"] for t in spec["things"]]; own = spec["things"][0]["own"]
def sub(a, b):
    d = f"{DATA}/meta-frames/{clip}_{a}_{b}"; os.makedirs(d, exist_ok=True)
    for n, i in enumerate(range(a, b + 1)):
        p = f"{d}/{n:04d}.png"
        if not os.path.exists(p): os.symlink(f"{layers}/{i:04d}.png", p)
    return serve.frames_dir(d, b - a + 1, W, H)
def follow(a, b, start, seeds):
    d = sub(a, b); res = {}; t = time.time()
    with torch.inference_mode():
        st = P.init_state(video_path=d, offload_video_to_cpu=True, offload_state_to_cpu=False)
        for i, ms in {**{p: m for p, m in facts.items() if a <= p <= b}, start: {**facts.get(start, {}), **seeds}}.items():
            for k, m in ms.items(): P.add_new_mask(st, frame_idx=i - a, obj_id=k, mask=m)
        for rev in (False, True):
            for fi, ids, lg in P.propagate_in_video(st, start_frame_idx=start - a, reverse=rev):
                L = lg[:, 0].cpu().numpy(); top = L.argmax(0); res[int(fi) + a] = {int(k): (L[j] > 0) & (top == j) for j, k in enumerate(ids)}
        P.reset_state(st)
    print(f"pictures {a}-{b} from {start}: {time.time() - t:.0f} s", flush=True); return res
out = {}; CH = 72; a = max(0, min(own - CH // 2, count - 1 - CH)) if count > CH + 1 else 0; b = min(count - 1, a + CH)
r = follow(a, b, own, {}); out.update(r); lo, hi = a, b
while hi < count - 1: n = min(count - 1, hi + CH); r = follow(hi, n, hi, out[hi]); r.pop(hi); out.update(r); hi = n
while lo > 0: n = max(0, lo - CH); r = follow(n, lo, lo, out[lo]); r.pop(lo); out.update(r); lo = n
np.savez_compressed(base + "/meta/masks.npz", **{f"{i}_{k}": out[i][k] for i in out for k in out[i]})
# ---- the label pictures: a thing's pixels = the DRAWN pixels under Meta's mask (full picture size)
pool = serve._pool; things = [{"k": t["k"], "name": t["name"], "group": t.get("group"), "twins": bool(t.get("group")), "kind": t.get("kind", "touching other ink"), "outline": 0, "area": [], "box": [], "touch": [], "solid": [], "known": []} for t in spec["things"]]
unk = {(u["k"], i) for u in spec.get("unknown", []) for i in range(u["from"], u["to"] + 1)}
for i in range(count):
    al = np.array(Image.open(f"{layers}/{i:04d}.png").convert("RGBA"))[..., 3] >= 128; lab = np.zeros((H0, W0), np.uint8)
    for t in things:
        m = np.kron(out[i][t["k"]], np.ones((2, 2), bool)); full = np.zeros((H0, W0), bool); full[: m.shape[0], : m.shape[1]] = m; full = pool(full, 1) & al & (lab == 0); n = int(full.sum()); lab[full] = t["k"]
        ys, xs = np.nonzero(full); t["area"].append(n); t["box"].append([int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())] if n else None); t["known"].append(0 if (t["k"], i) in unk else 1)
        if n: ring = pool(full, 6) & ~pool(full, 2); t["touch"].append(round(float((ring & al).sum()) / max(1, int(ring.sum())), 3))
        else: t["touch"].append(0)
        t["solid"].append(0)
    Image.fromarray(lab).save(f"{base}/labels/{i:04d}.png")
for t in things: t["visible"] = sum(1 for x in t["area"] if x >= 30); t["knownOn"] = sum(t["known"])
json.dump({"clip": clip, "dir": spec["dir"], "count": count, "w": W0, "h": H0, "background": False, "made": "Meta on this Mac + hand check", "arthur": spec.get("arthur"), "sources": ["colour"], "frozen": bool(spec.get("frozen")), "handChecked": spec.get("handChecked", "NOT YET"), "things": things, "skipped": []}, open(base + "/key.json", "w"))
print("KEY WRITTEN", clip, [(t["name"], t["visible"]) for t in things])
