// (Dec 4, Arthur: "a full restart of the teaching... a snap and a flow... the app is the biggest brain... not forced, not
// irritating, no tutorial first") THE TEACHING BRAIN. Plain logic only (no window, no React, no timers): it is tested on its own,
//   node --test src/lib/learn/brain.test.ts
// Screens tell it what happened (brainSay, teach.ts); the one tip card (NextTip.tsx) asks it, a few times a second, "what now?"
// with what is on the screen right now. It answers with ONE tip or nothing. The plan: docs/TEACHING_REBUILD_PLAN_DEC4.md (2.2-2.9).
//  - A tip disappears the moment he does the thing (the snap); a tip he already did is never shown (learned by doing).
//  - Only 3 must-reads (the first plan card, the two ways after the first animation, Multi-Frame's first time).
//  - Quiet rules always win: never while he writes, plays, drags, a menu or another card is up, the first 3 s on a screen,
//    20 s after a close, 45 s between two Next tips, never about a button he can't see.
//  - It never touches drawing, the AI, money, saving or login: it only picks words.

export type Place = "home" | "dashboard" | "plans" | "settings" | "export" | "editor" | "other";
export type TipKind = "next" | "must" | "stuck";
/** what a tip's button does (NextTip.tsx turns it into the app's own event) */
export type TipDo = "open-ai" | "mf-on" | "show-mf" | "plans" | "usage" | "confirm-email";
export type TipAction = { label: string; do: TipDo; detail?: unknown };
export type Tip = { id: string; kind: TipKind; text: string; targets: string[]; actions?: TipAction[] };
export type Level = "full" | "less" | "off";

/** saved on the account (preferences key "teach"), so every device knows */
export type TeachRecord = { schema: "teach/v1"; startedAt: number; level: Level; learned: string[]; made: number; closes: Record<string, number> };
const DAY = 24 * 60 * 60 * 1000;
export const FADE_AFTER_ANIMATIONS = 10;
export const FADE_AFTER_MS = 30 * DAY;

/** A NEW account (no teach record and no projects): everything is taught. An OLDER one (it has projects but no record) only gets
 *  Stuck help. A level chosen before (the old guidance/v1 "Off" or "Only when stuck") is kept. */
export function startRecord(input: { projects: number; oldLevel?: Level | null; now: number }): TeachRecord {
  const older = input.projects > 0;
  const level: Level = input.oldLevel === "off" ? "off" : input.oldLevel === "less" || older ? "less" : "full";
  return { schema: "teach/v1", startedAt: input.now, level, learned: older ? ["all-basics"] : [], made: 0, closes: {} };
}
/** a saved value, checked (anything odd = null, so a new record is made) */
export function readRecord(value: unknown): TeachRecord | null {
  const v = value as Partial<TeachRecord> | null;
  if (!v || v.schema !== "teach/v1" || !Number.isFinite(v.startedAt)) return null;
  const closes: Record<string, number> = {};
  for (const [k, n] of Object.entries(v.closes && typeof v.closes === "object" ? v.closes : {})) if (Number.isFinite(n)) closes[k] = Number(n);
  return { schema: "teach/v1", startedAt: Number(v.startedAt), level: v.level === "less" || v.level === "off" ? v.level : "full",
    learned: Array.isArray(v.learned) ? v.learned.filter((s): s is string => typeof s === "string").slice(0, 300) : [], made: Math.max(0, Number(v.made) || 0), closes };
}
/** after 10 animations or 30 days, Next tips stop by themselves: only Stuck help (and "What do I do now?") stays */
export const faded = (r: TeachRecord, now: number) => r.made >= FADE_AFTER_ANIMATIONS || now - r.startedAt > FADE_AFTER_MS;
/** Settings → Help → "Teach me again" */
export const teachAgain = (r: TeachRecord, now: number): TeachRecord => ({ ...r, level: "full", learned: [], closes: {}, startedAt: now, made: 0 });

/** What is on the screen right now (NextTip.tsx reads it from the page, a few times a second). */
export type View = {
  place: Place;
  phone: boolean;
  /** the editor shows an animation the AI made */
  hasAnimation: boolean;
  aiOpen: boolean;
  aiMaking: boolean;
  /** the AI is thinking or answering (not making) */
  aiTalking: boolean;
  /** a plan card with its price is waiting for Animate */
  planCard: boolean;
  /** a clip is playing (no tip then, except the two-ways must-read once he has watched it: brain.pick) */
  playing: boolean;
  /** a menu or a dialog is open, or the pointer is down (drawing, dragging) */
  busy: boolean;
  /** he is writing or dictating (or was, less than 10 s ago) */
  writing: boolean;
  multiFrame: boolean;
  /** a Multi-Frame change is waiting for the blue button */
  mfWaiting: boolean;
  emailConfirmNeeded: boolean;
  projects: number;
  /** is this target on the screen (and big enough to point at)? */
  visible: (target: string) => boolean;
};

export type Note =
  | { kind: "press" } | { kind: "hover"; key: string } | { kind: "move" }
  | { kind: "animate"; from: "home" | "plan" } | { kind: "ai-open" } | { kind: "ai-close"; typed: boolean } | { kind: "ai-sent"; text: string }
  | { kind: "gate-change" } | { kind: "ai-cant"; fromFrame?: number | null; toFrame?: number | null } | { kind: "ai-failed" }
  | { kind: "credits-short"; need: number } | { kind: "confirm-email" }
  | { kind: "landed" } | { kind: "played" } | { kind: "watched" } | { kind: "frame-click" } | { kind: "export-open" } | { kind: "project-open" }
  | { kind: "tool"; tool: string } | { kind: "stroke"; onAi: boolean } | { kind: "fill"; onAi: boolean } | { kind: "erase"; onAi: boolean }
  | { kind: "undo" } | { kind: "frame-add" } | { kind: "layer" } | { kind: "canvas-tap-no-tool" }
  | { kind: "mf-on" } | { kind: "mf-change-waiting" } | { kind: "mf-go" } | { kind: "mf-done" } | { kind: "mf-box-unsure" } | { kind: "mf-box-drag" }
  | { kind: "card-up"; id: string } | { kind: "card-down"; id: string }
  | { kind: "stuck"; id: string; text: string; action?: TipAction }
  | { kind: "asked" } | { kind: "closed"; id: string; how: "x" | "not-now" | "got-it" | "action" };

// ---- the words (Next tips and Stuck help: 18 words at most; must-reads: 25 at most). Only promise what works
// (docs/V1_EDITING_LIST.md): no tip offers an edit marked NO or NOT TESTED.
export const WORDS = {
  "home-animate": "Type what you want to see here, then press Animate. Nothing is made until you say yes.",
  "home-open": "Your animations are saved here. Click one to keep working on it.",
  "credits-first": "These are your credits. The AI uses them; drawing by hand is always free.",
  "plans-first": "Credits refill every month. A bigger plan gives more each month.",
  "confirm-email": "Confirm your email first: the 6-number code is in your inbox.",
  "ai-type": "Say what happens, like 'a robot does a funny dance, then bows'. Then press Enter.",
  "gate-price": "This is the plan and its price in credits. Nothing is made, and no credits are used, until you press Animate.",
  "gate-change": "Type what to change here, then press Enter.",
  "ai-making": "It keeps making while you look around. It shows up here when it's ready.",
  "ai-cant": "The AI can't change looks after animating. Multi-Frame can, for free.",
  "ai-failed": "That didn't work and no credits were used. Try again, or say it a bit differently.",
  "two-ways": "Change it or make it longer: ask the same AI. Change one frame by hand and it does every frame: Multi-Frame.",
  "play": "Press Play to watch it. Space works too.",
  "timeline": "Click any frame down here to see it or draw on it.",
  "export": "Happy with it? Export turns it into a video you can share.",
  "longer": "Want more? Tell the AI 'then he…' and it adds the next part.",
  "tools": "Pick the Pencil on the left and draw. Each frame is one picture.",
  "tools-phone": "Tap Tools at the bottom, pick the Pencil and draw. Each frame is one picture.",
  "new-frame": "Next picture? Press F7 for a new empty frame, then draw on it.",
  "own-layer": "Draw on your own layer so the AI never paints over it.",
  "undo": "Oops? Undo is up here (or Cmd+Z).",
  "phone-tools": "Your tools are in Tools at the bottom.",
  "mf-step1": "Change ONE thing on ONE frame: fill it, rub it out or draw. Then press the blue button.",
  "mf-step2": "Now press the blue button. It does the same change on every frame.",
  "mf-check": "Slide through the frames to check. One frame wrong? Fix just that frame by hand.",
  "mf-box": "Box in the wrong place? Drag it onto the thing. It learns from that.",
  "credits-short": "You need {n} more credits. Drawing and Multi-Frame are always free.",
  "lost-draw": "To change something on every frame, turn on Multi-Frame and change it once.",
  "lost-ai": "Say what to change, like 'make his hat bigger'.",
  "lost-empty": "Not sure where to start? Tell the AI what happens up top, or pick the Pencil and draw.",
  "settings-here": "Everything here saves by itself. Go Home to start an animation.",
} as const;
export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

type Facts = {
  placeSince: number; place: Place | null;
  lastPressAt: number; lastMoveAt: number; hovered: Map<string, number>; lastTouched: "draw" | "ai" | null;
  aiOpenAt: number; aiClosedEmptyAt: number; gateChangeAt: number;
  landedAt: number; watched: boolean; plays: number; changes: number; strokes: number; aiStrokes: number; tapsNoTool: number;
  undoDue: boolean; mfDoneAt: number; mfGoAt: number; mfBoxUnsureAt: number; confirmAt: number;
  cardsUp: Set<string>;
};
type Pending = { tip: Tip; at: number };

const STUCK_KEEP_MS = 30_000;   // a stuck moment he was too busy to see is dropped after this
const HELD_MS = 25_000;         // stuck help has nothing to "do", so it goes by itself after this (or with X)
const LOOK_FIRST_MS = 3_000, AFTER_CLOSE_MS = 20_000, BETWEEN_NEXT_MS = 45_000;

export class Brain {
  record: TeachRecord;
  private now: () => number;
  private f: Facts;
  private done = new Map<string, number>();          // when he last DID what a tip teaches (this visit)
  private closedVisit = new Set<string>();
  private pending: Pending | null = null;              // a stuck moment waiting to be shown
  private stuckSaid = new Set<string>();               // each stuck moment once per visit
  private current: { tip: Tip; shownAt: number; asked: boolean; held?: boolean } | null = null;   // held = a stuck moment (or a forced one): stays until done or closed
  private lastClosedAt = -Infinity;
  private lastNextAt = -Infinity;
  private askedAt = -Infinity;
  /** called when the record changed (teach.ts saves it on the account) */
  onRecord: (r: TeachRecord) => void = () => {};

  constructor(record: TeachRecord, now: () => number) {
    this.record = record; this.now = now;
    const t = now();
    this.f = { placeSince: t, place: null, lastPressAt: t, lastMoveAt: -Infinity, hovered: new Map(), lastTouched: null, aiOpenAt: -Infinity, aiClosedEmptyAt: -Infinity, gateChangeAt: -Infinity,
      landedAt: -Infinity, watched: false, plays: 0, changes: 0, strokes: 0, aiStrokes: 0, tapsNoTool: 0, undoDue: false, mfDoneAt: -Infinity, mfGoAt: -Infinity, mfBoxUnsureAt: -Infinity, confirmAt: -Infinity, cardsUp: new Set() };
  }

  private setRecord(next: TeachRecord) { this.record = next; this.onRecord(next); }
  learned = (id: string) => this.record.learned.includes(id) || (this.record.learned.includes("all-basics") && !id.startsWith("mf-"));
  /** he did what this tip teaches: learned for good, and the tip up for it goes (the snap) */
  private did(...ids: string[]) {
    const t = this.now();
    for (const id of ids) this.done.set(id, t);
    const fresh = ids.filter((id) => !this.record.learned.includes(id));
    if (fresh.length) this.setRecord({ ...this.record, learned: [...this.record.learned, ...fresh] });
  }
  private stuck(id: string, text: string, actions?: TipAction[], targets: string[] = []) {
    if (this.stuckSaid.has(id)) return;
    this.pending = { tip: { id, kind: "stuck", text, targets, actions }, at: this.now() };
  }

  /** what happened (a screen's note) */
  note(n: Note): void {
    const t = this.now(), f = this.f;
    switch (n.kind) {
      case "press": f.lastPressAt = t; f.hovered.clear(); return;
      case "move": f.lastMoveAt = t; return;
      case "hover": f.lastMoveAt = t; f.hovered.set(n.key, t); return;
      case "animate": f.lastTouched = "ai"; this.did("home-animate", ...(n.from === "plan" ? ["gate-price"] : [])); return;
      case "ai-open": f.aiOpenAt = t; f.lastTouched = "ai"; return;
      case "ai-close": f.aiOpenAt = -Infinity; if (!n.typed) f.aiClosedEmptyAt = t; return;
      case "ai-sent": f.lastTouched = "ai"; f.aiClosedEmptyAt = -Infinity; this.did("ai-type", "gate-change", ...(/^\s*(and\s+)?then\b/i.test(n.text) ? ["longer"] : []), ); return;   // (asking the AI again is not knowing Multi-Frame: the two ways still come)
      case "gate-change": f.gateChangeAt = t; this.did("gate-price"); return;
      case "ai-cant": this.stuck("ai-cant", WORDS["ai-cant"], [{ label: "Show me", do: "show-mf", detail: n.fromFrame != null && n.toFrame != null ? { fromFrame: n.fromFrame, toFrame: n.toFrame } : {} }], ["ai-last"]); return;
      case "ai-failed": this.stuck("ai-failed", WORDS["ai-failed"], undefined, ["ai-box"]); return;
      // money is never a puzzle: shown at once, not after a few tries (the out-of-credits card sits under it)
      case "credits-short": this.stuckSaid.delete("credits-short"); this.stuck("credits-short", WORDS["credits-short"].replace("{n}", String(Math.max(1, Math.ceil(n.need)))), undefined, ["credits-card"]); return;
      case "confirm-email": f.confirmAt = t; return;
      case "landed": f.landedAt = t; f.watched = false; if (this.record.made > 0 || f.plays > 0) f.changes += 1; this.setRecord({ ...this.record, made: this.record.made + 1 }); return;
      case "played": f.plays += 1; this.did("play"); return;
      // (Dec 4, PM's test: a looping clip never "ends") about one whole play, or he paused it: he has watched it
      case "watched": f.watched = true; return;
      case "frame-click": this.did("timeline", ...(f.mfDoneAt > -Infinity ? ["mf-check"] : [])); return;
      case "export-open": this.did("export"); return;
      case "project-open": this.did("home-open"); return;
      case "tool": f.lastTouched = "draw"; f.tapsNoTool = 0; this.did("phone-tools"); return;
      case "stroke": f.lastTouched = "draw"; f.strokes += 1; this.did("tools"); if (n.onAi) { f.aiStrokes += 1; f.changes += 1; if (!this.learned("undo")) f.undoDue = true; } return;
      case "fill": case "erase": f.lastTouched = "draw"; if (n.onAi) { f.changes += 1; if (!this.learned("undo")) f.undoDue = true; } return;
      case "undo": f.undoDue = false; this.did("undo"); return;
      case "frame-add": this.did("new-frame"); return;
      case "layer": this.did("own-layer"); return;
      case "canvas-tap-no-tool": f.tapsNoTool += 1; return;
      case "mf-on": f.lastTouched = "draw"; this.did("two-ways"); return;
      case "mf-change-waiting": f.undoDue = false; this.did("mf-step1"); return;
      case "mf-go": f.mfGoAt = t; this.did("mf-step1", "mf-step2"); return;
      case "mf-done": f.mfDoneAt = t; f.changes += 1; this.did("mf-step1", "mf-step2"); return;
      case "mf-box-unsure": f.mfBoxUnsureAt = t; return;
      case "mf-box-drag": this.did("mf-box"); return;
      case "card-up": f.cardsUp.add(n.id); return;
      case "card-down": f.cardsUp.delete(n.id); return;
      case "stuck": this.stuck(n.id, n.text, n.action ? [n.action] : undefined); return;
      case "asked": this.askedAt = t; this.current = null; return;
      case "closed": {
        if (this.current?.tip.id !== n.id) return;
        const tip = this.current.tip; this.current = null; this.lastClosedAt = t;
        if (this.current === null && tip.kind === "stuck") return;
        if (n.how === "x" || n.how === "not-now") {
          this.closedVisit.add(tip.id);
          const closes = { ...this.record.closes, [tip.id]: (this.record.closes[tip.id] ?? 0) + 1 };
          this.setRecord({ ...this.record, closes, learned: closes[tip.id] >= 2 && !this.record.learned.includes(tip.id) ? [...this.record.learned, tip.id] : this.record.learned });
        } else this.did(tip.id);   // "Got it" or its own button: he has it
        return;
      }
    }
  }

  /** the account's level today (faded = only Stuck help) */
  private level(): Level { const l = this.record.level; return l === "full" && faded(this.record, this.now()) ? "less" : l; }

  /** The ONE tip to show now, or null. Call it often (NextTip does, a few times a second). */
  pick(v: View): Tip | null {
    const t = this.now(), f = this.f;
    if (v.place !== f.place) { f.place = v.place; f.placeSince = t; f.hovered.clear(); if (this.current && !this.current.asked) this.current = null; }
    if (v.aiOpen && f.aiOpenAt === -Infinity) f.aiOpenAt = t; else if (!v.aiOpen) f.aiOpenAt = -Infinity;   // (a phone's AI sheet too)
    const level = this.level();
    const askedNow = t - this.askedAt < 1_000;
    // "Off" = no tips at all; a question he asks himself ("What do I do now?") is still answered
    if (level === "off" && !askedNow && !this.current?.asked) { this.current = null; return null; }
    // the snap: he did it since it showed -> gone
    if (this.current && (this.done.get(this.current.tip.id) ?? -Infinity) >= this.current.shownAt) this.current = null;
    if (this.pending && t - this.pending.at > STUCK_KEEP_MS) this.pending = null;
    if (level === "off") this.pending = null;
    // quiet rules (they always win; a question he asked himself is answered at once)
    const quiet = v.writing || v.busy || f.cardsUp.size > 0 || (v.aiMaking && v.aiOpen);
    if (quiet && !askedNow) return null;
    if (!askedNow && t - f.placeSince < LOOK_FIRST_MS) return null;
    // (Dec 4, PM's test: a tip showed while a looping clip played) NO TIP WHILE A CLIP PLAYS. The one exception: the two-ways
    // must-read after his first animation, once he has watched it (a clip that loops would otherwise never let it come).
    if (v.playing && !askedNow) {
      const tw = "two-ways";
      if (this.current?.tip.id === tw && this.wants(tw, v, t)) return this.current.tip;
      if (level === "full" && !this.learned(tw) && !this.closedVisit.has(tw) && this.wants(tw, v, t)) {
        const tip = this.tip(tw, v);
        if (tip.targets.some((k) => v.visible(k))) { this.current = { tip, shownAt: t, asked: false }; return tip; }
      }
      return null;
    }
    this.checkLost(v);
    const onScreen = (tip: Tip) => !tip.targets.length || tip.targets.some((k) => v.visible(k));
    // a tip that is up stays up while it still fits (no jumping from tip to tip), unless a stuck moment or must-read comes
    const cur = this.current;
    const keep = !askedNow && cur && onScreen(cur.tip) && (cur.asked || (cur.held && t - cur.shownAt < HELD_MS) || this.wants(cur.tip.id, v, t)) ? cur : null;
    if (!askedNow && this.pending && (!keep || keep.tip.kind !== "must") && onScreen(this.pending.tip) && t - this.lastClosedAt >= 2_000) {
      const tip = this.pending.tip; this.pending = null; this.stuckSaid.add(tip.id);
      this.current = { tip, shownAt: t, asked: false, held: true }; return tip;
    }
    if (keep) return keep.tip;
    if (cur) this.current = null;
    if (askedNow) {
      const tip = this.answer(v);
      this.askedAt = -Infinity;
      if (!tip) return null;
      this.current = { tip, shownAt: t, asked: true }; return tip;
    }
    if (level !== "full") return null;
    for (const id of ORDER) {
      if (this.learned(id) || this.closedVisit.has(id) || !this.wants(id, v, t)) continue;
      const tip = this.tip(id, v); if (!onScreen(tip)) continue;
      // (a must-read or the next step of what he just started comes at once; a gentle tip waits after a close and between tips)
      const gentle = tip.kind === "next" && !FOLLOW.has(id);
      if (gentle && (t - this.lastNextAt < BETWEEN_NEXT_MS || t - this.lastClosedAt < AFTER_CLOSE_MS)) continue;
      if (gentle) this.lastNextAt = t;
      // a tip with nothing to DO is learned the moment it shows (on the record only: it stays up until it no longer fits)
      if (ONCE.has(id) && !this.record.learned.includes(id)) this.setRecord({ ...this.record, learned: [...this.record.learned, id] });
      this.current = { tip, shownAt: t, asked: false };
      return tip;
    }
    return null;
  }

  /** (development only: NextTip's console helper) show this tip next, to check how it looks */
  force(tip: Tip) { this.pending = { tip, at: this.now() }; this.stuckSaid.delete(tip.id); }

  /** the tip is up and showing on the screen (for the 5-s must-read count, NextTip keeps its own clock) */
  showing = () => this.current?.tip ?? null;

  private idleFor = (ms: number) => this.now() - this.f.lastPressAt >= ms;
  private lookingAround = (ms: number) => this.idleFor(ms) && this.now() - this.f.lastMoveAt < 5_000;

  /** does this tip's moment fit right now? (without "learned", "closed" and the quiet rules: pick() checks those) */
  private wants(id: string, v: View, t: number): boolean {
    const f = this.f, ed = v.place === "editor";
    switch (id) {
      case "gate-price": return v.planCard;
      // (after his first animation: it just landed, or he opened one he made and watched it)
      case "two-ways": return ed && v.hasAnimation && (f.watched || (f.landedAt > -Infinity && t - f.landedAt >= 20_000)) && !v.aiOpen && !v.multiFrame;
      case "mf-step1": return ed && v.multiFrame && !v.mfWaiting;
      case "mf-step2": return ed && v.multiFrame && v.mfWaiting;
      case "mf-check": return ed && f.mfDoneAt > -Infinity && !v.mfWaiting;
      case "mf-box": return ed && v.multiFrame && t - f.mfBoxUnsureAt < 60_000;
      case "confirm-email": return v.emailConfirmNeeded && t - f.confirmAt < 120_000;
      case "gate-change": return v.aiOpen && t - f.gateChangeAt < 60_000;
      case "ai-type": return v.aiOpen && !v.planCard && !v.aiTalking && t - f.aiOpenAt >= 8_000 && this.idleFor(8_000);
      case "ai-making": return ed && v.aiMaking && !v.aiOpen && !v.multiFrame && t - f.mfGoAt > 120_000;   // (the AI, not Multi-Frame putting a change on)
      case "undo": return ed && f.undoDue && !v.aiOpen && !v.multiFrame;
      case "home-animate": return v.place === "home" && v.projects === 0 && this.lookingAround(6_000);
      case "home-open": return v.place === "home" && v.projects > 0 && this.record.made > 0 && this.lookingAround(6_000);
      case "credits-first": return v.place === "dashboard";
      case "plans-first": return v.place === "plans";
      case "play": return ed && v.hasAnimation && !v.aiOpen && !v.multiFrame && f.plays === 0 && this.idleFor(10_000);
      case "timeline": return ed && v.hasAnimation && !v.aiOpen && f.plays > 0 && this.idleFor(8_000);
      case "export": return ed && v.hasAnimation && !v.aiOpen && f.plays >= 2 && f.changes >= 1 && this.idleFor(20_000);
      case "tools": return ed && !v.hasAnimation && !v.aiOpen && f.aiClosedEmptyAt > -Infinity && t - f.aiClosedEmptyAt >= 8_000;
      case "new-frame": return ed && !v.phone && !v.hasAnimation && !v.aiOpen && f.strokes > 0 && this.idleFor(6_000);   // (drawing from scratch only)
      case "own-layer": return ed && !v.aiOpen && !v.multiFrame && f.aiStrokes >= 3;
      case "phone-tools": return ed && v.phone && f.tapsNoTool >= 3;
      default: return false;
    }
  }

  /** the tip itself: its words, where it points, its buttons */
  private tip(id: string, v: View): Tip {
    const w = (k: keyof typeof WORDS) => WORDS[k];
    switch (id) {
      case "gate-price": return { id, kind: "must", text: w("gate-price"), targets: ["plan-card"] };
      case "two-ways": return { id, kind: "must", text: w("two-ways"), targets: ["ai-field", "mf-toggle"], actions: [{ label: "Ask the AI", do: "open-ai" }, { label: "Try Multi-Frame", do: "mf-on" }] };
      case "mf-step1": return { id, kind: "must", text: w("mf-step1"), targets: ["mf-panel"] };
      case "mf-step2": return { id, kind: "next", text: w("mf-step2"), targets: ["mf-go"] };
      case "mf-check": return { id, kind: "next", text: w("mf-check"), targets: ["timeline"] };
      case "mf-box": return { id, kind: "next", text: w("mf-box"), targets: ["mf-box"] };
      case "confirm-email": return { id, kind: "next", text: w("confirm-email"), targets: ["email-code"] };
      case "tools": return { id, kind: "next", text: v.phone ? w("tools-phone") : w("tools"), targets: [v.phone ? "tools-tab" : "pencil"] };
      case "home-animate": return { id, kind: "next", text: w("home-animate"), targets: ["home-box"] };
      case "home-open": return { id, kind: "next", text: w("home-open"), targets: ["recent"] };
      case "credits-first": return { id, kind: "next", text: w("credits-first"), targets: ["credits"] };
      case "plans-first": return { id, kind: "next", text: w("plans-first"), targets: [] };
      case "ai-type": return { id, kind: "next", text: w("ai-type"), targets: ["ai-box"] };
      case "gate-change": return { id, kind: "next", text: w("gate-change"), targets: ["ai-box"] };
      case "ai-making": return { id, kind: "next", text: w("ai-making"), targets: ["ai-field"] };
      case "undo": return { id, kind: "next", text: w("undo"), targets: ["undo"] };
      case "play": return { id, kind: "next", text: w("play"), targets: ["play"] };
      case "timeline": return { id, kind: "next", text: w("timeline"), targets: ["timeline"] };
      case "export": return { id, kind: "next", text: w("export"), targets: ["export"] };
      case "longer": return { id, kind: "next", text: w("longer"), targets: ["ai-field"], actions: [{ label: "Ask the AI", do: "open-ai" }] };
      case "new-frame": return { id, kind: "next", text: w("new-frame"), targets: ["timeline"] };
      case "own-layer": return { id, kind: "next", text: w("own-layer"), targets: ["add-layer"] };
      case "phone-tools": return { id, kind: "next", text: w("phone-tools"), targets: ["tools-tab"] };
      case "settings-here": return { id, kind: "next", text: w("settings-here"), targets: [] };
      case "lost-empty": return { id, kind: "stuck", text: w("lost-empty"), targets: [] };
      default: return { id, kind: "next", text: "", targets: [] };
    }
  }

  /** "What do I do now?": the next step for where he is, at once, even one he already learned */
  private answer(v: View): Tip | null {
    const f = this.f;
    const first = (...ids: string[]) => { for (const id of ids) { const tip = this.tip(id, v); if (!tip.targets.length || tip.targets.some((k) => v.visible(k))) return tip; } return null; };
    if (v.planCard) return first("gate-price");
    if (v.aiOpen) return first("ai-type");
    switch (v.place) {
      case "home": return v.projects > 0 && this.learned("home-animate") ? first("home-open", "home-animate") : first("home-animate");
      case "dashboard": return first("credits-first");
      case "plans": return first("plans-first");
      case "settings": case "export": case "other": return first("settings-here");
      case "editor":
        if (v.multiFrame) return first(v.mfWaiting ? "mf-step2" : "mf-step1");
        if (!v.hasAnimation) return f.strokes > 0 ? first("new-frame", "tools") : { id: "lost-empty", kind: "next", text: WORDS["lost-empty"], targets: [] };
        if (f.plays === 0) return first("play");
        if (f.changes === 0) return { ...this.tip("two-ways", v), kind: "next" };
        if (!this.learned("export")) return first("export", "longer");
        return first("longer", "export");
    }
    return null;
  }

  /** a clear struggle, decided from what he did (the wandering rule; the other signs come from stuckSigns.ts as "stuck" notes) */
  checkLost(v: View): void {
    const t = this.now(), f = this.f;
    if (v.place !== "editor" || v.aiOpen || v.aiMaking || v.multiFrame || this.pending) return;
    for (const [k, at] of f.hovered) if (t - at > 30_000) f.hovered.delete(k);
    const wandering = v.phone ? this.idleFor(v.hasAnimation ? 20_000 : 90_000) : f.hovered.size >= 5 && this.idleFor(v.hasAnimation ? 20_000 : 90_000) && t - f.lastMoveAt < 5_000;
    if (!wandering) return;
    f.hovered.clear(); f.lastPressAt = t;   // (asked once; again only after another long look around)
    if (!v.hasAnimation) this.stuck("lost-empty", WORDS["lost-empty"]);
    else if (f.lastTouched === "ai") this.stuck("lost-ai", WORDS["lost-ai"], [{ label: "Ask the AI", do: "open-ai" }], ["ai-field"]);
    else this.stuck("lost-draw", WORDS["lost-draw"], [{ label: "Turn on Multi-Frame", do: "mf-on" }], ["mf-toggle"]);
  }
}

/** the order tips are looked at: must-reads first, then what a step needs right now, then the gentle ones */
const ORDER = ["gate-price", "two-ways", "mf-step1", "mf-step2", "mf-check", "mf-box", "confirm-email", "gate-change", "ai-making", "undo",
  "ai-type", "tools", "phone-tools", "own-layer", "new-frame", "play", "timeline", "export", "home-animate", "home-open", "credits-first", "plans-first"];
/** the next step of something he just started: shown at once, not 45 s after the last tip */
const FOLLOW = new Set(["mf-step2", "mf-check", "mf-box", "gate-change", "undo", "confirm-email", "ai-making"]);
/** tips that only need to be seen once (nothing to DO): learned when they go away */
const ONCE = new Set(["credits-first", "plans-first", "ai-making", "gate-price"]);
/** every tip id the brain can show by itself (the test checks each one's words) */
export const TIP_IDS = ORDER;
