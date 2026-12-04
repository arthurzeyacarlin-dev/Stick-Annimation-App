// (Dec 4, 20:16, Arthur: "Whenever they make a new account, a tutorial always pops up... it needs to be freaking guided... the teaching
// is a priority before they move on") THE GUIDED TUTORIAL. Plain logic only (no window, no React): tested on its own,
//   node --test src/lib/learn/tutorial.test.ts
// Design: docs/FABLE_REVIEW_GUIDED_SETUP_DEC4.md. It walks the real workflow once, on the real buttons: each step ends the moment he
// presses the real button (never a "Next" for something he can do). Nothing is ever click-blocked. Leaving takes two clicks; a left
// tutorial waits on Home as "Continue tutorial". It only LISTENS to the notes the screens already send and POINTS; it never acts for him.
import type { Note, Place } from "./brain.ts";

export type TutorialState = "new" | "active" | "left" | "done";
export type StepId = "ask" | "plan" | "making" | "watch" | "mf-on" | "mf-change" | "mf-go" | "ai-way" | "longer" | "longer-wait" | "export-open" | "export-go" | "end";
export type TutorialRecord = { state: TutorialState; step: StepId; startedAt: number };
/** what the screen needs to know to draw the coach card: the words, the real button to ring (a CSS selector, tried in order), the buttons */
export type Coach = { id: StepId; n: number; of: number; title: string; text: string; lit: string[]; dim: boolean;
  buttons: { label: string; do: "next" | "skip" | "idea" | "done"; main?: boolean }[] };

export const STEPS = 7;
export const ORDER: StepId[] = ["ask", "plan", "making", "watch", "mf-on", "mf-change", "mf-go", "ai-way", "longer", "longer-wait", "export-open", "export-go", "end"];
const NUMBER: Record<StepId, number> = { ask: 1, plan: 2, making: 3, watch: 4, "mf-on": 5, "mf-change": 5, "mf-go": 5, "ai-way": 5, longer: 6, "longer-wait": 6, "export-open": 7, "export-go": 7, end: 7 };
/** a NEW account: no teach record and no projects (the same rule as brain.ts startRecord) */
export function startTutorial(input: { hadRecord: boolean; projects: number; now: number }): TutorialRecord {
  return { state: !input.hadRecord && input.projects === 0 ? "new" : "done", step: "ask", startedAt: input.now };
}
export function readTutorial(value: unknown): TutorialRecord | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Partial<TutorialRecord>;
  if (!["new", "active", "left", "done"].includes(String(v.state)) || !ORDER.includes(v.step as StepId)) return null;
  return { state: v.state as TutorialState, step: v.step as StepId, startedAt: Number(v.startedAt) || 0 };
}

/** the tutorial's own memory for this visit (the record is what is saved on the account) */
export class Tutorial {
  record: TutorialRecord;
  /** called when the record changed: saved on the account at once (teach.ts) */
  onRecord: (r: TutorialRecord) => void = () => {};
  private failed = false; private cant = 0;
  constructor(record: TutorialRecord) { this.record = record; }
  get active() { return this.record.state === "active"; }
  /** the welcome card is up: a new account that has not chosen yet */
  get welcome() { return this.record.state === "new"; }
  /** Home's "Continue tutorial · step N of 7" button */
  get canContinue() { return this.record.state === "left"; }
  get number() { return NUMBER[this.record.step]; }
  private set(next: Partial<TutorialRecord>) { this.record = { ...this.record, ...next }; this.onRecord(this.record); }
  private go(step: StepId) { this.failed = false; if (step !== "mf-change") this.cant = 0; this.set({ step }); }

  start() { this.set({ state: "active" }); }
  /** "I'll look around first" on the welcome, or Leave → Leave */
  leave() { if (this.record.state !== "done") this.set({ state: "left" }); }
  /** Home's Continue button. steps 4 to 7 need his animation: hasAnimation false = back to step 1 */
  continue(hasAnimation: boolean) { this.set({ state: "active", ...(!hasAnimation && NUMBER[this.record.step] >= 4 ? { step: "ask" as StepId } : {}) }); }
  /** the X on Home's Continue button, or Done on the end card: never by itself again (Settings → Help restarts it) */
  close() { this.set({ state: "done" }); }
  /** (development only: a test account becomes a brand-new one again, to click the welcome through) */
  reset(now: number) { this.failed = false; this.cant = 0; this.set({ state: "new", step: "ask", startedAt: now }); }
  restart(now: number) { this.failed = false; this.cant = 0; this.set({ state: "active", step: "ask", startedAt: now }); }
  /** a button on the coach card */
  press(what: "next" | "skip" | "done") {
    if (!this.active) return;
    const s = this.record.step;
    if (what === "done" && s === "end") { this.close(); return; }
    if (what === "next" && s === "ai-way") { this.go("longer"); return; }
    if (what === "skip") { if (NUMBER[s] === 5) this.go("longer"); else if (NUMBER[s] === 6) this.go("export-open"); }
  }

  /** what happened (the same notes the struggle detector hears) */
  note(n: Note | { kind: "exported" }): void {
    if (!this.active) return;
    const s = this.record.step;
    if (n.kind === "ai-failed") { this.failed = true; return; }
    if (n.kind === "ai-sent" || n.kind === "animate") this.failed = false;
    switch (s) {
      case "ask": if ((n.kind === "animate" && n.from === "home") || n.kind === "ai-sent") this.go("plan"); return;
      case "plan": if (n.kind === "animate" && n.from === "plan") this.go("making"); return;
      case "making": if (n.kind === "landed") this.go("watch"); return;
      case "watch": if (n.kind === "watched") this.go("mf-on"); return;
      case "mf-on": if (n.kind === "mf-on") this.go("mf-change"); return;
      case "mf-change": if (n.kind === "mf-change-waiting") this.go("mf-go"); else if (n.kind === "mf-cant") this.cant += 1; return;
      case "mf-go": if (n.kind === "mf-done") this.go("ai-way"); else if (n.kind === "mf-cant") { this.cant += 1; this.set({ step: "mf-change" }); } return;
      case "longer": if (n.kind === "ai-sent") this.go("longer-wait"); return;
      case "longer-wait": if (n.kind === "landed") this.go("export-open"); return;
      case "export-open": if (n.kind === "place" && n.place === "export") this.go("export-go"); return;
      case "export-go": if (n.kind === "exported") this.go("end"); else if (n.kind === "place" && n.place !== "export") this.go("export-open"); return;
      default: return;
    }
  }

  /** the coach card for the step he is on (null = nothing to show: not active, or the welcome/end cards, which the screen draws itself) */
  coach(v: { place: Place; phone: boolean; aiOpen: boolean; planCard: boolean; hasAnimation: boolean }): Coach | null {
    if (!this.active || this.record.step === "end") return null;
    const s = this.record.step, n = NUMBER[s], c = (title: string, text: string, lit: string[], buttons: Coach["buttons"] = [], dim = false): Coach => ({ id: s, n, of: STEPS, title, text, lit, dim, buttons });
    const skip = { label: "Skip this step", do: "skip" as const };
    const twoCant = this.cant >= 2;
    switch (s) {
      case "ask":
        if (v.place === "editor" && v.aiOpen) return c("Tell the AI what happens", "Type anything, like 'a stick figure does a backflip', then send it. Nothing is made yet: you see a plan and its price first.", ['form[aria-label="AI Animator message composer"]', ".ai-top-field"], [], true);
        return c("Tell the AI what happens", "Type anything, like 'a stick figure does a backflip', then press Animate. Nothing is made yet: you see a plan and its price first.", ['[data-tour="animate-home"]'], [{ label: "Give me an idea", do: "idea" }], true);
      case "plan":
        if (this.failed) return c("That didn't work, and no credits were used", "Press Try again, or say it a bit differently.", ['form[aria-label="AI Animator message composer"]']);
        if (!v.planCard) return c("The AI is writing your plan…", "One moment. If it asks you a question, pick an answer and press Continue.", ["[data-v1-question]", "[data-v1-gate]"]);
        return c("This is the plan and its price", "Nothing is made and no credits are used until you say yes. Not right? Press Change it and say what should be different. Right? Press Animate.", ["[data-v1-show-picture]", "[data-v1-gate] [data-v1-animate]", "[data-v1-gate]"], [], true);
      case "making":
        if (this.failed) return c("That didn't work, and no credits were used", "Press Try again, or say it a bit differently.", ['form[aria-label="AI Animator message composer"]']);
        return c("Your animation is being made", "This takes a minute or two. The whole way, so you know what comes next: Animate → Watch → Change it → Make it longer → Export.", []);
      case "watch":
        return c("It's yours. Watch it.", "These are real frames on your canvas. Press Play (or Space).", [".ai-landed-primary", '[data-tour="play"]']);
      case "mf-on":
        return c("Now change something", "Multi-Frame is free: change one thing on ONE frame and it does the same change on every frame. Turn it on.", ['[data-tour="fix-frames"]', ...(v.phone ? [".pe-draw-tab"] : [])], [skip]);
      case "mf-change":
        if (twoCant) return c("Multi-Frame needs ONE change", "Press Undo and change just one thing. Or skip this step: you can try it any time later.", ['[data-tour="undo"]'], [{ ...skip, main: true }]);
        return c("Change ONE thing on this frame", "For example: pick Fill, pick a colour, click the thing. Or rub something out.", ['[data-workspace-tool="fill"]', '[data-tour="canvas"]'], [skip]);
      case "mf-go":
        return c("Now put it on every frame", "Check the blue box is on your thing, then press the blue button.", ["[data-v1-fix-range-go]"], [skip]);
      case "ai-way":
        return c("Done on every frame. The other way: ask the AI", "Type something like 'make him jump higher' in the AI box at the top. You always see the price first.", [".ai-top-field", '[data-pe-tab="ai"]'], [{ label: "Next", do: "next", main: true }]);
      case "longer":
        return c("Make it longer", "Press here and say what happens next, like 'Then he bows'. You see the price before anything is made.", ['[data-tour="longer"]', ".ai-top-field", '[data-pe-tab="ai"]'], [skip]);
      case "longer-wait":
        return c("Making the next part…", "It is added to the end of your animation. This takes a minute or two.", []);
      case "export-open":
        return c("Last step: export", "Exporting is free. Press Export.", ['[data-tour="editor-export"]']);
      case "export-go":
        return c("Pick Video, then press Export", "The file goes to your Downloads.", ['[data-tour="export-go"]']);
      default: return null;
    }
  }
}
