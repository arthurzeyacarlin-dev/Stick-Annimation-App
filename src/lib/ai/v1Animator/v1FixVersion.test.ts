import assert from "node:assert/strict";
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import sharp from "sharp";
import { markToErase, type FixMark } from "./v1FixFrames.ts";
import { applyFix, makeFixVersion, readV1FixOps } from "./v1FixVersion.ts";

// A small version folder in the animator's own shape: layers/NNNN.png, and the block's painted picture + shape as the SAME file (hard links).
const W = 64, H = 36, N = 6;
const pictureOf = (i: number) => {
  const data = Buffer.alloc(W * H * 4);
  const put = (x: number, y: number, c: [number, number, number, number]) => { const k = (y * W + x) * 4; data[k] = c[0]; data[k + 1] = c[1]; data[k + 2] = c[2]; data[k + 3] = c[3]; };
  for (let y = 4; y < 30; y += 1) { put(10 + i, y, [17, 17, 17, 255]); put(11 + i, y, [17, 17, 17, 120]); }   // him (with a soft edge)
  for (let y = 8; y < 12; y += 1) for (let x = 40; x < 46; x += 1) put(x, y, [235, 130, 30, 255]);   // the extra piece
  return data;
};
const png = (data: Buffer) => sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
const rawOf = async (file: string) => (await sharp(file).ensureAlpha().raw().toBuffer());

async function makeVersion(root: string, separateShapes = false) {
  const v = join(root, "v1"), lay = join(v, "blocks", "b1", "wave-layers");
  for (const d of [join(v, "layers"), join(lay, "fig"), join(lay, "shapes")]) mkdirSync(d, { recursive: true });
  for (let i = 0; i < N; i += 1) {
    const n = String(i).padStart(4, "0"), k = join(lay, "fig", `k${n}.png`);
    writeFileSync(k, await png(pictureOf(i)));
    linkSync(k, join(v, "layers", `${n}.png`));
    if (separateShapes) writeFileSync(join(lay, "shapes", `s${n}.png`), await sharp(pictureOf(i), { raw: { width: W, height: H, channels: 4 } }).flop().png().toBuffer());
    else linkSync(k, join(lay, "shapes", `s${n}.png`));
  }
  writeFileSync(join(v, "blocks", "b1", "block.json"), JSON.stringify({ layers: "wave-layers", figure: "fig" }));
  writeFileSync(join(lay, "manifest.json"), JSON.stringify({ pictures: N }));
  writeFileSync(join(v, "plan.json"), "{}");
  writeFileSync(join(v, "report.json"), JSON.stringify({ ok: true, layersDir: join(v, "layers"), fps: 24 }));
  return { v, lay };
}
const piece: FixMark = { x: 40, y: 8, w: 6, h: 4, m: new Uint8Array(24).fill(1) };
const blocks = [{ id: "b1", firstFrame: 0, frames: N }];

test("a fix is a new version: only the fixed pictures are new files, only the marked pixels change, the version before is untouched", async () => {
  const root = mkdtempSync(join(tmpdir(), "v1fix-"));
  try {
    const { v, lay } = await makeVersion(root), v2 = join(root, "v2");
    const before = readdirSync(join(v, "layers")).map((f) => ({ f, ino: statSync(join(v, "layers", f)).ino, bytes: readFileSync(join(v, "layers", f)) }));
    const dot = await sharp({ create: { width: 3, height: 3, channels: 4, background: { r: 17, g: 17, b: 17, alpha: 1 } } }).png().toBuffer();
    const out = await makeFixVersion({ prevDir: v, newDir: v2, blocks, mirror: false, ops: [
      { picture: 2, erase: [markToErase(piece)] },
      { picture: 3, copyOf: 1 },
      { picture: 4, draw: { x: 50, y: 20, png: dot.toString("base64") } },
    ] });
    assert.deepEqual(out, { pictures: N, changed: 3, missed: 0 });
    // the version before: the same files, the same bytes
    for (const b of before) { assert.equal(statSync(join(v, "layers", b.f)).ino, b.ino); assert.ok(readFileSync(join(v, "layers", b.f)).equals(b.bytes)); }
    const lay2 = join(v2, "blocks", "b1", "wave-layers");
    assert.equal(readdirSync(join(v2, "layers")).length, N);   // the count never changes
    for (const i of [0, 1, 5]) assert.equal(statSync(join(v2, "layers", `000${i}.png`)).ino, before[i].ino, `picture ${i} is the same file`);
    // picture 2: the piece is gone, every other pixel is the animator's own (soft edge and all); one new file shown, painted and as H3's shape
    const was = pictureOf(2), now = await rawOf(join(v2, "layers", "0002.png"));
    for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) {
      const k = (y * W + x) * 4, inside = x >= 40 && x < 46 && y >= 8 && y < 12;
      if (inside) assert.equal(now[k + 3], 0); else assert.deepEqual([now[k], now[k + 1], now[k + 2], now[k + 3]], [was[k], was[k + 1], was[k + 2], was[k + 3]]);
    }
    const ino2 = statSync(join(v2, "layers", "0002.png")).ino;
    assert.notEqual(ino2, before[2].ino);
    assert.equal(statSync(join(lay2, "fig", "k0002.png")).ino, ino2);
    assert.equal(statSync(join(lay2, "shapes", "s0002.png")).ino, ino2);   // what H3 starts a later clip from
    // picture 3 = picture 1, byte for byte (the animator's own file)
    assert.equal(statSync(join(v2, "layers", "0003.png")).ino, before[1].ino);
    assert.equal(statSync(join(lay2, "shapes", "s0003.png")).ino, before[1].ino);
    // picture 4: the drawn dot is there, the rest is as it was
    const drawn = await rawOf(join(lay2, "shapes", "s0004.png")), was4 = pictureOf(4);
    assert.deepEqual([...drawn.subarray((21 * W + 51) * 4, (21 * W + 51) * 4 + 4)], [17, 17, 17, 255]);
    assert.deepEqual([...drawn.subarray((9 * W + 42) * 4, (9 * W + 42) * 4 + 4)], [...was4.subarray((9 * W + 42) * 4, (9 * W + 42) * 4 + 4)]);
    // its own report: where ITS pictures are; the version before still says its own
    assert.equal(JSON.parse(readFileSync(join(v2, "report.json"), "utf8")).layersDir, join(v2, "layers"));
    assert.equal(JSON.parse(readFileSync(join(v, "report.json"), "utf8")).layersDir, join(v, "layers"));
    assert.ok(existsSync(join(lay2, "manifest.json")) && existsSync(join(v2, "plan.json")));
    // a fix on top of a fix (as many times as he wants): the first fix is kept
    const v3 = join(root, "v3");
    await makeFixVersion({ prevDir: v2, newDir: v3, blocks, mirror: false, ops: [{ picture: 5, erase: [markToErase(piece)] }] });
    assert.equal(statSync(join(v3, "layers", "0002.png")).ino, ino2);
    assert.equal((await rawOf(join(v3, "layers", "0005.png")))[(9 * W + 42) * 4 + 3], 0);
    assert.equal(lay.length > 0, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a mirrored animation whose shapes are their own files: the fix is put on H3's shape the right way round", async () => {
  const root = mkdtempSync(join(tmpdir(), "v1fix-"));
  try {
    const { v } = await makeVersion(root, true), v2 = join(root, "v2");
    await makeFixVersion({ prevDir: v, newDir: v2, blocks, mirror: true, ops: [{ picture: 0, erase: [markToErase(piece)] }] });
    const shape = await rawOf(join(v2, "blocks", "b1", "wave-layers", "shapes", "s0000.png")), shown = await rawOf(join(v2, "layers", "0000.png"));
    assert.equal(shown[(9 * W + 42) * 4 + 3], 0);
    assert.equal(shape[(9 * W + (W - 1 - 42)) * 4 + 3], 0);            // the piece, mirrored, is gone from the shape
    assert.equal(shape[(9 * W + (W - 1 - 10)) * 4 + 3], 255);          // he is still there
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a version that can't be fixed leaves nothing behind", async () => {
  const root = mkdtempSync(join(tmpdir(), "v1fix-"));
  try {
    const { v, lay } = await makeVersion(root);
    unlinkSync(join(lay, "shapes", "s0002.png"));
    await assert.rejects(makeFixVersion({ prevDir: v, newDir: join(root, "v2"), blocks, mirror: false, ops: [{ picture: 2, erase: [markToErase(piece)] }] }));
    assert.deepEqual(readdirSync(root), ["v1"]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the request's fixes are checked: only pictures of this animation, only marks inside the picture", () => {
  const e = markToErase(piece), stage = [W, H] as const;
  assert.ok(Array.isArray(readV1FixOps([{ picture: 0, erase: [e] }, { picture: 1, copyOf: 0 }], N, stage)));
  for (const bad of [[], "x", [{ picture: N, erase: [e] }], [{ picture: -1, copyOf: 0 }], [{ picture: 1.5, copyOf: 0 }], [{ picture: 0, copyOf: 0 }], [{ picture: 0, copyOf: N }], [{ picture: 0 }],
    [{ picture: 0, erase: [e] }, { picture: 0, erase: [e] }], [{ picture: 0, erase: [{ ...e, x: 60 }] }], [{ picture: 0, erase: [{ ...e, bits: "AA" }] }], [{ picture: 0, draw: { x: 0, y: 0, png: "not base64!" } }],
    [{ picture: 0, erase: Array(9).fill(e) }]]) assert.equal(typeof readV1FixOps(bad, N, stage), "string", JSON.stringify(bad).slice(0, 80));
});

// (Nov 28, Multi-Frame: "what if it is spinning?") the same change can be TURNED and SIZED on another frame, not only moved
test("a change is turned and sized around its own middle, then moved - with no holes; a plain move is as before", () => {
  const blank = () => ({ data: Buffer.alloc(W * H * 4), width: W, height: H });
  const bar = (() => { const d = Buffer.alloc(12 * 2 * 4); for (let i = 0; i < 12 * 2; i += 1) { d[i * 4] = 17; d[i * 4 + 1] = 17; d[i * 4 + 2] = 17; d[i * 4 + 3] = 255; } return { data: d, width: 12, height: 2, x: 20, y: 10 }; })();   // a flat bar, middle at (26, 11)
  const on = (p: { data: Buffer }, x: number, y: number) => p.data[(y * W + x) * 4 + 3] > 128;
  const flat = blank(); applyFix(flat, [], bar, false, { dx: 10, dy: 5 });
  assert.ok(on(flat, 30, 15) && on(flat, 41, 16) && !on(flat, 36, 20), "moved only: still a flat bar, 10 right and 5 down");
  const turned = blank(); applyFix(turned, [], bar, false, { dx: 10, dy: 5, rot: 90, scale: 1 });
  let count = 0; for (let y = 0; y < H; y += 1) for (let x = 0; x < W; x += 1) if (on(turned, x, y)) count += 1;
  assert.ok(on(turned, 36, 11) && on(turned, 36, 16) && on(turned, 36, 21), "a quarter turn: the bar stands upright around its middle (36, 16)");
  assert.ok(!on(turned, 31, 16) && !on(turned, 41, 16), "and nothing of the flat bar is left");
  assert.ok(count >= 20 && count <= 28, `it is the same size, with no holes (${count} pixels of 24)`);
  const big = blank(); applyFix(big, [], bar, false, { dx: 10, dy: 5, rot: 0, scale: 2 });
  assert.ok(on(big, 25, 16) && on(big, 47, 16) && on(big, 36, 14) && on(big, 36, 17), "twice as big around the same middle");
  const rubbed = blank(); for (let i = 0; i < W * H; i += 1) rubbed.data[i * 4 + 3] = 255;
  applyFix(rubbed, [markToErase({ x: 20, y: 10, w: 12, h: 2, m: new Uint8Array(24).fill(1) })], null, false, { dx: 10, dy: 5, rot: 90, scale: 1 });
  assert.ok(!on(rubbed, 36, 12) && !on(rubbed, 36, 20) && on(rubbed, 31, 16) && on(rubbed, 41, 16), "an erase is turned the same way");
  const ops = readV1FixOps([{ picture: 1, erase: [markToErase({ x: 2, y: 2, w: 2, h: 2, m: new Uint8Array(4).fill(1) })], move: { dx: 3, dy: 0, rot: 45, scale: 1.5 } }], N, [W, H]);
  assert.ok(Array.isArray(ops) && ops[0].move?.rot === 45 && ops[0].move?.scale === 1.5, "the turn and the size are read");
  assert.equal(typeof readV1FixOps([{ picture: 1, erase: [markToErase({ x: 2, y: 2, w: 2, h: 2, m: new Uint8Array(4).fill(1) })], move: { dx: 0, dy: 0, rot: 0, scale: 99 } }], N, [W, H]), "string", "a silly size is refused");
});

// ---- (Nov 28) Multi-Frame on coloured drawings: a thing he covered up is taken off another picture's own pixels
test("a covered-up thing: the recipe is learned from his picture and the thing is taken off a picture where it sits elsewhere, in another shape", async () => {
  const { recolorOf } = await import("./v1FixFrames.ts");
  const { applyRecolor } = await import("./v1FixVersion.ts");
  const W = 300, H = 200;
  // a shaded brown body with a dark outline; a greyish-purple band (dark borders) across it, `lean` pixels slanted
  const draw = (ox: number, oy: number, lean: number) => {
    const data = Buffer.alloc(W * H * 4);
    for (let y = 0; y < 100; y += 1) for (let x = 0; x < 140; x += 1) {
      const i = ((oy + y) * W + ox + x) * 4, rim = x < 4 || y < 4 || x >= 136 || y >= 96, bx = x - 60 - Math.round((y / 100) * lean);
      const c = rim ? [25, 10, 5] : bx >= 0 && bx < 16 ? (bx < 3 || bx >= 13 ? [40, 14, 6] : [120 + (y & 7), 92, 88]) : [175 - (y >> 1), 112 - (y >> 2), 52];
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
    return { data, width: W, height: H };
  };
  const his = draw(40, 30, 0);
  // he paints a brown bar over the band (wider than it), from the top outline to the bottom outline
  const aw = 26, ah = 92, added = new Uint8ClampedArray(aw * ah * 4);
  for (let y = 0; y < ah; y += 1) for (let x = 0; x < aw; x += 1) { const q = (y * aw + x) * 4, i = ((34 + y) * W + 95 + x) * 4; if (Math.abs(his.data[i] - 160) + Math.abs(his.data[i + 1] - 104) + Math.abs(his.data[i + 2] - 52) > 40) { added[q] = 160; added[q + 1] = 104; added[q + 2] = 52; added[q + 3] = 255; } }
  const got = recolorOf(his, { x: 95, y: 34, w: aw, h: ah, data: added });
  assert.ok(got, "the cover-up is recognised");
  assert.equal(got!.recolor.to, null, "his colour is the body's colour: the thing is to be gone, closed with the colours around");
  assert.equal(got!.rest, null);
  // another picture: the body 60 px further and 20 lower, the band slanted
  const other = draw(100, 50, 24), purple = (p: { data: Buffer }) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 3] && Math.abs(p.data[i] - 123) < 6 && p.data[i + 1] === 92 && p.data[i + 2] === 88) n += 1; return n; };
  assert.ok(purple(other) > 800);
  const rimBefore = Buffer.from(other.data);
  assert.ok(applyRecolor(other, got!.recolor, false, { dx: 60, dy: 20 }) > 800);
  assert.equal(purple(other), 0, "no pixel of the band is left");
  // the band's dark borders are closed too: nothing dark is left inside the body
  let dark = 0; for (let y = 60; y < 140; y += 1) for (let x = 110; x < 230; x += 1) { const i = (y * W + x) * 4; if (other.data[i] < 80) dark += 1; }
  assert.equal(dark, 0, "the band's borders are gone, closed with the body's colours");
  // the drawing's own outline is untouched
  for (let x = 100; x < 240; x += 1) for (const y of [50, 51, 52, 147, 148, 149]) { const i = (y * W + x) * 4; assert.deepEqual([...other.data.subarray(i, i + 4)], [...rimBefore.subarray(i, i + 4)]); }
  // a picture without the thing is left exactly as it is
  const none = draw(100, 50, 0); for (let i = 0; i < none.data.length; i += 4) if (none.data[i + 1] === 92 && none.data[i + 2] === 88) { none.data[i] = 170; none.data[i + 1] = 110; none.data[i + 2] = 52; }
  for (let i = 0; i < none.data.length; i += 4) if (none.data[i] === 40 && none.data[i + 1] === 14) { none.data[i] = 170; none.data[i + 1] = 110; none.data[i + 2] = 52; }
  const same = Buffer.from(none.data);
  assert.equal(applyRecolor(none, got!.recolor, false, { dx: 60, dy: 20 }), 0);
  assert.ok(same.equals(none.data));
});

test("a drawing put ON the body in another colour is not taken for a cover-up of the body", async () => {
  const { recolorOf } = await import("./v1FixFrames.ts");
  const W = 200, H = 120, data = new Uint8ClampedArray(W * H * 4);
  for (let y = 10; y < 110; y += 1) for (let x = 10; x < 190; x += 1) { const i = (y * W + x) * 4; data[i] = 170; data[i + 1] = 110; data[i + 2] = 52; data[i + 3] = 255; }
  const added = new Uint8ClampedArray(30 * 30 * 4); for (let q = 0; q < added.length; q += 4) { added[q] = 220; added[q + 1] = 30; added[q + 2] = 30; added[q + 3] = 255; }
  assert.equal(recolorOf({ width: W, height: H, data }, { x: 80, y: 40, w: 30, h: 30, data: added }), null);   // (a red patch on plain brown: pasted as before)
});

test("sourceDirs: a picture can be fixed from an OLDER version's picture (his own frame of a cover-up), the others from the version before", async () => {
  const root = mkdtempSync(join(tmpdir(), "v1fix-"));
  try {
    const { v } = await makeVersion(root), v2 = join(root, "v2"), v3 = join(root, "v3");
    const dot = await sharp({ create: { width: 3, height: 3, channels: 4, background: { r: 200, g: 0, b: 0, alpha: 1 } } }).png().toBuffer();
    // v2 = his own change on picture 2 (a red dot at 50, 20)
    await makeFixVersion({ prevDir: v, newDir: v2, blocks, mirror: false, ops: [{ picture: 2, draw: { x: 50, y: 20, png: dot.toString("base64") } }] });
    // v3: picture 2 is made again from v1's picture (the red dot is NOT in it), picture 3 from v2 as always
    const out = await makeFixVersion({ prevDir: v2, newDir: v3, blocks, mirror: false, sourceDirs: { 2: v }, ops: [{ picture: 2, erase: [markToErase(piece)] }, { picture: 3, erase: [markToErase(piece)] }] });
    assert.equal(out.changed, 2);
    const at = (d: Buffer, x: number, y: number) => [...d.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];
    const two = await rawOf(join(v3, "layers", "0002.png")), kept = await rawOf(join(v2, "layers", "0002.png"));
    assert.deepEqual(at(kept, 51, 21), [200, 0, 0, 255], "v2 still has his dot (nothing is written in place)");
    assert.equal(at(two, 51, 21)[3], 0, "v3's picture 2 comes from v1: no dot");
    assert.equal(at(two, 42, 9)[3], 0, "... and the fix is on it");
    assert.equal(at(await rawOf(join(v3, "layers", "0003.png")), 42, 9)[3], 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---- (Nov 28) the REMOVE button: a scribble in any colour marks the thing
test("Remove: a rough blue scribble over a thing with its own colours takes the whole thing off another picture; over a thing without, exactly the scribbled place", async () => {
  const { recolorOf } = await import("./v1FixFrames.ts");
  const { applyRecolor, readV1FixOps } = await import("./v1FixVersion.ts");
  const W = 300, H = 200;
  const draw = (ox: number, oy: number, scar: boolean) => {
    const data = Buffer.alloc(W * H * 4);
    for (let y = 0; y < 100; y += 1) for (let x = 0; x < 140; x += 1) {
      const i = ((oy + y) * W + ox + x) * 4, rim = x < 4 || y < 4 || x >= 136 || y >= 96, bx = x - 60;
      const band = !scar && bx >= 0 && bx < 16, mark = scar && y >= 40 && y < 44 && x >= 30 && x < 70;
      const c = rim || mark ? [25, 10, 5] : band ? (bx < 3 || bx >= 13 ? [40, 14, 6] : [120 + (y & 7), 92, 88]) : [175 - (y >> 1), 112 - (y >> 2), 52];
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
    return { data, width: W, height: H };
  };
  const blue = (x: number, y: number, w: number, h: number) => { const d = new Uint8ClampedArray(w * h * 4); for (let q = 0; q < d.length; q += 4) { d[q] = 0; d[q + 1] = 102; d[q + 2] = 255; d[q + 3] = 255; } return { x, y, w, h, data: d }; };
  // 1) a purple band: he scribbles over only its middle part (rows 50..110 of 30..130)
  const his = draw(40, 30, false), got = recolorOf(his, blue(96, 50, 24, 60), { remove: true });
  assert.ok(got && got.recolor.from.length > 0 && !got.recolor.mask && got.recolor.to === null && got.rest === null);
  assert.ok(Array.isArray(readV1FixOps([{ picture: 0, recolor: got!.recolor }], 3, [W, H])), "the server reads it");
  const other = draw(100, 50, false), purple = (p: { data: Buffer }) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 3] && p.data[i + 1] === 92 && p.data[i + 2] === 88) n += 1; return n; };
  assert.ok(applyRecolor(other, got!.recolor, false, { dx: 60, dy: 20 }) > 800);
  assert.equal(purple(other), 0, "the whole band is gone, also where he did not scribble");
  // 2) a dark scar (no colour of its own): exactly the scribbled place is closed, moved with the drawing
  const body = draw(40, 30, true), rm = recolorOf(body, blue(66, 64, 48, 14), { remove: true });
  assert.ok(rm && rm.recolor.mask && rm.recolor.from.length === 0);
  assert.ok(Array.isArray(readV1FixOps([{ picture: 0, recolor: rm!.recolor }], 3, [W, H])));
  const moved = draw(100, 50, true), dark = (p: { data: Buffer }, x0: number, y0: number) => { let n = 0; for (let y = y0 + 36; y < y0 + 48; y += 1) for (let x = x0 + 26; x < x0 + 74; x += 1) if (p.data[(y * W + x) * 4] < 80) n += 1; return n; };
  assert.equal(dark(moved, 100, 50), 160);
  assert.ok(applyRecolor(moved, rm!.recolor, false, { dx: 60, dy: 20 }) > 300);
  assert.equal(dark(moved, 100, 50), 0, "the scar is gone");
  // a scribble on the empty page marks nothing
  assert.equal(recolorOf(body, blue(200, 150, 30, 20), { remove: true }), null);
});

test("Recolour: a dab of the new colour on a thing gives the whole thing that colour on another picture, light and dark kept; a thing without its own colour is not recoloured", async () => {
  const { recolorOf } = await import("./v1FixFrames.ts");
  const { applyRecolor, readV1FixOps } = await import("./v1FixVersion.ts");
  const W = 300, H = 200;
  const draw = (ox: number, oy: number) => {
    const data = Buffer.alloc(W * H * 4);
    for (let y = 0; y < 100; y += 1) for (let x = 0; x < 140; x += 1) {
      const i = ((oy + y) * W + ox + x) * 4, rim = x < 4 || y < 4 || x >= 136 || y >= 96, bx = x - 60;
      const c = rim ? [25, 10, 5] : bx >= 0 && bx < 16 ? (bx < 3 || bx >= 13 ? [40, 14, 6] : [100 + (y & 31), 80 + (y & 31) * 0.6, 78 + (y & 31) * 0.6]) : [175 - (y >> 1), 112 - (y >> 2), 52];
      data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 255;
    }
    return { data, width: W, height: H };
  };
  const dab = (x: number, y: number, w: number, h: number) => { const d = new Uint8ClampedArray(w * h * 4); for (let q = 0; q < d.length; q += 4) { d[q] = 220; d[q + 1] = 30; d[q + 2] = 40; d[q + 3] = 255; } return { x, y, w, h, data: d }; };
  const his = draw(40, 30), got = recolorOf(his, dab(102, 60, 10, 30), { recolour: true });
  assert.ok(got && got.recolor.shade === true && got.rest === null);
  assert.deepEqual(got!.recolor.to, [220, 30, 40]);
  assert.ok(Array.isArray(readV1FixOps([{ picture: 0, recolor: got!.recolor }], 3, [W, H])));
  const other = draw(100, 50);
  assert.ok(applyRecolor(other, got!.recolor, false, { dx: 60, dy: 20 }) > 800);
  // the band's fill is red now, everywhere - and a lighter row is still lighter than a darker one
  const at = (x: number, y: number) => [...other.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 3)];
  for (const y of [60, 90, 120, 140]) { const c = at(168, y); assert.ok(c[0] > c[1] * 2.5 && c[0] > c[2] * 2.5, `row ${y} is red: ${c}`); }
  assert.ok(at(168, 50 + 31)[0] > at(168, 50 + 32)[0] + 20, "light and dark are kept");
  assert.deepEqual(at(161, 90), [40, 14, 6], "the band's dark border stays");
  assert.deepEqual(at(150, 90), [...draw(100, 50).data.subarray((90 * W + 150) * 4, (90 * W + 150) * 4 + 3)], "the body is untouched");
  // a dab on the body itself: the thing is that part of the body (far bigger than the dab), not the band
  const bodyDab = recolorOf(his, dab(60, 60, 10, 30), { recolour: true });
  assert.ok(bodyDab && bodyDab.recolor.box[2] > 40 && bodyDab.recolor.box[0] < 60, "the body part the dab sits on");
  // a dab on the empty page: nothing
  assert.equal(recolorOf(his, dab(250, 170, 20, 20), { recolour: true }), null);
});

// (Nov 28 19:20, his feet test: "erase everything inside the box") the box's edge cuts a toe tip off: that little loose bit goes too,
// the leg the foot was on (it runs on, out of the place) stays
test("tidy: the small bits an erase cuts loose go too; what the thing was attached to stays", () => {
  const w = 200, h = 120;
  const make = () => { const p = { data: Buffer.alloc(w * h * 4), width: w, height: h }; const ink = (x: number, y: number) => { p.data[(y * w + x) * 4 + 3] = 255; };
    for (let y = 10; y <= 90; y += 1) for (let x = 99; x <= 101; x += 1) ink(x, y);      // the leg
    for (let y = 88; y <= 92; y += 1) for (let x = 100; x <= 130; x += 1) ink(x, y);     // the foot, its toe sticks out of the box
    return p; };
  const on = (p: { data: Buffer }, x: number, y: number) => p.data[(y * w + x) * 4 + 3] > 128;
  const box = [markToErase({ x: 96, y: 84, w: 29, h: 13, m: new Uint8Array(29 * 13).fill(1) })];
  const plain = make(); applyFix(plain, box, null, false, { dx: 0, dy: 0 });
  assert.ok(!on(plain, 110, 90) && on(plain, 128, 90), "without tidy the toe tip is left behind");
  const tidy = make(); applyFix(tidy, box, null, false, { dx: 0, dy: 0 }, true);
  assert.ok(!on(tidy, 110, 90) && !on(tidy, 128, 90), "with tidy the toe tip goes too");
  assert.ok(on(tidy, 100, 50) && on(tidy, 100, 80), "the leg above the box stays");
  const moved = make(); applyFix(moved, box, null, false, { dx: 0, dy: 0, rot: 0.2, scale: 1.01 }, true);
  assert.ok(!on(moved, 128, 90) && on(moved, 100, 50), "the same when the box is turned or sized");
  const read = readV1FixOps([{ picture: 1, tidy: true, erase: [markToErase({ x: 2, y: 2, w: 2, h: 2, m: new Uint8Array(4).fill(1) })] }], 4, [w, h]);
  assert.ok(Array.isArray(read) && read[0].tidy === true, "tidy is read from a fix");
});

test("rub: a pointed-at thing that goes and cannot be made out on a picture he placed himself - what is in his box goes there; without rub the picture stays", async () => {
  const root = mkdtempSync(join(tmpdir(), "v1fix-"));
  try {
    const { v } = await makeVersion(root);
    // a recipe for a grey thing that is on no picture (nothing of that brightness and size): never found
    const recolor = { from: [], grey: { lo: 80, hi: 120, neck: 3, ref: 100, unit: 400 }, to: null, box: [38, 6, 10, 8] as [number, number, number, number], max: 2000, min: 100 };
    const read = readV1FixOps([{ picture: 2, recolor, rub: [markToErase(piece)] }, { picture: 3, recolor }], N, [W, H]);
    assert.ok(typeof read !== "string", String(read));
    const out = await makeFixVersion({ prevDir: v, newDir: join(root, "v2"), blocks, mirror: false, ops: read as never });
    assert.equal(out.missed, 1, "only the picture without his box is left as it was (and said)");
    const two = await rawOf(join(root, "v2", "layers", "0002.png")), three = await rawOf(join(root, "v2", "layers", "0003.png"));
    assert.equal(two[(9 * W + 42) * 4 + 3], 0, "picture 2: what was in his box is gone");
    assert.equal(two[(10 * W + 12) * 4 + 3], 255, "... and nothing else");
    assert.equal(three[(9 * W + 42) * 4 + 3], 255, "picture 3 (no box of his): untouched");
    assert.equal(typeof readV1FixOps([{ picture: 2, recolor, rub: [{ x: 60, y: 30, w: 10, h: 10, bits: "" }] }], N, [W, H]), "string", "a rub outside the picture is refused");
  } finally { rmSync(root, { recursive: true, force: true }); }
});
