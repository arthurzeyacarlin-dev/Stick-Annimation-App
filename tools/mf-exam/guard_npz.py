# MF EXAM - the guard: a saved follow (.npz of door_run.py / run.py: m0, m1, ... half-size masks) as door lines.  python guard_npz.py in.npz out.ndjson
# numpy only; no Meta, no card. One line per picture: {"k": n, "mask": {x0, y0, w, h, count, bits} | null}
import sys, json, base64, numpy as np
z = np.load(sys.argv[1]); ks = sorted(int(f[1:]) for f in z.files if f[0] == "m" and f[1:].isdigit()); out = open(sys.argv[2], "w")
hh, hw = z[f"m{ks[0]}"].shape; out.write(json.dumps({"grid": 0, "of": len(ks), "hw": int(hw), "hh": int(hh), "from": "npz"}) + "\n")
for k in ks:
    m = z[f"m{k}"].astype(bool)
    if not m.any(): out.write(json.dumps({"k": k, "mask": None}) + "\n"); continue
    ys, xs = np.nonzero(m); x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max()); c = m[y0:y1 + 1, x0:x1 + 1].astype(np.uint8)
    out.write(json.dumps({"k": k, "mask": {"x0": x0, "y0": y0, "w": x1 - x0 + 1, "h": y1 - y0 + 1, "count": int(c.sum()), "bits": base64.b64encode(np.packbits(c.ravel())).decode()}}) + "\n")
out.write(json.dumps({"done": True}) + "\n"); out.close()
