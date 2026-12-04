"use client";

// (Nov 29, Arthur: "I still don't know the flow... I don't want the app teaching them in any way, because they're just going to
// be skipping and skipping... the app has to somehow teach the user as soon as possible") THE FLOW, ALWAYS ON THE SCREEN.
// Not a tour and not a card to read: one thin row over the canvas whose five steps ARE the buttons that do them, in the order
// an animation is made here - the AI animates it, you change it (ask the AI or by hand), make it longer, export.
// The step that comes next is lit. Nothing to click through, nothing to skip; and "or draw it yourself" is always there, so
// nobody feels pushed into the AI.
// (Dec 4) It is the map, closed until he asks: the Workflow button is the editor's "What do I do now?" (the teaching brain shows the
// next step at once, as one sentence by the real button: src/lib/learn/brain.ts + NextTip.tsx). Tips are never shown here.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { brainSay, loadTeach, subscribeTeach, teachLevel } from "@/src/lib/learn/teach";
import { installStuckWatch } from "@/src/lib/learn/stuckWatch";

export const WORKFLOW_OPEN_EVENT = "diamond:workflow-open";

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
  // (how much the app guides: "off" = no Workflow at all; Settings, Help)
  const [level, setLevel] = useState(teachLevel());
  useEffect(() => { void loadTeach(userId); return subscribeTeach(() => setLevel(teachLevel())); }, [userId]);
  useEffect(() => { installStuckWatch(); }, []);
  useEffect(() => { const open = () => setSmall(false); window.addEventListener(WORKFLOW_OPEN_EVENT, open); return () => window.removeEventListener(WORKFLOW_OPEN_EVENT, open); }, []);
  void busy;
  // it sits over the top of the canvas area (the canvas itself never moves or shrinks for it)
  useEffect(() => {
    let frame = 0;
    const place = () => {
      const host = document.querySelector<HTMLElement>("[data-workspace-canvas-host]");
      if (!host) { setAt(null); return; }
      const r = host.getBoundingClientRect();
      // (Dec 4) the canvas is not on the screen (Export, a page over it): no Workflow either
      if (r.width < 200 || r.height < 100 || document.querySelector("[data-animation-export], main[aria-label^='Export ']")) { setAt(null); return; }
      setAt((was) => (was && Math.abs(was.left - (r.left + r.width / 2)) < 1 && Math.abs(was.top - r.top) < 1 && Math.abs(was.width - r.width) < 1 ? was : { left: r.left + r.width / 2, top: r.top, width: r.width }));
    };
    const soon = () => { window.cancelAnimationFrame(frame); frame = window.requestAnimationFrame(place); };
    soon();
    const timer = window.setInterval(place, 1200);   // (panels slide in and out without a resize event)
    window.addEventListener("resize", soon);
    return () => { window.clearInterval(timer); window.cancelAnimationFrame(frame); window.removeEventListener("resize", soon); };
  }, []);
  // (Dec 4, Arthur: "a snap") Workflow = "What do I do now?" in the editor: the row (the map) opens AND the next step shows at once,
  // as one sentence by the real button (the teaching brain, src/lib/learn/brain.ts). Closed in every project until he asks.
  const openRow = () => { setSmall(false); brainSay({ kind: "asked" }); };
  if (!at || hidden || level === "off" || typeof document === "undefined") return null;
  const tight = at.width < 800;
  return createPortal(
    <div className="flw" data-workspace-theme-exempt="" style={{ left: at.left, top: at.top + 4, maxWidth: at.width - 12 }} onPointerDown={(e) => e.stopPropagation()}>
      <style>{flowStyles}</style>
      {small ? (
        <button type="button" className="flw-open" onClick={openRow} title="What do I do now? Your next step, and the whole way" aria-label="Workflow: what do I do now?">
          <WorkflowIcon />
          <span>Workflow</span>
        </button>
      ) : (
        <nav className="flw-row" aria-label="How an animation is made here" data-tight={tight ? "" : undefined}>
          <button type="button" className="flw-step" data-now={!hasAnimation ? "" : undefined} data-done={hasAnimation ? "" : undefined} onClick={onAnimate}
            title={hasAnimation ? "Make another animation, or add to this one" : "Type what happens: the AI animates it"}>
            <i>{hasAnimation ? "✓" : "1"}</i><span>{hasAnimation ? "Animated" : "Animate with AI"}</span>
          </button>
          <b aria-hidden="true">›</b>
          <span className="flw-step flw-two" data-off={!hasAnimation ? "" : undefined}>
            <i>2</i><span>Change it:</span>
            <button type="button" className={hasAnimation ? "flw-go" : undefined} disabled={!hasAnimation} data-why={hasAnimation ? undefined : "Make an animation first"} onClick={onAnimate} title={hasAnimation ? "Say what should change: the AI changes it" : "Make an animation first"}>ask AI</button>
            <em>or</em>
            <button type="button" className={hasAnimation ? "flw-go" : undefined} disabled={!hasAnimation} data-why={hasAnimation ? undefined : "Make an animation first"} onClick={onByHand} title={hasAnimation ? "Multi-Frame: change one frame yourself and it does the same change on every frame" : "Make an animation first"}>by hand (Multi-Frame)</button>
          </span>
          <b aria-hidden="true">›</b>
          <button type="button" className="flw-step" data-off={!hasAnimation ? "" : undefined} disabled={!hasAnimation} data-why={hasAnimation ? undefined : "Make an animation first"} onClick={onLonger} title={hasAnimation ? "Say what happens next: the AI adds it" : "Make an animation first"}><i>3</i><span>Make it longer</span></button>
          {onExport && <><b aria-hidden="true">›</b><button type="button" className="flw-step" onClick={onExport} title="Save it as a video"><i>4</i><span>Export</span></button></>}
          {!tight && <span className="flw-free" title="You never have to use the AI: pick a tool on the left and draw every frame yourself">or just draw</span>}
          <button type="button" className="flw-hide" aria-label="Close the workflow" title="Close" onClick={() => setSmall(true)}><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l6 6M9 3 3 9" /></svg></button>
        </nav>
      )}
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

// (Dec 4) one look (docs/TEACHING_REBUILD_PLAN_DEC4.md 3.1): the app's colour names only, blue never turns grey, a focus ring on every button
const flowStyles = `
.flw { position: fixed; z-index: 60; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; font: 500 12.5px/1.3 var(--font-geist-sans), system-ui, sans-serif; color: var(--da-text-2, #d2d2d7); pointer-events: none; }
.flw > * { pointer-events: auto; }
.flw button:focus-visible { outline: 2px solid var(--da-focus, #4d94ff); outline-offset: 2px; }
.flw-row { display: flex; align-items: center; gap: 4px; max-width: 100%; overflow: hidden; padding: 4px 5px; border-radius: 12px; background: var(--da-panel, #1a1a1e); border: 1px solid var(--da-border, #2c2c32); box-shadow: 0 6px 22px rgba(0, 0, 0, .35); white-space: nowrap; }
.flw-row > b { color: var(--da-muted, #7a7a84); font-weight: 400; }
.flw-step { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px 0 4px; flex-shrink: 0; border-radius: var(--da-radius-control, 10px); border: 1px solid transparent; background: transparent; color: inherit; font: inherit; cursor: pointer; }
.flw-step i { display: inline-grid; place-items: center; width: 18px; height: 18px; border-radius: 50%; background: var(--da-hover, #3a3a41); color: #fff; font-style: normal; font-size: 11px; font-weight: 700; }
button.flw-step:hover:not(:disabled):not([data-now]) { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; }
/* the step to do next is a real button: solid blue, lighter blue under the pointer (never grey) */
button.flw-step[data-now] { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); color: #fff; font-weight: 600; padding-right: 10px; }
button.flw-step[data-now]::after { content: "→"; margin-left: 2px; }
button.flw-step[data-now]:hover { background: var(--da-accent-hover, #1f7aff); border-color: var(--da-accent-hover, #1f7aff); box-shadow: var(--da-glow-primary-hover, none); }
button.flw-step[data-now] i { background: #fff; color: var(--da-accent, #0066ff); }
.flw-step[data-done] i { background: transparent; border: 1px solid var(--da-focus, #4d94ff); color: var(--da-focus, #4d94ff); }
.flw-step[data-off], .flw-step:disabled, .flw-two button:disabled { opacity: .5; cursor: default; }
/* step 2 is a label with two real buttons (no box around the label: it can't be clicked) */
.flw-two { cursor: default; padding-right: 2px; }
.flw-two button { height: 24px; padding: 0 9px; border-radius: 8px; border: 1px solid var(--da-border, #2c2c32); background: var(--da-panel, #1a1a1e); color: var(--da-text-2, #d2d2d7); font: inherit; cursor: pointer; }
.flw-two button:hover:not(:disabled) { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; }
.flw-two button.flw-go { background: var(--da-accent, #0066ff); border-color: var(--da-accent, #0066ff); color: #fff; font-weight: 600; }
.flw-two button.flw-go:hover { background: var(--da-accent-hover, #1f7aff); border-color: var(--da-accent-hover, #1f7aff); }
.flw-two em { font-style: normal; color: var(--da-muted, #8a8a94); }
.flw-free { margin-left: 6px; padding-left: 10px; border-left: 1px solid var(--da-border, #2c2c32); color: var(--da-muted, #9a9aa4); font-weight: 400; }
.flw-hide { width: 24px; height: 24px; border-radius: 8px; border: 0; background: transparent; color: var(--da-muted, #8a8a94); cursor: pointer; }
.flw-hide:hover { color: #fff; }
.flw-open { display: inline-flex; align-items: center; gap: 7px; height: 30px; padding: 0 12px 0 10px; border-radius: var(--da-radius-control, 10px); border: 1px solid var(--da-border, #2c2c32); background: var(--da-panel, #1a1a1e); color: var(--da-text-2, #d2d2d7); font: 600 12.5px/1 var(--font-geist-sans), system-ui, sans-serif; cursor: pointer; box-shadow: 0 6px 18px rgba(0, 0, 0, .35); }
.flw-open svg { color: var(--da-focus, #4d94ff); flex-shrink: 0; }
.flw-open:hover { border-color: var(--da-hover, #3a3a41); background: var(--da-hover, #3a3a41); color: #fff; box-shadow: var(--da-glow-hover, none); }
.flw-row[data-tight] .flw-step span { max-width: 132px; overflow: hidden; text-overflow: ellipsis; }
`;
