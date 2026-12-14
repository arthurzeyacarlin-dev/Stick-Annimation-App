# (Dec 6, PM) THE BUILD CARD WITH THE COST LEVERS: modal_app_cost2.py without its measuring-only parts (no card-lifetime line, no lifetime Dict).
# (Dec 6, the COST builder) THE COST TEST CARD "diamond-sam-cost2": a copy of modal_app_build.py that runs serve2.py through serve2_cost.py
# (the same answers, fewer card seconds). SAM_COST = the levers that are on; SAM_GPU / SAM_IDLE / SAM_CPU / SAM_MEM = the card.
# Deploy:  SAM_APP=diamond-sam-cost2 SAM_COST='{...}' sam-test/venv/bin/modal deploy sam-test/modal_app_cost2.py
# (Dec 6, the one path) THE BUILDER'S OWN TEST CARD "diamond-sam-build": a copy of modal_app_cost.py (same snapshot design, L4) that runs
# serve2.py (pick -> follow with twins as rivals -> fix). The app's own cards (diamond-sam, diamond-sam-cost) are NOT touched by this file.
# 1 core, 6 GB. Deploy (only with Arthur's OK for card money):  sam-test/venv/bin/modal deploy sam-test/modal_app_build.py
# The Mac's door for it:  SAM_PORT=58797 SAM_REMOTE=diamond-sam-build ./venv/bin/python serve2.py
# (Dec 5 night, Arthur: "cost first, speed second... under half a penny") THE CHEAP CARD, a test copy of modal_app.py: Meta is loaded into
# normal memory once and SAVED (Modal memory snapshot, CPU only - the GPU snapshot was the one that crashed); each wake restores it and moves
# it onto the card in about a second instead of 8 s. Same serve.py, same model, same size: the same answers.
# (Dec 5, Oliver: "Yes, set it up") MULTI-FRAME'S AI TRACKER ON A RENTED GRAPHICS CARD (Modal, L4), in Oliver's Modal account.
# The SAME serve.py that runs on the Mac runs here (SAM_DEVICE=cuda). The Mac's serve.py (SAM_REMOTE=diamond-sam) sends each clip's
# pictures once (volume "diamond-sam-frames") and passes the card's lines on to the app, so the app itself is unchanged.
# Money: the card sleeps 20 s after the last ask (no idle bill), a job ends itself after 150 s, at most 2 cards at once.
# Deploy:  sam-test/venv/bin/modal deploy sam-test/modal_app.py
import os, pathlib
import modal, modal.experimental

HERE = pathlib.Path(__file__).parent
APP = os.environ.get("SAM_APP", "diamond-sam-build")   # (a second name for side-by-side tests: diamond-sam-512)
app = modal.App(APP)
frames = modal.Volume.from_name("diamond-sam-frames", create_if_missing=True)

CKPT_FILE = {"tiny": "sam2.1_hiera_tiny.pt", "base": "sam2.1_hiera_base_plus.pt", "large": "sam2.1_hiera_large.pt"}[os.environ.get("SAM_MODEL", "base")]   # (Dec 5: other sizes tested side by side as their own app)
image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch==2.5.1", "torchvision==0.20.1", "hydra-core>=1.3.2", "iopath>=0.1.10", "pillow>=9.4.0", "numpy<2", "tqdm")
    .env({"SAM_DEVICE": "cuda", "SAM_MODEL": os.environ.get("SAM_MODEL", "base"), "SAM_SIZE": os.environ.get("SAM_CARD_SIZE", "1024"),
          "SAM_STRIDE": "4", "SAM_CKPT": "/ckpt", "SAM_CACHE": "/tmp/sam-frames", "PYTHONPATH": "/root",
          "SAM_COST": os.environ.get("SAM_COST", "{}"), "SAM_FEATS_MAX": os.environ.get("SAM_FEATS_MAX", "240"), "SAM_STOP_THREAD": os.environ.get("SAM_STOP_THREAD", "0"), "SAM_SLEEP_AFTER": os.environ.get("SAM_SLEEP_AFTER", "0"), "SAM_SINGLE": os.environ.get("SAM_SINGLE", "0"), **{k: os.environ.get(k, "0") for k in ("SAM_SURE", "SAM_RIVAL", "SAM_SNAP", "SAM_THIN", "SAM_AGREE", "SAM_LOOP", "SAM_LOOP_CAP", "SAM_ONE", "SAM_LEVEL_REF")}, "SAM_APP_NAME": APP})
    # (Dec 7, the editor: Google DeepMind's point tracker BootsTAPIR - Apache 2.0 code and weights - asked only for a part or a drawing, serve2.carry_here)
    .apt_install("git", "wget").pip_install("dm-tree", "einshape")
    .run_commands("git clone https://github.com/google-deepmind/tapnet.git /opt/tapnet && cd /opt/tapnet && git checkout -q main",
                  "mkdir -p /ckpt && wget -q -O /ckpt/bootstapir_v2.pt https://storage.googleapis.com/dm-tapnet/bootstap/bootstapir_checkpoint_v2.pt")
    .env({"PYTHONPATH": "/root:/opt/tapnet", "SAM_TAP_CKPT": "/ckpt/bootstapir_v2.pt"})
    # (Dec 8: LaMa big-lama, Apache 2.0 - fills only what no picture ever showed behind an erased thing, serve2.fill_here; loaded when first asked)
    .run_commands("wget -q -O /ckpt/big-lama.pt https://github.com/Sanster/models/releases/download/add_big_lama/big-lama.pt")
    .env({"LAMA_CKPT": "/ckpt/big-lama.pt", "SURF_RES": os.environ.get("SURF_RES", "256")})
    .add_local_file(HERE / "ckpt" / CKPT_FILE, "/ckpt/" + CKPT_FILE, copy=True)
    .add_local_dir(HERE / "sam2-code" / "sam2", "/root/sam2", ignore=["**/__pycache__", "**/*.so"])
    .add_local_file(HERE / "serve.py", "/root/serve.py")
    .add_local_file(HERE / "serve2.py", "/root/serve2.py")
    .add_local_file(HERE / "serve2_cost.py", "/root/serve2_cost.py")
)


# (Dec 5, money: card $0.000206/s + 2 cores + 8 GB = about 0.025 c a second, so under 1 c = under 40 card-seconds per edit, waking and
# waiting included.) The card is saved in a ready state (model already on it), so waking takes seconds and it can sleep 5 s after a job.
@app.cls(image=image, gpu=os.environ.get("SAM_GPU", "L4"), cpu=float(os.environ.get("SAM_CPU", "1")), memory=int(os.environ.get("SAM_MEM", "6144")), timeout=150, scaledown_window=int(os.environ.get("SAM_IDLE", "4")), max_containers=int(os.environ.get("SAM_CARDS", "2")),
         volumes={"/frames": frames}, enable_memory_snapshot=True)   # (Dec 5: the experimental GPU snapshot made the card's memory manager crash on long clips - off; the card is kept awake while he works instead)
class Tracker:
    @modal.enter(snap=True)
    def load(self):
        # (saved once: Meta built in normal memory - no card is attached while the snapshot is made)
        import time
        t = time.time()
        os.environ["SAM_DEVICE"] = "cpu"
        import serve, serve2, serve2_cost
        serve2_cost.load_model()
        import serve2; serve2.tap_model(); self.tap = serve2.TAP   # (Dec 7: the point tracker, saved in the snapshot with Meta)
        self.serve = serve; self.serve2 = serve2_cost
        print(f"model in memory (snapshot) in {time.time() - t:.1f} s", flush=True)

    @modal.enter(snap=False)
    def on_card(self):
        # (every wake: the saved Meta is moved onto the card; serve.py reads DEVICE when it runs, so from here on everything is on the card)
        import time, torch
        t = time.time(); self.life = {"enter": t, "id": os.environ.get("MODAL_TASK_ID", "")}
        self.serve.P.to("cuda"); self.serve.DEVICE = "cuda"; os.environ["SAM_DEVICE"] = "cuda"
        if self.tap.get("m") is not None: self.tap["m"].to("cuda")
        torch.cuda.synchronize()
        print(f"model on the card in {time.time() - t:.1f} s (from the snapshot)", flush=True)
        self.life["on_card"] = round(time.time() - t, 2); self.life["gpu"] = torch.cuda.get_device_name(0)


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
        if os.environ.get("SAM_SLEEP_AFTER") == "1":
            modal.experimental.stop_fetching_inputs()
        if not key or not count: return "awake"
        d = self._unpack(key, int(count))
        if not d: return "awake, no pictures yet"
        n = self.serve.read_ahead(d, key, int(count), int(at), 1.0)
        return f"awake, read {n} ahead ({len(self.serve.feats_for(key))} of {count})"

    @modal.method()
    def track(self, req: dict):
        import queue, threading
        import tarfile, time
        # (Dec 6, SAM_SINGLE=1: this card takes THIS job and no other, said at the job's START. Said only at its end (SAM_SLEEP_AFTER), the next
        # request could be handed to this card in the moment it goes to sleep: it answered one line, slept, and the request waited about 45 s
        # for Modal to give it to a new card - 15:15:29, a 21 s job took 73 s; about 12 such waits in the door's last 130 jobs.)
        if os.environ.get("SAM_SINGLE") == "1": modal.experimental.stop_fetching_inputs()
        t, key, count = time.time(), req["dir"], int(req["count"])
        d = self._unpack(key, count) or f"/tmp/sam-frames/{key}"   # (one bundle per clip, unpacked once per card)
        req = {**req, "dir": d}
        print(f"pictures ready on the card in {time.time() - t:.1f} s", flush=True)
        card = {**self.life, "start": t, "unpack_s": round(time.time() - t, 2)}
        stops = modal.Dict.from_name("diamond-sam-stops", create_if_missing=True)
        job, gone = req["job"], threading.Event()
        if os.environ.get("SAM_STOP_THREAD") == "1":   # (cost: "has the Mac said stop?" is asked beside the job, every half second, not inside it)
            said = threading.Event()
            def watch():
                while not gone.is_set() and not said.is_set():
                    try:
                        if stops.get(job, False): said.set()
                    except Exception: pass
                    gone.wait(0.5)
            threading.Thread(target=watch, daemon=True).start()
            def stop(): return gone.is_set() or said.is_set()
        else:
            def stop():
                if gone.is_set(): return True
                try: return bool(stops.get(job, False))
                except Exception: return False
        q: "queue.Queue" = queue.Queue()
        def run():
            try: self.serve2.track_here(req, q.put, stop=stop)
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
            if os.environ.get("SAM_SLEEP_AFTER") == "1":   # (cost: the card goes to sleep the moment this job is done - no idle seconds paid)
                modal.experimental.stop_fetching_inputs()
