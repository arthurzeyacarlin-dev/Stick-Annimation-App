"use client";

// (Nov 29, Arthur: "the app always figures out if the user is struggling or starting to get confused... and the app always
// teaches them. A quick tweak to their understanding: hey, I see you're trying to do this, but you got to do that here... It needs
// to feel like it's actually helping, not irritating. If I don't need help, then it should not help me.")
//
// THE STUCK WATCHER. It only looks at what he DOES, never guesses from time alone, and only speaks on a clear sign of a struggle:
//   - the same fix by hand on frame after frame of the AI's animation (Multi-Frame does that in one go)
//   - Fill, then Undo, then Fill, then Undo (the paint keeps running out through a gap)
//   - pressing a button that is off, again and again (it says why it is off)
//   - in an empty editor, looking around for a while without doing anything (where to start)
// Each sign is a STUCK lesson (guidance.ts): shown on "full" and "less", never on "off", and again only when it happens again.
// (Dec 4) It is told to the teaching brain (brain.ts), which shows it on the one tip card (NextTip.tsx). Nothing here changes any drawing.
import { brainSay } from "./teach";
import { StuckSigns, offReason, type Sign } from "./stuckSigns.ts";
export { StuckSigns };

// ---- the app-wide part: one watcher for the whole visit ----
let signs: StuckSigns | null = null;
const watcher = () => (signs ??= new StuckSigns(() => Date.now()));

// (Nov 30, Arthur: "the app was trying to teach me something when I was in the middle of talking and dictating a message to the AI
// animator... thought I was struggling") WRITING IS NEVER STRUGGLING. No tip while he writes or talks: while dictation is on, while
// the text box he is in has words not sent yet, and for 10 seconds after his last key in a text box or his last dictation.
const WRITING_QUIET_MS = 10_000;
let lastWritingAt = -Infinity;
const isTextBox = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|search|email|url|tel|password|number)$/.test(el.type))
  || (el instanceof HTMLElement && el.isContentEditable);
const hasWords = (el: HTMLElement) => (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el.value : el.textContent ?? "").trim().length > 0;
// (the voice-typing panel, ChatComposerParts.tsx, is on the page only while dictation is not idle)
const dictating = () => Boolean(document.querySelector('[data-dictation-phase]:not([data-dictation-phase="idle"])'));
const wrote = () => { lastWritingAt = Date.now(); watcher().action("writing"); };   // (writing counts as doing something)
/** he is writing or dictating right now (or was, less than 10 seconds ago): no tip */
export function userIsWriting(): boolean {
  if (typeof document === "undefined") return false;
  if (dictating()) { wrote(); return true; }
  const box = document.activeElement;
  if (isTextBox(box) && hasWords(box)) return true;
  return Date.now() - lastWritingAt < WRITING_QUIET_MS;
}
// (Dec 4, Arthur: "the app thought I was having pressure, but I was not... it needs to be easy, fast, and actually helpful, not irritating")
// a tip only when he is free to read it, and each tip at most ONCE per visit: never while a clip plays, the AI window is open, a guide or
// coach card is up, or he writes.
const saidThisVisit = new Set<string>();
const busyElsewhere = () => typeof document !== "undefined" && Boolean(document.querySelector('[data-tour="play"][aria-label="Pause"], .ai-spot-scrim[data-open="true"], [data-v1-fix-coach], .ai-landed'));
const say = (sign: Sign | null) => {
  if (!sign || userIsWriting() || busyElsewhere() || saidThisVisit.has(sign.lesson.id)) return;
  saidThisVisit.add(sign.lesson.id);
  const a = sign.lesson.action;
  brainSay({ kind: "stuck", id: sign.lesson.id, text: sign.lesson.text, action: a && /multi-frame/.test(a.event) ? { label: a.label, do: "mf-on" } : undefined });
};

let aiLayer: () => string | null = () => null;
/** (Multi-Frame, V1FixBar) which layer holds the AI's animation */
export const setStuckAiLayer = (get: () => string | null) => { aiLayer = get; return () => { if (aiLayer === get) aiLayer = () => null; }; };
/** a finished drawing action in the editor, on this frame and layer */
export const noteEditorAction = (kind: string, frame?: number, layer?: string) => {
  if (typeof window === "undefined") return;
  say(watcher().action(kind));
  // (Dec 4) the teaching brain hears it too: a stroke or fill, and whether it was on the AI's animation (learned by doing)
  if (kind === "stroke" || kind === "fill") { const ai = aiLayer(); brainSay({ kind, onAi: Boolean(ai) && layer === ai && document.body.dataset.multiFrame !== "on" }); }
  if (frame !== undefined && layer && (kind === "stroke" || kind === "fill" || kind === "selection" || kind === "knife")) { const ai = aiLayer(); say(watcher().drawnOn(frame, Boolean(ai) && layer === ai, document.body.dataset.multiFrame)); }
};
export const noteLookingAround = (emptyEditor: boolean, pointerMovedRecently: boolean) => say(watcher().lookingAround(emptyEditor, pointerMovedRecently));

let installed = false;
/** listens once for the whole visit: the app's Undo, and presses on buttons that are off */
export function installStuckWatch() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("diamond:drawing-committed", (event) => {
    if ((event as CustomEvent<{ history?: string }>).detail?.history === "undo") { brainSay({ kind: "undo" }); say(watcher().undo()); }
  });
  window.addEventListener("diamond:fill-leaked", () => say(watcher().fillLeaked()));
  // (Nov 30) a key or new words in a text box, and dictation while it is on, mark him as writing (userIsWriting)
  const typed = (event: Event) => { if (isTextBox(event.target instanceof Element ? event.target : null)) wrote(); };
  window.addEventListener("keydown", typed, true);
  window.addEventListener("input", typed, true);
  window.setInterval(() => { if (dictating()) wrote(); }, 1_000);
  // (a button that is off gets no click, but the press still reaches the page)
  window.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const off = target?.closest("button:disabled, [aria-disabled='true']");
    if (!off) return;
    const why = offReason(off); if (!why) return;
    say(watcher().pressedOff(why.slice(0, 40).replace(/[^a-z0-9]+/gi, "-").toLowerCase(), why));
  }, true);
}
