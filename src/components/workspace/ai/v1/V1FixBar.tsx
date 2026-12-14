"use client";

import type React from "react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { seenCopy } from "@/src/lib/multiFrame/seenOnPage";
import { paintOnPaper, wholeHole } from "@/src/lib/multiFrame/meansAdd";
import { afterAnother, besides, isMoved, landed, liftSeed, placeOfLift, saidOf, type Lifted, type LiftPlace, type Rect } from "@/src/lib/multiFrame/liftedThing";
import { pouredInside, attachRecipe, growRecipe, pieceRecipe, shapeRecipe, strokeRecipe, teachFromBox } from "@/src/lib/multiFrame/teachFromBox";
import { createPortal } from "react-dom";
import {
  applyExample, cellsNear, exampleDiff, fixFrameCount, fixPictureOfFrame, fixPicturesOfFrames, markToErase, recolorOf, understand, type Understood,
  type ExampleStep, type FixPatch, type FixRecolor, type FixPicture, type FixTiming, type PageInk, type V1FixOp,
} from "@/src/lib/ai/v1Animator/v1FixFrames";
import { FIX_FRAMES_EVENT, type FixFramesRequest } from "@/src/lib/ai/v1Animator/v1FixEvent";
import { applyOwnStep, ownDiff, type OwnPic } from "@/src/lib/multiFrame/ownFrames";
import { EraserIcon, MultiFrameIcon, PencilIcon } from "@/src/components/ui/ToolIcons";
import { isMfRefusal, MF_SCOPES, mfLeftLine } from "@/src/lib/multiFrame/mfPool";
import type { EngineDrawingBridge } from "../engineDrawingBridge";
import { setStuckAiLayer } from "@/src/lib/learn/stuckWatch";
import { CloseButton } from "@/src/components/ui/CloseButton";
import { WorkBar } from "@/src/components/ui/WorkBar";
import { ActivityWords } from "@/src/components/assistant/AssistantText";
import { setAiLayerForBackground } from "@/src/lib/background/h3Background";
import type { V1AnimatorController, V1FixPick, V1VersionPictures } from "./v1AnimatorController.ts";
import { v1LaidFps, v1RetimeIndices } from "./v1CanvasPlacer.ts";

// (Arthur + dad, Nov 28) THE HUMAN MANUAL EDITOR. There is no new tool and no other screen: the person fixes a frame of the AI
// animation by hand with the normal Eraser and Pencil. This file does three things around that, and nothing else:
//   1. EVERY FIX IS KEPT BY THE AI, by itself: a moment after a stroke, what changed on that frame (the frame now, next to the AI's own
//      picture of it) is kept in the AI's OWN version of the animation (the proven fix() path, free: no AI, no credits). So the next AI
//      edit or "make it longer" goes on from his fixed frames. Nothing is re-placed on the canvas: his strokes are already there.
//   2. A small bar says so ("Frame 31 fixed. The AI keeps it.") and gives the two things that make it fast: Next frame, and
//      "Same fix on more frames" (his exact fix, in the same place, on the frames he slides to - for something that stays still).
//      Nothing here finds or follows anything: he says where, the app only repeats.
//   3. It teaches it: the first time the Eraser or the Pencil is picked on an AI animation (and from "Fix something" / "Take me there")
//      a card shows the three steps with the tools' own names.
// What it reads from the drawing workspace: one event when a drawing change is kept, and the frame's picture (frameInk, read only).

const COMMIT_EVENT = "diamond:drawing-committed";
// (Arthur, Nov 28: "whether the animation was made by the AI or by you, the tool always works") Multi-Frame also works on the layers
// he drew himself: the change is read from his drawing's own pixels and put straight onto the other frames' drawings (no AI in it).
// (Nov 29 15:47, Arthur: "I don't want him to use my drawing, never in a million years. He makes his own drawing.") Copying his
// drawing onto his own layers' other frames is exactly that: switched off. Multi-Frame learns changes on the AI's animation.
const OWN_LAYERS = false;
// (Dec 14 morning, Arthur: "multi-frame jumps frames") on the AI's layer but on a frame where its animation has no picture: a stroke there
// is not a Multi-Frame change (it jumped to frame 1 and said "that changed most of the drawing"). Gives where the AI's pictures are
// [first, last] (0-based), or null when he is on one of them.
const offAiFrames = (info: { frameIndex: number; states?: number[] } | null): [number, number] | null => {
  const st = info?.states; if (!info || !st || !st.length || (st[info.frameIndex] ?? -1) >= 0) return null;
  let a = -1, b = -1; st.forEach((v, i) => { if (v >= 0) { if (a < 0) a = i; b = i; } });
  return a < 0 ? null : [a, b];
};
// (Dec 6) the one path (Meta picks from his stroke as drawn): on when the app copy runs with NEXT_PUBLIC_MF_PATH=one (and MF_PATH=one on the server)
const ONE_PATH = process.env.NEXT_PUBLIC_MF_PATH === "one";

type Props = {
  readOnly: boolean;
  controller: () => V1AnimatorController | null;
  bridge: () => EngineDrawingBridge;
  aiLayerId: () => string | null;
  shown: () => { animationId: string; version: number; pictures: number[] } | null;   // which picture each timeline frame shows (the placer's own list)
};
type Box = { left: number; top: number; width: number; height: number };
type Bar = { frame: number; state: "saving" | "kept" | "failed"; why?: string };
type Last = { frame: number; picture: number; timing: FixTiming; full: ExampleStep; stage: readonly [number, number]; count: number; placed: number[] | null;
  /** the change was made on one of his OWN layers: that drawing's name, the canvas's pixel space, and where the page's corner is in it */
  own?: { key: string; canvas: { width: number; height: number }; origin: [number, number] };
  /** (Nov 28 21:17, "instead of using my drawing, it draws its own") what his paint MEANS: this thing gets a new colour / goes -
   *  done on every frame's own pixels by the recipe in `cover`. His paint itself is only the message: it is never kept. */
  smart?: Understood; sig?: string;
  /** (Nov 29 15:47) the AI's own picture of that frame (before his change): his box is read on it */
  raw?: FixPicture;
  /** (not understood yet) what his change was - a new colour, or rubbed out - so his box can teach WHICH thing */
  teach?: { kind: "recolour" | "remove"; to: [number, number, number] | null };
  /** (Nov 29 15:47, "the box is supposed to be around the thing I want edited") HIS box on his frame, picture pixels x, y, w, h */
  home?: [number, number, number, number];
  /** the change as it was first looked at: the same change looked at again never overrides what his box taught */
  msgSig?: string;
  /** (Nov 28) he covered a thing up (a collar filled over): the recipe to take it off the other frames' own pixels, and what else he drew */
  cover?: { recolor: FixRecolor; rest: FixPatch | null } | null;
  /** (Dec 2, Oliver: "a simple way ... apply it to the frames that need it") SET IT MYSELF: nothing is guessed or followed. His own change
   *  goes where he puts the box on a few frames, in a straight line between two of them; frames outside those are left alone. */
  show?: true;
  /** (the Remove button) what he scribbled over is to be taken off: it was NOT kept as a drawing */
  remove?: boolean;
  /** (the Recolour button) ... or gets the colour he dabbed on it */
  tint?: boolean };   // his whole fix on the frame he fixed last

const canvasArea = (): Box | null => {
  const el = document.querySelector<HTMLElement>("[data-workspace-canvas-host]")?.parentElement; if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
};
const patchPng = (p: FixPatch): string | null => {
  const c = document.createElement("canvas"); c.width = p.w; c.height = p.h;
  const ctx = c.getContext("2d"); if (!ctx) return null;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
  return c.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
};
const opOf = (picture: number, st: ExampleStep): V1FixOp | null => {
  const op: V1FixOp = { picture };
  if (st.erase.length) op.erase = st.erase.slice(0, 8).map(markToErase);
  if (st.draw) { const png = patchPng(st.draw); if (png) op.draw = { x: st.draw.x, y: st.draw.y, png }; }
  return op.erase || op.draw ? op : null;
};
// (Arthur, Nov 28: "there's barely any settings") the settings of Remove / Recolour, put on the recipe before it is sent:
// reach = how much counts as the thing (0 exact: only its surest colours, 1 normal, 2 wide: colours right next to its own too),
// shade = Recolour keeps its light and dark, ring = Remove cleans up this much around it (tight / normal / wide).
type MarkOpt = { reach: 0 | 1 | 2; shade: boolean; ring: 0 | 1 | 2 };
const tuneRecolor = (rc: FixRecolor, o: MarkOpt): FixRecolor => {
  if (rc.mask) return rc;
  let also = rc.also ?? [];
  if (o.reach === 0) also = [];
  if (o.reach === 2) { const all = new Set([...rc.from, ...also]); for (const c of [...all]) for (const n of cellsNear(c)) all.add(n); also = [...all].filter((c) => !rc.from.includes(c)).sort((p, q) => p - q).slice(0, 64); }
  const { also: _was, shade: _shade, ...rest } = rc; void _was; void _shade;
  return { ...rest, ...(also.length ? { also } : {}), ...(rc.to && o.shade ? { shade: true } : {}), ...(rc.to ? {} : { ring: [3, 6, 10][o.ring] }) };
};
// (Nov 28 19:10, "it draws the box for me") the frames HE put the box on keep how he turned and sized it; every other frame's turn
// and size run evenly from one of his frames to the next (the app only ever finds WHERE the thing is, never how it is turned).
const smoothPose = (moves: Moves, keys: ReadonlySet<number>, own: number): Moves => {
  const ks = [own, ...[...keys].filter((k) => k !== own && moves[k])].sort((a, b) => a - b);
  const of = (k: number): [number, number] => (k === own ? [0, 1] : [moves[k][2], moves[k][3]]);
  const pose = (f: number): [number, number] => {
    if (f <= ks[0]) return of(ks[0]);
    for (let i = 1; i < ks.length; i += 1) if (f <= ks[i]) { const a = ks[i - 1], b = ks[i], t = (f - a) / Math.max(1, b - a), pa = of(a), pb = of(b); return [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t]; }
    return of(ks[ks.length - 1]);
  };
  const out: Moves = {};
  for (const [f, m] of Object.entries(moves)) { const n = Number(f); if (keys.has(n)) out[n] = m; else { const q = pose(n); out[n] = m[4] !== undefined ? [m[0], m[1], q[0], q[1], m[4]] : [m[0], m[1], q[0], q[1]]; } }
  return out;
};
/** The frames (from..to) where the app could not see the thing and he did not show it: runs of frames with no place, unless the
 *  run is short (6 frames at most, between two known places) or lies between two frames HE placed. Those stay as they are.
 *  (Nov 28 20:14, TRIED AND TAKEN OUT: filling a whole stretch from ONE placed frame, in a straight line. On his backflip one drag
 *  in mid-air "covered" all 19 frames - and put the erase box on the HEAD on frame 20. A wrong erase is worse than a grey box.) */
/** (Dec 6, Arthur: no false counts - the page said "found on every frame" and the button "145 frames" when it was 142) The frames
 *  (from..to) with no place that `unseenFrames` lets through as a short gap. On the followed-outline path nothing fills those in: the
 *  change is not made there, so they are not "found" and not counted. (A box he places IS filled in between: not counted for that.) */
const gapFrames = (moves: Moves, own: number, from: number, to: number, unseen: readonly number[]): number => { const u = new Set(unseen); let k = 0; for (let f = from; f <= to; f += 1) if (f !== own && !moves[f] && !u.has(f)) k += 1; return k; };
const unseenFrames = (moves: Moves, keys: ReadonlySet<number>, own: number, from: number, to: number, show = false, gone?: ReadonlySet<number>): number[] => {
  const known = (f: number) => f === own || Boolean(moves[f]), his = (f: number) => f === own || keys.has(f), out: number[] = [];
  for (let f = from; f <= to; f += 1) {
    if (known(f)) continue;
    let e = f; while (e + 1 <= to && !known(e + 1)) e += 1;
    const left = f - 1 >= 0 && known(f - 1), right = known(e + 1);
    if (!(left && right && (e - f + 1 <= 6 || (show ? his(f - 1) || his(e + 1) : his(f - 1) && his(e + 1))))) for (let k = f; k <= e; k += 1) out.push(k);
    f = e;
  }
  // (another scene, like an X-ray picture between two cuts: never filled in by itself, only when he puts it there)
  if (gone?.size) { for (const f of gone) if (f >= from && f <= to && !known(f) && !out.includes(f)) out.push(f); out.sort((a, b) => a - b); }
  return out;
};
/** (Dec 3, "Insert Frame", then Multi-Frame: every later frame was taken for changed by hand and SAVED so) the first frame whose drawing is not the one the
 *  animator put there, and which of its pictures it is by its number. null = the timing is as it was made. `holds` = frames that show the same picture as the one before */
export function firstMovedFrame(states: readonly number[] | undefined, count: number, same: (frame: number) => boolean): { frame: number; place: number } | null {
  if (!states?.length || states[0] < 0) return null; let owner = 0;
  for (let i = 0; i < Math.min(count, states.length); i += 1) { if (i && !same(i)) owner = i; if (states[i] >= 0 && states[i] - states[0] !== owner) return { frame: i, place: states[i] - states[0] }; }
  return states.length < count ? { frame: Math.max(0, states.length - 1), place: count - 1 } : null;
}
type LiftTold = Lifted & { source: HTMLCanvasElement };
const toPicture = (r: Rect, map: { scale: number; offsetX: number; offsetY: number }, stage: readonly number[]): Rect => { const k = stage[1] / 1080, page = (x: number, y: number) => [((x - map.offsetX) / map.scale - 960) * k + stage[0] / 2, ((y - map.offsetY) / map.scale) * k], [cx, cy] = page(r.cx, r.cy); return { cx, cy, w: (r.w / map.scale) * k, h: (r.h / map.scale) * k }; };
/** (Dec 3) a big thing rubbed out: hardly anything new is on the frame, and something is still drawn (a frame that was cleared has nothing left) */
export function isBigRubOut(d: ReturnType<typeof exampleDiff>, now: PageInk | null): boolean {
  if (!d.erased || !now || d.changed < 4000) return false; let drew = 0, left = 0; if (d.added) for (let i = 3; i < d.added.data.length; i += 4) if (d.added.data[i]) drew += 1;
  if (drew > 0.06 * d.changed) return false; for (let i = 0; i < now.data.length && left < 400; i += 4) if ((765 - now.data[i] - now.data[i + 1] - now.data[i + 2]) * now.data[i + 3] > 48 * 255) left += 1; return left >= 400;
}
const stepOf = (d: ReturnType<typeof exampleDiff>): ExampleStep => ({ erase: d.erased ? [d.erased] : [], draw: d.added });
const wholeStep = (st: ExampleStep): ExampleStep => ({ ...st, erase: st.erase.map(wholeHole) });   // ("Add this hole": no scratches left in it)
// where his fix is on the screen right now (the box around it). The AI's picture is laid on the page top edge to bottom edge, centred;
// the page as it is seen on the screen (zoomed and moved with the canvas) is the stage guide's own box.
const spotOf = (l: Last, off: readonly number[] = [0, 0]): Box | null => {
  const page = document.querySelector<HTMLElement>("[data-workspace-stage-guide]")?.getBoundingClientRect();
  if (!page || page.height <= 0) return null;
  // (Dec 5) the same box as thingBox: his box, else the thing Meta found on his picture, else his own marks
  const tb = thingBox(l); if (!tb || tb[2] <= 0) return null;
  const x0 = tb[0], y0 = tb[1], x1 = tb[0] + tb[2], y1 = tb[1] + tb[3];
  const [W, H] = l.stage, z = page.height / H, left = page.left + page.width / 2 - (W * z) / 2;
  return { left: left + (x0 + off[0]) * z - 5, top: page.top + (y0 + off[1]) * z - 5, width: (x1 - x0) * z + 10, height: (y1 - y0) * z + 10 };
};
/** (Nov 30 council, step 4) what will change on a picture, drawn on the page over the frame: the thing's own pixels in the new colour,
 *  or a white veil where it will be taken away. Made once per picture and colour. */
const veilCache = new Map<string, string>();
function previewImage(pv: { x: number; y: number; w: number; h: number; bits: string }, to: readonly number[] | null, stage: readonly number[]) {
  const page = typeof document !== "undefined" ? document.querySelector<HTMLElement>("[data-workspace-stage-guide]")?.getBoundingClientRect() : null;
  if (!page || page.height <= 0) return null;
  const key = `${pv.x},${pv.y},${pv.w},${pv.h},${pv.bits.length},${pv.bits.slice(0, 40)},${pv.bits.slice(-40)},${to ? to.join(",") : "x"}`;
  let url = veilCache.get(key);
  if (!url) {
    const cv = document.createElement("canvas"); cv.width = pv.w; cv.height = pv.h; const ctx = cv.getContext("2d"); if (!ctx) return null;
    const img = ctx.createImageData(pv.w, pv.h), bin = atob(pv.bits);
    for (let i = 0; i < pv.w * pv.h; i += 1) if (bin.charCodeAt(i >> 3) & (128 >> (i & 7))) { const o = i * 4; if (to) { img.data[o] = to[0]; img.data[o + 1] = to[1]; img.data[o + 2] = to[2]; img.data[o + 3] = 170; } else { img.data[o] = 255; img.data[o + 1] = 255; img.data[o + 2] = 255; img.data[o + 3] = 200; } }
    ctx.putImageData(img, 0, 0); url = cv.toDataURL(); veilCache.set(key, url); if (veilCache.size > 60) veilCache.delete(veilCache.keys().next().value!);
  }
  const [W, H] = stage, z = page.height / H, left = page.left + page.width / 2 - (W * z) / 2;
  return <img src={url} alt="" aria-hidden="true" data-v1-fix-preview="" style={{ position: "fixed", left: left + pv.x * z, top: page.top + pv.y * z, width: pv.w * 4 * z, height: pv.h * 4 * z, maxWidth: "none", imageRendering: "pixelated", pointerEvents: "none", zIndex: 40 }} />;   // (maxWidth: the page squeezes every picture into its parent, and the moved one's parent has no width)
}
/** (Dec 5 night, Arthur: "I don't want the blue box anymore. I just want this blue pixelated outline of the thing I wanted changed")
 *  the edge of what Meta found on a picture, in the app's blue, in Meta's own grain (pixelated). Made once per picture. */
function outlineImage(pv: { x: number; y: number; w: number; h: number; bits: string }, stage: readonly number[]) {
  const page = typeof document !== "undefined" ? document.querySelector<HTMLElement>("[data-workspace-stage-guide]")?.getBoundingClientRect() : null;
  if (!page || page.height <= 0) return null;
  const key = `o,${pv.x},${pv.y},${pv.w},${pv.h},${pv.bits.length},${pv.bits.slice(0, 40)},${pv.bits.slice(-40)}`;
  let url = veilCache.get(key);
  if (!url) {
    // (two cells of room all round, so an edge on the box's border is drawn too; two cells thick: seen at any zoom)
    const W = pv.w + 4, H = pv.h + 4, cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d"); if (!ctx) return null;
    const bin = atob(pv.bits), on = (x: number, y: number) => x >= 0 && y >= 0 && x < pv.w && y < pv.h && (bin.charCodeAt((y * pv.w + x) >> 3) & (128 >> ((y * pv.w + x) & 7))) !== 0;
    const img = ctx.createImageData(W, H);
    for (let y = -2; y <= pv.h + 1; y += 1) for (let x = -2; x <= pv.w + 1; x += 1) {
      if (on(x, y)) continue;   // (the outline lies just OUTSIDE the thing: its own pixels stay visible in their new colour)
      let near = false; for (let dy = -2; dy <= 2 && !near; dy += 1) for (let dx = -2; dx <= 2 && !near; dx += 1) if (Math.abs(dx) + Math.abs(dy) <= 2 && on(x + dx, y + dy)) near = true;
      if (!near) continue;
      const o = ((y + 2) * W + (x + 2)) * 4; img.data[o] = 37; img.data[o + 1] = 120; img.data[o + 2] = 255; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0); url = cv.toDataURL(); veilCache.set(key, url); if (veilCache.size > 60) veilCache.delete(veilCache.keys().next().value!);
  }
  const [W, H] = stage, z = page.height / H, left = page.left + page.width / 2 - (W * z) / 2;
  return <img src={url} alt="" aria-hidden="true" data-v1-fix-outline="" style={{ position: "fixed", left: left + (pv.x - 8) * z, top: page.top + (pv.y - 8) * z, width: (pv.w + 4) * 4 * z, height: (pv.h + 4) * 4 * z, maxWidth: "none", imageRendering: "pixelated", pointerEvents: "none", zIndex: 41 }} />;
}
/** frames it was NOT seen on that lie between frames it WAS seen on (a few frames each side): there it was lost, not gone */
const missedInside = (unseen: readonly number[], own: number, sp: readonly number[]): number[] => {
  const no = new Set(unseen), seen = (f: number) => f >= sp[0] && f <= sp[1] && !no.has(f), out: number[] = [];
  for (const f of unseen) { let a = false, b = false; for (let k = 1; k <= 6 && !(a && b); k += 1) { if (seen(f - k) || f - k === own) a = true; if (seen(f + k) || f + k === own) b = true; } if (a && b) out.push(f); }
  return out;
};
/** where "Show me where I lost it" goes. His own added drawing: the middle of every lost stretch (one drag there covers the most); another
 *  scene is not lost. Anything else: the frames lost between frames it was seen on, as before. */
const lostRuns = (unseen: readonly number[], l: Last, sp: readonly number[], gone: ReadonlySet<number>): number[] => {
  if (!l.show) return missedInside(unseen, l.frame, sp);
  const fs = unseen.filter((f) => !gone.has(f)), out: number[] = [];
  for (let i = 0; i < fs.length; i += 1) { let e = i; while (e + 1 < fs.length && fs[e + 1] === fs[e] + 1) e += 1; out.push(fs[(i + e) >> 1]); i = e; }
  return out;
};
/** how long the first search of a clip can take (measured in the app: 195 frames 15 s, 411 frames 31 s); every later one is quicker */
/** (Dec 3 night) a clip painted all over (a cave, a beach) is slower to read and to write: about a minute, not 15 seconds. Told from his own frame's picture */
const heavyClip = { now: false }, paintedAll = (pic: { width: number; height: number; data: ArrayLike<number> }) => { let on = 0, n = 0; for (let i = 3; i < pic.data.length; i += 4 * 997) { n += 1; if (pic.data[i] > 200) on += 1; } return n > 0 && on / n > 0.5; };
const KEEP_AWAKE = false;   // (Dec 5 night: cost first - the card is not kept awake while he works)
/** (Dec 5 night, Arthur: "there's just a tiny progress bar, and it just says working. I don't want that. I want a progress bar showing it's
 *  working, it's tracking, it's doing the edit, or it's learning") the three steps, the one it is on, a real bar from the server's own count */
// (Dec 12, Arthur: "consistent working loading thing") the same shining words and the same blue bar as the AI animator, no steps of its own
function Progress({ stage, n }: { stage: "learn" | "track" | "edit"; n: { found: number; of: number; left: number } | null }) {
  const full = Boolean(n && n.of > 0 && n.found >= n.of);   // (Dec 12 night, seen live: the count is only the first of its rounds - 140 of 140 after 15 s, done after 76 s - so it never says "almost done" or how many seconds are left)
  const pct = n && n.of > 0 && n.found > 0 && !full ? Math.min(100, Math.round((100 * n.found) / n.of)) : null;
  const title = stage === "edit" ? "Changing every frame" : "Finding it on every frame";
  const sub = stage === "track" ? "Checking every frame once more" : "One moment";
  return <div className="fxg" role="status" aria-live="polite" data-v1-fix-progress={stage}>
    <b><ActivityWords label={title} /></b>
    <WorkBar pct={pct} label={title} />
    <span>{full ? "Checking every frame once more" : n && n.of > 0 && n.found > 0 ? <><b data-v1-fix-count="">{n.found} of {n.of}</b> frames</> : n && n.of > 0 ? `Getting ready… then ${n.of} frames` : sub}</span>
  </div>;
}
/** the frames it is on, in words: "frames 28-30", "frame 12, frames 40-44" */
// (Dec 6) frames where it is not sure where his part is: said as "not sure", never as "not found"
/** (Dec 12 night) the plain words after the button: how many frames changed, and honestly how many it left alone */
const doneWords = (changed: number, left: number, many = false): string => `Done! ${Math.max(1, changed)} ${changed <= 1 ? "frame" : "frames"} changed.${left > 0 ? ` ${left} ${left === 1 ? "stays as it was" : "stay as they were"}: I didn't see ${many ? "them" : "it"} there.` : ""}`;
const framesWords = (sp: readonly number[], unseen: readonly number[], own: number): string => {
  const no = new Set(unseen), runs: string[] = []; let s0 = -1;
  for (let f = sp[0]; f <= sp[1] + 1; f += 1) { const on = f <= sp[1] && (!no.has(f) || f === own); if (on && s0 < 0) s0 = f; if (!on && s0 >= 0) { runs.push(s0 === f - 1 ? `frame ${s0 + 1}` : `frames ${s0 + 1}–${f}`); s0 = -1; } }
  return runs.slice(0, 4).join(", ") + (runs.length > 4 ? ", …" : "");
};
/** where the thing is on his frame, in picture pixels: his box, else what was understood, else where he changed the frame */
/** points of what he painted (picture pixels, x y x y), for the question "does it run along an arm or a leg?". Only paint, nothing rubbed out */
const strokeOf = (st: ExampleStep): number[] => {
  const d = st.draw, out: number[] = []; if (!d || st.erase.length) return out; const on: number[] = []; for (let k = 0; k < d.w * d.h; k += 1) if (d.data[4 * k + 3] >= 40) on.push(k);
  const step = Math.max(1, on.length / 350); for (let j = 0; j < on.length; j += step) { const k = on[Math.floor(j)]; out.push(d.x + (k % d.w), d.y + Math.floor(k / d.w)); } return out;
};
// (Dec 5, found in Chrome: a thin line on a head -> "Colour the whole thing" coloured the whole head, but the blue box stayed a thin strip
// round his line, "Wrong spot? Drag me onto it") once Meta has found THE THING on his own picture, the box is the thing's own box
const thingBox = (l: Last): [number, number, number, number] | null => {
  if (l.home) return l.home;
  { const st = (l as { seenBox?: [number, number, number, number] }).seenBox; if (st) return st; }
  if (l.smart && l.cover) { const b = l.cover.recolor.box; return [b[0], b[1], b[2], b[3]]; }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const m of [...l.full.erase, ...(l.full.draw ? [l.full.draw] : [])]) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  return x1 > x0 ? [x0, y0, x1 - x0, y1 - y0] : null;
};
/** (Dec 12 night) the colors to tap: the first one is picked when the pencil is still black */
const MF_COLORS: readonly (readonly [string, string])[] = [["Red", "#e03131"], ["Orange", "#f76707"], ["Yellow", "#ffd43b"], ["Green", "#2f9e44"], ["Blue", "#1c7ed6"], ["Purple", "#9c36b5"], ["Brown", "#8d5524"], ["Black", "#000000"], ["White", "#ffffff"]];
/** which change this is: the same change looked at afresh keeps its name, a new stroke gets a new one */
const wantOf = (l: Last) => `${l.frame}:${l.sig ?? l.msgSig ?? (l.show ? "show" : "")}`;
type Edge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
// (Nov 28, "what if it is moving?") where his fix goes on a frame: he drags the blue box onto the thing on a frame or two; between two
// of his places it goes in a straight line, before the first and after the last it stays there (his own frame is where he made it)
// (and, for a thing that spins or comes closer: how far it is TURNED there, in degrees, and how many times BIGGER)
/** (Dec 2, found by using it: a hat moved 14 screen pixels counted as "the wrong thing" - its turn and the whole stretch were thrown away)
 *  wrong thing = dragged further than the thing is big, never a little correction */
const farOf = (l: Last): number => { const b = thingBox(l); return b ? Math.max(60, 1.2 * Math.max(b[2], b[3])) : 60; };
/** (Dec 2) what he drew or rubbed, as one little picture: shown INSIDE the blue box on the other frames, so he sees what he is placing */
const ghosts = new WeakMap<Last, { url: string; x: number; y: number; w: number; h: number } | null>();
// (Dec 7, Arthur: "Screw all boxes... only pixel outlines") his own drawing on another frame: no box round it - a pixel outline that hugs
// the drawing's own pixels, in the app's blue (grey where it is not sure)
const OUTLINE = (c: string) => `drop-shadow(1.5px 0 0 ${c}) drop-shadow(-1.5px 0 0 ${c}) drop-shadow(0 1.5px 0 ${c}) drop-shadow(0 -1.5px 0 ${c})`;
const ghostOf = (l: Last) => {
  if (ghosts.has(l)) return ghosts.get(l)!;
  const d = l.full.draw, all = [...l.full.erase, ...(d ? [d] : [])]; let out: { url: string; x: number; y: number; w: number; h: number } | null = null;
  if (all.length) {
    const x = Math.min(...all.map((m) => m.x)), y = Math.min(...all.map((m) => m.y)), w = Math.max(...all.map((m) => m.x + m.w)) - x, h = Math.max(...all.map((m) => m.y + m.h)) - y, cv = document.createElement("canvas"), ctx = cv.getContext("2d");
    if (ctx && w > 0 && h > 0 && w * h < 8e6) {
      cv.width = w; cv.height = h; const img = ctx.createImageData(w, h);
      for (const m of l.full.erase) for (let b = 0; b < m.h; b += 1) for (let a = 0; a < m.w; a += 1) if (m.m[b * m.w + a]) { const o = 4 * ((b + m.y - y) * w + a + m.x - x); img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = 245; }
      if (d) for (let b = 0; b < d.h; b += 1) for (let a = 0; a < d.w; a += 1) { const q = 4 * (b * d.w + a); if (d.data[q + 3] > 8) { const o = 4 * ((b + d.y - y) * w + a + d.x - x); for (let e = 0; e < 4; e += 1) img.data[o + e] = d.data[q + e]; } }
      ctx.putImageData(img, 0, 0); out = { url: cv.toDataURL(), x, y, w, h };
    }
  }
  ghosts.set(l, out); return out;
};
type Place = [number, number, number, number] | [number, number, number, number, number];   // dx, dy (picture pixels), turned (degrees, clockwise), size (times), across (Dec 5: squashed while he spins; none = 1)
type Moves = Record<number, Place>;   // timeline frame -> where the change goes there, from where he made it
/** (Dec 2) "Set it myself" with a head to ride on: the head's way on every frame, corrected evenly by what he dragged (nothing before his
 *  first and after his last drag but that drag's own correction). Frames where the head isn't seen have no place of their own. */
const rideMoves = (found: Moves, own: number, keys: ReadonlySet<number>, at: Moves, FAR = 40): Moves => {
  // (he drags it far away from where the app had it: there the app had the WRONG thing. That whole stretch, up to where it jumped, is
  // forgotten - a small correction is spread over the frames around it, a wrong thing never is)
  const guide: Moves = { ...found }, JUMP = 45;
  for (const k of keys) {
    const m = at[k], g = found[k]; if (!m || !g || Math.hypot(m[0] - g[0], m[1] - g[1]) < FAR) continue;
    for (const dir of [1, -1]) for (let f = k; found[f + dir] && f + dir !== own && Math.hypot(found[f + dir][0] - found[f][0], found[f + dir][1] - found[f][1]) < JUMP; f += dir) delete guide[f + dir];
    delete guide[k];
  }
  const fix: [number, ...Place][] = [[own, 0, 0, 0, 1]];
  for (const k of keys) { const m = at[k], g = guide[k]; if (m && g) fix.push([k, m[0] - g[0], m[1] - g[1], m[2] - g[2], m[3] / g[3]]); }
  fix.sort((a, b) => a[0] - b[0]);
  const out: Moves = {};
  for (const [f, g] of Object.entries(guide)) {
    const n = Number(f); let b = fix.findIndex((q) => q[0] >= n); if (b < 0) b = fix.length - 1;
    const a = fix[b][0] >= n && b > 0 ? b - 1 : b, t = fix[b][0] === fix[a][0] ? 0 : (n - fix[a][0]) / (fix[b][0] - fix[a][0]), c = fix[a].map((v, i) => v + (fix[b][i] - v) * t);
    out[n] = g[4] !== undefined ? [g[0] + c[1], g[1] + c[2], g[2] + c[3], g[3] * c[4], g[4]] : [g[0] + c[1], g[1] + c[2], g[2] + c[3], g[3] * c[4]];   // (Dec 5: the spin's across rides along)
  }
  for (const k of keys) if (at[k]) out[k] = at[k];
  return out;
};
const placeAt = (frame: number, own: number, moves: Moves): Place => {
  const pts: number[][] = [[own, 0, 0, 0, 1, 1]];
  for (const [f, m] of Object.entries(moves)) if (Number(f) !== own) pts.push([Number(f), m[0], m[1], m[2], m[3], m[4] ?? 1]);
  pts.sort((a, b) => a[0] - b[0]);
  const of = (v: readonly number[]): Place => (v[5] < 0.995 ? [v[1], v[2], v[3], v[4], v[5]] : [v[1], v[2], v[3], v[4]]);
  if (frame <= pts[0][0]) return of(pts[0]);
  for (let k = 1; k < pts.length; k += 1) if (frame <= pts[k][0]) { const a = pts[k - 1], b = pts[k], t = (frame - a[0]) / Math.max(1, b[0] - a[0]); return of(a.map((v, i) => v + (b[i] - v) * t)); }
  return of(pts[pts.length - 1]);
};
/** (Nov 28 19:10, his feet test) an ERASE put on other frames takes everything inside the box he sees there - a foot has another
 *  shape on every frame, so the exact shape he rubbed out on one frame leaves bits on the others. Anything drawn stays as drawn. */
const boxStep = (l: Last): ExampleStep => {
  const step = l.full; if (!step.erase.length || step.draw) return step;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const m of step.erase) { x0 = Math.min(x0, m.x); y0 = Math.min(y0, m.y); x1 = Math.max(x1, m.x + m.w); y1 = Math.max(y1, m.y + m.h); }
  x0 = Math.floor(x0) - 5; y0 = Math.floor(y0) - 5; x1 = Math.ceil(x1) + 5; y1 = Math.ceil(y1) + 5;
  if (!l.own) { x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(Math.floor(l.stage[0]), x1); y1 = Math.min(Math.floor(l.stage[1]), y1); }   // (the AI's pictures end at the page)
  return x1 > x0 && y1 > y0 ? { erase: [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0, m: new Uint8Array((x1 - x0) * (y1 - y0)).fill(1) }], draw: null } : step;
};
/** (Nov 28 20:18) the panel took him to a frame the timeline is not showing (frame 70 of 93, a frame in mid-flip): the timeline is
 *  scrolled so that frame is in view - by its own scroll box, nothing else on the page moves. */
const revealFrame = (frame: number) => window.setTimeout(() => {
  // (through the timeline's OWN scroll bar, so every layer's row and the ruler move together, exactly as when he drags it)
  const bars = [...document.querySelectorAll<HTMLInputElement>(".timeline-bottom-scrollbar-slider")], bar = bars.find((e) => e.offsetWidth > 0) ?? bars[0];
  const view = document.querySelector<HTMLElement>(".timeline-frame-main-scroll"), cell = document.querySelector<HTMLElement>("[data-frame-index]");
  if (!bar || !view || !cell) return;
  const width = cell.getBoundingClientRect().width || 13, at = frame * width, now = Number(bar.value) || 0, wide = view.clientWidth;
  if (at >= now + width && at <= now + wide - 2 * width) return;   // (already in view)
  const to = Math.max(Number(bar.min) || 0, Math.min(Number(bar.max) || 0, Math.round(at - wide / 2)));
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(bar, String(to));
  bar.dispatchEvent(new Event("input", { bubbles: true })); bar.dispatchEvent(new Event("change", { bubbles: true }));
}, 80);
const ON_KEY = "diamond.multiframe.on.v1";
const pageOnScreen = () => document.querySelector<HTMLElement>("[data-workspace-stage-guide]")?.getBoundingClientRect() ?? null;

/** His paint is (nearly) ONE colour: 9 of 10 painted pixels are within a small step of the most common one. (A frame that is
 *  another picture altogether differs in many colours.) */
function oneColour(patch: { w: number; h: number; data: ArrayLike<number> }): boolean {
  const bins = new Map<number, number>(); let all = 0, top = 0, key = 0;
  for (let q = 0; q < patch.w * patch.h * 4; q += 4) { if (patch.data[q + 3] < 128) continue; all += 1; const k = (patch.data[q] >> 4 << 8) | (patch.data[q + 1] >> 4 << 4) | (patch.data[q + 2] >> 4), n = (bins.get(k) ?? 0) + 1; bins.set(k, n); if (n > top) { top = n; key = k; } }
  if (all < 40) return false;
  let near = 0; const r = key >> 8, g = (key >> 4) & 15, b = key & 15;
  for (const [k, n] of bins) if (Math.abs((k >> 8) - r) <= 1 && Math.abs(((k >> 4) & 15) - g) <= 1 && Math.abs((k & 15) - b) <= 1) near += n;
  return near >= 0.9 * all;
}
/** a change the app learned (it makes it itself on every frame) - the only kind that ever goes on other frames */
const learnedChange = (l: Last) => !l.own && Boolean(l.smart || l.remove || l.show);
const copyPic = (p: FixPicture): FixPicture => ({ width: p.width, height: p.height, data: new Uint8ClampedArray(p.data) });
/** the colour he painted most (his paint is the message: "this colour") */
function mainColour(patch: { w: number; h: number; data: ArrayLike<number> }): [number, number, number] | null {
  const bins = new Map<number, [number, number, number, number]>(); let best: [number, number, number, number] | null = null;
  for (let q = 0; q < patch.w * patch.h * 4; q += 4) {
    if (patch.data[q + 3] < 128) continue;
    const k = (patch.data[q] >> 4 << 8) | (patch.data[q + 1] >> 4 << 4) | (patch.data[q + 2] >> 4), b = bins.get(k) ?? [0, 0, 0, 0];
    b[0] += patch.data[q]; b[1] += patch.data[q + 1]; b[2] += patch.data[q + 2]; b[3] += 1; bins.set(k, b);
    if (!best || b[3] > best[3]) best = b;
  }
  return best && best[3] >= 8 ? [Math.round(best[0] / best[3]), Math.round(best[1] / best[3]), Math.round(best[2] / best[3])] : null;
}
/** presses the app's own tool button (the same as his click) */
const pressTool = (name: "brush" | "eraser") => { const all = [...document.querySelectorAll<HTMLElement>(`[data-workspace-tool="${name}"]`)]; (all.find((e) => e.offsetWidth > 0) ?? all[0])?.click(); };
export function V1FixBar({ readOnly, controller, bridge, aiLayerId, shown }: Props) {
  // (Dec 12, Arthur: "They have to know to color or erasing edits... something throughout the entire animation on that one thing") words only:
  // which of the two he pressed, and whether "Not right?" is open. What the change IS is still read from what he does on the frame.
  const [want, setWant] = useState<"color" | "erase" | null>(null);
  const [tool, setTool] = useState<string | null>(null), [toolMore, setToolMore] = useState(false);   // (Dec 12 night) the picked tool's own settings: folded under the panel until he asks
  // (Dec 12 18:20, Arthur: "I click eraser, it does not change at the right side. It says color even though I have the eraser selected, vice
  // versa") the panel says what the tool in his hand does, whichever side he picked it on: Pencil or Fill = color, Eraser = erase.
  useEffect(() => {
    const read = () => { const t = document.querySelector("[data-workspace-tool][data-selected]")?.getAttribute("data-workspace-tool") ?? null; setTool(t); setWant(t === "eraser" ? "erase" : t === "brush" || t === "fill" ? "color" : null); };
    read(); const watcher = new MutationObserver((list) => { if (list.some((m) => m.target instanceof Element && m.target.hasAttribute("data-workspace-tool"))) read(); });
    watcher.observe(document.body, { attributes: true, attributeFilter: ["data-selected"], subtree: true }); return () => watcher.disconnect();
  }, []);
  const [fixes, setFixes] = useState<boolean | null>(null);
  // (Dec 12 night) the pencil's color, to tap right in the panel (DrawingCanvas.tsx keeps it; only asked and told here)
  const [ink, setInkSeen] = useState<string | null>(null);
  useEffect(() => { const read = () => setInkSeen(document.body.dataset.brushColor ?? null); read(); window.addEventListener("diamond:brush-color-is", read); return () => window.removeEventListener("diamond:brush-color-is", read); }, []);
  const setInk = (hex: string) => window.dispatchEvent(new CustomEvent("diamond:brush-color", { detail: hex }));
  // (black on a black figure shows nothing: the first color is red, and the pencil is black again when Multi-Frame goes off)
  const madeRed = useRef(false);
  const pickColorIt = () => { setWant("color"); pressTool("brush"); if ((document.body.dataset.brushColor ?? "#000000") === "#000000" && !madeRed.current) { madeRed.current = true; setInk(MF_COLORS[0][1]); } };
  // (Dec 12 night, Arthur: "compress 2 steps into 1") THE BLUE BUTTON WORKS AT ONCE: pressed while it is still finding, the change goes on by
  // itself the moment everything is found. Only for that very change, and never when it lost the thing in between: then he is asked first.
  const [queuedFor, setQueuedFor] = useState<string | null>(null);
  const [bar, setBar] = useState<Bar | null>(null);
  useEffect(() => { if (!bar) setFixes(null); }, [bar]);   // (a new change: "Not right?" is closed again)
  const [range, setRange] = useState<[number, number] | null>(null);   // "Same fix on more frames": from / to (timeline frames)
  const [busy, setBusy] = useState<string | null>(null);
  const [putCount, setPutCount] = useState<{ found: number; of: number; left: number } | null>(null);   // (Dec 5 night) the edit's own count, for the bar
  const [putting, setPutting] = useState<number | null>(null);   // (Dec 5) the version the change is being put on: its real progress is shown
  const [done, setDone] = useState<{ text: string; undo: boolean; own?: boolean } | null>(null);
  const [coach, setCoach] = useState(false);
  const [area, setArea] = useState<Box | null>(null);
  const [panelUp, setPanelUp] = useState(false);
  const [ownLayer, setOwnLayer] = useState(false);
  const [offPart, setOffPart] = useState<[number, number] | null>(null);   // (Dec 14) on the AI's layer, off its frames: where they are
  const tooBigSaid = useRef("");   // (the too-big change he was last told about: said once)
  const [cardW, setCardW] = useState(0);                 // how wide the bar is drawn: it is kept whole inside the window, however narrow the canvas area is
  const [spot, setSpot] = useState<Box | null>(null);   // (while he picks frames) where the fix will go, outlined on the picture
  const [moves, setMoves] = useState<Moves>({});        // (while he picks frames) where he dragged the blue box, by frame
  const [seen, setSeen] = useState(0);                  // (while he picks frames) the frame the picture shows: he slides through them to check the box
  const movesRef = useRef(moves); movesRef.current = moves;
  const [mode, setMode] = useState(false);              // Fix was pressed: the bar stays and says what to do next, until he closes it
  const [can, setCan] = useState(false);                // an AI animation is on the canvas and nothing is being made: Fix can be offered
  const [guideUp, setGuideUp] = useState(false);        // the first-animation guide or the "It's yours" card is up: one card at a time
  const [retimed, setRetimed] = useState(false);        // (Dec 3) the timeline is not as the animator made it: said for as long as it is so
  const [noAi, setNoAi] = useState(false);              // Fix was asked for with no AI animation to fix
  // the paths his Pencil took, by timeline frame (page units, so they hold whatever the zoom): what he drew over ink already there is his too
  const strokes = useRef(new Map<number, { pts: number[]; old: boolean }[]>());
  // the AI's pictures the fixes are measured against, and which of them each timeline frame shows (the placer's own list, when it has one)
  // (from = the version these pictures ARE: his strokes since are kept in a newer version, but every change is read against these)
  const kept = useRef<{ version: number; from: number; pictures: V1VersionPictures; frames: number[] | null } | null>(null);
  const patches = useRef(new Map<number, ExampleStep[]>());    // fixes already kept since those pictures were read, by picture
  const queue = useRef(new Map<number, { frame: number; step: ExampleStep }>());   // fixes not kept yet, by picture
  const last = useRef<Last | null>(null);
  const looking = useRef(false), again = useRef(false), keeping = useRef(false);
  const dragging = useRef<{ kind: "move" | "turn" | "size" | "home" | Edge; x: number; y: number; from: Place; frame: number; cx: number; cy: number; a: number; d: number; turned: number; box?: [number, number, number, number] } | null>(null);   // the blue box being moved, turned or sized
  const [pose, setPose] = useState<[number, number]>([0, 1]);   // how the blue box is turned and sized on the frame being shown
  // (Arthur, Nov 28: "I tried to remove the dog's collar") REMOVE: he presses Remove, scribbles over a thing in any colour, and it is
  // taken off every frame and blended in. While it is on, a change is not kept as a drawing: it only marks what goes.
  const [removing, setRemoving] = useState(false);
  const removingRef = useRef(false);
  // (RECOLOUR: the same way - a dab of the new colour marks the thing, and the whole thing gets it on every frame, shading kept)
  const [tinting, setTinting] = useState(false);
  const [opt, setOpt] = useState<MarkOpt>({ reach: 1, shade: true, ring: 1 });
  const optRef = useRef(opt);
  useEffect(() => { optRef.current = opt; }, [opt]);
  const tintRef = useRef(false);
  const [span, setSpan] = useState<[number, number] | null>(null);   // (the Properties panel) the frames he chose for the change
  const [panelHost, setPanelHost] = useState<HTMLElement | null>(null);   // where the Multi-Frame panel sits: the top of the Properties panel
  // (Arthur, Nov 28 18:33: "I like how it was in the past: choose the direction it's moving, and I can move it where the drawing is")
  // HOW the change goes onto the other frames is HIS choice, never guessed: it stays in place / he shows where it goes with the
  // blue box (move, turn, size - the app does the frames in between) / the app follows the drawing for him (only when he asks).
  const autoWay = false;   // (the old "follow it for me" pill: gone - the box is placed by itself now)
  // (Arthur, Nov 28 19:04: "I had to click a lot of buttons before I seen what I wanted... maybe it draws the box for me?")
  // LIVE: the moment a change is there, the blue box is on (no button), the app looks where the thing is on every frame and puts
  // the box there, and every control shows at once. He only slides through and drags the box right where it is wrong: the frames
  // around his correction are looked at again from it. stay = "it doesn't move" (same place on every frame, no box).
  const stay = false;      // (the "it doesn't move" tick box: taken out Nov 28 21:17 - "only keep the buttons that are priorities")
  const [finding, setFinding] = useState(false);
  // (Dec 6, Arthur: "a limit on how many changes") Multi-Frame is free and every account has a number of changes: how many are left ("27 changes left today")
  const [changesLeft, setChangesLeft] = useState<string | null>(null), [leftAsk, setLeftAsk] = useState(0);
  const [mfNo, setMfNo] = useState<string | null>(null);   // (no changes left: the plain words stand in the panel instead of a finding)
  // (Dec 4, 20:30 review: "about 20 seconds" was never true) THE REAL COUNTER while it is finding: pictures done by the AI tracker, of how many,
  // and the time left from its own measured speed - asked once a second, never a fixed guess
  const [findCount, setFindCount] = useState<{ found: number; of: number; left: number } | null>(null);
  const findCtl = useRef<AbortController | null>(null);
  // (Dec 3 night, rows 6b and 6c) does his drawing go with the figure or stay with the scenery? What was found, and what he said with the two buttons
  const [onScene, setOnScene] = useState<boolean | null>(null), sceneRef = useRef<boolean | null>(null), whereRef = useRef<{ frame: number; where: "him" | "scenery" } | null>(null);
  sceneRef.current = onScene;
  const wholeBox = false;        // (Nov 30 12:22: OFF - "everything in the box" cut a straight strip out of the legs on every frame)
  const wholeBoxRef = useRef(true); wholeBoxRef.current = wholeBox;
  const keysRef = useRef<Set<number>>(new Set());       // the frames HE put the box on
  const unsurePics = useRef<ReadonlySet<number>>(new Set());   // (Dec 6) the pictures where the look-ahead was not sure
  const foundFor = useRef<Last | null>(null);           // the change the app has already looked for
  const liveRef = useRef(false);
  const goneRef = useRef<ReadonlySet<number>>(new Set());   // (frames that are another scene: his change is not there)
  const asked = useRef(0), turnedRef = useRef<Set<number>>(new Set());   // (the newest question about where it rides; the frames he turned or sized himself)
  const guideRef = useRef<Moves>({});   // (Dec 2) the head's way, when his change rides on a head
  const rideRef = useRef<(l: Last, again?: boolean) => void>(() => undefined);
  const insteadRef = useRef<() => void>(() => undefined);   // (Dec 3) "that is his arm": the same as pressing Recolour
  const kindRef = useRef<{ frame: number; kind: "add" | "learn"; box?: readonly number[] | null } | null>(null);   // (Dec 2) what he said this frame's change is, with the two buttons
  const plainRef = useRef(false);                       // "no: use my drawing as it is" (for this change)
  const [follow, setFollow] = useState(false);          // (choosing frames) the thing moves or spins: he goes frame by frame and places the blue box
  // (Dec 5 night, Arthur: "when I see the pixelated things start drifting away, I want to get a draw tool from multi-frame... you would need
  // to draw around a thing it was supposed to be changed") ON: his next stroke on the picture is a loop around the right thing
  const [circling, setCircling] = useState(false);
  // (Dec 6, the one path) Meta's own answers to his stroke: Smaller / Bigger, only what he painted / the whole thing, what crosses stays in front
  const [metaPick, setMetaPick] = useState<V1FixPick | null>(null);
  const pickSig = useRef<string | undefined>(undefined);
  const loopRef = useRef<number[]>([]);
  const [loopPath, setLoopPath] = useState("");
  const loopBox = useRef<Record<number, [number, number, number, number]>>({});   // (by frame: the loop he drew there, picture pixels)
  const [pick, setPick] = useState(false);              // (choosing frames) he wants to pick the frames himself: the two sliders show
  const [cardAt, setCardAt] = useState<[number, number]>([0, 0]);   // he dragged the card out of the way: that far from its place
  const cardDrag = useRef<{ x: number; y: number; from: [number, number] } | null>(null);
  const flying = useRef(new Set<number>());                     // the pictures whose fix is on its way to the AI right now
  const keepTimer = useRef(0), doneTimer = useRef(0), barTimer = useRef(0);
  const rangeRef = useRef(range); rangeRef.current = range;
  const modeRef = useRef(mode); modeRef.current = mode;
  const failedRef = useRef(false); failedRef.current = bar?.state === "failed";
  // (Nov 28) the last Multi-Frame change put on an AI animation: the version it made, the version it was made from, and the frames it
  // is on. For the app's own Undo / Redo (Ctrl+Z, the arrows at the top): they take those pictures off the canvas / put them back,
  // and then the AI's version has to go along - or the canvas and the AI disagree, and every frame he opens looks "changed".
  const applied = useRef<{ version: number; fixOf: number; frame: number; span: [number, number] ; skip?: number[] } | null>(null);
  const checkPlaced = useRef<"" | "undo" | "redo">("");
  // (Dec 2, found by testing in Chrome) every Multi-Frame change made since the page opened, by its version: the app's Undo / Redo can go back
  // through more than the last one. Knowing only the last one, it took a second Undo for a Redo.
  /** (Dec 3, a backpack rubbed out, then Undo: "You added something") which versions are nothing but a change kept on ONE frame: version -> that picture */
  const keptOne = useRef(new Map<number, number>());
  const timingSeen = useRef({ sig: "", changed: false });
  /** (Dec 3, Arthur's duplicate "flipped out") on which frames he really did something, and where last: the newest thing he did counts, and a difference nobody made never does */
  const acted = useRef<{ frames: Set<number>; last: number }>({ frames: new Set(), last: -1 });
  /** the canvas is not the AI's current version all over (an older one was saved): that version -> yes or no */
  const staleCanvas = useRef<{ version: number; yes: boolean } | null>(null);
  /** (Dec 3, move / resize / turn) what he lifted with the Lasso or Select on which frame, and where it is now - told by the drawing tool (canvas pixels) */
  const liftRef = useRef<{ frame: number; layerId: string; version: number; detail: LiftTold; done: LiftPlace | null; seed: FixRecolor["track"] | null; /** the moves before this one on the same frame: Undo can bring any of them back */ past: { detail: LiftTold; done: LiftPlace | null; seed: FixRecolor["track"] | null }[] } | null>(null);
  /** (a move made before another one: several Undos bring it back) the last move on each frame of each version */
  const liftsBefore = useRef(new Map<string, NonNullable<typeof liftRef.current>>());
  useEffect(() => {
    const on = (event: Event) => {
      const d = (event as CustomEvent<LiftTold>).detail, info = bridge().info(); if (!d || !info) return; const was = liftRef.current, version = controller()?.current.snapshot?.current ?? 0, here = was && was.frame === info.frameIndex && was.layerId === info.layerId && was.version === version ? was : null;
      const past = here ? [...here.past, { detail: here.detail, done: here.done, seed: here.seed }].slice(-12) : [];
      if (here && here.detail.id === d.id) { if (JSON.stringify(here.detail.to) !== JSON.stringify(d.to) || here.detail.turned !== d.turned || here.detail.flipX !== d.flipX || here.detail.flipY !== d.flipY) here.past = past; here.detail = d; return; }
      // (the same thing taken again: what was done before counts, too - if the new piece is taken where the old one was put)
      const p0 = here && !d.copy ? placeNow.current(here.detail) : null, sure = p0 && here ? Math.abs(d.from.cx - here.detail.to.cx) < 0.5 * here.detail.to.w && Math.abs(d.from.cy - here.detail.to.cy) < 0.5 * here.detail.to.h && isMoved(p0, here.detail.from.w, here.detail.from.h) : false;
      liftRef.current = { frame: info.frameIndex, layerId: info.layerId, version, detail: d, done: sure && p0 ? (here!.done ? afterAnother(here!.done, p0) : p0) : null, seed: sure ? here!.seed : null, past };
      liftsBefore.current.set(`${version}|${info.frameIndex}|${info.layerId}`, liftRef.current); if (liftsBefore.current.size > 12) liftsBefore.current.delete(liftsBefore.current.keys().next().value!);
    };
    window.addEventListener("diamond:selection-moved", on); return () => window.removeEventListener("diamond:selection-moved", on);
  }, [bridge]);
  /** canvas pixels -> the animator's picture pixels, as a recipe */
  const placeNow = useRef<(d: LiftTold, stage?: readonly number[]) => LiftPlace | null>(() => null);
  const stageRef = useRef<readonly number[] | null>(null);
  placeNow.current = (d, stage) => { const st = stage ?? stageRef.current, map = bridge().pageMap(); if (!st || !map) return null; return placeOfLift({ ...d, from: toPicture(d.from, map, st), to: toPicture(d.to, map, st) }); };
  const appliedAll = useRef(new Map<number, { version: number; fixOf: number; frame: number; span: [number, number]; skip?: number[] }>());
  const verRef = useRef<number | null>(null);                  // the AI version the bar's words are about
  // (his OWN layers) the drawing of the frame he is on, as it was BEFORE he changed it: what he changes is read against it
  const ownBefore = useRef<{ key: string; frame: number; layer: string; pic: OwnPic | null } | null>(null);
  const homeBefore = useRef<{ key: string; frame: number; layer: string; pic: OwnPic | null } | null>(null);   // ... of the frame his change is on
  const ownActive = useCallback(() => { if (!OWN_LAYERS) return false; const info = bridge().info(); if (!info) return false; const ai = aiLayerId(); return !ai || info.layerId !== ai; }, [aiLayerId, bridge]);
  const ownRemember = useCallback(() => {
    const b = bridge(), info = b.info(); if (readOnly || !info || !ownActive() || b.isPlaying?.() || (rangeRef.current && !liveRef.current) || downRef.current) return;
    const was = ownBefore.current; if (was && was.frame === info.frameIndex && was.layer === info.layerId) return;   // (kept until he moves on: all he does on this frame is one change)
    const f = b.ownFrame?.(info.frameIndex);
    ownBefore.current = { key: f?.key ?? "", frame: info.frameIndex, layer: info.layerId, pic: f?.bitmap ? { width: f.bitmap.width, height: f.bitmap.height, data: new Uint8ClampedArray(f.bitmap.data) } : null };
  }, [bridge, ownActive, readOnly]);
  const downRef = useRef(false);   // a pointer is down on the canvas: a stroke may be under way
  const baseline = useRef(new Map<number, PageInk | null>());   // (Dec 4) each frame as it looked before his current change on it started
  const touched = useRef({ version: -1, frames: new Set<number>() });   // (Dec 4) frames he drew on since the clip's pictures last changed
  useEffect(() => {
    // (before any stroke, button or key changes the frame: its drawing is remembered as it is - read as it is kept, nothing is touched)
    const before = (event: Event) => { ownRemember(); if (event.type === "pointerdown" && event.target instanceof Element && event.target.closest("[data-workspace-canvas-host]")) { downRef.current = true; const f = bridge().info()?.frameIndex; if (f !== undefined) { acted.current.frames.add(f); acted.current.last = f; touched.current.frames.add(f);
      // (Dec 4, Arthur: "I erased a tiny thing and it says I changed too much") how this frame looks just BEFORE his new change starts: what is
      // already on it (an older change of his, never put or taken back) is never counted as part of the new one
      if (!baseline.current.has(f) && !(last.current && last.current.frame === f)) { try { const ink = bridge().frameInk(f) as PageInk | null; baseline.current.set(f, ink ? { ...ink, data: new Uint8ClampedArray(ink.data) } as PageInk : null); } catch { /* measured as before */ } } } } };
    const up = () => { downRef.current = false; };
    window.addEventListener("pointerdown", before, true); window.addEventListener("keydown", before, true);
    window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    return () => { window.removeEventListener("pointerdown", before, true); window.removeEventListener("keydown", before, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true); };
  }, [ownRemember]);  const lookRef = useRef<() => void>(() => undefined);
  const say = useCallback((text: string, undo = false, own = false) => {
    window.clearTimeout(doneTimer.current); setDone({ text, undo, own });
    // (Nov 28: "Done ... Undo" in the Properties panel STAYS until his next change - he presses play to check first, and the Undo was gone)
    if (!(undo && typeof window !== "undefined" && window.innerWidth >= 900)) doneTimer.current = window.setTimeout(() => setDone(null), undo ? 15000 : 7000);
  }, []);
  const showBar = useCallback((b: Bar) => {
    setBar(b); window.clearTimeout(barTimer.current);
    if (b.state !== "failed") barTimer.current = window.setTimeout(() => { if (!rangeRef.current && !modeRef.current) setBar(null); }, 30000);   // (it goes away by itself when he has moved on - unless he pressed Fix: then it stays)
  }, []);
  useEffect(() => () => { window.clearTimeout(doneTimer.current); window.clearTimeout(barTimer.current); window.clearTimeout(keepTimer.current); }, []);
  // the cards sit over the canvas area (they follow the window and the panels)
  const showing = Boolean(bar || busy || done || coach || mode || can || noAi);
  useEffect(() => {
    // (is there an AI animation to fix, and is another card up? looked at a few times a second: nothing is asked of any server)
    const watch = () => {
      const c = controller(), b = bridge(), layerOk = Boolean(c?.current.animationId);
      const aiNow = aiLayerId(), onNow = b.info()?.layerId, ownNow = OWN_LAYERS && Boolean(onNow && (!aiNow || onNow !== aiNow));
      const could = !readOnly && ((layerOk && Boolean(c?.canFix())) || ownNow), plays = Boolean(b.isPlaying?.());
      setCan(could && !plays);
      // (Dec 12 night) while it plays the toolbar's button can still be pressed: it stops the playing and turns Multi-Frame on
      if (could && plays) document.body.dataset.multiFramePlays = ""; else delete document.body.dataset.multiFramePlays;
      if (ownNow) ownRemember();
      // (the AI's Undo / Redo, or a new AI edit, put ANOTHER version on the canvas: the bar no longer speaks of a change made before it)
      const version = c?.current.snapshot?.current ?? null;
      if (version !== verRef.current && !keeping.current && !queue.current.size && !flying.current.size) {
        if (verRef.current !== null && !(rangeRef.current && !liveRef.current) && !last.current?.own) { setBar((x) => (x && x.state === "kept" ? null : x)); last.current = null; }
        verRef.current = version;
        // (the "Done ... Undo" line spoke of a version that is not on the canvas any more)
        const ap = applied.current;
        if (ap && version !== ap.version) { setDone((d) => (d && d.undo && !d.own ? null : d)); if (version !== ap.fixOf) applied.current = null; }
      }
      setGuideUp(Boolean(document.querySelector("[data-first-animation-guide], .ai-landed")));
      // (on a phone a panel - Properties, Library, Assets, AI - fills the place under the timeline: the bar waits until he is back on Tools)
      // (he is on one of his OWN layers: the bar says so, instead of telling him to fix a frame that would not be kept)
      setOwnLayer(Boolean(onNow && (!aiNow || onNow !== aiNow)));
      { const off = onNow && aiNow && onNow === aiNow ? offAiFrames(b.info()) : null; setOffPart((x) => (x?.[0] === off?.[0] && x?.[1] === off?.[1] ? x : off)); }
      setAiLayerForBackground(aiNow);   // (Nov 29: H3's background on its own layer - the editor draws the AI's layer see-through there)
      const toolsTab = document.querySelector(".pe-draw-tab");
      setPanelUp(window.innerWidth < 700 && Boolean(toolsTab) && toolsTab?.getAttribute("aria-selected") !== "true");
    };
    watch(); const t = window.setInterval(watch, 600);
    return () => window.clearInterval(t);
  }, [aiLayerId, bridge, controller, ownRemember, readOnly]);
  useEffect(() => {
    if (!showing) return;
    const fit = () => {
      setArea((was) => { const a = canvasArea(); return a && was && a.left === was.left && a.top === was.top && a.width === was.width && a.height === was.height ? was : a; });
      const l = last.current, f = bridge().info()?.frameIndex ?? l?.frame ?? 0, at = rangeRef.current && l && !dragging.current && !(liveRef.current && bridge().isPlaying?.()) ? placeAt(f, l.frame, movesRef.current) : null, sp = at && l ? spotOf(l, at) : null;
      if (dragging.current) return;
      if (rangeRef.current && liveRef.current) setSeen((was) => (was === f ? was : f));
      setSpot((was) => (sp && was && Math.abs(sp.left - was.left) + Math.abs(sp.top - was.top) + Math.abs(sp.width - was.width) < 1 ? was : sp));
      if (at) setPose((was) => (Math.abs(was[0] - at[2]) < 0.05 && Math.abs(was[1] - at[3]) < 0.002 ? was : [at[2], at[3]]));
    };
    fit(); const t = window.setInterval(fit, 200); window.addEventListener("resize", fit);
    return () => { window.clearInterval(t); window.removeEventListener("resize", fit); };
  }, [bridge, showing]);

  // the AI's pictures of the version on the canvas (read once; a version made by anything else than a fix kept here reads them again)
  const pictures = useCallback(async () => {
    const c = controller(); if (!c || !c.canFix()) return null;
    const n = c.current.snapshot?.current ?? 0;
    if (kept.current?.version === n) return kept.current;
    const got = await c.fixPictures(); if (!got) return null;
    const map = shown();
    const stored = ((): number[] | null => { if (map && map.version === got.version) return null; try { const t = typeof localStorage !== "undefined" && c.current.animationId ? localStorage.getItem(`v1-shown:${c.current.animationId}:${got.version}`) : null; const a = t ? JSON.parse(t) as unknown : null; return Array.isArray(a) && a.every((x) => Number.isInteger(x)) ? a as number[] : null; } catch { return null; } })();   // (Dec 11: the map kept when it was placed - after the project was opened again)
    kept.current = { ...got, from: got.version, frames: map && map.version === got.version ? map.pictures : stored };
    // (his strokes are NOT forgotten here: the first stroke after opening is drawn before the pictures are read. An old stroke counts for
    // nothing by itself - a path matters only where it has freshly drawn ink right on it)
    patches.current.clear(); queue.current.clear();
    return kept.current;
  }, [controller, shown]);
  // one picture, whole (decoded when needed; two are held)
  const sheets = useRef<{ of: V1VersionPictures | null; list: { i: number; ctx: CanvasRenderingContext2D }[] }>({ of: null, list: [] });
  const whole = useCallback(async (pics: V1VersionPictures, i: number): Promise<ImageData | null> => {
    if (sheets.current.of !== pics) sheets.current = { of: pics, list: [] };
    const [W, H] = pics.stage, list = sheets.current.list;
    let slot = list.find((x) => x.i === i) ?? null;
    if (!slot) {
      const url = pics.load ? await pics.load(i) : pics.pictures[i]; if (!url) return null;
      const img = new Image(); img.src = url;
      try { await img.decode(); } catch { return null; }
      slot = list.length < 2 ? null : Math.abs(list[0].i - i) >= Math.abs(list[1].i - i) ? list[0] : list[1];
      if (!slot) { const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d", { willReadFrequently: true }); if (!ctx) return null; slot = { i, ctx }; list.push(slot); }
      slot.i = i; slot.ctx.clearRect(0, 0, W, H); slot.ctx.drawImage(img, 0, 0, W, H);
    }
    return slot.ctx.getImageData(0, 0, W, H);
  }, []);

  // (Dec 2, tracking) Multi-Frame is on: the server reads the animation ahead, so the first mark finds its thing without waiting. Asked
  // once for each version, nothing changes, free.
  useEffect(() => {
    if (!mode) return; let asked = 0;
    const t = window.setInterval(() => { const c = controller(), n = c?.current.snapshot?.current ?? 0; if (!c || !n || n === asked || !c.canFix()) return; asked = n; void c.findPlaces(n, [{ readAhead: true }], { from: 0, to: 0 }); }, 1200);
    return () => window.clearInterval(t);
  }, [mode, controller]);

  // (Dec 6) the changes left, read again whenever Multi-Frame is turned on and after every finding or putting (only read, nothing changes)
  useEffect(() => {
    if (!mode || finding || putting !== null) return; let gone = false;
    const t = window.setTimeout(() => { const c = controller(), n = c?.current.snapshot?.current ?? 0; if (!c || !n || !c.canFix()) return;
      void c.findPlaces(n, [{ changesLeft: true }], { from: 0, to: 0 }).then((got) => { const q = typeof got === "object" ? got.places[0] : undefined; if (!gone) setChangesLeft(q && q[3] === 1 && MF_SCOPES[q[2]] ? mfLeftLine(q[0], MF_SCOPES[q[2]]) : null); }).catch(() => undefined); }, 500);
    return () => { gone = true; window.clearTimeout(t); };
  }, [mode, finding, putting, leftAsk, controller]);

  // (Dec 5, Fable's speed design) WHILE HE WORKS in Multi-Frame (he moved or typed in the last minute), the page says so every 6 s: the
  // AI tracker's card stays awake, so his next mark does not wait for it to wake up. Nothing changes; it stops when he stops.
  // (Dec 5 night, Arthur: "cost first, speed second... under half a penny") OFF: the card was paid the whole time he was in Multi-Frame.
  // It now wakes from a saved state in under a second when he makes a change. KEEP_AWAKE = true brings this back.
  useEffect(() => {
    if (!mode || !KEEP_AWAKE) return; let last = Date.now();
    const mark = () => { last = Date.now(); };
    window.addEventListener("pointermove", mark, { passive: true }); window.addEventListener("pointerdown", mark, { passive: true }); window.addEventListener("keydown", mark);
    const tick = () => { const c = controller(), n = c?.current.snapshot?.current ?? 0; if (!c || !n || Date.now() - last > 60_000 || document.hidden) return; void c.findPlaces(n, [{ alive: true }], { from: 0, to: 0 }).catch(() => undefined); };
    tick(); const t = window.setInterval(tick, 6000);
    return () => { window.clearInterval(t); window.removeEventListener("pointermove", mark); window.removeEventListener("pointerdown", mark); window.removeEventListener("keydown", mark); };
  }, [mode, controller]);

  // (Dec 3 night, row 23c: "the canvas shows an older version than the AI side has") ONE LOOK AFTER OPENING: a few frames of the canvas are laid on the AI's current version. Where
  // they differ, and the very same frames ARE another version of this animation - every one of them - the project was left before its last Undo or change was saved: the current
  // version is put on the canvas. Anything else (his own drawing on some frames) is never touched.
  const openLook = useRef(0);
  useEffect(() => {
    if (readOnly || openLook.current > 60) return;
    const t = window.setInterval(() => void (async () => {
      const c = controller(), b = bridge(), info = b.info(), layer = aiLayerId(); if (openLook.current > 60) { window.clearInterval(t); return; } openLook.current += 1;
      if (!c || !info || !layer || info.layerId !== layer || !c.canFix() || b.isPlaying?.() || downRef.current) return;
      openLook.current = 99; window.clearInterval(t); if (acted.current.frames.size) return;   // (he is already at work: never under his hands)
      const cur = c.current.snapshot?.current ?? 0, got = await pictures(), pics = got?.pictures; if (!got || !pics) return; const total = pics.pictures.length, placed = got.frames, timing: FixTiming = { pictures: total, madeFps: pics.fps, shownFps: c.current.snapshot?.fps || v1LaidFps(Number(c.current.snapshot?.layerCount ?? 0), v1RetimeIndices(total, c.current.snapshot?.speed || 1).length, pics.fps, info.fps) || info.fps || pics.fps, speed: c.current.snapshot?.speed || 1 }, count = placed ? placed.length : fixFrameCount(timing), [W, H] = pics.stage;
      if (firstMovedFrame(info.states, count, (f) => (placed ? placed[f] === placed[f - 1] : fixPictureOfFrame(f, timing) === fixPictureOfFrame(f - 1, timing)))) return;   // (he changed the timing)
      const spots = [...new Set(Array.from({ length: 8 }, (_, k) => Math.round(((k + 0.5) * (count - 1)) / 8)))], of = (f: number) => (placed ? placed[f] : fixPictureOfFrame(f, timing)), far = (pic: ImageData, f: number) => { const ink = b.frameInk(f) as PageInk | null; return exampleDiff(pic as FixPicture, ink).changed > 60; };
      const off: number[] = []; for (const f of spots) { const pic = await whole(pics, of(f)); if (pic && far(pic, f)) off.push(f); } if (off.length < 2) return;
      const all = c.current.snapshot?.versions ?? [], mine = all.find((v) => v.n === cur), near = all.filter((v) => v.status === "done" && v.n !== cur).sort((x, y) => Math.abs(x.n - cur) - Math.abs(y.n - cur) || y.n - x.n).slice(0, 4), cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d", { willReadFrequently: true }); if (!mine || !ctx) return;
      for (const v of near) { let same = 0; for (const f of [...off, ...spots.filter((s) => !off.includes(s))]) { const one = await c.pictureOf(v.n, of(f)); if (!one || one.total !== total || !one.picture) break; const img = new Image(); img.src = one.picture; try { await img.decode(); } catch { break; } ctx.clearRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H); if (far(ctx.getImageData(0, 0, W, H), f)) break; same += 1; }
        if (same < spots.length) continue;
        // (pictures are only put on the canvas when EVERY frame is that version: a frame he drew on himself is never lost)
        const side = c.canvasIsRight(v.n) ? "the AI's side goes along" : "the canvas goes along"; let all1 = true;
        if (side === "the canvas goes along") for (let f = 0; f < count && all1; f += 1) { if (spots.includes(f)) continue; const one = await c.pictureOf(v.n, of(f)), img = new Image(); if (!one?.picture) { all1 = false; break; } img.src = one.picture; try { await img.decode(); } catch { all1 = false; break; } ctx.clearRect(0, 0, W, H); ctx.drawImage(img, 0, 0, W, H); if (far(ctx.getImageData(0, 0, W, H), f) || acted.current.frames.size || downRef.current || b.isPlaying?.()) all1 = false; }
        if (!all1) return;
        if (acted.current.frames.size || downRef.current || c.current.snapshot?.current !== cur || !c.canFix()) return;
        await c.bringTogether(v.n); const said = ["the canvas held another version", { canvas: v.n, current: cur, side, now: c.current.snapshot?.current }], w = window as Window & { __fixLog?: unknown[] }; console.debug("[fix]", ...said); (w.__fixLog = w.__fixLog ?? []).push(said); kept.current = null; verRef.current = c.current.snapshot?.current ?? verRef.current; return; }
    })().catch(() => undefined), 1500);
    return () => window.clearInterval(t);
  }, [readOnly, controller, bridge, aiLayerId, pictures, whole]);

  // ---- keep the waiting fixes in the AI's version (quiet: nothing on the canvas moves; one request at a time)
  const keep = useCallback(async (): Promise<boolean> => {
    if (keeping.current) return false;
    const c = controller(); if (!c || !queue.current.size) return true;
    const base = kept.current;
    if (!base || !c.canFix() || base.version !== c.current.snapshot?.current) {   // (the AI is busy, or the animation changed: looked at again later)
      window.clearTimeout(keepTimer.current); keepTimer.current = window.setTimeout(() => void keep(), 1500); return false;
    }
    keeping.current = true;
    const sent = [...queue.current]; for (const [picture] of sent) { flying.current.add(picture); queue.current.delete(picture); }
    const ops = sent.map(([picture, q]) => opOf(picture, q.step)).filter((op): op is V1FixOp => Boolean(op));
    try {
      const why = ops.length ? await c.keepFix(base.version, ops, true) : null;
      if (why) { for (const [picture, q] of sent) if (!queue.current.has(picture)) queue.current.set(picture, q); setBar((b) => (b ? { ...b, state: "failed", why } : b)); return false; }
      for (const [picture, q] of sent) { patches.current.set(picture, [...(patches.current.get(picture) ?? []), q.step]); for (const st of strokes.current.get(q.frame) ?? []) st.old = true; }
      kept.current = { ...base, version: c.current.snapshot?.current ?? base.version };
      if (sent.length === 1 && kept.current.version !== base.version) keptOne.current.set(kept.current.version, sent[0][0]);
      verRef.current = kept.current.version;                   // (his own change made this version: the bar still speaks of it)
      setBar((b) => (b && b.state === "saving" && !queue.current.size ? { ...b, state: "kept" } : b));
      return true;
    } catch { for (const [picture, q] of sent) if (!queue.current.has(picture)) queue.current.set(picture, q); setBar((b) => (b ? { ...b, state: "failed", why: "I couldn't connect." } : b)); return false; }
    finally { keeping.current = false; flying.current.clear(); if (again.current) { again.current = false; lookRef.current(); } if (queue.current.size && !failedRef.current) { window.clearTimeout(keepTimer.current); keepTimer.current = window.setTimeout(() => void keep(), 600); } }
  }, [controller]);

  // ---- look at the frame he just changed. Every "no" says why in the console ([fix] ...), so a silent bar can be explained.
  // ---- (his OWN layers) what he changed on this frame of his own drawing: read from the drawing's own pixels, nothing is sent anywhere
  const lookOwn = useCallback(() => {
    const b = bridge(), info = b.info(); if (!info || b.isPlaying?.() || (rangeRef.current && !liveRef.current)) return;
    // (live: he slid to other frames and came back - the change on HIS frame is still measured from how that frame was before it)
    const home = last.current?.own ? homeBefore.current : null;
    const was = home && home.frame === info.frameIndex && home.layer === info.layerId ? home : ownBefore.current;
    if (!was || was.frame !== info.frameIndex || was.layer !== info.layerId) { ownRemember(); return; }
    const f = b.ownFrame?.(info.frameIndex, true);   // (the strokes just made are kept first; the pointer is up - look() made sure)   // (he only just got here: this is the "before")
    if (!f || f.moving) return;
    const origin: [number, number] = [Math.round(f.map.offsetX), Math.round(f.map.offsetY)];
    const d = ownDiff(was.pic, f.bitmap ? { width: f.bitmap.width, height: f.bitmap.height, data: f.bitmap.data } : null, f.canvas, origin);
    console.debug("[multi-frame] own drawing looked at", { frame: info.frameIndex, changed: d?.changed ?? 0 });
    if (!d || d.changed < 12) { if (last.current?.own && last.current.frame === info.frameIndex) { last.current = null; setBar((x) => (x && x.state === "kept" ? null : x)); } return; }
    last.current = { frame: info.frameIndex, picture: info.frameIndex, timing: { pictures: f.frames, madeFps: info.fps, shownFps: info.fps, speed: 1 }, full: d.step, stage: [1920 * f.map.scale, 1080 * f.map.scale], count: f.frames, placed: null, own: { key: f.key, canvas: f.canvas, origin } };
    homeBefore.current = was;
    setDone(null); setNoAi(false);
    showBar({ frame: info.frameIndex, state: "kept" });
  }, [bridge, ownRemember, showBar]);
  const look = useCallback(async () => {
    // (NEVER while a stroke is being drawn: reading the frame keeps it first, and that cancels a stroke under way. The stroke's own
    // end looks again.)
    if (downRef.current) return;
    if (!readOnly && ownActive()) { lookOwn(); return; }
    const why = (reason: string, more?: unknown) => { console.debug("[fix]", reason, more ?? ""); const w = window as Window & { __fixLog?: unknown[] }; (w.__fixLog = w.__fixLog ?? []).push([reason, more ?? null]); if (w.__fixLog.length > 40) w.__fixLog.shift(); };   // (also kept on the page: window.__fixLog)
    if (looking.current) { again.current = true; return; }
    const c = controller(), b = bridge(), info = b.info(), layer = aiLayerId();
    if (readOnly || !c || !info || !c.current.animationId) return;
    if (!layer || info.layerId !== layer) { why("the layer being drawn on is not the AI layer", { drawingOn: info.layerId, aiLayer: layer }); return; }
    if (offAiFrames(info)) { why("this frame has none of the AI's pictures", { frame: info.frameIndex }); return; }
    if (b.isPlaying?.() || (rangeRef.current && !liveRef.current)) return;
    // (Dec 2, found by testing in Chrome) while he sets his change himself he slides over the other frames: his change stays the one on HIS frame
    // (Dec 3: the app's Redo goes to another frame - whether it put a Multi-Frame change back is still looked at, else the AI's version stays behind)
    if (!checkPlaced.current && last.current?.show && liveRef.current && info.frameIndex !== last.current.frame && acted.current.last !== info.frameIndex) return;
    if (!c.canFix()) { why("the AI is busy, or the version on the canvas is not the current one: looked at again in a moment"); window.setTimeout(() => void look(), 1500); return; }
    looking.current = true;
    try {
      const got = await pictures(); if (!got) { why("the frames could not be loaded"); return; }
      const { pictures: pics, frames: placed } = got, total = pics.pictures.length;
      const timing: FixTiming = { pictures: total, madeFps: pics.fps, shownFps: c.current.snapshot?.fps || v1LaidFps(Number(c.current.snapshot?.layerCount ?? 0), v1RetimeIndices(total, c.current.snapshot?.speed || 1).length, pics.fps, info.fps) || info.fps || pics.fps, speed: c.current.snapshot?.speed || 1 };
      const pictureAt = (f: number) => (placed ? placed[Math.max(0, Math.min(placed.length - 1, f))] : fixPictureOfFrame(f, timing));
      // (he held, added or removed frames: the frames no longer fit the animator's pictures. Nothing is saved, and it is said once)
      { const n = placed ? placed.length : fixFrameCount(timing), moved = firstMovedFrame(info.states, n, (f) => pictureAt(f) === pictureAt(f - 1)), sig = moved ? `${c.current.snapshot?.current}/${moved.frame}/${moved.place}/${info.states?.length}` : "";
        if (moved && timingSeen.current.sig !== sig) {
          // (told by the numbers AND by the pictures: the frame there looks like another one of the animator's pictures, not like its own)
          const ink = b.frameInk(moved.frame) as PageInk | null, off = async (f: number) => { const pic = f < 0 || f >= n ? null : await whole(pics, pictureAt(f)); if (!pic) return Infinity; for (const st of patches.current.get(pictureAt(f)) ?? []) applyExample(pic, st); const d = exampleDiff(pic as FixPicture, ink); return d.changed / Math.max(1, d.ink); };
          const own = await off(moved.frame); let other = Infinity; for (const f of new Set([moved.place, moved.frame - 1, moved.frame + 1])) if (f !== moved.frame) other = Math.min(other, await off(f));
          timingSeen.current = { sig, changed: own > 0.02 && other < 0.5 * own && !(!placed && moved.place === moved.frame - 1 && other < 0.005 && process.env.NEXT_PUBLIC_MF_OWN_HOLD !== "0") }; why("timing check", { own, other, frame: moved.frame, place: moved.place, n, states: info.states?.length, shownVersion: c.current.snapshot?.current, total });
        }
        // (Dec 3 night) a frame put in, saved, closed and opened again: the numbers are in order again, only there are more of them. Told by the pictures: the last frame of the
        // animation is not where it was, an earlier picture of it lies there
        const longer = !moved && (info.states?.length ?? 0) > n && n > 12, sig2 = longer ? `${c.current.snapshot?.current}/long/${info.states?.length}` : "";
        if (longer && timingSeen.current.sig !== sig2) { const at = n - 1, ink = b.frameInk(at) as PageInk | null, off = async (f: number) => { const pic = await whole(pics, pictureAt(f)); if (!pic) return Infinity; for (const st of patches.current.get(pictureAt(f)) ?? []) applyExample(pic, st); const d = exampleDiff(pic as FixPicture, ink); return d.changed / Math.max(1, d.ink); };
          const spots = [at, Math.round(0.75 * n), Math.round(0.5 * n)]; let seen = false; for (const f of spots) { const here = b.frameInk(f) as PageInk | null, far = async (g: number) => { const pic = g < 0 ? null : await whole(pics, pictureAt(g)); if (!pic) return Infinity; const d = exampleDiff(pic as FixPicture, here); return d.changed / Math.max(1, d.ink); }; const own = f === at ? await off(at) : await far(f); if (own <= 0.02) continue; let other = Infinity; for (let k = 1; k <= Math.min(8, (info.states?.length ?? n) - n); k += 1) other = Math.min(other, await far(f - k)); if (other < 0.5 * own) { seen = true; break; } }
          timingSeen.current = { sig: sig2, changed: seen }; }
        const retimedNow = Boolean((moved || longer) && timingSeen.current.changed && timingSeen.current.sig === (moved ? sig : sig2));
        setRetimed(retimedNow);
        if (retimedNow) {
          why("the timing was changed by hand", moved); window.clearTimeout(keepTimer.current); queue.current.clear(); last.current = null; setBar(null);
                   return;
        } }
      const frame = info.frameIndex, count = placed ? placed.length : fixFrameCount(timing); if (frame >= count) { why("this frame is past the AI animation", { frame }); return; }
      // (the app's own Undo / Redo just ran: are the frames of his last Multi-Frame change still as the AI has them? Looked at on
      // one or two of them he is not on. Not = the app took them back / put them on again: the AI's version goes along.)
      const cur = c.current.snapshot?.current ?? 0;
      // (Nov 29) the app's Undo while he is on ANOTHER frame than the one he changed: is that change - which was only a message -
      // still on its frame? If not, it is forgotten here too (the panel went on offering "Colour it on 354 frames").
      if (checkPlaced.current) {
        const was = last.current;
        if (was?.smart && was.frame !== frame && liveRef.current) {
          const pic = await whole(pics, was.picture);
          if (pic) { for (const st of patches.current.get(was.picture) ?? []) applyExample(pic, st);
            if (exampleDiff(pic as FixPicture, b.frameInk(was.frame) as PageInk | null).changed < 12) { last.current = null; setBar((x) => (x && x.state === "kept" ? null : x)); why("the understood change was undone on its own frame: forgotten"); } }
        }
      }
      const undone = checkPlaced.current === "undo";
      if (checkPlaced.current) {
        const dir = checkPlaced.current; checkPlaced.current = "";
        const ap = dir === "undo" ? appliedAll.current.get(cur) : [...appliedAll.current.values()].filter((a) => a.fixOf === cur).sort((a, b) => b.version - a.version)[0];
        if (ap && !queue.current.size && !keeping.current) {
          const near: number[] = [];
          for (let d = 1; d <= ap.span[1] - ap.span[0] && near.length < 2; d += 1) for (const f of [ap.frame + d, ap.frame - d]) if (near.length < 2 && f >= ap.span[0] && f <= ap.span[1] && f !== frame && f < count && !ap.skip?.includes(f)) near.push(f);   // (never a frame that was left as it was)
          let off = near.length > 0;
          for (const f of near) {
            const p = placed ? placed[f] : fixPictureOfFrame(f, timing), pic = await whole(pics, p);
            if (!pic) { off = false; break; }
            for (const st of patches.current.get(p) ?? []) applyExample(pic, st);
            if (exampleDiff(pic as FixPicture, b.frameInk(f) as PageInk | null).changed < 12) { off = false; break; }
          }
          if (off) {
            const back = dir === "undo";
            why(back ? "the app's Undo took the Multi-Frame change off the canvas: the AI's version goes back too" : "the app's Redo put the Multi-Frame change back: the AI's version goes forward too");
            kept.current = null; patches.current.clear(); last.current = null; setBar(null);
            // (Dec 2) the canvas is already right: only the version goes along. Then this frame is looked at again: is his own change still on
            // it? Then he is back at step 2, with the blue boxes, exactly as before he pressed the button.
            await c.step(back ? "undo" : "redo", true); verRef.current = c.current.snapshot?.current ?? verRef.current;
            // (Dec 10 22:53, found in Chrome: hat put on, the app's Undo, Undo again to take his hat strokes away -> "Understood: this thing goes",
            // a hat that was never there followed and taken off. His strokes on his own frame were taken for the picture itself.) The canvas
            // is now exactly that version again, apart from what he drew on his own frame: that is his change, measured from the bare picture
            { const v = c.current.snapshot?.current ?? 0; staleCanvas.current = { version: v, yes: false }; baseline.current.clear(); touched.current = { version: v, frames: new Set(back ? [ap.frame] : []) }; }
            say(back ? "Taken back." : "The change is back.");
            // (looked at again: more than one may have been taken back / put on again by quick presses)
            if (c.current.snapshot?.current !== cur) { checkPlaced.current = dir; window.setTimeout(() => void look(), 80); }
            return;
          }
        }
      }
      if (last.current?.show && liveRef.current && frame !== last.current.frame && acted.current.last !== frame) return;
      // (the app's Undo on a frame whose change was already kept in a version of its own: the version goes back with it, and the frame is looked at against the one before)
      if (undone && keptOne.current.get(c.current.snapshot?.current ?? 0) === (placed ? placed[frame] : fixPictureOfFrame(frame, timing)) && !keeping.current && !flying.current.size) {
        const p = placed ? placed[frame] : fixPictureOfFrame(frame, timing), list = patches.current.get(p) ?? []; window.clearTimeout(keepTimer.current); queue.current.delete(p); last.current = null; setBar(null);
        await c.step("undo", true); if (list.length > 1) patches.current.set(p, list.slice(0, -1)); else patches.current.delete(p);
        kept.current = list.length && kept.current ? { ...kept.current, version: c.current.snapshot?.current ?? kept.current.version } : null;   // (no list: the pictures were read again since and hold that change: read anew)
        verRef.current = c.current.snapshot?.current ?? verRef.current; for (const st of strokes.current.get(frame) ?? []) st.old = false;
        why("a change kept on this frame was undone: its version goes back too", { version: c.current.snapshot?.current }); window.setTimeout(() => void look(), 80); return;
      }
      const picture = placed ? placed[frame] : fixPictureOfFrame(frame, timing);
      if (flying.current.has(picture)) { again.current = true; return; }   // (a fix of this very frame is being kept right now: looked at again when it is)
      const rawInk = await whole(pics, picture); if (!rawInk) { why("the frame's picture could not be read", { picture }); return; }
      // (Nov 29, his tank: he filled a light-grey wall red and nothing was noticed) BOTH are looked at as he SEES them - the AI's
      // picture and his frame keep a light colour as see-through dark ink, which is neither "drawn" nor "not drawn" to a
      // comparison of the raw ink (multiFrame/seenOnPage.ts)
      // -> what changed is told from how each pixel LOOKS (exampleDiff), and what his paint MEANS from the picture as he sees it
      // (seenAs, made when it is asked for). The raw pictures themselves are compared as they are: turning them into "seen"
      // ones first made faint dust flip between "there" and "not there", and a frame nobody touched "changed".
      const raw = rawInk as FixPicture;
      heavyClip.now = paintedAll(rawInk);
      // (Dec 2) the pictures may have taken a moment to come: is he drawing again by now? Reading the frame now would cut his stroke off
      if (downRef.current) { window.setTimeout(() => void look(), 400); return; }
      const now = b.frameInk(frame) as PageInk | null;
      const seenAs = () => seenCopy(raw);
      // (his Pencil's paths on this frame, in the picture's own pixels)
      const [PW, PH] = pics.stage, mine = strokes.current.get(frame) ?? [], inPicture = (st: { pts: number[] }) => st.pts.map((v, k) => (k % 2 === 0 ? PW / 2 + v * PH : v * PH));
      // (Dec 3, a backpack rubbed out: the eraser's soft edge on dark parts was taken for something he drew, and the panel did not know what he meant)
      const onlyRub = (d: ReturnType<typeof exampleDiff>) => (isBigRubOut(d, now) ? { ...d, added: null, addedMask: null } : d);
      // (Dec 3, TEST 22: "Frame 157 changed: you added something" - nobody had) A CANVAS THAT SHOWS AN OLDER VERSION differs on many frames. Looked at once for a version, on a
      // few frames he did nothing on; then a frame he did nothing on is no change of his, and how it looks now is what his next change there is measured against
      if (staleCanvas.current?.version !== cur) { let off = 0, n2 = 0; const spots = [...Array.from({ length: 8 }, (_, k) => Math.round(((k + 0.5) * (count - 1)) / 8)), frame - 4, frame + 4, frame + 9].filter((f, k, all) => f >= 0 && f < count && f !== frame && !acted.current.frames.has(f) && all.indexOf(f) === k); for (const f of spots) { n2 += 1; const p2 = placed ? placed[f] : fixPictureOfFrame(f, timing), pic = await whole(pics, p2); if (!pic) continue; for (const st of patches.current.get(p2) ?? []) applyExample(pic, st); if (exampleDiff(pic as FixPicture, b.frameInk(f) as PageInk | null).changed > 60) off += 1; if (off >= 2) break; } staleCanvas.current = { version: cur, yes: off >= 2 }; if (off) why("the canvas is not this version on", { of: n2, off }); }
      const older = staleCanvas.current.yes ? patches.current.get(picture) : undefined; if (older?.length) for (const st of older) applyExample(raw, st);
      // (Dec 4) what was on this frame before his current change began is laid on the picture it is measured against: only the NEW change counts
      // (Dec 4, after the page was opened again: old changes saved on frame 1 came back as one huge "your change") a frame he has not touched
      // since the page opened: how it looks now is where his next change starts - nothing already on it is a change of his
      // (and after a change was put on the frames, the pictures are new: every frame starts again from how it looks now)
      if (touched.current.version !== cur) { if (touched.current.version !== -1) { baseline.current.clear(); touched.current.frames.clear(); } touched.current.version = cur; }
      if (!baseline.current.has(frame) && !touched.current.frames.has(frame) && !(last.current && last.current.frame === frame)) baseline.current.set(frame, now ? { ...now, data: new Uint8ClampedArray(now.data) } as PageInk : null);
      // (Dec 5, found in Chrome: hat put on, Multi-Frame's Undo, then the app's Undo took his hat strokes away -> "you took a hat off") the frame
      // looks exactly like the animator's picture again = nothing of his is on it: that is where his next change starts, never an old drawing
      if (baseline.current.get(frame)) { const bare = exampleDiff(raw as FixPicture, now, mine.map(inPicture)); if (bare.changed < 12) baseline.current.set(frame, now ? { ...now, data: new Uint8ClampedArray(now.data) } as PageInk : null); }
      { const base = baseline.current.get(frame); if (base !== undefined) { const old = exampleDiff(raw as FixPicture, base, []); if (old.changed >= 12) applyExample(raw, stepOf(old)); } }
      const full = onlyRub(exampleDiff(raw as FixPicture, now, mine.map(inPicture)));   // everything he changed on this frame since the pictures were read
      // (Dec 3, Oliver: move, resize, turn) HE TOOK A THING WITH THE LASSO AND PUT IT ELSEWHERE, BIGGER OR TURNED: the drawing tool said exactly what he did. The
      // same is done with that thing on every frame, with its own pixels there (multiFrame/movePlace.ts)
      stageRef.current = pics.stage;
      if (staleCanvas.current.yes && !undone && !acted.current.frames.has(frame) && !older?.length && full.changed >= 12) { patches.current.set(picture, [stepOf(full)]); why("a difference he did not make: not his change", { frame, changed: full.changed }); if (last.current?.frame === frame) { last.current = null; setBar(null); } return; }
      if (full.changed < 12) { tooBigSaid.current = ""; setDone((d) => (d && /^(That changed most of the drawing|One thing at a time)/.test(d.text) ? null : d)); }
      // (kept in mind per version, never thrown away: after Undo of the button his moved piece is on the frame again. Whether it really lies there is looked at, in its colours)
      { const L0 = liftRef.current, v0 = c.current.snapshot?.current ?? 0, L = L0 && L0.frame === frame && L0.layerId === info.layerId && L0.version === v0 ? L0 : liftsBefore.current.get(`${v0}|${frame}|${info.layerId}`) ?? null; if (L && L.frame === frame && L.layerId === info.layerId && L.version === (c.current.snapshot?.current ?? 0) && full.changed >= 12 && !removingRef.current) {
        const map = b.pageMap(), k = 1080 / pics.stage[1], page = (a: number, d: ArrayLike<number>, i: number) => (d[i + a] * d[i + 3]) / 255 + 255 - d[i + 3];
        // (does it really lie there now? not moved and then deleted, not undone)
        const like = (sx: number, sy: number, x: number, y: number) => { if (!now) return false; const ix = Math.floor((960 + (x - pics.stage[0] / 2) * k - now.x0) * now.scale), iy = Math.floor((y * k - now.y0) * now.scale), o = ix >= 0 && iy >= 0 && ix < now.width && iy < now.height ? 4 * (iy * now.width + ix) : -1, r = 4 * (Math.min(raw.height - 1, Math.floor(sy)) * raw.width + Math.min(raw.width - 1, Math.floor(sx))); let e = 0; for (let a = 0; a < 3; a += 1) e += Math.abs((o < 0 ? 255 : page(a, now.data, o)) - page(a, raw.data, r)); return e < 150; };
        // what he did last - together with what he did before it, or (that was undone) alone - and else an earlier one that Undo brought back
        const ways: { detail: LiftTold; done: LiftPlace | null; seed: FixRecolor["track"] | null }[] = [L, ...(L.done ? [{ detail: L.detail, done: null, seed: null }] : []), ...[...L.past].reverse()];
        for (const go of ways) {
          const one = map ? placeNow.current(go.detail, pics.stage) : null, p = one ? (go.done ? afterAnother(go.done, one) : one) : null, r0 = map ? toPicture(go.detail.from, map, pics.stage) : null; if (!p || !r0 || !isMoved(p, r0.w, r0.h)) continue;
          if (go === L) why("he took a piece and put it elsewhere", { place: p, piece: r0, map });
          if (!go.seed) { const cv = go.detail.source, px = cv.width && cv.height ? cv.getContext("2d", { willReadFrequently: true })?.getImageData(0, 0, cv.width, cv.height) : null; if (px) go.seed = liftSeed(picture, r0, (u, v) => { const x = Math.floor(u * px.width), y = Math.floor(v * px.height); return x >= 0 && y >= 0 && x < px.width && y < px.height && px.data[4 * (y * px.width + x) + 3] > 40; }, seenAs()); }
          if (go.seed && landed(go.seed, p, like, pics.stage)) {
            if (go !== L) { L.detail = go.detail; L.done = go.done; L.seed = go.seed; }
            // (he moved a thing AND drew or rubbed something else: the other change would be lost on the way. One thing at a time, said plainly.)
            if (besides([full.erased, full.addedMask], L.seed!, p) > 120) { last.current = null; setBar(null); setRange(null); setMoves({}); why("a moved thing and something else besides"); const note = "One thing at a time: you moved something and changed something else, too. Press Undo to take the last one back, press the blue button for the first, then do the other."; window.clearTimeout(doneTimer.current); setDone((d) => (d?.text === note ? d : { text: note, undo: false })); return; }   // (it stays until he did it)
            const round = (v: number) => Math.round(v * 10000) / 10000, place: LiftPlace = { m: [round(p.m[0]), round(p.m[1]), round(p.m[2]), round(p.m[3])], t: [round(p.t[0]), round(p.t[1])], from: [round(p.from[0]), round(p.from[1])], ...(p.copy ? { copy: true } : {}) }, sig = `lift/${JSON.stringify(place)}`, was = last.current;
            if (was?.smart && was.frame === frame && was.sig === sig) return;
            const smart: Understood = { kind: "remove", many: 1, recolor: { from: [], max: pics.stage[0] * pics.stage[1], min: 1, box: [go.seed.x, go.seed.y, go.seed.w, go.seed.h], to: null, track: go.seed, place } };
            queue.current.delete(picture); window.clearTimeout(keepTimer.current); plainRef.current = false;
            last.current = { frame, picture, timing, full: stepOf(full), stage: pics.stage, count, placed, cover: { recolor: smart.recolor, rest: null }, smart, sig, msgSig: sig, raw: copyPic(raw) };
            why("moved, bigger or turned", place); setDone(null); setNoAi(false); window.clearTimeout(barTimer.current); setBar({ frame, state: "kept" }); return;
          }
        }
        why("...but that is not what lies there now", { seed: L.seed ? [L.seed.x, L.seed.y, L.seed.w, L.seed.h] : null, seen: now ? [now.x0, now.y0, now.width, now.height, now.scale] : null });
      } }
      // (not a fix - the frame was cleared, or it is not this picture at all: never kept)
      // (Dec 3, a whole trampoline rubbed out: on white paper that is most of what is drawn, and the panel stayed silent) a big RUB-OUT is a message
      // as long as something is still drawn and he drew nothing new
      const bigRub = isBigRubOut(full, now);
      if (!bigRub && full.changed > 0.45 * Math.max(1, full.ink) + 400) {
        // (Nov 28 night: he filled the whole dog blue and Multi-Frame said nothing at all.) Unless it is plainly a MESSAGE: paint
        // of one colour, on what was drawn, nothing rubbed out, that reads as "this thing gets a new colour" - the main
        // character recoloured is most of the frame's ink and still one thing.
        // (Dec 4, Arthur: "I tried to change the background colour, it failed miserably") paint of one colour poured on what was EMPTY paper in
        // the AI's picture is the background colour: set for the whole clip (DrawingWorkspace), nothing to follow
        if (full.added && !full.erased && oneColour(full.added) && !removingRef.current) { const a = full.added; let on = 0, paper = 0, r = 0, g = 0, bl = 0;
          for (let y = 0; y < a.h; y += 2) for (let x = 0; x < a.w; x += 2) { const i = 4 * (y * a.w + x); if (a.data[i + 3] < 200) continue; on += 1; r += a.data[i]; g += a.data[i + 1]; bl += a.data[i + 2]; const X = a.x + x, Y = a.y + y; if (X >= 0 && Y >= 0 && X < raw.width && Y < raw.height && raw.data[4 * (Y * raw.width + X) + 3] < 40) paper += 1; }
          if (on > 500 && paper > 0.8 * on && on > 0.5 * Math.ceil(a.w / 2) * Math.ceil(a.h / 2)) { /* (Dec 13, Arthur OK 19:05: his black pencil figure in the take-turns loop turned the page black) only a real pour - paint covering most of its area, never thin pencil lines - is the background */ const hex = "#" + [r, g, bl].map((v) => Math.round(v / on).toString(16).padStart(2, "0")).join("");
            window.dispatchEvent(new CustomEvent("diamond:background-colour", { detail: { color: hex, undo: true } }));
            say("That's the background: it has your color now, on every frame. To change it again, pour another color on the empty paper (or Select tool → Background Color).");
            return; } }
        let big: Understood | null = null;
        // (Nov 29 20:45) the thing made BIGGER with Lasso changes a lot at once: that is a message too
        if (full.added && !removingRef.current && !plainRef.current) { try { big = growRecipe(raw, full.added); } catch { big = null; } }
        if (!big && full.added && oneColour(full.added) && !stepOf(full).erase.length && !removingRef.current && !plainRef.current) { try { big = understand(seenAs(), full.added, []); } catch { big = null; } }
        if (!big || big.kind !== "recolour") {
          why("too big to be a fix (the frame was cleared, or it is another picture)");
          // (Nov 29: he poured colour into a dark part - the Fill tool ran along every dark line of the drawing - and Multi-Frame
          // said nothing at all: "it seemed like it was afraid". It says why, once for that change.)
          const sig = `${full.changed}`;
          if (tooBigSaid.current !== sig && full.added && !plainRef.current) { tooBigSaid.current = sig; say("That changed most of the drawing at once, so I can't tell which thing you mean and nothing goes on the other frames. Press Undo, then paint just the thing (with Fill: pour into its color, not into a dark line)."); }
          return;
        }
      }
      // (did he cover a thing up - a collar filled over? Then the other frames get it taken off their OWN pixels, not his patch)
      let cover: Last["cover"] = null;
      try { cover = full.added ? recolorOf(seenAs(), full.added) : null; } catch { cover = null; }
      const before = patches.current.get(picture);
      let fresh = full;                                    // ... and what is new since the last fix of it that was kept
      if (before?.length) { for (const st of before) applyExample(raw, st); fresh = onlyRub(exampleDiff(raw as FixPicture, now, mine.filter((st) => !st.old).map(inPicture))); }
      why("looked", { frame, picture, changed: fresh.changed, all: full.changed });
      // (Undo brought the frame back to how it was before a change that was already kept: the kept picture is put back too, quietly. He drew nothing.)
      if (undone && before?.length && full.changed < 12 && fresh.changed >= 12) {
        queue.current.set(picture, { frame, step: stepOf(fresh) }); last.current = null; setBar(null); setRange(null); setMoves({}); why("a kept change was undone: put back quietly");
        window.clearTimeout(keepTimer.current); keepTimer.current = window.setTimeout(() => void keep(), 250); return;   // (Dec 5, "fast": was 600 ms)
      }
      // (Dec 3) what was decided for ONE change ("that is his arm", a button pressed) counts for that change only: gone with it, and never for the next thing he draws on this frame
      { const said = kindRef.current, b0 = said?.box, marks = [...(fresh.added ? [fresh.added] : []), ...(fresh.erased ? [fresh.erased] : [])]; if (said?.frame === frame && (fresh.changed < 12 || (b0 && marks.length && !(Math.min(...marks.map((m) => m.x)) <= b0[0] + 6 && Math.min(...marks.map((m) => m.y)) <= b0[1] + 6 && Math.max(...marks.map((m) => m.x + m.w)) >= b0[0] + b0[2] - 6 && Math.max(...marks.map((m) => m.y + m.h)) >= b0[1] + b0[3] - 6)))) kindRef.current = null; }
      // (Nov 28 night: he rubbed a glove out, pressed Undo - the glove was back, and the panel still offered "Take it off 5 frames".)
      // A change that was only a MESSAGE and is not on this frame any more (the app's Undo, or painted back) is no message any more.
      // (Dec 6, tested on his hammer: "I'm not sure which thing" keeps his stroke on its frame first; a loop/box then TAUGHT the thing - and
      // "nothing new since the keep" threw it away at once. A taught thing is gone only when his whole change is gone from the frame.)
      { const was = last.current, n = was?.sig?.startsWith("box:") ? full.changed : fresh.changed; if (was?.smart && was.frame === frame && n < 12 && liveRef.current) { last.current = null; setBar((x) => (x && x.state === "kept" ? null : x)); why("the understood change is gone from the frame: forgotten"); return; } }
      // (Dec 1) HE TEACHES ON ANOTHER FRAME while the blue boxes are out: paint over a part the box missed = "this too", rub off a part
      // the box took = "not this" (for a thing that GOES it is the other way round: rub = "this goes too", paint back = "not this").
      // Only on or next to his thing there (or on a grey frame), and paint only in his colour - anything else is a new change, as before.
      { const was = last.current;
        if (was?.smart?.recolor.track && !was.smart.recolor.attach && !was.own && !was.remove && liveRef.current && was.frame !== frame && fresh.changed >= 12 && !removingRef.current && !plainRef.current) {
          const goes = was.smart.kind === "remove", painted = fresh.addedMask, rubbed2 = fresh.erased;
          const pc = painted && fresh.added ? mainColour(fresh.added) : null, to = was.smart.recolor.to;
          const samePaint = Boolean(painted && (goes || (pc && to && Math.abs(pc[0] - to[0]) + Math.abs(pc[1] - to[1]) + Math.abs(pc[2] - to[2]) < 90)));
          // (rubbing on a coloured thing also shows as a little "drawn" light paper: what he rubbed counts as the rub)
          const mk = painted && samePaint ? painted : rubbed2 ?? null;
          const kind: "paint" | "rub" = mk === painted ? (goes ? "rub" : "paint") : (goes ? "paint" : "rub");
          // (near his thing there: inside its box made half as big again - or anywhere on a frame where it has no box)
          const at = movesRef.current[frame], b = was.smart.recolor.box;
          const nearIt = !at || !mk ? true : (() => { const sc = at[3] || 1, cx = b[0] + b[2] / 2 + at[0], cy = b[1] + b[3] / 2 + at[1], hw = (b[2] * sc) * 0.75 + 20, hh = (b[3] * sc) * 0.75 + 20, mx = mk.x + mk.w / 2, my = mk.y + mk.h / 2; return Math.abs(mx - cx) <= hw && Math.abs(my - cy) <= hh; })();
          if (mk && nearIt) {
            const sig = `${kind}/${mk.x},${mk.y},${mk.w},${mk.h}/${fresh.changed}`;
            if (markSigs.current.get(frame) === sig) return;
            markSigs.current.set(frame, sig); why("he taught on another frame", { frame, kind });
            void markRef.current(frame, kind, mk); return;
          }
        } }
      // (Nov 28 21:17) WHAT DOES HIS PAINT MEAN? Paint over a thing = that thing gets the colour / goes, on every frame's own
      // pixels (v1FixFrames.understand). Then his paint is only the message: it is not kept as a drawing at all.
      const rubbed = stepOf(fresh).erase;
      if (modeRef.current && !removingRef.current && fresh.changed >= 12) { const said = kindRef.current?.frame === frame ? kindRef.current.kind : null; try { plainRef.current = said ? said === "add" : paintOnPaper(seenAs(), fresh.added, rubbed) && !(fresh.added && !rubbed.length && pouredInside(raw, fresh.added)); } catch { plainRef.current = said === "add"; }
        // (Dec 8 13:50, Chrome: his flag on the bulldozer's exhaust pipe, mostly on the white paper, was "a drawing on paper": the old stick-figure
        // reader took the pipe's round top for a head, asked the card 3 times and hid the flag on 194 of 360 frames) a drawing that TOUCHES a thing
        // goes with that thing - Meta follows the thing, the drawing rides on its spots (attach, the one path). Only when he did not say otherwise.
        // MF_ATTACH_PAPER=off: as before.
        if (plainRef.current && said !== "add" && ONE_PATH && process.env.NEXT_PUBLIC_MF_ATTACH_PAPER !== "off" && fresh.added && !rubbed.length) { try { const a = attachRecipe(raw, picture, fresh.added); if (a && a !== "floating") plainRef.current = false; } catch { /* (kept as a drawing on paper) */ } } }   // (Dec 5: on a thing = about the thing; on the paper = a new drawing)
      // (Nov 29 20:45, Arthur: "a bit larger") Lasso round the thing and a corner pulled out: learned as "this thing, this much bigger"
      // (what the Lasso left behind may be rubbed-out pixels: that is part of making it bigger, not a second change)
      let grown: Understood | null = null;
      if (!removingRef.current && !plainRef.current && fresh.changed >= 12 && fresh.added) { try { grown = growRecipe(raw, fresh.added); } catch { grown = null; } }
      if (!removingRef.current && !plainRef.current && fresh.changed >= 12 && (grown || (fresh.added ? !rubbed.length : rubbed.length > 0))) {
        const sig = fresh.added ? `${fresh.changed}/${fresh.added.x},${fresh.added.y},${fresh.added.w},${fresh.added.h}` : `${fresh.changed}/e${rubbed.map((m) => `${m.x},${m.y},${m.w},${m.h}`).join(";")}`, was = last.current;
        if (was?.smart && was.frame === frame && (was.sig === sig || was.msgSig === sig)) return;   // (nothing new since it was understood - or since his box taught it)
        // (Dec 2, Arthur: "adding limbs don't work") paint on the BACKGROUND touching a thing = a drawing ADDED to that thing (an
        // extra arm, a longer tail): it goes with the thing on every frame. On the background touching nothing = his own drawing,
        // kept on this frame. Never "the sky gets his colour".
        let att: Understood | "floating" | null = null;
        if (!grown && fresh.added && !rubbed.length && !(kindRef.current?.frame === frame && kindRef.current.kind === "learn")) { try { att = attachRecipe(raw, picture, fresh.added); } catch { att = null; } }   // (he pressed "Colour the whole thing": his paint is a colour, not a drawing added)
        let u: Understood | null = grown ?? (att && att !== "floating" ? att : null);
        if (!att) {
        if (!u) try { u = understand(seenAs(), fresh.added ?? null, rubbed); } catch { u = null; }
        // (Nov 29 18:10, Arthur: "when I draw over something like a tank or a dragon or a bike, Multi-Frame catches that EXACT thing")
        // what his change touched on the drawing's black / grey lines is learned as a SHAPE and followed by that shape on every frame
        // (multiFrame/shapeFollow.ts). Things of a colour of their own keep the colour understanding.
        // (18:25, no downgrades: the shape way for things made of black / grey LINES - proven on his bike: wheel, rock; coloured things
        // keep the colour understanding that already worked - sun, sea, building, collar. The coloured-patch way is not on yet.)
        // (18:41: proven on his dragon - found on 186/186 frames where the colour way found 107 and painted the ground - so a coloured
        // thing is learned in PIECES too; when that can't learn it - a sun with no outline - the colour way stays)
        if (!grown) { let s2: Understood | null = null; try { s2 = shapeRecipe(raw, fresh.added ?? null, rubbed, undefined, true); } catch { s2 = null; } if (s2) u = s2; }
        // (Nov 29 21:45) a thing of a colour of its own: found on every frame by THE PIECE MAP - the flat-colour pieces his change
        // covers, followed piece by piece (multiFrame/pieceTrack.ts); what is behind it comes from frames where it is seen
        { let pr: Understood | null = null; try { pr = pieceRecipe(raw, picture, fresh.added ?? null, rubbed, u); } catch { pr = null; } if (pr) u = pr.recolor.track && pr.recolor.track.own < 0 ? { ...pr, recolor: { ...pr.recolor, track: { ...pr.recolor.track, own: picture } } } : pr; }
        // (Dec 6, the one path) his stroke as drawn goes to Meta, which picks the thing (Smaller / Bigger after) - the page does not guess first
        }
        if (ONE_PATH && !grown && !(att && att !== "floating") && (fresh.added || rubbed.length)) { let su: Understood | null = null; try { su = strokeRecipe(raw, picture, fresh.added ?? null, rubbed, fresh.added ? mainColour(fresh.added) : null, u); } catch { su = null; } why("one path: his stroke to Meta", { att: att ? "floating" : null, ok: Boolean(su) }); if (su) u = su; }
        const here = bridge().info();
        if (u && here && here.frameIndex === frame) {
          queue.current.delete(picture);
          last.current = { frame, picture, timing, full: stepOf(fresh), stage: pics.stage, count, placed, cover: { recolor: u.recolor, rest: null }, smart: u, sig, msgSig: sig, raw: copyPic(raw) };
          why("understood", { kind: u.kind, many: u.many });
          setDone(null); setNoAi(false); window.clearTimeout(barTimer.current); setBar({ frame, state: "kept" });
          return;
        }
      }
      if (removingRef.current) {
        // (Remove is on: what he just painted marks the thing that goes. Nothing is kept as a drawing.)
        if (fresh.changed < 12) return;
        let rm: Last["cover"] = null;
        const tint = tintRef.current;
        try { rm = fresh.added ? recolorOf(seenAs(), fresh.added, tint ? { recolour: true } : { remove: true }) : null; } catch { rm = null; }
        if (!rm && !tint) { say("Scribble ON the drawing: paint over the thing that should go."); return; }
        const here = bridge().info(); if (rm && (!here || here.frameIndex !== frame)) return;
        if (rm) {
          last.current = { frame, picture, timing, full: stepOf(fresh), stage: pics.stage, count, placed, cover: rm, remove: true, ...(tint ? { tint: true } : {}) };
          setDone(null); setNoAi(false); window.clearTimeout(barTimer.current); setBar({ frame, state: "kept" });
          return;
        }
        // (Recolour, and the thing has no colours of its own to find it by: his paint is an ordinary change, kept as he drew it)
        removingRef.current = false; tintRef.current = false; setRemoving(false); setTinting(false);
        say("I can't tell that thing apart by its color, so your paint is kept as a normal change. You can still put it on more frames.");
      }
      if (fresh.changed < 12) {
        if (queue.current.delete(picture)) setBar((x) => (x && x.frame === frame && x.state === "saving" ? null : x));
        // (Nov 29: a change it was still asking about - "put the box around the thing" - was undone: forgotten, no box left behind)
        { const was = last.current; if (was && !was.smart && !was.remove && was.frame === frame && full.changed < 12) { last.current = null; setBar(null); setRange(null); setMoves({}); why("the change it asked about was undone: forgotten"); } }
        return;
      }   // (nothing new, or it was undone)
      const info2 = bridge().info(); if (!info2 || info2.frameIndex !== frame) return;   // (he moved on meanwhile: that frame is looked at when he draws on it again)
      // (Dec 2) he sets it himself and nothing new was drawn (he only pressed a button): the same change, looked at again for nothing
      const showSig = `show:${fresh.changed}`;
      if (plainRef.current && last.current?.show && last.current.frame === frame) { last.current.sig ??= showSig; if (last.current.sig === showSig) return; }
      if (!plainRef.current) queue.current.set(picture, { frame, step: stepOf(fresh) });
      // (Nov 29 15:47) not understood: his change stays on THIS frame only (his own hand edit). It never goes on other frames as his
      // drawing: the box asks him to put it around the thing, and the change is learned from that (teachFromBox).
      last.current = { frame, picture, timing, full: plainRef.current ? wholeStep(stepOf(fresh)) : stepOf(full), stage: pics.stage, count, placed, cover: plainRef.current ? null : cover, raw: copyPic(raw),
        ...(plainRef.current ? { show: true as const, sig: showSig } : { teach: { kind: full.added ? "recolour" as const : "remove" as const, to: full.added ? mainColour(full.added) : null } }) };
      if (plainRef.current) { foundFor.current = last.current; keysRef.current = new Set(); loopBox.current = {}; setMoves({}); rideRef.current(last.current); }
      setDone(null); setNoAi(false);
      if (plainRef.current) { window.clearTimeout(barTimer.current); setBar({ frame, state: "kept" }); return; }
      showBar({ frame, state: "saving" });
      window.clearTimeout(keepTimer.current); keepTimer.current = window.setTimeout(() => void keep(), full.added ? 600 : 2500);   // (a moment after his last stroke; rubbing out takes several strokes)
    } catch (error) { console.debug("[fix] failed", error); /* (could not be read just now: the next stroke looks again) */ }
    finally { looking.current = false;
      // (Dec 2, found by testing in Chrome: the page froze for good) a frame that is being SAVED right now is looked at again when the
      // save is done (keep does that). Looking again at once went round and round, and the page never got the answer to the save.
      if (again.current && !flying.current.size) { again.current = false; void look(); } }
  }, [aiLayerId, bridge, controller, keep, lookOwn, ownActive, pictures, readOnly, say, showBar, whole]);
  useEffect(() => { lookRef.current = () => void look(); }, [look]);
  // (Nov 29) the stuck watcher learns which layer is the AI's animation (the same fix by hand on frame after frame -> Multi-Frame)
  const stuckAi = useRef(aiLayerId); stuckAi.current = aiLayerId;
  useEffect(() => setStuckAiLayer(() => stuckAi.current()), []);
  useEffect(() => {
    let t = 0;
    const on = (event: Event) => {
      { const h = (event as CustomEvent<{ history?: string }>).detail?.history; if (h) checkPlaced.current = h === "redo" ? "redo" : "undo"; } window.clearTimeout(t); t = window.setTimeout(() => void look(), 220); };   // (a stroke's own bookkeeping finishes first)
    window.addEventListener(COMMIT_EVENT, on);
    // (the same look when a stroke ends on the canvas: whatever way the drawing engine keeps the stroke, the frame is looked at)
    // (Nov 28: ANY tool - Lasso's Delete / Flip / Duplicate, Select's own buttons, a Delete key, a nudge with the arrow keys - changes
    // the frame from the panel or the keyboard, not from the canvas: so a press anywhere, and a key outside a text box, looks too.
    // Looking costs nothing when the frame is as the AI has it.)
    const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable);
    const up = (event: PointerEvent) => { if (event.target instanceof Element) { window.clearTimeout(t); t = window.setTimeout(() => void look(), event.target.closest("[data-workspace-canvas-host]") ? 380 : 520); } };
    const key = (event: KeyboardEvent) => { if (!typing(event.target)) { window.clearTimeout(t); t = window.setTimeout(() => void look(), 520); } };
    window.addEventListener("pointerup", up, true);
    window.addEventListener("keyup", key, true);
    return () => { window.clearTimeout(t); window.removeEventListener(COMMIT_EVENT, on); window.removeEventListener("pointerup", up, true); window.removeEventListener("keyup", key, true); };
  }, [look]);

  useEffect(() => {
    let cur: { frame: number; pts: number[] } | null = null;
    const at = (e: PointerEvent): [number, number] | null => { const page = pageOnScreen(); return page && page.height > 0 ? [(e.clientX - page.left - page.width / 2) / page.height, (e.clientY - page.top) / page.height] : null; };
    const down = (e: PointerEvent) => {
      cur = null;
      if (!(e.target instanceof Element) || !e.target.closest("[data-workspace-canvas-host]") || !document.querySelector('[data-workspace-tool="brush"][data-selected]')) return;
      const info = bridge().info(), layer = aiLayerId(), p = at(e); if (!info || !p || !layer || info.layerId !== layer) return;
      cur = { frame: info.frameIndex, pts: [p[0], p[1]] };
    };
    const move = (e: PointerEvent) => { if (!cur) return; const p = at(e); if (p) cur.pts.push(p[0], p[1]); };
    const up = (e: PointerEvent) => {
      if (!cur) return; const p = at(e); if (p) cur.pts.push(p[0], p[1]);
      if (cur.pts.length === 2) cur.pts.push(cur.pts[0], cur.pts[1]);   // (a dot)
      const list = strokes.current.get(cur.frame) ?? []; list.push({ pts: cur.pts, old: false }); if (list.length > 60) list.shift(); strokes.current.set(cur.frame, list); cur = null;
    };
    window.addEventListener("pointerdown", down, true); window.addEventListener("pointermove", move, true); window.addEventListener("pointerup", up, true);
    return () => { window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerup", up, true); };
  }, [aiLayerId, bridge]);

  // byHand = he placed it himself (or wants it in the same place); else, on an AI animation, it follows the thing by itself
  const sameOnMore = useCallback(async (span: [number, number], byHand = false) => {
    const c = controller(), l = last.current; if (!l) return;
    // (Nov 29 15:47, Arthur: "I don't want him to use my drawing, never in a million years") only a LEARNED change goes on other
    // frames - made by the app on each frame's own pixels. His drawing itself never goes anywhere.
    if (!learnedChange(l)) { say("Press Draw around it and draw a loop around the thing you want changed first: I learn from it and make the change myself. I never copy your drawing."); return; }
    const places = movesRef.current, hisKeys = new Set(keysRef.current), wasLive = liveRef.current;
    if (l.own) {
      // (his OWN layer) the change goes straight onto the other frames' drawings, in the editor itself: one Undo step, no AI
      const own = l.own;
      setRange(null); setMoves({}); setBar(null);
      setBusy(`Putting the same change on frames ${span[0] + 1}–${span[1] + 1}…`);
      await new Promise((r) => setTimeout(r, 40));   // (the line above is seen first: the work itself does not let the page draw)
      try {
        const frames: number[] = []; for (let f = span[0]; f <= span[1]; f += 1) frames.push(f);
        const n = bridge().writeOwnFrames?.(frames, own.key, (f, bitmap) => {
          const at = placeAt(f, l.frame, places);
          const out = applyOwnStep(bitmap ? { width: bitmap.width, height: bitmap.height, data: bitmap.data } : null, f !== l.frame && wasLive && wholeBoxRef.current ? boxStep(l) : l.full, [Math.round(at[0]), Math.round(at[1]), at[2], at[3], at[4]], own.canvas, own.origin);
          return out ? new ImageData(new Uint8ClampedArray(out.data), out.width, out.height) : null;
        }) ?? 0;
        ownBefore.current = null; last.current = null;
        bridge().goToFrame(l.frame);
        if (n) say(doneWords(n, 0), true, true);
        else say("There was no drawing to change on those frames.");
      } catch (error) { console.warn("[multi-frame] own frames not changed:", error); say("That didn't work, so nothing changed. Please try again."); }
      finally { setBusy(null); }
      return;
    }
    if (!c) return;
    // (live: the frames the app could not see the thing on, and he did not show it, are left exactly as they are)
    const unseen = byHand && wasLive && !l.remove && foundFor.current === l ? unseenFrames(places, hisKeys, l.frame, span[0], span[1], Boolean(last.current?.show), goneRef.current) : [];
    // (Nov 30, Arthur: "I didn't do the work you wanted because there's something at frame 772... and he didn't change anything I
    // wanted") a thing he SHOWED (understood) that is on his frame only - an extra hand for one frame - is done on that frame. Only a
    // change that is not understood yet waits for him to show it on another frame.)
    if (!l.smart && unseen.length && unseen.length >= span[1] - span[0] + (l.frame >= span[0] && l.frame <= span[1] ? 0 : 1)) { say("I can't see it on the other frames yet. Go to another frame and draw around it there."); return; }
    setRange(null); setMoves({}); setBar(null);
    { const n = span[1] - span[0] + 1 - unseen.length; setBusy(`Working on ${n} ${n === 1 ? "frame" : "frames"}…`); setPutting(controller()?.current.snapshot?.current ?? null); }
    // (Dec 3, the crystal in the mine) A PIECE STILL HELD BY THE LASSO is put down first, the app's own way: one frame over and back. Held while the new pictures came,
    // his frame's picture landed on frame 1.
    if (liftRef.current && bridge().info()?.frameIndex === l.frame) { bridge().goToFrame(l.frame > 0 ? l.frame - 1 : 1); await new Promise((r) => setTimeout(r, 80)); }
    bridge().goToFrame(l.frame);
    try {
      // his own frame's fix is kept first; then the same fix goes on the others (the pictures come back and are put on the canvas)
      // (Dec 2) his own drawing goes on his frame together with the others (ownClean), in the same new version: Undo takes it all back as one.
      // It was kept in the version BEFORE, and then Undo left it behind there.
      window.clearTimeout(keepTimer.current);
      for (let i = 0; i < 20 && (queue.current.size || keeping.current); i += 1) { await keep(); if (queue.current.size || keeping.current) await new Promise((r) => setTimeout(r, 400)); }
      const smart = Boolean(l.smart && l.cover), cover = smart ? l.cover ?? null : byHand && !l.remove ? null : l.cover ?? null, n = c.current.snapshot?.current ?? 0, readFrom = kept.current?.from, gone = Boolean(l.remove && cover);
      // (Nov 30 12:30, Arthur: "I do not want Multi-Frame to fail") a rub-out the brain does not follow (a stick-figure foot, hand,
      // arm...) is found on each frame ALONG THE FIGURE'S OWN LINES on the server (inkPart.ts) and taken off only where it is clearly
      // that part; every other frame stays exactly as it was. Never his stroke moved about, never "everything in the box".
      const inkOnly = Boolean(!l.show && l.full.erase.length && !l.full.draw && !(cover?.recolor as { track?: unknown } | undefined)?.track);
      // (an erase, and "everything in the box": what goes on the other frames is the whole box around what he rubbed out - a foot
      // has another shape on every frame, the box he SEES on it is what is taken)
      const step = byHand && wasLive && wholeBoxRef.current && !l.show ? boxStep(l) : l.full;
      let op = cover ? opOf(l.picture, { erase: l.full.erase, draw: cover.rest }) : opOf(l.picture, step);
      if (op && !cover && step !== l.full) op.tidy = true;
      if (gone && cover) op = { picture: l.picture, recolor: tuneRecolor(cover.recolor, optRef.current) };
      else if (cover) { const patch = l.full.draw ? patchPng(l.full.draw) : null; op = { ...(op ?? { picture: l.picture }), recolor: cover.recolor, ...(patch && l.full.draw ? { cover: { x: l.full.draw.x, y: l.full.draw.y, png: patch } } : {}) }; }
      // (understood: only the recipe goes - on every frame, his own too. Nothing of his paint is put anywhere.)
      if (smart && cover) { const png = cover.recolor.attach && l.full.draw ? patchPng(l.full.draw) : null; op = { picture: l.picture, recolor: cover.recolor, ...(png && l.full.draw ? { draw: { x: l.full.draw.x, y: l.full.draw.y, png } } : {}) }; }
      if (op?.draw && l.show && !op.erase?.length && sceneRef.current) op.scenery = l.picture;
      if (inkOnly) op = { picture: l.picture, erase: l.full.erase.slice(0, 8).map(markToErase), inkPart: l.picture } as V1FixOp;
      // (17:25) paint on a part of a figure (an arm, a foot) the brain does not follow: the server follows that part along the figure's
      // lines and recolours it in his colour; if it is not a part of a figure, the older way does it as before
      const inkPaint = Boolean(!l.show && op && l.full.draw && !l.full.erase.length && !(cover?.recolor as { track?: unknown } | undefined)?.track);
      if (inkPaint && op && l.full.draw) { const png = patchPng(l.full.draw); if (png) { (op as V1FixOp).inkPart = l.picture; (op as V1FixOp).inkSeed = { x: l.full.draw.x, y: l.full.draw.y, png }; } }
      // (a thing he rubbed out, and frames where HE put the box: there his own rub-out stands in when the thing cannot be made
      // out by itself - a foot in mid-air looks nothing like the foot on the ground. Only on those frames: see `shown` below.)
      const rubFrames: number[] = [];
      if (!inkOnly && smart && cover && l.smart?.kind === "remove" && wasLive && l.full.erase.length && !l.full.draw) {
        const ks = [...new Set([l.frame, ...hisKeys])].sort((a, b) => a - b);
        for (const k of hisKeys) if (k !== l.frame) rubFrames.push(k);
        // (between two frames he placed, with nothing the app found by itself in between: he showed the way it goes)
        for (let i = 1; i < ks.length; i += 1) { const a = ks[i - 1], b = ks[i]; let own = true; for (let f = a + 1; f < b && own; f += 1) if (places[f]) own = false; if (own) for (let f = a + 1; f < b; f += 1) rubFrames.push(f); }
        if (rubFrames.length) (op as V1FixOp).rub = l.full.erase.slice(0, 8).map(markToErase);
      }
      if (!op || queue.current.size || !c.canFix()) { say("That didn't work, so nothing changed. Please try again."); return; }
      const [from, to] = l.placed ? [l.placed[span[0]], l.placed[span[1]]] : fixPicturesOfFrames(span[0], span[1], l.timing);
      const pic = (f: number) => (l.placed ? l.placed[f] : fixPictureOfFrame(f, l.timing));
      const placed: number[][] = Object.entries(places).map(([f, m]) => [pic(Number(f)), Math.round(m[0]), Math.round(m[1]), m[2], m[3], ...(m[4] !== undefined && m[4] < 1 ? [m[4]] : [])]);
      await c.premakeDone(n);   // (Dec 11: the pictures being made ahead are finished, not thrown away)
      const why = await c.keepFix(n, [op], false, { from, to, ...(smart && !wasLive ? { follow: true, ownClean: true } : placed.length || unseen.length || smart ? { moves: placed, ...(unseen.length ? { skip: [...new Set(unseen.map(pic))] } : {}), ...(smart || l.show ? { ownClean: true } : {}), ...(rubFrames.length ? { shown: [...new Set(rubFrames.map(pic))] } : {}) } : gone ? { follow: true, ownClean: true } : byHand ? (l.show ? { ownClean: true } : {}) : { follow: true, ...(cover && readFrom !== undefined ? { ownFrom: readFrom } : {}) }) });
      if (why) { say(why); return; }
      kept.current = null; patches.current.clear(); previewsRef.current = {};   // (it is on the frames now: shown on, it would take the colour of his NEXT change)
      const made = c.current.snapshot?.current ?? 0;
      applied.current = made > n ? { version: made, fixOf: n, frame: l.frame, span: [span[0], span[1]], ...(unseen.length ? { skip: unseen } : {}) } : null;
      if (applied.current) appliedAll.current.set(made, applied.current);
      verRef.current = made;
      bridge().goToFrame(l.frame);   // (putting the animation on the canvas goes to its first frame: he stays on the frame he fixed)
      const lost = byHand ? 0 : c.lastFixLost, missed = cover ? c.lastFixMissed : 0, unsure = byHand ? 0 : c.lastFixUnsure;
      if (gone) { removingRef.current = false; tintRef.current = false; setRemoving(false); setTinting(false); }
      if (smart) { const n2 = span[1] - span[0] + 1 - unseen.length, miss = c.lastFixMissed; plainRef.current = false; kindRef.current = null; const many = (l.smart?.many ?? 1) > 1, off2 = miss + lost + (unseen.length ? 0 : unsure); say(doneWords(n2 - off2, unseen.length + off2, many), true); }   // (Dec 12 night, found on a phone: the frames it lost were counted as changed)
      else if (gone) say(doneWords(span[1] - span[0] + 1 - lost - missed - unsure, lost + missed + unsure), true);
      else if (l.show) { plainRef.current = false; kindRef.current = null; const n2 = span[1] - span[0] + 1 - unseen.length; say(doneWords(n2, 0), true); }
      else if (unseen.length) say(doneWords(span[1] - span[0] + 1 - unseen.length, unseen.length), true);
      else say(doneWords(span[1] - span[0] + 1 - lost, lost), true);
    } catch { say("That didn't work, so nothing changed. Please try again."); }
    finally { setBusy(null); setPutting(null); }
  }, [bridge, controller, keep, say]);

  // (Arthur, Nov 28 18:40: his way, made stronger for hundreds of frames) "Find it for me": the app looks where the thing is on
  // every frame he chose and PUTS THE BLUE BOX THERE - nothing is changed yet. He slides through the frames and drags the box
  // wherever the app got it wrong; then "Put it on frames" does exactly what the boxes show.

  // (the picture of a frame, and the one fix that is looked for)
  const lookFor = useCallback(async (l: Last, c: V1AnimatorController): Promise<{ op: V1FixOp; n: number } | null> => {
    window.clearTimeout(keepTimer.current);
    for (let i = 0; i < 20 && (queue.current.size || keeping.current); i += 1) { await keep(); if (queue.current.size || keeping.current) await new Promise((r) => setTimeout(r, 400)); }
    // (Dec 10 22:45) his drawing that rides on the thing goes along with the question, exactly as the button will send it: the server puts it
    // on every picture while he looks at the outline, and the button then only writes them
    const png = l.smart && l.cover?.recolor.attach && l.full.draw ? patchPng(l.full.draw) : null;
    const op = l.smart && l.cover ? { picture: l.picture, recolor: l.cover.recolor, ...(png && l.full.draw ? { draw: { x: l.full.draw.x, y: l.full.draw.y, png } } : {}) } : opOf(l.picture, l.full), n = c.current.snapshot?.current ?? 0;
    return !op || queue.current.size || !c.canFix() ? null : { op, n };
  }, [keep]);
  // LIVE, 1: the box on every frame, by itself (nothing is changed; frames it can't see get no box)
  const againRef = useRef<() => void>(() => undefined);
  // (Nov 30 council, step 4) what will change on each picture, from the server: shown under the blue box before he presses
  const previewsRef = useRef<Record<number, { x: number; y: number; w: number; h: number; bits: string }>>({});
  // (the thing Meta found on his own picture is where the blue box sits: x, y in picture pixels, w/h in quarter pixels)
  const noteThing = () => { const l = last.current, pv = l?.smart ? previewsRef.current[l.picture] : undefined; if (l && pv && pv.w > 0 && pv.h > 0) (l as { seenBox?: [number, number, number, number] }).seenBox = [pv.x, pv.y, pv.w * 4, pv.h * 4]; };
  const findAll = useCallback(async () => {
    const c = controller(), l = last.current; if (!c || !l || l.own || l.remove || !l.smart) return;
    // (Dec 4, 20:30 review) a new look stops the old question (the AI tracker on the server stops by itself: the newest mark wins)
    findCtl.current?.abort(); const ctl = new AbortController(); findCtl.current = ctl;
    setFinding(true); setMfNo(null); previewsRef.current = {};   // (what was found for another change is not shown in the colour of this one)
    if (pickSig.current !== l.sig) { pickSig.current = l.sig; setMetaPick(null); }   // (a new change: Meta's answers for the old one go; a choice on this one keeps them)
    // (Nov 30, Arthur: "it's taking literally forever") his change was looked at afresh while this was still finding (he went to
    // another frame, drew again): this answer is for the old look and is dropped - and the finding STARTS AGAIN for the new one by
    // itself. Before, nothing started it again, and the panel stood on "Finding it on every frame..." for ever.
    const dropped = () => { if (last.current === l) return false; const l2 = last.current; window.setTimeout(() => { if (l2 && last.current === l2 && liveRef.current && foundFor.current !== l2) againRef.current(); }, 250); return true; };
    try {
      const ready = await lookFor(l, c); if (dropped()) return;
      if (!ready) { foundFor.current = l; return; }
      const pic = (f: number) => (l.placed ? l.placed[f] : fixPictureOfFrame(f, l.timing));
      // (Nov 30, Arthur: "extremely fast. No longer than 5 seconds") THE FRAMES NEAR HIS FIRST: the boxes on the 30 frames each side of
      // the frame he is on are asked for and shown at once; the rest of a long animation follows by itself right after.
      const show = (places: number[][], lo: number, hi: number) => {
        const byPicture = new Map(places.map((q) => [q[0], q] as const)), keys = keysRef.current, next: Moves = {};
        for (const k of keys) if (movesRef.current[k]) next[k] = movesRef.current[k];
        for (let f = 0; f < l.count; f += 1) { if (f === l.frame || keys.has(f)) continue; if (f < lo || f > hi) { if (movesRef.current[f]) next[f] = movesRef.current[f]; continue; } const q = byPicture.get(pic(f)); if (q) next[f] = (q[5] !== undefined && q[5] < 1 ? [q[1], q[2], q[3] ?? 0, q[4] ?? 1, q[5]] : [q[1], q[2], q[3] ?? 0, q[4] ?? 1]) as Place; }
        setMoves(l.smart ? next : smoothPose(next, keys, l.frame));
      };
      // (Dec 4, 20:30 review) 8 frames each side first, then 30, then all: the AI tracker sends the pictures near his first
      for (const r of [8, 30]) if (l.count > 2 * r + 10) {
        const lo = Math.max(0, l.frame - r), hi = Math.min(l.count - 1, l.frame + r);
        const near = await c.findPlaces(ready.n, [ready.op], { from: pic(lo), to: pic(hi) }, undefined, ctl.signal);
        if (ctl.signal.aborted || dropped()) return;
        if (typeof near !== "string" && near.previews) previewsRef.current = { ...previewsRef.current, ...near.previews }; noteThing();
        if (typeof near !== "string") show(near.places, lo, hi);
        if (r === 8 && process.env.NEXT_PUBLIC_MF_EARLY_PAGE !== "0") { c.premakeAgain(); void c.premake(ready.n); }   // (Dec 11 16:55: the page makes the pictures while Meta still tracks)
      }
      const got = await c.findPlaces(ready.n, [ready.op], { from: pic(0), to: pic(l.count - 1) }, undefined, ctl.signal);
      if (ctl.signal.aborted || dropped()) return;
      foundFor.current = l;
      if (typeof got !== "string" && got.previews) previewsRef.current = { ...got.previews }; noteThing();
      if (isMfRefusal(got)) { setMfNo(got); return; }   // (Dec 6: no changes left - only these words are shown, no old "It is on 1 of 208 frames")
      if (typeof got === "string") { say(got); return; }   // (it could not look just now: said, and he can place the box himself or look again)
      setMetaPick(got.pick ?? null); unsurePics.current = new Set(got.unsureAt ?? []);
      show(got.places, 0, l.count - 1);
      void c.premake(ready.n);   // (Dec 10 23:20) while he looks: the page makes the change's pictures ahead, so the button only places them
    } catch { if (!ctl.signal.aborted) foundFor.current = l; }
    finally { if (findCtl.current === ctl) setFinding(false); }
  }, [controller, lookFor, say]);
  // (Dec 6, the one path) HIS CHOICE after Meta: another of Meta's answers (Smaller / Bigger: a new follow on the card, or ~1 s when it leads
  // to the thing already followed), only what he painted / the whole thing, what crosses stays in front (both made in the app: free). It
  // rides on the same seed, so the put makes exactly what he sees.
  const chooseMeta = useCallback((patch: { level?: number; part?: boolean; behind?: boolean }) => {
    const l = last.current, tr = l?.smart?.recolor.track; if (!l || !l.smart || !tr) return;
    const recolor = { ...l.smart.recolor, track: { ...tr, ...patch } as typeof tr };
    last.current = { ...l, smart: { ...l.smart, recolor }, cover: { recolor, rest: l.cover?.rest ?? null } };
    foundFor.current = null; againRef.current();
  }, []);
  // (words only: once it has counted frames it never says "Learning" again for the same search)
  const [counted, setCounted] = useState(false);
  useEffect(() => { if (!finding) setCounted(false); else if (findCount) setCounted(findCount.found >= 0.8 * findCount.of); }   // (Dec 12 night: "Almost done" only when it truly is)
 , [finding, findCount]);
  useEffect(() => {
    if (!finding) { setFindCount(null); return; }
    const c = controller(), n = c?.current.snapshot?.current ?? 0; let stop = false;
    const ask = async () => { if (stop || !c || !n) return; const p = await c.findProgress(n); if (!stop) setFindCount(p && !p.done ? { found: p.found, of: p.of, left: Math.round((p.of - p.found) * p.sPerPicture) } : null); };
    void ask(); const t = window.setInterval(() => { void ask(); }, 1000);
    return () => { stop = true; window.clearInterval(t); };
  }, [finding, controller]);
  // (Dec 5) putting the change on every picture: the real count, asked once a second ("Working… 41 of 118 · about 12 s left")
  useEffect(() => {
    if (putting === null) { setPutCount(null); return; }
    const c = controller(); let stop = false;
    const ask = async () => { if (stop || !c) return; const p = await c.putProgress(putting); if (stop || !p || p.done >= p.of) return;
      const left = Math.max(1, Math.round((p.of - p.done) * p.sPerPicture));
      setPutCount({ found: p.done, of: p.of, left: p.done > 2 ? left : 0 });
      setBusy(`Working… ${p.done} of ${p.of} pictures${p.done > 2 ? ` · about ${left} s left` : ""}`); };
    void ask(); const t = window.setInterval(() => { void ask(); }, 1000);
    return () => { stop = true; window.clearInterval(t); };
  }, [putting, controller]);
  againRef.current = () => { void findAll(); };
  // LIVE, 2: he dragged the box right on frame k: the frames around it are looked at again FROM there (up to half-way to the next
  // frame he placed, on either side; everything, when there is none)
  const refine = useCallback(async (k: number) => {
    const c = controller(), l = last.current, at = movesRef.current[k]; if (!c || !l || l.own || l.remove || !at) return;
    setFinding(true);
    try {
      const ready = await lookFor(l, c); if (!ready || last.current !== l) return;
      const pic = (f: number) => (l.placed ? l.placed[f] : fixPictureOfFrame(f, l.timing));
      const ks = [...new Set([l.frame, ...keysRef.current])].sort((a, b) => a - b), A = [...ks].reverse().find((f) => f < k), B = ks.find((f) => f > k);
      let lo = A !== undefined ? A + 1 : 0, hi = B !== undefined ? B - 1 : l.count - 1;
      const lb = loopBox.current[k], got = await c.findPlaces(ready.n, [ready.op], { from: pic(lo), to: pic(hi) }, { picture: pic(k), dx: Math.round(at[0]), dy: Math.round(at[1]), ...(lb ? { box: lb } : {}) });
      setLeftAsk((v) => v + 1);
      if (last.current !== l) return; if (typeof got === "string") { say(got); return; }
      // (Dec 5, Fable B, Arthur: "Meta must learn it for the WHOLE animation") the AI tracker followed the whole clip again from his box: the
      // server tells pictures beyond the frames asked - then every box is replaced, except the ones he placed himself
      const whole = got.places.some((q) => q[0] < pic(lo) || q[0] > pic(hi));
      if (whole) { lo = 0; hi = l.count - 1; }
      { const us = new Set([...unsurePics.current].filter((q) => q < pic(lo) || q > pic(hi))); for (const q of got.unsureAt ?? []) us.add(q); unsurePics.current = us; }
      if (got.previews) { const pv = { ...previewsRef.current }; for (let f = lo; f <= hi; f += 1) delete pv[pic(f)]; previewsRef.current = { ...pv, ...got.previews }; noteThing(); }
      const byPicture = new Map(got.places.map((q) => [q[0], q] as const)), keys = keysRef.current, next: Moves = { ...movesRef.current };
      // (a thing he pointed at, and even under his box it cannot be made out on this frame - it runs into something of its own
      // colour there: said at once, and the frame goes back to grey. Never a box that promises a change that will not come.)
      // (Dec 6, Arthur 08:16: a loop on a grey or drifting frame is a fact - the one path (got.pick) always answers it, so it is never refused)
      if (l.smart && !got.pick && pic(k) !== pic(l.frame) && !byPicture.has(pic(k))) {
        // (a thing that GOES: he showed where it is, so there what is inside his box is rubbed out - the box stays)

        const fewer = new Set(keys); fewer.delete(k); keysRef.current = fewer; delete next[k]; setMoves(next);
        say(lb ? "What you drew around on this frame doesn't look like your thing, so I leave this frame as it is. If your thing IS there, draw around just that thing." : "What you put here doesn't look like your thing, so I leave this frame as it is. If your thing IS there, draw around it.");
        return;
      }
      // (Nov 29, Arthur: "even when I put it on 5 times, it still thinks it's over here... he has to learn from the first 1 or 2
      // tries, period") HIS BOX IS THE TRUTH FROM NOW ON: from his frame the thing is followed again - by how it looks under HIS box -
      // outwards, all the way to the next frame HE placed, and every box it reaches is replaced (the old guesses there were made
      // without his help). Where the following breaks off, what was known beyond it stays: a correction never loses a frame.
      let moved = 0;
      for (const dir of [1, -1]) for (let f = k + dir; dir > 0 ? f <= hi : f >= lo; f += dir) {
        if (f === l.frame || keys.has(f)) { if (whole) continue; break; }
        // (Dec 3, Arthur's claw joint: one blurred frame without an answer, and the boxes of the 17 frames beyond it were thrown away - the server had
        // found the joint on every one of them) Each frame gets the server's answer, made with his box; a frame it has none for is left alone. Nothing old stays.
        const q = byPicture.get(pic(f)); if (!q) { if (next[f]) { delete next[f]; moved += 1; } continue; }
        const was = next[f]; next[f] = (q[5] !== undefined && q[5] < 1 ? [q[1], q[2], q[3] ?? 0, q[4] ?? 1, q[5]] : [q[1], q[2], q[3] ?? 0, q[4] ?? 1]) as Place;
        if (!was || Math.abs(was[0] - q[1]) > 6 || Math.abs(was[1] - q[2]) > 6) moved += 1;
      }
      setMoves(l.smart ? next : smoothPose(next, keys, l.frame));
      // (he sees that it learned)
      const placedNow = keys.size;
      say(moved ? `Got it, I learned from ${lb ? "what you drew around" : "what you showed me"} on frame ${k + 1}: I looked ${whole ? "at the whole animation again from there" : "again from there"} and moved it on ${moved} ${moved === 1 ? "frame" : "frames"}.${placedNow >= 2 ? " Slide on: if it's right everywhere, press the blue button." : " Check a few frames: drag it once more where it's still wrong."}`
        : lb ? `Got it: on frame ${k + 1} it's the thing you drew around, and the other frames already agree.` : `Got it: it stays where you put it on frame ${k + 1}, and the frames next to it already agree.`);
    } catch { /* the box stays where he put it */ }
    finally { setFinding(false); }
  }, [controller, lookFor, say]);
  const refineRef = useRef(refine); refineRef.current = refine;
  // (Dec 1, Arthur: "the blue box is supposed to say: hey, not this part - I also wanted this part changed") HE TEACHES ON ANY FRAME:
  // painting over more of his thing there = "this too", rubbing off what the box took = "not this". That frame becomes exactly what
  // he showed, the thing is followed again from there both ways, and what he rubbed off is never taken again on ANY frame. Then the
  // boxes on every frame are the server's one answer again (multiFrame/trackServer.ts decidedMask): frames where what he showed on
  // both sides doesn't agree are grey - left as they are - never a guess.
  const markAt = useCallback(async (k: number, kind: "paint" | "rub", mk: { x: number; y: number; w: number; h: number; m: Uint8Array }) => {
    const c = controller(), l = last.current; if (!c || !l || !l.smart || l.own || l.remove) return;
    setFinding(true);
    try {
      const ready = await lookFor(l, c); if (!ready || last.current !== l) return;
      const pic = (f: number) => (l.placed ? l.placed[f] : fixPictureOfFrame(f, l.timing));
      const bytes = new Uint8Array(Math.ceil((mk.w * mk.h) / 8)); for (let i = 0; i < mk.w * mk.h; i += 1) if (mk.m[i]) bytes[i >> 3] |= 128 >> (i & 7);
      let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const keys = keysRef.current, ks = [...new Set([l.frame, ...keys])].filter((f) => f !== k).sort((a, b) => a - b), A = [...ks].reverse().find((f) => f < k), B = ks.find((f) => f > k);
      const lo = A !== undefined ? A + 1 : 0, hi = B !== undefined ? B - 1 : l.count - 1;
      const op = { ...ready.op, mark: { picture: pic(k), kind, x: Math.round(mk.x), y: Math.round(mk.y), w: mk.w, h: mk.h, bits: btoa(bin) } } as V1FixOp;
      const got = await c.findPlaces(ready.n, [op], { from: pic(lo), to: pic(hi) }, { picture: pic(k), dx: 0, dy: 0 });
      if (last.current !== l) return;
      if (typeof got === "string") { say(got); return; }
      // (then the ONE answer on every frame: a mark can change frames far away too - what he rubbed off is gone everywhere)
      const all = await c.findPlaces(ready.n, [ready.op], { from: pic(0), to: pic(l.count - 1) });
      if (last.current !== l || typeof all === "string") return;
      unsurePics.current = new Set(all.unsureAt ?? []);
      if (all.previews) previewsRef.current = { ...all.previews }; noteThing();
      const byPicture = new Map(all.places.map((q) => [q[0], q] as const)), was = movesRef.current, next: Moves = {};
      let changed = 0, grey = 0;
      for (let f = 0; f < l.count; f += 1) { if (f === l.frame) continue; const q = byPicture.get(pic(f));
        if (q) { next[f] = (q[5] !== undefined && q[5] < 1 ? [q[1], q[2], q[3] ?? 0, q[4] ?? 1, q[5]] : [q[1], q[2], q[3] ?? 0, q[4] ?? 1]) as Place; const w = was[f]; if (!w || Math.abs(w[0] - q[1]) > 6 || Math.abs(w[1] - q[2]) > 6 || Math.abs((w[3] ?? 1) - (q[4] ?? 1)) > 0.1) changed += 1; }
        else { grey += 1; if (was[f]) changed += 1; } }
      const ks2 = new Set(keys); ks2.add(k); keysRef.current = ks2;
      setMoves(next);
      say(`Got it, I learned from frame ${k + 1}: ${kind === "paint" ? "that's part of it too" : "that part isn't it"}. I looked again and ${changed ? `changed ${changed} ${changed === 1 ? "frame" : "frames"}` : "the other frames already agree"}.${grey ? ` ${grey} ${grey === 1 ? "frame is" : "frames are"} grey (not there, or I'm not sure): ${grey === 1 ? "it stays" : "they stay"} as ${grey === 1 ? "it is" : "they are"} unless you show me there too.` : ""} Paint over a part I missed, rub off a part that isn't it, or press the blue button.`);
    } catch { say("I couldn't learn from that just now. Please try once more."); }
    finally { setFinding(false); }
  }, [controller, lookFor, say]);
  const markRef = useRef(markAt); markRef.current = markAt;
  const markSigs = useRef(new Map<number, string>());
  // (Nov 29 15:47) HIS BOX TEACHES: he moved or pulled the box on his frame - what is inside it is the thing. The change he made is
  // learned again for that thing, and the app looks for it on every frame anew. His paint stays only a message.
  const teach = useCallback((l: Last) => {
    if (!l.raw || !l.home || last.current !== l) return;
    const kind = l.smart ? l.smart.kind : l.teach?.kind, to = l.smart ? l.smart.recolor.to : l.teach?.to ?? null;
    if (!kind) return;
    const u = teachFromBox(l.raw, l.home, kind, to);
    { const w = window as Window & { __fixLog?: unknown[] }; (w.__fixLog = w.__fixLog ?? []).push(["box taught", { box: l.home, picture: [l.raw.width, l.raw.height], stage: l.stage, kind, learned: u ? { kind: u.kind, line: Boolean(u.recolor.grey?.region), shape: Boolean(u.recolor.grey && !u.recolor.grey.region), colours: u.recolor.from.length, box: u.recolor.box } : null }]); }
    if (!u) { say("I can't make out one thing there. Draw around just the thing you mean. (An arm or a leg of a stick figure: paint right along it.)"); return; }
    last.current = { ...l, smart: u, cover: { recolor: u.recolor, rest: null }, sig: `box:${l.home.join(",")}`, msgSig: l.msgSig ?? l.sig };
    foundFor.current = null; keysRef.current = new Set(); loopBox.current = {}; setMoves({});
    setBar({ frame: l.frame, state: "kept" });
    say(kind === "remove" ? "Got it. Now I find it on every frame." : "Got it. Now I find it on every frame.");
  }, [say]);
  const teachRef = useRef(teach); teachRef.current = teach;
  // what his change is on or next to (a head, an arm, a leg, an object), looked for once the change is saved: the boxes ride on it.
  // again = he put a box right: asked again with the places he set (an arm or a leg is told again with them; at once, it was read already)
  const ride = useCallback((next: Last, again = false) => {
    if (!again) { guideRef.current = {}; goneRef.current = new Set(); turnedRef.current = new Set(); setOnScene(null); if (whereRef.current && whereRef.current.frame !== next.frame) whereRef.current = null; }
    const b = thingBox(next), me = ++asked.current; if (!b) return;
    void (async () => {
      if (!again) setFinding(true);
      try {
        // (his own frame's change is saved first: only then is the version the one that is looked at)
        for (let i = 0; i < 40 && last.current === next && (queue.current.size || keeping.current); i += 1) await new Promise((r) => setTimeout(r, 250));
        const c = controller(), n = c?.current.snapshot?.current ?? 0; if (!c || last.current !== next || queue.current.size || me !== asked.current) return;
        const pic = (f: number) => (next.placed ? next.placed[f] : fixPictureOfFrame(f, next.timing));
        const set = [...keysRef.current].filter((f) => f !== next.frame && movesRef.current[f]).map((f) => { const m = movesRef.current[f]; return [pic(f), Math.round(m[0]), Math.round(m[1]), m[2], m[3]]; });
        // (Dec 3) what he said himself with the two buttons always counts; otherwise the server looks whether his paint runs along an arm or a leg
        const stroke = again || kindRef.current?.frame === next.frame ? [] : strokeOf(next.full);
        const got = await c.findPlaces(n, [{ headAt: { picture: next.picture, x: b[0], y: b[1], w: b[2], h: b[3], ...(set.length ? { set } : {}), ...(whereRef.current ? { where: whereRef.current.where } : stroke.length ? { stroke } : {}) } }], { from: 0, to: pic(next.count - 1) });
        if (last.current !== next || me !== asked.current || dragging.current) return;
        if (whereRef.current && (typeof got === "string" || !got.places.some((q) => q[4] !== 0))) { setOnScene(whereRef.current.where === "scenery"); say("I found nothing there that it could move along with. Slide to a few frames and drag it where it goes, or press Stays there."); return; }
        if (typeof got === "string" || !got.places.length) return;
        if (got.places[0][0] === -1) { insteadRef.current(); return; }
        setOnScene(got.places[0][0] === -2);
        const by = new Map(got.places.map((q) => [q[0], q] as const)), guide: Moves = {}, gone = new Set<number>();
        for (let f = 0; f < next.count; f += 1) { const q = f === next.frame ? undefined : by.get(pic(f)); if (q && q[4] === 0) gone.add(f); else if (q) guide[f] = (q[5] !== undefined && q[5] < 1 ? [q[1], q[2], q[3] ?? 0, q[4] ?? 1, q[5]] : [q[1], q[2], q[3] ?? 0, q[4] ?? 1]) as Place; }
        // (a frame he only moved it on takes its turn and size from what it rides on there)
        const at: Moves = { ...movesRef.current }; for (const k of keysRef.current) { const m = at[k], g = guide[k]; if (m && g && !turnedRef.current.has(k) && Math.hypot(m[0] - g[0], m[1] - g[1]) < farOf(next)) at[k] = [m[0], m[1], g[2], g[3]]; }
        guideRef.current = guide; goneRef.current = gone; setMoves(rideMoves(guide, next.frame, keysRef.current, at, farOf(next)));
      } finally { if (!again) setFinding(false); }
    })();
  }, [controller]);
  rideRef.current = ride;
  // (Dec 2, Oliver) "Set it myself": the change he made, as he made it. His frame is kept like any hand edit; the boxes start empty.
  const setMyself = useCallback(() => {
    const l = last.current; if (!l || l.own || l.remove || l.show) return;
    const { smart: _s, cover: _c, teach: _t, home: _h, sig: _g, msgSig: _m, ...rest } = l; void _s; void _c; void _t; void _h; void _g; void _m;
    plainRef.current = true; previewsRef.current = {}; keysRef.current = new Set(); loopBox.current = {}; setMoves({});
    const next: Last = { ...rest, full: wholeStep(rest.full), cover: null, show: true }; last.current = next; foundFor.current = next;
    kindRef.current = { frame: next.frame, kind: "add", box: thingBox(next) };
    window.clearTimeout(barTimer.current); setBar({ frame: next.frame, state: "kept" });
    rideRef.current(next);
  }, []);
  // ... and the other button: look for the thing he changed instead (nothing was saved yet, so the change is looked at again from the start)
  const findInstead = useCallback(() => {
    const l = last.current; if (!l || !(l.show || l.smart?.recolor.attach)) return;
    kindRef.current = { frame: l.frame, kind: "learn", box: thingBox(l) }; plainRef.current = false; guideRef.current = {}; last.current = null; foundFor.current = null; keysRef.current = new Set(); loopBox.current = {}; setMoves({}); setBar(null);
    bridge().goToFrame(l.frame); window.setTimeout(() => lookRef.current(), 120);
  }, [bridge]);
  insteadRef.current = findInstead;
  // LIVE is switched on by itself as soon as a change is there (computer, Multi-Frame on), and off when it is gone
  useEffect(() => {
    const l = last.current, has = Boolean(bar && l && bar.state !== "failed");
    const wide = typeof window !== "undefined" && window.innerWidth >= 900 && Boolean(document.querySelector<HTMLElement>("[data-multi-frame-button]")?.offsetWidth);
    if (has && l && !l.remove && !stay && wide && mode) {
      const want = span ?? [0, l.count - 1], now = rangeRef.current;
      if (!liveRef.current || !now) { liveRef.current = true; setFollow(true); setRange([want[0], want[1]]); }
      else if (now[0] !== want[0] || now[1] !== want[1]) setRange([want[0], want[1]]);
    } else if (liveRef.current) { liveRef.current = false; setFollow(false); setRange(null); setMoves({}); keysRef.current = new Set(); loopBox.current = {}; foundFor.current = null; }
  }, [bar, stay, span, mode]);
  // ... and once the change is kept, the app looks where it is on every frame (again after every new stroke of his)
  useEffect(() => {
    const l = last.current; if (!liveRef.current || !l || l.own || l.remove || !l.smart || !bar || bar.state !== "kept" || foundFor.current === l) return;
    keysRef.current = new Set(); loopBox.current = {};
    const t = window.setTimeout(() => { if (last.current === l && liveRef.current && foundFor.current !== l) { setMoves({}); void findAll(); } }, 200);   // (Dec 5, "fast": was 700 ms - a newer stroke still stops this find at once)
    return () => window.clearTimeout(t);
  // (Dec 1: "follow" too - he drew first and turned Multi-Frame on after: the finding starts then, it never waits for ever)
  }, [bar, findAll, follow]);

  // (Dec 13, Arthur: "What if I want to choose my own color?") the Pencil's own settings, with its color, are always open: never folded
  const foldTool = tool === "eraser" || tool === "select" || tool === "fill";
  useEffect(() => { if (panelHost) { if (foldTool && !toolMore) panelHost.setAttribute("data-fold", ""); else panelHost.removeAttribute("data-fold"); } }, [panelHost, foldTool, toolMore]);
  // ---- he pressed the button early (queuedFor): done as soon as it is found, through the very same button action
  useEffect(() => {
    if (!queuedFor) return; const l = last.current;
    if (!mode || !l || wantOf(l) !== queuedFor || mfNo || (!l.smart && !l.show)) { setQueuedFor(null); return; }
    if (busy || !can || finding || foundFor.current !== l || !liveRef.current || !span) return;
    const un = unseenFrames(movesRef.current, keysRef.current, l.frame, span[0], span[1], Boolean(l.show), goneRef.current);
    setQueuedFor(null);
    if (un.length >= span[1] - span[0] || missedInside(un, l.frame, span).length || (l.show && !Object.keys(guideRef.current).length)) return;
    setFollow(false); void sameOnMore(span, true);
  });

  // ---- MULTI-FRAME is turned on / off (Arthur, Nov 28: "the God button"). ON = after a change the bar asks which other frames get
  // the same change, and every tool shows a blue outline (they all work with it). OFF = a change stays on its one frame and nothing
  // is asked. Either way the AI is told about every change by itself. The choice is remembered.
  const turn = useCallback((v: boolean) => {
    if (v) document.querySelector<HTMLElement>('[data-tour="play"][aria-label="Pause"]')?.click();   // (Dec 12 night: he wants to change it now, so it stops playing)
    // (with the pencil in his hand and nothing but black picked, he starts with red: black on a black figure shows nothing)
    if (v && !madeRed.current && (document.body.dataset.brushColor ?? "#000000") === "#000000" && document.querySelector('[data-workspace-tool="brush"][data-selected]')) { madeRed.current = true; window.dispatchEvent(new CustomEvent("diamond:brush-color", { detail: MF_COLORS[0][1] })); }
    setMode(v); try { window.localStorage.setItem(ON_KEY, v ? "1" : "0"); } catch { /* not remembered */ }
    if (!v) { setQueuedFor(null); if (madeRed.current) { madeRed.current = false; if (document.body.dataset.brushColor === MF_COLORS[0][1]) window.dispatchEvent(new CustomEvent("diamond:brush-color", { detail: "#000000" })); }
      plainRef.current = false; kindRef.current = null; removingRef.current = false; tintRef.current = false; setRemoving(false); setTinting(false); setRange(null); setMoves({}); setPick(false); setFollow(false); }   // (Dec 4, Arthur: "I turn it off and on and it forgets") off only PAUSES: his change waiting to be put stays, and shows again when it is on
  }, []);
  // (Nov 29, Arthur: "Multi-Frame, I want it on default to be off") every project opens with it off; he turns it on when he wants it
  // (the Multi-Frame button in the left toolbar asks for the switch to be turned)
  useEffect(() => {
    const toggle = () => turn(!modeRef.current);
    window.addEventListener("diamond:multi-frame-toggle", toggle);
    // (Dec 4) the first-animation guide's "Try Multi-Frame": always ON
    const on = () => turn(true); window.addEventListener("diamond:multi-frame-on", on);
    return () => { window.removeEventListener("diamond:multi-frame-toggle", toggle); window.removeEventListener("diamond:multi-frame-on", on); };
  }, [turn]);
  useEffect(() => {
    document.body.dataset.multiFrame = !can ? "na" : mode ? "on" : "off";   // (the toolbar's Multi-Frame button shows this)
    return () => { delete document.body.dataset.multiFrame; };
  }, [mode, can]);
  // ---- asked for from elsewhere (the guide, the "It's yours" card, the chat's "Take me there"): go to that frame, pick the Eraser, turn it on
  const startFix = useCallback((fromFrame?: number) => {
    if (readOnly) return;
    const c = controller(), b = bridge();
    if (!c || !c.current.animationId || !c.canFix()) { setNoAi(true); return; }
    if (b.isPlaying?.()) b.pausePlayback?.();
    b.openForHandFix?.(fromFrame !== undefined && fromFrame >= 1 ? Math.round(fromFrame) - 1 : b.info()?.frameIndex ?? 0);
    setNoAi(false); turn(true);
  }, [bridge, controller, readOnly, turn]);
  useEffect(() => {
    const start = (event: Event) => startFix(Number(((event as CustomEvent<FixFramesRequest>).detail ?? {}).fromFrame) || undefined);
    window.addEventListener(FIX_FRAMES_EVENT, start);
    return () => window.removeEventListener(FIX_FRAMES_EVENT, start);
  }, [startFix]);
  // ---- (Arthur, Nov 28: "I want that card to be the Properties panel... make it as simple as you possibly can") on a computer the
  // whole of Multi-Frame is ONE panel at the top of the Properties panel: three steps, always the same, nothing opens anything else.
  // (A phone, or the Library / Assets tab, has no Properties panel in view: there the small bar is used instead.)
  // (Nov 28, later: "it needs to stay there... sometimes I see it jump") the panel lives INSIDE the Properties tab's own content, as
  // its first part, above the properties of the tool that is picked - whichever of the eight tools that is. It is never moved
  // anywhere else: on the Library / Assets tab it is simply not shown (a rule in the styles hides it at once), and nothing floats
  // over the picture instead.
  useEffect(() => {
    if (!mode) { setPanelHost(null); return; }
    let host: HTMLElement | null = null;
    const place = () => {
      const scroll = document.querySelector<HTMLElement>(".workspace-properties-scroll");
      if (!scroll || window.innerWidth < 900) { if (host) { host.remove(); host = null; setPanelHost(null); } return; }
      if (!host) { host = document.createElement("div"); host.setAttribute("data-multi-frame-panel", ""); setPanelHost(host); }
      if (host.parentElement !== scroll || scroll.firstChild !== host) scroll.prepend(host);
    };
    place(); const t = window.setInterval(place, 400);
    return () => { window.clearInterval(t); host?.remove(); setPanelHost(null); };
  }, [mode]);
  // (a change was made: the frames it goes on start as the next 10 - or every frame, when he changed the last one)
  const barFrame = bar ? bar.frame : -1;
  useEffect(() => {
    const l = last.current; if (barFrame < 0 || !l || l.frame !== barFrame) { if (barFrame < 0) setSpan(null); return; }
    // (every frame, unless he narrows it: "edit hundreds of frames". On a layer of his own, drawing AFTER an AI animation's last
    // frame - he is making it longer by hand - it starts as "from this frame to the end": never over the AI's part by accident)
    const ai = l.own ? Number(controller()?.current.snapshot?.layerCount ?? 0) : 0;
    setSpan(ai > 0 && l.frame >= ai ? [l.frame, l.count - 1] : [0, l.count - 1]);
  }, [barFrame, controller]);
  // (Dec 4) Multi-Frame's first-time teaching is the teaching brain's must-read now (src/lib/learn/brain.ts: mf-step1, mf-step2,
  // mf-check). The panel's own steps below ("1 Change this frame", "2 Check the blue box", the blue button, Undo) are unchanged.

  // (measured after every draw of the bar - its words change its width; it only sets when the width really changed, so it settles at once)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const w = document.querySelector<HTMLElement>("[data-v1-fix] .fxb-card")?.offsetWidth ?? 0;
    if (w && Math.abs(w - cardW) > 1) setCardW(w);
  });
  const wheelTimer = useRef(0); // (a hook: must stay above the early return below)
  if (typeof document === "undefined" || !showing) return null;
  // (on a phone the canvas is small: the bar sits at the bottom, above the tab row, so the picture AND the timeline stay free. On a
  // computer every card sits over the canvas area, bottom middle: the Properties panel is never covered.)
  const phone = typeof window !== "undefined" && window.innerWidth < 700;
  const half = (cardW || 420) / 2 + 12;
  const mid = area ? Math.max(half, Math.min(window.innerWidth - half, area.left + area.width / 2)) : 0;
  const low: React.CSSProperties = phone ? { left: 12, right: 12, bottom: 78, width: "auto", maxWidth: "none", transform: "none" } : area ? { left: mid, top: area.top + area.height - 14 } : { left: "50%", bottom: 120 };
  const frames = last.current ? last.current.count : 0;
  const placedOn = Object.keys(moves).map(Number).sort((x, y) => x - y);
  // (one card at a time: while the first-animation guide or the "It's yours" card is up, only the Multi-Frame button itself is shown)
  const quiet = guideUp && !range && !busy;
  // ---- the blue box: dragged onto the thing (move), turned with the round handle, sized with the corner. That is where, and how,
  // the change goes on the frame being shown.
  const dragStart = (kind: "move" | "turn" | "size" | "home" | Edge) => (e: React.PointerEvent<HTMLElement>) => {
    const l = last.current, f = bridge().info()?.frameIndex, box = spot; if (!l || f === undefined || !box) return;
    e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId);
    const cx = box.left + box.width / 2, cy = box.top + box.height / 2, tb = thingBox(l);
    dragging.current = { kind, x: e.clientX, y: e.clientY, from: placeAt(f, l.frame, movesRef.current), frame: f, cx, cy, a: Math.atan2(e.clientY - cy, e.clientX - cx), d: Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy)), turned: 0, ...(tb ? { box: tb } : {}) };
  };
  const dragMove = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragging.current, l = last.current, page = pageOnScreen(); if (!d || !l || !page || page.height <= 0) return;
    // (his frame: the box is moved or pulled at a side or corner - square, long, tiny or big - to surround the thing he means)
    if (d.box && (d.kind === "home" || d.kind.length <= 2)) {
      const z = page.height / l.stage[1], dx = (e.clientX - d.x) / z, dy = (e.clientY - d.y) / z, [bx, by, bw, bh] = d.box, k = d.kind;
      let x0 = bx, y0 = by, x1 = bx + bw, y1 = by + bh;
      if (k === "home") { x0 += dx; x1 += dx; y0 += dy; y1 += dy; }
      else { if (k.includes("w")) x0 = Math.min(x1 - 6, x0 + dx); if (k.includes("e")) x1 = Math.max(x0 + 6, x1 + dx); if (k.includes("n")) y0 = Math.min(y1 - 6, y0 + dy); if (k.includes("s")) y1 = Math.max(y0 + 6, y1 + dy); }
      l.home = [Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0)];
      setSpot(spotOf(l)); setPose([0, 1]);
      return;
    }
    let at: Place = d.from;
    if (d.kind === "move") { const z = page.height / l.stage[1]; at = [d.from[0] + (e.clientX - d.x) / z, d.from[1] + (e.clientY - d.y) / z, d.from[2], d.from[3]]; }
    else if (d.kind === "turn") {
      // (turned little by little, so a full spin - and more than one - is kept as it was made)
      const a = Math.atan2(e.clientY - d.cy, e.clientX - d.cx); let step = a - d.a;
      if (step > Math.PI) step -= 2 * Math.PI; if (step < -Math.PI) step += 2 * Math.PI;
      d.turned += (step * 180) / Math.PI; d.a = a;
      at = [d.from[0], d.from[1], d.from[2] + d.turned, d.from[3]];
    } else at = [d.from[0], d.from[1], d.from[2], Math.max(0.2, Math.min(8, d.from[3] * (Math.max(8, Math.hypot(e.clientX - d.cx, e.clientY - d.cy)) / d.d)))];
    setSpot(spotOf(l, at)); setPose([at[2], at[3]]);
    // (kept at once, not at the next draw of the page: a quick drag was let go before that, and its place was lost)
    if (d.frame !== l.frame) { movesRef.current = { ...movesRef.current, [d.frame]: at }; setMoves(movesRef.current); }
  };
  const dragEnd = () => {
    const d = dragging.current, l = last.current; dragging.current = null;
    if (d && l && d.box && (d.kind === "home" || d.kind.length <= 2)) { if (l.home && l.home.join() !== d.box.join()) teachRef.current(l); return; }
    if (!d || !l || !liveRef.current || d.frame === l.frame || !movesRef.current[d.frame]) return;
    // (HE put the box here: this frame is his now, and the frames around it are looked at again from it)
    keysRef.current.add(d.frame); delete loopBox.current[d.frame];   // (a box dragged here replaces a loop drawn here)
    if (l.show && Object.keys(guideRef.current).length) {
      // (moved far from where the app had it = it was on the wrong thing: that thing's turn and size go too. He can still turn it himself)
      const m = movesRef.current[d.frame], g = guideRef.current[d.frame], now = m && g && d.kind === "move" && Math.abs(m[2] - g[2]) < 1 && Math.hypot(m[0] - g[0], m[1] - g[1]) >= farOf(l) ? { ...movesRef.current, [d.frame]: [m[0], m[1], 0, 1] as Place } : movesRef.current;
      if (d.kind !== "move") turnedRef.current.add(d.frame);
      movesRef.current = rideMoves(guideRef.current, l.frame, keysRef.current, now, farOf(l)); setMoves(movesRef.current); rideRef.current(l, true);
    }
    else if (!l.smart) setMoves(smoothPose(movesRef.current, keysRef.current, l.frame));
    if (d.kind === "move" && !l.own && !l.show) window.setTimeout(() => void refineRef.current(d.frame), 30);
  };
  // (Dec 8: no handles any more) scroll over the outline = bigger or smaller, Shift + scroll = turn; kept like a drag when he stops
  const wheelPlace = (e: React.WheelEvent<HTMLElement>) => {
    const l = last.current, f = bridge().info()?.frameIndex; if (!l || f === undefined || f === l.frame) return; e.stopPropagation();
    const from = placeAt(f, l.frame, movesRef.current), up = e.deltaY < 0, turn = e.shiftKey;
    const at: Place = turn ? [from[0], from[1], from[2] + (up ? -4 : 4), from[3]] : [from[0], from[1], from[2], Math.max(0.2, Math.min(8, from[3] * (up ? 1.05 : 1 / 1.05)))];
    movesRef.current = { ...movesRef.current, [f]: at }; setMoves(movesRef.current); setSpot(spotOf(l, at)); setPose([at[2], at[3]]);
    window.clearTimeout(wheelTimer.current);
    wheelTimer.current = window.setTimeout(() => { dragging.current = { kind: turn ? "turn" : "size", x: 0, y: 0, from, frame: f, cx: 0, cy: 0, a: 0, d: 1, turned: 0 }; dragEnd(); }, 350);
  };
  const handle = (kind: "turn" | "size" | "home" | Edge) => ({ onPointerDown: dragStart(kind), onPointerMove: dragMove, onPointerUp: dragEnd, onPointerCancel: dragEnd });
  // (Dec 5 night) HE DREW AROUND THE RIGHT THING on the frame he is on: on his own frame it is the thing from now on (learned again);
  // on another frame it is a fact for Meta there - the loop itself is sent, Meta looks inside it and follows the whole animation from it
  const drawnAround = (pts: readonly number[]) => {
    setCircling(false); setLoopPath(""); loopRef.current = [];
    const l = last.current, page = pageOnScreen(), f = bridge().info()?.frameIndex ?? seen; if (!l || !page || page.height <= 0) return;
    const [W, H] = l.stage, z = page.height / H, left = page.left + page.width / 2 - (W * z) / 2;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i + 1 < pts.length; i += 2) { const x = (pts[i] - left) / z, y = (pts[i + 1] - page.top) / z; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W, x1); y1 = Math.min(H, y1);
    if (!(x1 - x0 >= 8 && y1 - y0 >= 8)) { say("Draw a loop all the way around the thing, on the picture."); return; }
    const box: [number, number, number, number] = [Math.round(x0), Math.round(y0), Math.round(x1 - x0), Math.round(y1 - y0)];
    // (Dec 6, tested on his hammer: a loop on HIS OWN frame went to the app's local re-teach, which knows nothing of the other frames -
    // "found on 10 of 208". Now every loop, his own frame too, goes to Meta as its box question and the whole animation is followed from it.)
    // (no thing picked yet - "Show me the thing": the loop on his frame says what the thing is, as the box did)
    // (Dec 6, tested: the box way learns a "line" that the old follower keeps on 30 of 208 frames - the drawing in his loop now goes to Meta
    // like paint over that drawing would: the ink inside the loop is the thing)
    if (!l.smart && !l.own && f === l.frame) {
      l.home = box; setSpot(spotOf(l));
      const raw = l.raw, kind = l.teach?.kind ?? "recolour", to = l.teach?.to ?? null;
      const base = raw ? teachFromBox(raw, box, kind, to) : null;
      if (raw && base && kind !== "remove") {
        const poly: number[] = []; for (let i = 0; i + 1 < pts.length; i += 2) poly.push((pts[i] - left) / z, (pts[i + 1] - page.top) / z);
        const inside = (X: number, Y: number) => { let c = false; for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) { const xi = poly[i], yi = poly[i + 1], xj = poly[j], yj = poly[j + 1]; if ((yi > Y) !== (yj > Y) && X < ((xj - xi) * (Y - yi)) / (yj - yi) + xi) c = !c; } return c; };
        const [bx, by, bw, bh] = box, data = new Uint8ClampedArray(bw * bh * 4), d = raw.data; let n = 0;
        for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) { const X = bx + x, Y = by + y; if (X >= raw.width || Y >= raw.height || !inside(X + 0.5, Y + 0.5)) continue; const i = (Y * raw.width + X) * 4, a = d[i + 3]; if (a < 8 || (d[i] * a) / 255 + 255 - a + (d[i + 1] * a) / 255 + 255 - a + (d[i + 2] * a) / 255 + 255 - a >= 3 * 245) continue; data[(y * bw + x) * 4 + 3] = 255; n += 1; }
        const picture = l.placed ? l.placed[l.frame] : fixPictureOfFrame(l.frame, l.timing);
        let u: Understood | null = null; try { u = n >= 60 ? pieceRecipe(raw, picture, { x: bx, y: by, w: bw, h: bh, data }, [], base) : null; } catch { u = null; }
        if (u?.recolor.track) {
          if (u.recolor.track.own < 0) u = { ...u, recolor: { ...u.recolor, track: { ...u.recolor.track, own: picture } } };
          last.current = { ...l, smart: u, cover: { recolor: u.recolor, rest: null }, sig: `box:${box.join(",")}`, msgSig: l.msgSig ?? l.sig };
          foundFor.current = null; keysRef.current = new Set(); loopBox.current = {}; setMoves({}); setBar({ frame: l.frame, state: "kept" });
          say("Got it. Now I find it on every frame.");
          return;
        }
      }
      teachRef.current(l); return;
    }
    const tb = thingBox(l); if (!tb) return;
    const at: Place =[box[0] + box[2] / 2 - (tb[0] + tb[2] / 2), box[1] + box[3] / 2 - (tb[1] + tb[3] / 2), 0, 1];
    loopBox.current[f] = box; keysRef.current.add(f);
    movesRef.current = { ...movesRef.current, [f]: at }; setMoves(movesRef.current);
    say("Got it. I look at every frame again…");
    window.setTimeout(() => void refineRef.current(f), 30);
  };
  // (the card can be dragged out of the way by its title, on a computer)
  const grab = phone ? {} : {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); cardDrag.current = { x: e.clientX, y: e.clientY, from: cardAt }; },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => { const g = cardDrag.current; if (g) setCardAt([g.from[0] + e.clientX - g.x, g.from[1] + e.clientY - g.y]); },
    onPointerUp: () => { cardDrag.current = null; }, onPointerCancel: () => { cardDrag.current = null; },
  };
  const leave = () => { const l = last.current; if (l) bridge().goToFrame(l.frame); setRange(null); setMoves({}); setPick(false); setFollow(false); setCardAt([0, 0]); };
  const choose = () => { const l = last.current; if (!l) return; setMoves({}); setPick(false); setFollow(false); setCardAt([0, 0]); setSeen(l.frame); setRange(l.frame >= frames - 1 ? [0, frames - 1] : [l.frame, Math.min(frames - 1, l.frame + 10)]); };   // (he changed the LAST frame: nothing comes after it, so the choice starts on every frame)
  // (on a phone the picture is small: the button sits in the free strip right above the tools, never on the picture)
  const toolsTop = phone ? document.querySelector<HTMLElement>("[data-workspace-tool]")?.getBoundingClientRect().top || null : null;
  const toolbarSwitch = Boolean(document.querySelector<HTMLElement>("[data-multi-frame-button]")?.offsetWidth);
  // (on a computer - the left toolbar has the switch - the tool is the panel in Properties and nothing else: no bar, no card)
  const inPanel = toolbarSwitch && window.innerWidth >= 900;
  const showBarNow = !inPanel && ((bar && (mode || bar.state === "failed")) || (mode && !done && can)) && !panelUp && !coach && !quiet && !busy && !range && !noAi;
  return createPortal(
    <div data-v1-fix="" data-workspace-theme-exempt="">
      <style>{FIX_CSS}</style>
      {/* THE MULTI-FRAME BUTTON: on the picture whenever there is an animation. One press turns it on, one press turns it off. */}
      {/* (on a computer the switch is the top button of the left toolbar: this floating one is only for a phone or a narrow window) */}
      {can && area && !range && !busy && !noAi && !toolbarSwitch && !(phone && (panelUp || !toolsTop)) && <button type="button" className="fxb-fix" data-on={mode ? "" : undefined} aria-pressed={mode} data-tour="fix-frames" data-v1-fix-open=""
        title={mode ? "Multi-Frame is on: a change you make can go on many frames. Click to turn it off." : "Multi-Frame: change one frame, then put the same change on many frames at once."}
        style={phone ? { left: 16, top: (toolsTop ?? 0) - 50 } : { left: area.left + 12, top: area.top + 12 }} onClick={() => turn(!mode)}>
        <FixIcon size={22} /><span>Multi-Frame</span><i className="fxb-state">{mode ? "ON" : "OFF"}</i>
      </button>}
      {noAi && !busy && <div className="fxb-card" role="status" style={low} data-v1-fix-noai="">
        <div className="fxb-words"><strong>Multi-Frame needs an animation on the canvas.</strong><span>Make one first: type what you want to see in the AI box at the top.</span></div>
        <div className="fxb-actions"><button type="button" className="fxb-x" aria-label="Close" onClick={() => setNoAi(false)}>×</button></div>
      </div>}
      {showBarNow && <div className="fxb-card" role="status" style={low} data-v1-fix-bar="" data-state={bar?.state ?? "ready"}>
        {!bar && ownLayer && !OWN_LAYERS ? <>
          <div className="fxb-words fxb-ready">
            <strong><FixIcon />This is your own layer: draw on it freely.</strong>
            <span><>For Multi-Frame, {phone ? "tap" : "click"} the AI&apos;s layer in the timeline first.</></span>
          </div>
          <div className="fxb-actions"><button type="button" className="fxb-x" aria-label="Turn Multi-Frame off" title="Turn Multi-Frame off" onClick={() => turn(false)}>×</button></div>
        </> : !bar ? <>
          <div className="fxb-words fxb-ready">
            <strong><FixIcon />Multi-Frame is on. Color or erase one thing.</strong>
            {/* (on a phone the bar is small: the tools under it stay free) */}
            {!phone && <span>Do it on this frame: it happens in the whole animation.{changesLeft ? ` (${changesLeft})` : ""}</span>}
          </div>
          <div className="fxb-actions"><button type="button" className="fxb-x" aria-label="Turn Multi-Frame off" title="Turn Multi-Frame off" onClick={() => turn(false)}>×</button></div>
        </> : <>
          <div className="fxb-words">
            <strong>{bar.state === "failed" ? `Frame ${bar.frame + 1} is changed here, but the AI couldn't note it yet.` : <><i className={bar.state === "kept" ? "fxb-ok" : "fxb-spin"} aria-hidden="true" />Frame {bar.frame + 1} changed. {bar.state === "kept" ? "Put it on more frames?" : "Saving…"}</>}</strong>
            {bar.state === "failed" ? <span>{bar.why} Your change is still on the frame.</span> : !phone && <span>{ownLayer ? "It's on your own drawing. The same change can go on your other frames." : "The AI knows this change and carries on from it."}</span>}
          </div>
          <div className="fxb-actions">
            {bar.state === "failed" ? <button type="button" className="fxb-primary" onClick={() => { setBar({ ...bar, state: "saving" }); void keep(); }}>Try again</button> : mode && <>
              {/* (Dec 12 night, Arthur: "compress 2 steps into 1") one press = what "Every frame" + "Follow it for me" did in three */}
              <button type="button" className="fxb-primary" data-v1-fix-all="" disabled={!last.current || frames < 2} onClick={() => { const l = last.current; if (!l) return; setMoves({}); setPick(false); setFollow(false); setCardAt([0, 0]); void sameOnMore([0, frames - 1], Boolean(l.own)); }}>Do it on every frame</button>
              <button type="button" data-v1-fix-more="" title="Choose the other frames that get this same change" disabled={!last.current || frames < 2} onClick={choose}>Choose frames</button>
            </>}
            {/* (x here = "not now": the question goes away, Multi-Frame stays on) */}
            <button type="button" className="fxb-x" aria-label="Not now" title="Not now" onClick={() => setBar(null)}>×</button>
          </div>
        </>}
      </div>}
      {range && last.current && !busy && !inPanel && (() => {
        const l = last.current!;
        // (two names for the same frames: one button)
        const spans = ([["The next 10 frames", [l.frame, Math.min(frames - 1, l.frame + 10)]], ["From here to the end", [l.frame, frames - 1]], ["Every frame", [0, frames - 1]]] as [string, [number, number]][])
          .filter(([, sp], k, all) => sp[0] !== sp[1] && !all.slice(k + 1).some(([, other]) => other[0] === sp[0] && other[1] === sp[1]));
        const lookAt = Math.max(range[0], Math.min(range[1], seen));
        const go = (f: number) => { const v = Math.max(range[0], Math.min(range[1], f)); setSeen(v); bridge().goToFrame(v); };
        return <div className="fxb-card fxb-range" role="dialog" aria-label="Which frames get this change" data-v1-fix-range=""
          style={phone ? low : { ...low, transform: `translate(calc(-50% + ${cardAt[0]}px), calc(-100% + ${cardAt[1]}px))` }}>
          {!follow ? <>
            <div className="fxb-words fxb-grab" title={phone ? undefined : "Drag me out of the way"} {...grab}>
              <strong><FixIcon />Which frames get this change?</strong>
              <span>You changed frame {l.frame + 1}. The same change goes on every frame you choose.</span>
            </div>
            <div className="fxb-quick" role="group" aria-label="Which frames">
              {spans.map(([name, sp]) => <button key={name} type="button" aria-pressed={!pick && range[0] === sp[0] && range[1] === sp[1]} data-v1-fix-quick={name}
                onClick={() => { setPick(false); setRange(sp); setSeen(l.frame); bridge().goToFrame(l.frame); }}><b>{name}</b><small>frames {sp[0] + 1}–{sp[1] + 1}</small></button>)}
              <button type="button" aria-pressed={pick} data-v1-fix-quick="pick" onClick={() => setPick(true)}><b>I&apos;ll pick</b><small>any frames</small></button>
            </div>
            {pick && <div className="fxb-pick">
              <label className="fxb-slide">From frame <b>{range[0] + 1}</b>
                <input type="range" min={0} max={l.frame} value={range[0]} data-v1-fix-from="" onChange={(e) => { const v = Number(e.target.value); setRange([v, range[1]]); setSeen(v); bridge().goToFrame(v); }} />
              </label>
              <label className="fxb-slide">To frame <b>{range[1] + 1}</b>
                <input type="range" min={l.frame} max={frames - 1} value={range[1]} data-v1-fix-to="" onChange={(e) => { const v = Number(e.target.value); setRange([range[0], v]); setSeen(v); bridge().goToFrame(v); }} />
              </label>
            </div>}
            <div className="fxb-actions">
              <button type="button" className="fxb-primary" data-v1-fix-range-go="" disabled={range[0] === range[1]} onClick={() => { setCardAt([0, 0]); setPick(false); void sameOnMore(range, true); }}>It stays in place: put it on frames {range[0] + 1}–{range[1] + 1}</button>
              <button type="button" data-v1-fix-follow="" disabled={range[0] === range[1]} title="The thing moves, spins or changes size: show where it goes" onClick={() => { setFollow(true); go(l.frame === range[1] ? range[0] : Math.min(range[1], Math.max(range[0], l.frame + 1))); }}>It moves or spins →</button>
              {!l.own && <button type="button" data-v1-fix-way="auto" disabled={range[0] === range[1]} onClick={() => { setCardAt([0, 0]); setPick(false); void sameOnMore(range, false); }}>Follow it for me</button>}
              <button type="button" onClick={leave}>Back</button>
            </div>
          </> : <>
            {/* the thing moves, spins or comes closer: he goes through the frames and drags it into place */}
            <div className="fxb-words fxb-grab" title={phone ? undefined : "Drag me out of the way"} {...grab}>
              <strong><FixIcon />Put it on the thing, frame by frame</strong>
              <span><b>Drag it</b> to move it. <b>Scroll</b> over it: bigger or smaller. <b>Shift + scroll</b>: turn it. Skip frames if you like: I do the ones in between.</span>
            </div>
            <div className="fxb-step">
              <button type="button" aria-label="Frame before" title="Frame before" disabled={lookAt <= range[0]} onClick={() => go(lookAt - 1)}>←</button>
              <input type="range" aria-label="Frame to look at" min={range[0]} max={range[1]} value={lookAt} data-v1-fix-look="" onChange={(e) => go(Number(e.target.value))} />
              <button type="button" className="fxb-primary" data-v1-fix-step="" disabled={lookAt >= range[1]} onClick={() => go(lookAt + 1)}>Next frame →</button>
            </div>
            <div className="fxb-placed"><span>Frame <b>{lookAt + 1}</b> of {range[0] + 1}–{range[1] + 1}. {lookAt === l.frame ? "This is the frame you changed: it stays here." : placedOn.length ? `Placed on frame${placedOn.length === 1 ? "" : "s"} ${placedOn.slice(0, 12).map((f) => f + 1).join(", ")}${placedOn.length > 12 ? "…" : ""}.` : "Drag it onto the thing."}</span>
              {placedOn.length > 0 && <button type="button" onClick={() => setMoves({})}>Start over</button>}</div>
            <div className="fxb-actions">
              <button type="button" className="fxb-primary" data-v1-fix-range-go="" disabled={range[0] === range[1]} onClick={() => { setCardAt([0, 0]); setPick(false); setFollow(false); void sameOnMore(range, true); }}>Done: put it on frames {range[0] + 1}–{range[1] + 1}</button>
              <button type="button" onClick={() => { setFollow(false); go(l.frame); }}>Back</button>
            </div>
          </>}
        </div>;
      })()}
      {range && spot && !busy && (() => {
        // (Nov 29 15:47, Arthur: "the box is supposed to be around the thing I want edited... resizable, square to rectangle, tiny or
        // big, polished... sometimes the box stays frozen in one place") ON HIS FRAME the box is HIS: pull any side or corner, or drag
        // it by its label, so it surrounds the thing he means - the app learns from it. ON THE OTHER FRAMES it is where the app found
        // the thing; while it is still looking, or where it can't see it, it never stands frozen on the wrong spot.
        const l = last.current, live = liveRef.current, home = live && l ? seen === l.frame : false;
        if (!l) return null;
        const teaching = !l.smart && !l.own && !l.show;
        if (!home && (teaching || (l.smart && (finding || foundFor.current !== l)))) return null;
        const unsure = Boolean(live && !l.own && !home && !moves[seen] && foundFor.current === l && !finding && unseenFrames(moves, keysRef.current, l.frame, range[0], range[1], Boolean(last.current?.show), goneRef.current).includes(seen));
        // (Nov 30 council, step 4) WHAT WILL CHANGE on this frame: the thing's own pixels, in its new colour (or a white veil where it
        // will be taken away) - exactly what the button does here. Nothing on a frame left alone.
        const pv = l.smart && !unsure ? previewsRef.current[l.placed ? l.placed[seen] : fixPictureOfFrame(seen, l.timing)] : undefined;
        const pl = l.smart?.recolor.place;
        if (pl && home) return null;   // (he holds the piece itself there: its own handles must not lie under mine)
        const veil0 = pv ? previewImage(pv, l.smart?.recolor.to ?? null, l.stage) : null;
        // (moved, bigger, turned: where it goes is shown in blue)
        const goes = pv && pl && !home ? previewImage(pv, [0, 110, 255], l.stage) : null, zoomP = goes ? (goes.props as { style: { width: number } }).style.width / (pv!.w * 4) : 1;
        const mx = pv ? pv.x + pv.w * 2 : 0, my = pv ? pv.y + pv.h * 2 : 0, ht = pl && thingBox(l), hx = ht ? ht[0] + ht[2] / 2 : mx, hy = ht ? ht[1] + ht[3] / 2 : my, tx = pl ? pl.t[0] + (pl.from ? (pl.m[0] - 1) * (hx - pl.from[0]) + pl.m[1] * (hy - pl.from[1]) : 0) : 0, ty = pl ? pl.t[1] + (pl.from ? pl.m[2] * (hx - pl.from[0]) + (pl.m[3] - 1) * (hy - pl.from[1]) : 0) : 0;
        // (Dec 5 night, Arthur: "I don't want the blue box anymore... this blue pixelated outline of the thing I wanted changed. And I can
        // clearly see, oh yeah, the thing's gone... changed to a different color") a thing Meta follows: its new look + its outline, no box.
        // Wrong somewhere? He draws around the right thing ("Draw around it" in the panel).
        if (l.smart && !pl) return <>{veil0}{pv ? outlineImage(pv, l.stage) : null}</>;
        const veil = veil0 && pl ? <>{!pl.copy && !home && veil0}{goes && <span style={{ position: "fixed", left: 0, top: 0, zIndex: 40, pointerEvents: "none", transformOrigin: `${(goes.props as { style: { left: number } }).style.left + pv!.w * 2 * zoomP}px ${(goes.props as { style: { top: number } }).style.top + pv!.h * 2 * zoomP}px`, transform: `translate(${tx * zoomP}px, ${ty * zoomP}px) matrix(${pl.m[0]}, ${pl.m[2]}, ${pl.m[1]}, ${pl.m[3]}, 0, 0)` }}>{goes}</span>}</> : veil0;
        if (circling) return <>{veil}</>;   // (Dec 6: while he draws a loop the box is away - its handles sat above the drawing layer and caught the pen)
        if (veil && !home) return <>{veil}{boxOther()}</>;
        if (veil && home) return <>{veil}{boxHome()}</>;
        return home ? boxHome() : boxOther();
        // (Dec 8, Arthur: "There are 0 damn blue boxes ... Only pixel outlines ... I never want to see a box in a million years.") NO BOX,
        // NO HANDLES, NO TAG anywhere in Multi-Frame. His own frame: his change shows only as its own pixel outline. Another frame: the
        // same outline where it goes; drag it to move it, scroll over it to make it bigger or smaller, Shift + scroll to turn it.
        // Nothing of his own to show (teaching, the old path): nothing is drawn - "Draw around it" is the way to show the thing.
        function outlineOf(onHome: boolean, act: React.HTMLAttributes<HTMLImageElement> = {}) { const ghost = l!.show ? ghostOf(l!) : null, tb = thingBox(l!), zoom = tb && tb[2] > 0 ? (spot!.width - 10) / tb[2] : 0;
          if (!ghost || !tb || zoom <= 0) return null;
          return <img src={ghost.url} alt="" aria-hidden="true" data-v1-fix-ghost="" draggable={false} style={{ position: "absolute", left: 5 + (ghost.x - tb[0]) * zoom, top: 5 + (ghost.y - tb[1]) * zoom, width: ghost.w * zoom, height: ghost.h * zoom, maxWidth: "none", pointerEvents: onHome ? "none" : "auto", opacity: unsure ? 0.45 : 1, filter: OUTLINE(unsure ? "#9a9aa6" : "var(--da-accent, #0066ff)"), cursor: onHome ? undefined : "grab", touchAction: "none" }} {...act} />; }
        function boxHome() { const o = outlineOf(true); if (!o) return null;
          return <div className="fxb-spot" data-v1-fix-spot="" data-home="" style={{ left: spot!.left, top: spot!.top, width: spot!.width, height: spot!.height }}>{o}</div>; }
        function boxOther() { const teachable = Boolean(l?.smart?.recolor.track && !l.smart.recolor.attach && !l.own && !l.remove), o = outlineOf(false, teachable ? {} : { onPointerDown: dragStart("move"), onPointerMove: dragMove, onPointerUp: dragEnd, onPointerCancel: dragEnd, onWheel: follow ? wheelPlace : undefined });
          if (!o) return null;
          return <div className="fxb-spot" data-v1-fix-spot="" data-unsure={unsure ? "" : undefined} title={unsure ? "I'm not sure here: either I stopped before this frame, or I found your thing but not your part of it. I leave this frame alone. If it IS there, drag it onto it." : "Wrong place? Drag it onto the thing. Scroll: bigger or smaller. Shift + scroll: turn it."} style={{ left: spot!.left, top: spot!.top, width: spot!.width, height: spot!.height, transform: `rotate(${pose[0]}deg) scale(${pose[1]})`, pointerEvents: "none" }}
          // (only the outline's own pixels catch the pointer: the brush and eraser go through everywhere else)
          >
          {o}
        </div>; }
      })()}
      {/* (Dec 5 night) "Draw around it": a loop on the picture, in the app's blue; Esc or a tiny stroke stops it */}
      {circling && range && <div data-v1-fix-circle="" tabIndex={-1} ref={(el) => el?.focus()} onKeyDown={(e) => { if (e.key === "Escape") { setCircling(false); setLoopPath(""); loopRef.current = []; } }}
        style={{ position: "fixed", inset: 0, zIndex: 46, cursor: "crosshair", touchAction: "none", outline: "none" }}
        onPointerDown={(e) => { e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* (a pen lifted already) */ } loopRef.current = [e.clientX, e.clientY]; setLoopPath(`M${e.clientX} ${e.clientY}`); }}
        onPointerMove={(e) => { const p = loopRef.current; if (!p.length) return; const lx = p[p.length - 2], ly = p[p.length - 1]; if (Math.hypot(e.clientX - lx, e.clientY - ly) < 3) return; p.push(e.clientX, e.clientY); setLoopPath((d) => `${d} L${e.clientX} ${e.clientY}`); }}
        onPointerUp={() => { const p = loopRef.current; if (p.length >= 6) drawnAround(p); else { loopRef.current = []; setLoopPath(""); setCircling(false); } }}
        onPointerCancel={() => { loopRef.current = []; setLoopPath(""); }}>
        <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true">
          {/* (Dec 6, Arthur: "it looks like lasso") the very line the Lasso tool draws (DrawingCanvas: rgba(77,148,255,.96), 1.3, dash 6 4, open, no fill) */}
          {loopPath && <path d={loopPath} fill="none" stroke="rgba(77, 148, 255, 0.96)" strokeWidth={1.3} strokeDasharray="6 4" />}
        </svg>
      </div>}
      {mode && panelHost && createPortal((() => {
        const l = last.current, has = Boolean(bar && l && bar.state !== "failed"), total = l ? l.count : 0, off = Boolean(busy) || !can;   // (off = playing, or the AI is busy: it waits)
        const sp: [number, number] = span && l ? span : [0, 0];
        const setFrames = (next: [number, number]) => { setSpan(next); if (follow) setRange(next); };
        // (Nov 29, Arthur: "I don't know what all frames button is... from this frame on... next 10") two choices, each saying its frames
        const presets: [string, [number, number]][] = l ? ([[`Every frame (1–${total})`, [0, total - 1]], [`Only frame ${l.frame + 1} to the end`, [l.frame, total - 1]]] as [string, [number, number]][])
          .filter(([, v], k, all) => v[0] !== v[1] && !all.slice(0, k).some(([, o]) => o[0] === v[0] && o[1] === v[1])) : [];
        const lookAt = Math.max(sp[0], Math.min(sp[1], seen));
        const go = (f: number) => { const v = Math.max(sp[0], Math.min(sp[1], f)); setSeen(v); bridge().goToFrame(v); revealFrame(v); };
        const picks: [string, [number, number]][] = l?.remove ? [["Only this frame", [l.frame, l.frame]], ...presets] : presets;
        const stopRemove = () => {
          const had = Boolean(last.current?.remove);
          removingRef.current = false; tintRef.current = false; setRemoving(false); setTinting(false);
          if (had) { last.current = null; setBar(null); say("Okay, nothing is changed on the other frames. What you painted is still on this frame: Undo takes it away."); window.setTimeout(() => lookRef.current(), 80); }
        };
        const many = (l?.smart?.many ?? 1) > 1;
        // (Dec 12 night, Arthur: "get it down to its simplest form, where it cannot get simpler") THE PLAIN PANEL: one line, one blue button, and
        // everything else behind "Not right?". Nothing it can do is gone; the finding and the edit themselves are untouched.
        const live = liveRef.current && Boolean(range), ask = Boolean(has && l && !l.smart && !l.own && !l.show && !l.remove);
        const waiting = Boolean(has && l && !l.own && !l.remove && !ask && (!live || finding || foundFor.current !== l));
        const unseen = has && l && live && !l.own && !l.remove && !waiting ? unseenFrames(moves, keysRef.current, l.frame, sp[0], sp[1], Boolean(l.show), goneRef.current) : [];
        const place = Boolean(l?.smart?.recolor.place), added = Boolean(l && (l.show || l.smart?.recolor.attach));
        const gaps = has && l && live && !l.own && !l.remove && !waiting && l.smart && !place ? gapFrames(moves, l.frame, sp[0], sp[1], unseen) : 0;
        const n = sp[1] - sp[0] + 1, on = n - unseen.length - gaps, holes = l ? lostRuns(unseen, l, sp, goneRef.current) : [], lost = has && l ? missedInside(unseen, l.frame, sp).length : 0;
        const them = many ? "them" : "it", byHand = Boolean(has && l && !waiting && !ask && (l.own || place || (l.show && !Object.keys(guideRef.current).length)));   // (he places it himself: the slider is in view)
        const openFixes = Boolean(fixes), queued = Boolean(l && queuedFor && queuedFor === wantOf(l));
        const verb = !l ? "" : l.smart && !added ? (place ? saidOf(l.smart.recolor.place as LiftPlace).verb.replace(/ on$/, "") : l.smart.kind === "remove" ? `Erase ${them}` : l.smart.recolor.grow || l.smart.recolor.fade ? "Change it" : `Color ${them}`) : l.own ? "Change it" : l.full.draw ? "Put it" : "Erase it";
        const walk = <div className="fxp-walk">
          <button type="button" disabled={off || lookAt <= sp[0]} aria-label="Frame before" onClick={() => go(lookAt - 1)}>◀</button>
          <label className="fxb-slide"><span>Frame <b>{lookAt + 1}</b></span>
            <input type="range" min={sp[0]} max={sp[1]} value={lookAt} data-v1-fix-look="" onChange={(e) => go(Number(e.target.value))} /></label>
          <button type="button" disabled={off || lookAt >= sp[1]} aria-label="Next frame" onClick={() => go(lookAt + 1)}>▶</button>
        </div>;
        const drawAround = (words: string) => <button type="button" className={ask ? "fxb-primary fxp-go" : undefined} data-hover={ask ? "bright" : undefined} data-v1-fix-draw-around="" aria-pressed={circling} disabled={off || finding} onClick={() => { if (ask && l && (bridge().info()?.frameIndex ?? l.frame) !== l.frame) go(l.frame); setCircling((was) => !was); setLoopPath(""); loopRef.current = []; }}>{circling ? "Draw a loop around it…" : words}</button>;
        const fewLeft = changesLeft && (/^No /.test(changesLeft) || Number(/^\d+/.exec(changesLeft)?.[0] ?? 99) <= 10) ? changesLeft : null;   // (said only when it matters)
        return <div className="fxp" data-multi-frame-steps="" data-workspace-theme-exempt="">
          <div className="fxp-head"><FixIcon size={20} /><strong>Multi-Frame</strong><button type="button" className="fxp-quiet" title="Turn Multi-Frame off" onClick={() => turn(false)}>Turn off</button></div>
          {fewLeft && <div className="fxp-left" data-mf-changes-left="">{fewLeft}</div>}
          {!has && !busy && !removing && !retimed && bar?.state !== "failed" && <>
            <div className="fxp-say" data-mf-not-here={ownLayer || offPart ? "" : undefined}><b>{ownLayer ? (controller()?.current.animationId ? "Not this layer" : "Make an animation first") : offPart ? "The AI's animation isn't on this frame" : "Change it once. Every frame follows."}</b>
              {ownLayer && <span>{controller()?.current.animationId ? "Multi-Frame changes the AI's newest animation: click its layer in the timeline. On a layer you drew, or an older AI part, change each frame by hand." : "Multi-Frame works on animations the AI made."}</span>}
              {!ownLayer && offPart && <span>It&apos;s on frames {offPart[0] + 1}–{offPart[1] + 1}. <button type="button" className="fxp-quiet" data-mf-go-there="" onClick={() => bridge().goToFrame(offPart[0])}>Go there</button></span>}</div>
            <div className="fxp-pick" role="group" aria-label="What do you want to do?">
              <button type="button" data-mf-want="color" aria-pressed={want === "color"} disabled={off} onClick={pickColorIt}><PencilIcon size={18} />Color it</button>
              <button type="button" data-mf-want="erase" aria-pressed={want === "erase"} disabled={off} onClick={() => { setWant("erase"); pressTool("eraser"); }}><EraserIcon size={18} />Erase it</button>
            </div>
            {/* (Dec 13, Arthur: "What if I want to choose my own color?... You're just reinventing the properties panel for the pencil") no swatches here: the Pencil's own Properties panel picks the color */}
            {want && <div className="fxp-now">{want === "color" ? "Pick any color in Properties, then paint over what you want to change." : "Now rub the whole thing out."}</div>}
          </>}
          {retimed && !has && !removing && bar?.state !== "failed" && <>
            <div className="fxp-say"><b>The timing was changed</b><span>So I can&apos;t match the frames any more. Press Undo until the timing is back, or press the button. The button also takes away what you drew on single frames after that.</span></div>
            <button type="button" data-hover="bright" className="fxb-primary" data-v1-fix-timing="" disabled={off} onClick={() => { const c = controller(), n = bridge().info()?.states?.length ?? 0; if (c?.canFix()) void c.timingBack(n).then(() => { timingSeen.current = { sig: "", changed: false }; setRetimed(false); kept.current = null; staleCanvas.current = null; say("The timing is back as it was made. The Undo arrow takes this back."); }); }}>Put the timing back</button>
          </>}
          {bar && bar.state === "failed" && <>
            <div className="fxp-say"><b>That change isn&apos;t saved for the other frames yet</b><span>{bar.why ?? ""} It is still on frame {bar.frame + 1}.</span></div>
            <button type="button" data-hover="bright" className="fxb-primary" onClick={() => { setBar({ ...bar, state: "saving" }); void keep(); }}>Try again</button>
          </>}
          {has && l && (mfNo ? <div className="fxp-say" role="status" data-mf-refused=""><span>{mfNo}</span></div> : <>
            {!l.remove && <div className="fxp-say" data-v1-fix-auto="" data-v1-fix-unseen={unseen.length} data-v1-fix-gaps={gaps}>
              {busy ? null : ask ? <><b>Which thing do you mean?</b><span>{l.full.draw ? "Draw a loop around it." : "Rub out the rest of it, or draw a loop around it."}</span></>
                : waiting ? <Progress stage={findCount || counted ? "track" : "learn"} n={findCount} />
                : l.own ? <><b>Slide through the frames</b><span>Drag the blue outline where it goes. I do the frames in between.</span></>
                : place ? <><b>Found it</b><span>Blue is where it goes. Wrong on a frame? Slide there and drag it.</span></>
                : l.show && byHand ? <><b>Where does it go?</b><span>Slide to another frame and drag it there. A few frames are enough.</span></>
                : lost ? <><b>I lost {them} on {lost} {lost === 1 ? "frame" : "frames"}</b><span>Show me, or press the blue button and {lost === 1 ? "that one stays" : "those stay"} as {lost === 1 ? "it is" : "they are"}.</span></>
                : unseen.length + gaps ? <><b>{added ? "It goes along" : `Found ${them}`} on {on} frames</b><span>The other frames stay as they are.</span></>
                : <b>{added ? (onScene ? "It stays in its place on every frame" : "It goes along on every frame") : `Found ${them} on every frame`}</b>}
            </div>}
            {!busy && live && !waiting && holes.length > 0 && <button type="button" data-v1-fix-goto="" disabled={off} onClick={() => { setFixes(true); go(holes.find((f) => f > lookAt) ?? holes[0]); }}>Show me where</button>}
            {!busy && live && byHand && walk}
          </>)}
          {has && l?.remove && <div className="fxp-step" data-done=""><i>✓</i><div><b>{l.tint ? "I color the whole thing" : "I take it off and blend it in"}</b><span data-v1-fix-auto="">{l.tint ? "On every frame you chose, in the shape it has there." : "On every frame you chose, in the shape it has there. Your scribble goes away too."}</span>
              {!l.cover?.recolor.mask && <div className="fxp-set"><span>How much counts as the thing</span><div className="fxp-row">{(["Exact", "Normal", "Wide"] as const).map((name, k) => <button key={name} type="button" disabled={off} aria-pressed={opt.reach === k} onClick={() => setOpt((was) => ({ ...was, reach: k as 0 | 1 | 2 }))}>{name}</button>)}</div></div>}
              {l.tint ? <label className="fxp-check"><input type="checkbox" checked={opt.shade} disabled={off} onChange={(e) => setOpt((was) => ({ ...was, shade: e.target.checked }))} /><span>Keep its light and dark</span></label>
                : !l.cover?.recolor.mask && <div className="fxp-set"><span>Clean-up around it</span><div className="fxp-row">{(["Tight", "Normal", "Wide"] as const).map((name, k) => <button key={name} type="button" disabled={off} aria-pressed={opt.ring === k} onClick={() => setOpt((was) => ({ ...was, ring: k as 0 | 1 | 2 }))}>{name}</button>)}</div></div>}
            </div></div>}
          {has && putting !== null && <Progress stage="edit" n={putCount} />}
          {ask && !busy && !mfNo && drawAround("Draw around it")}
          {has && l && !ask && !mfNo && putting === null && <button type="button" data-hover="bright" className="fxb-primary fxp-go" data-v1-fix-range-go="" data-queued={queued ? "" : undefined} disabled={off || (sp[0] === sp[1] && !l.remove) || (!waiting && !l.own && !l.remove && live && unseen.length >= sp[1] - sp[0])}
            onClick={() => { if (waiting) { setQueuedFor(queued ? null : wantOf(l)); return; } const hand = !(autoWay && !follow && !l.own); setFollow(false); void sameOnMore(sp, hand); }}>
            {busy ? "Working…" : queued ? "OK! It finishes by itself" : l.remove ? (sp[0] === sp[1] ? `${l.tint ? "Color" : "Remove"} it on frame ${sp[0] + 1}` : `${l.tint ? "Color" : "Remove"} it on frames ${sp[0] + 1}–${sp[1] + 1}`)
              : !waiting && live && !l.own && unseen.length >= sp[1] - sp[0] ? "First show me another frame" : waiting || l.own || on === l.count ? `${verb} on every frame` : `${verb} on ${Math.max(1, on)} ${on <= 1 ? "frame" : "frames"}`}</button>}
          {has && l && !busy && !mfNo && !ask && !waiting && !l.own && !l.remove && !place && live && <>
            <button type="button" className="fxp-quiet fxp-notright" data-mf-notright="" aria-expanded={openFixes} onClick={() => setFixes(!openFixes)}><i aria-hidden="true">›</i>Not right?</button>
            {openFixes && <div className="fxp-fixes">
              {!byHand && <div className="fxp-fix"><span>Look at the frames</span>{walk}</div>}
              {l.smart && !added && <div className="fxp-fix"><span>It&apos;s the wrong thing</span>{drawAround("Draw around the right thing")}</div>}
              {l.smart && !added && metaPick && metaPick.levels.length > 1 && <div className="fxp-fix"><span>Too much or too little</span><div className="fxp-row" role="group" aria-label="How much of it?">
                <button type="button" data-v1-fix-smaller="" disabled={off || finding || metaPick.level <= 0} onClick={() => chooseMeta({ level: metaPick.level - 1 })}>Smaller</button>
                <button type="button" data-v1-fix-bigger="" disabled={off || finding || metaPick.level >= metaPick.levels.length - 1} onClick={() => chooseMeta({ level: metaPick.level + 1 })}>Bigger</button>
              </div></div>}
              {l.smart && !added && metaPick && (metaPick.follows !== metaPick.level || metaPick.canPart) && <div className="fxp-fix"><div className="fxp-row fxp-kind" role="group" aria-label="Only what you painted?">
                <button type="button" data-v1-fix-part="" aria-pressed={metaPick.choice.part} disabled={off || finding} onClick={() => { if (!metaPick.choice.part) chooseMeta({ part: true }); }}>Only what I {l.full.draw ? "painted" : "rubbed"}</button>
                <button type="button" data-v1-fix-whole="" aria-pressed={!metaPick.choice.part} disabled={off || finding} onClick={() => { if (metaPick.choice.part) chooseMeta({ part: false }); }}>The whole thing</button>
              </div></div>}
              {l.smart && !added && metaPick && <label className="fxp-check" data-v1-fix-behind=""><input type="checkbox" checked={metaPick.choice.behind} disabled={off || finding} onChange={(e) => chooseMeta({ behind: e.target.checked })} /><span>Keep what&apos;s in front of it</span></label>}
              {l.show && l.full.draw && onScene !== null && <div className="fxp-fix"><span>My drawing should</span><div className="fxp-row fxp-kind" data-v1-fix-where="" role="group" aria-label="What does your drawing go with?">
                {(["him", "scenery"] as const).map((w) => <button key={w} type="button" aria-pressed={(w === "scenery") === onScene} disabled={off || finding} onClick={() => { const now = last.current; if (!now || (w === "scenery") === onScene) return; whereRef.current = { frame: now.frame, where: w }; keysRef.current = new Set(); loopBox.current = {}; setMoves({}); rideRef.current(now); }}>{w === "him" ? "Move along" : "Stay in place"}</button>)}
              </div></div>}
              {l.show && !byHand && <div className="fxp-fix"><span>Wrong place on a frame? Slide there and drag it.</span></div>}
              <div className="fxp-fix" data-v1-fix-kind=""><span>I meant something else</span>
                <button type="button" disabled={off} onClick={() => { if (added) findInstead(); else setMyself(); }}>{added ? (l.full.draw ? "Color the whole thing" : "Erase the whole thing") : l.full.draw ? "Add my drawing, as I drew it" : "Just this hole"}</button></div>
            </div>}
          </>}
          {has && l?.remove && !busy && <button type="button" className="fxp-quiet fxp-cancel" onClick={stopRemove}>Cancel</button>}
          {!has && busy && (putting !== null ? <Progress stage="edit" n={putCount} /> : <div className="fxp-next" role="status"><i className="fxb-spin" aria-hidden="true" /> {busy}</div>)}
          {done && !busy && <div className="fxp-done" role="status"><span>{done.text}</span>
            {done.undo && <button type="button" className="fxb-primary" data-hover="bright" data-mf-play="" onClick={() => { bridge().goToFrame(0); window.setTimeout(() => document.querySelector<HTMLElement>('[data-tour="play"]')?.click(), 60); }}>Play it</button>}
            {done.undo && <button type="button" data-v1-fix-undo="" onClick={() => {
              const own = done.own; setDone(null);
              if (own) { bridge().undoOnce?.(); ownBefore.current = null; say("Taken back."); return; }
              const ap = applied.current, c = controller();
              // (Dec 2) the same as the app's own Undo arrow; only when that did not take it back, the version is put back as before
              if (ap && c?.current.snapshot?.current === ap.version && bridge().undoOnce) { bridge().undoOnce?.(); window.setTimeout(() => { if (applied.current === ap && c.current.snapshot?.current === ap.version && c.canFix()) { kept.current = null; void c.step("undo").then(() => say("Taken back.")); } }, 6000); return; }
              kept.current = null; void controller()?.step("undo").then(() => say("Taken back."));
            }}>Undo</button>}</div>}
        </div>;
      })(), panelHost)}
      {mode && panelHost && foldTool && createPortal(<button type="button" className="fxp-tool" data-mf-tool="" aria-expanded={toolMore} onClick={() => setToolMore(!toolMore)}><i aria-hidden="true">›</i>{tool === "eraser" ? "Eraser size" : tool === "select" ? "Canvas settings" : tool === "fill" ? "Fill settings" : "Pencil settings"}</button>, panelHost)}
      {busy && !inPanel && <div className="fxb-card fxb-busy" role="status" style={low}><i className="fxb-spin" aria-hidden="true" />{busy}</div>}
      {done && !inPanel && !showBarNow && !busy && !quiet && !range && <div className="fxb-card fxb-done" role="status" style={low} data-v1-fix-done="">
        <span>{done.text}</span>
        {done.undo && <button type="button" data-v1-fix-undo="" onClick={() => {
          const own = done.own; setDone(null);
          if (own) { bridge().undoOnce?.(); ownBefore.current = null; say("Taken back."); return; }
          const ap = applied.current, c = controller();
              // (Dec 2) the same as the app's own Undo arrow; only when that did not take it back, the version is put back as before
              if (ap && c?.current.snapshot?.current === ap.version && bridge().undoOnce) { bridge().undoOnce?.(); window.setTimeout(() => { if (applied.current === ap && c.current.snapshot?.current === ap.version && c.canFix()) { kept.current = null; void c.step("undo").then(() => say("Taken back.")); } }, 6000); return; }
              kept.current = null; void controller()?.step("undo").then(() => say("Taken back."));
        }}>Undo</button>}
        <button type="button" className="fxb-x" aria-label="Close" onClick={() => setDone(null)}>×</button>
      </div>}
    </div>,
    document.body,
  );
}

// Multi-Frame's own picture: frames stacked one behind the other, and a spark on the front one (one change, many frames)
function FixIcon({ size = 18 }: { size?: number }) {
  return <MultiFrameIcon size={size} className="fxb-icon" />;
}

// ---- the small moving picture in the teaching card (drawn here: no video file): he swings nunchucks; for a few frames an EXTRA third
// handle is there (ringed, so you notice it); the eraser erases it; the line under it says what the app does with the fix
function FixDemo() {
  return (
    <svg className="fxd" viewBox="0 0 320 172" role="img" aria-label="A stick figure swings nunchucks. An extra third handle appears on a few frames. The eraser erases it, frame by frame, and the AI keeps the fix.">
      <circle className="fxd-head" cx="150" cy="34" r="11" />
      <line x1="150" y1="45" x2="150" y2="88" /><line x1="150" y1="88" x2="135" y2="116" /><line x1="150" y1="88" x2="165" y2="116" />
      <line x1="150" y1="58" x2="128" y2="78" /><line x1="150" y1="58" x2="182" y2="58" />
      <g className="fxd-swing">
        <line x1="182" y1="58" x2="200" y2="49" /><line className="fxd-chain" x1="202" y1="48" x2="211" y2="43.5" /><line x1="213" y1="42.5" x2="231" y2="33.5" />
        <line className="fxd-extra" x1="207" y1="49" x2="226" y2="61" />
        <circle className="fxd-ring" cx="217" cy="55" r="17" />
      </g>
      <circle className="fxd-rubber" cx="217" cy="55" r="10" />
      <g>{Array.from({ length: 14 }, (_, i) => <rect key={i} className={`fxd-cell${i >= 4 && i <= 8 ? " fxd-cell-on" : ""}`} x={22 + i * 20} y="156" width="16" height="10" rx="2" />)}
        {[4, 5, 6, 7, 8].map((i) => <circle key={i} className="fxd-dot" cx={30 + i * 20} cy="161" r="2.6" />)}</g>
      <g className="fxd-said"><rect x="62" y="124" width="196" height="24" rx="8" /><text x="74" y="139.5">Frame 6 changed. <tspan className="fxd-yes">The AI knows.</tspan></text></g>
    </svg>
  );
}

// The app's own look (the gray cards + the blue accent: --da-* tokens, with fallbacks).
const FIX_CSS = `
/* the loading card: the AI animator's own card (V1AnimatorThread .v1-card), its words and its bar */
.fxg { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; padding: 12px; border-radius: 12px; background: var(--da-page, #111113); border: 1px solid var(--da-line, #2c2c32); }
.fxg > b { font: 600 13px/1.3 var(--font-sans, system-ui, sans-serif); color: var(--da-text, #f5f5f6); }
.fxg > span { font-size: 12px; color: var(--da-muted, #a3a3ab); }
/* (Dec 12, Arthur: "make the working gradient color the same as the AI animator's") the step's own gray (.fxp-step span) lay over the
   words and hid the light that runs across them: here they keep the AI animator's own dim white and size (diamondAssistant .activityLabel) */
.fxg.fxg > b > span { color: rgba(255, 255, 255, .42); font-size: 12px; }
.fxb-coach, .fxb-card { position: fixed; z-index: 70; box-sizing: border-box; font: 13px/1.4 var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif); color: var(--da-text, #f5f5f6); background: var(--da-panel, #1a1a1e); border: 1px solid var(--da-line, #2c2c32); box-shadow: var(--da-pop-shadow, 0 8px 28px rgba(0,0,0,.45)); border-radius: 14px; }
.fxb-coach { width: min(360px, calc(100vw - 24px)); display: flex; flex-direction: column; gap: 8px; padding: 12px; border-color: var(--da-accent, #0066ff); }
.fxb-coach strong { font-size: 14px; display: flex; align-items: center; gap: 8px; } .fxb-coach .fxb-actions { justify-content: flex-end; } .fxb-coach span { color: var(--da-muted, #a3a3ab); font-size: 12px; }
.fxb-coach ol { margin: 0; padding: 0; list-style: none; counter-reset: fxb; display: flex; flex-direction: column; gap: 6px; } .fxb-coach b { color: #fff; font-weight: 700; }
.fxb-coach li { counter-increment: fxb; display: grid; grid-template-columns: 20px 1fr; gap: 8px; align-items: start; }
.fxb-coach li::before { content: counter(fxb); width: 20px; height: 20px; border-radius: 50%; background: var(--da-accent, #0066ff); color: #fff; font-size: 12px; font-weight: 700; display: grid; place-items: center; }
.fxb-coach .fxb-primary { align-self: flex-end; }
.fxb-step { gap: 6px; } .fxb-step strong { justify-content: flex-start; } .fxb-step .fxb-step-x { margin-left: auto; } .fxb-step div { color: var(--da-text, #f5f5f6); }
.fxb-card { transform: translate(-50%, -100%); width: max-content; max-width: min(94vw, 620px); display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 12px 10px 14px; border-color: var(--da-accent, #0066ff); }
.fxb-words { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1 1 220px; } .fxb-words strong { font-size: 14px; display: flex; align-items: center; gap: 8px; white-space: normal; } .fxb-words span { color: var(--da-muted, #a3a3ab); font-size: 12px; }
.fxb-actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; flex: none; } .fxb-card button { white-space: nowrap; }
.fxb-ready { flex: 1 1 300px; } .fxb-ready strong { white-space: normal; }
.fxb-range { flex-direction: column; align-items: stretch; width: min(94vw, 560px); gap: 10px; } .fxb-range .fxb-words { flex: none; }
.fxb-grab { cursor: grab; touch-action: none; user-select: none; } .fxb-grab:active { cursor: grabbing; }
.fxb-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.fxb-step { display: flex; align-items: center; gap: 8px; } .fxb-step input { flex: 1 1 auto; min-width: 60px; accent-color: var(--da-accent, #0066ff); } .fxb-card .fxb-step button { min-height: 30px; padding: 3px 12px; white-space: nowrap; }
.fxb-slide { display: flex; flex-direction: column; gap: 4px; color: var(--da-muted, #a3a3ab); } .fxb-slide b { color: var(--da-text, #f5f5f6); }
.fxb-spot { position: fixed; z-index: 69; box-sizing: border-box; border: none; background: none; box-shadow: none; touch-action: none; transform-origin: 50% 50%; }
.fxb-spot:not([data-home]) { transition: left .14s ease-out, top .14s ease-out, width .14s ease-out, height .14s ease-out, transform .14s ease-out; }
.fxb-spot[data-home] { pointer-events: none; }
.fxp-which { margin: 2px 0 -2px; font-size: 12px; font-weight: 600; opacity: .8; }
.fxb-fix { position: fixed; z-index: 68; display: inline-flex; align-items: center; gap: 8px; min-height: 42px; padding: 7px 10px 7px 12px; border-radius: 999px; border: 1.5px solid var(--da-accent, #0066ff); background: var(--da-panel, #1a1a1e); color: var(--da-text, #f5f5f6); font: 700 14px/1 var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif); cursor: pointer; box-shadow: 0 1px 4px rgba(0,0,0,.28); transition: background .12s, border-color .12s, box-shadow .12s; }
.fxb-fix .fxb-icon { color: var(--da-link, #4d94ff); } .fxb-fix:hover { background: var(--da-hover, #3a3a41); }
.fxb-state { font-style: normal; font-size: 11px; font-weight: 800; letter-spacing: .04em; padding: 5px 9px; border-radius: 999px; background: var(--da-line, #2c2c32); color: var(--da-muted, #a3a3ab); }
.fxb-fix[data-on] { --mf-spark: #0066ff; background: var(--da-accent, #0066ff); color: #fff; } .fxb-fix[data-on] .fxb-icon { color: #fff; } .fxb-fix[data-on]:hover { background: var(--da-accent-hover, #1f7aff); } .fxb-fix[data-on] .fxb-state { background: #fff; color: var(--da-accent, #0066ff); }
.fxb-icon { flex: none; } .fxb-words strong .fxb-icon { color: var(--da-link, #4d94ff); }
.fxb-check { display: flex; flex-direction: column; gap: 4px; padding: 8px 10px; border-radius: 10px; background: rgba(0, 102, 255, .08); border: 1px solid rgba(0, 102, 255, .35); } .fxb-check strong { font-size: 13px; } .fxb-check > span { color: var(--da-muted, #a3a3ab); font-size: 12px; } .fxb-check b { color: var(--da-text, #f5f5f6); }
.fxb-placed { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: var(--da-muted, #a3a3ab); font-size: 12px; } .fxb-card .fxb-placed button { min-height: 26px; padding: 2px 10px; font-size: 12px; }
.fxb-words span b { color: var(--da-text, #f5f5f6); font-weight: 700; }
.fxb-slide input { width: 100%; accent-color: var(--da-accent, #0066ff); min-height: 28px; }
.fxb-card button, .fxb-coach button { min-height: 34px; padding: 5px 14px; border-radius: 10px; border: 1px solid var(--da-border, #2c2c32); background: var(--da-card-fill, #1a1a1e); color: var(--da-text, #f5f5f6); font: inherit; font-weight: 600; cursor: pointer; transition: background .12s, border-color .12s; }
.fxb-card button:hover:not(:disabled), .fxb-coach button:hover { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; box-shadow: var(--da-glow-hover, inset 0 1px 0 rgba(255, 255, 255, .09), 0 0 16px rgba(255, 255, 255, .05)); }
.fxb-card button:disabled { opacity: .5; cursor: default; }
.fxb-quick { display: flex; gap: 8px; flex-wrap: wrap; width: 100%; } .fxb-card .fxb-quick button { flex: 1 1 110px; display: flex; flex-direction: column; align-items: flex-start; gap: 1px; min-height: 46px; padding: 6px 12px; text-align: left; } .fxb-quick b { font-size: 13px; font-weight: 700; } .fxb-quick small { font-size: 11px; font-weight: 500; color: var(--da-muted, #a3a3ab); }
.fxb-card .fxb-quick button[aria-pressed="true"] { border-color: var(--da-accent, #0066ff); background: rgba(0, 102, 255, .14); box-shadow: inset 0 0 0 1px var(--da-accent, #0066ff); }
.fxb-card .fxb-primary, .fxb-coach .fxb-primary { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); color: #fff; box-shadow: var(--da-glow-primary, none); }
.fxb-card .fxb-primary:hover:not(:disabled), .fxb-coach .fxb-primary:hover { background: var(--da-accent-hover, #1f7aff); border-color: var(--da-accent-hover, #1f7aff); box-shadow: none; }
.fxb-busy, .fxb-done { border-color: var(--da-line, #2c2c32); gap: 10px; padding: 8px 12px 8px 14px; flex-wrap: nowrap; }
.fxb-spin { position: relative; display: inline-block; vertical-align: middle; flex: none; width: 40px; height: 5px; border-radius: 999px; overflow: hidden; background: var(--da-line, #2c2c32); }
.fxb-spin::after { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 35%; border-radius: inherit; background: var(--da-accent, #0066ff); animation: fxb-glide 1.8s ease-in-out infinite; }
.fxb-ok { flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--da-accent, #0066ff); position: relative; }
.fxb-ok::after { content: ""; position: absolute; left: 4.5px; top: 2px; width: 3.5px; height: 7px; border: solid #fff; border-width: 0 2px 2px 0; transform: rotate(45deg); }
.fxb-done button { min-height: 30px; padding: 3px 12px; border-color: var(--da-accent, #0066ff); background: transparent; color: var(--da-link, #4d94ff); }
.fxb-done button:hover { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); color: #fff; }
.fxb-card .fxb-x { border-color: transparent; background: transparent; color: var(--da-muted, #a3a3ab); padding: 3px 8px; font-size: 16px; line-height: 1; min-height: 30px; min-width: 30px; border-radius: 8px; }
.fxb-card .fxb-x:hover:not(:disabled) { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; box-shadow: var(--da-glow-hover, inset 0 1px 0 rgba(255, 255, 255, .09), 0 0 16px rgba(255, 255, 255, .05)), 0 0 14px rgba(255, 255, 255, .12); }
@keyframes fxb-glide { from { left: -35%; } to { left: 100%; } }
/* THE MULTI-FRAME PANEL (top of the Properties panel): the app's own gray card, its own blue, its own buttons */
.workspace-properties-scroll:not([data-workspace-right-panel-content="properties"]) > [data-multi-frame-panel] { display: none !important; }
.workspace-properties-scroll[data-workspace-right-panel-content="properties"] > [data-multi-frame-panel][data-fold] ~ * { display: none !important; }
.fxp-tool { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; margin: 0 0 10px; padding: 2px 8px !important; border: 0 !important; border-radius: 8px; background: transparent !important; color: var(--da-muted, #a3a3ab) !important; font: 600 12px/1.3 var(--font-sans, system-ui, sans-serif); cursor: pointer; } .fxp-tool:hover { color: #fff !important; } .fxp-tool i { font-style: normal; transition: transform .12s; } .fxp-tool[aria-expanded="true"] i { transform: rotate(90deg); }
.fxp { box-sizing: border-box; margin: 0 0 14px; padding: 12px; display: flex; flex-direction: column; gap: 10px; border-radius: 12px; border: 1px solid var(--da-line, #2c2c32); background: var(--da-panel, #1a1a1e); color: var(--da-text, #f5f5f6); font: 13px/1.4 var(--font-sans, system-ui, -apple-system, "Segoe UI", sans-serif); }
.fxp-left { margin: -6px 0 0 28px; color: var(--da-muted, #a3a3ab); font-size: 12px; }
.fxp-head { display: flex; align-items: center; gap: 8px; } .fxp-head strong { font-size: 15px; flex: 1 1 auto; } .fxp-head .fxb-icon { color: var(--da-link, #4d94ff); }
.fxp-step { display: grid; grid-template-columns: 22px 1fr; gap: 10px; align-items: start; } .fxp-step > div { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.fxp-step > i { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font-style: normal; font-size: 12px; font-weight: 700; background: var(--da-line, #2c2c32); color: var(--da-muted, #a3a3ab); }
.fxp-step[data-now] > i, .fxp-step[data-done] > i { background: var(--da-accent, #0066ff); color: #fff; }
.fxp-step b { font-size: 13px; font-weight: 700; } .fxp-step span { color: var(--da-muted, #a3a3ab); font-size: 12px; } .fxp-step span b { color: var(--da-text, #f5f5f6); font-size: 12px; }
.fxp-step[data-off] { opacity: .45; }
.fxp-row { display: flex; gap: 6px; flex-wrap: wrap; }
.fxp-two { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .fxp-two .fxb-slide { min-width: 0; }
.fxp-hint { display: block; margin-top: 6px; color: var(--da-muted, #a3a3ab); font-size: 11.5px; }
.fxp-next { margin-left: 32px; color: var(--da-muted, #a3a3ab); font-size: 12px; }
.fxp button { min-height: 32px; padding: 4px 12px; border-radius: 10px; border: 1px solid var(--da-border, #2c2c32); background: var(--da-card-fill, #1a1a1e); color: var(--da-text, #f5f5f6); font: inherit; font-weight: 600; cursor: pointer; white-space: nowrap; transition: background .12s, border-color .12s, box-shadow .12s; }
/* (Arthur, Nov 28 19:04: "inconsistent with button colors, hover") ONE look for every button in this panel: the app's own panel
   button (dark, grey outline), the app's own hover (lighter grey, white text), one blue main button, blue = chosen. */
.fxp.fxp.fxp button:hover:not(:disabled):not(.fxb-primary):not([aria-pressed="true"]) { background: var(--da-hover, #3a3a41) !important; border-color: var(--da-hover, #3a3a41) !important; color: #fff !important; box-shadow: var(--da-glow-hover, inset 0 1px 0 rgba(255, 255, 255, .09), 0 0 16px rgba(255, 255, 255, .05)) !important; }
.fxp.fxp.fxp button:hover:not(:disabled):not(.fxb-primary):not([aria-pressed="true"]) small { color: #fff; }
.fxp.fxp.fxp button:focus-visible { outline: 2px solid var(--da-link, #4d94ff); outline-offset: 2px; }
.fxp button:disabled { opacity: .5; cursor: default; }
.fxp .fxp-row button { flex: 1 1 auto; } .fxp .fxp-row button[aria-pressed="true"] { border-color: var(--da-accent, #0066ff); background: rgba(0, 102, 255, .16); color: #fff; }
/* (the panel sits inside the Properties panel, whose own rules paint every button gray: the main button keeps the app's blue) */
.fxp.fxp button.fxb-primary.fxb-primary { background: var(--da-accent, #0066ff) !important; border-color: var(--da-accent, #0066ff) !important; color: #fff !important; box-shadow: var(--da-glow-primary, none); }
.fxp.fxp button.fxb-primary.fxb-primary:hover:not(:disabled) { background: var(--da-accent-hover, #1f7aff) !important; border-color: var(--da-accent-hover, #1f7aff) !important; box-shadow: none !important; }
.fxp.fxp .fxp-row button[aria-pressed="true"] { border-color: var(--da-accent, #0066ff) !important; background: rgba(0, 102, 255, .16) !important; color: #fff !important; }
.fxp .fxp-go { min-height: 40px; font-size: 14px; white-space: normal; }
.fxp-say { display: flex; flex-direction: column; gap: 3px; } .fxp-say b { font-size: 14px; font-weight: 700; } .fxp-say span { color: var(--da-muted, #a3a3ab); font-size: 12px; }
.fxp-pick { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.fxp.fxp .fxp-pick button { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; font-size: 14px; }
.fxp-now { font-size: 14px; font-weight: 600; }
.fxp-colors { display: flex; flex-wrap: wrap; gap: 6px; }
.fxp.fxp.fxp .fxp-colors button, .fxp-anycolor { box-sizing: border-box; flex: none; width: 32px; height: 32px; min-width: 32px; min-height: 32px; padding: 0; border-radius: 50%; border: 1px solid rgba(255, 255, 255, .28) !important; cursor: pointer; }
.fxp.fxp.fxp .fxp-colors button[aria-pressed="true"], .fxp-anycolor[data-on] { box-shadow: 0 0 0 2px var(--da-panel, #1a1a1e), 0 0 0 4px var(--da-accent, #0066ff) !important; }
.fxp-colors button { overflow: hidden; } .fxp-colors button i { display: block; width: 100%; height: 100%; border-radius: 50%; }
.fxp-anycolor { position: relative; display: block; overflow: hidden; background: conic-gradient(#e03131, #f7d000, #2f9e44, #1c7ed6, #9c36b5, #e03131); } .fxp-anycolor input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
.fxp-anycolor:focus-within { outline: 2px solid var(--da-link, #4d94ff); outline-offset: 2px; }
.fxp-fix { display: flex; flex-direction: column; gap: 5px; } .fxp-fix > span { color: var(--da-muted, #a3a3ab); font-size: 12px; } .fxp-fixes { gap: 12px !important; }
.fxp .fxp-done { flex-wrap: wrap; } .fxp .fxp-done > span { flex: 1 1 100%; font-size: 13px; } .fxp .fxp-done button { flex: 1 1 0; }
.fxp.fxp.fxp .fxp-pick button[aria-pressed="true"] { border-color: var(--da-accent, #0066ff) !important; background: var(--da-accent, #0066ff) !important; color: #fff !important; }
.fxp .fxp-notright { align-self: flex-start; margin-top: 2px; } .fxp-notright i { display: inline-block; font-style: normal; transition: transform .12s; margin-right: 6px; } .fxp-notright[aria-expanded="true"] i { transform: rotate(90deg); }
.fxp-fixes { display: flex; flex-direction: column; gap: 6px; padding: 10px; border-radius: 10px; border: 1px solid var(--da-line, #2c2c32); background: var(--da-page, #111113); }
.fxp.fxp .fxp-remove + .fxp-remove { margin-top: 6px; }
.fxp.fxp .fxp-remove { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; margin: 2px 0 0 32px; width: calc(100% - 32px); min-height: 40px; padding: 6px 12px; font-size: 13px; font-weight: 600; text-align: left; cursor: pointer; }
.fxp .fxp-remove small { font-size: 11px; font-weight: 400; color: var(--da-muted, #a3a3ab); }
.fxp .fxp-cancel { display: block; margin: 6px 0 0 32px; }
.fxp.fxp .fxp-find { margin: 2px 0 0; width: 100%; }
.fxp .fxp-ways { flex-direction: column; } .fxp .fxp-ways button { text-align: left; }
.fxp .fxp-frames { margin-left: 32px; } .fxp .fxp-walk { display: flex; align-items: flex-end; gap: 6px; } .fxp .fxp-walk .fxb-slide { flex: 1 1 auto; } .fxp .fxp-walk > button { flex: none; min-width: 34px; min-height: 30px; }
.fxp .fxp-nums label { display: flex; flex-direction: column; gap: 3px; color: var(--da-muted, #a3a3ab); font-size: 12px; } .fxp .fxp-nums input { min-height: 30px; padding: 2px 8px; border-radius: 8px; border: 1px solid var(--da-line, #2c2c32); background: var(--da-page, #111113); color: var(--da-text, #f5f5f6); font-size: 13px; width: 100%; }
.fxp .fxp-nums input:focus { outline: none; border-color: var(--da-accent, #0066ff); box-shadow: 0 0 0 2px rgba(0, 102, 255, .25); }
.fxp .fxp-set { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; } .fxp .fxp-more { margin: 0 0 0 32px; } .fxp .fxp-set > span { color: var(--da-muted, #a3a3ab); font-size: 12px; }
.fxp .fxp-quiet { min-height: 28px; padding: 2px 10px; font-size: 12px; }
.fxp-check { display: flex; align-items: center; gap: 8px; cursor: pointer; } .fxp-check input { width: 16px; height: 16px; accent-color: var(--da-accent, #0066ff); } .fxp-check span { color: var(--da-text, #f5f5f6); font-size: 13px; }
.fxp-done { display: flex; align-items: center; gap: 8px; justify-content: space-between; padding: 8px 10px; border-radius: 10px; background: rgba(0, 102, 255, .1); border: 1px solid rgba(0, 102, 255, .35); font-size: 12px; }
.fxp .fxp-done button { min-height: 28px; padding: 2px 12px; }
/* (the teaching card is a must-read: the app's blue outline, glowing) */
.fxb-coach { box-shadow: var(--da-pop-shadow, 0 8px 28px rgba(0,0,0,.45)), 0 0 0 2px var(--da-accent, #0066ff), 0 0 26px rgba(0, 102, 255, .45); } .fxb-coach button:disabled { opacity: .55; cursor: default; }
.fxd { display: block; width: 100%; height: auto; border-radius: 10px; background: #fff; }
.fxd line { stroke: #111; stroke-width: 5; stroke-linecap: round; fill: none; } .fxd .fxd-head { fill: #111; }
.fxd .fxd-chain { stroke-width: 2.5; stroke-dasharray: 1 5; }
.fxd-swing { transform-origin: 182px 58px; animation: fxd-swing 5s ease-in-out infinite; }
.fxd-extra, .fxd-dot { animation: fxd-extra 5s linear infinite; } .fxd-dot { fill: #0066ff; }
.fxd .fxd-ring { fill: rgba(0,102,255,.10); stroke: rgba(0,102,255,.8); stroke-width: 2; stroke-dasharray: 4 4; animation: fxd-extra 5s linear infinite; }
.fxd .fxd-rubber { fill: rgba(0,102,255,.14); stroke: #0066ff; stroke-width: 2; animation: fxd-rub 5s ease-in-out infinite; }
.fxd .fxd-cell { fill: #e9e9ee; } .fxd .fxd-cell-on { fill: #cfe0ff; }
.fxd-said { animation: fxd-said 5s ease-out infinite; } .fxd-said rect { fill: #1a1a1e; } .fxd-said text { fill: #fff; font: 600 9.5px system-ui, -apple-system, "Segoe UI", sans-serif; } .fxd-said .fxd-yes { fill: #7fb0ff; }
@keyframes fxd-swing { 0% { transform: rotate(-26deg); } 8% { transform: rotate(22deg); } 16% { transform: rotate(-18deg); } 24% { transform: rotate(14deg); } 31%, 62% { transform: rotate(0deg); } 71% { transform: rotate(22deg); } 80% { transform: rotate(-20deg); } 90% { transform: rotate(18deg); } 100% { transform: rotate(-26deg); } }
@keyframes fxd-extra { 0%, 13% { opacity: 0; } 16%, 54% { opacity: 1; } 58%, 100% { opacity: 0; } }
@keyframes fxd-rub { 0%, 30% { opacity: 0; transform: translate(46px, -34px); } 38% { opacity: 1; transform: translate(0, 0); } 43% { transform: translate(9px, 7px); } 48% { transform: translate(-7px, -5px); } 53% { transform: translate(7px, 5px); } 58% { opacity: 1; transform: translate(0, 0); } 66%, 100% { opacity: 0; transform: translate(0, 0); } }
@keyframes fxd-said { 0%, 50% { opacity: 0; transform: translateY(6px); } 56%, 92% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(0); } }
@media (pointer: coarse) { .fxb-card button, .fxb-coach button { min-height: 40px; } }
@media (max-width: 699px) { .fxb-words strong { white-space: normal; } .fxb-card[data-v1-fix-bar] { padding-right: 40px; } .fxb-card[data-v1-fix-bar] .fxb-x { position: absolute; top: 4px; right: 4px; } }
@media (prefers-reduced-motion: reduce) { .fxb-spin::after, .fxd-swing, .fxd-extra, .fxd-dot, .fxd .fxd-ring, .fxd .fxd-rubber, .fxd-said { animation: none; } .fxd .fxd-rubber, .fxd-said { opacity: 0; } }
`;
