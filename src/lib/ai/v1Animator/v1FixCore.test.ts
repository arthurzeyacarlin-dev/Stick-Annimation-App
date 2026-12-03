import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, linkSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { createV1Animator, type Spawner, type V1LunaCall } from "./v1AnimatorCore.ts";
import { v1EngineConfig } from "./v1EngineCli.ts";
import { normalizeV1LunaTurn, readEngineWords, readLunaBook } from "./v1LunaBook.ts";
import { fakeLuna, fakeSpawner, makeTestRoot, playEngineHang, playEngineOk, until } from "./__fixtures__/v1TestRoot.ts";

// (Arthur + dad, Nov 27) FIX FRAMES in the runner: a free fix is a new version the AI goes on from. Fake engine, fake Luna: $0.
type Play = Parameters<typeof fakeSpawner>[0];
function setup(play: Play, ...answers: Parameters<typeof fakeLuna>[1][]) {
  const { env } = makeTestRoot();
  const config = v1EngineConfig(env)!;
  const { spawn, calls } = fakeSpawner(play);
  const books = () => ({ book: readLunaBook(config.lunaBook), words: readEngineWords(config.engineBook) });
  const { book, words } = books();
  const { luna } = fakeLuna((raw) => normalizeV1LunaTurn(raw, words, book), ...answers);
  return { animator: createV1Animator({ config: () => config, books, luna: luna as V1LunaCall, spawn: spawn as Spawner }), calls, config };
}
// a second runner on the same folders = the server after a restart
function setupOn(config: NonNullable<ReturnType<typeof v1EngineConfig>>, play: Play) {
  const { spawn } = fakeSpawner(play);
  const books = () => ({ book: readLunaBook(config.lunaBook), words: readEngineWords(config.engineBook) });
  const { book, words } = books();
  const { luna } = fakeLuna((raw) => normalizeV1LunaTurn(raw, words, book));
  return { animator: createV1Animator({ config: () => config, books, luna: luna as V1LunaCall, spawn: spawn as Spawner }) };
}
const ME = { ownerId: "owner-1", projectId: "project-1" };
// the fake engine writes only layers/: the block's own pictures (painted + shape) are added the way the real engine keeps them (one file, linked)
// (its pictures are a bare header there: real small pictures are put in their place first)
async function addBlockPictures(versionDir: string) {
  const real = await sharp({ create: { width: 4, height: 4, channels: 4, background: { r: 17, g: 17, b: 17, alpha: 1 } } }).png().toBuffer();
  for (const f of readdirSync(join(versionDir, "layers"))) writeFileSync(join(versionDir, "layers", f), real);
  const lay = join(versionDir, "blocks", "b1", "x-layers");
  mkdirSync(join(lay, "fig"), { recursive: true }); mkdirSync(join(lay, "shapes"), { recursive: true });
  readdirSync(join(versionDir, "layers")).sort().forEach((f, i) => { const n = String(i).padStart(4, "0"); linkSync(join(versionDir, "layers", f), join(lay, "fig", `k${n}.png`)); linkSync(join(versionDir, "layers", f), join(lay, "shapes", `s${n}.png`)); });
  writeFileSync(join(versionDir, "blocks", "b1", "block.json"), JSON.stringify({ layers: "x-layers", figure: "fig" }));
}
const ERASE = [{ x: 0, y: 0, w: 1, h: 1, bits: "gA==" }];

test("a fix is a new done version (no engine run); Undo / Redo walk it; the next AI edit goes on FROM the fix", async () => {
  const t = setup((call) => playEngineOk(call.args), "create_jacks_flip", "edit_next_part");
  const a = await t.animator.turn({ ...ME, animationId: null, message: "jacks then a front flip", recentConversation: [] });
  const id = a.ok && a.animation ? a.animation.animationId : "";
  await until(() => t.animator.get(ME.ownerId, ME.projectId, id)!.versions[0].status === "done");
  const v1 = join(t.config.outDir, ME.projectId, id, "v1");
  await addBlockPictures(v1);
  const was = statSync(join(v1, "layers", "0001.png")).ino;

  assert.deepEqual(await t.animator.fix(ME.ownerId, ME.projectId, id, 7, [{ picture: 1, erase: ERASE }]), { ok: false, status: 409, error: "The animation changed while you were changing it by hand. Please do it again." });
  assert.equal((await t.animator.fix("someone-else", ME.projectId, id, 1, [{ picture: 1, erase: ERASE }])).ok, false);
  const bad = await t.animator.fix(ME.ownerId, ME.projectId, id, 1, [{ picture: 99, erase: ERASE }]);
  assert.ok(!bad.ok && bad.status === 400);

  const out = await t.animator.fix(ME.ownerId, ME.projectId, id, 1, [{ picture: 1, erase: ERASE }, { picture: 2, copyOf: 0 }]);
  assert.ok(out.ok, JSON.stringify(out));
  if (!out.ok) return;
  assert.equal(t.calls.length, 1, "no engine run for a fix");
  const v2 = out.animation.versions[1];
  assert.deepEqual([out.animation.current, v2.n, v2.status, v2.edits, v2.report!.frames], [2, 2, "done", [], { edited: 2, added: 0, deleted: 0 }]);
  assert.deepEqual(v2.plan, out.animation.versions[0].plan);
  assert.equal(v2.dir, undefined, "an ordinary version folder (v2): the only name that is read back after a restart");
  const dir = join(t.config.outDir, ME.projectId, id, "v2");
  assert.equal(v2.report!.layersDir, join(dir, "layers"));
  assert.equal(statSync(join(v1, "layers", "0001.png")).ino, was, "the version before is untouched");
  assert.notEqual(statSync(join(dir, "layers", "0001.png")).ino, was);
  assert.equal(statSync(join(dir, "layers", "0000.png")).ino, statSync(join(v1, "layers", "0000.png")).ino);
  assert.equal(statSync(join(dir, "blocks", "b1", "x-layers", "shapes", "s0001.png")).ino, statSync(join(dir, "layers", "0001.png")).ino, "H3's shape is the fixed picture");
  const shown = t.animator.currentResult(ME.ownerId, ME.projectId, id);
  assert.ok(shown && "result" in shown && shown.version === 2 && shown.total === 3);
  // (Dec 3) one picture of any finished version, for the hand editor
  const one = t.animator.onePicture(ME.ownerId, ME.projectId, id, 1, 1);
  assert.deepEqual([one?.version, one?.total, one?.picture?.startsWith("data:image/png;base64,")], [1, 3, true]);
  assert.equal(t.animator.onePicture(ME.ownerId, ME.projectId, id, 1, -1)?.picture, null);
  assert.deepEqual([t.animator.onePicture(ME.ownerId, ME.projectId, id, 1, 3), t.animator.onePicture(ME.ownerId, ME.projectId, id, 9, 0), t.animator.onePicture("someone-else", ME.projectId, id, 1, 1)], [null, null, null]);

  const undone = t.animator.undo(ME.ownerId, ME.projectId, id); assert.ok(undone.ok && undone.animation.current === 1);
  const redone = t.animator.redo(ME.ownerId, ME.projectId, id); assert.ok(redone.ok && redone.animation.current === 2);

  // (Nov 28) strokes kept one by one stay in the SAME fix version: no new version, the fix before them still in it, v1 untouched
  const first = statSync(join(dir, "layers", "0001.png")).ino, untouched = statSync(join(dir, "layers", "0000.png")).ino;
  const stroke = await t.animator.fix(ME.ownerId, ME.projectId, id, 2, [{ picture: 0, erase: ERASE }], true);
  assert.ok(stroke.ok, JSON.stringify(stroke));
  if (!stroke.ok) return;
  assert.deepEqual([stroke.animation.current, stroke.animation.versions.length, stroke.animation.versions[1].fixOf, stroke.animation.versions[1].report!.frames], [2, 2, 1, { edited: 3, added: 0, deleted: 0 }]);
  assert.notEqual(statSync(join(dir, "layers", "0000.png")).ino, untouched, "the new stroke is in it");
  assert.equal(statSync(join(dir, "layers", "0001.png")).ino, first, "the fix before it is still in it");
  assert.equal(statSync(join(v1, "layers", "0001.png")).ino, was, "the animator's own version is untouched");
  assert.ok(!readdirSync(join(t.config.outDir, ME.projectId, id)).some((f) => f.includes(".old-")), "nothing left beside it");
  const back1 = t.animator.undo(ME.ownerId, ME.projectId, id); assert.ok(back1.ok && back1.animation.current === 1, "Undo takes the whole hand fix back");
  t.animator.redo(ME.ownerId, ME.projectId, id);

  await t.animator.turn({ ...ME, animationId: id, message: "then he sits down", recentConversation: [] });
  await until(() => t.animator.get(ME.ownerId, ME.projectId, id)!.versions[2]?.status === "done");
  assert.equal(t.calls[1].args[t.calls[1].args.indexOf("--prev") + 1], dir, "the edit is made from the fixed version");
  assert.ok(!readdirSync(join(t.config.outDir, ME.projectId, id)).some((f) => f.includes(".part") || f.includes(".fix-")));
  // after a server restart (a new runner reads animation.json): the fixed version is still found, and can be fixed again
  const again = setupOn(t.config, (call) => playEngineOk(call.args));
  const back = again.animator.get(ME.ownerId, ME.projectId, id)!;
  assert.equal(back.versions[1].report!.layersDir, join(dir, "layers"));
  again.animator.undo(ME.ownerId, ME.projectId, id);   // (back to the fixed version: the fake engine's own versions keep no block pictures)
  const more = await again.animator.fix(ME.ownerId, ME.projectId, id, 2, [{ picture: 0, erase: ERASE }]);
  assert.ok(more.ok, JSON.stringify(more));
});

test("no fix while the animation is being made; a version that keeps no pictures of its own is refused and nothing is left behind", async () => {
  const hang = setup(() => playEngineHang(), "create_jacks_flip");
  const a = await hang.animator.turn({ ...ME, animationId: null, message: "jacks", recentConversation: [] });
  const id = a.ok && a.animation ? a.animation.animationId : "";
  const busy = await hang.animator.fix(ME.ownerId, ME.projectId, id, 1, [{ picture: 0, erase: ERASE }]);
  assert.ok(!busy.ok && busy.status === 409);
  hang.animator.cancel(ME.ownerId, ME.projectId, id);

  const t = setup((call) => playEngineOk(call.args), "create_jacks_flip");
  const b = await t.animator.turn({ ...ME, animationId: null, message: "jacks", recentConversation: [] });
  const id2 = b.ok && b.animation ? b.animation.animationId : "";
  await until(() => t.animator.get(ME.ownerId, ME.projectId, id2)!.versions[0].status === "done");
  const out = await t.animator.fix(ME.ownerId, ME.projectId, id2, 1, [{ picture: 0, erase: ERASE }]);
  assert.ok(!out.ok && out.status === 500);
  const snap = t.animator.get(ME.ownerId, ME.projectId, id2)!;
  assert.deepEqual([snap.versions.length, snap.current], [1, 1]);
  assert.deepEqual(readdirSync(join(t.config.outDir, ME.projectId, id2)).filter((f) => f.startsWith("v")), ["v1"]);
});

test("dry follow: where the fix would go on the other pictures is told, and NOTHING is changed (no version, no files)", async () => {
  const t = setup((call) => playEngineOk(call.args), "create_jacks_flip");
  const a = await t.animator.turn({ ...ME, animationId: null, message: "jacks then a front flip", recentConversation: [] });
  const id = a.ok && a.animation ? a.animation.animationId : "";
  await until(() => t.animator.get(ME.ownerId, ME.projectId, id)!.versions[0].status === "done");
  const dir = join(t.config.outDir, ME.projectId, id);
  await addBlockPictures(join(dir, "v1"));
  const total = readdirSync(join(dir, "v1", "layers")).length, before = readdirSync(dir).sort();
  const out = await t.animator.fix(ME.ownerId, ME.projectId, id, 1, [{ picture: 1, erase: ERASE }], false, { from: 0, to: total - 1, dry: true });
  assert.equal(out.ok, true);
  const places = out.ok ? out.places ?? [] : [];
  assert.ok(places.length >= 1 && places.length <= total - 1 && places.every((p) => p.length === 5 && p[0] !== 1 && p[4] === 1), `places: ${JSON.stringify(places)}`);
  const now = t.animator.get(ME.ownerId, ME.projectId, id)!;
  assert.equal(now.versions.length, 1); assert.equal(now.current, 1);
  assert.deepEqual(readdirSync(dir).sort(), before, "no folder was made");
});
