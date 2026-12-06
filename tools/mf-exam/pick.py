# MF EXAM - STEP 2, THE PICKER ALONE (audit 3.1): Meta's single-picture answers ("levels") for every simulated stroke, on this Mac, $0.
#   python pick.py jobs.json out.jsonl      jobs = [{dir, clip, source, picture, cases:[{id, k, stroke:{x,y,w,h,bits}}]}]
# For every stroke: every answer Meta gives (clicks spread over the stroke, one click, the box round it - as the card asks today), with its size, how
# sure Meta is, whether it holds the stroke, and how it compares with the answer key. Nothing is chosen here: run.mjs tries the rules on these numbers.
# One Meta job at a time on this Mac: the whole run holds the shared lock.
import os, sys, json, time, base64, fcntl
os.environ.update(SAM_SIZE="1024", SAM_MODEL="base", SAM_DEVICE="cpu", SAM_THREADS=os.environ.get("SAM_THREADS", "3"), SAM_REMOTE="")
LOCK = "/private/tmp/claude-501/-Users-arthurcarlin-Projects-stick-animation-app/bec2973e-e874-41d0-88e0-986b8a1ae10c/scratchpad/mac-meta.lock"
lock = open(LOCK, "a"); print("waiting for the Mac's Meta lock ...", flush=True); fcntl.flock(lock, fcntl.LOCK_EX); print("lock held", flush=True)
sys.path.insert(0, "/Users/arthurcarlin/Projects/diamond-review/sam-test")
import numpy as np, torch; from PIL import Image
torch.set_num_threads(int(os.environ["SAM_THREADS"]))
import serve
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.environ.get("MF_EXAM_DATA", "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data") + "/data"
jobs = json.load(open(sys.argv[1])); outp = sys.argv[2]; assert os.path.abspath(outp).startswith(DATA + "/")
done = set()
if os.path.exists(outp):
    for l in open(outp):
        try: done.add(json.loads(l)["id"])
        except Exception: pass
serve.load_model(); IP = serve.IP; pool = serve._pool
def half_of(dir, i, black):
    im = Image.open(os.path.join(dir, "layers", "%04d.png" % i)).convert("RGBA"); a = np.array(im)
    if black: a[..., :3][a[..., 3] > 0] = 0
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(Image.fromarray(a)); W, H = im.size
    return np.array(bg.convert("RGB").resize((W // 2, H // 2), Image.BILINEAR)), W, H
def stroke_half(s, W, H):
    b = np.unpackbits(np.frombuffer(base64.b64decode(s["bits"]), np.uint8))[: s["w"] * s["h"]].reshape(s["h"], s["w"]).astype(bool)
    full = np.zeros((H, W), bool); full[s["y"]:s["y"] + s["h"], s["x"]:s["x"] + s["w"]] = b; return full[: H // 2 * 2, : W // 2 * 2].reshape(H // 2, 2, W // 2, 2).any((1, 3))
def half_mask(m): H, W = m.shape; return m[: H // 2 * 2, : W // 2 * 2].reshape(H // 2, 2, W // 2, 2).mean((1, 3)) >= 0.5
def pack(m):
    ys, xs = np.nonzero(m)
    if not len(xs): return None
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max()); c = m[y0:y1 + 1, x0:x1 + 1].astype(np.uint8)
    return {"x": x0, "y": y0, "w": x1 - x0 + 1, "h": y1 - y0 + 1, "bits": base64.b64encode(np.packbits(c.ravel())).decode()}
f = open(outp, "a"); t0 = time.time(); n = 0
for jn, job in enumerate(jobs):
    todo = [c for c in job["cases"] if c["id"] not in done]
    if not todo: continue
    rgb, W, H = half_of(job["dir"], job["picture"], job["source"] == "black"); hh, hw = rgb.shape[:2]
    lab = np.array(Image.open("%s/keys/%s/labels/%04d.png" % (DATA, job['clip'], job['picture'])))
    if lab.ndim == 3: lab = lab[..., 0]
    grain = max(1, round(max(hw, hh) / 256)); g = rgb.astype(np.float32).mean(2)
    edge = pool(np.maximum(np.abs(np.diff(g, axis=1, append=g[:, -1:])), np.abs(np.diff(g, axis=0, append=g[-1:, :]))) > 40, 2)
    with torch.inference_mode():
        IP.set_image(rgb)
        for c in todo:
            st = stroke_half(c["stroke"], W, H); ys, xs = np.nonzero(st)
            if len(xs) < 2: continue
            k = c["k"]; fill = half_mask(lab == k); whole = half_mask((lab == k) | (lab == 100 + k)); may = pool(whole, 2); nf = max(1, int(fill.sum()))
            # the stroke as the picture has it: only the part of it that lies on drawn ink (paint on bare paper says nothing about a thing)
            sd, e = 0, st
            while e.any() and sd < 40: e = ~pool(~e, 1); sd += 1
            fat = pool(st, max(1, round(0.5 * sd) + 1))
            P = serve._spread(ys, xs, 7)
            asks = ([("clicks", dict(point_coords=P[1:], point_labels=np.ones(len(P) - 1)))] if len(P) > 1 else []) + [("click", dict(point_coords=P[:1], point_labels=np.ones(1))), ("box", dict(box=np.array([xs.min(), ys.min(), xs.max(), ys.max()], np.float32)))]
            ans = []
            for name, a in asks:
                ms, sc, _ = IP.predict(multimask_output=True, **a)
                for j, (m, q) in enumerate(zip(ms, sc)):
                    m = m > 0; sz = int(m.sum())
                    if not sz: continue
                    bd = m & pool(~m, 1)
                    ans.append({"ask": name, "j": j, "px": sz, "sure": round(float(q), 3), "holds": round(float((st & pool(m, grain)).sum()) / len(xs), 3), "edges": round(float((bd & edge).sum()) / max(1, int(bd.sum())), 3), "half": bool(sz >= 0.5 * m.size),
                                "recall": round(float((fill & pool(m, 1)).sum()) / nf, 3), "precision": round(float((m & may).sum()) / sz, 3), "iou": round(float((m & whole).sum()) / max(1, int((m | whole).sum())), 3), "inStroke": round(float((m & st).sum()) / sz, 3), "inFat": round(float((m & fat).sum()) / sz, 3), "m": pack(m) if os.environ.get("KEEP_MASKS") else None})
            f.write(json.dumps({"id": c["id"], "strokePx": int(len(xs)), "keyPx": int(fill.sum()), "wholePx": int(whole.sum()), "strokeOnKey": round(float((st & whole).sum()) / len(xs), 3), "keyInStroke": round(float((st & fill).sum()) / nf, 3), "answers": ans}) + "\n"); f.flush(); n += 1
    print(f"{jn + 1}/{len(jobs)} pictures, {n} strokes, {time.time() - t0:.0f} s", flush=True)
print("PICKER DONE", n, "strokes in %.0f s" % (time.time() - t0))
