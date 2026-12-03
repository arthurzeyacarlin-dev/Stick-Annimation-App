import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { projectCopy } from "./v1FixVersion.ts";

test("a project's copy shares the painted pictures and nothing else", () => {
  const dir = mkdtempSync(join(tmpdir(), "copy-"));
  try {
    const a = join(dir, "a"), b = join(dir, "b"); mkdirSync(join(a, "anim", "v1", "layers"), { recursive: true }); mkdirSync(join(a, "anim", "v1", "blocks", "b1", "man-layers", "shapes"), { recursive: true });
    for (const f of ["anim/animation.json", "chat.jsonl", "anim/v1/report.json", "anim/v1/viewer_sheet.png", "anim/v1/layers/0000.png", "anim/v1/blocks/b1/man-layers/shapes/s0000.png"]) writeFileSync(join(a, f), f);
    projectCopy(a, b); const same = (f: string) => statSync(join(a, f)).ino === statSync(join(b, f)).ino;
    assert.ok(same("anim/v1/layers/0000.png")); assert.ok(same("anim/v1/blocks/b1/man-layers/shapes/s0000.png"));
    for (const f of ["anim/animation.json", "chat.jsonl", "anim/v1/report.json", "anim/v1/viewer_sheet.png"]) assert.ok(!same(f), f);
    writeFileSync(join(b, "anim/animation.json"), "mine"); assert.equal(readFileSync(join(a, "anim/animation.json"), "utf8"), "anim/animation.json");
    rmSync(b, { recursive: true }); assert.equal(readFileSync(join(a, "anim/v1/layers/0000.png"), "utf8"), "anim/v1/layers/0000.png");   // (the copy deleted: the original keeps everything)
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
