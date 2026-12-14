"use client";

// (Dec 4 evening, Arthur: "the cards are really annoying... I like the old card") THE ONE HELP CARD. It shows only what the struggle
// detector (src/lib/learn/brain.ts) gives it: a card when he is GENUINELY stuck and the app knows why, and the two must-reads.
//   - the old card's look and place: bottom centre, a title, 1-3 short steps, one button that does step 1, "Not now"
//   - it leaves by itself after 20 s, or the moment he does step 1; closed once = never again by itself
//   - must-read (only 2): the same card glowing; "Got it" and X wait 5 s, its own buttons work at once
//   - the blue ring only on "Show me" (Help me or a card's button), for a few seconds, never by itself
// It only LISTENS to the page (stable tags: data-tour, data-workspace-tool, data-frame-index...) and tells the brain what happened.
// It never blocks anything, never moves or resizes the canvas, and never touches drawing, the AI or money.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { brainSay, currentBrain, loadTeach, subscribeTeach } from "@/src/lib/learn/teach";
import { installStuckWatch, userIsWriting } from "@/src/lib/learn/stuckWatch";
import { ringFor, type Box } from "@/src/lib/learn/place";
import { OPEN_HELP_EVENT } from "@/src/lib/support/supportRules";
import { RULES, type Card, type CardAction, type Place, type View } from "@/src/lib/learn/brain";

/** "Show me": the real buttons, by name (Help me and the cards only know the names) */
export const SHOW_ME_EVENT = "diamond:show-me";
const TARGETS: Record<string, string[]> = {
  "home-box": ['[data-tour="animate-home"]'],
  "recent": ['[data-tour="recent"] button', '[data-tour="open-project"]'],
  "credits": ['section[aria-labelledby="dashboard-heading"] [role="meter"]'],
  "ai-box": ['form[aria-label="AI Animator message composer"]'],
  "plan-card": ["[data-v1-gate]"],
  "ai-field": [".ai-top-field", '[data-pe-tab="ai"]'],
  "play": ['[data-tour="play"]'],
  "timeline": ['[data-tour="timeline"]'],
  "export": ['[data-tour="editor-export"]'],
  "pencil": ['[data-workspace-tool="pencil"]', '[data-workspace-tool="brush"]'],
  "tools-tab": [".pe-draw-tab"],
  "mf-toggle": ['[data-tour="fix-frames"]'],
  "mf-go": ["[data-v1-fix-range-go]"],
  "mf-panel": ["[data-multi-frame-steps]"],
};
const shown = (el: Element | null): el is HTMLElement => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 4 && r.height > 4 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth && getComputedStyle(el).visibility !== "hidden";
};
export const findTarget = (key: string): HTMLElement | null => {
  for (const sel of TARGETS[key] ?? []) { const all = [...document.querySelectorAll(sel)].filter(shown); const pick = key === "plan-card" ? all.at(-1) : all[0]; if (pick) return pick; }
  return null;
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
/** how many frames the editor's timeline has (the highest frame number of any layer) */
const frameCount = () => { let n = 0; for (const el of document.querySelectorAll("[data-frame-index]")) n = Math.max(n, Number(el.getAttribute("data-frame-index")) + 1); return n; };

let pointerDown = false;
let playingSince = 0;
/** what is on the screen right now (the brain only ever sees this, never the page) */
export function readView(pathname: string): View {
  const s = aiStatus();
  const phone = onPhone();
  const playing = Boolean(document.querySelector('[data-tour="play"][aria-label="Pause"]'));
  playingSince = playing ? playingSince || Date.now() : 0;
  const aiOpen = Boolean(document.querySelector('.ai-spot-scrim[data-open="true"]')) || (phone && Boolean(document.querySelector('[data-pe-tab="ai"][aria-selected="true"]')) && shown(document.querySelector('form[aria-label="AI Animator message composer"]')));
  const busy = pointerDown || Boolean(document.querySelector('[role="menu"], [role="listbox"], dialog[open], [aria-modal="true"]:not(.ai-spot), section[aria-label="Help"]:not([hidden]), [data-multi-frame-steps] .fxb-spin, .fxb-busy'));
  const place = placeOf(pathname);
  return {
    place, phone,
    hasAnimation: Boolean(s?.hasAnimation),
    frames: place === "editor" ? frameCount() : 0,
    aiOpen, aiMaking: /^(running|finishing)$/.test(s?.busy ?? ""),
    planCard: Boolean(s?.waiting) && Boolean(document.querySelector("[data-v1-gate]")),
    playing, busy, writing: userIsWriting(),
    multiFrame: document.body.dataset.multiFrame === "on",
    mfWaiting: Boolean(document.querySelector("[data-v1-fix-range-go]:not(:disabled)")),
    tool: document.querySelector("[data-workspace-tool][data-selected]")?.getAttribute("data-workspace-tool") ?? "",
    projects: document.querySelector('[data-tour="recent"] button') ? 1 : 0,
  };
}

/** open the AI window (from the export screen: back to the animation first, the app's own Back button) */
export function openAi() {
  const field = findTarget("ai-field"); if (field) { field.click(); return; }
  const back = document.querySelector<HTMLElement>('main[aria-label^="Export "] button[aria-label="Back to your animation"]');
  if (back) { back.click(); window.setTimeout(() => findTarget("ai-field")?.click(), 1_500); }
}
/** what a card's button does: the app's own events and buttons, nothing new */
function run(action: CardAction, router: ReturnType<typeof useRouter>) {
  switch (action.do) {
    case "open-ai": openAi(); return;
    case "mf-on": window.dispatchEvent(new Event("diamond:multi-frame-on")); return;
    case "show-mf": window.dispatchEvent(new CustomEvent("diamond:fix-frames", { detail: action.detail ?? {} })); return;
    case "usage": router.push("/credits"); return;
    case "confirm-email": (document.querySelector('input[aria-label="The 6-digit code"]') as HTMLInputElement | null)?.focus(); return;
    case "pencil": findTarget("pencil")?.click(); return;
    case "tools-tab": findTarget("tools-tab")?.click(); return;
  }
}
/** ring the real button for a few seconds (only when asked: "Show me") */
export const showMe = (key: string) => window.dispatchEvent(new CustomEvent(SHOW_ME_EVENT, { detail: key }));

export function HelpCard() {
  const userId = useAccountSession()?.id ?? null;
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [card, setCard] = useState<Card | null>(null);
  const [rings, setRings] = useState<Box[]>([]);
  const [top, setTop] = useState(false);              // the bottom holds the AI's box or the plan: the card sits at the top instead
  const [strip, setStrip] = useState<number | null>(null);
  const [wait, setWait] = useState(0);
  const pathRef = useRef(pathname); pathRef.current = pathname;
  const cardRef = useRef<Card | null>(null); cardRef.current = card;

  useEffect(() => { void loadTeach(userId); }, [userId]);
  useEffect(() => { installStuckWatch(); }, []);

  // WHAT HE DID, heard from the app's own stable tags. A note never changes the screen.
  useEffect(() => {
    const down = (e: PointerEvent) => { pointerDown = true; if (!(e.target instanceof Element && e.target.closest("[data-help-card]"))) brainSay({ kind: "press" }); };
    const up = () => { pointerDown = false; };
    let clicks: { x: number; y: number; at: number }[] = [];
    const click = (e: MouseEvent) => {
      const el = e.target instanceof Element ? e.target : null; if (!el || el.closest("[data-help-card]")) return;
      const hit = (sel: string) => el.closest(sel);
      if (hit('[data-tour="play"][aria-label="Play"]')) brainSay({ kind: "played", frames: frameCount() });
      else if (hit("[data-frame-index]")) brainSay({ kind: "frame-click" });
      else if (hit("[data-v1-fix-range-go]")) brainSay({ kind: "mf-go" });
      else if (hit("[data-workspace-tool]")) brainSay({ kind: "tool", tool: hit("[data-workspace-tool]")!.getAttribute("data-workspace-tool") ?? "" });
      else if (/^Insert (Blank )?(Key)?[Ff]rame/.test((hit('[role="menuitem"], button') as HTMLElement | null)?.textContent?.trim() ?? "")) brainSay({ kind: "frame-add" });
      if (hit('[role="menuitem"], [role="option"]')) menuChose = true;
      // 4 fast clicks on one spot that is not a button: looking for something that isn't there
      if (!hit("button, a, input, textarea, select, label, [role='button'], [role='tab'], [role='menuitem'], canvas, [data-tour='canvas']")) {
        const t = Date.now(); clicks = [...clicks.filter((c) => t - c.at < 2_000 && Math.abs(c.x - e.clientX) < 12 && Math.abs(c.y - e.clientY) < 12), { x: e.clientX, y: e.clientY, at: t }];
        if (clicks.length >= 4) { clicks = []; brainSay({ kind: "dead-clicks" }); }
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      brainSay({ kind: "press" });
      const t = e.target instanceof HTMLElement ? e.target : null;
      if (t?.closest("input, textarea, [contenteditable='true']") || !document.querySelector('[data-tour="canvas"]')) return;
      if (e.code === "Space" && document.querySelector('[data-tour="play"][aria-label="Play"]')) brainSay({ kind: "played", frames: frameCount() });
      if (e.key === "F5" || e.key === "F6" || e.key === "F7") brainSay({ kind: "frame-add" });
    };
    // a phone: tapping the canvas with no drawing tool picked (Select) = he doesn't know where the tools are
    const tap = (e: PointerEvent) => {
      if (!onPhone() || !(e.target instanceof Element) || !e.target.closest('[data-tour="canvas"]')) return;
      if (document.querySelector('[data-workspace-tool="select"][data-selected]') || !document.querySelector("[data-workspace-tool][data-selected]")) brainSay({ kind: "canvas-tap-no-tool" });
    };
    window.addEventListener("click", click, true); window.addEventListener("pointerdown", tap, true);
    window.addEventListener("pointerdown", down, true); window.addEventListener("pointerup", up, true); window.addEventListener("pointercancel", up, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("click", click, true); window.removeEventListener("pointerdown", tap, true);
      window.removeEventListener("pointerdown", down, true); window.removeEventListener("pointerup", up, true); window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("keydown", key, true);
    };
  }, []);

  // about once a second: what changed on the screen (screens, Multi-Frame's steps, a clip watched, a menu closed with nothing
  // chosen), then ask the brain for the card. The brain never makes a card from time alone.
  useEffect(() => {
    const was = { place: "" as string, empty: false, mfOn: false, waiting: false, done: false, cant: false, watched: false, playedFor: 0, menu: null as string | null };
    const look = () => {
      const brain = currentBrain();
      if (!brain || !userId) { if (cardRef.current) setCard(null); return; }
      const v = readView(pathRef.current);
      if (v.place !== was.place && v.place !== "other") { was.place = v.place; brainSay({ kind: "place", place: v.place }); }
      // Multi-Frame's own moments, heard from its panel's tags (V1FixBar.tsx is not changed for it)
      const waiting = Boolean(document.querySelector("[data-v1-fix-range-go], [data-v1-fix-all]"));
      const done = Boolean(document.querySelector("[data-mf-play], [data-v1-fix-done] [data-v1-fix-undo]"));
      const cant = /can't tell which thing you mean/i.test(document.querySelector("[data-multi-frame-steps]")?.textContent ?? "");
      if (v.multiFrame && !was.mfOn) brainSay({ kind: "mf-on" });
      if (waiting && !was.waiting) brainSay({ kind: "mf-change-waiting" });
      if (done && !was.done) brainSay({ kind: "mf-done" });
      if (cant && !was.cant) brainSay({ kind: "mf-cant" });
      was.mfOn = v.multiFrame; was.waiting = waiting; was.done = done; was.cant = cant;
      // Export of a project with nothing drawn: the export screen says so itself (data-export-empty); trying again = the card
      const empty = Boolean(document.querySelector("[data-export-empty]"));
      if (empty && !was.empty) brainSay({ kind: "export-open", empty: true });
      was.empty = empty;
      // he WATCHED it: about 6 s of play (a clip that loops never ends by itself), or he stopped it after it ran a bit
      const playedFor = playingSince ? Date.now() - playingSince : 0;
      if (!was.watched && ((v.playing && playedFor >= 6_000) || (!v.playing && was.playedFor >= 2_000))) { brainSay({ kind: "watched" }); was.watched = true; }
      if (!v.playing) was.watched = false;
      was.playedFor = playedFor;
      // a menu opened and closed with nothing chosen in it
      const menu = document.querySelector('[role="menu"]');
      const menuKey = menu ? (menu.getAttribute("aria-label") ?? document.querySelector('[aria-expanded="true"]')?.textContent?.trim().slice(0, 30) ?? "menu") : null;
      if (was.menu && !menuKey) brainSay({ kind: "menu-closed", key: was.menu, chose: menuChose });
      if (menuKey && menuKey !== was.menu) menuChose = false;
      was.menu = menuKey;
      const next = brain.tick(v);
      if (next?.id !== cardRef.current?.id) { setCard(next); if (next?.kind === "must") setWait(RULES.mustWait / 1000); }
      if (!next) return;
      if (onPhone()) {
        const bars = [...document.querySelectorAll('nav[aria-label="Main places"][data-visible="true"], .pe-draw-tab')].filter(shown).map((el) => (el.closest('[role="tablist"]') ?? el).getBoundingClientRect().top);
        setStrip(Math.max(12, window.innerHeight - (bars.length ? Math.min(...bars) : window.innerHeight) + 8));
      } else {
        setStrip(null);
        // (the bottom centre holds the AI's message box, the plan card or the Multi-Frame panel: the card goes to the top instead)
        const keep = [...document.querySelectorAll('form[aria-label="AI Animator message composer"], [data-v1-gate], [data-multi-frame-steps], [data-v1-out-of-credits]')].filter(shown).map((el) => el.getBoundingClientRect());
        const w = Math.min(380, window.innerWidth - 24), left = (window.innerWidth - w) / 2, bottomTop = window.innerHeight - 24 - 190;
        setTop(keep.some((r) => r.bottom > bottomTop && r.left < left + w && r.right > left));
      }
    };
    look();
    const timer = window.setInterval(look, 1000);
    const off = subscribeTeach(look);
    return () => { window.clearInterval(timer); off(); };
  }, [userId]);

  // must-read: "Got it" (and the X) wait 5 s; its action buttons work at once
  useEffect(() => {
    if (card?.kind !== "must" || wait <= 0) return;
    const t = window.setTimeout(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [card, wait]);

  // "Show me": a soft blue ring around the real button for a few seconds
  useEffect(() => {
    let off = 0;
    const ring = (e: Event) => {
      const el = findTarget(String((e as CustomEvent<string>).detail ?? "")); if (!el) return;
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      const r = el.getBoundingClientRect();
      setRings([ringFor({ left: r.left, top: r.top, width: r.width, height: r.height }, { width: window.innerWidth, height: window.innerHeight })]);
      window.clearTimeout(off); off = window.setTimeout(() => setRings([]), 4_000);
    };
    window.addEventListener(SHOW_ME_EVENT, ring);
    return () => { window.removeEventListener(SHOW_ME_EVENT, ring); window.clearTimeout(off); };
  }, []);

  // (development only) make any card appear from the console, to check the look: window.__diamondCard({ title: "…", steps: [...] })
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as Window & { __diamondCard?: (c: Partial<Card>) => void; __diamondBrain?: () => unknown };
    w.__diamondBrain = () => currentBrain();
    w.__diamondCard = (c) => currentBrain()?.force({ id: c.id ?? `test-${Date.now()}`, kind: c.kind ?? "help", title: c.title ?? "A test card", text: c.text ?? "A test sentence.", steps: c.steps, actions: c.actions });
  }, []);

  if (typeof document === "undefined") return null;
  // (Dec 13, Arthur: "I don't like it when there's like an outline or the screen darkens. I never like that.") no glowing outline around buttons
  const ringLayer = null; void rings;
  if (!card) return rings.length ? createPortal(<div data-help-card="" data-workspace-theme-exempt=""><style>{cardStyles}</style>{ringLayer}</div>, document.body) : null;
  const close = (how: "x" | "got-it" | "action" | "not-now") => { currentBrain()?.note({ kind: "closed", id: card.id, how }); setCard(null); };
  const must = card.kind === "must";
  const locked = must && wait > 0;
  const ask = () => { close("action"); window.dispatchEvent(new CustomEvent(OPEN_HELP_EVENT, { detail: "ask" })); };
  const style: React.CSSProperties = strip !== null ? { left: 12, right: 12, bottom: strip } : top ? { top: 60 } : { bottom: 24 };
  return createPortal(
    <div data-help-card="" data-workspace-theme-exempt="">
      <style>{cardStyles}</style>
      {ringLayer}
      <div className="hcard" data-kind={card.kind} data-phone={strip !== null ? "" : undefined} data-top={top && strip === null ? "" : undefined} role="status" aria-live="polite" style={style}>
        <strong>{card.title}</strong>
        <p>{card.text}</p>
        {card.steps && card.steps.length > 0 && (card.steps.length === 1 ? <p className="hcard-step">{card.steps[0]}</p> : <ol>{card.steps.map((s) => <li key={s}>{s}</li>)}</ol>)}
        <div className="hcard-go">
          {card.actions?.map((a) => <button key={a.label} type="button" className="hcard-main" onClick={() => { close("action"); run(a, router); }}>{a.label}</button>)}
          {must
            ? <button type="button" className={card.actions?.length ? "hcard-plain" : "hcard-main"} disabled={locked} onClick={() => close("got-it")}>{locked ? `Got it (${wait})` : "Got it"}</button>
            : <button type="button" className="hcard-plain" onClick={() => close("not-now")}>Not now</button>}
        </div>
        {!must && <button type="button" className="hcard-ask" onClick={ask}>Not what you meant? Ask</button>}
        <button type="button" className="hcard-x" aria-label="Close" title="Close" disabled={locked} onClick={() => close("x")}>
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 3l6 6M9 3 3 9" /></svg>
        </button>
      </div>
    </div>,
    document.body,
  );
}
let menuChose = false;

// the old card's look (Dec 4, Arthur liked it): calm, bottom centre, a title and a full sentence; must-read = the blue glow
export const cardStyles = `
@keyframes hcard-in { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translate(-50%, 0); } }
.hcard { position: fixed; left: 50%; transform: translateX(-50%); z-index: 1350; box-sizing: border-box; width: min(380px, calc(100vw - 24px)); padding: 14px 40px 14px 16px; border-radius: 12px; background: #111113; border: 1px solid var(--da-border, #2c2c32); box-shadow: var(--da-shadow-pop, 0 12px 32px rgba(0, 0, 0, .5)); color: #f5f5f6; font: 500 13.5px/1.5 var(--font-geist-sans), system-ui, sans-serif; animation: hcard-in 140ms ease-out; }
.hcard[data-kind="must"] { border-color: var(--da-accent, #0066ff); box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 26px rgba(0, 102, 255, .5), 0 12px 32px rgba(0, 0, 0, .5); }
.hcard[data-phone] { left: 12px; right: 12px; width: auto; transform: none; animation: none; font-size: 15px; padding: 14px 48px 14px 16px; }
.hcard strong { display: block; margin: 0 0 4px; font-size: 16px; font-weight: 800; letter-spacing: -.01em; }
.hcard p { margin: 0; color: #d2d2d7; }
.hcard ol { margin: 6px 0 0; padding-left: 20px; color: #d2d2d7; list-style: decimal; }
.hcard li { margin: 2px 0; }
.hcard .hcard-step { margin-top: 4px; }
.hcard-go { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
.hcard button { font: 600 13px/1 var(--font-geist-sans), system-ui, sans-serif; cursor: pointer; }
.hcard-main, .hcard-plain { height: 32px; padding: 0 12px; border-radius: var(--da-radius-control, 10px); white-space: nowrap; }
.hcard-main { background: var(--da-accent, #0066ff); border: 1px solid var(--da-accent, #0066ff); color: #fff; }
.hcard-main:hover:enabled { background: var(--da-accent-hover, #1f7aff); border-color: var(--da-accent-hover, #1f7aff); box-shadow: var(--da-glow-primary-hover, 0 0 14px rgba(0, 102, 255, .45)); }
.hcard-plain { background: transparent; border: 1px solid var(--da-border, #2c2c32); color: var(--da-text-2, #d2d2d7); }
.hcard-plain:hover:enabled { background: var(--da-hover, #3a3a41); border-color: var(--da-hover, #3a3a41); color: #fff; }
.hcard-ask { display: block; margin-top: 8px; padding: 0; border: 0; background: none; color: var(--da-link, #6ea8ff); font-weight: 600 !important; }
.hcard-ask:hover { text-decoration: underline; }
.hcard button:disabled { opacity: .5; cursor: default; }
.hcard button:focus-visible { outline: 2px solid var(--da-focus, #4d94ff); outline-offset: 2px; }
.hcard-x { position: absolute; top: 8px; right: 8px; width: 26px; height: 26px; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: var(--da-muted, #8a8a94); }
.hcard-x:hover:enabled { color: #fff; background: var(--da-hover, #3a3a41); }
.hcard[data-phone] .hcard-main, .hcard[data-phone] .hcard-plain { height: 44px; padding: 0 16px; font-size: 15px; }
.hcard[data-phone] .hcard-x { width: 44px; height: 44px; top: 2px; right: 2px; }
.hcard-ring { position: fixed; z-index: 1349; pointer-events: none; border-radius: 12px; box-shadow: 0 0 0 2px var(--da-accent, #0066ff), 0 0 26px rgba(0, 102, 255, .5); animation: hcard-ring-in 160ms ease-out; }
@keyframes hcard-ring-in { from { opacity: 0; } to { opacity: 1; } }
`;
