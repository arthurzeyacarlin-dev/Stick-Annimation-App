// THE EXAM'S RUNNER FOR THE ONE PATH.   node one-runner.mjs <case.json>      (contract: run.mjs "exam")
//   run it from hand-editor/:  ONE_TAG=x node run.mjs exam tuning --class fair --name NAME --runner "node --experimental-strip-types --no-warnings tools/mf-exam/one-runner.mjs"
//   node one-runner.mjs lines <run name>     put the card lines into every case folder of a FINISHED run (from the saved lines of ONE_TAG; no card, no put)
// THE CARD LINES ARE KEPT PER CASE (Dec 6): next to case.json lie lines.ndjson (the door's answer the put was made from: the grid line with Meta's
// levels, then one mask per picture, then the cost) and, for a drag case, lines-drag.ndjson. So a fault AFTER the pick (the follow, a twin, the
// put) can be told apart later without paying the card again. They are clones of the saved lines (no extra disk on this Mac).
// Everything is written under MF_EXAM_DATA (lib.mjs DATA), never inside hand-editor: the app copy does not re-compile.
// One case = his stroke -> the door of serve2.py (the card: Meta picks and follows) -> the app's REAL find + put (v1FixVersion.makeFixVersion ->
// trackServer MF_PATH=one -> thingTrack.ts -> the put), on a separate clone of the version. The result pictures go to case.out as NNNN.png.
// The LAST line printed is {"cardSeconds": n, "levels": k}.
// MONEY: the card is asked ONCE per stroke; its lines are saved (DATA/runner/lines-<ONE_TAG>/) and every later case of that stroke (recolour and
// take off, its taps, a re-run of the exam) is served from them. cardSeconds of a case = what ITS OWN asks cost when they were made.
// ONE_AHEAD=1 (only for a FULL run, where every stroke of a group is a case): on the first case of a "thing + start picture" all the strokes
// of that group are asked back to back while the card is awake - it keeps one run per thing, so strokes that pick the same thing cost about a
// second instead of a new follow. Off by default: in a sample most of those strokes are never judged.
// env: ONE_DOOR (default http://127.0.0.1:58798), ONE_TAG (default "a": give a new tag after serve2.py is redeployed, old lines are then not used),
//      ONE_NO_CARD=1 (never ask the card: a case without saved lines fails).
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import crypto from "node:crypto"; import { spawnSync } from "node:child_process";
import { DATA, out } from "./lib.mjs";
const HE = "/Users/arthurcarlin/Projects/diamond-review/hand-editor/", EX = HE + "tools/mf-exam/";
const DOOR = process.env.ONE_DOOR || "http://127.0.0.1:58798", TAG = process.env.ONE_TAG || "a", LINES = `${DATA}/runner/lines-${TAG}`, VERS = `${DATA}/runner/versions`; out(LINES + "/x");
/** a saved lines file is laid into a case folder (a clone: no extra disk; a plain copy where the disk cannot clone) */
const keep = (file, caseDir, name) => { const o = out(caseDir + "/" + name); fs.rmSync(o, { force: true }); if (spawnSync("cp", ["-c", file, o]).status) fs.copyFileSync(file, o); };
const BACK = process.argv[2] === "lines" ? `${DATA}/exam/${process.argv[3]}` : null, CASES = BACK ? fs.readdirSync(BACK).map(d => `${BACK}/${d}/case.json`).filter(f => fs.existsSync(f)).sort() : [process.argv[2]];
let cj = JSON.parse(fs.readFileSync(CASES[0], "utf8")), [clip, source, kk] = cj.id.split("/"), hw = cj.w >> 1, hh = cj.h >> 1; const used = {};
const log = (...a) => console.error("[runner]", ...a);
/** his stroke (the app's seed form, picture pixels) at half size, as thingTrack.strokeOf makes it, packed as the door reads it */
function halfPacked(s) { const b = Buffer.from(s.bits, "base64"), on = new Uint8Array(hw * hh); let x0 = hw, y0 = hh, x1 = -1, y1 = -1;
  for (let v = 0; v < s.h; v++) for (let u = 0; u < s.w; u++) { const q = v * s.w + u; if (!(b[q >> 3] & (128 >> (q & 7)))) continue; const X = (s.x + u) >> 1, Y = (s.y + v) >> 1; if (X < 0 || Y < 0 || X >= hw || Y >= hh) continue; on[Y * hw + X] = 1; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, o = Buffer.alloc(Math.ceil(w * h / 8)); let count = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[(y0 + y) * hw + x0 + x]) { const q = y * w + x; o[q >> 3] |= 128 >> (q & 7); count++; }
  return { x0, y0, w, h, count, bits: o.toString("base64") }; }
const loopOf = d => [Math.floor(d.box[0] / 2), Math.floor(d.box[1] / 2), Math.ceil(d.box[2] / 2), Math.ceil(d.box[3] / 2)];
const nameOf = (stroke, picture, level, drag) => crypto.createHash("sha1").update([cj.layers.replace(DATA + "/", EX + "data/") /* (the name does not change when the exam data moves: the all-black copies are named by their place before the move) */, cj.count, picture, stroke.x, stroke.y, stroke.w, stroke.h, stroke.bits, level ?? "", drag ? `${drag.picture}:${loopOf(drag).join(",")}` : ""].join("|")).digest("hex").slice(0, 20);
const parse = txt => { let head = null, done = null; for (const l of txt.split("\n")) { if (l.includes('"grid"')) head = JSON.parse(l); else if (l.includes('"done"')) done = JSON.parse(l); } return { head, done }; };
/** the door's lines for one ask: saved ones, else the card (saved when it answered to the end) */
async function ask(stroke, picture, level, drag, mine = true) { const f = `${LINES}/${nameOf(stroke, picture, level, drag)}.ndjson`; if (mine) used[drag ? "lines-drag.ndjson" : "lines.ndjson"] = f; if (fs.existsSync(f)) return { txt: fs.readFileSync(f, "utf8"), fresh: false };
  if (process.env.ONE_NO_CARD || BACK) throw new Error("no saved lines for this ask and ONE_NO_CARD is set");
  const body = { stream: true, layers: cj.layers, clip: cj.layers, job: Math.random().toString(36).slice(2, 10), count: cj.count, own: picture, hw, hh, whole: false, mask: halfPacked(stroke), ...(level !== undefined && level !== null ? { level } : {}), more: drag ? [{ picture: drag.picture, x0: 0, y0: 0, w: 1, h: 1, count: 0, bits: "AA==", kind: "box", loop: loopOf(drag) }] : [] };
  const r = await fetch(DOOR + "/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(900000) }), txt = await r.text(), { head, done } = parse(txt);
  if (!head || !done) throw new Error("the card did not answer to the end: " + txt.slice(-300)); fs.writeFileSync(f, txt); log(`card: picture ${picture}${level != null ? ` level ${level}` : ""}${drag ? ` + box on ${drag.picture}` : ""}: ${done.track_s} s, his pick ${head.levels?.[head.level]?.count} px, followed ${head.thing?.count} px`); return { txt, fresh: true }; }
if (BACK) { let n = 0; for (const f of CASES) { cj = JSON.parse(fs.readFileSync(f, "utf8")); for (const k of Object.keys(used)) delete used[k];   // (a finished run: only the lines, by the same steps as below)
    try { const b = await ask(cj.stroke, cj.picture, undefined, null), h = parse(b.txt).head, n0 = h.levels?.length ?? 1; let lv; if (cj.tap) { lv = Math.max(0, Math.min(n0 - 1, h.level + cj.tap)); if (lv !== h.level) await ask(cj.stroke, cj.picture, lv, null); else lv = undefined; } if (cj.drag) await ask(cj.stroke, cj.picture, lv, cj.drag);
      for (const [name, file] of Object.entries(used)) keep(file, path.dirname(f), name); n++; } catch (e) { log("no saved lines for", cj.id, cj.tap ? "tap " + cj.tap : "", cj.drag ? "drag" : ""); } }
  console.log(`the card lines are in ${n} of ${CASES.length} case folders of ${BACK}`); process.exit(0); }
// ---- the card: this case's lines (and, when the card has to be asked, every other stroke of the same thing + start picture while it is awake) ----
let base = await ask(cj.stroke, cj.picture, undefined, null);
if (base.fresh && process.env.ONE_AHEAD === "1" && !process.env.ONE_NO_CARD) { try { const { strokeFor } = await import(EX + "strokes.mjs"), { DATA, readJson, toSeed } = await import(EX + "lib.mjs"); const sib = readJson(`${DATA}/cases-tuning.json`).filter(c => c.clip === clip && c.source === source && "k" + c.k === kk && c.picture === cj.picture), seen = new Set();
    for (const c of sib) { if (seen.has(c.stroke)) continue; seen.add(c.stroke); const m = await strokeFor(c); if (!m) continue; await ask(toSeed(m, cj.w, cj.h), cj.picture, undefined, null, false); } } catch (e) { log("the other strokes of this group were not asked ahead:", String(e).slice(0, 200)); } }
let { head, done } = parse(base.txt), levels = head.levels?.length ?? 1, level, cardSeconds = done.track_s;
if (cj.tap) { level = Math.max(0, Math.min(levels - 1, head.level + cj.tap)); if (level !== head.level) { base = await ask(cj.stroke, cj.picture, level, null); const p = parse(base.txt); head = p.head; cardSeconds += p.done.track_s; } else level = undefined; }
let dragTxt = null; if (cj.drag) { const d = await ask(cj.stroke, cj.picture, level, cj.drag); dragTxt = d.txt; cardSeconds += parse(d.txt).done.track_s; }
for (const [name, file] of Object.entries(used)) keep(file, path.dirname(process.argv[2]), name);   // (kept per case, before the put: a put that fails still leaves the card's answer to look at)
// ---- the app: a separate clone of the version (the put replaces files in its copy; and no saved drags of Arthur's ride along) ----
const key = JSON.parse(fs.readFileSync(`${EX}data/keys/${clip}/key.json`, "utf8")), ver = `${VERS}/${clip}-${source}/v1`;
if (!fs.existsSync(ver + "/layers")) { fs.rmSync(path.dirname(ver), { recursive: true, force: true }); fs.mkdirSync(ver, { recursive: true }); for (const e of fs.readdirSync(key.dir)) if (e !== "layers") { if (spawnSync("cp", ["-Rc", key.dir + "/" + e, ver + "/" + e]).status) throw new Error("clone failed: " + e); } if (spawnSync("cp", ["-Rc", cj.layers, ver + "/layers"]).status) throw new Error("clone of the pictures failed"); }
const srv = http.createServer((q, s) => { let b = ""; q.on("data", d => b += d); q.on("end", () => { if (q.method === "POST" && q.url === "/track") { let more = []; try { more = JSON.parse(b).more ?? []; } catch { } s.writeHead(200, { "Content-Type": "application/x-ndjson" }); s.end(more.length && dragTxt ? dragTxt : base.txt); } else { s.writeHead(200, { "Content-Type": "application/json" }); s.end('{"ok":true}'); } }); });
await new Promise(go => srv.listen(0, "127.0.0.1", go)); process.env.SAM_URL = `http://127.0.0.1:${srv.address().port}`; process.env.MF_PATH = "one"; process.env.MF_NO_LOG = "1";
const _log = console.log; console.log = (...a) => console.error(...a);   // (the app's own lines go to stderr: the last line of stdout is the runner's)
const V = await import(HE + "src/lib/ai/v1Animator/v1FixVersion.ts"), newDir = `${cj.out}.work/new`; fs.rmSync(`${cj.out}.work`, { recursive: true, force: true }); fs.mkdirSync(`${cj.out}.work`, { recursive: true });
const rep = JSON.parse(fs.readFileSync(ver + "/report.json", "utf8")), blocks = []; let n = 0; for (const q of rep.blocks ?? [{ id: "b1", frames: rep.count ?? cj.count }]) { blocks.push({ id: q.id, firstFrame: q.firstFrame ?? n, frames: q.frames }); n += q.frames; }
const s = cj.stroke, to = cj.edit === "take off" ? null : cj.to, track = { own: cj.picture, x: s.x, y: s.y, w: s.w, h: s.h, bits: s.bits, ...(level !== undefined ? { level } : {}), ...(typeof cj.part === "boolean" ? { part: cj.part } : {}) };
const opOf = p => ({ picture: p, recolor: { to, box: [s.x, s.y, s.w, s.h], track: { ...track } }, ...(to === null ? { erase: [] } : {}) });
// (his one drag: the app's own way - the find with a start box on that picture - before the put, so the put uses the track with his fact in it)
if (cj.drag) await V.followFixOps(ver, opOf(cj.picture), 0, n - 1, undefined, { picture: cj.drag.picture, dx: 0, dy: 0, box: cj.drag.box });
await V.makeFixVersion({ prevDir: ver, newDir, blocks, ops: Array.from({ length: n }, (_, p) => opOf(p)), mirror: false });
const names = fs.readdirSync(newDir + "/layers").filter(f => f.endsWith(".png")).sort(); fs.mkdirSync(cj.out, { recursive: true });
names.forEach((f, i) => { const o = `${cj.out}/${String(i).padStart(4, "0")}.png`; fs.rmSync(o, { force: true }); if (spawnSync("cp", ["-c", `${newDir}/layers/${f}`, o]).status) fs.copyFileSync(`${newDir}/layers/${f}`, o); });
fs.rmSync(`${cj.out}.work`, { recursive: true, force: true }); srv.close();
_log(JSON.stringify({ cardSeconds: +cardSeconds.toFixed(1), levels })); process.exit(0);
