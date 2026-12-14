"use client";

import { useAiNotes } from "@/src/components/account/useAiNotes";
import { AI_ROLES_MAX, cleanAiNotes, HELP_ROLE_KEY, newRoleId, ROLES_FULL, type AiNotesRecord } from "@/src/lib/account/aiRoles";
import { useEffect, useState } from "react";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { NEW_PROJECT_FPS_CHOICES, saveAppSettings, useAppSettings, type AppSettingsV1, type NotificationVolume } from "@/src/lib/account/appSettings";
import { playNotificationDing } from "@/src/lib/notifications/notificationSound";
import { loadTeach, setTeachLevel, showFirstCardsAgain, subscribeTeach, teachLevel, tutorialRestart, type TeachLevel } from "@/src/lib/learn/teach";
import { useRouter } from "next/navigation";
import { BackButton } from "@/src/components/ui/BackButton";
import styles from "./SettingsScreen.module.css";
import { deleteAccountData, readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";

// SPEC-0020 Phase 3: settings for Diamond Animator itself (Profile and the plan have their own pages).
// Every control saves to the account right away and changes the app (Arthur: no layout-only settings).
const VOLUMES: { value: NotificationVolume; label: string }[] = [{ value: "quiet", label: "Quiet" }, { value: "normal", label: "Normal" }, { value: "loud", label: "Loud" }];
const FPS_HINT: Record<number, string> = { 12: "the classic hand-drawn look", 24: "smooth, like movies", 30: "extra smooth, like videos" };

export function SettingsScreen() {
  const { settings, ready } = useAppSettings();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const accountId = useAccountSession()?.id ?? null;
  const [guide, setGuide] = useState<TeachLevel>(teachLevel());
  const [taught, setTaught] = useState(false);
  useEffect(() => { void loadTeach(accountId); return subscribeTeach(() => setGuide(teachLevel())); }, [accountId]);

  const save = async (patch: Partial<Omit<AppSettingsV1, "schema">>, after?: (next: AppSettingsV1) => void) => {
    setBusy(true);
    setStatus(null);
    try {
      await saveAppSettings(patch);
      setStatus({ kind: "ok", text: "Saved." });
      after?.({ ...settings, ...patch });
    } catch {
      setStatus({ kind: "error", text: "That setting couldn't be saved. Reload the page and try again." });
    }
    setBusy(false);
  };
  const disabled = !ready || busy;

  return (
    <main className={styles.main}>
      <div className={styles.frame}>
        <BackButton href="/">Back to Home</BackButton>
        <h1 className={styles.title}>Settings</h1>

        <section className={styles.section} aria-labelledby="settings-notifications">
          <h2 id="settings-notifications" className={styles.sectionTitle}>Notifications</h2>
          <div className={styles.row}>
            <label htmlFor="setting-sound" className={styles.text}><strong>Notification sound</strong><small>A &ldquo;ding ding&rdquo; when something new arrives, on every page (the editor too).</small></label>
            <input id="setting-sound" type="checkbox" role="switch" aria-label="Notification sound" className={styles.switch} checked={settings.notificationSound} disabled={disabled}
              onChange={(event) => void save({ notificationSound: event.target.checked }, (next) => { if (next.notificationSound) playNotificationDing(next.notificationVolume); })} />
          </div>
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Volume</strong><small>How loud the &ldquo;ding ding&rdquo; is. Choosing one plays it.</small></span>
            <div className={styles.segmented} role="group" aria-label="Notification volume">
              {VOLUMES.map((option) => (
                <button key={option.value} type="button" aria-pressed={settings.notificationVolume === option.value} disabled={disabled || !settings.notificationSound}
                  onClick={() => void save({ notificationVolume: option.value }, () => playNotificationDing(option.value))}>{option.label}</button>
              ))}
            </div>
          </div>
          <div className={styles.row}>
            <label htmlFor="setting-ring" className={styles.text}><strong>Ring the bell</strong><small>The bell swings left and right when something new arrives.</small></label>
            <input id="setting-ring" type="checkbox" role="switch" aria-label="Ring the bell" className={styles.switch} checked={settings.bellRing} disabled={disabled}
              onChange={(event) => void save({ bellRing: event.target.checked })} />
          </div>
        </section>

        <section className={styles.section} aria-labelledby="settings-projects">
          <h2 id="settings-projects" className={styles.sectionTitle}>New projects</h2>
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Frames per second</strong><small>New projects start at {settings.newProjectFps} frames per second: {FPS_HINT[settings.newProjectFps]}. You can still change it in the editor.</small></span>
            <div className={styles.segmented} role="group" aria-label="Frames per second for new projects">
              {NEW_PROJECT_FPS_CHOICES.map((fps) => (
                <button key={fps} type="button" aria-pressed={settings.newProjectFps === fps} disabled={disabled} onClick={() => void save({ newProjectFps: fps })}>{fps} fps</button>
              ))}
            </div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="settings-learn">
          <h2 id="settings-learn" className={styles.sectionTitle}>Help</h2>
          {/* (Dec 4 evening) help cards only on a real struggle; the two first cards once. Help me always works. */}
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Help cards</strong><small>{guide === "on" ? "A card only when something you try can't work, or you keep trying the same thing. Help me always answers." : "Off: no cards and no dot. Help me (bottom right) still answers whenever you ask."}</small></span>
            <div className={styles.segmented} role="group" aria-label="Help cards">
              {([["on", "On"], ["off", "Off"]] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={guide === value} onClick={() => setTeachLevel(value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Show the first cards again</strong><small>{taught ? "Done: the first cards can come again, and cards you closed too." : "The plan's price before Animate, the two ways after your first animation, and any card you closed."}</small></span>
            <button type="button" className="da-plain-button" onClick={() => { showFirstCardsAgain(); setTaught(true); }}>Show again</button>
          </div>
          {/* (Dec 4, 20:16, Arthur: "it needs to be freaking guided") the guided tutorial, again, for anyone */}
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Show the guide again</strong><small>Your first animation, step by step: it points at each button (about 5 minutes).</small></span>
            <TutorialRestartButton />
          </div>
        </section>

        <AiNotesSection />

        {status && <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? styles.error : styles.ok}>{status.text}</p>}
      </div>
    </main>
  );
}

// (Dec 13, Arthur: "I can set your role to anything" + 15:00 "as many roles as I want", "two completely separate projects with two
// completely separate roles") what the AI remembers: one part for every project, and his roles. Each project picks its own role
// (the Role button next to Effort in the AI Animator chat). The AI saves them when he tells it; here he reads, changes or deletes them.
function AiNotesSection() {
  const { notes, ready, change } = useAiNotes();
  const [draft, setDraft] = useState<AiNotesRecord | null>(null), [note, setNote] = useState<string | null>(null);
  const shown = draft ?? notes;
  const dirty = draft !== null && JSON.stringify(cleanAiNotes(draft)) !== JSON.stringify(notes);
  const edit = (fn: (n: AiNotesRecord) => AiNotesRecord) => { setDraft(fn(shown)); setNote(null); };
  const save = async () => { const d = draft; if (!d) return; const ok = await change(() => d); setNote(ok ? "Saved." : `Couldn't save it. ${ROLES_FULL}`); if (ok) setDraft(null); };
  const used = (id: string) => Object.entries(notes.use ?? {}).filter(([p, r]) => r === id && p !== HELP_ROLE_KEY).length;
  const inHelp = (id: string) => notes.use?.[HELP_ROLE_KEY] === id;
  const box = { width: "100%", resize: "vertical" as const, padding: 10, borderRadius: 10, border: "1px solid var(--da-border, #2c2c32)", background: "var(--da-card-fill, #16161a)", color: "inherit", font: "inherit", fontSize: 14, boxSizing: "border-box" as const };
  return (
    <section className={styles.section} aria-labelledby="settings-ai-notes" id="settings-ai-notes">
      <h2 id="settings-ai-notes-title" className={styles.sectionTitle}>What the AI remembers about you</h2>
      <div className={styles.row} style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
        <span className={styles.text}><small>A role is who you want the AI to be for you, like &quot;you&apos;re my story creator&quot; or &quot;be my YouTube Shorts expert&quot;. Have up to 50: each project, and Help, picks its own with the Role button next to Effort. Roles are free. Tell the AI in any chat, or write it here. Both AIs (the AI Animator and Help) use it.</small></span>
        <label className={styles.text} style={{ display: "grid", gap: 6 }}><b style={{ fontSize: 13 }}>For every project</b>
          <textarea aria-label="What the AI remembers in every project" value={shown.text} disabled={!ready} onChange={(e) => edit((n) => ({ ...n, text: e.target.value }))} rows={3} maxLength={4000}
            placeholder="Nothing yet. For example: My name is Sam. Keep answers short." style={box} /></label>
        {(shown.roles ?? []).map((r) => (
          <div key={r.id} style={{ display: "grid", gap: 6, padding: 12, borderRadius: 12, border: "1px solid var(--da-border, #2c2c32)" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input aria-label="Role name" value={r.name} maxLength={80} onChange={(e) => edit((n) => ({ ...n, roles: n.roles!.map((x) => x.id === r.id ? { ...x, name: e.target.value } : x) }))}
                style={{ ...box, flex: 1, height: 34, padding: "0 10px", fontWeight: 600 }} />
              <small className={styles.text} style={{ whiteSpace: "nowrap" }}>{`${used(r.id) === 1 ? "1 project" : `${used(r.id)} projects`}${inHelp(r.id) ? " + Help" : ""}`}</small>
              <button type="button" className="da-plain-button" onClick={() => edit((n) => ({ ...n, roles: n.roles!.filter((x) => x.id !== r.id) }))}>Delete</button>
            </div>
            <textarea aria-label={`What the AI remembers as ${r.name}`} value={r.text} rows={3} maxLength={4000} onChange={(e) => edit((n) => ({ ...n, roles: n.roles!.map((x) => x.id === r.id ? { ...x, text: e.target.value } : x) }))}
              placeholder="Who the AI is in this role, your channel, your characters' look..." style={box} />
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="da-plain-button" disabled={!ready} onClick={() => (shown.roles?.length ?? 0) >= AI_ROLES_MAX ? setNote(`You have ${AI_ROLES_MAX} roles, the most there can be. ${ROLES_FULL}`) : edit((n) => ({ ...n, roles: [...(n.roles ?? []), { id: newRoleId(), name: `Role ${(n.roles?.length ?? 0) + 1}`, text: "" }] }))}>+ Add a role</button>
          <button type="button" className="da-plain-button" disabled={!ready || !dirty} onClick={() => void save()}>Save</button>
          {dirty && <button type="button" className="da-plain-button" onClick={() => { setDraft(null); setNote(null); }}>Cancel</button>}
          {note && <small role="status">{note}</small>}
        </div>
      </div>
    </section>
  );
}

function TutorialRestartButton() {
  const router = useRouter();
  return <button type="button" className="da-plain-button" onClick={() => { tutorialRestart(); router.push("/"); }}>Start</button>;
}
