// MF EXAM - THE ANSWER KEYS (audit Part 4.1).  Colour is the key: a coloured thing's exact pixels on every picture are read from its colour.
//   node keys.mjs colour [clipDir ...]     -> data/keys/<clip>/key.json + labels/NNNN.png   (all 101 clips when none is named)
//   node keys.mjs black <clipDir>          -> data/black/<clip>/layers/NNNN.png  (the all-black copy; made on demand, big)
//   node keys.mjs strip <clip> <k> [black] -> data/strips/<clip>-k<k>-*.jpg   close-ups of EVERY picture, the key drawn on it (for the hand check)
//   node keys.mjs list                     -> the table of keys
// The label picture of a picture: value k = the FILL of thing k (its own colour), 100+k = its OUTLINE (the dark line round it that goes with it).
// Arthur's clip folders are only read.
import fs from "node:fs"; import { sharp, CLIPS, DATA, out, pad, clipId, allClips, countOf, picture, blackOf, savePng, boxOf, dilate, pieces, readJson, writeJson, keyOf, thingOf, typeOf } from "./lib.mjs";
const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), lumOf = c => (c[0] * 299 + c[1] * 587 + c[2] * 114) / 1000;
/** the clip's colours: every colour the animator measured (colours.json), the same colour of different steps joined */
export function seedsOf(dir) { let j; try { j = readJson(dir + "/colours.json"); } catch { return []; } const all = []; for (const s of j.steps ?? []) for (const c of s.colours ?? []) all.push({ rgb: hexRgb(c.hex), share: c.share || 1e-4 });
  const g = []; for (const c of all.sort((a, b) => b.share - a.share)) { const m = g.find(x => dist(x.rgb, c.rgb) < 30); if (m) { m.n++; } else g.push({ rgb: c.rgb, n: 1 }); }
  const keep = g.filter(x => { const m = (x.rgb[0] + x.rgb[1] + x.rgb[2]) / 3; x.grey = dist(x.rgb, [m, m, m]); return x.grey >= 25; });
  for (const x of keep) { let near = 1e9; for (const y of keep) if (y !== x) near = Math.min(near, dist(x.rgb, y.rgb)); x.T = Math.max(18, Math.min(50, 0.45 * near, 0.6 * x.grey)); x.lum = lumOf(x.rgb); x.hex = "#" + x.rgb.map(v => v.toString(16).padStart(2, "0")).join(""); } return keep; }
/** every pixel -> 0 or the number (1..) of the colour it is */
function classify(p, seeds) { const n = p.w * p.h, cls = new Uint8Array(n), d = p.d, S = seeds.map(s => [s.rgb[0], s.rgb[1], s.rgb[2], s.T * s.T]);
  for (let q = 0, i = 0; i < n; i++, q += 4) { if (d[q + 3] < 128) continue; const r = d[q], g = d[q + 1], b = d[q + 2]; let best = 0, bd = 1e9; for (let s = 0; s < S.length; s++) { const z = S[s], e = (r - z[0]) ** 2 + (g - z[1]) ** 2 + (b - z[2]) ** 2; if (e < z[3] && e < bd) { bd = e; best = s + 1; } } cls[i] = best; } return cls; }
const maskOf = (cls, c) => { const m = new Uint8Array(cls.length); for (let i = 0; i < m.length; i++) if (cls[i] === c) m[i] = 1; return m; };
/** the separate pieces of one colour on one picture (bits up to 12 px apart are one piece: the lines drawn ON a thing, like a basketball's seams, do not split it), biggest first */
function piecesOf(m, w, h) { const b = boxOf(m, w, h); if (!b) return { list: [], lab: null, total: 0 }; const G = 6, fat = dilate(m, w, h, G, b), P = pieces(fat, w, h, { x0: Math.max(0, b.x0 - G), y0: Math.max(0, b.y0 - G), x1: Math.min(w - 1, b.x1 + G), y1: Math.min(h - 1, b.y1 + G) });
  const L = P.list.map(() => ({ n: 0, sx: 0, sy: 0, x0: w, y0: h, x1: -1, y1: -1 })); for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) { const q = y * w + x; if (!m[q]) continue; const e = L[P.lab[q] - 1]; e.n++; e.sx += x; e.sy += y; if (x < e.x0) e.x0 = x; if (x > e.x1) e.x1 = x; if (y < e.y0) e.y0 = y; if (y > e.y1) e.y1 = y; }
  const list = L.map((e, i) => ({ id: i + 1, n: e.n, cx: e.sx / Math.max(1, e.n), cy: e.sy / Math.max(1, e.n), x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1 })).filter(e => e.n).sort((a, b) => b.n - a.n); return { list, lab: P.lab, total: b.n }; }
const bigOf = list => list.length ? list.filter(e => e.n >= Math.max(30, 0.2 * list[0].n)) : [];
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
const outlineLike = (d, q, cls, i, lim) => d[q + 3] >= 128 && !cls[i] && (d[q] * 299 + d[q + 1] * 587 + d[q + 2] * 114) / 1000 < lim;
/** how thick the dark line round a fill is (0 = it has none) */
function outlineWidth(p, cls, m, lim) { const { w, h, d } = p, runs = []; let edge = 0; const b = boxOf(m, w, h); if (!b) return null;
  for (let y = b.y0; y <= b.y1; y += 2) for (let x = b.x0; x <= b.x1; x += 2) { const i = y * w + x; if (!m[i]) continue; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { let X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= w || Y >= h || m[Y * w + X]) continue; edge++; let r = 0; while (r < 14 && X >= 0 && Y >= 0 && X < w && Y < h && outlineLike(d, 4 * (Y * w + X), cls, Y * w + X, lim)) { r++; X += u; Y += v; } if (r >= 1 && r < 14) runs.push(r); } }
  runs.sort((a, b) => a - b); return edge ? { share: runs.length / edge, width: median(runs), spread: runs.length ? runs[Math.floor(0.8 * runs.length)] - median(runs) : 0 } : null; }
/** what lies just outside a thing: shares of paper, dark ink, other solid colour */
function ringOf(p, whole, w, h) { const b = boxOf(whole, w, h); if (!b) return null; const near = dilate(whole, w, h, 2, b), far = dilate(whole, w, h, 6, b), d = p.d; let n = 0, paper = 0, dark = 0;
  for (let y = Math.max(0, b.y0 - 6); y <= Math.min(h - 1, b.y1 + 6); y++) for (let x = Math.max(0, b.x0 - 6); x <= Math.min(w - 1, b.x1 + 6); x++) { const i = y * w + x; if (!far[i] || near[i]) continue; n++; const q = 4 * i; if (d[q + 3] < 128) paper++; else if ((d[q] * 299 + d[q + 1] * 587 + d[q + 2] * 114) / 1000 < 90) dark++; } return n ? { paper: paper / n, dark: dark / n, solid: (n - paper - dark) / n } : null; }
async function colourKey(dir) { const clip = clipId(dir), count = countOf(dir), seeds = seedsOf(dir), base = DATA + "/keys/" + clip; if (!seeds.length) return { clip, count, things: 0, why: "no coloured thing (all black / grey)" };
  // ---- 1. look at ~24 pictures: which colours are THINGS (one solid piece, or a steady number of pieces), which are scenery or scattered bits
  const step = Math.max(1, Math.floor(count / 24)), stat = seeds.map(() => ({ present: 0, areas: [], ks: [], held: [], ow: [], os: [], osp: [], ring: [], ratio: [] })); let W = 0, H = 0; const cover = [];
  for (let i = 0; i < count; i += step) { const p = await picture(dir, i); W = p.w; H = p.h; let a = 0; for (let q = 3; q < p.d.length; q += 4) if (p.d[q] >= 128) a++; cover.push(a / (W * H)); const cls = classify(p, seeds);
    seeds.forEach((s, c) => { const m = maskOf(cls, c + 1), P = piecesOf(m, W, H); if (P.total < 150) return; const big = bigOf(P.list), st = stat[c]; st.present++; st.areas.push(P.total); st.ks.push(big.length); st.held.push(big.reduce((x, e) => x + e.n, 0) / P.total); if (big.length > 1) st.ratio.push(big[0].n / big[big.length - 1].n);
      const o = outlineWidth(p, cls, m, Math.min(110, s.lum - 12)); if (o) { st.ow.push(o.width); st.os.push(o.share); st.osp.push(o.spread); } }); }
  const bg = median(cover) > 0.6, things = [], skipped = [];
  if (process.env.SURVEY) { seeds.forEach((s, c) => { const st = stat[c], mode = median(st.ks); console.log(clip, count, bg ? 'BG' : '', s.hex, 'T', s.T.toFixed(0), 'present', st.present + '/' + cover.length, 'area', median(st.areas), 'pieces', mode, 'steady', (st.ks.filter(k => k === mode).length / Math.max(1, st.ks.length)).toFixed(2), 'held', median(st.held).toFixed(2), 'ks', st.ks.join('')); }); return { clip }; }
  seeds.forEach((s, c) => { const st = stat[c]; if (st.present < 3) return skipped.push({ hex: s.hex, why: "on under 3 of the sampled pictures" }); if (median(st.areas) > 0.15 * W * H) return skipped.push({ hex: s.hex, why: "scenery (over 15% of the picture)" });
    const mode = median(st.ks), same = st.ks.filter(k => k === mode).length / st.ks.length; if (mode < 1 || mode > 8 || same < (mode === 1 ? 0.6 : 0.8) || median(st.held) < (mode === 1 ? 0.8 : 0.85)) return skipped.push({ hex: s.hex, why: `scattered (pieces ${mode}, steady ${same.toFixed(2)}, held ${median(st.held).toFixed(2)})` });
    const ow = median(st.os) >= 0.45 && median(st.ow) <= 7 ? median(st.ow) + 1 : 0, olShare = +median(st.os).toFixed(2); if (process.env.OL) console.log(s.hex, 'outline share', median(st.os).toFixed(2), 'width', median(st.ow), 'spread', median(st.osp), '->', ow); s.things = []; for (let j = 0; j < mode; j++) { const t = { k: things.length + 1, hex: s.hex, colour: c + 1, group: mode > 1 ? s.hex : null, twins: mode > 1 && median(st.ratio) <= 1.6, outline: ow, outlineShare: olShare, area: [], box: [], touch: [], solid: [], known: [] }; things.push(t); s.things.push(t); } s.count = mode; });
  if (!things.length || things.length > 55) return { clip, count, things: 0, why: things.length ? "over 55 things" : "no colour is one steady thing", skipped };
  // ---- 2. every picture: the label picture
  for (const s of seeds) if (s.things) { s.last = null; s.box = null; s.miss = 0; s.mem = []; }
  for (let i = 0; i < count; i++) { const p = await picture(dir, i), cls = classify(p, seeds), lab = Buffer.alloc(W * H);
    for (const [c, s] of seeds.entries()) { if (!s.things) continue; const m = maskOf(cls, c + 1), P = piecesOf(m, W, H); let give = [];   // give[j] = the pieces of thing j
      let doubt = false;
      if (s.count === 1) { // ONE thing of this colour: it is followed from picture to picture. Another thing of the same colour somewhere else (a hoop's rim beside
        // the basketball) is NOT it; where the two meet, the key says "not known" for that picture instead of guessing.
        const L = P.list.filter(e => e.n >= 12), hit = (e, B, g) => e.x0 <= B[2] + g && e.x1 >= B[0] - g && e.y0 <= B[3] + g && e.y1 >= B[1] - g; let take;
        if (!s.box) { if (s.gone && s.sawOther && L.length) { take = []; doubt = true; } else { take = L.length ? L.filter(e => hit(e, [L[0].x0, L[0].y0, L[0].x1, L[0].y1], 30)) : []; } }
        else { take = L.filter(e => hit(e, s.box, 0)); const mem = s.mem ?? [], mine = take.filter(e => !mem.some(B => hit(e, B, 2)));   // mem = where OTHER things of this colour have stood
          if (mine.length && mine.length < take.length) take = mine; else if (!mine.length && take.length) doubt = true; }   // back on its own: not his. One piece with it: not known
        const rest = L.filter(e => !take.includes(e)); if (rest.reduce((a, e) => a + e.n, 0) >= 30) s.sawOther = true; s.mem ??= []; for (const e of rest) if (s.mem.length < 40 && !s.mem.some(B => hit(e, B, 0))) s.mem.push([e.x0, e.y0, e.x1, e.y1]);
        if (take.length) { const B = [Math.min(...take.map(e => e.x0)), Math.min(...take.map(e => e.y0)), Math.max(...take.map(e => e.x1)), Math.max(...take.map(e => e.y1))], m = Math.max(40, 0.5 * Math.max(B[2] - B[0], B[3] - B[1])); s.box = [B[0] - m, B[1] - m, B[2] + m, B[3] + m]; s.miss = 0; }
        else if (s.box && ++s.miss > 12) { s.box = null; s.gone = true; }
        give = [take]; }
      else { const big = bigOf(P.list); if (big.length !== s.count || s.lost) give = null; else if (!s.last) { big.sort((a, b) => a.cx - b.cx || a.cy - b.cy); give = big.map(e => [e]); s.last = big.map(e => [e.cx, e.cy]); }
        else { // who is who: every thing goes on from where it was; a second-best story nearly as good = not known from here on
          const k = s.count, perm = [...Array(k).keys()], cost = pm => pm.reduce((x, e, j) => x + Math.hypot(big[e].cx - s.last[j][0], big[e].cy - s.last[j][1]), 0); let best = null, bc = 1e18, second = 1e18;
          const go = (a, l) => { if (l === k) { const c = cost(a); if (c < bc) { second = bc; bc = c; best = [...a]; } else if (c < second) second = c; return; } for (let z = l; z < k; z++) { [a[l], a[z]] = [a[z], a[l]]; go(a, l + 1); [a[l], a[z]] = [a[z], a[l]]; } }; go(perm, 0);
          if (second < 1.5 * bc + 8 && s.gap) { s.lost = true; give = null; } else { give = best.map(e => [big[e]]); s.last = best.map(e => [big[e].cx, big[e].cy]); } } s.gap = give === null; }
      s.things.forEach((t, j) => { if (!give) { t.known.push(0); t.area.push(0); t.box.push(null); t.touch.push(0); t.solid.push(0); return; } const ids = new Set(give[j].map(e => e.id)), fill = new Uint8Array(W * H); let n = 0, x0 = W, x1 = -1, y0 = H, y1 = -1;
        for (const e of give[j]) for (let y = e.y0; y <= e.y1; y++) for (let x = e.x0; x <= e.x1; x++) { const q = y * W + x; if (m[q] && ids.has(P.lab[q])) { fill[q] = 1; lab[q] = t.k; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        t.known.push(doubt ? 0 : 1); t.area.push(n); t.box.push(n ? [x0, y0, x1, y1] : null); if (!n) { t.touch.push(0); t.solid.push(0); return; } const whole = fill;
        if (t.outline) { const near = dilate(fill, W, H, t.outline, { x0, y0, x1, y1 }), lim = Math.min(110, s.lum - 12); for (let y = Math.max(0, y0 - t.outline); y <= Math.min(H - 1, y1 + t.outline); y++) for (let x = Math.max(0, x0 - t.outline); x <= Math.min(W - 1, x1 + t.outline); x++) { const q = y * W + x; if (near[q] && !fill[q] && !lab[q] && outlineLike(p.d, 4 * q, cls, q, lim)) { lab[q] = 100 + t.k; whole[q] = 1; } } }
        // (put builder, Dec 6) three things a right edit may touch that the plain colour test misses:
        //  - tiny islands of the colour (under 12 px, not part of the body): not "must", only allowed
        //  - the thing's own darker / shaded rim when it has one (opaque, darker than its colour, within 6 px): allowed (label 200+k), not "must"
        //  - holes enclosed by the thing (a shade the colour test let go, a seam): they are inside it (label 100+k)
        { const X0 = Math.max(0, x0 - 7), Y0 = Math.max(0, y0 - 7), X1 = Math.min(W - 1, x1 + 7), Y1 = Math.min(H - 1, y1 + 7), bw = X1 - X0 + 1, bh = Y1 - Y0 + 1;
          const isl = pieces(fill, W, H, { x0, y0, x1, y1 }); const small = new Set(isl.list.filter(e => e.n < 12).map(e => e.id)); if (small.size && small.size < isl.list.length) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = y * W + x; if (fill[q] && small.has(isl.lab[q]) && lab[q] === t.k) { lab[q] = 100 + t.k; n--; } }
          if ((t.outlineShare ?? 0) >= 0.15 && t.k <= 55) { const near = dilate(whole, W, H, 6, { x0, y0, x1, y1 }); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const q = y * W + x; if (near[q] && !whole[q] && !lab[q] && outlineLike(p.d, 4 * q, cls, q, s.lum - 12)) lab[q] = 200 + t.k; } }
          const seen = new Uint8Array(bw * bh), st = [], solid = q => whole[q] || lab[q] === 200 + t.k, push = (x, y) => { const i = (y - Y0) * bw + (x - X0); if (!seen[i] && !solid(y * W + x)) { seen[i] = 1; st.push(x, y); } };
          for (let x = X0; x <= X1; x++) { push(x, Y0); push(x, Y1); } for (let y = Y0; y <= Y1; y++) { push(X0, y); push(X1, y); }
          while (st.length) { const y = st.pop(), x = st.pop(); if (x > X0) push(x - 1, y); if (x < X1) push(x + 1, y); if (y > Y0) push(x, y - 1); if (y < Y1) push(x, y + 1); }
          // only THIN holes are the thing's own (a seam, a shade): every pixel of the hole within 5 px of its colour. A big enclosed area (the white
          // ring inside a target's red ring) is another thing and stays out.
          { const hole = new Uint8Array(W * H); let any = false; for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const q = y * W + x; if (!seen[(y - Y0) * bw + (x - X0)] && !solid(q) && !lab[q]) { hole[q] = 1; any = true; } }
            if (any) { const near5 = dilate(fill, W, H, 5, { x0, y0, x1, y1 }), HP = pieces(hole, W, H, { x0: X0, y0: Y0, x1: X1, y1: Y1 }), bad = new Set(); for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const q = y * W + x; if (hole[q] && !near5[q]) bad.add(HP.lab[q]); }
              for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) { const q = y * W + x; if (hole[q] && !bad.has(HP.lab[q])) { lab[q] = 100 + t.k; whole[q] = 1; } } } }
          t.area[t.area.length - 1] = n; }
        const r = ringOf(p, whole, W, H); t.touch.push(r ? +(1 - r.paper).toFixed(3) : 0); t.solid.push(r ? +r.solid.toFixed(3) : 0); }); }
    await savePng(base + "/labels/" + pad(i) + ".png", { w: W, h: H, d: lab }, 1); }
  for (const t of things) { const vis = t.area.map((a, i) => a >= 30 ? i : -1).filter(i => i >= 0); t.visible = vis.length; t.knownOn = t.known.reduce((a, b) => a + b, 0); const so = median(vis.map(i => t.solid[i])), to = median(vis.map(i => t.touch[i]));
    t.type = bg ? "on a background" : so >= 0.25 ? "part of a many-coloured thing" : to >= 0.12 ? "touching other ink" : "alone"; }
  writeJson(base + "/key.json", { clip, dir, count, w: W, h: H, background: bg, made: "colour", things, skipped }); return { clip, count, things: things.length, skipped: skipped.length }; }
async function black(dir) { const clip = clipId(dir), n = countOf(dir); for (let i = 0; i < n; i++) await savePng(DATA + "/black/" + clip + "/layers/" + pad(i) + ".png", blackOf(await picture(dir, i))); console.log(clip, n, "black pictures"); }
/** close-ups of every picture with the key drawn on it: fill tinted, outline in another tint, the rest as it is */
export async function strip(clip, k, opt = {}) { const key = readJson(DATA + "/keys/" + clip + "/key.json"), t = key.things.find(x => x.k === k), per = opt.per ?? 40, cols = opt.cols ?? 8, cell = opt.cell ?? 240; const files = [];
  let bw = 0, bh = 0; for (const b of t.box) if (b) { bw = Math.max(bw, b[2] - b[0] + 1); bh = Math.max(bh, b[3] - b[1] + 1); } const side = Math.max(60, Math.round(Math.max(bw, bh) * 1.5)); let last = [key.w / 2, key.h / 2];
  for (let a = 0; a < key.count; a += per) { const X = []; for (let i = a; i < Math.min(key.count, a + per); i++) { let p = await picture(key.dir, i); if (opt.black) p = blackOf(p); const lab = await keyOf(clip, i), b = t.box[i]; if (b) last = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
      const x0 = Math.max(0, Math.min(key.w - side, Math.round(last[0] - side / 2))), y0 = Math.max(0, Math.min(key.h - side, Math.round(last[1] - side / 2))), sw = Math.min(side, key.w), sh = Math.min(side, key.h), o = Buffer.alloc(sw * sh * 3);
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const q = 4 * ((y0 + y) * key.w + x0 + x), A = p.d[q + 3] / 255, v = lab ? lab.d[(y0 + y) * key.w + x0 + x] : 0; let c = [0, 1, 2].map(j => p.d[q + j] * A + 255 * (1 - A)); if (v === k) c = c.map((z, j) => 0.45 * z + 0.55 * [255, 0, 255][j]); else if (v === 100 + k) c = c.map((z, j) => 0.45 * z + 0.55 * [0, 200, 255][j]); else if (v) c = c.map((z, j) => 0.7 * z + 0.3 * [255, 200, 0][j]); o[3 * (y * sw + x)] = c[0]; o[3 * (y * sw + x) + 1] = c[1]; o[3 * (y * sw + x) + 2] = c[2]; }
      const im = await sharp(o, { raw: { width: sw, height: sh, channels: 3 } }).resize(cell, cell, { kernel: side < cell ? "nearest" : "lanczos3" }).composite([{ input: Buffer.from(`<svg width="${cell}" height="${cell}"><text x="3" y="14" font-size="14" fill="#00a">${i}${t.known[i] ? "" : " ?"}${t.area[i] ? "" : " none"}</text></svg>`) }]).png().toBuffer(); X.push({ input: im, left: ((i - a) % cols) * (cell + 2), top: Math.floor((i - a) / cols) * (cell + 2) }); }
    const f = out(`${DATA}/strips/${clip}-k${k}${opt.black ? "-black" : ""}-${pad(a)}.jpg`); await sharp({ create: { width: cols * (cell + 2), height: Math.ceil(X.length / cols) * (cell + 2), channels: 3, background: "#888" } }).composite(X).jpeg({ quality: 82 }).toFile(f); files.push(f); } return files; }
if (process.argv[1]?.endsWith("keys.mjs")) { const [cmd, ...a] = process.argv.slice(2);
  if (cmd === "colour") { const ds = a.length ? a : allClips(); for (const d of ds) { const t = Date.now(), r = await colourKey(d.replace(/\/layers\/?$/, "")); console.log(JSON.stringify(r), ((Date.now() - t) / 1000).toFixed(0) + "s"); } }
  else if (cmd === "black") await black(a[0]);
  else if (cmd === "strip") console.log((await strip(a[0], Number(a[1]), { black: a[2] === "black" })).join("\n"));
  else if (cmd === "list") { for (const c of fs.readdirSync(DATA + "/keys")) { const f = DATA + "/keys/" + c + "/key.json"; if (!fs.existsSync(f)) continue; const k = readJson(f); console.log(c, k.count, k.made, k.background ? "bg" : "", k.things.map(t => `${t.k}:${t.hex ?? t.name} ${typeOf(k, t)}${t.twins ? " TWIN" : ""} vis ${t.visible} area ${median(t.area.filter(x => x))} ol ${t.outline}`).join(" | ")); } }
  else console.log("node keys.mjs colour|black|strip|list"); }
