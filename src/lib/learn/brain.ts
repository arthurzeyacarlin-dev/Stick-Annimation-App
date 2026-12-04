// (Dec 4 evening, Arthur: "the cards are really annoying... they pop up 30 times... whenever I was not stuck, the app just guided me
// for no reason... I like the old card") THE STRUGGLE DETECTOR. Plain logic only (no window, no React): tested on its own,
//   node --test src/lib/learn/brain.test.ts
// The design: docs/TEACHING_STRUGGLE_DETECTOR_DESIGN_DEC4.md. Goal: docs/GOAL_PERMANENT_MULTIFRAME_AND_TEACHING.md, part 2.
//  - QUIET while he works or explores. Time, hovering, moving the mouse and visiting a page are worth NOTHING.
//  - A card only on a GENUINE struggle with a KNOWN cause: something he did could not work (a hard sign: once is enough), or the
//    same thing again and again with no result (a soft sign: counted in a short window). Any success wipes every count.
//    A struggle whose cause the app can't name gives no card: only a quiet dot on the Help me button.
//  - Closed once = never again by itself (saved on the account at once). 2 closes in 10 minutes = silent for the visit.
//    3 closes in a row with no card button ever pressed = cards off for the account (Settings turns them on again).
//  - Two must-reads only, each once per account, saved as seen BEFORE they show: the first plan card's price, and the two ways
//    on after the first animation.
//  - Help me answers at once from what is on the screen (answer()), and the question box sends a short state note (stateNote()).
// It never touches drawing, the AI, money, saving or login: it only picks words.

export type Place = "home" | "dashboard" | "plans" | "settings" | "export" | "editor" | "other";
export type Level = "on" | "off";
/** what a card's button does (HelpCard.tsx turns it into the app's own event or button) */
export type CardDo = "open-ai" | "mf-on" | "show-mf" | "usage" | "confirm-email" | "pencil" | "tools-tab";
export type CardAction = { label: string; do: CardDo; detail?: unknown };
export type Card = { id: string; kind: "must" | "help"; title: string; text: string; steps?: string[]; actions?: CardAction[] };
/** Help me's instant answer (showMe = the real button to ring, by name: HelpCard.tsx knows where it is) */
export type Answer = { title: string; text: string; steps?: string[]; showMe?: string; actions?: CardAction[] };

/** saved on the account (preferences key "teach"), so every device knows */
export type TeachRecord = { schema: "teach/v2"; startedAt: number; cards: Level; seen: string[]; closed: string[]; left: Record<string, number>; streak: number };
export const MUST_READS = ["gate-price", "two-ways"] as const;

/** A NEW account (no record, no projects) gets the two must-reads. An OLDER one (projects, or an older record) has seen them.
 *  A help level chosen before ("Off") is kept. */
export function startRecord(input: { projects: number; oldLevel?: string | null; now: number }): TeachRecord {
  return { schema: "teach/v2", startedAt: input.now, cards: input.oldLevel === "off" ? "off" : "on", seen: input.projects > 0 ? [...MUST_READS] : [], closed: [], left: {}, streak: 0 };
}
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === "string").slice(0, 300) : []);
/** a saved value, checked. The Dec 4 record (teach/v1) is read once: its Off stays off; what it learned of the two must-reads counts as seen. */
export function readRecord(value: unknown): TeachRecord | null {
  const v = value as Record<string, unknown> | null;
  if (!v || !Number.isFinite(v.startedAt)) return null;
  if (v.schema === "teach/v1") {
    const learned = strings(v.learned), older = learned.includes("all-basics");
    return { schema: "teach/v2", startedAt: Number(v.startedAt), cards: v.level === "off" ? "off" : "on", seen: MUST_READS.filter((id) => older || learned.includes(id)), closed: [], left: {}, streak: 0 };
  }
  if (v.schema !== "teach/v2") return null;
  const left: Record<string, number> = {};
  for (const [k, n] of Object.entries(v.left && typeof v.left === "object" ? v.left : {})) if (Number.isFinite(n)) left[k] = Number(n);
  return { schema: "teach/v2", startedAt: Number(v.startedAt), cards: v.cards === "off" ? "off" : "on", seen: strings(v.seen), closed: strings(v.closed), left, streak: Math.max(0, Number(v.streak) || 0) };
}
/** two records of the same account (another tab, the browser's own copy): everything seen or closed on either one counts */
export const mergeRecords = (a: TeachRecord, b: TeachRecord): TeachRecord => ({ ...a, seen: [...new Set([...a.seen, ...b.seen])], closed: [...new Set([...a.closed, ...b.closed])],
  left: Object.fromEntries([...new Set([...Object.keys(a.left), ...Object.keys(b.left)])].map((k) => [k, Math.max(a.left[k] ?? 0, b.left[k] ?? 0)])), streak: Math.max(a.streak, b.streak), cards: a.cards === "off" || b.cards === "off" ? "off" : "on" });
/** Settings → Help → "Show the first cards again": the must-reads and every closed card may come again; cards on */
export const showAgain = (r: TeachRecord, now: number): TeachRecord => ({ ...r, startedAt: now, cards: "on", seen: [], closed: [], left: {}, streak: 0 });

/** What is on the screen right now (HelpCard.tsx reads it from the page about once a second). */
export type View = {
  place: Place;
  phone: boolean;
  /** the editor shows an animation the AI made */
  hasAnimation: boolean;
  /** how many frames the editor's timeline has (0 = not in the editor) */
  frames: number;
  aiOpen: boolean;
  /** the AI is making an animation */
  aiMaking: boolean;
  /** a plan card with its price is waiting for Animate */
  planCard: boolean;
  playing: boolean;
  /** a menu or a dialog is open, the pointer is down, Help me is open, or Multi-Frame is working */
  busy: boolean;
  /** he is writing or dictating (or was, less than 10 s ago) */
  writing: boolean;
  multiFrame: boolean;
  /** a Multi-Frame change is waiting for the blue button */
  mfWaiting: boolean;
  /** the tool picked in the editor ("" = none) */
  tool: string;
  projects: number;
};

export type Note =
  | { kind: "place"; place: Place } | { kind: "press" }
  | { kind: "animate"; from: "home" | "plan" } | { kind: "ai-open" } | { kind: "ai-close"; typed: boolean } | { kind: "ai-sent"; text: string }
  | { kind: "gate-change" } | { kind: "ai-cant"; fromFrame?: number | null; toFrame?: number | null } | { kind: "ai-failed" }
  | { kind: "credits-short"; need: number } | { kind: "confirm-email" }
  | { kind: "landed" } | { kind: "played"; frames: number } | { kind: "watched" } | { kind: "frame-click" }
  | { kind: "export-open"; empty: boolean } | { kind: "project-open" }
  | { kind: "tool"; tool: string } | { kind: "stroke"; onAi: boolean } | { kind: "fill"; onAi: boolean } | { kind: "erase"; onAi: boolean }
  | { kind: "drawn"; frame: number; onAi: boolean; multiFrame: string | undefined }
  | { kind: "undo" } | { kind: "fill-leaked" } | { kind: "pressed-off"; key: string; why: string | null }
  | { kind: "frame-add" } | { kind: "canvas-tap-no-tool" } | { kind: "menu-closed"; key: string; chose: boolean } | { kind: "dead-clicks" }
  | { kind: "mf-on" } | { kind: "mf-change-waiting" } | { kind: "mf-go" } | { kind: "mf-done" } | { kind: "mf-cant" }
  | { kind: "card-up"; id: string } | { kind: "card-down"; id: string }
  | { kind: "help-opened" }
  | { kind: "closed"; id: string; how: "x" | "not-now" | "got-it" | "action" | "left" };

// ---- the numbers (proved by the scenario tests in brain.test.ts) ----
const SEC = 1000, MIN = 60 * SEC;
export const RULES = {
  /** at most one help card in this time */ betweenCards: 3 * MIN,
  /** a card waits this long for a free moment (he is busy), then it is dropped and only the dot stays */ waitFree: 30 * SEC,
  /** a help card left alone goes by itself after this */ leaveAfter: 20 * SEC,
  /** this many closes inside silentWindow = silent for the rest of the visit */ silentCloses: 2, silentWindow: 10 * MIN,
  /** this many closes in a row, no card button pressed = cards off for the account */ offStreak: 3,
  /** a drawing action not undone for this long = it worked (a success) */ kept: 10 * SEC,
  /** the one place time counts: no action at all for this long RIGHT AFTER an error */ idleAfterError: 25 * SEC,
  /** the must-read glow: "Got it" and X wait this long */ mustWait: 5 * SEC,
} as const;

// ---- the cards' words (titles name what he is trying to do; at most 3 steps, the app's real button names). Only promise what works
// (docs/V1_EDITING_LIST.md).
const card = (id: string, title: string, text: string, steps?: string[], actions?: CardAction[]): Card => ({ id, kind: "help", title, text, steps, actions });
const ASK_AI: CardAction = { label: "Ask the AI", do: "open-ai" };
export function helpCard(id: string, fact: { why?: string | null; need?: number; detail?: unknown; phone?: boolean } = {}): Card | null {
  switch (id.startsWith("off:") ? "off" : id) {
    case "export-empty": return card(id, "Trying to export?", "There is no animation in this project yet.", ["Type what you want in the AI box at the top.", "Press Animate on the plan.", "Then press Export."], [ASK_AI]);
    case "off": return fact.why ? card(id, "That button is off right now", `${fact.why.replace(/\.?$/, ".")}`) : null;
    case "fill-gap": return card(id, "Fill can't pour here", "That shape's outline has a gap, so the paint would run out.", ["Pick the Pencil.", "Close the gap in the outline.", "Fill again."], [{ label: "Pick the Pencil", do: "pencil" }]);
    case "fill-spills": return card(id, "Fill spilling out?", "The outline has a gap, so the paint runs out of the shape.", ["Pick the Pencil.", "Close the gap in the outline.", "Fill again."], [{ label: "Pick the Pencil", do: "pencil" }]);
    case "credits-short": return card(id, "Not enough credits for this", `You need ${Math.max(1, Math.ceil(fact.need ?? 1))} more credits. Drawing and Multi-Frame are always free.`, undefined, [{ label: "See my usage", do: "usage" }]);
    case "ai-cant": return card(id, "Want to change how it looks?", "The AI can't change looks after animating. Multi-Frame can, for free.", ["Turn on Multi-Frame.", "Change the thing on ONE frame.", "Press the blue button: it goes on every frame."], [{ label: "Show me", do: "show-mf", detail: fact.detail ?? {} }]);
    case "ai-failed": return card(id, "That didn't work", "No credits were used.", ["Try again, or say it a bit differently."], [ASK_AI]);
    case "mf-cant": return card(id, "Multi-Frame needs ONE change", "It couldn't tell which thing you mean.", ["Press Undo.", "Change just ONE thing on this frame.", "Then press the blue button."]);
    case "mf-wrong": return card(id, "Not the result you wanted?", "Multi-Frame copies exactly the change you made on one frame.", ["Change ONE thing only, on a frame where it is easy to see.", "Press the blue button again.", "One frame wrong after? Fix just that frame by hand."]);
    case "mf-suggest": return card(id, "Fixing frame by frame?", "Multi-Frame does every frame at once.", ["Turn on Multi-Frame.", "Change it on ONE frame.", "Press the blue button."], [{ label: "Turn on Multi-Frame", do: "mf-on" }]);
    case "phone-tools": return card(id, "Looking for your tools?", "Your tools are in Tools at the bottom.", ["Tap Tools.", "Pick the Pencil.", "Draw on the picture."], [{ label: "Open Tools", do: "tools-tab" }]);
    case "play-one": return card(id, "Nothing moves yet?", "There is only one picture, so there is nothing to play.", [fact.phone ? "Add a frame and draw the next pose." : "Press F7 for a new empty frame and draw the next pose.", "Or ask the AI to animate it."], [ASK_AI]);
    case "confirm-email": return card(id, "Confirm your email first", "The 6-number code is in your inbox.", ["Type the code in the box."], [{ label: "Type the code", do: "confirm-email" }]);
    default: return null;
  }
}
export const MUST: Record<(typeof MUST_READS)[number], Card> = {
  "gate-price": { id: "gate-price", kind: "must", title: "Nothing is made yet", text: "This is the plan and its price in credits. Nothing is made, and no credits are used, until you press Animate." },
  "two-ways": { id: "two-ways", kind: "must", title: "Nice, you made your animation!", text: "Change it or make it longer with the same AI. Or change it by hand with Multi-Frame: change one frame and it does every frame.",
    actions: [{ label: "Ask the AI", do: "open-ai" }, { label: "Try Multi-Frame", do: "mf-on" }] },
};
/** every help card id (the test checks each one's words) */
export const HELP_IDS = ["export-empty", "off:x", "fill-gap", "fill-spills", "credits-short", "ai-cant", "ai-failed", "mf-cant", "mf-wrong", "mf-suggest", "phone-tools", "play-one", "confirm-email"];
/** a card goes the moment he does its step 1 (the snap) */
const DONE_ON: Record<string, Note["kind"][]> = {
  "export-empty": ["ai-open", "ai-sent", "stroke"], "fill-gap": ["tool"], "fill-spills": ["tool"], "ai-cant": ["mf-on"], "ai-failed": ["ai-sent", "ai-open"],
  "mf-cant": ["undo"], "mf-wrong": ["mf-change-waiting"], "mf-suggest": ["mf-on"], "phone-tools": ["tool"], "play-one": ["frame-add", "ai-open"],
  "two-ways": ["mf-on", "ai-sent"], "lost": ["stroke", "ai-open", "ai-sent", "mf-on", "frame-add", "project-open"],
};

type Hits = Map<string, number[]>;
export class Brain {
  record: TeachRecord;
  private now: () => number;
  /** called when the record changed; urgent = a close or a must-read seen: saved at once (teach.ts) */
  onRecord: (r: TeachRecord, urgent: boolean) => void = () => {};
  private hits: Hits = new Map();
  private pending: { card: Card; at: number } | null = null;
  private current: { card: Card; at: number; place: Place | null } | null = null;
  private lastCardAt = -Infinity; private lostAt = -Infinity;
  private closes: number[] = [];
  private silent = false;
  private dotFor: string | null = null;            // the struggle the Help me dot stands for (its answer comes first)
  private cardsUp = new Set<string>();
  private lastDo: { kind: string; at: number } | null = null;
  private failAt = -Infinity; private lastActAt = -Infinity; private cantAt = -Infinity; private mfDoneAt = -Infinity; private landedAt = -Infinity;
  private watched = false; private plays = 0; private strokes = 0;
  private places: { place: Place; at: number }[] = [];
  private fixFrames: { frame: number; at: number }[] = [];
  private toolPicks: number[] = [];
  private log: string[] = [];                       // the last things he did (kinds only, never his words), for the state note
  private view: View | null = null;

  constructor(record: TeachRecord, now: () => number) { this.record = record; this.now = now; }

  private save(next: TeachRecord, urgent = false) { this.record = next; this.onRecord(next, urgent); }
  /** cards are on, and he has not said "enough" this visit */
  private cardsOn = () => this.record.cards === "on" && !this.silent;

  /** n times within ms (each sign's own count); true = it just reached n (the count starts again) */
  private sign(id: string, n: number, within: number): boolean {
    const t = this.now();
    const times = (this.hits.get(id) ?? []).filter((at) => t - at <= within); times.push(t);
    if (times.length < n) { this.hits.set(id, times); return false; }
    this.hits.delete(id); return true;
  }
  /** it worked: every count starts again (keep = the counts this success is part of) */
  private success(...keep: string[]) {
    for (const id of [...this.hits.keys()]) if (!keep.some((k) => id.startsWith(k))) this.hits.delete(id);
    this.places = []; this.dotFor = null;
    if (this.pending && !keep.some((k) => this.pending!.card.id.startsWith(k))) this.pending = null;
  }
  /** a struggle with a known cause: its card (or only the dot, when a card may not come) */
  private help(id: string, fact: Parameters<typeof helpCard>[1] = {}) {
    const c = helpCard(id, { ...fact, phone: this.view?.phone });
    if (!c) { this.dot(id); return; }
    const t = this.now();
    if (!this.cardsOn() || this.record.closed.includes(c.id) || t - this.lastCardAt < RULES.betweenCards || this.current?.card.kind === "must") { this.dot(c.id); return; }
    this.pending = { card: c, at: t };
  }
  /** a struggle the app can't name the cause of, or a card that may not come: a quiet dot on Help me */
  private dot(topic: string) { if (this.record.cards === "on") this.dotFor = topic; }

  /** what happened (a screen's note) */
  note(n: Note): void {
    const t = this.now();
    if (n.kind !== "card-up" && n.kind !== "card-down" && n.kind !== "place") { this.lastActAt = t; this.log = [...this.log.slice(-9), n.kind]; }
    this.keptCheck(t);
    if (this.current && DONE_ON[this.current.card.id]?.includes(n.kind)) this.current = null;   // the snap: he did step 1
    switch (n.kind) {
      case "place": {
        if (this.places.at(-1)?.place === n.place) return;
        this.places = [...this.places.filter((p) => t - p.at <= MIN), { place: n.place, at: t }].slice(-8);
        // going here and there: 4+ switches in a minute, back to the same screen a 3rd time, nothing worked in between (an explorer who
        // opens every page once is never this).
        // (Dec 4, 18:57, Arthur acted confused and "the app's not really doing anything... only a blue dot") this now becomes the
        // "Looking for something?" card with the next step for the screen he is on (tick()); closed once = never again
        if (this.places.length >= 5 && this.places.filter((p) => p.place === n.place).length >= 3) { this.places = []; this.dot("wander"); }
        return;
      }
      case "press": return;
      case "animate": this.success(); return;
      case "ai-open": case "ai-close": case "gate-change": case "frame-click": case "frame-add": case "mf-on": case "mf-change-waiting": case "mf-go": case "watched":
        if (n.kind === "watched") this.watched = true;
        return;
      case "ai-sent":
        // the same wish again right after "can't" or a failure: no second card; the dot (Help me gives the Multi-Frame steps)
        if (t - this.cantAt < 3 * MIN && this.sign("ai-again", 2, 3 * MIN)) { this.dot("ai-cant"); return; }
        this.failAt = -Infinity; this.success("ai-again"); return;
      case "ai-cant": this.cantAt = t; this.help("ai-cant", { detail: n.fromFrame != null && n.toFrame != null ? { fromFrame: n.fromFrame, toFrame: n.toFrame } : {} }); return;
      case "ai-failed": this.failAt = t; return;
      case "credits-short": this.help("credits-short", { need: n.need }); return;
      case "confirm-email": this.help("confirm-email"); return;
      case "landed": this.landedAt = t; this.watched = false; this.success(); return;
      case "played":
        if (n.frames > 0 && n.frames <= 1) { if (this.sign("play-one", 2, MIN)) this.help("play-one"); return; }
        this.plays += 1; this.success(); return;
      // a dead end that says so on the screen itself: the first time the screen speaks; trying again = the card
      case "export-open": if (n.empty) this.help("export-empty"); else this.success(); return;   // (Dec 4, 18:57, Arthur: export with no video = help at once)
      case "project-open": this.success(); return;
      case "tool":
        this.hits.delete("tap-no-tool");
        // 6 tools picked in 20 s and not one line drawn: looking for something (cause unknown: the dot)
        this.toolPicks = [...this.toolPicks.filter((at) => t - at <= 20 * SEC), t];
        if (this.toolPicks.length >= 6) { this.toolPicks = []; this.dot("find"); }
        return;
      case "stroke": case "erase": case "fill": this.toolPicks = []; this.strokes += 1; this.lastDo = { kind: n.kind, at: t }; return;
      case "drawn": {
        // the same fix by hand on 6 frames of the AI's animation in 3 minutes (Multi-Frame does that in one go)
        if (!n.onAi || n.multiFrame !== "off") { this.fixFrames = []; return; }
        this.fixFrames = [...this.fixFrames.filter((f) => t - f.at <= 3 * MIN && f.frame !== n.frame), { frame: n.frame, at: t }];
        if (this.fixFrames.length >= 6) { this.fixFrames = []; this.help("mf-suggest"); }
        return;
      }
      case "undo": {
        const did = this.lastDo && t - this.lastDo.at <= 8 * SEC ? this.lastDo.kind : null;
        this.lastDo = null;
        if (t - this.mfDoneAt <= MIN) { this.mfDoneAt = -Infinity; if (this.sign("mf-undo", 2, 3 * MIN)) this.help("mf-wrong"); return; }
        if (did === "fill") { if (this.sign("fill-undo", 3, 90 * SEC)) this.help("fill-spills"); return; }
        if (did && this.sign(`undo-${did}`, 3, MIN)) this.dot("undo");
        return;
      }
      case "fill-leaked": this.lastDo = null; if (this.sign("fill-leak", 2, MIN)) this.help("fill-gap"); return;
      case "pressed-off": if (this.sign(`off:${n.key}`, 2, 10 * SEC)) { if (n.why) this.help(`off:${n.key}`, { why: n.why }); else this.dot("off"); } return;
      case "canvas-tap-no-tool": if (this.sign("tap-no-tool", 3, 30 * SEC)) this.help("phone-tools"); return;
      case "menu-closed": if (!n.chose && this.sign(`menu:${n.key}`, 3, 40 * SEC)) this.dot("find"); return;
      case "dead-clicks": this.dot("find"); return;
      case "mf-done": this.mfDoneAt = t; this.success("mf-undo"); return;
      case "mf-cant": if (this.sign("mf-cant", 2, 3 * MIN)) this.help("mf-cant"); return;
      case "card-up": this.cardsUp.add(n.id); return;
      case "card-down": this.cardsUp.delete(n.id); return;
      case "help-opened": this.dotFor = null; return;
      case "closed": this.closed(n.id, n.how); return;
    }
  }

  /** a line, fill or rub-out that stayed 10 s (no Undo) worked: a success for drawing. (Not for Multi-Frame: each of its tries starts
   *  with such a change on one frame, so its own counts stay; found in Chrome, Dec 4.) */
  private keptCheck(t: number) { if (this.lastDo && t - this.lastDo.at > RULES.kept) { this.lastDo = null; this.success("mf-"); } }

  private closed(id: string, how: Extract<Note, { kind: "closed" }>["how"]) {
    if (this.current?.card.id !== id) return;
    const c = this.current.card, t = this.now(); this.current = null;
    if (c.kind === "must") return;   // (seen was saved before it showed)
    const r = this.record;
    if (how === "left") {
      // left alone, never touched: it may come one more time ever, then it counts as closed
      const left = { ...r.left, [id]: (r.left[id] ?? 0) + 1 };
      this.save({ ...r, left, closed: left[id] >= 2 && !r.closed.includes(id) ? [...r.closed, id] : r.closed }, true); return;
    }
    const closed = r.closed.includes(id) ? r.closed : [...r.closed, id];
    if (how === "action") { this.save({ ...r, closed, streak: 0 }, true); return; }
    this.closes = [...this.closes.filter((at) => t - at <= RULES.silentWindow), t];
    if (this.closes.length >= RULES.silentCloses) this.silent = true;   // he is telling us he doesn't want it
    const streak = r.streak + 1;
    this.save({ ...r, closed, streak, cards: streak >= RULES.offStreak ? "off" : r.cards }, true);
  }

  /** is he free to read a card? (never while he writes, plays, drags, a menu or another card is up) */
  private free(v: View) { return !v.busy && !v.writing && !v.playing && !(v.aiMaking && v.aiOpen) && this.cardsUp.size === 0; }

  /** The card to show now, or null. HelpCard calls it about once a second; time alone never makes a card
   *  (except "no action at all, right after an error"). */
  tick(v: View): Card | null {
    const t = this.now(); this.view = v;
    this.keptCheck(t);
    if (this.current && this.current.place !== v.place) this.current = null;   // (he went to another screen: the card stays behind, nothing counted)
    // (a card with a known cause takes the place of the general "Looking for something?" card)
    if (this.current?.card.id === "lost" && this.pending) this.current = null;
    const cur = this.current;
    if (cur) {
      if (cur.card.kind === "must") {
        if (cur.card.id === "gate-price" && !v.planCard) this.current = null;   // (the plan card is gone: he pressed Animate or changed it)
        else return cur.card;
      } else if (t - cur.at >= RULES.leaveAfter) this.note({ kind: "closed", id: cur.card.id, how: "left" });
      else return cur.card;
    }
    // the two must-reads: once per account, saved as seen BEFORE they show
    if (this.cardsOn() && this.cardsUp.size === 0 && !v.writing && !v.busy) {
      const unseen = (id: (typeof MUST_READS)[number]) => !this.record.seen.includes(id);
      const ed = v.place === "editor";
      // the two ways: after the first animation, once he watched it (a looping clip never ends: 10 s of play counts), or 20 s after it landed
      const twoWays = ed && v.hasAnimation && !v.aiOpen && !v.multiFrame && !v.aiMaking && (this.watched || (this.landedAt > -Infinity && t - this.landedAt >= 20 * SEC));
      const id = v.planCard && unseen("gate-price") ? "gate-price" : twoWays && unseen("two-ways") ? "two-ways" : null;
      if (id) { this.save({ ...this.record, seen: [...this.record.seen, id] }, true); this.current = { card: MUST[id], at: t, place: v.place }; return MUST[id]; }
    }
    // the one place time counts: nothing at all for 25 s right after "That didn't work"
    if (this.failAt > -Infinity && t - this.failAt >= RULES.idleAfterError) {
      const idle = this.lastActAt <= this.failAt; this.failAt = -Infinity;
      if (idle) this.help("ai-failed");
    }
    // (Dec 4, 18:57) going here and there, or hunting through the tools: the "Looking for something?" card, with Help me's own next
    // step for the screen he is on. The usual limits hold: one card per 3 minutes, closed once = never again, not while he is busy.
    if (!this.pending && !this.current && (this.dotFor === "wander" || this.dotFor === "find") && this.cardsOn() && !this.record.closed.includes("lost") && t - this.lastCardAt >= RULES.betweenCards && t - this.lostAt >= RULES.betweenCards) {
      const a = this.answer(v); this.pending = { card: { id: "lost", kind: "help", title: "Looking for something?", text: `${a.title}: ${a.text}`, steps: a.steps, actions: a.actions?.length ? a.actions : [ASK_AI] }, at: t };
    }
    const p = this.pending;
    if (!p) return null;
    if (t - p.at > RULES.waitFree) { this.pending = null; this.dot(p.card.id); return null; }
    if (!this.free(v) || !this.cardsOn()) return null;
    this.pending = null; if (p.card.id === "lost") this.lostAt = t; else this.lastCardAt = t; this.dotFor = null;
    this.current = { card: p.card, at: t, place: v.place };
    return p.card;
  }

  /** the card up now (HelpCard keeps the 5-s count of a must-read itself) */
  showing = () => this.current?.card ?? null;
  /** a quiet dot on Help me: a struggle with no card (cause unknown, or its card was closed); never when cards are off */
  hasDot = () => this.record.cards === "on" && this.dotFor !== null;

  /** Help me: the next step for where he is, at once. A struggle he is in comes first. */
  answer(v: View): Answer {
    const fromCard = (c: Card, showMe?: string): Answer => ({ title: c.title, text: c.text, steps: c.steps, actions: c.actions, showMe });
    const topic = this.dotFor ?? this.current?.card.id ?? null;
    if (topic === "ai-cant" || topic === "mf-suggest") return fromCard(helpCard("ai-cant")!, "mf-toggle");
    const c = topic ? helpCard(topic, { phone: v.phone }) : null;
    if (c) return fromCard(c);
    if (topic === "find" || topic === "undo" || topic === "wander") {
      // (looking for something: say what is where)
      if (v.place === "editor") return { title: "Where things are", text: "Tools are on the left (Pencil, Eraser, Fill…). Each frame is one picture in the timeline at the bottom.", steps: ["Ask the AI at the top to make or change the animation.", "Multi-Frame (left) changes a thing on every frame at once.", "Type your question below if you're looking for something else."], showMe: "ai-field" };
    }
    if (v.planCard) return { ...fromCard(MUST["gate-price"]), title: "Your plan is ready", showMe: "plan-card" };
    if (v.aiOpen) return { title: "Tell the AI what happens", text: "Say what happens, like 'a robot does a funny dance, then bows'.", steps: ["Type it in the message box.", "Press Enter.", "Check the plan and its price, then press Animate."], showMe: "ai-box" };
    switch (v.place) {
      case "home": return v.projects > 0
        ? { title: "Keep going, or start something new", text: "Your animations are saved here.", steps: ["Click one under Pick up where you left off, or Open Project for all of them.", "Or type a new idea in the box and press Animate."], showMe: "recent" }
        : { title: "Make your first animation", text: "Type what you want to see in the box, then press Animate. Nothing is made until you say yes.", steps: ["Type it, like 'a stick figure does a backflip'.", "Press Animate: you see a plan and its price first.", "Or press New project to draw it yourself."], showMe: "home-box" };
      case "dashboard": return { title: "Your credits", text: "The AI uses credits. Drawing by hand, Multi-Frame and exporting are always free.", steps: ["The circle shows what's left.", "Plans gives more credits each month."], showMe: "credits" };
      case "plans": return { title: "Plans", text: "Credits refill every month. A bigger plan gives more each month.", steps: ["To animate, go Home."] };
      case "settings": return { title: "Settings", text: "This page is your account and how the app looks. Everything saves by itself.", steps: ["To animate, go Home."] };
      case "export": return { title: "Export", text: "Pick how you want it: Video (MP4), GIF or Pictures. Exporting is free.", steps: ["Choose the format.", "Press Export.", "Save the file."] };
      case "editor": {
        if (v.multiFrame) return v.mfWaiting
          ? { title: "Multi-Frame: step 2", text: "Your change is made. Now put it on the other frames.", steps: ["Check the blue box is on your thing (drag it if not).", "Press the blue button.", "Slide through the frames to check."], showMe: "mf-go" }
          : { title: "Multi-Frame: step 1", text: "Change ONE thing on ONE frame first, with any tool.", steps: ["Fill it, rub it out or draw on it.", "Then press the blue button in the Multi-Frame panel.", "It does the same change on every frame."], showMe: "mf-panel" };
        if (!v.hasAnimation) return (this.strokes > 0 || v.frames > 1) && !v.phone
          ? { title: "Next picture", text: "Each frame is one picture.", steps: ["Press F7 for a new empty frame.", "Draw the next pose on it.", "Press Play to watch."], showMe: "timeline" }
          : { title: "Start your animation", text: "Make it with the AI, or draw it yourself.", steps: ["Tell the AI what happens, in the box at the top.", "Or pick the Pencil on the left and draw."], showMe: v.phone ? "tools-tab" : "ai-field", actions: [ASK_AI] };
        if (this.plays === 0) return { title: "Watch it", text: "Press Play to watch your animation. Space works too.", showMe: "play" };
        return { ...fromCard(MUST["two-ways"]), title: "Change it or make it longer", showMe: "ai-field" };
      }
    }
    return { title: "Need a hand?", text: "Go Home to start an animation, or type your question below." };
  }

  /** the short note of the app's state sent with a typed Help me question: no personal data, never his words to the AI */
  stateNote(v: View): string {
    const where = v.place === "editor" ? `the editor (${v.hasAnimation ? "an animation the AI made" : "a project without an AI animation"}, ${v.frames} frames, tool: ${v.tool || "none"})` : `the ${v.place} screen`;
    const parts = [`On ${v.phone ? "a phone" : "a computer"}, in ${where}.`];
    if (v.multiFrame) parts.push(`Multi-Frame is on, step ${v.mfWaiting ? "2 (a change is made, the blue button puts it on every frame)" : "1 (change one thing on one frame first)"}.`);
    if (v.aiOpen) parts.push(v.planCard ? "The AI window is open with a plan and its price, waiting for Animate." : "The AI window is open.");
    if (v.aiMaking) parts.push("The AI is making an animation.");
    const topic = this.dotFor ?? this.current?.card.id;
    const c = topic ? helpCard(topic) : null;
    if (c) parts.push(`He may be stuck on: ${c.title} (${c.text})`);
    if (this.log.length) parts.push(`Last things he did: ${this.log.join(", ")}.`);
    return parts.join(" ").slice(0, 700);
  }

  /** (development only) show this card next, to check how it looks */
  force(c: Card) { this.pending = { card: c, at: this.now() }; this.lastCardAt = -Infinity; }
}
