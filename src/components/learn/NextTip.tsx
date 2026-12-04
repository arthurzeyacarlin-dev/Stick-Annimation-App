"use client";

// (Dec 4, Arthur: "a snap and a flow... not forced, not irritating, no tutorial first") THE ONE TIP CARD. The only teaching look in
// the app: one short sentence next to the real button, with a soft blue ring around that button. It shows whatever the brain
// (src/lib/learn/brain.ts) picks and nothing else, and it goes the moment he does the thing.
//   Next tip  - small dark card, thin blue border; X closes it
//   Must-read - the same card glowing (only 3 in the whole first session): its action buttons work at once, "Got it" waits 5 s
//   Stuck help - the same card as a Next tip
// On a phone it is a full-width strip just above the bottom bar; the ring still goes around the real button.
// It never blocks anything (no cover, no lock), never moves or resizes the canvas, and never touches drawing, the AI or money.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { currentBrain, loadTeach, subscribeTeach } from "@/src/lib/learn/teach";
import { installStuckWatch, userIsWriting } from "@/src/lib/learn/stuckWatch";
import { placeCard, ringFor, type Box } from "@/src/lib/learn/place";
import type { Place, Tip, TipAction, View } from "@/src/lib/learn/brain";

// where each tip points (the brain only knows the names)
const TARGETS: Record<string, string[]> = {
  "home-box": ['[data-tour="animate-home"]'],
  "recent": ['[data-tour="recent"] button', '[data-tour="open-project"]'],
  "credits": ['section[aria-labelledby="dashboard-heading"] [role="meter"]'],
  "email-code": ['input[aria-label="The 6-digit code"]'],
  "ai-box": ['form[aria-label="AI Animator message composer"]'],
  "plan-card": ["[data-v1-gate]"],
  "ai-field": [".ai-top-field", '[data-pe-tab="ai"]'],
  "ai-last": [".v1-reply:not([data-v1-live])", "[data-v1-handfix]"],
  "play": ['[data-tour="play"]'],
  "timeline": ['[data-tour="timeline"]'],
  "export": ['[data-tour="editor-export"]'],
  "pencil": ['[data-workspace-tool="pencil"]', '[data-workspace-tool="brush"]'],
  "tools-tab": [".pe-draw-tab"],
  "undo": ['.drawing-topbar button[aria-label="Undo"]', 'button[aria-label="Undo"]'],
  "add-layer": ['button[aria-label="Add layer"]'],
  "mf-toggle": ['[data-tour="fix-frames"]'],
  "mf-go": ["[data-v1-fix-range-go]"],
  "mf-panel": ["[data-multi-frame-steps]", '[data-tour="canvas"]'],
  "mf-box": ["[data-brain-mf-box]"],
  "canvas": ['[data-tour="canvas"]'],
  "credits-card": ["[data-v1-out-of-credits]"],
};
const shown = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth && getComputedStyle(el).visibility !== "hidden";
};
const findAll = (key: string) => {
  const found: HTMLElement[] = [];
  for (const sel of TARGETS[key] ?? []) {
    const all = [...document.querySelectorAll(sel)].filter(shown);
    const pick = key === "plan-card" || key === "ai-last" ? all.at(-1) : all[0];   // (the newest card / answer)
    if (pick) { found.push(pick); break; }
  }
  return found;
};
const onPhone = () => /^(phone|tablet)$/.test(document.documentElement.getAttribute("data-device") ?? "") || window.innerWidth <= 640;
type AiStatusLike = { busy?: string | null; waiting?: boolean; hasAnimation?: boolean };
const aiStatus = () => (window as Window & { __diamondAiStatus?: AiStatusLike }).__diamondAiStatus ?? null;

function placeOf(pathname: string): Place {
  if (pathname.startsWith("/credits")) return "dashboard";
  if (pathname.startsWith("/plans")) return "plans";
  if (pathname.startsWith("/settings")) return "settings";
  if (pathname !== "/") return "other";
  if (document.querySelector("[data-animation-export], main[aria-label^='Export ']")) return "export";
  if (document.documentElement.getAttribute("data-home-view") === "animationWorkspace" || shown(document.querySelector('[data-tour="canvas"]'))) return "editor";
  return shown(document.querySelector('[data-tour="new-project"]')) ? "home" : "other";
}

let pointerDown = false;
let playingSince = 0;
function readView(pathname: string): View {
  const s = aiStatus();
  const phone = onPhone();
  const playingNow = Boolean(document.querySelector('[data-tour="play"][aria-label="Pause"]'));
  playingSince = playingNow ? playingSince || Date.now() : 0;
  const aiOpen = Boolean(document.querySelector('.ai-spot-scrim[data-open="true"]')) || (phone && Boolean(document.querySelector('[data-pe-tab="ai"][aria-selected="true"]')) && shown(document.querySelector('form[aria-label="AI Animator message composer"]')));
  const busy = pointerDown || Boolean(document.querySelector('[role="menu"], [role="listbox"], dialog[open]:not([data-brain-ok]), [aria-modal="true"]:not(.ai-spot), section[aria-label="Help"]:not([hidden]), [data-multi-frame-steps] .fxb-spin, .fxb-busy'));   // (Multi-Frame working = busy)
  return {
    place: placeOf(pathname), phone,
    hasAnimation: Boolean(s?.hasAnimation),
    aiOpen, aiMaking: /^(running|finishing)$/.test(s?.busy ?? ""), aiTalking: s?.busy === "thinking",
    planCard: Boolean(s?.waiting) && Boolean(document.querySelector("[data-v1-gate]")),
    playing: playingNow,   // (Dec 4: the whole time it plays, a looping clip too: no tip then)
    busy, writing: userIsWriting(),
    multiFrame: document.body.dataset.multiFrame === "on",
    mfWaiting: Boolean(document.querySelector("[data-v1-fix-range-go]:not(:disabled)")),
    emailConfirmNeeded: Boolean(document.querySelector('input[aria-label="The 6-digit code"]')),
    projects: document.querySelector('[data-tour="recent"] button') ? 1 : 0,
    visible: (key) => findAll(key).length > 0,
  };
}

/** what a tip's button does: the app's own events and buttons, nothing new */
function run(action: TipAction, router: ReturnType<typeof useRouter>) {
  switch (action.do) {
    case "open-ai": { const field = findAll("ai-field")[0]; field?.click(); return; }
    case "mf-on": window.dispatchEvent(new Event("diamond:multi-frame-on")); return;
    case "show-mf": window.dispatchEvent(new CustomEvent("diamond:fix-frames", { detail: action.detail ?? {} })); return;
    case "plans": router.push("/plans"); return;
    case "usage": router.push("/credits"); return;
    case "confirm-email": findAll("email-code")[0]?.focus(); return;
  }
}

const MUST_WAIT_S = 5;

export function NextTip() {
  const userId = useAccountSession()?.id ?? null;
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [tip, setTip] = useState<Tip | null>(null);
  const [rings, setRings] = useState<Box[]>([]);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const [strip, setStrip] = useState<number | null>(null);   // phone: the strip's distance from the bottom
  const [wait, setWait] = useState(0);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const pathRef = useRef(pathname); pathRef.current = pathname;
  const tipRef = useRef<Tip | null>(null); tipRef.current = tip;

  useEffect(() => { void loadTeach(userId); }, [userId]);
  useEffect(() => { installStuckWatch(); }, []);

  // what he does with the pointer: a press, a hover over a button, a move (for "looking around" and "stuck")
  useEffect(() => {
    let lastMove = 0;
    const down = (e: PointerEvent) => { pointerDown = true; if (!(e.target instanceof Element && e.target.closest("[data-next-tip]"))) currentBrain()?.note({ kind: "press" }); };
    const up = () => { pointerDown = false; };
    const over = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target.closest("button, [role='button'], a, [role='tab']") : null;
      if (!el || el.closest("[data-next-tip]")) return;
      const key = el.getAttribute("aria-label") ?? el.getAttribute("data-tour") ?? (el.textContent ?? "").trim().slice(0, 30);
      if (key) currentBrain()?.note({ kind: "hover", key });
    };
    const move = () => { const now = Date.now(); if (now - lastMove > 500) { lastMove = now; currentBrain()?.note({ kind: "move" }); } };
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      const brain = currentBrain(); brain?.note({ kind: "press" });
      // (the editor's own keys: Space plays, F5 / F6 / F7 add a frame) only when he is not typing in a box
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (!brain || t?.closest("input, textarea, [contenteditable='true']") || !document.querySelector('[data-tour="canvas"]')) return;
      if (e.code === "Space" && document.querySelector('[data-tour="play"][aria-label="Play"]')) brain.note({ kind: "played" });
      if (e.key === "F5" || e.key === "F6" || e.key === "F7") brain.note({ kind: "frame-add" });
    };
    // (Dec 4) WHAT HE DID IN THE EDITOR, heard from the app's own stable tags (data-tour, data-workspace-tool): nothing in the editor's
    // code changes for it. A note never changes the screen; it only tells the brain what he already knows.
    const click = (e: MouseEvent) => {
      const brain = currentBrain(); const el = e.target instanceof Element ? e.target : null; if (!brain || !el || el.closest("[data-next-tip]")) return;
      const hit = (sel: string) => el.closest(sel);
      if (hit('[data-tour="play"][aria-label="Play"]')) brain.note({ kind: "played" });
      else if (hit("[data-frame-index]")) brain.note({ kind: "frame-click" });
      else if (hit('[data-tour="editor-export"]')) brain.note({ kind: "export-open" });
      else if (hit("[data-v1-fix-range-go]")) brain.note({ kind: "mf-go" });
      else if (hit('button[aria-label="Add layer"]')) brain.note({ kind: "layer" });
      else if (hit('[data-tour="fix-frames"]') && document.body.dataset.multiFrame !== "on") brain.note({ kind: "mf-on" });
      else if (hit("[data-workspace-tool]")) brain.note({ kind: "tool", tool: hit("[data-workspace-tool]")!.getAttribute("data-workspace-tool") ?? "" });
      else if (/^Insert (Blank )?(Key)?[Ff]rame/.test((hit('[role="menuitem"], button') as HTMLElement | null)?.textContent?.trim() ?? "")) brain.note({ kind: "frame-add" });
    };
    // a phone: tapping the canvas with no drawing tool picked (Select) = he doesn't know where the tools are
    const tap = (e: PointerEvent) => {
      if (!onPhone() || !(e.target instanceof Element) || !e.target.closest('[data-tour="canvas"]')) return;
      if (document.querySelector('[data-workspace-tool="select"][data-selected]') || !document.querySelector("[data-workspace-tool][data-selected]")) currentBrain()?.note({ kind: "canvas-tap-no-tool" });
    };
    window.addEventListener("click", click, true); window.addEventListener("pointerdown", tap, true);
    window.addEventListener("pointerdown", down, true); window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    window.addEventListener("pointerover", over, true); window.addEventListener("pointermove", move, { capture: true, passive: true }); window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("pointerover", over, true); window.removeEventListener("pointermove", move, true); window.removeEventListener("keydown", key, true);
      window.removeEventListener("click", click, true); window.removeEventListener("pointerdown", tap, true);
    };
  }, []);

  // ask the brain a few times a second; keep the ring on the real button (it can move when panels open)
  useEffect(() => {
    // (Dec 4) Multi-Frame's own moments, heard from its panel's tags (V1FixBar.tsx is not changed for it): turned on, a change
    // waiting for the blue button, done
    const mfWas = { on: false, waiting: false, done: false, watched: false, wasPlaying: false, playedFor: 0 };
    const look = () => {
      const brain = currentBrain();
      const seen = readView(pathRef.current);
      const doneNow = Boolean(document.querySelector(".fxp-done, [data-v1-fix-done]"));
      const changed = Boolean(document.querySelector("[data-v1-fix-range-go]"));
      // he WATCHED it: about 10 s of play (a clip that loops never ends by itself), or he stopped it after it ran a bit
      const playedFor = playingSince ? Date.now() - playingSince : 0;
      if (brain && ((seen.playing && playedFor >= 10_000 && !mfWas.watched) || (!seen.playing && mfWas.playedFor >= 2_000 && !mfWas.watched))) { brain.note({ kind: "watched" }); mfWas.watched = true; }
      if (!seen.playing && !mfWas.wasPlaying) mfWas.watched = false;
      mfWas.wasPlaying = seen.playing; mfWas.playedFor = playedFor;
      if (brain) {
        if (seen.multiFrame && !mfWas.on) brain.note({ kind: "mf-on" });
        if (changed && !mfWas.waiting) brain.note({ kind: "mf-change-waiting" });   // (the change is made: its blue button is there)
        if (doneNow && !mfWas.done) brain.note({ kind: "mf-done" });
      }
      mfWas.on = seen.multiFrame; mfWas.waiting = changed; mfWas.done = doneNow;
      const next = brain && userId ? brain.pick(seen) : null;
      const was = tipRef.current;
      if (next?.id !== was?.id || next?.text !== was?.text) { setTip(next); if (next?.kind === "must") setWait(MUST_WAIT_S); }
      if (!next) { setRings((r) => (r.length ? [] : r)); return; }
      const view = { width: window.innerWidth, height: window.innerHeight };
      const els = next.targets.flatMap(findAll);
      const boxes = els.map((el) => { const r = el.getBoundingClientRect(); return ringFor({ left: r.left, top: r.top, width: r.width, height: r.height }, view); });
      setRings((prev) => (prev.length === boxes.length && prev.every((b, i) => Math.abs(b.left - boxes[i].left) < 1 && Math.abs(b.top - boxes[i].top) < 1 && Math.abs(b.width - boxes[i].width) < 1 && Math.abs(b.height - boxes[i].height) < 1) ? prev : boxes));
      if (onPhone()) {
        const bars = [...document.querySelectorAll('nav[aria-label="Main places"][data-visible="true"], .pe-draw-tab')].filter(shown).map((el) => (el.closest('[role="tablist"]') ?? el).getBoundingClientRect().top);
        setStrip(Math.max(12, window.innerHeight - (bars.length ? Math.min(...bars) : window.innerHeight) + 8)); setAt(null);
      } else {
        setStrip(null);
        const card = cardRef.current?.getBoundingClientRect() ?? { width: 320, height: 96 };
        const first = els[0]?.getBoundingClientRect() ?? null;
        const spot = placeCard(first && { left: first.left, top: first.top, width: first.width, height: first.height }, { width: card.width, height: card.height }, view);
        // (never over the open Workflow row: it is the map he may want to press)
        const row = document.querySelector(".flw-row")?.getBoundingClientRect();
        if (row && spot.top < row.bottom && spot.top + card.height > row.top && spot.left < row.right && spot.left + card.width > row.left) spot.top = row.bottom + 10;
        setAt((p) => (p && Math.abs(p.left - spot.left) < 2 && Math.abs(p.top - spot.top) < 2 ? p : spot));
      }
    };
    look();
    const timer = window.setInterval(look, 250);
    const off = subscribeTeach(look);
    return () => { window.clearInterval(timer); off(); };
  }, [userId]);

  // must-read: "Got it" (and the X) wait 5 s, counted on the button; its action buttons work at once
  useEffect(() => {
    if (tip?.kind !== "must" || wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [tip, wait]);

  // (development only) make any tip appear from the console, to check the look: window.__diamondTip({ kind: "must", ... })
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as Window & { __diamondTip?: (t: Partial<Tip>) => void; __diamondBrain?: () => unknown };
    w.__diamondBrain = () => currentBrain();
    w.__diamondTip = (t) => currentBrain()?.force({ id: t.id ?? `test-${Date.now()}`, kind: t.kind ?? "next", text: t.text ?? "A test tip.", targets: t.targets ?? [], actions: t.actions });
  }, []);

  if (!tip || typeof document === "undefined") return null;
  const close = (how: "x" | "got-it" | "action" | "not-now") => { currentBrain()?.note({ kind: "closed", id: tip.id, how }); setTip(null); setRings([]); };
  const must = tip.kind === "must";
  const locked = must && wait > 0;
  const style: React.CSSProperties = strip !== null ? { left: 12, right: 12, bottom: strip } : at ? { left: at.left, top: at.top } : { left: -9999, top: 0 };
  return createPortal(
    <div data-next-tip="" data-workspace-theme-exempt="">
      <style>{tipStyles}</style>
      {rings.map((r, i) => <div key={i} aria-hidden="true" className="ntip-ring" data-must={must ? "" : undefined} style={{ left: r.left, top: r.top, width: r.width, height: r.height }} />)}
      <div ref={cardRef} className="ntip" data-kind={tip.kind} data-phone={strip !== null ? "" : undefined} role="status" aria-live="polite" style={style}>
        <p>{tip.text}</p>
        <div className="ntip-go">
          {tip.actions?.map((a) => <button key={a.label} type="button" className="ntip-main" onClick={() => { close("action"); run(a, router); }}>{a.label}</button>)}
          {must && <button type="button" className={tip.actions?.length ? "ntip-plain" : "ntip-main"} disabled={locked} onClick={() => close("got-it")}>{locked ? `Got it (${wait})` : "Got it"}</button>}
        </div>
        <button type="button" className="ntip-x" aria-label="Close tip" title="Close" disabled={locked} onClick={() => close("x")}>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l6 6M9 3 3 9" /></svg>
        </button>
      </div>
    </div>,
    document.body,
  );
}

// one look (docs/TEACHING_REBUILD_PLAN_DEC4.md 3.1): --da-panel, 1 px accent border, corners 12, Geist; must-read = the glow
const tipStyles = `
@keyframes ntip-in { from { opacity: 0; } to { opacity: 1; } }
.ntip { position: fixed; z-index: 1350; box-sizing: border-box; width: max-content; max-width: 340px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 10px; padding: 10px 34px 10px 14px; border-radius: 12px; background: var(--da-panel, #1a1a1e); border: 1px solid var(--da-accent, #0066ff); box-shadow: 0 10px 30px rgba(0, 0, 0, .45); color: var(--da-text, #f5f5f6); font: 500 13.5px/1.4 var(--font-geist-sans), system-ui, sans-serif; animation: ntip-in 120ms ease-out; }
.ntip[data-kind="must"] { box-shadow: var(--da-glow-must, 0 0 0 2px var(--da-accent, #0066ff), 0 0 26px rgba(0, 102, 255, .45)), 0 10px 30px rgba(0, 0, 0, .45); }
.ntip[data-phone] { width: auto; max-width: none; }
.ntip p { margin: 0; flex: 1 1 200px; }
.ntip-go { display: flex; gap: 8px; flex-wrap: wrap; }
.ntip-go:empty { display: none; }
.ntip button { font: 600 13px/1 var(--font-geist-sans), system-ui, sans-serif; cursor: pointer; }
.ntip-main, .ntip-plain { height: 32px; padding: 0 12px; border-radius: var(--da-radius-control, 10px); white-space: nowrap; }
.ntip-main { background: var(--da-accent, #0066ff); border: 1px solid var(--da-accent, #0066ff); color: #fff; }
.ntip-main:hover:enabled { background: var(--da-accent-hover, #1f7aff); border-color: var(--da-accent-hover, #1f7aff); box-shadow: var(--da-glow-primary-hover, 0 0 14px rgba(0, 102, 255, .45)); }
.ntip-plain { background: var(--da-panel, #1a1a1e); border: 1px solid var(--da-border, #2c2c32); color: var(--da-text-2, #d2d2d7); }
.ntip-plain:hover:enabled { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; }
.ntip button:disabled { opacity: .5; cursor: default; }
.ntip button:focus-visible { outline: 2px solid var(--da-focus, #4d94ff); outline-offset: 2px; }
.ntip-x { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: var(--da-muted, #8a8a94); }
.ntip-x:hover:enabled { color: #fff; }
.ntip[data-phone] .ntip-main, .ntip[data-phone] .ntip-plain { height: 44px; padding: 0 16px; font-size: 15px; }
.ntip[data-phone] { font-size: 15px; padding: 12px 44px 12px 16px; }
.ntip[data-phone] .ntip-x { width: 44px; height: 44px; top: 2px; right: 2px; }
.ntip-ring { position: fixed; z-index: 1349; pointer-events: none; border-radius: 12px; box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 18px rgba(0, 102, 255, .35); animation: ntip-in 120ms ease-out; }
.ntip-ring[data-must] { box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 26px rgba(0, 102, 255, .5); }
`;
