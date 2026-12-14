import type { SceneForPage } from "@/src/lib/animator/stageFit";
import type { InkImage } from "@/src/lib/animator/vision/types";

// SPEC-0017 "50-50" (helping with the user's OWN drawing): what the AI panel's engine tools need from the workspace.
// Page space = the engine's stage units (1080 tall, page centered on x = 960), exactly as applyAnimatorScene draws.
// The engine LOOKS at the drawing itself (Arthur: "no more asking questions"): the tools read a drawn frame as a
// picture (`frameInk`) and the engine finds the stick figure / the explosion in it. Nothing is clicked on the canvas.

// Where an engine scene goes: a new layer starting at a frame (empty cells before it; `skipFirstPicture` leaves the
// scene's first picture out — "Finish my animation", where it is the user's own last drawing), or in place of
// `count` frames of an existing layer (later frames move to after the inserted ones). One Undo either way.
export type AnimatorScenePlacement =
  | { mode: "new-layer"; frameIndex: number; skipFirstPicture?: boolean }
  | { mode: "replace"; layerId: string; frameIndex: number; count: number };

// A drawn picture on a layer: its first cell and its last held cell (0-based).
export type DrawnSpan = { start: number; end: number };

export type EngineDrawingInfo = {
  frameIndex: number;
  layerId: string;
  layerName: string;
  fps: number;
  spans: DrawnSpan[]; // the active layer's drawn pictures, in order
  /** (Dec 3) for every frame of the active layer: the number of the drawing it shows (-1 = empty). The animator's frames are numbered one after the other
   *  when they are put on the canvas, so a held, added or removed frame can be seen. */
  states?: number[];
};

// page → drawing-canvas pixels: canvasX = x * scale + offsetX (same map as applyAnimatorScene).
export type PageToCanvasMap = { scale: number; offsetX: number; offsetY: number };

export type EngineDrawingBridge = {
  place: (source: SceneForPage, placement: AnimatorScenePlacement) => boolean;
  info: () => EngineDrawingInfo | null;
  // (Dec 3, memory) one picture of a big clip, made and packed as it will be on the canvas while the rest still comes in; the stand-in to place
  // in its stead. null = the canvas is not ready (then the picture itself is placed, as always). Changes nothing on the canvas.
  makePicture?: (picture: CanvasImageSource, stage: [number, number]) => CanvasImageSource | null;
  goToFrame: (frameIndex: number) => void;
  // (dad + Arthur, Nov 26) "Take me there": open this frame (0-based) with the Eraser and Onion skin on, for a fix by hand
  openForHandFix?: (frameIndex: number) => void;
  pageMap: () => PageToCanvasMap | null;
  // (Nov 14, V1 AI Animator: "trees getting cut off") the page's own shape right now [width, height] (any unit): a new animation is made in it
  pageSize?: () => [number, number] | null;
  // (Nov 15 night, V1 AI Animator: "the frames are supposed to be there when I come in") does the canvas hold this layer with at least one
  // picture on it? Reads only.
  hasLayer?: (layerId: string) => boolean;
  // (Nov 15 night) when the project that is open was last saved (ms; null = never saved). Reads only.
  savedAt?: () => number | null;
  // The active layer's picture on a frame (a held cell gives the picture it holds), as page-space ink for the
  // engine's eyes; null when that cell has no drawing (or the canvas isn't ready). The frame being drawn on is
  // saved first, so a stroke just made counts.
  frameInk: (frameIndex: number) => InkImage | null;
  // (Arthur, Nov 28: Multi-Frame on the person's OWN drawings) the drawing a frame of the active layer shows, exactly as it is kept: a
  // box of pixels centred in the canvas's own pixel space (bitmap null = a blank frame). `key` names the drawing (a held frame shows
  // the drawing of the frame it holds). null = an empty cell / the canvas is busy. Reads only: the pixels must not be changed.
  // flush = keep the strokes just made first (only ever asked for while no stroke is being drawn: it cancels one that is under way).
  ownFrame?: (frameIndex: number, flush?: boolean) => { key: string; bitmap: ImageData | null; canvas: { width: number; height: number }; map: PageToCanvasMap; frames: number; moving: boolean } | null;
  // ... and the write: for each of these frames of the active layer (each DRAWING once, however many frames hold it; never the drawing
  // named `skipKey`, never a moving one), `make` is given that drawing's pixels and gives back the new ones (null = leave it).
  // One Undo step for all of them. Returns how many drawings were changed.
  writeOwnFrames?: (frames: readonly number[], skipKey: string | null, make: (frameIndex: number, bitmap: ImageData | null) => ImageData | null) => number;
  /** one step of the editor's own Undo */
  undoOnce?: () => void;
  /** (Nov 28 19:04: Multi-Frame when he starts from scratch, or makes an animation longer by hand) n EMPTY frames at the end of the
   *  layer he is on - the editor's own "insert blank keyframe", n times; he stays on his frame. Returns how many were added. */
  addOwnFrames?: (n: number, afterFrames?: number) => number;   // afterFrames = first make the layer at least this long (to continue after an AI animation)
  // (V1 AI Animator) set the project's pictures per second, so the engine's pictures all play (none thrown away)
  setFps?: (fps: number) => void;
  // (V1 AI Animator, Nov 2: never interrupt the user) is the timeline playing; pause it (true = it was playing); play it again
  isPlaying?: () => boolean;
  pausePlayback?: () => boolean;
  resumePlayback?: () => void;
  // (V1 AI Animator, Nov 2) clear the canvas in ONE Undo step: the named AI layers (by id, or by their AI name) are removed; all = also
  // every other layer's frames (each left with one blank frame). false = could not (playing, a stroke being drawn): nothing changed.
  clearCanvas?: (request: { layerIds: string[]; layerNames: string[]; all: boolean }) => boolean;
  // (V1 AI Animator, Nov 2 final round: the AI sees the canvas) the current frame of every layer EXCEPT the named AI layers, as page-space
  // pieces (the bitmaps + where the canvas shows them). Reads only. null = canvas not ready / playing. (v1CanvasPicture.ts makes the picture.)
  userFrame?: (skip: { layerIds: string[]; layerNames: string[] }) => { bitmaps: ImageData[]; canvas: { width: number; height: number }; map: PageToCanvasMap } | null;
  // (V1 AI Animator, Nov 2 night) the user's layers ACROSS the timeline: up to max frames where they change (v1SheetFrames), each frame's
  // pictures on every user layer. null = fewer than 2 changing frames / busy. Reads only.
  userSheet?: (skip: { layerIds: string[]; layerNames: string[] }, max: number) => { frames: { index: number; bitmaps: ImageData[] }[]; canvas: { width: number; height: number }; map: PageToCanvasMap } | null;
  // (Dec 13, Arthur's loop: AI animates, he animates, AI goes on) the LAST frame of the timeline that shows any drawing (every layer but the
  // background, the AI's too), with each layer's picture on it. null = nothing drawn / busy. Reads only.
  lastFrame?: () => { index: number; bitmaps: ImageData[]; canvas: { width: number; height: number }; map: PageToCanvasMap } | null;
};

// How much of the page a picture may cover (a stray dot far off the page must not make the picture huge).
const PAGE_LIMIT = { x0: -1000, x1: 2920, y0: -400, y1: 1480 };
const INK_PAD = 24; // page units of empty border around the ink
const INK_MAX_SIDE = 960; // picture pixels (the engine's eyes are fast up to about 960x540)

// One frame picture (an ImageData the drawing canvas shows centered — compact pictures included) → page-space ink:
// only the box around the painted pixels (plus a small border), at up to 1 pixel per page unit.
// Ink pixel (px, py) = page (x0 + px / scale, y0 + py / scale); page = (canvasPixel - offset) / map.scale.
// `overlay` draws what the cell shows on top of its picture (the Library symbols placed on it — an engine-drawn
// figure's head is one), in ink pixels; `pad` is how far (page units) it may reach past the picture's painted box.
export type InkOverlay = { pad: number; draw: (ctx: CanvasRenderingContext2D, ink: { x0: number; y0: number; scale: number }) => void };
export function bitmapToInk(bitmap: ImageData, canvasWidth: number, canvasHeight: number, map: PageToCanvasMap, overlay?: InkOverlay): InkImage | null {
  if (typeof document === "undefined" || map.scale <= 0 || bitmap.width <= 0 || bitmap.height <= 0) return null;
  const { width, height, data } = bitmap;
  // Where the picture sits on the canvas (the editor draws frame pictures centered).
  const left = Math.floor(canvasWidth / 2) - Math.floor(width / 2), top = Math.floor(canvasHeight / 2) - Math.floor(height / 2);
  // The page limit in picture pixels.
  const limX0 = Math.max(0, Math.floor(PAGE_LIMIT.x0 * map.scale + map.offsetX - left)), limX1 = Math.min(width, Math.ceil(PAGE_LIMIT.x1 * map.scale + map.offsetX - left));
  const limY0 = Math.max(0, Math.floor(PAGE_LIMIT.y0 * map.scale + map.offsetY - top)), limY1 = Math.min(height, Math.ceil(PAGE_LIMIT.y1 * map.scale + map.offsetY - top));
  let bx0 = limX1, by0 = limY1, bx1 = -1, by1 = -1;
  for (let y = limY0; y < limY1; y += 1) {
    const row = y * width * 4;
    for (let x = limX0; x < limX1; x += 1) {
      if (data[row + x * 4 + 3] === 0) continue;
      if (x < bx0) bx0 = x;
      if (x > bx1) bx1 = x;
      if (y < by0) by0 = y;
      by1 = y;
    }
  }
  if (bx1 < 0) return null;
  const toPageX = (px: number) => (left + px - map.offsetX) / map.scale, toPageY = (py: number) => (top + py - map.offsetY) / map.scale;
  const pad = INK_PAD + Math.max(0, overlay?.pad ?? 0);
  const x0 = toPageX(bx0) - pad, y0 = toPageY(by0) - pad;
  const pageW = toPageX(bx1 + 1) - toPageX(bx0) + 2 * pad, pageH = toPageY(by1 + 1) - toPageY(by0) + 2 * pad;
  const scale = Math.max(0.2, Math.min(1, INK_MAX_SIDE / Math.max(pageW, pageH)));
  const outW = Math.max(1, Math.ceil(pageW * scale)), outH = Math.max(1, Math.ceil(pageH * scale));
  // The painted box of the picture → a small canvas → drawn scaled into the ink picture.
  const cropW = bx1 - bx0 + 1, cropH = by1 - by0 + 1;
  const crop = document.createElement("canvas");
  crop.width = cropW; crop.height = cropH;
  const out = document.createElement("canvas");
  out.width = outW; out.height = outH;
  const cropCtx = crop.getContext("2d"), outCtx = out.getContext("2d", { willReadFrequently: true });
  if (!cropCtx || !outCtx) return null;
  cropCtx.putImageData(bitmap, -bx0, -by0, bx0, by0, cropW, cropH);
  const k = scale / map.scale;
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.setTransform(k, 0, 0, k, (toPageX(bx0) - x0) * scale, (toPageY(by0) - y0) * scale);
  outCtx.drawImage(crop, 0, 0);
  if (overlay) {
    outCtx.save();
    overlay.draw(outCtx, { x0, y0, scale });
    outCtx.restore();
  }
  const pixels = outCtx.getImageData(0, 0, outW, outH);
  return { width: outW, height: outH, data: pixels.data, x0, y0, scale };
}
