"use client";

// (Nov 29, Arthur: "the app always guides them... once the app is 100% done teaching them about the place... they never see it
// again... unless a new account or redo it all in settings... a person that doesn't want a tutorial... 30% less education...
// even where the user could potentially get confused, the app still teaches them... if I've been using Diamond Animator for a
// year, I want to hide it. No more guidance.") HOW MUCH THE APP GUIDES, per account, and which lessons were already given.
//   full = every lesson once (the start) and every stuck moment
//   less = he said he doesn't want the tour: no tour lessons, but a stuck moment (the AI can't do what he asked) still teaches
//   off  = no Workflow button and no lessons at all (Settings brings it back)
// ONE teacher: every lesson is shown in the Workflow row over the canvas (FlowStrip.tsx), one at a time.
import { readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";

export type GuidanceLevel = "full" | "less" | "off";
type Guidance = { schema: "guidance/v1"; level: GuidanceLevel; seen: string[] };
const KEY = "guidance";
const fresh = (): Guidance => ({ schema: "guidance/v1", level: "full", seen: [] });

let now: Guidance = fresh();
let revision = 0;
let loadedFor: string | null = null;
const listeners = new Set<() => void>();
const tell = () => { for (const listener of listeners) listener(); };

export const guidance = () => now;
export function subscribeGuidance(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** read this account's guidance once (a new account = full guidance, nothing seen) */
export async function loadGuidance(accountId: string | null) {
  if (!accountId || loadedFor === accountId) return;
  loadedFor = accountId;
  try {
    const record = await readAccountJson<Guidance>("preferences", KEY);
    const value = record?.value;
    now = value && value.schema === "guidance/v1" ? { schema: "guidance/v1", level: value.level === "less" || value.level === "off" ? value.level : "full", seen: Array.isArray(value.seen) ? value.seen.filter((s) => typeof s === "string").slice(0, 200) : [] } : fresh();
    revision = record?.revision ?? 0;
  } catch { now = fresh(); }
  tell();
}

async function save(next: Guidance) {
  now = next; tell();
  try { const record = await writeAccountJson<Guidance>("preferences", KEY, next, revision); revision = (record as { revision?: number } | null)?.revision ?? revision + 1; }
  catch {
    // (someone else wrote it meanwhile: read it again and write once more)
    try { const record = await readAccountJson<Guidance>("preferences", KEY); revision = record?.revision ?? 0; const r2 = await writeAccountJson<Guidance>("preferences", KEY, next, revision); revision = (r2 as { revision?: number } | null)?.revision ?? revision + 1; } catch { /* kept for this visit only */ }
  }
}

export const setGuidanceLevel = (level: GuidanceLevel) => save({ ...now, level });
export const markLessonSeen = (id: string) => (now.seen.includes(id) ? Promise.resolve() : save({ ...now, seen: [...now.seen, id] }));
/** (Settings: "Start guided tour") everything is taught again, from the start */
export const resetGuidance = () => save(fresh());

export type Lesson = {
  id: string;
  /** what to do, in one or two plain sentences */
  text: string;
  /** the Workflow step it is about (lit); none = a tip about the page itself */
  step?: 1 | 2 | 3 | 4;
  /** the button that does it for him */
  action?: { label: string; event: string; detail?: unknown };
  /** a STUCK moment (he asked for something the AI can't do): taught on "less" too, and taught again when it happens twice */
  stuck?: boolean;
};
export const LESSON_EVENT = "diamond:lesson";
// (Nov 29) the editor's teacher (the Workflow row) is on the page: it shows the lessons; elsewhere QuickTip shows them
let editorTeacher = 0;
export const editorTeacherHere = () => editorTeacher > 0;
export const holdEditorTeacher = () => { editorTeacher += 1; return () => { editorTeacher -= 1; }; };
/** the app sees a moment to teach: the Workflow row decides whether it is shown (level, seen, another lesson up) */
export function teach(lesson: Lesson) { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Lesson>(LESSON_EVENT, { detail: lesson })); }

/** should this lesson be shown now? (repeat = he hit the same stuck moment again in this visit) */
export function lessonWanted(lesson: Lesson, repeat: boolean): boolean {
  if (now.level === "off") return false;
  if (now.level === "less" && !lesson.stuck) return false;
  if (!now.seen.includes(lesson.id)) return true;
  return Boolean(lesson.stuck && repeat);
}
