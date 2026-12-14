"use client";

// (Nov 29, Arthur: "I still don't know the flow... I don't want the app teaching them in any way, because they're just going to
// be skipping and skipping... the app has to somehow teach the user as soon as possible") THE FLOW, ALWAYS ON THE SCREEN.
// Not a tour and not a card to read: one thin row over the canvas whose five steps ARE the buttons that do them, in the order
// an animation is made here - the AI animates it, you change it (ask the AI or by hand), make it longer, export.
// The step that comes next is lit. Nothing to click through, nothing to skip; and "or draw it yourself" is always there, so
// nobody feels pushed into the AI.
// (Dec 4) It is the map, closed until he asks. Help is the Help me button (bottom right, src/components/support/HelpBubble.tsx).
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export const WORKFLOW_OPEN_EVENT = "diamond:workflow-open";

type Props = {
  /** frames with something really on them, whoever drew them (counted up to 2: one picture is no animation yet) */
  drawnFrames: number;
  /** the AI's own animation is one of them: the AI and Multi-Frame can change it */
  byAi: boolean;
  /** the AI is making an animation right now */
  making: boolean;
  /** it was changed or made longer since it was made: exporting makes sense now */
  changed: boolean;
  /** the AI box is open over everything: the row steps aside */
  hidden: boolean;
  onAnimate: () => void;
  onByHand: () => void;
  onLonger: () => void;
  onExport?: () => void;
};

export function FlowStrip({ drawnFrames, byAi, making, changed, hidden, onAnimate, onByHand, onLonger, onExport }: Props) {
  const [at, setAt] = useState<{ left: number; top: number; width: number } | null>(null);
  const [small, setSmall] = useState(true);
  useEffect(() => { const open = () => setSmall(false); window.addEventListener(WORKFLOW_OPEN_EVENT, open); return () => window.removeEventListener(WORKFLOW_OPEN_EVENT, open); }, []);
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
  // (Dec 4 evening) Workflow is the MAP: the row of steps opens. Help is the Help me button (bottom right). Closed in every project until he asks.
  const openRow = () => setSmall(false);
  if (!at || hidden || typeof document === "undefined") return null;
  const tight = at.width < 800;
  // (Dec 12, Arthur: "whenever I have not made an animation yet, it thinks I made an animation... You make an animation, then you edit it or
  // make it longer... then finally you export") step 1 is done only when the canvas really holds an animation - never because the AI was
  // asked, is still working, was stopped or failed. Step 2 stays the step to do, as often as he wants; Export is last.
  const made = drawnFrames > 1 && (!making || byAi), now = made ? 2 : 1;
  const byHand = made && !byAi && !making;   // (drawn by himself: the AI and Multi-Frame change only what the AI made)
  const canAi = made && byAi && !making;
  const why = making ? "Wait until the animation is on the canvas" : !made ? "Make an animation first" : "This works on animations the AI made. Yours you change with the tools on the left";
  return createPortal(
    <div className="flw" data-workspace-theme-exempt="" style={{ left: at.left, top: at.top + 4, maxWidth: at.width - 12 }} onPointerDown={(e) => e.stopPropagation()}>
      <style>{flowStyles}</style>
      {small ? (
        <button type="button" className="flw-open" onClick={openRow} title="Workflow: the easiest way to make a story here. Use the app however you like" aria-label="Workflow: the steps to make an animation">
          <WorkflowIcon />
          <span>Workflow</span>
        </button>
      ) : (
        <nav className="flw-row" aria-label="How an animation is made here" data-tight={tight ? "" : undefined}>
          <button type="button" className="flw-step" data-flow-step="make" data-now={now === 1 ? "" : undefined} data-done={made ? "" : undefined} onClick={onAnimate}
            title={making ? "The AI is making it" : made ? "Make another animation" : "Type what happens: the AI animates it. Or draw it yourself with the tools on the left"}>
            <i>{made ? "✓" : "1"}</i><span>{making && !made ? "Making it…" : made ? "Made" : "Make an animation"}</span>
          </button>
          <b aria-hidden="true">›</b>
          <span className="flw-step flw-two" data-flow-step="change" data-on={now === 2 ? "" : undefined} data-off={!made ? "" : undefined}>
            <i>2</i><span>{byHand ? "Keep drawing" : "Change it:"}</span>
            {!byHand && <>
            <button type="button" className={canAi ? "flw-go" : undefined} disabled={!canAi} data-why={canAi ? undefined : why} onClick={onByHand} title={canAi ? "Multi-Frame: change one thing on one frame with any drawing tool, and every frame gets it. Free" : why}>Multi-Frame</button>
            <button type="button" className={canAi ? "flw-go" : undefined} disabled={!canAi} data-why={canAi ? undefined : why} onClick={onAnimate} title={canAi ? "Say what should change: the AI changes it" : why}>Ask the AI</button>
            <button type="button" data-tour="longer" className={canAi ? "flw-go" : undefined} disabled={!canAi} data-why={canAi ? undefined : why} onClick={onLonger} title={canAi ? "Say what happens next: the AI adds it" : why}>Make it longer</button>
            </>}
          </span>
          {onExport && <><b aria-hidden="true">›</b><button type="button" className="flw-step" data-flow-step="export" data-on={made && (changed || byHand) ? "" : undefined} data-off={!made ? "" : undefined} disabled={!made} data-why={made ? undefined : why} onClick={onExport} title={made ? "Save it as a video, if you want: for YouTube or your family" : why}><i>3</i><span>Export</span></button></>}
          {!tight && !made && <span className="flw-free" title="This is what the app is best at, but you never have to do it this way: draw every frame yourself, or use it however you like">or any way you like</span>}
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
.flw-row { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 4px; max-width: 100%; overflow: hidden; padding: 4px 5px; border-radius: 12px; background: var(--da-panel, #1a1a1e); border: 1px solid var(--da-border, #2c2c32); box-shadow: 0 6px 22px rgba(0, 0, 0, .35); white-space: nowrap; }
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
.flw-step[data-on] { color: #fff; }
.flw-step[data-on] i { background: var(--da-accent, #0066ff); color: #fff; }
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
