import "server-only";
// (Dec 13) WHAT THE AI REMEMBERS about this person: the every-project part and his roles, each project with its own (aiRoles.ts).
// Saved on his account (preferences "ai-notes"); Settings and the AI Animator chat change it. Never throws: a bad read = no notes.
import { readAccountDataRecord, writeAccountDataRecord } from "./accountDataServer";
import { cleanAiNotes, notesForAi, rememberInto, type AiNotesRecord } from "./aiRoles";

export const AI_NOTES_KEY = "ai-notes";
export { AI_NOTES_MAX } from "./aiRoles";

function readRecord(ownerId: string): { value: AiNotesRecord; revision: number } {
  const rec = readAccountDataRecord(ownerId, "preferences", AI_NOTES_KEY);
  if (!rec) return { value: cleanAiNotes(null), revision: 0 };
  return { value: cleanAiNotes(JSON.parse(new TextDecoder().decode(rec.payload))), revision: rec.revision };
}

/** what the AI reads: projectId = the project it works in; null = no project (the Help assistant) */
export function readAiNotes(ownerId: string, projectId: string | null = null): string | null {
  try { return notesForAi(readRecord(ownerId).value, projectId); } catch { return null; }
}

/** the AI's remember tool: in a project only that project's role changes; null = the every-project part */
export function writeAiNotes(ownerId: string, text: string, projectId: string | null = null): boolean {
  try {
    const { value, revision } = readRecord(ownerId);
    writeAccountDataRecord(ownerId, "preferences", AI_NOTES_KEY, revision, new TextEncoder().encode(JSON.stringify(rememberInto(value, projectId, text))));
    return true;
  } catch (error) { console.warn(`[ai notes] not saved: ${String(error).slice(0, 160)}`); return false; }
}
