"use client";

// (Nov 29, Arthur: "anywhere else in the app... the app always figures out if the user is struggling... a quick, like, hey, I see
// you're trying to do this, but you got to do that here") THE TEACHER OUTSIDE THE EDITOR. One small tip at the bottom of the page,
// in the same look as the editor's Workflow tips, when the stuck watcher (src/lib/learn/stuckWatch.ts) sees a struggle. In the
// editor the Workflow row shows the tips instead (never two teachers). Goes by itself after a while; never over the guided tour.
import { useEffect, useRef, useState } from "react";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { LESSON_EVENT, editorTeacherHere, lessonWanted, loadGuidance, markLessonSeen, type Lesson } from "@/src/lib/learn/guidance";
import { installStuckWatch, userIsWriting } from "@/src/lib/learn/stuckWatch";

export function QuickTip() {
  const [tip, setTip] = useState<Lesson | null>(null);
  const times = useRef(new Map<string, number>());
  const userId = useAccountSession()?.id ?? null;
  useEffect(() => { void loadGuidance(userId); }, [userId]);
  useEffect(() => {
    installStuckWatch();
    let hide = 0;
    const take = (event: Event) => {
      const next = (event as CustomEvent<Lesson>).detail; if (!next?.id || editorTeacherHere()) return;
      if (document.querySelector(".da-learn-bar")) return;   // (the guided tour is teaching)
      if (userIsWriting()) return;   // (Nov 30, Arthur) never while he writes or dictates (stuckWatch.ts)
      const n = (times.current.get(next.id) ?? 0) + 1; times.current.set(next.id, n);
      if (!lessonWanted(next, n > 1)) return;
      setTip(next); void markLessonSeen(next.id);
      window.clearTimeout(hide); hide = window.setTimeout(() => setTip(null), 14_000);
    };
    window.addEventListener(LESSON_EVENT, take);
    return () => { window.removeEventListener(LESSON_EVENT, take); window.clearTimeout(hide); };
  }, []);
  if (!tip) return null;
  return (
    <div className="qtip" role="status" aria-live="polite" data-workspace-theme-exempt="">
      <style>{qtipStyles}</style>
      <p>{tip.text}</p>
      {tip.action && <button type="button" className="qtip-main" onClick={() => { const a = tip.action!; setTip(null); window.dispatchEvent(new CustomEvent(a.event, { detail: a.detail })); }}>{tip.action.label}</button>}
      <button type="button" onClick={() => setTip(null)}>Got it</button>
    </div>
  );
}

const qtipStyles = `
.qtip { position: fixed; left: 50%; bottom: max(18px, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 1400; display: flex; align-items: center; gap: 10px; width: max-content; max-width: min(600px, calc(100vw - 32px)); box-sizing: border-box; padding: 9px 10px 9px 14px; border-radius: 12px; background: rgba(24, 24, 28, .97); border: 1px solid var(--da-accent, #0066ff); box-shadow: 0 10px 30px rgba(0, 0, 0, .45), 0 0 0 3px rgba(0, 102, 255, .12); color: #fff; }
.qtip p { margin: 0; flex: 1; font-size: 13px; line-height: 1.4; }
.qtip button { flex: none; border: 1px solid rgba(255, 255, 255, .18); background: transparent; color: #fff; border-radius: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; }
.qtip button.qtip-main { background: var(--da-accent, #0066ff); border-color: transparent; font-weight: 600; }
@media (max-width: 520px) { .qtip { flex-wrap: wrap; } .qtip p { flex-basis: 100%; } }
`;
