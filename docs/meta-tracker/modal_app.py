# (Dec 5, Oliver: "Yes, set it up") MULTI-FRAME'S AI TRACKER ON A RENTED GRAPHICS CARD (Modal, L4), in Oliver's Modal account.
# The SAME serve.py that runs on the Mac runs here (SAM_DEVICE=cuda). The Mac's serve.py (SAM_REMOTE=diamond-sam) sends each clip's
# pictures once (volume "diamond-sam-frames") and passes the card's lines on to the app, so the app itself is unchanged.
# Money: the card sleeps 20 s after the last ask (no idle bill), a job ends itself after 150 s, at most 2 cards at once.
# Deploy:  sam-test/venv/bin/modal deploy sam-test/modal_app.py
import os, pathlib
import modal

HERE = pathlib.Path(__file__).parent
APP = os.environ.get("SAM_APP", "diamond-sam")   # (a second name for side-by-side tests: diamond-sam-512)
app = modal.App(APP)
frames = modal.Volume.from_name("diamond-sam-frames", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch==2.5.1", "torchvision==0.20.1", "hydra-core>=1.3.2", "iopath>=0.1.10", "pillow>=9.4.0", "numpy<2", "tqdm")
    .env({"SAM_DEVICE": "cuda", "SAM_MODEL": os.environ.get("SAM_MODEL", "base"), "SAM_SIZE": os.environ.get("SAM_CARD_SIZE", "1024"),
          "SAM_STRIDE": "4", "SAM_CKPT": "/ckpt", "SAM_CACHE": "/tmp/sam-frames", "PYTHONPATH": "/root"})
    .add_local_file(HERE / "ckpt" / "sam2.1_hiera_base_plus.pt", "/ckpt/sam2.1_hiera_base_plus.pt", copy=True)
    .add_local_dir(HERE / "sam2-code" / "sam2", "/root/sam2", ignore=["**/__pycache__", "**/*.so"])
    .add_local_file(HERE / "serve.py", "/root/serve.py")
)


# (Dec 5, money: card $0.000206/s + 2 cores + 8 GB = about 0.025 c a second, so under 1 c = under 40 card-seconds per edit, waking and
# waiting included.) The card is saved in a ready state (model already on it), so waking takes seconds and it can sleep 5 s after a job.
@app.cls(image=image, gpu="L4", cpu=2.0, memory=8192, timeout=150, scaledown_window=int(os.environ.get("SAM_IDLE", "5")), max_containers=int(os.environ.get("SAM_CARDS", "2")),
         volumes={"/frames": frames})   # (Dec 5: the experimental GPU snapshot made the card's memory manager crash on long clips - off; the card is kept awake while he works instead)
class Tracker:
    @modal.enter()
    def load(self):
        import time
        t = time.time()
        import serve
        serve.load_model()
        self.serve = serve
        print(f"model on the card in {time.time() - t:.1f} s", flush=True)

    def _unpack(self, key, count):
        import tarfile
        d = f"/tmp/sam-frames/{key}"
        if not os.path.isdir(d) or len(os.listdir(d)) < count:
            if not os.path.exists(f"/frames/{key}.tar"): frames.reload()
            if not os.path.exists(f"/frames/{key}.tar"): return None
            os.makedirs(d, exist_ok=True)
            with tarfile.open(f"/frames/{key}.tar") as tf: tf.extractall(d)
        return d

    @modal.method()
    def ping(self, key: str = None, count: int = 0, at: int = 0) -> str:
        # (Dec 5, Fable's speed design) he is working: the card stays awake, and reads his clip's pictures ahead for about 2 s each time
        if not key or not count: return "awake"
        d = self._unpack(key, int(count))
        if not d: return "awake, no pictures yet"
        n = self.serve.read_ahead(d, key, int(count), int(at), 1.0)
        return f"awake, read {n} ahead ({len(self.serve.feats_for(key))} of {count})"

    @modal.method()
    def track(self, req: dict):
        import queue, threading
        import tarfile, time
        t, key, count = time.time(), req["dir"], int(req["count"])
        d = self._unpack(key, count) or f"/tmp/sam-frames/{key}"   # (one bundle per clip, unpacked once per card)
        req = {**req, "dir": d}
        print(f"pictures ready on the card in {time.time() - t:.1f} s", flush=True)
        stops = modal.Dict.from_name("diamond-sam-stops", create_if_missing=True)
        job, gone = req["job"], threading.Event()
        def stop():
            if gone.is_set(): return True
            try: return bool(stops.get(job, False))
            except Exception: return False
        q: "queue.Queue" = queue.Queue()
        def run():
            try: self.serve.track_here(req, q.put, stop=stop)
            except Exception as e: q.put({"error": str(e)[:300]})
            finally: q.put(None)
        threading.Thread(target=run, daemon=True).start()
        try:   # (Dec 5: one message per picture halved the speed on the way back - lines go in small batches, at least 4 times a second)
            end = False
            while not end:
                batch = [q.get()]
                t0 = time.time()
                while batch[-1] is not None and time.time() - t0 < 0.25:
                    try: batch.append(q.get(timeout=max(0.01, 0.25 - (time.time() - t0))))
                    except queue.Empty: break
                if batch[-1] is None: end = True; batch.pop()
                if batch: yield batch
        finally:
            gone.set()   # (the Mac stopped reading: the job ends at its next 16 pictures)
