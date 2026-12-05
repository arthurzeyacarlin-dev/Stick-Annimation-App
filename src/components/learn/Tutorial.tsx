"use client";

// (Dec 4, 20:16, Arthur: "Whenever they make a new account, a tutorial always pops up... it needs to be freaking guided") THE GUIDED
// TUTORIAL on the screen. The logic is src/lib/learn/tutorial.ts (tested); this only DRAWS it:
//   - the welcome on a new account's Home ("Let's make your first animation together": Start the tutorial / I'll look around first)
//   - one coach card per step, "Tutorial · 3 of 7" with 7 bars, in the help card's own look (cardStyles), anchored bottom centre
//     (top centre when the real button is under it)
//   - the blue ring on the real button, and a soft dark layer round it (a picture only: every click goes through, nothing is blocked)
//   - "Leave tutorial" (two clicks), Home's "Continue tutorial · step N of 7", the end card
// Design: docs/FABLE_REVIEW_GUIDED_SETUP_DEC4.md. It never acts for him, never touches drawing, the AI, saving or money.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { currentTutorial, subscribeTeach, tutorialContinue, tutorialDo } from "@/src/lib/learn/teach";
import { cardStyles, readView } from "@/src/components/learn/HelpCard";
import type { Coach } from "@/src/lib/learn/tutorial";

type Rect = { left: number; top: number; width: number; height: number };
const IDEAS = ["a stick figure does a backflip", "a ninja jumps over a crate", "a robot does a funny dance, then bows", "a man slips on a banana peel", "a dog chases a frisbee"];
const visible = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth && getComputedStyle(el).visibility !== "hidden";
};
const firstVisible = (sels: string[]): HTMLElement | null => { for (const s of sels) { const el = [...document.querySelectorAll(s)].find(visible); if (el) return el as HTMLElement; } return null; };
const rectOf = (el: HTMLElement): Rect => { const r = el.getBoundingClientRect(), p = 6; return { left: r.left - p, top: r.top - p, width: r.width + 2 * p, height: r.height + 2 * p }; };

export function Tutorial() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [, setTick] = useState(0);
  const [ring, setRing] = useState<Rect | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [coach, setCoach] = useState<Coach | null>(null);
  const [place, setPlace] = useState<string>("other");
  const [phone, setPhone] = useState(false);
  const [hasAnim, setHasAnim] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [closedNote, setClosedNote] = useState(false);   // (Dec 5, Arthur: always tell where it can be opened again)
  useEffect(() => subscribeTeach(() => setTick((n) => n + 1)), []);
  // (the ring follows the real button if the page moves; only updated on a real change)
  useEffect(() => {
    const look = () => {
      const t = currentTutorial(); if (!t) return;
      const v = readView(pathname);
      setPlace(v.place); setPhone(v.phone); setHasAnim(v.hasAnimation); setAiOpen(v.aiOpen);
      const c = t.coach({ place: v.place, phone: v.phone, aiOpen: v.aiOpen, planCard: v.planCard, hasAnimation: v.hasAnimation });
      setCoach((was) => (JSON.stringify(was) === JSON.stringify(c) ? was : c));
      const el = c ? firstVisible(c.lit) : null, r = el ? rectOf(el) : null;
      setRing((was) => (was && r && Math.abs(was.left - r.left) < 0.5 && Math.abs(was.top - r.top) < 0.5 && Math.abs(was.width - r.width) < 0.5 && Math.abs(was.height - r.height) < 0.5 ? was : r));
    };
    look();
    const timer = window.setInterval(look, 150);
    return () => window.clearInterval(timer);
  }, [pathname]);
  const t = currentTutorial();
  if (!t || typeof document === "undefined") return null;
  const box = (body: React.ReactNode) => createPortal(<div data-tutorial="" data-workspace-theme-exempt=""><style>{cardStyles + tutorialStyles}</style>{body}</div>, document.body);

  // the welcome: a new account, on Home
  if (t.welcome && place === "home") return box(
    <div className="tut-scrim" role="dialog" aria-modal="false" aria-labelledby="tut-welcome-title" onKeyDown={(e) => { if (e.key === "Escape") tutorialDo("leave"); }}>
      <div className="hcard tut-center" data-phone={phone ? "" : undefined}>
        <div className="tut-logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M6 3h12l4 6-10 12L2 9l4-6Z" /><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12" /></svg></div>
        <strong id="tut-welcome-title">Welcome to Diamond Animator</strong>
        <p>Let&rsquo;s make your first animation together. It takes about 10 minutes, and at the end it is yours to keep.</p>
        <div className="hcard-go tut-stack">
          <button type="button" className="hcard-main" autoFocus onClick={() => tutorialDo("start")}>Start the tutorial</button>
          <button type="button" className="tut-quiet" onClick={() => tutorialDo("leave")}>I&rsquo;ll look around first</button>
        </div>
      </div>
    </div>);

  // The Continue button (a left tutorial waits, never pops up again). (Dec 5, Arthur: "when I went to the AI Dashboard... Continue tutorial
  // went away") it stays on EVERY page but the editor, and always says where it can be opened again.
  if (closedNote && !t.canContinue) return box(
    <div className="hcard tut-continue" data-phone={phone ? "" : undefined} role="status">
      <span className="tut-note">Tutorial closed. You can open it again any time in <b>Settings</b>.</span>
      <button type="button" className="hcard-x" aria-label="OK" title="OK" onClick={() => setClosedNote(false)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>);
  if (t.canContinue) {
    if (place === "editor") return null;
    return box(
      <div className="hcard tut-continue" data-phone={phone ? "" : undefined} role="status">
        <div className="tut-continue-main">
          <button type="button" className="hcard-main" onClick={() => { if (place !== "home") router.push("/"); tutorialContinue(hasAnim); }}>Continue tutorial · step {t.number} of 7</button>
          <span className="tut-note">You can also open it again any time in Settings.</span>
        </div>
        <button type="button" className="hcard-x" aria-label="Close the tutorial" title="Close" onClick={() => { tutorialDo("close"); setClosedNote(true); window.setTimeout(() => setClosedNote(false), 8000); }}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
      </div>);
  }

  // the end card
  if (t.active && t.record.step === "end") return box(
    <div className="tut-scrim" role="dialog" aria-modal="false" aria-labelledby="tut-end-title">
      <div className="hcard tut-center" data-phone={phone ? "" : undefined}>
        <strong id="tut-end-title">You made your first animation.</strong>
        <p>You know the whole way now: Animate → Watch → Change it → Make it longer → Export.</p>
        <p className="tut-gap">Stuck later? Ask the AI at the top of the editor. On every other page, press Help me.</p>
        <div className="hcard-go"><button type="button" className="hcard-main" autoFocus onClick={() => tutorialDo("done")}>Done</button></div>
      </div>
    </div>);

  if (!t.active || !coach) return null;
  // (Dec 4, 20:43: the Home card followed him into the editor) on another screen than the step's: one quiet line and a way back, no ring
  if (coach.where !== "any" && coach.where !== place) {
    const back = () => {
      if (coach.where === "home") { router.push("/"); return; }
      // (his latest animation first - "Pick up where you left off" - never the whole list)
      if (coach.where === "editor") { const open = firstVisible(['[data-tour="recent"] button']); if (open) open.click(); else router.push("/"); }
    };
    return box(
      <div className="hcard tut-coach tut-paused" data-phone={phone ? "" : undefined} role="status">
        <span>Tutorial · step {coach.n} of {coach.of} · paused{coach.where === "home" && place === "editor" ? " · to go on: File → Back to Home" : coach.where === "home" ? " · to go on: go to Home" : coach.where === "editor" && place !== "home" ? " · to go on: open your animation" : coach.where === "export" ? " · to go on: press Export" : ""}</span>
        {coach.where !== "export" && !(coach.where === "home" && place === "editor") && !(coach.where === "editor" && place !== "home") && <button type="button" className="hcard-main" onClick={back}>{coach.where === "home" ? "Back to Home" : place === "home" ? "Open my animation" : "Back to it"}</button>}
        <button type="button" className="tut-quiet" onClick={() => setLeaving(true)}>Leave</button>
        {leaving && <span className="tut-confirm">Leave the tutorial? <button type="button" className="hcard-plain" onClick={() => { setLeaving(false); tutorialDo("leave"); }}>Leave</button> <button type="button" className="hcard-main" onClick={() => setLeaving(false)}>Keep going</button></span>}
      </div>);
  }
  // (anchored: bottom centre; top centre only when the lit button would be under the card)
  // (in the editor the bottom holds the timeline: the card sits at the top there, unless the lit button is up there)
  // (and when the AI window is open: always at the top, never over the box where he types)
  const top = aiOpen || (place === "editor" ? !(ring && ring.top < 200) : Boolean(ring && ring.top + ring.height > window.innerHeight - 230));
  // (in the editor: over the middle of the drawing area, never over the Multi-Frame panel on the right)
  const cv = place === "editor" ? document.querySelector('[data-tour="canvas"]')?.getBoundingClientRect() : null;
  const canvasMid = cv && cv.width > 300 ? Math.max(200, cv.left + cv.width / 2) : null;
  const act = (b: Coach["buttons"][number]) => {
    if (b.do === "idea") { const input = document.querySelector<HTMLTextAreaElement | HTMLInputElement>('[data-tour="animate-home"] textarea, [data-tour="animate-home"] input'); if (input) { const proto = Object.getPrototypeOf(input) as object, set = Object.getOwnPropertyDescriptor(proto, "value")?.set; set?.call(input, IDEAS[Math.floor(Math.random() * IDEAS.length)]); input.dispatchEvent(new Event("input", { bubbles: true })); input.focus(); } return; }
    tutorialDo(b.do);
  };
  return box(<>
    {ring && coach.dim && <div className="tut-dim" aria-hidden="true" style={ring} />}
    {ring && <div className="hcard-ring tut-ring" aria-hidden="true" style={ring} />}
    <div className="hcard tut-coach" data-phone={phone ? "" : undefined} data-top={top && !phone ? "" : undefined} role="status" aria-live="polite" style={canvasMid !== null && !phone ? { left: canvasMid } : undefined}>
      <div className="tut-progress"><span>Tutorial · {coach.n} of {coach.of}</span><span className="tut-bars" aria-hidden="true">{Array.from({ length: coach.of }, (_, i) => <i key={i} data-on={i < coach.n ? "" : undefined} />)}</span></div>
      {leaving ? <>
        <strong>Leave the tutorial?</strong>
        <p>You can continue any time from Home.</p>
        <div className="hcard-go">
          <button type="button" className="hcard-main" autoFocus onClick={() => setLeaving(false)}>Keep going</button>
          <button type="button" className="hcard-plain" onClick={() => { setLeaving(false); tutorialDo("leave"); }}>Leave</button>
        </div>
      </> : <>
        <strong>{coach.title}</strong>
        <p>{coach.text}</p>
        {coach.buttons.length > 0 && <div className="hcard-go">{coach.buttons.map((b) => <button key={b.label} type="button" className={b.main ? "hcard-main" : "hcard-plain"} onClick={() => act(b)}>{b.label}</button>)}</div>}
        <button type="button" className="tut-quiet tut-leave" onClick={() => setLeaving(true)}>Leave tutorial</button>
      </>}
    </div>
  </>);
}

const tutorialStyles = `
.tut-scrim { position: fixed; inset: 0; z-index: 1360; display: grid; place-items: center; background: rgba(0, 0, 0, .55); }
.hcard.tut-center { position: relative; left: auto; transform: none; bottom: auto; width: min(420px, calc(100vw - 32px)); padding: 22px 22px 18px; text-align: left; animation: none; }
.hcard.tut-center[data-phone] { left: auto; right: auto; width: calc(100vw - 32px); }
.tut-logo { color: #fff; margin-bottom: 10px; }
.tut-gap { margin-top: 6px !important; }
.tut-stack { align-items: center; }
.hcard[data-phone] .tut-stack { flex-direction: column; align-items: stretch; }
.tut-quiet { padding: 0 12px; height: 32px; border-radius: var(--da-radius-control, 10px); border: 1px solid var(--da-border, #2c2c32); background: transparent; color: var(--da-text-2, #d2d2d7); font-weight: 600; white-space: nowrap; }
.tut-quiet:hover { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; }   /* (Dec 5, Arthur: buttons and hover consistent - the same look as every other plain button) */
.tut-note { display: block; color: var(--da-muted, #8a8a94); font-size: 12px; font-weight: 500; }
.tut-note b { color: var(--da-text-2, #d2d2d7); }
.tut-continue-main { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; }
.hcard.tut-coach { bottom: 20px; padding-right: 16px; }
.hcard.tut-coach[data-top] { bottom: auto; top: 76px; }
.hcard.tut-coach[data-phone] { bottom: 76px; }
.tut-leave { display: inline-flex; align-items: center; margin-top: 10px; height: 28px; font-size: 12px !important; }
.tut-progress { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px; color: var(--da-muted, #8a8a94); font-size: 12px; font-weight: 600; }
.tut-bars { display: flex; gap: 3px; }
.tut-bars i { display: block; width: 14px; height: 3px; border-radius: 2px; background: var(--da-border, #2c2c32); }
.tut-bars i[data-on] { background: var(--da-accent, #0066ff); }
.tut-dim { position: fixed; z-index: 1348; pointer-events: none; border-radius: 12px; box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .45); }
.tut-ring { animation: tut-pulse 1.6s ease-in-out infinite; }
@keyframes tut-pulse { 0%, 100% { box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 18px rgba(0, 102, 255, .45); } 50% { box-shadow: 0 0 0 3px var(--da-accent, #0066ff), 0 0 30px rgba(0, 102, 255, .7); } }
@media (prefers-reduced-motion: reduce) { .tut-ring { animation: none; } }
.hcard.tut-continue { bottom: auto; top: 76px; padding: 8px 44px 8px 8px; }
.hcard.tut-paused { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 14px; width: auto; max-width: calc(100vw - 24px); color: var(--da-muted, #8a8a94); font-size: 13px; font-weight: 600; }
.tut-confirm { display: flex; align-items: center; gap: 8px; color: var(--da-text-2, #d2d2d7); }
.hcard.tut-continue[data-phone] { top: auto; bottom: 76px; }
`;
