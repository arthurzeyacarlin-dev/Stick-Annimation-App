"use client";

import { useEffect, useState } from "react";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { useRouter } from "next/navigation";
import { NEW_PROJECT_FPS_CHOICES, saveAppSettings, useAppSettings, type AppSettingsV1, type NotificationVolume } from "@/src/lib/account/appSettings";
import { playNotificationDing } from "@/src/lib/notifications/notificationSound";
import { startLearnMode } from "@/src/components/learn/LearnMode";
import { showFixGuideAgain } from "@/src/lib/ai/v1Animator/v1FixEvent";
import { showWorkflowAgain } from "@/src/components/workspace/ai/FlowStrip";
import { guidance, loadGuidance, resetGuidance, setGuidanceLevel, subscribeGuidance, type GuidanceLevel } from "@/src/lib/learn/guidance";
import { BackButton } from "@/src/components/ui/BackButton";
import styles from "./SettingsScreen.module.css";

// SPEC-0020 Phase 3: settings for Diamond Animator itself (Profile and the plan have their own pages).
// Every control saves to the account right away and changes the app (Arthur: no layout-only settings).
const VOLUMES: { value: NotificationVolume; label: string }[] = [{ value: "quiet", label: "Quiet" }, { value: "normal", label: "Normal" }, { value: "loud", label: "Loud" }];
const FPS_HINT: Record<number, string> = { 12: "the classic hand-drawn look", 24: "smooth, like movies", 30: "extra smooth, like videos" };

export function SettingsScreen() {
  const router = useRouter();
  const { settings, ready } = useAppSettings();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const accountId = useAccountSession()?.id ?? null;
  const [guide, setGuide] = useState<GuidanceLevel>(guidance().level);
  useEffect(() => { void loadGuidance(accountId); return subscribeGuidance(() => setGuide(guidance().level)); }, [accountId]);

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
          {/* (Arthur, Nov 28 19:04: "there was 2 guided setups. No, there's only 1 guided setup.") ONE row: the tour of Home starts, and
              the editor's own Multi-Frame teaching shows again the next time an animation is opened */}
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Guided tour</strong><small>A short walk through the app, from the start. The editor shows you Multi-Frame again too.</small></span>
            <button type="button" className="da-plain-button" onClick={() => { showFixGuideAgain(); try { window.localStorage.setItem("da-first-guide-again", "1"); window.localStorage.setItem("da-mf-coach-ok", "1"); } catch { /* not remembered */ } void showWorkflowAgain(); void resetGuidance(); startLearnMode(); router.push("/"); }}>Start guided tour</button>
          </div>
          {/* (Nov 29, Arthur: "if I've been using Diamond Animator for a year, I want to hide it. No more guidance") how much the app guides */}
          <div className={`${styles.row} ${styles.choiceRow}`}>
            <span className={styles.text}><strong>Tips and Workflow</strong><small>{guide === "full" ? "The app shows you each step once, and helps whenever you get stuck." : guide === "less" ? "Only when you get stuck (like asking the AI for something it can't do)." : "Hidden: no Workflow button and no tips."}</small></span>
            <div className={styles.segmented} role="group" aria-label="How much the app guides you">
              {([["full", "Guide me"], ["less", "Only when stuck"], ["off", "Off"]] as const).map(([value, label]) => (
                <button key={value} type="button" aria-pressed={guide === value} onClick={() => void setGuidanceLevel(value)}>{label}</button>
              ))}
            </div>
          </div>
        </section>

        {status && <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? styles.error : styles.ok}>{status.text}</p>}
      </div>
    </main>
  );
}
