// MF EXAM - the guard's runner through the door of a build:  node guard-door.mjs <guard/requests/NAME.json> <out.ndjson>
// IT SPENDS CARD SECONDS when the door is the card's (about 15-25 a run). Used by:  node run.mjs guard "node guard-door.mjs"
// env ONE_DOOR (default http://127.0.0.1:58798, the diamond-sam-build test door). Never the app's doors.
// The request is the core builder's form {layers, count, own, seed {x,y,w,h,bits} (full-size pixels), more: [{picture, kind, loop}], level?}; it is asked
// exactly as door_run.py asks it: first without the corrections, then once more per correction (the card keeps the run). The LAST answer's lines are saved.
// The card seconds of every ask are added to data/card-seconds.json.
import fs from "node:fs"; import path from "node:path";
const HERE = path.dirname(new URL(import.meta.url).pathname), DOOR = process.env.ONE_DOOR || "http://127.0.0.1:58798", [reqFile, outFile] = process.argv.slice(2);
if (!reqFile || !outFile) { console.log("node guard-door.mjs <request.json> <out.ndjson>"); process.exit(1); }
const a = JSON.parse(fs.readFileSync(reqFile, "utf8")), first = fs.readdirSync(a.layers).filter(f => f.endsWith(".png")).sort()[0], hd = Buffer.alloc(24), fd = fs.openSync(a.layers + "/" + first, "r"); fs.readSync(fd, hd, 0, 24, 0); fs.closeSync(fd);
const hw = hd.readUInt32BE(16) >> 1, hh = hd.readUInt32BE(20) >> 1, s = a.seed, sb = Buffer.from(s.bits, "base64"), on = new Uint8Array(hw * hh); let x0 = hw, y0 = hh, x1 = -1, y1 = -1;
for (let v = 0; v < s.h; v++) for (let u = 0; u < s.w; u++) { const q = v * s.w + u; if (!(sb[q >> 3] & (128 >> (q & 7)))) continue; const X = (s.x + u) >> 1, Y = (s.y + v) >> 1; if (X < 0 || Y < 0 || X >= hw || Y >= hh) continue; on[Y * hw + X] = 1; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; }
const w = x1 - x0 + 1, h = y1 - y0 + 1, o = Buffer.alloc(Math.ceil(w * h / 8)); let count = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[(y0 + y) * hw + x0 + x]) { const q = y * w + x; o[q >> 3] |= 128 >> (q & 7); count++; }
const req = { stream: true, layers: a.layers, clip: a.layers, count: a.count, own: a.own, hw, hh, mask: { x0, y0, w, h, count, bits: o.toString("base64") }, more: [], ...("level" in a ? { level: a.level } : {}), ...(a.extra ?? {}) }; let secs = 0, txt = "";
const ask = async () => { req.job = Math.random().toString(16).slice(2, 10); const r = await fetch(DOOR + "/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(req), signal: AbortSignal.timeout(900000) }); txt = await r.text();
  const done = txt.split("\n").filter(l => l.includes('"done"')).map(l => JSON.parse(l))[0]; if (!done) throw new Error("the door did not answer to the end: " + txt.slice(-300)); secs += done.track_s || 0; console.error(`[guard-door] ${path.basename(reqFile)}: asked with ${req.more.length} correction(s): ${done.track_s} card s`); };
try { await ask(); for (const m of a.more ?? []) { req.more.push(m); await ask(); } } catch (e) { console.error("[guard-door] FAILED:", String(e).slice(0, 300)); process.exit(1); }
fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile + ".part", txt); fs.renameSync(outFile + ".part", outFile);
const tf = (process.env.MF_EXAM_DATA || "/Users/arthurcarlin/Projects/diamond-review/mf-exam-data") + "/data/card-seconds.json", tally = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, "utf8")) : { seconds: 0, runs: [] }; if (secs > 0) { tally.seconds += secs; tally.runs.push({ name: "guard " + path.basename(reqFile, ".json"), at: new Date().toISOString(), seconds: secs, cases: 1 }); fs.writeFileSync(tf + ".part", JSON.stringify(tally, null, 1)); fs.renameSync(tf + ".part", tf); }
console.log(JSON.stringify({ cardSeconds: +secs.toFixed(1) }));
