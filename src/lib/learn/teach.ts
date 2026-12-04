"use client";

// (Dec 4) THE TEACHING RECORD AND THE ONE WAY SCREENS TALK TO THE BRAIN (brain.ts). Kept on the account (preferences key "teach",
// schema teach/v2), so a phone and a computer know the same things. Nothing here changes sign-up or account code:
//  - no record + no projects  = a NEW account: the two must-reads will come
//  - no record + projects     = an OLDER account: the must-reads count as seen; help cards only on a real struggle
//  - a close or a must-read seen is saved AT ONCE, on the account and in this browser (a reload can never lose it)
// Screens only SAY what happened: brainSay({ kind: "played", frames }). A note never changes the screen.
import { readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";
import { Brain, mergeRecords, readRecord, showAgain, startRecord, type Level, type Note, type TeachRecord } from "./brain.ts";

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
const tell = () => { for (const listener of listeners) listener(); };
export const subscribeTeach = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** the brain for this page (null until the account's record is read) */
export const currentBrain = () => brain;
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
    if (brain) { brain.note(note); tell(); } else if (early.length < 50) early.push(note);
  });
}
listen();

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
      // (a plain read of the list: nothing in the saving code runs; unknown = treat as older, never must-reads for someone who has work)
      try {
        const r = await fetch("/api/account/projects", { headers: { "X-Account-Owner": accountId }, cache: "no-store" });
        const body = r.ok ? await r.json() as { projects?: unknown } : null;
        projects = Array.isArray(body?.projects) ? body.projects.length : 1;
      } catch { projects = 1; }
      record = startRecord({ projects, oldLevel, now: Date.now() });
    }
    const local = readLocal();
    const merged = local ? mergeRecords(record, local) : record;
    if (JSON.stringify(merged) !== JSON.stringify(saved?.value)) saving = saving.then(() => write(merged));
    record = merged;
  } catch { record = { ...startRecord({ projects: 1, now: Date.now() }), ...(readLocal() ?? {}) }; }   // (could not read: quiet, nothing saved)
  brain = new Brain(record, () => Date.now());
  brain.onRecord = (next, urgent) => { save(next, urgent); tell(); };
  for (const note of early) brain.note(note);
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
