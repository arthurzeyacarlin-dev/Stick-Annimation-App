# MF EXAM - fairness of the all-black copies: python blackjoin.py   (numpy + PIL only, no Meta)
# For every start picture of every tuning thing: how much of the band just outside the thing (10-16 px beyond it, so past its own outline) is other ink.
# In an all-black copy that ink is the same black with no line between: nobody can tell where the thing ends from one picture.
# -> data/black-join-tuning.json  { "clip/kN/picture": share }
import json, os, numpy as np
from PIL import Image, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); B = os.environ.get("MF_EXAM_DATA", "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data") + "/data/"; want = set()
for c in json.load(open(B + "cases-tuning.json")): want.add((c["clip"], c["k"], c["picture"]))
for l in open(B + "picker-tuning.jsonl"):
    p = json.loads(l)["id"].split("/"); want.add((p[0], int(p[2][1:]), int(p[3])))
out = {}; keys = {}
for clip, k, i in sorted(want):
    key = keys.setdefault(clip, json.load(open(B + "keys/" + clip + "/key.json"))); lab = np.array(Image.open(f"{B}keys/{clip}/labels/{i:04d}.png")); lab = lab[..., 0] if lab.ndim == 3 else lab
    whole = (lab == k) | (lab == 100 + k) | (lab == 200 + k)
    if not whole.any(): out[f"{clip}/k{k}/{i}"] = None; continue
    ys, xs = np.nonzero(whole); y0, y1, x0, x1 = max(0, ys.min() - 20), ys.max() + 21, max(0, xs.min() - 20), xs.max() + 21
    al = np.array(Image.open(f"{key['dir']}/layers/{i:04d}.png").convert("RGBA"))[y0:y1, x0:x1, 3] >= 128; w = Image.fromarray((whole[y0:y1, x0:x1] * 255).astype(np.uint8))
    near = np.array(w.filter(ImageFilter.MaxFilter(21))) > 0; far = np.array(w.filter(ImageFilter.MaxFilter(33))) > 0; band = far & ~near
    out[f"{clip}/k{k}/{i}"] = round(float((band & al).sum()) / max(1, int(band.sum())), 3)
json.dump(out, open(B + "black-join-tuning.json", "w"), indent=0); print(len(out), "start pictures")
for kk in ["34f6475b-d91a386b-v1/k4/173", "34f6475b-d91a386b-v1/k4/219", "b8789f2c-dd71ea56-v1/k1/0", "b8789f2c-dd71ea56-v1/k1/124", "f456e107-b825e86d-v1/k1/129", "f456e107-b825e86d-v1/k1/179", "5d1ed604-28b6fa9e-v1/k1/171", "bf26a618-f2426df8-v1/k2/12", "86f34089-8ff5b7be-v1/k1/0", "86f34089-8ff5b7be-v1/k1/124", "7d068d96-34af2b3f-v1/k1/0", "9e909e24-68eb6168-v1/k2/0", "34f6475b-d91a386b-v1/k3/0", "ce4c09ff-06389344-v1/k1/0"]: print(kk, out.get(kk))
