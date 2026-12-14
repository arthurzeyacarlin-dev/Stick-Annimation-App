import { memo, startTransition, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { OPEN_HELP_EVENT } from "@/src/lib/support/supportRules";
import workspaceThemeStyles from "./workspaceTheme.module.css";
import type { MutableRefObject } from "react";
import { DrawingCanvas } from "./DrawingCanvas";
import type { TopBarMenu } from "./DrawingTopBar";
import { DiamondAssistantScreen } from "@/src/components/assistant/DiamondAssistantScreen";
import { CloseButton } from "@/src/components/ui/CloseButton";
import { bitmapCenterOffset, samePixelSpace, STAGE_PIXEL_SPACE } from "@/src/lib/animation/unifiedStageGeometry";
import { buildScene as buildAnimatorScene, type Scene as AnimatorScene } from "@/src/lib/animator/engine";
import { enginePrebuiltEffectLayers, enginePrebuiltFigureLayers, enginePrebuiltFrames, makeEnginePictureAhead, rasterizeEnginePictures } from "@/src/lib/ai/engineBlocks/engineBlockScene";
import { knownRasterCropDigest, rasterCropBitmap, rasterCropOf, readRasterCrop, rememberRasterCropDigest, stablePaintedBounds, type RasterCrop } from "@/src/lib/animation/rasterCropV1";
import { arePixelsLost, framePixels, isFramePicturePacked, isPixelDataSettled, knownSamePixels, packPixelData, rememberSamePixels } from "@/src/lib/animation/framePictureStore";
import { captureRasterReferencePatch, compactOrigin, copyRasterReferenceSize, getRasterReferenceSize, mergeRasterReferencePatch, paintedBounds, rasterBoxInSpace, rasterInSpace, resolveRasterReferenceSize, setRasterReferenceSize } from "@/src/lib/animation/compactRasterBitmap";
import {
  authoringSurfaceWorldTransform,
  getAuthoringSurfaceViewport,
  renderRasterBitmapsToAuthoringSurface,
} from "@/src/lib/animation/authoringSurfaceViewport";
import { openedHiddenLayerIdsV1, savedHiddenLayerIdsV1 } from "@/src/lib/animation/editorHiddenLayersV1";
import { rasterizeFrames as rasterizeAnimatorFrames, rasterizeShapeFrames as rasterizeAnimatorShapeFrames, sceneEffectLayers as animatorSceneEffectLayers } from "@/src/lib/animator/toFrames";
import { centerAnimation, effectFitBounds, visibleStageWidth, type SceneForPage } from "@/src/lib/animator/stageFit";
import { v1SheetFrames, v1UserLayers } from "./ai/v1/v1CanvasPicture";
import { bitmapToInk, type AnimatorScenePlacement, type DrawnSpan, type EngineDrawingBridge, type PageToCanvasMap } from "./ai/engineDrawingBridge";
import { movingBackgroundLayers } from "@/src/lib/animator/effects/movingBackground";
import { cameraMovingBackground } from "@/src/lib/animator/cameraLayers";
import type {
  DrawingCanvasHandle,
  DrawingCanvasPlaybackSurfaceLayout,
  DrawingCanvasSnapshot,
  DrawingCanvasSnapshotOptions,
} from "./DrawingCanvas";
import {
  cloneDrawingTextObjects,
  DEFAULT_DRAWING_TEXT_COLOR,
  DEFAULT_DRAWING_TEXT_FONT,
  drawDrawingTextObject,
  drawScaledDrawingTextObject,
  textInWorld,
  drawingTextObjectsEqual,
  normalizeDrawingTextRotation,
  type DrawingTextObject,
} from "./drawingText";
import { DrawingToolBar } from "./DrawingToolBar";
import type { DrawingShapeType, DrawingToolName } from "./DrawingToolBar";
import { DrawingTimelineRow } from "./DrawingTimelineRow";
import type { TimelineFrame, TimelineFrameCellType, TimelineFrameKind, TimelineLayer } from "./DrawingTimelineRow";
import { DrawingTopBar } from "./DrawingTopBar";
import { AiAnimatorDock, AiTopBarSlot, LANDED_EVENT, useAiLayout } from "./ai/aiDock";
import { titleOnFrames, titleRun } from "./wordsOnFrames";
import { BACKGROUND_LAYER_NAME, aiLayerForBackground, cutCopy, placeMask, stillBackground, subscribeAiLayerForBackground } from "@/src/lib/background/h3Background";
import { aiProjectName, isUnnamedProject } from "./ai/aiProjectName";
import {
  advancePlaybackAccumulator,
  getAuthoredPlaybackFrameCount,
  getClampedPlaybackFrameDurationMs,
  resolvePlaybackRenderScale,
  resolvePausedPlaybackReturnState,
  resolveSafeGeneratedSequenceFps,
  shouldSyncPlaybackUiState,
} from "./timelinePlayback";
import { collapseTimelineRange } from "./timelineStructure";
import {
  type DrawingProjectOpenCandidate,
  type DrawingProjectData,
  type SerializedBitmap,
  type StoredDrawingSoundAttachment,
  type StoredDrawingProject,
  type StoredDrawingTextObject,
  type StoredDrawingTimelineFrame,
  type StoredMotionTweenData,
} from "@/src/lib/drawingProjectStorage";
import type {
  DrawingAiActionPlan,
  DrawingAiProjectMemory,
  DrawingAiSoundOption,
  DrawingAiWorkspaceContext,
} from "@/src/lib/ai/drawingAiContract";
import { bindDrawingAiProjectMemoryToProject } from "@/src/lib/ai/drawingAiProjectMemory";
import type { GeneratedFrameRenderResult } from "@/src/lib/ai/drawingFrameExecutor";
import { isVoiceLikeSoundOption, synthesizeSoundOptionToDataUrl } from "@/src/lib/ai/drawingSoundSynthesis";
import { isSoundGenerationEnabled, SOUND_GENERATION_DISABLED_MESSAGE } from "@/src/lib/ai/drawingSoundAvailability";
import {
  FRAME_GENERATION_DEBOUNCE_MS,
  MAX_FRAMES_PER_REQUEST,
} from "@/src/lib/ai/frameGenerationSafety";
import type { StickFigureFrameContent } from "./stickfigure/types";
import type {
  UnifiedAnimationProjectV2,
  UnifiedAnimationDocumentV2,
  UnifiedCellV2,
  UnifiedProjectAssetV2,
  UnifiedProjectCatalogsV2,
} from "@/src/lib/animation/unifiedAnimationContractV2";
import type {
  UnifiedAnimationItemV2,
  UnifiedSymbolInstanceItemV2,
  UnifiedSymbolSourceCategoryV2,
} from "@/src/lib/animation/unifiedAnimationContentV2";
import { createAccountProjectRepositoryV2 } from "@/src/lib/account/projectClient";
import { registerAccountDirtyEditor, withAccountProjectWrite } from "@/src/lib/account/projectPending";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { rebindPendingTerraProjectV1 } from "@/src/lib/notifications/terraCompletionObserver";
import { digestUnifiedProjectV2 } from "@/src/lib/animation/unifiedProjectStorageV2";
import {
  clearProjectRecoveryDraftV1,
  writeProjectRecoveryDraftV1,
} from "@/src/lib/animation/projectRecoveryStorageV1";
import type { RecoveredWorkspaceClaimV1 } from "@/src/lib/animation/unifiedWorkspaceBootstrap";
import {
  appendProjectAssetsV2,
  appendSymbolDefinitionV2,
  createBitmapSymbolDefinitionV2,
  removeProjectAssetV2,
  removeSymbolDefinitionV2,
} from "@/src/lib/animation/unifiedProjectCatalogV2";
import {
  AUTHORING_WORLD_SCALE_V2,
  createSymbolImageCacheV2,
  drawSymbolInstancesV2,
  indexSymbolDefinitionsV2,
  instancePresentationV2,
  resolveSymbolStagePresentationV2,
  symbolInstancesAtFrameV2,
} from "@/src/lib/animation/unifiedSymbolRenderV2";
import { addSymbolInstancesToCellsV2, createSymbolInstanceV2, symbolCellKeyV2 } from "@/src/lib/animation/unifiedSymbolLibraryV2";
import { prepareAnimatorSceneSymbolsV1, prepareEffectSymbolsV1, type AnimatorSymbolPlacementV1 } from "@/src/lib/animation/animatorSceneSymbolsV1";
import { authorizeDestructiveCommand, isAuthoringSnapshotCurrent, type AuthoringSnapshotIdentity } from "@/src/lib/animation/editorCommands/destructiveRegistry";
import { accountSaveStatusV1, measureSaveStepV1 } from "@/src/lib/animation/projectSaveStatusV1";
import {
  requireManualEditorCommand,
  type ManualEditorCommandId,
} from "@/src/lib/animation/editorCommands/manualCapabilityRegistry";
import { validateRasterGestureCommand, type RasterGestureCommandV2 } from "@/src/lib/animation/editorCommands/rasterGesture";
import { noteEditorAction } from "@/src/lib/learn/stuckWatch";
import {
  attachBitmapPaintCoverage,
  copyBitmapPaintCoverage,
  cropPaintCoverage,
  getBitmapPaintCoverage,
  patchPaintCoverage,
  paintCoveragesEqual,
  type UnifiedRasterPaintCoverageV1,
} from "@/src/lib/animation/unifiedRasterPaintCoverageV1";

type PaintSerializedBitmap = SerializedBitmap & { paintCoverage?: UnifiedRasterPaintCoverageV1 };

type TimelineFrameSnapshot = {
  bitmap: ImageData | null;
  identity?: AuthoringSnapshotIdentity;
  previewUrl: string | null | undefined;
  dirtyPatchBitmap?: ImageData | null;
  dirtyPatchRect?: {
    left: number;
    top: number;
    width: number;
    height: number;
  } | null;
  bitmapWidth?: number;
  bitmapHeight?: number;
};

type TweenEndpointSnapshot = {
  tweenEndBitmap: ImageData | null;
  tweenEndPreviewUrl: string | null;
};

type MotionTweenOrigin = {
  x: number;
  y: number;
};

type MotionTweenData = {
  mode: "position";
  stageWidth: number;
  stageHeight: number;
  spriteBitmap: ImageData | null;
  startOrigin: MotionTweenOrigin | null;
  endOrigin: MotionTweenOrigin | null;
};

type WorkspaceSoundAttachment = {
  id: string;
  title: string;
  description: string;
  timingFeel: string | null;
  intensityFeel: string | null;
  audioDataUrl: string | null;
  contentType: "sfx" | "voice-placeholder";
  speechText: string | null;
  sourceTask: "generate-sounds";
  attachedAt: string;
};

type WorkspaceTimelineFrame = TimelineFrame &
  TimelineFrameSnapshot &
  TweenEndpointSnapshot & {
    motionTween: MotionTweenData | null;
    soundAttachment: WorkspaceSoundAttachment | null;
    textObjects: DrawingTextObject[];
  };

type WorkspaceLayer = {
  id: string;
  name: string;
  orderIndex: number;
  timelineFrames: WorkspaceTimelineFrame[];
};

type CanvasOverlayRect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type OnionFramePreview = {
  bitmap: ImageData | null;
  textObjects: DrawingTextObject[];
  stickContent?: StickFigureFrameContent | null;
  symbolInstances?: UnifiedSymbolInstanceItemV2[];
};

type OnionStructuredOwners = {
  layerId: string;
  sticks: Record<string, StickFigureFrameContent>;
  symbols: Record<string, UnifiedSymbolInstanceItemV2[]>;
};

type PlaybackSurfaceMetrics = {
  canvasWidth: number;
  canvasHeight: number;
  drawingCanvasWidth: number | null;
  drawingCanvasHeight: number | null;
  worldWidth: number;
  worldHeight: number;
  cssWidth: number;
  cssHeight: number;
  worldDisplayRect: CanvasOverlayRect;
  stageDisplayRect: CanvasOverlayRect | null;
  hostBackgroundColor: string;
  stageBackgroundColor: string;
  viewKey: string;
};

type PlaybackReturnState = {
  currentFrameIndex: number;
  selectedTimelineIndex: number;
  activeLayerId: string;
};

type TweenGuide = {
  startIndex: number;
  endIndex: number;
  stageWidth: number;
  stageHeight: number;
  startBounds: BitmapBounds;
  endBounds: BitmapBounds;
};

type TweenEditContext = {
  layerId: string;
  stateId: number;
  side: "start" | "end";
  ownerIndex: number;
  spanStartIndex: number;
  spanEndIndex: number;
};

type TweenSpanResolution = {
  ownerIndex: number;
  ownerFrame: WorkspaceTimelineFrame;
  tweenFrameIndex: number;
  spanStartIndex: number;
  spanEndIndex: number;
  hasSavedEndBitmap: boolean;
  hasPlaybackValidEndpoint: boolean;
};

type MotionTweenOwnerValidityReason =
  | "missing_tween_span"
  | "missing_saved_end_bitmap"
  | "saved_end_bitmap_not_playback_valid"
  | "missing_motion_payload"
  | "missing_sprite_bitmap"
  | "missing_start_origin"
  | "missing_end_origin"
  | "invalid_stage_dimensions";

type MotionTweenOwnerValidity = {
  isValid: boolean;
  reason: MotionTweenOwnerValidityReason | null;
  ownerFrame: WorkspaceTimelineFrame | null;
  motionTween: MotionTweenData | null;
  tweenSpan: TweenSpanResolution | null;
  debugMeta: Record<string, unknown>;
};

type FrozenTweenPlaybackDescriptor = {
  layerId: string;
  ownerIndex: number;
  stateId: number;
  stageWidth: number;
  stageHeight: number;
  spriteCanvas: HTMLCanvasElement;
  spriteWidth: number;
  spriteHeight: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  renderCanvas: HTMLCanvasElement;
  renderCtx: CanvasRenderingContext2D;
};

type FrozenTweenPlaybackCache = Map<string, FrozenTweenPlaybackDescriptor>;

type MotionTweenBuildResult =
  | {
      status: "success";
      reason: string;
      motionTween: MotionTweenData;
      debugMeta?: Record<string, unknown>;
    }
  | {
      status: "clear";
      reason: string;
      motionTween: MotionTweenData | null;
      debugMeta?: Record<string, unknown>;
    }
  | {
      status: "invalid";
      reason: string;
      motionTween?: MotionTweenData | null;
      debugMeta?: Record<string, unknown>;
    };

type FrozenTweenPlaybackDescriptorResult =
  | {
      status: "success";
      descriptor: FrozenTweenPlaybackDescriptor;
    }
  | {
      status: "invalid";
      reason: string;
      debugMeta?: Record<string, unknown>;
    };

type PlaybackResolutionSource =
  | "non_tween_bitmap"
  | "frozen_tween_descriptor"
  | "recovered_motion_descriptor"
  | "invalid_motion_tween"
  | "null";

type PlaybackBitmapResolution = {
  bitmap: ImageData | null;
  drawSource: HTMLCanvasElement | null;
  textObjects: DrawingTextObject[];
  // Library symbol instances shown on this layer at this frame (drawn on top, like the canvas).
  symbolInstances?: UnifiedSymbolInstanceItemV2[];
  renderSource: PlaybackResolutionSource;
  debugMeta?: Record<string, unknown>;
};

type PausedLayerResolution = {
  bitmap: ImageData | null;
  textObjects: DrawingTextObject[];
  symbolInstances?: UnifiedSymbolInstanceItemV2[];
};

type DrawingWorkspaceInitialState = {
  projectId: string | null;
  projectTitle: string;
  activeTool: DrawingToolName;
  brushSize: number;
  eraserSize: number;
  fillColor: string;
  timelineFps: number;
  shapeType: DrawingShapeType;
  layers: WorkspaceLayer[];
  activeLayerId: string;
  currentFrameIndex: number;
  selectedTimelineIndex: number;
  isOnionEnabled: boolean;
  nextTimelineFrameId: number;
  nextLayerNumber: number;
};

type DrawingWorkspaceHistoryEntry = {
  layers: WorkspaceLayer[];
  activeLayerId: string;
  currentFrameIndex: number;
  selectedTimelineIndex: number;
  nextTimelineFrameId: number;
  nextLayerNumber: number;
  owner: DrawingWorkspaceHistoryOwner;
  stickByCell: Record<string, StickFigureFrameContent>;
  unifiedCatalogs: UnifiedProjectCatalogsV2;
  symbolInstancesByCell: Record<string, UnifiedSymbolInstanceItemV2[]>;
};

type DrawingWorkspaceHistoryOwner =
  | {
      kind: "global";
    }
  | {
      kind: "local-drawing";
      contextKey: string;
      layerId: string;
      viewFrameId: number;
      targetFrameId: number;
      target: "bitmap" | "tweenEndBitmap";
    };

type WorkspaceTimelineFrameMetadata = {
  id: number;
  kind: TimelineFrameKind;
  cellType: TimelineFrameCellType;
  stateId: number;
  isBlank: boolean;
  hasTweenEndpoint: boolean;
  previewUrl: string | null;
  tweenEndPreviewUrl: string | null;
  motionTween: MotionTweenData | null;
  soundAttachment: WorkspaceSoundAttachment | null;
  textObjects: DrawingTextObject[];
};

type LocalDrawingHistoryContext = {
  key: string;
  layerId: string;
  viewFrameId: number;
  targetFrameId: number;
  target: "bitmap" | "tweenEndBitmap";
};

type LocalDrawingHistoryEntryBase = {
  contextKey: string;
  layerId: string;
  viewFrameId: number;
  targetFrameId: number;
  target: "bitmap" | "tweenEndBitmap";
  beforeFrameMeta: WorkspaceTimelineFrameMetadata;
  afterFrameMeta: WorkspaceTimelineFrameMetadata;
};

type LocalDrawingPatchHistoryEntry = LocalDrawingHistoryEntryBase & {
  kind: "patch";
  bitmapWidth: number;
  bitmapHeight: number;
  patchRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  beforePatchBitmap: ImageData;
  afterPatchBitmap: ImageData;
  beforeBitmapNull: boolean;
  afterBitmapNull: boolean;
};

type LocalDrawingSnapshotHistoryEntry = LocalDrawingHistoryEntryBase & {
  kind: "snapshot";
  beforeBitmap: ImageData | null;
  afterBitmap: ImageData | null;
};

type LocalDrawingMetadataHistoryEntry = LocalDrawingHistoryEntryBase & {
  kind: "metadata";
};

type LocalTimelineFramesHistoryEntry = {
  kind: "timeline-snapshot";
  contextKey: string;
  layerId: string;
  viewFrameId: number;
  targetFrameId: number;
  target: "bitmap" | "tweenEndBitmap";
  beforeFrames: WorkspaceTimelineFrame[];
  afterFrames: WorkspaceTimelineFrame[];
};

type LocalDrawingHistoryEntry =
  | LocalDrawingPatchHistoryEntry
  | LocalDrawingSnapshotHistoryEntry
  | LocalDrawingMetadataHistoryEntry
  | LocalTimelineFramesHistoryEntry;

type LocalDrawingHistoryStack = {
  entries: LocalDrawingHistoryEntry[];
  position: number;
  blocksGlobalTraversal: boolean;
  globalHistoryIndex: number;
};

type CopiedTimelineFrame = {
  sourceLayerId: string;
  cellType: "keyframe" | "blank-keyframe";
  snapshot: TimelineFrameSnapshot;
  soundAttachment: WorkspaceSoundAttachment | null;
  textObjects: DrawingTextObject[];
  stickContent?: StickFigureFrameContent;
  symbolInstances?: UnifiedSymbolInstanceItemV2[];
};

type CanvasAuthoringActionReason = "stroke" | "fill" | "shape" | "shape-cutout" | "placed-asset" | "clear-canvas" | "knife" | "selection";

const CANVAS_MANUAL_COMMANDS: Record<CanvasAuthoringActionReason, ManualEditorCommandId> = {
  stroke: "drawing.raster-gesture.commit/v2",
  fill: "drawing.fill-region.commit/v1",
  shape: "drawing.shape.commit/v1",
  "shape-cutout": "shape-cutout",
  "placed-asset": "drawing.placed-asset.commit/v1",
  "clear-canvas": "clear-canvas",
  knife: "knife",
  selection: "drawing.selection.commit/v1",
};

const MemoizedDrawingTimelineRow = memo(DrawingTimelineRow);
const MemoizedDrawingCanvas = memo(DrawingCanvas);

const timelineFrameSoundAttachmentId = (frame: Pick<WorkspaceTimelineFrame, "soundAttachment"> | TimelineFrame) =>
  frame.soundAttachment?.id ?? null;

const timelineFrameMatchesRowView = (frame: WorkspaceTimelineFrame, rowFrame: TimelineFrame) =>
  frame.id === rowFrame.id &&
  frame.kind === rowFrame.kind &&
  frame.cellType === rowFrame.cellType &&
  frame.stateId === rowFrame.stateId &&
  Boolean(frame.isBlank) === Boolean(rowFrame.isBlank) &&
  Boolean(frame.hasTweenEndpoint) === Boolean(rowFrame.hasTweenEndpoint) &&
  bitmapHasInk(frame.bitmap, frame.previewUrl) === Boolean(rowFrame.hasDrawing) &&
  (frame.textObjects.length > 0) === Boolean(rowFrame.hasText) &&
  timelineFrameSoundAttachmentId(frame) === timelineFrameSoundAttachmentId(rowFrame);

// True when a frame's picture has any visible pixel (cached per picture). A frame with nothing drawn shows see-through.
const inkCache = new WeakMap<object, boolean>();
const bitmapHasInk = (bitmap: ImageData | null | undefined, previewUrl: string | null | undefined) => {
  if (!bitmap) return Boolean(previewUrl);
  const cached = inkCache.get(bitmap);
  if (cached !== undefined) return cached;
  const data = framePixels(bitmap).data;
  let ink = false;
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] !== 0) { ink = true; break; }
  }
  inkCache.set(bitmap, ink);
  return ink;
};

const createTimelineRowFrameView = (frame: WorkspaceTimelineFrame): TimelineFrame => ({
  id: frame.id,
  kind: frame.kind,
  cellType: frame.cellType,
  stateId: frame.stateId,
  isBlank: frame.isBlank,
  hasDrawing: bitmapHasInk(frame.bitmap, frame.previewUrl),
  hasText: frame.textObjects.length > 0,
  hasTweenEndpoint: frame.hasTweenEndpoint,
  soundAttachment: frame.soundAttachment ? { id: frame.soundAttachment.id } : null,
});

const getAuthoredPlaybackFrameCountForTimelineLayers = (layers: ReadonlyArray<TimelineLayer>) =>
  getAuthoredPlaybackFrameCount(layers.map((layer) => layer.frames));

const EMPTY_TIMELINE_FRAMES: WorkspaceTimelineFrame[] = [];
const EMPTY_DRAWING_TEXT_OBJECTS: DrawingTextObject[] = [];
const ENABLE_MOTION_TWEEN_DEBUG =
  process.env.NEXT_PUBLIC_ENABLE_MOTION_TWEEN_DEBUG === "true" || process.env.NODE_ENV === "test";
const ENABLE_AI_PLAYBACK_DEBUG =
  process.env.NEXT_PUBLIC_ENABLE_AI_PLAYBACK_DEBUG === "true" || process.env.NODE_ENV === "test";
const SAVE_PATH_ALPHA_THRESHOLD = 0;
const DEFAULT_PROJECT_TITLE = "Unnamed drawing project";
const DEFAULT_INITIAL_LAYER_ID = "layer-1";
const BACKGROUND_LAYER_NAME_PATTERN = /\b(background|backdrop|environment|sky|bg)\b/i;
const STORED_FRAME_IMAGE_MAX_LENGTH = 72_000;
const STORED_FRAME_IMAGE_MAX_DIMENSION = 1280;
const PROJECT_PREVIEW_WIDTH = 92;
const PROJECT_PREVIEW_HEIGHT = 68;
const PROJECT_PREVIEW_MAX_LENGTH = 18_000;
const MAX_GLOBAL_HISTORY_ENTRIES = 160;
const WORKSPACE_HOST_BACKGROUND_FALLBACK = "rgb(34, 36, 47)";
const WORKSPACE_STAGE_BACKGROUND_FALLBACK = "#f5f5f5";
const POINTERUP_AUTOSAVE_IDLE_TIMEOUT_MS = 320;
const MAX_BITMAP_DATA_LENGTH = 256 * 1024 * 1024;

const getExpectedBitmapDataLength = (width: number, height: number) => {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
    return null;
  }

  const expectedLength = width * height * 4;
  if (!Number.isSafeInteger(expectedLength) || expectedLength <= 0 || expectedLength > MAX_BITMAP_DATA_LENGTH) {
    return null;
  }

  return expectedLength;
};

const isBitmapDataShapeValid = (bitmap: { width: number; height: number; data: { length: number; buffer?: ArrayBufferLike } } | null | undefined) => {
  if (!bitmap) {
    return false;
  }
  // (light memory) a picture that is no longer on the canvas is kept packed (framePictureStore.ts): it is as good as ever
  if (isFramePicturePacked(bitmap)) return true;

  const expectedLength = getExpectedBitmapDataLength(bitmap.width, bitmap.height);
  return expectedLength !== null && bitmap.data.length >= expectedLength;
};

const createImageDataSafely = (
  data: Uint8ClampedArray | Uint8Array | number[],
  width: number,
  height: number,
  reuseClampedData = false,
): ImageData | null => {
  const expectedLength = getExpectedBitmapDataLength(width, height);
  if (expectedLength === null || data.length !== expectedLength) {
    return null;
  }

  const nextData =
    reuseClampedData && data instanceof Uint8ClampedArray
      ? data
      : data instanceof Uint8ClampedArray
      ? new Uint8ClampedArray(data)
      : Uint8ClampedArray.from(data);

  try {
    return new ImageData(nextData as ImageDataArray, width, height);
  } catch {
    return null;
  }
};

// (light memory) the picture for READING: a packed picture comes back as a stand-in with its unpacked pixels
const getUsableBitmap = (bitmap: ImageData | null) => (bitmap && isBitmapDataShapeValid(bitmap) ? framePixels(bitmap) : null);

const cloneBitmap = (bitmap: ImageData | null) => {
  if (bitmap === null) return null;
  // (light memory) a packed picture is a compact picture: it is never changed in place (an edit replaces it), so its "copy"
  // is the picture itself. Undo / Redo of a long animation used to copy every picture of the step (2.1 GB and 4-8 s for 449).
  if (isFramePicturePacked(bitmap)) return bitmap;
  const usableBitmap = getUsableBitmap(bitmap);
  if (!usableBitmap) {
    throw new Error("invalid_bitmap_clone_source");
  }

  const cloned = createImageDataSafely(usableBitmap.data, usableBitmap.width, usableBitmap.height);
  if (!cloned) throw new Error("bitmap_clone_failed");
  // (a compact picture is never changed in place: the copy and its source are known to be the same without reading them)
  if (getRasterReferenceSize(usableBitmap)) rememberSamePixels(cloned, usableBitmap);
  return copyRasterReferenceSize(usableBitmap, copyBitmapPaintCoverage(usableBitmap, cloned));
};

const bitmapCanvasCache = new WeakMap<ImageData, HTMLCanvasElement>();
// (Nov 14, measured on a 25 s AI animation: 606 pictures = 5 GB of frame pictures AND 5 GB of ready-made playback canvases, one a
// frame, kept for ever - on an 8 GB Mac that is permanent swap, and the pictures then draw late) the ready-made canvases have a budget:
// past it the oldest is let go (never cleared: whoever still holds it keeps a good canvas) and is simply made again when it is drawn next.
// (Nov 14, light memory) 1.5 GB -> 400 MB: every ready-made canvas is paid for twice (measured: the tab AND Chrome's graphics
// process, 1.9-2.6 GB there); a canvas that was let go is made again in about 1 ms when its picture is drawn (playback measured
// at 24 pictures a second while making every canvas on the spot).
const BITMAP_CANVAS_BUDGET_BYTES = 400_000_000;
const bitmapCanvasOrder: { bitmap: WeakRef<ImageData>; bytes: number }[] = [];
let bitmapCanvasBytes = 0;
const rememberBitmapCanvas = (bitmap: ImageData, canvas: HTMLCanvasElement) => {
  bitmapCanvasCache.set(bitmap, canvas);
  const bytes = canvas.width * canvas.height * 4;
  bitmapCanvasOrder.push({ bitmap: new WeakRef(bitmap), bytes });
  bitmapCanvasBytes += bytes;
  while (bitmapCanvasBytes > BITMAP_CANVAS_BUDGET_BYTES && bitmapCanvasOrder.length > 1) {
    const oldest = bitmapCanvasOrder.shift()!;
    bitmapCanvasBytes -= oldest.bytes;
    const old = oldest.bitmap.deref();
    if (old && old !== bitmap) bitmapCanvasCache.delete(old);
  }
};
const bitmapStoredPreviewUrlCache = new WeakMap<ImageData, string | null>();
// ---- (Nov 29 16:05, Arthur: "H3 makes backgrounds... it needs to be on its separate layer... the AI animator stays 100% unchanged")
// While the project has a "Background" layer made from the AI's frames (h3Background.ts), each picture of the AI's layer is DRAWN with
// the pixels that are that still place left see-through, so the Background layer shows there. The pictures themselves are never
// changed - not a byte (they stay packed and shared, and they are what the AI Animator reads): only how they are drawn.
const cutPictures = new WeakSet<ImageData>();            // the AI pictures drawn this way right now
const cutOn = { value: false };                          // (the project has such a Background layer)
const stillOf = new WeakMap<ImageData, { still: Uint8ClampedArray; at: { width: number; height: number; left: number; top: number } }>();   // each AI picture -> the still place of its camera shot, and where the picture sits on it
const cutMasks = new WeakMap<ImageData, Uint8Array>();
const cutMaskOf = (bitmap: ImageData): Uint8Array | null => {
  const known = cutMasks.get(bitmap); if (known) return known;
  const one = stillOf.get(bitmap), usable = getUsableBitmap(bitmap); if (!one || !usable) return null;
  try { const bits = placeMask(usable, one.still, one.at); cutMasks.set(bitmap, bits); return bits; } catch { return null; }
};
// (Dec 3) pictures packed the moment they were put on the canvas: their fingerprint for saving is made afterwards (packPicturesOffCanvas)
const digestLater = new WeakSet<ImageData>();
// how a picture looks in a few points (48 x 27), for finding camera cuts: taken once - reading all 208 pictures again after every edit froze the page 4 s
const LOOK_X = 48, LOOK_Y = 27, cameraLooks = new WeakMap<ImageData, Uint8Array>();
const cameraLookOf = (bitmap: ImageData, pixels?: Uint8ClampedArray): Uint8Array | null => {
  const known = cameraLooks.get(bitmap); if (known) return known;
  const d = pixels ?? getUsableBitmap(bitmap)?.data; if (!d) return null;
  const look = new Uint8Array(LOOK_X * LOOK_Y);
  for (let gy = 0; gy < LOOK_Y; gy += 1) for (let gx = 0; gx < LOOK_X; gx += 1) {
    const x = Math.floor(((gx + 0.5) / LOOK_X) * bitmap.width), y = Math.floor(((gy + 0.5) / LOOK_Y) * bitmap.height), i = (y * bitmap.width + x) * 4, a = d[i + 3] / 255;
    look[gy * LOOK_X + gx] = Math.round(((d[i] + d[i + 1] + d[i + 2]) / 3) * a + 255 * (1 - a));
  }
  if (getRasterReferenceSize(bitmap)) cameraLooks.set(bitmap, look);   // (only a picture that is never changed in place)
  return look;
};
const packNewPicture = (bitmap: ImageData) => {
  if (!getRasterReferenceSize(bitmap)) return;
  inkCache.set(bitmap, stablePaintedBounds(bitmap.data, bitmap.width, bitmap.height) !== null);
  cameraLookOf(bitmap, bitmap.data);
  digestLater.add(bitmap);
  packPixelData(bitmap.data);
};
// (the AI frame he is ON is drawn by the canvas itself from its own pixels: a white page right under it keeps it looking exactly as
// it always did - the Background layer is seen on every other frame, while playing, and when another layer is picked)
let whitePageCache: ImageData | null = null;
const whitePageFor = (width: number, height: number): ImageData | null => {
  if (whitePageCache && whitePageCache.width === width && whitePageCache.height === height) return whitePageCache;
  try { const page = new ImageData(width, height); page.data.fill(255); whitePageCache = page; return page; } catch { return null; }
};
// (Dec 3, Arthur: "If I'm in one layer, I only edit that layer... I erased the stick figure and background") the white page lies only under what is still drawn on his
// AI frame: where he erased, the Background layer is seen at once, as while playing
let plateOf: { bitmap: WeakRef<ImageData>; page: ImageData | null } | null = null;   // (only the last one: a page is 8 MB)
const whitePlateFor = (bitmap: ImageData): ImageData | null => {
  if (plateOf && plateOf.bitmap.deref() === bitmap) return plateOf.page;
  const usable = getUsableBitmap(bitmap); if (!usable) return whitePageFor(bitmap.width, bitmap.height);
  try { const page = new ImageData(usable.width, usable.height), from = new Uint32Array(usable.data.buffer, usable.data.byteOffset, usable.width * usable.height), to = new Uint32Array(page.data.buffer); let empty = 0;
    for (let q = 0; q < from.length; q += 1) if (from[q] >>> 24) to[q] = 0xffffffff; else empty += 1;
    // (the eraser's soft edge, half there: over white it was a light line round the spot. No white within 3 pixels of an empty one)
    if (empty) { const W = usable.width, H = usable.height, R = 3, row = new Uint8Array(from.length); for (let y = 0; y < H; y += 1) { let l = -99; for (let x = 0; x < W + R; x += 1) { if (x < W && !(from[y * W + x] >>> 24)) l = x; if (x >= R && x - l <= 2 * R) row[y * W + x - R] = 1; } } for (let x = 0; x < W; x += 1) { let l = -99; for (let y = 0; y < H + R; y += 1) { if (y < H && row[y * W + x]) l = y; if (y >= R && y - l <= 2 * R) to[(y - R) * W + x] = 0; } } }
    const made = empty === from.length ? null : page; plateOf = { bitmap: new WeakRef(bitmap), page: made }; return made; } catch { return whitePageFor(bitmap.width, bitmap.height); }
};
const isAiLayerName = (name: string) => name.startsWith("AI:");

const invalidateBitmapRenderCaches = (bitmap: ImageData | null) => {
  if (!bitmap) {
    return;
  }

  bitmapCanvasCache.delete(bitmap);
  bitmapStoredPreviewUrlCache.delete(bitmap);
};

const cloneMotionTweenOrigin = (origin: MotionTweenOrigin | null) => (origin ? { ...origin } : null);

const cloneMotionTweenData = (motionTween: MotionTweenData | null): MotionTweenData | null =>
  motionTween
    ? {
        mode: motionTween.mode,
        stageWidth: motionTween.stageWidth,
        stageHeight: motionTween.stageHeight,
        spriteBitmap: cloneBitmap(motionTween.spriteBitmap),
        startOrigin: cloneMotionTweenOrigin(motionTween.startOrigin),
        endOrigin: cloneMotionTweenOrigin(motionTween.endOrigin),
      }
    : null;

const normalizeStoredDrawingTextObject = (
  textObject: StoredDrawingTextObject | DrawingTextObject,
): DrawingTextObject => {
  const fontFamily = (
    textObject.fontFamily === "Verdana" ||
    textObject.fontFamily === "Georgia" ||
    textObject.fontFamily === "Times New Roman" ||
    textObject.fontFamily === "Courier New"
  )
    ? textObject.fontFamily
    : DEFAULT_DRAWING_TEXT_FONT;

  return {
    id: textObject.id,
    text: textObject.text,
    x: textObject.x,
    y: textObject.y,
    width: Math.max(32, textObject.width),
    flipX: Boolean((textObject as DrawingTextObject | StoredDrawingTextObject).flipX),
    flipY: Boolean((textObject as DrawingTextObject | StoredDrawingTextObject).flipY),
    rotation: normalizeDrawingTextRotation((textObject as DrawingTextObject | StoredDrawingTextObject).rotation ?? 0),
    fontFamily,
    fontSize: Math.max(10, textObject.fontSize),
    color: /^#[0-9a-fA-F]{6}$/.test(textObject.color) ? textObject.color : DEFAULT_DRAWING_TEXT_COLOR,
    bold: Boolean(textObject.bold),
    italic: Boolean(textObject.italic),
    ...(typeof textObject.world === "number" && textObject.world > 0 ? { world: textObject.world } : {}),
  };
};

const serializeTextObject = (textObject: DrawingTextObject): StoredDrawingTextObject => ({
  ...normalizeStoredDrawingTextObject(textObject),
});

const cloneWorkspaceTextObjects = (textObjects: DrawingTextObject[]) => cloneDrawingTextObjects(textObjects);

const cloneWorkspaceTimelineFrame = (frame: WorkspaceTimelineFrame): WorkspaceTimelineFrame => ({
  ...frame,
  bitmap: cloneBitmap(frame.bitmap),
  previewUrl: frame.previewUrl ?? null,
  tweenEndBitmap: cloneBitmap(frame.tweenEndBitmap),
  tweenEndPreviewUrl: frame.tweenEndPreviewUrl ?? null,
  motionTween: cloneMotionTweenData(frame.motionTween),
  soundAttachment: frame.soundAttachment ? { ...frame.soundAttachment } : null,
  textObjects: cloneWorkspaceTextObjects(frame.textObjects),
});

const cloneWorkspaceTimelineFrameMetadata = (frame: WorkspaceTimelineFrame): WorkspaceTimelineFrameMetadata => ({
  id: frame.id,
  kind: frame.kind,
  cellType: frame.cellType,
  stateId: frame.stateId,
  isBlank: Boolean(frame.isBlank),
  hasTweenEndpoint: Boolean(frame.hasTweenEndpoint),
  previewUrl: frame.previewUrl ?? null,
  tweenEndPreviewUrl: frame.tweenEndPreviewUrl ?? null,
  motionTween: cloneMotionTweenData(frame.motionTween),
  soundAttachment: frame.soundAttachment ? { ...frame.soundAttachment } : null,
  textObjects: cloneWorkspaceTextObjects(frame.textObjects),
});

const cloneWorkspaceLayer = (layer: WorkspaceLayer): WorkspaceLayer => ({
  ...layer,
  timelineFrames: layer.timelineFrames.map(cloneWorkspaceTimelineFrame),
});

const cloneWorkspaceTimelineFrames = (frames: WorkspaceTimelineFrame[]) => frames.map(cloneWorkspaceTimelineFrame);

const isBackgroundWorkspaceLayer = (layer: WorkspaceLayer | null | undefined) =>
  Boolean(layer && BACKGROUND_LAYER_NAME_PATTERN.test(layer.name));

const cloneWorkspaceLayers = (layers: WorkspaceLayer[]) => layers.map(cloneWorkspaceLayer);

const findBitmapBoundsWithAlphaThreshold = (bitmap: ImageData | null, alphaThreshold: number): BitmapBounds | null => {
  if (!bitmap) return null;

  let minX = bitmap.width;
  let minY = bitmap.height;
  let maxX = -1;
  let maxY = -1;

  const data = framePixels(bitmap).data;
  for (let y = 0; y < bitmap.height; y += 1) {
    for (let x = 0; x < bitmap.width; x += 1) {
      const alpha = data[(y * bitmap.width + x) * 4 + 3];
      if (alpha <= alphaThreshold) {
        continue;
      }

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (maxX < minX || maxY < minY) {
    return null;
  }

  return {
    left: minX,
    top: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
};

const findSavePathBitmapBounds = (bitmap: ImageData | null) => findBitmapBoundsWithAlphaThreshold(bitmap, SAVE_PATH_ALPHA_THRESHOLD);

const isBitmapEmpty = (bitmap: ImageData | null) => {
  if (!bitmap) {
    return true;
  }
  if (isFramePicturePacked(bitmap) && inkCache.get(bitmap)) return false;   // (a packed picture never changes: it is known to have ink)

  const data = framePixels(bitmap).data;
  for (let index = 3; index < data.length; index += 4) {
    if (data[index] > SAVE_PATH_ALPHA_THRESHOLD) {
      return false;
    }
  }

  return true;
};

const hasSnapshotDirtyPatch = (
  snapshot?: TimelineFrameSnapshot | DrawingCanvasSnapshot | WorkspaceTimelineFrame | null,
): snapshot is (
  TimelineFrameSnapshot & {
    dirtyPatchBitmap: ImageData;
    dirtyPatchRect: { left: number; top: number; width: number; height: number };
    bitmapWidth: number;
    bitmapHeight: number;
  }
) => {
  if (!snapshot?.dirtyPatchBitmap || !snapshot.dirtyPatchRect) {
    return false;
  }

  const { left, top, width, height } = snapshot.dirtyPatchRect;
  const bitmapWidth = snapshot.bitmapWidth ?? snapshot.dirtyPatchBitmap.width;
  const bitmapHeight = snapshot.bitmapHeight ?? snapshot.dirtyPatchBitmap.height;
  const expectedLength = getExpectedBitmapDataLength(width, height);

  return (
    getExpectedBitmapDataLength(bitmapWidth, bitmapHeight) !== null &&
    expectedLength !== null &&
    snapshot.dirtyPatchBitmap.width === width &&
    snapshot.dirtyPatchBitmap.height === height &&
    snapshot.dirtyPatchBitmap.data.length >= expectedLength &&
    left >= 0 &&
    top >= 0 &&
    left + width <= bitmapWidth &&
    top + height <= bitmapHeight
  );
};

const applyBitmapPatch = (
  target: ImageData,
  patch: ImageData,
  rect: { left: number; top: number; width: number; height: number },
) => {
  // Prepare provenance before writing pixels so a limit/validation failure is atomic.
  const nextCoverage = patchPaintCoverage(getBitmapPaintCoverage(target), getBitmapPaintCoverage(patch),
    rect.left, rect.top, rect.width, rect.height, target.width, target.height);
  const rowWidth = rect.width * 4;
  for (let row = 0; row < rect.height; row += 1) {
    const sourceStart = row * rowWidth;
    const targetStart = ((rect.top + row) * target.width + rect.left) * 4;
    target.data.set(patch.data.subarray(sourceStart, sourceStart + rowWidth), targetStart);
  }
  attachBitmapPaintCoverage(target, nextCoverage);
};

const captureBitmapPatch = (
  sourceBitmap: ImageData | null,
  rect: { left: number; top: number; width: number; height: number },
  reference?: { width: number; height: number },
): ImageData => {
  const expectedLength = getExpectedBitmapDataLength(rect.width, rect.height);
  if (expectedLength === null) {
    return new ImageData(1, 1);
  }

  const usableSourceBitmap = getUsableBitmap(sourceBitmap);
  if (!usableSourceBitmap) return new ImageData(rect.width, rect.height);
  return captureRasterReferencePatch(usableSourceBitmap, rect, reference ?? resolveRasterReferenceSize(usableSourceBitmap));
};

const snapshotBitmapMatches = (
  currentBitmap: ImageData | null,
  snapshot?: TimelineFrameSnapshot | DrawingCanvasSnapshot | WorkspaceTimelineFrame | null,
) => {
  if (hasSnapshotDirtyPatch(snapshot)) {
    const { dirtyPatchBitmap, dirtyPatchRect } = snapshot;
    const currentPatch = captureRasterReferencePatch(
      currentBitmap,
      dirtyPatchRect,
      { width: snapshot.bitmapWidth, height: snapshot.bitmapHeight },
    );
    const rowWidth = dirtyPatchRect.width * 4;
    for (let row = 0; row < dirtyPatchRect.height; row += 1) {
      const sourceStart = row * rowWidth;
      const targetStart = row * rowWidth;

      for (let index = 0; index < rowWidth; index += 1) {
        const currentValue = currentPatch.data[targetStart + index];
        if (currentValue !== dirtyPatchBitmap.data[sourceStart + index]) {
          return false;
        }
      }
    }

    return paintCoveragesEqual(
      getBitmapPaintCoverage(currentPatch),
      getBitmapPaintCoverage(dirtyPatchBitmap),
    );
  }

  return bitmapsEqual(currentBitmap, snapshot?.bitmap ?? null);
};

const materializeSnapshotBitmap = (
  snapshot: TimelineFrameSnapshot | DrawingCanvasSnapshot | WorkspaceTimelineFrame | null | undefined,
  currentBitmap: ImageData | null,
  options?: { mutateCurrentBitmap?: boolean },
): ImageData | null => {
  if (hasSnapshotDirtyPatch(snapshot)) {
    const usableDirtyPatchBitmap = getUsableBitmap(snapshot.dirtyPatchBitmap);
    if (!usableDirtyPatchBitmap || getExpectedBitmapDataLength(snapshot.bitmapWidth, snapshot.bitmapHeight) === null) {
      throw new Error("invalid_snapshot_patch");
    }
    if (currentBitmap && !isBitmapDataShapeValid(currentBitmap)) {
      throw new Error("snapshot_base_dimensions_changed");
    }
    if (
      options?.mutateCurrentBitmap &&
      currentBitmap &&
      !getRasterReferenceSize(currentBitmap) && !isFramePicturePacked(currentBitmap) &&
      currentBitmap.width === snapshot.bitmapWidth &&
      currentBitmap.height === snapshot.bitmapHeight
    ) {
      applyBitmapPatch(currentBitmap, usableDirtyPatchBitmap, snapshot.dirtyPatchRect);
      return currentBitmap;
    }
    return mergeRasterReferencePatch(
      currentBitmap,
      usableDirtyPatchBitmap,
      snapshot.dirtyPatchRect,
      { width: snapshot.bitmapWidth, height: snapshot.bitmapHeight },
    );
  }

  return getUsableBitmap(snapshot?.bitmap ?? null);
};

/** A smaller view is never authority to crop the stored authoring extent. */
const normalizeCapturedSnapshotExtent = (snapshot: DrawingCanvasSnapshot, current: ImageData | null): DrawingCanvasSnapshot => {
  if (snapshot.replaceBitmap) return snapshot;
  if (!current) return snapshot;
  const dirty = hasSnapshotDirtyPatch(snapshot);
  const snapshotBitmap = snapshot.bitmap;
  const snapshotReference = snapshotBitmap ? resolveRasterReferenceSize(snapshotBitmap) : null;
  const viewWidth = dirty ? snapshot.bitmapWidth : snapshotReference?.width;
  const viewHeight = dirty ? snapshot.bitmapHeight : snapshotReference?.height;
  if (!viewWidth || !viewHeight) throw new Error("missing_snapshot_extent");
  // A compact frame stands for its full reference size; keep that size so export framing never changes.
  // (Nov 23) Only a picture in the SAME pixel space as the canvas: a picture saved in another space (an older screen's)
  // is first drawn in the canvas's space when the change is laid in (compactRasterBitmap.ts), so its old size has no say.
  const view = { width: viewWidth, height: viewHeight };
  const currentSpace = resolveRasterReferenceSize(current);
  const reference = getRasterReferenceSize(current) && !samePixelSpace(currentSpace, view) ? view : currentSpace;
  const width = Math.max(viewWidth, reference.width), height = Math.max(viewHeight, reference.height);
  if (getExpectedBitmapDataLength(width, height) === null) throw new Error("snapshot_extent_limit");
  if (dirty && viewWidth === width && viewHeight === height) return snapshot;
  const patch = dirty ? snapshot.dirtyPatchBitmap : snapshotBitmap!;
  const rect = {
    left: bitmapCenterOffset(width, viewWidth) + (dirty ? snapshot.dirtyPatchRect.left : 0),
    top: bitmapCenterOffset(height, viewHeight) + (dirty ? snapshot.dirtyPatchRect.top : 0),
    width: patch.width, height: patch.height,
  };
  return {
    ...snapshot,
    bitmap: null,
    dirtyPatchBitmap: patch,
    dirtyPatchRect: rect,
    bitmapWidth: width,
    bitmapHeight: height,
  };
};

const adoptSnapshot = (
  snapshot?: TimelineFrameSnapshot | WorkspaceTimelineFrame | null,
  options?: { isolateBitmap?: boolean },
): TimelineFrameSnapshot => {
  // (Dec 3) a packed picture stays the packed picture: taking its unpacked stand-in here put every frame of a big clip back raw (1.7 GB)
  const packedBitmap = !options?.isolateBitmap && !hasSnapshotDirtyPatch(snapshot) && snapshot?.bitmap && isFramePicturePacked(snapshot.bitmap) ? snapshot.bitmap : null;
  const materializedBitmap = packedBitmap ?? materializeSnapshotBitmap(snapshot, null);
  const bitmap = options?.isolateBitmap ? cloneBitmap(materializedBitmap) : materializedBitmap;

  if (isBitmapEmpty(bitmap)) {
    return {
      bitmap: null,
      previewUrl: null,
    };
  }

  return {
    bitmap,
    previewUrl: snapshot ? snapshot.previewUrl : null,
  };
};

const resolveSnapshotPreviewUrl = ({
  nextPreviewUrl,
  existingPreviewUrl,
  didBitmapChange,
}: {
  nextPreviewUrl: string | null | undefined;
  existingPreviewUrl: string | null | undefined;
  didBitmapChange: boolean;
}) => {
  if (nextPreviewUrl !== undefined) {
    return nextPreviewUrl ?? null;
  }

  return didBitmapChange ? null : (existingPreviewUrl ?? null);
};

const isFrameStateStart = (frame?: Pick<TimelineFrame, "cellType"> | null) =>
  frame?.cellType === "keyframe" || frame?.cellType === "blank-keyframe";

const isEmptyTimelineSlot = (frame?: Pick<TimelineFrame, "cellType"> | null) =>
  !frame || frame.cellType === "empty" || frame.cellType === "blank-keyframe";

const canFrameOwnSnapshot = (frame?: Pick<TimelineFrame, "cellType"> | null) =>
  !!frame && frame.cellType !== "empty" && (isFrameStateStart(frame) || frame.cellType === "tween");

const createTimelineFrame = (
  id: number,
  kind: TimelineFrameKind,
  cellType: TimelineFrameCellType,
  stateId: number,
  snapshot?: TimelineFrameSnapshot | null,
): WorkspaceTimelineFrame => {
  const isolatedSnapshot =
    cellType === "blank-keyframe"
      ? { bitmap: null, previewUrl: null }
      : canFrameOwnSnapshot({ cellType })
        ? adoptSnapshot(snapshot)
        : { bitmap: null, previewUrl: null };

  return {
    id,
    kind,
    cellType,
    stateId,
    isBlank: cellType === "blank-keyframe",
    hasTweenEndpoint: false,
    bitmap: isolatedSnapshot.bitmap,
    previewUrl: isolatedSnapshot.previewUrl ?? null,
    tweenEndBitmap: null,
    tweenEndPreviewUrl: null,
    motionTween: null,
    soundAttachment: null,
    textObjects: [],
  };
};

const createEmptyTimelineFrame = (id: number): WorkspaceTimelineFrame => createTimelineFrame(id, "frame", "empty", id);

// The layer's frames with `count` of them (from `start`) replaced by `inserted`; later frames come after the
// inserted ones. A held picture whose own cell is replaced goes with it (no hold is left without its picture).
const spliceAnimatorFrames = (frames: WorkspaceTimelineFrame[], start: number, count: number, inserted: WorkspaceTimelineFrame[]) => {
  let end = Math.min(frames.length, start + Math.max(0, count));
  const removed = new Set(frames.slice(start, end).filter((frame) => frame.cellType !== "empty").map((frame) => frame.stateId));
  while (end < frames.length && frames[end].cellType !== "empty" && !isFrameStateStart(frames[end]) && removed.has(frames[end].stateId)) end += 1;
  return [...frames.slice(0, start), ...inserted, ...frames.slice(end)];
};

const serializeBitmap = (bitmap: ImageData | null, preserveDataReference = false): PaintSerializedBitmap | null => {
  // (never save an empty frame over a drawing: a picture whose pixels cannot be given back stops the save instead)
  if (bitmap && arePixelsLost(bitmap)) throw new Error("frame_picture_pixels_missing");
  // (light memory) a packed picture is handed on as it is (the save reads its bytes through framePictureStore.ts when it needs them)
  if (bitmap && preserveDataReference && isFramePicturePacked(bitmap)) {
    return copyRasterReferenceSize(bitmap, { width: bitmap.width, height: bitmap.height, data: bitmap.data,
      ...(getBitmapPaintCoverage(bitmap) ? { paintCoverage: getBitmapPaintCoverage(bitmap)! } : {}) });
  }
  const usableBitmap = getUsableBitmap(bitmap);
  return usableBitmap
    ? copyRasterReferenceSize(usableBitmap, {
        width: usableBitmap.width,
        height: usableBitmap.height,
        data: preserveDataReference ? usableBitmap.data : new Uint8ClampedArray(usableBitmap.data),
        ...(getBitmapPaintCoverage(usableBitmap) ? { paintCoverage: getBitmapPaintCoverage(usableBitmap)! } : {}),
      })
    : null;
};

const deserializeBitmap = (bitmap: SerializedBitmap | null | undefined, reuseClampedData = false) => {
  if (!bitmap) {
    return null;
  }

  const restored = createImageDataSafely(bitmap.data, bitmap.width, bitmap.height, reuseClampedData);
  return restored ? copyRasterReferenceSize(bitmap, attachBitmapPaintCoverage(restored, (bitmap as PaintSerializedBitmap).paintCoverage ?? getBitmapPaintCoverage(bitmap))) : null;
};

const serializeMotionTweenData = (motionTween: MotionTweenData | null, preserveBitmapReferences = false): StoredMotionTweenData | null =>
  motionTween
    ? {
        mode: motionTween.mode,
        stageWidth: motionTween.stageWidth,
        stageHeight: motionTween.stageHeight,
        spriteBitmap: serializeBitmap(motionTween.spriteBitmap, preserveBitmapReferences),
        startOrigin: cloneMotionTweenOrigin(motionTween.startOrigin),
        endOrigin: cloneMotionTweenOrigin(motionTween.endOrigin),
      }
    : null;

const deserializeMotionTweenData = (motionTween: StoredMotionTweenData | null | undefined, reuseClampedData = false): MotionTweenData | null =>
  motionTween
    ? {
        mode: motionTween.mode,
        stageWidth: motionTween.stageWidth,
        stageHeight: motionTween.stageHeight,
        spriteBitmap: deserializeBitmap(motionTween.spriteBitmap, reuseClampedData),
        startOrigin: cloneMotionTweenOrigin(motionTween.startOrigin),
        endOrigin: cloneMotionTweenOrigin(motionTween.endOrigin),
      }
    : null;

const serializeSoundAttachment = (soundAttachment: WorkspaceSoundAttachment | null): StoredDrawingSoundAttachment | null =>
  soundAttachment ? { ...soundAttachment } : null;

const deserializeSoundAttachment = (
  soundAttachment: StoredDrawingSoundAttachment | null | undefined,
): WorkspaceSoundAttachment | null =>
  soundAttachment
    ? {
        ...soundAttachment,
        timingFeel: soundAttachment.timingFeel ?? null,
        intensityFeel: soundAttachment.intensityFeel ?? null,
        audioDataUrl: soundAttachment.audioDataUrl ?? null,
        contentType: soundAttachment.contentType === "voice-placeholder" ? "voice-placeholder" : "sfx",
        speechText: soundAttachment.speechText ?? null,
      }
    : null;

const serializeTimelineFrame = (frame: WorkspaceTimelineFrame, preserveBitmapReferences = false): StoredDrawingTimelineFrame => ({
  id: frame.id,
  kind: frame.kind,
  cellType: frame.cellType,
  stateId: frame.stateId,
  isBlank: frame.isBlank,
  hasTweenEndpoint: frame.hasTweenEndpoint,
  bitmap: frame.cellType === "blank-keyframe" ? null : serializeBitmap(frame.bitmap, preserveBitmapReferences),
  previewUrl:
    frame.cellType === "blank-keyframe" ? null : (createStoredBitmapPreviewUrl(frame.bitmap) ?? frame.previewUrl ?? null),
  tweenEndBitmap: frame.cellType === "blank-keyframe" ? null : serializeBitmap(frame.tweenEndBitmap, preserveBitmapReferences),
  tweenEndPreviewUrl:
    frame.cellType === "blank-keyframe"
      ? null
      : (createStoredBitmapPreviewUrl(frame.tweenEndBitmap) ?? frame.tweenEndPreviewUrl ?? null),
  motionTween: serializeMotionTweenData(frame.motionTween, preserveBitmapReferences),
  soundAttachment: serializeSoundAttachment(frame.soundAttachment),
  textObjects: frame.cellType === "blank-keyframe" ? [] : frame.textObjects.map(serializeTextObject),
});

const deserializeTimelineFrame = (frame: StoredDrawingTimelineFrame, reuseClampedData = false): WorkspaceTimelineFrame => {
  const isBlankKeyframe = frame.isBlank === true || frame.cellType === "blank-keyframe";
  const bitmap = isBlankKeyframe ? null : deserializeBitmap(frame.bitmap, reuseClampedData);
  const tweenEndBitmap = isBlankKeyframe ? null : deserializeBitmap(frame.tweenEndBitmap, reuseClampedData);
  // (Nov 14) The stored preview picture was made from exactly this picture when it was saved. It is remembered for it, so
  // the first save after opening a project does not make every frame's preview again (minutes on a long animation).
  if (bitmap && frame.previewUrl) bitmapStoredPreviewUrlCache.set(bitmap, frame.previewUrl);
  if (tweenEndBitmap && frame.tweenEndPreviewUrl) bitmapStoredPreviewUrlCache.set(tweenEndBitmap, frame.tweenEndPreviewUrl);

  return {
    id: frame.id,
    kind: frame.kind,
    cellType: frame.cellType,
    stateId: frame.stateId,
    isBlank: isBlankKeyframe,
    hasTweenEndpoint: Boolean(frame.hasTweenEndpoint),
    bitmap,
    previewUrl: isBlankKeyframe ? null : (frame.previewUrl ?? null),
    tweenEndBitmap,
    tweenEndPreviewUrl: isBlankKeyframe ? null : (frame.tweenEndPreviewUrl ?? null),
    motionTween: isBlankKeyframe ? null : deserializeMotionTweenData(frame.motionTween, reuseClampedData),
    soundAttachment: isBlankKeyframe ? null : deserializeSoundAttachment(frame.soundAttachment),
    textObjects: isBlankKeyframe ? [] : (frame.textObjects ?? []).map(normalizeStoredDrawingTextObject),
  };
};

const createDefaultWorkspaceLayers = (): WorkspaceLayer[] => [
  {
    id: DEFAULT_INITIAL_LAYER_ID,
    name: "Layer 1",
    orderIndex: 0,
    timelineFrames: [createTimelineFrame(1, "keyframe", "keyframe", 1)],
  },
];

const getMaxTimelineFrameId = (layers: WorkspaceLayer[]) =>
  layers.reduce(
    (highestFrameId, layer) =>
      Math.max(highestFrameId, ...layer.timelineFrames.map((frame) => frame.id)),
    0,
  );

const getNextLayerNumber = (layers: WorkspaceLayer[]) =>
  Math.max(
    2,
    ...layers.map((layer) => {
      const match = layer.id.match(/layer-(\d+)/);
      return match ? Number(match[1]) + 1 : 1;
    }),
  );

const createDefaultDrawingWorkspaceState = (
  projectTitle = DEFAULT_PROJECT_TITLE,
): DrawingWorkspaceInitialState => {
  const layers = createDefaultWorkspaceLayers();

  return {
    projectId: null,
    projectTitle,
    activeTool: "Select",
    brushSize: 4,
    eraserSize: 12,
    fillColor: "#000000",
    timelineFps: 24, // (Nov 14, Arthur: "on default I want 24") the animator draws 24 pictures a second
    shapeType: "Square",
    layers,
    activeLayerId: layers[0].id,
    currentFrameIndex: 0,
    selectedTimelineIndex: 0,
    isOnionEnabled: false,
    nextTimelineFrameId: getMaxTimelineFrameId(layers) + 1,
    nextLayerNumber: getNextLayerNumber(layers),
  };
};

const createDrawingWorkspaceInitialState = (
  project?: StoredDrawingProject | null,
  reuseClampedData = false,
): DrawingWorkspaceInitialState => {
  if (!project) {
    return createDefaultDrawingWorkspaceState();
  }

  const loadedLayers = normalizeLayerOrder(
    (project.data.layers ?? []).map((layer) => ({
      id: layer.id,
      name: layer.name,
      orderIndex: layer.orderIndex,
      timelineFrames: (layer.timelineFrames ?? []).map(frame => deserializeTimelineFrame(frame, reuseClampedData)),
    })),
  );
  const layers = loadedLayers.length > 0 ? loadedLayers : createDefaultWorkspaceLayers();
  const activeLayer = getLayerById(layers, project.data.activeLayerId) ?? layers[0];
  const maxTimelineIndex = Math.max(0, getGlobalTimelineFrameCount(layers) - 1);
  const highestTimelineFrameId = getMaxTimelineFrameId(layers);
  const nextTimelineFrameId = Math.max(project.data.nextTimelineFrameId ?? 0, highestTimelineFrameId + 1);

  return {
    projectId: project.id,
    projectTitle: project.name || DEFAULT_PROJECT_TITLE,
    activeTool: project.data.activeTool ?? "Select",
    brushSize: project.data.brushSize ?? 4,
    eraserSize: project.data.eraserSize ?? 12,
    fillColor: project.data.fillColor ?? "#000000",
    timelineFps: project.data.timelineFps ?? 12,
    shapeType: project.data.shapeType ?? "Square",
    layers,
    activeLayerId: activeLayer?.id ?? layers[0].id,
    currentFrameIndex: Math.max(0, Math.min(project.data.currentFrameIndex ?? 0, maxTimelineIndex)),
    selectedTimelineIndex: Math.max(0, Math.min(project.data.selectedTimelineIndex ?? 0, maxTimelineIndex)),
    isOnionEnabled: Boolean(project.data.isOnionEnabled),
    nextTimelineFrameId,
    nextLayerNumber: Math.max(project.data.nextLayerNumber ?? 0, getNextLayerNumber(layers)),
  };
};

const normalizeLayerOrder = (layers: WorkspaceLayer[]) => layers.map((layer, index) => ({ ...layer, orderIndex: index }));

const getLayerById = (layers: WorkspaceLayer[], layerId: string) => layers.find((layer) => layer.id === layerId) ?? null;

const findTimelineFrameIndexById = (frames: WorkspaceTimelineFrame[], frameId: number) =>
  frames.findIndex((frame) => frame.id === frameId);

const materializeBitmapPatch = ({
  currentBitmap,
  patchBitmap,
  patchRect,
  bitmapWidth,
  bitmapHeight,
  bitmapIsNull,
}: {
  currentBitmap: ImageData | null;
  patchBitmap: ImageData;
  patchRect: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  bitmapWidth: number;
  bitmapHeight: number;
  bitmapIsNull: boolean;
}) => {
  if (bitmapIsNull) return null;
  const snapshot = { bitmap: null, previewUrl: null, dirtyPatchBitmap: patchBitmap,
    dirtyPatchRect: patchRect, bitmapWidth, bitmapHeight };
  const nextBitmap = materializeSnapshotBitmap(snapshot, currentBitmap);

  // A restored full patch must not become the live mutable history payload.
  const restored = nextBitmap === patchBitmap ? cloneBitmap(nextBitmap) : nextBitmap;
  // Carry the small row/column counts through history restoration. Otherwise
  // the next stroke rebuilds them by scanning the entire restored bitmap.
  primeOpaqueBoundsCacheFromDirtyPatch(restored, currentBitmap, snapshot);
  return restored;
};

const applyWorkspaceTimelineFrameMetadata = (
  currentFrame: WorkspaceTimelineFrame,
  metadata: WorkspaceTimelineFrameMetadata,
  target: "bitmap" | "tweenEndBitmap",
  bitmap: ImageData | null,
): WorkspaceTimelineFrame => ({
  ...currentFrame,
  id: metadata.id,
  kind: metadata.kind,
  cellType: metadata.cellType,
  stateId: metadata.stateId,
  isBlank: metadata.isBlank,
  hasTweenEndpoint: metadata.hasTweenEndpoint,
  previewUrl: metadata.previewUrl,
  tweenEndPreviewUrl: metadata.tweenEndPreviewUrl,
  motionTween: cloneMotionTweenData(metadata.motionTween),
  soundAttachment: metadata.soundAttachment ? { ...metadata.soundAttachment } : null,
  textObjects: cloneWorkspaceTextObjects(metadata.textObjects),
  bitmap: target === "bitmap" ? bitmap : currentFrame.bitmap,
  tweenEndBitmap: target === "tweenEndBitmap" ? bitmap : currentFrame.tweenEndBitmap,
});

const resolveWorkspaceTimelineFrameTargetBitmap = (
  frame: WorkspaceTimelineFrame,
  target: "bitmap" | "tweenEndBitmap",
) => (target === "bitmap" ? frame.bitmap : frame.tweenEndBitmap);

const createLocalDrawingHistoryEntry = ({
  context,
  currentFrame,
  nextFrame,
  snapshot,
  beforePatchBitmapOverride,
}: {
  context: LocalDrawingHistoryContext;
  currentFrame: WorkspaceTimelineFrame;
  nextFrame: WorkspaceTimelineFrame;
  snapshot: TimelineFrameSnapshot | null;
  beforePatchBitmapOverride?: ImageData | null;
}): LocalDrawingHistoryEntry => {
  const beforeFrameMeta = cloneWorkspaceTimelineFrameMetadata(currentFrame);
  const afterFrameMeta = cloneWorkspaceTimelineFrameMetadata(nextFrame);
  const currentBitmap = resolveWorkspaceTimelineFrameTargetBitmap(currentFrame, context.target);
  const nextBitmap = resolveWorkspaceTimelineFrameTargetBitmap(nextFrame, context.target);

  if (hasSnapshotDirtyPatch(snapshot)) {
    return {
      kind: "patch",
      contextKey: context.key,
      layerId: context.layerId,
      viewFrameId: context.viewFrameId,
      targetFrameId: context.targetFrameId,
      target: context.target,
      bitmapWidth: snapshot.bitmapWidth,
      bitmapHeight: snapshot.bitmapHeight,
      patchRect: { ...snapshot.dirtyPatchRect },
      beforePatchBitmap: beforePatchBitmapOverride ?? captureBitmapPatch(currentBitmap, snapshot.dirtyPatchRect, {
        width: snapshot.bitmapWidth,
        height: snapshot.bitmapHeight,
      }),
      afterPatchBitmap: cloneBitmap(snapshot.dirtyPatchBitmap)!,
      beforeBitmapNull: currentBitmap === null,
      afterBitmapNull: nextBitmap === null,
      beforeFrameMeta,
      afterFrameMeta,
    };
  }
  return {
    kind: "snapshot",
    contextKey: context.key,
    layerId: context.layerId,
    viewFrameId: context.viewFrameId,
    targetFrameId: context.targetFrameId,
    target: context.target,
    beforeBitmap: cloneBitmap(currentBitmap),
    afterBitmap: cloneBitmap(nextBitmap),
    beforeFrameMeta,
    afterFrameMeta,
  };
};

const getGlobalTimelineFrameCount = (layers: WorkspaceLayer[]) =>
  Math.max(1, ...layers.map((layer) => Math.max(1, layer.timelineFrames.length)));

const getAuthoredPlaybackFrameCountForLayers = (layers: WorkspaceLayer[]) =>
  getAuthoredPlaybackFrameCount(layers.map((layer) => layer.timelineFrames));

const createSpanContinuationFrame = (
  id: number,
  stateId: number,
  spanType: "frame" | "tween",
): WorkspaceTimelineFrame =>
  createTimelineFrame(id, spanType === "tween" ? "tween" : "frame", spanType === "tween" ? "tween" : "hold", stateId);

const findStateStartIndex = (frames: WorkspaceTimelineFrame[], stateId: number) => {
  const explicitStateStartIndex = frames.findIndex((frame) => frame.stateId === stateId && isFrameStateStart(frame));
  if (explicitStateStartIndex >= 0) {
    return explicitStateStartIndex;
  }

  return frames.findIndex((frame, index) => {
    if (frame.stateId !== stateId || frame.cellType === "empty") {
      return false;
    }

    const previousFrame = frames[index - 1];
    return index === 0 || !previousFrame || previousFrame.cellType === "empty" || previousFrame.stateId !== stateId;
  });
};

const resolveStateStartIndex = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const frame = frames[frameIndex];
  if (!frame) return -1;

  return findStateStartIndex(frames, frame.stateId);
};

const canPersistFrameSnapshot = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType === "empty") {
    return false;
  }

  return frame.cellType !== "tween" || resolveStateStartIndex(frames, frameIndex) === frameIndex;
};

const getStateSpanEndIndex = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const frame = frames[frameIndex];
  if (!frame) return frameIndex;

  let endIndex = frameIndex;
  while (endIndex + 1 < frames.length && frames[endIndex + 1].stateId === frame.stateId) {
    endIndex += 1;
  }

  return endIndex;
};

const getFrameDurationEndIndex = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const frame = frames[frameIndex];
  if (!frame) return frameIndex;

  let endIndex = frameIndex;
  if (frame.cellType === "tween") {
    while (endIndex + 1 < frames.length && frames[endIndex + 1].cellType === "tween" && frames[endIndex + 1].stateId === frame.stateId) {
      endIndex += 1;
    }

    return endIndex;
  }

  while (endIndex + 1 < frames.length && frames[endIndex + 1].cellType === "hold" && frames[endIndex + 1].stateId === frame.stateId) {
    endIndex += 1;
  }

  return endIndex;
};

const getTweenSegmentBounds = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType !== "tween") {
    return { startIndex: frameIndex, endIndex: frameIndex };
  }

  let startIndex = frameIndex;
  while (startIndex > 0 && frames[startIndex - 1].cellType === "tween" && frames[startIndex - 1].stateId === frame.stateId) {
    startIndex -= 1;
  }

  let endIndex = frameIndex;
  while (endIndex + 1 < frames.length && frames[endIndex + 1].cellType === "tween" && frames[endIndex + 1].stateId === frame.stateId) {
    endIndex += 1;
  }

  return { startIndex, endIndex };
};

const resolveTweenSpan = (frames: WorkspaceTimelineFrame[], frameIndex: number): TweenSpanResolution | null => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType === "empty") {
    return null;
  }

  let tweenFrameIndex = frameIndex;
  if (frame.cellType !== "tween") {
    const nextFrame = frames[frameIndex + 1];
    if (nextFrame?.cellType === "tween" && nextFrame.stateId === frame.stateId) {
      tweenFrameIndex = frameIndex + 1;
    } else {
      return null;
    }
  }

  const ownerIndex = resolveStateStartIndex(frames, tweenFrameIndex);
  if (ownerIndex < 0) {
    return null;
  }

  const ownerFrame = frames[ownerIndex];
  if (!ownerFrame) {
    return null;
  }

  const { startIndex: spanStartIndex, endIndex: spanEndIndex } = getTweenSegmentBounds(frames, tweenFrameIndex);
  const hasSavedEndBitmap = Boolean(ownerFrame.tweenEndBitmap);
  const hasPlaybackValidEndpoint = Boolean(
    ownerFrame.hasTweenEndpoint && hasSavedEndBitmap && hasCompleteMotionTweenData(ownerFrame.motionTween),
  );

  return {
    ownerIndex,
    ownerFrame,
    tweenFrameIndex,
    spanStartIndex,
    spanEndIndex,
    hasSavedEndBitmap,
    hasPlaybackValidEndpoint,
  };
};

const resolveTweenEditContext = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  layerId: string,
): TweenEditContext | null => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType === "empty") {
    return null;
  }

  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  if (!tweenSpan) {
    return null;
  }

  if (frame.cellType === "tween") {
    return {
      layerId,
      stateId: tweenSpan.ownerFrame.stateId,
      side: "end",
      ownerIndex: tweenSpan.ownerIndex,
      spanStartIndex: tweenSpan.spanStartIndex,
      spanEndIndex: tweenSpan.spanEndIndex,
    };
  }

  if (frameIndex !== tweenSpan.ownerIndex || !isFrameStateStart(frame)) {
    return null;
  }

  return {
    layerId,
    stateId: tweenSpan.ownerFrame.stateId,
    side: "start",
    ownerIndex: tweenSpan.ownerIndex,
    spanStartIndex: tweenSpan.spanStartIndex,
    spanEndIndex: tweenSpan.spanEndIndex,
  };
};

const resolveTweenEditSide = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  tweenEditContext?: TweenEditContext | null,
): "start" | "end" | null => {
  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  if (!tweenSpan) {
    return null;
  }

  if (
    tweenEditContext &&
    tweenEditContext.stateId === tweenSpan.ownerFrame.stateId &&
    tweenEditContext.ownerIndex === tweenSpan.ownerIndex &&
    tweenEditContext.spanStartIndex === tweenSpan.spanStartIndex &&
    tweenEditContext.spanEndIndex === tweenSpan.spanEndIndex
  ) {
    return tweenEditContext.side;
  }

  return null;
};

const cleanupTweenEndpointForState = (frames: WorkspaceTimelineFrame[], stateId: number) => {
  const ownerIndex = findStateStartIndex(frames, stateId);
  if (ownerIndex < 0) {
    return;
  }

  const hasTweenCells = frames.some((frame) => frame.stateId === stateId && frame.cellType === "tween");
  if (hasTweenCells) {
    return;
  }

  const ownerFrame = frames[ownerIndex];
  frames[ownerIndex] = {
    ...ownerFrame,
    hasTweenEndpoint: false,
    tweenEndBitmap: null,
    tweenEndPreviewUrl: null,
    motionTween: null,
  };
};

function resolveLayerLocalCopySourceSnapshot(
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  layerId: string,
): TimelineFrameSnapshot | null {
  const frame = frames[frameIndex] ?? null;
  if (!frame || isEmptyTimelineSlot(frame)) {
    return null;
  }

  const snapshot = adoptSnapshot(resolveTimelineSnapshot(frames, frameIndex, {
    tweenEditContext: resolveTweenEditContext(frames, frameIndex, layerId),
  }));

  return snapshot.bitmap ? snapshot : null;
}

const resolveLayerLocalCopySourceFrame = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
): WorkspaceTimelineFrame | null => {
  const frame = frames[frameIndex] ?? null;
  if (!frame || isEmptyTimelineSlot(frame)) {
    return null;
  }

  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  if (tweenSpan) {
    return tweenSpan.ownerFrame;
  }

  const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
  return stateStartIndex >= 0 ? (frames[stateStartIndex] ?? frame) : frame;
};

const resolveLayerLocalCopySourceTextObjects = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
) => {
  const sourceFrame = resolveLayerLocalCopySourceFrame(frames, frameIndex);
  return sourceFrame ? cloneWorkspaceTextObjects(sourceFrame.textObjects) : EMPTY_DRAWING_TEXT_OBJECTS;
};

const resolveCopiedTimelineFrame = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  layerId: string,
): CopiedTimelineFrame | null => {
  const frame = frames[frameIndex] ?? null;
  if (!frame || frame.cellType === "empty") {
    return null;
  }

  const sourceFrame = resolveLayerLocalCopySourceFrame(frames, frameIndex);
  if (!sourceFrame) {
    return null;
  }

  const snapshot = adoptSnapshot(
    resolveTimelineSnapshot(frames, frameIndex, {
      tweenEditContext: resolveTweenEditContext(frames, frameIndex, layerId),
    }),
  );
  const cellType: "keyframe" | "blank-keyframe" =
    snapshot.bitmap || sourceFrame.textObjects.length > 0 ? "keyframe" : "blank-keyframe";

  return {
    sourceLayerId: layerId,
    cellType,
    snapshot:
      cellType === "blank-keyframe"
        ? { bitmap: null, previewUrl: null }
        : {
            bitmap: cloneBitmap(snapshot.bitmap),
            previewUrl: snapshot.previewUrl ?? null,
          },
    soundAttachment: sourceFrame.soundAttachment ? { ...sourceFrame.soundAttachment } : null,
    textObjects: cloneWorkspaceTextObjects(sourceFrame.textObjects),
  };
};

const findPreviousFilledIndex = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  options?: { layerId?: string; requireCopyableBitmap?: boolean },
) => {
  for (let index = Math.min(frameIndex, frames.length - 1); index >= 0; index -= 1) {
    const frame = frames[index];
    if (isEmptyTimelineSlot(frame)) {
      continue;
    }

    if (options?.requireCopyableBitmap) {
      if (!options.layerId || !resolveLayerLocalCopySourceSnapshot(frames, index, options.layerId)) {
        continue;
      }
    }

    return index;
  }

  return -1;
};

const findNextFilledIndex = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  for (let index = Math.max(0, frameIndex); index < frames.length; index += 1) {
    if (!isEmptyTimelineSlot(frames[index])) {
      return index;
    }
  }

  return -1;
};

const createBlankBitmap = (width: number, height: number) => {
  const expectedLength = getExpectedBitmapDataLength(width, height);
  if (expectedLength === null) {
    return null;
  }

  return createImageDataSafely(new Uint8ClampedArray(expectedLength), width, height);
};

const createBlankBitmapLike = (bitmap: ImageData | null) => {
  const blank = bitmap ? createBlankBitmap(bitmap.width, bitmap.height) : null;
  return blank && bitmap ? copyRasterReferenceSize(bitmap, blank) : blank;
};

type BitmapBounds = {
  left: number;
  top: number;
  width: number;
  height: number;
};

type BitmapOpaqueBoundsCacheEntry = {
  bounds: BitmapBounds | null;
  columnOpaqueCounts: Int32Array;
  rowOpaqueCounts: Int32Array;
};

const OPAQUE_PIXEL_ALPHA_THRESHOLD = 8;
const bitmapOpaqueBoundsCache = new WeakMap<ImageData, BitmapOpaqueBoundsCacheEntry>();

const motionTweenDebug = (scope: string, payload: Record<string, unknown>) => {
  if (!ENABLE_MOTION_TWEEN_DEBUG) {
    return;
  }

  console.debug(`[motion-tween-debug] ${scope}`, payload);
};

const motionTweenWarn = (scope: string, payload: Record<string, unknown>) => {
  if (!ENABLE_MOTION_TWEEN_DEBUG) {
    return;
  }

  console.warn(`[motion-tween-debug] ${scope}`, payload);
};

const motionTweenError = (scope: string, payload: Record<string, unknown>) => {
  if (!ENABLE_MOTION_TWEEN_DEBUG) {
    return;
  }

  console.error(`[motion-tween-debug] ${scope}`, payload);
};

const aiPlaybackDebug = (scope: string, payload: Record<string, unknown>) => {
  if (!ENABLE_AI_PLAYBACK_DEBUG) {
    return;
  }

  console.debug(`[ai-playback-debug] ${scope}`, payload);
};

const cloneBitmapBounds = (bounds: BitmapBounds | null): BitmapBounds | null =>
  bounds
    ? {
        left: bounds.left,
        top: bounds.top,
        width: bounds.width,
        height: bounds.height,
      }
    : null;

const finalizeOpaqueBoundsFromCounts = (
  columnOpaqueCounts: Int32Array,
  rowOpaqueCounts: Int32Array,
): BitmapBounds | null => {
  let left = -1;
  let right = -1;
  for (let index = 0; index < columnOpaqueCounts.length; index += 1) {
    if (columnOpaqueCounts[index] > 0) {
      left = index;
      break;
    }
  }
  for (let index = columnOpaqueCounts.length - 1; index >= 0; index -= 1) {
    if (columnOpaqueCounts[index] > 0) {
      right = index;
      break;
    }
  }

  let top = -1;
  let bottom = -1;
  for (let index = 0; index < rowOpaqueCounts.length; index += 1) {
    if (rowOpaqueCounts[index] > 0) {
      top = index;
      break;
    }
  }
  for (let index = rowOpaqueCounts.length - 1; index >= 0; index -= 1) {
    if (rowOpaqueCounts[index] > 0) {
      bottom = index;
      break;
    }
  }

  if (left < 0 || right < left || top < 0 || bottom < top) {
    return null;
  }

  return {
    left,
    top,
    width: right - left + 1,
    height: bottom - top + 1,
  };
};

const buildOpaqueBoundsCacheEntry = (bitmap: ImageData): BitmapOpaqueBoundsCacheEntry => {
  const usableBitmap = getUsableBitmap(bitmap);
  if (!usableBitmap) {
    return {
      bounds: null,
      columnOpaqueCounts: new Int32Array(0),
      rowOpaqueCounts: new Int32Array(0),
    };
  }

  const columnOpaqueCounts = new Int32Array(usableBitmap.width);
  const rowOpaqueCounts = new Int32Array(usableBitmap.height);

  for (let y = 0; y < usableBitmap.height; y += 1) {
    for (let x = 0; x < usableBitmap.width; x += 1) {
      if (usableBitmap.data[(y * usableBitmap.width + x) * 4 + 3] <= OPAQUE_PIXEL_ALPHA_THRESHOLD) {
        continue;
      }

      columnOpaqueCounts[x] += 1;
      rowOpaqueCounts[y] += 1;
    }
  }

  return {
    bounds: finalizeOpaqueBoundsFromCounts(columnOpaqueCounts, rowOpaqueCounts),
    columnOpaqueCounts,
    rowOpaqueCounts,
  };
};

const getOpaqueBoundsCacheEntry = (bitmap: ImageData | null): BitmapOpaqueBoundsCacheEntry | null => {
  const usableBitmap = getUsableBitmap(bitmap);
  if (!usableBitmap) {
    return null;
  }

  const cachedEntry = bitmapOpaqueBoundsCache.get(usableBitmap);
  if (cachedEntry) {
    return cachedEntry;
  }

  const nextEntry = buildOpaqueBoundsCacheEntry(usableBitmap);
  bitmapOpaqueBoundsCache.set(usableBitmap, nextEntry);
  return nextEntry;
};

const primeOpaqueBoundsCacheFromDirtyPatch = (
  nextBitmap: ImageData | null,
  currentBitmap: ImageData | null,
  snapshot?: TimelineFrameSnapshot | DrawingCanvasSnapshot | WorkspaceTimelineFrame | null,
) => {
  if (!nextBitmap || !hasSnapshotDirtyPatch(snapshot)) {
    return;
  }

  const expectedBitmapLength = getExpectedBitmapDataLength(snapshot.bitmapWidth, snapshot.bitmapHeight);
  const usableDirtyPatchBitmap = getUsableBitmap(snapshot.dirtyPatchBitmap);
  if (expectedBitmapLength === null || !usableDirtyPatchBitmap) {
    return;
  }

  const canReuseCurrentEntryInPlace =
    Boolean(
      currentBitmap &&
      nextBitmap === currentBitmap &&
      currentBitmap.width === snapshot.bitmapWidth &&
      currentBitmap.height === snapshot.bitmapHeight,
    );
  const currentEntry =
    currentBitmap &&
    currentBitmap.width === snapshot.bitmapWidth &&
    currentBitmap.height === snapshot.bitmapHeight
      ? getOpaqueBoundsCacheEntry(currentBitmap)
      : null;

  if (currentBitmap && !currentEntry) {
    return;
  }

  const columnOpaqueCounts = canReuseCurrentEntryInPlace && currentEntry
    ? currentEntry.columnOpaqueCounts
    : new Int32Array(snapshot.bitmapWidth);
  const rowOpaqueCounts = canReuseCurrentEntryInPlace && currentEntry
    ? currentEntry.rowOpaqueCounts
    : new Int32Array(snapshot.bitmapHeight);

  if (currentEntry && !canReuseCurrentEntryInPlace) {
    columnOpaqueCounts.set(currentEntry.columnOpaqueCounts);
    rowOpaqueCounts.set(currentEntry.rowOpaqueCounts);
  }

  const { dirtyPatchRect } = snapshot;
  for (let row = 0; row < dirtyPatchRect.height; row += 1) {
    for (let column = 0; column < dirtyPatchRect.width; column += 1) {
      const x = dirtyPatchRect.left + column;
      const y = dirtyPatchRect.top + row;
      const oldAlpha =
        currentBitmap &&
        currentBitmap.width === snapshot.bitmapWidth &&
        currentBitmap.height === snapshot.bitmapHeight
          ? framePixels(currentBitmap).data[(y * currentBitmap.width + x) * 4 + 3]
          : 0;
      const newAlpha = usableDirtyPatchBitmap.data[(row * dirtyPatchRect.width + column) * 4 + 3];
      const oldOpaque = oldAlpha > OPAQUE_PIXEL_ALPHA_THRESHOLD;
      const newOpaque = newAlpha > OPAQUE_PIXEL_ALPHA_THRESHOLD;

      if (oldOpaque === newOpaque) {
        continue;
      }

      const nextColumnCount = columnOpaqueCounts[x] + (newOpaque ? 1 : -1);
      const nextRowCount = rowOpaqueCounts[y] + (newOpaque ? 1 : -1);
      columnOpaqueCounts[x] = Math.max(0, nextColumnCount);
      rowOpaqueCounts[y] = Math.max(0, nextRowCount);
    }
  }

  bitmapOpaqueBoundsCache.set(nextBitmap, {
    bounds: finalizeOpaqueBoundsFromCounts(columnOpaqueCounts, rowOpaqueCounts),
    columnOpaqueCounts,
    rowOpaqueCounts,
  });
};

const findOpaqueBitmapBounds = (bitmap: ImageData | null): BitmapBounds | null =>
  cloneBitmapBounds(getOpaqueBoundsCacheEntry(bitmap)?.bounds ?? null);

const mergeBitmapBounds = (currentBounds: BitmapBounds | null, nextBounds: BitmapBounds | null): BitmapBounds | null => {
  if (!currentBounds) {
    return nextBounds;
  }

  if (!nextBounds) {
    return currentBounds;
  }

  const left = Math.min(currentBounds.left, nextBounds.left);
  const top = Math.min(currentBounds.top, nextBounds.top);
  const right = Math.max(currentBounds.left + currentBounds.width, nextBounds.left + nextBounds.width);
  const bottom = Math.max(currentBounds.top + currentBounds.height, nextBounds.top + nextBounds.height);

  return {
    left,
    top,
    width: right - left,
    height: bottom - top,
  };
};

const padBitmapBounds = (
  bounds: BitmapBounds,
  stageWidth: number,
  stageHeight: number,
  padding: number,
): BitmapBounds => {
  const left = Math.max(0, bounds.left - padding);
  const top = Math.max(0, bounds.top - padding);
  const right = Math.min(stageWidth, bounds.left + bounds.width + padding);
  const bottom = Math.min(stageHeight, bounds.top + bounds.height + padding);

  return {
    left,
    top,
    width: Math.max(1, right - left),
    height: Math.max(1, bottom - top),
  };
};

const createBitmapCanvas = (bitmap: ImageData) => {
  const cachedCanvas = bitmapCanvasCache.get(bitmap);
  if (cachedCanvas) {
    return cachedCanvas;
  }

  const usableBitmap = getUsableBitmap(bitmap);
  if (!usableBitmap) {
    return null;
  }

  const canvas = document.createElement("canvas");
  canvas.width = usableBitmap.width;
  canvas.height = usableBitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  try {
    // (the AI's picture over its Background layer: the still place see-through - see cutPictures)
    const bits = cutPictures.has(bitmap) ? cutMaskOf(bitmap) : null;
    ctx.putImageData(bits ? new ImageData(cutCopy(usableBitmap, bits) as Uint8ClampedArray<ArrayBuffer>, usableBitmap.width, usableBitmap.height) : usableBitmap, 0, 0);
  } catch {
    return null;
  }
  rememberBitmapCanvas(bitmap, canvas);
  return canvas;
};

const drawBitmapCanvasCentered = (
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
) => {
  const drawLeft = bitmapCenterOffset(targetWidth, sourceCanvas.width);
  const drawTop = bitmapCenterOffset(targetHeight, sourceCanvas.height);
  ctx.drawImage(sourceCanvas, drawLeft, drawTop, sourceCanvas.width, sourceCanvas.height);
};

const exportCanvasToDataUrl = (
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
) => {
  try {
    return canvas.toDataURL(mimeType, quality);
  } catch {
    return null;
  }
};

const exportProjectPreviewDataUrl = (canvas: HTMLCanvasElement) => {
  let smallestDataUrl: string | null = null;

  for (const [mimeType, qualities] of [
    ["image/webp", [0.54, 0.42, 0.3]],
    ["image/jpeg", [0.5, 0.38, 0.26]],
  ] as const) {
    for (const quality of qualities) {
      const nextDataUrl = exportCanvasToDataUrl(canvas, mimeType, quality);
      if (!nextDataUrl) {
        continue;
      }

      if (!smallestDataUrl || nextDataUrl.length < smallestDataUrl.length) {
        smallestDataUrl = nextDataUrl;
      }

      if (nextDataUrl.length <= PROJECT_PREVIEW_MAX_LENGTH) {
        return nextDataUrl;
      }
    }
  }

  return smallestDataUrl;
};

const downscaleCanvasForPreview = (
  sourceCanvas: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
) => {
  let workingCanvas = sourceCanvas;

  while (workingCanvas.width > targetWidth * 2 && workingCanvas.height > targetHeight * 2) {
    const nextCanvas = document.createElement("canvas");
    nextCanvas.width = Math.max(targetWidth, Math.round(workingCanvas.width / 2));
    nextCanvas.height = Math.max(targetHeight, Math.round(workingCanvas.height / 2));
    const nextCtx = nextCanvas.getContext("2d");
    if (!nextCtx) {
      return workingCanvas;
    }

    nextCtx.imageSmoothingEnabled = true;
    nextCtx.imageSmoothingQuality = "high";
    nextCtx.drawImage(workingCanvas, 0, 0, nextCanvas.width, nextCanvas.height);
    workingCanvas = nextCanvas;
  }

  return workingCanvas;
};

type CompactBitmapDataUrlOptions = {
  maxLength?: number;
  mimeType?: string;
  qualities?: number[];
  flattenBackground?: string | null;
  maxDimension?: number;
};
// (Nov 14, LAG) One small picture takes up to 15 tries (each try packs the whole picture once, about 0.1 s), and all the tries of
// one picture used to run in one go: about 1 s of frozen page per picture. The same work is now a list of STEPS, one try each:
// whoever runs it may let the page breathe between two steps. Run to the end it gives the very same picture as before.
function* compactBitmapDataUrlSteps(bitmap: ImageData | null, options?: CompactBitmapDataUrlOptions): Generator<void, string | null, void> {
  if (!bitmap) {
    return null;
  }

  const sourceCanvas = createBitmapCanvas(bitmap);
  if (!sourceCanvas) {
    return null;
  }

  const sourceMaxDimension = Math.max(sourceCanvas.width, sourceCanvas.height);
  const maxDimension = options?.maxDimension ?? sourceMaxDimension;
  const targetMaxLength = options?.maxLength ?? Number.POSITIVE_INFINITY;
  const qualities = options?.qualities ?? [0.55, 0.35, 0.2];
  let smallestDataUrl: string | null = null;
  const baseScale = maxDimension > 0 ? Math.min(1, maxDimension / sourceMaxDimension) : 1;
  const scaleCandidates = [...new Set(
    [1, 0.88, 0.76, 0.64, 0.54]
      .map((factor) => Math.max(0.4, Math.min(1, baseScale * factor)))
      .map((scale) => Number(scale.toFixed(4))),
  )];

  for (const scale of scaleCandidates) {
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    exportCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const exportCtx = exportCanvas.getContext("2d");
    if (!exportCtx) {
      continue;
    }

    if (options?.flattenBackground) {
      exportCtx.fillStyle = options.flattenBackground;
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
    }

    exportCtx.drawImage(sourceCanvas, 0, 0, exportCanvas.width, exportCanvas.height);

    for (const quality of qualities) {
      const nextDataUrl = exportCanvasToDataUrl(exportCanvas, options?.mimeType ?? "image/webp", quality);
      if (!nextDataUrl) {
        continue;
      }

      if (!smallestDataUrl || nextDataUrl.length < smallestDataUrl.length) {
        smallestDataUrl = nextDataUrl;
      }

      if (nextDataUrl.length <= targetMaxLength) {
        return nextDataUrl;
      }
      yield;
    }
  }

  return smallestDataUrl ?? exportCanvasToDataUrl(sourceCanvas, "image/png");
}
const createCompactBitmapDataUrl = (bitmap: ImageData | null, options?: CompactBitmapDataUrlOptions) => {
  const steps = compactBitmapDataUrlSteps(bitmap, options);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
};

const STORED_PREVIEW_OPTIONS: CompactBitmapDataUrlOptions = {
  maxLength: STORED_FRAME_IMAGE_MAX_LENGTH,
  mimeType: "image/webp",
  qualities: [0.42, 0.28, 0.16],
  maxDimension: STORED_FRAME_IMAGE_MAX_DIMENSION,
};

// (Nov 16, Arthur: "when I click close workspace or save as, I want it to be like the refresh button") A Save the user asked for
// does not wait for the frames' small preview pictures any more (measured: 75 s of a save's wait for 122 pictures, 194 s for 258):
// while it puts the project together (storedPreviewsReadOnly > 0) a preview that is not made yet is simply left out. The frame's
// own picture is saved as always; the small pictures are made afterwards, a few at a time, and whenever a project opens.
let storedPreviewsReadOnly = 0;
const createStoredBitmapPreviewUrl = (bitmap: ImageData | null) => {
  if (!bitmap) {
    return null;
  }

  if (bitmapStoredPreviewUrlCache.has(bitmap)) {
    return bitmapStoredPreviewUrlCache.get(bitmap) ?? null;
  }
  if (storedPreviewsReadOnly > 0) return null;

  const previewUrl = createCompactBitmapDataUrl(bitmap, STORED_PREVIEW_OPTIONS) ?? null;
  bitmapStoredPreviewUrlCache.set(bitmap, previewUrl);
  return previewUrl;
};

// LAG (Oct 6): making each frame's stored preview picture (WebP, up to 15 tries) was the slowest part of every save and
// safety backup — seconds (simple frames) to minutes (colourful ones) of frozen page on a 300-frame project. The pictures
// are made AHEAD, a few at a time with pauses between (the page never freezes), so a save only reads them back. Same
// function, same bitmap: the very same bytes are saved.
const unpreparedStoredPreviewBitmaps = (layers: readonly WorkspaceLayer[]) => {
  const pending: ImageData[] = [];
  for (const layer of layers) {
    for (const frame of layer.timelineFrames) {
      if (frame.cellType === "blank-keyframe") continue;
      if (frame.bitmap && !bitmapStoredPreviewUrlCache.has(frame.bitmap)) pending.push(frame.bitmap);
      if (frame.tweenEndBitmap && !bitmapStoredPreviewUrlCache.has(frame.tweenEndBitmap)) pending.push(frame.tweenEndBitmap);
    }
  }
  return pending;
};
// (A pause that lets the page react, then carries straight on — a message to itself, which the browser never slows down
// in a background tab the way it slows timers.)
let pageYieldChannel: MessageChannel | null = null;
const pageYieldQueue: (() => void)[] = [];
const yieldToPage = () => new Promise<void>((resolve) => {
  if (typeof MessageChannel === "undefined") { setTimeout(resolve, 0); return; }
  if (!pageYieldChannel) {
    pageYieldChannel = new MessageChannel();
    pageYieldChannel.port1.onmessage = () => pageYieldQueue.shift()?.();
  }
  pageYieldQueue.push(resolve);
  pageYieldChannel.port2.postMessage(null);
});
// The page draws one frame, then the caller carries on (a hidden tab draws no frames: there it is the plain pause).
const pageBreath = () => typeof document !== "undefined" && document.visibilityState === "visible" && typeof requestAnimationFrame === "function"
  ? new Promise<void>((resolve) => { requestAnimationFrame(() => { void yieldToPage().then(resolve); }); })
  : yieldToPage();
// true = the user pressed, dragged, scrolled or typed a moment ago: background work that takes the page for a tenth of a second
// waits. A Save the user asked for does not wait (storedPreviewsWanted).
// (Nov 24, Arthur on his iPhone: drawing lags) measured: making these small preview pictures freezes the page about 0.08 s four
// times after a stroke, longer on a phone, so the next stroke starts late. On phones and tablets they now wait 1.5 s after the
// last touch instead of 0.6 s. Only the preview pictures wait; saving the drawing itself is not changed.
const USER_WORKING_MS = typeof document !== "undefined" && /^(phone|tablet)$/.test(document.documentElement.getAttribute("data-device") ?? "") ? 1500 : 600;
let lastUserInputAt = -Infinity, userInputWatched = false, storedPreviewsWanted = 0;
const watchUserInput = () => {
  if (userInputWatched || typeof window === "undefined") return;
  userInputWatched = true;
  const mark = () => { lastUserInputAt = performance.now(); };
  for (const type of ["pointerdown", "pointerup", "keydown", "wheel"] as const) window.addEventListener(type, mark, { capture: true, passive: true });
  window.addEventListener("pointermove", (event) => { if (event.buttons !== 0) mark(); }, { capture: true, passive: true });
};
const userIsWorking = () => storedPreviewsWanted === 0 && performance.now() - lastUserInputAt < USER_WORKING_MS;
let storedPreviewWarming: Promise<void> | null = null;
let picturePackingRuns = 0;   // (packPicturesOffCanvas is at work)
const prepareStoredPreviews = (getLayers: () => readonly WorkspaceLayer[], isBusy: () => boolean = () => false): Promise<void> => {
  if (storedPreviewWarming) return storedPreviewWarming;
  watchUserInput();
  const run = async () => {
    for (;;) {
      // (light memory: the pictures are packed first - a few seconds - then the preview pictures are made, as before)
      if (isBusy() || picturePackingRuns > 0 || userIsWorking()) { await new Promise<void>((resolve) => setTimeout(resolve, 250)); continue; }
      const pending = unpreparedStoredPreviewBitmaps(getLayers());
      if (pending.length === 0) return;
      // (Nov 14, LAG, measured: after a version landed the page was busy 100 % of the time with tasks of 1.0-1.1 s, one per
      // picture, for 4.5 minutes with 258 pictures) ONE picture, ONE try per turn: the page draws a frame between two tries,
      // and nothing is made while the user is drawing, scrubbing, typing or playing. Same tries, same order, same picture.
      const bitmap = pending[0];
      const steps = compactBitmapDataUrlSteps(bitmap, STORED_PREVIEW_OPTIONS);
      for (;;) {
        const step = steps.next();
        if (step.done) { if (!bitmapStoredPreviewUrlCache.has(bitmap)) bitmapStoredPreviewUrlCache.set(bitmap, step.value ?? null); break; }
        await pageBreath();
        while (isBusy() || userIsWorking()) await new Promise<void>((resolve) => setTimeout(resolve, 120));
      }
      await pageBreath();
    }
  };
  // (Cleared only once it has really finished — even when there was nothing to do and it finished straight away.)
  const warming: Promise<void> = run().finally(() => { if (storedPreviewWarming === warming) storedPreviewWarming = null; });
  storedPreviewWarming = warming;
  return warming;
};

// (Nov 14, LIGHT MEMORY) A frame picture is a raw bitmap of 4-7 MB, and every one of them stayed in memory raw: the whole
// animation on the canvas, and every version of it that was replaced (the undo steps, the project as it was opened and the last
// saved project each keep its pictures - measured: open 258, place 449, place 258 again = 965 raw pictures, 4.6 GB).
// A compact picture that is not at the playhead is packed (framePictureStore.ts: lossless, 5-6 times smaller) a few at a time in
// the background. Nothing about the pictures, undo or saving changes: whoever needs a packed picture's pixels (drawing it,
// playing it, Undo, Redo, a save) gets the same pixels back in 2-3 ms.
// The fingerprint of a saved picture's bytes (the same SHA-256 the save itself takes), worked out off the page's thread from a
// copy of those bytes and remembered for the picture (rasterCropV1.ts).
const rememberCropDigestSoon = (crop: RasterCrop) => {
  if (knownRasterCropDigest(crop) || typeof crypto === "undefined" || !crypto.subtle) return;
  void crypto.subtle.digest("SHA-256", readRasterCrop(crop) as BufferSource)
    .then((digest) => { rememberRasterCropDigest(crop, [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")); })
    .catch(() => undefined);
};
const PACK_SLICE_MS = 10;
const PACK_KEEP_AROUND_PLAYHEAD = 2;
type OffCanvasPictureSources = {
  layers: readonly WorkspaceLayer[];
  currentFrameIndex: number;
  history: readonly { layers: readonly WorkspaceLayer[] }[];
  projects: readonly (UnifiedAnimationProjectV2 | null | undefined)[];
};
const packPicturesOffCanvas = async (getSources: () => OffCanvasPictureSources | null, isBusy: () => boolean): Promise<void> => {
  picturePackingRuns += 1;
  try { await packPicturesOffCanvasNow(getSources, isBusy); } finally { picturePackingRuns -= 1; }
};
const packPicturesOffCanvasNow = async (getSources: () => OffCanvasPictureSources | null, isBusy: () => boolean): Promise<void> => {
  for (;;) {
    const sources = getSources();
    if (!sources) return;
    if (isBusy()) { await new Promise<void>((resolve) => setTimeout(resolve, 500)); continue; }
    // The pictures at the playhead (the frame shown, two before and two after, on every layer; a held cell = the picture
    // it holds) stay unpacked: they are the ones being looked at, drawn on and shown as onion skins.
    const atPlayhead = new Set<ArrayBufferLike>();
    for (const layer of sources.layers) {
      const frames = layer.timelineFrames;
      for (let index = sources.currentFrameIndex - PACK_KEEP_AROUND_PLAYHEAD; index <= sources.currentFrameIndex + PACK_KEEP_AROUND_PLAYHEAD; index += 1) {
        const frame = frames[index];
        if (!frame) continue;
        const owner = frames[resolveStateStartIndex(frames as WorkspaceTimelineFrame[], index)] ?? frame;
        for (const shown of [frame, owner]) {
          if (shown.bitmap) atPlayhead.add(shown.bitmap.data.buffer);
          if (shown.tweenEndBitmap) atPlayhead.add(shown.tweenEndBitmap.data.buffer);
        }
      }
    }
    const sliceStart = performance.now();
    let moreLeft = false;
    // false = this slice's time is up
    const pack = (data: Uint8ClampedArray, picture: ImageData | null = null) => {
      if (atPlayhead.has(data.buffer) || (isPixelDataSettled(data) && !(picture && digestLater.has(picture)))) return true;
      if (performance.now() - sliceStart >= PACK_SLICE_MS) { moreLeft = true; return false; }
      // (what a save asks of a picture - its painted box and the fingerprint of that box - is found now, while the pixels are
      // at hand: the save then reads no packed picture. Measured when each had to be unpacked for it: 777 ms in one block for
      // the boxes and 1,335 ms in one block for the fingerprints, 258 pictures.)
      if (picture) {
        digestLater.delete(picture);
        const bounds = stablePaintedBounds(data, picture.width, picture.height);
        if (bounds) rememberCropDigestSoon({ source: data, sourceWidth: picture.width, ...bounds });
      }
      packPixelData(data);
      return true;
    };
    scan: {
      for (const entry of [{ layers: sources.layers }, ...sources.history]) {
        for (const layer of entry.layers) {
          for (const frame of layer.timelineFrames) {
            // (only a compact picture: it is never changed in place - an edit replaces it)
            if (frame.bitmap && getRasterReferenceSize(frame.bitmap) && !pack(frame.bitmap.data, frame.bitmap)) break scan;
          }
        }
      }
      // (a saved picture of a compact frame is a box read from that frame's own pixels: rasterCropV1.ts)
      for (const project of sources.projects) {
        for (const layer of project?.document.layers ?? []) {
          for (const cell of layer.cells) {
            for (const item of cell.content?.items ?? []) {
              if (item.kind !== "drawing-raster/v1") continue;
              const source = rasterCropOf(item.bitmap)?.source;
              if (source && !pack(source)) break scan;
            }
          }
        }
      }
    }
    if (!moreLeft) return;
    await yieldToPage();
  }
};

// (Nov 2, LAG) Playback draws each frame from its cached canvas (createBitmapCanvas); the first play made every one on the spot.
// This makes them ahead (and draws each once, so the browser has it ready), a few per slice, yielding to the page between slices.
const WARM_SLICE_MS = 8;
const warmPlaybackBitmaps = async (layers: readonly WorkspaceLayer[]): Promise<void> => {
  if (typeof document === "undefined") return;
  const bitmaps = [...new Set(layers.flatMap((layer) => layer.timelineFrames.map((frame) => frame.bitmap)).filter((bitmap): bitmap is ImageData => Boolean(bitmap)))];
  const scratch = document.createElement("canvas");
  scratch.width = 1; scratch.height = 1;
  const ctx = scratch.getContext("2d");
  let index = 0;
  while (index < bitmaps.length) {
    const sliceStart = performance.now();
    if (bitmapCanvasBytes > BITMAP_CANVAS_BUDGET_BYTES * 0.9) return;   // (the budget is full: the rest are made as they are played)
    while (index < bitmaps.length && performance.now() - sliceStart < WARM_SLICE_MS) {
      const canvas = createBitmapCanvas(bitmaps[index++]);
      if (canvas && ctx && canvas.width > 0 && canvas.height > 0) { try { ctx.drawImage(canvas, 0, 0, 1, 1); } catch { /* best effort */ } }
    }
    await yieldToPage();
  }
};

const cropBitmapToBounds = (bitmap: ImageData, bounds: BitmapBounds) => {
  const sourceCanvas = createBitmapCanvas(bitmap);
  if (!sourceCanvas) return null;

  const outputCanvas = document.createElement("canvas");
  outputCanvas.width = bounds.width;
  outputCanvas.height = bounds.height;
  const outputCtx = outputCanvas.getContext("2d");
  if (!outputCtx) return null;

  outputCtx.clearRect(0, 0, bounds.width, bounds.height);
  outputCtx.drawImage(
    sourceCanvas,
    bounds.left,
    bounds.top,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height,
  );

  return attachBitmapPaintCoverage(outputCtx.getImageData(0, 0, bounds.width, bounds.height),
    cropPaintCoverage(getBitmapPaintCoverage(bitmap), bounds.left, bounds.top, bounds.width, bounds.height));
};

const lerp = (start: number, end: number, progress: number) => start + (end - start) * progress;

type DerivedMotionTweenOriginPayload = {
  origin: MotionTweenOrigin;
  stageWidth: number;
  stageHeight: number;
  bounds: BitmapBounds;
};

type DerivedMotionTweenSpritePayload = DerivedMotionTweenOriginPayload & {
  spriteBitmap: ImageData;
};

const deriveMotionTweenOriginFromBitmap = (picture: ImageData | null): DerivedMotionTweenOriginPayload | null => {
  // (a tween is always measured in the stage pixel space, also from a picture saved in an older screen's space)
  const bitmap = rasterInSpace(picture, STAGE_PIXEL_SPACE);
  if (!bitmap) {
    return null;
  }

  const bounds = findSavePathBitmapBounds(bitmap);
  if (!bounds) {
    return null;
  }

  // Compact pictures are measured in their full (reference) size so start and end share one frame of reference.
  const reference = resolveRasterReferenceSize(bitmap);
  return {
    origin: {
      x: bounds.left + compactOrigin(reference.width, bitmap.width),
      y: bounds.top + compactOrigin(reference.height, bitmap.height),
    },
    stageWidth: reference.width,
    stageHeight: reference.height,
    bounds,
  };
};

const deriveMotionTweenSpriteAndOrigin = (picture: ImageData | null): DerivedMotionTweenSpritePayload | null => {
  const bitmap = rasterInSpace(picture, STAGE_PIXEL_SPACE);
  const originPayload = deriveMotionTweenOriginFromBitmap(bitmap);
  if (!bitmap || !originPayload) {
    return null;
  }

  const spriteBitmap = cropBitmapToBounds(bitmap, originPayload.bounds);
  if (!spriteBitmap) {
    return null;
  }

  return {
    ...originPayload,
    spriteBitmap,
  };
};

const createPositionMotionTweenData = (
  spriteBitmap: ImageData,
  startOrigin: MotionTweenOrigin,
  options: {
    endOrigin?: MotionTweenOrigin | null;
    startStageWidth: number;
    startStageHeight: number;
    endStageWidth?: number;
    endStageHeight?: number;
    previousMotionTween?: MotionTweenData | null;
  },
): MotionTweenData => ({
  mode: "position",
  stageWidth: Math.max(
    options.startStageWidth,
    options.endStageWidth ?? 0,
    options.previousMotionTween?.stageWidth ?? 0,
  ),
  stageHeight: Math.max(
    options.startStageHeight,
    options.endStageHeight ?? 0,
    options.previousMotionTween?.stageHeight ?? 0,
  ),
  spriteBitmap,
  startOrigin,
  endOrigin: cloneMotionTweenOrigin(options.endOrigin ?? null),
});

const buildMotionTweenFromStartSnapshot = (
  startBitmap: ImageData | null,
  previousMotionTween: MotionTweenData | null,
): MotionTweenBuildResult => {
  const startPayload = deriveMotionTweenSpriteAndOrigin(startBitmap);
  const debugMeta = {
    derivedStartPayload: startPayload
      ? {
          origin: startPayload.origin,
          stageWidth: startPayload.stageWidth,
          stageHeight: startPayload.stageHeight,
          bounds: startPayload.bounds,
          spriteBitmap: summarizeBitmapForMotionTweenDebug(startPayload.spriteBitmap),
        }
      : null,
    previousMotionTween: summarizeMotionTweenForDebug(previousMotionTween),
  };

  if (!startBitmap) {
    motionTweenDebug("buildMotionTweenFromStartSnapshot", {
      result: "clear",
      reason: "empty_start_snapshot",
      ...debugMeta,
    });
    return {
      status: "clear",
      reason: "empty_start_snapshot",
      motionTween: null,
      debugMeta,
    };
  }

  if (!startPayload) {
    motionTweenWarn("buildMotionTweenFromStartSnapshot", {
      result: "invalid",
      reason: "start_payload_derivation_failed",
      ...debugMeta,
    });
    return {
      status: "invalid",
      reason: "start_payload_derivation_failed",
      debugMeta,
    };
  }

  const motionTween = createPositionMotionTweenData(startPayload.spriteBitmap, startPayload.origin, {
    endOrigin: previousMotionTween?.endOrigin ?? null,
    startStageWidth: startPayload.stageWidth,
    startStageHeight: startPayload.stageHeight,
    previousMotionTween,
  });

  motionTweenDebug("buildMotionTweenFromStartSnapshot", {
    result: "success",
    reason: "start_payload_ready",
    ...debugMeta,
    motionTween: summarizeMotionTweenForDebug(motionTween),
  });

  return {
    status: "success",
    reason: "start_payload_ready",
    motionTween,
    debugMeta,
  };
};

const buildMotionTweenFromEndpointSnapshots = (
  startBitmap: ImageData | null,
  endBitmap: ImageData | null,
  previousMotionTween: MotionTweenData | null,
): MotionTweenBuildResult => {
  const derivedStartPayload = deriveMotionTweenSpriteAndOrigin(startBitmap);
  const spriteBitmap = derivedStartPayload?.spriteBitmap ?? cloneBitmap(previousMotionTween?.spriteBitmap ?? null);
  const startOrigin = derivedStartPayload?.origin ?? cloneMotionTweenOrigin(previousMotionTween?.startOrigin ?? null);
  const endPayload = deriveMotionTweenOriginFromBitmap(endBitmap);
  const debugMeta = {
    hasStartBitmap: Boolean(startBitmap),
    hasEndBitmap: Boolean(endBitmap),
    hasDerivedStartPayload: Boolean(derivedStartPayload),
    hasDerivedEndPayload: Boolean(endPayload),
    derivedStartPayload: derivedStartPayload
      ? {
          origin: derivedStartPayload.origin,
          stageWidth: derivedStartPayload.stageWidth,
          stageHeight: derivedStartPayload.stageHeight,
          bounds: derivedStartPayload.bounds,
          spriteBitmap: summarizeBitmapForMotionTweenDebug(derivedStartPayload.spriteBitmap),
        }
      : null,
    derivedEndPayload: endPayload
      ? {
          origin: endPayload.origin,
          stageWidth: endPayload.stageWidth,
          stageHeight: endPayload.stageHeight,
          bounds: endPayload.bounds,
        }
      : null,
    previousEndOrigin: previousMotionTween?.endOrigin ?? null,
    previousMotionTween: summarizeMotionTweenForDebug(previousMotionTween),
  };

  if (!endBitmap) {
    const motionTween =
      spriteBitmap && startOrigin
        ? createPositionMotionTweenData(spriteBitmap, startOrigin, {
            endOrigin: null,
            startStageWidth: derivedStartPayload?.stageWidth ?? previousMotionTween?.stageWidth ?? 0,
            startStageHeight: derivedStartPayload?.stageHeight ?? previousMotionTween?.stageHeight ?? 0,
            previousMotionTween,
          })
        : null;

    motionTweenDebug("buildMotionTweenFromEndpointSnapshots", {
      result: "clear",
      reason: "empty_end_snapshot",
      ...debugMeta,
      motionTween: summarizeMotionTweenForDebug(motionTween),
    });
    return {
      status: "clear",
      reason: "empty_end_snapshot",
      motionTween,
      debugMeta,
    };
  }

  if (!spriteBitmap || !startOrigin) {
    motionTweenWarn("buildMotionTweenFromEndpointSnapshots", {
      result: "invalid",
      reason: "missing_start_payload",
      ...debugMeta,
    });
    return {
      status: "invalid",
      reason: "missing_start_payload",
      debugMeta,
    };
  }

  if (!endPayload) {
    motionTweenWarn("buildMotionTweenFromEndpointSnapshots", {
      result: "invalid",
      reason: "end_origin_derivation_failed",
      ...debugMeta,
    });
    return {
      status: "invalid",
      reason: "end_origin_derivation_failed",
      debugMeta,
    };
  }

  const motionTween = createPositionMotionTweenData(spriteBitmap, startOrigin, {
    endOrigin: endPayload.origin,
    startStageWidth: derivedStartPayload?.stageWidth ?? previousMotionTween?.stageWidth ?? 0,
    startStageHeight: derivedStartPayload?.stageHeight ?? previousMotionTween?.stageHeight ?? 0,
    endStageWidth: endPayload.stageWidth,
    endStageHeight: endPayload.stageHeight,
    previousMotionTween,
  });

  motionTweenDebug("buildMotionTweenFromEndpointSnapshots", {
    result: "success",
    reason: "end_payload_ready",
    ...debugMeta,
    finalEndOrigin: motionTween.endOrigin,
    motionTween: summarizeMotionTweenForDebug(motionTween),
  });

  return {
    status: "success",
    reason: "end_payload_ready",
    motionTween,
    debugMeta,
  };
};

const hasCompleteMotionTweenData = (motionTween: MotionTweenData | null): motionTween is MotionTweenData =>
  Boolean(
    motionTween &&
      motionTween.mode === "position" &&
      motionTween.stageWidth > 0 &&
      motionTween.stageHeight > 0 &&
      motionTween.spriteBitmap &&
      motionTween.startOrigin &&
      motionTween.endOrigin,
  );

const classifyMotionTweenOwnerValidity = (
  frames: WorkspaceTimelineFrame[],
  ownerIndex: number,
): MotionTweenOwnerValidity => {
  const ownerFrame = frames[ownerIndex] ?? null;
  const tweenSpan = resolveTweenSpan(frames, ownerIndex);
  const motionTween = ownerFrame?.motionTween ?? null;
  const hasSavedEndBitmap = Boolean(ownerFrame?.tweenEndBitmap);
  const hasTweenEndpointFlag = Boolean(ownerFrame?.hasTweenEndpoint);
  const hasMotionPayload = Boolean(motionTween);
  const hasSpriteBitmap = Boolean(motionTween?.spriteBitmap);
  const hasStartOrigin = Boolean(motionTween?.startOrigin);
  const hasEndOrigin = Boolean(motionTween?.endOrigin);
  const hasValidStageDimensions = Boolean(motionTween && motionTween.stageWidth > 0 && motionTween.stageHeight > 0);
  const hasCompleteMotionPayload = hasCompleteMotionTweenData(motionTween);
  const hasPlaybackValidEndpoint = Boolean(hasTweenEndpointFlag && hasSavedEndBitmap && hasCompleteMotionPayload);

  let reason: MotionTweenOwnerValidityReason | null = null;
  if (!tweenSpan) {
    reason = "missing_tween_span";
  } else if (!hasSavedEndBitmap) {
    reason = "missing_saved_end_bitmap";
  } else if (!motionTween) {
    reason = "missing_motion_payload";
  } else if (!motionTween.spriteBitmap) {
    reason = "missing_sprite_bitmap";
  } else if (!motionTween.startOrigin) {
    reason = "missing_start_origin";
  } else if (!motionTween.endOrigin) {
    reason = "missing_end_origin";
  } else if (!(motionTween.stageWidth > 0 && motionTween.stageHeight > 0)) {
    reason = "invalid_stage_dimensions";
  } else if (!hasTweenEndpointFlag) {
    reason = "saved_end_bitmap_not_playback_valid";
  }

  return {
    isValid: reason === null,
    reason,
    ownerFrame,
    motionTween,
    tweenSpan,
    debugMeta: {
      ownerIndex,
      stateId: ownerFrame?.stateId ?? null,
      spanStartIndex: tweenSpan?.spanStartIndex ?? null,
      spanEndIndex: tweenSpan?.spanEndIndex ?? null,
      hasTweenSpan: Boolean(tweenSpan),
      hasSavedEndBitmap,
      hasTweenEndpointFlag,
      hasPlaybackValidEndpoint,
      hasMotionPayload,
      hasCompleteMotionPayload,
      hasSpriteBitmap,
      hasStartOrigin,
      hasEndOrigin,
      hasValidStageDimensions,
      ownerBitmap: summarizeBitmapForMotionTweenDebug(ownerFrame?.bitmap ?? null),
      tweenEndBitmap: summarizeBitmapForMotionTweenDebug(ownerFrame?.tweenEndBitmap ?? null),
      motionTween: summarizeMotionTweenForDebug(motionTween),
    },
  };
};

const isRecoverablePlaybackFallbackReason = (reason: unknown) =>
  reason === "missing_tween_span" ||
  reason === "missing_saved_end_bitmap" ||
  reason === "saved_end_bitmap_not_playback_valid" ||
  reason === "missing_motion_payload" ||
  reason === "missing_sprite_bitmap" ||
  reason === "missing_start_origin" ||
  reason === "missing_end_origin" ||
  reason === "invalid_stage_dimensions";

const isPlaybackInvariantFailureReason = (reason: unknown) =>
  reason === "cache_invariant_miss" || reason === "descriptor_recovery_failed" || reason === "render_failed";

const getFrozenTweenPlaybackKey = (layerId: string, ownerIndex: number, stateId: number) =>
  `${layerId}:${ownerIndex}:${stateId}`;

const summarizeBitmapForMotionTweenDebug = (bitmap: ImageData | null) => ({
  exists: Boolean(bitmap),
  width: bitmap?.width ?? null,
  height: bitmap?.height ?? null,
  bounds: findSavePathBitmapBounds(bitmap),
});

const summarizeMotionTweenForDebug = (motionTween: MotionTweenData | null) => ({
  exists: Boolean(motionTween),
  mode: motionTween?.mode ?? null,
  stageWidth: motionTween?.stageWidth ?? null,
  stageHeight: motionTween?.stageHeight ?? null,
  spriteBitmap: summarizeBitmapForMotionTweenDebug(motionTween?.spriteBitmap ?? null),
  startOrigin: motionTween?.startOrigin ?? null,
  endOrigin: motionTween?.endOrigin ?? null,
});

const bitmapsEqual = (left: ImageData | null, right: ImageData | null) => {
  if (left === right) return true;
  if (!left && !right) return true;
  if (!left || !right) return false;
  if (left.width !== right.width || left.height !== right.height) {
    return false;
  }
  // (light memory) a copy and its source, or two packed pictures, are compared without reading every pixel
  const known = knownSamePixels(left, right);
  if (known === false) return false;
  if (known === null) {
    const leftData = framePixels(left).data, rightData = framePixels(right).data;
    if (leftData.length !== rightData.length) {
      return false;
    }

    for (let index = 0; index < leftData.length; index += 1) {
      if (leftData[index] !== rightData[index]) {
        return false;
      }
    }
  }

  return paintCoveragesEqual(getBitmapPaintCoverage(left), getBitmapPaintCoverage(right));
};

const EMPTY_ONION_FRAME_PREVIEW: OnionFramePreview = {
  bitmap: null,
  textObjects: EMPTY_DRAWING_TEXT_OBJECTS,
  symbolInstances: [],
};

const onionFramePreviewsEqual = (left: OnionFramePreview | null, right: OnionFramePreview | null) => {
  if (left === right) {
    return true;
  }

  if (!left && !right) {
    return true;
  }

  if (!left || !right) {
    return false;
  }

  const visualStructure = (preview: OnionFramePreview) => {
    const graph = preview.stickContent?.structureGraph;
    const joints = graph?.joints ?? [];
    return JSON.stringify({
      joints: joints.map(joint => [joint.x, joint.y]),
      limbs: graph?.limbs.map(limb => [
        joints.findIndex(joint => joint.id === limb.startJointId),
        joints.findIndex(joint => joint.id === limb.endJointId),
      ]) ?? [],
      symbols: (preview.symbolInstances ?? []).map(instance => ({ ...instance, itemId: undefined })),
    });
  };
  const visualText = (objects: DrawingTextObject[]) => objects.map((object, index) => ({ ...object, id: String(index) }));
  return bitmapsEqual(left.bitmap, right.bitmap) && drawingTextObjectsEqual(visualText(left.textObjects), visualText(right.textObjects)) &&
    visualStructure(left) === visualStructure(right);
};

const onionFramePreviewHasContent = (preview: OnionFramePreview | null | undefined) =>
  Boolean(preview && (preview.bitmap || preview.textObjects.length > 0 ||
    preview.stickContent?.structureGraph.joints.length || preview.symbolInstances?.length));

const motionTweenOriginsEqual = (left: MotionTweenOrigin | null, right: MotionTweenOrigin | null) =>
  (!left && !right) || (Boolean(left) && Boolean(right) && left!.x === right!.x && left!.y === right!.y);

const motionTweensEqual = (left: MotionTweenData | null, right: MotionTweenData | null) =>
  left === right ||
  (!left && !right) ||
  (Boolean(left) &&
    Boolean(right) &&
    left!.mode === right!.mode &&
    left!.stageWidth === right!.stageWidth &&
    left!.stageHeight === right!.stageHeight &&
    bitmapsEqual(left!.spriteBitmap, right!.spriteBitmap) &&
    motionTweenOriginsEqual(left!.startOrigin, right!.startOrigin) &&
    motionTweenOriginsEqual(left!.endOrigin, right!.endOrigin));

const soundAttachmentsEqual = (left: WorkspaceSoundAttachment | null, right: WorkspaceSoundAttachment | null) =>
  left === right ||
  (!left && !right) ||
  (Boolean(left) &&
    Boolean(right) &&
    left!.id === right!.id &&
    left!.title === right!.title &&
    left!.description === right!.description &&
    left!.timingFeel === right!.timingFeel &&
    left!.intensityFeel === right!.intensityFeel &&
    left!.audioDataUrl === right!.audioDataUrl &&
    left!.contentType === right!.contentType &&
    left!.speechText === right!.speechText &&
    left!.sourceTask === right!.sourceTask &&
    left!.attachedAt === right!.attachedAt);

const workspaceTimelineFrameEqual = (
  left: WorkspaceTimelineFrame | null | undefined,
  right: WorkspaceTimelineFrame | null | undefined,
) =>
  left === right ||
  (!left && !right) ||
  (Boolean(left) &&
    Boolean(right) &&
    left!.id === right!.id &&
    left!.kind === right!.kind &&
    left!.cellType === right!.cellType &&
    left!.stateId === right!.stateId &&
    left!.isBlank === right!.isBlank &&
    left!.hasTweenEndpoint === right!.hasTweenEndpoint &&
    bitmapsEqual(left!.bitmap, right!.bitmap) &&
    bitmapsEqual(left!.tweenEndBitmap, right!.tweenEndBitmap) &&
    motionTweensEqual(left!.motionTween, right!.motionTween) &&
    soundAttachmentsEqual(left!.soundAttachment, right!.soundAttachment) &&
    drawingTextObjectsEqual(left!.textObjects, right!.textObjects));

const workspaceTimelineFramesEqual = (left: WorkspaceTimelineFrame[], right: WorkspaceTimelineFrame[]) => {
  if (left === right) {
    return true;
  }

  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    const leftFrame = left[index];
    const rightFrame = right[index];
    if (!workspaceTimelineFrameEqual(leftFrame, rightFrame)) {
      return false;
    }
  }

  return true;
};

const workspaceTimelineFramesStructureEqual = (left: WorkspaceTimelineFrame[], right: WorkspaceTimelineFrame[]) => {
  if (left === right) {
    return true;
  }

  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    const leftFrame = left[index];
    const rightFrame = right[index];
    if (
      !rightFrame ||
      leftFrame.id !== rightFrame.id ||
      leftFrame.kind !== rightFrame.kind ||
      leftFrame.cellType !== rightFrame.cellType ||
      leftFrame.stateId !== rightFrame.stateId
    ) {
      return false;
    }
  }

  return true;
};

const workspaceLayersEqual = (left: WorkspaceLayer[], right: WorkspaceLayer[]) => {
  if (left === right) {
    return true;
  }

  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    const leftLayer = left[index];
    const rightLayer = right[index];
    if (
      !rightLayer ||
      leftLayer.id !== rightLayer.id ||
      leftLayer.name !== rightLayer.name ||
      leftLayer.orderIndex !== rightLayer.orderIndex ||
      !workspaceTimelineFramesEqual(leftLayer.timelineFrames, rightLayer.timelineFrames)
    ) {
      return false;
    }
  }

  return true;
};

const workspaceLayersStructureEqual = (left: WorkspaceLayer[], right: WorkspaceLayer[]) => {
  if (left === right) {
    return true;
  }

  if (left.length !== right.length) {
    return false;
  }

  for (let index = 0; index < left.length; index += 1) {
    const leftLayer = left[index];
    const rightLayer = right[index];
    if (
      !rightLayer ||
      leftLayer.id !== rightLayer.id ||
      leftLayer.orderIndex !== rightLayer.orderIndex ||
      !workspaceTimelineFramesStructureEqual(leftLayer.timelineFrames, rightLayer.timelineFrames)
    ) {
      return false;
    }
  }

  return true;
};

// LAG (Oct 6): an undo entry's stick figures, symbol catalogs and placements are its own copies and never change after it
// is made, so each is turned into text once for the history comparisons — not again on every action and undo.
const historyJsonCache = new WeakMap<object, string>();
const historyJson = (value: unknown): string | undefined => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  const known = historyJsonCache.get(value);
  if (known !== undefined) return known;
  const json = JSON.stringify(value);
  historyJsonCache.set(value, json);
  return json;
};

const historyEntriesMatchDocument = (left: DrawingWorkspaceHistoryEntry, right: DrawingWorkspaceHistoryEntry) =>
  left === right ||
  (left.nextTimelineFrameId === right.nextTimelineFrameId &&
    left.nextLayerNumber === right.nextLayerNumber &&
    workspaceLayersEqual(left.layers, right.layers) &&
    historyJson(left.stickByCell) === historyJson(right.stickByCell) &&
    historyJson(left.unifiedCatalogs) === historyJson(right.unifiedCatalogs) &&
    historyJson(left.symbolInstancesByCell) === historyJson(right.symbolInstancesByCell));

const historyEntriesEqual = (left: DrawingWorkspaceHistoryEntry, right: DrawingWorkspaceHistoryEntry) =>
  left === right || historyEntriesMatchDocument(left, right);

type HistoryEditingContextResolution = {
  layerMissing: boolean;
  frame: WorkspaceTimelineFrame | null;
  resolvedBitmap: ImageData | null;
  resolvedStateStartIndex: number;
};

const resolveHistoryEditingContext = (
  entry: DrawingWorkspaceHistoryEntry,
  layerId: string,
  frameIndex: number,
): HistoryEditingContextResolution => {
  const layer = getLayerById(entry.layers, layerId) ?? null;
  if (!layer) {
    return {
      layerMissing: true,
      frame: null,
      resolvedBitmap: null,
      resolvedStateStartIndex: -1,
    };
  }

  const tweenEditContext = resolveTweenEditContext(layer.timelineFrames, frameIndex, layerId);

  return {
    layerMissing: false,
    frame: layer.timelineFrames[frameIndex] ?? null,
    resolvedBitmap: resolveTimelineBitmap(layer.timelineFrames, frameIndex, { tweenEditContext }),
    resolvedStateStartIndex: resolveStateStartIndex(layer.timelineFrames, frameIndex),
  };
};

const historyEditingContextsEqual = (
  left: HistoryEditingContextResolution,
  right: HistoryEditingContextResolution,
) =>
  left.layerMissing === right.layerMissing &&
  left.resolvedStateStartIndex === right.resolvedStateStartIndex &&
  workspaceTimelineFrameEqual(left.frame, right.frame) &&
  bitmapsEqual(left.resolvedBitmap, right.resolvedBitmap);

const buildFrozenTweenPlaybackDescriptor = (
  layerId: string,
  frames: WorkspaceTimelineFrame[],
  ownerIndex: number,
): FrozenTweenPlaybackDescriptorResult => {
  const ownerValidity = classifyMotionTweenOwnerValidity(frames, ownerIndex);
  const ownerFrame = ownerValidity.ownerFrame;
  const baseDebugPayload = {
    layerId,
    ownerIndex,
    stateId: ownerFrame?.stateId ?? null,
  };

  if (!ownerValidity.isValid || !ownerValidity.tweenSpan || !ownerFrame) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: ownerValidity.reason ?? "missing_tween_span",
      ...ownerValidity.debugMeta,
    });
    return {
      status: "invalid",
      reason: ownerValidity.reason ?? "missing_tween_span",
      debugMeta: {
        ...baseDebugPayload,
        ...ownerValidity.debugMeta,
      },
    };
  }

  const tweenSpan = ownerValidity.tweenSpan;
  const motionTween = cloneMotionTweenData(ownerFrame.motionTween);
  if (!motionTween) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: "missing_motion_payload",
      ...ownerValidity.debugMeta,
    });
    return {
      status: "invalid",
      reason: "missing_motion_payload",
      debugMeta: {
        ...baseDebugPayload,
        ...ownerValidity.debugMeta,
      },
    };
  }
  if (!motionTween.startOrigin) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: "missing_start_origin",
      ...ownerValidity.debugMeta,
    });
    return {
      status: "invalid",
      reason: "missing_start_origin",
      debugMeta: {
        ...baseDebugPayload,
        ...ownerValidity.debugMeta,
      },
    };
  }
  if (!motionTween.endOrigin) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: "missing_end_origin",
      ...ownerValidity.debugMeta,
    });
    return {
      status: "invalid",
      reason: "missing_end_origin",
      debugMeta: {
        ...baseDebugPayload,
        ...ownerValidity.debugMeta,
      },
    };
  }

  const spriteBitmap = cloneBitmap(motionTween.spriteBitmap);
  if (!spriteBitmap) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: "missing_sprite_bitmap",
      motionTween: summarizeMotionTweenForDebug(motionTween),
      spanStartIndex: tweenSpan.spanStartIndex,
      spanEndIndex: tweenSpan.spanEndIndex,
    });
    return {
      status: "invalid",
      reason: "missing_sprite_bitmap",
      debugMeta: {
        ...baseDebugPayload,
        spanStartIndex: tweenSpan.spanStartIndex,
        spanEndIndex: tweenSpan.spanEndIndex,
      },
    };
  }

  const spriteCanvas = createBitmapCanvas(spriteBitmap);
  if (!spriteCanvas) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: "sprite_canvas_failed",
      motionTween: summarizeMotionTweenForDebug(motionTween),
      spanStartIndex: tweenSpan.spanStartIndex,
      spanEndIndex: tweenSpan.spanEndIndex,
    });
    return {
      status: "invalid",
      reason: "sprite_canvas_failed",
      debugMeta: {
        ...baseDebugPayload,
        spanStartIndex: tweenSpan.spanStartIndex,
        spanEndIndex: tweenSpan.spanEndIndex,
      },
    };
  }

  const renderCanvas = document.createElement("canvas");
  const stageWidth = Math.max(1, motionTween.stageWidth);
  const stageHeight = Math.max(1, motionTween.stageHeight);
  renderCanvas.width = stageWidth;
  renderCanvas.height = stageHeight;
  const renderCtx = renderCanvas.getContext("2d");
  if (!renderCtx) {
    motionTweenWarn("buildFrozenTweenPlaybackDescriptor:failure", {
      ...baseDebugPayload,
      reason: "render_ctx_failed",
      motionTween: summarizeMotionTweenForDebug(motionTween),
      spanStartIndex: tweenSpan.spanStartIndex,
      spanEndIndex: tweenSpan.spanEndIndex,
    });
    return {
      status: "invalid",
      reason: "render_ctx_failed",
      debugMeta: {
        ...baseDebugPayload,
        spanStartIndex: tweenSpan.spanStartIndex,
        spanEndIndex: tweenSpan.spanEndIndex,
      },
    };
  }

  const descriptor = {
    layerId,
    ownerIndex,
    stateId: ownerFrame.stateId,
    stageWidth,
    stageHeight,
    spriteCanvas,
    spriteWidth: spriteBitmap.width,
    spriteHeight: spriteBitmap.height,
    startX: motionTween.startOrigin.x,
    startY: motionTween.startOrigin.y,
    endX: motionTween.endOrigin.x,
    endY: motionTween.endOrigin.y,
    renderCanvas,
    renderCtx,
  };

  motionTweenDebug("buildFrozenTweenPlaybackDescriptor:success", {
    ...baseDebugPayload,
    cacheKey: getFrozenTweenPlaybackKey(layerId, ownerIndex, ownerFrame.stateId),
    spanStartIndex: tweenSpan.spanStartIndex,
    spanEndIndex: tweenSpan.spanEndIndex,
    motionTween: summarizeMotionTweenForDebug(motionTween),
    startX: descriptor.startX,
    startY: descriptor.startY,
    endX: descriptor.endX,
    endY: descriptor.endY,
    zeroMotion: descriptor.startX === descriptor.endX && descriptor.startY === descriptor.endY,
  });

  return {
    status: "success",
    descriptor,
  };
};

const buildFrozenTweenPlaybackCache = (layers: WorkspaceLayer[]): FrozenTweenPlaybackCache => {
  const cache: FrozenTweenPlaybackCache = new Map();

  for (const layer of layers) {
    layer.timelineFrames.forEach((frame, frameIndex) => {
      if (!isFrameStateStart(frame)) {
        return;
      }
      const followingFrame = layer.timelineFrames[frameIndex + 1] ?? null;
      const ownsTweenSpan = frame.cellType === "tween" ||
        Boolean(followingFrame?.cellType === "tween" && followingFrame.stateId === frame.stateId);
      if (!ownsTweenSpan) {
        return;
      }

      const descriptorResult = buildFrozenTweenPlaybackDescriptor(layer.id, layer.timelineFrames, frameIndex);
      if (descriptorResult.status !== "success") {
        motionTweenWarn("buildFrozenTweenPlaybackCache:skipped-invalid-owner", {
          cacheKey: getFrozenTweenPlaybackKey(layer.id, frameIndex, frame.stateId),
          layerId: layer.id,
          ownerIndex: frameIndex,
          stateId: frame.stateId,
          reason: descriptorResult.reason,
          ...descriptorResult.debugMeta,
        });
        return;
      }
      const { descriptor } = descriptorResult;

      const cacheKey = getFrozenTweenPlaybackKey(layer.id, frameIndex, descriptor.stateId);
      cache.set(cacheKey, descriptor);
      motionTweenDebug("buildFrozenTweenPlaybackCache:stored", {
        cacheKey,
        layerId: layer.id,
        ownerIndex: frameIndex,
        stateId: descriptor.stateId,
        startX: descriptor.startX,
        startY: descriptor.startY,
        endX: descriptor.endX,
        endY: descriptor.endY,
      });
    });
  }

  motionTweenDebug("buildFrozenTweenPlaybackCache:complete", {
    descriptorCount: cache.size,
    layerCount: layers.length,
  });

  return cache;
};

const renderFrozenTweenPlaybackBitmap = (
  descriptor: FrozenTweenPlaybackDescriptor,
  progress: number,
): HTMLCanvasElement | null => {
  const clampedProgress = Math.max(0, Math.min(progress, 1));
  const renderX = Math.round(lerp(descriptor.startX, descriptor.endX, clampedProgress));
  const renderY = Math.round(lerp(descriptor.startY, descriptor.endY, clampedProgress));
  const { renderCanvas, renderCtx } = descriptor;

  if (renderCanvas.width !== descriptor.stageWidth || renderCanvas.height !== descriptor.stageHeight) {
    renderCanvas.width = descriptor.stageWidth;
    renderCanvas.height = descriptor.stageHeight;
  }

  renderCtx.setTransform(1, 0, 0, 1, 0, 0);
  renderCtx.clearRect(0, 0, descriptor.stageWidth, descriptor.stageHeight);
  renderCtx.imageSmoothingEnabled = false;
  renderCtx.drawImage(
    descriptor.spriteCanvas,
    0,
    0,
    descriptor.spriteWidth,
    descriptor.spriteHeight,
    renderX,
    renderY,
    descriptor.spriteWidth,
    descriptor.spriteHeight,
  );

  return renderCanvas;
};

const resolveTimelineBitmap = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  options?: { tweenEditContext?: TweenEditContext | null },
) => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType === "empty" || frame.cellType === "blank-keyframe") return null;

  const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
  const stateStartFrame = stateStartIndex >= 0 ? frames[stateStartIndex] : null;
  if (!stateStartFrame) return null;
  const stateStartBitmap = getUsableBitmap(stateStartFrame.bitmap);

  if (frame.cellType !== "tween") {
    return stateStartBitmap;
  }

  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  if (!tweenSpan) {
    return stateStartBitmap;
  }

  const endBitmap = tweenSpan.hasSavedEndBitmap ? getUsableBitmap(tweenSpan.ownerFrame.tweenEndBitmap) : null;
  const editSide = resolveTweenEditSide(frames, frameIndex, options?.tweenEditContext);
  if (editSide === "end") {
    return endBitmap ?? createBlankBitmapLike(stateStartBitmap);
  }

  return stateStartBitmap;
};

const resolveTimelineTextObjects = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const frame = frames[frameIndex] ?? null;
  if (!frame || frame.cellType === "empty" || frame.cellType === "blank-keyframe") {
    return EMPTY_DRAWING_TEXT_OBJECTS;
  }

  const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
  const stateStartFrame = stateStartIndex >= 0 ? frames[stateStartIndex] : null;
  return stateStartFrame?.textObjects ?? EMPTY_DRAWING_TEXT_OBJECTS;
};

const resolvePlaybackTimelineBitmap = (
  layer: WorkspaceLayer,
  frameIndex: number,
  frozenTweenPlaybackCache: FrozenTweenPlaybackCache,
): PlaybackBitmapResolution => {
  const frames = layer.timelineFrames;
  const frame = frames[frameIndex];
  const textObjects = resolveTimelineTextObjects(frames, frameIndex);
  if (!frame || frame.cellType === "empty") {
    return { bitmap: null, drawSource: null, textObjects: EMPTY_DRAWING_TEXT_OBJECTS, renderSource: "null" };
  }

  const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
  const stateStartFrame = stateStartIndex >= 0 ? frames[stateStartIndex] : null;
  if (!stateStartFrame) {
    return { bitmap: null, drawSource: null, textObjects: EMPTY_DRAWING_TEXT_OBJECTS, renderSource: "null" };
  }

  if (frame.cellType !== "tween") {
    return { bitmap: stateStartFrame.bitmap ?? null, drawSource: null, textObjects, renderSource: "non_tween_bitmap" };
  }

  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  const ownerIndex = tweenSpan?.ownerIndex ?? stateStartIndex;
  const ownerStateId = tweenSpan?.ownerFrame.stateId ?? stateStartFrame.stateId;
  const cacheKey = getFrozenTweenPlaybackKey(layer.id, ownerIndex, ownerStateId);
  const ownerValidity = classifyMotionTweenOwnerValidity(frames, ownerIndex);
  if (!tweenSpan) {
    const fallbackReason = ownerValidity.reason ?? "missing_tween_span";
    const fallbackPayload = {
      layerId: layer.id,
      frameIndex,
      ownerIndex,
      stateId: frame.stateId,
      cacheKey,
      fallbackReason,
      ...ownerValidity.debugMeta,
    };
    motionTweenWarn("resolvePlaybackTimelineBitmap:fallback", fallbackPayload);
    return {
      bitmap: null,
      drawSource: null,
      textObjects,
      renderSource: "invalid_motion_tween",
      debugMeta: fallbackPayload,
    };
  }

  const tweenProgress =
    (frameIndex - tweenSpan.spanStartIndex + 1) / (tweenSpan.spanEndIndex - tweenSpan.spanStartIndex + 2);
  const motionTween = tweenSpan.ownerFrame.motionTween;

  if (!ownerValidity.isValid) {
    const fallbackReason = ownerValidity.reason ?? "saved_end_bitmap_not_playback_valid";
    const fallbackPayload = {
      layerId: layer.id,
      frameIndex,
      ownerIndex: tweenSpan.ownerIndex,
      stateId: tweenSpan.ownerFrame.stateId,
      cacheKey,
      tweenProgress,
      fallbackReason,
      ...ownerValidity.debugMeta,
    };
    motionTweenWarn("resolvePlaybackTimelineBitmap:fallback", fallbackPayload);
    return {
      bitmap: null,
      drawSource: null,
      textObjects,
      renderSource: "invalid_motion_tween",
      debugMeta: fallbackPayload,
    };
  }

  let descriptor = frozenTweenPlaybackCache.get(cacheKey);
  let renderSource: PlaybackResolutionSource = "frozen_tween_descriptor";
  let descriptorRecovered = false;

  if (!descriptor) {
    motionTweenError("resolvePlaybackTimelineBitmap:fallback", {
      layerId: layer.id,
      frameIndex,
      ownerIndex: tweenSpan.ownerIndex,
      stateId: tweenSpan.ownerFrame.stateId,
      cacheKey,
      descriptorFound: false,
      tweenProgress,
      fallbackReason: "cache_invariant_miss",
      payloadComplete: true,
      motionTween: summarizeMotionTweenForDebug(motionTween),
      ...ownerValidity.debugMeta,
    });

    const descriptorResult = buildFrozenTweenPlaybackDescriptor(layer.id, frames, tweenSpan.ownerIndex);
    if (descriptorResult.status !== "success") {
      const fallbackPayload = {
        layerId: layer.id,
        frameIndex,
        ownerIndex: tweenSpan.ownerIndex,
        stateId: tweenSpan.ownerFrame.stateId,
        cacheKey,
        descriptorFound: false,
        tweenProgress,
        fallbackReason: "descriptor_recovery_failed",
        descriptorFailureReason: descriptorResult.reason,
        motionTween: summarizeMotionTweenForDebug(motionTween),
        ...ownerValidity.debugMeta,
      };
      motionTweenError("resolvePlaybackTimelineBitmap:fallback", fallbackPayload);
      return {
        bitmap: null,
        drawSource: null,
        textObjects,
        renderSource: "invalid_motion_tween",
        debugMeta: fallbackPayload,
      };
    }

    descriptor = descriptorResult.descriptor;
    frozenTweenPlaybackCache.set(cacheKey, descriptor);
    renderSource = "recovered_motion_descriptor";
    descriptorRecovered = true;
  }

  const renderedBitmap = renderFrozenTweenPlaybackBitmap(descriptor, tweenProgress);
  const zeroMotion = descriptor.startX === descriptor.endX && descriptor.startY === descriptor.endY;

  motionTweenDebug("resolvePlaybackTimelineBitmap", {
    layerId: layer.id,
    frameIndex,
    ownerIndex: tweenSpan.ownerIndex,
    stateId: tweenSpan.ownerFrame.stateId,
    cacheKey,
    descriptorFound: true,
    descriptorRecovered,
    tweenProgress,
    payloadComplete: true,
    renderSource,
    startX: descriptor.startX,
    startY: descriptor.startY,
    endX: descriptor.endX,
    endY: descriptor.endY,
    zeroMotionDescriptor: zeroMotion,
    renderedBitmap: renderedBitmap
      ? {
          width: renderedBitmap.width,
          height: renderedBitmap.height,
        }
      : null,
  });

  if (!renderedBitmap) {
    const fallbackPayload = {
      layerId: layer.id,
      frameIndex,
      ownerIndex: tweenSpan.ownerIndex,
      stateId: tweenSpan.ownerFrame.stateId,
      cacheKey,
      descriptorFound: true,
      descriptorRecovered,
      tweenProgress,
      fallbackReason: "render_failed",
      renderSource,
      ...ownerValidity.debugMeta,
    };
    motionTweenError("resolvePlaybackTimelineBitmap:fallback", fallbackPayload);
    return {
      bitmap: null,
      drawSource: null,
      textObjects,
      renderSource: "invalid_motion_tween",
      debugMeta: fallbackPayload,
    };
  }

  return {
    bitmap: null,
    drawSource: renderedBitmap,
    textObjects,
    renderSource,
    debugMeta: {
      cacheKey,
      tweenProgress,
      zeroMotionDescriptor: zeroMotion,
      descriptorRecovered,
    },
  };
};

const resolveTimelinePreviewUrl = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  options?: { tweenEditContext?: TweenEditContext | null },
) => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType === "empty" || frame.cellType === "blank-keyframe") return null;

  const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
  const stateStartFrame = stateStartIndex >= 0 ? frames[stateStartIndex] : null;
  if (!stateStartFrame) return null;

  if (frame.cellType !== "tween") {
    return stateStartFrame.previewUrl;
  }

  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  if (!tweenSpan) {
    return stateStartFrame.previewUrl;
  }

  const endPreviewUrl = tweenSpan.hasSavedEndBitmap ? tweenSpan.ownerFrame.tweenEndPreviewUrl : null;
  const editSide = resolveTweenEditSide(frames, frameIndex, options?.tweenEditContext);
  if (editSide === "end") {
    return endPreviewUrl;
  }

  return stateStartFrame.previewUrl;
};

const resolveTimelineSnapshot = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  options?: { tweenEditContext?: TweenEditContext | null },
): TimelineFrameSnapshot => ({
  bitmap: resolveTimelineBitmap(frames, frameIndex, options),
  previewUrl: resolveTimelinePreviewUrl(frames, frameIndex, options),
});

const resolveOnionFramePreview = (
  frames: WorkspaceTimelineFrame[],
  frameIndex: number,
  owners?: OnionStructuredOwners,
): OnionFramePreview | null => {
  const frame = frames[frameIndex];
  if (!frame || frame.cellType === "empty") {
    return null;
  }

  const ownerKey = owners ? `${owners.layerId}:${frame.stateId}` : "";
  const stickContent = owners?.sticks[ownerKey] ?? null;
  const symbolInstances = owners?.symbols[ownerKey] ?? [];

  const bitmap = resolveTimelineBitmap(frames, frameIndex);
  const textObjects = resolveTimelineTextObjects(frames, frameIndex);
  if (!bitmap && textObjects.length === 0 && !stickContent?.structureGraph.joints.length && !symbolInstances.length) {
    return null;
  }

  return {
    bitmap,
    textObjects,
    stickContent,
    symbolInstances,
  };
};

const resolveOnionNeighborPreview = (
  frames: WorkspaceTimelineFrame[],
  currentFrameIndex: number,
  direction: "previous" | "next",
  currentPreview?: OnionFramePreview | null,
  owners?: OnionStructuredOwners,
): OnionFramePreview => {
  if (frames.length === 0) {
    return EMPTY_ONION_FRAME_PREVIEW;
  }

  const normalizedCurrentIndex = Math.max(0, currentFrameIndex);
  if (normalizedCurrentIndex >= frames.length) {
    return EMPTY_ONION_FRAME_PREVIEW;
  }

  const currentStateStartIndex = resolveStateStartIndex(frames, normalizedCurrentIndex);
  const step = direction === "previous" ? -1 : 1;
  const firstCandidateIndex = normalizedCurrentIndex + step;

  for (
    let candidateIndex = firstCandidateIndex;
    candidateIndex >= 0 && candidateIndex < frames.length;
    candidateIndex += step
  ) {
    const candidateFrame = frames[candidateIndex] ?? null;
    const preview = resolveOnionFramePreview(frames, candidateIndex, owners);
    if (!candidateFrame || candidateFrame.cellType === "empty" ||
      (candidateFrame.cellType === "blank-keyframe" && !onionFramePreviewHasContent(preview))) {
      break;
    }

    const candidateStateStartIndex = resolveStateStartIndex(frames, candidateIndex);
    if (candidateStateStartIndex < 0) {
      continue;
    }

    if (currentStateStartIndex >= 0 && candidateStateStartIndex === currentStateStartIndex) {
      continue;
    }

    if (preview) {
      if (currentPreview && onionFramePreviewsEqual(preview, currentPreview)) {
        continue;
      }

      return preview;
    }
  }

  return EMPTY_ONION_FRAME_PREVIEW;
};

const findTweenGuideSegment = (frames: WorkspaceTimelineFrame[], frameIndex: number) => {
  const tweenSpan = resolveTweenSpan(frames, frameIndex);
  if (!tweenSpan || !tweenSpan.hasSavedEndBitmap) {
    return null;
  }

  return {
    startIndex: tweenSpan.ownerIndex,
    endIndex: tweenSpan.spanEndIndex,
    ownerIndex: tweenSpan.ownerIndex,
  };
};

const reassignTrailingStateCells = (
  frames: WorkspaceTimelineFrame[],
  insertedIndex: number,
  fromStateId: number,
  toStateId: number,
) => {
  for (let index = insertedIndex + 1; index < frames.length; index += 1) {
    const frame = frames[index];
    if (frame.stateId !== fromStateId || isFrameStateStart(frame)) {
      break;
    }

    frames[index] = {
      ...frame,
      stateId: toStateId,
      kind: frame.cellType === "tween" ? "tween" : "frame",
      cellType: frame.cellType === "tween" ? "tween" : "hold",
    };
  }
};

const reassignTrailingStateCellsToHold = (
  frames: WorkspaceTimelineFrame[],
  insertedIndex: number,
  fromStateId: number,
  toStateId: number,
) => {
  for (let index = insertedIndex + 1; index < frames.length; index += 1) {
    const frame = frames[index];
    if (frame.stateId !== fromStateId || isFrameStateStart(frame)) {
      break;
    }

    frames[index] = {
      ...frame,
      stateId: toStateId,
      kind: "frame",
      cellType: "hold",
      hasTweenEndpoint: false,
      tweenEndBitmap: null,
      tweenEndPreviewUrl: null,
      motionTween: null,
    };
  }
};

const convertTrailingStateCellsToTween = (frames: WorkspaceTimelineFrame[], insertedIndex: number, stateId: number) => {
  for (let index = insertedIndex + 1; index < frames.length; index += 1) {
    const frame = frames[index];
    if (frame.stateId !== stateId || isFrameStateStart(frame)) {
      break;
    }

    frames[index] = {
      ...frame,
      kind: "tween",
      cellType: "tween",
    };
  }
};

const fillTimelineRangeWithSpan = (
  frames: WorkspaceTimelineFrame[],
  startIndex: number,
  endIndex: number,
  stateId: number,
  spanType: "frame" | "tween",
  nextTimelineFrameIdRef: MutableRefObject<number>,
) => {
  for (let index = startIndex; index <= endIndex; index += 1) {
    const existingFrame = frames[index];
    const spanFrame =
      existingFrame && existingFrame.cellType === "empty"
        ? {
            ...createSpanContinuationFrame(existingFrame.id, stateId, spanType),
            id: existingFrame.id,
          }
        : createSpanContinuationFrame(nextTimelineFrameIdRef.current++, stateId, spanType);

    if (existingFrame && existingFrame.cellType === "empty") {
      frames[index] = spanFrame;
      continue;
    }

    if (existingFrame) {
      frames.splice(index, 0, spanFrame);
      continue;
    }

    frames.push(spanFrame);
  }
};

const resizeTimelineSpanCells = (
  frames: WorkspaceTimelineFrame[],
  stateId: number,
  spanType: "frame" | "tween",
  nextEndIndex: number,
  nextTimelineFrameIdRef: MutableRefObject<number>,
) => {
  const stateStartIndex = findStateStartIndex(frames, stateId);
  if (stateStartIndex < 0) {
    return null;
  }

  const spanStartIndex =
    spanType === "tween"
      ? frames.findIndex((frame, index) => index >= stateStartIndex && frame.stateId === stateId && frame.cellType === "tween")
      : stateStartIndex;

  if (spanStartIndex < 0) {
    return null;
  }

  const currentEndIndex =
    spanType === "tween" ? getTweenSegmentBounds(frames, spanStartIndex).endIndex : getFrameDurationEndIndex(frames, stateStartIndex);
  const minimumEndIndex = spanType === "tween" ? spanStartIndex : stateStartIndex;
  const clampedEndIndex = Math.max(minimumEndIndex, nextEndIndex);
  const removedFrameCount = clampedEndIndex < currentEndIndex ? currentEndIndex - clampedEndIndex : 0;
  const removedStartIndex = removedFrameCount > 0 ? clampedEndIndex + 1 : -1;
  const previousLength = frames.length;
  let shiftBoundary = previousLength;

  if (clampedEndIndex > currentEndIndex) {
    const firstInsertedIndex = Array.from(
      { length: Math.max(0, clampedEndIndex - currentEndIndex) },
      (_, offset) => currentEndIndex + 1 + offset,
    ).find((index) => {
      const frame = frames[index];
      return Boolean(frame && frame.cellType !== "empty");
    });
    fillTimelineRangeWithSpan(frames, currentEndIndex + 1, clampedEndIndex, stateId, spanType, nextTimelineFrameIdRef);
    shiftBoundary = firstInsertedIndex ?? previousLength;
  } else if (clampedEndIndex < currentEndIndex) {
    const collapsedRange = collapseTimelineRange(
      frames,
      clampedEndIndex + 1,
      currentEndIndex,
      () => createEmptyTimelineFrame(nextTimelineFrameIdRef.current++),
    );
    frames.splice(0, frames.length, ...collapsedRange.frames);
  }

  return {
    spanStartIndex,
    spanEndIndex: clampedEndIndex,
    stateStartIndex,
    previousEndIndex: currentEndIndex,
    removedFrameCount,
    removedStartIndex,
    insertedCount: Math.max(0, frames.length - previousLength),
    shiftBoundary,
  };
};

  const sameOverlayRect = (a: CanvasOverlayRect | null, b: CanvasOverlayRect | null) =>
  a?.left === b?.left && a?.top === b?.top && a?.width === b?.width && a?.height === b?.height;

const PLAYBACK_INTERACTION_BLOCKER_Z_INDEX = 6;

type DrawingWorkspaceProps = {
  initialProject: DrawingProjectOpenCandidate;
  initialTitle: string;
  unifiedProject: UnifiedAnimationProjectV2;
  recoveryClaim?: RecoveredWorkspaceClaimV1;
  /** Opens Export; gets the saved project's id when the save just before it worked. */
  onExport?: (savedProjectId: string | null) => void;
  onExit?: () => void;
};

type SaveAsDialogState = {
  name: string;
  error: string | null;
  submitting: boolean;
};

type ProjectRecoveryState = "checking" | "idle" | "pending" | "writing" | "current" | "blocked" | "unavailable" | "failed";

const PROJECT_RECOVERY_DEBOUNCE_MS = 750;
// SPEED (Arthur): a big project takes longer to back up, so the backup waits longer between runs (3x / 8x of how
// long the last one took, never more than 6 s / 15 s). Small projects keep the exact old timing.
const PROJECT_RECOVERY_MAX_WAIT_MS = 3_000;
const projectRecoveryDebounceFor = (lastWriteMs: number) => Math.min(6_000, Math.max(PROJECT_RECOVERY_DEBOUNCE_MS, lastWriteMs * 3));
const projectRecoveryMaxWaitFor = (lastWriteMs: number) => Math.min(15_000, Math.max(PROJECT_RECOVERY_MAX_WAIT_MS, lastWriteMs * 8));

export function DrawingWorkspace({ initialProject, initialTitle, unifiedProject, recoveryClaim, onExport, onExit }: DrawingWorkspaceProps) {
  const account = useAccountSession();
  const ownerId = account?.id;
  const openedInitialProject = initialProject.project;
  // (light memory) built once: it used to be built again on every redraw (one new picture object per frame, each time)
  const [initialWorkspaceState] = useState(() => createDrawingWorkspaceInitialState(openedInitialProject, true));
  const [projectId, setProjectId] = useState<string | null>(initialWorkspaceState.projectId);
  const [projectTitle, setProjectTitle] = useState(initialWorkspaceState.projectTitle);
  const [projectGeneration, setProjectGeneration] = useState(0);
  const [projectAiMemory, setProjectAiMemory] = useState<DrawingAiProjectMemory | null>(
    bindDrawingAiProjectMemoryToProject(openedInitialProject.aiMemory ?? null, initialWorkspaceState.projectId),
  );
  const [activeTool, setActiveTool] = useState<DrawingToolName>(initialWorkspaceState.activeTool);
  const [drawingToolActivationId, setDrawingToolActivationId] = useState(0);
  const [rightPanelWidth, setRightPanelWidth] = useState(440);
  const [brushSize, setBrushSize] = useState(initialWorkspaceState.brushSize);
  const [eraserSize, setEraserSize] = useState(initialWorkspaceState.eraserSize);
  const [fillColor, setFillColor] = useState(initialWorkspaceState.fillColor);
  const [canvasBackgroundColor, setCanvasBackgroundColor] = useState(
    unifiedProject.document.background?.color ?? "#ffffff",
  );
  const [timelineFps, setTimelineFps] = useState(initialWorkspaceState.timelineFps);
  const [shapeType, setShapeType] = useState<DrawingShapeType>(initialWorkspaceState.shapeType);
  const [layers, setLayers] = useState<WorkspaceLayer[]>(initialWorkspaceState.layers);
  // SPEC-0020 Phase 4 (Arthur): layers hidden with the timeline's eye button. Phase 7: remembered with the
  // project (auxiliary.editorHiddenLayerIds), so they open hidden again; export still shows every layer.
  const [hiddenLayerIds, setHiddenLayerIds] = useState<string[]>(() => openedHiddenLayerIdsV1(
    unifiedProject.auxiliary?.editorHiddenLayerIds,
    unifiedProject.document.layers.map((layer) => layer.layerId),
    initialWorkspaceState.layers.map((layer) => layer.id),
  ));
  const hiddenLayerIdsRef = useRef<string[]>(hiddenLayerIds);
  const [activeLayerId, setActiveLayerId] = useState(initialWorkspaceState.activeLayerId);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(initialWorkspaceState.currentFrameIndex);
  const [selectedTimelineIndex, setSelectedTimelineIndex] = useState(initialWorkspaceState.selectedTimelineIndex);
  const [isTimelinePlaying, setIsTimelinePlaying] = useState(false);
  const [isOnionEnabled, setIsOnionEnabled] = useState(initialWorkspaceState.isOnionEnabled);
  const [saveState, setSaveState] = useState<"not-saved" | "unsaved" | "saving" | "saved" | "quiet-saved" | "too-large" | "failed">(
    unifiedProject.revision > 0 ? "saved" : "not-saved",
  );
  const [projectRecoveryState, setProjectRecoveryState] = useState<ProjectRecoveryState>(recoveryClaim ? "current" : "checking");
  const activateDrawingTool = useCallback((tool: DrawingToolName) => {
    requireManualEditorCommand("drawing.tool.activate/v1", "DrawingWorkspace.activateDrawingTool");
    setActiveTool(tool);
    setDrawingToolActivationId((current) => current + 1);
  }, []);
  const [activeUnifiedProject, setActiveUnifiedProject] = useState<UnifiedAnimationProjectV2>(unifiedProject);
  const activeUnifiedProjectRef = useRef(unifiedProject);
  const [stickByCell, setStickByCell] = useState<Record<string, StickFigureFrameContent>>(() => structuredClone(unifiedProject.compatibility?.stickByCell ?? {}));
  const stickByCellRef = useRef(stickByCell);
  // (Dec 3 night) words saved before they knew their window's size: they count for the window the project was opened in (drawingText.ts textInWorld)
  const oldWordsWorld = useRef(0);
  const wordsIn = (text: DrawingTextObject, world: number): DrawingTextObject => (text.world || !oldWordsWorld.current || !(world > 0) || Math.abs(world - oldWordsWorld.current) < 0.5 ? textInWorld(text, world) : textInWorld({ ...text, world: oldWordsWorld.current }, world));
  const [unifiedCatalogs, setUnifiedCatalogs] = useState<UnifiedProjectCatalogsV2>(() =>
    structuredClone(unifiedProject.document.catalogs ?? { symbols: [], assets: [] }),
  );
  const unifiedCatalogsRef = useRef(unifiedCatalogs);
  const [symbolInstancesByCell, setSymbolInstancesByCell] = useState<Record<string, UnifiedSymbolInstanceItemV2[]>>(() =>
    structuredClone(unifiedProject.compatibility?.symbolInstancesByCell ?? {}),
  );
  const symbolInstancesByCellRef = useRef(symbolInstancesByCell);
  // Decoded Library symbol pictures for Play (decoded once, reused every frame).
  const [symbolImageCache] = useState(() => createSymbolImageCacheV2());
  const [canvasOverlayRect, setCanvasOverlayRect] = useState<CanvasOverlayRect | null>(null);
  const [saveNotification, setSaveNotification] = useState<{ projectName: string; isVisible: boolean } | null>(null);
  const [saveAsDialog, setSaveAsDialog] = useState<SaveAsDialogState | null>(null);
  const [canUndoHistory, setCanUndoHistory] = useState(false);
  const [canRedoHistory, setCanRedoHistory] = useState(false);
  const [hasCopiedTimelineFrame, setHasCopiedTimelineFrame] = useState(false);
  const nextTimelineFrameIdRef = useRef(initialWorkspaceState.nextTimelineFrameId);
  const nextLayerNumberRef = useRef(initialWorkspaceState.nextLayerNumber);
  const workspaceAreaRef = useRef<HTMLDivElement | null>(null);
  const workspaceCanvasElementsRef = useRef<
    Partial<Record<"background" | "editable" | "foreground" | "playback", HTMLCanvasElement | null>>
  >({});
  const stageGuideElementRef = useRef<HTMLDivElement | null>(null);
  const playbackSurfaceMetricsRef = useRef<PlaybackSurfaceMetrics | null>(null);
  const drawingCanvasRef = useRef<DrawingCanvasHandle | null>(null);
  // (Nov 22, layouts) where the AI Animator sits (ai/aiDock.tsx); only its place changes, never what it does
  const aiLayout = useAiLayout();
  const aiLayoutTopField = aiLayout.layout === "spot" ? <AiTopBarSlot /> : undefined;
  const saveCurrentFrameSnapshotRef = useRef<((frameIndex?: number, layerId?: string, options?: {
    captureOptions?: DrawingCanvasSnapshotOptions;
    debugCaller?: string;
    forceCapture?: boolean;
    deferHistory?: boolean;
  }) => TimelineFrameSnapshot | null) | null>(null);
  const layersRef = useRef<WorkspaceLayer[]>(layers);
  // (LAG: a safety backup / background save waits for the frames' stored preview pictures at most once each time.)
  const recoveryWaitedForPreviewsRef = useRef(false);
  const backgroundSaveWaitedForPreviewsRef = useRef(-1);   // (the edit the background save last waited for its preview pictures)
  const backgroundSaveWaitingForPreviewsRef = useRef(false);
  const backgroundSaveRetryMsRef = useRef(0);
  const timelineRowLayersSourceRef = useRef<WorkspaceLayer[]>(layers);
  const timelineRowLayersViewRef = useRef<TimelineLayer[]>(
    layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      frames: layer.timelineFrames.map(createTimelineRowFrameView),
    })),
  );
  const activeLayerIdRef = useRef(activeLayerId);
  const timelineFramesRef = useRef<WorkspaceTimelineFrame[]>(layers[0]?.timelineFrames ?? []);
  const currentFrameIndexRef = useRef(initialWorkspaceState.currentFrameIndex);
  const selectedTimelineIndexRef = useRef(initialWorkspaceState.selectedTimelineIndex);
  const isTimelinePlayingRef = useRef(false);
  const frozenTweenPlaybackCacheRef = useRef<FrozenTweenPlaybackCache>(new Map());
  const playbackReturnStateRef = useRef<PlaybackReturnState | null>(null);
  const playbackRestorePendingRef = useRef(false);
  const playbackUiSyncAtRef = useRef(0);
  const timelinePlaybackAudioRef = useRef<HTMLAudioElement[]>([]);
  const timelinePlaybackAudioTemplateRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const timelinePlaybackAudioContextRef = useRef<AudioContext | null>(null);
  const timelinePlaybackAudioBufferRef = useRef<Map<string, AudioBuffer>>(new Map());
  const timelinePlaybackSourceRef = useRef<AudioBufferSourceNode[]>([]);
  const resizeCommitSessionRef = useRef<{ key: string } | null>(null);
  const suppressNextWorkspaceAutosaveRef = useRef(false);
  const saveNotificationHideTimeoutRef = useRef<number | null>(null);
  const saveNotificationRemoveTimeoutRef = useRef<number | null>(null);
  const workspaceInstanceIdRef = useRef(recoveryClaim?.workspaceInstanceId ?? globalThis.crypto?.randomUUID?.() ?? `drawing-workspace-${Date.now()}`);
  const documentGenerationRef = useRef(0);
  const persistedStateEffectReadyRef = useRef(false);
  const suppressNextPersistedStateEffectRef = useRef(false);
  const saveInFlightRef = useRef(false);
  const backgroundSavePromiseRef = useRef<Promise<void> | null>(null);
  const backgroundSaveTimerRef = useRef<number | null>(null);
  const runBackgroundSaveRef = useRef<() => void>(() => undefined);
  const accountDirtyRef = useRef(false);
  const lastConfirmedGenerationRef = useRef(0);
  const lastAccountEditAtRef = useRef(0);
  const accountDirtyHandleRef = useRef<ReturnType<typeof registerAccountDirtyEditor> | null>(null);
  const saveAndExitInFlightRef = useRef(false);
  const workspaceMountedRef = useRef(true);
  const recoverySessionIdRef = useRef<string | null>(recoveryClaim?.ownerSessionId ?? null);
  const recoveryEnabledRef = useRef(Boolean(recoveryClaim));
  const recoveryInitializedRef = useRef(Boolean(recoveryClaim));
  const recoveryMeaningfulEffectReadyRef = useRef(false);
  const recoveryDraftSequenceRef = useRef(recoveryClaim?.draftSequence ?? 0);
  const recoveryWorkspaceGenerationRef = useRef(recoveryClaim?.workspaceGeneration ?? 0);
  const recoveryLatestMeaningfulEditAtRef = useRef("");
  const recoveryFirstPendingAtRef = useRef<number | null>(null);
  const recoveryTimerRef = useRef<number | null>(null);
  const recoveryWriteInFlightRef = useRef<Promise<void> | null>(null);
  const lastRecoveryWriteMsRef = useRef(0);
  const runRecoveryDraftWriteRef = useRef<() => void>(() => undefined);
  const historyEntriesRef = useRef<DrawingWorkspaceHistoryEntry[]>([]);
  const currentHistoryIndexRef = useRef(-1);
  const isApplyingHistoryRef = useRef(false);

  const localDrawingHistoryRef = useRef<Map<string, LocalDrawingHistoryStack>>(new Map());
  const copiedTimelineFrameRef = useRef<CopiedTimelineFrame | null>(null);
  const drawingSelectionCopiedRef = useRef<"pixels" | "duplicate" | null>(null);
  const drawingSelectionCopiedFromRef = useRef("");
  const unifiedIdsRef = useRef(new Map<string, string>());
  useEffect(() => { stickByCellRef.current = stickByCell; }, [stickByCell]);
  useEffect(() => { unifiedCatalogsRef.current = unifiedCatalogs; }, [unifiedCatalogs]);
  useEffect(() => { symbolInstancesByCellRef.current = symbolInstancesByCell; }, [symbolInstancesByCell]);
  const isApplyingGeneratedFramesRef = useRef(false);
  const lastGeneratedFrameApplyAtRef = useRef(0);
  const historyWorkspaceStampRef = useRef<{
    kind: "global" | "local-drawing";
    layers: WorkspaceLayer[];
    activeLayerId: string;
    currentFrameIndex: number;
    selectedTimelineIndex: number;
    nextTimelineFrameId: number;
    nextLayerNumber: number;
    historyIndex: number;
  } | null>(null);

  const updateHistoryWorkspaceStamp = useCallback((kind: "global" | "local-drawing" = "global") => {
    historyWorkspaceStampRef.current = {
      kind,
      layers: layersRef.current,
      activeLayerId: activeLayerIdRef.current,
      currentFrameIndex: currentFrameIndexRef.current,
      selectedTimelineIndex: selectedTimelineIndexRef.current,
      nextTimelineFrameId: nextTimelineFrameIdRef.current,
      nextLayerNumber: nextLayerNumberRef.current,
      historyIndex: currentHistoryIndexRef.current,
    };
  }, []);

  useEffect(() => {
    workspaceMountedRef.current = true;
    if (workspaceInstanceIdRef.current.endsWith("-unmounted")) {
      workspaceInstanceIdRef.current = recoveryClaim?.workspaceInstanceId ?? globalThis.crypto?.randomUUID?.() ?? `drawing-workspace-${Date.now()}`;
    }
    if (recoveryClaim) {
      recoverySessionIdRef.current = recoveryClaim.ownerSessionId;
      recoveryEnabledRef.current = true;
      recoveryInitializedRef.current = true;
    }
    return () => {
      workspaceMountedRef.current = false;
      recoveryEnabledRef.current = false;
      if (recoveryTimerRef.current !== null) window.clearTimeout(recoveryTimerRef.current);
      recoveryTimerRef.current = null;
      if (backgroundSaveTimerRef.current !== null) window.clearTimeout(backgroundSaveTimerRef.current);
      backgroundSaveTimerRef.current = null;
      workspaceInstanceIdRef.current = `${workspaceInstanceIdRef.current}-unmounted`;
    };
  }, [recoveryClaim]);

  const isCurrentWorkspaceStampedInHistory = useCallback(() => {
    const stamp = historyWorkspaceStampRef.current;
    return Boolean(
      stamp &&
        stamp.kind === "global" &&
        stamp.historyIndex === currentHistoryIndexRef.current &&
        stamp.layers === layersRef.current &&
        stamp.activeLayerId === activeLayerIdRef.current &&
        stamp.currentFrameIndex === currentFrameIndexRef.current &&
        stamp.selectedTimelineIndex === selectedTimelineIndexRef.current &&
        stamp.nextTimelineFrameId === nextTimelineFrameIdRef.current &&
        stamp.nextLayerNumber === nextLayerNumberRef.current,
    );
  }, []);

  const isCurrentWorkspaceStampedLocally = useCallback(() => {
    const stamp = historyWorkspaceStampRef.current;
    return Boolean(
      stamp &&
        stamp.kind === "local-drawing" &&
        stamp.historyIndex === currentHistoryIndexRef.current &&
        stamp.layers === layersRef.current &&
        stamp.activeLayerId === activeLayerIdRef.current &&
        stamp.currentFrameIndex === currentFrameIndexRef.current &&
        stamp.selectedTimelineIndex === selectedTimelineIndexRef.current &&
        stamp.nextTimelineFrameId === nextTimelineFrameIdRef.current &&
        stamp.nextLayerNumber === nextLayerNumberRef.current,
    );
  }, []);

  const clearLocalDrawingHistory = useCallback(() => {
    localDrawingHistoryRef.current = new Map();
  }, []);

  const resolveLocalDrawingHistoryContext = useCallback(
    (layerId = activeLayerIdRef.current, frameIndex = currentFrameIndexRef.current): LocalDrawingHistoryContext | null => {
      const layer = getLayerById(layersRef.current, layerId) ?? null;
      if (!layer) {
        return null;
      }

      const viewFrame = layer.timelineFrames[frameIndex] ?? null;
      if (!viewFrame) {
        return null;
      }

      const tweenEditContext = resolveTweenEditContext(layer.timelineFrames, frameIndex, layerId);
      if (tweenEditContext?.side === "end") {
        const ownerFrame = layer.timelineFrames[tweenEditContext.ownerIndex] ?? null;
        if (!ownerFrame) {
          return null;
        }

        return {
          key: `${layerId}:${viewFrame.id}:tween-end`,
          layerId,
          viewFrameId: viewFrame.id,
          targetFrameId: ownerFrame.id,
          target: "tweenEndBitmap",
        };
      }

      const stateStartIndex = resolveStateStartIndex(layer.timelineFrames, frameIndex);
      const targetFrame = layer.timelineFrames[stateStartIndex] ?? viewFrame;

      return {
        key: `${layerId}:${viewFrame.id}:bitmap`,
        layerId,
        viewFrameId: viewFrame.id,
        targetFrameId: targetFrame.id,
        target: "bitmap",
      };
    },
    [],
  );

  const getCurrentLocalDrawingHistoryAvailability = useCallback(() => {
    const context = resolveLocalDrawingHistoryContext();
    if (!context) {
      return {
        canUndo: false,
        canRedo: false,
        blocksGlobalTraversal: false,
      };
    }

    const stack = localDrawingHistoryRef.current.get(context.key) ?? null;
    if (!stack) {
      return {
        canUndo: false,
        canRedo: false,
        blocksGlobalTraversal: false,
      };
    }

    // Local drawing steps belong immediately after one global/timeline step.
    // Keep them dormant while Undo is visiting older global steps, then make
    // them available again when Redo returns to their anchor.
    if (stack.globalHistoryIndex !== currentHistoryIndexRef.current) {
      return {
        canUndo: false,
        canRedo: false,
        blocksGlobalTraversal: false,
      };
    }

    const currentLayer = getLayerById(layersRef.current, context.layerId) ?? null;
    const hasEntryTarget = (entry: LocalDrawingHistoryEntry | null | undefined) =>
      Boolean(entry && currentLayer && findTimelineFrameIndexById(currentLayer.timelineFrames, entry.targetFrameId) >= 0);

    return {
      canUndo: stack.position >= 0 && hasEntryTarget(stack.entries[stack.position]),
      canRedo: stack.position < stack.entries.length - 1 && hasEntryTarget(stack.entries[stack.position + 1]),
      blocksGlobalTraversal: stack.blocksGlobalTraversal && stack.position < 0,
    };
  }, [resolveLocalDrawingHistoryContext]);

  const findRelevantHistoryIndexForCurrentContext = useCallback(
    (direction: "undo" | "redo") => {
      const historyEntries = historyEntriesRef.current;
      const currentHistoryIndex = currentHistoryIndexRef.current;
      const currentEntry = currentHistoryIndex >= 0 ? historyEntries[currentHistoryIndex] ?? null : null;
      if (!currentEntry) {
        return -1;
      }

      const contextLayerId = activeLayerIdRef.current;
      const contextFrameIndices = Array.from(
        new Set([currentFrameIndexRef.current, selectedTimelineIndexRef.current].filter((index) => index >= 0)),
      );
      const step = direction === "undo" ? -1 : 1;

      for (
        let historyIndex = currentHistoryIndex + step;
        historyIndex >= 0 && historyIndex < historyEntries.length;
        historyIndex += step
      ) {
        const candidateEntry = historyEntries[historyIndex] ?? null;
        if (!candidateEntry) {
          continue;
        }

        if (candidateEntry.owner.kind === "local-drawing") {
          continue;
        }

        if (historyJson(currentEntry.stickByCell) !== historyJson(candidateEntry.stickByCell)) {
          return historyIndex;
        }

        if (
          historyJson(currentEntry.unifiedCatalogs) !== historyJson(candidateEntry.unifiedCatalogs) ||
          historyJson(currentEntry.symbolInstancesByCell) !== historyJson(candidateEntry.symbolInstancesByCell)
        ) {
          return historyIndex;
        }

        if (
          candidateEntry.owner.kind === "global" &&
          !workspaceLayersStructureEqual(currentEntry.layers, candidateEntry.layers)
        ) {
          return historyIndex;
        }

        const isRelevant = contextFrameIndices.some((frameIndex) => {
          const currentEditingContext = resolveHistoryEditingContext(currentEntry, contextLayerId, frameIndex);
          const candidateEditingContext = resolveHistoryEditingContext(candidateEntry, contextLayerId, frameIndex);
          return !historyEditingContextsEqual(currentEditingContext, candidateEditingContext);
        });

        if (isRelevant) {
          return historyIndex;
        }
      }

      return -1;
    },
    [],
  );

  const syncHistoryAvailability = useCallback(() => {
    const localAvailability = getCurrentLocalDrawingHistoryAvailability();
    const canUndoFromGlobal =
      !localAvailability.canUndo &&
      !localAvailability.blocksGlobalTraversal &&
      findRelevantHistoryIndexForCurrentContext("undo") >= 0;
    const canRedoFromGlobal =
      !localAvailability.canRedo &&
      !localAvailability.blocksGlobalTraversal &&
      findRelevantHistoryIndexForCurrentContext("redo") >= 0;

    setCanUndoHistory(localAvailability.canUndo || canUndoFromGlobal);
    setCanRedoHistory(localAvailability.canRedo || canRedoFromGlobal);
  }, [findRelevantHistoryIndexForCurrentContext, getCurrentLocalDrawingHistoryAvailability]);

  const initializeHistoryTimeline = useCallback(
    (entry: DrawingWorkspaceHistoryEntry) => {
      historyEntriesRef.current = [entry];
      currentHistoryIndexRef.current = 0;
      clearLocalDrawingHistory();
      setCanUndoHistory(false);
      setCanRedoHistory(false);
      updateHistoryWorkspaceStamp();
    },
    [clearLocalDrawingHistory, updateHistoryWorkspaceStamp],
  );

  const createHistoryEntryFromWorkspace = useCallback(
    (owner: DrawingWorkspaceHistoryOwner = { kind: "global" }): DrawingWorkspaceHistoryEntry => ({
      layers: layersRef.current,
      activeLayerId: activeLayerIdRef.current,
      currentFrameIndex: currentFrameIndexRef.current,
      selectedTimelineIndex: selectedTimelineIndexRef.current,
      nextTimelineFrameId: nextTimelineFrameIdRef.current,
      nextLayerNumber: nextLayerNumberRef.current,
      owner,
      stickByCell: structuredClone(stickByCellRef.current),
      unifiedCatalogs: structuredClone(unifiedCatalogsRef.current),
      symbolInstancesByCell: structuredClone(symbolInstancesByCellRef.current),
    }),
    [],
  );

  const trimGlobalHistoryEntriesToLimit = useCallback(() => {
    const historyEntries = historyEntriesRef.current;
    if (historyEntries.length <= MAX_GLOBAL_HISTORY_ENTRIES) {
      return;
    }

    const currentHistoryIndex = currentHistoryIndexRef.current;
    if (currentHistoryIndex < 0) {
      historyEntriesRef.current = historyEntries.slice(-MAX_GLOBAL_HISTORY_ENTRIES);
      historyWorkspaceStampRef.current = null;
      return;
    }

    const maxEntries = MAX_GLOBAL_HISTORY_ENTRIES;
    let startIndex = Math.max(0, currentHistoryIndex - Math.floor((maxEntries - 1) / 2));
    let endIndex = Math.min(historyEntries.length, startIndex + maxEntries);
    startIndex = Math.max(0, endIndex - maxEntries);
    endIndex = Math.min(historyEntries.length, startIndex + maxEntries);

    if (startIndex === 0 && endIndex === historyEntries.length) {
      return;
    }

    historyEntriesRef.current = historyEntries.slice(startIndex, endIndex);
    currentHistoryIndexRef.current = Math.max(0, currentHistoryIndex - startIndex);
    historyWorkspaceStampRef.current = null;
  }, []);

  const commitHistoryEntry = useCallback(
    (
      entry: DrawingWorkspaceHistoryEntry,
      options?: {
        skipCurrentEqualityCheck?: boolean;
        skipFutureEqualityCheck?: boolean;
      },
    ) => {
      const nextEntry = entry;
      const historyEntries = historyEntriesRef.current;
      const currentHistoryIndex = currentHistoryIndexRef.current;

      if (currentHistoryIndex < 0 || historyEntries.length === 0) {
        initializeHistoryTimeline(nextEntry);
        return currentHistoryIndexRef.current;
      }

      const currentEntry = historyEntries[currentHistoryIndex] ?? null;
      if (!options?.skipCurrentEqualityCheck && currentEntry && historyEntriesEqual(currentEntry, nextEntry)) {
        syncHistoryAvailability();
        return currentHistoryIndex;
      }

      const immediateFutureEntry = historyEntries[currentHistoryIndex + 1] ?? null;
      if (!options?.skipFutureEqualityCheck && immediateFutureEntry && historyEntriesEqual(immediateFutureEntry, nextEntry)) {
        currentHistoryIndexRef.current = currentHistoryIndex + 1;
        syncHistoryAvailability();
        return currentHistoryIndexRef.current;
      }

      historyEntriesRef.current = [
        ...historyEntries.slice(0, currentHistoryIndex + 1),
        nextEntry,
      ];
      currentHistoryIndexRef.current = currentHistoryIndex + 1;
      trimGlobalHistoryEntriesToLimit();
      syncHistoryAvailability();
      // (Nov 27) a drawing change was just kept: the AI panel may look at it (V1FixBar.tsx). Says nothing else; changes nothing here.
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("diamond:drawing-committed"));
      return currentHistoryIndexRef.current;
    },
    [initializeHistoryTimeline, syncHistoryAvailability, trimGlobalHistoryEntriesToLimit],
  );

  const recordUndoSnapshot = useCallback(() => {
    if (isApplyingHistoryRef.current) {
      return currentHistoryIndexRef.current;
    }

    const retainCurrentNavigation = (historyIndex: number) => {
      const entry = historyEntriesRef.current[historyIndex];
      if (entry && (entry.activeLayerId !== activeLayerIdRef.current || entry.currentFrameIndex !== currentFrameIndexRef.current || entry.selectedTimelineIndex !== selectedTimelineIndexRef.current)) {
        const nextEntries = historyEntriesRef.current.slice();
        nextEntries[historyIndex] = { ...entry, activeLayerId: activeLayerIdRef.current,
          currentFrameIndex: currentFrameIndexRef.current, selectedTimelineIndex: selectedTimelineIndexRef.current };
        historyEntriesRef.current = nextEntries;
      }
      return historyIndex;
    };

    if (isCurrentWorkspaceStampedInHistory()) {
      return retainCurrentNavigation(currentHistoryIndexRef.current);
    }

    const nextHistoryIndex = commitHistoryEntry(createHistoryEntryFromWorkspace());
    updateHistoryWorkspaceStamp();
    return retainCurrentNavigation(nextHistoryIndex);
  }, [commitHistoryEntry, createHistoryEntryFromWorkspace, isCurrentWorkspaceStampedInHistory, updateHistoryWorkspaceStamp]);

  const commitCurrentHistoryState = useCallback((options?: {
    assumeChanged?: boolean;
    owner?: DrawingWorkspaceHistoryOwner;
  }) => {
    if (isApplyingHistoryRef.current) {
      return currentHistoryIndexRef.current;
    }

    if (currentHistoryIndexRef.current < 0 || historyEntriesRef.current.length === 0) {
      initializeHistoryTimeline(createHistoryEntryFromWorkspace());
    }

    if (options?.owner?.kind !== "local-drawing") {
      clearLocalDrawingHistory();
    }

    if (options?.owner?.kind === "local-drawing") {
      updateHistoryWorkspaceStamp("local-drawing");
      syncHistoryAvailability();
      return currentHistoryIndexRef.current;
    }

    const nextHistoryIndex = commitHistoryEntry(
      createHistoryEntryFromWorkspace(options?.owner ?? { kind: "global" }),
      options?.assumeChanged
        ? {
            skipCurrentEqualityCheck: true,
            skipFutureEqualityCheck: true,
          }
        : undefined,
    );
    updateHistoryWorkspaceStamp();
    return nextHistoryIndex;
  }, [
    clearLocalDrawingHistory,
    commitHistoryEntry,
    createHistoryEntryFromWorkspace,
    initializeHistoryTimeline,
    syncHistoryAvailability,
    updateHistoryWorkspaceStamp,
  ]);

  useEffect(() => {
    if (currentHistoryIndexRef.current >= 0) {
      return;
    }

    initializeHistoryTimeline(createHistoryEntryFromWorkspace());
  }, [createHistoryEntryFromWorkspace, initializeHistoryTimeline]);

  useLayoutEffect(() => {
    document.querySelectorAll<HTMLButtonElement>('button[data-timeline-cell="true"]').forEach((button) => {
      const frame = Number(button.dataset.frameIndex ?? 0) + 1;
      button.setAttribute("aria-label", `Timeline cell, frame ${frame}`);
    });
    document.querySelector<HTMLInputElement>(".timeline-bottom-scrollbar-slider")?.setAttribute("aria-label", "Timeline horizontal scroll");
    const aiMessages = workspaceAreaRef.current?.querySelector<HTMLElement>(".workspace-ai-messages-scroll");
    aiMessages?.setAttribute("tabindex", "0");
    aiMessages?.setAttribute("aria-label", "AI conversation");
    const aiPanel = aiMessages?.parentElement;
    aiPanel?.querySelector<HTMLButtonElement>('button[type="submit"]')?.setAttribute("aria-label", "Send AI message");
    const emptyAiMessage = aiMessages?.querySelector<HTMLElement>(":scope > div");
    if (emptyAiMessage?.textContent?.trim() === "Ask the assistant for help with your drawing.") {
      emptyAiMessage.style.color = "rgba(255,255,255,0.68)";
    }
  });

  useEffect(() => {
    setProjectId(openedInitialProject.id);
    setProjectTitle(openedInitialProject.name ?? initialTitle);
    setProjectGeneration(0);
    setProjectAiMemory(bindDrawingAiProjectMemoryToProject(openedInitialProject.aiMemory ?? null, openedInitialProject.id));
    setCanvasBackgroundColor(unifiedProject.document.background?.color ?? "#ffffff");
    setSaveState(unifiedProject.revision > 0 ? "saved" : "not-saved");
  }, [initialProject, openedInitialProject, initialTitle, unifiedProject]);

  const activeLayer = useMemo(() => getLayerById(layers, activeLayerId) ?? layers[0] ?? null, [activeLayerId, layers]);
  const timelineFrames = activeLayer?.timelineFrames ?? EMPTY_TIMELINE_FRAMES;
  const activeTweenEditContext = useMemo(
    () => (activeLayer ? resolveTweenEditContext(activeLayer.timelineFrames, currentFrameIndex, activeLayer.id) : null),
    [activeLayer, currentFrameIndex],
  );
  const drawingEditingContextKey = useMemo(
    () =>
      activeTweenEditContext
        ? `${activeTweenEditContext.layerId}:tween:${activeTweenEditContext.stateId}:${activeTweenEditContext.side}`
        : `${activeLayerId}:frame:${currentFrameIndex}`,
    [activeLayerId, activeTweenEditContext, currentFrameIndex],
  );
  const timelineRowLayers = useMemo<TimelineLayer[]>(() => {
    const previousSourceLayers = timelineRowLayersSourceRef.current;
    const previousTimelineLayers = timelineRowLayersViewRef.current;

    if (previousSourceLayers === layers && previousTimelineLayers.length === layers.length) {
      return previousTimelineLayers;
    }

    const nextTimelineLayers = layers.map((layer, layerIndex) => {
      const previousSourceLayer = previousSourceLayers[layerIndex] ?? null;
      const previousTimelineLayer = previousTimelineLayers[layerIndex] ?? null;

      if (previousSourceLayer === layer && previousTimelineLayer) {
        return previousTimelineLayer;
      }

      const previousFrames = previousTimelineLayer?.frames ?? [];
      let didLayerChange =
        !previousTimelineLayer ||
        previousTimelineLayer.id !== layer.id ||
        previousTimelineLayer.name !== layer.name ||
        previousFrames.length !== layer.timelineFrames.length;

      const nextFrames = layer.timelineFrames.map((frame, frameIndex) => {
        const previousFrame = previousFrames[frameIndex] ?? null;
        if (previousFrame && timelineFrameMatchesRowView(frame, previousFrame)) {
          return previousFrame;
        }

        didLayerChange = true;
        return createTimelineRowFrameView(frame);
      });

      if (!didLayerChange && previousTimelineLayer) {
        return previousTimelineLayer;
      }

      return {
        id: layer.id,
        name: layer.name,
        frames: nextFrames,
      };
    });

    const canReusePreviousTimelineLayers =
      previousTimelineLayers.length === nextTimelineLayers.length &&
      nextTimelineLayers.every((layer, layerIndex) => layer === previousTimelineLayers[layerIndex]);

    timelineRowLayersSourceRef.current = layers;
    if (canReusePreviousTimelineLayers) {
      return previousTimelineLayers;
    }

    timelineRowLayersViewRef.current = nextTimelineLayers;
    return nextTimelineLayers;
  }, [layers]);
  // Which frames hold stick figures or placed symbols (they are never shown as blank).
  const contentStateKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const [key, value] of Object.entries(stickByCell)) {
      if ((value as { figures?: unknown[] } | null)?.figures?.length) keys.add(key);
    }
    for (const [key, value] of Object.entries(symbolInstancesByCell)) {
      if (Array.isArray(value) && value.length) keys.add(key);
    }
    return keys;
  }, [stickByCell, symbolInstancesByCell]);
  // (Dec 12) the Workflow row's truth: how many frames have something on them, counted up to 2 (the timeline's own test for a blank frame)
  const drawnFrames = useMemo(() => {
    let n = 0;
    for (const layer of timelineRowLayers) for (const frame of layer.frames) {
      if (frame.cellType === "blank-keyframe" || frame.isBlank === true || !(frame.hasDrawing || frame.hasText || contentStateKeys.has(`${layer.id}:${frame.stateId}`))) continue;
      n += 1; if (n > 1) return n;
    }
    return n;
  }, [timelineRowLayers, contentStateKeys]);
  const authoredPlaybackFrameCount = useMemo(
    () => getAuthoredPlaybackFrameCountForTimelineLayers(timelineRowLayers),
    [timelineRowLayers],
  );
  const playbackRenderScale = useMemo(
    () =>
      resolvePlaybackRenderScale({
        authoredFrameCount: authoredPlaybackFrameCount,
        totalLayerCount: layers.length,
        timelineFps,
        pictureLayerCount: layers.filter((layer) => layer.timelineFrames.some((frame) => frame.bitmap)).length,
      }),
    [authoredPlaybackFrameCount, layers, timelineFps],
  );

  // (LAG: after the frames change — a project opened, a scene added, a frame drawn — their stored preview pictures are
  // made ahead in the background, a few at a time, so the next safety backup or save doesn't freeze the page.)
  useEffect(() => {
    const handle = window.setTimeout(() => { void prepareStoredPreviews(() => layersRef.current, () => isTimelinePlayingRef.current); }, 400);
    return () => window.clearTimeout(handle);
  }, [layers]);

  // (LIGHT MEMORY: a few seconds after the frames, the saved project or the playhead change, the pictures that are not at the
  // playhead are packed in the background - see packPicturesOffCanvas.)
  const offCanvasPackingRef = useRef(false);
  const lastFramesChangeAtRef = useRef(0);
  useEffect(() => {
    lastFramesChangeAtRef.current = performance.now();
    const handle = window.setTimeout(() => {
      if (offCanvasPackingRef.current) return;
      offCanvasPackingRef.current = true;
      void packPicturesOffCanvas(
        () => workspaceMountedRef.current ? { layers: layersRef.current, currentFrameIndex: currentFrameIndexRef.current, history: historyEntriesRef.current, projects: [activeUnifiedProjectRef.current, unifiedProject] } : null,
        // (never while something is being played, placed or undone, nor in the first seconds after the frames changed)
        () => isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current || isApplyingHistoryRef.current || performance.now() - lastFramesChangeAtRef.current < 2500,
      ).catch(() => undefined).finally(() => { offCanvasPackingRef.current = false; });
    }, 3000);
    return () => window.clearTimeout(handle);
  }, [activeUnifiedProject, currentFrameIndex, isTimelinePlaying, layers, unifiedProject]);

  useEffect(() => {
    layersRef.current = layers;
    const resolvedActiveLayer = getLayerById(layers, activeLayerIdRef.current) ?? layers[0] ?? null;
    if (resolvedActiveLayer) {
      timelineFramesRef.current = resolvedActiveLayer.timelineFrames;
      if (activeLayerIdRef.current !== resolvedActiveLayer.id) {
        activeLayerIdRef.current = resolvedActiveLayer.id;
        setActiveLayerId(resolvedActiveLayer.id);
      }
    } else {
      timelineFramesRef.current = [];
    }
  }, [layers]);

  useEffect(() => {
    activeLayerIdRef.current = activeLayerId;
    timelineFramesRef.current = activeLayer?.timelineFrames ?? [];
  }, [activeLayer, activeLayerId]);

  // (Nov 15, measured in the app on Arthur's 35-second story: 24 draws a second but only 13-16 NEW pictures - every other picture was
  // drawn twice, so it played slow and jerky) while it plays, the player's own frame number is the truth. The page's number is only
  // synced now and then for the timeline's look and arrives a moment late - the longer the timeline, the later - and copying it here
  // pulled the player BACK by a picture or two each time. It is copied only while nothing plays (Play, Pause and the player set their
  // own number).
  useEffect(() => {
    if (!isTimelinePlayingRef.current) currentFrameIndexRef.current = currentFrameIndex;
  }, [currentFrameIndex]);

  useEffect(() => {
    if (!isTimelinePlayingRef.current) selectedTimelineIndexRef.current = selectedTimelineIndex;
  }, [selectedTimelineIndex]);

  useEffect(() => {
    if (!persistedStateEffectReadyRef.current) {
      const readyFrame = window.requestAnimationFrame(() => {
        persistedStateEffectReadyRef.current = true;
      });
      return () => window.cancelAnimationFrame(readyFrame);
    }
    if (suppressNextPersistedStateEffectRef.current) {
      suppressNextPersistedStateEffectRef.current = false;
      return;
    }
    documentGenerationRef.current += 1;
    setProjectGeneration(documentGenerationRef.current);
    if (ownerId) {
      accountDirtyRef.current = true;
      accountDirtyHandleRef.current?.setDirty(true);
    }
    setSaveState((current) => current === "saving" ? current : "unsaved");
  }, [
    activeLayerId,
    activeTool,
    brushSize,
    currentFrameIndex,
    eraserSize,
    fillColor,
    hiddenLayerIds,
    isOnionEnabled,
    layers,
    selectedTimelineIndex,
    shapeType,
    timelineFps,
    ownerId,
  ]);

  useEffect(() => {
    syncHistoryAvailability();
  }, [activeLayerId, currentFrameIndex, layers, selectedTimelineIndex, syncHistoryAvailability]);

  useEffect(
    () => () => {
      if (saveNotificationHideTimeoutRef.current) {
        window.clearTimeout(saveNotificationHideTimeoutRef.current);
      }

      if (saveNotificationRemoveTimeoutRef.current) {
        window.clearTimeout(saveNotificationRemoveTimeoutRef.current);
      }
    },
    [],
  );

  const showSaveNotification = useCallback((nextProjectName: string) => {
    if (saveNotificationHideTimeoutRef.current) {
      window.clearTimeout(saveNotificationHideTimeoutRef.current);
    }

    if (saveNotificationRemoveTimeoutRef.current) {
      window.clearTimeout(saveNotificationRemoveTimeoutRef.current);
    }

    setSaveNotification({
      projectName: nextProjectName,
      isVisible: true,
    });

    saveNotificationHideTimeoutRef.current = window.setTimeout(() => {
      setSaveNotification((currentNotification) =>
        currentNotification
          ? {
              ...currentNotification,
              isVisible: false,
            }
          : null,
      );
    }, 2200);

    saveNotificationRemoveTimeoutRef.current = window.setTimeout(() => {
      setSaveNotification(null);
    }, 2480);
  }, []);

  useEffect(() => {
    motionTweenDebug("DrawingWorkspace:frame-state:post-update", {
      currentFrameIndex,
      selectedTimelineIndex,
      activeTweenEditContext,
      derivedSide: activeTweenEditContext?.side ?? null,
    });
  }, [activeTweenEditContext, currentFrameIndex, selectedTimelineIndex]);

  useEffect(() => {
    isTimelinePlayingRef.current = isTimelinePlaying;
  }, [isTimelinePlaying]);

  useEffect(() => {
    if (!isTimelinePlaying) {
      frozenTweenPlaybackCacheRef.current = new Map();
    }
  }, [isTimelinePlaying]);

  useEffect(() => {
    const clearResizeCommitSession = (reason: "pointerup" | "pointercancel") => {
      if (!resizeCommitSessionRef.current) {
        return;
      }

      motionTweenDebug("resizeTimelineSpan:resize-session-end", {
        sessionKey: resizeCommitSessionRef.current.key,
        reason,
      });
      resizeCommitSessionRef.current = null;
    };

    const handlePointerUp = () => clearResizeCommitSession("pointerup");
    const handlePointerCancel = () => clearResizeCommitSession("pointercancel");

    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, []);

  const getWorkspaceCanvas = useCallback((role: "background" | "editable" | "foreground" | "playback") => {
    const cachedCanvas = workspaceCanvasElementsRef.current[role];
    if (cachedCanvas?.isConnected) {
      return cachedCanvas;
    }

    const root = workspaceAreaRef.current;
    if (!root) return null;

    const resolvedCanvas = root.querySelector(`canvas[data-workspace-canvas="${role}"]`) as HTMLCanvasElement | null;
    workspaceCanvasElementsRef.current[role] = resolvedCanvas;
    return resolvedCanvas;
  }, []);

  const getWorkspaceStageGuide = useCallback(() => {
    const cachedGuide = stageGuideElementRef.current;
    if (cachedGuide?.isConnected) {
      return cachedGuide;
    }

    const root = workspaceAreaRef.current;
    if (!root) return null;

    const resolvedGuide = root.querySelector('[data-workspace-stage-guide="camera"]') as HTMLDivElement | null;
    stageGuideElementRef.current = resolvedGuide;
    return resolvedGuide;
  }, []);

  const getDrawingCanvas = useCallback(() => getWorkspaceCanvas("editable"), [getWorkspaceCanvas]);
  const getBackgroundCanvas = useCallback(() => getWorkspaceCanvas("background"), [getWorkspaceCanvas]);
  const getForegroundCanvas = useCallback(() => getWorkspaceCanvas("foreground"), [getWorkspaceCanvas]);
  const getPlaybackCanvas = useCallback(() => getWorkspaceCanvas("playback"), [getWorkspaceCanvas]);

  const measureCanvasOverlayRect = useCallback(() => {
    const root = workspaceAreaRef.current;
    const stageGuide = getWorkspaceStageGuide();
    if (!root || !stageGuide) return null;

    const rootRect = root.getBoundingClientRect();
    const stageRect = stageGuide.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) return null;

    return {
      left: stageRect.left - rootRect.left,
      top: stageRect.top - rootRect.top,
      width: stageRect.width,
      height: stageRect.height,
    };
  }, [getWorkspaceStageGuide]);

  const invalidatePlaybackSurfaceMetrics = useCallback(() => {
    playbackSurfaceMetricsRef.current = null;
  }, []);

  useEffect(() => {
    const handleResize = () => {
      workspaceCanvasElementsRef.current = {};
      stageGuideElementRef.current = null;
      invalidatePlaybackSurfaceMetrics();
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [invalidatePlaybackSurfaceMetrics]);

  const captureCanvasSnapshot = useCallback((options?: DrawingCanvasSnapshotOptions): DrawingCanvasSnapshot | null => {
    const handle = drawingCanvasRef.current;
    const expectedContext = `${activeLayerIdRef.current}:${currentFrameIndexRef.current}`;
    const before = handle?.getAuthoringSnapshotIdentity();
    const workspaceGeneration = documentGenerationRef.current;
    try {
      const snapshot = handle?.captureAuthoringSnapshot(options) ?? null;
      const after = handle?.getAuthoringSnapshotIdentity();
      if (!snapshot || (!hasSnapshotDirtyPatch(snapshot) && !isBitmapDataShapeValid(snapshot.bitmap)) ||
          !isAuthoringSnapshotCurrent(before, snapshot.identity, after, expectedContext) ||
          workspaceGeneration !== documentGenerationRef.current ||
          expectedContext !== `${activeLayerIdRef.current}:${currentFrameIndexRef.current}`) {
        setSaveState("failed");
        return null;
      }
      return snapshot;
    } catch {
      // A failed readback is never a blank replacement or an alternate source.
      setSaveState("failed");
      return null;
    }
  }, []);

  const renderBitmapsToTargetCanvas = useCallback((canvas: HTMLCanvasElement | null, bitmaps: ReadonlyArray<ImageData | null>) => {
    if (canvas && canvas.dataset.authoringSurface === "true") {
      renderRasterBitmapsToAuthoringSurface(canvas, bitmaps);
      return;
    }
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const sources = bitmaps.filter((bitmap): bitmap is ImageData => bitmap !== null).map(bitmap => {
      const source = createBitmapCanvas(bitmap);
      if (!source) throw new Error("bitmap_presentation_failed");
      return source;
    });

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    for (const sourceCanvas of sources) {
      drawBitmapCanvasCentered(ctx, sourceCanvas, canvas.width, canvas.height);
    }

    ctx.restore();
  }, []);

  const renderPausedLayersToTargetCanvas = useCallback((
    canvas: HTMLCanvasElement | null,
    resolutions: ReadonlyArray<PausedLayerResolution>,
  ) => {
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const viewport = getAuthoringSurfaceViewport(canvas);
    const fallbackLayout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null;
    const worldWidth = viewport?.fullWorldWidth ?? Math.max(1, fallbackLayout?.worldWidth ?? canvas.width);
    const worldHeight = viewport?.fullWorldHeight ?? Math.max(1, fallbackLayout?.worldHeight ?? canvas.height);
    const referenceWidth = viewport?.referenceWidth ?? Math.max(1, fallbackLayout?.drawingCanvasWidth ?? canvas.width);
    const hostWidth = worldWidth / AUTHORING_WORLD_SCALE_V2;
    const hostHeight = worldHeight / AUTHORING_WORLD_SCALE_V2;
    const stageRect = {
      left: (worldWidth - hostWidth) / 2,
      top: (worldHeight - hostHeight) / 2,
      width: hostWidth,
      height: hostHeight,
    };
    const symbolPresentation = resolveSymbolStagePresentationV2(stageRect);
    const symbolDefinitions = indexSymbolDefinitionsV2(unifiedCatalogsRef.current.symbols);
    const drawingView = referenceWidth > 0
      ? { centerX: worldWidth / 2, centerY: worldHeight / 2, perCanvasPixel: worldWidth / referenceWidth }
      : null;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    for (const resolution of resolutions) {
      if (resolution.bitmap) {
        if (viewport) {
          const source = createBitmapCanvas(resolution.bitmap);
          if (!source) throw new Error("bitmap_presentation_failed");
          const scaleX = canvas.width / viewport.referenceSpanWidth;
          const scaleY = canvas.height / viewport.referenceSpanHeight;
          // (where the picture sits in the stage pixel space: a picture saved in another space is shown at its own
          // stage size, scaled by the screen - it is not drawn again just to be looked at)
          const box = rasterBoxInSpace(resolution.bitmap, { width: viewport.referenceWidth, height: viewport.referenceHeight });
          ctx.imageSmoothingEnabled = box.width !== resolution.bitmap.width || Math.abs(scaleX - 1) > 1e-6;
          if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = "high";
          ctx.drawImage(
            source,
            (box.left - viewport.referenceLeft) * scaleX,
            (box.top - viewport.referenceTop) * scaleY,
            box.width * scaleX,
            box.height * scaleY,
          );
          ctx.imageSmoothingEnabled = false;
        } else {
          const source = createBitmapCanvas(resolution.bitmap);
          if (!source) throw new Error("bitmap_presentation_failed");
          drawBitmapCanvasCentered(ctx, source, canvas.width, canvas.height);
        }
      }

      if (resolution.textObjects.length > 0 || resolution.symbolInstances?.length) {
        ctx.save();
        if (viewport) {
          authoringSurfaceWorldTransform(ctx, viewport);
        } else {
          ctx.setTransform(canvas.width / worldWidth, 0, 0, canvas.height / worldHeight, 0, 0);
        }
        for (const textObject of resolution.textObjects) {
          drawDrawingTextObject(ctx, wordsIn(textObject, worldWidth));
        }
        if (resolution.symbolInstances?.length && symbolPresentation) {
          drawSymbolInstancesV2(
            ctx,
            resolution.symbolInstances,
            symbolDefinitions,
            (instance) => instancePresentationV2(instance, symbolPresentation, drawingView),
            symbolImageCache.get,
          );
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }, [symbolImageCache]);

  const restoreBitmapToTargetCanvas = useCallback((canvas: HTMLCanvasElement | null, bitmap: ImageData | null) => {
    renderBitmapsToTargetCanvas(canvas, [bitmap]);
  }, [renderBitmapsToTargetCanvas]);

  const restoreBitmapToCanvas = useCallback(
    (bitmap: ImageData | null) => {
      if (drawingCanvasRef.current?.hasActiveBitmapSelectionSession()) {
        drawingCanvasRef.current?.markAuthoringChangesCommitted(bitmap && framePixels(bitmap));
        return;
      }

      const canvas = getDrawingCanvas();
      restoreBitmapToTargetCanvas(canvas, bitmap);
      drawingCanvasRef.current?.markAuthoringChangesCommitted(bitmap && framePixels(bitmap));
    },
    [getDrawingCanvas, restoreBitmapToTargetCanvas],
  );

  const renderBitmapToPlaybackCanvas = useCallback(
    (_bitmap: ImageData | null) => {
      void _bitmap;
      const canvas = getPlaybackCanvas();
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    },
    [getPlaybackCanvas],
  );

  const getPlaybackSurfaceMetrics = useCallback((): PlaybackSurfaceMetrics | null => {
    const playbackCanvas = getPlaybackCanvas();
    if (!playbackCanvas) {
      return null;
    }

    const drawingCanvas = getDrawingCanvas();
    const stableLayout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null;
    const cachedMetrics = playbackSurfaceMetricsRef.current;
    const cameraView = drawingCanvasRef.current?.getPlaybackCameraView?.() ?? { panX: 0, panY: 0, zoom: 1 };
    const viewKey = `${cameraView.panX}:${cameraView.panY}:${cameraView.zoom}`;
    if (
      cachedMetrics &&
      cachedMetrics.viewKey === viewKey &&
      cachedMetrics.canvasWidth === playbackCanvas.width &&
      cachedMetrics.canvasHeight === playbackCanvas.height &&
      cachedMetrics.drawingCanvasWidth === (stableLayout?.drawingCanvasWidth ?? drawingCanvas?.width ?? null) &&
      cachedMetrics.drawingCanvasHeight === (stableLayout?.drawingCanvasHeight ?? drawingCanvas?.height ?? null)
    ) {
      return cachedMetrics;
    }

    const playbackRect = playbackCanvas.getBoundingClientRect();
    const cssWidth = playbackRect.width > 0 ? playbackRect.width : playbackCanvas.width;
    const cssHeight = playbackRect.height > 0 ? playbackRect.height : playbackCanvas.height;
    const stageGuide = getWorkspaceStageGuide();
    const fallbackLayout: DrawingCanvasPlaybackSurfaceLayout = {
      drawingCanvasWidth: drawingCanvas?.width ?? null,
      drawingCanvasHeight: drawingCanvas?.height ?? null,
      worldWidth: cssWidth,
      worldHeight: cssHeight,
      worldDisplayRect: {
        left: 0,
        top: 0,
        width: cssWidth,
        height: cssHeight,
      },
      stageDisplayRect: {
        left: 0,
        top: 0,
        width: cssWidth,
        height: cssHeight,
      },
    };
    const resolvedLayout = stableLayout ?? fallbackLayout;
    // (Nov 23, Arthur) the playing picture sits exactly on the moved canvas (the same move as the canvas itself), at the
    // size Play always used, so there is only ever one canvas on screen
    const pageCenter = stableLayout?.stageDisplayRect ? true : null;
    // (the layout is measured from the canvas box; the playing layer covers the whole canvas area around it)
    const host = playbackCanvas.parentElement?.querySelector<HTMLElement>('[data-workspace-canvas-host="true"]') ?? null;
    const hostBox = host?.getBoundingClientRect() ?? null;
    const shiftX = hostBox && host ? hostBox.left + host.clientLeft - playbackRect.left : 0;
    const shiftY = hostBox && host ? hostBox.top + host.clientTop - playbackRect.top : 0;
    const onMovedCanvas = (rect: CanvasOverlayRect): CanvasOverlayRect => pageCenter ? {
      left: rect.left + shiftX + cameraView.panX,
      top: rect.top + shiftY + cameraView.panY,
      width: rect.width,
      height: rect.height,
    } : rect;
    const nextMetrics: PlaybackSurfaceMetrics = {
      canvasWidth: playbackCanvas.width,
      canvasHeight: playbackCanvas.height,
      drawingCanvasWidth: resolvedLayout.drawingCanvasWidth,
      drawingCanvasHeight: resolvedLayout.drawingCanvasHeight,
      worldWidth: resolvedLayout.worldWidth,
      worldHeight: resolvedLayout.worldHeight,
      cssWidth,
      cssHeight,
      worldDisplayRect: onMovedCanvas(resolvedLayout.worldDisplayRect),
      stageDisplayRect: resolvedLayout.stageDisplayRect ? onMovedCanvas(resolvedLayout.stageDisplayRect) : null,
      viewKey,
      hostBackgroundColor: host
        ? window.getComputedStyle(host).backgroundColor || WORKSPACE_HOST_BACKGROUND_FALLBACK
        : WORKSPACE_HOST_BACKGROUND_FALLBACK,
      stageBackgroundColor: stageGuide
        ? window.getComputedStyle(stageGuide).backgroundColor || WORKSPACE_STAGE_BACKGROUND_FALLBACK
        : WORKSPACE_STAGE_BACKGROUND_FALLBACK,
    };

    playbackSurfaceMetricsRef.current = nextMetrics;
    return nextMetrics;
  }, [getDrawingCanvas, getPlaybackCanvas, getWorkspaceStageGuide]);

  const renderBitmapsToPlaybackCanvas = useCallback(
    (resolutions: ReadonlyArray<PlaybackBitmapResolution>) => {
      const canvas = getPlaybackCanvas();
      const ctx = canvas?.getContext("2d");
      if (!canvas || !ctx) return;
      const metrics = getPlaybackSurfaceMetrics();
      if (!metrics) {
        return;
      }
      const {
        cssWidth,
        cssHeight,
        hostBackgroundColor,
        stageBackgroundColor,
        worldDisplayRect,
        stageDisplayRect,
        drawingCanvasWidth: referenceWidth,
        drawingCanvasHeight: referenceHeight,
        worldWidth,
        worldHeight,
      } = metrics;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();

      const playWindow = stageDisplayRect ?? { left: 0, top: 0, width: cssWidth, height: cssHeight };
      ctx.fillStyle = hostBackgroundColor;
      ctx.fillRect(playWindow.left, playWindow.top, playWindow.width, playWindow.height);
      if (stageDisplayRect) {
        ctx.fillStyle = stageBackgroundColor;
        ctx.fillRect(stageDisplayRect.left, stageDisplayRect.top, stageDisplayRect.width, stageDisplayRect.height);
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(playWindow.left, playWindow.top, playWindow.width, playWindow.height);
      ctx.clip();
      // (frame pictures are stage pixels, shown at the screen's size: scaled smoothly, never blocky)
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      // Symbols use the canvas overlay's stage fit (whole 1920x1080 stage, centered in the page).
      const symbolPresentation = resolveSymbolStagePresentationV2(
        stageDisplayRect ?? { left: 0, top: 0, width: cssWidth, height: cssHeight },
      );
      const symbolDefinitions = indexSymbolDefinitionsV2(unifiedCatalogsRef.current.symbols);
      // Instances placed against a drawing canvas (AI heads/balls) follow the drawings exactly.
      const drawingView = referenceWidth && referenceWidth > 0 && worldDisplayRect.width > 0
        ? { centerX: worldDisplayRect.left + worldDisplayRect.width / 2, centerY: worldDisplayRect.top + worldDisplayRect.height / 2, perCanvasPixel: worldDisplayRect.width / referenceWidth }
        : null;
      const drawPlaybackSymbols = (instances: UnifiedSymbolInstanceItemV2[] | undefined) => {
        if (!instances?.length || !symbolPresentation) return;
        drawSymbolInstancesV2(ctx, instances, symbolDefinitions,
          (instance) => instancePresentationV2(instance, symbolPresentation, drawingView), symbolImageCache.get);
      };

      for (const resolution of resolutions) {
        const bitmap = resolution.bitmap ?? null;
        const sourceCanvas = resolution.drawSource ?? (bitmap ? createBitmapCanvas(bitmap) : null);
        if (!sourceCanvas && resolution.textObjects.length === 0) {
          drawPlaybackSymbols(resolution.symbolInstances);
          continue;
        }

        if (!referenceWidth || !referenceHeight || referenceWidth <= 0 || referenceHeight <= 0) {
          if (sourceCanvas) {
            ctx.drawImage(sourceCanvas, 0, 0, cssWidth, cssHeight);
          }
          const textReferenceWidth = Math.max(1, worldWidth);
          const textReferenceHeight = Math.max(1, worldHeight);
          for (const textObject of resolution.textObjects) {
            drawScaledDrawingTextObject(ctx, wordsIn(textObject, worldWidth), {
              offsetX: 0,
              offsetY: 0,
              scaleX: cssWidth / textReferenceWidth,
              scaleY: cssHeight / textReferenceHeight,
            });
          }
          drawPlaybackSymbols(resolution.symbolInstances);
          continue;
        }

        // (where the picture sits in the stage pixel space; a picture saved in another pixel space plays at its own
        // stage size - the same size and place export gives it)
        const box = sourceCanvas
          ? rasterBoxInSpace(bitmap && bitmap.width === sourceCanvas.width && bitmap.height === sourceCanvas.height ? bitmap : sourceCanvas, { width: referenceWidth, height: referenceHeight })
          : null;
        if (sourceCanvas && box) {
          const perPixelX = worldDisplayRect.width / referenceWidth, perPixelY = worldDisplayRect.height / referenceHeight;
          ctx.drawImage(sourceCanvas, worldDisplayRect.left + box.left * perPixelX, worldDisplayRect.top + box.top * perPixelY, box.width * perPixelX, box.height * perPixelY);
        }
        const textScaleX = worldDisplayRect.width / Math.max(1, worldWidth);
        const textScaleY = worldDisplayRect.height / Math.max(1, worldHeight);
        for (const textObject of resolution.textObjects) {
          drawScaledDrawingTextObject(ctx, wordsIn(textObject, worldWidth), {
            offsetX: worldDisplayRect.left,
            offsetY: worldDisplayRect.top,
            scaleX: textScaleX,
            scaleY: textScaleY,
          });
        }
        drawPlaybackSymbols(resolution.symbolInstances);
      }
      ctx.restore();
    },
    [getPlaybackCanvas, getPlaybackSurfaceMetrics, symbolImageCache],
  );

  const renderWorkspaceCanvases = useCallback(
    (
      nextLayers: WorkspaceLayer[],
      frameIndex: number,
      options?: { playback?: boolean; activeLayerId?: string; debugCaller?: string; allowWhilePlaying?: boolean },
    ) => {
      const playback = Boolean(options?.playback);
      const nextActiveLayerId = options?.activeLayerId ?? activeLayerIdRef.current;
      const debugCaller = options?.debugCaller ?? "unknown";
      const allowWhilePlaying = Boolean(options?.allowWhilePlaying);

      if (!playback && isTimelinePlayingRef.current && !allowWhilePlaying) {
        motionTweenWarn("renderWorkspaceCanvases:non-playback-during-playback", {
          caller: debugCaller,
          frameIndex,
          activeLayerId: nextActiveLayerId,
        });
        return;
      }

      if (playback) {
        const playbackLayers = [...nextLayers].reverse().filter((layer) => !hiddenLayerIdsRef.current.includes(layer.id));
        const symbolInstancesByCell = symbolInstancesByCellRef.current;
        const playbackResolutions = playbackLayers.map((layer) => {
          const resolution = resolvePlaybackTimelineBitmap(layer, frameIndex, frozenTweenPlaybackCacheRef.current);
          if (ENABLE_MOTION_TWEEN_DEBUG) {
            motionTweenDebug("renderWorkspaceCanvases:playback-layer", {
              caller: debugCaller,
              frameIndex,
              layerId: layer.id,
              renderSource: resolution.renderSource,
              ...resolution.debugMeta,
            });
          }
          // Same symbols the canvas shows for this layer and frame (holds share their owner's).
          const symbolInstances = symbolInstancesAtFrameV2(symbolInstancesByCell, layer.id, layer.timelineFrames, frameIndex);
          if (symbolInstances) resolution.symbolInstances = symbolInstances;
          return resolution;
        });
        if (!playbackResolutions.some((resolution) => resolution.bitmap != null || resolution.drawSource != null || resolution.textObjects.length > 0 || Boolean(resolution.symbolInstances?.length))) {
          const stageClearPayload = {
            caller: debugCaller,
            frameIndex,
            activeLayerId: nextActiveLayerId,
            layerResolutions: playbackResolutions.map((resolution, index) => ({
              layerId: playbackLayers[index]?.id ?? null,
              renderSource: resolution.renderSource,
              debugMeta: resolution.debugMeta ?? null,
            })),
          };
          const hasInvariantFailure = playbackResolutions.some((resolution) =>
            isPlaybackInvariantFailureReason(resolution.debugMeta?.fallbackReason),
          );
          const hasRecoverableInvalidOwner = playbackResolutions.some((resolution) =>
            isRecoverablePlaybackFallbackReason(resolution.debugMeta?.fallbackReason),
          );

          if (hasInvariantFailure) {
            motionTweenError("renderWorkspaceCanvases:playback-cleared-stage", stageClearPayload);
          } else if (hasRecoverableInvalidOwner || playbackResolutions.every((resolution) => resolution.bitmap === null)) {
            motionTweenWarn("renderWorkspaceCanvases:playback-cleared-stage", stageClearPayload);
          }
        }

        renderBitmapsToPlaybackCanvas(playbackResolutions);
        return;
      }

      renderBitmapToPlaybackCanvas(null);

      const activeLayerForRender = getLayerById(nextLayers, nextActiveLayerId) ?? nextLayers[0] ?? null;
      if (!activeLayerForRender) {
        renderPausedLayersToTargetCanvas(getBackgroundCanvas(), []);
        renderPausedLayersToTargetCanvas(getForegroundCanvas(), []);
        restoreBitmapToCanvas(null);
        return;
      }

      const tweenEditContext = resolveTweenEditContext(activeLayerForRender.timelineFrames, frameIndex, activeLayerForRender.id);
      const activeBitmap = resolveTimelineBitmap(activeLayerForRender.timelineFrames, frameIndex, { tweenEditContext });
      // SPEC-0020 Phase 4 (Arthur): while you draw on one layer, the other layers show too (unless hidden with
      // the eye): layers below it on the background canvas, layers above it on the foreground canvas.
      const activeIndexForRender = nextLayers.findIndex((layer) => layer.id === activeLayerForRender.id);
      const otherLayerResolution = (layer: WorkspaceLayer): PausedLayerResolution | null => {
        if (hiddenLayerIdsRef.current.includes(layer.id)) return null;
        let bitmap: ImageData | null = null;
        try { bitmap = resolveTimelineBitmap(layer.timelineFrames, frameIndex); } catch { /* Keep its text and symbols visible. */ }
        return {
          bitmap,
          textObjects: resolveTimelineTextObjects(layer.timelineFrames, frameIndex),
          symbolInstances: symbolInstancesAtFrameV2(
            symbolInstancesByCellRef.current,
            layer.id,
            layer.timelineFrames,
            frameIndex,
          ),
        };
      };
      const belowLayers = nextLayers
        .slice(activeIndexForRender + 1)
        .map(otherLayerResolution)
        .reverse()
        .filter((resolution): resolution is PausedLayerResolution => resolution !== null);
      const aboveLayers = nextLayers
        .slice(0, Math.max(0, activeIndexForRender))
        .map(otherLayerResolution)
        .reverse()
        .filter((resolution): resolution is PausedLayerResolution => resolution !== null);
      if (activeBitmap && cutOn.value && (activeLayerForRender.id === aiLayerForBackground() || isAiLayerName(activeLayerForRender.name))) { const page = whitePlateFor(activeBitmap); if (page) belowLayers.push({ bitmap: page, textObjects: [], symbolInstances: undefined }); }
      renderPausedLayersToTargetCanvas(getBackgroundCanvas(), belowLayers);
      renderPausedLayersToTargetCanvas(getForegroundCanvas(), aboveLayers);
      const alreadyPresented = debugCaller === "useEffect:paused-render-sync" && drawingCanvasRef.current?.takePresentedRasterCommit(activeBitmap);
      if (!alreadyPresented) restoreBitmapToCanvas(activeBitmap);
    },
    [
      getBackgroundCanvas,
      getForegroundCanvas,
      renderBitmapsToPlaybackCanvas,
      renderPausedLayersToTargetCanvas,
      renderBitmapToPlaybackCanvas,
      restoreBitmapToCanvas,
    ],
  );

  // Decoding is asynchronous. Repaint paused layers once every Library picture is ready so symbols from
  // non-active layers are present on the first render after opening a saved project, not only after a layer switch.
  useEffect(() => {
    let cancelled = false;
    void symbolImageCache.warm(unifiedCatalogs.symbols).then(() => {
      if (cancelled || isTimelinePlayingRef.current) return;
      renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
        activeLayerId: activeLayerIdRef.current,
        debugCaller: "symbol-image-cache-ready",
      });
    });
    return () => {
      cancelled = true;
    };
  }, [renderWorkspaceCanvases, symbolImageCache, unifiedCatalogs.symbols]);

  // (Dec 3 night) words keep their place and size on the page in every window size: see drawingText.ts textInWorld
  const textWorldNow = (): number => { const width = drawingCanvasRef.current?.getPlaybackSurfaceLayout()?.worldWidth ?? 0; return width > 1 ? width : 0; };
  const [textWorld, setTextWorld] = useState(0);
  useEffect(() => { const now = textWorldNow(); if (!oldWordsWorld.current) oldWordsWorld.current = now; setTextWorld(now); }, []);
  const handleAuthoringSurfaceViewportChange = useCallback(() => {
    { const now = textWorldNow(); if (!oldWordsWorld.current) oldWordsWorld.current = now; setTextWorld(now); }
    if (isTimelinePlayingRef.current) return;
    renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
      activeLayerId: activeLayerIdRef.current,
      debugCaller: "authoring-surface-viewport",
    });
  }, [renderWorkspaceCanvases]);

  const restorePrePlaybackEditState = useCallback(() => {
    const returnState = playbackReturnStateRef.current;
    invalidatePlaybackSurfaceMetrics();
    renderBitmapToPlaybackCanvas(null);

    if (!returnState) {
      return false;
    }

    const restoredLayer = getLayerById(layersRef.current, returnState.activeLayerId) ?? layersRef.current[0] ?? null;
    if (!restoredLayer) {
      playbackReturnStateRef.current = null;
      return false;
    }

    activeLayerIdRef.current = restoredLayer.id;
    timelineFramesRef.current = restoredLayer.timelineFrames;
    currentFrameIndexRef.current = returnState.currentFrameIndex;
    selectedTimelineIndexRef.current = returnState.selectedTimelineIndex;

    setActiveLayerId(restoredLayer.id);
    setCurrentFrameIndex(returnState.currentFrameIndex);
    setSelectedTimelineIndex(returnState.selectedTimelineIndex);

    playbackReturnStateRef.current = null;
    return true;
  }, [invalidatePlaybackSurfaceMetrics, renderBitmapToPlaybackCanvas]);

  const stopTimelinePlaybackAudio = useCallback(() => {
    for (const source of timelinePlaybackSourceRef.current) {
      try {
        source.stop();
      } catch {
        // Ignore already-ended playback sources.
      }
    }

    timelinePlaybackSourceRef.current = [];

    for (const audio of timelinePlaybackAudioRef.current) {
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        // Ignore cleanup issues from detached audio elements.
      }
    }

    timelinePlaybackAudioRef.current = [];
  }, []);

  const ensureTimelinePlaybackAudioContext = useCallback(async () => {
    if (typeof window === "undefined") {
      return null;
    }

    const AudioContextClass = (window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) ?? null;
    if (!AudioContextClass) {
      return null;
    }

    let context = timelinePlaybackAudioContextRef.current;
    if (!context || context.state === "closed") {
      context = new AudioContextClass();
      timelinePlaybackAudioContextRef.current = context;
    }

    if (context.state === "suspended") {
      try {
        await context.resume();
      } catch {
        // Ignore resume failures and fall back to HTMLAudioElement playback.
      }
    }

    return context;
  }, []);

  const preloadTimelineSoundAttachment = useCallback(
    async (soundAttachment: WorkspaceSoundAttachment | null) => {
      if (!soundAttachment?.audioDataUrl) {
        return;
      }

      const cacheKey = `${soundAttachment.id}:${soundAttachment.audioDataUrl}`;
      if (timelinePlaybackAudioBufferRef.current.has(cacheKey)) {
        return;
      }

      const context = await ensureTimelinePlaybackAudioContext();
      if (!context) {
        return;
      }

      try {
        const response = await fetch(soundAttachment.audioDataUrl);
        const encodedBuffer = await response.arrayBuffer();
        const decodedBuffer = await context.decodeAudioData(encodedBuffer.slice(0));
        timelinePlaybackAudioBufferRef.current.set(cacheKey, decodedBuffer);
      } catch (error) {
        console.warn("Failed to preload attached timeline sound.", error);
      }
    },
    [ensureTimelinePlaybackAudioContext],
  );

  const playAttachedSoundsForFrameIndices = useCallback(
    (frameIndices: number[]) => {
      if (typeof Audio === "undefined" || frameIndices.length === 0) {
        return;
      }

      const uniqueFrameIndices = [...new Set(frameIndices.filter((index) => index >= 0))];
      if (uniqueFrameIndices.length === 0) {
        return;
      }

      for (const frameIndex of uniqueFrameIndices) {
        for (const layer of layersRef.current) {
          const soundAttachment = layer.timelineFrames[frameIndex]?.soundAttachment ?? null;
          if (!soundAttachment?.audioDataUrl) {
            continue;
          }

          const cacheKey = `${soundAttachment.id}:${soundAttachment.audioDataUrl}`;
          const cachedBuffer = timelinePlaybackAudioBufferRef.current.get(cacheKey) ?? null;
          const audioContext = timelinePlaybackAudioContextRef.current;
          if (audioContext && cachedBuffer) {
            try {
              const source = audioContext.createBufferSource();
              source.buffer = cachedBuffer;
              source.connect(audioContext.destination);
              source.onended = () => {
                timelinePlaybackSourceRef.current = timelinePlaybackSourceRef.current.filter((currentSource) => currentSource !== source);
              };
              timelinePlaybackSourceRef.current.push(source);
              source.start(0);
              continue;
            } catch (error) {
              console.warn("Failed to play cached attached timeline sound.", error);
            }
          }

          let templateAudio = timelinePlaybackAudioTemplateRef.current.get(cacheKey) ?? null;
          if (!templateAudio) {
            templateAudio = new Audio(soundAttachment.audioDataUrl);
            templateAudio.preload = "auto";
            templateAudio.load();
            timelinePlaybackAudioTemplateRef.current.set(cacheKey, templateAudio);
          }

          void preloadTimelineSoundAttachment(soundAttachment);

          const audio = templateAudio.cloneNode(true) as HTMLAudioElement;
          audio.preload = "auto";
          audio.currentTime = 0;
          const removeAudio = () => {
            timelinePlaybackAudioRef.current = timelinePlaybackAudioRef.current.filter((currentAudio) => currentAudio !== audio);
          };

          audio.addEventListener("ended", removeAudio, { once: true });
          audio.addEventListener("error", removeAudio, { once: true });
          timelinePlaybackAudioRef.current.push(audio);
          void audio.play().catch((error) => {
            console.warn("Failed to play attached timeline sound.", error);
            removeAudio();
          });
        }
      }
    },
    [preloadTimelineSoundAttachment],
  );

  const restoreWorkspaceHistoryEntry = useCallback(
    (entry: DrawingWorkspaceHistoryEntry, debugCaller: "undo" | "redo") => {
      const sourceLayers = entry.layers.length > 0 ? entry.layers : createDefaultWorkspaceLayers();
      const preserveCurrentNavigation = workspaceLayersStructureEqual(layersRef.current, sourceLayers);
      const nextLayers = normalizeLayerOrder(cloneWorkspaceLayers(sourceLayers));
      const preferredActiveLayerId = preserveCurrentNavigation ? activeLayerIdRef.current : entry.activeLayerId;
      const nextActiveLayer =
        getLayerById(nextLayers, preferredActiveLayerId) ??
        getLayerById(nextLayers, entry.activeLayerId) ??
        nextLayers[0] ??
        null;
      if (!nextActiveLayer) {
        return false;
      }

      const maxTimelineIndex = Math.max(0, getGlobalTimelineFrameCount(nextLayers) - 1);
      const preferredCurrentFrameIndex = preserveCurrentNavigation ? currentFrameIndexRef.current : entry.currentFrameIndex;
      const preferredSelectedTimelineIndex = preserveCurrentNavigation
        ? selectedTimelineIndexRef.current
        : entry.selectedTimelineIndex;
      const nextCurrentFrameIndex = Math.max(0, Math.min(preferredCurrentFrameIndex, maxTimelineIndex));
      const nextSelectedTimelineIndex = Math.max(0, Math.min(preferredSelectedTimelineIndex, maxTimelineIndex));

      const nextStickByCell = structuredClone(entry.stickByCell);
      const nextCatalogs = structuredClone(entry.unifiedCatalogs);
      const nextInstances = structuredClone(entry.symbolInstancesByCell);
      const nextFrameId = Math.max(entry.nextTimelineFrameId, getMaxTimelineFrameId(nextLayers) + 1);
      const nextLayerNumber = Math.max(entry.nextLayerNumber, getNextLayerNumber(nextLayers));
      const previous = {
        layers: layersRef.current, frames: timelineFramesRef.current, activeLayer: activeLayerIdRef.current,
        frame: currentFrameIndexRef.current, selected: selectedTimelineIndexRef.current,
        frameId: nextTimelineFrameIdRef.current, layerNumber: nextLayerNumberRef.current,
        stick: stickByCellRef.current, catalogs: unifiedCatalogsRef.current, instances: symbolInstancesByCellRef.current,
        localHistory: new Map(localDrawingHistoryRef.current), stamp: historyWorkspaceStampRef.current,
        rowSource: timelineRowLayersSourceRef.current,
      };

      try {

      resizeCommitSessionRef.current = null;
      frozenTweenPlaybackCacheRef.current = new Map();
      suppressNextWorkspaceAutosaveRef.current = true;
      drawingCanvasRef.current?.clearTransientEditingState();
      isTimelinePlayingRef.current = false;
      stopTimelinePlaybackAudio();

      layersRef.current = nextLayers;
      activeLayerIdRef.current = nextActiveLayer.id;
      timelineFramesRef.current = nextActiveLayer.timelineFrames;
      currentFrameIndexRef.current = nextCurrentFrameIndex;
      selectedTimelineIndexRef.current = nextSelectedTimelineIndex;
      nextTimelineFrameIdRef.current = nextFrameId;
      nextLayerNumberRef.current = nextLayerNumber;

      setLayers(nextLayers);
      setActiveLayerId(nextActiveLayer.id);
      setCurrentFrameIndex(nextCurrentFrameIndex);
      setSelectedTimelineIndex(nextSelectedTimelineIndex);
      setIsTimelinePlaying(false);
      stickByCellRef.current = nextStickByCell;
      setStickByCell(stickByCellRef.current);
      unifiedCatalogsRef.current = nextCatalogs;
      setUnifiedCatalogs(unifiedCatalogsRef.current);
      symbolInstancesByCellRef.current = nextInstances;
      setSymbolInstancesByCell(symbolInstancesByCellRef.current);

      renderWorkspaceCanvases(nextLayers, nextCurrentFrameIndex, {
        activeLayerId: nextActiveLayer.id,
        debugCaller: `history:${debugCaller}`,
      });
      updateHistoryWorkspaceStamp();
      syncHistoryAvailability();
      return true;
      } catch (error) {
        layersRef.current = previous.layers; timelineFramesRef.current = previous.frames;
        activeLayerIdRef.current = previous.activeLayer; currentFrameIndexRef.current = previous.frame;
        selectedTimelineIndexRef.current = previous.selected;
        nextTimelineFrameIdRef.current = previous.frameId; nextLayerNumberRef.current = previous.layerNumber;
        stickByCellRef.current = previous.stick; unifiedCatalogsRef.current = previous.catalogs;
        symbolInstancesByCellRef.current = previous.instances; localDrawingHistoryRef.current = previous.localHistory;
        historyWorkspaceStampRef.current = previous.stamp; timelineRowLayersSourceRef.current = previous.rowSource;
        setLayers(previous.layers); setActiveLayerId(previous.activeLayer); setCurrentFrameIndex(previous.frame);
        setSelectedTimelineIndex(previous.selected); setStickByCell(previous.stick);
        setUnifiedCatalogs(previous.catalogs); setSymbolInstancesByCell(previous.instances);
        try { renderWorkspaceCanvases(previous.layers, previous.frame, { activeLayerId: previous.activeLayer, debugCaller: "history:rollback" }); } catch { /* The retained document can be rendered on retry. */ }
        throw error;
      } finally {
        window.requestAnimationFrame(() => { suppressNextWorkspaceAutosaveRef.current = false; });
      }
    },
    [renderWorkspaceCanvases, stopTimelinePlaybackAudio, syncHistoryAvailability, updateHistoryWorkspaceStamp],
  );

  const replaceLayerFrames = useCallback((
    layerId: string,
    nextFrames: WorkspaceTimelineFrame[],
    options?: { preserveTimelineRowView?: boolean },
  ) => {
    const currentLayers = layersRef.current;
    const targetLayerIndex = currentLayers.findIndex((layer) => layer.id === layerId);
    if (targetLayerIndex < 0) {
      return currentLayers;
    }

    const currentLayer = currentLayers[targetLayerIndex];
    if (currentLayer.timelineFrames === nextFrames) {
      return currentLayers;
    }

    const nextLayers = currentLayers.slice();
    nextLayers[targetLayerIndex] = {
      ...currentLayer,
      timelineFrames: nextFrames,
    };
    if (options?.preserveTimelineRowView) {
      timelineRowLayersSourceRef.current = nextLayers;
    }
    layersRef.current = nextLayers;
    const resolvedActiveLayer = getLayerById(nextLayers, activeLayerIdRef.current) ?? nextLayers[0] ?? null;
    timelineFramesRef.current = resolvedActiveLayer?.timelineFrames ?? [];
    startTransition(() => {
      setLayers(nextLayers);
    });
    return nextLayers;
  }, []);

  const pushLocalDrawingHistoryEntry = useCallback((
    entry: LocalDrawingHistoryEntry,
    options?: { resetStack?: boolean },
  ) => {
    const globalHistoryIndex = currentHistoryIndexRef.current;
    if (globalHistoryIndex >= 0 && globalHistoryIndex < historyEntriesRef.current.length - 1) {
      historyEntriesRef.current = historyEntriesRef.current.slice(0, globalHistoryIndex + 1);
      historyWorkspaceStampRef.current = null;
    }
    const storedStack = localDrawingHistoryRef.current.get(entry.contextKey) ?? null;
    const existingStack = options?.resetStack || storedStack?.globalHistoryIndex !== globalHistoryIndex
      ? {
          entries: [],
          position: -1,
          blocksGlobalTraversal: false,
          globalHistoryIndex,
        }
      : storedStack ?? {
          entries: [],
          position: -1,
          blocksGlobalTraversal: false,
          globalHistoryIndex,
        };
    const nextEntries = existingStack.entries.slice(0, existingStack.position + 1);
    nextEntries.push(entry);
    localDrawingHistoryRef.current.set(entry.contextKey, {
      entries: nextEntries,
      position: nextEntries.length - 1,
      blocksGlobalTraversal: existingStack.blocksGlobalTraversal,
      globalHistoryIndex: existingStack.globalHistoryIndex,
    });
    syncHistoryAvailability();
  }, [syncHistoryAvailability]);

  const ensureDetachedLocalHistoryBitmap = useCallback((
    context: LocalDrawingHistoryContext | null,
    currentBitmap: ImageData | null,
  ) => {
    if (!context || !currentBitmap) {
      return false;
    }

    const currentHistoryIndex = currentHistoryIndexRef.current;
    if (currentHistoryIndex < 0) {
      return false;
    }

    const currentHistoryEntry = historyEntriesRef.current[currentHistoryIndex] ?? null;
    if (!currentHistoryEntry) {
      return false;
    }

    const historyFrame = currentHistoryEntry.layers.find(layer => layer.id === context.layerId)
      ?.timelineFrames.find(frame => frame.id === context.targetFrameId);
    if (!historyFrame) return false;

    // Several global entries may retain the same untouched frame. Detach every
    // reference before a local patch mutates the live bitmap in place.
    let detached: ImageData | null = null;
    const nextEntries = historyEntriesRef.current.map(entry => {
      let changed = false;
      const nextLayers = entry.layers.map(layer => {
        if (!layer.timelineFrames.some(frame => frame.bitmap === currentBitmap || frame.tweenEndBitmap === currentBitmap)) return layer;
        detached ??= cloneBitmap(currentBitmap);
        changed = true;
        return { ...layer, timelineFrames: layer.timelineFrames.map(frame => {
          if (frame.bitmap !== currentBitmap && frame.tweenEndBitmap !== currentBitmap) return frame;
          return { ...frame, bitmap: frame.bitmap === currentBitmap ? detached : frame.bitmap,
            tweenEndBitmap: frame.tweenEndBitmap === currentBitmap ? detached : frame.tweenEndBitmap };
        }) };
      });
      return changed ? { ...entry, layers: nextLayers } : entry;
    });
    if (detached) {
      historyEntriesRef.current = nextEntries;
      historyWorkspaceStampRef.current = null;
    }
    return true;
  }, []);

  const applyLocalDrawingHistoryEntry = useCallback(
    (entry: LocalDrawingHistoryEntry, direction: "undo" | "redo") => {
      if (entry.kind === "timeline-snapshot") {
        const nextFrames = cloneWorkspaceTimelineFrames(direction === "undo" ? entry.beforeFrames : entry.afterFrames);
        const nextLayers = replaceLayerFrames(entry.layerId, nextFrames);
        const maxTimelineIndex = Math.max(0, nextFrames.length - 1);
        const nextCurrentFrameIndex = Math.max(0, Math.min(currentFrameIndexRef.current, maxTimelineIndex));
        const nextSelectedTimelineIndex = Math.max(0, Math.min(selectedTimelineIndexRef.current, maxTimelineIndex));
        if (entry.layerId === activeLayerIdRef.current) {
          timelineFramesRef.current = nextFrames;
          if (nextCurrentFrameIndex !== currentFrameIndexRef.current) {
            currentFrameIndexRef.current = nextCurrentFrameIndex;
            setCurrentFrameIndex(nextCurrentFrameIndex);
          }
          if (nextSelectedTimelineIndex !== selectedTimelineIndexRef.current) {
            selectedTimelineIndexRef.current = nextSelectedTimelineIndex;
            setSelectedTimelineIndex(nextSelectedTimelineIndex);
          }
        }
        drawingCanvasRef.current?.clearTransientEditingState();
        renderWorkspaceCanvases(nextLayers, nextCurrentFrameIndex, {
          activeLayerId: activeLayerIdRef.current,
          debugCaller: `local-drawing-history:${direction}`,
        });
        return true;
      }

      const targetLayer = getLayerById(layersRef.current, entry.layerId) ?? null;
      if (!targetLayer) {
        return false;
      }

      const targetFrameIndex = findTimelineFrameIndexById(targetLayer.timelineFrames, entry.targetFrameId);
      if (targetFrameIndex < 0) {
        return false;
      }

      const currentFrame = targetLayer.timelineFrames[targetFrameIndex] ?? null;
      if (!currentFrame) {
        return false;
      }

      const nextFrames = targetLayer.timelineFrames.slice();
      const nextBitmap =
        entry.kind === "patch"
          ? materializeBitmapPatch({
              currentBitmap: entry.target === "bitmap" ? currentFrame.bitmap : currentFrame.tweenEndBitmap,
              patchBitmap: direction === "undo" ? entry.beforePatchBitmap : entry.afterPatchBitmap,
              patchRect: entry.patchRect,
              bitmapWidth: entry.bitmapWidth,
              bitmapHeight: entry.bitmapHeight,
              bitmapIsNull: direction === "undo" ? entry.beforeBitmapNull : entry.afterBitmapNull,
            })
          : entry.kind === "metadata"
            ? resolveWorkspaceTimelineFrameTargetBitmap(currentFrame, entry.target)
            : cloneBitmap(direction === "undo" ? entry.beforeBitmap : entry.afterBitmap);
      const nextFrame = applyWorkspaceTimelineFrameMetadata(
        currentFrame,
        direction === "undo" ? entry.beforeFrameMeta : entry.afterFrameMeta,
        entry.target,
        nextBitmap,
      );
      nextFrames[targetFrameIndex] = nextFrame;

      const nextLayers = replaceLayerFrames(entry.layerId, nextFrames);
      if (entry.layerId === activeLayerIdRef.current) {
        timelineFramesRef.current = nextFrames;
      }
      drawingCanvasRef.current?.clearTransientEditingState();
      renderWorkspaceCanvases(nextLayers, currentFrameIndexRef.current, {
        activeLayerId: activeLayerIdRef.current,
        debugCaller: `local-drawing-history:${direction}`,
      });
      return true;
    },
    [renderWorkspaceCanvases, replaceLayerFrames],
  );

  const applyLocalDrawingHistoryTraversal = useCallback(
    (direction: "undo" | "redo") => {
      const context = resolveLocalDrawingHistoryContext();
      if (!context) {
        return false;
      }

      const stack = localDrawingHistoryRef.current.get(context.key) ?? null;
      if (!stack || stack.globalHistoryIndex !== currentHistoryIndexRef.current) {
        return false;
      }

      const targetPosition = direction === "undo" ? stack.position : stack.position + 1;
      const entry = stack.entries[targetPosition] ?? null;
      if (!entry) {
        return false;
      }

      const previous = {
        layers: layersRef.current, frames: timelineFramesRef.current,
        frame: currentFrameIndexRef.current, selected: selectedTimelineIndexRef.current,
        rowSource: timelineRowLayersSourceRef.current, stamp: historyWorkspaceStampRef.current,
      };
      try {
        if (!applyLocalDrawingHistoryEntry(entry, direction)) throw new Error("local_history_target_unavailable");
        localDrawingHistoryRef.current.set(context.key, {
          ...stack,
          position: direction === "undo" ? stack.position - 1 : stack.position + 1,
        });
        updateHistoryWorkspaceStamp("local-drawing");
        syncHistoryAvailability();
        return true;
      } catch (error) {
        layersRef.current = previous.layers; timelineFramesRef.current = previous.frames;
        currentFrameIndexRef.current = previous.frame; selectedTimelineIndexRef.current = previous.selected;
        timelineRowLayersSourceRef.current = previous.rowSource; historyWorkspaceStampRef.current = previous.stamp;
        localDrawingHistoryRef.current.set(context.key, stack);
        setLayers(previous.layers); setCurrentFrameIndex(previous.frame); setSelectedTimelineIndex(previous.selected);
        try { renderWorkspaceCanvases(previous.layers, previous.frame, { activeLayerId: activeLayerIdRef.current, debugCaller: "local-history:rollback" }); } catch { /* Retain the document for retry. */ }
        throw error;
      }
    },
    [applyLocalDrawingHistoryEntry, renderWorkspaceCanvases, resolveLocalDrawingHistoryContext, syncHistoryAvailability, updateHistoryWorkspaceStamp],
  );

  const ensureTimelineLength = useCallback((frames: WorkspaceTimelineFrame[], targetIndex: number) => {
    const nextFrames = frames.slice();

    while (nextFrames.length <= targetIndex) {
      nextFrames.push(createEmptyTimelineFrame(nextTimelineFrameIdRef.current));
      nextTimelineFrameIdRef.current += 1;
    }

    return nextFrames;
  }, []);

  const resolveInsertionSourceSnapshot = useCallback(
    (
      layerId: string,
      frames: WorkspaceTimelineFrame[],
      targetIndex: number,
      liveSnapshot: TimelineFrameSnapshot | null,
    ) => {
      const normalizedTargetIndex = Math.max(0, targetIndex);
      const currentIndex = currentFrameIndexRef.current;
      const currentFrame = frames[currentIndex] ?? null;
      const fallbackEndIndex = Math.min(normalizedTargetIndex, frames.length) - 1;
      const targetSnapshot = resolveLayerLocalCopySourceSnapshot(frames, normalizedTargetIndex, layerId);
      const sourceIndex = targetSnapshot
        ? normalizedTargetIndex
        : findPreviousFilledIndex(frames, fallbackEndIndex, {
            layerId,
            requireCopyableBitmap: true,
          });

      if (sourceIndex >= 0) {
        const sourceFrame = frames[sourceIndex] ?? null;
        if (
          liveSnapshot &&
          liveSnapshot.bitmap &&
          layerId === activeLayerIdRef.current &&
          currentFrame &&
          !isEmptyTimelineSlot(currentFrame) &&
          sourceFrame &&
          currentFrame.stateId === sourceFrame.stateId
        ) {
          return adoptSnapshot(liveSnapshot, { isolateBitmap: true });
        }

        const sourceSnapshot = resolveLayerLocalCopySourceSnapshot(frames, sourceIndex, layerId);
        return sourceSnapshot ? adoptSnapshot(sourceSnapshot, { isolateBitmap: true }) : { bitmap: null, previewUrl: null };
      }

      if (
        liveSnapshot &&
        liveSnapshot.bitmap &&
        layerId === activeLayerIdRef.current &&
        currentFrame &&
        !isEmptyTimelineSlot(currentFrame)
      ) {
        return adoptSnapshot(liveSnapshot, { isolateBitmap: true });
      }

      return { bitmap: null, previewUrl: null };
    },
    [],
  );

  const resolvePersistedInsertionSourceSnapshot = useCallback(
    (layerId: string, frames: WorkspaceTimelineFrame[], targetIndex: number): TimelineFrameSnapshot => {
      const normalizedTargetIndex = Math.max(0, targetIndex);
      const fallbackEndIndex = Math.min(normalizedTargetIndex, frames.length) - 1;
      const targetSnapshot = resolveLayerLocalCopySourceSnapshot(frames, normalizedTargetIndex, layerId);
      const sourceIndex = targetSnapshot
        ? normalizedTargetIndex
        : findPreviousFilledIndex(frames, fallbackEndIndex, {
            layerId,
            requireCopyableBitmap: true,
          });

      if (sourceIndex < 0) {
        return { bitmap: null, previewUrl: null };
      }

      const sourceSnapshot = resolveLayerLocalCopySourceSnapshot(frames, sourceIndex, layerId);
      return sourceSnapshot ? adoptSnapshot(sourceSnapshot, { isolateBitmap: true }) : { bitmap: null, previewUrl: null };
    },
    [],
  );

  const resolveInsertionSourceTextObjects = useCallback((
    layerId: string,
    frames: WorkspaceTimelineFrame[],
    targetIndex: number,
  ) => {
    const normalizedTargetIndex = Math.max(0, targetIndex);
    const fallbackEndIndex = Math.min(normalizedTargetIndex, frames.length) - 1;
    const targetSourceObjects = resolveLayerLocalCopySourceTextObjects(frames, normalizedTargetIndex);
    if (targetSourceObjects.length > 0) {
      return targetSourceObjects;
    }

    const sourceIndex = findPreviousFilledIndex(frames, fallbackEndIndex, {
      layerId,
      requireCopyableBitmap: true,
    });
    if (sourceIndex < 0) {
      return EMPTY_DRAWING_TEXT_OBJECTS;
    }

    return resolveLayerLocalCopySourceTextObjects(frames, sourceIndex);
  }, []);

  const applyTimelineFrameInsertion = useCallback(
    (
      frames: WorkspaceTimelineFrame[],
      kind: TimelineFrameKind,
      targetIndex: number,
      sourceSnapshot: TimelineFrameSnapshot,
      options?: { blank?: boolean; nextTimelineFrameId: number; sourceTextObjects?: DrawingTextObject[] },
    ) => {
      const nextFrames = frames.slice();
      // SPEC-0020 Phase 4 (Arthur): no gaps on the timeline. Inserting into an empty cell — anywhere past the
      // end, or inside an old gap — lands right after the previous frame's span: Insert Frame adds ONE frame to
      // that span (never a long hold up to where you clicked) and a keyframe goes right after it. A blank
      // keyframe counts as a real frame here (it used to be skipped, so the span before it kept growing).
      const requestedIndex = Math.max(0, targetIndex);
      const targetSlotIndex = (() => {
        if (frames[requestedIndex] && frames[requestedIndex].cellType !== "empty") return requestedIndex;
        for (let index = Math.min(requestedIndex, frames.length) - 1; index >= 0; index -= 1) {
          if (frames[index] && frames[index].cellType !== "empty") {
            return Math.min(requestedIndex, getFrameDurationEndIndex(frames, index) + 1);
          }
        }
        return 0;
      })();
      const nextTimelineFrameIdCursor = { current: options?.nextTimelineFrameId ?? 1 } as MutableRefObject<number>;
      const previousLength = nextFrames.length;

      while (nextFrames.length <= targetSlotIndex) {
        nextFrames.push(createEmptyTimelineFrame(nextTimelineFrameIdCursor.current));
        nextTimelineFrameIdCursor.current += 1;
      }

      const targetFrame = nextFrames[targetSlotIndex];
      if (!targetFrame) {
        return {
          frames: nextFrames,
          nextIndex: targetSlotIndex,
          nextTimelineFrameId: nextTimelineFrameIdCursor.current,
          insertedCount: 0,
          shiftBoundary: previousLength,
        };
      }

      let nextIndex = targetSlotIndex;
      let shiftBoundary = previousLength;

      if (targetFrame.cellType === "empty") {
        if (kind === "keyframe") {
          nextFrames[targetSlotIndex] = createTimelineFrame(
            targetFrame.id,
            "keyframe",
            options?.blank ? "blank-keyframe" : "keyframe",
            targetFrame.id,
            sourceSnapshot,
          );
          nextFrames[targetSlotIndex] = {
            ...nextFrames[targetSlotIndex],
            textObjects: options?.blank ? [] : cloneWorkspaceTextObjects(options?.sourceTextObjects ?? []),
          };
        } else {
          let sourceIndex = -1;
          for (let index = targetSlotIndex - 1; index >= 0; index -= 1) {
            if (nextFrames[index] && nextFrames[index].cellType !== "empty") { sourceIndex = index; break; }
          }

          if (sourceIndex < 0) {
            nextFrames[targetSlotIndex] =
              kind === "tween"
                ? createTimelineFrame(targetFrame.id, "tween", "tween", targetFrame.id, sourceSnapshot)
                : createTimelineFrame(targetFrame.id, "keyframe", "keyframe", targetFrame.id, sourceSnapshot);
            nextFrames[targetSlotIndex] = {
              ...nextFrames[targetSlotIndex],
              textObjects: cloneWorkspaceTextObjects(options?.sourceTextObjects ?? []),
            };
          } else {
            const sourceFrame = nextFrames[sourceIndex];
            const spanType = kind === "tween" || sourceFrame.cellType === "tween" ? "tween" : "frame";
            // targetSlotIndex is the first empty cell right after the source span (see the no-gaps rule above),
            // so this adds exactly one frame to that span, filling the empty cell in place (nothing shifts).
            fillTimelineRangeWithSpan(
              nextFrames,
              targetSlotIndex,
              targetSlotIndex,
              sourceFrame.stateId,
              spanType,
              nextTimelineFrameIdCursor,
            );
            shiftBoundary = previousLength;
            nextIndex = targetSlotIndex;
          }
        }
      } else {
        let insertIndex = targetSlotIndex + 1;

        if (kind === "frame") {
          insertIndex = getFrameDurationEndIndex(nextFrames, targetSlotIndex) + 1;
          if (insertIndex < previousLength) {
            const frameAtInsertIndex = nextFrames[insertIndex];
            if (frameAtInsertIndex && frameAtInsertIndex.cellType !== "empty") {
              shiftBoundary = insertIndex;
            }
          }
          fillTimelineRangeWithSpan(
            nextFrames,
            insertIndex,
            insertIndex,
            targetFrame.stateId,
            targetFrame.cellType === "tween" ? "tween" : "frame",
            nextTimelineFrameIdCursor,
          );
          nextIndex = insertIndex;
        } else if (kind === "keyframe") {
          const nextFrameId = nextTimelineFrameIdCursor.current;
          nextTimelineFrameIdCursor.current += 1;
          const nextFrame = createTimelineFrame(
            nextFrameId,
            "keyframe",
            options?.blank ? "blank-keyframe" : "keyframe",
            nextFrameId,
            sourceSnapshot,
          );
          nextFrames.splice(insertIndex, 0, {
            ...nextFrame,
            textObjects: options?.blank ? [] : cloneWorkspaceTextObjects(options?.sourceTextObjects ?? []),
          });
          reassignTrailingStateCells(nextFrames, insertIndex, targetFrame.stateId, nextFrame.stateId);
          nextIndex = insertIndex;
          if (insertIndex < previousLength) {
            shiftBoundary = insertIndex;
          }
        } else {
          if (targetFrame.cellType === "tween") {
            insertIndex = getFrameDurationEndIndex(nextFrames, targetSlotIndex) + 1;
          }

          const nextFrameId = nextTimelineFrameIdCursor.current;
          nextTimelineFrameIdCursor.current += 1;
          const nextFrame = createTimelineFrame(nextFrameId, "tween", "tween", targetFrame.stateId);
          nextFrames.splice(insertIndex, 0, nextFrame);

          if (targetFrame.cellType !== "tween") {
            convertTrailingStateCellsToTween(nextFrames, insertIndex, targetFrame.stateId);
          }

          nextIndex = insertIndex;
          if (insertIndex < previousLength) {
            shiftBoundary = insertIndex;
          }
        }
      }

      const insertedCount = Math.max(0, nextFrames.length - previousLength);
      return {
        frames: nextFrames,
        nextIndex,
        nextTimelineFrameId: nextTimelineFrameIdCursor.current,
        insertedCount,
        shiftBoundary: insertedCount > 0 ? shiftBoundary : previousLength,
      };
    },
    [],
  );

  const rebaseHistoryAfterFrameInsertion = useCallback(
    (
      layerId: string,
      kind: TimelineFrameKind,
      targetIndex: number,
      options?: {
        blank?: boolean;
        nextActiveLayerId?: string;
        nextCurrentFrameIndex?: number;
        nextSelectedTimelineIndex?: number;
        nextTimelineFrameId?: number;
      },
    ) => {
      if (historyEntriesRef.current.length === 0 || currentHistoryIndexRef.current < 0) {
        return;
      }

      trimGlobalHistoryEntriesToLimit();
      clearLocalDrawingHistory();

      historyEntriesRef.current = historyEntriesRef.current.map((entry, historyIndex) => {
        const targetLayer = getLayerById(entry.layers, layerId) ?? null;
        if (!targetLayer) {
          return entry;
        }

        const sourceSnapshot = options?.blank
          ? { bitmap: null, previewUrl: null }
          : resolvePersistedInsertionSourceSnapshot(layerId, targetLayer.timelineFrames, targetIndex);
        const sourceTextObjects = options?.blank
          ? EMPTY_DRAWING_TEXT_OBJECTS
          : resolveInsertionSourceTextObjects(layerId, targetLayer.timelineFrames, targetIndex);
        const insertionResult = applyTimelineFrameInsertion(
          targetLayer.timelineFrames,
          kind,
          targetIndex,
          sourceSnapshot,
          {
            blank: options?.blank,
            nextTimelineFrameId: entry.nextTimelineFrameId,
            sourceTextObjects,
          },
        );

        const rebasedLayers = entry.layers.map((layer) =>
          layer.id === layerId
            ? {
                ...layer,
                timelineFrames: insertionResult.frames,
              }
            : layer,
        );

        const rebaseTimelineIndex = (index: number) =>
          insertionResult.insertedCount > 0 && index >= insertionResult.shiftBoundary
            ? index + insertionResult.insertedCount
            : index;
        const isCurrentEntry = historyIndex === currentHistoryIndexRef.current;

        return {
          ...entry,
          layers: rebasedLayers,
          activeLayerId: isCurrentEntry ? (options?.nextActiveLayerId ?? entry.activeLayerId) : entry.activeLayerId,
          currentFrameIndex: isCurrentEntry
            ? (options?.nextCurrentFrameIndex ?? rebaseTimelineIndex(entry.currentFrameIndex))
            : rebaseTimelineIndex(entry.currentFrameIndex),
          selectedTimelineIndex: isCurrentEntry
            ? (options?.nextSelectedTimelineIndex ?? rebaseTimelineIndex(entry.selectedTimelineIndex))
            : rebaseTimelineIndex(entry.selectedTimelineIndex),
          nextTimelineFrameId: isCurrentEntry
            ? (options?.nextTimelineFrameId ?? insertionResult.nextTimelineFrameId)
            : insertionResult.nextTimelineFrameId,
        };
      });

      syncHistoryAvailability();
    },
    [
      applyTimelineFrameInsertion,
      clearLocalDrawingHistory,
      resolveInsertionSourceTextObjects,
      resolvePersistedInsertionSourceSnapshot,
      syncHistoryAvailability,
      trimGlobalHistoryEntriesToLimit,
    ],
  );

  const applyTimelineFrameRemoval = useCallback(
    (
      frames: WorkspaceTimelineFrame[],
      targetIndex: number,
      options?: { nextTimelineFrameId: number },
    ) => {
      if (!frames.length) {
        return null;
      }

      const clampedTarget = Math.max(0, Math.min(targetIndex, frames.length - 1));
      const targetFrame = frames[clampedTarget] ?? null;
      if (!targetFrame || targetFrame.cellType === "empty") {
        return null;
      }

      const nextTimelineFrameIdCursor = { current: options?.nextTimelineFrameId ?? 1 } as MutableRefObject<number>;
      const nextFrames = frames.slice();
      let removeStartIndex = clampedTarget;
      let removeEndIndex = clampedTarget;

      const tweenSpan = resolveTweenSpan(nextFrames, clampedTarget);

      if (tweenSpan) {
        removeStartIndex = tweenSpan.ownerIndex;
        removeEndIndex = tweenSpan.spanEndIndex;
      } else if (isFrameStateStart(targetFrame)) {
        removeEndIndex = getStateSpanEndIndex(nextFrames, clampedTarget);
      } else if (targetFrame.cellType === "hold") {
        removeStartIndex = resolveStateStartIndex(nextFrames, clampedTarget);
        removeEndIndex = getFrameDurationEndIndex(nextFrames, removeStartIndex);
      }

      const collapsedRange = collapseTimelineRange(
        nextFrames,
        removeStartIndex,
        removeEndIndex,
        () => createEmptyTimelineFrame(nextTimelineFrameIdCursor.current++),
      );
      const { frames: collapsedFrames, removedFrameCount } = collapsedRange;
      cleanupTweenEndpointForState(collapsedFrames, targetFrame.stateId);

      return {
        frames: collapsedFrames,
        removedFrameCount,
        removeStartIndex,
        removeEndIndex,
        nextTimelineFrameId: nextTimelineFrameIdCursor.current,
      };
    },
    [],
  );

  const rebaseHistoryAfterTimelineSpanResize = useCallback(
    (
      layerId: string,
      stateId: number,
      spanType: "frame" | "tween",
      nextEndIndex: number,
      options?: {
        nextActiveLayerId?: string;
        nextCurrentFrameIndex?: number;
        nextSelectedTimelineIndex?: number;
        nextTimelineFrameId?: number;
      },
    ) => {
      if (historyEntriesRef.current.length === 0 || currentHistoryIndexRef.current < 0) {
        return;
      }

      trimGlobalHistoryEntriesToLimit();
      clearLocalDrawingHistory();

      historyEntriesRef.current = historyEntriesRef.current.map((entry, historyIndex) => {
        const targetLayer = getLayerById(entry.layers, layerId) ?? null;
        if (!targetLayer) {
          return entry;
        }

        const nextTimelineFrameIdCursor = { current: entry.nextTimelineFrameId } as MutableRefObject<number>;
        const targetLength = Math.max(0, nextEndIndex);
        const nextFrames = targetLayer.timelineFrames.slice();

        while (nextFrames.length <= targetLength) {
          nextFrames.push(createEmptyTimelineFrame(nextTimelineFrameIdCursor.current++));
        }

        const resizeResult = resizeTimelineSpanCells(nextFrames, stateId, spanType, nextEndIndex, nextTimelineFrameIdCursor);
        if (!resizeResult) {
          return entry;
        }

        cleanupTweenEndpointForState(nextFrames, stateId);
        const rebaseTimelineIndex = (index: number) => {
          let nextIndex = index;

          if (resizeResult.removedFrameCount > 0) {
            nextIndex =
              nextIndex >= resizeResult.removedStartIndex && nextIndex <= resizeResult.previousEndIndex
                ? resizeResult.spanEndIndex
                : nextIndex > resizeResult.previousEndIndex
                  ? nextIndex - resizeResult.removedFrameCount
                  : nextIndex;
          }

          if (resizeResult.insertedCount > 0 && nextIndex >= resizeResult.shiftBoundary) {
            nextIndex += resizeResult.insertedCount;
          }

          return Math.max(0, Math.min(nextIndex, nextFrames.length - 1));
        };
        const rebasedLayers = entry.layers.map((layer) =>
          layer.id === layerId
            ? {
                ...layer,
                timelineFrames: nextFrames,
              }
            : layer,
        );
        const isCurrentEntry = historyIndex === currentHistoryIndexRef.current;

        return {
          ...entry,
          layers: rebasedLayers,
          activeLayerId: isCurrentEntry ? (options?.nextActiveLayerId ?? entry.activeLayerId) : entry.activeLayerId,
          currentFrameIndex: isCurrentEntry
            ? (options?.nextCurrentFrameIndex ?? rebaseTimelineIndex(entry.currentFrameIndex))
            : rebaseTimelineIndex(entry.currentFrameIndex),
          selectedTimelineIndex: isCurrentEntry
            ? (options?.nextSelectedTimelineIndex ?? rebaseTimelineIndex(entry.selectedTimelineIndex))
            : rebaseTimelineIndex(entry.selectedTimelineIndex),
          nextTimelineFrameId: isCurrentEntry
            ? (options?.nextTimelineFrameId ?? nextTimelineFrameIdCursor.current)
            : nextTimelineFrameIdCursor.current,
        };
      });

      syncHistoryAvailability();
    },
    [clearLocalDrawingHistory, syncHistoryAvailability, trimGlobalHistoryEntriesToLimit],
  );

  const selectTimelinePosition = useCallback(
    (nextIndex: number) => {
      requireManualEditorCommand("timeline.position.select/v1", "DrawingWorkspace.selectTimelinePosition");
      const clampedIndex = Math.max(0, nextIndex);
      selectedTimelineIndexRef.current = clampedIndex;
      setSelectedTimelineIndex(clampedIndex);
    },
    [],
  );

  const attachSoundOptionToFrame = useCallback(
    async (layerId: string, frameIndex: number, soundOption: DrawingAiSoundOption) => {
      requireManualEditorCommand("timeline.sound.attach/v1", "DrawingWorkspace.attachSoundOptionToFrame");
      if (!isSoundGenerationEnabled()) {
        console.warn(SOUND_GENERATION_DISABLED_MESSAGE, {
          soundOptionId: soundOption.id,
          frameIndex,
          layerId,
        });
        return false;
      }

      if (frameIndex < 0) {
        return false;
      }

      const targetLayer = getLayerById(layersRef.current, layerId) ?? null;
      if (!targetLayer) {
        return false;
      }

      let audioDataUrl: string | null = null;
      if (!isVoiceLikeSoundOption(soundOption)) {
        try {
          audioDataUrl = await synthesizeSoundOptionToDataUrl(soundOption);
        } catch (error) {
          console.warn("Failed to synthesize attached sound preview.", error);
        }
      }

      const nextSoundAttachment: WorkspaceSoundAttachment = {
        id: soundOption.id,
        title: soundOption.title,
        description: soundOption.description,
        timingFeel: soundOption.timingFeel ?? null,
        intensityFeel: soundOption.intensityFeel ?? null,
        audioDataUrl,
        contentType: soundOption.contentType === "voice-placeholder" ? "voice-placeholder" : "sfx",
        speechText: soundOption.speechText ?? null,
        sourceTask: "generate-sounds",
        attachedAt: new Date().toISOString(),
      };

      void preloadTimelineSoundAttachment(nextSoundAttachment);

      if (!isTimelinePlayingRef.current) {
        saveCurrentFrameSnapshotRef.current?.(currentFrameIndexRef.current, activeLayerIdRef.current, {
          debugCaller: "attachSoundOptionToFrame",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
        if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
      }

      const latestLayer = getLayerById(layersRef.current, layerId) ?? null;
      if (!latestLayer) {
        return false;
      }

      const nextFrames = ensureTimelineLength(latestLayer.timelineFrames, frameIndex);
      const latestFrame = nextFrames[frameIndex];
      if (!latestFrame) {
        return false;
      }

      nextFrames[frameIndex] = {
        ...latestFrame,
        soundAttachment: nextSoundAttachment,
      };

      recordUndoSnapshot();
      replaceLayerFrames(latestLayer.id, nextFrames);
      if (latestLayer.id === activeLayerIdRef.current) {
        timelineFramesRef.current = nextFrames;
      }
      commitCurrentHistoryState();
      return true;
    },
    [
      commitCurrentHistoryState,
      ensureTimelineLength,
      preloadTimelineSoundAttachment,
      recordUndoSnapshot,
      replaceLayerFrames,
    ],
  );

  const removeSoundAttachmentFromFrame = useCallback(
    (layerId: string, frameIndex: number) => {
      requireManualEditorCommand("remove-attached-sound", "DrawingWorkspace.removeSoundAttachmentFromFrame");
      if (frameIndex < 0) {
        return false;
      }

      if (!isTimelinePlayingRef.current) {
        saveCurrentFrameSnapshotRef.current?.(currentFrameIndexRef.current, activeLayerIdRef.current, {
          debugCaller: "removeSoundAttachmentFromFrame",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
        if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
      }

      const targetLayer = getLayerById(layersRef.current, layerId) ?? null;
      const targetFrame = targetLayer?.timelineFrames[frameIndex] ?? null;
      if (!targetLayer || !targetFrame?.soundAttachment) {
        return false;
      }

      if (!authorizeDestructiveCommand({ commandId: "remove-attached-sound", targetIds: [targetFrame.soundAttachment.id],
        availableTargetIds: [targetFrame.soundAttachment.id] }).allowed) return false;
      const nextFrames = targetLayer.timelineFrames.slice();
      nextFrames[frameIndex] = {
        ...targetFrame,
        soundAttachment: null,
      };

      recordUndoSnapshot();
      replaceLayerFrames(targetLayer.id, nextFrames);
      if (targetLayer.id === activeLayerIdRef.current) {
        timelineFramesRef.current = nextFrames;
      }
      commitCurrentHistoryState();
      return true;
    },
    [commitCurrentHistoryState, recordUndoSnapshot, replaceLayerFrames],
  );

  const copyTimelineFrame = useCallback((layerId: string, frameIndex: number) => {
    requireManualEditorCommand("timeline.frame.copy/v1", "DrawingWorkspace.copyTimelineFrame");
    if (layerId === activeLayerIdRef.current && !isTimelinePlayingRef.current) {
      saveCurrentFrameSnapshotRef.current?.(currentFrameIndexRef.current, layerId, {
        debugCaller: "copyTimelineFrame:commit-active-layer",
        forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
      });
      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
    }
    const targetLayer = getLayerById(layersRef.current, layerId) ?? null;
    if (!targetLayer) {
      return false;
    }

    const copiedFrame = resolveCopiedTimelineFrame(targetLayer.timelineFrames, frameIndex, layerId);
    if (!copiedFrame) {
      return false;
    }

    const sourceFrame = targetLayer.timelineFrames[frameIndex];
    copiedTimelineFrameRef.current = {
      ...copiedFrame,
      stickContent: structuredClone(stickByCellRef.current[`${layerId}:${sourceFrame.stateId}`] ?? { figures: [], structureGraph: { joints: [], limbs: [], activeJointId: null } }),
      symbolInstances: structuredClone(symbolInstancesByCellRef.current[`${layerId}:${sourceFrame.stateId}`] ?? []),
    };
    setHasCopiedTimelineFrame(true);
    return true;
  }, []);

  const pasteTimelineFrame = useCallback(
    (layerId: string, targetIndex: number) => {
      requireManualEditorCommand("timeline.frame.paste/v1", "DrawingWorkspace.pasteTimelineFrame");
      const copiedFrame = copiedTimelineFrameRef.current;
      if (!copiedFrame) {
        return false;
      }

      if (layerId !== activeLayerIdRef.current) {
        saveCurrentFrameSnapshotRef.current?.(currentFrameIndexRef.current, activeLayerIdRef.current, {
          debugCaller: "pasteTimelineFrame:commit-active-layer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      } else {
        saveCurrentFrameSnapshotRef.current?.(currentFrameIndexRef.current, layerId, {
          debugCaller: "pasteTimelineFrame:commit-target-layer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      }

      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;

      const latestLayer = getLayerById(layersRef.current, layerId) ?? null;
      if (!latestLayer) {
        return false;
      }

      const clampedTargetIndex = Math.max(0, targetIndex);
      const nextFrames = latestLayer.timelineFrames.slice();
      let preparedNextFrameId = nextTimelineFrameIdRef.current;
      while (nextFrames.length <= clampedTargetIndex) nextFrames.push(createEmptyTimelineFrame(preparedNextFrameId++));
      const targetFrame = nextFrames[clampedTargetIndex] ?? null;
      if (!targetFrame) {
        return false;
      }

      const previousStateId = targetFrame.cellType !== "empty" ? targetFrame.stateId : null;
      const copiedSnapshot =
        copiedFrame.cellType === "blank-keyframe"
          ? { bitmap: null, previewUrl: null }
          : {
              bitmap: cloneBitmap(copiedFrame.snapshot.bitmap),
              previewUrl: copiedFrame.snapshot.previewUrl ?? null,
            };
      const nextFrame: WorkspaceTimelineFrame = {
        ...createTimelineFrame(targetFrame.id, "keyframe", copiedFrame.cellType, targetFrame.id, copiedSnapshot),
        soundAttachment: copiedFrame.soundAttachment ? { ...copiedFrame.soundAttachment } : null,
        textObjects: cloneWorkspaceTextObjects(copiedFrame.textObjects),
      };
      const copiedStick = copiedFrame.stickContent;
      const nextStick = copiedStick
        ? { ...stickByCellRef.current, [`${layerId}:${nextFrame.stateId}`]: structuredClone(copiedStick) }
        : stickByCellRef.current;
      const nextInstances = copiedFrame.symbolInstances
        ? {
          ...symbolInstancesByCellRef.current,
          [`${layerId}:${nextFrame.stateId}`]: copiedFrame.symbolInstances.map(instance => ({
            ...structuredClone(instance),
            itemId: crypto.randomUUID(),
          })),
        }
        : symbolInstancesByCellRef.current;

      nextFrames[clampedTargetIndex] = nextFrame;
      if (previousStateId !== null && previousStateId !== nextFrame.stateId) {
        reassignTrailingStateCellsToHold(nextFrames, clampedTargetIndex, previousStateId, nextFrame.stateId);
        cleanupTweenEndpointForState(nextFrames, previousStateId);
      }

      const preparedAfterEntry: DrawingWorkspaceHistoryEntry = {
        ...createHistoryEntryFromWorkspace(),
        layers: layersRef.current.map(layer => layer.id === layerId ? { ...layer, timelineFrames: nextFrames } : layer),
        activeLayerId: layerId, currentFrameIndex: clampedTargetIndex, selectedTimelineIndex: clampedTargetIndex,
        nextTimelineFrameId: preparedNextFrameId,
        stickByCell: structuredClone(nextStick), symbolInstancesByCell: structuredClone(nextInstances),
      };
      recordUndoSnapshot();
      nextTimelineFrameIdRef.current = preparedNextFrameId;
      stickByCellRef.current = nextStick;
      setStickByCell(nextStick);
      symbolInstancesByCellRef.current = nextInstances;
      setSymbolInstancesByCell(nextInstances);
      const nextLayers = replaceLayerFrames(layerId, nextFrames);
      activeLayerIdRef.current = layerId;
      timelineFramesRef.current = nextFrames;
      currentFrameIndexRef.current = clampedTargetIndex;
      selectedTimelineIndexRef.current = clampedTargetIndex;
      setActiveLayerId(layerId);
      setCurrentFrameIndex(clampedTargetIndex);
      setSelectedTimelineIndex(clampedTargetIndex);
      commitHistoryEntry(preparedAfterEntry, { skipCurrentEqualityCheck: true, skipFutureEqualityCheck: true });
      clearLocalDrawingHistory();
      updateHistoryWorkspaceStamp();
      syncHistoryAvailability();

      window.requestAnimationFrame(() => {
        drawingCanvasRef.current?.clearTransientEditingState();
        renderWorkspaceCanvases(nextLayers, clampedTargetIndex, {
          activeLayerId: layerId,
          debugCaller: "pasteTimelineFrame",
        });
      });

      return true;
    },
    [
      clearLocalDrawingHistory,
      commitHistoryEntry,
      createHistoryEntryFromWorkspace,
      recordUndoSnapshot,
      renderWorkspaceCanvases,
      replaceLayerFrames,
      syncHistoryAvailability,
      updateHistoryWorkspaceStamp,
    ],
  );

  type PickedFrameItem = { layerId: string; content: WorkspaceTimelineFrame; stick: unknown; symbols: unknown[] | null };
  const copiedPickedFramesRef = useRef<PickedFrameItem[] | null>(null);
  // Reads what the picked (blue) frames hold: layer by layer, frame by frame. Stops (null) if a tween is involved.
  const readPickedFrames = (picked: Record<string, number[]>) => {
    const moved: PickedFrameItem[] = [];
    const removals: { layerId: string; index: number }[] = [];
    for (const layer of layersRef.current) {
      const indexes = (picked[layer.id] ?? []).slice().sort((a, b) => a - b);
      const frames = layer.timelineFrames;
      for (const index of indexes) {
        const cell = frames[index];
        if (!cell || cell.cellType === "empty") continue;
        if (cell.cellType === "tween" || cell.motionTween || cell.hasTweenEndpoint) return null;
        const start = frames[resolveStateStartIndex(frames, index)];
        if (!start || start.motionTween) return null;
        moved.push({
          layerId: layer.id,
          content: start,
          stick: stickByCellRef.current[`${layer.id}:${start.stateId}`] ?? null,
          symbols: symbolInstancesByCellRef.current[`${layer.id}:${start.stateId}`] ?? null,
        });
        removals.push({ layerId: layer.id, index });
      }
    }
    return { moved, removals };
  };
  const copyPickedFrames = useCallback((picked: Record<string, number[]>) => {
    const read = readPickedFrames(picked);
    if (!read || !read.moved.length) return 0;
    copiedPickedFramesRef.current = read.moved;
    return read.moved.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arthur: grab the picked (blue) frames and drop them somewhere else — same layer, another layer, or in
  // between frames. One move = one Undo step. Every moved frame lands as its own keyframe with the same picture,
  // text and stick content; frames left behind close up; a held span that is cut keeps its picture.
  const moveTimelineFrames = useCallback(
    (picked: Record<string, number[]>, assignments: Record<string, string>, targetInsertIndex: number, options?: { clip?: PickedFrameItem[]; deleteOnly?: boolean; anchorLayerId?: string }) => {
      saveCurrentFrameSnapshotRef.current?.(currentFrameIndexRef.current, activeLayerIdRef.current, {
        debugCaller: "moveTimelineFrames:commit-active-layer",
        forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
      });
      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;

      const layersNow = layersRef.current;
      for (const targetId of Object.values(assignments)) if (!getLayerById(layersNow, targetId)) return false;
      const work = new Map<string, WorkspaceTimelineFrame[]>();
      for (const layer of layersNow) work.set(layer.id, layer.timelineFrames.slice());
      const stick = { ...stickByCellRef.current };
      const instances = { ...symbolInstancesByCellRef.current };

      // 1. Read what is being moved (or copied), before anything changes.
      const read = options?.clip ? { moved: options.clip, removals: [] as { layerId: string; index: number }[] } : readPickedFrames(picked);
      if (!read || !read.moved.length) return false;
      const { moved, removals } = read;

      // 2. Take them out (last first). A cut-off keyframe hands its picture to the held frame after it.
      const removedBefore: Record<string, number> = {};
      for (const { layerId, index } of removals.slice().reverse()) {
        const frames = work.get(layerId);
        if (!frames) continue;
        const cell = frames[index];
        const next = frames[index + 1];
        if (cell.cellType !== "hold" && next && next.cellType === "hold" && next.stateId === cell.stateId) {
          frames[index + 1] = {
            ...next,
            cellType: cell.cellType,
            kind: cell.kind,
            bitmap: cell.bitmap,
            previewUrl: cell.previewUrl,
            isBlank: cell.isBlank,
            textObjects: cell.textObjects,
            soundAttachment: cell.soundAttachment,
          } as WorkspaceTimelineFrame;
        }
        frames.splice(index, 1);
        if (index < targetInsertIndex) removedBefore[layerId] = (removedBefore[layerId] ?? 0) + 1;
      }

      let targetLayerId: string = Object.values(assignments)[0] ?? removals[0]?.layerId ?? layersNow[0]?.id ?? "";
      let insertAt = 0;
      let idCursor = nextTimelineFrameIdRef.current;

      if (options?.deleteOnly) {
        // Deleting only: nothing is put back, and no empty "ghost" frames are left behind at the end.
        for (const layer of layersNow) {
          const frames = work.get(layer.id);
          if (!frames) continue;
          while (frames.length > 1 && frames[frames.length - 1].cellType === "empty") frames.pop();
          if (!frames.length) frames.push(createEmptyTimelineFrame(idCursor++));
        }
        targetLayerId = removals[0]?.layerId ?? targetLayerId;
        insertAt = Math.max(0, Math.min(removals[0]?.index ?? 0, (work.get(targetLayerId)?.length ?? 1) - 1));
      } else {
        // 3. Put them in, layer by layer. Each source layer's frames go to the layer it was assigned to, all at the
        // same frame number, so frames from several layers keep their layout. Frames snap left: never past the end
        // of the real frames. A span that is cut in two keeps its picture on the right-hand part.
        const byTarget = new Map<string, PickedFrameItem[]>();
        for (const item of moved) {
          const targetId = assignments[item.layerId];
          if (!targetId) continue;
          const list = byTarget.get(targetId) ?? [];
          list.push(item);
          byTarget.set(targetId, list);
        }
        const lastRealOf = (frames: WorkspaceTimelineFrame[]) => {
          for (let index = frames.length - 1; index >= 0; index -= 1) if (frames[index].cellType !== "empty") return index;
          return -1;
        };
        // The layer you dropped on snaps left (never past its last frame). Every other layer keeps the SAME column;
        // if its frames end earlier, a see-through blank keyframe fills the gap (like Adobe Animate) so the frames
        // land exactly under the others instead of sliding to the left.
        const anchorId = options?.anchorLayerId && byTarget.has(options.anchorLayerId) ? options.anchorLayerId : (byTarget.keys().next().value as string);
        const anchorFrames = work.get(anchorId) ?? [];
        const anchorAt = Math.max(0, Math.min(targetInsertIndex - (removedBefore[anchorId] ?? 0), lastRealOf(anchorFrames) + 1));
        const column = anchorAt + (removedBefore[anchorId] ?? 0);
        let firstDone = false;
        for (const [targetId, items] of byTarget) {
          const targetFrames = work.get(targetId) ?? [];
          const lastRealIndex = lastRealOf(targetFrames);
          const wanted = Math.max(0, column - (removedBefore[targetId] ?? 0));
          if (wanted > lastRealIndex + 1) {
            // Fill the gap: one blank keyframe plus holds, so the layer is continuous up to the new frames.
            targetFrames.length = lastRealIndex + 1;
            const blankId = idCursor++;
            targetFrames.push(createTimelineFrame(blankId, "keyframe", "blank-keyframe", blankId));
            for (let filler = lastRealIndex + 2; filler < wanted; filler += 1) {
              targetFrames.push(createTimelineFrame(idCursor++, "frame", "hold", blankId));
            }
          }
          const at = Math.max(0, Math.min(wanted, targetFrames.length));
          const inserted: WorkspaceTimelineFrame[] = [];
          for (const item of items) {
            const id = idCursor++;
            const blank = item.content.cellType === "blank-keyframe";
            inserted.push({
              ...createTimelineFrame(id, "keyframe", blank ? "blank-keyframe" : "keyframe", id, blank
                ? { bitmap: null, previewUrl: null }
                : { bitmap: cloneBitmap(item.content.bitmap), previewUrl: item.content.previewUrl ?? null }),
              soundAttachment: item.content.soundAttachment ? { ...item.content.soundAttachment } : null,
              textObjects: cloneWorkspaceTextObjects(item.content.textObjects),
            });
            if (item.stick) stick[`${targetId}:${id}`] = structuredClone(item.stick) as typeof stick[string];
            if (item.symbols) {
              instances[`${targetId}:${id}`] = (item.symbols as Array<Record<string, unknown>>).map(symbol => ({
                ...structuredClone(symbol),
                itemId: crypto.randomUUID(),
              })) as unknown as typeof instances[string];
            }
          }
          const after = targetFrames[at];
          if (after && after.cellType === "hold") {
            const owner = targetFrames[resolveStateStartIndex(targetFrames, at)];
            if (owner) {
              targetFrames[at] = {
                ...after,
                cellType: owner.cellType,
                kind: owner.kind,
                bitmap: owner.bitmap,
                previewUrl: owner.previewUrl,
                isBlank: owner.isBlank,
                textObjects: owner.textObjects,
                soundAttachment: owner.soundAttachment,
              } as WorkspaceTimelineFrame;
            }
          }
          targetFrames.splice(at, 0, ...inserted);
          work.set(targetId, targetFrames);
          if (!firstDone) { targetLayerId = targetId; insertAt = at; firstDone = true; }
        }
        if (!firstDone) return false;
      }

      // 4. One history step, then show it (same steps as Paste).
      const nextLayers = layersNow.map(layer => ({ ...layer, timelineFrames: work.get(layer.id) ?? layer.timelineFrames }));
      const nextActiveIndex = insertAt;
      const afterEntry: DrawingWorkspaceHistoryEntry = {
        ...createHistoryEntryFromWorkspace(),
        layers: nextLayers,
        activeLayerId: targetLayerId, currentFrameIndex: nextActiveIndex, selectedTimelineIndex: nextActiveIndex,
        nextTimelineFrameId: idCursor,
        stickByCell: structuredClone(stick), symbolInstancesByCell: structuredClone(instances),
      };
      recordUndoSnapshot();
      nextTimelineFrameIdRef.current = idCursor;
      stickByCellRef.current = stick;
      setStickByCell(stick);
      symbolInstancesByCellRef.current = instances;
      setSymbolInstancesByCell(instances);
      for (const layer of nextLayers) replaceLayerFrames(layer.id, layer.timelineFrames);
      activeLayerIdRef.current = targetLayerId;
      timelineFramesRef.current = work.get(targetLayerId) ?? [];
      currentFrameIndexRef.current = nextActiveIndex;
      selectedTimelineIndexRef.current = nextActiveIndex;
      setActiveLayerId(targetLayerId);
      setCurrentFrameIndex(nextActiveIndex);
      setSelectedTimelineIndex(nextActiveIndex);
      commitHistoryEntry(afterEntry, { skipCurrentEqualityCheck: true, skipFutureEqualityCheck: true });
      clearLocalDrawingHistory();
      updateHistoryWorkspaceStamp();
      syncHistoryAvailability();
      window.requestAnimationFrame(() => {
        drawingCanvasRef.current?.clearTransientEditingState();
        renderWorkspaceCanvases(nextLayers, nextActiveIndex, { activeLayerId: targetLayerId, debugCaller: "moveTimelineFrames" });
      });
      return true;
    },
    [
      clearLocalDrawingHistory,
      commitHistoryEntry,
      createHistoryEntryFromWorkspace,
      recordUndoSnapshot,
      renderWorkspaceCanvases,
      replaceLayerFrames,
      syncHistoryAvailability,
      updateHistoryWorkspaceStamp,
    ],
  );

  const removePickedFrames = useCallback((picked: Record<string, number[]>) => {
    const firstLayerId = layersRef.current.find(layer => (picked[layer.id] ?? []).length > 0)?.id;
    if (!firstLayerId) return false;
    return moveTimelineFrames(picked, {}, 0, { deleteOnly: true });
  }, [moveTimelineFrames]);

  const pastePickedFrames = useCallback((assignments: Record<string, string>, insertIndex: number, anchorLayerId?: string) => {
    const clip = copiedPickedFramesRef.current;
    if (!clip?.length) return false;
    return moveTimelineFrames({}, assignments, insertIndex, { clip, anchorLayerId });
  }, [moveTimelineFrames]);

  const updateFrameTextObjects = useCallback((
    frameIndex: number,
    nextTextObjects: DrawingTextObject[],
    layerId = activeLayerIdRef.current,
  ) => {
    if (layerId === activeLayerIdRef.current) {
      saveCurrentFrameSnapshotRef.current?.(frameIndex, layerId, {
        debugCaller: "updateFrameTextObjects:commit-active-layer",
        forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? false,
      });
      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
    }

    const frames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
    const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
    if (stateStartIndex < 0) {
      return false;
    }

    const currentStateFrame = frames[stateStartIndex] ?? null;
    if (!currentStateFrame) {
      return false;
    }

    const normalizedTextObjects = cloneWorkspaceTextObjects(nextTextObjects.map((textObject) => ({
      ...textObject,
      fontFamily: (
        textObject.fontFamily === "Verdana" ||
        textObject.fontFamily === "Georgia" ||
        textObject.fontFamily === "Times New Roman" ||
        textObject.fontFamily === "Courier New"
      )
        ? textObject.fontFamily
        : DEFAULT_DRAWING_TEXT_FONT,
      fontSize: Math.max(10, textObject.fontSize),
      width: Math.max(32, textObject.width),
      flipX: Boolean(textObject.flipX),
      flipY: Boolean(textObject.flipY),
      rotation: normalizeDrawingTextRotation(textObject.rotation),
      color: /^#[0-9a-fA-F]{6}$/.test(textObject.color) ? textObject.color : DEFAULT_DRAWING_TEXT_COLOR,
      text: textObject.text,
      ...(textWorldNow() ? { world: textWorldNow() } : {}),   // (the canvas says its numbers for the window as it is now)
    })));

    if (drawingTextObjectsEqual(currentStateFrame.textObjects, normalizedTextObjects)) {
      return true;
    }

    const localDrawingContext = resolveLocalDrawingHistoryContext(layerId, frameIndex);
    const useLocalDrawingHistory = Boolean(
      localDrawingContext &&
      localDrawingContext.target === "bitmap" &&
      localDrawingContext.targetFrameId === currentStateFrame.id,
    );

    if (!useLocalDrawingHistory) {
      recordUndoSnapshot();
    }

    const nextFrames = frames.slice();
    const nextCellType =
      currentStateFrame.cellType === "blank-keyframe" && normalizedTextObjects.length > 0
        ? "keyframe"
        : currentStateFrame.cellType;
    const nextFrame: WorkspaceTimelineFrame = {
      ...currentStateFrame,
      kind: nextCellType === "tween" ? "tween" : "keyframe",
      cellType: nextCellType,
      isBlank: nextCellType === "blank-keyframe",
      textObjects: normalizedTextObjects,
    };
    nextFrames[stateStartIndex] = nextFrame;

    if (useLocalDrawingHistory && localDrawingContext) {
      pushLocalDrawingHistoryEntry({
        kind: "metadata",
        contextKey: localDrawingContext.key,
        layerId,
        viewFrameId: localDrawingContext.viewFrameId,
        targetFrameId: localDrawingContext.targetFrameId,
        target: localDrawingContext.target,
        beforeFrameMeta: cloneWorkspaceTimelineFrameMetadata(currentStateFrame),
        afterFrameMeta: cloneWorkspaceTimelineFrameMetadata(nextFrame),
      });
    }

    const preserveTimelineRowView = timelineFrameMatchesRowView(nextFrame, currentStateFrame);
    replaceLayerFrames(layerId, nextFrames, { preserveTimelineRowView });
    if (layerId === activeLayerIdRef.current) {
      timelineFramesRef.current = nextFrames;
    }
    commitCurrentHistoryState({
      assumeChanged: true,
      owner:
        useLocalDrawingHistory && localDrawingContext
          ? {
              kind: "local-drawing",
              contextKey: localDrawingContext.key,
              layerId,
              viewFrameId: localDrawingContext.viewFrameId,
              targetFrameId: currentStateFrame.id,
              target: "bitmap",
            }
          : undefined,
    });

    return true;
  }, [
    commitCurrentHistoryState,
    pushLocalDrawingHistoryEntry,
    recordUndoSnapshot,
    replaceLayerFrames,
    resolveLocalDrawingHistoryContext,
  ]);

  // (Dec 3 night, row 15) the words he typed on one frame are shown on frames from..to of this layer (0 = the first). A held picture is cut where the words start and end.
  const showWordsOnFrames = useCallback((title: DrawingTextObject, from: number, to: number): boolean => {
    const layerId = activeLayerIdRef.current, at = currentFrameIndexRef.current; if (isTimelinePlayingRef.current) return false;
    saveCurrentFrameSnapshotRef.current?.(at, layerId, { debugCaller: "showWordsOnFrames", forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? false });
    if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
    const total = Math.max(1, ...layersRef.current.map((layer) => layer.timelineFrames.length)), a = Math.max(0, Math.min(from, total - 1)), b = Math.max(a, Math.min(to, total - 1));
    const frames = ensureTimelineLength(getLayerById(layersRef.current, layerId)?.timelineFrames ?? [], b), newId = () => { const id = nextTimelineFrameIdRef.current; nextTimelineFrameIdRef.current += 1; return id; };
    const cut = (f: number) => {
      const frame = frames[f], owner = frame ? resolveStateStartIndex(frames, f) : -1; if (!frame || owner < 0 || owner === f || frame.cellType !== "hold") return;
      const key = `${layerId}:${frame.stateId}`; if (symbolInstancesByCellRef.current[key]?.length || stickByCellRef.current[key]?.figures.length || stickByCellRef.current[key]?.structureGraph.joints.length) return;   // (a held symbol stays one piece)
      const id = newId(), was = frame.stateId, first = frames[owner];
      frames[f] = { ...createTimelineFrame(id, "keyframe", first.cellType === "blank-keyframe" ? "blank-keyframe" : "keyframe", id, { bitmap: resolveTimelineBitmap(frames, f), previewUrl: null }), textObjects: cloneWorkspaceTextObjects(first.textObjects), soundAttachment: frame.soundAttachment };
      for (let k = f + 1; k < frames.length && frames[k].stateId === was && !isFrameStateStart(frames[k]); k += 1) frames[k] = { ...frames[k], stateId: id };
    };
    cut(a); cut(b + 1);
    const words = frames.map((_, f) => resolveTimelineTextObjects(frames, f)), now = words[at]?.find((t) => t.id === title.id) ?? title, after = titleOnFrames(words, at, now, a, b); let changed = false;
    for (let f = 0; f < frames.length; f += 1) {
      if (after[f] === words[f]) continue; const frame = frames[f];
      if (frame.cellType === "empty") { if (!after[f].length) continue; const id = newId(); frames[f] = { ...createTimelineFrame(id, "keyframe", "keyframe", id, { bitmap: null, previewUrl: null }), textObjects: cloneWorkspaceTextObjects(after[f]) }; changed = true; continue; }
      if (resolveStateStartIndex(frames, f) !== f) continue;
      const cellType = frame.cellType === "blank-keyframe" && after[f].length ? "keyframe" : frame.cellType;
      frames[f] = { ...frame, kind: cellType === "tween" ? "tween" : "keyframe", cellType, isBlank: cellType === "blank-keyframe", textObjects: cloneWorkspaceTextObjects(after[f]) }; changed = true;
    }
    if (!changed) return true;
    recordUndoSnapshot(); replaceLayerFrames(layerId, frames); timelineFramesRef.current = frames; commitCurrentHistoryState({ assumeChanged: true }); setSaveState("unsaved");
    return true;
  }, [commitCurrentHistoryState, ensureTimelineLength, recordUndoSnapshot, replaceLayerFrames]);

  const updateFrameSnapshot = useCallback((
    frameIndex: number,
    snapshot: TimelineFrameSnapshot | null,
    layerId = activeLayerIdRef.current,
    options?: { assumeBitmapChanged?: boolean; deferHistory?: boolean },
  ) => {
    const frames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
    const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
    if (stateStartIndex < 0) {
      return adoptSnapshot(snapshot);
    }

    const nextFrames = frames.slice();
    const currentStateFrame = nextFrames[stateStartIndex];
    const didBitmapChange = !snapshotBitmapMatches(currentStateFrame.bitmap, snapshot);
    if (!didBitmapChange && snapshot?.previewUrl === undefined) {
      return { bitmap: currentStateFrame.bitmap, previewUrl: currentStateFrame.previewUrl };
    }
    const localDrawingContext = didBitmapChange ? resolveLocalDrawingHistoryContext(layerId, frameIndex) : null;
    const useLocalDrawingHistory = Boolean(
      !options?.deferHistory &&
      localDrawingContext &&
        localDrawingContext.target === "bitmap" &&
        localDrawingContext.targetFrameId === currentStateFrame.id,
    );
    const hasDirtyPatch = hasSnapshotDirtyPatch(snapshot);
    const patchCoversWholeBitmap =
      hasDirtyPatch &&
      snapshot.dirtyPatchRect.left === 0 &&
      snapshot.dirtyPatchRect.top === 0 &&
      snapshot.dirtyPatchRect.width === snapshot.bitmapWidth &&
      snapshot.dirtyPatchRect.height === snapshot.bitmapHeight;
    const beforePatchBitmap =
      useLocalDrawingHistory && hasDirtyPatch
        ? captureBitmapPatch(currentStateFrame.bitmap, snapshot.dirtyPatchRect, { width: snapshot.bitmapWidth, height: snapshot.bitmapHeight })
        : null;
    if (didBitmapChange && !useLocalDrawingHistory && !options?.deferHistory) {
      recordUndoSnapshot();
    }
    const canMutateCurrentBitmap =
      didBitmapChange &&
      hasDirtyPatch &&
      !patchCoversWholeBitmap &&
      useLocalDrawingHistory &&
      currentStateFrame.bitmap?.width === snapshot.bitmapWidth &&
      currentStateFrame.bitmap?.height === snapshot.bitmapHeight &&
      !getRasterReferenceSize(currentStateFrame.bitmap) && !isFramePicturePacked(currentStateFrame.bitmap) &&
      ensureDetachedLocalHistoryBitmap(localDrawingContext, currentStateFrame.bitmap);
    if (canMutateCurrentBitmap) {
      invalidateBitmapRenderCaches(currentStateFrame.bitmap);
      primeOpaqueBoundsCacheFromDirtyPatch(currentStateFrame.bitmap, currentStateFrame.bitmap, snapshot);
    }

    const isolatedSnapshot: TimelineFrameSnapshot = {
      bitmap: didBitmapChange
        ? materializeSnapshotBitmap(
            snapshot,
            currentStateFrame.bitmap,
            canMutateCurrentBitmap ? { mutateCurrentBitmap: true } : undefined,
          )
        : currentStateFrame.bitmap,
      previewUrl: snapshot ? snapshot.previewUrl : null,
    };
    if (didBitmapChange && !canMutateCurrentBitmap) {
      primeOpaqueBoundsCacheFromDirtyPatch(isolatedSnapshot.bitmap, currentStateFrame.bitmap, snapshot);
    }
    const tweenSpan = resolveTweenSpan(nextFrames, stateStartIndex);
    const nextPreviewUrl = resolveSnapshotPreviewUrl({
      nextPreviewUrl: isolatedSnapshot.previewUrl,
      existingPreviewUrl: currentStateFrame.previewUrl,
      didBitmapChange,
    });
    const nextCellType =
      currentStateFrame.cellType === "blank-keyframe" && isolatedSnapshot.bitmap ? "keyframe" : currentStateFrame.cellType;
    const nextKind = nextCellType === "tween" ? "tween" : "keyframe";
    const persistedStateFrame: WorkspaceTimelineFrame = {
      ...nextFrames[stateStartIndex],
      kind: nextKind,
      cellType: nextCellType,
      isBlank: nextCellType === "blank-keyframe",
      bitmap: isolatedSnapshot.bitmap,
      previewUrl: nextPreviewUrl,
      motionTween: tweenSpan ? nextFrames[stateStartIndex].motionTween : null,
    };
    nextFrames[stateStartIndex] = persistedStateFrame;

    const nextMotionTweenResult = tweenSpan
      ? buildMotionTweenFromStartSnapshot(persistedStateFrame.bitmap, currentStateFrame.motionTween)
      : null;
    const nextMotionTween =
      tweenSpan && nextMotionTweenResult?.status === "success"
        ? nextMotionTweenResult.motionTween
        : null;
    const nextHasTweenEndpoint = tweenSpan
      ? Boolean(persistedStateFrame.tweenEndBitmap && hasCompleteMotionTweenData(nextMotionTween))
      : Boolean(persistedStateFrame.hasTweenEndpoint);

    if (tweenSpan) {
      nextFrames[stateStartIndex] = {
        ...persistedStateFrame,
        hasTweenEndpoint: nextHasTweenEndpoint,
        motionTween: nextMotionTween,
      };
    }

    const ownerValidity = tweenSpan ? classifyMotionTweenOwnerValidity(nextFrames, stateStartIndex) : null;

    if (tweenSpan && nextMotionTweenResult?.status === "invalid") {
      motionTweenWarn("updateFrameSnapshot:motion-derivation-invalid", {
        layerId,
        frameIndex,
        stateStartIndex,
        stateId: currentStateFrame.stateId,
        bitmap: summarizeBitmapForMotionTweenDebug(persistedStateFrame.bitmap),
        reason: nextMotionTweenResult.reason,
        hasSavedEndBitmap: Boolean(persistedStateFrame.tweenEndBitmap),
        hasTweenEndpoint: nextHasTweenEndpoint,
        ownerValidityReason: ownerValidity?.reason ?? null,
        ownerValidity: ownerValidity?.debugMeta ?? null,
        ...nextMotionTweenResult.debugMeta,
      });
    }

    if (ENABLE_MOTION_TWEEN_DEBUG) {
      motionTweenDebug("updateFrameSnapshot", {
        layerId,
        frameIndex,
        stateStartIndex,
        stateId: currentStateFrame.stateId,
        bitmap: summarizeBitmapForMotionTweenDebug(persistedStateFrame.bitmap),
        previewUrlPreserved: isolatedSnapshot.previewUrl === undefined,
        previewUrlExists: Boolean(nextPreviewUrl),
        hasSavedEndBitmap: Boolean(persistedStateFrame.tweenEndBitmap),
        hasTweenEndpoint: nextHasTweenEndpoint,
        ownerValidityReason: ownerValidity?.reason ?? null,
        ownerValidity: ownerValidity?.debugMeta ?? null,
        motionTweenResult: nextMotionTweenResult?.status ?? "not_applicable",
        motionTween: summarizeMotionTweenForDebug(nextMotionTween),
      });
    }

    const finalPersistedFrame = nextFrames[stateStartIndex] ?? persistedStateFrame;
    if (useLocalDrawingHistory && localDrawingContext) {
      pushLocalDrawingHistoryEntry(
        createLocalDrawingHistoryEntry({
          context: localDrawingContext,
          currentFrame: currentStateFrame,
          nextFrame: finalPersistedFrame,
          snapshot,
          beforePatchBitmapOverride: beforePatchBitmap,
        }),
      );
    }

    const preserveTimelineRowView = timelineFrameMatchesRowView(finalPersistedFrame, currentStateFrame);
    replaceLayerFrames(layerId, nextFrames, { preserveTimelineRowView });
    if (layerId === activeLayerIdRef.current) {
      timelineFramesRef.current = nextFrames;
    }
    if (didBitmapChange && !options?.deferHistory) {
      commitCurrentHistoryState({
        assumeChanged: true,
        owner:
          useLocalDrawingHistory && localDrawingContext
            ? {
                kind: "local-drawing",
                contextKey: localDrawingContext.key,
                layerId,
                viewFrameId: localDrawingContext.viewFrameId,
                targetFrameId: currentStateFrame.id,
                target: "bitmap",
              }
            : undefined,
      });
    }
    return {
      bitmap: persistedStateFrame.bitmap,
      previewUrl: nextPreviewUrl,
    };
  }, [
    commitCurrentHistoryState,
    ensureDetachedLocalHistoryBitmap,
    pushLocalDrawingHistoryEntry,
    recordUndoSnapshot,
    replaceLayerFrames,
    resolveLocalDrawingHistoryContext,
  ]);

  const updateTweenEndSnapshot = useCallback((
    frameIndex: number,
    snapshot: TimelineFrameSnapshot | null,
    layerId = activeLayerIdRef.current,
    options?: { assumeBitmapChanged?: boolean; deferHistory?: boolean },
  ) => {
    const frames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
    const tweenSpan = resolveTweenSpan(frames, frameIndex);
    if (!tweenSpan) {
      motionTweenWarn("updateTweenEndSnapshot:missing-tween-span", {
        layerId,
        frameIndex,
      });
      return adoptSnapshot(snapshot);
    }

    const nextFrames = frames.slice();
    const ownerFrame = nextFrames[tweenSpan.ownerIndex];
    const didBitmapChange = !snapshotBitmapMatches(ownerFrame?.tweenEndBitmap ?? null, snapshot);
    if (!didBitmapChange && snapshot?.previewUrl === undefined) {
      return { bitmap: ownerFrame?.tweenEndBitmap ?? null, previewUrl: ownerFrame?.tweenEndPreviewUrl ?? null };
    }
    const localDrawingContext = didBitmapChange ? resolveLocalDrawingHistoryContext(layerId, frameIndex) : null;
    const useLocalDrawingHistory = Boolean(
      !options?.deferHistory &&
      localDrawingContext &&
        ownerFrame &&
        localDrawingContext.target === "tweenEndBitmap" &&
        localDrawingContext.targetFrameId === ownerFrame.id,
    );
    const hasDirtyPatch = hasSnapshotDirtyPatch(snapshot);
    const patchCoversWholeBitmap =
      hasDirtyPatch &&
      snapshot.dirtyPatchRect.left === 0 &&
      snapshot.dirtyPatchRect.top === 0 &&
      snapshot.dirtyPatchRect.width === snapshot.bitmapWidth &&
      snapshot.dirtyPatchRect.height === snapshot.bitmapHeight;
    const beforePatchBitmap =
      useLocalDrawingHistory && hasDirtyPatch
        ? captureBitmapPatch(ownerFrame?.tweenEndBitmap ?? null, snapshot.dirtyPatchRect, { width: snapshot.bitmapWidth, height: snapshot.bitmapHeight })
        : null;
    if (didBitmapChange && !useLocalDrawingHistory && !options?.deferHistory) {
      recordUndoSnapshot();
    }
    const canMutateCurrentBitmap =
      didBitmapChange &&
      hasDirtyPatch &&
      !patchCoversWholeBitmap &&
      useLocalDrawingHistory &&
      ownerFrame?.tweenEndBitmap?.width === snapshot.bitmapWidth &&
      ownerFrame?.tweenEndBitmap?.height === snapshot.bitmapHeight &&
      !getRasterReferenceSize(ownerFrame?.tweenEndBitmap) && !isFramePicturePacked(ownerFrame?.tweenEndBitmap) &&
      ensureDetachedLocalHistoryBitmap(localDrawingContext, ownerFrame?.tweenEndBitmap ?? null);
    if (canMutateCurrentBitmap) {
      invalidateBitmapRenderCaches(ownerFrame?.tweenEndBitmap ?? null);
      primeOpaqueBoundsCacheFromDirtyPatch(ownerFrame?.tweenEndBitmap ?? null, ownerFrame?.tweenEndBitmap ?? null, snapshot);
    }

    const isolatedSnapshot: TimelineFrameSnapshot = {
      bitmap: didBitmapChange
        ? materializeSnapshotBitmap(
            snapshot,
            ownerFrame?.tweenEndBitmap ?? null,
            canMutateCurrentBitmap ? { mutateCurrentBitmap: true } : undefined,
          )
        : (ownerFrame?.tweenEndBitmap ?? null),
      previewUrl: snapshot ? snapshot.previewUrl : null,
    };
    if (didBitmapChange && !canMutateCurrentBitmap) {
      primeOpaqueBoundsCacheFromDirtyPatch(isolatedSnapshot.bitmap, ownerFrame?.tweenEndBitmap ?? null, snapshot);
    }
    const nextPreviewUrl = resolveSnapshotPreviewUrl({
      nextPreviewUrl: isolatedSnapshot.previewUrl,
      existingPreviewUrl: ownerFrame?.tweenEndPreviewUrl ?? null,
      didBitmapChange,
    });
    const persistedOwnerFrame: WorkspaceTimelineFrame = {
      ...nextFrames[tweenSpan.ownerIndex],
      hasTweenEndpoint: false,
      tweenEndBitmap: isolatedSnapshot.bitmap,
      tweenEndPreviewUrl: nextPreviewUrl,
    };
    nextFrames[tweenSpan.ownerIndex] = persistedOwnerFrame;

    const nextMotionTweenResult = buildMotionTweenFromEndpointSnapshots(
      persistedOwnerFrame.bitmap,
      persistedOwnerFrame.tweenEndBitmap,
      ownerFrame?.motionTween ?? null,
    );

    let nextMotionTween: MotionTweenData | null = null;
    if (nextMotionTweenResult.status === "success" || nextMotionTweenResult.status === "clear") {
      nextMotionTween = nextMotionTweenResult.motionTween ?? null;
    } else {
      const startMotionTweenResult = buildMotionTweenFromStartSnapshot(
        persistedOwnerFrame.bitmap,
        ownerFrame?.motionTween ?? null,
      );
      nextMotionTween = startMotionTweenResult.status === "success"
        ? {
            ...startMotionTweenResult.motionTween,
            endOrigin: null,
          }
        : null;
      motionTweenWarn("updateTweenEndSnapshot:motion-derivation-invalid", {
        layerId,
        frameIndex,
        ownerIndex: tweenSpan.ownerIndex,
        stateId: tweenSpan.ownerFrame.stateId,
        hasSavedEndBitmap: Boolean(persistedOwnerFrame.tweenEndBitmap),
        hasTweenEndpoint: false,
        tweenEndBitmap: summarizeBitmapForMotionTweenDebug(persistedOwnerFrame.tweenEndBitmap),
        reason: nextMotionTweenResult.reason,
        ...nextMotionTweenResult.debugMeta,
      });
    }

    const nextHasTweenEndpoint = Boolean(persistedOwnerFrame.tweenEndBitmap && hasCompleteMotionTweenData(nextMotionTween));

    nextFrames[tweenSpan.ownerIndex] = {
      ...persistedOwnerFrame,
      hasTweenEndpoint: nextHasTweenEndpoint,
      motionTween: nextMotionTween,
    };

    const ownerValidity = classifyMotionTweenOwnerValidity(nextFrames, tweenSpan.ownerIndex);

    if (ENABLE_MOTION_TWEEN_DEBUG) {
      motionTweenDebug("updateTweenEndSnapshot", {
        layerId,
        frameIndex,
        ownerIndex: tweenSpan.ownerIndex,
        stateId: tweenSpan.ownerFrame.stateId,
        hasSavedEndBitmap: Boolean(persistedOwnerFrame.tweenEndBitmap),
        hasTweenEndpoint: nextHasTweenEndpoint,
        tweenEndBitmap: summarizeBitmapForMotionTweenDebug(persistedOwnerFrame.tweenEndBitmap),
        previewUrlPreserved: isolatedSnapshot.previewUrl === undefined,
        previewUrlExists: Boolean(nextPreviewUrl),
        ownerValidityReason: ownerValidity.reason,
        ownerValidity: ownerValidity.debugMeta,
        motionTweenResult: nextMotionTweenResult.status,
        motionTween: summarizeMotionTweenForDebug(nextMotionTween),
      });
    }

    const finalPersistedOwnerFrame = nextFrames[tweenSpan.ownerIndex] ?? persistedOwnerFrame;
    if (useLocalDrawingHistory && localDrawingContext && ownerFrame) {
      pushLocalDrawingHistoryEntry(
        createLocalDrawingHistoryEntry({
          context: localDrawingContext,
          currentFrame: ownerFrame,
          nextFrame: finalPersistedOwnerFrame,
          snapshot,
          beforePatchBitmapOverride: beforePatchBitmap,
        }),
      );
    }

    const preserveTimelineRowView = timelineFrameMatchesRowView(finalPersistedOwnerFrame, ownerFrame);
    replaceLayerFrames(layerId, nextFrames, { preserveTimelineRowView });
    if (layerId === activeLayerIdRef.current) {
      timelineFramesRef.current = nextFrames;
    }
    if (didBitmapChange && !options?.deferHistory) {
      commitCurrentHistoryState({
        assumeChanged: true,
        owner:
          useLocalDrawingHistory &&
          localDrawingContext &&
          ownerFrame
            ? {
                kind: "local-drawing",
                contextKey: localDrawingContext.key,
                layerId,
                viewFrameId: localDrawingContext.viewFrameId,
                targetFrameId: ownerFrame.id,
                target: "tweenEndBitmap",
              }
            : undefined,
      });
    }
    return {
      bitmap: persistedOwnerFrame.tweenEndBitmap,
      previewUrl: nextPreviewUrl,
    };
  }, [
    commitCurrentHistoryState,
    ensureDetachedLocalHistoryBitmap,
    pushLocalDrawingHistoryEntry,
    recordUndoSnapshot,
    replaceLayerFrames,
    resolveLocalDrawingHistoryContext,
  ]);

  const persistSnapshotAtomically = useCallback((
    snapshot: TimelineFrameSnapshot & { captureVersion?: number },
    currentBitmap: ImageData | null,
    persist: () => TimelineFrameSnapshot,
  ): TimelineFrameSnapshot | null => {
    const previous = {
      layers: layersRef.current, frames: timelineFramesRef.current,
      history: historyEntriesRef.current, historyIndex: currentHistoryIndexRef.current,
      localHistory: new Map(localDrawingHistoryRef.current), stamp: historyWorkspaceStampRef.current,
      rowSource: timelineRowLayersSourceRef.current,
      coverage: getBitmapPaintCoverage(currentBitmap),
    };
    // Incremental commits may update a detached bitmap in place. Preserve only
    // those pixels before any history or document mutation can occur.
    let rollbackPatch: ImageData | null = null;
    try {
      if (
        currentBitmap &&
        hasSnapshotDirtyPatch(snapshot) &&
        !getRasterReferenceSize(currentBitmap) && !isFramePicturePacked(currentBitmap) &&
        currentBitmap.width === snapshot.bitmapWidth &&
        currentBitmap.height === snapshot.bitmapHeight
      ) rollbackPatch = captureBitmapPatch(currentBitmap, snapshot.dirtyPatchRect, { width: snapshot.bitmapWidth, height: snapshot.bitmapHeight });
      const persisted = persist();
      drawingCanvasRef.current?.markAuthoringChangesCommitted(persisted.bitmap, snapshot.captureVersion ?? null);
      return persisted;
    } catch {
      if (currentBitmap && rollbackPatch && hasSnapshotDirtyPatch(snapshot)) {
        const { left, top } = snapshot.dirtyPatchRect;
        for (let y = 0; y < rollbackPatch.height; y++) {
          currentBitmap.data.set(rollbackPatch.data.subarray(y * rollbackPatch.width * 4, (y + 1) * rollbackPatch.width * 4), ((top + y) * currentBitmap.width + left) * 4);
        }
        attachBitmapPaintCoverage(currentBitmap, previous.coverage);
        invalidateBitmapRenderCaches(currentBitmap);
        bitmapOpaqueBoundsCache.delete(currentBitmap);
      }
      layersRef.current = previous.layers;
      timelineFramesRef.current = previous.frames;
      historyEntriesRef.current = previous.history;
      currentHistoryIndexRef.current = previous.historyIndex;
      localDrawingHistoryRef.current = previous.localHistory;
      historyWorkspaceStampRef.current = previous.stamp;
      timelineRowLayersSourceRef.current = previous.rowSource;
      startTransition(() => setLayers(previous.layers));
      // A full-canvas mutation happens before this coordinator is called. If
      // persistence/history publication fails, restoring refs alone leaves the
      // destructive transient pixels live, and the queued pointer-up autosave
      // can publish them on retry. Cancel all transient owners and repaint the
      // exact last-good bitmap before clearing the pending authoring marker.
      drawingCanvasRef.current?.clearTransientEditingState();
      restoreBitmapToCanvas(currentBitmap);
      syncHistoryAvailability();
      setSaveState("failed");
      return null;
    }
  }, [restoreBitmapToCanvas, syncHistoryAvailability]);

  const saveCurrentFrameSnapshot = useCallback(
    (
      frameIndex = currentFrameIndexRef.current,
      layerId = activeLayerIdRef.current,
      options?: { captureOptions?: DrawingCanvasSnapshotOptions; debugCaller?: string; forceCapture?: boolean; deferHistory?: boolean },
    ) => {
      // A context change cancels a draft before any readback can publish it.
      drawingCanvasRef.current?.cancelPendingAuthoringGesture(options?.debugCaller ?? "snapshot");
      if (layerId !== activeLayerIdRef.current || frameIndex !== currentFrameIndexRef.current) return null;
      const frames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
      const forceCapture = options?.forceCapture === true;
      const hasPendingAuthoringChanges =
        layerId === activeLayerIdRef.current
          ? (drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true)
          : true;
      const includePreviewUrl = options?.captureOptions?.includePreviewUrl ?? false;
      const captureOptions: DrawingCanvasSnapshotOptions = {
        ...options?.captureOptions,
        includePreviewUrl,
        preferIncrementalBitmapCapture: options?.captureOptions?.preferIncrementalBitmapCapture ?? !includePreviewUrl,
      };

      if (!forceCapture && !hasPendingAuthoringChanges) {
        return null;
      }

      const captureForExtent = (current: ImageData | null) => {
        try {
          const captured = captureCanvasSnapshot(captureOptions);
          return captured ? normalizeCapturedSnapshotExtent(captured, current) : null;
        } catch {
          setSaveState("failed");
          return null;
        }
      };

      const assumeBitmapChanged = layerId === activeLayerIdRef.current && hasPendingAuthoringChanges;

      const currentFrame = frames[frameIndex];
      if (currentFrame?.cellType === "tween") {
        const tweenEditContext = resolveTweenEditContext(frames, frameIndex, layerId);
        const snapshot = captureForExtent(resolveTimelineSnapshot(frames, frameIndex, { tweenEditContext }).bitmap);
        motionTweenDebug("saveCurrentFrameSnapshot:tween-attempt", {
          layerId,
          frameIndex,
          debugCaller: options?.debugCaller ?? "unknown",
          currentCellType: currentFrame.cellType,
          tweenEditContext,
          stateStartIndex: resolveStateStartIndex(frames, frameIndex),
          includePreviewUrl: captureOptions.includePreviewUrl !== false,
          capturedSnapshot: summarizeBitmapForMotionTweenDebug(snapshot?.bitmap ?? null),
        });
        if (!snapshot) {
          motionTweenWarn("saveCurrentFrameSnapshot:tween-no-snapshot", {
            layerId,
            frameIndex,
            tweenEditContext,
          });
          return null;
        }

        const stateStartIndex = resolveStateStartIndex(frames, frameIndex);
        const resolvedSnapshot = resolveTimelineSnapshot(frames, frameIndex, { tweenEditContext });
        const areBitmapsEqual = assumeBitmapChanged ? false : snapshotBitmapMatches(resolvedSnapshot.bitmap, snapshot);
        const editSide = resolveTweenEditSide(frames, frameIndex, tweenEditContext);
        motionTweenDebug("saveCurrentFrameSnapshot:tween-compare", {
          layerId,
          frameIndex,
          tweenEditContext,
          stateStartIndex,
          editSide,
          capturedSnapshot: summarizeBitmapForMotionTweenDebug(snapshot.bitmap),
          resolvedSnapshot: summarizeBitmapForMotionTweenDebug(resolvedSnapshot.bitmap),
          bitmapsEqual: areBitmapsEqual,
        });
        if (!editSide) {
          motionTweenError("saveCurrentFrameSnapshot:missing-edit-context", {
            layerId,
            frameIndex,
            tweenEditContext,
            stateStartIndex,
            currentFrame,
          });
          return null;
        }
        if (!areBitmapsEqual) {
          if (editSide === "start") {
            motionTweenDebug("saveCurrentFrameSnapshot:tween-route", {
              layerId,
              frameIndex,
              chosenPath: "updateFrameSnapshot",
              editSide,
              stateStartIndex,
            });
            return persistSnapshotAtomically(snapshot, resolvedSnapshot.bitmap, () => updateFrameSnapshot(frameIndex, snapshot, layerId, {
              assumeBitmapChanged,
              deferHistory: options?.deferHistory,
            }));
          }

          motionTweenDebug("saveCurrentFrameSnapshot:tween-route", {
            layerId,
            frameIndex,
            chosenPath: "updateTweenEndSnapshot",
            editSide,
            stateStartIndex,
          });
          return persistSnapshotAtomically(snapshot, resolvedSnapshot.bitmap, () => updateTweenEndSnapshot(frameIndex, snapshot, layerId, {
            assumeBitmapChanged,
            deferHistory: options?.deferHistory,
          }));
        }

        motionTweenDebug("saveCurrentFrameSnapshot:tween-no-change", {
          layerId,
          frameIndex,
          tweenEditContext,
        });
        if (layerId === activeLayerIdRef.current) {
          drawingCanvasRef.current?.markAuthoringChangesCommitted(
            resolvedSnapshot.bitmap,
            snapshot.captureVersion ?? null,
          );
        }
        return null;
      }

      if (!canPersistFrameSnapshot(frames, frameIndex)) {
        return null;
      }

      const snapshot = captureForExtent(resolveTimelineSnapshot(frames, frameIndex).bitmap);
      if (!snapshot) return null;
      return persistSnapshotAtomically(snapshot, resolveTimelineSnapshot(frames, frameIndex).bitmap, () => updateFrameSnapshot(frameIndex, snapshot, layerId, {
        assumeBitmapChanged,
        deferHistory: options?.deferHistory,
      }));
    },
    [captureCanvasSnapshot, persistSnapshotAtomically, updateFrameSnapshot, updateTweenEndSnapshot],
  );
  saveCurrentFrameSnapshotRef.current = saveCurrentFrameSnapshot;

  const commitCanvasAuthoringAction = useCallback((reason: CanvasAuthoringActionReason, command?: RasterGestureCommandV2) => {
    const manualCommandId = reason === "stroke" && command?.erase ? "eraser" : CANVAS_MANUAL_COMMANDS[reason];
    requireManualEditorCommand(manualCommandId, "DrawingWorkspace.commitCanvasAuthoringAction");
    if (isTimelinePlayingRef.current || isApplyingHistoryRef.current) {
      return false;
    }

    if (!drawingCanvasRef.current?.hasPendingAuthoringChanges()) {
      return false;
    }
    noteEditorAction(reason, currentFrameIndexRef.current, activeLayerIdRef.current);   // (Nov 29) the stuck watcher hears what he did (stuckWatch.ts); it changes nothing here

    // Nov 12 (Arthur: "That stroke didn't stick... I can draw whatever I want"): what you see is what gets kept.
    // The exact stroke check only picks the fast path (save just the stroke's tiles). When it disagrees with the
    // stored frame (AI-made frames, tween frames, loaded projects), the stroke is never thrown away: the whole
    // canvas, exactly as it is on screen, is saved instead.
    const strokeMatchesFrame = reason !== "stroke" || Boolean(command && validateRasterGestureCommand(command, {
      ...drawingCanvasRef.current.getAuthoringSnapshotIdentity(),
      bitmap: resolveTimelineSnapshot(timelineFramesRef.current, currentFrameIndexRef.current).bitmap,
    }));

    const currentFrame = timelineFramesRef.current[currentFrameIndexRef.current] ?? null;
    if (!currentFrame || currentFrame.cellType === "empty") {
      // SPEC-0020 Phase 4 (Arthur): drawing where there is no frame used to throw the drawing away. Now it
      // makes a blank keyframe right after the previous frame (or the first frame when there is none) and the
      // drawing lands there. The no-gaps rule in applyTimelineFrameInsertion picks the spot. The drawing is
      // read from the canvas first, while the canvas still belongs to the cell it was drawn on.
      const layerId = activeLayerIdRef.current;
      const requestedIndex = currentFrameIndexRef.current;
      const captured = captureCanvasSnapshot({ includePreviewUrl: false, preferIncrementalBitmapCapture: false });
      if (!captured || !captured.bitmap) {
        setSaveState("failed");
        return false;
      }
      const existingFrames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? timelineFramesRef.current;
      const insertionResult = applyTimelineFrameInsertion(existingFrames, "keyframe", requestedIndex,
        { bitmap: null, previewUrl: null }, {
          blank: true,
          nextTimelineFrameId: nextTimelineFrameIdRef.current,
          sourceTextObjects: EMPTY_DRAWING_TEXT_OBJECTS,
        });
      const nextIndex = insertionResult.nextIndex;
      if (insertionResult.frames[nextIndex]?.cellType !== "blank-keyframe") return false;
      nextTimelineFrameIdRef.current = insertionResult.nextTimelineFrameId;
      replaceLayerFrames(layerId, insertionResult.frames);
      rebaseHistoryAfterFrameInsertion(layerId, "keyframe", requestedIndex, {
        blank: true,
        nextActiveLayerId: layerId,
        nextCurrentFrameIndex: nextIndex,
        nextSelectedTimelineIndex: nextIndex,
        nextTimelineFrameId: insertionResult.nextTimelineFrameId,
      });
      currentFrameIndexRef.current = nextIndex;
      setCurrentFrameIndex(nextIndex);
      selectedTimelineIndexRef.current = nextIndex;
      setSelectedTimelineIndex(nextIndex);
      updateHistoryWorkspaceStamp();
      try {
        const snapshot = normalizeCapturedSnapshotExtent(captured, null);
        const persisted = persistSnapshotAtomically(snapshot, null, () => updateFrameSnapshot(nextIndex, snapshot, layerId, {
          assumeBitmapChanged: true,
        }));
        window.requestAnimationFrame(() => {
          renderWorkspaceCanvases(layersRef.current, nextIndex, { activeLayerId: layerId, debugCaller: "auto-blank-keyframe" });
        });
        return Boolean(persisted);
      } catch {
        setSaveState("failed");
        return false;
      }
    }

    try {
      return Boolean(saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
        captureOptions: { includePreviewUrl: false, preferIncrementalBitmapCapture: strokeMatchesFrame },
        debugCaller: `canvas-action:${reason}`,
        forceCapture: true,
      }));
    } catch {
      setSaveState("failed");
      return false;
    }
  }, [applyTimelineFrameInsertion, captureCanvasSnapshot, persistSnapshotAtomically, rebaseHistoryAfterFrameInsertion, renderWorkspaceCanvases, replaceLayerFrames, saveCurrentFrameSnapshot, updateFrameSnapshot, updateHistoryWorkspaceStamp]);

  const activateLayer = useCallback(
    (layerId: string) => {
      requireManualEditorCommand("timeline.layer.activate/v1", "DrawingWorkspace.activateLayer");
      const nextActiveLayer = getLayerById(layersRef.current, layerId);
      if (!nextActiveLayer || nextActiveLayer.id === activeLayerIdRef.current) {
        return;
      }

      if (!isTimelinePlayingRef.current) {
        // Match frame switching: a dropped symbol still waiting for placement belongs to the layer it was dropped on.
        drawingCanvasRef.current?.commitPendingPlacement();
        saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
          debugCaller: "activateLayer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
        if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return;
      }

      activeLayerIdRef.current = nextActiveLayer.id;
      timelineFramesRef.current = nextActiveLayer.timelineFrames;
      setActiveLayerId(nextActiveLayer.id);

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
          playback: isTimelinePlayingRef.current,
          activeLayerId: nextActiveLayer.id,
          debugCaller: "activateLayer",
        });
      });
    },
    [renderWorkspaceCanvases, saveCurrentFrameSnapshot],
  );

  const switchToFrame = useCallback(
    (nextIndex: number) => {
      requireManualEditorCommand("timeline.frame.activate/v1", "DrawingWorkspace.switchToFrame");
      const layers = layersRef.current;
      const frameCount = getGlobalTimelineFrameCount(layers);
      if (!frameCount) return;

      const clampedIndex = Math.max(0, Math.min(nextIndex, frameCount - 1));
      const currentIndex = currentFrameIndexRef.current;
      motionTweenDebug("DrawingWorkspace:switchToFrame:request", {
        requestedNextIndex: nextIndex,
        clampedIndex,
        currentFrameIndexBefore: currentIndex,
        selectedTimelineIndexBefore: selectedTimelineIndexRef.current,
      });
      const resolvedActiveLayer = getLayerById(layers, activeLayerIdRef.current) ?? layers[0] ?? null;
      if (clampedIndex === currentIndex) {
        selectedTimelineIndexRef.current = clampedIndex;
        setSelectedTimelineIndex(clampedIndex);
        motionTweenDebug("switchToFrame:resolved-context", {
          activeLayerId: resolvedActiveLayer?.id ?? null,
          currentFrameIndex: currentIndex,
          selectedTimelineIndex: clampedIndex,
          didSwitchCurrentFrame: false,
          activeTweenEditContext: resolvedActiveLayer
            ? resolveTweenEditContext(resolvedActiveLayer.timelineFrames, clampedIndex, resolvedActiveLayer.id)
            : null,
        });
        return;
      }

      if (!isTimelinePlayingRef.current) {
        // A dropped picture/symbol still waiting to be placed is placed on the frame it was dropped on.
        drawingCanvasRef.current?.commitPendingPlacement();
        saveCurrentFrameSnapshot(currentIndex, activeLayerIdRef.current, {
          debugCaller: "switchToFrame",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
        if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return;
      }

      currentFrameIndexRef.current = clampedIndex;
      setCurrentFrameIndex(clampedIndex);
      selectedTimelineIndexRef.current = clampedIndex;
      setSelectedTimelineIndex(clampedIndex);
      motionTweenDebug("switchToFrame:resolved-context", {
        activeLayerId: resolvedActiveLayer?.id ?? null,
        currentFrameIndex: clampedIndex,
        selectedTimelineIndex: clampedIndex,
        didSwitchCurrentFrame: true,
        activeTweenEditContext: resolvedActiveLayer
          ? resolveTweenEditContext(resolvedActiveLayer.timelineFrames, clampedIndex, resolvedActiveLayer.id)
          : null,
      });

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(layersRef.current, clampedIndex, {
          playback: isTimelinePlayingRef.current,
          activeLayerId: activeLayerIdRef.current,
          debugCaller: "switchToFrame",
        });
      });
    },
    [renderWorkspaceCanvases, saveCurrentFrameSnapshot],
  );

  const advancePlaybackFrames = useCallback(
    (steps: number, options?: { syncUiState?: boolean }) => {
      if (steps <= 0) {
        return { didAdvance: false, shouldStopPlayback: false };
      }

      let nextIndex = currentFrameIndexRef.current;
      let didAdvance = false;
      const visitedFrameIndices: number[] = [];

      for (let step = 0; step < steps; step += 1) {
        const frameCount = getAuthoredPlaybackFrameCountForLayers(layersRef.current);
        if (frameCount <= 1) {
          return { didAdvance, shouldStopPlayback: true };
        }

        nextIndex = nextIndex >= frameCount - 1 ? 0 : nextIndex + 1;
        didAdvance = true;
        visitedFrameIndices.push(nextIndex);
      }

      if (!didAdvance) {
        return { didAdvance: false, shouldStopPlayback: false };
      }

      currentFrameIndexRef.current = nextIndex;
      selectedTimelineIndexRef.current = nextIndex;
      if (options?.syncUiState !== false) {
        startTransition(() => {
          setCurrentFrameIndex(nextIndex);
          setSelectedTimelineIndex(nextIndex);
        });
      }
      renderWorkspaceCanvases(layersRef.current, nextIndex, {
        playback: true,
        activeLayerId: activeLayerIdRef.current,
        debugCaller: "advancePlaybackFrames",
      });
      playAttachedSoundsForFrameIndices(visitedFrameIndices);

      return { didAdvance: true, shouldStopPlayback: false };
    },
    [playAttachedSoundsForFrameIndices, renderWorkspaceCanvases],
  );

  const handlePlayTimeline = useCallback(() => {
    requireManualEditorCommand("playback.start/v1", "DrawingWorkspace.handlePlayTimeline");
    const currentIndex = currentFrameIndexRef.current;
    // A picture or symbol that was dropped but not placed yet is visible on the canvas, so it
    // must be in the playback too: place it first (the same as clicking "Commit Placement").
    drawingCanvasRef.current?.commitPendingPlacement();
    void symbolImageCache.warm(unifiedCatalogsRef.current.symbols);
    saveCurrentFrameSnapshot(currentIndex, activeLayerIdRef.current, {
      debugCaller: "handlePlayTimeline",
      forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
    });
    if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return;
    drawingCanvasRef.current?.clearTransientEditingState();
    playbackReturnStateRef.current = {
      currentFrameIndex: currentIndex,
      selectedTimelineIndex: selectedTimelineIndexRef.current,
      activeLayerId: activeLayerIdRef.current,
    };
    motionTweenDebug("handlePlayTimeline:commit-then-clear", {
      layerId: activeLayerIdRef.current,
      currentFrameIndex: currentIndex,
    });
    const currentLayers = layersRef.current;
    stopTimelinePlaybackAudio();
    void ensureTimelinePlaybackAudioContext();
    const frameCount = getAuthoredPlaybackFrameCountForLayers(currentLayers);
    const clampedIndex = Math.max(0, Math.min(currentIndex, frameCount - 1));

    currentFrameIndexRef.current = clampedIndex;
    setCurrentFrameIndex(clampedIndex);
    selectedTimelineIndexRef.current = clampedIndex;
    setSelectedTimelineIndex(clampedIndex);
    playbackUiSyncAtRef.current = typeof performance !== "undefined" ? performance.now() : Date.now();

    const activeLayerFrames = getLayerById(currentLayers, activeLayerIdRef.current)?.timelineFrames ?? [];
    const activeTweenSpan = resolveTweenSpan(activeLayerFrames, clampedIndex);
    if (activeTweenSpan) {
      motionTweenDebug("handlePlayTimeline:active-tween-before-cache", {
        layerId: activeLayerIdRef.current,
        currentFrameIndex: clampedIndex,
        ownerIndex: activeTweenSpan.ownerIndex,
        stateId: activeTweenSpan.ownerFrame.stateId,
        spanStartIndex: activeTweenSpan.spanStartIndex,
        spanEndIndex: activeTweenSpan.spanEndIndex,
        ownerBitmap: summarizeBitmapForMotionTweenDebug(activeTweenSpan.ownerFrame.bitmap),
        tweenEndBitmap: summarizeBitmapForMotionTweenDebug(activeTweenSpan.ownerFrame.tweenEndBitmap),
        motionTween: summarizeMotionTweenForDebug(activeTweenSpan.ownerFrame.motionTween),
      });
    } else {
      motionTweenDebug("handlePlayTimeline:no-active-tween-span", {
        layerId: activeLayerIdRef.current,
        currentFrameIndex: clampedIndex,
      });
    }

    frozenTweenPlaybackCacheRef.current = buildFrozenTweenPlaybackCache(layersRef.current);
    invalidatePlaybackSurfaceMetrics();
    renderWorkspaceCanvases(layersRef.current, clampedIndex, {
      playback: true,
      activeLayerId: activeLayerIdRef.current,
      debugCaller: "handlePlayTimeline:start-playback",
      allowWhilePlaying: true,
    });
    playAttachedSoundsForFrameIndices([clampedIndex]);

    if (frameCount <= 1) {
      playbackUiSyncAtRef.current = 0;
      setIsTimelinePlaying(false);
      playbackReturnStateRef.current = null;
      stopTimelinePlaybackAudio();
      renderBitmapToPlaybackCanvas(null);
      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(layersRef.current, clampedIndex, {
          activeLayerId: activeLayerIdRef.current,
          debugCaller: "handlePlayTimeline:single-frame",
        });
      });
      return;
    }

    setIsTimelinePlaying(true);
  }, [ensureTimelinePlaybackAudioContext, invalidatePlaybackSurfaceMetrics, playAttachedSoundsForFrameIndices, renderBitmapToPlaybackCanvas, renderWorkspaceCanvases, saveCurrentFrameSnapshot, stopTimelinePlaybackAudio, symbolImageCache]);

  const handlePauseTimeline = useCallback(() => {
    requireManualEditorCommand("playback.pause/v1", "DrawingWorkspace.handlePauseTimeline");
    // Pause stays on the frame that is showing (it used to jump back to where Play started).
    playbackReturnStateRef.current = resolvePausedPlaybackReturnState({
      returnState: playbackReturnStateRef.current,
      shownFrameIndex: currentFrameIndexRef.current,
      activeLayerId: activeLayerIdRef.current,
    });
    frozenTweenPlaybackCacheRef.current = new Map();
    playbackRestorePendingRef.current = true;
    playbackUiSyncAtRef.current = 0;
    stopTimelinePlaybackAudio();
    setIsTimelinePlaying(false);
  }, [stopTimelinePlaybackAudio]);

  const handleTimelineFpsChange = useCallback((nextFps: number) => {
    requireManualEditorCommand("timeline.fps.set/v1", "DrawingWorkspace.handleTimelineFpsChange");
    setTimelineFps(Math.max(1, Math.min(60, nextFps)));
  }, []);

  const handleToggleOnion = useCallback(() => {
    requireManualEditorCommand("timeline.onion.toggle/v1", "DrawingWorkspace.handleToggleOnion");
    setIsOnionEnabled((current) => !current);
  }, []);

  const commitCurrentFrameSnapshotWithoutHistory = useCallback(
    (debugCaller: string) => {
      if (isTimelinePlayingRef.current) {
        return false;
      }

      if (!drawingCanvasRef.current?.hasPendingAuthoringChanges()) {
        drawingCanvasRef.current?.cancelPendingAuthoringGesture(debugCaller);
        return true;
      }

      const previousHistoryApplyState = isApplyingHistoryRef.current;
      isApplyingHistoryRef.current = true;
      try {
        const saved = saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
          captureOptions: { includePreviewUrl: false },
          debugCaller,
          forceCapture: true,
        });
        if (!saved && drawingCanvasRef.current?.hasPendingAuthoringChanges()) {
          setSaveState("failed");
          return false;
        }
        return true;
      } catch {
        setSaveState("failed");
        return false;
      } finally {
        isApplyingHistoryRef.current = previousHistoryApplyState;
      }
    },
    [saveCurrentFrameSnapshot],
  );

  const syncCurrentWorkspaceForHistoryTraversal = useCallback(
    (direction: "undo" | "redo") => {
      if (!commitCurrentFrameSnapshotWithoutHistory(`history:${direction}-commit-current-frame`)) return false;
      const localAvailability = getCurrentLocalDrawingHistoryAvailability();
      const hasLocalHistoryForDirection = direction === "undo" ? localAvailability.canUndo : localAvailability.canRedo;
      if (hasLocalHistoryForDirection) {
        syncHistoryAvailability();
        return false;
      }

      if (localAvailability.blocksGlobalTraversal) {
        syncHistoryAvailability();
        return false;
      }

      if (direction === "undo" && isCurrentWorkspaceStampedLocally()) {
        syncHistoryAvailability();
        return true;
      }

      const currentHistoryIndex = currentHistoryIndexRef.current;
      const currentEntry = currentHistoryIndex >= 0 ? historyEntriesRef.current[currentHistoryIndex] ?? null : null;
      const currentWorkspaceEntry = createHistoryEntryFromWorkspace();

      if (!currentEntry || historyEntriesMatchDocument(currentEntry, currentWorkspaceEntry)) {
        updateHistoryWorkspaceStamp();
        return true;
      }

      if (direction === "redo") {
        commitHistoryEntry(currentWorkspaceEntry, {
          skipCurrentEqualityCheck: true,
          skipFutureEqualityCheck: true,
        });
        updateHistoryWorkspaceStamp();
        syncHistoryAvailability();
        return false;
      }

      commitHistoryEntry(currentWorkspaceEntry, {
        skipFutureEqualityCheck: true,
      });
      updateHistoryWorkspaceStamp();
      return true;
    },
    [
      commitCurrentFrameSnapshotWithoutHistory,
      commitHistoryEntry,
      createHistoryEntryFromWorkspace,
      getCurrentLocalDrawingHistoryAvailability,
      isCurrentWorkspaceStampedLocally,
      syncHistoryAvailability,
      updateHistoryWorkspaceStamp,
    ],
  );

  const createPersistedProjectSnapshot = useCallback((options: { preserveBitmapReferences?: boolean } = {}): DrawingProjectData => {
    const snapshot = {
      version: 1,
      activeTool,
      brushSize,
      eraserSize,
      fillColor,
      timelineFps,
      shapeType,
      activeLayerId: activeLayerIdRef.current,
      currentFrameIndex: currentFrameIndexRef.current,
      selectedTimelineIndex: selectedTimelineIndexRef.current,
      isOnionEnabled,
      layers: layersRef.current.map((layer) => ({
        id: layer.id,
        name: layer.name,
        orderIndex: layer.orderIndex,
        timelineFrames: layer.timelineFrames.map(frame => serializeTimelineFrame(frame, options.preserveBitmapReferences)),
      })),
      nextTimelineFrameId: nextTimelineFrameIdRef.current,
      nextLayerNumber: nextLayerNumberRef.current,
    } satisfies DrawingProjectData;

    return snapshot;
  }, [activeTool, brushSize, eraserSize, fillColor, isOnionEnabled, shapeType, timelineFps]);

  const buildUnifiedProjectSnapshot = useCallback((drawingData: DrawingProjectData): UnifiedAnimationProjectV2 => {
    const base = activeUnifiedProjectRef.current;
    // Ids already in the saved document are handed out by position below. A remembered id that is
    // now one of them (a layer/frame that moved, e.g. after a layer was inserted above it) would be a
    // duplicate and the save would be refused, so such an id is replaced by a new one.
    const baseIds = new Set<string>();
    for (const baseLayer of base.document.layers) {
      baseIds.add(baseLayer.layerId);
      for (const cell of baseLayer.cells) {
        baseIds.add(cell.cellId);
        for (const item of cell.content?.items ?? []) baseIds.add(item.itemId);
      }
    }
    const stableId = (key: string) => {
      const existing = unifiedIdsRef.current.get(key);
      if (existing && !baseIds.has(existing)) return existing;
      const created = crypto.randomUUID(); unifiedIdsRef.current.set(key, created); return created;
    };
    const layers = drawingData.layers.map((layer, orderIndex) => {
      const stateOwners = new Map<number, number>();
      layer.timelineFrames.forEach((frame, index) => { if (frame.cellType !== "empty" && !stateOwners.has(frame.stateId)) stateOwners.set(frame.stateId, index); });
      const baseLayer = base.document.layers[orderIndex];
      const layerId = baseLayer?.layerId ?? stableId(`layer:${layer.id}`);
      const cells: UnifiedCellV2[] = layer.timelineFrames.map((frame, index) => {
        const cellId = baseLayer?.cells[index]?.cellId ?? stableId(`cell:${layer.id}:${frame.id}`);
        if (frame.cellType === "empty") return { cellId, cellType: "empty", ownerCellId: null, content: null };
        const ownerIndex = stateOwners.get(frame.stateId) ?? index;
        const ownerFrame = layer.timelineFrames[ownerIndex];
        const ownerCellId = baseLayer?.cells[ownerIndex]?.cellId ?? stableId(`cell:${layer.id}:${ownerFrame.id}`);
        if (ownerIndex !== index) return { cellId, cellType: frame.cellType === "tween" ? "tween" : "hold", ownerCellId, content: null };
        const items: UnifiedAnimationItemV2[] = [];
        const existingItems = baseLayer?.cells[ownerIndex]?.content?.items ?? [];
        const cropBitmap = (sourceBitmap: typeof frame.bitmap) => {
          if (!sourceBitmap) return null;
          const reference = getRasterReferenceSize(sourceBitmap);
          if (reference) {
            // Compact picture: save it exactly as its full-size version would have been saved.
            const originX = compactOrigin(reference.width, sourceBitmap.width), originY = compactOrigin(reference.height, sourceBitmap.height);
            const coverage = (sourceBitmap as PaintSerializedBitmap).paintCoverage ?? getBitmapPaintCoverage(sourceBitmap);
            const stage = (x: number, y: number) => ({ x: x + originX, y: y + originY, stageWidth: reference.width, stageHeight: reference.height,
              ...(coverage ? { paintCoverage: cropPaintCoverage(coverage, -originX, -originY, reference.width, reference.height)! } : {}) });
            // (Nov 14) A compact picture is never changed in place (an edit replaces it), so its painted box is found once
            // and its pixels are NOT copied out for the save: the same bytes are read from the frame when a save needs them
            // (rasterCropV1.ts). A long AI animation used to be copied whole, and read whole, for every save.
            if (sourceBitmap.data instanceof Uint8ClampedArray) {
              const bounds = stablePaintedBounds(sourceBitmap.data, sourceBitmap.width, sourceBitmap.height);
              return bounds ? rasterCropBitmap({ source: sourceBitmap.data, sourceWidth: sourceBitmap.width, ...bounds }, stage(bounds.left, bounds.top)) : null;
            }
            const crop = cropBitmapRaw(sourceBitmap);
            if (!crop) return null;
            return { ...crop, ...stage(crop.x, crop.y) };
          }
          return cropBitmapRaw(sourceBitmap);
        };
        const cropBitmapRaw = (sourceBitmap: NonNullable<typeof frame.bitmap>) => {
          const sourceData = sourceBitmap.data instanceof Uint8ClampedArray
            ? sourceBitmap.data
            : Uint8ClampedArray.from(sourceBitmap.data);
          // (Nov 14) the same box as before (every pixel with alpha > 0), found without reading every byte of every picture
          const bounds = paintedBounds(sourceData, sourceBitmap.width, sourceBitmap.height);
          if (!bounds) return null;
          if (bounds.left === 0 && bounds.top === 0 && bounds.width === sourceBitmap.width && bounds.height === sourceBitmap.height) {
            return { width: sourceBitmap.width, height: sourceBitmap.height, data: sourceData, x: 0, y: 0, stageWidth: sourceBitmap.width, stageHeight: sourceBitmap.height,
              ...((sourceBitmap as PaintSerializedBitmap).paintCoverage ? { paintCoverage: (sourceBitmap as PaintSerializedBitmap).paintCoverage } : {}) };
          }
          const croppedData = new Uint8ClampedArray(bounds.width * bounds.height * 4);
          for (let row = 0; row < bounds.height; row += 1) {
            const sourceOffset = ((bounds.top + row) * sourceBitmap.width + bounds.left) * 4;
            croppedData.set(sourceData.subarray(sourceOffset, sourceOffset + bounds.width * 4), row * bounds.width * 4);
          }
          return { width: bounds.width, height: bounds.height, data: croppedData, x: bounds.left, y: bounds.top, stageWidth: sourceBitmap.width, stageHeight: sourceBitmap.height,
            ...((sourceBitmap as PaintSerializedBitmap).paintCoverage ? { paintCoverage: (sourceBitmap as PaintSerializedBitmap).paintCoverage } : {}) };
        };
        const bitmap = cropBitmap(frame.bitmap);
        const tweenEndBitmap = cropBitmap(frame.tweenEndBitmap);
        const spriteBitmap = cropBitmap(frame.motionTween?.spriteBitmap ?? null);
        const existingRaster = existingItems.find(item => item.kind === "drawing-raster/v1");
        if (bitmap || tweenEndBitmap || frame.motionTween) {
          items.push({
            itemId: existingRaster?.itemId ?? stableId(`raster:${layer.id}:${frame.stateId}`),
            kind: "drawing-raster/v1",
            strokes: existingRaster?.kind === "drawing-raster/v1" ? structuredClone(existingRaster.strokes) : [],
            shapes: existingRaster?.kind === "drawing-raster/v1" ? structuredClone(existingRaster.shapes) : [],
            bitmap,
            tweenEndBitmap,
            motionTween: frame.motionTween ? { ...structuredClone(frame.motionTween), spriteBitmap } : null,
            sourceTransform: existingRaster?.kind === "drawing-raster/v1" ? structuredClone(existingRaster.sourceTransform ?? null) : null,
          });
        }
        for (const [textIndex, text] of (frame.textObjects ?? []).entries()) items.push({ itemId: existingItems.filter(item => item.kind === "drawing-text/v1")[textIndex]?.itemId ?? stableId(`text:${layer.id}:${frame.stateId}:${text.id}`), kind: "drawing-text/v1", text: text.text, x: text.x, y: text.y, color: text.color, fontSize: text.fontSize, rotation: text.rotation ?? 0, width: text.width, flipX: Boolean(text.flipX), flipY: Boolean(text.flipY), fontFamily: text.fontFamily, bold: text.bold, italic: text.italic, ...((text.world ?? (oldWordsWorld.current || textWorldNow())) ? { world: text.world ?? (oldWordsWorld.current || textWorldNow()) } : {}) });
        items.push(...structuredClone(symbolInstancesByCellRef.current[`${layer.id}:${frame.stateId}`] ?? []));
        const dormantSourceContent = frame.cellType === "blank-keyframe" && items.length === 0
          ? structuredClone(baseLayer?.cells[ownerIndex]?.content?.dormantSourceContent ?? null)
          : null;
        return { cellId, cellType: frame.cellType === "blank-keyframe" && items.length === 0 ? "blank-keyframe" : frame.cellType === "tween" ? "tween" : "keyframe", ownerCellId, content: { items, soundAttachment: structuredClone(frame.soundAttachment ?? null), dormantSourceContent } };
      });
      return { layerId, name: layer.name, orderIndex, visible: true, locked: false, cells };
    });
    const document: UnifiedAnimationDocumentV2 = { ...base.document, fps: drawingData.timelineFps, background: { kind: "solid-color/v1", color: canvasBackgroundColor }, layers, catalogs: structuredClone(unifiedCatalogsRef.current), toolState: { ...base.document.toolState, drawingTool: drawingData.activeTool }, reopenState: { activeLayerId: layers.find((_, index) => drawingData.layers[index]?.id === drawingData.activeLayerId)?.layerId ?? layers[0].layerId, currentFrameIndex: drawingData.currentFrameIndex, onionEnabled: drawingData.isOnionEnabled } };
    // The V2 document is the sole owner of lossless raster bytes. Keep the
    // Drawing compatibility projection structural-only so one bitmap is not
    // stored twice (and counted twice against the project size ceiling).
    const compatibilityDrawingData: DrawingProjectData = {
      ...drawingData,
      layers: drawingData.layers.map(layer => ({
        ...layer,
        timelineFrames: layer.timelineFrames.map(frame => ({
          ...frame,
          bitmap: null,
          tweenEndBitmap: null,
          motionTween: frame.motionTween ? { ...frame.motionTween, spriteBitmap: null } : null,
          soundAttachment: frame.soundAttachment ? { ...frame.soundAttachment, audioDataUrl: null } : null,
          textObjects: structuredClone(frame.textObjects),
        })),
      })),
    };
    // SPEC-0020 Phase 7: remember the eye button (editor-only; the key is left out when nothing is hidden).
    const { editorHiddenLayerIds: _previousHiddenLayerIds, ...baseAuxiliary } = base.auxiliary ?? { drawingAiMemory: null, stickAiCreationLatch: null };
    void _previousHiddenLayerIds;
    const editorHiddenLayerIds = savedHiddenLayerIdsV1(layers.map((layer) => layer.layerId), drawingData.layers.map((layer) => layer.id), hiddenLayerIdsRef.current);
    return { ...base, title: projectTitle, auxiliary: { ...baseAuxiliary, drawingAiMemory: structuredClone(projectAiMemory), stickAiCreationLatch: structuredClone(base.auxiliary?.stickAiCreationLatch ?? null), ...(editorHiddenLayerIds.length > 0 ? { editorHiddenLayerIds } : {}) }, document, compatibility: { ...base.compatibility, drawingData: compatibilityDrawingData, stickByCell: {}, symbolInstancesByCell: structuredClone(symbolInstancesByCellRef.current) } };
  }, [canvasBackgroundColor, projectAiMemory, projectTitle]);

  const armRecoveryDraftWrite = useCallback((delayMs: number) => {
    if (recoveryTimerRef.current !== null) window.clearTimeout(recoveryTimerRef.current);
    recoveryTimerRef.current = window.setTimeout(() => {
      recoveryTimerRef.current = null;
      runRecoveryDraftWriteRef.current();
    }, Math.max(0, delayMs));
  }, []);

  // (Nov 23, Arthur: "I always forget to name it") when an AI animation is on the timeline and the project still has no
  // name, the project is named after what he asked for, and saved like any change. A name he gave is never replaced.
  const projectTitleNowRef = useRef(projectTitle);
  projectTitleNowRef.current = projectTitle;
  const queueRecoveryDraftWriteRef = useRef<() => void>(() => {});
  useEffect(() => {
    const onLanded = (event: Event) => {
      if (!isUnnamedProject(projectTitleNowRef.current)) return;
      const name = aiProjectName((event as CustomEvent<{ ask?: string | null }>).detail?.ask);
      if (!name) return;
      projectTitleNowRef.current = name;
      setProjectTitle(name);
      window.setTimeout(() => queueRecoveryDraftWriteRef.current(), 0);
    };
    window.addEventListener(LANDED_EVENT, onLanded);
    return () => window.removeEventListener(LANDED_EVENT, onLanded);
  }, []);

  const queueRecoveryDraftWrite = useCallback(() => {
    if (!recoveryInitializedRef.current) return;
    recoveryDraftSequenceRef.current += 1;
    recoveryWorkspaceGenerationRef.current += 1;
    recoveryLatestMeaningfulEditAtRef.current = new Date().toISOString();
    recoveryFirstPendingAtRef.current ??= performance.now();
    if (ownerId) {
      accountDirtyRef.current = true;
      lastAccountEditAtRef.current = Date.now();
      accountDirtyHandleRef.current?.setDirty(true);
      if (backgroundSaveTimerRef.current !== null) window.clearTimeout(backgroundSaveTimerRef.current);
      backgroundSaveTimerRef.current = window.setTimeout(() => {
        backgroundSaveTimerRef.current = null;
        runBackgroundSaveRef.current();
      }, 10_000);
    }
    // Arthur (2026-10-27): the account autosave above always runs; the browser-only backup below is off.
    if (!recoveryEnabledRef.current) return;
    setProjectRecoveryState("pending");
    const lastWriteMs = lastRecoveryWriteMsRef.current;
    const remainingMaximumWait = Math.max(0, projectRecoveryMaxWaitFor(lastWriteMs) - (performance.now() - recoveryFirstPendingAtRef.current));
    armRecoveryDraftWrite(Math.min(projectRecoveryDebounceFor(lastWriteMs), remainingMaximumWait));
  }, [armRecoveryDraftWrite, ownerId]);
  queueRecoveryDraftWriteRef.current = queueRecoveryDraftWrite;

  const runRecoveryDraftWrite = useCallback(() => {
    if (!recoveryEnabledRef.current || !recoverySessionIdRef.current) return;
    if (
      saveInFlightRef.current || isTimelinePlayingRef.current ||
      drawingCanvasRef.current?.hasPendingAuthoringChanges() || recoveryWriteInFlightRef.current
    ) {
      armRecoveryDraftWrite(200);
      return;
    }

    // (LAG: the frames' stored preview pictures are made first, a few at a time — then the backup runs, exactly as before.)
    // (Waits for them at most once per backup: if any are still missing after that, the backup makes them itself.)
    if (!recoveryWaitedForPreviewsRef.current && unpreparedStoredPreviewBitmaps(layersRef.current).length > 0) {
      recoveryWaitedForPreviewsRef.current = true;
      void prepareStoredPreviews(() => layersRef.current, () => isTimelinePlayingRef.current).catch(() => undefined).finally(() => armRecoveryDraftWrite(0));
      return;
    }
    recoveryWaitedForPreviewsRef.current = false;
    const writeStartedAt = performance.now();
    const draftSequence = recoveryDraftSequenceRef.current;
    const workspaceGeneration = recoveryWorkspaceGenerationRef.current;
    const ownerSessionId = recoverySessionIdRef.current;
    const workspaceInstanceId = workspaceInstanceIdRef.current;
    const sourceProject = activeUnifiedProject;
    let candidate: UnifiedAnimationProjectV2;
    try {
      candidate = buildUnifiedProjectSnapshot(createPersistedProjectSnapshot({ preserveBitmapReferences: true }));
    } catch {
      setProjectRecoveryState("failed");
      return;
    }

    setProjectRecoveryState("writing");
    const write = writeProjectRecoveryDraftV1({
      candidate,
      sourceProject,
      ownerSessionId,
      workspaceInstanceId,
      draftSequence,
      workspaceGeneration,
      lastMeaningfulEditAt: recoveryLatestMeaningfulEditAtRef.current,
    }, {}, ownerId).then(() => {
      if (!workspaceMountedRef.current || workspaceInstanceIdRef.current !== workspaceInstanceId) return;
      recoveryFirstPendingAtRef.current = null;
      setProjectRecoveryState(recoveryDraftSequenceRef.current === draftSequence ? "current" : "pending");
    }).catch((error: unknown) => {
      if (!workspaceMountedRef.current || workspaceInstanceIdRef.current !== workspaceInstanceId) return;
      if (error instanceof Error && ["recovery_conflict", "recovery_stale_sequence"].includes(error.message)) {
        recoveryEnabledRef.current = false;
        setProjectRecoveryState("blocked");
      } else {
        setProjectRecoveryState("failed");
      }
    }).finally(() => {
      recoveryWriteInFlightRef.current = null;
      lastRecoveryWriteMsRef.current = performance.now() - writeStartedAt;
      if (recoveryEnabledRef.current && recoveryDraftSequenceRef.current > draftSequence) armRecoveryDraftWrite(projectRecoveryDebounceFor(lastRecoveryWriteMsRef.current));
    });
    recoveryWriteInFlightRef.current = write;
  }, [activeUnifiedProject, armRecoveryDraftWrite, buildUnifiedProjectSnapshot, createPersistedProjectSnapshot, ownerId]);
  runRecoveryDraftWriteRef.current = runRecoveryDraftWrite;

  useEffect(() => {
    if (recoveryClaim) return;
    // Arthur (2026-10-27): the work saves itself to the account (autosave), so the browser-only safety backup is off:
    // nothing is written to it and the top bar never shows "Unsaved draft found". Account saving is unchanged.
    recoveryInitializedRef.current = true;
    recoveryEnabledRef.current = false;
    setProjectRecoveryState("idle");
  }, [ownerId, queueRecoveryDraftWrite, recoveryClaim]);

  useEffect(() => {
    if (!recoveryMeaningfulEffectReadyRef.current) {
      recoveryMeaningfulEffectReadyRef.current = true;
      return;
    }
    queueRecoveryDraftWrite();
  }, [canvasBackgroundColor, hiddenLayerIds, layers, queueRecoveryDraftWrite, stickByCell, symbolInstancesByCell, timelineFps, unifiedCatalogs]);

  const clearCoveredRecoveryDraft = useCallback(async (
    candidate: UnifiedAnimationProjectV2,
    workspaceGeneration: number,
    writtenCandidateDigest?: string,
  ) => {
    try {
      if (recoveryWriteInFlightRef.current) await recoveryWriteInFlightRef.current;
      const ownerSessionId = recoverySessionIdRef.current;
      if (!ownerSessionId) return true;
      const candidateDigest = writtenCandidateDigest ?? await digestUnifiedProjectV2(candidate);
      const result = await clearProjectRecoveryDraftV1({
        ownerSessionId,
        workspaceInstanceId: workspaceInstanceIdRef.current,
        workspaceGeneration,
        candidateDigest,
      }, ownerId);
      if (result === "cleared") {
        recoveryFirstPendingAtRef.current = null;
        setProjectRecoveryState("idle");
        return true;
      }
      if (result === "newer-draft") {
        setProjectRecoveryState("pending");
        return false;
      }
      if (result === "not-matched" && recoveryEnabledRef.current) {
        setProjectRecoveryState("pending");
        return false;
      }
      return true;
    } catch {
      setProjectRecoveryState("failed");
      return false;
    }
  }, [ownerId]);

  const publishAndClearCoveredRecoveryDraft = useCallback(async (
    candidate: UnifiedAnimationProjectV2,
    sourceProject: UnifiedAnimationProjectV2,
    workspaceGeneration: number,
    capturedDocumentGeneration: number,
  ) => {
    if (!recoveryEnabledRef.current || !recoverySessionIdRef.current) return false;
    if (documentGenerationRef.current !== capturedDocumentGeneration) return false;
    if (recoveryTimerRef.current !== null) window.clearTimeout(recoveryTimerRef.current);
    recoveryTimerRef.current = null;
    if (recoveryWriteInFlightRef.current) await recoveryWriteInFlightRef.current;
    if (documentGenerationRef.current !== capturedDocumentGeneration) return false;

    const draftSequence = recoveryDraftSequenceRef.current + 1;
    recoveryDraftSequenceRef.current = draftSequence;
    setProjectRecoveryState("writing");
    try {
      const written = await writeProjectRecoveryDraftV1({
        candidate,
        sourceProject,
        ownerSessionId: recoverySessionIdRef.current,
        workspaceInstanceId: workspaceInstanceIdRef.current,
        draftSequence,
        workspaceGeneration,
        lastMeaningfulEditAt: recoveryLatestMeaningfulEditAtRef.current,
      }, {}, ownerId);
      if (documentGenerationRef.current !== capturedDocumentGeneration) {
        setProjectRecoveryState("pending");
        armRecoveryDraftWrite(0);
        return false;
      }
      return await clearCoveredRecoveryDraft(candidate, workspaceGeneration, written.envelope.candidateDigest);
    } catch {
      setProjectRecoveryState("failed");
      return false;
    }
  }, [armRecoveryDraftWrite, clearCoveredRecoveryDraft, ownerId]);

  const handleUndo = useCallback(() => {
    requireManualEditorCommand("history.undo/v1", "DrawingWorkspace.handleUndo");
    if (isTimelinePlayingRef.current || isApplyingHistoryRef.current || !canUndoHistory) {
      return;
    }

    isApplyingHistoryRef.current = true;
    try {
      if (!commitCurrentFrameSnapshotWithoutHistory("history:undo-commit-current-frame")) return;
      const usedLocalHistory = applyLocalDrawingHistoryTraversal("undo");
      if (usedLocalHistory) {
        return;
      }
      if (!syncCurrentWorkspaceForHistoryTraversal("undo")) {
        return;
      }
      const previousHistoryIndex = findRelevantHistoryIndexForCurrentContext("undo");
      const previousEntry = previousHistoryIndex >= 0 ? historyEntriesRef.current[previousHistoryIndex] ?? null : null;
      if (!previousEntry) {
        return;
      }

      if (restoreWorkspaceHistoryEntry(previousEntry, "undo")) {
        currentHistoryIndexRef.current = previousHistoryIndex;
        updateHistoryWorkspaceStamp();
        syncHistoryAvailability();
      }
    } catch {
      setSaveState("failed");
      syncHistoryAvailability();
    } finally {
      // Document refs are already updated. Waiting for the next paint here
      // silently drops quick repeated Undo clicks.
      isApplyingHistoryRef.current = false;
      // (Nov 28) the drawing changed (a stroke taken back): the AI panel looks at the frame again (V1FixBar.tsx). Changes nothing here.
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("diamond:drawing-committed", { detail: { history: "undo" } }));
    }
  }, [
    applyLocalDrawingHistoryTraversal,
    canUndoHistory,
    commitCurrentFrameSnapshotWithoutHistory,
    findRelevantHistoryIndexForCurrentContext,
    restoreWorkspaceHistoryEntry,
    syncCurrentWorkspaceForHistoryTraversal,
    syncHistoryAvailability,
    updateHistoryWorkspaceStamp,
  ]);
  // (Dec 4, Arthur: "change the background colour") Multi-Frame saw paint poured on the EMPTY paper of the AI's picture: that is the
  // background. His paint comes off the frame again and the project's Background Color (the same one the Properties picker sets) takes
  // the colour, on every frame of any clip - nothing has to be followed.
  useEffect(() => {
    const onBackground = (event: Event) => { const d = (event as CustomEvent<{ color?: string; undo?: boolean }>).detail, color = d?.color; if (!color || !/^#[0-9a-f]{6}$/i.test(color)) return; if (d?.undo) handleUndo(); setCanvasBackgroundColor(color.toLowerCase()); setSaveState("unsaved"); };
    window.addEventListener("diamond:background-colour", onBackground);
    return () => window.removeEventListener("diamond:background-colour", onBackground);
  }, [handleUndo]);

  const handleRedo = useCallback(() => {
    requireManualEditorCommand("history.redo/v1", "DrawingWorkspace.handleRedo");
    if (isTimelinePlayingRef.current || isApplyingHistoryRef.current || !canRedoHistory) {
      return;
    }

    isApplyingHistoryRef.current = true;
    try {
      if (!commitCurrentFrameSnapshotWithoutHistory("history:redo-commit-current-frame")) return;
      const usedLocalHistory = applyLocalDrawingHistoryTraversal("redo");
      if (usedLocalHistory) {
        return;
      }
      if (!syncCurrentWorkspaceForHistoryTraversal("redo")) {
        return;
      }
      const nextHistoryIndex = findRelevantHistoryIndexForCurrentContext("redo");
      const nextEntry = historyEntriesRef.current[nextHistoryIndex] ?? null;
      if (!nextEntry) {
        return;
      }

      if (restoreWorkspaceHistoryEntry(nextEntry, "redo")) {
        currentHistoryIndexRef.current = nextHistoryIndex;
        updateHistoryWorkspaceStamp();
        syncHistoryAvailability();
      }
    } catch {
      setSaveState("failed");
      syncHistoryAvailability();
    } finally {
      // Let every intentional Redo click advance one step, even if React has
      // not painted the previous step yet.
      isApplyingHistoryRef.current = false;
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("diamond:drawing-committed", { detail: { history: "redo" } }));   // (as in Undo above)
    }
  }, [
    applyLocalDrawingHistoryTraversal,
    canRedoHistory,
    commitCurrentFrameSnapshotWithoutHistory,
    findRelevantHistoryIndexForCurrentContext,
    restoreWorkspaceHistoryEntry,
    syncCurrentWorkspaceForHistoryTraversal,
    syncHistoryAvailability,
    updateHistoryWorkspaceStamp,
  ]);

  const addLayer = useCallback(() => {
    requireManualEditorCommand("timeline.layer.add/v1", "DrawingWorkspace.addLayer");
    if (!isTimelinePlayingRef.current) {
      saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
        debugCaller: "addLayer",
        forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
      });
      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return;
    }
    // Arthur: New Layer is its own Undo step. Save the "before" step now; the "after" step is saved below.
    recordUndoSnapshot();

    const targetFrameIndex = Math.max(0, currentFrameIndexRef.current);
    const currentActiveLayerId = activeLayerIdRef.current;
    const currentSelectedTimelineIndex = selectedTimelineIndexRef.current;
    const activeLayerIndex = layersRef.current.findIndex((layer) => layer.id === activeLayerIdRef.current);
    const insertIndex = activeLayerIndex >= 0 ? activeLayerIndex + 1 : layersRef.current.length;
    const nextLayerId = `layer-${nextLayerNumberRef.current}`;
    const nextLayerName = `Layer ${nextLayerNumberRef.current}`;
    nextLayerNumberRef.current += 1;

    const nextLayerFrames: WorkspaceTimelineFrame[] = [];
    const keyframeId = nextTimelineFrameIdRef.current;
    nextTimelineFrameIdRef.current += 1;
    nextLayerFrames.push(
      createTimelineFrame(
        keyframeId,
        "keyframe",
        "blank-keyframe",
        keyframeId,
        { bitmap: null, previewUrl: null },
      ),
    );
    const nextLayers = normalizeLayerOrder([
      ...layersRef.current.slice(0, insertIndex),
      {
        id: nextLayerId,
        name: nextLayerName,
        orderIndex: insertIndex,
        timelineFrames: nextLayerFrames,
      },
      ...layersRef.current.slice(insertIndex),
    ]);

    layersRef.current = nextLayers;
    setLayers(nextLayers);
    const currentActiveLayer = getLayerById(nextLayers, currentActiveLayerId) ?? nextLayers[0] ?? null;
    if (currentActiveLayer) {
      activeLayerIdRef.current = currentActiveLayer.id;
      timelineFramesRef.current = currentActiveLayer.timelineFrames;
      setActiveLayerId(currentActiveLayer.id);
    }
    selectedTimelineIndexRef.current = currentSelectedTimelineIndex;
    setSelectedTimelineIndex(currentSelectedTimelineIndex);
    try {
      commitCurrentHistoryState({ assumeChanged: true });
    } catch (error) {
      console.warn("[add-layer] history update failed", error);
    }

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(nextLayers, targetFrameIndex, {
          activeLayerId: currentActiveLayer?.id ?? currentActiveLayerId,
          debugCaller: "addLayer",
        });
      });
  }, [
    commitCurrentHistoryState,
    recordUndoSnapshot,
    renderWorkspaceCanvases,
    saveCurrentFrameSnapshot,
  ]);

  // SPEC-0020 Phase 4 (Arthur): Delete Layer always deletes the layer that was right-clicked — big or small.
  // Before, it quietly gave up when saving the current picture of a big layer failed, and it could delete the
  // wrong layer when switching to the right-clicked one was refused. The deleted layer's unsaved strokes no
  // longer block the delete; Undo brings the layer back.
  // The browser's own confirm()/alert() pop-ups are blocked in some windows (e.g. the Claude app's browser pane,
  // where confirm() answers "Cancel" at once) — that was why Delete Layer did nothing. The editor uses its own
  // confirm box instead.
  const [layerDeleteRequest, setLayerDeleteRequest] = useState<{ layerId: string; name: string; isOnlyLayer: boolean } | null>(null);
  const [layerDeleteNotice, setLayerDeleteNotice] = useState<string | null>(null);
  const toggleLayerVisibility = useCallback((layerId: string) => {
    const next = hiddenLayerIdsRef.current.includes(layerId)
      ? hiddenLayerIdsRef.current.filter((id) => id !== layerId)
      : [...hiddenLayerIdsRef.current, layerId];
    hiddenLayerIdsRef.current = next;
    setHiddenLayerIds(next);
    window.requestAnimationFrame(() => {
      if (isTimelinePlayingRef.current) return;
      renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, { debugCaller: "toggleLayerVisibility" });
    });
  }, [renderWorkspaceCanvases]);

  const deleteActiveLayer = useCallback((layerId?: string) => {
    const currentLayers = layersRef.current;
    const targetLayerId = layerId && currentLayers.some((layer) => layer.id === layerId) ? layerId : activeLayerIdRef.current;
    const target = currentLayers.find((layer) => layer.id === targetLayerId);
    if (!target) return;
    setLayerDeleteNotice(null);
    setLayerDeleteRequest({ layerId: target.id, name: target.name, isOnlyLayer: currentLayers.length <= 1 });
  }, []);

  const performLayerDelete = useCallback((layerId: string) => {
    requireManualEditorCommand("delete-layer", "DrawingWorkspace.deleteActiveLayer");
    const initialLayers = layersRef.current;
    const deletedLayerId = layerId;
    if (!initialLayers.some((layer) => layer.id === deletedLayerId)) {
      return;
    }
    const isOnlyLayer = initialLayers.length <= 1;
    // A project always has at least one layer: deleting the only one swaps in a fresh empty layer first.
    if (isOnlyLayer) {
      addLayer();
      if (layersRef.current.length <= 1) return;
    }

    if (!isTimelinePlayingRef.current) {
      // Keep the active layer's newest strokes (they belong in Undo, or stay on the layer that remains).
      try {
        saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
          debugCaller: "deleteActiveLayer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      } catch (error) {
        console.warn("[delete-layer] saving the current frame before deleting failed", error);
      }
      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) {
        if (activeLayerIdRef.current !== deletedLayerId) {
          // The unsaved strokes belong to a layer that stays: never throw them away.
          setLayerDeleteNotice("Your latest drawing couldn't be saved yet, so the layer wasn't deleted. Try again in a moment.");
          return;
        }
        // The unsaved strokes are on the layer being deleted, so they go with it.
        drawingCanvasRef.current?.cancelPendingAuthoringGesture("delete-layer");
        drawingCanvasRef.current?.markAuthoringChangesCommitted();
      }
    }

    const latestLayers = layersRef.current;
    const deletedIndex = latestLayers.findIndex((layer) => layer.id === deletedLayerId);
    if (latestLayers.length <= 1 || deletedIndex < 0) {
      return;
    }

    const nextLayers = normalizeLayerOrder(latestLayers.filter((_, index) => index !== deletedIndex));
    const keepsActive = activeLayerIdRef.current !== deletedLayerId && nextLayers.some((layer) => layer.id === activeLayerIdRef.current);
    const nextActiveLayer = (keepsActive ? nextLayers.find((layer) => layer.id === activeLayerIdRef.current) : null)
      ?? nextLayers[Math.min(deletedIndex, nextLayers.length - 1)] ?? nextLayers[0];
    if (!nextActiveLayer) {
      return;
    }

    if (!authorizeDestructiveCommand({ commandId: "delete-layer", targetIds: [deletedLayerId],
      availableTargetIds: latestLayers.map(layer => layer.id), confirmed: true, remainingCount: nextLayers.length }).allowed) return;
    try {
      recordUndoSnapshot();
    } catch (error) {
      // The person already confirmed: delete anyway, and say Undo can't bring this one back.
      console.warn("[delete-layer] undo snapshot failed", error);
      setLayerDeleteNotice("The layer was deleted, but it was too big for Undo to bring back.");
    }
    layersRef.current = nextLayers;
    activeLayerIdRef.current = nextActiveLayer.id;
    timelineFramesRef.current = nextActiveLayer.timelineFrames;
    setLayers(nextLayers);
    setActiveLayerId(nextActiveLayer.id);
    try {
      commitCurrentHistoryState({ assumeChanged: true });
    } catch (error) {
      console.warn("[delete-layer] history update failed", error);
    }

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(nextLayers, currentFrameIndexRef.current, {
          playback: isTimelinePlayingRef.current,
          activeLayerId: nextActiveLayer.id,
          debugCaller: "deleteActiveLayer",
        });
      });
  }, [
    addLayer,
    commitCurrentHistoryState,
    recordUndoSnapshot,
    renderWorkspaceCanvases,
    saveCurrentFrameSnapshot,
  ]);

  const addTimelineFrame = useCallback(
    (layerId: string, kind: TimelineFrameKind, targetIndex: number, options?: { blank?: boolean }) => {
      requireManualEditorCommand("timeline.frame.insert/v1", "DrawingWorkspace.addTimelineFrame");
      drawingCanvasRef.current?.commitPendingPlacement();
      const currentIndex = currentFrameIndexRef.current;
      let liveSnapshot: TimelineFrameSnapshot | null = null;
      if (layerId !== activeLayerIdRef.current) {
        saveCurrentFrameSnapshot(currentIndex, activeLayerIdRef.current, {
          debugCaller: "addTimelineFrame:commit-active-layer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      } else {
        liveSnapshot = saveCurrentFrameSnapshot(currentIndex, layerId, {
          debugCaller: "addTimelineFrame:commit-target-layer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      }

      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return;

      const existingFrames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
      if (!existingFrames.length) return;

      const targetSlotIndex = Math.max(0, targetIndex);
      const sourceSnapshot = options?.blank
        ? { bitmap: null, previewUrl: null }
        : resolveInsertionSourceSnapshot(layerId, existingFrames, targetSlotIndex, liveSnapshot);
      const sourceTextObjects = options?.blank
        ? EMPTY_DRAWING_TEXT_OBJECTS
        : resolveInsertionSourceTextObjects(layerId, existingFrames, targetSlotIndex);
      const insertionResult = applyTimelineFrameInsertion(existingFrames, kind, targetSlotIndex, sourceSnapshot, {
        blank: options?.blank,
        nextTimelineFrameId: nextTimelineFrameIdRef.current,
        sourceTextObjects,
      });
      const nextFrames = insertionResult.frames;
      const nextIndex = insertionResult.nextIndex;
      // Arthur: Undo undoes exactly what you just did. Inserting a frame is its own Undo step (like Remove Frame):
      // save the "before" step here, change the timeline, then save the "after" step below. Before, the new frame
      // was written into every older Undo step, so ⌘Z undid the stroke before it and the frame stayed.
      recordUndoSnapshot();
      nextTimelineFrameIdRef.current = insertionResult.nextTimelineFrameId;
      const insertedFrame = nextFrames[nextIndex];
      const sourceFrameForStick = existingFrames[Math.max(0, Math.min(nextIndex - 1, existingFrames.length - 1))];
      if (!options?.blank && insertedFrame && sourceFrameForStick) {
        const sourceStick = stickByCellRef.current[`${layerId}:${sourceFrameForStick.stateId}`];
        if (sourceStick) {
          const nextStick = { ...stickByCellRef.current, [`${layerId}:${insertedFrame.stateId}`]: structuredClone(sourceStick) };
          stickByCellRef.current = nextStick; setStickByCell(nextStick);
        }
        const sourceSymbolInstances = symbolInstancesByCellRef.current[`${layerId}:${sourceFrameForStick.stateId}`] ?? [];
        if (sourceSymbolInstances.length > 0) {
          const nextInstances = {
            ...symbolInstancesByCellRef.current,
            [`${layerId}:${insertedFrame.stateId}`]: sourceSymbolInstances.map(instance => ({
              ...structuredClone(instance),
              itemId: crypto.randomUUID(),
            })),
          };
          symbolInstancesByCellRef.current = nextInstances;
          setSymbolInstancesByCell(nextInstances);
        }
      }

      const nextLayers = replaceLayerFrames(layerId, nextFrames);
      activeLayerIdRef.current = layerId;
      setActiveLayerId(layerId);
      timelineFramesRef.current = nextFrames;
      currentFrameIndexRef.current = nextIndex;
      setCurrentFrameIndex(nextIndex);
      selectedTimelineIndexRef.current = nextIndex;
      setSelectedTimelineIndex(nextIndex);
      try {
        commitCurrentHistoryState({ assumeChanged: true });
      } catch (error) {
        console.warn("[insert-frame] history update failed", error);
      }

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(nextLayers, nextIndex, {
          activeLayerId: layerId,
          debugCaller: "addTimelineFrame",
        });
      });
    },
    [
      applyTimelineFrameInsertion,
      commitCurrentHistoryState,
      recordUndoSnapshot,
      renderWorkspaceCanvases,
      replaceLayerFrames,
      resolveInsertionSourceTextObjects,
      resolveInsertionSourceSnapshot,
      saveCurrentFrameSnapshot,
    ],
  );

  const removeTimelineFrame = useCallback(
    (layerId: string, targetIndex: number) => {
      requireManualEditorCommand("remove-frame", "DrawingWorkspace.removeTimelineFrame");
      if (layerId !== activeLayerIdRef.current) {
        saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
          debugCaller: "removeTimelineFrame:commit-active-layer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      } else {
        saveCurrentFrameSnapshot(currentFrameIndexRef.current, layerId, {
          debugCaller: "removeTimelineFrame:commit-target-layer",
          forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
        });
      }

      if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return;

      const existingFrames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
      if (!existingFrames.length) return;

      const clampedTarget = Math.max(0, Math.min(targetIndex, existingFrames.length - 1));
      const removalResult = applyTimelineFrameRemoval(existingFrames, clampedTarget, {
        nextTimelineFrameId: nextTimelineFrameIdRef.current,
      });
      if (!removalResult) {
        return;
      }

      const {
        frames: collapsedFrames,
        removedFrameCount,
        removeStartIndex,
        removeEndIndex,
        nextTimelineFrameId,
      } = removalResult;
      // Arthur: deleting must not leave empty "ghost" frames at the end of the layer.
      while (collapsedFrames.length > 1 && collapsedFrames[collapsedFrames.length - 1].cellType === "empty") collapsedFrames.pop();
      const currentIndex = currentFrameIndexRef.current;
      const nextIndex =
        currentIndex >= removeStartIndex && currentIndex <= removeEndIndex
          ? removeStartIndex
          : currentIndex > removeEndIndex
            ? currentIndex - removedFrameCount
            : currentIndex;
      const clampedNextIndex = Math.max(0, Math.min(nextIndex, collapsedFrames.length - 1));

      if (!authorizeDestructiveCommand({ commandId: "remove-frame", targetIds: [String(existingFrames[clampedTarget].id)],
        availableTargetIds: existingFrames.map(frame => String(frame.id)), remainingCount: collapsedFrames.length }).allowed) return;
      recordUndoSnapshot();
      nextTimelineFrameIdRef.current = nextTimelineFrameId;
      const nextLayers = replaceLayerFrames(layerId, collapsedFrames);
      activeLayerIdRef.current = layerId;
      setActiveLayerId(layerId);
      timelineFramesRef.current = collapsedFrames;
      currentFrameIndexRef.current = clampedNextIndex;
      setCurrentFrameIndex(clampedNextIndex);
      selectedTimelineIndexRef.current = Math.min(removeStartIndex, collapsedFrames.length - 1);
      setSelectedTimelineIndex(Math.min(removeStartIndex, collapsedFrames.length - 1));
      commitCurrentHistoryState({ assumeChanged: true });

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(nextLayers, clampedNextIndex, {
          activeLayerId: layerId,
          debugCaller: "removeTimelineFrame",
        });
      });
    },
    [
      applyTimelineFrameRemoval,
      commitCurrentHistoryState,
      recordUndoSnapshot,
      renderWorkspaceCanvases,
      replaceLayerFrames,
      saveCurrentFrameSnapshot,
    ],
  );

  const resizeTimelineSpan = useCallback(
    (layerId: string, stateId: number, spanType: "frame" | "tween", nextEndIndex: number) => {
      requireManualEditorCommand("timeline.span.resize/v1", "DrawingWorkspace.resizeTimelineSpan");
      const currentIndex = currentFrameIndexRef.current;
      const resizeSessionKey = `${layerId}:${stateId}:${spanType}`;
      if (resizeCommitSessionRef.current?.key !== resizeSessionKey) {
        if (resizeCommitSessionRef.current) {
          motionTweenDebug("resizeTimelineSpan:resize-session-end", {
            sessionKey: resizeCommitSessionRef.current.key,
            reason: "session-key-changed",
          });
        }

        resizeCommitSessionRef.current = { key: resizeSessionKey };
        motionTweenDebug("resizeTimelineSpan:resize-session-start", {
          sessionKey: resizeSessionKey,
          layerId,
          stateId,
          spanType,
          nextEndIndex,
        });

        if (layerId !== activeLayerIdRef.current) {
          saveCurrentFrameSnapshot(currentIndex, activeLayerIdRef.current, {
            captureOptions: { includePreviewUrl: false },
            debugCaller: "resizeTimelineSpan:initial-commit-active-layer",
            forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
          });
        } else {
          saveCurrentFrameSnapshot(currentIndex, layerId, {
            captureOptions: { includePreviewUrl: false },
            debugCaller: "resizeTimelineSpan:initial-commit-resize-layer",
            forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
          });
        }
        if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) { resizeCommitSessionRef.current = null; return; }
      } else {
        motionTweenDebug("resizeTimelineSpan:resize-session-skip-save", {
          sessionKey: resizeSessionKey,
          layerId,
          stateId,
          spanType,
          nextEndIndex,
        });
      }

      const existingFrames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
      if (!existingFrames.length) return;

      const targetLength = Math.max(0, nextEndIndex);
      const nextFrames = ensureTimelineLength(existingFrames, targetLength);
      const resizeResult = resizeTimelineSpanCells(nextFrames, stateId, spanType, nextEndIndex, nextTimelineFrameIdRef);
      if (!resizeResult) return;

      cleanupTweenEndpointForState(nextFrames, stateId);

      const { spanEndIndex, previousEndIndex, removedFrameCount, removedStartIndex } = resizeResult;
      const currentTimelineIndex = currentFrameIndexRef.current;
      const nextCurrentIndex =
        removedFrameCount > 0
          ? currentTimelineIndex >= removedStartIndex && currentTimelineIndex <= previousEndIndex
            ? spanEndIndex
            : currentTimelineIndex > previousEndIndex
              ? currentTimelineIndex - removedFrameCount
              : currentTimelineIndex
          : currentTimelineIndex;

      const nextLayers = replaceLayerFrames(layerId, nextFrames);
      activeLayerIdRef.current = layerId;
      setActiveLayerId(layerId);
      timelineFramesRef.current = nextFrames;
      currentFrameIndexRef.current = nextCurrentIndex;
      setCurrentFrameIndex(nextCurrentIndex);
      selectedTimelineIndexRef.current = spanEndIndex;
      setSelectedTimelineIndex(spanEndIndex);
      rebaseHistoryAfterTimelineSpanResize(layerId, stateId, spanType, nextEndIndex, {
        nextActiveLayerId: layerId,
        nextCurrentFrameIndex: nextCurrentIndex,
        nextSelectedTimelineIndex: spanEndIndex,
        nextTimelineFrameId: nextTimelineFrameIdRef.current,
      });
      updateHistoryWorkspaceStamp();

      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(nextLayers, nextCurrentIndex, {
          activeLayerId: layerId,
          debugCaller: "resizeTimelineSpan",
        });
      });
    },
    [
      ensureTimelineLength,
      rebaseHistoryAfterTimelineSpanResize,
      renderWorkspaceCanvases,
      replaceLayerFrames,
      saveCurrentFrameSnapshot,
      updateHistoryWorkspaceStamp,
    ],
  );

  useLayoutEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
        activeLayerId: activeLayerIdRef.current,
        debugCaller: "useLayoutEffect:initial-render",
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [renderWorkspaceCanvases]);

  useEffect(() => {
    if (isTimelinePlaying) {
      return;
    }

    let frameId = 0;
    if (playbackRestorePendingRef.current) {
      playbackRestorePendingRef.current = false;
      restorePrePlaybackEditState();
      frameId = window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
          activeLayerId: activeLayerIdRef.current,
          debugCaller: "useEffect:paused-restore-render",
        });
      });
      return () => window.cancelAnimationFrame(frameId);
    }

    frameId = window.requestAnimationFrame(() => {
      renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
        activeLayerId: activeLayerIdRef.current,
        debugCaller: "useEffect:paused-render-sync",
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [activeLayerId, currentFrameIndex, isTimelinePlaying, layers, renderWorkspaceCanvases, restorePrePlaybackEditState]);

  useEffect(() => {
    if (!isTimelinePlaying) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      invalidatePlaybackSurfaceMetrics();
      renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
        playback: true,
        activeLayerId: activeLayerIdRef.current,
        debugCaller: "useEffect:playback-surface-sync",
        allowWhilePlaying: true,
      });
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [invalidatePlaybackSurfaceMetrics, isTimelinePlaying, renderWorkspaceCanvases]);

  useEffect(() => {
    const maxAuthoredIndex = Math.max(0, authoredPlaybackFrameCount - 1);
    const shouldStopPlayback = authoredPlaybackFrameCount <= 1 && isTimelinePlayingRef.current;
    const shouldClampCurrentFrame = currentFrameIndexRef.current > maxAuthoredIndex;
    const shouldClampSelectedFrame = selectedTimelineIndexRef.current > maxAuthoredIndex;

    if (shouldClampCurrentFrame) {
      currentFrameIndexRef.current = maxAuthoredIndex;
      setCurrentFrameIndex(maxAuthoredIndex);
    }

    if (shouldClampSelectedFrame) {
      selectedTimelineIndexRef.current = maxAuthoredIndex;
      setSelectedTimelineIndex(maxAuthoredIndex);
    }

    if (shouldStopPlayback) {
      playbackRestorePendingRef.current = true;
      playbackUiSyncAtRef.current = 0;
      stopTimelinePlaybackAudio();
      setIsTimelinePlaying(false);
    }

    if (shouldClampCurrentFrame || shouldStopPlayback) {
      window.requestAnimationFrame(() => {
        if (shouldStopPlayback) {
          renderBitmapToPlaybackCanvas(null);
          return;
        }

        renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, {
          playback: isTimelinePlayingRef.current,
          activeLayerId: activeLayerIdRef.current,
          debugCaller: "useEffect:authored-playback-clamp",
          allowWhilePlaying: false,
        });
      });
    }
  }, [authoredPlaybackFrameCount, renderBitmapToPlaybackCanvas, renderWorkspaceCanvases, stopTimelinePlaybackAudio]);

  useEffect(
    () => () => {
      stopTimelinePlaybackAudio();
      timelinePlaybackAudioTemplateRef.current.clear();
      timelinePlaybackAudioBufferRef.current.clear();
      if (timelinePlaybackAudioContextRef.current && timelinePlaybackAudioContextRef.current.state !== "closed") {
        void timelinePlaybackAudioContextRef.current.close().catch(() => {});
      }
      timelinePlaybackAudioContextRef.current = null;
    },
    [stopTimelinePlaybackAudio],
  );

  // (Nov 14, measured in the app at 24 fps: 20 pictures a second instead of 24) this effect starts again whenever the page redraws
  // during playback, and each start used to forget the time already passed. The player's clock now lives through those restarts
  // and is set back only when playback stops.
  const playbackClockRef = useRef({ lastStepTime: 0, accumulatorMs: 0 });
  useEffect(() => {
    if (!isTimelinePlaying || authoredPlaybackFrameCount <= 1) { playbackClockRef.current = { lastStepTime: 0, accumulatorMs: 0 }; return; }

    const frameDurationMs = getClampedPlaybackFrameDurationMs(timelineFps);
    let rafId = 0;
    const clock = playbackClockRef.current;

    const stepPlayback = (timestamp: number) => {
      if (!isTimelinePlayingRef.current) {
        return;
      }

      if (clock.lastStepTime === 0) {
        clock.lastStepTime = timestamp;
        rafId = window.requestAnimationFrame(stepPlayback);
        return;
      }

      const { accumulatorMs: nextAccumulatorMs, steps, droppedSteps } = advancePlaybackAccumulator(
        clock.accumulatorMs,
        timestamp - clock.lastStepTime,
        frameDurationMs,
      );

      clock.accumulatorMs = nextAccumulatorMs;
      clock.lastStepTime = timestamp;

      if (steps > 0) {
        const syncUiState = shouldSyncPlaybackUiState({
          lastUiSyncTimestampMs: playbackUiSyncAtRef.current,
          nextTimestampMs: timestamp,
          steps,
          droppedSteps,
        });
        if (syncUiState) {
          playbackUiSyncAtRef.current = timestamp;
        }
        if (droppedSteps > 0) {
          aiPlaybackDebug("playback:dropped-steps", {
            droppedSteps,
            frameDurationMs,
            timelineFps,
            authoredPlaybackFrameCount,
          });
        }
        const { shouldStopPlayback } = advancePlaybackFrames(steps, {
          syncUiState,
        });
        if (shouldStopPlayback) {
          playbackRestorePendingRef.current = true;
          playbackUiSyncAtRef.current = 0;
          setIsTimelinePlaying(false);
          stopTimelinePlaybackAudio();
          renderBitmapToPlaybackCanvas(null);
          return;
        }
      }

      rafId = window.requestAnimationFrame(stepPlayback);
    };

    rafId = window.requestAnimationFrame(stepPlayback);

    return () => window.cancelAnimationFrame(rafId);
  }, [advancePlaybackFrames, authoredPlaybackFrameCount, isTimelinePlaying, renderBitmapToPlaybackCanvas, renderWorkspaceCanvases, stopTimelinePlaybackAudio, timelineFps]);

  const createProjectPreview = useCallback(() => {
    try {
      const previewCanvas = document.createElement("canvas");
      previewCanvas.width = PROJECT_PREVIEW_WIDTH;
      previewCanvas.height = PROJECT_PREVIEW_HEIGHT;
      const previewCtx = previewCanvas.getContext("2d");
      if (!previewCtx) {
        return null;
      }

      previewCtx.fillStyle = "#ffffff";
      previewCtx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);
      previewCtx.imageSmoothingEnabled = true;
      previewCtx.imageSmoothingQuality = "high";

      const stageBitmaps = [...layersRef.current]
        .reverse()
        .map((layer) => resolveTimelineBitmap(layer.timelineFrames, currentFrameIndexRef.current))
        .filter((bitmap): bitmap is ImageData => Boolean(bitmap));

      if (stageBitmaps.length === 0) {
        return exportProjectPreviewDataUrl(previewCanvas);
      }

      const [referenceBitmap] = stageBitmaps;
      const stageWidth = referenceBitmap.width;
      const stageHeight = referenceBitmap.height;
      let contentBounds: BitmapBounds | null = null;

      for (const bitmap of stageBitmaps) {
        contentBounds = mergeBitmapBounds(contentBounds, findOpaqueBitmapBounds(bitmap));
      }

      const paddedBounds = contentBounds
        ? padBitmapBounds(
            contentBounds,
            stageWidth,
            stageHeight,
            Math.max(6, Math.round(Math.max(contentBounds.width, contentBounds.height) * 0.08)),
          )
        : {
            left: 0,
            top: 0,
            width: stageWidth,
            height: stageHeight,
          };

      const scale = Math.min(
        previewCanvas.width / paddedBounds.width,
        previewCanvas.height / paddedBounds.height,
      );
      const targetWidth = Math.max(1, Math.round(paddedBounds.width * scale));
      const targetHeight = Math.max(1, Math.round(paddedBounds.height * scale));
      const targetLeft = Math.floor((previewCanvas.width - targetWidth) / 2);
      const targetTop = Math.floor((previewCanvas.height - targetHeight) / 2);
      const compositeCanvas = document.createElement("canvas");
      compositeCanvas.width = paddedBounds.width;
      compositeCanvas.height = paddedBounds.height;
      const compositeCtx = compositeCanvas.getContext("2d");
      if (!compositeCtx) {
        return exportProjectPreviewDataUrl(previewCanvas);
      }

      compositeCtx.clearRect(0, 0, compositeCanvas.width, compositeCanvas.height);

      for (const bitmap of stageBitmaps) {
        const sourceCanvas = createBitmapCanvas(bitmap);
        if (!sourceCanvas) {
          continue;
        }

        compositeCtx.drawImage(
          sourceCanvas,
          paddedBounds.left,
          paddedBounds.top,
          paddedBounds.width,
          paddedBounds.height,
          0,
          0,
          paddedBounds.width,
          paddedBounds.height,
        );
      }

      const smoothedCompositeCanvas = downscaleCanvasForPreview(compositeCanvas, targetWidth, targetHeight);
      previewCtx.drawImage(smoothedCompositeCanvas, targetLeft, targetTop, targetWidth, targetHeight);

      return exportProjectPreviewDataUrl(previewCanvas);
    } catch {
      return null;
    }
  }, []);
  void createProjectPreview;

  const saveProject = useCallback(async () => {
    requireManualEditorCommand("project.save/v2", "DrawingWorkspace.saveProject");
    if (isTimelinePlayingRef.current) {
      // (Nov 16, live: an AI version plays by itself when it lands, and Save / Close workspace during playback did NOTHING at all - no
      // word, no save) Playback is paused first, exactly as the Pause button does it; then it saves.
      handlePauseTimeline();
      for (let tries = 0; tries < 80 && isTimelinePlayingRef.current; tries += 1) await new Promise(resolve => setTimeout(resolve, 25));
      await new Promise(resolve => setTimeout(resolve, 60));
      if (isTimelinePlayingRef.current) {
        return { officialWriteSucceeded: false, coversCurrentGeneration: false, recoveryDraftCleared: false, notificationRebindSucceeded: false };
      }
    }
    if (backgroundSavePromiseRef.current) await backgroundSavePromiseRef.current;
    if (ownerId && !accountDirtyRef.current && activeUnifiedProjectRef.current.revision > 0 &&
      documentGenerationRef.current === lastConfirmedGenerationRef.current) {
      const confirmed = activeUnifiedProjectRef.current;
      setSaveState("saved");
      showSaveNotification(confirmed.title);
      return { officialWriteSucceeded: true, coversCurrentGeneration: true, recoveryDraftCleared: true, notificationRebindSucceeded: true };
    }
    if (saveInFlightRef.current) {
      return { officialWriteSucceeded: false, coversCurrentGeneration: false, recoveryDraftCleared: false, notificationRebindSucceeded: false };
    }
    const capturedWorkspaceInstanceId = workspaceInstanceIdRef.current;
    saveInFlightRef.current = true; setSaveState("saving");
    try {
      // (Nov 16) the save no longer waits for the frames' small preview pictures: see storedPreviewsReadOnly. They go on being made
      // in the background, exactly as after a version lands.
      const previewsStart = performance.now();
      measureSaveStepV1("previews", previewsStart);
      const snapshotStart = performance.now();
      if (!commitCurrentFrameSnapshotWithoutHistory("unified:save")) throw new Error("snapshot_capture_failed");
      // (Nov 14) the pictures are not copied for the save (as the background save never did): a long AI animation is over 1 GB of them
      let candidate: ReturnType<typeof buildUnifiedProjectSnapshot>;
      storedPreviewsReadOnly += 1;
      try { candidate = buildUnifiedProjectSnapshot(createPersistedProjectSnapshot({ preserveBitmapReferences: true })); } finally { storedPreviewsReadOnly -= 1; }
      void prepareStoredPreviews(() => layersRef.current, () => isTimelinePlayingRef.current).catch(() => undefined);
      measureSaveStepV1("snapshot", snapshotStart);
      if (!candidate) throw new Error("invalid_record");
      const recoverySourceProject = activeUnifiedProjectRef.current;
      const capturedGeneration = documentGenerationRef.current;
      const capturedRecoveryGeneration = recoveryWorkspaceGenerationRef.current;
      if (!ownerId) throw new Error("account_session_required");
      const saved = await withAccountProjectWrite(ownerId, () => createAccountProjectRepositoryV2(ownerId).save(candidate));
      let notificationRebindSucceeded = true;
      try {
        await rebindPendingTerraProjectV1(projectId ?? openedInitialProject.id, saved.projectId, saved.title);
      } catch {
        notificationRebindSucceeded = false;
      }
      if (!workspaceMountedRef.current || workspaceInstanceIdRef.current !== capturedWorkspaceInstanceId) {
        return { officialWriteSucceeded: true, coversCurrentGeneration: false, recoveryDraftCleared: false, notificationRebindSucceeded };
      }
      activeUnifiedProjectRef.current = saved;
      setActiveUnifiedProject(saved); setProjectId(saved.projectId); setProjectTitle(saved.title);
      setProjectAiMemory(bindDrawingAiProjectMemoryToProject(saved.auxiliary?.drawingAiMemory as DrawingAiProjectMemory | null, saved.projectId));
      let coversCurrentGeneration = documentGenerationRef.current === capturedGeneration;
      let recoveryDraftCleared = coversCurrentGeneration
        ? await clearCoveredRecoveryDraft(candidate, capturedRecoveryGeneration)
        : false;
      if (coversCurrentGeneration && !recoveryDraftCleared) {
        recoveryDraftCleared = await publishAndClearCoveredRecoveryDraft(
          candidate,
          recoverySourceProject,
          capturedRecoveryGeneration,
          capturedGeneration,
        );
        coversCurrentGeneration = documentGenerationRef.current === capturedGeneration;
      }
      // The account save covers every edit: it IS saved, even if the old safety backup could not be cleared.
      if (accountSaveStatusV1({ officialWriteSucceeded: true, coversCurrentGeneration, recoveryDraftCleared }) === "saved") {
        lastConfirmedGenerationRef.current = capturedGeneration;
        accountDirtyRef.current = false;
        accountDirtyHandleRef.current?.setDirty(false);
        setSaveState("saved"); showSaveNotification(saved.title);
      }
      else setSaveState("unsaved");
      return { officialWriteSucceeded: true, coversCurrentGeneration, recoveryDraftCleared, notificationRebindSucceeded };
    } catch (error) {
      if (workspaceMountedRef.current && workspaceInstanceIdRef.current === capturedWorkspaceInstanceId) {
        setSaveState(error instanceof Error && ["project_too_large", "collection_too_large", "project_limit_reached"].includes(error.message) ? "too-large" : "failed");
      }
      return { officialWriteSucceeded: false, coversCurrentGeneration: false, recoveryDraftCleared: false, notificationRebindSucceeded: false };
    }
    finally { saveInFlightRef.current = false; }
  }, [buildUnifiedProjectSnapshot, clearCoveredRecoveryDraft, commitCurrentFrameSnapshotWithoutHistory, createPersistedProjectSnapshot, handlePauseTimeline, openedInitialProject.id, ownerId, projectId, publishAndClearCoveredRecoveryDraft, showSaveNotification]);

  // SPEC-0020 Phase 5: Export always saves first, so the export has your newest drawing, then opens on this project.
  const exportProject = useCallback(async () => {
    if (!onExport) return;
    const result = await saveProject();
    onExport(result.officialWriteSucceeded ? activeUnifiedProjectRef.current.projectId : null);
  }, [onExport, saveProject]);

  const armBackgroundSave = useCallback((delayMs: number) => {
    if (backgroundSaveTimerRef.current !== null) window.clearTimeout(backgroundSaveTimerRef.current);
    backgroundSaveTimerRef.current = window.setTimeout(() => {
      backgroundSaveTimerRef.current = null;
      runBackgroundSaveRef.current();
    }, Math.max(0, delayMs));
  }, []);

  const runBackgroundSave = useCallback(() => {
    if (!ownerId || !accountDirtyRef.current || !workspaceMountedRef.current) return;
    const remainingQuiet = 10_000 - (Date.now() - lastAccountEditAtRef.current);
    if (remainingQuiet > 0) { armBackgroundSave(remainingQuiet); return; }
    if (saveInFlightRef.current || isTimelinePlayingRef.current ||
      drawingCanvasRef.current?.hasPendingAuthoringChanges() || recoveryWriteInFlightRef.current) {
      armBackgroundSave(500);
      return;
    }
    // (LAG: the frames' stored preview pictures are made first, a few at a time — then the save runs, exactly as before.)
    // (Nov 14, measured: a version placed while this was still waiting started the save a second time, and that second start
    // made every missing preview picture itself in ONE go - 258 pictures = 194 s, 449 pictures = 311 s of frozen page.) While it
    // waits, a second start does nothing (the wait starts the save again when the pictures are made); and it waits once for
    // each state of the frames, not once in all. Preview pictures that are still missing after that are made by the save, as before.
    if (unpreparedStoredPreviewBitmaps(layersRef.current).length > 0) {
      if (backgroundSaveWaitingForPreviewsRef.current) return;
      if (backgroundSaveWaitedForPreviewsRef.current !== lastAccountEditAtRef.current) {
        backgroundSaveWaitedForPreviewsRef.current = lastAccountEditAtRef.current;
        backgroundSaveWaitingForPreviewsRef.current = true;
        void prepareStoredPreviews(() => layersRef.current, () => isTimelinePlayingRef.current).catch(() => undefined)
          .finally(() => { backgroundSaveWaitingForPreviewsRef.current = false; armBackgroundSave(0); });
        return;
      }
    }
    const workspaceInstanceId = workspaceInstanceIdRef.current;
    const capturedGeneration = documentGenerationRef.current;
    const capturedRecoveryGeneration = recoveryWorkspaceGenerationRef.current;
    let candidate: UnifiedAnimationProjectV2;
    try {
      const snapshotStart = performance.now();
      candidate = buildUnifiedProjectSnapshot(createPersistedProjectSnapshot({ preserveBitmapReferences: true }));
      measureSaveStepV1("snapshot", snapshotStart);
    } catch { return; }
    saveInFlightRef.current = true;
    const operation = withAccountProjectWrite(ownerId, () => createAccountProjectRepositoryV2(ownerId).save(candidate))
      .then(async saved => {
        if (!workspaceMountedRef.current || workspaceInstanceIdRef.current !== workspaceInstanceId) return;
        activeUnifiedProjectRef.current = saved;
        setActiveUnifiedProject(saved);
        setProjectId(saved.projectId);
        setProjectTitle(saved.title);
        if (documentGenerationRef.current === capturedGeneration) {
          const cleared = await clearCoveredRecoveryDraft(candidate, capturedRecoveryGeneration);
          if (accountSaveStatusV1({ officialWriteSucceeded: true, coversCurrentGeneration: documentGenerationRef.current === capturedGeneration, recoveryDraftCleared: cleared }) === "saved") {
            lastConfirmedGenerationRef.current = capturedGeneration;
            accountDirtyRef.current = false;
            accountDirtyHandleRef.current?.setDirty(false);
            setSaveState("quiet-saved");
          }
        }
      })
      .then(() => { backgroundSaveRetryMsRef.current = 0; })
      .catch((error: unknown) => {
        // (Nov 14) The account could not be reached (no network, the server away). A long project is already safe in the
        // browser's own store (projectPictures.ts); the save is tried again by itself, a little later each time (30 s up
        // to 5 minutes), until it goes through. Any other failure waits for a later edit or an explicit Save, as before.
        backgroundSaveRetryMsRef.current = error instanceof Error && error.message === "account_project_not_saved"
          ? Math.min(300_000, Math.max(30_000, backgroundSaveRetryMsRef.current * 2)) : 0;
      })
      .finally(() => {
        saveInFlightRef.current = false;
        backgroundSavePromiseRef.current = null;
        if (accountDirtyRef.current && lastAccountEditAtRef.current > 0 &&
          Date.now() - lastAccountEditAtRef.current < 10_000) armBackgroundSave(10_000);
        else if (accountDirtyRef.current && backgroundSaveRetryMsRef.current > 0) armBackgroundSave(backgroundSaveRetryMsRef.current);
      });
    backgroundSavePromiseRef.current = operation;
  }, [armBackgroundSave, buildUnifiedProjectSnapshot, clearCoveredRecoveryDraft, createPersistedProjectSnapshot, ownerId]);
  runBackgroundSaveRef.current = runBackgroundSave;

  useEffect(() => {
    if (!ownerId) return;
    const handle = registerAccountDirtyEditor(ownerId, async () => {
      const result = await saveProject();
      return result.officialWriteSucceeded && result.coversCurrentGeneration;
    });
    accountDirtyHandleRef.current = handle;
    handle.setDirty(accountDirtyRef.current);
    return () => {
      if (accountDirtyHandleRef.current === handle) accountDirtyHandleRef.current = null;
      handle.dispose();
    };
  }, [ownerId, saveProject]);

  const saveAndExit = useCallback(async () => {
    if (!onExit || saveAndExitInFlightRef.current) return;
    saveAndExitInFlightRef.current = true;
    const result = await saveProject();
    if (result.officialWriteSucceeded && result.coversCurrentGeneration && result.recoveryDraftCleared && result.notificationRebindSucceeded) {
      onExit();
      return;
    }
    saveAndExitInFlightRef.current = false;
  }, [onExit, saveProject]);

  const exportCurrentFrame = useCallback(() => {
    if (isTimelinePlayingRef.current) {
      return false;
    }

    saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
      captureOptions: { includePreviewUrl: false },
      debugCaller: "ai:export-current-frame",
    });

    const stageBitmaps = [...layersRef.current]
      .reverse()
      .map((layer) => rasterInSpace(resolveTimelineBitmap(layer.timelineFrames, currentFrameIndexRef.current), STAGE_PIXEL_SPACE))
      .filter((bitmap): bitmap is ImageData => Boolean(bitmap));
    const referenceBitmap = stageBitmaps[0] ?? null;
    if (!referenceBitmap) {
      return false;
    }

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = Math.max(...stageBitmaps.map((bitmap) => resolveRasterReferenceSize(bitmap).width));
    exportCanvas.height = Math.max(...stageBitmaps.map((bitmap) => resolveRasterReferenceSize(bitmap).height));
    const exportCtx = exportCanvas.getContext("2d");
    if (!exportCtx) {
      return false;
    }

    exportCtx.fillStyle = "#ffffff";
    exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    for (const bitmap of stageBitmaps) {
      const sourceCanvas = createBitmapCanvas(bitmap);
      if (!sourceCanvas) {
        continue;
      }

      exportCtx.drawImage(sourceCanvas, bitmapCenterOffset(exportCanvas.width, bitmap.width), bitmapCenterOffset(exportCanvas.height, bitmap.height));
    }

    const downloadLink = document.createElement("a");
    const exportDataUrl = exportCanvasToDataUrl(exportCanvas, "image/png");
    if (!exportDataUrl) {
      return false;
    }

    downloadLink.href = exportDataUrl;
    downloadLink.download = `${projectTitle.trim().replace(/[^a-z0-9-_]+/gi, "-").replace(/^-+|-+$/g, "") || "drawing-project"}-frame-${currentFrameIndexRef.current + 1}.png`;
    downloadLink.style.display = "none";
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    return true;
  }, [projectTitle, saveCurrentFrameSnapshot]);

  const executeAiActionPlan = useCallback(
    async (actionPlan: NonNullable<DrawingAiActionPlan>) => {
      if (actionPlan.type !== "engine-command" || actionPlan.executionMode !== "execute-now") {
        return false;
      }

      if (actionPlan.action === "save-project") {
        return (await saveProject()).officialWriteSucceeded;
      }

      if (actionPlan.action === "export-current-frame") {
        return exportCurrentFrame();
      }

      if (actionPlan.action === "attach-sound-option-to-frame" && actionPlan.soundOption && typeof actionPlan.frameIndex === "number") {
        return attachSoundOptionToFrame(activeLayerIdRef.current, actionPlan.frameIndex, actionPlan.soundOption);
      }

      return false;
    },
    [attachSoundOptionToFrame, exportCurrentFrame, saveProject],
  );

  const applyGeneratedFrameToWorkspace = useCallback(
    (result: GeneratedFrameRenderResult) => {
      if (!result.ok) {
        console.warn("Generated frame request is not supported by the local frame executor yet.", result.reason);
        return false;
      }

      const now = Date.now();
      if (isApplyingGeneratedFramesRef.current) {
        console.warn("Skipped overlapping generated frame apply request because frame insertion is already in progress.");
        return false;
      }
      if (now - lastGeneratedFrameApplyAtRef.current < FRAME_GENERATION_DEBOUNCE_MS) {
        console.warn("Skipped generated frame apply request because it arrived inside the debounce window.", {
          debounceMs: FRAME_GENERATION_DEBOUNCE_MS,
        });
        return false;
      }

      isApplyingGeneratedFramesRef.current = true;

      try {
        const applyStartMs = typeof performance !== "undefined" ? performance.now() : 0;
        const frameIndex = currentFrameIndexRef.current;

        const uncappedGeneratedFrames = result.frames.length > 0
          ? result.frames
          : [{ bitmap: result.bitmap, previewUrl: result.previewUrl, summary: result.summary }];
        const generatedFrames =
          uncappedGeneratedFrames.length > MAX_FRAMES_PER_REQUEST
            ? uncappedGeneratedFrames.slice(0, MAX_FRAMES_PER_REQUEST)
            : uncappedGeneratedFrames;

        if (uncappedGeneratedFrames.length > MAX_FRAMES_PER_REQUEST) {
          console.warn("Generated frame apply request exceeded MAX_FRAMES_PER_REQUEST and was truncated.", {
            generatedFrameCount: uncappedGeneratedFrames.length,
            maxFramesPerRequest: MAX_FRAMES_PER_REQUEST,
          });
        }

        if (generatedFrames.length === 0) {
          return false;
        }

        const createGeneratedLayer = (name: string, placement: "front" | "back"): WorkspaceLayer => {
          const nextLayerId = `layer-${nextLayerNumberRef.current}`;
          nextLayerNumberRef.current += 1;
          const keyframeId = nextTimelineFrameIdRef.current;
          nextTimelineFrameIdRef.current += 1;
          const createdLayer: WorkspaceLayer = {
            id: nextLayerId,
            name,
            orderIndex: placement === "front" ? 0 : layersRef.current.length,
            timelineFrames: [createTimelineFrame(keyframeId, "keyframe", "blank-keyframe", keyframeId)],
          };
          const nextLayers = normalizeLayerOrder(
            placement === "front" ? [createdLayer, ...layersRef.current] : [...layersRef.current, createdLayer],
          );
          layersRef.current = nextLayers;
          setLayers(nextLayers);
          return getLayerById(nextLayers, nextLayerId) ?? createdLayer;
        };

        const activateResolvedLayer = (layer: WorkspaceLayer) => {
          if (layer.id !== activeLayerIdRef.current && !isTimelinePlayingRef.current) {
            saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current);
          }

          activeLayerIdRef.current = layer.id;
          timelineFramesRef.current = layer.timelineFrames;
          setActiveLayerId(layer.id);
        };

        const resolveTargetLayer = () => {
          const currentLayers = layersRef.current;
          const activeLayer = getLayerById(currentLayers, activeLayerIdRef.current) ?? currentLayers[0] ?? null;
          const layerIntent = result.workspaceIntent?.targetLayerIntent ?? "active-layer";

          if (layerIntent === "background-layer") {
            return currentLayers.find((layer) => isBackgroundWorkspaceLayer(layer)) ?? createGeneratedLayer("Background", "back");
          }

          if (layerIntent === "action-layer") {
            if (activeLayer && !isBackgroundWorkspaceLayer(activeLayer)) {
              return activeLayer;
            }

            return currentLayers.find((layer) => !isBackgroundWorkspaceLayer(layer)) ?? createGeneratedLayer("Action", "front");
          }

          return activeLayer ?? createGeneratedLayer("Action", "front");
        };

        const targetLayer = resolveTargetLayer();
        if (!targetLayer) {
          return false;
        }

        activateResolvedLayer(targetLayer);

        if (result.workspaceIntent?.applySuggestedFps && typeof result.workspaceIntent.fpsSuggestion === "number") {
          const suggestedFps = resolveSafeGeneratedSequenceFps({
            suggestedFps: Math.max(1, Math.min(60, Math.round(result.workspaceIntent.fpsSuggestion))),
            generatedFrameCount: generatedFrames.length,
            totalLayerCount: layersRef.current.length,
            renderScaleDownApplied: result.diagnostics.renderScaleDownApplied,
            performanceProtectionTriggered: result.diagnostics.performanceProtectionTriggered,
          });
          setTimelineFps((currentFps) => (currentFps === suggestedFps ? currentFps : suggestedFps));
        }

        const layerId = targetLayer.id;
        const latestTargetLayer = getLayerById(layersRef.current, layerId) ?? targetLayer;
        const nextFrames = ensureTimelineLength(latestTargetLayer.timelineFrames, frameIndex + generatedFrames.length - 1);
        let didChange = false;
        let hasRecordedUndo = false;

        const applyGeneratedFrameAtOffset = (offset: number) => {
          const generatedFrame = generatedFrames[offset];
          const targetIndex = frameIndex + offset;
          const targetFrame = nextFrames[targetIndex];
          if (!generatedFrame || !targetFrame) {
            return;
          }

          const nextSnapshot = {
            bitmap: generatedFrame.bitmap,
            previewUrl: generatedFrame.previewUrl,
          };

          if (targetFrame.cellType === "empty") {
            if (!hasRecordedUndo) {
              recordUndoSnapshot();
              hasRecordedUndo = true;
            }

            nextFrames[targetIndex] = createTimelineFrame(
              targetFrame.id,
              "keyframe",
              "keyframe",
              targetFrame.id,
              nextSnapshot,
            );
            didChange = true;
            return;
          }

          const currentBitmap = targetFrame.bitmap ?? null;
          const didBitmapChange =
            currentBitmap !== nextSnapshot.bitmap ||
            (currentBitmap?.width ?? -1) !== (nextSnapshot.bitmap?.width ?? -1) ||
            (currentBitmap?.height ?? -1) !== (nextSnapshot.bitmap?.height ?? -1);
          const didPreviewChange = (targetFrame.previewUrl ?? null) !== (nextSnapshot.previewUrl ?? null);

          if (!didBitmapChange && !didPreviewChange) {
            return;
          }

          if (!hasRecordedUndo) {
            recordUndoSnapshot();
            hasRecordedUndo = true;
          }

          const nextCellType = targetFrame.cellType === "tween" ? "tween" : "keyframe";
          nextFrames[targetIndex] = {
            ...targetFrame,
            kind: nextCellType === "tween" ? "tween" : "keyframe",
            cellType: nextCellType,
            isBlank: false,
            bitmap: generatedFrame.bitmap,
            previewUrl: generatedFrame.previewUrl,
            motionTween: nextCellType === "tween" ? targetFrame.motionTween : null,
          };
          didChange = true;
        };

        for (let frameOffset = 0; frameOffset < generatedFrames.length; frameOffset += 1) {
          applyGeneratedFrameAtOffset(frameOffset);
        }

        if (!didChange) {
          return false;
        }

        const nextLayers = replaceLayerFrames(layerId, nextFrames);
        const resolvedAppliedLayer = getLayerById(nextLayers, layerId) ?? targetLayer;
        activeLayerIdRef.current = layerId;
        timelineFramesRef.current = resolvedAppliedLayer.timelineFrames;
        setActiveLayerId(layerId);
        drawingCanvasRef.current?.clearTransientEditingState();
        const renderCaller =
          generatedFrames.length > 1
            ? "ai:apply-generated-frame:sequence"
            : "ai:apply-generated-frame:single";
        const applyDurationMs = applyStartMs > 0 && typeof performance !== "undefined" ? performance.now() - applyStartMs : null;
        window.requestAnimationFrame(() => {
          const renderStartMs = typeof performance !== "undefined" ? performance.now() : 0;
          renderWorkspaceCanvases(nextLayers, frameIndex, {
            activeLayerId: layerId,
            debugCaller: renderCaller,
          });
          const renderDurationMs =
            renderStartMs > 0 && typeof performance !== "undefined" ? performance.now() - renderStartMs : null;
          aiPlaybackDebug("apply-generated-frame", {
            frameCount: generatedFrames.length,
            layerCount: nextLayers.length,
            renderCaller,
            applyDurationMs,
            renderDurationMs,
            renderScaleDownApplied: result.diagnostics.renderScaleDownApplied,
            performanceProtectionTriggered: result.diagnostics.performanceProtectionTriggered,
          });
        });
        commitCurrentHistoryState({ assumeChanged: true });
        lastGeneratedFrameApplyAtRef.current = Date.now();
        return true;
      } finally {
        isApplyingGeneratedFramesRef.current = false;
      }
    },
    [
      commitCurrentHistoryState,
      ensureTimelineLength,
      recordUndoSnapshot,
      renderWorkspaceCanvases,
      replaceLayerFrames,
      saveCurrentFrameSnapshot,
    ],
  );

  // SPEC-0017: put an engine scene on a new layer at the top, starting at frame 1, as ordinary
  // editable frames. One Undo removes the whole scene (layer included).
  // (SPEC-0017 "50-50", helping with the user's OWN drawing: with `place`, the scene is NOT centered — it lands
  // exactly where the user drew — and goes either on a new layer starting at `place.frameIndex` (empty cells
  // before it), or REPLACES `place.count` frames of `place.layerId` from `place.frameIndex` (later frames move
  // to after the inserted ones). Still one Undo. Without `place` everything is exactly as before.)
  const placeAnimatorScene = useCallback((source: SceneForPage, place: AnimatorScenePlacement | null) => {
    if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return false;
    if (place?.mode === "replace" && !getLayerById(layersRef.current, place.layerId)) return false;
    saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
      debugCaller: "applyAnimatorScene",
      forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
    });
    if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
    const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null;
    const canvasWidth = layout?.drawingCanvasWidth ?? 0, canvasHeight = layout?.drawingCanvasHeight ?? 0;
    if (!layout || canvasWidth <= 0 || canvasHeight <= 0 || layout.worldDisplayRect.width <= 0) return false;
    // The page's shape follows the window, so scenes are sized by page height and centered:
    // a figure looks the same size on a wide or a tall page (and in export).
    const pageWidth = layout.stageDisplayRect.width, pageHeight = layout.stageDisplayRect.height;
    if (pageWidth <= 0 || pageHeight <= 0) return false;
    const pageScale = pageHeight / 1080;
    // The scene may be a recipe that fits itself to this page (e.g. a run covers less ground on a narrow page).
    const stageWidth = visibleStageWidth(pageWidth, pageHeight);
    const scene: AnimatorScene = typeof source === "function" ? source({ stageWidth }) : source;
    const fit = { scale: pageScale, offsetX: pageWidth / 2 - 960 * pageScale, offsetY: 0 };
    const pixelsPerCssPixel = canvasWidth / layout.worldDisplayRect.width;
    const map = {
      scale: fit.scale * pixelsPerCssPixel,
      offsetX: (layout.stageDisplayRect.left + fit.offsetX - layout.worldDisplayRect.left) * pixelsPerCssPixel,
      offsetY: (layout.stageDisplayRect.top + fit.offsetY - layout.worldDisplayRect.top) * pixelsPerCssPixel,
    };

    isApplyingGeneratedFramesRef.current = true;
    try {
      const startMs = performance.now();
      // AI Animator engine blocks: a block the engine already DREW arrives as finished frames (prebuiltFrames); every
      // other scene is built exactly as before.
      const built = enginePrebuiltFrames(scene) ?? buildAnimatorScene(scene, timelineFps);
      // The whole animation (figures and objects) is centered on the page (slid as one piece; sizes and motion untouched).
      // (Effects at fixed spots that say so count too — an explosion far away: effectFitBounds; none for other scenes.)
      const centered = place
        ? { frames: built.frames, objects: built.objects, shift: { x: 0, y: 0 } }
        : centerAnimation(built.frames, stageWidth, built.objects, effectFitBounds(scene));
      // Heads and objects become Library symbols ("Basketball", "Blue stick figure head") placed once
      // per frame, so they can't be erased by accident and can be reused. The body lines stay in the
      // frame pictures. If anything about the symbols fails, they are drawn into the pictures as before.
      // (NO NEAR-DUPLICATE SYMBOLS: a Library symbol whose look this page doesn't know — after a reload — is compared
      // by its decoded picture, from the same image cache the canvas draws symbols with.)
      const symbolPlan = prepareAnimatorSceneSymbolsV1(scene, centered.frames, centered.objects, { width: pageWidth, height: pageHeight }, unifiedCatalogsRef.current, undefined, symbolImageCache.get);
      // SPEC-0017 Phase 2C: effects (fire, water, lightning…) are drawn into the same pictures, behind
      // ("back") or in front of the figures; a background gets its own layer below. Both slide with the
      // centered animation. A scene without them is drawn exactly as before.
      const effectLayers = animatorSceneEffectLayers(scene, built, centered.shift);
      // MOVING BACKGROUNDS (rain, a waterfall, wind): the background's still part stays one held picture; its moving
      // parts get their own layers just above it, drawn every picture and only inside the page ("AI: <title> rain",
      // "AI: <title> wind"), so the motion is smooth. Only a scene with such pieces (effects/movingBackground.ts);
      // any other scene is drawn exactly as before.
      // (THE CAMERA: a scene with film cuts or a screen shake is split shot by shot — animator/cameraLayers.ts.)
      const movingBackground = !effectLayers.background ? null : built.camera ? cameraMovingBackground(scene, built, centered.shift) : movingBackgroundLayers(scene, built, centered.shift, effectLayers.background);
      if (movingBackground) effectLayers.background = movingBackground.still;
      const pageClip = { x0: (layout.stageDisplayRect.left - layout.worldDisplayRect.left) * pixelsPerCssPixel, y0: (layout.stageDisplayRect.top - layout.worldDisplayRect.top) * pixelsPerCssPixel };
      // STILL THINGS ARE SYMBOLS (Arthur): still pieces of effects and backgrounds (a bulb, droplets, spikes) become
      // Library symbols ("Light bulb", "Water droplet", "Spike") placed once per frame — on this AI layer for
      // effects, on the background layer for background pieces — and are left out of the pictures. If anything
      // about them fails, they are drawn into the pictures as before. A scene without them is unchanged.
      const effectSymbolPlan = prepareEffectSymbolsV1(movingBackground ? { ...effectLayers, moving: movingBackground.layers.map((layer) => layer.pictures) } : effectLayers,{ width: pageWidth, height: pageHeight }, symbolPlan?.catalogs ?? unifiedCatalogsRef.current, undefined, symbolImageCache.get);
      const skipSymbols = effectSymbolPlan ? { skipSymbolShapes: true } : {};
      const rasterOptions = symbolPlan || effectLayers.effects
        ? { ...(symbolPlan ? { skipHeads: true, skipObjects: true } : {}), ...(effectLayers.effects ? { effects: effectLayers.effects, ...skipSymbols } : {}) }
        : undefined;
      const raster = rasterizeAnimatorFrames(centered.frames, canvasWidth, canvasHeight, map, centered.objects, rasterOptions);
      // (A background is page-sized: moving parts are redrawn less often if every picture would use too much memory.)
      // (THE CAMERA: a film cut or a screen shake is always redrawn — only a scene that has one.)
      const backgroundRaster = effectLayers.background ? rasterizeAnimatorShapeFrames(effectLayers.background, canvasWidth, canvasHeight, map, { maxBytes: 256 * 1024 * 1024, ...skipSymbols, ...(built.camera ? { mustDraw: built.camera.redraw } : {}) }) : null;
      const movingRasters = (movingBackground?.layers ?? []).map((layer) => rasterizeAnimatorShapeFrames(layer.pictures, canvasWidth, canvasHeight, map, { maxBytes: 256 * 1024 * 1024, ...skipSymbols, clip: { ...pageClip, x1: pageClip.x0 + pageWidth * pixelsPerCssPixel, y1: pageClip.y0 + pageHeight * pixelsPerCssPixel }, ...(built.camera ? { mustDraw: built.camera.redraw } : {}) }));
      // OVER THE HEADS (laser eyes: the beams come out of the eyes): "top" effects get their own layer just above the
      // AI layer ("AI: <title> lasers"), so they are drawn over the head symbols; the glowing eyes are placed on it,
      // over the beams. Only a scene that has them; any other scene is drawn exactly as before.
      const topRaster = effectLayers.top ? rasterizeAnimatorShapeFrames(effectLayers.top, canvasWidth, canvasHeight, map, { maxBytes: 256 * 1024 * 1024, ...skipSymbols, ...(built.camera ? { mustDraw: built.camera.redraw } : {}) }) : null;
      // AI Animator engine blocks: the engine page's own effects (pictures) on their own layers, UNDER and OVER the
      // figures' layer, picture for picture. Only a block that has them; every other scene is exactly as before.
      // (wired V1) story-path figures: each figure's own drawn pictures on its own layer ("AI: <title> <figure>")
      const engineFigs = enginePrebuiltFigureLayers(scene);
      const engineFigRasters = engineFigs ? engineFigs.layers.map((layer) => ({ name: layer.name, pictures: rasterizeEnginePictures(layer.pictures, engineFigs.stage, engineFigs.shift, canvasWidth, canvasHeight, map, engineFigs.inkBox || engineFigs.fitExtra?.whole ? { inkBox: engineFigs.inkBox ?? [0, 0, engineFigs.stage[0], engineFigs.stage[1]], pageLeftPx: (layout.stageDisplayRect.left - layout.worldDisplayRect.left) * pixelsPerCssPixel, pageWidthPx: pageWidth * pixelsPerCssPixel, pageTopPx: (layout.stageDisplayRect.top - layout.worldDisplayRect.top) * pixelsPerCssPixel, pageHeightPx: pageHeight * pixelsPerCssPixel, ...(engineFigs.fitExtra ?? {}) } : null, packNewPicture) })) : [];
      const engineFx = enginePrebuiltEffectLayers(scene);
      const engineFxRasters = engineFx ? (["under", "over"] as const).flatMap((side) => engineFx[side].some(Boolean)
        ? [{ side, pictures: rasterizeEnginePictures(engineFx[side], engineFx.stage, engineFx.shift, canvasWidth, canvasHeight, map) }] : []) : [];
      recordUndoSnapshot();
      // Pictures → ordinary timeline frames (a hold continues the picture before it).
      // ("Finish my animation": the scene's first picture IS the user's last drawing, so it is left out there.)
      const firstPicture = place?.mode === "new-layer" && place.skipFirstPicture ? 1 : 0;
      const toTimelineFrames = (pictures: typeof raster) => {
        const timelineFrames: WorkspaceTimelineFrame[] = [];
        const keys: { index: number; stateId: number }[] = [];
        let ownerStateId = -1;
        for (const [index, entry] of pictures.entries()) {
          if (index < firstPicture) continue;
          const id = nextTimelineFrameIdRef.current;
          nextTimelineFrameIdRef.current += 1;
          if (entry.hold && ownerStateId >= 0) {
            timelineFrames.push(createSpanContinuationFrame(id, ownerStateId, "frame"));
          } else {
            // (When the first picture is left out, a hold right after it starts from the picture it holds.)
            let owner = index;
            while (owner > 0 && pictures[owner].hold) owner -= 1;
            timelineFrames.push(createTimelineFrame(id, "keyframe", "keyframe", id, { bitmap: pictures[owner].bitmap, previewUrl: null }));
            ownerStateId = id;
            keys.push({ index: owner, stateId: id });
          }
        }
        return { timelineFrames, keys };
      };
      // (Placed at a frame: empty cells before it on a new layer; replacing: the user's frames around the inserted ones.)
      const leadIn = (timeline: ReturnType<typeof toTimelineFrames>) => {
        if (!place || place.frameIndex <= 0) return timeline;
        const empty = Array.from({ length: place.frameIndex }, () => {
          const id = nextTimelineFrameIdRef.current;
          nextTimelineFrameIdRef.current += 1;
          return createEmptyTimelineFrame(id);
        });
        return { ...timeline, timelineFrames: [...empty, ...timeline.timelineFrames] };
      };
      const ownTimeline = toTimelineFrames(raster);
      const replaceLayer = place?.mode === "replace" ? getLayerById(layersRef.current, place.layerId) : null;
      // (V1 AI Animator, Nov 1) replacing a layer with a scene drawn as ONE engine figure layer: the figure's own
      // pictures replace that layer's frames (the same layer every version, never a new layer each time). Only the V1
      // panel places this way; every other placement is exactly as before.
      const figureReplace = replaceLayer && engineFigRasters.length === 1 ? toTimelineFrames(engineFigRasters[0].pictures) : null;
      const replacing = figureReplace ?? ownTimeline;
      const { timelineFrames: frames, keys: keyframes } = replaceLayer && place?.mode === "replace"
        ? { ...replacing, timelineFrames: spliceAnimatorFrames(ensureTimelineLength(replaceLayer.timelineFrames, place.frameIndex - 1), place.frameIndex, place.count, replacing.timelineFrames) }
        : leadIn(ownTimeline);
      // (Dec 3 night, row 15) words he typed on the AI's layer stay on their frames when new pictures come there
      if (replaceLayer) { const old = replaceLayer.timelineFrames; for (let f = 0; f < frames.length; f += 1) { const words = f < old.length ? resolveTimelineTextObjects(old, f) : []; if (words.length && !frames[f].textObjects.length && isFrameStateStart(frames[f]) && frames[f].cellType !== "empty") frames[f] = { ...frames[f], textObjects: cloneWorkspaceTextObjects(words) }; } }
      const layerId = replaceLayer ? replaceLayer.id : `layer-${nextLayerNumberRef.current}`;
      if (!replaceLayer) nextLayerNumberRef.current += 1;
      const backgroundTimeline = backgroundRaster ? leadIn(toTimelineFrames(backgroundRaster)) : null;
      const backgroundFrames = backgroundTimeline?.timelineFrames ?? null;
      const backgroundLayerId = backgroundFrames ? `layer-${nextLayerNumberRef.current}` : null;
      if (backgroundFrames) nextLayerNumberRef.current += 1;
      const movingTimelines = movingRasters.map((pictures) => {
        const timeline = leadIn(toTimelineFrames(pictures)), id = `layer-${nextLayerNumberRef.current}`;
        nextLayerNumberRef.current += 1;
        return { ...timeline, id };
      });
      const topTimeline = topRaster ? { ...leadIn(toTimelineFrames(topRaster)), id: `layer-${nextLayerNumberRef.current}` } : null;
      if (topTimeline) nextLayerNumberRef.current += 1;
      const engineFxTimelines = engineFxRasters.map(({ side, pictures }) => {
        const timeline = { ...leadIn(toTimelineFrames(pictures)), id: `layer-${nextLayerNumberRef.current}`, side };
        nextLayerNumberRef.current += 1;
        return timeline;
      });
      const engineFigTimelines = figureReplace ? [] : engineFigRasters.map(({ name, pictures }) => {
        const timeline = { ...leadIn(toTimelineFrames(pictures)), id: `layer-${nextLayerNumberRef.current}`, name };
        nextLayerNumberRef.current += 1;
        return timeline;
      });
      const engineFxLayer = (side: "under" | "over") => engineFxTimelines.filter((timeline) => timeline.side === side)
        .map((timeline) => ({ id: timeline.id, name: `AI: ${scene.title} effects ${side === "over" ? "in front" : "behind"}`, orderIndex: side === "over" ? 0 : 1, timelineFrames: timeline.timelineFrames }));
      const symbolCatalogs = effectSymbolPlan?.catalogs ?? symbolPlan?.catalogs;
      if (symbolCatalogs) {
        // One set of instances per keyframe; its holds share them (same stateId). On the AI layer: effect symbols
        // behind the figures ("back"), then heads and objects, then effect symbols in front.
        const instancesFor = (placements: readonly AnimatorSymbolPlacementV1[]) => placements.map((placement) => createSymbolInstanceV2(
          (symbolPlan?.definitions.get(placement.pictureKey) ?? effectSymbolPlan?.definitions.get(placement.pictureKey))!,
          { ...placement, drawingCanvas: { width: canvasWidth, height: canvasHeight } },
        ));
        const effectPlacements = effectSymbolPlan?.effects, backgroundPlacements = effectSymbolPlan?.background;
        const nextInstances = addSymbolInstancesToCellsV2(symbolInstancesByCellRef.current, [
          ...keyframes.map(({ index, stateId }) => ({
            cellKey: symbolCellKeyV2(layerId, stateId),
            instances: instancesFor([...(effectPlacements?.[index]?.back ?? []), ...(symbolPlan?.placements[index] ?? []), ...(effectPlacements?.[index]?.front ?? [])]),
          })),
          ...(backgroundTimeline && backgroundLayerId && backgroundPlacements ? backgroundTimeline.keys.map(({ index, stateId }) => ({
            cellKey: symbolCellKeyV2(backgroundLayerId, stateId),
            instances: instancesFor(backgroundPlacements[index] ?? []),
          })) : []),
          ...movingTimelines.flatMap((timeline, k) => timeline.keys.map(({ index, stateId }) => ({
            cellKey: symbolCellKeyV2(timeline.id, stateId),
            instances: instancesFor(effectSymbolPlan?.moving?.[k]?.[index] ?? []),
          }))),
          ...(topTimeline ? topTimeline.keys.map(({ index, stateId }) => ({
            cellKey: symbolCellKeyV2(topTimeline.id, stateId),
            instances: instancesFor(effectSymbolPlan?.top?.[index] ?? []),
          })) : []),
        ].filter((addition) => addition.instances.length > 0), symbolCatalogs);
        unifiedCatalogsRef.current = symbolCatalogs;
        setUnifiedCatalogs(symbolCatalogs);
        symbolInstancesByCellRef.current = nextInstances;
        setSymbolInstancesByCell(nextInstances);
      }
      const nextLayers = normalizeLayerOrder([
        // (Named for what is on it: "lasers" when laser beams are; otherwise "over heads" — a worn cap or hat.)
        ...(topTimeline ? [{ id: topTimeline.id, name: `AI: ${scene.title} ${((scene as { effects?: { kind: string; layer?: string }[] }).effects ?? []).some((e) => e.layer === "top" && /laser/i.test(e.kind)) ? "lasers" : "over heads"}`, orderIndex: 0, timelineFrames: topTimeline.timelineFrames }] : []),
        ...engineFxLayer("over"),
        ...engineFigTimelines.map((timeline) => ({ id: timeline.id, name: `AI: ${scene.title} ${timeline.name}`, orderIndex: 0, timelineFrames: timeline.timelineFrames })),
        ...(replaceLayer || engineFigTimelines.length ? [] : [{ id: layerId, name: `AI: ${scene.title}`, orderIndex: 0, timelineFrames: frames }]),
        ...engineFxLayer("under"),
        ...movingTimelines.map((timeline, k) => ({ id: timeline.id, name: `AI: ${scene.title} ${movingBackground?.layers[k].name ?? "moving background"}`, orderIndex: 1, timelineFrames: timeline.timelineFrames })),
        ...(backgroundFrames && backgroundLayerId ? [{ id: backgroundLayerId, name: `AI: ${scene.title} background`, orderIndex: 1, timelineFrames: backgroundFrames }] : []),
        ...(replaceLayer ? layersRef.current.map((layer) => layer.id === replaceLayer.id ? { ...layer, timelineFrames: frames } : layer) : layersRef.current),
      ]);
      layersRef.current = nextLayers;
      setLayers(nextLayers);
      // (Nov 2, LAG: the first play of a placed animation was laggy) the placed layers' pictures are made ready for playback
      // now, a few at a time in the background, so the first play is as smooth as the second.
      const placedIds = new Set([layerId, ...engineFigTimelines.map((timeline) => timeline.id)]);
      void warmPlaybackBitmaps(nextLayers.filter((layer) => placedIds.has(layer.id)));
      // (A scene drawn only as engine figure layers has no own "AI:" layer: its first figure layer becomes the active
      // layer, so the active layer is always a real one.)
      const figureOnly = !replaceLayer && engineFigTimelines.length > 0;
      const activeId = figureOnly ? engineFigTimelines[0].id : layerId;
      activeLayerIdRef.current = activeId;
      timelineFramesRef.current = figureOnly ? engineFigTimelines[0].timelineFrames : frames;
      setActiveLayerId(activeId);
      const startFrame = place ? Math.max(0, place.frameIndex) : 0;
      currentFrameIndexRef.current = startFrame;
      setCurrentFrameIndex(startFrame);
      selectedTimelineIndexRef.current = startFrame;
      setSelectedTimelineIndex(startFrame);
      drawingCanvasRef.current?.clearTransientEditingState();
      commitCurrentHistoryState({ assumeChanged: true });
      // "Make the background gray" (plan.canvasColor): the project's own Background Color (Select tool →
      // Properties), set the same way the Properties picker sets it. Only when the scene asks for one.
      const canvasColor = (scene as { canvasColor?: unknown }).canvasColor;
      if (typeof canvasColor === "string" && /^#[0-9a-f]{6}$/i.test(canvasColor)) {
        setCanvasBackgroundColor(canvasColor.toLowerCase());
        setSaveState("unsaved");
      }
      window.requestAnimationFrame(() => {
        renderWorkspaceCanvases(nextLayers, startFrame, { activeLayerId: activeId, debugCaller: "ai:apply-animator-scene" });
      });
      console.info("[animator] scene applied", {
        ...(place ? { place } : {}),
        scene: scene.id, frames: frames.length, pictures: raster.filter((entry) => !entry.hold).length,
        effects: Boolean(effectLayers.effects), backgroundPictures: backgroundRaster ? backgroundRaster.filter((entry) => !entry.hold).length : 0,
        ...(movingRasters.length ? { movingBackgroundPictures: movingRasters.map((pictures) => pictures.filter((entry) => !entry.hold).length) } : {}),
        symbols: [...(symbolPlan?.definitions.values() ?? []), ...(effectSymbolPlan?.definitions.values() ?? [])].map((definition) => definition.name),
        canvas: `${canvasWidth}x${canvasHeight}`, ms: Math.round(performance.now() - startMs), report: built.report,
      });
      return true;
    } finally {
      isApplyingGeneratedFramesRef.current = false;
    }
  }, [commitCurrentHistoryState, ensureTimelineLength, recordUndoSnapshot, renderWorkspaceCanvases, saveCurrentFrameSnapshot, symbolImageCache, timelineFps]);
  const applyAnimatorScene = useCallback((source: SceneForPage) => placeAnimatorScene(source, null), [placeAnimatorScene]);
  // (V1 AI Animator, Nov 2) CLEAR CANVAS in ONE Undo step: the AI layers (by id, or by their AI name) are removed; `all` = every other
  // layer's frames too (each left with one blank frame). A project always keeps one layer. false = could not right now: nothing changed.
  const clearAiCanvas = useCallback((request: { layerIds: string[]; layerNames: string[]; all: boolean }) => {
    if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return false;
    saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, {
      debugCaller: "clearAiCanvas",
      forceCapture: drawingCanvasRef.current?.hasPendingAuthoringChanges() ?? true,
    });
    if (drawingCanvasRef.current?.hasPendingAuthoringChanges()) return false;
    const ids = new Set(request.layerIds), names = new Set(request.layerNames);
    const current = layersRef.current;
    const isAi = (layer: (typeof current)[number]) => ids.has(layer.id) || names.has(layer.name);
    if (!request.all && !current.some(isAi)) return true; // (nothing of the AI on the canvas: already clear)
    const blankFrames = () => {
      const id = nextTimelineFrameIdRef.current;
      nextTimelineFrameIdRef.current += 1;
      return [createTimelineFrame(id, "keyframe", "blank-keyframe", id, { bitmap: null, previewUrl: null })];
    };
    let kept = current.filter((layer) => !isAi(layer));
    if (request.all) kept = kept.map((layer) => ({ ...layer, timelineFrames: blankFrames() }));
    if (!kept.length) {
      const number = nextLayerNumberRef.current;
      nextLayerNumberRef.current += 1;
      kept = [{ id: `layer-${number}`, name: `Layer ${number}`, orderIndex: 0, timelineFrames: blankFrames() }];
    }
    recordUndoSnapshot();
    const nextLayers = normalizeLayerOrder(kept);
    const active = nextLayers.find((layer) => layer.id === activeLayerIdRef.current) ?? nextLayers[0];
    layersRef.current = nextLayers;
    setLayers(nextLayers);
    activeLayerIdRef.current = active.id;
    timelineFramesRef.current = active.timelineFrames;
    setActiveLayerId(active.id);
    currentFrameIndexRef.current = 0;
    setCurrentFrameIndex(0);
    selectedTimelineIndexRef.current = 0;
    setSelectedTimelineIndex(0);
    drawingCanvasRef.current?.clearTransientEditingState();
    commitCurrentHistoryState({ assumeChanged: true });
    window.requestAnimationFrame(() => {
      renderWorkspaceCanvases(nextLayers, 0, { activeLayerId: active.id, debugCaller: "ai:clear-canvas" });
    });
    return true;
  }, [commitCurrentHistoryState, recordUndoSnapshot, renderWorkspaceCanvases, saveCurrentFrameSnapshot]);
  // SPEC-0017 "50-50": page → drawing-canvas pixels (the same map applyAnimatorScene draws with).
  const enginePageMap = useCallback((): PageToCanvasMap | null => {
    const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null;
    const canvasWidth = layout?.drawingCanvasWidth ?? 0;
    if (!layout || canvasWidth <= 0 || layout.worldDisplayRect.width <= 0 || !layout.stageDisplayRect || layout.stageDisplayRect.height <= 0) return null;
    const pageScale = layout.stageDisplayRect.height / 1080, ppc = canvasWidth / layout.worldDisplayRect.width;
    return {
      scale: pageScale * ppc,
      offsetX: (layout.stageDisplayRect.left + layout.stageDisplayRect.width / 2 - 960 * pageScale - layout.worldDisplayRect.left) * ppc,
      offsetY: (layout.stageDisplayRect.top - layout.worldDisplayRect.top) * ppc,
    };
  }, []);
  // SPEC-0017 "50-50": what the AI panel's engine tools (helping with the user's own drawing) need.
  const engineDrawingBridge = useMemo<EngineDrawingBridge>(() => ({
    place: (source, placement) => placeAnimatorScene(source, placement),
    info: () => {
      const layer = getLayerById(layersRef.current, activeLayerIdRef.current);
      if (!layer) return null;
      const spans: DrawnSpan[] = [];
      layer.timelineFrames.forEach((frame, index) => {
        if (frame.cellType === "empty") return;
        const previous = layer.timelineFrames[index - 1];
        if (isFrameStateStart(frame) || !previous || previous.cellType === "empty" || previous.stateId !== frame.stateId || !spans.length) spans.push({ start: index, end: index });
        else spans[spans.length - 1].end = index;
      });
      return { frameIndex: currentFrameIndexRef.current, layerId: layer.id, layerName: layer.name, fps: timelineFps, spans, states: layer.timelineFrames.map((frame) => (frame.cellType === "empty" ? -1 : frame.stateId)) };
    },
    goToFrame: (frameIndex) => switchToFrame(frameIndex),
    // (dad + Arthur, Nov 26) the AI chat's "Take me there": that frame, the Eraser, Onion skin on (the person then fixes it by hand)
    openForHandFix: (frameIndex) => { switchToFrame(frameIndex); activateDrawingTool("Eraser"); setIsOnionEnabled(true); },
    // (Arthur, Nov 28: Multi-Frame on the person's OWN drawings) a frame's drawing exactly as it is kept. Reads only.
    // (flush = the strokes just made are kept first, so they count. NEVER while a stroke is being drawn: keeping the frame cancels a
    // stroke that is under way - so the caller only asks for it once the pointer is up.)
    ownFrame: (frameIndex, flush = false) => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return null;
      const layerId = activeLayerIdRef.current;
      if (flush && frameIndex === currentFrameIndexRef.current) saveCurrentFrameSnapshot(currentFrameIndexRef.current, layerId, { debugCaller: "multiFrameRead" });
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, map = enginePageMap();
      const frames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
      const start = resolveStateStartIndex(frames, frameIndex), cell = start >= 0 ? frames[start] : null;
      if (!layout?.drawingCanvasWidth || !layout.drawingCanvasHeight || !map || !cell || cell.cellType === "empty") return null;
      const bitmap = cell.bitmap ? rasterInSpace(getUsableBitmap(cell.bitmap), STAGE_PIXEL_SPACE) : null;
      return { key: `${layerId}:${cell.stateId}`, bitmap, canvas: { width: layout.drawingCanvasWidth, height: layout.drawingCanvasHeight }, map, frames: frames.length, moving: cell.cellType === "tween" || Boolean(cell.motionTween) || Boolean(resolveTweenSpan(frames, start)) };
    },
    // ... and the write: each drawing once, through the same function a stroke is kept with (updateFrameSnapshot), one Undo step.
    writeOwnFrames: (targets, skipKey, make) => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current || isApplyingHistoryRef.current || !targets.length) return 0;
      const layerId = activeLayerIdRef.current;
      saveCurrentFrameSnapshot(currentFrameIndexRef.current, layerId, { debugCaller: "multiFrameWrite" });
      const done = new Set<number>();
      let changed = 0;
      for (const frameIndex of targets) {
        const frames = getLayerById(layersRef.current, layerId)?.timelineFrames ?? [];
        const start = resolveStateStartIndex(frames, frameIndex), cell = start >= 0 ? frames[start] : null;
        if (!cell || done.has(start) || !canPersistFrameSnapshot(frames, frameIndex)) continue;
        done.add(start);
        if (`${layerId}:${cell.stateId}` === skipKey || cell.cellType === "tween" || cell.motionTween || resolveTweenSpan(frames, start)) continue;
        const current = cell.bitmap ? rasterInSpace(getUsableBitmap(cell.bitmap), STAGE_PIXEL_SPACE) : null;
        const next = make(frameIndex, current);
        if (!next) continue;
        setRasterReferenceSize(next, STAGE_PIXEL_SPACE);
        if (!changed) recordUndoSnapshot();
        updateFrameSnapshot(frameIndex, { bitmap: next, previewUrl: null }, layerId, { assumeBitmapChanged: true, deferHistory: true });
        changed += 1;
      }
      if (changed) {
        drawingCanvasRef.current?.clearTransientEditingState();
        commitCurrentHistoryState({ assumeChanged: true });
        setSaveState("unsaved");
        const layersNow = layersRef.current, frameNow = currentFrameIndexRef.current, activeNow = activeLayerIdRef.current;
        window.requestAnimationFrame(() => { renderWorkspaceCanvases(layersNow, frameNow, { activeLayerId: activeNow, debugCaller: "multi-frame:write" }); });
      }
      return changed;
    },
    undoOnce: () => { handleUndo(); },
    // (Arthur, Nov 28 19:04: "make the multi-frame tool work if I'm starting from scratch... make the animation longer myself")
    // n empty frames at the END of the layer he is on: the timeline's own "insert blank keyframe" (addTimelineFrame), n times. He
    // stays on the frame he is on. Nothing new happens to a project that the timeline could not already do.
    addOwnFrames: (n, afterFrames = 0) => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current || isApplyingHistoryRef.current) return 0;
      const layerId = activeLayerIdRef.current, back = currentFrameIndexRef.current, count = () => getLayerById(layersRef.current, layerId)?.timelineFrames.length ?? 0;
      let added = 0;
      // (afterFrames: the layer is first made that long - empty frames - so the new ones come AFTER an AI animation of that length)
      const pad = Math.max(0, Math.min(2000, Math.round(afterFrames)) - count());
      for (let k = 0, want = pad + Math.max(0, Math.min(96, Math.round(n))); k < want; k += 1) {
        const before = count(); if (!before) break;
        addTimelineFrame(layerId, "keyframe", before - 1, { blank: true });
        if (count() <= before) break;
        added += 1;
      }
      if (added) switchToFrame(back);
      return added;
    },
    // (the same clamp as the timeline's fps box)
    setFps: (nextFps) => setTimelineFps(Math.max(1, Math.min(60, Math.round(nextFps)))),
    // (V1 AI Animator, Nov 2: a finished animation never interrupts the user — playing is paused for the placement, then resumed)
    isPlaying: () => isTimelinePlayingRef.current,
    pausePlayback: () => { if (!isTimelinePlayingRef.current) return false; handlePauseTimeline(); return true; },
    resumePlayback: () => { if (!isTimelinePlayingRef.current) handlePlayTimeline(); },
    clearCanvas: (request) => clearAiCanvas(request),
    savedAt: () => { const at = Date.parse(activeUnifiedProjectRef.current?.updatedAt ?? ""); return Number.isFinite(at) ? at : null; },   // (reads only)
    hasLayer: (layerId) => layersRef.current.some((layer) => layer.id === layerId && layer.timelineFrames.some((frame) => frame.cellType !== "empty")),   // (reads only)
    pageMap: () => enginePageMap(),
    pageSize: () => { const r = drawingCanvasRef.current?.getPlaybackSurfaceLayout()?.stageDisplayRect; return r && r.width > 0 && r.height > 0 ? [r.width, r.height] : null; },   // (Nov 14) the page's own shape: a new AI animation is made in it
    // (V1 AI Animator, Nov 2 final round: the AI sees the canvas) the current frame's picture on every USER layer (the AI's layers left
    // out; a held cell gives the picture it holds). The frame being drawn on is saved first so a fresh stroke counts. Reads only.
    userFrame: (skip) => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return null;
      saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, { debugCaller: "engineUserFrame" });
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, map = enginePageMap();
      if (!layout?.drawingCanvasWidth || !layout.drawingCanvasHeight || !map) return null;
      const frameIndex = currentFrameIndexRef.current;
      const bitmaps: ImageData[] = [];
      for (const layer of v1UserLayers(layersRef.current.filter((one) => one.name !== BACKGROUND_LAYER_NAME), skip)) {
        const frames = layer.timelineFrames;
        let owner = frameIndex;
        while (owner > 0 && frames[owner] && frames[owner].cellType === "hold" && frames[owner - 1]?.cellType !== "empty" && frames[owner - 1]?.stateId === frames[owner].stateId) owner -= 1;
        const bitmap = frames[owner] && frames[owner].cellType !== "empty" ? rasterInSpace(getUsableBitmap(frames[owner].bitmap), STAGE_PIXEL_SPACE) : null;
        if (bitmap) bitmaps.push(bitmap);
      }
      return { bitmaps, canvas: { width: layout.drawingCanvasWidth, height: layout.drawingCanvasHeight }, map };
    },
    // (V1 AI Animator, Nov 2 night: the AI sees the TIMELINE) up to max frames where the user's own layers change (v1SheetFrames), each
    // frame's pictures on every user layer (a held cell gives the picture it holds). Reads only.
    userSheet: (skip, max) => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return null;
      saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, { debugCaller: "engineUserSheet" });
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, map = enginePageMap();
      if (!layout?.drawingCanvasWidth || !layout.drawingCanvasHeight || !map) return null;
      const users = v1UserLayers(layersRef.current.filter((one) => one.name !== BACKGROUND_LAYER_NAME), skip);
      const ownerOf = (frames: (typeof users)[number]["timelineFrames"], i: number) => {
        let owner = i;
        while (owner > 0 && frames[owner] && frames[owner].cellType === "hold" && frames[owner - 1]?.cellType !== "empty" && frames[owner - 1]?.stateId === frames[owner].stateId) owner -= 1;
        return frames[owner] && frames[owner].cellType !== "empty" ? owner : -1;
      };
      const count = Math.max(0, ...users.map((l) => l.timelineFrames.length));
      const keys = Array.from({ length: count }, (_, i) => users.map((l) => { const o = ownerOf(l.timelineFrames, i); return o < 0 ? "" : `${o}:${l.timelineFrames[o].stateId}`; }).join("|").replace(/^\|+$/, ""));
      const picked = v1SheetFrames(keys, max);
      if (!picked) return null;
      const frames = picked.map((index) => ({ index, bitmaps: users.map((l) => { const o = ownerOf(l.timelineFrames, index); return o < 0 ? null : rasterInSpace(getUsableBitmap(l.timelineFrames[o].bitmap), STAGE_PIXEL_SPACE); }).filter((b): b is ImageData => Boolean(b)) }));
      return { frames, canvas: { width: layout.drawingCanvasWidth, height: layout.drawingCanvasHeight }, map };
    },
    // (Dec 13, Arthur's loop) the last frame that shows any drawing, every layer's picture on it (a held cell gives the picture it holds). Reads only.
    lastFrame: () => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return null;
      saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, { debugCaller: "engineLastFrame" });
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, map = enginePageMap();
      if (!layout?.drawingCanvasWidth || !layout.drawingCanvasHeight || !map) return null;
      const all = layersRef.current.filter((one) => one.name !== BACKGROUND_LAYER_NAME);
      const ownerOf = (frames: (typeof all)[number]["timelineFrames"], i: number) => {
        let owner = i;
        while (owner > 0 && frames[owner] && frames[owner].cellType === "hold" && frames[owner - 1]?.cellType !== "empty" && frames[owner - 1]?.stateId === frames[owner].stateId) owner -= 1;
        return frames[owner] && frames[owner].cellType !== "empty" && frames[owner].bitmap ? owner : -1;
      };
      let index = -1;
      for (const layer of all) for (let i = layer.timelineFrames.length - 1; i > index; i -= 1) if (ownerOf(layer.timelineFrames, i) >= 0) { index = i; break; }
      if (index < 0) return null;
      const bitmaps = all.map((l) => { const o = ownerOf(l.timelineFrames, index); return o < 0 ? null : rasterInSpace(getUsableBitmap(l.timelineFrames[o].bitmap), STAGE_PIXEL_SPACE); }).filter((b): b is ImageData => Boolean(b));
      return bitmaps.length ? { index, bitmaps, canvas: { width: layout.drawingCanvasWidth, height: layout.drawingCanvasHeight }, map } : null;
    },
    // (the same spot on the canvas as placeAnimatorScene gives the AI's pictures; if it ever were another one, the placing says so)
    makePicture: (picture, stage) => {
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, canvasWidth = layout?.drawingCanvasWidth ?? 0, canvasHeight = layout?.drawingCanvasHeight ?? 0, map = enginePageMap();
      if (!layout || !map || canvasWidth <= 0 || canvasHeight <= 0 || layout.worldDisplayRect.width <= 0 || layout.stageDisplayRect.width <= 0 || layout.stageDisplayRect.height <= 0) return null;
      const px = canvasWidth / layout.worldDisplayRect.width;
      return makeEnginePictureAhead(picture, stage, canvasWidth, canvasHeight, map, { whole: true, inkBox: [0, 0, stage[0], stage[1]], pageLeftPx: (layout.stageDisplayRect.left - layout.worldDisplayRect.left) * px, pageWidthPx: layout.stageDisplayRect.width * px, pageTopPx: (layout.stageDisplayRect.top - layout.worldDisplayRect.top) * px, pageHeightPx: layout.stageDisplayRect.height * px }, packNewPicture);
    },
    // (The engine LOOKS at the drawing: a frame's picture on the active layer as page-space ink. A held cell gives the
    // picture it holds; the frame being drawn on is saved first so a fresh stroke counts. Reads only — changes nothing.)
    frameInk: (frameIndex) => {
      if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current) return null;
      if (frameIndex === currentFrameIndexRef.current) saveCurrentFrameSnapshot(currentFrameIndexRef.current, activeLayerIdRef.current, { debugCaller: "engineFrameInk" });
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, map = enginePageMap();
      const frames = getLayerById(layersRef.current, activeLayerIdRef.current)?.timelineFrames ?? [];
      let owner = frameIndex;
      while (owner > 0 && frames[owner] && frames[owner].cellType === "hold" && frames[owner - 1]?.cellType !== "empty" && frames[owner - 1]?.stateId === frames[owner].stateId) owner -= 1;
      const bitmap = frames[owner] && frames[owner].cellType !== "empty" ? rasterInSpace(getUsableBitmap(frames[owner].bitmap), STAGE_PIXEL_SPACE) : null;
      if (!layout?.drawingCanvasWidth || !layout.drawingCanvasHeight || !map || !bitmap) return null;
      // (An engine-drawn figure's head is a Library symbol placed on the cell, not in its picture: drawn in too, the
      // same way the canvas draws it, so the engine can read its own figures again.)
      const instances = symbolInstancesByCellRef.current[`${activeLayerIdRef.current}:${frames[owner].stateId}`] ?? [];
      const stage = layout.stageDisplayRect, world = layout.worldDisplayRect;
      const symbolPresentation = instances.length && stage ? resolveSymbolStagePresentationV2(stage) : null;
      const overlay = symbolPresentation && stage ? {
        pad: 160,
        draw: (ctx: CanvasRenderingContext2D, ink: { x0: number; y0: number; scale: number }) => {
          const pageScale = stage.height / 1080, k = ink.scale / pageScale;
          ctx.setTransform(k, 0, 0, k, -((stage.left + stage.width / 2 - 960 * pageScale) / pageScale + ink.x0) * ink.scale, -(stage.top / pageScale + ink.y0) * ink.scale);
          const drawingView = { centerX: world.left + world.width / 2, centerY: world.top + world.height / 2, perCanvasPixel: world.width / layout.drawingCanvasWidth! };
          drawSymbolInstancesV2(ctx, instances, indexSymbolDefinitionsV2(unifiedCatalogsRef.current.symbols), (instance) => instancePresentationV2(instance, symbolPresentation, drawingView), symbolImageCache.get);
        },
      } : undefined;
      try { return bitmapToInk(bitmap, layout.drawingCanvasWidth, layout.drawingCanvasHeight, map, overlay); } catch { return null; }
    },
  }), [addTimelineFrame, clearAiCanvas, commitCurrentHistoryState, enginePageMap, handlePauseTimeline, handlePlayTimeline, handleUndo, placeAnimatorScene, recordUndoSnapshot, renderWorkspaceCanvases, saveCurrentFrameSnapshot, switchToFrame, symbolImageCache, timelineFps, updateFrameSnapshot]);

  // ---- (Nov 29 16:05, Arthur) H3'S BACKGROUND ON ITS OWN LAYER. When the AI's animation is painted on a place (not the white page),
  // the still place goes on a layer at the very back, "Background" - one picture per camera shot, held across that shot - and the
  // AI's frames are DRAWN see-through wherever they are that place (cutPictures, above). Nothing the AI Animator makes or reads
  // changes: its pictures stay byte for byte, and it is never shown the Background layer (engineUserFrame / engineUserSheet).
  const isAiLayerNow = (layer: WorkspaceLayer) => layer.id === aiLayerForBackground() || isAiLayerName(layer.name);
  const aiLayerOf = (all: WorkspaceLayer[]) => all.filter(isAiLayerNow).sort((p, q) => q.timelineFrames.length - p.timelineFrames.length)[0] ?? null;
  const [aiLayerKnown, setAiLayerKnown] = useState(aiLayerForBackground());
  useEffect(() => subscribeAiLayerForBackground(() => setAiLayerKnown(aiLayerForBackground())), []);
  /** the camera shots of the AI's animation: [first, last] frame of each (one shot = the whole animation when there are no cuts) */
  const cameraShots = useCallback((ai: WorkspaceLayer): [number, number][] => {
    const total = Math.max(1, ai.timelineFrames.length);
    const looks: (Uint8Array | null)[] = [];
    for (let f = 0; f < ai.timelineFrames.length; f += 1) {
      const owner = ai.timelineFrames[resolveStateStartIndex(ai.timelineFrames, f)];
      let bm: ImageData | null = owner?.cellType === "keyframe" && !owner.motionTween && !owner.hasTweenEndpoint ? owner.bitmap : null;
      if (!bm) { try { bm = resolveTimelineBitmap(ai.timelineFrames, f); } catch { bm = null; } }
      looks.push(bm ? cameraLookOf(bm) : null);
    }
    const apart = (p: Uint8Array | null, q: Uint8Array | null) => { if (!p || !q || p === q) return 0; let n = 0; for (let k = 0; k < p.length; k += 1) if (Math.abs(p[k] - q[k]) > 48) n += 1; return n / p.length; };
    const cuts: number[] = []; let last = 0;
    for (let f = 1; f < looks.length; f += 1) {
      if (f - last < 12) continue;   // (a shot is at least half a second: a flash is not a cut)
      if (apart(looks[f - 1], looks[f]) > 0.2 && apart(looks[f - 1], looks[Math.min(looks.length - 1, f + 2)]) > 0.2) { cuts.push(f); last = f; }
    }
    const shots: [number, number][] = []; let start = 0;
    for (const c of cuts) { shots.push([start, c - 1]); start = c; }
    shots.push([start, total - 1]);
    return shots;
  }, []);
  // (the still place of each shot of the AI frames now on the canvas, kept until those frames change)
  const stillsRef = useRef<{ frames: unknown; shots: [number, number][]; stills: (Uint8ClampedArray | null)[]; size: [number, number]; origin: [number, number]; space: { width: number; height: number } } | null>(null);
  /** the Background layer built again: each shot's still place held across that shot (no Undo step of its own) */
  const layoutBackground = useCallback((pictures: (ImageData | null)[], shots: [number, number][], total: number): boolean => {
    if (isTimelinePlayingRef.current || isApplyingGeneratedFramesRef.current || isApplyingHistoryRef.current) return false;
    const old = layersRef.current.find((layer) => layer.name === BACKGROUND_LAYER_NAME) ?? null;
    const timelineFrames: WorkspaceTimelineFrame[] = [];
    shots.forEach(([a, b], k) => {
      const bitmap = pictures[k];
      if (!bitmap) { for (let f = a; f <= b; f += 1) { const id = nextTimelineFrameIdRef.current; nextTimelineFrameIdRef.current += 1; timelineFrames.push(createEmptyTimelineFrame(id)); } return; }
      const keyId = nextTimelineFrameIdRef.current; nextTimelineFrameIdRef.current += 1;
      timelineFrames.push(createTimelineFrame(keyId, "keyframe", "keyframe", keyId, { bitmap, previewUrl: null }));
      for (let f = a + 1; f <= b; f += 1) { const id = nextTimelineFrameIdRef.current; nextTimelineFrameIdRef.current += 1; timelineFrames.push(createSpanContinuationFrame(id, keyId, "frame")); }
    });
    while (timelineFrames.length < total) { const id = nextTimelineFrameIdRef.current; nextTimelineFrameIdRef.current += 1; timelineFrames.push(createEmptyTimelineFrame(id)); }
    let layerId = old?.id ?? "";
    if (!old) { layerId = `layer-${nextLayerNumberRef.current}`; nextLayerNumberRef.current += 1; }
    // (the LAST layer is the one drawn first: the very back)
    const nextLayers = normalizeLayerOrder([...layersRef.current.filter((layer) => layer !== old), { id: layerId, name: BACKGROUND_LAYER_NAME, orderIndex: 0, timelineFrames }]);
    layersRef.current = nextLayers;
    setLayers(nextLayers);
    if (activeLayerIdRef.current === layerId) timelineFramesRef.current = timelineFrames;
    // (Dec 3, found in Chrome: the Undo arrow walked on the spot. This WAS a step of its own, made again after every Undo. Now the step he is on simply has
    // the new Background layer in it: nothing to take back, nothing lost)
    try {
      const at = currentHistoryIndexRef.current, entry = at >= 0 ? historyEntriesRef.current[at] ?? null : null;
      if (!entry) commitCurrentHistoryState({ assumeChanged: true });
      else { historyEntriesRef.current = historyEntriesRef.current.map((e, k) => (k === at ? createHistoryEntryFromWorkspace(entry.owner) : e)); updateHistoryWorkspaceStamp(); syncHistoryAvailability(); }
    } catch (error) { console.warn("[background] history update failed", error); }
    return true;
  }, [commitCurrentHistoryState, createHistoryEntryFromWorkspace, syncHistoryAvailability, updateHistoryWorkspaceStamp]);
  // (the AI's frames on the canvas changed - a new animation, a new version, opened: the still place of each shot is found again,
  // and the Background layer is made or brought up to date. His own drawing on the Background layer is kept while the place is the
  // same place.)
  useEffect(() => {
    const ai = aiLayerOf(layers);
    if (!ai || ai.timelineFrames === stillsRef.current?.frames) return;
    const frames = ai.timelineFrames;
    const t = window.setTimeout(() => {
      if (isTimelinePlayingRef.current) { stillsRef.current = null; return; }   // (looked at again when it stops: see below)
      try {
      const layout = drawingCanvasRef.current?.getPlaybackSurfaceLayout() ?? null, space = { width: Math.round(layout?.drawingCanvasWidth ?? 0), height: Math.round(layout?.drawingCanvasHeight ?? 0) };
      if (space.width <= 0 || space.height <= 0) return;
      // (the AI's pictures are kept cropped, centred in a much bigger drawing world: the place is worked out only on the area the
      // pictures cover - the page - never on the whole world)
      const shots = cameraShots(ai), stills: (Uint8ClampedArray | null)[] = [];
      let l0 = Infinity, t0 = Infinity, r1 = -Infinity, b1 = -Infinity;
      for (const frame of frames) { const bm = frame.bitmap; if (!bm) continue; const box = rasterBoxInSpace(bm, space); if (Math.abs(box.width - bm.width) > 0.5) continue; l0 = Math.min(l0, box.left); t0 = Math.min(t0, box.top); r1 = Math.max(r1, box.left + box.width); b1 = Math.max(b1, box.top + box.height); }
      if (!(r1 > l0 && b1 > t0)) return;
      const gw = Math.ceil(2 * Math.max(space.width / 2 - l0, r1 - space.width / 2)), gh = Math.ceil(2 * Math.max(space.height / 2 - t0, b1 - space.height / 2));
      if (gw * gh > 4_000_000) { console.debug("[background] the pictures cover too big an area:", gw, gh); return; }   // (never more than a big page)
      const gridBox = rasterBoxInSpace({ width: gw, height: gh }, space), gx = Math.round(gridBox.left), gy = Math.round(gridBox.top);
      const size: [number, number] = [gw, gh], origin: [number, number] = [gx, gy];
      for (const [a, b] of shots) {
        const picks: { width: number; height: number; data: Uint8ClampedArray }[] = [], seenOnes = new Set<ImageData>();
        for (let k = 0; k < 7; k += 1) {
          const f = Math.min(b, a + Math.floor(((k + 0.5) * (b - a + 1)) / 7));
          let bm: ImageData | null = null; try { bm = resolveTimelineBitmap(frames, f); } catch { bm = null; }
          if (!bm || seenOnes.has(bm)) continue; seenOnes.add(bm);
          // (each picture on the page's grid at its own offset; one kept at another scale is left out)
          const usable = getUsableBitmap(bm); if (!usable) continue;
          const box = rasterBoxInSpace(bm, space); if (Math.abs(box.width - bm.width) > 0.5 || Math.abs(box.height - bm.height) > 0.5) continue;
          const full = new Uint8ClampedArray(gw * gh * 4), L = Math.round(box.left) - gx, T = Math.round(box.top) - gy;
          for (let y = 0; y < usable.height; y += 1) { const sy = y + T; if (sy < 0 || sy >= gh) continue; const x0 = Math.max(0, -L), x1 = Math.min(usable.width, gw - L); if (x1 > x0) full.set(usable.data.subarray((y * usable.width + x0) * 4, (y * usable.width + x1) * 4), (sy * gw + L + x0) * 4); }
          picks.push({ width: gw, height: gh, data: full });
        }
        let still: Uint8ClampedArray | null = null; try { still = picks.length >= 3 ? stillBackground(picks) : null; } catch (error) { console.warn("[background] still failed", error); still = null; }
        stills.push(still);
      }
      const before = stillsRef.current;
      stillsRef.current = { frames, shots, stills, size, origin, space };
      const total = Math.max(1, ...layersRef.current.filter((layer) => layer.name !== BACKGROUND_LAYER_NAME).map((layer) => layer.timelineFrames.length));
      const old = layersRef.current.find((layer) => layer.name === BACKGROUND_LAYER_NAME) ?? null;
      if (!stills.some(Boolean)) { setCutTick((n) => n + 1); return; }   // (the white page: no Background layer is made)
      // (the same place as the Background layer already shows - he may have drawn on it: kept, only its length follows)
      const firstOld = old?.timelineFrames.find((frame) => frame.cellType === "keyframe" && frame.bitmap)?.bitmap ?? null, first = stills.find(Boolean)!;
      let same = false;
      // (Dec 3) a saved project keeps the layer's picture cropped to what is painted: it is compared where it lies, not only when it has the very same size
      if (firstOld) { const u = getUsableBitmap(firstOld), box = u ? rasterBoxInSpace(firstOld, space) : null; if (u && box && Math.abs(box.width - u.width) <= 0.5 && Math.abs(box.height - u.height) <= 0.5 && u.width * u.height > 0.2 * gw * gh) { const L = Math.round(box.left) - gx, T = Math.round(box.top) - gy; let off = 0, n = 0; for (let y = 3; y < u.height; y += 9) for (let x = 3; x < u.width; x += 11) { const X = x + L, Y = y + T; if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue; const i = 4 * (y * u.width + x), j = 4 * (Y * gw + X); n += 1; if (Math.abs(u.data[i] - first[j]) + Math.abs(u.data[i + 1] - first[j + 1]) + Math.abs(u.data[i + 2] - first[j + 2]) > 60) off += 1; } same = n > 200 && off < 0.15 * n; } }
      // (Dec 3, teal crumbs on the rock while playing: the crystal had been made bigger, the layer still showed the place from before) the AI's pictures changed: the
      // layer is brought up to date - but whatever HE drew on it (what is not the place as it was) stays
      const was = before && before.size[0] === gw && before.size[1] === gh && before.origin[0] === gx && before.origin[1] === gy && before.stills.length === stills.length ? before.stills : null;
      const fresh = (bm: ImageData, prev: Uint8ClampedArray, next: Uint8ClampedArray): ImageData | null => {
        let news = 0; for (let i = 0; i < next.length; i += 4) if (Math.abs(prev[i] - next[i]) + Math.abs(prev[i + 1] - next[i + 1]) + Math.abs(prev[i + 2] - next[i + 2]) > 30) news += 1; if (news < 40) return null;
        const u = getUsableBitmap(bm), box = u ? rasterBoxInSpace(bm, space) : null; if (!u || !box || Math.abs(box.width - u.width) > 0.5 || Math.abs(box.height - u.height) > 0.5) return null;
        const out = new ImageData(new Uint8ClampedArray(next), gw, gh), L = Math.round(box.left) - gx, T = Math.round(box.top) - gy;
        for (let y = 0; y < u.height; y += 1) { const sy = y + T; if (sy < 0 || sy >= gh) continue; for (let x = 0; x < u.width; x += 1) { const sx = x + L; if (sx < 0 || sx >= gw) continue; const i = 4 * (y * u.width + x), j = 4 * (sy * gw + sx); if (Math.abs(u.data[i] - prev[j]) + Math.abs(u.data[i + 1] - prev[j + 1]) + Math.abs(u.data[i + 2] - prev[j + 2]) <= 36 && Math.abs(u.data[i + 3] - prev[j + 3]) < 40) continue; for (let c = 0; c < 4; c += 1) out.data[j + c] = u.data[i + c]; } }
        return out;
      };
      const keptOld = same && old ? old.timelineFrames.filter((frame) => frame.cellType === "keyframe" && frame.bitmap).map((frame) => frame.bitmap as ImageData) : [], renewed = keptOld.map((bm, k) => (was?.[k] && stills[k] ? fresh(bm, was[k]!, stills[k]!) : null));
      if (same && old && old.timelineFrames.length === total && !renewed.some(Boolean)) { setCutTick((n) => n + 1); return; }
      const pictures = stills.map((still) => (still ? new ImageData(new Uint8ClampedArray(still), size[0], size[1]) : null));
      if (same && old) { pictures.forEach((_, k) => { if (keptOld[k]) pictures[k] = renewed[k] ?? keptOld[k]; }); }
      layoutBackground(pictures, shots, total);
      setCutTick((n) => n + 1);
      } catch (error) { console.warn("[background] failed", error); }
    }, 400);
    return () => window.clearTimeout(t);
  }, [aiLayerKnown, cameraShots, layers, layoutBackground]);
  // (which AI pictures are drawn see-through, kept up to date; each one's mask is found a picture at a time in quiet moments)
  const [cutTick, setCutTick] = useState(0);
  useEffect(() => {
    const ai = aiLayerOf(layers), st = stillsRef.current;
    const bg = layers.find((layer) => layer.name === BACKGROUND_LAYER_NAME);
    const on = Boolean(ai && bg && st && ai.timelineFrames === st.frames && st.stills.some(Boolean) && bg.timelineFrames.some((frame) => frame.cellType === "keyframe" && frame.bitmap));
    const todo: ImageData[] = []; let changed = false;
    for (const layer of layers) {
      if (!isAiLayerNow(layer)) continue;
      layer.timelineFrames.forEach((frame, f) => {
        const bitmap = frame.bitmap; if (!bitmap) return;
        const shot = on && st ? st.shots.findIndex(([a, b]) => f >= a && f <= b) : -1, still = shot >= 0 && st ? st.stills[shot] : null;
        let at: { width: number; height: number; left: number; top: number } | null = null;
        if (still && st) { const box = rasterBoxInSpace(bitmap, st.space); if (Math.abs(box.width - bitmap.width) <= 0.5 && Math.abs(box.height - bitmap.height) <= 0.5) at = { width: st.size[0], height: st.size[1], left: Math.round(box.left) - st.origin[0], top: Math.round(box.top) - st.origin[1] }; }
        const want = Boolean(on && layer === ai && still && at);
        if (want && still && at && stillOf.get(bitmap)?.still !== still) { stillOf.set(bitmap, { still, at }); cutMasks.delete(bitmap); }
        if (cutPictures.has(bitmap) !== want) { if (want) cutPictures.add(bitmap); else cutPictures.delete(bitmap); invalidateBitmapRenderCaches(bitmap); changed = true; }
        if (want && !cutMasks.has(bitmap) && !todo.includes(bitmap)) todo.push(bitmap);
      });
    }
    if (cutOn.value !== on) { cutOn.value = on; changed = true; }
    const redraw = () => { if (!isTimelinePlayingRef.current) renderWorkspaceCanvases(layersRef.current, currentFrameIndexRef.current, { activeLayerId: activeLayerIdRef.current, debugCaller: "background-layer" }); };
    if (changed) window.requestAnimationFrame(redraw);
    if (!todo.length) return;
    let stop = false, timer = 0;
    const step = () => {
      if (stop) return;
      if (isTimelinePlayingRef.current) { timer = window.setTimeout(step, 500); return; }
      const bitmap = todo.shift(); if (bitmap) cutMaskOf(bitmap);
      if (todo.length) timer = window.setTimeout(step, 30);
    };
    timer = window.setTimeout(step, 200);
    return () => { stop = true; window.clearTimeout(timer); };
  }, [aiLayerKnown, cutTick, layers, renderWorkspaceCanvases]);

  const handleSaveAs = useCallback(() => {
    requireManualEditorCommand("project.save-as/v2", "DrawingWorkspace.handleSaveAs");
    if (isTimelinePlayingRef.current || saveInFlightRef.current && !backgroundSavePromiseRef.current) {
      return;
    }
    setSaveAsDialog({ name: projectTitle, error: null, submitting: false });
  }, [projectTitle]);

  const cancelSaveAsDialog = useCallback(() => {
    if (saveAsDialog?.submitting) {
      return;
    }
    setSaveAsDialog(null);
  }, [saveAsDialog?.submitting]);

  const submitSaveAsDialog = useCallback(async () => {
    if (!saveAsDialog || saveAsDialog.submitting || isTimelinePlayingRef.current) return;
    if (backgroundSavePromiseRef.current) await backgroundSavePromiseRef.current;
    if (saveInFlightRef.current) return;
    const trimmedProjectName = saveAsDialog.name.trim().normalize("NFC");
    if (!trimmedProjectName) {
      setSaveAsDialog(current => current ? { ...current, error: "Enter a project name." } : current);
      return;
    }
    if (new TextEncoder().encode(trimmedProjectName).byteLength > 512) {
      setSaveAsDialog(current => current ? { ...current, error: "Use a shorter project name." } : current);
      return;
    }

    const capturedWorkspaceInstanceId = workspaceInstanceIdRef.current;
    setSaveAsDialog(current => current ? { ...current, error: null, submitting: true } : current);
    if (!commitCurrentFrameSnapshotWithoutHistory("unified:save-as")) {
      setSaveAsDialog(current => current ? { ...current, error: "Finish the current edit, then try again.", submitting: false } : current);
      return;
    }
    const candidate = buildUnifiedProjectSnapshot(createPersistedProjectSnapshot({ preserveBitmapReferences: true }));
    if (!candidate) {
      setSaveAsDialog(current => current ? { ...current, error: "This project could not be prepared for saving.", submitting: false } : current);
      return;
    }
    saveInFlightRef.current = true;
    try {
      setSaveState("saving");
      const capturedGeneration = documentGenerationRef.current;
      const capturedRecoveryGeneration = recoveryWorkspaceGenerationRef.current;
      if (!ownerId) throw new Error("account_session_required");
      const saved = await withAccountProjectWrite(ownerId, () => createAccountProjectRepositoryV2(ownerId).saveAs(candidate, trimmedProjectName));
      if (!workspaceMountedRef.current || workspaceInstanceIdRef.current !== capturedWorkspaceInstanceId) return;
      activeUnifiedProjectRef.current = saved;
      setActiveUnifiedProject(saved); setProjectId(saved.projectId); setProjectTitle(saved.title);
      setProjectAiMemory(bindDrawingAiProjectMemoryToProject(saved.auxiliary?.drawingAiMemory as DrawingAiProjectMemory | null, saved.projectId));
      if (documentGenerationRef.current === capturedGeneration) {
        const cleared = await clearCoveredRecoveryDraft(candidate, capturedRecoveryGeneration);
        if (accountSaveStatusV1({ officialWriteSucceeded: true, coversCurrentGeneration: documentGenerationRef.current === capturedGeneration, recoveryDraftCleared: cleared }) === "saved") {
          lastConfirmedGenerationRef.current = capturedGeneration;
          accountDirtyRef.current = false;
          accountDirtyHandleRef.current?.setDirty(false);
          setSaveState("saved"); showSaveNotification(saved.title);
        } else setSaveState("unsaved");
      } else setSaveState("unsaved");
      setSaveAsDialog(null);
    } catch (error) {
      if (workspaceMountedRef.current && workspaceInstanceIdRef.current === capturedWorkspaceInstanceId) {
        const tooLarge = error instanceof Error && ["project_too_large", "collection_too_large", "project_limit_reached"].includes(error.message);
        setSaveState(tooLarge ? "too-large" : "failed");
        setSaveAsDialog(current => current ? {
          ...current,
          error: tooLarge ? "This project is too large to save to your account." : "The project could not be saved to your account. Nothing was replaced.",
          submitting: false,
        } : current);
      }
    } finally { saveInFlightRef.current = false; }
  }, [buildUnifiedProjectSnapshot, clearCoveredRecoveryDraft, commitCurrentFrameSnapshotWithoutHistory, createPersistedProjectSnapshot, ownerId, saveAsDialog, showSaveNotification]);

  const handleTextObjectsChange = useCallback((nextTextObjects: DrawingTextObject[]) => {
    requireManualEditorCommand("drawing.text.commit/v1", "DrawingWorkspace.handleTextObjectsChange");
    return updateFrameTextObjects(currentFrameIndexRef.current, nextTextObjects, activeLayerIdRef.current);
  }, [updateFrameTextObjects]);

  const wordsOnFrames = useMemo(() => ({
    frame: currentFrameIndex, fps: timelineFps, total: Math.max(1, ...layers.map((layer) => layer.timelineFrames.length)),
    runOf: (title: DrawingTextObject): [number, number] => { const words = timelineFramesRef.current.map((_, f) => resolveTimelineTextObjects(timelineFramesRef.current, f)), at = currentFrameIndexRef.current; return titleRun(words, at, words[at]?.find((text) => text.id === title.id) ?? title); },
    show: showWordsOnFrames,
  }), [currentFrameIndex, layers, showWordsOnFrames, timelineFps]);

  const workspaceAiContext = useMemo<DrawingAiWorkspaceContext>(() => {
    const activeLayerForContext = activeLayer;
    const activeFrames = activeLayerForContext?.timelineFrames ?? EMPTY_TIMELINE_FRAMES;
    const currentFrame = activeFrames[currentFrameIndex] ?? null;
    const selectedFrame = activeFrames[selectedTimelineIndex] ?? null;
    const currentTweenEditContext = activeLayerForContext
      ? resolveTweenEditContext(activeFrames, currentFrameIndex, activeLayerForContext.id)
      : null;
    const currentBitmap = activeLayerForContext
      ? resolveTimelineBitmap(activeFrames, currentFrameIndex, { tweenEditContext: currentTweenEditContext })
      : null;
    const currentBounds = findOpaqueBitmapBounds(currentBitmap);
    const previousFilledFrameIndex = currentFrameIndex > 0 ? findPreviousFilledIndex(activeFrames, currentFrameIndex - 1) : -1;
    const nextFilledFrameIndex = findNextFilledIndex(activeFrames, currentFrameIndex + 1);
    const currentCanvas = getDrawingCanvas();
    const canvasWidth = currentCanvas?.width ?? currentBitmap?.width ?? 1600;
    const canvasHeight = currentCanvas?.height ?? currentBitmap?.height ?? 900;

    return {
      projectId,
      workspaceIdentity: projectId ?? openedInitialProject.id,
      copiedFromProjectId: activeUnifiedProject.provenance?.kind === "copy" ? activeUnifiedProject.provenance.parentProjectId : null,
      projectGeneration,
      projectTitle,
      activeLayerId: activeLayerForContext?.id ?? activeLayerId,
      activeLayerName: activeLayerForContext?.name ?? "Layer",
      totalLayers: layers.length,
      activeTool,
      timelineFps,
      authoredFrameCount: authoredPlaybackFrameCount,
      currentFrameIndex,
      selectedTimelineIndex,
      currentFrameHasBitmap: Boolean(currentBounds),
      currentFrameBounds: currentBounds && currentBitmap
        ? (() => {
            // (in the stage pixel space, also for a picture saved in an older screen's space)
            const box = rasterBoxInSpace(currentBitmap, STAGE_PIXEL_SPACE), scale = box.width / Math.max(1, currentBitmap.width);
            return {
              left: Math.round(box.left + currentBounds.left * scale),
              top: Math.round(box.top + currentBounds.top * scale),
              width: Math.round(currentBounds.width * scale),
              height: Math.round(currentBounds.height * scale),
            };
          })()
        : null,
      previousFilledFrameIndex: previousFilledFrameIndex >= 0 ? previousFilledFrameIndex : null,
      nextFilledFrameIndex: nextFilledFrameIndex >= 0 ? nextFilledFrameIndex : null,
      currentFrameSound: currentFrame?.soundAttachment
        ? {
            title: currentFrame.soundAttachment.title,
            description: currentFrame.soundAttachment.description,
            timingFeel: currentFrame.soundAttachment.timingFeel,
            intensityFeel: currentFrame.soundAttachment.intensityFeel,
          }
        : null,
      selectedFrameSound: selectedFrame?.soundAttachment
        ? {
            title: selectedFrame.soundAttachment.title,
            description: selectedFrame.soundAttachment.description,
            timingFeel: selectedFrame.soundAttachment.timingFeel,
            intensityFeel: selectedFrame.soundAttachment.intensityFeel,
          }
        : null,
      hasOffCameraAuthoringArea: true,
      cameraAreaDescription:
        "The white stage is the playback camera area. The darker surrounding area is still valid drawable authoring space and can hold off-camera motion.",
      canvasWidth,
      canvasHeight,
    };
  }, [
    activeLayer,
    activeLayerId,
    activeTool,
    activeUnifiedProject.provenance,
    authoredPlaybackFrameCount,
    currentFrameIndex,
    getDrawingCanvas,
    layers.length,
    openedInitialProject.id,
    projectId,
    projectGeneration,
    projectTitle,
    selectedTimelineIndex,
    timelineFps,
  ]);
  const deferredWorkspaceAiContext = useDeferredValue(workspaceAiContext);

  useEffect(() => {
    const root = workspaceAreaRef.current;
    if (!root || isTimelinePlaying) {
      return;
    }

    let autosaveIdleHandle: number | null = null;
    let autosaveTimeoutHandle: ReturnType<typeof setTimeout> | null = null;
    let pending: {
      layerId: string; frameIndex: number; frameId: number; workspaceId: string;
      identity: ReturnType<DrawingCanvasHandle["getAuthoringSnapshotIdentity"]>;
    } | null = null;

    const clearQueuedAutosave = () => {
      if (autosaveIdleHandle !== null && "cancelIdleCallback" in window) window.cancelIdleCallback(autosaveIdleHandle);
      if (autosaveTimeoutHandle !== null) clearTimeout(autosaveTimeoutHandle);
      autosaveIdleHandle = null;
      autosaveTimeoutHandle = null;
    };
    const runQueuedAutosave = () => {
      autosaveIdleHandle = null;
      autosaveTimeoutHandle = null;
      const ticket = pending;
      const handle = drawingCanvasRef.current;
      const current = handle?.getAuthoringSnapshotIdentity();
      if (!ticket || !handle || ticket.workspaceId !== workspaceInstanceIdRef.current ||
          ticket.layerId !== activeLayerIdRef.current || ticket.frameIndex !== currentFrameIndexRef.current ||
          timelineFramesRef.current[ticket.frameIndex]?.id !== ticket.frameId ||
          !isAuthoringSnapshotCurrent(ticket.identity, current, current, `${ticket.layerId}:${ticket.frameIndex}`)) {
        pending = null;
        return;
      }
      if (isApplyingHistoryRef.current || suppressNextWorkspaceAutosaveRef.current || isTimelinePlayingRef.current) {
        suppressNextWorkspaceAutosaveRef.current = false;
        pending = null;
        return;
      }
      if (!handle.hasPendingAuthoringChanges()) { pending = null; return; }
      if (handle.shouldDeferAuthoringSnapshotCapture()) { queueAutosave(); return; }
      pending = null;
      saveCurrentFrameSnapshot(ticket.frameIndex, ticket.layerId, {
        captureOptions: { includePreviewUrl: false, preferIncrementalBitmapCapture: true },
        debugCaller: "workspace:pointerup-autosave",
      });
    };
    const queueAutosave = () => {
      clearQueuedAutosave();
      if ("requestIdleCallback" in window) {
        autosaveIdleHandle = window.requestIdleCallback(runQueuedAutosave, { timeout: POINTERUP_AUTOSAVE_IDLE_TIMEOUT_MS });
      } else {
        autosaveTimeoutHandle = setTimeout(runQueuedAutosave, POINTERUP_AUTOSAVE_IDLE_TIMEOUT_MS);
      }
    };
    const handlePointerDown = () => { pending = null; clearQueuedAutosave(); };
    const handlePointerUp = () => {
      const frameIndex = currentFrameIndexRef.current;
      const frame = timelineFramesRef.current[frameIndex];
      const identity = drawingCanvasRef.current?.getAuthoringSnapshotIdentity();
      if (!identity || !frame || frame.cellType === "empty") return;
      pending = { layerId: activeLayerIdRef.current, frameIndex, frameId: frame.id,
        workspaceId: workspaceInstanceIdRef.current, identity };
      queueAutosave();
    };
    const handlePointerCancel = () => {
      pending = null;
      clearQueuedAutosave();
      // (Phase 7b: the canvas itself finishes a stroke that loses the pointer, keeping what was drawn.)
    };
    root.addEventListener("pointerdown", handlePointerDown);
    root.addEventListener("pointerup", handlePointerUp);
    root.addEventListener("pointercancel", handlePointerCancel);
    return () => {
      pending = null;
      clearQueuedAutosave();
      root.removeEventListener("pointerdown", handlePointerDown);
      root.removeEventListener("pointerup", handlePointerUp);
      root.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [isTimelinePlaying, saveCurrentFrameSnapshot]);

  const onionFramePreviews = useMemo(() => {
    if (!isOnionEnabled || isTimelinePlaying) {
      return {
        previous: EMPTY_ONION_FRAME_PREVIEW,
        next: EMPTY_ONION_FRAME_PREVIEW,
      };
    }

    const onionAnchorIndex = selectedTimelineIndex;
    const owners = { layerId: activeLayerId, sticks: stickByCell, symbols: symbolInstancesByCell };
    const currentPreview = resolveOnionFramePreview(timelineFrames, onionAnchorIndex, owners);
    const previousPreview = resolveOnionNeighborPreview(timelineFrames, onionAnchorIndex, "previous", currentPreview, owners);
    const nextPreview = resolveOnionNeighborPreview(timelineFrames, onionAnchorIndex, "next", currentPreview, owners);
    const shouldCollapseDuplicateNeighbors =
      onionFramePreviewHasContent(previousPreview) &&
      onionFramePreviewHasContent(nextPreview) &&
      onionFramePreviewsEqual(previousPreview, nextPreview);

    return {
      previous: previousPreview,
      next: shouldCollapseDuplicateNeighbors ? EMPTY_ONION_FRAME_PREVIEW : nextPreview,
    };
  }, [activeLayerId, isOnionEnabled, isTimelinePlaying, selectedTimelineIndex, timelineFrames, stickByCell, symbolInstancesByCell]);

  const previousFrameBitmap = onionFramePreviews.previous.bitmap;
  const nextFrameBitmap = onionFramePreviews.next.bitmap;
  const previousFrameTextObjects = onionFramePreviews.previous.textObjects;
  const nextFrameTextObjects = onionFramePreviews.next.textObjects;

  useLayoutEffect(() => {
    drawingCanvasRef.current?.setOnionOverlayContent({
      previousBitmap: previousFrameBitmap && framePixels(previousFrameBitmap),
      nextBitmap: nextFrameBitmap && framePixels(nextFrameBitmap),
      previousTextObjects: previousFrameTextObjects,
      nextTextObjects: nextFrameTextObjects,
      previousStickContent: onionFramePreviews.previous.stickContent ?? null,
      nextStickContent: onionFramePreviews.next.stickContent ?? null,
      previousSymbolInstances: onionFramePreviews.previous.symbolInstances ?? EMPTY_ONION_FRAME_PREVIEW.symbolInstances!,
      nextSymbolInstances: onionFramePreviews.next.symbolInstances ?? EMPTY_ONION_FRAME_PREVIEW.symbolInstances!,
    });
  }, [nextFrameBitmap, nextFrameTextObjects, previousFrameBitmap, previousFrameTextObjects, onionFramePreviews]);

  const activeFrameTextObjects = useMemo(
    () => { const words = resolveTimelineTextObjects(timelineFrames, currentFrameIndex); return words.some((text) => wordsIn(text, textWorld) !== text) ? words.map((text) => wordsIn(text, textWorld)) : words; },
    [currentFrameIndex, textWorld, timelineFrames],
  );
  const activeStickCellKey = useMemo(() => {
    const frame = activeLayer?.timelineFrames[currentFrameIndex] ?? null;
    return frame ? `${activeLayer!.id}:${frame.stateId}` : "";
  }, [activeLayer, currentFrameIndex]);
  const activeUnifiedStickContent = useMemo<StickFigureFrameContent>(() => structuredClone(stickByCell[activeStickCellKey] ?? { figures: [], structureGraph: { joints: [], limbs: [], activeJointId: null } }), [activeStickCellKey, stickByCell]);
  const runCompoundAuthoringAction = useCallback((mutate: () => boolean) => {
    const previous = {
      layers: layersRef.current, frames: timelineFramesRef.current,
      stick: stickByCellRef.current, catalogs: unifiedCatalogsRef.current, instances: symbolInstancesByCellRef.current,
      history: historyEntriesRef.current, index: currentHistoryIndexRef.current,
      localHistory: new Map(localDrawingHistoryRef.current), stamp: historyWorkspaceStampRef.current,
      rowSource: timelineRowLayersSourceRef.current,
    };
    try {
      if (!mutate()) throw new Error("compound_authoring_action_rejected");
      return true;
    } catch {
      layersRef.current = previous.layers; timelineFramesRef.current = previous.frames;
      stickByCellRef.current = previous.stick; unifiedCatalogsRef.current = previous.catalogs;
      symbolInstancesByCellRef.current = previous.instances; historyEntriesRef.current = previous.history;
      currentHistoryIndexRef.current = previous.index; localDrawingHistoryRef.current = previous.localHistory;
      historyWorkspaceStampRef.current = previous.stamp; timelineRowLayersSourceRef.current = previous.rowSource;
      setLayers(previous.layers); setStickByCell(previous.stick); setUnifiedCatalogs(previous.catalogs);
      setSymbolInstancesByCell(previous.instances);
      try {
        drawingCanvasRef.current?.clearTransientEditingState();
        renderWorkspaceCanvases(previous.layers, currentFrameIndexRef.current, { activeLayerId: activeLayerIdRef.current, debugCaller: "compound-action:rollback" });
      } catch { /* Retain the complete document and report the failed presentation. */ }
      syncHistoryAvailability(); setSaveState("failed");
      return false;
    }
  }, [renderWorkspaceCanvases, syncHistoryAvailability]);
  const commitUnifiedStickContent = useCallback((content: StickFigureFrameContent) => {
    if (!activeStickCellKey || isTimelinePlayingRef.current || isApplyingHistoryRef.current) return;
    recordUndoSnapshot();
    const next = { ...stickByCellRef.current, [activeStickCellKey]: structuredClone(content) };
    stickByCellRef.current = next; setStickByCell(next); setSaveState("unsaved");
    commitCurrentHistoryState({ assumeChanged: true });
  }, [activeStickCellKey, commitCurrentHistoryState, recordUndoSnapshot]);
  const commitUnifiedSelectionAction = useCallback((action: {
    drawingChanged: boolean;
    stickContent: StickFigureFrameContent | null;
  }) => {
    if (!activeStickCellKey || isTimelinePlayingRef.current || isApplyingHistoryRef.current) return false;
    const currentFrame = timelineFramesRef.current[currentFrameIndexRef.current] ?? null;
    if (!currentFrame || currentFrame.cellType === "empty") return false;
    const currentStickContent = stickByCellRef.current[activeStickCellKey] ?? {
      figures: [],
      structureGraph: { joints: [], limbs: [], activeJointId: null },
    };
    const stickChanged = Boolean(
      action.stickContent &&
      JSON.stringify(action.stickContent) !== JSON.stringify(currentStickContent),
    );
    if (!action.drawingChanged && !stickChanged) return false;

    return runCompoundAuthoringAction(() => {
    recordUndoSnapshot();
    if (action.drawingChanged) {
      const persisted = saveCurrentFrameSnapshot(
        currentFrameIndexRef.current,
        activeLayerIdRef.current,
        {
          captureOptions: { includePreviewUrl: false, preferIncrementalBitmapCapture: false },
          debugCaller: "unified-selection-action",
          forceCapture: true,
          deferHistory: true,
        },
      );
      if (!persisted) return false;
    }
    if (stickChanged && action.stickContent) {
      const nextStickByCell = {
        ...stickByCellRef.current,
        [activeStickCellKey]: structuredClone(action.stickContent),
      };
      stickByCellRef.current = nextStickByCell;
      setStickByCell(nextStickByCell);
    }
    setSaveState("unsaved");
    commitCurrentHistoryState({ assumeChanged: true });
    return true;
    });
  }, [activeStickCellKey, commitCurrentHistoryState, recordUndoSnapshot, runCompoundAuthoringAction, saveCurrentFrameSnapshot]);
  const activeUnifiedSymbolInstances = useMemo(
    () => structuredClone(symbolInstancesByCell[activeStickCellKey] ?? []),
    [activeStickCellKey, symbolInstancesByCell],
  );
  const createUnifiedSymbolDefinition = useCallback(async (draft: {
    name: string;
    sourceCategory: UnifiedSymbolSourceCategoryV2;
    width: number;
    height: number;
    pngDataUrl: string;
    structuredPayload?: import("@/src/lib/animation/unifiedAnimationContractV2").UnifiedStructuredSymbolPayloadV2;
  }, sourceRemoval: {
    drawingChanged: boolean;
    stickContent: StickFigureFrameContent | null;
    textObjects: DrawingTextObject[] | null;
  } | null) => {
    requireManualEditorCommand("symbol.definition.create/v1", "DrawingWorkspace.createUnifiedSymbolDefinition");
    if (isTimelinePlayingRef.current || isApplyingHistoryRef.current) return false;
    const activeFrame = timelineFramesRef.current[currentFrameIndexRef.current] ?? null;
    if (!activeFrame || activeFrame.cellType === "empty") return false;
    const requiresFrameMutation = Boolean(
      sourceRemoval?.drawingChanged ||
      sourceRemoval?.stickContent ||
      sourceRemoval?.textObjects,
    );
    const activeStateIndex = requiresFrameMutation
      ? resolveStateStartIndex(timelineFramesRef.current, currentFrameIndexRef.current)
      : -1;
    if (requiresFrameMutation && activeStateIndex < 0) return false;
    if (sourceRemoval?.stickContent && !activeStickCellKey) return false;

    const definition = await createBitmapSymbolDefinitionV2({
      definitionId: crypto.randomUUID(),
      ...draft,
    });
    let nextCatalogs: UnifiedProjectCatalogsV2;
    try {
      nextCatalogs = appendSymbolDefinitionV2(unifiedCatalogsRef.current, definition);
    } catch {
      return false;
    }

    // One parent-owned command: capture the pre-conversion workspace once,
    // then apply source removal and catalog insertion before committing once.
    return runCompoundAuthoringAction(() => {
    recordUndoSnapshot();
    if (sourceRemoval?.drawingChanged) {
      const persisted = saveCurrentFrameSnapshot(
        currentFrameIndexRef.current,
        activeLayerIdRef.current,
        {
          captureOptions: { includePreviewUrl: false, preferIncrementalBitmapCapture: false },
          debugCaller: "convert-selection-to-symbol",
          forceCapture: true,
          deferHistory: true,
        },
      );
      if (!persisted) return false;
    }
    if (sourceRemoval?.textObjects) {
      const currentFrames = getLayerById(layersRef.current, activeLayerIdRef.current)?.timelineFrames ?? [];
      const currentStateIndex = resolveStateStartIndex(currentFrames, currentFrameIndexRef.current);
      const currentStateFrame = currentFrames[currentStateIndex] ?? null;
      if (!currentStateFrame) return false;
      const nextFrames = currentFrames.slice();
      nextFrames[currentStateIndex] = {
        ...currentStateFrame,
        textObjects: cloneWorkspaceTextObjects(sourceRemoval.textObjects),
      };
      replaceLayerFrames(activeLayerIdRef.current, nextFrames, {
        preserveTimelineRowView: timelineFrameMatchesRowView(nextFrames[currentStateIndex], currentStateFrame),
      });
      timelineFramesRef.current = nextFrames;
    }
    if (sourceRemoval?.stickContent) {
      const nextStickByCell = {
        ...stickByCellRef.current,
        [activeStickCellKey]: structuredClone(sourceRemoval.stickContent),
      };
      stickByCellRef.current = nextStickByCell;
      setStickByCell(nextStickByCell);
    }
    unifiedCatalogsRef.current = nextCatalogs;
    setUnifiedCatalogs(nextCatalogs);
    setSaveState("unsaved");
    commitCurrentHistoryState({ assumeChanged: true });
    return true;
    });
  }, [activeStickCellKey, commitCurrentHistoryState, recordUndoSnapshot, replaceLayerFrames, runCompoundAuthoringAction, saveCurrentFrameSnapshot]);
  const importUnifiedAssets = useCallback((assets: UnifiedProjectAssetV2[]) => {
    requireManualEditorCommand("asset.catalog.import/v1", "DrawingWorkspace.importUnifiedAssets");
    if (assets.length === 0 || isTimelinePlayingRef.current || isApplyingHistoryRef.current) return false;
    let nextCatalogs: UnifiedProjectCatalogsV2;
    try {
      nextCatalogs = appendProjectAssetsV2(unifiedCatalogsRef.current, assets);
    } catch {
      return false;
    }
    recordUndoSnapshot();
    unifiedCatalogsRef.current = nextCatalogs;
    setUnifiedCatalogs(nextCatalogs);
    setSaveState("unsaved");
    window.requestAnimationFrame(() => commitCurrentHistoryState({ assumeChanged: true }));
    return true;
  }, [commitCurrentHistoryState, recordUndoSnapshot]);
  const removeUnifiedAsset = useCallback((assetId: string, referenced: boolean) => {
    requireManualEditorCommand("delete-asset", "DrawingWorkspace.removeUnifiedAsset");
    if (isTimelinePlayingRef.current || isApplyingHistoryRef.current) return false;
    const availableTargetIds = unifiedCatalogsRef.current.assets.map(asset => asset.assetId);
    if (!authorizeDestructiveCommand({ commandId: "delete-asset", targetIds: [assetId], availableTargetIds, referenced }).allowed) return false;
    let nextCatalogs: UnifiedProjectCatalogsV2;
    try {
      nextCatalogs = removeProjectAssetV2(unifiedCatalogsRef.current, assetId, referenced ? new Set([assetId]) : new Set());
    } catch {
      return false;
    }
    recordUndoSnapshot();
    unifiedCatalogsRef.current = nextCatalogs;
    setUnifiedCatalogs(nextCatalogs);
    setSaveState("unsaved");
    commitCurrentHistoryState({ assumeChanged: true });
    return true;
  }, [commitCurrentHistoryState, recordUndoSnapshot]);
  const removeUnifiedSymbolDefinition = useCallback((definitionId: string) => {
    requireManualEditorCommand("delete-definition", "DrawingWorkspace.removeUnifiedSymbolDefinition");
    if (isTimelinePlayingRef.current || isApplyingHistoryRef.current) return false;
    const referencedDefinitionIds = new Set(
      Object.values(symbolInstancesByCellRef.current).flat().map(instance => instance.definitionId),
    );
    if (!authorizeDestructiveCommand({ commandId: "delete-definition", targetIds: [definitionId],
      availableTargetIds: unifiedCatalogsRef.current.symbols.map(symbol => symbol.definitionId),
      referenced: referencedDefinitionIds.has(definitionId) }).allowed) return false;
    let nextCatalogs: UnifiedProjectCatalogsV2;
    try {
      nextCatalogs = removeSymbolDefinitionV2(unifiedCatalogsRef.current, definitionId, referencedDefinitionIds);
    } catch {
      return false;
    }
    recordUndoSnapshot();
    unifiedCatalogsRef.current = nextCatalogs;
    setUnifiedCatalogs(nextCatalogs);
    setSaveState("unsaved");
    commitCurrentHistoryState({ assumeChanged: true });
    return true;
  }, [commitCurrentHistoryState, recordUndoSnapshot]);
  const commitUnifiedSymbolInstances = useCallback((instances: UnifiedSymbolInstanceItemV2[]) => {
    requireManualEditorCommand("symbol.instances.commit/v1", "DrawingWorkspace.commitUnifiedSymbolInstances");
    if (!activeStickCellKey || isTimelinePlayingRef.current || isApplyingHistoryRef.current) return false;
    // An empty timeline cell is not saved, so a symbol added there would silently disappear.
    // Changing or removing instances that are already there stays allowed.
    const activeFrame = timelineFramesRef.current[currentFrameIndexRef.current] ?? null;
    const existingItemIds = new Set((symbolInstancesByCellRef.current[activeStickCellKey] ?? []).map((instance) => instance.itemId));
    if ((!activeFrame || activeFrame.cellType === "empty") && instances.some((instance) => !existingItemIds.has(instance.itemId))) return false;
    recordUndoSnapshot();
    const next = { ...symbolInstancesByCellRef.current, [activeStickCellKey]: structuredClone(instances) };
    symbolInstancesByCellRef.current = next;
    setSymbolInstancesByCell(next);
    setSaveState("unsaved");
    commitCurrentHistoryState({ assumeChanged: true });
    return true;
  }, [activeStickCellKey, commitCurrentHistoryState, recordUndoSnapshot]);
  const canEditTextInCurrentFrame = useMemo(() => {
    if (isTimelinePlaying || activeTweenEditContext?.side === "end") {
      return false;
    }

    const frame = timelineFrames[currentFrameIndex] ?? null;
    return Boolean(frame && frame.cellType !== "empty");
  }, [activeTweenEditContext, currentFrameIndex, isTimelinePlaying, timelineFrames]);

  const activeTweenGuide = useMemo((): TweenGuide | null => {
    if (isTimelinePlaying || activeTweenEditContext) {
      return null;
    }

    const focusIndexCandidates = [selectedTimelineIndex, currentFrameIndex];

    for (const focusIndex of focusIndexCandidates) {
      const segment = findTweenGuideSegment(timelineFrames, focusIndex);
      if (!segment) {
        continue;
      }

      const storedOwnerFrame = timelineFrames[segment.ownerIndex];
      if (!storedOwnerFrame?.bitmap || !storedOwnerFrame.tweenEndBitmap) {
        continue;
      }
      // (both ends read in the stage pixel space)
      const ownerFrame = { bitmap: rasterInSpace(storedOwnerFrame.bitmap, STAGE_PIXEL_SPACE), tweenEndBitmap: rasterInSpace(storedOwnerFrame.tweenEndBitmap, STAGE_PIXEL_SPACE) };

      const startBounds = findOpaqueBitmapBounds(ownerFrame.bitmap);
      const endBounds = findOpaqueBitmapBounds(ownerFrame.tweenEndBitmap);

      if (!startBounds || !endBounds) {
        continue;
      }

      // Compact pictures: move both boxes into full-size coordinates.
      const startReference = resolveRasterReferenceSize(ownerFrame.bitmap);
      const endReference = resolveRasterReferenceSize(ownerFrame.tweenEndBitmap);
      const stageWidth = Math.max(startReference.width, endReference.width);
      const stageHeight = Math.max(startReference.height, endReference.height);
      const toStage = (bounds: BitmapBounds, bitmap: ImageData) => ({
        ...bounds,
        left: bounds.left + compactOrigin(stageWidth, bitmap.width),
        top: bounds.top + compactOrigin(stageHeight, bitmap.height),
      });
      return {
        startIndex: segment.startIndex,
        endIndex: segment.endIndex,
        stageWidth,
        stageHeight,
        startBounds: toStage(startBounds, ownerFrame.bitmap),
        endBounds: toStage(endBounds, ownerFrame.tweenEndBitmap),
      };
    }

    return null;
  }, [activeTweenEditContext, currentFrameIndex, isTimelinePlaying, selectedTimelineIndex, timelineFrames]);

  useLayoutEffect(() => {
    if (!activeTweenGuide) {
      setCanvasOverlayRect(null);
      return;
    }

    let rafId = 0;
    const updateRect = () => {
      const nextStageRect = measureCanvasOverlayRect();
      setCanvasOverlayRect((previousRect) => (sameOverlayRect(previousRect, nextStageRect) ? previousRect : nextStageRect));
    };

    const loop = () => {
      updateRect();
      rafId = window.requestAnimationFrame(loop);
    };

    updateRect();
    rafId = window.requestAnimationFrame(loop);
    window.addEventListener("resize", updateRect);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", updateRect);
    };
  }, [activeTweenGuide, measureCanvasOverlayRect]);

  const tweenGuideOverlay = useMemo(() => {
    if (!canvasOverlayRect || !activeTweenGuide) {
      return null;
    }

    const scaleX = canvasOverlayRect.width / activeTweenGuide.stageWidth;
    const scaleY = canvasOverlayRect.height / activeTweenGuide.stageHeight;
    const startCenterX =
      canvasOverlayRect.left + (activeTweenGuide.startBounds.left + activeTweenGuide.startBounds.width / 2) * scaleX;
    const startCenterY =
      canvasOverlayRect.top + (activeTweenGuide.startBounds.top + activeTweenGuide.startBounds.height / 2) * scaleY;
    const endCenterX =
      canvasOverlayRect.left + (activeTweenGuide.endBounds.left + activeTweenGuide.endBounds.width / 2) * scaleX;
    const endCenterY =
      canvasOverlayRect.top + (activeTweenGuide.endBounds.top + activeTweenGuide.endBounds.height / 2) * scaleY;

    return {
      startCenterX,
      startCenterY,
      endCenterX,
      endCenterY,
      startRect: {
        left: canvasOverlayRect.left + activeTweenGuide.startBounds.left * scaleX,
        top: canvasOverlayRect.top + activeTweenGuide.startBounds.top * scaleY,
        width: activeTweenGuide.startBounds.width * scaleX,
        height: activeTweenGuide.startBounds.height * scaleY,
      },
      endRect: {
        left: canvasOverlayRect.left + activeTweenGuide.endBounds.left * scaleX,
        top: canvasOverlayRect.top + activeTweenGuide.endBounds.top * scaleY,
        width: activeTweenGuide.endBounds.width * scaleX,
        height: activeTweenGuide.endBounds.height * scaleY,
      },
    };
  }, [activeTweenGuide, canvasOverlayRect]);

  // SPEC-0020 Phase 4 (Arthur): Edit / View / Window / Help menus and keyboard shortcuts, all using the
  // editor's existing actions (nothing new happens to projects that the timeline/canvas couldn't already do).
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  const mod = isMac ? "⌘" : "Ctrl+";
  const insertAtSelection = useCallback((kind: "frame" | "keyframe", blank = false) => {
    if (isTimelinePlayingRef.current) return;
    addTimelineFrame(activeLayerIdRef.current, kind, selectedTimelineIndexRef.current, blank ? { blank: true } : undefined);
  }, [addTimelineFrame]);
  const togglePlayback = useCallback(() => {
    if (isTimelinePlayingRef.current) handlePauseTimeline(); else handlePlayTimeline();
  }, [handlePauseTimeline, handlePlayTimeline]);
  const editorMenus = useMemo<TopBarMenu[]>(() => [
    { label: "Edit", items: [
      { label: "Undo", shortcut: `${mod}Z`, onSelect: handleUndo, disabled: isTimelinePlaying || !canUndoHistory },
      { label: "Redo", shortcut: isMac ? "⇧⌘Z" : "Ctrl+Y", onSelect: handleRedo, disabled: isTimelinePlaying || !canRedoHistory },
      { kind: "separator" },
      { label: "Insert Frame", shortcut: "F5", onSelect: () => insertAtSelection("frame"), disabled: isTimelinePlaying },
      { label: "Insert Keyframe", shortcut: "F6", onSelect: () => insertAtSelection("keyframe"), disabled: isTimelinePlaying },
      { label: "Insert Blank Keyframe", shortcut: "F7", onSelect: () => insertAtSelection("keyframe", true), disabled: isTimelinePlaying },
      { kind: "separator" },
      { label: "Copy Frame", onSelect: () => { copyTimelineFrame(activeLayerIdRef.current, selectedTimelineIndexRef.current); }, disabled: isTimelinePlaying },
      { label: "Paste Frame", onSelect: () => { pasteTimelineFrame(activeLayerIdRef.current, selectedTimelineIndexRef.current); }, disabled: isTimelinePlaying || !hasCopiedTimelineFrame },
      { label: "Remove Frame", onSelect: () => { removeTimelineFrame(activeLayerIdRef.current, selectedTimelineIndexRef.current); }, disabled: isTimelinePlaying },
    ] },
    { label: "View", items: [
      { label: "Zoom In", shortcut: `${mod}+`, onSelect: () => drawingCanvasRef.current?.zoomBy(1.25) },
      { label: "Zoom Out", shortcut: `${mod}−`, onSelect: () => drawingCanvasRef.current?.zoomBy(0.8) },
      { label: "Reset View", shortcut: `${mod}0`, onSelect: () => drawingCanvasRef.current?.resetView() },
      { kind: "separator" },
      { label: "Onion Skin", checked: isOnionEnabled, onSelect: handleToggleOnion },
      { label: isTimelinePlaying ? "Pause" : "Play", shortcut: "Enter", onSelect: togglePlayback },
    ] },
    { label: "Window", items: [
      { label: "Properties", onSelect: () => drawingCanvasRef.current?.showPanel("Properties") },
      { label: "Library", onSelect: () => drawingCanvasRef.current?.showPanel("Library") },
      { label: "Assets", onSelect: () => drawingCanvasRef.current?.showPanel("Assets") },
      { kind: "separator" },
      { label: "New Layer", onSelect: addLayer, disabled: isTimelinePlaying },
      { label: "Delete Layer", onSelect: () => deleteActiveLayer(), disabled: isTimelinePlaying },
    ] },
    { label: "Help", items: [
      // (Dec 4) Help me: the next step for where he is, at once, and ask anything (the same as the Help me button)
      { label: "Help me", onSelect: () => window.dispatchEvent(new CustomEvent(OPEN_HELP_EVENT, { detail: "now" })) },
      { label: "Ask the Assistant", onSelect: () => setIsAssistantOpen(true) },
      // SPEC-0027 (Nov 26): the help bubble steps aside in the editor; this opens its "Talk to a person" over the editor.
      { label: "Talk to a person", onSelect: () => window.dispatchEvent(new CustomEvent(OPEN_HELP_EVENT, { detail: "person" })) },
      { label: "Keyboard Shortcuts", onSelect: () => setIsShortcutsOpen(true) },
    ] },
  ], [addLayer, canRedoHistory, canUndoHistory, copyTimelineFrame, deleteActiveLayer, handleRedo, handleToggleOnion, handleUndo,
    hasCopiedTimelineFrame, insertAtSelection, isMac, isOnionEnabled, isTimelinePlaying, layers.length, mod, pasteTimelineFrame,
    removeTimelineFrame, togglePlayback]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isAssistantOpen || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (typing) return;
      const key = event.key.toLowerCase();
      const command = event.metaKey || event.ctrlKey;
      // SPEC-0020 Phase 4 (Arthur): File menu shortcuts too. Matched by physical key (Option changes event.key).
      if (command && event.code === "KeyS" && event.altKey && onExit) { event.preventDefault(); void saveAndExit(); return; }
      if (command && event.code === "KeyS" && event.shiftKey) { event.preventDefault(); handleSaveAs(); return; }
      if (command && event.code === "KeyS") { event.preventDefault(); void saveProject(); return; }
      if (command && event.code === "KeyE" && onExport) { event.preventDefault(); void exportProject(); return; }
      if (command && key === "z" && !event.shiftKey) { event.preventDefault(); if (!isTimelinePlayingRef.current) handleUndo(); return; }
      if (command && ((key === "z" && event.shiftKey) || key === "y")) { event.preventDefault(); if (!isTimelinePlayingRef.current) handleRedo(); return; }
      // Copy / paste frames (Arthur): picked frames are handled in the timeline; otherwise the current frame.
      // A selection on the drawing (Select / Lasso / Knife) wins: Copy remembers its pixels, Paste puts a selected copy on
      // the frame you are on (any frame, same spot; nudged on the same frame so you can see it). Otherwise frames.
      if (command && !event.shiftKey && key === "c") {
        const canvas = drawingCanvasRef.current;
        if (canvas?.hasCopyableSelection()) {
          event.preventDefault();
          drawingSelectionCopiedRef.current = canvas.copySelectionToClipboard() ? "pixels" : "duplicate";
          drawingSelectionCopiedFromRef.current = `${activeLayerIdRef.current}:${selectedTimelineIndexRef.current}`;
          return;
        }
        drawingSelectionCopiedRef.current = null;
        if (!isTimelinePlayingRef.current) { event.preventDefault(); copyTimelineFrame(activeLayerIdRef.current, selectedTimelineIndexRef.current); }
        return;
      }
      if (command && !event.shiftKey && key === "v") {
        const canvas = drawingCanvasRef.current;
        if (drawingSelectionCopiedRef.current === "pixels" && canvas?.hasSelectionClipboard() && !isTimelinePlayingRef.current) {
          event.preventDefault();
          const here = `${activeLayerIdRef.current}:${selectedTimelineIndexRef.current}`;
          canvas.pasteSelectionClipboard(here === drawingSelectionCopiedFromRef.current ? 16 : 0);
          return;
        }
        if (drawingSelectionCopiedRef.current === "duplicate" && canvas?.hasCopyableSelection()) {
          event.preventDefault();
          canvas.duplicateActiveSelection();
          return;
        }
        if (!isTimelinePlayingRef.current && copiedTimelineFrameRef.current) { event.preventDefault(); pasteTimelineFrame(activeLayerIdRef.current, selectedTimelineIndexRef.current); }
        return;
      }
      if (command && (key === "=" || key === "+")) { event.preventDefault(); drawingCanvasRef.current?.zoomBy(1.25); return; }
      if (command && (key === "-" || key === "_")) { event.preventDefault(); drawingCanvasRef.current?.zoomBy(0.8); return; }
      if (command && key === "0") { event.preventDefault(); drawingCanvasRef.current?.resetView(); return; }
      if (command || event.altKey) return;
      // Tool letters (Arthur): M select (mouse), L lasso, P pencil, E eraser, F fill, T text, S shape, K knife.
      const toolForKey: Record<string, DrawingToolName> = { m: "Select", l: "Lasso", p: "Brush", e: "Eraser", f: "Fill", t: "Text", s: "Shape", k: "Knife" };
      if (!event.shiftKey && !event.repeat && toolForKey[key]) {
        event.preventDefault();
        activateDrawingTool(toolForKey[key]);
        return;
      }
      if ((event.key === "Delete" || event.key === "Backspace") && !isTimelinePlayingRef.current && drawingCanvasRef.current?.deleteActiveSelection()) {
        event.preventDefault();
        return;
      }
      if (event.key === "F5") { event.preventDefault(); insertAtSelection("frame"); return; }
      if (event.key === "F6") { event.preventDefault(); insertAtSelection("keyframe"); return; }
      if (event.key === "F7") { event.preventDefault(); insertAtSelection("keyframe", true); return; }
      if (event.key === "Enter" && target?.tagName !== "BUTTON") { event.preventDefault(); togglePlayback(); }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activateDrawingTool, copyTimelineFrame, pasteTimelineFrame, exportProject, handleRedo, handleSaveAs, handleUndo, insertAtSelection, isAssistantOpen, onExit, onExport, saveAndExit, saveProject, togglePlayback]);

  return (
    <>
    {isAssistantOpen && (
      <div data-workspace-theme-exempt="true" style={{ position: "fixed", inset: 0, zIndex: 1000, display: "flex", background: "var(--da-page, #111113)" }}>
        <DiamondAssistantScreen onClose={() => setIsAssistantOpen(false)} />
      </div>
    )}
    {(layerDeleteRequest || layerDeleteNotice) && (
      <div role="presentation" className={workspaceThemeStyles.workspace} onClick={() => { setLayerDeleteRequest(null); setLayerDeleteNotice(null); }} style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", background: "var(--da-scrim, var(--da-scrim))" }}>
        <div role="alertdialog" aria-modal="true" className={layerDeleteRequest ? "da-danger-dialog" : undefined} aria-label={layerDeleteRequest ? "Delete layer" : "Layer"} onClick={(event) => event.stopPropagation()} style={{ width: "min(420px, calc(100vw - 32px))", padding: 22, border: "1px solid var(--da-line, #2c2c32)", borderRadius: 16, background: "var(--da-panel, #1a1a1e)", color: "var(--da-text, #f5f5f6)", boxShadow: "var(--da-shadow-pop, 0 18px 44px rgba(0,0,0,.45))", display: "grid", gap: 12 }}>
          {layerDeleteRequest ? (
            <>
              <strong style={{ fontSize: 18 }}>Delete &ldquo;{layerDeleteRequest.name}&rdquo;?</strong>
              <p style={{ margin: 0, color: "var(--da-text-2, #d2d2d7)", fontSize: 14, lineHeight: 1.5 }}>
                {layerDeleteRequest.isOnlyLayer ? "It's your only layer, so a new empty layer takes its place. " : ""}You can bring it back with Undo.
              </p>
              <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
                <button type="button" autoFocus onClick={() => setLayerDeleteRequest(null)} style={{ minHeight: 38, padding: "0 16px", border: "1px solid var(--da-border, #2c2c32)", borderRadius: 10, background: "var(--da-panel, #1a1a1e)", color: "var(--da-text-2, #d2d2d7)", font: "inherit", fontWeight: 650, cursor: "pointer" }}>Cancel</button>
                <button type="button" data-hover="danger" onClick={() => { const request = layerDeleteRequest; setLayerDeleteRequest(null); performLayerDelete(request.layerId); }} style={{ minHeight: 38, padding: "0 16px", border: "1px solid var(--da-danger-solid, #d23a52)", borderRadius: 10, background: "transparent", color: "var(--da-danger-solid, #d23a52)", font: "inherit", fontWeight: 700, cursor: "pointer" }}>Delete layer</button>
              </div>
            </>
          ) : (
            <>
              <p style={{ margin: 0, color: "var(--da-text-2, #d2d2d7)", fontSize: 14, lineHeight: 1.5 }}>{layerDeleteNotice}</p>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="button" autoFocus onClick={() => setLayerDeleteNotice(null)} style={{ minHeight: 38, padding: "0 16px", border: "1px solid var(--da-border, #2c2c32)", borderRadius: 10, background: "var(--da-panel, #1a1a1e)", color: "var(--da-text-2, #d2d2d7)", font: "inherit", fontWeight: 650, cursor: "pointer" }}>OK</button>
              </div>
            </>
          )}
        </div>
      </div>
    )}
    {isShortcutsOpen && (
      <div role="presentation" onClick={() => setIsShortcutsOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 1000, display: "grid", placeItems: "center", background: "var(--da-scrim, var(--da-scrim))" }}>
        <div role="dialog" aria-label="Keyboard shortcuts" onClick={(event) => event.stopPropagation()} style={{ width: "min(420px, calc(100vw - 32px))", maxHeight: "calc(100vh - 32px)", overflowY: "auto", padding: 22, border: "1px solid var(--da-line, #2c2c32)", borderRadius: 16, background: "var(--da-panel, #1a1a1e)", color: "var(--da-text, #f5f5f6)", boxShadow: "var(--da-shadow-pop, 0 18px 44px rgba(0,0,0,.45))" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <strong style={{ fontSize: 18 }}>Keyboard shortcuts</strong>
            <CloseButton label="Close keyboard shortcuts" onClick={() => setIsShortcutsOpen(false)} />
          </div>
          {[["Save As", isMac ? "⇧⌘S" : "Ctrl+Shift+S"], ["Export", `${mod}E`], ["Back to Home", isMac ? "⌥⌘S" : "Ctrl+Alt+S"], ["Undo", `${mod}Z`], ["Redo", isMac ? "⇧⌘Z" : "Ctrl+Y"], ["Insert Frame", "F5"], ["Insert Keyframe", "F6"], ["Insert Blank Keyframe", "F7"],
            ["Play / Pause", "Enter"], ["Select tool", "M"], ["Lasso", "L"], ["Pencil", "P"], ["Eraser", "E"], ["Fill", "F"], ["Text", "T"], ["Shape", "S"], ["Knife", "K"], ["Copy frames", `${mod}C`], ["Paste frames", `${mod}V`], ["Zoom In", `${mod}+`], ["Zoom Out", `${mod}−`], ["Reset View", `${mod}0`]].map(([label, keys]) => (
            <div key={label} style={{ display: "flex", justifyContent: "space-between", padding: "7px 0", borderTop: "1px solid var(--da-line, #2c2c32)", fontSize: 14, color: "var(--da-text-2, #d2d2d7)" }}>
              <span>{label}</span><kbd style={{ fontFamily: "inherit", color: "var(--da-text, #f5f5f6)", fontWeight: 650 }}>{keys}</kbd>
            </div>
          ))}
        </div>
      </div>
    )}
    <div
      className={workspaceThemeStyles.workspace}
      style={{
        height: "100vh",
        background: "var(--da-page, #111113)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <style>{`
          [data-unified-workspace-area="true"] + div button:focus-visible,
          [data-unified-workspace-area="true"] [aria-label="Workspace panels"] button:focus-visible {
            outline: 2px solid var(--da-focus, #4d94ff) !important;
            outline-offset: 2px;
          }
          #save-as-project-name:focus {
            border-color: var(--da-selected-border, #55555e) !important;
          }
          #save-as-project-name:focus-visible {
            outline: 2px solid var(--da-focus, #4d94ff);
            outline-offset: 2px;
          }
          @media (max-width: 640px) {
            [data-unified-workspace-area="true"] > div:has([data-workspace-stage-guide="camera"]) {
              flex-direction: column;
              overflow-y: auto;
            }
            [data-unified-workspace-area="true"] > div:has([data-workspace-stage-guide="camera"]) > div:first-child {
              flex: 1 0 220px !important;
              min-height: 220px;
            }
            [data-unified-workspace-area="true"] > div:has([data-workspace-stage-guide="camera"]) > div:last-child {
              width: 100% !important;
              max-width: 100% !important;
              min-height: 200px;
              flex: 0 0 200px !important;
              border-left: 0 !important;
              border-top: 1px solid var(--da-line, #2c2c32);
            }
            [data-unified-workspace-area="true"] + div {
              width: 100% !important;
              justify-content: flex-start !important;
              overflow-x: auto;
            }
          }
        `}</style>
      <DrawingTopBar
        centerSlot={aiLayoutTopField}
        projectTitle={projectTitle}
        onSave={async () => { await saveProject(); }}
        onSaveAs={handleSaveAs}
        onExport={onExport ? () => void exportProject() : undefined}
        onSaveAndExit={onExit ? saveAndExit : undefined}
        saveState={saveState}
        accountSaved={Boolean(ownerId)}
        recoveryState={projectRecoveryState}
        isLegacyProject={activeUnifiedProject.provenance?.kind === "legacy-adoption" && activeUnifiedProject.provenance.adoptedAt === null}
        onUndo={handleUndo}
        onRedo={handleRedo}
        canUndo={!isTimelinePlaying && canUndoHistory}
        canRedo={!isTimelinePlaying && canRedoHistory}
        menus={editorMenus}
      />
      {saveNotification && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            top: 14,
            left: "50%",
            transform: saveNotification.isVisible
              ? "translateX(-50%) translateY(0)"
              : "translateX(-50%) translateY(-14px)",
            opacity: saveNotification.isVisible ? 1 : 0,
            padding: "12px 16px",
            borderRadius: 12,
            border: "1px solid var(--da-line, #2c2c32)",
            background: "var(--da-panel, #1a1a1e)",
            boxShadow: "0 18px 44px rgba(0,0,0,0.45)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
            pointerEvents: "none",
            zIndex: 40,
            minWidth: 220,
            textAlign: "center",
          }}
        >
          <div style={{ color: "var(--da-text, #f5f5f6)", fontSize: 14, fontWeight: 700 }}>Project saved</div>
          <div style={{ color: "var(--da-muted, #a3a3ab)", fontSize: 12 }}>{saveNotification.projectName}</div>
        </div>
      )}
      <MemoizedDrawingTimelineRow
        responsiveLayout
        desktopRightInset={rightPanelWidth}
        fps={timelineFps}
        isPlaying={isTimelinePlaying}
        isOnionEnabled={isOnionEnabled}
        currentFrameIndex={currentFrameIndex}
        selectedTimelineIndex={selectedTimelineIndex}
        activeLayerId={activeLayerId}
        canPasteFrame={hasCopiedTimelineFrame}
        layers={timelineRowLayers}
        onFpsChange={handleTimelineFpsChange}
        onCurrentFrameChange={switchToFrame}
        onTimelinePositionSelect={selectTimelinePosition}
        onActiveLayerChange={activateLayer}
        onAddLayer={addLayer}
        onDeleteLayer={deleteActiveLayer}
        hiddenLayerIds={hiddenLayerIds}
        onToggleLayerVisibility={toggleLayerVisibility}
        canDeleteLayer={layers.length >= 1}
        onToggleOnion={handleToggleOnion}
        onPlay={handlePlayTimeline}
        onPause={handlePauseTimeline}
        onAddFrame={addTimelineFrame}
        onRemoveFrame={removeTimelineFrame}
        onCopyFrame={copyTimelineFrame}
        onPasteFrame={pasteTimelineFrame}
        contentStateKeys={contentStateKeys}
        onMoveFrames={(picked, assignments, insertIndex, anchorLayerId) => moveTimelineFrames(picked, assignments, insertIndex, { anchorLayerId })}
        onCopyPickedFrames={copyPickedFrames}
        onPastePickedFrames={pastePickedFrames}
        onRemovePickedFrames={removePickedFrames}
        onRemoveSoundAttachment={removeSoundAttachmentFromFrame}
        onResizeTimelineSpan={resizeTimelineSpan}
        onSoundOptionDrop={attachSoundOptionToFrame}
      />
      <div
        ref={workspaceAreaRef}
        data-unified-workspace-area="true"
        style={{ flex: 1, minHeight: 0, position: "relative", zIndex: 10, display: "flex" }}
      >
        <AiAnimatorDock layout={aiLayout.layout} drawnFrames={drawnFrames} onPlay={togglePlayback} onExport={onExport ? () => void exportProject() : undefined} />
        {isTimelinePlaying && (
          <div
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "auto",
              cursor: "default",
              background: "transparent",
              zIndex: PLAYBACK_INTERACTION_BLOCKER_Z_INDEX,
            }}
          />
        )}
        <MemoizedDrawingCanvas
          activeTool={activeTool}
          drawingToolActivationId={drawingToolActivationId}
          activeTextObjects={activeFrameTextObjects}
          brushSize={brushSize}
          canEditTextInCurrentFrame={canEditTextInCurrentFrame}
          editingContextKey={drawingEditingContextKey}
          assetCatalogContextKey={projectId ?? openedInitialProject.id}
          authoringContextKey={`${activeLayerId}:${currentFrameIndex}`}
          eraserSize={eraserSize}
          fillColor={fillColor}
          isTimelinePlaying={isTimelinePlaying}
          onAuthoringActionCommitted={commitCanvasAuthoringAction}
          onToolSelect={activateDrawingTool}
          playbackRenderScale={isTimelinePlaying ? playbackRenderScale : 1}
          workspaceContext={deferredWorkspaceAiContext}
          projectAiMemory={projectAiMemory}
          onProjectAiMemoryChange={setProjectAiMemory}
          onApplyGeneratedFrame={applyGeneratedFrameToWorkspace}
          onApplyAnimatorScene={applyAnimatorScene}
          engineDrawing={engineDrawingBridge}
          onExecuteActionPlan={executeAiActionPlan}
          ref={drawingCanvasRef}
          shapeType={shapeType}
          backgroundColor={canvasBackgroundColor}
          onBrushSizeChange={setBrushSize}
          onEraserSizeChange={setEraserSize}
          onFillColorChange={setFillColor}
          onShapeTypeChange={setShapeType}
          onBackgroundColorChange={(color) => {
            setCanvasBackgroundColor(color);
            setSaveState("unsaved");
          }}
          onTextObjectsChange={handleTextObjectsChange}
          wordsOnFrames={wordsOnFrames}
          onRightPanelWidthChange={setRightPanelWidth}
          onAuthoringSurfaceViewportChange={handleAuthoringSurfaceViewportChange}
          unifiedSymbolDefinitions={unifiedCatalogs.symbols}
          unifiedProjectAssets={unifiedCatalogs.assets}
          unifiedSymbolInstances={activeUnifiedSymbolInstances}
          onCreateUnifiedSymbolDefinition={createUnifiedSymbolDefinition}
          onUnifiedAssetsImported={importUnifiedAssets}
          onRemoveUnifiedAsset={removeUnifiedAsset}
          onRemoveUnifiedSymbolDefinition={removeUnifiedSymbolDefinition}
          onUnifiedSymbolInstancesChange={commitUnifiedSymbolInstances}
        />
        {tweenGuideOverlay && (
          <svg
            aria-hidden="true"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              pointerEvents: "none",
              zIndex: 3,
              overflow: "visible",
            }}
          >
            <defs>
              <marker
                id="diamond-tween-arrow"
                markerWidth="9"
                markerHeight="9"
                refX="7"
                refY="4.5"
                orient="auto"
                markerUnits="strokeWidth"
              >
                <path d="M0,0 L9,4.5 L0,9 z" fill="rgba(77, 148, 255, 0.94)" />
              </marker>
            </defs>
            <rect
              x={tweenGuideOverlay.startRect.left}
              y={tweenGuideOverlay.startRect.top}
              width={tweenGuideOverlay.startRect.width}
              height={tweenGuideOverlay.startRect.height}
              fill="rgba(77, 148, 255, 0.06)"
              stroke="rgba(77, 148, 255, 0.55)"
              strokeDasharray="4 4"
            />
            <rect
              x={tweenGuideOverlay.endRect.left}
              y={tweenGuideOverlay.endRect.top}
              width={tweenGuideOverlay.endRect.width}
              height={tweenGuideOverlay.endRect.height}
              fill="rgba(77, 148, 255, 0.1)"
              stroke="rgba(77, 148, 255, 0.78)"
              strokeDasharray="4 4"
            />
            <line
              x1={tweenGuideOverlay.startCenterX}
              y1={tweenGuideOverlay.startCenterY}
              x2={tweenGuideOverlay.endCenterX}
              y2={tweenGuideOverlay.endCenterY}
              stroke="rgba(77, 148, 255, 0.94)"
              strokeWidth="2"
              strokeDasharray="8 6"
              markerEnd="url(#diamond-tween-arrow)"
            />
            <circle
              cx={tweenGuideOverlay.startCenterX}
              cy={tweenGuideOverlay.startCenterY}
              r="4"
              fill="rgba(26, 26, 30, 0.98)"
              stroke="rgba(77, 148, 255, 0.96)"
              strokeWidth="1.5"
            />
            <circle
              cx={tweenGuideOverlay.endCenterX}
              cy={tweenGuideOverlay.endCenterY}
              r="4"
              fill="rgba(77, 148, 255, 0.96)"
            />
          </svg>
        )}
      </div>
      <DrawingToolBar activeTool={activeTool} onToolSelect={activateDrawingTool} rightPanelWidth={rightPanelWidth} />
    </div>
    {saveAsDialog && (
      <div
        role="presentation"
        className={workspaceThemeStyles.workspace}
        onPointerDown={(event) => { if (event.target === event.currentTarget) cancelSaveAsDialog(); }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 1300,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 20,
          background: "var(--da-scrim)",
        }}
      >
        <form
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-as-dialog-title"
          aria-describedby={saveAsDialog.error ? "save-as-dialog-help save-as-dialog-error" : "save-as-dialog-help"}
          onSubmit={(event) => { event.preventDefault(); void submitSaveAsDialog(); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              cancelSaveAsDialog();
            }
          }}
          style={{
            width: "min(440px, 100%)",
            display: "flex",
            flexDirection: "column",
            gap: 16,
            padding: 24,
            borderRadius: 16,
            border: "1px solid var(--da-line, #2c2c32)",
            background: "var(--da-panel, #1a1a1e)",
            boxShadow: "0 18px 44px rgba(0,0,0,0.45)",
            color: "var(--da-text, #f5f5f6)",
          }}
        >
          <div>
            <h2 id="save-as-dialog-title" style={{ margin: 0, fontSize: 20 }}>Save project as</h2>
            <p id="save-as-dialog-help" style={{ margin: "7px 0 0", color: "var(--da-muted, #a3a3ab)", fontSize: 13 }}>
              Save a new copy to your account. The current project stays unchanged until saving succeeds.
            </p>
          </div>
          <label htmlFor="save-as-project-name" style={{ display: "flex", flexDirection: "column", gap: 7, color: "var(--da-text-3, #b8b8bf)", fontSize: 13 }}>
            Project name
            <input
              id="save-as-project-name"
              data-save-as-project-name="true"
              autoFocus
              value={saveAsDialog.name}
              disabled={saveAsDialog.submitting}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => setSaveAsDialog(current => current ? { ...current, name: event.target.value, error: null } : current)}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "11px 12px",
                borderRadius: 9,
                border: saveAsDialog.error ? "1px solid rgba(255,138,149,0.6)" : "1px solid var(--da-border, #2c2c32)",
                background: "var(--da-page, #111113)",
                color: "var(--da-text, #f5f5f6)",
                fontSize: 15,
              }}
            />
          </label>
          {saveAsDialog.error ? <div id="save-as-dialog-error" role="alert" style={{ color: "var(--da-danger, #ff8a95)", fontSize: 13 }}>{saveAsDialog.error}</div> : null}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
            <button
              type="button"
              disabled={saveAsDialog.submitting}
              onClick={cancelSaveAsDialog}
              style={{ minWidth: 88, minHeight: 40, borderRadius: 10, border: "1px solid var(--da-border, #2c2c32)", background: "var(--da-panel, #1a1a1e)", color: "var(--da-text-2, #d2d2d7)", cursor: saveAsDialog.submitting ? "default" : "pointer" }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saveAsDialog.submitting}
              style={{ minWidth: 88, minHeight: 40, borderRadius: 10, border: "1px solid var(--da-selected-border, #55555e)", background: "var(--da-selected-bg, #3a3a41)", color: "#fff", cursor: saveAsDialog.submitting ? "default" : "pointer", fontWeight: 700 }}
            >
              {saveAsDialog.submitting ? "Saving" : "Save copy"}
            </button>
          </div>
        </form>
      </div>
    )}
    </>
  );
}
