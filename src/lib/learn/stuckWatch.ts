"use client";

// (Nov 29, Arthur: "If I don't need help, then it should not help me.") THE STUCK WATCHER: it only HEARS what he does in the
// editor and tells the struggle detector (brain.ts), which does all the counting (tested there). It never guesses from time, and
// nothing here changes any drawing.
//   - a finished drawing action (stroke, fill...) and which frame / layer it was on
//   - the app's Undo, a Fill that could not pour (a gap), a press on a button that is off (with the button's own reason)
//   - writing or dictating: never a card then (userIsWriting)
import { brainSay } from "./teach";

// (Nov 30, Arthur: "the app was trying to teach me something when I was in the middle of talking and dictating a message to the AI
// animator... thought I was struggling") WRITING IS NEVER STRUGGLING. No card while he writes or talks: while dictation is on, while
// the text box he is in has words not sent yet, and for 10 seconds after his last key in a text box or his last dictation.
const WRITING_QUIET_MS = 10_000;
let lastWritingAt = -Infinity;
const isTextBox = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|search|email|url|tel|password|number)$/.test(el.type))
  || (el instanceof HTMLElement && el.isContentEditable);
const hasWords = (el: HTMLElement) => (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement ? el.value : el.textContent ?? "").trim().length > 0;
// (the voice-typing panel, ChatComposerParts.tsx, is on the page only while dictation is not idle)
const dictating = () => Boolean(document.querySelector('[data-dictation-phase]:not([data-dictation-phase="idle"])'));
const wrote = () => { lastWritingAt = Date.now(); };
/** he is writing or dictating right now (or was, less than 10 seconds ago): no card */
export function userIsWriting(): boolean {
  if (typeof document === "undefined") return false;
  if (dictating()) { wrote(); return true; }
  const box = document.activeElement;
  if (isTextBox(box) && hasWords(box)) return true;
  return Date.now() - lastWritingAt < WRITING_QUIET_MS;
}

let aiLayer: () => string | null = () => null;
/** (Multi-Frame, V1FixBar) which layer holds the AI's animation */
export const setStuckAiLayer = (get: () => string | null) => { aiLayer = get; return () => { if (aiLayer === get) aiLayer = () => null; }; };
/** a finished drawing action in the editor, on this frame and layer */
export const noteEditorAction = (kind: string, frame?: number, layer?: string) => {
  if (typeof window === "undefined") return;
  const ai = aiLayer(), onAi = Boolean(ai) && layer === ai, mf = document.body.dataset.multiFrame;
  if (kind === "stroke" || kind === "fill") brainSay({ kind, onAi: onAi && mf !== "on" });
  if (frame !== undefined && layer && (kind === "stroke" || kind === "fill" || kind === "selection" || kind === "knife")) brainSay({ kind: "drawn", frame, onAi, multiFrame: mf });
};

/** why a control is off, in its own words (its title or a data-why), or null when it says nothing more than its name */
export function offReason(el: Element): string | null {
  const why = (el.getAttribute("data-why") ?? el.getAttribute("title") ?? "").trim();
  const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().toLowerCase();
  return why.length < 8 || why.toLowerCase() === name ? null : why;
}

let installed = false;
/** listens once for the whole visit: the app's Undo, a Fill that could not pour, typing, and presses on buttons that are off */
export function installStuckWatch() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("diamond:drawing-committed", (event) => {
    if ((event as CustomEvent<{ history?: string }>).detail?.history === "undo") brainSay({ kind: "undo" });
  });
  window.addEventListener("diamond:fill-leaked", () => brainSay({ kind: "fill-leaked" }));
  // (Nov 30) a key or new words in a text box, and dictation while it is on, mark him as writing (userIsWriting)
  const typed = (event: Event) => {
    if (event instanceof KeyboardEvent && /^(Escape|Tab|Shift|Alt|Meta|Control|CapsLock)$/.test(event.key)) return;   // (closing or leaving a box is not writing)
    if (isTextBox(event.target instanceof Element ? event.target : null)) wrote();
  };
  window.addEventListener("keydown", typed, true);
  window.addEventListener("input", typed, true);
  window.setInterval(() => { if (dictating()) wrote(); }, 1_000);
  // (a button that is off gets no click, but the press still reaches the page)
  window.addEventListener("pointerdown", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const off = target?.closest("button:disabled, [aria-disabled='true']");
    if (!off || off.closest("[data-help-card]")) return;
    const why = offReason(off);
    const name = (off.getAttribute("aria-label") ?? off.textContent ?? "").trim().slice(0, 40);
    brainSay({ kind: "pressed-off", key: (why ?? name).slice(0, 40).replace(/[^a-z0-9]+/gi, "-").toLowerCase(), why });
  }, true);
}
