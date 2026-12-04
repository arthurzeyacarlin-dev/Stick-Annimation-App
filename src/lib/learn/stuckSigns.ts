// (Nov 29) THE STUCK SIGNS: what he did -> a lesson, or null. The pure part of the stuck watcher (stuckWatch.ts explains it).
import type { Lesson } from "./guidance";

export type Clock = () => number;
export type Sign = { lesson: Lesson; at: number };

/** The pure part: what he did -> a lesson, or null. (No window, no timers: tested on its own.) */
export class StuckSigns {
  private frames: { frame: number; at: number }[] = [];
  private fills: number[] = [];   // when a Fill was taken back right after it was poured
  private lastFillAt = -Infinity;
  private presses = new Map<string, number[]>();
  private lastActionAt: number;
  private clock: Clock;
  constructor(clock: Clock) { this.clock = clock; this.lastActionAt = clock(); }

  /** a finished drawing action in the editor (stroke, eraser, fill, ...) */
  action(kind: string): Sign | null {
    const now = this.clock(); this.lastActionAt = now;
    if (kind === "fill") this.lastFillAt = now;
    return null;
  }
  /** a drawing was kept on this frame (onAi = on the AI's animation; multiFrame = "on" | "off" | "na") */
  drawnOn(frame: number, onAi: boolean, multiFrame: string | undefined): Sign | null {
    const now = this.clock();
    if (!onAi || multiFrame !== "off") { this.frames = []; return null; }
    this.frames = this.frames.filter((f) => now - f.at <= 180_000 && f.frame !== frame);
    this.frames.push({ frame, at: now });
    if (this.frames.length < 6) return null;   // (Dec 4, Arthur: it thought he was struggling when he wasn't: fixing a few frames one by one is normal, six is a pattern)
    this.frames = [];
    return { at: now, lesson: { id: "stuck-same-fix-many-frames", step: 2, stuck: true,
      text: "Fixing the same thing on frame after frame? Turn on Multi-Frame: change it on one frame and it's done on every frame.",
      action: { label: "Turn on Multi-Frame", event: "diamond:multi-frame-toggle" } } };
  }
  /** the app's Undo was used */
  undo(): Sign | null {
    const now = this.clock();
    if (now - this.lastFillAt > 8_000) return null;   // (only a Fill taken back right away)
    this.lastFillAt = -Infinity;
    this.fills = this.fills.filter((t) => now - t <= 90_000); this.fills.push(now);
    if (this.fills.length < 3) return null;   // (Dec 4: trying two colours is not being stuck)
    this.fills = [];
    return { at: now, lesson: { id: "stuck-fill-spills", stuck: true,
      text: "Fill spilling out? It runs out through any gap in the outline. Close the gap with the Pencil first, or turn Tolerance down in Fill's settings." } };
  }
  private leaks: number[] = [];
  /** a Fill did nothing: the shape's outline has a gap, so the paint would have run out over the whole page */
  fillLeaked(): Sign | null {
    const now = this.clock();
    this.leaks = this.leaks.filter((t) => now - t <= 60_000); this.leaks.push(now);
    if (this.leaks.length < 2) return null;
    this.leaks = [];
    return { at: now, lesson: { id: "stuck-fill-gap", stuck: true,
      text: "Fill doing nothing? The shape's outline has a gap, so the paint would run out over the whole page. Close the gap with the Pencil, then fill." } };
  }
  /** he pressed something that is off; why = what the button itself says about it */
  pressedOff(key: string, why: string): Sign | null {
    const now = this.clock();
    const times = (this.presses.get(key) ?? []).filter((t) => now - t <= 6_000); times.push(now); this.presses.set(key, times);
    if (times.length < 3) return null;   // (Dec 4: one double-click is no struggle)
    this.presses.delete(key);
    return { at: now, lesson: { id: `stuck-off-${key}`, stuck: true, text: `That button is off right now: ${why.replace(/\.?$/, ".")}` } };
  }
  /** an empty editor and he is looking around (moving the pointer) without doing anything */
  lookingAround(emptyEditor: boolean, pointerMovedRecently: boolean): Sign | null {
    const now = this.clock();
    if (!emptyEditor || !pointerMovedRecently || now - this.lastActionAt < 90_000) return null;   // (Dec 4: thinking about what to draw is not being stuck)
    this.lastActionAt = now;   // (asked once; again only after another long look around)
    return { at: now, lesson: { id: "stuck-where-to-start", step: 1, stuck: true,
      text: "Not sure where to start? Press Animate with AI and type what should happen, or pick the Pencil on the left and draw." } };
  }
}

/** why a control is off, in its own words (its title or a data-why), or null when it says nothing more than its name */
export function offReason(el: Element): string | null {
  const why = el.getAttribute("data-why") ?? el.getAttribute("title") ?? "";
  const name = (el.getAttribute("aria-label") ?? el.textContent ?? "").trim().toLowerCase();
  const text = why.trim();
  if (text.length < 8 || text.toLowerCase() === name) return null;
  return text;
}

