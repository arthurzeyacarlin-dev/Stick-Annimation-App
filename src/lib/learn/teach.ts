"use client";

// (Dec 4) THE TEACHING RECORD AND THE ONE WAY SCREENS TALK TO THE BRAIN (brain.ts). Kept on the account (preferences key "teach",
// schema teach/v1), so a phone and a computer know the same things. Nothing here changes sign-up or account code:
//  - no record + no projects  = a NEW account: everything is taught (level full)
//  - no record + projects     = an OLDER account: only Stuck help (level less)
//  - the old guidance/v1 "Off" / "Only when stuck" choice is read once and kept
// Screens only SAY what happened: brainSay({ kind: "played" }). A note never changes the screen; the tip card (NextTip.tsx) asks
// the brain what to show.
import { readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";
import { Brain, readRecord, startRecord, teachAgain, type Level, type Note, type TeachRecord } from "./brain.ts";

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
export const teachLevel = (): Level => brain?.record.level ?? "full";

let saveTimer = 0;
let saving: Promise<void> = Promise.resolve();
async function write(next: TeachRecord) {
  try { const r = await writeAccountJson<TeachRecord>("preferences", KEY, next, revision); revision = (r as { revision?: number } | null)?.revision ?? revision + 1; }
  catch {
    // (someone else wrote it meanwhile, another tab or device: read it again, keep everything learned on both, write once more)
    try {
      const r = await readAccountJson<unknown>("preferences", KEY); revision = r?.revision ?? 0;
      const there = readRecord(r?.value);
      const merged = there ? { ...next, learned: [...new Set([...there.learned, ...next.learned])], made: Math.max(there.made, next.made) } : next;
      const r2 = await writeAccountJson<TeachRecord>("preferences", KEY, merged, revision); revision = (r2 as { revision?: number } | null)?.revision ?? revision + 1;
    } catch { /* kept for this visit only */ }
  }
}
const saveSoon = (next: TeachRecord) => {
  if (typeof window === "undefined") return;
  window.clearTimeout(saveTimer);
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
      // first visit with the new teaching: new or older account? (the old guidance level is kept)
      let oldLevel: Level | null = null, projects = 0;
      try { const g = await readAccountJson<{ schema?: string; level?: string }>("preferences", "guidance"); oldLevel = g?.value?.level === "off" || g?.value?.level === "less" ? g.value.level : null; } catch { /* none */ }
      // (a plain read of the list: nothing in the saving code runs; unknown = treat as older, never basics for someone who has work)
      try {
        const r = await fetch("/api/account/projects", { headers: { "X-Account-Owner": accountId }, cache: "no-store" });
        const body = r.ok ? await r.json() as { projects?: unknown } : null;
        projects = Array.isArray(body?.projects) ? body.projects.length : 1;
      } catch { projects = 1; }
      record = startRecord({ projects, oldLevel, now: Date.now() });
      saving = saving.then(() => write(record!));
    }
  } catch { record = startRecord({ projects: 1, now: Date.now() }); }   // (could not read: quiet, only stuck help, nothing saved)
  brain = new Brain(record, () => Date.now());
  brain.onRecord = (next) => { saveSoon(next); tell(); };
  for (const note of early) brain.note(note);
  early = [];
  tell();
}

/** Settings → Help: Guide me / Only when stuck / Off */
export function setTeachLevel(level: Level) {
  if (!brain) return;
  brain.record = { ...brain.record, level }; saveSoon(brain.record); tell();
}
/** Settings → Help → "Teach me again": every tip can come again, from the start */
export function teachMeAgain() {
  if (!brain) return;
  brain.record = teachAgain(brain.record, Date.now()); saveSoon(brain.record); tell();
}
