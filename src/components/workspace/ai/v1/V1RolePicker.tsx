"use client";
// (Dec 13 15:00, Arthur: "I wanted to be showing for any type of role as many roles as I want" + "two completely separate projects with two
// completely separate roles") the Role button next to Effort: which of his roles the AI is in THIS project. As many roles as he wants;
// a new one is made here or by just telling the AI. The text of each role is in Settings (or he tells the AI, which saves it).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { chatComposerStyles as styles } from "@/src/components/ui/ChatComposerParts";
import { useAiNotes } from "@/src/components/account/useAiNotes";
import { AI_ROLES_MAX, newRoleId, roleFor, ROLES_FULL } from "@/src/lib/account/aiRoles";

export function V1RolePicker({ projectId, disabled, where = "this project" }: { projectId: string; disabled?: boolean; where?: string }) {
  const { notes, ready, change } = useAiNotes();
  const [open, setOpen] = useState(false), [name, setName] = useState(""), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null), [sure, setSure] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } };   // (Dec 13) Escape closes only this menu, never the whole chat
    document.addEventListener("pointerdown", outside); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", esc); };
  }, [open]);
  const current = roleFor(notes, projectId);
  const pick = async (id: string | null) => {
    setBusy(true); setNote(null);
    const ok = await change((n) => { const use = { ...n.use }; if (id) use[projectId] = id; else delete use[projectId]; return { ...n, use }; });
    setBusy(false); if (ok) setOpen(false); else setNote("Couldn't save. Try again.");
  };
  // (Dec 13, Arthur: "what if I made 1 trillion roles? I might want to delete some") delete right here; the first press asks, the second deletes
  const remove = async (id: string) => {
    if (sure !== id) { setSure(id); return; }
    setBusy(true); setNote(null); setSure(null);
    const ok = await change((n) => ({ ...n, roles: (n.roles ?? []).filter((r) => r.id !== id) }));
    setBusy(false); setNote(ok ? "Deleted." : "Couldn't delete. Try again.");
  };
  const add = async () => {
    const n = name.trim(); if (!n) return;
    if ((notes.roles?.length ?? 0) >= AI_ROLES_MAX) { setNote(`You have ${AI_ROLES_MAX} roles, the most there can be. ${ROLES_FULL}`); return; }
    setBusy(true); setNote(null);
    const id = newRoleId();
    const ok = await change((r) => ({ ...r, roles: [...(r.roles ?? []), { id, name: n.slice(0, 80), text: "" }], use: { ...r.use, [projectId]: id } }));
    setBusy(false); if (ok) { setName(""); setNote("Made. Now tell the AI what this role is, or write it in Settings."); } else setNote(`Couldn't save. ${ROLES_FULL}`);
  };
  return (
    <div className={styles.effort} ref={rootRef} data-v1-role="">
      <button type="button" className="v1-role-chip" data-set={current ? "" : undefined} disabled={disabled || !ready} aria-expanded={open} aria-haspopup="dialog" aria-label={`Role: ${current?.name ?? "none"}`} title="Role: who the AI is for you (free)" onClick={() => setOpen((w) => !w)}>
        <span className="v1-role-mark" aria-hidden><svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor"><circle cx="8" cy="5" r="3.2" /><path d="M2 15c0-3.3 2.7-5.6 6-5.6s6 2.3 6 5.6z" /></svg></span>
        <span className="v1-role-name">{current ? current.name : "Role"}</span>
      </button>
      {open && <div className={styles.effortPopover} role="dialog" aria-label={`Role for ${where}`} style={{ width: 280 }}>
        <div className={styles.effortTop}><span className={styles.effortTitle}>Role for {where}</span><span className={styles.effortHint}>Free. Who the AI is for you in {where}</span></div>
        <div className="v1-role-list">
          {(notes.roles ?? []).map((r) => (
            <div key={r.id} className="v1-role-row">
              <button type="button" disabled={busy} data-on={r.id === current?.id ? "" : undefined} onClick={() => void pick(r.id)} title={r.text || "Nothing written yet"}>
                <span>{r.name}</span>{r.id === current?.id && <b aria-hidden>✓</b>}
              </button>
              <button type="button" className="v1-role-delete" data-sure={sure === r.id ? "" : undefined} disabled={busy} onClick={() => void remove(r.id)}
                aria-label={sure === r.id ? `Really delete ${r.name}` : `Delete ${r.name}`} title={sure === r.id ? "Press again to delete" : "Delete this role"}>{sure === r.id ? "Delete?" : "×"}</button>
            </div>
          ))}
          <button type="button" disabled={busy} data-on={!current ? "" : undefined} onClick={() => void pick(null)}><span>No role</span>{!current && <b aria-hidden>✓</b>}</button>
        </div>
        <div className="v1-role-new">
          {/* (not a form: it sits inside the chat's own form; Enter here adds the role and never sends the chat message) */}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New role, e.g. Story creator" maxLength={80} aria-label="New role name"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); void add(); } }} />
          <button type="button" disabled={busy || !name.trim()} onClick={() => void add()}>Add</button>
        </div>
        {note && <small className="v1-role-note" role="status">{note}</small>}
        <Link href="/settings#settings-ai-notes" className="v1-role-link">Write or change roles in Settings</Link>
      </div>}
    </div>
  );
}
