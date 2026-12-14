import { createHash } from "node:crypto";
// (Arthur + dad, Nov 27) FIX FRAMES, the save: a person's free fix becomes a NEW VERSION of the animation, in the animator's own
// folder shape - so the AI keeps the fix forever: a later edit links the fixed pictures as its kept pictures, and H3 starts a new
// clip from the fixed picture (kimodo/wan.py reads shapes/sNNNN.png of the version before; nothing there is changed).
//   - the version before is copied as HARD LINKS (the engine's own link_copy: no new disk, byte-identical);
//   - only the fixed pictures get new files (never written in place: the version before shares the bytes, Undo must stay exact);
//   - in a fixed picture only the marked pixels change: every other pixel is the animator's own;
//   - the number of pictures never changes, so the plan, the steps and every timing stay true.
// No engine run, no AI, no credits. Tested with node --test src/lib/ai/v1Animator/v1FixVersion.test.ts
import { followInkPart } from "../../multiFrame/inkPart.ts";
import { applyHere, applyPool, poolWork } from "../../multiFrame/applyPool.ts";
import { eraseBox, fitMove, hairWalls } from "./holeFit.ts";
import { copyFileSync, existsSync, linkSync, lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { followBox } from "../../multiFrame/followLook.ts";
import { linePool } from "../../multiFrame/linePool.ts";
import { applyTracked, isInk, isOnePut, slideStill, type Half, type HalfMask, type Look, type Still } from "../../multiFrame/pieceTrack.ts";
import { underOnOwn } from "../../multiFrame/putThing.ts";
import { behindOn, readCrops, type Behind } from "../../multiFrame/fillBehind.ts";
import { mendBehind, thingColours, onlyThingColours, type Colours } from "../../multiFrame/mendBehind.ts";
import { figureSeed, ownColours, partOfHim, sameMask, sceneryAt, sceneryInTime, strokeFillsInside, type Own, type SceneFrame, type Scenes } from "../../multiFrame/changeMap.ts";
import { jointLook, jointsOf, discsOf, ownShape, paperIn, sceneBehind, type JointLook, type Joints } from "../../multiFrame/hiddenLines.ts";
import { behindPool } from "../../multiFrame/behindPool.ts";
import { clipOn, shapeFrom, snapOn, steady, type Clip, type Shape } from "../../multiFrame/shapeClip.ts";
import { placeWhole, readAhead, addedPose, decidedMask, restoreDrags, trackFromBox, NO_ANSWER } from "../../multiFrame/trackServer.ts";
import { choiceOf, partPossible, pickOf, surfaceField, surfaceLay } from "../../multiFrame/thingTrack.ts";
import { drawByField, drawOn, poseLay } from "../../multiFrame/carry.ts";
import { flightLog } from "../../multiFrame/flightLog.ts";
import { bodyAhead, bodyGuide, cleanOf, necksOf, strokeOnLimb, whatIsThere, whoIsRead } from "../../multiFrame/bodyGuide.ts";
import { headGuide } from "../../multiFrame/headGuide.ts";
import { lookGuide } from "../../multiFrame/lookGuide.ts";
import { sceneGuide, slidesOf } from "../../multiFrame/sceneGuide.ts";
import { smoothPlaces } from "../../multiFrame/placeSmooth.ts";
import { behindOf as cardBehindOf, cardBodyOf, inside, posePlaces, rideMark, samAsk, samPrepare, samProgress, samRun, samTrack } from "../../multiFrame/samTrack.ts";
import { asBodyRide, depthOn, frontDrop, hiddenAt, holdUnder, isBodyRide, rideOn, rideSeen } from "../../multiFrame/rideSeen.ts";
import { bodyBack } from "../../multiFrame/bodyBack.ts";
import { behindHim, isOnScenery, onScenery, type OnScenery } from "../../multiFrame/behindHim.ts";
import { firstThis, keep } from "../../multiFrame/keep.ts";
import { trackOn, type Tracked } from "../../multiFrame/trackServer.ts";
import { areaPixels, fadeShape, followPieces, followShape, growShape, lineDistance, paintArea, piecesPixels, poseOf, removeShape, shapePixels, withOutline, type Piece } from "../../multiFrame/shapeFollow.ts";
import { clearGrey, followGrey, greyBoxAt, greyOthers, greyThing, joinGrey, layGrey, paintGrey, trimGrey, type GreyFound, type GreyPart, type GreyRule } from "../../multiFrame/greyThing.ts";
import { seenCopy, seenOnPage } from "../../multiFrame/seenOnPage.ts";
import { COLOUR_CELLS, colourCell, eraseToMark, thingHue, type FixErase, type FixRecolor, type V1FixOp } from "./v1FixFrames.ts";

export type { V1FixOp } from "./v1FixFrames.ts";

export const V1_FIX_MAX_ERASE = 8;               // marks on one picture
export const V1_FIX_MAX_DRAW_TEXT = 2_000_000;   // characters of one drawn patch (base64)

const whole = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

/** The request's fixes, checked against the animation (how many pictures, how big). A string = what is wrong (nothing is saved). */
/** (Dec 3) a move / size / turn as it comes in: whole, finite and within reason */
const placeOf = (v: unknown): { m: [number, number, number, number]; t: [number, number]; from?: [number, number]; copy?: boolean } | null => {
  const p = v as { m?: unknown; t?: unknown; from?: unknown; copy?: unknown } | null | undefined, ok = (a: unknown, n: number, most: number): a is number[] => Array.isArray(a) && a.length === n && a.every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= most);
  if (!p || typeof p !== "object" || !ok(p.m, 4, 20) || !ok(p.t, 2, 8000) || Math.abs(p.m[0] * p.m[3] - p.m[1] * p.m[2]) < 0.0004) return null;
  return { m: [p.m[0], p.m[1], p.m[2], p.m[3]], t: [p.t[0], p.t[1]], ...(ok(p.from, 2, 8000) ? { from: [p.from[0], p.from[1]] as [number, number] } : {}), ...(p.copy === true ? { copy: true } : {}) };
};
export function readV1FixOps(raw: unknown, total: number, stage: readonly [number, number]): V1FixOp[] | string {
  if (!Array.isArray(raw) || !raw.length) return "There is nothing to fix.";
  if (raw.length > total) return "There are more fixes than pictures.";
  const [W, H] = stage, seen = new Set<number>(), out: V1FixOp[] = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) return "A fix is not readable.";
    const o = item as Record<string, unknown>;
    if (!whole(o.picture) || o.picture < 0 || o.picture >= total || seen.has(o.picture)) return "A fix names a picture that is not in this animation.";
    seen.add(o.picture);
    const op: V1FixOp = { picture: o.picture };
    if (o.tidy === true) op.tidy = true;
    if (whole(o.inkPart) && (o.inkPart as number) < total) op.inkPart = o.inkPart as number;
    if (whole(o.scenery) && (o.scenery as number) >= 0 && (o.scenery as number) < total) op.scenery = o.scenery as number;
    if (o.copyOf !== undefined && o.copyOf !== null) {
      if (!whole(o.copyOf) || o.copyOf < 0 || o.copyOf >= total || o.copyOf === o.picture) return "A fix copies a picture that is not in this animation.";
      op.copyOf = o.copyOf;
    }
    if (o.erase !== undefined && o.erase !== null) {
      if (!Array.isArray(o.erase) || o.erase.length > V1_FIX_MAX_ERASE) return "A fix has too many marks on one picture.";
      op.erase = [];
      for (const e of o.erase as Record<string, unknown>[]) {
        if (typeof e !== "object" || e === null || !whole(e.x) || !whole(e.y) || !whole(e.w) || !whole(e.h) || typeof e.bits !== "string") return "A mark is not readable.";
        if (e.w < 1 || e.h < 1 || e.x < 0 || e.y < 0 || e.x + e.w > W || e.y + e.h > H) return "A mark is outside the picture.";
        const mark = { x: e.x, y: e.y, w: e.w, h: e.h, bits: e.bits };
        if (!eraseToMark(mark)) return "A mark is not readable.";
        op.erase.push(mark);
      }
    }
    if (o.rub !== undefined && o.rub !== null) {
      if (!Array.isArray(o.rub) || o.rub.length > V1_FIX_MAX_ERASE) return "A fix has too many marks on one picture.";
      op.rub = [];
      for (const e of o.rub as Record<string, unknown>[]) {
        if (typeof e !== "object" || e === null || !whole(e.x) || !whole(e.y) || !whole(e.w) || !whole(e.h) || typeof e.bits !== "string") return "A mark is not readable.";
        if (e.w < 1 || e.h < 1 || e.x < 0 || e.y < 0 || e.x + e.w > W || e.y + e.h > H) return "A mark is outside the picture.";
        const mark = { x: e.x, y: e.y, w: e.w, h: e.h, bits: e.bits };
        if (!eraseToMark(mark)) return "A mark is not readable.";
        op.rub.push(mark);
      }
    }
    if (o.draw !== undefined && o.draw !== null) {
      const d = o.draw as Record<string, unknown>;
      if (typeof d !== "object" || !whole(d.x) || !whole(d.y) || d.x < 0 || d.y < 0 || d.x >= W || d.y >= H || typeof d.png !== "string" || !d.png || d.png.length > V1_FIX_MAX_DRAW_TEXT || /[^A-Za-z0-9+/=]/.test(d.png)) return "A drawing is not readable.";
      op.draw = { x: d.x, y: d.y, png: d.png };
    }
    if (o.inkSeed !== undefined && o.inkSeed !== null) {
      const d = o.inkSeed as Record<string, unknown>;
      if (typeof d !== "object" || !whole(d.x) || !whole(d.y) || d.x < 0 || d.y < 0 || d.x >= W || d.y >= H || typeof d.png !== "string" || !d.png || d.png.length > V1_FIX_MAX_DRAW_TEXT || /[^A-Za-z0-9+/=]/.test(d.png)) return "A drawing is not readable.";
      op.inkSeed = { x: d.x, y: d.y, png: d.png };
    }
    if (o.mark !== undefined && o.mark !== null) {
      const d = o.mark as Record<string, unknown>;
      if (typeof d !== "object" || !whole(d.picture) || d.picture < 0 || (d.kind !== "paint" && d.kind !== "rub") || !whole(d.x) || !whole(d.y) || !whole(d.w) || !whole(d.h) || d.x < 0 || d.y < 0 || d.w < 1 || d.h < 1 || d.x + d.w > W || d.y + d.h > H
        || typeof d.bits !== "string" || d.bits.length > V1_FIX_MAX_DRAW_TEXT || /[^A-Za-z0-9+/=]/.test(d.bits) || Buffer.from(d.bits, "base64").length < Math.ceil((d.w * d.h) / 8)) return "A mark is not readable.";
      op.mark = { picture: d.picture, kind: d.kind, x: d.x, y: d.y, w: d.w, h: d.h, bits: d.bits };
    }
    if (o.cover !== undefined && o.cover !== null) {
      const d = o.cover as Record<string, unknown>;
      if (typeof d !== "object" || !whole(d.x) || !whole(d.y) || d.x < 0 || d.y < 0 || d.x >= W || d.y >= H || typeof d.png !== "string" || !d.png || d.png.length > V1_FIX_MAX_DRAW_TEXT || /[^A-Za-z0-9+/=]/.test(d.png)) return "A drawing is not readable.";
      op.cover = { x: d.x, y: d.y, png: d.png };
    }
    if (o.move !== undefined && o.move !== null) {
      const m = o.move as Record<string, unknown>;
      if (typeof m !== "object" || !Number.isInteger(m.dx) || !Number.isInteger(m.dy) || Math.abs(m.dx as number) > W || Math.abs(m.dy as number) > H) return "A fix is moved off the picture.";
      // (Nov 28: a thing that spins or comes closer) rot = turned that many degrees (clockwise), scale = that many times bigger
      const rot = m.rot === undefined ? 0 : Number(m.rot), scale = m.scale === undefined ? 1 : Number(m.scale);
      if (!Number.isFinite(rot) || Math.abs(rot) > 36000 || !Number.isFinite(scale) || scale < 0.05 || scale > 20) return "A fix is turned or sized in a way I can't read.";
      // (Dec 5, Arthur's spinning figure) wide = squashed across, its own way (a hat turning with him): 0.2..1
      const wide = m.wide === undefined ? 1 : Number(m.wide); if (!Number.isFinite(wide) || wide < 0.2 || wide > 1) return "A fix is turned or sized in a way I can't read.";
      const turned = Math.abs(rot) > 0.05 || Math.abs(scale - 1) > 0.002 || wide < 0.995;
      if (m.dx || m.dy || turned) op.move = { dx: m.dx as number, dy: m.dy as number, ...(turned ? { rot, scale, ...(wide < 0.995 ? { wide } : {}) } : {}) };
    }
    if (o.recolor !== undefined && o.recolor !== null) {
      const r = o.recolor as Record<string, unknown>, rgb = (c: unknown) => Array.isArray(c) && c.length === 3 && c.every((v) => whole(v) && v >= 0 && v <= 255);
      const mk = r.mask as Record<string, unknown> | undefined | null;
      if (mk !== undefined && mk !== null && (typeof mk !== "object" || !whole(mk.x) || !whole(mk.y) || !whole(mk.w) || !whole(mk.h) || typeof mk.bits !== "string" || mk.w < 1 || mk.h < 1 || mk.x < 0 || mk.y < 0 || mk.x + mk.w > W || mk.y + mk.h > H || !eraseToMark({ x: mk.x, y: mk.y, w: mk.w, h: mk.h, bits: mk.bits }))) return "A covered thing is not readable.";
      // (a black / grey thing: found by its brightness and thickness - multiFrame/greyThing.ts)
      const g = r.grey as Record<string, unknown> | undefined | null, num = (v: unknown, lo: number, hi: number) => typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
      const gr: GreyRule | null = g && typeof g === "object" && num(g.lo, 0, 255) && num(g.hi, 0, 255) && (g.lo as number) <= (g.hi as number) && num(g.neck, 1, 12) && num(g.ref, 0, 255) && num(g.unit, 1, W * H) && (g.many === undefined || num(g.many, 2, 8)) && (g.fat === undefined || num(g.fat, 3, 2000)) && (g.neck2 === undefined || (num(g.neck2, 1, 12) && num(g.unit2, 1, W * H)))
        ? { lo: g.lo as number, hi: g.hi as number, neck: Math.round(g.neck as number), ref: g.ref as number, unit: Math.round(g.unit as number), ...(g.many !== undefined ? { many: Math.round(g.many as number) } : {}), ...(g.fat !== undefined ? { fat: Math.round(g.fat as number) } : {}), ...(g.neck2 !== undefined ? { neck2: Math.round(g.neck2 as number), unit2: Math.round(g.unit2 as number) } : {}), ...(g.region === true ? { region: true } : {}) } : null;
      if (g !== undefined && g !== null && (!gr || (r.to !== null && !rgb(r.to)))) return "A covered thing is not readable.";
      if (typeof r !== "object" || !Array.isArray(r.from) || (!r.from.length && !mk && !gr && !trackOf(r.track, W, H)) || r.from.length > 64 || !r.from.every((v) => whole(v) && v >= 0 && v < COLOUR_CELLS) || (r.also !== undefined && (!Array.isArray(r.also) || r.also.length > 64 || !r.also.every((v) => whole(v) && v >= 0 && v < COLOUR_CELLS))) || (r.known !== undefined && (!Array.isArray(r.known) || r.known.length > 800 || !r.known.every((v) => whole(v) && v >= 0 && v < COLOUR_CELLS))) || (r.to !== null && !rgb(r.to))
        || !Array.isArray(r.box) || r.box.length !== 4 || !r.box.every(whole) || (r.box[2] as number) < 1 || (r.box[3] as number) < 1
        || !whole(r.max) || r.max < 1 || r.max > W * H || !whole(r.min) || r.min < 1 || r.min > r.max || (r.ring !== undefined && (!whole(r.ring) || r.ring < 0 || r.ring > 16))) return "A covered thing is not readable.";
      const to = r.to as number[] | null;
      const shp = r.shape as Record<string, unknown> | undefined, nums = (v: unknown, max: number, lo: number, hi: number) => Array.isArray(v) && v.length <= max && v.every((n) => typeof n === "number" && Number.isFinite(n) && n >= lo && n <= hi);
      if (shp !== undefined && (typeof shp !== "object" || shp === null || !nums(shp.pts, 8000, -W, W) || (shp.pts as number[]).length < 40 || (shp.pts as number[]).length % 2 || !nums(shp.ept, 8000, -W, W) || (shp.ept as number[]).length % 2 || !nums(shp.lum, 4000, 0, 255) || (shp.lum as number[]).length * 2 !== (shp.pts as number[]).length || !whole(shp.count) || (shp.count as number) < 1)) return "A covered thing is not readable.";
      if (shp && ((shp.area !== undefined && (!nums(shp.area, 8000, -W, W) || (shp.area as number[]).length % 2)) || (shp.cols !== undefined && (!nums(shp.cols, 48, 0, 255) || (shp.cols as number[]).length % 3 || !(shp.cols as number[]).length)) || (shp.outCols !== undefined && (!nums(shp.outCols, 48, 0, 255) || (shp.outCols as number[]).length % 3)) || (shp.mid !== undefined && !nums([shp.mid], 1, 0, 255)) || (shp.areaCount !== undefined && !whole(shp.areaCount)))) return "A covered thing is not readable.";
      op.recolor = { ...(shp ? { shape: { pts: [...(shp.pts as number[])], ept: [...(shp.ept as number[])], lum: [...(shp.lum as number[])], count: shp.count as number, ...(Array.isArray(shp.area) && Array.isArray(shp.cols) ? { area: [...(shp.area as number[])], cols: [...(shp.cols as number[])], ...(Array.isArray(shp.outCols) && shp.outCols.length ? { outCols: [...(shp.outCols as number[])] } : {}), mid: (shp.mid as number) ?? 128, areaCount: (shp.areaCount as number) ?? 1 } : {}), ...(Array.isArray(shp.pieces) && shp.pieces.length <= 12 && (shp.pieces as Record<string, unknown>[]).every((pc) => pc && typeof pc === "object" && nums(pc.pts, 2000, -W, W) && nums(pc.area, 2000, -W, W) && typeof pc.cx === "number" && typeof pc.cy === "number" && whole(pc.count) && whole(pc.areaCount)) ? { pieces: (shp.pieces as Record<string, unknown>[]).map((pc) => ({ pts: [...(pc.pts as number[])], area: [...(pc.area as number[])], cx: pc.cx as number, cy: pc.cy as number, count: pc.count as number, areaCount: pc.areaCount as number })) } : {}) } } : {}), from: [...(r.from as number[])], ...(mk ? { mask: { x: mk.x as number, y: mk.y as number, w: mk.w as number, h: mk.h as number, bits: mk.bits as string } } : {}), ...(Array.isArray(r.also) && r.also.length ? { also: [...(r.also as number[])] } : {}), ...(r.shade === true ? { shade: true } : {}), ...(Array.isArray(r.known) ? { known: [...(r.known as number[])] } : {}), ...(r.lined === true ? { lined: true } : {}), ...(r.part === true && mk ? { part: true } : {}), ...(r.part === true && mk && Array.isArray(r.tone) && r.tone.length === 2 && r.tone.every((v) => typeof v === "number" && v >= 0 && v <= 255) && (r.tone[0] as number) <= (r.tone[1] as number) ? { tone: [r.tone[0] as number, r.tone[1] as number] as [number, number] } : {}), ...(whole(r.ring) ? { ring: r.ring } : {}), ...(gr ? { grey: gr } : {}), ...(trackOf(r.track, W, H) ? { track: trackOf(r.track, W, H)! } : {}),...(placeOf(r.place) ? { place: placeOf(r.place)! } : {}), ...(r.attach === true && trackOf(r.track, W, H) && op.draw ? { attach: true } : {}), ...(shp && typeof r.fade === "number" && r.fade > 0 && r.fade < 1 ? { fade: r.fade } : {}), ...(shp && nums(r.grow, 3, -1, 5) && (r.grow as number[]).length === 3 && (r.grow as number[])[0] >= 0.3 && (r.grow as number[])[0] <= 4 ? { grow: [(r.grow as number[])[0], (r.grow as number[])[1], (r.grow as number[])[2]] as [number, number, number] } : {}), to: to ? [to[0], to[1], to[2]] : null, box: r.box as [number, number, number, number], max: r.max, min: r.min };
    }
    if (op.copyOf === undefined && !op.erase?.length && !op.draw && !op.recolor && !op.inkSeed) return "A fix changes nothing.";
    out.push(op);
  }
  return out;
}

/** A folder copied as hard links (files), like the engine's own link_copy: byte-identical, no new disk. */
export function linkCopy(from: string, to: string) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const a = join(from, entry.name), b = join(to, entry.name);
    if (entry.isSymbolicLink()) symlinkSync(readlinkSync(a), b);
    else if (entry.isDirectory()) linkCopy(a, b);
    else { try { linkSync(a, b); } catch { copyFileSync(a, b); } }
  }
}

/** (Dec 3 night: a duplicated project took 13 times the disk of the original, 324 MB -> 4.2 GB) A PROJECT'S COPY: the painted pictures - never written in place by anyone - are shared with the
 *  original (and among the copy's own versions); everything else is a file of its own. */
export function projectCopy(from: string, to: string, shared = false) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const a = join(from, entry.name), b = join(to, entry.name);
    if (entry.isSymbolicLink()) symlinkSync(readlinkSync(a), b);
    else if (entry.isDirectory()) projectCopy(a, b, shared || entry.name === "layers" || entry.name.endsWith("-layers"));
    else if (shared && entry.name.toLowerCase().endsWith(".png")) { try { linkSync(a, b); } catch { copyFileSync(a, b); } }
    else copyFileSync(a, b);
  }
}

type Raw = { data: Buffer | Uint8Array | Uint8ClampedArray; width: number; height: number };
type Sharp = typeof import("sharp");
const pngNames = (dir: string) => readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".png")).sort();
const pad4 = (n: number) => String(n).padStart(4, "0");

async function readRaw(sharp: Sharp, file: string | Buffer): Promise<Raw> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
/** the picture as it is SEEN on the white page (multiFrame/seenOnPage.ts): what every look at a picture goes by */
const readSeen = async (sharp: Sharp, file: string | Buffer): Promise<Raw> => seenCopy(await readRaw(sharp, file));
/** (Dec 7, Arthur's erased spikes: his legs that crossed IN FRONT of them were rubbed out too) how the thing LOOKS on his picture, at full
 *  size, given to every picture's change with its mask: there a pixel that does not look like the thing is something in front of it. */
const looks = new Map<string, Promise<Look | null>>();
function lookOn(sharp: Sharp, file: string, own: HalfMask | undefined, hm: HalfMask, flip: boolean): Promise<HalfMask> {
  if (!own || flip || process.env.MF_LOOK === "0") return Promise.resolve(hm);
  const key = `${file}|${own.x0},${own.y0},${own.w},${own.h},${own.count}`;
  let p = looks.get(key);
  if (!p) { p = (async () => { const pic = await readRaw(sharp, file), W = pic.width, H = pic.height, G = 24, x0 = Math.max(0, 2 * own.x0 - G), y0 = Math.max(0, 2 * own.y0 - G), x1 = Math.min(W - 1, 2 * (own.x0 + own.w) - 1 + G), y1 = Math.min(H - 1, 2 * (own.y0 + own.h) - 1 + G);   // (and 24 px round it: what stood next to it on his picture)
      if (x1 < x0 || y1 < y0) return null; const w = x1 - x0 + 1, h = y1 - y0 + 1, n = w * h, r = new Uint8Array(n), g = new Uint8Array(n), b = new Uint8Array(n), m = new Uint8Array(n); let cx = 0, cy = 0, c = 0;
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const q = y * w + x, X = x0 + x, Y = y0 + y, i = 4 * (Y * W + X), a = pic.data[i + 3];
        r[q] = Math.round((pic.data[i] * a) / 255 + 255 - a); g[q] = Math.round((pic.data[i + 1] * a) / 255 + 255 - a); b[q] = Math.round((pic.data[i + 2] * a) / 255 + 255 - a);
        const u = (X >> 1) - own.x0, v = (Y >> 1) - own.y0; if (u >= 0 && v >= 0 && u < own.w && v < own.h && own.m[v * own.w + u]) { m[q] = 1; cx += X; cy += Y; c += 1; } }
      if (c < 16) return null; const near = new Uint8Array(n);
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { if (!m[y * w + x]) continue; for (let dy = -3; dy <= 3; dy += 1) for (let dx = -3; dx <= 3; dx += 1) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; } }
      return { x0, y0, w, h, r, g, b, m, near, cx: cx / c, cy: cy / c }; })().catch(() => null); looks.set(key, p); if (looks.size > 8) looks.delete(looks.keys().next().value!); }
  return p.then((look) => (look ? { ...hm, look } : hm));
}
/** (Nov 29 21:45) his change on his frame for the piece map, checked */
function trackOf(v: unknown, W: number, H: number): NonNullable<FixRecolor["track"]> | null {
  if (!v || typeof v !== "object") return null; const t = v as Record<string, unknown>;
  if (![t.own, t.x, t.y, t.w, t.h].every((n) => typeof n === "number" && Number.isInteger(n)) || typeof t.bits !== "string") return null;
  const own = t.own as number, x = t.x as number, y = t.y as number, w = t.w as number, h = t.h as number;
  if (own < 0 || w < 1 || h < 1 || w > W || h > H || x < -W || y < -H || x > W || y > H || t.bits.length > Math.ceil((w * h) / 8 / 3) * 4 + 8 || !/^[A-Za-z0-9+/=]*$/.test(t.bits)) return null;
  // (Dec 6, the one path) his choices ride on the seed: Meta's level (Smaller / Bigger), only what he painted, behind what crosses it
  return { own, x, y, w, h, bits: t.bits, ...(typeof t.level === "number" && Number.isInteger(t.level) && t.level >= 0 && t.level < 32 ? { level: t.level } : {}), ...(typeof t.part === "boolean" ? { part: t.part } : {}), ...(typeof t.behind === "boolean" ? { behind: t.behind } : {}) };
}

/** The fixes put on one picture's pixels (RGBA, not premultiplied). flip = this file is the left-right mirror of the picture the person fixed. */
export function applyFix(pic: Raw, erase: readonly FixErase[], drawn: (Raw & { x: number; y: number }) | null, flip: boolean, move: { dx: number; dy: number; rot?: number; scale?: number; wide?: number } = { dx: 0, dy: 0 }, tidy = false) {
  const { data, width: W, height: H } = pic, { dx: mx, dy: my } = move;
  // (Nov 28 19:20, "erase everything in the box") tidy: the little bits the box's edge cut off the thing (a toe tip sticking out
  // of it) go too. A bit = ink right at the erased place, small next to it, and joined to nothing else.
  let ex0 = Infinity, ey0 = Infinity, ex1 = -Infinity, ey1 = -Infinity;
  const took = (px: number, py: number) => { if (px < ex0) ex0 = px; if (px > ex1) ex1 = px; if (py < ey0) ey0 = py; if (py > ey1) ey1 = py; };
  const sweep = () => {
    if (!tidy || !(ex1 >= ex0)) return;
    const bw = ex1 - ex0 + 1, bh = ey1 - ey0 + 1, pad = Math.round(Math.max(24, 0.35 * Math.max(bw, bh))), most = Math.max(40, Math.round(0.06 * bw * bh));
    const wx0 = Math.max(0, ex0 - pad), wy0 = Math.max(0, ey0 - pad), wx1 = Math.min(W - 1, ex1 + pad), wy1 = Math.min(H - 1, ey1 + pad), ww = wx1 - wx0 + 1, wh = wy1 - wy0 + 1;
    const seen = new Uint8Array(ww * wh), ink = (x: number, y: number) => data[((wy0 + y) * W + wx0 + x) * 4 + 3] > 40;
    for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) {
      if (seen[y * ww + x] || !ink(x, y)) continue;
      // one joined piece of ink: its size, does it run out of the window (= it is part of something bigger), is it at the erased place
      const piece = [y * ww + x]; seen[y * ww + x] = 1; let out = false, near = false;
      for (let k = 0; k < piece.length; k += 1) {
        const q = piece[k], qx = q % ww, qy = (q - qx) / ww, X = wx0 + qx, Y = wy0 + qy;
        if ((qx === 0 && wx0 > 0) || (qy === 0 && wy0 > 0) || (qx === ww - 1 && wx1 < W - 1) || (qy === wh - 1 && wy1 < H - 1)) out = true;
        if (X >= ex0 - 4 && X <= ex1 + 4 && Y >= ey0 - 4 && Y <= ey1 + 4) near = true;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= ww || ny >= wh || seen[ny * ww + nx] || !ink(nx, ny)) continue; seen[ny * ww + nx] = 1; piece.push(ny * ww + nx); }
      }
      if (out || !near || piece.length > most) continue;
      for (const q of piece) { const qx = q % ww, qy = (q - qx) / ww, i = ((wy0 + qy) * W + wx0 + qx) * 4; data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0; }
    }
  };   // (moved = the same fix, that far to the side / down)
  const rot = move.rot ?? 0, scale = move.scale ?? 1, wide = move.wide ?? 1;
  if (Math.abs(rot) > 0.05 || Math.abs(scale - 1) > 0.002 || wide < 0.995) {
    // (Nov 28: the thing spins, or comes closer) the same fix TURNED and SIZED around its own middle, then moved. Every pixel of the
    // place it lands on looks back at the pixel of his fix it comes from (so a turned fix has no holes).
    const marks = erase.map(eraseToMark).filter((m): m is NonNullable<typeof m> => Boolean(m));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of [...marks.map((m) => ({ x: m.x, y: m.y, w: m.w, h: m.h })), ...(drawn ? [{ x: drawn.x, y: drawn.y, w: drawn.width, h: drawn.height }] : [])]) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); }
    if (!(x1 > x0)) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, th = (rot * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
    const half = (Math.hypot(x1 - x0, y1 - y0) / 2) * scale + 2;
    for (let Y = Math.max(0, Math.floor(cy + my - half)); Y <= Math.min(H - 1, Math.ceil(cy + my + half)); Y += 1) for (let X = Math.max(0, Math.floor(cx + mx - half)); X <= Math.min(W - 1, Math.ceil(cx + mx + half)); X += 1) {
      const ux = X + 0.5 - (cx + mx), uy = Y + 0.5 - (cy + my);
      const sx = Math.floor((ux * cos + uy * sin) / (scale * wide) + cx), sy = Math.floor((-ux * sin + uy * cos) / scale + cy);
      const i = (Y * W + (flip ? W - 1 - X : X)) * 4;
      if (marks.some((m) => sx >= m.x && sy >= m.y && sx < m.x + m.w && sy < m.y + m.h && m.m[(sy - m.y) * m.w + (sx - m.x)])) { data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0; took(flip ? W - 1 - X : X, Y); }
      // (Dec 4, Arthur: "if I draw something it is extremely smooth... with Multi-Frame it's a little bit pixelated") turned or sized, each
      // pixel is blended from the FOUR pixels of his drawing round where it comes from (it took the one nearest before: stair steps)
      if (drawn) {
        const fx = (ux * cos + uy * sin) / (scale * wide) + cx - 0.5 - drawn.x, fy = (-ux * sin + uy * cos) / scale + cy - 0.5 - drawn.y;
        if (fx > -1 && fy > -1 && fx < drawn.width && fy < drawn.height) {
          const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy; let pa = 0; const pc = [0, 0, 0];
          for (const [ox, oy, w] of [[0, 0, (1 - tx) * (1 - ty)], [1, 0, tx * (1 - ty)], [0, 1, (1 - tx) * ty], [1, 1, tx * ty]] as const) {
            const X2 = ix + ox, Y2 = iy + oy; if (X2 < 0 || Y2 < 0 || X2 >= drawn.width || Y2 >= drawn.height || w <= 0) continue;
            const q = (Y2 * drawn.width + X2) * 4, al = (drawn.data[q + 3] / 255) * w; pa += al; for (let c = 0; c < 3; c += 1) pc[c] += drawn.data[q + c] * al;
          }
          if (pa > 0.002) { const sa = Math.min(1, pa), da = data[i + 3] / 255, a = sa + da * (1 - sa);
            for (let c = 0; c < 3; c += 1) data[i + c] = Math.round((pc[c] + data[i + c] * da * (1 - sa)) / a);
            data[i + 3] = Math.round(a * 255); }
        }
      }
    }
    sweep();
    return;
  }
  for (const e of erase) {
    const mark = eraseToMark(e); if (!mark) continue;
    for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) {
      if (!mark.m[y * mark.w + x]) continue;
      const px = flip ? W - 1 - (mark.x + x + mx) : mark.x + x + mx, py = mark.y + y + my;
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      const i = (py * W + px) * 4; data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0; took(px, py);
    }
  }
  sweep();
  if (drawn) for (let y = 0; y < drawn.height; y += 1) for (let x = 0; x < drawn.width; x += 1) {
    const s = (y * drawn.width + x) * 4, sa = drawn.data[s + 3] / 255; if (sa <= 0) continue;
    const px = flip ? W - 1 - (drawn.x + x + mx) : drawn.x + x + mx, py = drawn.y + y + my;
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    const i = (py * W + px) * 4, da = data[i + 3] / 255, a = sa + da * (1 - sa);
    for (let c = 0; c < 3; c += 1) data[i + c] = Math.round((drawn.data[s + c] * sa + data[i + c] * da * (1 - sa)) / a);
    data[i + 3] = Math.round(a * 255);
  }
}

/** (Nov 29, his tank: he rubbed the tip off the cannon - a white hole in the smoke on the frames where dust lay over it) A PART
 *  he rubbed out, where it is on this picture: it goes - and when it lay ON something (a door on a wall, the cannon under
 *  smoke: most of its rim touches drawing, not the empty page) the hole is closed with what is around it, from the outside in,
 *  never with the part's own colours or a dark line. A part that stuck out into the empty page just goes. -> pixels taken. */
export function rubPart(pic: Raw, mark: NonNullable<ReturnType<typeof eraseToMark>>, flip: boolean, move: { dx: number; dy: number }, tone?: readonly [number, number] | null): number {
  const { data, width: W, height: H } = pic, ox = mark.x + Math.round(move.dx), oy = mark.y + Math.round(move.dy);
  // (Nov 29, Arthur: "not using my erased thing... he learns from all the pictures") with the thing's own TONE learned from his frame
  // (how light it looks), the thing is taken off by ITS OWN pixels on each picture: those of its tone where he showed it, and on
  // through that tone as far as it goes nearby - a line that bent or moved a little is taken off whole, in the shape it has here.
  const reach = tone ? Math.max(8, Math.round(0.25 * Math.max(mark.w, mark.h))) : 0;
  const pad = 6 + reach, x0 = Math.max(0, ox - pad), y0 = Math.max(0, oy - pad), x1 = Math.min(W, ox + mark.w + pad), y1 = Math.min(H, oy + mark.h + pad), w = x1 - x0, h = y1 - y0;
  if (w < 1 || h < 1) return 0;
  const at = (x: number, y: number) => (y * W + (flip ? W - 1 - x : x)) * 4, st = new Uint8Array(w * h), gone: number[] = [];   // st: 1 = rubbed out, 2 = closed again
  const cells = new Int32Array(COLOUR_CELLS);
  const lightOf = (i: number) => { const a = data[i + 3] / 255; return ((data[i] + data[i + 1] + data[i + 2]) / 3) * a + 255 * (1 - a); };
  const itsTone = (i: number) => tone !== null && tone !== undefined && data[i + 3] > 24 && lightOf(i) >= tone[0] - 24 && lightOf(i) <= tone[1] + 24;
  const take = (X: number, Y: number) => { const q = (Y - y0) * w + (X - x0); if (st[q]) return false; const i = at(X, Y); const c = data[i + 3] > 128 ? colourCell(data, i) : -1; if (c >= 0) cells[c] += 1; st[q] = 1; gone.push(q); return true; };
  for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) {
    if (!mark.m[y * mark.w + x]) continue;
    const X = ox + x, Y = oy + y; if (X < x0 || Y < y0 || X >= x1 || Y >= y1) continue;
    const i = at(X, Y); if (data[i + 3] <= 24) continue;
    if (tone && !itsTone(i)) continue;   // (only the thing: not whatever else his stroke went over)
    take(X, Y);
  }
  if (tone && gone.length) {
    // on through its tone, nearby (8 sides): the rest of the thing as it is on this picture - never much more than he showed
    // (a foot of a black stick figure must not run on into the whole black body)
    const most = Math.round(gone.length * 1.6) + 40;
    for (let k = 0; k < gone.length && gone.length < most; k += 1) {
      const q = gone[k], qx = q % w, qy = (q - qx) / w;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || st[ny * w + nx]) continue; if (itsTone(at(x0 + nx, y0 + ny))) take(x0 + nx, y0 + ny); }
    }
  }
  if (!gone.length) return 0;
  const painted = (X: number, Y: number) => X >= 0 && Y >= 0 && X < W && Y < H && data[at(X, Y) + 3] > 128;
  let inked = 0, bare = 0;
  for (const q of gone) { const qx = q % w, qy = (q - qx) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = qx + dx, ny = qy + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && st[ny * w + nx]) continue;
      if (painted(x0 + qx + dx, y0 + qy + dy) && painted(x0 + qx + 3 * dx, y0 + qy + 3 * dy)) inked += 1; else bare += 1;
    } }
  for (const q of gone) { const qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w); data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0; }
  if (inked < 0.6 * (inked + bare)) {
    // (it stuck out into the empty page: the crumbs his rubbing left of it - a corner of the muzzle outside his stroke, small and
    // joined to nothing else - go with it)
    const reach = Math.round(Math.max(24, 0.35 * Math.max(mark.w, mark.h))), wx0 = Math.max(0, ox - reach), wy0 = Math.max(0, oy - reach), wx1 = Math.min(W, ox + mark.w + reach), wy1 = Math.min(H, oy + mark.h + reach), ww = wx1 - wx0, wh = wy1 - wy0;
    const seenQ = new Uint8Array(ww * wh), ink = (x: number, y: number) => data[at(wx0 + x, wy0 + y) + 3] > 40, most = Math.max(40, Math.round(0.08 * gone.length));
    const rubbed = (X: number, Y: number) => X >= x0 && Y >= y0 && X < x1 && Y < y1 && st[(Y - y0) * w + (X - x0)] === 1;
    for (let y = 0; y < wh; y += 1) for (let x = 0; x < ww; x += 1) {
      if (seenQ[y * ww + x] || !ink(x, y)) continue;
      const piece = [y * ww + x]; seenQ[y * ww + x] = 1; let out = false, near = false;
      for (let k = 0; k < piece.length; k += 1) {
        const q = piece[k], qx = q % ww, qy = (q - qx) / ww;
        if ((qx === 0 && wx0 > 0) || (qy === 0 && wy0 > 0) || (qx === ww - 1 && wx1 < W) || (qy === wh - 1 && wy1 < H)) out = true;
        if (!near) for (let d = -3; d <= 3 && !near; d += 1) if (rubbed(wx0 + qx + d, wy0 + qy) || rubbed(wx0 + qx, wy0 + qy + d)) near = true;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= ww || ny >= wh || seenQ[ny * ww + nx] || !ink(nx, ny)) continue; seenQ[ny * ww + nx] = 1; piece.push(ny * ww + nx); }
      }
      if (out || !near || piece.length > most) continue;
      for (const q of piece) { const qx = q % ww, i = at(wx0 + qx, wy0 + (q - qx) / ww); data[i] = 0; data[i + 1] = 0; data[i + 2] = 0; data[i + 3] = 0; }
    }
    return gone.length;
  }
  // (its own colours: what at least a twelfth of it had)
  const own = new Uint8Array(COLOUR_CELLS); for (let c = 0; c < COLOUR_CELLS; c += 1) if (cells[c] >= gone.length / 12) own[c] = 1;
  // (closed with what lies around the hole, every pixel a blend of ALL of its rim - the nearer a bit of rim, the more of it. So
  // the tones around it run smoothly through the hole, with no seam where two sides meet. Never the part's own colours or a
  // dark line - unless there is nothing else around.)
  let rim: number[] = [];   // x, y, r, g, b of each pixel right outside the hole that is something to go by
  for (let loose = 0; loose < 2 && rim.length < 15; loose += 1) {
    rim = [];
    for (const q of gone) { const qx = q % w, qy = (q - qx) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = qx + dx, ny = qy + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && st[ny * w + nx]) continue;
        const X = x0 + qx + 2 * dx, Y = y0 + qy + 2 * dy; if (!painted(X, Y)) continue;
        const i = at(X, Y);
        if (!loose) { if (data[i] + data[i + 1] + data[i + 2] < 180) continue; const c = colourCell(data, i); if (c >= 0 && own[c]) continue; }
        rim.push(X, Y, data[i], data[i + 1], data[i + 2]);
      } }
  }
  if (rim.length < 5) return gone.length;
  const step = Math.max(1, Math.floor(rim.length / 5 / 120)) * 5;   // (120 bits of rim are plenty)
  for (const q of gone) {
    const qx = q % w, X = x0 + qx, Y = y0 + (q - qx) / w; let r = 0, g = 0, b = 0, sum = 0;
    for (let k = 0; k < rim.length; k += step) { const d2 = (rim[k] - X) ** 2 + (rim[k + 1] - Y) ** 2 + 1, wgt = 1 / (d2 * Math.sqrt(d2)); r += rim[k + 2] * wgt; g += rim[k + 3] * wgt; b += rim[k + 4] * wgt; sum += wgt; }
    const i = at(X, Y); data[i] = Math.round(r / sum); data[i + 1] = Math.round(g / sum); data[i + 2] = Math.round(b / sum); data[i + 3] = 255;
  }
  return gone.length;
}

/** (Nov 28) THE THING HE COVERED UP, taken off this picture's own pixels (see FixRecolor). It is found by the colours only it has,
 *  where it is on this picture (move = how far it went) and right around that; its shape is this picture's own. to = his colour:
 *  the thing gets it. to = null: the thing and what is right around it (its outlines, its soft edge) are closed with the colours
 *  around, from the outside in - the drawing's own edge is never changed and never used as a colour.
 *  -> how many pixels changed (0 = the thing was not found on this picture: nothing changed). */
const shapePts = new WeakMap<object, Float32Array>();
const piecesFound = new WeakMap<object, Map<string, { fp: ReturnType<typeof piecesPixels>; flip: boolean }>>();
/** a quick fingerprint of a picture's pixels (every 97th value) */
function quickHash(d: ArrayLike<number>): string { let a = 0, b = 0; for (let i = 0; i < d.length; i += 97) { a = (a * 31 + d[i]) >>> 0; b = (b + d[i] * (i & 255)) >>> 0; } return `${a.toString(36)}${b.toString(36)}${d.length}`; }
const piecesOf = new WeakMap<object, Piece[]>();
export function applyRecolor(pic: Raw, rc: FixRecolor, flip: boolean, move: { dx: number; dy: number; scale?: number } = { dx: 0, dy: 0 }, note?: { found?: GreyFound }, wide = false, frameKey?: string): number {
  // (a black / grey thing: where it is on this picture, in its own shape - or not there: the picture is left alone)
  if (rc.shape) {
    // (Nov 29 18:10) the thing by its own shape: its lines right where the shape lies on this picture
    const sh = rc.shape, pts = shapePts.get(sh) ?? Float32Array.from(sh.pts); shapePts.set(sh, pts);
    if (sh.pieces?.length && sh.cols) {
      // (a thing that changes shape: each piece placed on its own near where the thing is here, then its colours)
      const pcs = piecesOf.get(sh) ?? sh.pieces.map((pc) => ({ pts: Float32Array.from(pc.pts), area: Float32Array.from(pc.area), cx: pc.cx, cy: pc.cy, count: pc.count, areaCount: pc.areaCount })); piecesOf.set(sh, pcs);
      // (Nov 29 22:35) the same picture again - its other file (the block's painted copy) is the very same pixels: found once
      // (frameKey = which frame this picture is: its other files - the block's copy, H3's shape file - show the thing in the same place,
      // so it is found once a frame; a mirrored file gets it mirrored)
      const key = frameKey ? `${frameKey}|${move.dx},${move.dy}|${pic.width}x${pic.height}` : `${flip ? 1 : 0}|${move.dx},${move.dy}|${pic.width}x${pic.height}|${quickHash(pic.data)}`, memo = piecesFound.get(rc) ?? new Map<string, { fp: ReturnType<typeof piecesPixels>; flip: boolean }>(); piecesFound.set(rc, memo);
      let fp: ReturnType<typeof piecesPixels>; const had = memo.get(key);
      if (had && had.flip === flip) fp = had.fp;
      else if (had && had.fp) { const f0 = had.fp, m = new Uint8Array(f0.w * f0.h); for (let y = 0; y < f0.h; y += 1) for (let x = 0; x < f0.w; x += 1) m[y * f0.w + (f0.w - 1 - x)] = f0.mask[y * f0.w + x]; fp = { ...f0, x0: pic.width - (f0.x0 + f0.w), mask: m, box: [pic.width - (f0.box[0] + f0.box[2]), f0.box[1], f0.box[2], f0.box[3]] }; }
      else if (had) fp = null;
      else { const L = lineDistance(pic, { lo: 0, hi: rc.grey?.hi ?? 110 }); fp = piecesPixels(pic, L, pcs, rc.box, move, sh.cols, sh.outCols); memo.set(key, { fp, flip }); if (memo.size > 12) memo.delete(memo.keys().next().value!); }
      if (!fp || fp.count < rc.min) return 0;
      const foundP: GreyFound = { x0: fp.x0, y0: fp.y0, w: fp.w, h: fp.h, mask: fp.mask, count: fp.count, box: fp.box };
      if (rc.grow) return growShape(pic, withOutline(pic, foundP), rc.grow[0], rc.grow[1], rc.grow[2]);
      if (rc.fade) return fadeShape(pic, withOutline(pic, foundP), rc.fade);
      return rc.to ? paintArea(pic, foundP, rc.to, sh.mid ?? 128) : fadeShape(pic, withOutline(pic, foundP), 1);   // (taken off: closed smoothly from around it - never streaks)
    }
    if (sh.area && sh.cols) {
      // (a coloured thing: its own colours where its area lies here)
      const ap = shapePts.get(sh.area) ?? Float32Array.from(sh.area); shapePts.set(sh.area, ap);
      const gapA = Math.ceil(Math.sqrt(Math.max(1, (sh.areaCount ?? 1) / Math.max(1, ap.length / 2)))) + 2;
      const fa = areaPixels(pic, ap, poseOf(rc.box, move), sh.cols, gapA, sh.outCols);
      if (!fa || fa.count < rc.min || fa.count > rc.max) return 0;
      const foundA: GreyFound = { x0: fa.x0, y0: fa.y0, w: fa.w, h: fa.h, mask: fa.mask, count: fa.count, box: fa.box };
      if (rc.grow) return growShape(pic, withOutline(pic, foundA), rc.grow[0], rc.grow[1], rc.grow[2]);
      if (rc.fade) return fadeShape(pic, withOutline(pic, foundA), rc.fade);
      return rc.to ? paintArea(pic, foundA, rc.to, sh.mid ?? 128) : fadeShape(pic, withOutline(pic, foundA), 1);
    }
    // (taking it off: all of it goes - its lighter parts and shading too, not only its darkest lines)
    const rule = { lo: rc.grey?.lo ?? 0, hi: rc.to ? rc.grey?.hi ?? 150 : 238 }, gap = Math.ceil(Math.max(1, sh.count / Math.max(1, pts.length / 2)) / 2) + 1,   // (the points kept are a sample of its pixels: each covers the stretch to the next)
      px = rc.to ? shapePixels(pic, pts, poseOf(rc.box, move), rule, Math.max(3, gap)) : shapePixels(pic, pts, poseOf(rc.box, move), rule, Math.max(4, gap), undefined, 80);
    if (!px || px.count < rc.min || px.count > rc.max) return 0;
    const found: GreyFound = { x0: px.x0, y0: px.y0, w: px.w, h: px.h, mask: px.mask, count: px.count, box: px.box };
    if (rc.grow) return growShape(pic, found, rc.grow[0], rc.grow[1], rc.grow[2], true);
    if (rc.fade) return fadeShape(pic, found, rc.fade);
    if (!rc.to) return removeShape(pic, found);
    return paintGrey(pic, found, rc.grey ?? { lo: rule.lo, hi: rule.hi, neck: 1, ref: 60, unit: px.count, region: true }, rc.to, flip);
  }
  if (rc.grey) {
    const found = greyThing(pic, greyBoxAt(rc.box, move), rc.grey, flip);
    if (!found || found.count < rc.min || found.count > rc.max) return 0;
    if (note) note.found = { ...found, mask: found.mask.slice() };   // (what was found, as found: painting marks the mask)
    return rc.to ? paintGrey(pic, found, rc.grey, rc.to, flip) : clearGrey(pic, found, flip);
  }
  const { data, width: W, height: H } = pic;
  const bx = rc.box[0] + Math.round(move.dx), by = rc.box[1] + Math.round(move.dy), bw = rc.box[2], bh = rc.box[3], size = Math.max(bw, bh);
  // (how far around its place it is looked for. Not capped: a car that was half off the page on his frame is twice as wide on a
  // later one - cutting the window short left its front unpainted.)
  // (wide = it ran into the edge of that window - a building falling apart spreads far: looked for on the whole picture)
  // (a thing so big that its window is most of the picture anyway is looked for on the whole picture at once - not first on
  // most of it and then again on all of it)
  if (!wide && (bw + 2 * (Math.round(size * 0.6) + 16)) * (bh + 2 * (Math.round(size * 0.6) + 16)) >= 0.4 * W * H) wide = true;
  const pad = wide ? Math.max(W, H) : Math.round(size * 0.6) + 16;
  const x0 = Math.max(0, bx - pad), y0 = Math.max(0, by - pad), x1 = Math.min(W, bx + bw + pad), y1 = Math.min(H, by + bh + pad);
  if (x1 - x0 < 3 || y1 - y0 < 3) return 0;
  const w = x1 - x0, h = y1 - y0, at = (x: number, y: number) => (y * W + (flip ? W - 1 - x : x)) * 4;
  const its = new Uint8Array(COLOUR_CELLS); for (const c of rc.from) its[c] = 1;
  const painted = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && data[at(x, y) + 3] > 128;
  // 1 = has one of the thing's colours, 2 = the thing, 3 = right around it
  // (4 = has a hue it ALSO has. Only where such pixels are together, a few thick: the thin soft edge of an outline is not the thing)
  const st = new Uint8Array(w * h), taken: number[] = [], mark = rc.mask ? eraseToMark(rc.mask) : null;
  if (mark && rc.part && !rc.to) return rubPart(pic, mark, flip, move, rc.tone ?? null);
  if (mark) {
    // (Remove by his scribble: exactly those pixels, moved with the thing - but never the drawing's own outline)
    const ox = mark.x + Math.round(move.dx), oy = mark.y + Math.round(move.dy);
    for (let y = 0; y < mark.h; y += 1) for (let x = 0; x < mark.w; x += 1) {
      if (!mark.m[y * mark.w + x]) continue;
      const X = ox + x, Y = oy + y; if (X < x0 || Y < y0 || X >= x1 || Y >= y1 || !painted(X, Y)) continue;
      if (!(painted(X - 3, Y) && painted(X + 3, Y) && painted(X, Y - 3) && painted(X, Y + 3))) continue;
      const q = (Y - y0) * w + (X - x0); st[q] = 2; taken.push(q);
    }
    if (!taken.length) return 0;
  } else {
  const hue = new Uint8Array(w * h), too = new Uint8Array(COLOUR_CELLS);
  for (const c of rc.also ?? []) too[c] = 1;
  // (the same sum as colourCell, written out here and walked straight along each row: this loop sees every pixel of the window)
  for (let y = 0; y < h; y += 1) {
    let i = at(flip ? x1 - 1 : x0, y0 + y), q = flip ? y * w + w - 1 : y * w; const dq = flip ? -1 : 1;
    for (let x = 0; x < w; x += 1, i += 4, q += dq) {
      if (data[i + 3] <= 128) continue;
      const c = colourCell(data, i);
      if (c >= 0 && (its[c] || too[c])) hue[q] = 1;
    }
  }
  // (how many such pixels are in the 5 x 5 around each one: counted once for the whole window, so a big thing costs no more)
  const W1 = w + 1, sat = new Int32Array(W1 * (h + 1));
  for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { row += hue[y * w + x]; sat[(y + 1) * W1 + x + 1] = sat[y * W1 + x + 1] + row; } }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const q = y * w + x; if (!hue[q]) continue;
    const xa = Math.max(0, x - 2), ya = Math.max(0, y - 2), xb = Math.min(w, x + 3), yb = Math.min(h, y + 3);
    if (sat[yb * W1 + xb] - sat[ya * W1 + xb] - sat[yb * W1 + xa] + sat[ya * W1 + xa] >= 9) st[q] = 1;
  }
  // (Nov 29, his tank: smoke is grey too) A GREY thing that is drawn inside dark outlines: a patch of its grey with no outline
  // around it - a puff of smoke, a shadow - is not it.
  const neutral = rc.from.length > 0 && rc.from.every((c) => c >= 4096);
  const dark = (X: number, Y: number) => { if (X < 0 || Y < 0 || X >= W || Y >= H) return false; const i = at(X, Y); return data[i + 3] > 128 && data[i] + data[i + 1] + data[i + 2] < 270; };
  // (how much of a patch's rim runs along a dark line: line / other, counted on the pixels given)
  const rim = (qs: readonly number[], inside: (n: number) => boolean): [number, number] => {
    let line = 0, other = 0;
    for (const q of qs) { const qx = q % w, qy = (q - qx) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = qx + dx, ny = qy + dy; if (nx >= 0 && ny >= 0 && nx < w && ny < h && inside(ny * w + nx)) continue;
        const X = x0 + qx, Y = y0 + qy; if (X + dx < 0 || Y + dy < 0 || X + dx >= W || Y + dy >= H) continue;   // (the picture's own edge says nothing)
        if (dark(X + dx, Y + dy) || dark(X + 2 * dx, Y + 2 * dy) || dark(X + 3 * dx, Y + 3 * dy) || dark(X + 4 * dx, Y + 4 * dy)) line += 1; else other += 1;
      } }
    return [line, other];
  };
  if (neutral && rc.lined) {
    // (the wall's own speckles - a grey one step lighter or darker inside it - are not its rim)
    const nearIts = new Uint8Array(COLOUR_CELLS); for (const c of rc.from) for (let d = -1; d <= 1; d += 1) if (c + d >= 4096 && c + d < COLOUR_CELLS) nearIts[c + d] = 1;
    const own = (n: number) => { if (st[n] === 1) return true; const nx = n % w, i = at(x0 + nx, y0 + (n - nx) / w); if (data[i + 3] <= 128) return false; const c = colourCell(data, i); return c >= 0 && nearIts[c] === 1; };
    const seenQ = new Uint8Array(w * h);
    for (let s0 = 0; s0 < st.length; s0 += 1) {
      if (st[s0] !== 1 || seenQ[s0]) continue;
      const comp: number[] = [s0]; seenQ[s0] = 1;
      for (let k = 0; k < comp.length; k += 1) { const q = comp[k], qx = q % w, qy = (q - qx) / w; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const n = ny * w + nx; if (st[n] === 1 && !seenQ[n]) { seenQ[n] = 1; comp.push(n); } } }
      const [line, other] = rim(comp, own);
      if (line < 0.4 * (line + other)) for (const q of comp) st[q] = 0;
    }
  }
  // it starts where it should be; when nothing is there, at the nearest such pixel
  const sp = Math.round(size * 0.15) + 6, stack: number[] = [];
  for (let y = Math.max(0, by - sp - y0); y < Math.min(h, by + bh + sp - y0); y += 1) for (let x = Math.max(0, bx - sp - x0); x < Math.min(w, bx + bw + sp - x0); x += 1) if (st[y * w + x] === 1) { st[y * w + x] = 2; stack.push(y * w + x); }
  if (!stack.length) {
    const mx = bx + bw / 2 - x0, my = by + bh / 2 - y0; let best = -1, bd = Infinity;
    for (let q = 0; q < st.length; q += 1) if (st[q] === 1) { const d = ((q % w) - mx) ** 2 + (Math.floor(q / w) - my) ** 2; if (d < bd) { bd = d; best = q; } }
    if (best < 0 && !rc.known) return 0;
    if (best >= 0) { st[best] = 2; stack.push(best); }   // (else: nothing of its own colours here - it may be all under smoke: see NEW SHADES)
  }
  while (stack.length) {
    const q = stack.pop()!; taken.push(q);
    if (taken.length > rc.max) return 0;
    const qx = q % w, qy = (q - qx) / w;
    // (a bit of it a few pixels away still belongs to it: a line of its border runs between its stripes)
    // (a pixel with the thing on all 8 sides only passes it on to those: the reach over a gap - a border line between its stripes -
    // is looked for only from the thing's own EDGE, and there in every direction. A whole car spreads in a fraction of the time.)
    let edgeHere = qx < 1 || qy < 1 || qx >= w - 1 || qy >= h - 1;
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      if (!dx && !dy) continue;
      const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx, v = st[n];
      if (v === 1) { st[n] = 2; stack.push(n); } else if (v === 0) edgeHere = true;
    }
    if (edgeHere) {
      const ya = Math.max(0, qy - 6), yb = Math.min(h - 1, qy + 6), xa = Math.max(0, qx - 6), xb = Math.min(w - 1, qx + 6);
      for (let ny = ya; ny <= yb; ny += 1) for (let n = ny * w + xa, e = ny * w + xb; n <= e; n += 1) if (st[n] === 1) { st[n] = 2; stack.push(n); }
    }
  }
  if (!wide && taken.some((q) => { const qx = q % w, qy = (q - qx) / w; return (qx === 0 && x0 > 0) || (qy === 0 && y0 > 0) || (qx === w - 1 && x1 < W) || (qy === h - 1 && y1 < H); })) return applyRecolor(pic, rc, flip, move, note, true);
  if (taken.length < rc.min && !rc.known) return 0;
  // (Nov 28, his car: green specks stayed inside the red car) small bits INSIDE the thing that the AI painted a touch off - nearly
  // its hue, about its brightness, the thing on most sides of them - belong to it. Never a dark line, never another thing.
  if (taken.length) {
    const nearHue = new Uint8Array(COLOUR_CELLS);
    for (const c of [...rc.from, ...(rc.also ?? [])]) {
      if (c >= 4096) { for (let dv = -1; dv <= 1; dv += 1) { const n = c + dv; if (n >= 4096 && n < COLOUR_CELLS) nearHue[n] = 1; } continue; }   // (a grey: the greys one step lighter and darker)
      for (let du = -2; du <= 2; du += 1) for (let dv = -2; dv <= 2; dv += 1) { const n = c + du * 64 + dv; if (n >= 0 && n < 4096) nearHue[n] = 1; }
    }
    let mid = 0; for (const q of taken) { const qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w); mid += data[i] + data[i + 1] + data[i + 2]; } mid /= Math.max(1, taken.length);
    // (the AI's specks are little squares: a pixel on a square's straight side has the thing on 3 of its 8 sides. To be safe, when
    // this would add more than a third to the thing, something ELSE was being taken: all of it is given back.)
    const own0 = taken.length, added: number[] = [];
    let front = taken;
    for (let pass = 0; pass < 24 && front.length && added.length <= own0 * 0.34; pass += 1) {
      const next: number[] = [];
      for (const q of front) {
        const qx = q % w, qy = (q - qx) / w;
        // (a pixel with the thing all around it has nothing next to it to add: most of a big thing is skipped at once)
        if (qx > 0 && qy > 0 && qx < w - 1 && qy < h - 1 && st[q - 1] === 2 && st[q + 1] === 2 && st[q - w] === 2 && st[q + w] === 2 && st[q - w - 1] === 2 && st[q - w + 1] === 2 && st[q + w - 1] === 2 && st[q + w + 1] === 2) continue;
        for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
          const nx = qx + dx, ny = qy + dy; if (nx < 1 || ny < 1 || nx >= w - 1 || ny >= h - 1) continue;
          const n = ny * w + nx; if (st[n] === 2) continue;
          const i = at(x0 + nx, y0 + ny); if (data[i + 3] <= 128) continue;
          const sum = data[i] + data[i + 1] + data[i + 2]; if (sum > 1.35 * mid) continue;
          const c = colourCell(data, i); if (c >= 0 && !nearHue[c]) continue;
          // (its own soft, darker edge - its colour running into the outline - is the thing too; a line with no colour is not)
          // (a GREY thing's soft rim towards its outline is grey too, only darker: it goes along down to near-black - else a thin
          // grey line is left around a band painted black, or between a red wall and its outline)
          if (sum < (neutral ? Math.min(100, 0.6 * mid) : (c >= 0 ? 0.3 : 0.6) * mid)) continue;
          let around = 0; for (let ey = -1; ey <= 1; ey += 1) for (let ex = -1; ex <= 1; ex += 1) if (st[n + ey * w + ex] === 2) around += 1;
          if (around >= 3) { st[n] = 2; next.push(n); }
        }
      }
      for (const n of next) added.push(n);
      front = next;
    }
    if (added.length <= own0 * 0.34) for (const n of added) taken.push(n); else for (const n of added) st[n] = 0;
  }
  for (let q = 0; q < st.length; q += 1) if (st[q] === 4) st[q] = 0;
  // ---- NEW SHADES (Nov 29, Arthur: "what if something's getting destroyed or exploded... that is where it needs to really draw
  // seriously"). A thing that breaks, burns or goes under smoke shows shades it did not have on his picture: rubble in other
  // greys, a tank dimmed by dust. A patch right at the thing, in a colour that was NOWHERE on his picture (known = every colour
  // that was), of the thing's own kind of colour (its hue, however washed out; a grey for a grey thing) is the thing too.
  // Never a colour his picture already had (that is another thing), and for a thing drawn in outlines never a patch without them.
  if (rc.known) {
    const isKnown = new Uint8Array(COLOUR_CELLS); for (const c of rc.known) isKnown[c] = 1; for (const c of rc.from) isKnown[c] = 0; for (const c of rc.also ?? []) isKnown[c] = 0;   // (its own colours are never another thing's)
    const hue = thingHue(rc), hu = hue?.u ?? 0, hv = hue?.v ?? 0, hn = hue ? 1 : 0, rho = hue?.rho ?? 0, cosMin = hue?.cos ?? 1, cs = new Uint8Array(w * h);   // cs: 1 = looked at and not it
    // (fresh = next to nothing of its own colours is on this picture: ALL of it is dimmed - under smoke, in the dark. Then the
    // other things' colours say nothing any more - everything is darker - and it is looked for where it should be.)
    const fresh = taken.length < rc.min;
    // (no = asked before and it is not one: the same pixel is asked about from every pixel of the thing's edge near it - on a
    // whole building that was most of the time a picture took)
    const no = new Uint8Array(w * h);
    const candNow = (n: number): boolean => {
      const nx = n % w, ny = (n - nx) / w; if (nx < ax0 || nx > ax1 || ny < ay0 || ny > ay1) return false;
      const i = at(x0 + nx, y0 + ny); if (data[i + 3] <= 128) return false;
      const r = data[i], g = data[i + 1], b = data[i + 2], sum = r + g + b, c = colourCell(data, i);
      // (a colour another thing has is not it - unless all is dimmed; and for a COLOURED thing a grey says nothing: under smoke its
      // own colour is nearly a grey, told by the little of its hue that is left)
      if (c >= 0 && isKnown[c] && !fresh && (neutral || c < 4096)) return false;
      if (neutral) return c >= 4096 && (only < 0 || c === only);
      if (!hn || rho < 0.02 || sum < 90 || Math.max(r, g, b) - Math.min(r, g, b) < 6) return false;
      const u = (r - b) / sum, v = (2 * g - r - b) / sum, m = Math.hypot(u, v);
      return m > 0 && (u * hu + v * hv) / (m * rho) >= cosMin;
    };
    const cand = (n: number): boolean => {
      if (st[n] === 2 || cs[n] || no[n]) return false;
      if (neutral && only >= 0) return candNow(n);   // (inside one patch of one grey: asked afresh for that grey)
      if (candNow(n)) return true;
      no[n] = 1; return false;
    };
    // (a grey thing: one patch = one grey. Smoke that touches rubble is then a patch of its own, and has no outline.)
    let only = -1;
    const flood = (from: number): number[] => {
      if (neutral) { const fx = from % w; only = colourCell(data, at(x0 + fx, y0 + (from - fx) / w)); }
      const region = [from]; cs[from] = 1;
      for (let k = 0; k < region.length && region.length <= rc.max; k += 1) { const q = region[k], qx = q % w, qy = (q - qx) / w; for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const n = ny * w + nx; if (cand(n)) { cs[n] = 1; region.push(n); } } }
      only = -1;
      return region;
    };
    // (right AT the thing: within the box of what was surely found - or of where it should be - and a fifth around it. Dust that
    // dims the whole picture does not carry the colour on to the next thing.)
    let ax0 = w, ay0 = h, ax1 = -1, ay1 = -1;
    if (!neutral) { ax0 = 0; ay0 = 0; ax1 = w; ay1 = h; }   // (a coloured thing is told by its hue: wherever it hangs together)
    else if (fresh) { ax0 = bx - x0; ay0 = by - y0; ax1 = bx + bw - x0; ay1 = by + bh - y0; }
    else for (const q of taken) { const qx = q % w, qy = (q - qx) / w; if (qx < ax0) ax0 = qx; if (qx > ax1) ax1 = qx; if (qy < ay0) ay0 = qy; if (qy > ay1) ay1 = qy; }
    { const gx = Math.round((ax1 - ax0) * 0.2) + 24, gy = Math.round((ay1 - ay0) * 0.2) + 24; ax0 -= gx; ax1 += gx; ay0 -= gy; ay1 += gy; }
    const shade2: number[] = [];
    // a patch starting at pixel n: looked at once, taken when it is the thing
    let front: number[] = [];
    const tryAt = (n: number) => {
      if (!cand(n)) return;
      const region = flood(n); if (region.length < 12 || taken.length + region.length > rc.max) return;
      if (neutral) { if (!rc.lined) return; const [line, other] = rim(region, (m) => cs[m] === 1 || st[m] === 2); if (line < 0.4 * (line + other)) return; }
      for (const m of region) { st[m] = 2; taken.push(m); shade2.push(m); front.push(m); }
    };
    // FIRST everything right at the thing as it was surely found: every pixel within 8 of it (as far as over two outlines lying
    // side by side: a piece of rubble against the next one). Which pixels those are is worked out once for the whole window
    // (two sweeps), not asked from every pixel of the thing's edge.
    {
      const R = 8, rowHit = new Uint8Array(w * h), nearIt = new Uint8Array(w * h);
      for (let y = 0; y < h; y += 1) { let run = 0; const o = y * w;
        for (let x = 0; x < Math.min(w, R); x += 1) if (st[o + x] === 2) run += 1;
        for (let x = 0; x < w; x += 1) { if (x + R < w && st[o + x + R] === 2) run += 1; if (run) rowHit[o + x] = 1; if (x - R >= 0 && st[o + x - R] === 2) run -= 1; } }
      for (let x = 0; x < w; x += 1) { let run = 0;
        for (let y = 0; y < Math.min(h, R); y += 1) if (rowHit[y * w + x]) run += 1;
        for (let y = 0; y < h; y += 1) { if (y + R < h && rowHit[(y + R) * w + x]) run += 1; if (run) nearIt[y * w + x] = 1; if (y - R >= 0 && rowHit[(y - R) * w + x]) run -= 1; } }
      // (all of it is dimmed: looked for where it should be)
      if (fresh) for (let y = Math.max(0, by - y0); y < Math.min(h, by + bh - y0); y += 1) for (let x = Math.max(0, bx - x0); x < Math.min(w, bx + bw - x0); x += 1) nearIt[y * w + x] = 1;
      for (let n = 0; n < nearIt.length && taken.length <= rc.max; n += 1) if (nearIt[n] && st[n] !== 2) tryAt(n);
    }
    // THEN on from the patches that were taken: what lies right at THEM
    while (front.length && taken.length <= rc.max) {
      const now = front; front = [];
      for (const q of now) {
        const qx = q % w, qy = (q - qx) / w;
        if (qx > 0 && qy > 0 && qx < w - 1 && qy < h - 1 && st[q - 1] === 2 && st[q + 1] === 2 && st[q - w] === 2 && st[q + w] === 2) continue;
        for (let ny = Math.max(0, qy - 8); ny <= Math.min(h - 1, qy + 8); ny += 1) for (let nx = Math.max(0, qx - 8); nx <= Math.min(w - 1, qx + 8); nx += 1) tryAt(ny * w + nx);
      }
    }
    if (!neutral && rho > 0) for (const m of shade2) st[m] = 5;   // (5 = the thing, dimmed: painted as much as it shows through)
    if (!wide && shade2.some((q) => { const qx = q % w, qy = (q - qx) / w; return (qx === 0 && x0 > 0) || (qy === 0 && y0 > 0) || (qx === w - 1 && x1 < W) || (qy === h - 1 && y1 < H); })) return applyRecolor(pic, rc, flip, move, note, true);
    if (taken.length < rc.min) return 0;
  }
  }
  if (rc.to) {
    // (Recolour keeps the thing's own light and dark: each pixel gets the new colour as much lighter or darker as it was against
    // the thing's middle brightness)
    // (Nov 29: the brightness the thing MOSTLY has gets exactly his colour - its flat fill is his colour, not a paler or darker
    // one because of the dark lines in it; what is lighter than that goes towards white, what is darker towards black)
    let mid = 0;
    if (rc.shade) {
      const hist = new Int32Array(98);
      for (const q of taken) { if (st[q] === 5) continue; const qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w); hist[((data[i] + data[i + 1] + data[i + 2]) >> 3) + 1] += 1; }
      let best = 1; for (let k = 1; k <= 96; k += 1) if (hist[k - 1] + 2 * hist[k] + hist[k + 1] > hist[best - 1] + 2 * hist[best] + hist[best + 1]) best = k;
      mid = (best - 1) * 8 + 4;
    }
    // (the thing's own colour, as its hues say it - for a dimmed pixel: that much of it is swapped for his colour, the dust stays)
    const hue = thingHue(rc), hu = hue?.u ?? 0, hv = hue?.v ?? 0;
    let rho = hue?.rho ?? 0; const toSum = Math.max(1, rc.to[0] + rc.to[1] + rc.to[2]);
    // (how strong its colour really is on this picture, where it is plainly seen - the cells only say it in steps)
    if (rho > 0.02) {
      let sm = 0, sn = 0;
      for (const q of taken) { if (st[q] === 5) continue; const qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w), S = data[i] + data[i + 1] + data[i + 2]; if (S < 90) continue; const m = Math.hypot((data[i] - data[i + 2]) / S, (2 * data[i + 1] - data[i] - data[i + 2]) / S); if (m >= 0.6 * rho) { sm += m; sn += 1; } }
      if (sn >= 200) rho = sm / sn;
    }
    for (const q of taken) {
      // (a pixel where the thing's colour is washed out - it is seen through smoke or dust: that much of it is swapped for his
      // colour and the dust stays. Told by the pixel itself, so the dimmed part of a thing is one even tone, not specks.)
      if (rho > 0.02 && rc.shade) {
        const qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w), r = data[i], g = data[i + 1], b = data[i + 2], S = r + g + b;
        const part = S >= 90 ? Math.hypot((r - b) / S, (2 * g - r - b) / S) / rho : 1;
        if (st[q] === 5 || part < 0.7) {
          const k = Math.min(1, part / 0.7), tg = (S + hv * S) / 3, tr = (S - tg + hu * S) / 2, tb = S - tg - tr, fs = S / toSum;
          data[i] = Math.max(0, Math.min(255, Math.round(r + k * (rc.to[0] * fs - tr)))); data[i + 1] = Math.max(0, Math.min(255, Math.round(g + k * (rc.to[1] * fs - tg)))); data[i + 2] = Math.max(0, Math.min(255, Math.round(b + k * (rc.to[2] * fs - tb))));
          continue;
        }
      }
      const qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w), f = rc.shade && mid > 0 ? Math.max(0.45, Math.min(1.7, (data[i] + data[i + 1] + data[i + 2]) / mid)) : 1;
      if (f <= 1) { data[i] = Math.round(rc.to[0] * f); data[i + 1] = Math.round(rc.to[1] * f); data[i + 2] = Math.round(rc.to[2] * f); }
      else { const up = Math.min(1, f - 1) * 0.75; data[i] = Math.round(rc.to[0] + (255 - rc.to[0]) * up); data[i + 1] = Math.round(rc.to[1] + (255 - rc.to[1]) * up); data[i + 2] = Math.round(rc.to[2] + (255 - rc.to[2]) * up); }
      data[i + 3] = 255;
    }
    return taken.length;
  }
  // ---- gone. The drawing's own edge (its outline: within a few pixels of the empty page) stays as it is.
  // (how near the empty page a pixel is: 1 = within 3 pixels - the outline itself, never changed; 2 = within 6 - never used as a
  // colour, so the outline's dark never runs into the closed hole; 3 = further in. 0 = not looked at yet.)
  const edges = new Uint8Array(w * h);
  const edge = (x: number, y: number, reach: 3 | 6) => {
    const n = x >= x0 && x < x1 && y >= y0 && y < y1 ? (y - y0) * w + (x - x0) : -1;
    let e = n >= 0 ? edges[n] : 0;
    if (!e) {
      e = 3;
      for (let dy = -6; dy <= 6 && e > 1; dy += 1) for (let dx = -6; dx <= 6 && e > 1; dx += 1) if (!painted(x + dx, y + dy)) e = Math.abs(dx) <= 3 && Math.abs(dy) <= 3 ? 1 : 2;
      if (n >= 0) edges[n] = e;
    }
    return reach === 3 ? e === 1 : e <= 2;
  };
  // what is right around the thing goes too: its outlines and its soft edge (and loose bits that have its colours)
  const ring: number[] = [], reach = mark ? 2 : rc.ring ?? 6;
  for (const q of taken) {
    const qx = q % w, qy = (q - qx) / w;
    // (only from the thing's own edge: a pixel with the thing all around it has nothing to add - a big thing stays fast)
    if (qx > 0 && qy > 0 && qx < w - 1 && qy < h - 1 && st[q - 1] === 2 && st[q + 1] === 2 && st[q - w] === 2 && st[q + w] === 2) continue;
    for (let dy = -reach; dy <= reach; dy += 1) for (let dx = -reach; dx <= reach; dx += 1) {
      const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx; if (st[n] >= 2 || data[at(x0 + nx, y0 + ny) + 3] <= 128) continue;
      if (st[n] !== 1 && edge(x0 + nx, y0 + ny, 3)) continue;
      st[n] = 3; ring.push(n);
    }
  }
  // the hole is closed from the outside in, each pixel with the colours next to it that are already there
  const all = [...taken, ...ring], done = new Uint8Array(w * h);
  let todo = all, loose = 0;   // 0 = only the ground's own colour, 1 = also right at the drawing's edge, 2 = anything that is there
  while (todo.length) {
    const next: number[] = [], writes: number[] = [];
    for (const q of todo) {
      const qx = q % w, qy = (q - qx) / w; let r = 0, g = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        if (!dx && !dy) continue;
        const X = x0 + qx + dx, Y = y0 + qy + dy; if (!painted(X, Y)) continue;
        const n = X >= x0 && X < x1 && Y >= y0 && Y < y1 ? (Y - y0) * w + (X - x0) : -1;
        if (n >= 0 && st[n] >= 2) { if (!done[n]) continue; }
        else if (loose < 1 && edge(X, Y, 6)) continue;   // (never closed with the outline's colour, unless there is nothing else)
        const i = at(X, Y);
        // (a dark line - a door seam, the outline - is not a colour to close a hole with: a tail light at the car's edge was closed
        // with black stripes. The car's green beside it is.)
        if (loose < 2 && !(n >= 0 && st[n] >= 2) && data[i] + data[i + 1] + data[i + 2] < 150) continue;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; c += 1;
      }
      if (c) writes.push(q, r / c, g / c, b / c); else next.push(q);
    }
    if (!writes.length) { if (loose >= 2) break; loose += 1; continue; }
    for (let k = 0; k < writes.length; k += 4) { const q = writes[k], qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w); data[i] = writes[k + 1]; data[i + 1] = writes[k + 2]; data[i + 2] = writes[k + 3]; data[i + 3] = 255; done[q] = 1; }
    todo = next;
  }
  // (made even: three times, each closed pixel = the middle of itself and the closed pixels around it)
  for (let pass = 0; pass < 3; pass += 1) {
    const writes: number[] = [];
    for (const q of all) {
      if (!done[q]) continue;
      const qx = q % w, qy = (q - qx) / w; let r = 0, g = 0, b = 0, c = 0;
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) { const nx = qx + dx, ny = qy + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || !done[ny * w + nx]) continue; const i = at(x0 + nx, y0 + ny); r += data[i]; g += data[i + 1]; b += data[i + 2]; c += 1; }
      writes.push(q, r / c, g / c, b / c);
    }
    for (let k = 0; k < writes.length; k += 4) { const q = writes[k], qx = q % w, i = at(x0 + qx, y0 + (q - qx) / w); data[i] = writes[k + 1]; data[i + 1] = writes[k + 2]; data[i + 2] = writes[k + 3]; }
  }
  return all.length;
}

/** (Nov 28) MULTI-FRAME FOLLOWS BY ITSELF: his one fix (made on picture op.picture of the version in prevDir) on every picture
 *  first..last, each time where the thing IS on that picture (followLook.ts looks for it, picture by picture). His own picture is
 *  not in the list (it has the fix). lostFrom = the pictures from which it could not be seen any more: those are left alone. */
/** (Dec 2, tracking) the jump tracker reads a version's pictures once, before he marks anything (jumpTrack.ts) */
/** (Dec 2) "Set it myself": where his change goes on every picture when it rides on what it is on or next to: a head (multiFrame/headGuide.ts), an arm, a
 *  leg or the body (bodyGuide.ts), or an object (lookGuide.ts). set = the places he put right himself ([picture, dx, dy, turned, size]): an arm or a leg
 *  is told again with them. Only looks, changes nothing. What was found is kept, so his next drag is answered at once. */
const rideFound = keep("rides", () => new Map<string, Promise<{ body?: Awaited<ReturnType<typeof whatIsThere>>; places?: number[][] }>>());
export async function headPlaces(dir: string, at: { picture: number; x: number; y: number; w: number; h: number }, set: readonly (readonly number[])[] = [], stroke: readonly number[] = [], where?: "him" | "scenery", /** the version he sees (his hand edits on it): what is in front of a riding drawing is judged on these pictures */ seenDir?: string): Promise<number[][]> {
  const names = pngNames(join(dir, "layers")); if (names.length < 2 || names.length > 800) return [];
  // (it stays with the scenery: told with one place on picture -2, and kept, so that the change goes behind who walks in front of it)
  let got = await ridePlaces(dir, at, set, stroke, where);
  // (he said it moves along, and nobody is right beside it - a bird over his head, a cloud: it goes with the figure's head, at its distance, turned as he turns)
  if (where === "him" && !got.some((q) => q[4] > 0)) {
    const file = (i: number) => join(dir, "layers", names[i]), clean = cleanOf(file, names.length), him = await firstThis(() => whoIsRead(names.length, dirname(clean(0)), 60000)).catch(() => null), J = him?.J(at.picture);
    if (him && J) { const sharp = (await import("sharp")).default, f = ((await sharp(clean(at.picture)).metadata()).width ?? him.wide) / him.wide, R = him.R * f, hx = J[0] * f, hy = J[1] * f, ox = at.x + at.w / 2 - hx, oy = at.y + at.h / 2 - hy, head = await firstThis(() => headGuide(sharp as never, clean, names.length, at.picture, { x: hx - R, y: hy - R, w: 2 * R, h: 2 * R })).catch(() => [] as number[][]);
      got = head.map((q) => { if (!(q[4] > 0)) return q; const t = (q[3] * Math.PI) / 180, c = Math.cos(t) * q[4], s = Math.sin(t) * q[4]; return [q[0], Math.round(q[1] + c * ox - s * oy - ox), Math.round(q[2] + s * ox + c * oy - oy), q[3], q[4]]; }); }
  }
  if (isOnScenery(got)) return [[-2, 0, 0, 0, 1], ...got];
  // (Dec 4, Arthur: "it teleports a little, up, down, left, right") riding on him: the wobble taken out, his own drags and his picture kept exactly
  const rode = isBodyRide(got), smooth = process.env.MF_NO_SMOOTH ? got : smoothPlaces(got, new Set([at.picture, ...set.map((q) => q[0])]));
  // (Dec 6, Arthur 13:13: the glowing knee floated in front of the ball and switched to the elbow) a drawing on his body is shown only
  // where what it rides on is seen, as Meta sees it (rideSeen.ts). It only takes pictures away. MF_RIDE=off: nothing here runs.
  if (!rode) frontDrop(join(dir, "layers"), at);
  const seenNames = rode && seenDir && seenDir !== dir ? pngNames(join(seenDir, "layers")) : null;
  return rode && rideOn() ? rideSeen(smooth, (i) => join(dir, "layers", names[i]), names.length, at, new Set(set.map((q) => q[0])), seenNames?.length === names.length ? (i) => join(seenDir!, "layers", seenNames[i]) : undefined) : smooth;
}
/** (Dec 4, Arthur's leaves on a falling tree) a drawing on a THING (not on him): the AI tracker follows the thing under it (samTrack.ts) and the
 *  drawing keeps its place and turn against the thing's nearest end. null = no tracker, nothing drawn under it, or the answer does not hold. */
async function samPlaces(file: (i: number) => string, count: number, at: { picture: number; x: number; y: number; w: number; h: number }): Promise<number[][] | null> {
  const sharp = (await import("sharp")).default, meta = await sharp(file(at.picture)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2);
  const rgba = await sharp(file(at.picture)).resize(hw, hh, { kernel: "linear", fit: "fill" }).ensureAlpha().raw().toBuffer();
  const pad = 0.15, x0 = Math.max(0, Math.floor((at.x - pad * at.w) / 2)), y0 = Math.max(0, Math.floor((at.y - pad * at.h) / 2)), x1 = Math.min(hw - 1, Math.ceil((at.x + (1 + pad) * at.w) / 2)), y1 = Math.min(hh - 1, Math.ceil((at.y + (1 + pad) * at.h) / 2));
  // (what is drawn under his drawing: not the empty page; the biggest piece of it)
  const ink = (q: number) => rgba[4 * q + 3] > 128 && rgba[4 * q] + rgba[4 * q + 1] + rgba[4 * q + 2] < 720, seen = new Uint8Array(hw * hh); let best: number[] = [];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) { const q0 = y * hw + x; if (seen[q0] || !ink(q0)) continue; const piece = [q0]; seen[q0] = 1; for (let k = 0; k < piece.length; k += 1) { const q = piece[k], X = q % hw, Y = (q / hw) | 0; for (const z of [X > x0 ? q - 1 : -1, X < x1 ? q + 1 : -1, Y > y0 ? q - hw : -1, Y < y1 ? q + hw : -1]) if (z >= 0 && !seen[z] && ink(z)) { seen[z] = 1; piece.push(z); } } if (piece.length > best.length) best = piece; }
  if (best.length < 30) return null;
  // (the WHOLE thing, not only the bit under his drawing - a square bit of a trunk says nothing about which way the tree points: everything
  // joined to it in its own colour, over the whole picture; the black ground line it stands on is another colour)
  { const cs = [0, 1, 2].map((c) => { const v = best.map((q) => rgba[4 * q + c]).sort((a, b) => a - b); return v[v.length >> 1]; }), like = (q: number) => ink(q) && Math.abs(rgba[4 * q] - cs[0]) + Math.abs(rgba[4 * q + 1] - cs[1]) + Math.abs(rgba[4 * q + 2] - cs[2]) < 70;
    const all = new Uint8Array(hw * hh), st: number[] = []; for (const q of best) if (like(q)) { all[q] = 1; st.push(q); }
    for (let k = 0; k < st.length && st.length < 0.4 * hw * hh; k += 1) { const q = st[k], X = q % hw; for (const z of [X ? q - 1 : -1, X < hw - 1 ? q + 1 : -1, q - hw, q + hw]) if (z >= 0 && z < all.length && !all[z] && like(z)) { all[z] = 1; st.push(z); } }
    if (st.length >= best.length && st.length < 0.4 * hw * hh) best = st; }
  let a0 = hw, b0 = hh, a1 = -1, b1 = -1; for (const q of best) { const X = q % hw, Y = (q / hw) | 0; a0 = Math.min(a0, X); a1 = Math.max(a1, X); b0 = Math.min(b0, Y); b1 = Math.max(b1, Y); }
  const w = a1 - a0 + 1, h = b1 - b0 + 1, m = new Uint8Array(w * h); for (const q of best) m[(((q / hw) | 0) - b0) * w + (q % hw) - a0] = 1;
  const mark: HalfMask = { x0: a0, y0: b0, w, h, m, count: best.length };
  const masks = await firstThis(() => samTrack(file, count, at.picture, mark, hw, hh)).catch(() => null), m0 = masks?.get(at.picture);
  const held = masks && m0 && inside(mark, m0) >= 0.5 ? masks.size : 0;
  if (held >= 0.9 * count) return posePlaces(masks!, at.picture, (at.x + at.w / 2) / 2, (at.y + at.h / 2) / 2);
  // (Dec 4, his excavator: a hole on one yellow panel was lost where the camera cuts to a new shot, 192 of 360) the model picks the WHOLE
  // thing that panel belongs to, follows that, and his drawing is looked for inside it on every picture (place and size)
  const asked = await firstThis(() => samAsk(file, count, at.picture, mark, hw, hh, [], true)).catch(() => null), w0 = asked?.masks.get(at.picture);
  if (asked?.whole && w0 && inside(mark, w0) >= 0.5 && asked.masks.size > held) {
    const cache = new Map<number, Half>();
    const read = async (i: number): Promise<Half> => { const c = cache.get(i); if (c) return c; const b = await sharp(file(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "linear", fit: "fill" }).raw().toBuffer(), v = { w: hw, h: hh, rgb: new Uint8Array(b) }; if (cache.size > 4) cache.clear(); cache.set(i, v); return v; };
    const bx = Math.max(0, Math.floor(at.x / 2)), by = Math.max(0, Math.floor(at.y / 2)), bw = Math.max(2, Math.min(hw - bx, Math.ceil(at.w / 2))), bh = Math.max(2, Math.min(hh - by, Math.ceil(at.h / 2)));
    const box: HalfMask = { x0: bx, y0: by, w: bw, h: bh, m: new Uint8Array(bw * bh).fill(1), count: bw * bh };
    const poses = new Map<number, { cx: number; cy: number; s: number; a: number }>(); await firstThis(() => rideMark(read, count, at.picture, asked.masks, box, poses)).catch(() => null);
    console.log(`[multi-frame] ride on the whole thing: ${poses.size + 1} of ${count} (one panel: ${held})`);
    if (poses.size + 1 > held) return [[at.picture, 0, 0, 0, 1], ...[...poses].map(([i, p]) => [i, Math.round(2 * p.cx), Math.round(2 * p.cy), Math.round(p.a * 10) / 10, Math.round(p.s * 1000) / 1000])].sort((a, b) => a[0] - b[0]);
  }
  return held >= 0.5 * count ? posePlaces(masks!, at.picture, (at.x + at.w / 2) / 2, (at.y + at.h / 2) / 2) : null;
}
async function ridePlaces(dir: string, at: { picture: number; x: number; y: number; w: number; h: number }, set: readonly (readonly number[])[], stroke: readonly number[], where?: "him" | "scenery"): Promise<number[][]> {
  const sharp = (await import("sharp")).default as never, names = pngNames(join(dir, "layers")); if (names.length < 2 || names.length > 800) return [];
  const file = (i: number) => join(dir, "layers", names[i]);
  const key = [dir, names.length, at.picture, at.x, at.y, at.w, at.h, where ?? ""].join("|");
  // (Dec 3, his red line on the trampoline) scenery stands still: it goes only where the camera slides. What moves by itself is looked for
  const ground = async (sure = false) => { if (where === "him") return null; const clean = cleanOf(file, names.length), home = dirname(clean(0)), him = await whoIsRead(names.length, home).catch(() => null); const got = await sceneGuide(sharp, clean, names.length, at.picture, at, him, home, sure).catch(() => null); return got ? onScenery(got) : null; }, place = async () => await ground() ?? await lookGuide(sharp, file, names.length, at.picture, at);
  // (Dec 3 night, rows 6b and 6c: a sun drawn over his head rode along like a hat, a line on the ground beside his foot rode on the foot) HE SAID it stays with the scenery: nobody is asked who is near
  if (where === "scenery") { const still = await firstThis(() => ground()); if (still) return still; const clean = cleanOf(file, names.length), home = dirname(clean(0)), him = await whoIsRead(names.length, home).catch(() => null), cam = await firstThis(() => slidesOf(sharp, clean, names.length, at.picture, him, home)), got = cam.flatMap((s, i) => (i === at.picture ? [] : [s ? [i, Math.round(s.x), Math.round(s.y), 0, 1] : [i, 0, 0, 0, 0]])); return onScenery(got); }
  // (Dec 3) his paint runs along an arm, a leg or the body line: that limb is meant, not a drawing on top. Said with one place on picture -1.
  // (a doubtful head is only asked when the place does not stand still: a facet of a rock has no arms)
  if (stroke.length && !set.length && !rideFound.has(key)) { const on = await whatIsThere(sharp, file, at.picture, at).catch(() => null); if (on?.head && !(on.head.round < 0.8 && (await firstThis(() => ground(true)))) && await firstThis(() => strokeOnLimb(sharp, file, names.length, at.picture, { head: on.head!, colour: on.colour }, join(dir, "layers"), stroke)).catch(() => false)) return [[-1, 0, 0, 0, 1]]; }
  let job = rideFound.get(key);
  if (!job) {
    job = (async () => {
      const on = await whatIsThere(sharp, file, at.picture, at).catch(() => null);
      if (process.env.MF_DEBUG) console.log("ride: under his drawing", { kind: on?.kind, head: Boolean(on?.head), round: on?.head?.round });
      // (Dec 4, Arthur: "stop guessing") unless it is surely his head or his body (the hat and glove helpers know those), the AI tracker
      // follows whatever is under his drawing (the top of a tree was taken for a "doubtful head" and the leaves went everywhere)
      if (!(on?.kind === "body" && on.head) && !(on?.head && on.head.round >= 0.8)) { const sp = await samPlaces(file, names.length, at); if (sp) return { places: sp }; }
      // (a doubtful head - a round facet of a rock, a wheel: if the place stands still on practically every picture, it IS scenery)
      if (on?.head && on.head.round < 0.8) { const still = await ground(true); if (still) return { places: still }; }
      if (on?.kind === "body" && on.head) return { body: on };
      // (no figure near it: first asked whether it stands still. The black foot of a trampoline is round and dark, but no head)
      if (on?.kind === "thing") { const sp = await samPlaces(file, names.length, at); if (sp) return { places: sp }; const still = await ground(); if (still) return { places: still }; }   // (Dec 4: the AI tracker first)
      let head = await headGuide(sharp, file, names.length, at.picture, at);
      // (he leans far, lies or flips: the read body knows his neck, and the hat turns with it)
      if (on?.head && head.filter((q) => q[4] > 0 && Math.abs(q[3]) > 25).length > 2) { const necks = await necksOf(sharp, file, names.length, at.picture, { head: on.head, colour: on.colour }, join(dir, "layers")).catch(() => []); if (necks.some((n) => n !== null)) { const sure = await headGuide(sharp, file, names.length, at.picture, at, necks); if (sure.length) head = sure; } }
      return { places: head.some((q) => q[4] > 0) ? head : on?.kind === "thing" ? (await samPlaces(file, names.length, at)) ?? await lookGuide(sharp, file, names.length, at.picture, at) : await place() };   // (no head there: the object his change is on or next to)
    })();
    rideFound.set(key, job); for (const o of [...rideFound.keys()].slice(0, -12)) rideFound.delete(o); job.catch(() => rideFound.delete(key));
  }
  const got = await firstThis(() => job!); if (got.places) return got.places;
  const body = await firstThis(() => bodyGuide(sharp, file, names.length, at.picture, at, { head: got.body!.head!, colour: got.body!.colour }, set, join(dir, "layers")));
  return body.some((q) => q[4] > 0) ? (rideOn() ? asBodyRide(body) : body) : place();
}
/** (Dec 4, 20:30 review) the page's counter: how far the AI tracker is on this version's pictures - [found, of, ms per picture, done] (one row
 *  of places, so it goes the same way as every other dry answer). Nothing is read from disk, nothing changes. */
export function findProgress(dir: string): number[][] { const p = samProgress(join(dir, "layers")), u = putting.get(resolve(dir));
  // (Dec 5) row 2: putting the change on the pictures - done, of, ms a picture as measured (the page's "Working… 41 of 118")
  const rows = [p ? [p.found, p.of, Math.round(p.sPerPicture * 1000), p.done ? 1 : 0] : [0, 0, 0, 1]];
  if (u) rows.push([u.done, u.of, u.done ? Math.round((Date.now() - u.started) / u.done) : 300]);
  return u || p ? rows : []; }
const putting = new Map<string, { done: number; of: number; started: number }>();
export async function readPicturesAhead(dir: string): Promise<void> {
  const sharp = (await import("sharp")).default, names = pngNames(join(dir, "layers")); if (names.length < 2 || names.length > 800) return;
  const file = (i: number) => join(dir, "layers", names[i]);
  await readAhead(sharp as never, file, names.length);   // (Dec 4: the AI tracker's pictures first - it is asked first; quick when it runs)
  const clean = cleanOf(file, names.length);
  // (Dec 6, cost: a drawing that rides on his body cost 2 changes) what it rides on is asked of Meta on the pictures from BEFORE his hand edits
  // (headPlaces is given that version's folder), and only the folder he is on was made ready: the ride run made and sent those pictures inside
  // its own counted time (10-14 s of 33). They are made ready here too, like his own; then his own once more (already there, at once), so the
  // door still names the version he is on as the one prepared. No hand edits yet (clean = his folder): nothing more is asked.
  const both = clean(0) === file(0) || !rideOn() ? null : (async () => { const m = await sharp(clean(0)).metadata(), m2 = await sharp(file(0)).metadata(); await samPrepare(clean, names.length, Math.floor((m.width ?? 2) / 2), Math.floor((m.height ?? 2) / 2)); await samPrepare(file, names.length, Math.floor((m2.width ?? 2) / 2), Math.floor((m2.height ?? 2) / 2)); })().catch(() => undefined);
  await bodyAhead(sharp as never, clean, names.length, dirname(clean(0))).catch(() => undefined); await both;
}
/** start (Nov 28 19:10, "it draws the box for me, and I drag it where it is wrong") = HE put the box right on that picture (dx, dy from
 *  where he made the change): the following starts THERE, from how that picture looks under his box, forwards and backwards. */
/** (Dec 3, big objects) he rubbed it out: the tracker is told that the thing GOES (goneStill.ts) */
const tellGone = (op: V1FixOp): void => { const r = op.recolor; if (r?.track && r.to === null && !r.fade && !r.grow && !r.attach) { r.track.gone = true; if (r.place) r.track.moved = true; } };
export async function followFixOps(prevDir: string, op: V1FixOp, first: number, last: number, ownDir?: string, start?: { picture: number; dx: number; dy: number; box?: [number, number, number, number] }): Promise<{ ops: V1FixOp[]; lostAt: number[]; /** (Dec 6, the one path) pictures where it is NOT SURE - Meta did not answer there, or Meta found the thing and his part of it could not be placed. They stay as they were, and they are never in lostAt ("not there") */ unsureAt?: number[]; previews?: Record<number, { x: number; y: number; w: number; h: number; bits: string }>; /** (Dec 6, the one path) the pick on his picture, for the page: Meta's levels small to big (same form as the previews), the one he has, the one Meta follows, his part of it when it is a part, how many twins are followed with it, his choices as they stand */ pick?: { level: number; follows: number; levels: { x: number; y: number; w: number; h: number; bits: string; count: number; sure: number }[]; part: { x: number; y: number; w: number; h: number; bits: string } | null; twins: number; fallback: boolean; choice: { part: boolean; behind: boolean }; /** his loop / box on a picture did NOT reach Meta: nothing was learned */ noAnswer?: boolean } }> {
  tellGone(op); console.log(`[multi-frame] ${hms()} follow begins (pictures ${first}-${last})`);
  const sharp = (await import("sharp")).default;
  const names = pngNames(join(prevDir, "layers"));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x: number, y: number, w: number, h: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + w); y1 = Math.max(y1, y + h); };
  for (const e of op.erase ?? []) grow(e.x, e.y, e.w, e.h);
  if (op.draw) { const meta = await sharp(Buffer.from(op.draw.png, "base64")).metadata(); grow(op.draw.x, op.draw.y, meta.width ?? 1, meta.height ?? 1); }
  if (op.recolor) grow(op.recolor.box[0], op.recolor.box[1], op.recolor.box[2], op.recolor.box[3]);
  if (!(x1 > x0)) return { ops: [], lostAt: [] };
  let a = Math.max(0, Math.min(names.length - 1, first)), b = Math.max(0, Math.min(names.length - 1, last));
  // (ownDir = the version his picture was changed FROM: there it still looks like the pictures next to it)
  const ownFile = ownDir && existsSync(join(ownDir, "layers", names[op.picture])) ? join(ownDir, "layers", names[op.picture]) : null;
  // (Dec 1) his MARK on that frame (paint over the thing / rub what is wrong) goes with it: that frame becomes exactly what he showed
  // (Dec 6, Arthur 13:13) a LOOP he drew on his own picture is a start too ("it is THIS, not what you took"): it was dropped here. A box cannot be dragged there.
  const from = start && start.picture >= 0 && start.picture < names.length && (start.picture !== op.picture || (start.box && op.recolor?.track)) ? { ...start, ...(op.mark && op.mark.picture === start.picture ? { mark: { kind: op.mark.kind, x: op.mark.x, y: op.mark.y, w: op.mark.w, h: op.mark.h, bits: op.mark.bits } } : {}) } : null, origin = from ? from.picture : op.picture, ox = from ? from.dx : 0, oy = from ? from.dy : 0;
  if (op.recolor?.track) {
    // (Nov 29 21:45) THE PIECE MAP: the thing = the pieces his change covered on his frame, followed over every frame
    const tk = op.recolor.track, file = (i: number) => join(prevDir, "layers", names[i]);
    const tr = await trackOn(sharp as never, file, names.length, tk, (i) => readSeen(sharp, file(i)));
    if (tr) {
      // (Dec 11 17:10: the page now asks for the copy while Meta still tracks - a copy made for an OLDER mark is not offered any more)
      if (process.env.NEXT_PUBLIC_MF_EARLY_PAGE !== "0" && lastCopy.job && lastCopy.job !== aheadJobs.get(tr) && lastCopy.job !== attachJobs.get(tr)) lastCopy.job = null;
      if (!op.recolor.attach) { aheadEarly(sharp, tr, tk, prevDir, names, op.recolor.to, tk); warmPut(sharp, tr, tk, prevDir, names, op.recolor.to); }
      // (Dec 10 22:25, Arthur's hat: 44 s after the button, 31 s of it the spots under his drawing followed AFTER he pressed) HIS DRAWING'S
      // RIDE is worked out while he looks at the outline: the same surface and lays, kept, so the button only puts it on
      // (Dec 10 22:45, Arthur's hat: 24 s from the button to done - every picture read, the hat put on and saved again AFTER he pressed)
      // HIS DRAWING ON EVERY PICTURE IS MADE AHEAD while he looks at the outline, by the very code the button runs (attachOnto); the
      // button then only writes what is ready. MF_ATTACH_AHEAD=0: as before.
      else if (op.draw && process.env.MF_ATTACH_AHEAD !== "0") { const dr = op.draw; void attachAhead(sharp, tr, tk, prevDir, names, dr).catch((e) => console.error("[multi-frame] drawing made ahead:", e)); }
      // (he put the box right on a frame: from there, the thing found under HIS box and followed outwards)
      // (answered as soon as the frames asked for are reached - the rest of the animation goes on meanwhile)
      await tr.wait?.(a, b);
      await restoreDrags(sharp as never, file, names.length, tk, (i) => readSeen(sharp, file(i)));
      const fixed0 = from ? await trackFromBox(sharp as never, file, names.length, tk, (i) => readSeen(sharp, file(i)), from, a, b) : null;
      // (Dec 6) the one path: his loop / box did not reach Meta. Nothing was learned and the track is as it was - told to the page (pick.noAnswer), which says so plainly
      const noAnswer = fixed0 === NO_ANSWER, fixed = fixed0 === NO_ANSWER ? null : fixed0;
      // (Dec 5, Fable B) the AI tracker followed the WHOLE clip again from his drag: every picture's box is told, not only the ones asked
      if (fixed && from && tr.ai?.more.some((f) => f.picture === from.picture)) { a = 0; b = names.length - 1; }
      const ownM = tr.masks.get(tk.own), ops: V1FixOp[] = [], lostAt: number[] = [], unsureAt: number[] = [], previews: Record<number, { x: number; y: number; w: number; h: number; bits: string }> = {};
      // (Nov 30 council, step 4) WHAT WILL CHANGE, shown before he presses: the thing's own pixels on each frame, small (one bit per
      // 4 x 4 picture pixels), drawn under the blue box
      const preview = (m: HalfMask) => { const w = Math.ceil(m.w / 2), h = Math.ceil(m.h / 2), bytes = new Uint8Array(Math.ceil((w * h) / 8));
        for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { const i = (y >> 1) * w + (x >> 1); bytes[i >> 3] |= 128 >> (i & 7); }
        return { x: m.x0 * 2, y: m.y0 * 2, w, h, bits: Buffer.from(bytes).toString("base64") }; };
      if (ownM) previews[op.picture] = preview(ownM);
      const mid = (m: { x0: number; y0: number; w: number; h: number }) => [(m.x0 + m.w / 2) * 2, (m.y0 + m.h / 2) * 2];
      // (Dec 5, the PM's test: a head that only bowed got a box 2.72x too big) the size compared is the thing's LENGTH ALONG ITS OWN LONG AXIS
      // (2nd-98th percentile of its pixels): it does not change when the thing turns, ignores specks, still grows when a thing breaks in two.
      // And like is compared with like: when his mark rides on the thing, other frames hold the ridden mark, so the frame next to his is the base.
      const spanOf = (m: HalfMask) => { let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
        for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) { n += 1; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
        if (n < 4) return Math.max(m.w, m.h); const mx = sx / n, my = sy / n, a2 = sxx / n - mx * mx, c2 = syy / n - my * my, b2 = sxy / n - mx * my, th = 0.5 * Math.atan2(2 * b2, a2 - c2), ux = Math.cos(th), uy = Math.sin(th);
        const pr: number[] = []; for (let y = 0; y < m.h; y += 1) for (let x = 0; x < m.w; x += 1) if (m.m[y * m.w + x]) pr.push((x - mx) * ux + (y - my) * uy);
        pr.sort((p, q) => p - q); return Math.max(1, pr[Math.floor(0.98 * (pr.length - 1))] - pr[Math.floor(0.02 * (pr.length - 1))]); };
      const rides = Boolean(tr.ai?.small), baseM = rides ? (decidedMask(file(0), tk, Math.min(b, tk.own + 1), tr).m ?? decidedMask(file(0), tk, Math.max(a, tk.own - 1), tr).m ?? ownM) : ownM, baseSpan = baseM ? spanOf(baseM) : 1;
      for (let i = a; i <= b; i += 1) {
        // (Dec 1) THE ONE ANSWER: what both sides of every frame he showed agree on (trackServer.decidedMask) - the boxes, the preview
        // and the change all read it
        if (i === op.picture) continue; const m = decidedMask(file(0), tk, i, tr).m; if (!m || !ownM) { (tr.way === "one path" && ownM && tr.unsure?.has(i) ? unsureAt : lostAt).push(i); continue; }   // (Dec 6, his backboard: "only on 149 of 171" - a picture it is not sure of was counted as "not there")
        const [cx, cy] = mid(m), [ox2, oy2] = mid(ownM);
        // (Nov 30, Arthur: the frisbee broke in half - "it needed to get bigger, the square, because there were two separate objects
        // now") the box is as big as the thing really is on that frame: both halves inside it
        const grow = spanOf(m) / baseSpan, scale = Math.round(Math.max(0.25, Math.min(6, grow)) * 100) / 100;
        ops.push({ ...op, picture: i, move: { dx: Math.round(cx - ox2), dy: Math.round(cy - oy2), ...(Math.abs(scale - 1) > 0.12 ? { scale } : {}) } });
        previews[i] = preview(m);
      }
      flightLog(prevDir, { kind: "find", picture: op.picture, from: a, to: b, ...(from ? { drag: from } : {}), recolor: { to: op.recolor.to, fade: op.recolor.fade, grow: op.recolor.grow, box: op.recolor.box }, seed: tk, found: ops.length, lost: lostAt.length, unsure: [...(tr.unsure ?? [])].filter((i) => i >= a && i <= b).length, ...(fixed === null && from ? { dragRefused: true } : {}), ...(noAnswer ? { noAnswer: true } : {}) });
      const pk = pickOf(tr), ch = choiceOf(tr, tk);
      return { ops, lostAt, ...(unsureAt.length ? { unsureAt } : {}), previews, ...(pk && ch ? { pick: { level: pk.level, follows: pk.follows, levels: pk.levels.map((l) => ({ ...preview(l.mask), count: l.mask.count, sure: l.sure })), part: pk.part ? preview(pk.part) : null, twins: pk.twins, fallback: pk.fallback, choice: { part: Boolean(ch.part), behind: Boolean(ch.behind) }, ...(partPossible(tr) ? { canPart: true } : {}), ...(noAnswer ? { noAnswer: true } : {}) } } : {}) };
    }
  }
  if (op.recolor?.shape) {
    // (Nov 29 18:10, Arthur: "Multi-Frame catches that exact thing... looks at every single frame, where it appears and where it
    // doesn't") the thing's own shape, fitted onto every frame's lines (multiFrame/shapeFollow.ts); frames it is not on are left alone
    const rc = op.recolor, sh = rc.shape!, rule = { lo: rc.grey?.lo ?? 0, hi: rc.grey?.hi ?? 150 };
    const fileOf = (i: number) => (i === op.picture && ownFile ? ownFile : join(prevDir, "layers", names[i]));
    const meta = await sharp(fileOf(origin)).metadata(), hw = Math.floor((meta.width ?? 2) / 2), hh = Math.floor((meta.height ?? 2) / 2);
    // (the line maps are made on a few helper threads side by side: linePool.ts - the same maps, only sooner)
    const pool = linePool();
    const lines = async (i: number) => { const r = await sharp(fileOf(i)).flatten({ background: "#ffffff" }).resize(hw, hh, { kernel: "nearest", fit: "fill" }).greyscale().raw().toBuffer({ resolveWithObject: true }); return pool.lines(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.length), r.info.width, r.info.height, rule); };
    const startBox = [rc.box[0] + ox, rc.box[1] + oy, rc.box[2], rc.box[3]];
    const f = await (sh.pieces?.length ? followPieces(lines, origin, sh.pieces.map((pc) => ({ pts: Float32Array.from(pc.pts), area: Float32Array.from(pc.area), cx: pc.cx, cy: pc.cy, count: pc.count, areaCount: pc.areaCount })), startBox, Math.min(a, origin), Math.max(b, origin)) : followShape((i) => readSeen(sharp, fileOf(i)), origin, Float32Array.from(sh.pts), startBox, rule, Math.min(a, origin), Math.max(b, origin), Float32Array.from(sh.ept), sh.count, Uint8Array.from(sh.lum), lines)).finally(() => pool.close());
    const ops: V1FixOp[] = [], lostAt: number[] = [];
    for (let i = a; i <= b; i += 1) {
      if (i === op.picture) continue;
      if (i === origin) { ops.push({ ...op, picture: i, move: { dx: ox, dy: oy } }); continue; }
      const m = f.moves.get(i); if (!m) { lostAt.push(i); continue; }
      const turned = Math.abs(m.rot) > 0.05 || Math.abs(m.scale - 1) > 0.002;
      ops.push({ ...op, picture: i, move: { dx: Math.round(ox + m.dx), dy: Math.round(oy + m.dy), ...(turned ? { rot: m.rot, scale: m.scale } : {}) } });
    }
    return { ops, lostAt };
  }
  if (op.recolor?.grey && !op.recolor.grey.region) {
    // (a black / grey thing is followed as what it IS - a thick patch of its brightness and size - not by its look, which changes)
    const g = await followGrey(async (i) => readSeen(sharp, i === op.picture && ownFile ? ownFile : join(prevDir, "layers", names[i])), origin, greyBoxAt(op.recolor.box, { dx: ox, dy: oy }), op.recolor.grey, Math.min(a, origin), Math.max(b, origin));
    const ops: V1FixOp[] = [], lostAt: number[] = [];
    for (let i = a; i <= b; i += 1) { if (i === op.picture) continue; const m = g.moves.get(i); if (!m || g.unseen.has(i)) { lostAt.push(i); continue; } ops.push({ ...op, picture: i, move: { dx: Math.round(ox + m[0]), dy: Math.round(oy + m[1]), ...(m[2] !== 1 ? { scale: m[2] } : {}) } }); }
    return { ops, lostAt };
  }
  // (Nov 29, Arthur's basketball going through the hoop) a COLOURED thing is followed by its OWN colours first (followLook.ts Weigh)
  const thingCells = op.recolor ? new Set([...op.recolor.from, ...(op.recolor.also ?? [])].filter((c) => c >= 0 && c < 4096)) : null, rgb = [0, 0, 0];
  const isThing = thingCells && thingCells.size ? (r: number, g: number, bl: number) => { rgb[0] = r; rgb[1] = g; rgb[2] = bl; return thingCells.has(colourCell(rgb, 0)); } : undefined;
  const found = await followBox(async (i) => readSeen(sharp, i === op.picture && ownFile ? ownFile : join(prevDir, "layers", names[i])), origin, { x: x0 + ox, y: y0 + oy, w: x1 - x0, h: y1 - y0 }, Math.min(a, origin), Math.max(b, origin), { ...(from ? { again: false } : {}), ...(isThing ? { isThing } : {}) });   // (from a frame he placed: only as far as it can be followed without a break)
  // (every picture it could not be seen on - it may be lost in the air and found again after the landing)
  const lost = new Set<number>([...found.unseen].filter((i) => i >= a && i <= b));
  let ops: V1FixOp[] = [];
  for (let i = a; i <= b; i += 1) {
    if (i === op.picture || lost.has(i)) continue;
    const m = found.moves.get(i); if (!m) continue;
    ops.push({ ...op, picture: i, move: { dx: Math.round(ox + m[0]), dy: Math.round(oy + m[1]) } });
  }
  // (Nov 28 night) a thing he only POINTED at (a recipe, no patch of his to fall back on): a picture on which it cannot be made out
  // - too little of it there, or it runs into something of its own colour (a thin collar on a dog's dark shading) - counts as "not
  // seen". So he is told BEFORE anything changes (the grey frames, the number on the button), not after.
  // (only for a SMALL thing: that is where it happens, and there the look costs a few ms a picture. A whole car is found by its
  // colour on every picture it is on, and looking 230 times would make him wait 15 s for the box.)
  if (op.recolor && !op.recolor.mask && !op.cover && op.recolor.max <= 20000) {
    const rc = op.recolor, seen: V1FixOp[] = [];
    for (const o of ops) { const pic = await readSeen(sharp, join(prevDir, "layers", names[o.picture])); if (applyRecolor(pic, rc, false, o.move ?? { dx: 0, dy: 0 })) seen.push(o); else lost.add(o.picture); }
    ops = seen;
  }
  // (Nov 29, Arthur: "it was just flashing orange, red") a COLOURED thing lost on a few pictures between pictures it was seen on:
  // it is looked for once more where it must be - halfway along between the two - and changed there when its own colours are there.
  // A picture where it still can't be made out stays as it was (and is said, as before).
  if (op.recolor && !op.recolor.grey && !op.recolor.mask && lost.size) {
    const rc = op.recolor, seenAt = [...found.moves.keys()].filter((i) => !found.unseen.has(i)).sort((p, q) => p - q);
    for (const i of [...lost].sort((p, q) => p - q)) {
      if (i === op.picture) continue;
      let lo = -1, hi = -1; for (const s of seenAt) { if (s < i) lo = s; else if (s > i) { hi = s; break; } }
      if (lo < 0 || hi < 0 || hi - lo > 24) continue;
      const ml = found.moves.get(lo)!, mh = found.moves.get(hi)!, t = (i - lo) / (hi - lo);
      const move = { dx: Math.round(ox + ml[0] + (mh[0] - ml[0]) * t), dy: Math.round(oy + ml[1] + (mh[1] - ml[1]) * t) };
      const pic = await readSeen(sharp, join(prevDir, "layers", names[i]));
      if (applyRecolor(pic, rc, false, move)) { ops.push({ ...op, picture: i, move }); lost.delete(i); }
    }
    ops.sort((p, q) => p.picture - q.picture);
  }
  return { ops, lostAt: [...lost].sort((p, q) => p - q) };
}

export type V1FixBlock = { id: string; firstFrame: number; frames: number };

/** prevDir (a done version's folder) + the fixes -> newDir, a whole version folder with the fixed pictures. Throws when the version
 *  can't be fixed (nothing is left behind). -> how many pictures were changed. */
/** missed = pictures where a covered-up thing could not be found (his own patch was put there instead, or nothing when he sent none). */
/** sourceDirs = for these pictures the fix is put on the picture of ANOTHER (older) version's folder instead of prevDir's: his own
 *  frame of a cover-up is made again from the picture before he covered it, so it is closed like every other frame. */
/** (Dec 4, cameraShift.ts) the clean place for this picture: slid along where the camera moved */
/** (Dec 8) the pictures' parts round the thing, read once per followed thing (fillBehind.ts) */
const nearCrops = new WeakMap<object, ReturnType<typeof readCrops>>();
/** (Dec 9 16:17, Arthur: "Edits take under 10 seconds ... It has already tracked it ... Now just do the edit") WHILE HE LOOKS AT THE OUTLINE the
 *  put's own preparation is made - what the clip shows behind the thing (the near pictures, the still place), the thing's look on his
 *  picture, the helper threads - so pressing the button only makes the change. The very same values the put would have made itself
 *  (kept per tracked thing); nothing is changed, nothing is asked from the card. MF_WARM=0 = as before. */
/** (Dec 9) asked once per tracked thing, on his own picture: is a shape left to finish under it when it goes? (putThing.underOnOwn) */
const underKept = new WeakMap<object, Promise<boolean>>();
function underWanted(sharp: Sharp, tr: Tracked, tk: { own: number }, prevDir: string, names: readonly string[]): Promise<boolean> {
  let p = underKept.get(tr);
  if (!p) { p = (async () => { const own = decidedMask(join(prevDir, "layers", names[0]), tk as never, tk.own, tr).m ?? tr.masks.get(tk.own); if (!own) return true; return underOnOwn(await readRaw(sharp, join(prevDir, "layers", names[tk.own])), own); })().catch(() => true); underKept.set(tr, p); }
  return p;
}
const hms = () => { const d = new Date(); return d.toTimeString().slice(0, 8) + "." + String(d.getMilliseconds()).padStart(3, "0"); };
// (Dec 10 17:22, seen in Chrome: Next loads this file once for the find and once for the button - what the find worked out ahead was
// kept in the find's copy and the button never saw it. Kept on the server itself, like the tracking.)
const mfShared = ((globalThis as unknown as { mfShared?: Record<string, unknown> }).mfShared ??= {}) as Record<string, unknown>;
const shared = <T,>(key: string, make: () => T): T => (mfShared[key] ??= make()) as T;
const MF_COPY = Math.random().toString(36).slice(2, 6);
const warmed = shared("warmedSig", () => new WeakMap<object, string>());
/** (Dec 10 17:27, seen in Chrome: "The whole thing" pressed after "Only what I painted" RESHAPES the same tracking's outlines - after the
 *  change map and the change made ahead were built from the old ones: white soil, leaf specks. What is built from the outlines is built
 *  again when they changed.) */
const sigOf = (tr: Tracked): string => { let n = 0, c = 0; for (const m of tr.masks.values()) if (m) { n += 1; c += m.count; } return `${n}:${c}`; };
/** (Dec 9) the practice run: once per set of helpers; and when a change was last being made (the practice gives way to it at once) */
const practised = new WeakSet<object>(), applyAt = { t: 0 }, aheadUsed = { n: 0 };
const bodyEarly = shared("bodyEarly", () => new WeakSet<object>());
function warmPut(sharp: Sharp, tr: Tracked, tk: { own: number }, prevDir: string, names: readonly string[], to: readonly number[] | null): void {
  if (process.env.MF_WARM === "0" || tr.way !== "one path" || process.env.MF_PUT === "old") return;
  // (Dec 10 18:25, Arthur: the wait after his stroke) HIS BODY FOLLOWED BESIDE THE TRACKING: it waited for the whole tracking (~25 s) and
  // then took ~20 s more. It starts the moment Meta has the thing on his own picture, under its own name on the card (samTrack "#free"),
  // so the thing's tracking is never stopped. The change map later finds it ready (bodyFor keeps it per seed). MF_BODY_EARLY=0: as before.
  if (process.env.MF_BODY_EARLY !== "0" && process.env.MF_MAP_BODY !== "0" && !bodyEarly.has(tr)) { bodyEarly.add(tr); void (async () => {
    let thing0: HalfMask | null = null; const until = Date.now() + 120_000;
    while (!thing0 && Date.now() < until) { thing0 = tr.masks.get(tk.own) ?? null; if (thing0) break;
      const fin = await Promise.race([Promise.resolve(tr.done).then(() => true), new Promise<boolean>((go) => setTimeout(() => go(false), 300))]); if (fin) { thing0 = tr.masks.get(tk.own) ?? null; break; } }
    if (!thing0) return;
    const file = (i: number) => join(prevDir, "layers", names[i]), ownPic = await readRaw(sharp, file(tk.own)), fig = figureSeed(ownPic, thing0);
    if (!fig || partOfHim(thing0, fig)) return;
    const t0 = Date.now(), got = await bodyFor(file, names.length, tk.own, fig, ownPic, prevDir);
    console.log(`[multi-frame] his body followed beside the tracking: ${got ? got.size : 0} pictures in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  })().catch((e) => console.error("[multi-frame] body early:", e)); }
  void (async () => { await tr.done; const sig = sigOf(tr); if (warmed.get(tr) === sig) return; warmed.set(tr, sig); applyPool();
    void (async () => {
    // (Dec 9, "edits take under 10 seconds": the first change after the app starts ran twice as long as the next ones - the paint helpers had
    // never done the work yet) A PRACTICE RUN while he looks at the outline: each helper makes the change 16 times on a COPY of a picture near
    // his (measured: a helper's first 7 runs take 170 ms each, from the 16th on 40 ms), and the copy is thrown away. Nothing is written, nothing is kept; only the helpers are warm when he presses the button.
    if (process.env.MF_PRACTICE !== "0" && !(process.env.MF_PRACTICE !== "always" && process.env.MF_MAP !== "0" && process.env.MF_AHEAD !== "0") && !practised.has(applyPool())) {   // (Dec 11: the made-ahead copy starts 2 s later and warms the helpers itself - the practice only slowed it)
      practised.add(applyPool()); const t0 = Date.now(), srcs = new Map<number, Raw>(); let runs = 0;
      // (it never stands in his way: it stops the moment a change is being made, and after 4 seconds at the latest)
      const go = () => applyAt.t < t0 && Date.now() - t0 < 4000, noUnder = to === null ? !(await underWanted(sharp, tr, tk, prevDir, names).catch(() => true)) : false;
      for (let r = 0; r < 16 && go(); r += 1) await Promise.all([0, 1, 2, 3].map(async (k) => { const i = Math.min(names.length - 1, Math.max(0, tk.own + ((k + r) % 4) - 1)), hm = decidedMask(join(prevDir, "layers", names[0]), tk as never, i, tr).m ?? tr.masks.get(i); if (!hm || !go()) return;
        const src = srcs.get(i) ?? (await readRaw(sharp, join(prevDir, "layers", names[i]))); srcs.set(i, src); runs += 1; await applyPool().run({ width: src.width, height: src.height, data: new Uint8Array(src.data) }, { hm: noUnder ? { ...hm, noUnder: true } : hm, edit: { to, mid: tr.mid, one: true } as never, flip: false, still: null }).catch(() => null); }));
      console.log(`[multi-frame] ready ahead: the paint helpers practised ${runs} times in ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
    })().catch(() => undefined);
    // (Dec 10, the change map: his body followed and the scenery read WHILE HE LOOKS AT THE OUTLINE - the button then only paints)
    if (process.env.MF_MAP !== "0") { const w0 = Date.now(); const mj = await mapFor(sharp, tr, tk.own, prevDir, names, tk as never, to === null).catch(() => null); console.log(`[multi-frame] ready ahead: the change map, ${((Date.now() - w0) / 1000).toFixed(1)} s after the tracking`);
      if (mj && process.env.MF_AHEAD !== "0") void makeAhead(sharp, tr, tk, prevDir, names, to, mj).catch((e) => console.error("[multi-frame] made ahead:", e)); }
    else if (to === null) {
      void underWanted(sharp, tr, tk, prevDir, names);
      if (process.env.MF_FILL_BEHIND !== "off" && process.env.MF_FILL_NEAR !== "0" && !nearCrops.get(tr)) { const c = readCrops(names.length, tr.masks, (i) => readRaw(sharp, join(prevDir, "layers", names[i]))); nearCrops.set(tr, c); c.catch(() => undefined); }
      const st = tr.still; if (st) st.catch(() => undefined);
      // (what is behind it on every picture, one picture at a time - the server answers him between two)
      const w0 = Date.now(), b0 = behindWork.ms, n0 = behindWork.n;
      if (process.env.MF_FILL_BEHIND !== "off" && process.env.MF_FILL_NEAR !== "0") { let nx = 0; const lanes = process.env.MF_BEHIND_POOL !== "0" ? behindPool().size : 1;   // (as many pictures at a time as there are behind helpers; from his own picture outwards would be no faster)
        await Promise.all(Array.from({ length: lanes }, async () => { for (let i = nx++; i < names.length; i = nx++) { const hm = decidedMask(join(prevDir, "layers", names[0]), tk as never, i, tr).m; if (!hm || hm.isPart) continue;
          await behindNear(tr, names.length, (k) => readRaw(sharp, join(prevDir, "layers", names[k])), i, hm, tk.own).catch(() => null); await new Promise((r) => setImmediate(r)); } })); }
      { const c = nearCrops.get(tr); if (c) void c.then((m) => behindPool().forget(m)).catch(() => undefined); }
      nearCrops.delete(tr);   // (the answers are kept, small; the 84 cut-outs they were made from - up to 150 MB for a big thing - are let go)
      console.log(`[multi-frame] ready ahead: what is behind it on ${behindWork.n - n0} pictures, ${((behindWork.ms - b0) / 1000).toFixed(1)} s of work, ${((Date.now() - w0) / 1000).toFixed(1)} s after the tracking`); }
    const own = tr.masks.get(tk.own); if (own) void lookOn(sharp, join(prevDir, "layers", names[tk.own]), own, own, false);
  })().catch(() => undefined);
}
/** (Dec 10 17:00, Arthur: "Edits take under 10 seconds") THE CHANGE MADE AHEAD: once the change map is ready, while he still looks at the
 *  outline, the helpers make the very change the button would make, picture by picture, with the very same inputs (the thing's outline on
 *  that picture, the map, the scenery, his colour). The button then only writes them. A picture is taken from here ONLY when the button's
 *  own inputs are the same (outline bit for bit, the area, the colour); else it is made as before. A picture the button reaches first is its own. */
/** (Dec 11) the card's painting of what is behind the thing on picture i (samTrack.ts behindOf), as raw RGB - read once */
const lamaRaw = shared("lamaRaw", () => new WeakMap<object, Promise<{ x0: number; y0: number; w: number; h: number; cw: number; ch: number; jw: number; jh: number; rgb: Uint8Array; gone?: Uint8Array } | null>>());
async function lamaFor(sharp: Sharp, prevDir: string, own: number, i: number): Promise<{ x0: number; y0: number; w: number; h: number; cw: number; ch: number; jw: number; jh: number; rgb: Uint8Array; gone?: Uint8Array } | null> {
  if (process.env.MF_MAP_LAMA === "0") return null;
  const bm = cardBehindOf(join(prevDir, "layers"), own), b = bm?.get(i); if (process.env.MF_DBG_TIME && !b) console.error(`[lama-miss] ${i} map ${bm ? bm.size : "none"} key ${join(prevDir, "layers")}|${own} have ${[...(((globalThis as { __mfBehind2?: Map<string, unknown> }).__mfBehind2) ?? new Map()).keys()].join(",")}`); if (!b) return null;
  let p = lamaRaw.get(b); if (!p) { p = (sharp as unknown as (x: Buffer) => { removeAlpha(): { raw(): { toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> } } })(b.png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    .then((r) => (r.info.width === b.w && r.info.height === b.h && r.info.channels === 3 ? { x0: b.x0, y0: b.y0, w: b.w, h: b.h, cw: b.cw, ch: b.ch, jw: b.jw, jh: b.jh, rgb: new Uint8Array(r.data) } : null))
      // (what hung only on the thing: one byte per crop pixel)
      .then(async (x) => { if (!x || !b.gone) return x; const g = await (sharp as unknown as (y: Buffer) => { raw(): { toBuffer(o: { resolveWithObject: true }): Promise<{ data: Buffer; info: { width: number; height: number; channels: number } }> } })(b.gone).raw().toBuffer({ resolveWithObject: true });
        if (g.info.width !== b.cw || g.info.height !== b.ch) return x; const c = g.info.channels, gone = new Uint8Array(b.cw * b.ch); for (let q = 0; q < gone.length; q += 1) gone[q] = g.data[q * c] > 127 ? 1 : 0; return { ...x, gone }; })
      .catch(() => null); lamaRaw.set(b, p); }
  return p;
}
type Made = { hm: HalfMask; area: [number, number, number, number]; n: number; changed: boolean; png: Buffer | null; /** (Dec 11) every input it was made from */ key?: string };
type AheadJob = { to: string; made: Map<number, Promise<Made | null> | null>; t0: number; dir?: string; names?: readonly string[]; done?: boolean; id?: string; /** (Dec 11) started during the tracking */ early?: boolean; stopEarly?: boolean; keys?: Map<number, string> };
const aheadJobs = shared("aheadJobs", () => new WeakMap<object, AheadJob>()), lastHeld = shared("lastHeld.job", () => ({ job: null as AheadJob | null }));
const aheadArea = (hm: HalfMask): [number, number, number, number] => { const M = 64; return [hm.x0 * 2 - M, hm.y0 * 2 - M, (hm.x0 + hm.w) * 2 + M, (hm.y0 + hm.h) * 2 + M]; };
/** (Dec 11 16:50) THE INPUTS OF ONE MADE PICTURE, as one short string: a picture made early is kept only when every input is the same */
const bitsKey = (a: ArrayLike<number> | null | undefined): string => { if (!a) return "-"; let h = 2166136261; for (let q = 0; q < a.length; q += 1) h = Math.imul(h ^ a[q], 16777619); return `${a.length}.${(h >>> 0).toString(36)}`; };
const maskKey = (m: HalfMask | null | undefined): string => { if (!m) return "-"; const rest = Object.entries(m as unknown as Record<string, unknown>).filter(([k]) => k !== "m" && k !== "map").sort(([x], [y]) => (x < y ? -1 : 1)); return `${JSON.stringify(rest)}|${bitsKey(m.m)}`; };
type AheadLook = { own: Own; body: HalfMask | null; seen: HalfMask | null; inside: boolean; lama?: unknown; hidden?: { joint: { x: number; y: number } | null; disc?: number; t?: number; pic?: number } };
const lookKey = (l: AheadLook, extra: unknown): string => `${bitsKey(l.own)}|${maskKey(l.body)}|${maskKey(l.seen)}|${l.inside}|${l.lama === undefined ? "" : "lama"}${l.hidden ? JSON.stringify(l.hidden) : ""}|${JSON.stringify(extra)}`;
/** one picture of the made-ahead copy: read, the change painted inside its area, written */
async function paintAhead(sharp: Sharp, file: string, tr: Tracked, i: number, hm: HalfMask, look: AheadLook, to: readonly number[] | null, ink: boolean, back: unknown, key: string, pf: (k: string, t: number) => void): Promise<Made> {
  let t = performance.now(); const src = await readRaw(sharp, file); pf("read", t); t = performance.now(); const area = aheadArea(hm);
  const r = await applyPool().run(src as never, { area, hm: { ...hm, map: look } as never, edit: { to, mid: tr.mid, one: true, ...(ink ? { ink: true } : {}), ...(tr.mk ? { mk: tr.mk } : {}), ...(back ? { behind: back } : {}) } as never, flip: false, still: null, ...(tr.cam?.[i] ? { shift: [tr.cam[i]!.x, tr.cam[i]!.y] as [number, number] } : {}) } as never);
  pf("paint", t); t = performance.now(); const png = r.changed ? await sharp(src.data as never, { raw: { width: src.width, height: src.height, channels: 4 } }).png({ compressionLevel: 3 }).toBuffer() : null; pf("png", t);
  return { hm, area, n: r.n, changed: r.changed, png, key };
}
const seenBy = (get: (j: number) => HalfMask | null | undefined, k: number, R = 3): HalfMask | null => seenRound({ masks: { get } } as unknown as Tracked, k, R);
const earlyAhead = new WeakSet<object>();
/** (Dec 11 16:50, timed in the real app: after the outline the server took ~16 s and the page ~18 s to make the 242 pictures - the
 *  button waited for them) THE COPY IS MADE WHILE META STILL TRACKS: a picture is made as soon as Meta has the thing on it and on the
 *  pictures next to it, with his body, the thing's own colours and his stroke read the very same way as the change map does. When the
 *  tracking is finished, makeAhead looks at every picture again: one made from exactly the same inputs is kept, any other is made again.
 *  So the copy is the very same as before - only made sooner. A colour change only (an erase reads the scenery of all pictures first).
 *  MF_AHEAD_EARLY=0: as before. */
function aheadEarly(sharp: Sharp, tr: Tracked, tk: { own: number }, prevDir: string, names: readonly string[], to: readonly number[] | null, stroke: unknown): void {
  if (process.env.MF_AHEAD_EARLY === "0" || process.env.MF_MAP === "0" || process.env.MF_AHEAD === "0" || to === null || tr.way !== "one path" || !tr.live || earlyAhead.has(tr)) return;
  earlyAhead.add(tr); const live = tr.live.bind(tr);
  if (lastHeld.job) lastHeld.job.made.clear();
  const job: AheadJob = { to: JSON.stringify(to), made: new Map(), t0: Date.now(), dir: prevDir, names, id: Math.random().toString(36).slice(2, 10), early: true }; aheadJobs.set(tr, job); lastHeld.job = job; lastCopy.job = job;
  const on = () => lastHeld.job === job && !job.stopEarly, sleep = (ms: number) => new Promise((go) => setTimeout(go, ms));
  let ended = false; void Promise.resolve(tr.done).then(() => { ended = true; }, () => { ended = true; });
  void (async () => {
    let thing0: HalfMask | null = null; const until = Date.now() + 120_000;
    while (on() && !ended && Date.now() < until && !(thing0 = live(tk.own))) await sleep(200);
    if (!thing0 || !on()) return;
    const file = (i: number) => join(prevDir, "layers", names[i]), count = names.length, ownPic = await readRaw(sharp, file(tk.own));
    const fig = process.env.MF_MAP_BODY !== "0" ? figureSeed(ownPic, thing0) : null, him = partOfHim(thing0, fig), seed = him ? null : fig;
    const bodies = seed ? new Map((await bodyFor(file, count, tk.own, seed, ownPic, prevDir)) ?? []) : new Map<number, HalfMask>(); if (!on()) return;
    const own = ownColours(ownPic, thing0, bodies.get(tk.own) ?? null), inside = strokeFillsInside(ownPic, thing0, bodies.get(tk.own) ?? null, stroke as never), ink = isInk(tr, thing0);
    const order = Array.from({ length: count }, (_, i) => i).sort((a, b) => Math.abs(a - tk.own) - Math.abs(b - tk.own));
    // (a picture is made once Meta is 3 pictures past it: its "seen round" is then whole)
    const ready = (i: number) => { if (!live(i)) return false; const j = i + (i >= tk.own ? 3 : -3); return j < 0 || j >= count || Boolean(live(j)); };
    const t0 = Date.now(), PF: Record<string, number> = {}, pf = (k: string, t: number) => { PF[k] = (PF[k] ?? 0) + performance.now() - t; }; let nx = 0, made = 0;
    await Promise.all(Array.from({ length: Math.max(1, Number(process.env.MF_AHEAD_LANES ?? 6)) }, async () => { for (let q = nx++; q < order.length && on(); q = nx++) { const i = order[q];
      while (on() && !ended && !ready(i)) await sleep(100);
      if (!on() || !ready(i) || job.made.has(i)) continue;
      const hm = live(i)!, look: AheadLook = { own, body: bodies.get(i) ?? null, seen: seenBy(live, i), inside }, key = `${maskKey(hm)}#${lookKey(look, [to, tr.mid, ink, tr.mk ?? null, tr.cam?.[i] ?? null, null])}`;
      const p = paintAhead(sharp, file(i), tr, i, hm, look, to, ink, null, key, pf).catch(() => null); job.made.set(i, p); const m = await p; if (job.made.get(i) === p) keyIs(job, i, m); if (m) made += 1; } }));
    console.log(`[multi-frame] made ahead DURING the tracking: ${made} of ${count} pictures in ${((Date.now() - t0) / 1000).toFixed(1)} s (summed over the lanes: ${Object.entries(PF).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(", ")})`);
  })().catch((e) => console.error("[multi-frame] made ahead early:", e));
}
async function makeAhead(sharp: Sharp, tr: Tracked, tk: { own: number }, prevDir: string, names: readonly string[], to: readonly number[] | null, mj: MapAll): Promise<void> {
  const had = aheadJobs.get(tr), reuse = Boolean(had && had.early && had === lastHeld.job && had.to === JSON.stringify(to ?? null) && process.env.MF_AHEAD_EARLY !== "0");
  let job: AheadJob;
  if (reuse) { job = had!; job.stopEarly = true; job.t0 = Date.now(); job.done = false; }
  else { if (lastHeld.job) lastHeld.job.made.clear();   // (only the newest thing's pictures are held)
    job = { to: JSON.stringify(to ?? null), made: new Map(), t0: Date.now(), dir: prevDir, names, id: Math.random().toString(36).slice(2, 10) }; aheadJobs.set(tr, job); lastHeld.job = job; lastCopy.job = job; }
  const early = reuse ? new Map(job.made) : null;
  const file = (i: number) => join(prevDir, "layers", names[i]), ink = isInk(tr, tr.masks.get(tk.own));
  const PF: Record<string, number> = {}, pf = (k: string, t: number) => { PF[k] = (PF[k] ?? 0) + performance.now() - t; }, pw0 = poolWork.ms;   // (Dec 11: where its seconds go, summed over the lanes)
  let kept = 0, again = 0; const earlyM = new Map<number, Made | null>(); let sameBytes = 0;
  const one = async (i: number): Promise<Made | null> => {
    let t = performance.now(); const hm = decidedMask(file(0), tk as never, i, tr).m; pf("mask", t); if (!hm) return null;
    t = performance.now(); const back = to === null && mj.scenes ? sceneryAt(mj.scenes, i) : null;
    const look: AheadLook = { own: mj.own, body: mj.bodies.get(i) ?? null, seen: seenRound(tr, i), inside: mj.inside, ...(to === null ? { lama: await lamaFor(sharp, prevDir, tk.own, i), ...(mj.joints?.onPaper && !mj.joints.scene?.[i] ? { hidden: { joint: mj.joints.at[i] ?? null, disc: mj.joints.discs?.[i] ?? 0, t: mj.joints.t, pic: i } } : {}) } : {}) }; pf("look", t);
    const key = `${maskKey(hm)}#${lookKey(look, [to, tr.mid, ink, tr.mk ?? null, tr.cam?.[i] ?? null, back ? "back" : null])}`;
    const e = early?.get(i); if (e && !back && look.lama === undefined) { const m = await e.catch(() => null); if (m && m.key === key) { kept += 1; return m; } again += 1; earlyM.set(i, m); if ((again === 2 || again === 40) && m?.key) { const A = m.key.split(/[#|]/), B = key.split(/[#|]/); console.log(`[multi-frame] made again (picture ${i}): ${A.map((x, q) => (x !== B[q] ? `part ${q}: ${x.slice(0, 80)} / ${String(B[q]).slice(0, 80)}` : "")).filter(Boolean).join("; ")}`); } }
    return paintAhead(sharp, file(i), tr, i, hm, look, to, ink, back, key, pf);
  };
  // (from his own picture outwards: the pictures he sees first are ready first)
  const order = Array.from({ length: names.length }, (_, i) => i).sort((a, b) => Math.abs(a - tk.own) - Math.abs(b - tk.own));
  let nx = 0, made = 0; const fin = new Set<number>();
  // (Dec 11 16:33, timed in the real app: 4 lanes, each reading, painting and writing one picture after another - at most 4 of the 8 cores
  // busy) 6 lanes: reading and writing (image threads) go on while the paint helpers paint. The very same pictures.
  await Promise.all(Array.from({ length: Math.max(1, Number(process.env.MF_AHEAD_LANES ?? 6)) }, async () => { for (let q = nx++; q < order.length; q = nx++) { const i = order[q]; if (fin.has(i) || lastHeld.job !== job) continue;
    if (!reuse && job.made.has(i)) continue; fin.add(i);
    const p = one(i).catch(() => null); job.made.set(i, p); job.keys?.delete(i); const m = await p; if (job.made.get(i) === p) keyIs(job, i, m); if (m) made += 1;
    const e = earlyM.get(i); if (e && m && (e.png === m.png || (e.png && m.png && e.png.equals(m.png)))) sameBytes += 1; } }));
  if (lastHeld.job === job) job.done = true;
  console.log(`[multi-frame] ready ahead (copy ${MF_COPY}): the change itself made on ${made} of ${names.length} pictures, ${((Date.now() - job.t0) / 1000).toFixed(1)} s after the change map${reuse ? ` (made during the tracking and kept: ${kept}, made again: ${again}, of those the very same bytes: ${sameBytes})` : ""} (summed over the lanes: ${Object.entries(PF).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(", ")}; inside the helpers ${((poolWork.ms - pw0) / 1000).toFixed(1)})`);
}
/** (Dec 11) the made-ahead copy's per-picture inputs, for the page: a picture it made from the same inputs is the same picture
 *  (null = not made yet; "same" = left as it was) */
// (Dec 11 16:58: what the page compares is the picture itself - its bytes' fingerprint. The tracking's last step moves an outline by a
// pixel here and there, so the server makes many pictures again; most come out byte for byte the same, and the page keeps those)
const keyIs = (job: { keys?: Map<number, string> }, i: number, m: { png: Buffer | null } | null) => { (job.keys ??= new Map()).set(i, m ? (m.png ? createHash("sha1").update(m.png).digest("base64").slice(0, 16) : "same") : "same"); };
/** (Dec 10 23:20, Arthur: edits under 10 s - after the server's 2 s the page took 10-16 s to make the 225 new pictures for the canvas)
 *  THE PAGE MAKES THEM AHEAD TOO: the newest copy made ahead (a change or his drawing), once every picture of it is made, is handed to the
 *  page while he still looks - each picture as the button will write it (made, or the picture as it was). The button then answers "the
 *  same as the copy" only when every written picture is byte for byte that copy (checked by the core), and the page places what it made. */
const lastCopy = shared("lastCopy.job", () => ({ job: null as AheadJob | AttachJob | null }));
export function aheadCopyFor(versionDir: string | null, id?: string, /** (Dec 11 15:55, the page waited for all 242: it may take the pictures made so far, in pieces) */ partial = false): { id: string; n: number; picture: (i: number) => Promise<Buffer | null>; /** (Dec 11 16:55) every picture made for good */ final: boolean; /** what each picture was made from (null = not made yet) */ keys: () => (string | null)[] } | null {
  const job = lastCopy.job; if (!job || (!job.done && !(partial && process.env.MF_AHEAD_STREAM !== "0")) || !job.id || !job.names || (versionDir !== null && job.dir !== versionDir) || (id !== undefined && job.id !== id)) return null;
  if (job !== lastHeld.job && job !== lastAttach.job) return null;
  const names = job.names, dir = job.dir ?? "";
  return { id: job.id, n: names.length, final: Boolean(job.done), keys: () => names.map((_, i) => job.keys?.get(i) ?? null), picture: async (i) => { if (i < 0 || i >= names.length) return null; const p = job.made.get(i); if (p === undefined) return null; const m = p ? await p : null;
    return m?.png ?? readFileSync(join(dir, "layers", names[i])); } };
}
type AttachTrack = NonNullable<FixRecolor["track"]>;
type Drawn = Raw & { x: number; y: number };
/** HIS DRAWING PUT ON THE THING ON ONE PICTURE (Dec 2; Dec 7 21:05 the same spots; Dec 8 the surface; Dec 10 22:31 beside = Meta's outline).
 *  It goes where the thing went, turned as the thing turned there - the thing itself is not touched. ON the thing (a quarter of the
 *  drawing's box or more lies on it): it rides on the SAME SPOTS of the thing (surfaceLay) - moved, turned, bent and squashed with them,
 *  and hidden where they are hidden (that side turned away, something in front). BESIDE the thing (a hat above the head): placed by
 *  Meta's outline of the thing - where it went, how it turned - and what lies on the thing hides behind what is in front of it there.
 *  The button and the made-ahead copy both run this, so they are one and the same. true = it is on this picture (or hidden on purpose). */
async function attachOnto(raw: Raw, tr: Tracked, tk: AttachTrack, n: number, picture: number, hm: HalfMask | null, drawn: Drawn, flip: boolean): Promise<boolean> {
  const ownA = tr.masks.get(tk.own); if (!hm || !ownA) return false;
  const onIt = ((): boolean => { if (process.env.MF_BESIDE_SPOTS === "on") return true; const bx = drawn.x / 2, by = drawn.y / 2, bw = drawn.width / 2, bh = drawn.height / 2; let a = 0;
    for (let v = 0; v < ownA.h; v += 1) for (let u = 0; u < ownA.w; u += 1) { const X = ownA.x0 + u + 0.5, Y = ownA.y0 + v + 0.5; if (ownA.m[v * ownA.w + u] && X >= bx && X <= bx + bw && Y >= by && Y <= by + bh) a += 1; }
    return a >= 0.25 * bw * bh; })();
  const lay = onIt && !flip && picture !== tk.own ? await surfaceLay(tr, n, tk.own, picture, drawn) : null;
  if (lay === "hidden") return true;
  if (lay) { const fld = await surfaceField(tr, n, tk.own, picture); return (fld ? drawByField(raw as never, drawn as never, ownA, fld, lay) : drawOn(raw as never, drawn as never, ownA, hm, lay)) > 0; }
  const p = addedPose(ownA, hm, drawn as never), mv = { dx: Math.round(p.dx), dy: Math.round(p.dy), rot: Math.abs(p.rot) > 0.5 ? p.rot : 0 };
  if (!flip && picture !== tk.own && process.env.MF_DRAW_DEPTH !== "off") drawOn(raw as never, drawn as never, ownA, hm, poseLay(drawn as never, mv.dx, mv.dy, mv.rot));
  else applyFix(raw, [], drawn, flip, { dx: mv.dx, dy: mv.dy, ...(mv.rot ? { rot: mv.rot } : {}) });
  return true;
}
type AttachMade = { hm: HalfMask | null; attached: boolean; png: Buffer | null };
type AttachJob = { sig: string; made: Map<number, Promise<AttachMade | null> | null>; t0: number; dir?: string; names?: readonly string[]; done?: boolean; id?: string; keys?: Map<number, string> };
const attachJobs = shared("attachJobs", () => new WeakMap<object, AttachJob>()), lastAttach = shared("lastAttach.job", () => ({ job: null as AttachJob | null }));
const drawSig = (d: { x: number; y: number; png: string }): string => { let h = 2166136261; for (let i = 0; i < d.png.length; i += 1) h = Math.imul(h ^ d.png.charCodeAt(i), 16777619); return `${d.x},${d.y},${d.png.length},${h >>> 0}`; };
const sameHm = (a: HalfMask | null, b: HalfMask | null): boolean => { if (a === b) return true; if (!a || !b || a.x0 !== b.x0 || a.y0 !== b.y0 || a.w !== b.w || a.h !== b.h || a.m.length !== b.m.length) return false; for (let i = 0; i < a.m.length; i += 1) if (a.m[i] !== b.m[i]) return false; return true; };
async function attachAhead(sharp: Sharp, tr: Tracked, tk: AttachTrack, prevDir: string, names: readonly string[], draw: { x: number; y: number; png: string }): Promise<void> {
  const sig = drawSig(draw), was = attachJobs.get(tr); if (was && was.sig === sig && lastAttach.job === was) return;   // (the button's own follow: the job is already under way)
  if (lastAttach.job) lastAttach.job.made.clear();   // (only the newest drawing's pictures are held)
  const job: AttachJob = { sig, made: new Map(), t0: Date.now(), dir: prevDir, names, id: Math.random().toString(36).slice(2, 10) }; attachJobs.set(tr, job); lastAttach.job = job; lastCopy.job = job;
  const drawn: Drawn = { ...(await readRaw(sharp, Buffer.from(draw.png, "base64"))), x: draw.x, y: draw.y };
  const file = (i: number) => join(prevDir, "layers", names[i]);
  await tr.done; await restoreDrags(sharp as never, file, names.length, tk, (i) => readSeen(sharp, file(i)));
  job.t0 = Date.now();
  const one = async (i: number): Promise<AttachMade | null> => {
    const hm = decidedMask(file(0), tk, i, tr).m, src = await readRaw(sharp, file(i)), seen = seenOnPage(src), attached = await attachOnto(seen.pic, tr, tk, names.length, i, hm, drawn, false);
    const png = seen.back() ? await sharp(src.data as never, { raw: { width: src.width, height: src.height, channels: 4 } }).png({ compressionLevel: 3 }).toBuffer() : null;
    return { hm, attached, png };
  };
  // (from his own picture outwards: the pictures he sees first are ready first)
  const order = Array.from({ length: names.length }, (_, i) => i).sort((a, b) => Math.abs(a - tk.own) - Math.abs(b - tk.own));
  let nx = 0, made = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { for (let q = nx++; q < order.length; q = nx++) { const i = order[q]; if (job.made.has(i) || lastAttach.job !== job) continue;
    const p = one(i).catch(() => null); job.made.set(i, p); const m = await p; if (job.made.get(i) === p) keyIs(job, i, m); if (m) made += 1; } }));   // (Dec 11: each picture's fingerprint, for the page)
  if (lastAttach.job === job) job.done = true;
  console.log(`[multi-frame] ready ahead (copy ${MF_COPY}): his drawing put on ${made} of ${names.length} pictures, ${((Date.now() - job.t0) / 1000).toFixed(1)} s after the tracking`);
}
/** the button's picture with his drawing, made ahead - only from the same drawing and the same outline of the thing here; a picture not
 *  started yet is the button's own from now on */
async function takeAttach(tr: Tracked, k: number, sig: string, hm: HalfMask | null): Promise<AttachMade | null> {
  const job = attachJobs.get(tr); if (!job || job !== lastAttach.job || job.sig !== sig) return null;
  if (!job.made.has(k)) { job.made.set(k, null); return null; }
  const p = job.made.get(k); if (!p) return null; const m = await p; return m && sameHm(m.hm, hm) ? m : null;
}
/** the button's picture, made ahead - only when every input is the same; a picture not started yet is the button's own from now on */
async function takeAhead(tr: Tracked, k: number, to: readonly number[] | null, hm: HalfMask, area: [number, number, number, number] | undefined): Promise<Made | null> {
  const job = aheadJobs.get(tr); if (!job || job !== lastHeld.job || job.to !== JSON.stringify(to ?? null) || !area) { if (k === 1) console.log(`[multi-frame] made ahead not used (copy ${MF_COPY}): ${!job ? "no job for this tracking" : job !== lastHeld.job ? "an older job" : !area ? "no area" : "another colour"}`); return null; }
  if (!job.made.has(k)) { job.made.set(k, null); return null; }
  const m = await job.made.get(k); if (!m) return null;
  if (m.area.some((v, q) => v !== area[q])) { if (k === 1) console.log(`[multi-frame] made ahead not used: another area ${m.area} / ${area}`); return null; }
  const a = m.hm as unknown as Record<string, unknown>, b = hm as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[key], y = b[key]; if (key === "m") continue; if (x !== y) { if (k === 1) console.log(`[multi-frame] made ahead not used: the outline's ${key} differs`); return null; } }
  if (m.hm.m !== hm.m) { if (m.hm.m.length !== hm.m.length) return null; for (let q = 0; q < hm.m.length; q += 1) if (m.hm.m[q] !== hm.m[q]) { if (k === 1) console.log("[multi-frame] made ahead not used: the outline's pixels differ"); return null; } }
  return m;
}
/** (Dec 9) what is behind the thing on a picture, kept once it is worked out (per tracked thing, picture and outline): the put takes it from here */
const behindWork = { ms: 0, n: 0 };
const behindOf: { tr: object | null } = { tr: null };
const behindKept = new WeakMap<object, Map<number, { hm: HalfMask; v: Behind | null }>>();
/** (Dec 10) the thing's own colours, read once on his picture (mendBehind.ts) */
const thingCols = new WeakMap<object, Colours>(), notCols = new WeakMap<object, Colours>();
/** (Dec 10 13:15, Arthur's agreed plan) THE CHANGE MAP's inputs, once per thing followed (changeMap.ts): HIS BODY followed by Meta as a
 *  second object (the same card, the same tracking; no change counted for it), the thing's own colours read on his picture, and the scenery
 *  round the thing's whole path (what each spot shows on most pictures). A camera that slides: no scenery (the spot stays empty). */
type MapAll = { own: Own; bodies: ReadonlyMap<number, HalfMask>; scenes: Scenes | null; inside: boolean; /** (Dec 12 14:10) a black thing on paper: the shoulder on every picture (hiddenLines.ts) */ joints: Joints | null };
const mapKept = shared("mapKeptSig", () => new WeakMap<object, { sig: string; p: Promise<MapAll | null>; scenes?: boolean }>());
/** (his body depends on the clip and his picture only: kept, so a second outline of the same thing does not follow him again) */
const bodyKept = shared("bodyKept", () => new Map<string, Promise<Map<number, HalfMask> | null>>());
/** (Dec 10 14:08, the change map) where Meta saw the thing on the 3 pictures each side of this one - one half-size outline */
function seenRound(tr: Tracked, k: number, R = 3): HalfMask | null {
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const ms: HalfMask[] = [];
  for (let j = k - R; j <= k + R; j += 1) { if (j === k) continue; const m = tr.masks.get(j); if (!m) continue; ms.push(m); x0 = Math.min(x0, m.x0); y0 = Math.min(y0, m.y0); x1 = Math.max(x1, m.x0 + m.w); y1 = Math.max(y1, m.y0 + m.h); }
  if (!ms.length) return null; const w = x1 - x0, h = y1 - y0, out = new Uint8Array(w * h); let count = 0;
  for (const m of ms) for (let v = 0; v < m.h; v += 1) for (let u = 0; u < m.w; u += 1) if (m.m[v * m.w + u]) { const q = (m.y0 + v - y0) * w + m.x0 + u - x0; if (!out[q]) { out[q] = 1; count += 1; } }
  return { x0, y0, w, h, m: out, count };
}
/** his body followed by Meta (one free run), kept per clip, picture and seed - the same run is never asked twice */
function bodyFor(file: (i: number) => string, count: number, own: number, seed: HalfMask, ownPic: Raw, prevDir: string): Promise<Map<number, HalfMask> | null> {
  const key = `${prevDir}|${own}|${seed.x0},${seed.y0},${seed.w},${seed.h},${seed.count}`; let got = bodyKept.get(key);
  if (!got) { got = (async () => {
    // (Dec 10 19:05, cost) followed on the same card right after the thing (samTrack.ts cardBodyOf): used when it started from exactly this
    // seed - figureSeed's own pick - so it is the same Meta run, without a second card, waking and reading. Otherwise asked as before.
    const pre = process.env.MF_CARD_BODY !== "0" ? cardBodyOf(dirname(file(0)), own) : null, had = pre ? await pre : null;
    if (had && sameMask(had.seed, seed)) { console.log(`[multi-frame] his body: from the same card (${had.masks.size} pictures)`); return new Map(had.masks); }
    if (pre) console.log(`[multi-frame] his body: ${had ? "the card started from another piece of ink" : "not followed on the same card"} - asked on its own`);
    const run = samRun(file, count, own, seed, ownPic.width >> 1, ownPic.height >> 1, { whole: false, free: true }); return (await run.done) ? new Map(run.masks) : null; })(); bodyKept.set(key, got); while (bodyKept.size > 8) bodyKept.delete(bodyKept.keys().next().value as string); got.then((v) => { if (!v) bodyKept.delete(key); }, () => bodyKept.delete(key)); while (bodyKept.size > 4) bodyKept.delete(bodyKept.keys().next().value!); }
  return got;
}
/* (Dec 10 17:10, tried and thrown out: asking his body's Meta run BESIDE the tracking. The card keeps only the newest job of a clip
   (serve2.py S.NEWEST) and runs one Meta job at a time - it could stop or hold the thing's own tracking. The tracking is never touched.) */
// (Dec 11 17:19, timed in the real app: the scenery took 8.3 s of the change map before a COLOUR change - it is used only when the thing
// is taken away. needScenes=false: not read; a map kept without it is never given to a take-away. MF_MAP_SCENES_ALWAYS=1: as before.)
function mapFor(sharp: Sharp, tr: Tracked, own: number, prevDir: string, names: readonly string[], stroke?: { x: number; y: number; w: number; h: number; bits: string } | null, needScenes = true): Promise<MapAll | null> {
  const withScenes = needScenes || process.env.MF_MAP_SCENES_ALWAYS === "1";
  const sig = sigOf(tr), had = mapKept.get(tr); if (had && had.sig === sig && (had.scenes || !withScenes)) return had.p;
  const job = (async (): Promise<MapAll | null> => {
    const file = (i: number) => join(prevDir, "layers", names[i]), count = names.length, ownPic = await readRaw(sharp, file(own)), thing0 = tr.masks.get(own) ?? null; if (!thing0) return null;
    const t0 = performance.now(); let bodies = new Map<number, HalfMask>();
    const fig = process.env.MF_MAP_BODY !== "0" ? figureSeed(ownPic, thing0) : null, him = partOfHim(thing0, fig), seed = him ? null : fig;   // (the thing is part of him: his body is what changes - not kept out, not followed)
    if (seed) { const got = bodyFor(file, count, own, seed, ownPic, prevDir); bodies = new Map((await got) ?? []); }
    const t1 = performance.now(), ownCol = ownColours(ownPic, thing0, bodies.get(own) ?? null);
    let scenes: Scenes | null = null; const slides = (tr.cam ?? []).some((c) => c && Math.abs(c.x) + Math.abs(c.y) > 1);
    if (!slides && process.env.MF_MAP_SCENERY !== "0" && withScenes) {
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (const m of tr.masks.values()) { if (!m) continue; x0 = Math.min(x0, m.x0); y0 = Math.min(y0, m.y0); x1 = Math.max(x1, m.x0 + m.w); y1 = Math.max(y1, m.y0 + m.h); }
      if (x1 > x0) { const W = ownPic.width, H = ownPic.height, area = { x0: Math.max(0, 2 * x0 - 6), y0: Math.max(0, 2 * y0 - 6), w: 0, h: 0 }; area.w = Math.min(W, 2 * x1 + 6) - area.x0; area.h = Math.min(H, 2 * y1 + 6) - area.y0;
        const step = Math.max(1, Math.floor(count / 40)), frames: SceneFrame[] = [];
        for (let k = 0; k < count; k += step) { const r = await readRaw(sharp, file(k)), c = new Uint8Array(4 * area.w * area.h); for (let y = 0; y < area.h; y += 1) c.set(r.data.subarray(4 * ((area.y0 + y) * r.width + area.x0), 4 * ((area.y0 + y) * r.width + area.x0 + area.w)), 4 * y * area.w);
          frames.push({ k, pic: { width: area.w, height: area.h, data: c }, ox: area.x0, oy: area.y0, thing: tr.masks.get(k) ?? null, body: bodies.get(k) ?? null }); }
        scenes = sceneryInTime(frames, ownCol, area); } }
    console.log(`[multi-frame] the change map: his body ${seed ? `followed on ${bodies.size} of ${count} pictures` : him ? "- the thing is part of him" : "- no figure on his picture"} (${((t1 - t0) / 1000).toFixed(1)} s), scenery ${scenes ? `${scenes.length} stretches` : "none"} (${((performance.now() - t1) / 1000).toFixed(1)} s)`);
    // (Dec 12 14:10, hiddenLines.ts) a BLACK thing taken off: the shoulder is found once, over the whole clip. MF_MAP_HIDDEN=0: off (as before)
    let joints: Joints | null = null; const mr = ownCol[4096], mg = ownCol[4097], mb = ownCol[4098];
    if (withScenes && process.env.MF_MAP_HIDDEN !== "0" && mr + mg + mb < 150 && Math.max(mr, mg, mb) - Math.min(mr, mg, mb) < 30) { const t2 = performance.now(), discs = discsOf(tr.masks, count), looks: (JointLook | null)[] = new Array(count).fill(null); let nx = 0, whole = 0, seen = 0; const behind = new Array<number>(count).fill(0);
      // ONLY A SOLID BLACK BALL (a stick figure's head). Anything else - a wheel with spokes, a hat, a limb - is taken off exactly as before
      if (discs) await Promise.all(Array.from({ length: 6 }, async () => { for (let k = nx++; k < count; k = nx++) { const m = tr.masks.get(k); if (!m || !m.count) continue; const r = await readRaw(sharp, file(k)), o = ownShape(m, discs[k]); if (o.disc) { seen += 1; if (paperIn(r, o.disc) <= 0.03) whole += 1; behind[k] = sceneBehind(r, o.disc); } looks[k] = jointLook(r, 0, 0, o.m); } }));
      const ball = Boolean(discs) && seen >= 0.5 * looks.filter(Boolean).length && whole >= 0.9 * seen, scenic = behind.filter((v) => v >= 0.04).length; if (ball && scenic <= 0.1 * seen) joints = { ...jointsOf(looks), discs, scene: behind.map((v) => v > 0.16) }; if (!joints) console.log(`[multi-frame] the hidden lines: ${ball ? `scenery behind it on ${scenic} of ${seen}` : `not a solid black ball (${discs ? `whole on ${whole} of ${seen}` : "not round"})`} - taken off the usual way`); else console.log(`[multi-frame] the hidden lines: ${joints.onPaper ? "a black thing on paper" : "not on paper"}, ${discs ? `a round thing, ${discs[0].toFixed(1)}` : "not round"}, lines ${joints.t.toFixed(1)} thick, the shoulder found on ${joints.at.filter(Boolean).length} of ${count} pictures (${((performance.now() - t2) / 1000).toFixed(1)} s)`); }
    return { own: ownCol, bodies, scenes, inside: strokeFillsInside(ownPic, thing0, bodies.get(own) ?? null, stroke), joints };
  })();
  mapKept.set(tr, { sig, p: job, scenes: withScenes }); job.catch(() => mapKept.delete(tr)); return job;
}
async function behindNear(tr: Tracked, count: number, read: (i: number) => Promise<Raw>, i: number, hm: HalfMask, own?: number): Promise<Behind | null> {
  // (kept for ONE thing only - the one he is on: a big thing's 84 answers are about 100 MB, and the server's memory is small)
  if (behindOf.tr && behindOf.tr !== tr) behindKept.delete(behindOf.tr); behindOf.tr = tr;
  let kept = behindKept.get(tr); if (!kept) { kept = new Map(); behindKept.set(tr, kept); }
  const same = (p: HalfMask) => { if (p === hm) return true; if (p.x0 !== hm.x0 || p.y0 !== hm.y0 || p.w !== hm.w || p.h !== hm.h || p.count !== hm.count || p.m.length !== hm.m.length) return false; for (let q = 0; q < p.m.length; q += 1) if (p.m[q] !== hm.m[q]) return false; return true; };
  const had = kept.get(i); if (had && same(had.hm)) return had.v;
  let crops = nearCrops.get(tr); if (!crops) { crops = readCrops(count, tr.masks, read); nearCrops.set(tr, crops); crops.catch(() => undefined); }
  const cr = await crops, again = kept.get(i); if (again && same(again.hm)) return again.v;
  // (Dec 10, speed: the helper threads work it out side by side - behindPool.ts; the same code, the same answer. No helper: right here, as before)
  if (process.env.MF_BEHIND_POOL !== "0") { const base = ((await tr.still?.catch(() => null)) ?? null) as Still | null, c = tr.cam?.[i], r = await behindPool().run(cr, () => ({ count, masks: tr.masks, crops: cr, still: base }), { i, hm, own, cam: c ? [c.x, c.y] : null }).catch(() => undefined);
    const again3 = kept.get(i); if (again3 && same(again3.hm)) return again3.v;
    if (r) { behindWork.ms += r.ms; behindWork.n += 1; kept.set(i, { hm, v: r.v }); return r.v; } }
  const st = await stillHere(tr, i).catch(() => null), again2 = kept.get(i); if (again2 && same(again2.hm)) return again2.v;
  const t0 = performance.now(), oc0 = own !== undefined ? cr.get(own) : undefined, om0 = own !== undefined ? tr.masks.get(own) : undefined; let not = notCols.get(tr); if (not === undefined && oc0 && om0) { not = onlyThingColours(oc0, om0); notCols.set(tr, not); }
  let v = behindOn(i, count, new Map(tr.masks).set(i, hm), cr, st, not ?? null);
  // (Dec 10, Arthur: "when I erase something and the stick figure is holding it, it actually erases a body part") what is not the thing stays, and a line the thing cut is joined again (mendBehind.ts)
  if (own !== undefined && process.env.MF_MEND !== "0") { const hc = cr.get(i), oc = cr.get(own), om = tr.masks.get(own); if (hc && oc && om) { let col = thingCols.get(tr); if (!col) { col = thingColours(oc, om); thingCols.set(tr, col); } try { v = mendBehind(hc, hm, col, v); } catch { /* as before */ } } }
  behindWork.ms += performance.now() - t0; behindWork.n += 1; kept.set(i, { hm, v }); return v;
}
/** (Dec 8 18:05) the edit's shape on his own picture, made once per thing and colour (shapeClip.ts), laid on picture hm */
const shapes = new WeakMap<object, Map<string, Promise<Shape | null>>>(), fitsOf = new WeakMap<Shape, Map<number, Clip | null>>();
async function clipNear(sharp: Sharp, tr: Tracked, tk: { own: number }, to: readonly number[] | null, ownFile: string, ownHm: HalfMask | null, hm: HalfMask, pic: Raw, at: number): Promise<Clip | null> {
  if (!ownHm) return null;
  let m = shapes.get(tr); if (!m) { m = new Map(); shapes.set(tr, m); } const key = JSON.stringify(to);
  let p = m.get(key);
  if (!p) { p = (async () => { const before = await readRaw(sharp, ownFile), after = { width: before.width, height: before.height, data: new Uint8Array(before.data) };
      applyHere(after, { hm: await lookOn(sharp, ownFile, tr.masks.get(tk.own), ownHm, false), edit: { to, mid: tr.mid, one: true, ...(isInk(tr, tr.masks.get(tk.own)) ? { ink: true } : {}), ...(tr.mk ? { mk: tr.mk } : {}) }, flip: false, still: null });
      return shapeFrom(before, after, ownHm); })(); m.set(key, p); }
  const sh = await p; let c = sh ? clipOn(sh, hm) : null; if (!sh || !c) return null;
  if (process.env.MF_CLIP_STEADY !== "0") { let f = fitsOf.get(sh); if (!f) { f = new Map(); fitsOf.set(sh, f); } const fits = f;
    const near = [-2, -1, 0, 1, 2].map((k) => { const j = at + k, m = k === 0 ? hm : tr.masks.get(j); if (!m) return null; if (k !== 0 && fits.has(j)) return fits.get(j)!; const v = clipOn(sh, m); if (k !== 0) fits.set(j, v); return v; });
    c = steady(c, near, hm); }
  return process.env.MF_CLIP_SNAP !== "0" ? snapOn(c, hm, pic) : c;
}
/** (Dec 9, Arthur: "Edits take under 10 seconds") where the put's time goes, summed over the helper lanes; one line when a version is made */
const mfClock: Record<string, number> = {};
async function mfT<T>(k: string, p: Promise<T> | T): Promise<T> { const t0 = performance.now(); try { return await p; } finally { mfClock[k] = (mfClock[k] ?? 0) + performance.now() - t0; } }
async function stillHere(tr: Tracked, i: number): Promise<Still | null> { const st = (await tr.still) ?? null, c = tr.cam?.[i]; return st && c && (c.x || c.y) ? slideStill(st, c.x, c.y) : st; }
export async function makeFixVersion(input: { prevDir: string; newDir: string; knownAs?: string; blocks: readonly V1FixBlock[]; ops: readonly V1FixOp[]; mirror: boolean; sourceDirs?: Readonly<Record<number, string>> }): Promise<{ pictures: number; changed: number; missed: number }> {
  // (knownAs = the folder this version will be moved to and known by: its own report says THAT place)
  const { prevDir, newDir, blocks, ops, mirror } = input, knownAs = input.knownAs ?? newDir; applyAt.t = Date.now(); aheadUsed.n = 0; console.log(`[multi-frame] ${hms()} the change begins (${ops.length} pictures)`);
  for (const op of ops) tellGone(op);
  const sharp = (await import("sharp")).default;
  const part = `${newDir}.part`;
  rmSync(part, { recursive: true, force: true });
  if (existsSync(newDir)) throw new Error("that version exists");
  try {
    linkCopy(prevDir, part);
    const names = pngNames(join(prevDir, "layers"));
    if (!names.length || names.length !== blocks.reduce((t, b) => t + b.frames, 0)) throw new Error("the pictures and the parts do not add up");
    // every file that holds picture i: the one the app shows, the block's painted picture and the block's shape (what H3 is shown)
    const filesOf = (i: number): { rel: string; shape: boolean }[] => {
      const b = blocks.find((x) => i >= x.firstFrame && i < x.firstFrame + x.frames);
      if (!b) throw new Error("a picture is in no part");
      const bdir = join("blocks", b.id), info = JSON.parse(readFileSync(join(prevDir, bdir, "block.json"), "utf8")) as { layers?: string; figure?: string };
      if (!info.layers || !info.figure) throw new Error("this animation keeps no pictures of its own");
      const local = pad4(i - b.firstFrame), k = join(bdir, info.layers, info.figure, `k${local}.png`), s = join(bdir, info.layers, "shapes", `s${local}.png`);
      if (!existsSync(join(prevDir, k)) || !existsSync(join(prevDir, s))) throw new Error("this animation keeps no pictures of its own");
      return [{ rel: join("layers", names[i]), shape: false }, { rel: k, shape: false }, { rel: s, shape: true }];
    };
    // (missedAt = the pictures a pointed-at thing could not be made out on; looked = what WAS found of a black / grey thing, per picture)
    const missedAt = new Set<number>(), looked = new Map<number, GreyFound>();
    const fitOwn = new Map<number, Promise<Raw | null>>(), fitStat = { fitted: 0, hairs: 0 };
    let himJob: Promise<Awaited<ReturnType<typeof whoIsRead>>> | null = null;
    const sceneryJobs = new Map<number, Promise<OnScenery | null>>();
    let cleanLayers: string | null = null;   // (where the clip is as the AI made it: what is in front of a riding drawing was asked there, rideSeen.ts)
    const inkJobs = new Map<string, Promise<{ map: Map<number, Uint8Array>; colour: [number, number, number] | null }>>();
    const greyFull = (rc: FixRecolor) => (rc.max - 200) / (rc.grey?.many ? 1.4 : 1.8);
    const firstSource = (op: V1FixOp): string => {
      const mine = filesOf(op.picture), from = op.copyOf === undefined || op.copyOf === null ? mine : filesOf(op.copyOf), other = op.copyOf === undefined || op.copyOf === null ? input.sourceDirs?.[op.picture] : undefined;
      return other && existsSync(join(other, from[0].rel)) ? join(other, from[0].rel) : join(prevDir, from[0].rel);
    };
    const one = async (op: V1FixOp, over?: GreyFound) => {
      const mine = filesOf(op.picture), from = op.copyOf === undefined || op.copyOf === null ? mine : filesOf(op.copyOf);
      const drawn = op.draw ? { ...(await readRaw(sharp, Buffer.from(op.draw.png, "base64"))), x: op.draw.x, y: op.draw.y } : null;
      const patch = op.recolor && op.cover ? { ...(await readRaw(sharp, Buffer.from(op.cover.png, "base64"))), x: op.cover.x, y: op.cover.y } : null;
      const written = new Map<number, string>();   // the source file (its inode) -> the new file already made from it
      for (let t = 0; t < mine.length; t += 1) {
        const other = op.copyOf === undefined || op.copyOf === null ? input.sourceDirs?.[op.picture] : undefined;
        const target = join(part, mine[t].rel), source = other && existsSync(join(other, from[t].rel)) ? join(other, from[t].rel) : join(prevDir, from[t].rel), ino = statSync(source).ino;
        unlinkSync(target);   // (never written in place: the version before shares these bytes)
        // (Dec 3 night: a DUPLICATED project kept the same picture as three files, so every change was worked out and stored three times) the same bytes, the same way round = the same answer
        const size = statSync(source).size, flipped = mine[t].shape && mirror, like = mine.findIndex((m, j) => { if (j >= t || (m.shape && mirror) !== flipped) return false; const one1 = other && existsSync(join(other, from[j].rel)) ? join(other, from[j].rel) : join(prevDir, from[j].rel); return statSync(one1).size === size && readFileSync(one1).equals(readFileSync(source)); });
        const twin = written.get(ino) ?? (like >= 0 ? join(part, mine[like].rel) : undefined);
        if (twin) { linkSync(twin, target); continue; }
        if (op.inkPart !== undefined && op.picture !== op.inkPart && (op.inkSeed || !op.recolor)) {
          // (Nov 30 12:30) the part he rubbed out, found on THIS picture along the figure's own lines - or this picture stays exactly as it was
          // (17:25: a PAINT on the part = recolour it in his colour; a rub-out = take it off)
          const paint = op.inkSeed ?? null, key = `${prevDir}|${op.inkPart}|${paint ? paint.png.slice(0, 200) + paint.x + "," + paint.y : JSON.stringify(op.erase ?? [])}`;
          let job = inkJobs.get(key);
          if (!job) {
            job = (async () => {
              let seedMarks = op.erase ?? [], colour: [number, number, number] | null = null;
              if (paint) {
                const pr = await readRaw(sharp, Buffer.from(paint.png, "base64")), bits = new Uint8Array(Math.ceil(pr.width * pr.height / 8)), rs: number[] = [], gs: number[] = [], bs: number[] = [];
                for (let i = 0; i < pr.width * pr.height; i += 1) if (pr.data[i * 4 + 3] > 128) { bits[i >> 3] |= 128 >> (i & 7); rs.push(pr.data[i * 4]); gs.push(pr.data[i * 4 + 1]); bs.push(pr.data[i * 4 + 2]); }
                const med = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0;
                if (!rs.length) return { map: new Map<number, Uint8Array>(), colour: null };
                colour = [med(rs), med(gs), med(bs)];
                seedMarks = [{ x: paint.x, y: paint.y, w: pr.width, h: pr.height, bits: Buffer.from(bits).toString("base64") }];
              }
              const map = await followInkPart((i) => readRaw(sharp, join(prevDir, "layers", names[i])), names.length, op.inkPart!, seedMarks, { recolour: Boolean(paint) }).catch(() => new Map<number, Uint8Array>());
              return { map, colour };
            })();
            inkJobs.set(key, job);
          }
          const res = await job;
          // (a paint the part follower does not see as a part of a figure: the older way does it, as before)
          if (paint && !res.map.size) { delete (op as { inkPart?: number }).inkPart; }
          else {
          const m = res.map.get(op.picture), r0 = m ? await readRaw(sharp, source) : null;
          let changed = 0;
          if (m && r0 && r0.width * r0.height === m.length) {
            const W = r0.width, flip = mine[t].shape && mirror, col = res.colour;
            for (let p = 0; p < m.length; p += 1) if (m[p]) { const x = p % W, q = flip ? p - x + (W - 1 - x) : p; if (!r0.data[q * 4 + 3]) continue;
              if (col) { r0.data[q * 4] = col[0]; r0.data[q * 4 + 1] = col[1]; r0.data[q * 4 + 2] = col[2]; } else r0.data[q * 4 + 3] = 0; changed += 1; }
          }
          if (!changed || !r0) linkSync(source, target);
          else writeFileSync(target, await sharp(r0.data, { raw: { width: r0.width, height: r0.height, channels: 4 } }).png({ compressionLevel: 3 }).toBuffer());
          written.set(ino, target); continue;
          }
        }
        if (!op.erase?.length && !drawn && !op.recolor) linkSync(source, target);   // a plain copy of another picture: the animator's own file, byte for byte
        else {
          // (the change is made on the picture as he SEES it, and only what it touched is written back: seenOnPage.ts)
          // (Dec 10 18:28: the press read every picture even when its change was MADE AHEAD - 13 s of a 13 s press on a busy Mac) read only when needed
          let src = null as unknown as Raw; const needSrc = async (): Promise<Raw> => (src ??= await mfT("read", readRaw(sharp, source)));
          // (Dec 10 22:45) HIS DRAWING ON THIS PICTURE, MADE AHEAD while he looked at the outline (attachAhead): taken only when it was made from
          // this very file, the same drawing and the same outline of the thing here - and his box on this frame agrees with what was followed
          if (op.recolor?.attach && op.recolor.track && op.draw && drawn && !op.erase?.length && !op.cover && !op.rub?.length && !other && (op.copyOf === undefined || op.copyOf === null) && from[t].rel === join("layers", names[op.picture]) && !(mine[t].shape && mirror) && process.env.MF_ATTACH_AHEAD !== "0") {
            const tkA = op.recolor.track, fileA = (i: number) => join(prevDir, "layers", names[i]), trA = await trackOn(sharp as never, fileA, names.length, tkA, (i) => readSeen(sharp, fileA(i)));
            if (trA) { await trA.done; await restoreDrags(sharp as never, fileA, names.length, tkA, (i) => readSeen(sharp, fileA(i)));
              const hmA = decidedMask(fileA(0), tkA, op.picture, trA).m, ownA = trA.masks.get(tkA.own), mv = op.move;
              const moved = Boolean(mv && op.picture !== tkA.own && ownA && !trA.body && !trA.gone && !trA.ai && (!hmA || Math.hypot(hmA.x0 + hmA.w / 2 - (ownA.x0 + ownA.w / 2 + mv.dx / 2), hmA.y0 + hmA.h / 2 - (ownA.y0 + ownA.h / 2 + mv.dy / 2)) > 0.5 * Math.max(ownA.w, ownA.h) + 10));
              const pre = moved ? null : await mfT("ahead", takeAttach(trA, op.picture, drawSig(op.draw), hmA));
              if (pre) { aheadUsed.n += 1; if (t === 0) { if (!pre.attached) missedAt.add(op.picture); else missedAt.delete(op.picture); }
                if (!pre.png) linkSync(source, target); else writeFileSync(target, pre.png); written.set(ino, target); continue; } }
          }
          // (Nov 30, speed) a change the brain puts on a thing it followed touches only the thing and a little round it: only that part
          // of the picture is turned into what he sees and looked at again (the box round the thing + 64 pixels)
          let area: [number, number, number, number] | undefined;
          if (op.recolor?.track && !op.recolor.grow && !op.recolor.place && !op.erase?.length && !op.draw && !op.cover && !op.rub?.length) {
            const tk0 = op.recolor.track, tr0 = await trackOn(sharp as never, (i) => join(prevDir, "layers", names[i]), names.length, tk0, (i) => readSeen(sharp, join(prevDir, "layers", names[i])));
            if (tr0) await tr0.done;
            if (tr0) await restoreDrags(sharp as never, (i) => join(prevDir, "layers", names[i]), names.length, tk0, (i) => readSeen(sharp, join(prevDir, "layers", names[i])));
            const hm0 = tr0 ? decidedMask(join(prevDir, "layers", names[0]), tk0, op.picture, tr0).m : null, own0 = tr0?.masks.get(tk0.own);
            // (only when the box he left agrees with what was followed: else the thing is looked for under his box, anywhere)
            const agrees = hm0 && own0 && (!op.move || Math.hypot(hm0.x0 + hm0.w / 2 - (own0.x0 + own0.w / 2 + op.move.dx / 2), hm0.y0 + hm0.h / 2 - (own0.y0 + own0.h / 2 + op.move.dy / 2)) <= 0.5 * Math.max(own0.w, own0.h) + 10);
            if (hm0 && agrees) { const W = src ? src.width : ((await sharp(source).metadata()).width ?? (await needSrc()).width), M = 64, lx0 = hm0.x0 * 2 - M, lx1 = (hm0.x0 + hm0.w) * 2 + M, flip = mine[t].shape && mirror;
              area = [flip ? W - 1 - lx1 : lx0, hm0.y0 * 2 - M, flip ? W - 1 - lx0 : lx1, (hm0.y0 + hm0.h) * 2 + M]; }
          }
          // (Nov 30 22:06, Arthur: "10 times faster") the brain's change on a thing it followed is made on a HELPER THREAD (applyPool.ts):
          // the very same code and inputs as below, side by side on the Mac's other cores. Anything else goes the way below, as before.
          if (op.recolor?.track && !op.erase?.length && !drawn && !op.cover) {
            const tk = op.recolor.track, tr = await mfT("track", trackOn(sharp as never, (i) => join(prevDir, "layers", names[i]), names.length, tk, (i) => readSeen(sharp, join(prevDir, "layers", names[i]))));
            if (tr) {
              await mfT("track", tr.done);
              await restoreDrags(sharp as never, (i) => join(prevDir, "layers", names[i]), names.length, tk, (i) => readSeen(sharp, join(prevDir, "layers", names[i])));
              let hm = tk && tr ? decidedMask(join(prevDir, "layers", names[0]), tk, op.picture, tr).m : null;
              if (process.env.MF_DUMP_MASKS && hm) { const b = Buffer.alloc((hm.w * hm.h + 7) >> 3); for (let q = 0; q < hm.w * hm.h; q += 1) if (hm.m[q]) b[q >> 3] |= 128 >> (q & 7); (await import("node:fs")).appendFileSync(process.env.MF_DUMP_MASKS, JSON.stringify({ k: op.picture, mask: { x0: hm.x0, y0: hm.y0, w: hm.w, h: hm.h, count: hm.count, bits: b.toString("base64") } }) + "\n"); }   // (a test's look at the mask each picture is put with; off unless set)
            if (tk && tr && op.move && op.picture !== tk.own) {
              const own = tr.masks.get(tk.own), bx = own ? own.x0 + own.w / 2 + op.move.dx / 2 : 0, by = own ? own.y0 + own.h / 2 + op.move.dy / 2 : 0;
              const off = (m: { x0: number; y0: number; w: number; h: number }) => Math.hypot(m.x0 + m.w / 2 - bx, m.y0 + m.h / 2 - by);
              if (own && !tr.body && !tr.gone && !tr.ai && (!hm || off(hm) > 0.5 * Math.max(own.w, own.h) + 10)) {   // (an arm or a leg: what he dragged was told at once; a box the page put between two frames is no fact; Dec 5, Fable B: the AI tracker already holds every drag he made, from the whole clip - nothing is looked for again while it is put)
                const file = (i: number) => join(prevDir, "layers", names[i]);
                const under = await trackFromBox(sharp as never, file, names.length, tk, (i) => readSeen(sharp, file(i)), { picture: op.picture, dx: op.move.dx, dy: op.move.dy }, op.picture, op.picture).catch(() => null);
                const m = under && typeof under === "object" ? under.get(op.picture) : undefined; if (m) hm = m;
              }
            }
              const flip = mine[t].shape && mirror;
              // (Dec 4, row 7f) a thing taken off him: what it covered of HIM comes back (bodyBack.ts). Not when he himself is taken out.
              const takenOff = op.recolor.to === null && !op.recolor.place && !op.recolor.fade && !op.recolor.grow && !flip && Boolean(tr.gone) && tr.way !== "man" && !(tr.way === "one path" && process.env.MF_PUT !== "old"), /* (Dec 6: the one path's put changes the thing's own pixels and nothing else - the body reader's redrawing of him is not laid over it: measured blobs of 664 and 5,808 px outside the thing, and 10-40 s of body reading) */ before = takenOff && hm ? (await needSrc(), { width: src.width, height: src.height, data: new Uint8Array(src.data) }) : null;   // (a copy: a Buffer's slice is the same bytes)
              // (Dec 8 17:45, Arthur: "you would be headless") a take-off: what is behind it comes from the pictures nearest in time (fillBehind.ts)
              // (Dec 10 13:15, Arthur's agreed plan) A TAKE-OFF OR A RECOLOUR FOLLOWS THE CHANGE MAP (changeMap.ts): no fill from the nearest pictures, no look, no shape rules
              // (Dec 10 14:31, seen in Chrome: he pressed "The whole thing" after "Only what I painted" - the tracking kept the first answer's
              // "a part" mark on its outlines, and his whole-thing take-off went the old way: white soil, ghost leaves. HIS CHOICE decides.)
              const wholeAsked = (op.recolor.track as { part?: boolean } | undefined)?.part === false;
              const mapJ = hm && (!hm.isPart || wholeAsked || (process.env.MF_MAP_PART !== "0" && op.recolor.to !== null && (process.env.MF_MAP_PART_INK === "0" || isInk(tr, tr.masks.get(tk!.own))))) && !flip && !op.recolor.fade && !op.recolor.place && !op.recolor.grow && tr.way === "one path" && process.env.MF_PUT !== "old" && process.env.MF_MAP !== "0"
                ? await mfT("behind", mapFor(sharp, tr, tk!.own, prevDir, names, tk as never, op.recolor.to === null).catch((e) => { console.error("[multi-frame] the change map:", e); return null; })) : null;
              // (Dec 10 18:55: the made-ahead change is taken BEFORE this picture's scenery, look and checks are worked out - they were made and
              //  thrown away on every picture. With the change map, noUnder and stillPut are always false and clip always null: nothing else changes.)
              { const pre = mapJ && hm && !before && process.env.MF_AHEAD !== "0" ? await mfT("ahead", takeAhead(tr, op.picture, op.recolor.to, hm, area)) : null;
                if (pre) { aheadUsed.n += 1; if (t === 0) { if (!pre.n) missedAt.add(op.picture); else missedAt.delete(op.picture); }
                  if (!pre.changed || !pre.png) linkSync(source, target); else writeFileSync(target, pre.png); written.set(ino, target); continue; } }
              const back = mapJ ? (op.recolor.to === null && mapJ.scenes ? sceneryAt(mapJ.scenes, op.picture) : null) : hm && !hm.isPart && !flip && op.recolor.to === null && !op.recolor.fade && !op.recolor.place && !op.recolor.grow && tr.way === "one path" && process.env.MF_PUT !== "old" && process.env.MF_FILL_BEHIND !== "off" && process.env.MF_FILL_NEAR !== "0"
                ? await mfT("behind", behindNear(tr, names.length, (i) => readRaw(sharp, join(prevDir, "layers", names[i])), op.picture, hm, tk!.own).catch(() => null)) : null;
              // (Dec 8 18:05, Arthur: "no rough outlines, no pixelated stuff") the edit's exact shape on his picture, laid onto this one (shapeClip.ts) - recolours only: a rub-out's edge is the fill behind (fillBehind.ts); the shape on a rub-out only ever left bits (c941 circle, 19:20)
              const clip = !mapJ && hm && !flip && op.recolor.to !== null && !op.recolor.fade && !op.recolor.place && !op.recolor.grow && tr.way === "one path" && process.env.MF_PUT !== "old" && process.env.MF_CLIP !== "0"
                ? await clipNear(sharp, tr, tk!, op.recolor.to, join(prevDir, "layers", names[tk!.own]), decidedMask(join(prevDir, "layers", names[0]), tk!, tk!.own, tr).m ?? tr.masks.get(tk!.own) ?? null, hm, await needSrc(), op.picture).catch(() => null) : null;
              const hmLook = mapJ && hm ? { ...hm, map: { own: mapJ.own, body: mapJ.bodies.get(op.picture) ?? null, seen: seenRound(tr, op.picture), inside: mapJ.inside, ...(op.recolor.to === null ? { lama: await lamaFor(sharp, prevDir, tk!.own, op.picture), ...(mapJ.joints?.onPaper && !mapJ.joints.scene?.[op.picture] ? { hidden: { joint: mapJ.joints.at[op.picture] ?? null, disc: mapJ.joints.discs?.[op.picture] ?? 0, t: mapJ.joints.t, pic: op.picture } } : {}) } : {}) } } : hm ? await mfT("look", lookOn(sharp, join(prevDir, "layers", names[tk!.own]), tr.masks.get(tk!.own), hm, flip)) : null, stillPut = hm && !mapJ && !(op.recolor.to && !op.recolor.fade) ? await mfT("still", tr.still!) : null;   /* (the change map never uses the old still place) */
              const noUnder = !mapJ && hm && op.recolor.to === null && tr.way === "one path" && process.env.MF_PUT !== "old" ? !(await mfT("under", underWanted(sharp, tr, tk!, prevDir, names))) : false;
              await needSrc(); const r = hm ? await mfT("put", applyPool().run(src, { area, hm: noUnder ? { ...hmLook!, noUnder: true } : hmLook!, edit: { to: op.recolor.to, mid: tr.mid, ...(tr.way === "one path" && process.env.MF_PUT !== "old" ? { one: true } : {}), ...(isInk(tr, tr.masks.get(tk!.own)) ? { ink: true } : {}), ...(tr.mk ? { mk: tr.mk } : {}), ...(op.recolor.fade ? { fade: op.recolor.fade } : {}), ...(op.recolor.grow ? { grow: op.recolor.grow } : {}), ...(back ? { behind: back } : {}), ...(clip ? { clip } : {}), ...(op.recolor.place ? { place: await placeWhole(tr, tk!, op.picture, hm, op.recolor.place, (i) => readRaw(sharp, join(prevDir, "layers", names[i]))) } : {}) }, flip, still: stillPut ?? null, ...(tr.cam?.[op.picture] ? { shift: [tr.cam[op.picture]!.x, tr.cam[op.picture]!.y] as [number, number] } : {}) })) : { n: 0, changed: false };
              if (t === 0) { if (!r.n) missedAt.add(op.picture); else missedAt.delete(op.picture); }
              if (before && r.changed) { himJob ??= (async () => { const file = (i: number) => join(prevDir, "layers", names[i]), cl = cleanOf(file, names.length), home = dirname(cl(0)); await bodyAhead(sharp as never, cl, names.length, home).catch(() => undefined); return whoIsRead(names.length, home, 90000).catch(() => null); })(); const him = await himJob; if (him) bodyBack(before, src, him, op.picture); }
              if (!r.changed) { linkSync(source, target); written.set(ino, target); continue; }
              writeFileSync(target, await mfT("write", sharp(src.data, { raw: { width: src.width, height: src.height, channels: 4 } }).png({ compressionLevel: 3 }).toBuffer()));
              written.set(ino, target); continue;
            }
          }
          await needSrc(); let seen = seenOnPage(src, area), raw = seen.pic, rawPut = 0;
          // (Dec 6, the one path: its put is made on the picture's RAW pixels here too - every pixel keeps its strength; what he rubbed out and drew is then laid on what he sees, as before)
          const tracked = (...a: Parameters<typeof applyTracked> extends [unknown, ...infer R] ? R : never): number => { if (!isOnePut(a[0], a[1])) return applyTracked(raw, ...a); seen.back(); const k = applyTracked(src as never, ...a); rawPut += k; seen = seenOnPage(src, area); raw = seen.pic; return k; };
          // (the shape is the picture before it is mirrored for the screen: when the two are not one file, the fix is put on it mirrored)
          // (a fill first, on the picture's own colours; then what he rubbed out and drew)
          // (the thing is not found on this picture: his own patch goes there, where the thing should be - never silently nothing)
          let attachOp = false, attached = false;
          if (op.recolor) {
            const flip = mine[t].shape && mirror, note: { found?: GreyFound } = {};
            // (over = the thing as it was made out in the second look, below: painted as that)
            // (Nov 29 21:45) the piece map: the thing where it really is on this picture, the change on its own pixels
            const tk = op.recolor.track, tr = tk ? await trackOn(sharp as never, (i) => join(prevDir, "layers", names[i]), names.length, tk, (i) => readSeen(sharp, join(prevDir, "layers", names[i]))) : null;
            if (tr) await tr.done;
            if (tk && tr) await restoreDrags(sharp as never, (i) => join(prevDir, "layers", names[i]), names.length, tk, (i) => readSeen(sharp, join(prevDir, "layers", names[i])));
            let hm = tk && tr ? decidedMask(join(prevDir, "layers", names[0]), tk, op.picture, tr).m : null;
            // (Nov 30, Arthur: "it doesn't really learn. It just repeats the same mistakes") WHAT HE SEES IS WHAT CHANGES: the blue box
            // he left on this frame says where the thing is. Where the followed thing is somewhere else (the server forgot his
            // correction, or he dragged the box and nothing was looked at again), the thing is found again UNDER HIS BOX, now.
            if (tk && tr && op.move && op.picture !== tk.own) {
              const own = tr.masks.get(tk.own), bx = own ? own.x0 + own.w / 2 + op.move.dx / 2 : 0, by = own ? own.y0 + own.h / 2 + op.move.dy / 2 : 0;
              const off = (m: { x0: number; y0: number; w: number; h: number }) => Math.hypot(m.x0 + m.w / 2 - bx, m.y0 + m.h / 2 - by);
              if (own && !tr.body && !tr.gone && !tr.ai && (!hm || off(hm) > 0.5 * Math.max(own.w, own.h) + 10)) {   // (an arm or a leg: what he dragged was told at once; a box the page put between two frames is no fact; Dec 5, Fable B: the AI tracker already holds every drag he made, from the whole clip - nothing is looked for again while it is put)
                const file = (i: number) => join(prevDir, "layers", names[i]);
                const under = await trackFromBox(sharp as never, file, names.length, tk, (i) => readSeen(sharp, file(i)), { picture: op.picture, dx: op.move.dx, dy: op.move.dy }, op.picture, op.picture).catch(() => null);
                const m = under && typeof under === "object" ? under.get(op.picture) : undefined; if (m) hm = m;
              }
            }
            // (Dec 2) HIS DRAWING ADDED to the thing (an extra arm, a longer tail): on this frame it goes where the thing went, turned
            // as the thing turned there - the thing itself is not touched. Not there / not sure: this frame stays as it was.
            if (op.recolor.attach) {
              // (Dec 2 / Dec 7 / Dec 8 / Dec 10: his drawing goes with the thing - attachOnto says how, for the button and the made-ahead copy alike)
              if (tr && tk && drawn) attached = await attachOnto(raw, tr, tk, names.length, op.picture, hm, drawn, Boolean(flip));
              if (t === 0) { if (!attached) missedAt.add(op.picture); else missedAt.delete(op.picture); }
              attachOp = true;
            }
            const hmL = attachOp ? hm : hm && tr && tk ? await lookOn(sharp, join(prevDir, "layers", names[tk.own]), tr.masks.get(tk.own), hm, flip) : hm;
            const n = attachOp ? 1 : tr ? (hmL ? tracked(hmL, { to: op.recolor.to, mid: tr.mid, ...(tr.way === "one path" && process.env.MF_PUT !== "old" ? { one: true } : {}), ...(isInk(tr, tr.masks.get(tk!.own)) ? { ink: true } : {}), ...(tr.mk ? { mk: tr.mk } : {}), ...(op.recolor.fade ? { fade: op.recolor.fade } : {}), ...(op.recolor.grow ? { grow: op.recolor.grow } : {}), ...(op.recolor.place ? { place: await placeWhole(tr, tk!, op.picture, hmL, op.recolor.place, (i) => readRaw(sharp, join(prevDir, "layers", names[i]))) } : {}) }, flip, op.recolor.to && !op.recolor.fade ? null : await stillHere(tr, op.picture)) : 0)
              : over && op.recolor.grey ? (op.recolor.to ? paintGrey(raw, { ...over, mask: over.mask.slice() }, op.recolor.grey, op.recolor.to, flip) : clearGrey(raw, { ...over, mask: over.mask.slice() }, flip))
              : applyRecolor(raw, op.recolor, flip, op.move ?? { dx: 0, dy: 0 }, t === 0 && op.recolor.grey ? note : undefined, false, `p${op.picture}`);
            if (t === 0 && !attachOp) {
              if (note.found) looked.set(op.picture, note.found);
              // (several things of a kind, and clearly fewer pixels than they all have: one of them could not be made out here - counted, so it is said.
              // Not at "a bit fewer": two gloves held one in front of the other show fewer pixels and are both there.)
              if (!n || (op.recolor.grey?.many && n < 0.55 * greyFull(op.recolor))) missedAt.add(op.picture); else missedAt.delete(op.picture);
            }
            // (Nov 30 council: the brain's thing not found here = this frame stays EXACTLY as it was - never his drawing pasted, never his
            // box rubbed out. Only the older ways keep their stand-ins.)
            if (!n && patch && !op.recolor.track) applyFix(raw, [], patch, mine[t].shape && mirror, op.move);
            // (he showed where the thing is on this picture himself, and it cannot be made out there: what is in his box goes)
            if (!n && !over && !op.recolor.track && op.rub?.length && op.recolor.to === null) { applyFix(raw, op.rub, null, flip, op.move, true); if (t === 0) missedAt.delete(op.picture); }
          }
          // (Dec 3 night) a drawing on the scenery lies behind who walks in front of it (behindHim.ts)
          let shown = drawn;
          if (drawn && op.scenery !== undefined && op.picture !== op.scenery && !op.move?.rot && (op.move?.scale ?? 1) === 1 && !op.recolor && !op.erase?.length) {
            const own = op.scenery, box = { x: drawn.x, y: drawn.y, w: drawn.width, h: drawn.height }; let job = sceneryJobs.get(own);
            if (!job) { job = (async () => { const file = (i: number) => join(prevDir, "layers", names[i]), cl = cleanOf(file, names.length), home = dirname(cl(0)); await bodyAhead(sharp as never, cl, names.length, home).catch(() => undefined); const him = await whoIsRead(names.length, home, 90000).catch(() => null); return him ? { own, box, him, places: await ridePlaces(dirname(home), { picture: own, ...box }, [], [], "scenery") } : null; })().catch((e) => { console.error("[fix] who is in front could not be seen:", e); return null; }); sceneryJobs.set(own, job); }
            const onIt = await job; if (onIt) shown = await behindHim(onIt, drawn, await readRaw(sharp, join(prevDir, from[0].rel)), op.picture, op.move ?? { dx: 0, dy: 0 }, (i) => readRaw(sharp, join(prevDir, "layers", names[i]))).catch((e) => { console.error("[fix] behind him:", e); return drawn; });
          }
          // (Dec 6, Arthur 13:13: the glowing knee "stayed in front of the basketball like it was floating") what Meta found in front of a drawing that
          // rides on him is not drawn over: the picture's own pixels there are laid back (rideSeen.ts). MF_DEPTH=off or MF_RIDE=off: nothing here runs.
          const hide = shown && !attachOp && !op.recolor && !op.erase?.length && rideOn() && depthOn() ? hiddenAt(cleanLayers ??= dirname(cleanOf((i) => join(prevDir, "layers", names[i]), names.length)(0)), { x: shown.x, y: shown.y, w: shown.width, h: shown.height })?.get(op.picture) : undefined, back = hide ? holdUnder(raw, hide, mine[t].shape && mirror) : null;
          // (Dec 9, his strip rubbed across the head, "Just this hole": on some pictures a thin arc of the head's edge stood at the strip's
          // end) a hole he rubbed lands exactly on the drawing: its place is set right against his own picture, and a hair of ink left
          // between the hole and the paper goes (holeFit.ts). Only a plain rub-out that rides along unturned. MF_HOLE_FIT=0: as before.
          let mvFit = op.move, fitBox: ReturnType<typeof eraseBox> = null, fitBefore: Uint8Array | null = null;
          if (process.env.MF_HOLE_FIT !== "0" && !attachOp && !op.recolor && !shown && op.erase?.length && op.move && (op.move.dx || op.move.dy) && !op.move.rot && (op.move.scale ?? 1) === 1 && (op.move.wide ?? 1) === 1 && !(mine[t].shape && mirror) && op.tidy !== true) {
            const er = op.erase, ownOp = ops.find((o) => o !== op && !o.recolor && o.erase?.length === er.length && o.erase[0].bits === er[0].bits && o.erase[0].x === er[0].x && o.erase[0].y === er[0].y && !(o.move && (o.move.dx || o.move.dy)));
            fitBox = ownOp ? eraseBox(er) : null;
            if (ownOp && fitBox) { let ownP = fitOwn.get(ownOp.picture); if (!ownP) { ownP = readRaw(sharp, join(prevDir, "layers", names[ownOp.picture])).catch(() => null); fitOwn.set(ownOp.picture, ownP); }
              const ownPic = await ownP; if (ownPic) { const e = fitMove(ownPic as never, raw as never, fitBox, op.move); if (e.ex || e.ey) { mvFit = { ...op.move, dx: op.move.dx + e.ex, dy: op.move.dy + e.ey }; fitStat.fitted += 1; }
                fitBefore = new Uint8Array(raw.data); fitBox = { x0: fitBox.x0 + mvFit!.dx, y0: fitBox.y0 + mvFit!.dy, x1: fitBox.x1 + mvFit!.dx, y1: fitBox.y1 + mvFit!.dy }; } } }
          applyFix(raw, op.erase ?? [], attachOp ? null : shown, mine[t].shape && mirror, mvFit, op.tidy === true); back?.();
          if (fitBefore && fitBox) fitStat.hairs += hairWalls(fitBefore, raw as never, fitBox);
          // (a picture the change left exactly as it was - the thing is not on it - is not stored again: it shares the bytes of
          // the version before. No disk used, no time spent.)
          if (!seen.back() && !rawPut) { linkSync(source, target); written.set(ino, target); continue; }
          writeFileSync(target, await sharp(src.data, { raw: { width: src.width, height: src.height, channels: 4 } }).png({ compressionLevel: 3 }).toBuffer());
        }
        written.set(ino, target);
      }
    };
    for (const k of Object.keys(mfClock)) delete mfClock[k];
    const queue = [...ops]; let failed: unknown = null; const pk = resolve(prevDir), prog = { done: 0, of: ops.length, started: Date.now() }; putting.set(pk, prog); const pw0 = { ...poolWork }; poolWork.max = 0;
    try { await Promise.all(Array.from({ length: Math.min(8, queue.length) }, async () => {
      for (let op = queue.shift(); op && !failed; op = queue.shift()) { try { await one(op); prog.done += 1; } catch (error) { failed = error; } }
    })); } finally { if (putting.get(pk) === prog) putting.delete(pk); }
    if (fitStat.fitted || fitStat.hairs) console.log(`[multi-frame] his hole: set right against his own picture on ${fitStat.fitted} pictures, ${fitStat.hairs} pixels of hair-thin wall taken with it`);
    console.log(`[multi-frame] ${hms()} put: ${ops.length} pictures in ${((Date.now() - prog.started) / 1000).toFixed(1)} s (summed over the lanes: ${Object.entries(mfClock).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(", ")}) | the helpers' own work: ${poolWork.n - pw0.n} pictures, ${((poolWork.ms - pw0.ms) / 1000).toFixed(1)} s in all, the longest ${(poolWork.max / 1000).toFixed(2)} s | made ahead: ${aheadUsed.n} (copy ${MF_COPY})`);
    if (failed) throw failed;
    // ---- THE SECOND LOOK (Nov 28 night: on 12 of the boxer's 116 frames a glove stayed black). A black / grey thing that lies
    // AGAINST something big of its own brightness (a glove tucked under the head) cannot be cut out of that picture alone. But the
    // big thing is known: on the picture where all was seen apart, it has its whole shape. It is laid on this picture where it fits
    // (its free edge), taken out, and the thing is what sticks out of it - in the shape it has HERE, cut along the big thing's edge.
    // Only when the big thing fits well and the result is clearly more than before; otherwise the picture stays as it was.
    {
      const grey = ops.filter((o) => o.recolor?.grey && !o.recolor.grey.region && !o.cover), again = grey.filter((o) => missedAt.has(o.picture)).sort((p, q) => p.picture - q.picture);
      // (TRIED AND TAKEN OUT, Nov 28 23:26: the second look also on frames where the thing was only PARTLY found. It finished the
      // glove on one frame and painted a line of the body red on two others. Only frames where a thing is clearly missing get it.)
      const base = grey.find((o) => !o.move && looked.has(o.picture) && !missedAt.has(o.picture)) ?? grey.find((o) => looked.has(o.picture) && !missedAt.has(o.picture));
      if (again.length && base?.recolor?.grey) {
        const rule = base.recolor.grey, ref = await readSeen(sharp, firstSource(base)), others = greyOthers(ref, looked.get(base.picture)!, rule);
        if (others.length) for (const op of again) {
          const rc = op.recolor!; if (JSON.stringify(rc.grey) !== JSON.stringify(rule)) continue;
          const cur = await readSeen(sharp, firstSource(op)), laid: GreyPart[] = [];
          for (const o of others) { const c = layGrey(ref, o, cur, rule, 200); if (c) laid.push(c.part); }
          if (!laid.length) continue;
          const cutFree = greyThing(cur, greyBoxAt(rc.box, op.move ?? { dx: 0, dy: 0 }), rule, false, laid), before = looked.get(op.picture) ?? null;
          if (!cutFree) continue;
          const freed = trimGrey(cutFree);
          // (what was found the first time stays found: a glove held IN FRONT of the head is not cut by laying the head there)
          const all = before ? joinGrey(before, [{ x0: freed.x0, y0: freed.y0, w: freed.w, h: freed.h, mask: freed.mask, n: freed.count }]) : freed;
          if (!all || all.count < rc.min || all.count > rc.max || all.count < 1.15 * (before?.count ?? 0) || (rule.many && all.count < 0.75 * greyFull(rc))) continue;
          try { await one(op, all); } catch (error) { failed = error; break; }
        }
        if (failed) throw failed;
      }
    }
    const missed = missedAt.size;
    // the version's own report: where ITS pictures are (the copy still said the version before)
    const rp = join(part, "report.json");
    if (existsSync(rp) && !lstatSync(rp).isSymbolicLink()) {
      const report = JSON.parse(readFileSync(rp, "utf8")) as Record<string, unknown>;
      unlinkSync(rp);
      writeFileSync(rp, JSON.stringify({ ...report, layersDir: join(knownAs, "layers"), frames: { edited: ops.length, added: 0, deleted: 0 } }, null, 1));
    }
    renameSync(part, newDir);
    { const tk = input.ops.find((o) => o.recolor?.track)?.recolor?.track; if (tk) flightLog(prevDir, { kind: "put", seed: tk, place: input.ops.find((o) => o.recolor?.place)?.recolor?.place ?? null, to: input.ops.find((o) => o.recolor)?.recolor?.to ?? null, ops: input.ops.length, moved: input.ops.filter((o) => o.move).map((o) => [o.picture, o.move!.dx, o.move!.dy]).slice(0, 400), changed: ops.length, missed }); }
    return { pictures: names.length, changed: ops.length, missed };
  } catch (error) {
    rmSync(part, { recursive: true, force: true });
    throw error;
  }
}
