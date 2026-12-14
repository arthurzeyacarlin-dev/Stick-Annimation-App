"use client";
// (Dec 13) the AI's notes and roles on his account (aiRoles.ts), for Settings and the AI Animator chat's Role button. Saves with the
// record's revision; when it changed somewhere else (the AI remembered something, another tab), it reads it again and tries once more.
import { useCallback, useEffect, useRef, useState } from "react";
import { readAccountJson, subscribeAccountDataChanges, writeAccountJson } from "@/src/lib/account/accountDataClient";
import { cleanAiNotes, type AiNotesRecord } from "@/src/lib/account/aiRoles";

export function useAiNotes() {
  const [notes, setNotes] = useState<AiNotesRecord>(() => cleanAiNotes(null));
  const [ready, setReady] = useState(false);
  const rev = useRef(0);
  const load = useCallback(async () => {
    try { const r = await readAccountJson<unknown>("preferences", "ai-notes"); rev.current = r?.revision ?? 0; const v = cleanAiNotes(r?.value ?? null); setNotes(v); setReady(true); return v; }
    catch { setReady(true); return null; }
  }, []);
  useEffect(() => { void load(); return subscribeAccountDataChanges("preferences", "ai-notes", () => { void load(); }); }, [load]);
  /** change(fn): fn gets the newest record and returns the new one */
  const change = useCallback(async (fn: (n: AiNotesRecord) => AiNotesRecord) => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const base = attempt === 0 ? notes : (await load()) ?? notes;
      const next = cleanAiNotes(fn(base));
      try { const r = await writeAccountJson<AiNotesRecord>("preferences", "ai-notes", next, rev.current); rev.current = r.revision; setNotes(next); return true; }
      catch { /* changed elsewhere: read again, once */ }
    }
    return false;
  }, [load, notes]);
  return { notes, ready, change, reload: load };
}
