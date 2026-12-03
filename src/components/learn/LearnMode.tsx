"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { guidance, setGuidanceLevel } from "@/src/lib/learn/guidance";   // (Nov 29: stopping the tour = fewer tips, the stuck moments still teach)
import { usePathname, useRouter } from "next/navigation";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { DiamondLogo } from "@/src/components/chrome/DiamondLogo";
import { queueAnimateStart } from "@/src/components/workspace/ai/aiStart";

// SPEC-0022 Phase 6 (Arthur 2026-10-13): the one-time guided setup ("learn mode"). Steps across the new Home (redesign
// 2026-10-26). Each step outlines ONE thing with a blue glow and a card that explains it. Nothing can be clicked while
// learning. It appears once; Settings → Guided tour starts it again.
type Where = "home" | "credits" | "editor";
type Step = { must?: boolean; /* (Arthur, Nov 28) something he HAS to know: blue glowing card, and Next waits 5 seconds */ where: Where; title: string; text: string; find: () => HTMLElement | null };

const visible = (element: Element | null | undefined): HTMLElement | null => {
  if (!element) return null;
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 ? element as HTMLElement : null;
};
// Each step finds its control by a data-tour tag, so renaming a button's words can never break the tour again.
// The first VISIBLE match: the editor keeps a second, hidden copy of some controls for phones, so the first in the page
// can be the hidden one.
export const firstVisible = (elements: Iterable<Element>) => { for (const element of elements) { const found = visible(element); if (found) return found; } return null; };
const byTour = (name: string) => () => firstVisible(document.querySelectorAll(`[data-tour="${name}"]`));
// The AI Animator tab lives in the right panel (its file is shared with the AI work, so it has no tag): the tab by its name, or the
// open panel's message box on phones, where the tab is already open.
// (Nov 23) the top-bar field first: the closed command window keeps a (hidden) panel with a size, which must never be outlined
const byAiTab = () => firstVisible(document.querySelectorAll(".ai-top-field"))
  ?? firstVisible([...document.querySelectorAll("button")].filter((tab) => tab.textContent?.trim() === "AI Animator"))
  ?? firstVisible(document.querySelectorAll(".workspace-ai-panel-shell"))   // phones: the open AI sheet itself
  ?? firstVisible(document.querySelectorAll('form[aria-label="AI Animator message composer"]'))
  ?? firstVisible(document.querySelectorAll(".ai-cmd"));

// (Nov 23, Arthur: "any person ... will still get guided"; the old tour was 12 steps, 7 of them on Home before anything was
// made, and the AI was step 10) seven short steps: how to animate first, then the editor's four main places.
const STEPS: Step[] = [
  { where: "home", title: "Type it, it gets animated", must: true, text: "Type what you want to see, in plain words: “a robot does a funny dance”. The AI animates it for real and opens it in a new project.", find: byTour("animate-home") },
  { where: "home", title: "Your projects", text: "Every animation you make is saved here. Open any of them to watch, change or export it.", find: byTour("open-project") },
  { where: "home", title: "Your AI credits", text: "Animating with AI uses credits. This shows how many you have left and what you used.", find: byTour("ai-dashboard") },
  // UX Step 1 (Arthur, Nov 11): the same tour walks on into the editor, so a stranger knows what to do first.
  { where: "editor", must: true, title: "Animate anything", text: "Type here (or press ⌘K) and say what should happen. You see the plan and its exact price before anything is made.", find: byAiTab },
  { where: "editor", must: true, title: "Then change it yourself", text: "This is your canvas. When the AI has made your animation, pick a tool on the left (Pencil, Eraser, Fill…) and change any frame. With Multi-Frame, the blue button at the top, one change goes on every frame.", find: byTour("canvas") },
  { where: "editor", title: "The timeline", text: "Every frame of your animation, one after another. Click a frame to see it or draw on it.", find: byTour("timeline") },
  { where: "editor", title: "Play and Export", text: "Press Play to watch it. When it looks right, Export (top right) turns it into a video or a GIF you can share.", find: byTour("play") },
];

type Saved = { seen: boolean; active: boolean; step: number };
const keyFor = (userId: string) => `da-learn-v1:${userId}`;
const read = (userId: string): Saved => {
  try { const value = JSON.parse(localStorage.getItem(keyFor(userId)) ?? "null") as Saved | null; if (value && typeof value.step === "number") return value; } catch { /* no storage */ }
  return { seen: false, active: false, step: 0 };
};

/** Starts learn mode again (Settings → Guided tour). */
export function startLearnMode() { window.dispatchEvent(new CustomEvent("da-learn-start")); }

export function LearnMode() {
  const account = useAccountSession();
  const userId = account?.id ?? null;
  const router = useRouter();
  const pathname = usePathname();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [welcome, setWelcome] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [lost, setLost] = useState(false);
  const pathRef = useRef(pathname);
  const rectRef = useRef(rect);
  const lostSince = useRef(0);
  const nav = useRef({ step: -1, pushedAt: 0, clicks: 0, clickedAt: 0 });

  const save = useCallback((next: Saved) => {
    setSaved(next);
    if (userId) { try { localStorage.setItem(keyFor(userId), JSON.stringify(next)); } catch { /* no storage */ } }
  }, [userId]);

  useEffect(() => { pathRef.current = pathname; }, [pathname]);

  // Load this account's saved state.
  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => setSaved(read(userId)), 0);
    return () => window.clearTimeout(timer);
  }, [userId]);

  // Settings → Learn mode.
  useEffect(() => {
    const start = () => { save({ seen: true, active: true, step: 0 }); setWelcome(false); };
    window.addEventListener("da-learn-start", start);
    return () => window.removeEventListener("da-learn-start", start);
  }, [save]);

  // The welcome card: only once, only on Home, only when Home is really showing.
  useEffect(() => {
    if (!saved || saved.seen || saved.active) return;
    const id = window.setInterval(() => {
      const home = pathRef.current === "/" && !!byTour("new-project")() && !document.querySelector("[data-project-recovery-prompt]") && !document.querySelector(".drawing-right-panel");
      setWelcome(home);
    }, 700);
    return () => window.clearInterval(id);
  }, [saved]);

  // While learning: keep the outline on the target, take the user to the right screen.
  const active = !!saved?.active;
  const stepIndex = saved?.step ?? 0;
  // (Arthur, Nov 28: "things the user has to read, not just skip through... a 5-second time limit") a must-read step: Next and Stop
  // wait five seconds, counted down on the button
  const mustRead = Boolean(saved?.active && STEPS[stepIndex]?.must);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    const start = window.setTimeout(() => setWait(mustRead ? 5 : 0), 0);
    const timer = mustRead ? window.setInterval(() => setWait((left) => (left > 0 ? left - 1 : 0)), 1000) : 0;
    return () => { window.clearTimeout(start); if (timer) window.clearInterval(timer); };
  }, [mustRead, stepIndex]);
  useEffect(() => {
    if (!active) return;
    const step = STEPS[stepIndex];
    if (!step) return;
    nav.current = { step: stepIndex, pushedAt: 0, clicks: 0, clickedAt: 0 };
    const loop = () => {
      const now = performance.now();
      const state = nav.current;
      const path = pathRef.current;
      const inEditor = !!document.querySelector(".drawing-right-panel");
      if (step.where === "credits" && path !== "/credits" && now - state.pushedAt > 1500) { state.pushedAt = now; router.push("/credits"); }
      if (step.where === "home" && (path !== "/" ) && now - state.pushedAt > 1500) { state.pushedAt = now; router.push("/"); }
      if (step.where === "editor" && !inEditor) {
        if (path !== "/") { if (now - state.pushedAt > 1500) { state.pushedAt = now; router.push("/"); } }
        else if (state.clicks < 4 && now - state.clickedAt > 1800) {
          const button = byTour("new-project")();
          if (button) { state.clicks += 1; state.clickedAt = now; button.click(); }
        }
      }
      const target = step.find();
      if (target) {
        lostSince.current = 0;
        const box = target.getBoundingClientRect();
        const next = { left: box.left, top: box.top, width: box.width, height: box.height };
        const prev = rectRef.current;
        if (!prev || Math.abs(prev.left - next.left) > 0.5 || Math.abs(prev.top - next.top) > 0.5 || Math.abs(prev.width - next.width) > 0.5 || Math.abs(prev.height - next.height) > 0.5) { rectRef.current = next; setRect(next); }
        setLost(false);
      } else {
        if (!lostSince.current) lostSince.current = now;
        if (now - lostSince.current > (step.where === "editor" ? 800 : 2500)) { rectRef.current = null; setRect(null); setLost(true); }
      }
    };
    loop();
    const timer = window.setInterval(loop, 120);
    return () => window.clearInterval(timer);
  }, [active, stepIndex, router]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && wait === 0) setConfirmStop((value) => !value); };   // (not while a must-read step is counting down)
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, wait]);

  if (!userId || !saved) return null;

  const closeWelcome = (start: boolean) => { setWelcome(false); save({ seen: true, active: start, step: 0 }); };
  // (Nov 23) the welcome's main button goes straight to making one: a new project with the animate window open
  const makeFirst = () => { closeWelcome(false); queueAnimateStart(""); byTour("new-project")()?.click(); };

  if (!active) {
    if (!welcome) return null;
    return (
      <div role="dialog" aria-modal="true" aria-label="Welcome to Diamond Animator" className="da-learn-scrim">
        <style>{LEARN_CSS}</style>
        <div className="da-learn-welcome">
          <button type="button" className="da-learn-close" aria-label="Close" onClick={() => closeWelcome(false)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
          <span className="da-learn-logo"><DiamondLogo size={44} /></span>
          <h2>Welcome to Diamond Animator</h2>
          <p>Type what you want to see, and the AI animates it for real. Make your first animation now, or take a one-minute tour first.</p>
          <div className="da-learn-actions">
            <button type="button" className="da-learn-primary" onClick={makeFirst}>Make my first animation</button>
            <button type="button" className="da-learn-quiet" onClick={() => closeWelcome(true)}>Show me around</button>
          </div>
        </div>
      </div>
    );
  }

  const step = STEPS[stepIndex] ?? STEPS[0];
  const last = stepIndex >= STEPS.length - 1;
  const pad = 6;
  // (Nov 11, Arthur) the glow frame never leaves the screen, and the card never covers the bars: below the control when there is
  // room, else above it, else (a tall thing like the canvas) inside its lower part.
  const CARD = 170;
  const ring = rect ? (() => {
    const left = Math.max(4, rect.left - pad), top = Math.max(4, rect.top - pad);
    return { left, top, width: Math.min(innerWidth - 4, rect.left + rect.width + pad) - left, height: Math.min(innerHeight - 4, rect.top + rect.height + pad) - top };
  })() : null;
  // (Arthur, Nov 28: "that box, I want it to just stay anchored") the card no longer jumps to each control: it stays at the bottom
  // middle, right above the Stop / Next bar - and only goes to the top middle for a control that sits where the card would be.
  const cardWide = Math.min(340, innerWidth - 24), anchorLeft = Math.max(12, (innerWidth - cardWide) / 2);
  const overCard = (y0: number, y1: number) => Boolean(ring && ring.top < y1 && ring.top + ring.height > y0 && ring.left < anchorLeft + cardWide && ring.left + ring.width > anchorLeft);
  const anchorTop = overCard(innerHeight - 84 - CARD - 8, innerHeight) && !overCard(0, 60 + CARD + 8);
  const finish = () => { setFinishing(false); save({ seen: true, active: false, step: 0 }); };
  const filled = finishing ? STEPS.length : stepIndex;
  const goNext = () => {
    if (!last) { save({ ...saved, step: stepIndex + 1 }); return; }
    setFinishing(true);
    window.setTimeout(finish, 650);
  };

  return (
    <>
      <style>{LEARN_CSS}</style>
      <div onMouseDown={(event) => event.preventDefault()} onClick={(event) => event.preventDefault()} style={{ position: "fixed", inset: 0, zIndex: 9000, cursor: "default" }} />
      {ring && (
        <div aria-hidden="true" className="da-learn-ring" style={{ left: ring.left, top: ring.top, width: ring.width, height: ring.height }} />
      )}
      {rect && (
        <div role="status" className="da-learn-card" data-must={step.must ? "" : undefined} style={anchorTop ? { left: anchorLeft, top: 60 } : { left: anchorLeft, bottom: 84 }}>
          <span className="da-learn-count">Step {stepIndex + 1} of {STEPS.length}</span>
          <strong>{step.title}</strong>
          <span className="da-learn-text">{step.text}</span>
        </div>
      )}
      {lost && (
        <div role="status" className="da-learn-card da-learn-lost" data-must={step.must ? "" : undefined}>
          <strong>{step.title}</strong>
          <span className="da-learn-text">{step.where === "editor" ? "Opening a new project so we can show you this. One moment…" : `${step.text} (It isn't on this screen right now. Press Next to keep going.)`}</span>
        </div>
      )}
      <div className="da-learn-bar">
        <div className="da-learn-track" aria-label={`Step ${stepIndex + 1} of ${STEPS.length}`}>
          {STEPS.map((_, index) => (
            <span key={index}><span style={{ width: index < filled ? "100%" : "0%" }} /></span>
          ))}
        </div>
        <span className="da-learn-num">{Math.min(stepIndex + 1, STEPS.length)}/{STEPS.length}</span>
        <button type="button" className="da-learn-quiet da-learn-small" disabled={wait > 0} onClick={() => setConfirmStop(true)}>Stop</button>
        <button type="button" className="da-learn-primary da-learn-small" onClick={goNext} disabled={finishing || wait > 0}>{last ? "Finish" : "Next"}{wait > 0 ? ` (${wait})` : ""}</button>
      </div>
      {confirmStop && (
        <div role="dialog" aria-modal="true" className="da-learn-scrim" style={{ zIndex: 9010 }}>
          <div className="da-learn-welcome da-learn-confirm">
            <h3>Stop guided tour?</h3>
            <p>You can start it again any time in Settings.</p>
            <div className="da-learn-actions">
              <button type="button" className="da-learn-quiet" onClick={() => { setConfirmStop(false); finish(); if (guidance().level === "full") void setGuidanceLevel("less"); }}>Stop</button>
              <button type="button" className="da-learn-primary" onClick={() => setConfirmStop(false)}>Keep going</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** The tour's look; the after-first-animation guide (FirstAnimationGuide.tsx) uses the same, so it feels like one app. */
export const LEARN_CSS = `
.da-learn-card[data-must] { border-color: var(--da-accent, #0066ff) !important; box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 26px rgba(0, 102, 255, .5), 0 12px 32px rgba(0, 0, 0, .5) !important; }
.da-learn-primary:disabled, .da-learn-quiet:disabled { opacity: .55; cursor: default; }
.da-learn-scrim { position: fixed; inset: 0; z-index: 9000; display: grid; place-items: center; padding: 16px; background: var(--da-scrim); }
.da-learn-welcome { position: relative; overflow: hidden; isolation: isolate; width: min(440px, 100%); padding: 34px 28px 28px; border-radius: 12px; border: 1px solid #3a3a41; text-align: center; color: #f5f5f6;
  background: var(--da-panel); box-shadow: var(--da-shadow-pop); }
.da-learn-welcome::before { display: none; }
.da-learn-logo { display: inline-block; line-height: 0; margin-bottom: 14px; color: #fff; filter: none; }
.da-learn-welcome h2, .da-learn-welcome h3 { margin: 0 0 8px; font-family: var(--font-geist-sans), sans-serif; font-size: 24px; font-weight: 800; letter-spacing: -.02em; }
.da-learn-welcome h3 { font-size: 20px; }
.da-learn-welcome p { margin: 0 0 22px; color: #d2d2d7; font-size: 14px; line-height: 1.55; }
.da-learn-confirm { padding-top: 26px; }
.da-learn-actions { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
.da-learn-primary, .da-learn-quiet { min-height: 42px; padding: 0 18px; border-radius: 11px; font: inherit; font-size: 14px; font-weight: 650; cursor: pointer; transition: none; }
.da-learn-primary { border: 1px solid var(--da-accent); background: var(--da-accent); color: #fff; box-shadow: none; }
.da-learn-primary:hover:enabled { background: var(--da-accent-hover); border-color: var(--da-accent-hover); box-shadow: none; }
.da-learn-quiet { border: 1px solid #3a3a41; background: transparent; color: #f5f5f6; }
.da-learn-quiet:hover { background: var(--da-hover); border-color: var(--da-hover); }
.da-learn-small { min-height: 36px; padding: 0 12px; font-size: 13px; }
.da-learn-close { position: absolute; top: 12px; right: 12px; display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 10px; background: transparent; color: #a3a3ab; cursor: pointer; }
.da-learn-close:hover { background: var(--da-hover); color: #fff; }
.da-learn-close svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.da-learn-ring { position: fixed; z-index: 9001; pointer-events: none; border-radius: 12px; box-shadow: 0 0 0 2px var(--da-text); animation: none;
  transition: left 260ms cubic-bezier(.3,.7,.2,1), top 260ms cubic-bezier(.3,.7,.2,1), width 260ms cubic-bezier(.3,.7,.2,1), height 260ms cubic-bezier(.3,.7,.2,1); }
.da-learn-card { position: fixed; z-index: 9003; width: 340px; max-width: calc(100vw - 24px); padding: 16px 18px; border-radius: 12px; border: 1px solid var(--da-border); color: #f5f5f6;
  background: #111113; box-shadow: var(--da-shadow-pop); }
.da-learn-card strong { display: block; margin: 2px 0 4px; font-family: var(--font-geist-sans), sans-serif; font-size: 17px; font-weight: 800; letter-spacing: -.01em; }
.da-learn-count { display: block; color: #b8b8bf; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.da-learn-text { display: block; color: #d2d2d7; font-size: 13.5px; line-height: 1.55; }
.da-learn-tip { position: absolute; bottom: -8px; width: 14px; height: 14px; transform: rotate(45deg); background: #111113; border-right: 1px solid var(--da-border); border-bottom: 1px solid var(--da-border); }
.da-learn-tip[data-below] { bottom: auto; top: -8px; border: 0; border-left: 1px solid var(--da-border); border-top: 1px solid var(--da-border); }
.da-learn-lost { left: 50%; bottom: 84px; transform: translateX(-50%); width: 380px; }   /* (Nov 28: anchored like every step's card, right above the Stop / Next bar) */
.da-learn-bar { position: fixed; z-index: 9004; left: 50%; bottom: 20px; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; width: min(420px, calc(100vw - 24px)); padding: 8px 8px 8px 14px;
  border-radius: 12px; border: 1px solid var(--da-border); background: var(--da-panel); color: #f5f5f6; box-shadow: var(--da-shadow-pop); }
.da-learn-track { display: flex; gap: 3px; flex: 1 1 auto; }
.da-learn-track > span { position: relative; flex: 1; height: 6px; overflow: hidden; border-radius: 999px; background: var(--da-line); }
.da-learn-track > span > span { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px; background: var(--da-text); transition: width 520ms cubic-bezier(.3,.7,.2,1); }
.da-learn-num { font-size: 12px; color: #a3a3ab; white-space: nowrap; font-variant-numeric: tabular-nums; }
@media (prefers-reduced-motion: reduce) { .da-learn-ring { animation: none; transition: none; } }
`;
