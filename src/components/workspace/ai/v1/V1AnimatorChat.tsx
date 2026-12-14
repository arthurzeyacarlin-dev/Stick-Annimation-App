"use client";

import { smallPosterFrom, writeHomePoster } from "@/src/components/project-library/homePosterStore";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DropLook } from "@/src/components/ui/DropLook";
import type { FormEvent, KeyboardEvent, ReactNode, RefObject } from "react";
import { DiamondLogo } from "@/src/components/chrome/DiamondLogo";
import { ChatDictateButton, ChatDictationPanel, ChatDictationStatus, ChatEffortPicker, ChatSendButton, ChatToolsRow, chatComposerStyles, type ChatEffort } from "@/src/components/ui/ChatComposerParts";
import type { DictationView } from "@/src/lib/assistant/assistantDictationCapture";
import { decodeEnginePictures } from "@/src/lib/ai/engineBlocks/engineBlockScene";
import { WorkspaceAiPanelShell } from "../WorkspaceAiPanelShell";
import type { EngineDrawingBridge } from "../engineDrawingBridge";
import { V1AnimatorController, emptyV1PanelState, readV1Effort, saveV1Effort, type V1ChatLine, type V1PanelState } from "./v1AnimatorController.ts";
import { brainSay } from "@/src/lib/learn/teach";
// (a request about how something LOOKS: its colour, size, shape, or taking it away)
const LOOK_WORDS = /\b(colou?rs?|red|blue|green|yellow|orange|purple|pink|black|white|grey|gray|brown|gold|silver|bigger|smaller|larger|size|thicker|thinner|wider|taller|shorter|remove|erase|delete|get rid|take (?:it )?(?:off|away|out)|darker|lighter|shape|looks?)\b/i;
import { V1FixBar } from "./V1FixBar";
import { createV1CanvasPlacer, V1_LAYER_NAME } from "./v1CanvasPlacer.ts";
import { makeV1CanvasPicture, makeV1ContactSheet, makeV1GroundLines } from "./v1CanvasPicture.ts";
import { MAX_SHOTS, screenshotPicture, screenshotsPicture } from "./v1Screenshot";
import type { V1CanvasPicture } from "@/src/lib/ai/v1Animator/v1AnimatorContract";
import type { V1GroundRule } from "@/src/lib/ai/v1Animator/v1PageFit";
import type { V1CanvasLimits } from "@/src/lib/ai/v1Animator/v1AnimatorContract";
import { V1AnimatorThread, v1LineIdFromReply, v1ThreadStyles, type V1ReplyComponent } from "./V1AnimatorThread";
import { useAccountPlan } from "@/src/components/account/useAccountPlan";
import { V1OutOfCreditsCard, announceAccountPlanChanged, v1OutOfCreditsView } from "./V1OutOfCreditsCard";
import { useSavedOffer } from "@/src/components/account/offerCode";
import { SHORT_ANIMATION_CREDITS } from "@/src/lib/account/plans";
import { creditsText } from "@/src/lib/account/credits";
import { sendAiStatus, useAiPrefill } from "../aiDock";
import { pickIdeaChips } from "../aiStart";
import { useTypedPlaceholder } from "../useTypedExample";
import { CreditRing } from "@/src/components/account/CreditRing";

// AI Animator VERSION 1 panel (switch NEXT_PUBLIC_DIAMOND_V1_ANIMATOR=1, default OFF — off, DrawingAiPanel is exactly
// today's). Chat with Luna; ONE stick figure lands on the canvas as an editable "AI:" layer; edits replace that layer's
// pictures; Undo / Redo swap it back and forth. The composer is the panel's own (same box, same voice typing).

type Props = {
  projectId: string;
  copiedFrom?: string | null; // (Nov 11) the project this one is a copy of: its AI chat and animation come along
  bridge: EngineDrawingBridge;
  readOnly: boolean;
  Reply: V1ReplyComponent;
  // the panel's composer state (shared with its voice typing, so dictated words land here)
  input: string;
  onInputChange: (value: string) => void;
  composerRef: RefObject<HTMLTextAreaElement | null>;
  dictation: DictationView;
  onDictateStart: () => void;
  onDictateStop: () => void;
  onDictateCancel: () => void;
  onSent: () => void; // (clears a running dictation, like today's panel)
  extraTop?: ReactNode; // review-only sections behind their own switches (engine test, story blocks)
};

// (UX Step 1, Nov 11) three examples a stranger can tap: they only fill the message box (the website's own examples).
// (Nov 23) the ideas show the range (a robot, an animal, a knight ...), three new random ones each time the window starts fresh
const V1_EXAMPLES = ["A robot does a funny dance, then takes a bow", "A cat sneaks up on a ball of yarn and pounces on it", "A samurai slices a falling apple in half"];

// (the browser's storage for the remembered Effort level; reading it can throw when site data is blocked)
const effortStorage = () => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

// Resolves once the screen has been painted (two frames at most ~50 ms; a hidden tab falls back to a short timer).
const shownOnScreen = () => new Promise<void>((done) => {
  let ended = false; const end = () => { if (!ended) { ended = true; done(); } };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(end, 0));
  setTimeout(end, 120);
});
export function V1AnimatorChat({ projectId, copiedFrom, bridge, readOnly, Reply, input, onInputChange, composerRef, dictation, onDictateStart, onDictateStop, onDictateCancel, onSent, extraTop }: Props) {
  const [state, setState] = useState<V1PanelState>(emptyV1PanelState);
  // (Nov 3) the account's credits: under one chat message's cost (and not locked) = the out-of-credits card above the box
  const { status: plan } = useAccountPlan();
  // (dad, Nov 26) while an animation is being made the card says it WILL finish; a trial account with the beta code sees its beta price here
  const { saved: savedOffer } = useSavedOffer();
  // (Dec 4) a refusal for credits shows the card at once, with its buttons, even above one chat message's cost (no dead end)
  const [refused, setRefused] = useState(false);
  const outOfCredits = v1OutOfCreditsView(plan, { making: Boolean(state.progress), betaCode: savedOffer?.offer === "first50" ? savedOffer.code : null, short: refused });
  // (Nov 2 final round, owner) the SAME Effort picker as the Help assistant; the chosen level is remembered per project
  const [effort, setEffort] = useState<ChatEffort>("auto");
  useEffect(() => { setEffort(readV1Effort(effortStorage(), projectId)); }, [projectId]);
  const chooseEffort = (next: ChatEffort) => { setEffort(next); saveV1Effort(effortStorage(), projectId, next); };
  const bodyRef = useRef<HTMLDivElement | null>(null);
  // (The workspace may hand a new bridge object when it re-renders: the chat must not restart, so the placer always
  // talks to the latest one.)
  const bridgeRef = useRef(bridge);
  useEffect(() => { bridgeRef.current = bridge; }, [bridge]);
  const placer = useMemo(() => createV1CanvasPlacer({
    place: (source, placement) => bridgeRef.current.place(source, placement),
    info: () => bridgeRef.current.info(),
    makePicture: (picture, stage) => bridgeRef.current.makePicture?.(picture, stage) ?? null,
    goToFrame: (frameIndex) => bridgeRef.current.goToFrame(frameIndex),
    pageMap: () => bridgeRef.current.pageMap(),
    pageSize: () => bridgeRef.current.pageSize?.() ?? null,
    frameInk: (frameIndex) => bridgeRef.current.frameInk(frameIndex),
    setFps: (fps: number) => bridgeRef.current.setFps?.(fps),
    isPlaying: () => bridgeRef.current.isPlaying?.() ?? false,
    pausePlayback: () => bridgeRef.current.pausePlayback?.() ?? false,
    resumePlayback: () => bridgeRef.current.resumePlayback?.(),
    clearCanvas: (request) => bridgeRef.current.clearCanvas?.(request) ?? false,
  }, decodeEnginePictures), []);
  // (Nov 2 final round: the AI sees the canvas) ONE small picture of the user's own drawing (the AI's layer left out), at the book's limits
  const picture = useCallback((limits: V1CanvasLimits, aiLayerId: string | null) => {
    const frame = bridgeRef.current.userFrame?.({ layerIds: [placer.layerId(), aiLayerId].filter((id): id is string => Boolean(id)), layerNames: [V1_LAYER_NAME] });
    return frame ? makeV1CanvasPicture(frame.bitmaps, frame.canvas, frame.map, limits) : null;
  }, [placer]);
  // (Nov 2 night) the timeline contact sheet: up to the book's sheetFrames frames where the layers change. (Nov 3 FINAL V2, Arthur: "why does
  // he say he can't watch the animation") EVERY layer, the AI's own animation included, so the AI watches what it made over the user's drawing
  const sheet = useCallback((limits: V1CanvasLimits) => {
    if (!limits.sheetFrames) return null;
    const got = bridgeRef.current.userSheet?.({ layerIds: [], layerNames: [] }, limits.sheetFrames);
    return got ? makeV1ContactSheet(got.frames, got.canvas, got.map, limits) : null;
  }, [placer]);
  // (Nov 2 final round) the user's ground lines ($0): the same page picture of their own layers, measured by the book's ruler
  const ground = useCallback((rule: V1GroundRule, maxPx: number, aiLayerId: string | null) => {
    const frame = bridgeRef.current.userFrame?.({ layerIds: [placer.layerId(), aiLayerId].filter((id): id is string => Boolean(id)), layerNames: [V1_LAYER_NAME] });
    return frame ? makeV1GroundLines(frame.bitmaps, frame.canvas, frame.map, rule, maxPx) : null; // (lines + the user's drawn things)
  }, [placer]);
  const controllerRef = useRef<V1AnimatorController | null>(null);
  const restoreRef = useRef<Promise<void> | null>(null);   // (Nov 23) the panel's opening (the saved chat coming back), for Home's auto-send

  // One controller per project (a new project = a new chat; the canvas layer it made stays a normal layer).
  useEffect(() => {
    placer.forget();
    const controller = new V1AnimatorController({ projectId, copiedFrom, selfReview: true, canvasFps: () => bridgeRef.current.info()?.fps ?? null, page: () => bridgeRef.current.pageSize?.() ?? null, fetch: (url, init) => fetch(url, init), place: placer, holds: (layerId) => (bridgeRef.current.hasLayer ? bridgeRef.current.hasLayer(layerId) : null), savedAt: () => bridgeRef.current.savedAt?.() ?? null, kept: {
      read: () => { try { const v = JSON.parse(window.localStorage.getItem(`diamond-ai-saved-version:${projectId}`) ?? "null"); return v && Number.isFinite(v.n) && Number.isFinite(v.at) ? { n: Number(v.n), at: Number(v.at) } : null; } catch { return null; } },
      write: (note) => { try { window.localStorage.setItem(`diamond-ai-saved-version:${projectId}`, JSON.stringify(note)); } catch { /* a blocked store: as before */ } },
    }, clear: (scope, layer) => placer.clearCanvas(scope, layer),
      // (Nov 25, Arthur: "a long delay when I tap send") his message and "thinking" are shown FIRST; only then are the pictures
      // of his drawing read for the AI (on a phone that reading froze the page for almost a second before anything showed).
      // The pictures themselves are read exactly as before.
      picture: async (limits, aiLayerId) => { await shownOnScreen(); return picture(limits, aiLayerId); },
      // (Dec 13, Arthur's loop) the timeline's last drawn frame, every layer, as ONE picture + where it is
      lastFrame: (limits) => { const got = bridgeRef.current.lastFrame?.(); const pic = got ? makeV1CanvasPicture(got.bitmaps, got.canvas, got.map, limits) : null; return got && pic ? { index: got.index, picture: pic } : null; },
      sheet: async (limits) => { await shownOnScreen(); return sheet(limits); },
      ground, onChange: setState, onCreditsRefused: () => { announceAccountPlanChanged(); setRefused(true); },
      live: { everyMs: 600 } });   // (Nov 17, Part 2) his words show as he writes them
    controllerRef.current = controller;
    setState(controller.current);
    restoreRef.current = controller.restore(); // (a reload / server restart: the same chat + animation come back)
    const look = setInterval(() => controller.noticeLayer(), 2000); // (Nov 15 night: a layer he took off the canvas himself is never put back)
    return () => { clearInterval(look); controller.dispose(); if (controllerRef.current === controller) controllerRef.current = null; };
  }, [ground, picture, placer, projectId, sheet]);

  // (Nov 18: also once a reply has finished typing, so the gate card under it is in view - the card is no longer pinned over the chat)
  useEffect(() => { if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight; }, [state.lines.length, state.activity, state.busy, state.reveal.length]);
  // (Nov 15 night, Arthur: the home picture "pops up as soon as it can") right after a version is on the canvas, its first picture is kept small for the home card
  useEffect(() => {
    if (state.busy || typeof state.placedVersion !== "number") return;
    const first = controllerRef.current?.firstPicture();
    if (first) void smallPosterFrom(first).then((url) => writeHomePoster(projectId, url));
  }, [projectId, state.busy, state.placedVersion]);

  // ---- (Arthur + dad, Nov 28) THE HUMAN MANUAL EDITOR (V1FixBar.tsx): the person fixes a frame of the AI animation by hand with the normal
  // Eraser / Pencil; the fix is kept in the AI's own version by itself, so the AI goes on from it. Free: no AI is asked.
  const aiLayerId = useCallback(() => placer.layerId() ?? controllerRef.current?.current.snapshot?.layerId ?? null, [placer]);
  const exController = useCallback(() => controllerRef.current, []);
  const exBridge = useCallback(() => bridgeRef.current, []);
  const exShown = useCallback(() => placer.shown(), [placer]);

  // (Nov 29, Arthur: "if multi-frame's working, he is working... no one gets dulled out") while MULTI-FRAME puts his change on the
  // frames the AI box stays as it is: what he sends then waits and goes the moment Multi-Frame is done
  const aiBusy = Boolean(state.busy) && !state.byFix;
  const [waiting, setWaiting] = useState<string | null>(null);
  useEffect(() => {
    if (!waiting || state.busy) return;
    const message = waiting; setWaiting(null);
    void controllerRef.current?.send(message, effort);
  }, [waiting, state.busy, effort]);
  // (Nov 29, Arthur: "right when the user says, can you make the basket bigger... the app could teach them about multi-frame...
  // places where the user could potentially get stuck... that's where the app comes in") a STUCK moment: he asked the AI to change
  // how something looks and the AI said it can't. The app's one teacher (the Workflow row) shows him Multi-Frame, right then.
  const sentAfter = useRef<number | null>(null);
  useEffect(() => {
    const after = sentAfter.current; if (after === null) return;
    const fresh = state.lines.filter((l) => l.id > after);
    const asked = [...state.lines].reverse().find((l) => l.kind === "user")?.text ?? "";
    const fix = fresh.find((l): l is Extract<V1ChatLine, { kind: "handfix" }> => l.kind === "handfix")?.fix ?? null;
    const said = fresh.find((l): l is Extract<V1ChatLine, { kind: "ai" }> => l.kind === "ai" && l.tone !== "error")?.text ?? "";
    // (Dec 13, seen: a role message naming his hero's colours + "this app can't make sound" showed the Multi-Frame card with nothing made yet)
    // the card is about changing an animation that is THERE: never before one exists
    const cant = Boolean(state.animationId) && (/how things look stays the same/i.test(said) || (LOOK_WORDS.test(asked) && /\b(can['’]?t|cannot|can not|not able|isn['’]?t possible)\b/i.test(said)));
    if (!cant && !(fix && fix.recommend === "hand" && !fix.remake)) return;
    sentAfter.current = null;
    brainSay({ kind: "ai-cant", fromFrame: fix?.fromFrame ?? null, toFrame: fix?.toFrame ?? null });
  }, [state.lines, state.animationId]);
  // (Dec 4) a red line after something he asked: the teaching brain says what to do (money is never a puzzle: the exact number)
  const heardUpTo = useRef<number | null>(null);
  useEffect(() => {
    const from = heardUpTo.current; if (from === null) return;
    for (const l of state.lines) {
      if (l.id <= from || l.kind !== "ai" || l.tone !== "error") continue;
      heardUpTo.current = l.id;
      const cost = /costs ([\d,]+) credits?\b.*?([\d,]+) credits? left/i.exec(l.text), held = /\(([\d,]+) of them are held/i.exec(l.text);
      if (cost) brainSay({ kind: "credits-short", need: Number(cost[1].replace(/,/g, "")) - Number(cost[2].replace(/,/g, "")) + Number((held?.[1] ?? "0").replace(/,/g, "")) });
      else if (/confirm your email/i.test(l.text)) brainSay({ kind: "confirm-email" });
      else if (!/trial has ended|plan has ended|payment|today's limit|free trial|already had/i.test(l.text)) brainSay({ kind: "ai-failed" });
    }
  }, [state.lines]);
  const heardFromNow = () => { heardUpTo.current = state.lines.reduce((top, l) => Math.max(top, l.id), 0); setRefused(false); };
  // (Dec 13, Arthur: "I want to be able to drop on screenshots") paste, drop or pick a picture: the AI sees it with this message
  // (Dec 14, Arthur: "post more than one screenshot") up to 4; they go to the AI together as one numbered picture (v1Screenshot.ts)
  const [shots, setShots] = useState<{ file: Blob; preview: string }[]>([]);
  const shot = shots.length > 0;
  const [shotNote, setShotNote] = useState<string | null>(null);
  const [shotDrag, setShotDrag] = useState(false);
  const shotFile = useRef<HTMLInputElement | null>(null);
  // (Dec 13 15:00, Arthur: "you can't see it glowing. How do I know to drop it in?") the moment a picture is dragged ANYWHERE over the app,
  // the whole AI window lights up as the place to drop it, and a drop anywhere on that window is taken (not only on the message box).
  const [dropWin, setDropWin] = useState<HTMLElement | null>(null);
  const [shotOver, setShotOver] = useState(false);
  const takeShotRef = useRef<(file: Blob | null | undefined) => void>(() => {});
  useEffect(() => {
    if (readOnly) return;
    const slot = composerRef.current?.closest(".workspace-ai-composer-slot"); const win = (slot?.closest("section.ai-spot, [role=\"dialog\"]") ?? slot?.parentElement) as HTMLElement | null | undefined;   // (the AI window itself: the rounded card)
    if (!win) return;
    setDropWin(win); win.setAttribute("data-ai-drop-zone", "");
    if (getComputedStyle(win).position === "static") win.style.position = "relative";
    const files = (event: DragEvent) => Boolean(event.dataTransfer && [...event.dataTransfer.types].includes("Files"));
    let depth = 0;
    const enter = (event: DragEvent) => { if (!files(event)) return; depth += 1; setShotDrag(true); };
    const leave = (event: DragEvent) => { if (!files(event)) return; depth = Math.max(0, depth - 1); if (depth === 0 || !event.relatedTarget) { depth = 0; setShotDrag(false); setShotOver(false); } };
    const end = () => { depth = 0; setShotDrag(false); setShotOver(false); };
    const over = (event: DragEvent) => { if (!files(event)) return; event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = "copy"; setShotOver(true); };
    const out = (event: DragEvent) => { if (!win.contains(event.relatedTarget as Node | null)) setShotOver(false); };
    const drop = (event: DragEvent) => { if (!files(event)) return; event.preventDefault(); end(); const pics = [...(event.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/")); if (pics.length) pics.forEach((f) => takeShotRef.current(f)); else setShotNote("Only pictures can be dropped here (PNG, JPG or WebP)."); };
    window.addEventListener("dragenter", enter); window.addEventListener("dragleave", leave); window.addEventListener("drop", end); window.addEventListener("dragend", end);
    win.addEventListener("dragover", over); win.addEventListener("dragleave", out); win.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter); window.removeEventListener("dragleave", leave); window.removeEventListener("drop", end); window.removeEventListener("dragend", end);
      win.removeEventListener("dragover", over); win.removeEventListener("dragleave", out); win.removeEventListener("drop", drop); win.removeAttribute("data-ai-drop-zone");
    };
  }, [readOnly]);
  const takeShot = useCallback(async (file: Blob | null | undefined) => {
    const limits = controllerRef.current?.pictureLimits;
    if (!file || !limits) return false;
    const made = await screenshotPicture(file, limits);
    if (!made) { setShotNote("That picture couldn't be used. Try a PNG or JPG screenshot."); return true; }
    let full = false;
    setShots((s) => { if (s.length >= MAX_SHOTS) { full = true; return s; } return [...s, { file, preview: made.preview }]; });
    setShotNote(full ? `Up to ${MAX_SHOTS} pictures at a time.` : null);
    return true;
  }, []);
  takeShotRef.current = (file) => { void takeShot(file); };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const message = input.trim() || (shot ? (shots.length > 1 ? `Here are ${shots.length} screenshots.` : "Here's a screenshot.") : "");
    if (!message || aiBusy || readOnly || waiting) return;
    if (shot && !state.busy) {
      const limits = controllerRef.current?.pictureLimits; const files = shots.map((s) => s.file);
      setShots([]);
      void (async () => {
        const pic = limits ? await screenshotsPicture(files, limits) : null;
        if (!pic) { setShotNote("Those pictures couldn't be used. Try PNG or JPG screenshots."); return; }
        sentAfter.current = state.lines.reduce((top, l) => Math.max(top, l.id), 0); heardFromNow(); brainSay({ kind: "ai-sent", text: message }); onInputChange(""); onSent(); void controllerRef.current?.send(message, effort, pic);
      })();
      return;
    }
    sentAfter.current = state.lines.reduce((top, l) => Math.max(top, l.id), 0);
    heardFromNow(); brainSay({ kind: "ai-sent", text: message });
    onInputChange(""); onSent();
    if (state.busy) { setWaiting(message); return; }
    void controllerRef.current?.send(message, effort);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); }
  };
  const onRevealed = useCallback((messageId: string) => controllerRef.current?.revealed(v1LineIdFromReply(messageId)), []);

  // (Nov 22, layouts) the editor's top bar shows what the AI Animator is doing - a look only; nothing here changes what it does
  const waitingGate = state.lines.some((l) => l.kind === "gate" && l.state === "waiting");
  // (Nov 23, Arthur) what he first asked for in this project: an unnamed project is named after it when an animation lands
  const firstAsk = state.lines.find((l) => l.kind === "user")?.text ?? null;
  useEffect(() => {
    sendAiStatus({ ask: firstAsk, busy: state.byFix ? null : state.busy, phase: state.thinking?.phase ?? null, pct: state.progress?.pct ?? null, part: state.progress?.part ?? null, waiting: waitingGate, listening: dictation.phase === "recording",
      placed: state.placedVersion ?? null, hasAnimation: Boolean(state.animationId), fresh: state.lines.length === 0 && !state.busy });
  }, [state.byFix, state.busy, state.thinking?.phase, state.progress?.pct, state.progress?.part, waitingGate, dictation.phase, state.placedVersion, state.animationId, state.lines.length, firstAsk]);
  // (Nov 23, Arthur: "when I click Animate I want the panel open and it automatically sends") words typed on Home are sent
  // here by themselves, exactly like pressing send: only in a brand-new chat, and only after the panel has finished opening
  // (the saved chat check), so the turn is the same as a typed one. Anything else (a busy panel, an older chat) just leaves
  // the words in the box.
  const sendRef = useRef({ effort, readOnly, onInputChange, onSent });
  sendRef.current = { effort, readOnly, onInputChange, onSent };
  useAiPrefill(useCallback((text: string) => {
    onInputChange(text);
    void (async () => {
      await (restoreRef.current ?? Promise.resolve()).catch(() => {});
      await new Promise((done) => window.setTimeout(done, 120));
      const controller = controllerRef.current;
      const now = sendRef.current;
      if (!controller || now.readOnly || controller.current.busy || controller.current.lines.length) {
        const box = composerRef.current; if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length); }
        return;
      }
      now.onInputChange(""); now.onSent();
      heardUpTo.current = 0; brainSay({ kind: "ai-sent", text });
      void controller.send(text, now.effort);
    })();
  }, [onInputChange, composerRef]));
  const [ideas, setIdeas] = useState<string[]>(V1_EXAMPLES);
  useEffect(() => { setIdeas(pickIdeaChips(3)); }, [projectId]);
  const placeholder = state.animationId ? "Say what to change, or what happens next…" : "Type what you want to see…";
  useTypedPlaceholder(composerRef, !input && !state.animationId && !state.busy && !readOnly, placeholder);

  const dictationActive = dictation.phase !== "idle";
  const started = state.lines.length > 0 || Boolean(state.busy);

  return (
    <>
      <style>{v1ThreadStyles}</style>
      <V1FixBar readOnly={readOnly} controller={exController} bridge={exBridge} aiLayerId={aiLayerId} shown={exShown} />
      <WorkspaceAiPanelShell
        bodyRef={bodyRef}
        body={<>
          {extraTop}
          {!started && (
            <div className="drawing-ai-empty">
              <span className="drawing-ai-logo" aria-hidden="true"><DiamondLogo size={48} /></span>
              <strong>Type it. Watch it come to life.</strong>
              {/* (Dec 4, decision 1 waits for Arthur; until then the screen says only what the AI really does today: its rule book now makes
                  places too (v1LunaBook.ts), so "except backgrounds and effects" was wrong and kept people from trying) */}
              <span className="drawing-ai-empty-text">Say it in plain words: a move, a stunt, a whole story, even the place it happens. The AI animates it for real, frame by frame, and puts it on your canvas. Then every frame is yours to change.</span>
              <div className="drawing-ai-examples" role="group" aria-label="Try an example">
                {ideas.map((text) => (
                  <button key={text} type="button" disabled={readOnly} onClick={() => { onInputChange(text); composerRef.current?.focus(); }}>{text}</button>
                ))}
              </div>
              <span className="drawing-ai-cost">{creditsText(SHORT_ANIMATION_CREDITS)} for a 10-second animation, planning included · the card shows the exact price before anything is made</span>
              <span className="drawing-ai-esc">Rather draw it yourself? Press Esc and pick a tool on the left.</span>
            </div>
          )}
          {started && <div className="drawing-ai-thread-head" aria-hidden="true"><span className="drawing-ai-logo drawing-ai-logo-small"><DiamondLogo size={26} /></span><span>AI Animator</span></div>}
          <V1AnimatorThread
            state={state}
            Reply={Reply}
            readOnly={readOnly}
            onRevealed={onRevealed}
            onUndo={() => void controllerRef.current?.step("undo")}
            onRedo={() => void controllerRef.current?.step("redo")}
            // (Nov 11, Arthur) no cancel X while animating: the gate card is where the user says no; a cancel left H3 paid for and the user not
            onAnimate={(lineId) => { heardFromNow(); brainSay({ kind: "animate", from: "plan" }); void controllerRef.current?.animate(lineId); }}
            onChangePlan={() => { brainSay({ kind: "gate-change" }); composerRef.current?.focus(); }}
            onShowPicture={(lineId) => controllerRef.current?.showGatePicture(lineId)}
            onAnswer={(answers) => {   // (Nov 11) the question card: an FPS answer sets the project's FPS now; all answers go back as one message
              const fps = answers.map((a) => /(\d{1,2})\s*fps/i.exec(a)).find(Boolean); if (fps) bridgeRef.current.setFps?.(Number(fps[1]));
              void controllerRef.current?.send(answers.join(". "));
            }}
          />
          {/* (Nov 20) a story that stopped half way (no money, no video): its kept parts, made by one press */}
          {!state.busy && !readOnly && Number(state.snapshot?.storyPartsHeld) > 0 && !state.lines.some((l) => l.kind === "gate" && l.state === "waiting") && <div className="v1-card v1-versions v1-gate" data-v1-story-held="" data-workspace-theme-exempt="">
            <div className="v1-gate-head"><span>Your story is not finished</span><span className="v1-gate-cost">{Number(state.snapshot?.storyPartsHeld)} part{Number(state.snapshot?.storyPartsHeld) > 1 ? "s" : ""} left</span></div>
            <div className="v1-actions" role="group" aria-label="Finish your story"><button type="button" title="Make the parts of your story that are still missing" onClick={() => void controllerRef.current?.continueStory()}>Make the rest of my story</button><button type="button" title="Keep the animation as it is now" onClick={() => void controllerRef.current?.dropStory()}>Leave it as it is</button></div>
          </div>}
        </>}
        composer={<>
          {outOfCredits && <V1OutOfCreditsCard view={outOfCredits} />}
          <form onSubmit={submit} className={`${chatComposerStyles.box} ${chatComposerStyles.compact} ${chatComposerStyles.quiet}`} aria-label="AI Animator message composer" data-shot-drag={shotDrag ? "" : undefined}>
          {shotDrag && dropWin && createPortal(<div className="v1-shot-drop" aria-hidden="true"><DropLook title="Drop your picture here" hint="The AI Animator sees it with your message" /></div>, dropWin)}
          {shot && <div className="v1-shot-tray" data-v1-shot="">{shots.map((s, n) => <div className="v1-shot-card" key={s.preview.length + ":" + n}><img src={s.preview} alt={`Picture ${n + 1}, sent with your next message`} /><button type="button" aria-label={`Remove picture ${n + 1}`} title="Remove" onClick={() => setShots((all) => all.filter((_, i) => i !== n))}><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg></button></div>)}</div>}
          {shotNote && <p className="v1-shot-note" role="status">{shotNote}</p>}
          <textarea ref={composerRef} aria-label="Message AI Animator" value={input} onChange={(event) => onInputChange(event.target.value)} onKeyDown={handleKeyDown} placeholder={placeholder} disabled={aiBusy || readOnly} rows={2}
            onPaste={(event) => { const pics = [...event.clipboardData.items].filter((i) => i.type.startsWith("image/")).map((i) => i.getAsFile()).filter((f): f is File => Boolean(f)); if (pics.length) { event.preventDefault(); pics.forEach((f) => void takeShot(f)); } }}
            />
          <input ref={shotFile} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(event) => { [...(event.target.files ?? [])].forEach((f) => void takeShot(f)); event.target.value = ""; }} />
          {dictationActive
            ? <ChatDictationPanel dictation={dictation} onCancel={onDictateCancel} onStop={onDictateStop} />
            : <ChatToolsRow
              left={<div style={{ display: "flex", gap: 6, alignItems: "center", minWidth: 0 }}><ChatEffortPicker value={effort} onChange={chooseEffort} disabled={aiBusy || readOnly} /></div>}
              right={<>
                <CreditRing busy={aiBusy} />
                <button type="button" className="v1-shot-add" aria-label="Add a picture" title="Add pictures or screenshots, up to 4 (you can also paste or drop them here)" disabled={aiBusy || readOnly} onClick={() => shotFile.current?.click()}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7" /><circle cx="8.5" cy="9.5" r="1.5" /><path d="m21 15-4.5-4.5L7 20" /><path d="M16 5h6M19 2v6" /></svg></button>
                <ChatDictateButton disabled={dictationActive || aiBusy || readOnly} onClick={onDictateStart} />
                {/* (Cancel lives in the Animating card, Nov 1) */}
                <ChatSendButton disabled={(!input.trim() && !shot) || aiBusy || readOnly || Boolean(waiting)} />
              </>}
            />}
          <ChatDictationStatus dictation={dictation} />
          {waiting && <p className="v1-wait-note" role="status" style={{ margin: "6px 2px 0", fontSize: 12, color: "var(--da-muted, #a3a3ab)" }}>Multi-Frame is finishing your change: this sends the moment it&apos;s done.</p>}
        </form>
        </>}
      />
    </>
  );
}
