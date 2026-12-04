"use client";

// (Dec 4) THE TEACHING RECORD AND THE ONE WAY SCREENS TALK TO THE BRAIN (brain.ts). Kept on the account (preferences key "teach",
// schema teach/v2), so a phone and a computer know the same things. Nothing here changes sign-up or account code:
//  - no record + no projects  = a NEW account: the two must-reads will come
//  - no record + projects     = an OLDER account: the must-reads count as seen; help cards only on a real struggle
//  - a close or a must-read seen is saved AT ONCE, on the account and in this browser (a reload can never lose it)
// Screens only SAY what happened: brainSay({ kind: "played", frames }). A note never changes the screen.
import { readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";
import { Brain, mergeRecords, readRecord, showAgain, startRecord, type Level, type Note, type TeachRecord } from "./brain.ts";
import { readTutorial, startTutorial, Tutorial, type TutorialRecord } from "./tutorial.ts";

export type { Level as TeachLevel, Note as BrainNote } from "./brain.ts";
export const BRAIN_EVENT = "diamond:brain";
const KEY = "teach";

/** tell the brain what just happened (safe to call anywhere, any time; a note before the brain is ready waits for it) */
export function brainSay(note: Note) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<Note>(BRAIN_EVENT, { detail: note }));
}

let brain: Brain | null = null;
let loadedFor: string | null = null;
let revision = 0;
let early: Note[] = [];
const listeners = new Set<() => void>();
// (Dec 4, 20:31: a note sent while a screen was reacting to a change made it react again, forever - "Maximum call stack size exceeded"
// in the editor) screens hear about a change right after the current work, once, never inside it
let telling = false;
const tell = () => { if (telling) return; telling = true; queueMicrotask(() => { telling = false; for (const listener of listeners) listener(); }); };
export const subscribeTeach = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** the brain for this page (null until the account's record is read) */
export const currentBrain = () => brain;
// (Dec 4, 20:20) THE GUIDED TUTORIAL (tutorial.ts): its own record on the account (preferences key "tutorial"), written at once on every
// step, so a reload, another tab or the phone continues at the same step. A new account (no projects, no tutorial record) gets it.
let tutorial: Tutorial | null = null;
let tutorialRevision = 0;
export const currentTutorial = () => tutorial;
const TUTORIAL_KEY = "tutorial";
const tutorialLocal = () => (loadedFor ? `da-tutorial:${loadedFor}` : null);
let tutorialSaving: Promise<void> = Promise.resolve();
function saveTutorial(next: TutorialRecord) {
  const k = tutorialLocal(); if (k) { try { window.localStorage.setItem(k, JSON.stringify(next)); } catch { /* the account copy only */ } }
  tutorialSaving = tutorialSaving.then(async () => {
    try { const r = await writeAccountJson<TutorialRecord>("preferences", TUTORIAL_KEY, next, tutorialRevision); tutorialRevision = (r as { revision?: number } | null)?.revision ?? tutorialRevision + 1; }
    catch {
      try { const r = await readAccountJson<unknown>("preferences", TUTORIAL_KEY); tutorialRevision = r?.revision ?? 0;
        const r2 = await writeAccountJson<TutorialRecord>("preferences", TUTORIAL_KEY, tutorial?.record ?? next, tutorialRevision); tutorialRevision = (r2 as { revision?: number } | null)?.revision ?? tutorialRevision + 1; }
      catch { /* kept in this browser; read back on the next visit */ }
    }
  });
}
/** the tutorial's buttons (Tutorial.tsx) */
export function tutorialDo(what: "start" | "leave" | "close" | "next" | "skip" | "done") {
  if (!tutorial) return;
  if (what === "start") tutorial.start(); else if (what === "leave") tutorial.leave(); else if (what === "close") tutorial.close();
  else tutorial.press(what);
  tell();
}
export function tutorialContinue(hasAnimation: boolean) { if (tutorial) { tutorial.continue(hasAnimation); tell(); } }
if (typeof window !== "undefined" && process.env.NODE_ENV === "development") { const w = window as Window & { __diamondTutorialNew?: () => void; __diamondTutorialStep?: (step: string) => void }; w.__diamondTutorialNew = () => { tutorial?.reset(Date.now()); tell(); }; w.__diamondTutorialStep = (step) => { if (tutorial) { tutorial.record = { ...tutorial.record, state: "active", step: step as TutorialRecord["step"] }; tutorial.onRecord(tutorial.record); tell(); } }; }
/** Settings → Help → Start the tutorial */
export function tutorialRestart() { if (tutorial) { tutorial.restart(Date.now()); tell(); } }
/** help cards on or off (Settings) */
export const teachLevel = (): Level => brain?.record.cards ?? "on";

// this browser's own copy of a change NOT yet on the account (a close made a moment before a reload is never lost). It is
// removed once the account has it, so an old copy on another device can never undo a later choice.
const localKey = () => (loadedFor ? `da-teach:${loadedFor}` : null);
const keepLocal = (r: TeachRecord) => { const k = localKey(); if (!k) return; try { window.localStorage.setItem(k, JSON.stringify(r)); } catch { /* private mode: the account copy only */ } };
const doneLocal = (r: TeachRecord) => { const k = localKey(); if (!k) return; try { if (window.localStorage.getItem(k) === JSON.stringify(r)) window.localStorage.removeItem(k); } catch { /* nothing kept */ } };
const readLocal = (): TeachRecord | null => { const k = localKey(); if (!k) return null; try { return readRecord(JSON.parse(window.localStorage.getItem(k) ?? "null")); } catch { return null; } };

let saveTimer = 0;
let saving: Promise<void> = Promise.resolve();
async function write(next: TeachRecord) {
  try { const r = await writeAccountJson<TeachRecord>("preferences", KEY, next, revision); revision = (r as { revision?: number } | null)?.revision ?? revision + 1; doneLocal(next); }
  catch {
    // (someone else wrote it meanwhile, another tab or device: read it again, keep everything seen or closed on both, write once more)
    try {
      const r = await readAccountJson<unknown>("preferences", KEY); revision = r?.revision ?? 0;
      const there = readRecord(r?.value);
      const merged = there ? mergeRecords(next, there) : next;
      if (brain) brain.record = mergeRecords(brain.record, merged);
      const r2 = await writeAccountJson<TeachRecord>("preferences", KEY, merged, revision); revision = (r2 as { revision?: number } | null)?.revision ?? revision + 1; doneLocal(next);
    } catch { /* kept in this browser (keepLocal) and merged in on the next visit */ }
  }
}
/** save: a close or a must-read seen at once, anything else a moment later */
const save = (next: TeachRecord, urgent: boolean) => {
  if (typeof window === "undefined") return;
  keepLocal(next);
  window.clearTimeout(saveTimer);
  if (urgent) { saving = saving.then(() => write(next)); return; }
  saveTimer = window.setTimeout(() => { saving = saving.then(() => write(next)); }, 800);
};

let listening = false;
function listen() {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener(BRAIN_EVENT, (event) => {
    const note = (event as CustomEvent<Note>).detail; if (!note?.kind) return;
    if (brain) { tutorial?.note(note); brain.note(note); tell(); } else if (early.length < 50) early.push(note);
  });
}
listen();

// (a plain read of the list: nothing in the saving code runs; unknown = treat as older, never must-reads for someone who has work)
async function projectCount(accountId: string): Promise<number> {
  try {
    const r = await fetch("/api/account/projects", { headers: { "X-Account-Owner": accountId }, cache: "no-store" });
    const body = r.ok ? await r.json() as { projects?: unknown } : null;
    return Array.isArray(body?.projects) ? body.projects.length : 1;
  } catch { return 1; }
}
async function loadTutorial(accountId: string) {
  let rec: TutorialRecord | null = null;
  try { const saved = await readAccountJson<unknown>("preferences", TUTORIAL_KEY); tutorialRevision = saved?.revision ?? 0; rec = readTutorial(saved?.value); } catch { /* none yet */ }
  const k = tutorialLocal(); let local: TutorialRecord | null = null; if (k) { try { local = readTutorial(JSON.parse(window.localStorage.getItem(k) ?? "null")); } catch { /* none */ } }
  if (!rec) rec = local ?? startTutorial({ hadRecord: false, projects: await projectCount(accountId), now: Date.now() });
  tutorial = new Tutorial(rec);
  tutorial.onRecord = (next) => {
    saveTutorial(next);
    // (the two must-reads ARE tutorial steps 2 and 5: never taught twice)
    const n = tutorial?.number ?? 0, want = [...(n >= 3 || next.state === "done" && next.step === "end" ? ["gate-price"] : []), ...(n >= 6 || next.step === "end" ? ["two-ways"] : [])];
    if (brain && next.state !== "new" && want.some((id) => !brain!.record.seen.includes(id))) { brain.record = { ...brain.record, seen: [...new Set([...brain.record.seen, ...want])] }; save(brain.record, true); }
    tell();
  };
  if (!local || JSON.stringify(local) !== JSON.stringify(rec)) saveTutorial(rec);
}

/** read this account's record once per page (a new account gets one made) */
export async function loadTeach(accountId: string | null) {
  listen();
  if (!accountId || loadedFor === accountId) return;
  loadedFor = accountId;
  let record: TeachRecord | null = null;
  try {
    const saved = await readAccountJson<unknown>("preferences", KEY);
    revision = saved?.revision ?? 0;
    record = readRecord(saved?.value);
    if (!record) {
      // first visit with this teaching: new or older account? ("Off" chosen before is kept)
      let oldLevel: string | null = null, projects = 0;
      try { const g = await readAccountJson<{ level?: string }>("preferences", "guidance"); oldLevel = g?.value?.level ?? null; } catch { /* none */ }
      projects = await projectCount(accountId);
      record = startRecord({ projects, oldLevel, now: Date.now() });
    }
    const local = readLocal();
    const merged = local ? mergeRecords(record, local) : record;
    if (JSON.stringify(merged) !== JSON.stringify(saved?.value)) saving = saving.then(() => write(merged));
    record = merged;
  } catch { record = { ...startRecord({ projects: 1, now: Date.now() }), ...(readLocal() ?? {}) }; }   // (could not read: quiet, nothing saved)
  await loadTutorial(accountId);
  brain = new Brain(record, () => Date.now());
  brain.quiet = () => Boolean(tutorial && (tutorial.active || tutorial.welcome));
  brain.onRecord = (next, urgent) => { save(next, urgent); tell(); };
  for (const note of early) { tutorial?.note(note); brain.note(note); }
  early = [];
  tell();
}

/** Settings → Help: help cards on / off */
export function setTeachLevel(level: Level) {
  if (!brain) return;
  brain.record = { ...brain.record, cards: level, streak: 0 }; save(brain.record, true); tell();
}
/** Settings → Help → "Show the first cards again": the two must-reads and every closed card may come again */
export function showFirstCardsAgain() {
  if (!brain) return;
  brain.record = showAgain(brain.record, Date.now()); save(brain.record, true); tell();
}
