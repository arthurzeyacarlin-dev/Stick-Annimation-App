"use client";

// (Nov 29, Arthur: "I still don't know the flow... I don't want the app teaching them in any way, because they're just going to
// be skipping and skipping... the app has to somehow teach the user as soon as possible") THE FLOW, ALWAYS ON THE SCREEN.
// Not a tour and not a card to read: one thin row over the canvas whose five steps ARE the buttons that do them, in the order
// an animation is made here - the AI animates it, you change it (ask the AI or by hand), make it longer, export.
// The step that comes next is lit. Nothing to click through, nothing to skip; and "or draw it yourself" is always there, so
// nobody feels pushed into the AI.
// (Nov 29, Arthur: "only one thing teaching the user... I want to listen to the app. That's the only tutorial I want") it is also
// THE ONE TEACHER: a lesson (src/lib/learn/guidance.ts) is shown here, under the steps, one at a time, when it is needed - like
// Multi-Frame the moment the AI says it can't change how something looks. Never while the tour or another guide is up.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { getGuidePhase, subscribeGuidePhase } from "@/src/components/learn/firstAnimationGuideRules";
import { readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";
import { LESSON_EVENT, holdEditorTeacher, guidance, lessonWanted, loadGuidance, markLessonSeen, setGuidanceLevel, subscribeGuidance, type Lesson } from "@/src/lib/learn/guidance";
import { installStuckWatch, noteLookingAround, userIsWriting } from "@/src/lib/learn/stuckWatch";

// (Nov 29, Arthur: "on default it's closed... once they're finished being taught... it goes from closed to open... once the app
// taught them once in that account, it never teaches them again unless redone in settings, or a new account")
// Closed in every project. It opens by itself ONCE per account: the first time he is in the editor with no tour or guide showing.
export const FLOW_PREF_KEY = "workflow-row";
export const WORKFLOW_OPEN_EVENT = "diamond:workflow-open";
const FLOW_SCHEMA = "workflow-row/v1";
type FlowSeen = { schema: string; openedAt: string | null };
/** (Settings: "Start guided tour") the row opens by itself once more. */
export async function showWorkflowAgain() {
  try { const was = await readAccountJson<FlowSeen>("preferences", FLOW_PREF_KEY); await writeAccountJson<FlowSeen>("preferences", FLOW_PREF_KEY, { schema: FLOW_SCHEMA, openedAt: null }, was?.revision ?? 0); } catch { /* not reset */ }
}
const teachingShows = () => Boolean(document.querySelector(".da-learn-bar, [data-first-animation-guide], .fxb-coach")) || getGuidePhase() !== "idle";

type Props = {
  hasAnimation: boolean;
  /** the AI is making something right now */
  busy: boolean;
  /** the AI box is open over everything: the row steps aside */
  hidden: boolean;
  onAnimate: () => void;
  onByHand: () => void;
  onLonger: () => void;
  onExport?: () => void;
};

export function FlowStrip({ hasAnimation, busy, hidden, onAnimate, onByHand, onLonger, onExport }: Props) {
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  const [small, setSmall] = useState(true);
  const userId = useAccountSession()?.id ?? null;
  // (how much the app guides: "off" = no Workflow at all)
  const [level, setLevel] = useState(guidance().level);
  useEffect(() => { void loadGuidance(userId); return subscribeGuidance(() => setLevel(guidance().level)); }, [userId]);
  const [askHide, setAskHide] = useState(false);
  // THE LESSON up now (one at a time; another one waits) and how often each stuck moment happened in this visit
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const lessonRef = useRef<Lesson | null>(null); lessonRef.current = lesson;
  const queue = useRef<Lesson[]>([]), times = useRef(new Map<string, number>());
  useEffect(() => {
    const take = (event: Event) => {
      const next = (event as CustomEvent<Lesson>).detail; if (!next?.id) return;
      const n = (times.current.get(next.id) ?? 0) + 1; times.current.set(next.id, n);
      if (!lessonWanted(next, n > 1)) return;
      if (lessonRef.current?.id === next.id || queue.current.some((q) => q.id === next.id)) return;
      queue.current.push(next);
    };
    window.addEventListener(LESSON_EVENT, take);
    // (shown when nothing else is teaching: never two teachers at once; Nov 30: and never while he writes or dictates - it waits)
    const timer = window.setInterval(() => {
      if (lessonRef.current || !queue.current.length || teachingShows() || userIsWriting()) return;
      const next = queue.current.shift()!;
      setLesson(next); setSmall(false); void markLessonSeen(next.id);
    }, 400);
    return () => { window.removeEventListener(LESSON_EVENT, take); window.clearInterval(timer); };
  }, []);
  // (Nov 29, Arthur: "the app always figures out if the user is struggling") the stuck watcher (stuckWatch.ts); this row is the
  // editor's teacher, so tips are shown here and not by QuickTip
  useEffect(() => { installStuckWatch(); return holdEditorTeacher(); }, []);
  // LOOKING AROUND in an editor with no animation yet: the pointer goes over button after button and nothing is pressed
  const hasAnimationRef = useRef(hasAnimation); hasAnimationRef.current = hasAnimation;
  // (Nov 30) the AI box open or the AI making something = he is with the AI, not lost
  const withAiRef = useRef(hidden || busy); withAiRef.current = hidden || busy;
  useEffect(() => {
    let movedAt = 0; const hovered = new Map<Element, number>();
    const over = (event: PointerEvent) => {
      movedAt = Date.now();
      const button = event.target instanceof Element ? event.target.closest("button, [role='button'], a") : null;
      if (button) hovered.set(button, movedAt);
    };
    const press = () => hovered.clear();
    const timer = window.setInterval(() => {
      if (withAiRef.current) { hovered.clear(); return; }
      const now = Date.now();
      for (const [el, at] of hovered) if (now - at > 30_000) hovered.delete(el);
      noteLookingAround(!hasAnimationRef.current && hovered.size >= 5, now - movedAt < 5_000);
    }, 5_000);
    window.addEventListener("pointerover", over, true); window.addEventListener("pointerdown", press, true);
    return () => { window.clearInterval(timer); window.removeEventListener("pointerover", over, true); window.removeEventListener("pointerdown", press, true); };
  }, []);
  useEffect(() => { const open = () => setSmall(false); window.addEventListener(WORKFLOW_OPEN_EVENT, open); return () => window.removeEventListener(WORKFLOW_OPEN_EVENT, open); }, []);
  // the one time it opens by itself (per account), as soon as no tour or guide is showing
  useEffect(() => {
    if (!userId) return;
    let stop = false, timer = 0, unsubscribe = () => {};
    void (async () => {
      let record: Awaited<ReturnType<typeof readAccountJson<FlowSeen>>> = null;
      try { record = await readAccountJson<FlowSeen>("preferences", FLOW_PREF_KEY); } catch { return; }
      if (stop || record?.value?.openedAt || guidance().level !== "full") return;
      const tryOpen = () => {
        if (stop || teachingShows()) return;
        stop = true; window.clearInterval(timer); unsubscribe();
        // (remembered BEFORE it opens: a failed save = it does not open by itself, never twice)
        void writeAccountJson<FlowSeen>("preferences", FLOW_PREF_KEY, { schema: FLOW_SCHEMA, openedAt: new Date().toISOString() }, record?.revision ?? 0).then(() => setSmall(false)).catch(() => {});
      };
      unsubscribe = subscribeGuidePhase(tryOpen);
      timer = window.setInterval(tryOpen, 1500);
      window.setTimeout(tryOpen, 1200);
    })();
    return () => { stop = true; window.clearInterval(timer); unsubscribe(); };
  }, [userId]);
  // it sits over the top of the canvas area (the canvas itself never moves or shrinks for it)
  useEffect(() => {
    let frame = 0;
    const place = () => {
      const host = document.querySelector<HTMLElement>("[data-workspace-canvas-host]");
      if (!host) { setAt(null); return; }
      const r = host.getBoundingClientRect();
      setAt((was) => (was && Math.abs(was.left - (r.left + r.width / 2)) < 1 && Math.abs(was.top - r.top) < 1 && Math.abs(was.width - r.width) < 1 ? was : { left: r.left + r.width / 2, top: r.top, width: r.width }));
    };
    const soon = () => { window.cancelAnimationFrame(frame); frame = window.requestAnimationFrame(place); };
    soon();
    const timer = window.setInterval(place, 1200);   // (panels slide in and out without a resize event)
    window.addEventListener("resize", soon);
    return () => { window.clearInterval(timer); window.cancelAnimationFrame(frame); window.removeEventListener("resize", soon); };
  }, []);
  const shrink = (next: boolean) => { setSmall(next); if (next) { setLesson(null); setAskHide(false); } };
  // (a lesson is shown even over the AI box: it is what he needs right then)
  if (!at || (hidden && !lesson) || level === "off" || typeof document === "undefined") return null;
  const lit = lesson?.step ?? null;
  const tight = at.width < 800;
  return createPortal(
    <div className="flw" data-workspace-theme-exempt="" data-lesson={lesson ? "" : undefined} style={{ left: at.left, top: at.top + 4, maxWidth: at.width - 12 }} onPointerDown={(e) => e.stopPropagation()}>
      <style>{flowStyles}</style>
      {small ? (
        <button type="button" className="flw-open" onClick={() => shrink(false)} title="Your workflow: what to do next, step by step" aria-label="Open your workflow">
          <WorkflowIcon />
          <span>Workflow</span>
        </button>
      ) : (
        <nav className="flw-row" aria-label="How an animation is made here" data-tight={tight ? "" : undefined}>
          <button type="button" className="flw-step" data-now={(lit ? lit === 1 : !hasAnimation) ? "" : undefined} data-done={hasAnimation && lit !== 1 ? "" : undefined} onClick={onAnimate}
            title={hasAnimation ? "Make another animation, or add to this one" : "Type what happens: the AI animates it"}>
            <i>{hasAnimation ? "✓" : "1"}</i><span>{hasAnimation ? "Animated" : "Animate with AI"}</span>
          </button>
          <b aria-hidden="true">›</b>
          <span className="flw-step flw-two" data-now={(lit ? lit === 2 : hasAnimation) ? "" : undefined} data-off={!hasAnimation ? "" : undefined}>
            <i>2</i><span>Change it:</span>
            <button type="button" disabled={!hasAnimation} onClick={onAnimate} title={hasAnimation ? "Say what should change: the AI changes it" : "First make an animation"}>ask AI</button>
            <em>or</em>
            <button type="button" disabled={!hasAnimation} onClick={onByHand} title={hasAnimation ? "Multi-Frame: change one frame yourself and it does the same change on every frame" : "First make an animation"}>by hand (Multi-Frame)</button>
          </span>

          <b aria-hidden="true">›</b>
          <button type="button" className="flw-step" data-off={!hasAnimation ? "" : undefined} disabled={!hasAnimation} onClick={onLonger} title={hasAnimation ? "Say what happens next: the AI adds it" : "First make an animation"}><i>3</i><span>Make it longer</span></button>
          {onExport && <><b aria-hidden="true">›</b><button type="button" className="flw-step" onClick={onExport} title="Save it as a video"><i>4</i><span>Export</span></button></>}
          {!tight && <span className="flw-free" title="You never have to use the AI: pick a tool on the left and draw every frame yourself">or just draw</span>}
          <button type="button" className="flw-hide" aria-label="Close the workflow" title="Close" onClick={() => shrink(true)}><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l6 6M9 3 3 9" /></svg></button>
        </nav>
      )}
      {!small && lesson && (
        <div className="flw-lesson" role="status" aria-live="polite">
          <span className="flw-lesson-mark" aria-hidden="true"><WorkflowIcon size={14} /></span>
          <p>{lesson.text}</p>
          <div className="flw-lesson-go">
            {lesson.action && <button type="button" className="flw-lesson-main" onClick={() => { const a = lesson.action!; setLesson(null); window.dispatchEvent(new CustomEvent(a.event, { detail: a.detail })); }}>{lesson.action.label}</button>}
            <button type="button" onClick={() => setLesson(null)}>Got it</button>
          </div>
        </div>
      )}
      {!small && !lesson && (askHide ? (
        <div className="flw-lesson" role="dialog" aria-label="Hide the Workflow">
          <p>Hide the Workflow and every tip? For when you know your way around. Bring them back any time in Settings, Help.</p>
          <div className="flw-lesson-go">
            <button type="button" onClick={() => { setAskHide(false); void setGuidanceLevel("off"); }}>Hide them</button>
            <button type="button" className="flw-lesson-main" onClick={() => setAskHide(false)}>Keep them</button>
          </div>
        </div>
      ) : <button type="button" className="flw-off" onClick={() => setAskHide(true)} title="For when you know your way around: hide the Workflow and the tips">I know my way: hide this</button>)}
    </div>,
    document.body,
  );
}

/** (Nov 29, Arthur: "Workflow needs a better icon still. It needs to be cool") two steps joined by a path: the done one, the next one */
// (Nov 29 15:47, Arthur: "I don't like the icon for workflow... not a sideways V, not a worm... something that makes sense") your
// steps: a checklist - two steps done (ticked), the next one still open
function WorkflowIcon({ size = 18 }: { size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d="m3 5.6 1.7 1.7L8 4" />
      <path d="M11.5 5.7H21" />
      <path d="m3 11.6 1.7 1.7L8 10" />
      <path d="M11.5 11.7H21" />
      <circle cx="5.5" cy="18" r="2.3" />
      <path d="M11.5 18H21" opacity=".55" />
    </svg>
  );
}

const flowStyles = `
.flw { position: fixed; z-index: 60; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; font: 500 12.5px/1.3 system-ui, -apple-system, "Segoe UI", sans-serif; color: var(--da-text-2, #d2d2d7); pointer-events: none; }
.flw > * { pointer-events: auto; }
.flw-row { display: flex; align-items: center; gap: 4px; max-width: 100%; overflow: hidden; padding: 4px 5px; border-radius: 12px; background: rgba(24, 24, 28, .94); border: 1px solid var(--da-border, #2c2c32); box-shadow: 0 6px 22px rgba(0, 0, 0, .35); white-space: nowrap; }
.flw-row > b { color: var(--da-muted, #7a7a84); font-weight: 400; }
.flw-step { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px 0 4px; flex-shrink: 0; border-radius: 8px; border: 1px solid transparent; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.flw-step i { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: #34343c; color: #fff; font-style: normal; font-size: 11px; font-weight: 700; }
button.flw-step:hover:not(:disabled):not([data-now]) { background: #2a2a31; border-color: #3a3a44; color: #fff; }
/* (Nov 29, Arthur: "I have no clue I need to click on it... when I hover over something blue, it turns grey: that looks like a
   bad button") the step to do next is a real button: solid blue, lighter blue under the pointer, an arrow that says "go" */
button.flw-step[data-now] { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); color: #fff; font-weight: 600; padding-right: 10px; box-shadow: 0 2px 10px rgba(0, 102, 255, .35); }
button.flw-step[data-now]::after { content: "→"; margin-left: 2px; }
button.flw-step[data-now]:hover { background: #1f7aff; border-color: #1f7aff; }
button.flw-step[data-now] i { background: #fff; color: var(--da-accent, #0066ff); }
span.flw-step[data-now] { background: rgba(0, 102, 255, .14); border-color: var(--da-accent, #0066ff); color: #fff; }
span.flw-step[data-now] i { background: var(--da-accent, #0066ff); }
.flw-two button:not(:disabled) { cursor: pointer; }
span.flw-step[data-now] .flw-two-go, span.flw-step[data-now] button:not(:disabled) { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); }
span.flw-step[data-now] button:not(:disabled):hover { background: #1f7aff; border-color: #1f7aff; }
.flw-step[data-done] i { background: transparent; border: 1px solid #4d94ff; color: #4d94ff; }
.flw-step[data-off], .flw-step:disabled { opacity: .5; cursor: default; }
.flw-two { cursor: default; padding-right: 5px; }
.flw-two button { height: 22px; padding: 0 8px; border-radius: 6px; border: 1px solid #3a3a44; background: #2a2a31; color: #fff; font: inherit; cursor: pointer; }
.flw-two button:hover:not(:disabled) { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); }
.flw-two button:disabled { cursor: default; }
.flw-two em { font-style: normal; color: var(--da-muted, #8a8a94); }
.flw-free { margin-left: 6px; padding-left: 10px; border-left: 1px solid #34343c; color: var(--da-muted, #9a9aa4); font-weight: 400; }
.flw-hide, .flw-x { width: 22px; height: 22px; border-radius: 6px; border: 0; background: transparent; color: var(--da-muted, #8a8a94); font-size: 15px; line-height: 1; cursor: pointer; }
.flw-hide:hover, .flw-x:hover { background: #2a2a31; color: #fff; }
.flw-open { display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 12px 0 10px; border-radius: 10px; border: 1px solid rgba(77, 148, 255, .55); background: rgba(24, 24, 28, .96); color: #fff; font: 600 12.5px/1 system-ui, -apple-system, "Segoe UI", sans-serif; letter-spacing: .01em; cursor: pointer; box-shadow: 0 6px 18px rgba(0, 0, 0, .35), 0 0 0 3px rgba(0, 102, 255, .10); }
.flw-open svg { color: #4d94ff; flex-shrink: 0; }
.flw-open i { font-style: normal; color: #4d94ff; margin-left: 1px; }
.flw-open:hover { border-color: #4d94ff; background: #1d1d23; }
.flw[data-lesson] { z-index: 1300; }
.flw-lesson { display: flex; align-items: center; gap: 10px; max-width: min(640px, 100%); padding: 9px 10px 9px 12px; border-radius: 12px; background: rgba(24, 24, 28, .97); border: 1px solid var(--da-accent, #0066ff); box-shadow: 0 10px 30px rgba(0, 0, 0, .45), 0 0 0 3px rgba(0, 102, 255, .12); color: #fff; white-space: normal; }
.flw-lesson p { margin: 0; flex: 1; font-size: 13px; line-height: 1.4; }
.flw-lesson-mark { color: #4d94ff; display: inline-flex; }
.flw-lesson-go { display: flex; gap: 6px; flex-shrink: 0; }
.flw-lesson-go button { height: 28px; padding: 0 11px; border-radius: 8px; border: 1px solid #3a3a44; background: #24242a; color: #fff; font: 600 12.5px/1 system-ui, -apple-system, "Segoe UI", sans-serif; cursor: pointer; white-space: nowrap; }
.flw-lesson-go button:hover { background: #2e2e36; }
.flw-lesson-go .flw-lesson-main { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); }
.flw-lesson-go .flw-lesson-main:hover { background: #1f7aff; border-color: #1f7aff; }
.flw-off { border: 0; background: transparent; color: var(--da-muted, #8a8a94); font: 400 11.5px/1 system-ui, -apple-system, "Segoe UI", sans-serif; cursor: pointer; padding: 2px 6px; border-radius: 6px; }
.flw-off:hover { color: #fff; background: rgba(42, 42, 49, .9); }
.flw-row[data-tight] .flw-step span { max-width: 132px; overflow: hidden; text-overflow: ellipsis; }
`;
