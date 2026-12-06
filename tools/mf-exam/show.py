# MF EXAM - pictures of picker cases: python show.py <masks.jsonl> <jobs.json> <outdir> id [id ...]
# One strip per case: the picture with the stroke (red) and the key (green line), then every answer of Meta that holds the stroke (blue), smallest first.
import sys, json, base64, os, numpy as np
from PIL import Image, ImageDraw
rows = {}; 
for l in open(sys.argv[1]):
    r = json.loads(l); rows[r["id"]] = r
jobs = json.load(open(sys.argv[2])); outdir = sys.argv[3]; os.makedirs(outdir, exist_ok=True); HERE = os.path.dirname(os.path.abspath(__file__)); assert os.path.abspath(outdir).startswith(os.environ.get("MF_EXAM_DATA", "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data") + "/data/")
def unpack(p, H, W):
    m = np.zeros((H, W), bool)
    if p: m[p["y"]:p["y"] + p["h"], p["x"]:p["x"] + p["w"]] = np.unpackbits(np.frombuffer(base64.b64decode(p["bits"]), np.uint8))[: p["w"] * p["h"]].reshape(p["h"], p["w"]).astype(bool)
    return m
def edge(m): e = np.zeros_like(m); e[1:-1, 1:-1] = m[1:-1, 1:-1] & ~(m[:-2, 1:-1] & m[2:, 1:-1] & m[1:-1, :-2] & m[1:-1, 2:]); return e
for job in jobs:
    for c in job["cases"]:
        if c["id"] not in sys.argv[4:] or c["id"] not in rows: continue
        im = Image.open(os.path.join(job["dir"], "layers", "%04d.png" % job["picture"])).convert("RGBA"); a = np.array(im)
        if job["source"] == "black": a[..., :3][a[..., 3] > 0] = 0
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(Image.fromarray(a)); W0, H0 = im.size; W, H = W0 // 2, H0 // 2; rgb = np.array(bg.convert("RGB").resize((W, H)))
        lab = np.array(Image.open("%s/data/keys/%s/labels/%04d.png" % (os.environ.get("MF_EXAM_DATA", "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data"), job["clip"], job["picture"])));  lab = lab[..., 0] if lab.ndim == 3 else lab
        key = ((lab == c["k"]) | (lab == 100 + c["k"]))[: H * 2, : W * 2].reshape(H, 2, W, 2).mean((1, 3)) >= 0.5
        s = c["stroke"]; b = np.unpackbits(np.frombuffer(base64.b64decode(s["bits"]), np.uint8))[: s["w"] * s["h"]].reshape(s["h"], s["w"]).astype(bool); full = np.zeros((H0, W0), bool); full[s["y"]:s["y"] + s["h"], s["x"]:s["x"] + s["w"]] = b; st = full[: H * 2, : W * 2].reshape(H, 2, W, 2).any((1, 3))
        ans = sorted([x for x in rows[c["id"]]["answers"] if x["holds"] >= 0.9 and not x["half"]], key=lambda x: x["px"]); L = []
        for x in ans:
            if L and x["px"] <= 1.12 * L[-1]["px"]:
                if x["sure"] > L[-1]["sure"]: L[-1] = x
            else: L.append(x)
        ms = [unpack(x["m"], H, W) for x in L]; allm = key | st
        for m in ms[:3]: allm |= m
        ys, xs = np.nonzero(key | st); cx, cy = int(xs.mean()), int(ys.mean()); ys2, xs2 = np.nonzero(allm); side = int(min(H, max(120, 1.3 * max(xs2.max() - xs2.min(), ys2.max() - ys2.min())))); x0 = max(0, min(W - side, cx - side // 2)); y0 = max(0, min(H - side, cy - side // 2)); Z = 300
        def panel(tint, text):
            p = rgb.copy().astype(np.float32)
            if tint is not None: p[tint] = 0.45 * p[tint] + 0.55 * np.array([40, 110, 255])
            p[edge(key)] = (0, 200, 0); p[st] = 0.3 * p[st] + 0.7 * np.array([255, 0, 0])
            q = Image.fromarray(p[y0:y0 + side, x0:x0 + side].astype(np.uint8)).resize((Z, Z), Image.NEAREST); d = ImageDraw.Draw(q); d.rectangle([0, 0, Z, 24], fill=(255, 255, 255)); d.text((3, 1), text[0], fill=(0, 0, 120)); d.text((3, 12), text[1], fill=(0, 0, 120)); return q
        sure = max(range(len(L)), key=lambda i: L[i]["sure"]) if L else -1
        P = [panel(None, (c["id"][-60:], "red = stroke, green = key (%d px)" % key.sum()))] + [panel(m, ("level %d%s: %d px, sure %.2f" % (i + 1, " SUREST" if i == sure else "", x["px"], x["sure"]), "holds key %.2f, inside key %.2f %s" % (x["recall"], x["precision"], "RIGHT" if x["recall"] >= 0.9 and x["precision"] >= 0.9 else ""))) for i, (m, x) in enumerate(zip(ms, L))][:6]
        sh = Image.new("RGB", (len(P) * (Z + 2), Z), "grey")
        for i, p in enumerate(P): sh.paste(p, (i * (Z + 2), 0))
        f = outdir + "/" + c["id"].replace("/", "_") + ".jpg"; sh.save(f, quality=85); print(f)
