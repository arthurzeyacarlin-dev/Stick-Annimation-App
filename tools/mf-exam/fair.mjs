// MF EXAM - IS A CASE FAIR?  Every case gets a CLASS. The headline score is the FAIR class; every other class stays in the exam on its own line.
//   import { classOf, FAIR, NOT_SCORED }        node fair.mjs   -> the saved picker answers again, by class (no Meta, no card)
// Classes, first that fits:
//   NOT SCORED: broken key            the key is not one steady thing (hand-checked, thing-kinds.json) - never run, never scored
//   background region                 the key is scenery (ground, bushes), not a drawn thing
//   pieces keyed as one               several separate same-colour pieces in one key (the 3 red rings): a dab on one has no single meaning
//   tiny part of a bigger thing       a part under about 1600 px (tail light, the mark on the frisbee)
//   hard start: ...                   on the start picture the thing is a sliver (under 25% of its median size) or under 1500 px. Arthur starts where he sees the thing clearly
//   black copy, joined to other ink   all-black copy and over 25% of the band 10-16 px outside the thing is other ink: no line shows where the thing ends
//   part, meaning open                a dab / scribble / rub-out on ONE colour region of a many-coloured thing (trunk, coat): region or whole thing? (its fills stay fair)
//   FAIR                              all the rest: a clear start on a whole drawn thing, or a fill of one colour region
//   FAIR (kind not hand-checked)      as FAIR by the measured classes, but nobody looked at what the key thing is (the locked clips: they stay unseen)
import fs from "node:fs"; import { HERE, DATA, load, keyOf, readJson } from "./lib.mjs";
const J = f => JSON.parse(fs.readFileSync(f, "utf8")), kinds = J(HERE + "/thing-kinds.json"), keys = {}, keyJson = c => keys[c] ??= J(`${DATA}/keys/${c}/key.json`);
export const CLEAR = { share: 0.25, px: 1500 }, JOIN = 0.25, FAIR = "FAIR", NOT_SCORED = "NOT SCORED: broken key";
/** the thing on its start picture: its size there, its median visible size (full-size pixels, final keys) */
export function startOf(clip, k, picture) { const t = keyJson(clip).things.find(x => x.k === k); if (!t) return { start: 0, median: 0, share: 0, hard: "hard start: the thing is not in the key" };
  const vis = t.area.filter((a, i) => a >= 30 && t.known[i] !== 0).sort((a, b) => a - b), median = vis.length ? vis[vis.length >> 1] : 0, start = t.area[picture] ?? 0, share = median ? start / median : 0;
  const hard = median < CLEAR.px ? "hard start: a tiny thing (median under 1500 px)" : share < CLEAR.share ? "hard start: a sliver (under 25% of its usual size)" : start < CLEAR.px ? "hard start: small (under 1500 px)" : null;
  return { start, median, share: Math.round(share * 1000) / 1000, hard }; }
/** is picture i a clear start of thing t (a key.json thing)? */
export function clearStart(t, i, median) { return t.area[i] >= CLEAR.share * median && t.area[i] >= CLEAR.px; }
const JF = `${DATA}/black-join.json`; let joins = null, dirty = false;
const boxMax = (m, w, h, r) => { const a = new Uint8Array(w * h), b = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!m[y * w + x]) continue; for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) a[y * w + u] = 1; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!a[y * w + x]) continue; for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) b[v * w + x] = 1; } return b; };
/** share of OTHER INK in the band 10-16 px outside the thing (its fill + own outline + rim) on a picture. In an all-black copy that ink has no line against the thing. */
export async function joinOf(clip, k, picture) { joins ??= fs.existsSync(JF) ? J(JF) : fs.existsSync(`${DATA}/black-join-tuning.json`) ? J(`${DATA}/black-join-tuning.json`) : {}; const id = `${clip}/k${k}/${picture}`; if (id in joins) return joins[id];
  const lab = await keyOf(clip, picture); let v = null; if (lab) { const { w, h, d } = lab; let x0 = w, x1 = -1, y0 = h, y1 = -1; for (let q = 0; q < d.length; q++) if (d[q] === k || d[q] === 100 + k || d[q] === 200 + k) { const x = q % w, y = (q / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 >= 0) { x0 = Math.max(0, x0 - 20); y0 = Math.max(0, y0 - 20); x1 = Math.min(w - 1, x1 + 20); y1 = Math.min(h - 1, y1 + 20); const W = x1 - x0 + 1, H = y1 - y0 + 1, m = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const c = d[(y0 + y) * w + x0 + x]; if (c === k || c === 100 + k || c === 200 + k) m[y * W + x] = 1; }
      const near = boxMax(m, W, H, 10), far = boxMax(m, W, H, 16), p = await load(`${keyJson(clip).dir}/layers/${String(picture).padStart(4, "0")}.png`); let band = 0, ink = 0; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const q = y * W + x; if (far[q] && !near[q]) { band++; if (p.d[4 * ((y0 + y) * w + x0 + x) + 3] >= 128) ink++; } } v = Math.round(1000 * ink / Math.max(1, band)) / 1000; } }
  joins[id] = v; dirty = true; return v; }
/** write the measured joins (whole file, then put in place) */
export function saveJoins() { if (!dirty) return; fs.writeFileSync(JF + ".part", JSON.stringify(joins, null, 0)); fs.renameSync(JF + ".part", JF); dirty = false; }
export const kindOf = (clip, k) => kinds[`${clip}/k${k}`] ?? { kind: "not looked at", what: "", fair: "?" };
/** the class of a case {clip, source, k, picture, stroke}  ->  { cls, fair, kind, start, median, share, join } */
export async function classOf(c) { const kd = kindOf(c.clip, c.k).kind, s = startOf(c.clip, c.k, c.picture), fill = /fill/.test(c.stroke), join = c.source === "black" && kd !== "broken" ? await joinOf(c.clip, c.k, c.picture) : null;
  const cls = kd === "broken" ? NOT_SCORED : kd === "background" ? "background region" : kd === "pieces" ? "pieces keyed as one" : kd === "tiny-part" ? "tiny part of a bigger thing" : s.hard ? s.hard
    : join !== null && join > JOIN ? "black copy, joined to other ink" : kd === "object-part" && !fill ? "part, meaning open (dab, scribble or rub-out on one colour region)" : kd === "not looked at" ? "FAIR (kind not hand-checked)" : FAIR;
  return { cls, fair: cls.startsWith("FAIR"), kind: kd, start: s.start, median: s.median, share: s.share, join }; }
/** a case from its id (for saved results) */
export const caseOfId = id => { const [clip, source, kk, p, stroke, edit] = id.split("/"); return { id, clip, source, k: Number(kk.slice(1)), picture: Number(p), stroke: stroke.replace(/-/g, " "), edit: (edit ?? "").replace(/-/g, " ") }; };
/** classes in report order: FAIR first, NOT SCORED last */
export const classOrder = list => [...new Set(list)].sort((a, b) => (a.startsWith("FAIR") ? 0 : a.startsWith("NOT") ? 2 : 1) - (b.startsWith("FAIR") ? 0 : b.startsWith("NOT") ? 2 : 1) || (a < b ? -1 : 1));
const pct = (n, d) => d ? (100 * n / d).toFixed(1) + "%" : "-";
if (process.argv[1]?.endsWith("fair.mjs")) { // the picker's saved answers again, by class
  const rep = [], say = s => { rep.push(s); console.log(s); }, rows = []; for (const l of fs.readFileSync(`${DATA}/picker-tuning.jsonl`, "utf8").trim().split("\n")) { const r = JSON.parse(l); rows.push({ ...r, ...caseOfId(r.id) }); }
  const wholeThings = new Set(rows.filter(r => !/fill/.test(r.stroke)).map(r => r.clip + "/" + r.k)), whole = rows.filter(r => wholeThings.has(r.clip + "/" + r.k)); for (const r of whole) Object.assign(r, await classOf(r)); saveJoins();
  const right = x => x.recall >= 0.9 && x.precision >= 0.9;
  const levels = r => { const c = r.answers.filter(x => x.holds >= 0.9 && !x.half).sort((x, y) => x.px - y.px), L = []; for (const x of c) { const l = L[L.length - 1]; if (l && x.px <= 1.12 * l.px) { const v = l.votes + 1; if (x.sure > l.sure) L[L.length - 1] = { ...x }; L[L.length - 1].votes = v; } else L.push({ ...x, votes: 1 }); } return L; };
  const RULES = { "smallest (today)": L => 0, "surest": L => L.reduce((b, x, i) => x.sure > L[b].sure ? i : b, 0), "most asks agree, then surest": L => L.reduce((b, x, i) => x.votes > L[b].votes || (x.votes === L[b].votes && x.sure > L[b].sure) ? i : b, 0) };
  const res = (r, rule) => { const L = levels(r); if (!L.length) return { ok: false, tap: false, any: false, why: "no answer holds the stroke" }; const i = rule(L), ok = right(L[i]), tap = ok || (i > 0 && right(L[i - 1])) || (i < L.length - 1 && right(L[i + 1])), any = L.some(right); let why = ok ? "" : tap ? "one tap away" : any ? "two or more taps away" : "no level is the thing";
    if (why === "no level is the thing") { const top = L.reduce((b, x) => x.recall + x.precision > b.recall + b.precision ? x : b, L[0]); why += top.recall >= 0.9 ? ": all BIGGER" : top.precision >= 0.9 ? ": all only a PIECE" : ": something else"; } return { ok, tap, any, why }; };
  const line = (name, set) => { let s = "  " + name.slice(0, 66).padEnd(67) + String(set.length).padStart(4) + " "; for (const ru of Object.values(RULES)) { const x = set.map(r => res(r, ru)); s += " | " + pct(x.filter(y => y.ok).length, set.length).padStart(6) + " " + pct(x.filter(y => y.tap).length, set.length).padStart(6); } return s + " | " + pct(set.map(r => res(r, RULES.surest)).filter(y => y.any).length, set.length).padStart(6); };
  const head = "  " + "".padEnd(67) + "   n  | smallest: right, 1 tap | surest: right, 1 tap | most agree: right, 1 tap | some level right";
  const group = (title, set, f, order) => { say("\n" + title + "\n" + head); const m = {}; for (const r of set) (m[f(r)] ??= []).push(r); for (const k of (order ? order(Object.keys(m)) : Object.keys(m).sort())) say(line(k, m[k])); };
  const scored = whole.filter(r => r.cls !== NOT_SCORED), fair = whole.filter(r => r.fair);
  say(`THE PICKER ALONE, BY CLASS (the saved answers of ${rows.length} strokes; ${whole.length} are on things where a whole thing is meant; Meta base+ on this Mac). default right, right within one tap.`);
  say(`A clear start = the thing is >= ${CLEAR.share * 100}% of its median size and >= ${CLEAR.px} px on the start picture. Black copy joined = over ${JOIN * 100}% other ink just outside the thing.`);
  say("\nTHE HEADLINE - THE FAIR CLASS\n" + head); say(line("FAIR", fair)); group("the fair class by stroke", fair, r => r.stroke); group("the fair class by source", fair, r => r.source); group("the fair class by key thing", fair, r => `${r.clip.slice(0, 8)} k${r.k}: ${kindOf(r.clip, r.k).what.slice(0, 44)}`);
  group("EVERY CLASS ON ITS OWN LINE", whole, r => r.cls, classOrder); say(line("(all classes together, as first reported)", scored));
  for (const [name, ru] of [["surest", RULES.surest], ["most asks agree, then surest", RULES["most asks agree, then surest"]]]) { const fails = fair.filter(r => !res(r, ru).ok), m = {}; for (const r of fails) (m[res(r, ru).why] ??= []).push(r.id);
    say(`\nFAILURES in the fair class, rule "${name}": ${fails.length} of ${fair.length}`); for (const [k, v] of Object.entries(m).sort((x, y) => y[1].length - x[1].length)) say(`  ${String(v.length).padStart(4)}  ${k}\n${v.map(x => "          " + x).join("\n")}`);
    const big = whole.filter(r => res(r, ru).why === "no level is the thing: all BIGGER"), bm = {}; for (const r of big) bm[r.cls] = (bm[r.cls] || 0) + 1; say(`  the "every answer BIGGER" class over all ${whole.length} strokes: ${big.length} = ` + classOrder(Object.keys(bm)).map(k => `${bm[k]} ${k}`).join("; ")); }
  fs.writeFileSync(`${DATA}/picker-tuning-score-fair.txt.part`, rep.join("\n") + "\n"); fs.renameSync(`${DATA}/picker-tuning-score-fair.txt.part`, `${DATA}/picker-tuning-score-fair.txt`); }
