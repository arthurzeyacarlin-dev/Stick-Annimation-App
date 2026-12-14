"use client";

// (Dec 12 night, Arthur: "help the user once and never again... simplest form") THE GUIDE on the screen. The logic is src/lib/learn/tutorial.ts
// (tested); this only DRAWS it: the welcome on a new account's Home, one small card per step with the blue ring on the real button, and an X
// that closes it for good (Settings starts it again). Every click goes through, nothing is blocked. It never acts for him, never touches
// drawing, the AI, saving or money.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { currentTutorial, subscribeTeach, tutorialDo } from "@/src/lib/learn/teach";
import { cardStyles, readView } from "@/src/components/learn/HelpCard";
import { HOW, type Coach } from "@/src/lib/learn/tutorial";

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
  const [coach, setCoach] = useState<Coach | null>(null);
  const [place, setPlace] = useState<string>("other");
  const [phone, setPhone] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [closedNote, setClosedNote] = useState(false);   // (Dec 5, Arthur: always tell where it can be opened again)
  useEffect(() => subscribeTeach(() => setTick((n) => n + 1)), []);
  // (the ring follows the real button if the page moves; only updated on a real change)
  useEffect(() => {
    const look = () => {
      const t = currentTutorial(); if (!t) return;
      const v = readView(pathname);
      setPlace(v.place); setPhone(v.phone); setAiOpen(v.aiOpen);
      const c = t.coach({ place: v.place, phone: v.phone, aiOpen: v.aiOpen, planCard: v.planCard, hasAnimation: v.hasAnimation, playing: v.playing, mfBusy: Boolean(document.querySelector("[data-v1-fix-range-go][data-queued], [data-v1-fix-progress=\"edit\"], [data-mf-play], .fxb-busy, [data-v1-fix-done] [data-v1-fix-undo]")) });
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

  const close = () => { tutorialDo("close"); setClosedNote(true); window.setTimeout(() => setClosedNote(false), 6000); };
  const shut = <button type="button" className="hcard-x" aria-label="Close the guide" title="Close the guide" onClick={close}>
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>;
  // the welcome: a new account, on Home
  if (t.welcome && place === "home") return box(
    <div className="tut-scrim" role="dialog" aria-modal="false" aria-labelledby="tut-welcome-title" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div className="hcard tut-center" data-phone={phone ? "" : undefined}>
        <div className="tut-logo" aria-hidden="true"><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M6 3h12l4 6-10 12L2 9l4-6Z" /><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12" /></svg></div>
        <strong id="tut-welcome-title">Welcome to Diamond Animator</strong>
        <p>Do you want to start the guided tour? It shows you how the app works.</p>
        <div className="hcard-go tut-stack">
          <button type="button" className="hcard-main" autoFocus onClick={() => tutorialDo("start")}>Start the tour</button>
          <button type="button" className="tut-quiet" onClick={close}>No thanks</button>
        </div>
      </div>
    </div>);

  // (Dec 13, Arthur: teach the WORKFLOW, never force him to make an animation) the whole workflow on one card; trying it is his choice
  if (t.active && t.record.step === "how") return place !== "home" ? null : box(
    <div className="tut-scrim" role="dialog" aria-modal="false" aria-labelledby="tut-how-title" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div className="hcard tut-center" data-phone={phone ? "" : undefined}>
        <strong id="tut-how-title">The easiest way to make a story</strong>
        <ol className="tut-how">{HOW.map((h, i) => <li key={h.title}><i aria-hidden="true">{i + 1}</i><span><b>{h.title}</b>{h.text}</span></li>)}</ol>
        <p className="tut-note" style={{ margin: "0 0 14px" }}>You never have to do it this way. Use it however you like.</p>
        <div className="hcard-go tut-stack">
          <button type="button" className="hcard-main" autoFocus onClick={() => tutorialDo("try")}>Try it with me</button>
          <button type="button" className="tut-quiet" onClick={close}>Got it</button>
        </div>
        {shut}
      </div>
    </div>);

  // (closed: said once, for a few seconds, where it can be opened again)
  if (closedNote && !t.active) return box(
    <div className="hcard tut-closed" data-phone={phone ? "" : undefined} role="status"><span className="tut-note">You can open the guide again in <b>Settings</b>.</span></div>);
  if (!t.active || !coach) return null;
  // on another screen than the step's: Home shows one line with the way back to his animation, every other page shows nothing
  if (coach.where !== place) {
    if (coach.where !== "editor" || place !== "home") return null;
    return box(
      <div className="hcard tut-coach tut-paused" data-phone={phone ? "" : undefined} role="status">
        <span>Your animation is waiting.</span>
        <button type="button" className="hcard-main" onClick={() => { const open = firstVisible(['[data-tour="recent"] button']); if (open) open.click(); }}>Open it</button>
        {shut}
      </div>);
  }
  // (anchored: bottom centre; top centre only when the lit button would be under the card)
  // (in the editor the bottom holds the timeline: the card sits at the top there, unless the lit button is up there)
  // (and when the AI window is open: always at the top, never over the box where he types)
  const top = aiOpen || (place === "editor" ? !(ring && ring.top < 200 && ring.left > 120) : Boolean(ring && ring.top + ring.height > window.innerHeight - 230));
  // (in the editor: over the middle of the drawing area, never over the Multi-Frame panel on the right)
  const cv = place === "editor" ? document.querySelector('[data-tour="canvas"]')?.getBoundingClientRect() : null;
  const canvasMid = cv && cv.width > 300 ? Math.max(200, cv.left + cv.width / 2) : null;
  // (Dec 12 night) the card stands right NEXT TO the button it talks about, so nobody has to search; never over the drawing. On a phone, or
  // with nothing to point at, it keeps its fixed place (above).
  const beside = ((): React.CSSProperties | null => {
    if (phone) {   // (Multi-Frame's own bar with the blue button lies at the bottom there: the card stands above it, never on it)
      const bar = [...document.querySelectorAll("[data-v1-fix] .fxb-card")].find(visible)?.getBoundingClientRect();
      return bar ? { bottom: Math.max(76, window.innerHeight - bar.top + 8), animation: "none" } : null;
    }
    if (aiOpen) {   // (beside the AI window, next to the lit button, never over the AI's words)
      const win = document.querySelector('.ai-spot-scrim[data-open="true"] .ai-spot')?.getBoundingClientRect(); if (!win || win.width < 100) return null;
      const free = window.innerWidth - win.right; if (free < 250) return null;
      return { left: win.right + 12, width: Math.min(320, free - 24), top: Math.max(win.top, Math.min(ring ? ring.top : win.top, window.innerHeight - 190)), bottom: "auto", transform: "none", animation: "none" };
    }
    const W = 320, H = 150, gap = 10, vw = window.innerWidth, vh = window.innerHeight, fit = (x: number, hi: number) => Math.max(12, Math.min(x, hi));
    const panel = coach.n === 4 && coach.id !== "mf-on" ? document.querySelector("[data-multi-frame-panel]")?.getBoundingClientRect() : null;
    const r = panel && panel.width > 40 ? { left: panel.left, top: panel.top, width: panel.width, height: panel.height } : ring;
    if (!r) return null;
    const at = (left: number, top: number): React.CSSProperties => ({ left: fit(left, vw - W - 12), top: fit(top, vh - H - 12), bottom: "auto", transform: "none", width: W, animation: "none" });
    if (r.left < 90 && r.width < 120 && r.top + r.height < vh - 90) return at(r.left + r.width + gap, r.top);   // (the tools on the left: to the right of it)
    if (r.top + r.height + gap + H < vh - 12) return at(r.left, r.top + r.height + gap);
    return panel ? at(r.left - W - gap, r.top) : { ...at(r.left, 0), top: "auto", bottom: vh - r.top + gap };
  })();
  const act = (b: Coach["buttons"][number]) => {
    if (b.do === "idea") { const input = document.querySelector<HTMLTextAreaElement | HTMLInputElement>('[data-tour="animate-home"] textarea, [data-tour="animate-home"] input'); if (input) { const proto = Object.getPrototypeOf(input) as object, set = Object.getOwnPropertyDescriptor(proto, "value")?.set; set?.call(input, IDEAS[Math.floor(Math.random() * IDEAS.length)]); input.dispatchEvent(new Event("input", { bubbles: true })); input.focus(); } return; }
    tutorialDo(b.do);
  };
  return box(<>
    {/* (Dec 13, Arthur: "I don't like it when there's like an outline or the screen darkens. I never like that.") no ring, no dark screen */}
    <div className="hcard tut-coach" data-phone={phone ? "" : undefined} data-top={top && !phone ? "" : undefined} role="status" aria-live="polite" style={beside ?? (canvasMid !== null && !phone ? { left: canvasMid } : undefined)}>
      <span className="tut-bars" aria-label={`Step ${coach.n} of ${coach.of}`}>{Array.from({ length: coach.of }, (_, i) => <i key={i} data-on={i < coach.n ? "" : undefined} />)}</span>
      <strong>{coach.title}</strong>
      <p>{coach.text}</p>
      {coach.buttons.length > 0 && <div className="hcard-go">{coach.buttons.map((b) => <button key={b.label} type="button" className={b.main ? "hcard-main" : "hcard-plain"} onClick={() => act(b)}>{b.label}</button>)}</div>}
      {shut}
    </div>
  </>);
}

const tutorialStyles = `
.tut-scrim { position: fixed; inset: 0; z-index: 1360; display: grid; place-items: center; background: rgba(0, 0, 0, .55); }
.hcard.tut-center { position: relative; left: auto; transform: none; bottom: auto; width: min(420px, calc(100vw - 32px)); padding: 22px 22px 18px; text-align: left; animation: none; }
.hcard.tut-center[data-phone] { left: auto; right: auto; width: calc(100vw - 32px); }
.tut-logo { color: #fff; margin-bottom: 10px; }
.tut-stack { align-items: center; }
.hcard .tut-how { list-style: none; margin: 14px 0 14px !important; padding: 0 !important; display: grid; gap: 12px; }
.tut-how li { display: flex; gap: 12px; align-items: flex-start; }
.tut-how i { flex: none; width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; background: #0066ff; color: #fff; font-size: 12px; font-weight: 700; font-style: normal; }
.tut-how span { color: var(--da-text-2, #d2d2d7); font-size: 13px; line-height: 1.45; font-weight: 500; }
.tut-how b { display: block; color: #fff; font-size: 14px; }
.hcard[data-phone] .tut-stack { flex-direction: column; align-items: stretch; }
.tut-quiet { padding: 0 12px; height: 32px; border-radius: var(--da-radius-control, 10px); border: 1px solid var(--da-border, #2c2c32); background: transparent; color: var(--da-text-2, #d2d2d7); font-weight: 600; white-space: nowrap; }
.tut-quiet:hover { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; }   /* (Dec 5, Arthur: buttons and hover consistent - the same look as every other plain button) */
.tut-note { display: block; color: var(--da-muted, #8a8a94); font-size: 12px; font-weight: 500; }
.tut-note b { color: var(--da-text-2, #d2d2d7); }
.hcard.tut-coach { bottom: 20px; padding-right: 44px; }
.hcard.tut-coach[data-top] { bottom: auto; top: 76px; }
.hcard.tut-coach[data-phone] { bottom: 76px; }
.tut-bars { display: flex; gap: 4px; margin-bottom: 10px; }
.tut-bars i { display: block; width: 22px; height: 3px; border-radius: 2px; background: var(--da-border, #2c2c32); }
.tut-bars i[data-on] { background: var(--da-accent, #0066ff); }
.tut-dim { position: fixed; z-index: 1348; pointer-events: none; border-radius: 12px; box-shadow: 0 0 0 200vmax rgba(0, 0, 0, .45); }
.tut-ring { animation: tut-pulse 1.6s ease-in-out infinite; }
@keyframes tut-pulse { 0%, 100% { box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 18px rgba(0, 102, 255, .45); } 50% { box-shadow: 0 0 0 3px var(--da-accent, #0066ff), 0 0 30px rgba(0, 102, 255, .7); } }
@media (prefers-reduced-motion: reduce) { .tut-ring { animation: none; } }
.hcard.tut-closed { bottom: 20px; width: auto; padding: 10px 14px; } .hcard.tut-closed[data-phone] { bottom: 76px; }
.hcard.tut-paused { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 10px 46px 10px 14px; width: auto; max-width: calc(100vw - 24px); color: var(--da-muted, #8a8a94); font-size: 13px; font-weight: 600; }
`;
