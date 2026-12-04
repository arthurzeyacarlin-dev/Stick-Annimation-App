// (Dec 4, Arthur: help on demand "almost like an AI") HELP ME'S QUESTION BOX: the plain part (tested in brain.test.ts).
// A typed question goes to the app's existing cheap Help assistant (gpt-5.6-luna, no web search) together with a short note of
// what is on his screen (brain.stateNote: no personal data, never his words to the AI Animator). Free up to 20 a day; it never
// uses credits. The route: app/api/help-me/route.ts.

export const HELP_ASK = { perDay: 20, questionChars: 400, noteChars: 700 } as const;

/** the one message the assistant gets: his question, what his screen shows, and how to answer */
export function helpMessage(question: string, screen: string): string {
  const q = question.replace(/\s+/g, " ").trim().slice(0, HELP_ASK.questionChars);
  const s = screen.replace(/\s+/g, " ").trim().slice(0, HELP_ASK.noteChars);
  return `${q}\n\n(What the app's screen shows right now: ${s})\n(Answer in at most 3 short numbered steps, with the app's real button names, for what is on that screen. `
    + `Only name buttons and menus that appear in the supplied knowledge or in this screen note; never invent a button, menu, step or feature. `
    + `If the app can't do it, or you don't know, say so in one line and suggest "Talk to a person" in Help me.)`;
}

/** free questions left today for this account (a plain count per day, kept by the server) */
export class DailyCount {
  private days = new Map<string, { day: string; n: number }>();
  private limit: number;
  private today: () => string;
  constructor(limit: number = HELP_ASK.perDay, today: () => string = () => new Date().toISOString().slice(0, 10)) { this.limit = limit; this.today = today; }
  left(owner: string) { const d = this.days.get(owner); return d && d.day === this.today() ? Math.max(0, this.limit - d.n) : this.limit; }
  /** take one; false = none left today */
  take(owner: string) {
    const day = this.today(), d = this.days.get(owner);
    const n = d && d.day === day ? d.n : 0;
    if (n >= this.limit) return false;
    if (this.days.size > 5000 && !d) for (const [k, v] of this.days) if (v.day !== day) this.days.delete(k);
    this.days.set(owner, { day, n: n + 1 }); return true;
  }
  /** a question that got no answer (it failed) is given back */
  giveBack(owner: string) { const d = this.days.get(owner); if (d && d.n > 0) d.n -= 1; }
}
