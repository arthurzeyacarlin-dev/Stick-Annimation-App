# One click per thing, SAM 2.1 tiny follows it through the clip. Free, runs on this Mac. Writes masks + measures.
import os, sys, time, json
import numpy as np, torch
from PIL import Image
from sam2.build_sam import build_sam2_video_predictor
src, out, step = sys.argv[1], sys.argv[2], int(sys.argv[3])
dev = sys.argv[4] if len(sys.argv) > 4 else "cpu"
os.makedirs(out + "/jpg", exist_ok=True)
names = sorted(f for f in os.listdir(src) if f.endswith(".png"))
pick = list(range(0, len(names), step))
W0 = None
for k, i in enumerate(pick):
    im = Image.open(os.path.join(src, names[i])).convert("RGBA"); W0 = im.size
    bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im)
    bg.convert("RGB").resize((int(os.environ.get("SAM_JPG","960")), round(int(os.environ.get("SAM_JPG","960")) * im.size[1] / im.size[0]))).save(f"{out}/jpg/{k:05d}.jpg", quality=92)
s = int(os.environ.get("SAM_JPG","960")) / W0[0]
size = int(os.environ.get("SAM_SIZE", "1024"))
p = build_sam2_video_predictor("configs/sam2.1/sam2.1_hiera_t.yaml", "ckpt/sam2.1_hiera_tiny.pt", device=dev, hydra_overrides_extra=[f"++model.image_size={size}"] if size != 1024 else [])
t0 = time.time()
with torch.inference_mode():
    st = p.init_state(video_path=out + "/jpg", offload_video_to_cpu=True, offload_state_to_cpu=False)
    t1 = time.time()
    clicks = json.loads(sys.argv[5])   # [[obj_id, frame, x, y], ...] in picture pixels
    for oid, f, x, y in clicks:
        k = min(range(len(pick)), key=lambda j: abs(pick[j] - f))
        p.add_new_points_or_box(st, frame_idx=k, obj_id=oid, points=np.array([[x * s, y * s]], dtype=np.float32), labels=np.array([1], np.int32))
    masks = {}
    for rev in (False, True):
        for k, ids, logits in p.propagate_in_video(st, reverse=rev):
            for j, oid in enumerate(ids):
                masks.setdefault(oid, {})[k] = (logits[j, 0] > 0).cpu().numpy()
t2 = time.time()
np.savez_compressed(out + "/masks.npz", **{f"o{oid}_f{pick[k]}": m for oid, d in masks.items() for k, m in d.items()})
print(json.dumps({"frames": len(pick), "load_s": round(t1 - t0, 1), "track_s": round(t2 - t1, 1), "per_frame_s": round((t2 - t1) / len(pick), 2), "objects": {oid: sum(1 for m in d.values() if m.sum() > 50) for oid, d in masks.items()}}))
