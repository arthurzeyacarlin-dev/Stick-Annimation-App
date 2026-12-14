// (Dec 4, Arthur: "Whenever they make a new account, a tutorial always pops up... it needs to be freaking guided")
// (Dec 12 night, Arthur: "as guided as possible... not annoying, not irritating... help the user once and never again. You can open it in
// settings to replay the guide, but otherwise you never see it again... get it down to its simplest form") THE GUIDE: four things to press.
//   1 type it · 2 say yes to the plan · 3 press Play · 4 change one thing on every frame (Multi-Frame)
// (Dec 13, Arthur: "If by the end of the tutorial they don't know how the workflow is, you failed"; "The guide has to not force them to make
// an animation too") first one card with the WHOLE WORKFLOW (HOW below). Trying it out is his choice: "Got it" ends the guide right there.
// Plain logic only (no window, no React), tested on its own: node --test src/lib/learn/tutorial.test.ts
// Each step ends the moment he presses the REAL button. Nothing is ever blocked. Closed (one click) or finished = never again by itself,
// on any device; only Settings starts it again. It LISTENS to the notes the screens already send and POINTS; it never acts for him.
import type { Note, Place } from "./brain.ts";

export type TutorialState = "new" | "active" | "done";
export type StepId = "how" | "ask" | "plan" | "making" | "watch" | "mf-on" | "mf-change" | "mf-go" | "end";
export type TutorialRecord = { state: TutorialState; step: StepId; startedAt: number };
/** what the screen needs to draw the card: the words, the real button to ring (CSS selectors, tried in order), the buttons.
 *  where: the screen the step happens on (elsewhere the card steps aside, Tutorial.tsx) */
export type Coach = { id: StepId; n: number; of: number; title: string; text: string; lit: string[]; dim: boolean; where: "home" | "editor";
  buttons: { label: string; do: "skip" | "idea" | "done"; main?: boolean }[] };
export type CoachView = { place: Place; phone: boolean; aiOpen: boolean; planCard: boolean; hasAnimation: boolean;
  /** Multi-Frame is finding or changing the frames after he pressed the blue button */ mfBusy?: boolean; playing?: boolean };

/** the workflow in four lines: what this app is best at. Never a must. */
export const HOW: { title: string; text: string }[] = [
  { title: "Get an animation", text: "Tell the AI what happens, or draw it yourself." },
  { title: "Change it", text: "Ask the AI. Or use Multi-Frame: change one frame with any drawing tool, and every frame gets it. Free." },
  { title: "Make it longer", text: "Say what happens next, until it's your whole story." },
  { title: "Share it, if you want", text: "Export it as a video, for YouTube or your family. Or just keep it here." },
];
export const STEPS = 4;
export const ORDER: StepId[] = ["how", "ask", "plan", "making", "watch", "mf-on", "mf-change", "mf-go", "end"];
const NUMBER: Record<StepId, number> = { how: 1, ask: 1, plan: 2, making: 2, watch: 3, "mf-on": 4, "mf-change": 4, "mf-go": 4, end: 4 };
/** the steps of the longer guide before Dec 12 (a saved record may still name one) */
const OLD: Record<string, StepId> = { home: "ask", editor: "watch", "edit-pick": "mf-on", "ai-edit": "mf-on", "ai-edit-wait": "mf-on", longer: "end", "longer-wait": "end", "export-open": "end", "export-go": "end" };

/** a NEW account: no teach record and no projects (the same rule as brain.ts startRecord) */
export function startTutorial(input: { hadRecord: boolean; projects: number; now: number }): TutorialRecord {
  return { state: !input.hadRecord && input.projects === 0 ? "new" : "done", step: "how", startedAt: input.now };
}
export function readTutorial(value: unknown): TutorialRecord | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { state?: unknown; step?: unknown; startedAt?: unknown }, step = OLD[String(v.step)] ?? (v.step as StepId);
  // ("left" = he left the longer guide: that is closed now, for good)
  const state = v.state === "left" ? "done" : v.state;
  if (!["new", "active", "done"].includes(String(state)) || !ORDER.includes(step)) return null;
  return { state: state as TutorialState, step, startedAt: Number(v.startedAt) || 0 };
}

/** the guide's own memory for this visit (the record is what is saved on the account) */
export class Tutorial {
  record: TutorialRecord;
  /** called when the record changed: saved on the account at once (teach.ts) */
  onRecord: (r: TutorialRecord) => void = () => {};
  private failed = false; private cant = 0;
  constructor(record: TutorialRecord) { this.record = record; }
  get active() { return this.record.state === "active"; }
  /** the welcome card is up: a new account that has not chosen yet */
  get welcome() { return this.record.state === "new"; }
  get number() { return NUMBER[this.record.step]; }
  private set(next: Partial<TutorialRecord>) { this.record = { ...this.record, ...next }; this.onRecord(this.record); }
  private go(step: StepId) { this.failed = false; if (step !== "mf-change") this.cant = 0; this.set({ step }); }

  start() { this.set({ state: "active" }); }
  /** "No thanks", the X, or Done: never by itself again */
  close() { if (this.record.state !== "done") this.set({ state: "done" }); }
  /** (development only: a test account becomes a brand-new one again) */
  reset(now: number) { this.failed = false; this.cant = 0; this.set({ state: "new", step: "how", startedAt: now }); }
  /** Settings: the guide again, from the start */
  restart(now: number) { this.failed = false; this.cant = 0; this.set({ state: "active", step: "how", startedAt: now }); }
  /** a button on the card */
  press(what: "skip" | "done" | "try") {
    if (!this.active) return;
    if (what === "try") { if (this.record.step === "how") this.go("ask"); return; }
    if (what === "done") { this.close(); return; }
    if (NUMBER[this.record.step] === 4 && this.record.step !== "end") this.go("end");
  }

  /** what happened (the same notes the struggle detector hears) */
  note(n: Note | { kind: "exported" }): void {
    if (!this.active) return;
    if (n.kind === "ai-failed") { this.failed = true; return; }
    if (n.kind === "ai-sent" || n.kind === "animate") this.failed = false;
    switch (this.record.step) {
      case "how": case "ask": if ((n.kind === "animate" && n.from === "home") || n.kind === "ai-sent") this.go("plan"); return;
      case "plan": if (n.kind === "animate" && n.from === "plan") this.go("making"); else if (n.kind === "landed") this.go("watch"); return;
      case "making": if (n.kind === "landed") this.go("watch"); return;
      case "watch": if (n.kind === "watched") this.go("mf-on"); else if (n.kind === "mf-on") this.go("mf-change"); return;
      case "mf-on": if (n.kind === "mf-on") this.go("mf-change"); return;
      case "mf-change": if (n.kind === "mf-change-waiting") this.go("mf-go"); else if (n.kind === "mf-done") this.go("end"); else if (n.kind === "mf-cant") this.cant += 1; return;
      case "mf-go": if (n.kind === "mf-done") this.go("end"); else if (n.kind === "mf-cant") { this.cant += 1; this.set({ step: "mf-change" }); } return;
      // (he went on by himself: the last card goes away by itself too)
      case "end": if (n.kind === "ai-sent" || n.kind === "exported" || (n.kind === "place" && n.place !== "editor")) this.close(); return;
      default: return;
    }
  }

  /** the card for the step he is on (null = nothing to show) */
  coach(v: CoachView): Coach | null {
    if (!this.active) return null;
    const s = this.record.step;
    const c = (title: string, text: string, lit: string[], buttons: Coach["buttons"] = [], more: Partial<Coach> = {}): Coach => ({ id: s, n: NUMBER[s], of: STEPS, title, text, lit, dim: false, where: "editor", buttons, ...more });
    const skip = { label: "Skip", do: "skip" as const }, failed = () => c("That didn't work", "No credits were used. Press Try again, or say it a bit differently.", ['form[aria-label="AI Animator message composer"]']);
    switch (s) {
      case "ask":
        if (v.place === "editor") return c("What should happen?", "Type it in the box and press Enter.", ['form[aria-label="AI Animator message composer"]', ".ai-top-field", '[data-pe-tab="ai"]']);
        return c("What should happen?", "Type it in the box, then press Animate.", ['[data-tour="animate-home"]'], [{ label: "Give me an idea", do: "idea" }], { where: "home" });
      case "plan":
        if (this.failed) return failed();
        if (!v.aiOpen && !v.planCard) return c("Your plan is in here", "Press it to open it.", [".ai-top-field", '[data-pe-tab="ai"]']);
        if (!v.planCard) return c("The AI is making your plan", "If it asks you something, pick an answer.", ["[data-v1-question]"]);
        return c("This is your plan", "Like it? Press the blue button. Want something different? Press Change it. Nothing is made before you say yes.", ["[data-v1-show-picture]", "[data-v1-gate] button.v1-primary", "[data-v1-change-plan]", "[data-v1-gate]"], [], { dim: true });
      case "making":
        if (this.failed) return failed();
        return c("Your animation is being made", "It takes a minute or two. You don't have to press anything.", []);
      case "watch":
        if (v.playing) return c("You made this!", "Watch it. Pause it when you're done.", []);
        return c("It's ready!", "Press Play.", [".ai-landed-primary", '[data-tour="play"]']);
      case "mf-on":
        // (Dec 13, Arthur: "I only want it to show it when I'm done watching... It should never, ever feel forced") only once he paused it
        if (v.playing) return c("You made this!", "Watch it. Pause it when you're done.", []);
        return c("Want to change something?", "Use Multi-Frame with any drawing tool, or ask the AI.", ['[data-tour="fix-frames"]', ...(v.phone ? [".pe-draw-tab"] : [])], [{ ...skip, label: "Skip" }]);
      case "mf-change":
        if (this.cant >= 2) return c("Just one thing", "Press Undo, then change only the thing you want changed.", ['[data-tour="undo"]'], [{ ...skip, main: true }]);
        if (v.phone) return c("Change one thing", "Use any drawing tool on this frame. For example, paint over a whole head.", ['[data-workspace-tool="brush"]:not([data-selected])'], [skip]);
        return c("Change one thing", "Use any drawing tool on this frame. Pick any color in Properties, then paint over a whole head.", ["[data-workspace-right-panel-content=\"properties\"]", ".fxp-pick"], [skip]);
      case "mf-go":
        if (v.mfBusy) return c("It does every frame for you", "You don't have to press anything.", [], [skip]);
        return c("Press the blue button", "The same change goes on every frame.", ["[data-v1-fix-range-go]", "[data-v1-fix-all]"], [skip]);
      case "end":
        return c("That's it. You can do everything now!", "Make it, change it, make it longer, export it. The Workflow button shows this again.", [], [{ label: "Done", do: "done", main: true }]);
      default: return null;
    }
  }
}
