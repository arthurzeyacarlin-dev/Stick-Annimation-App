"use client";

// Dad, Nov 26 14:54: the after-first-animation guide, ONCE per account. (Arthur, Dec 4) it comes AFTER the "It's yours" card: first
// the card, then he watches (or not), and before he does anything else one short card says the two ways on: the same AI for a change
// or a longer story, Multi-Frame for a change by hand on many frames (which then teaches itself step by step, V1FixBar). The Workflow
// row opens with it. Nothing behind it is blocked and nothing waits: Got it, Esc or either button close it for good (remembered on
// the server per account; Settings shows it again). It never touches the canvas, the AI or any price.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAccountSession } from "@/src/components/account/AccountSessionProvider";
import { firstVisible, LEARN_CSS } from "@/src/components/learn/LearnMode";
import { readAccountJson, writeAccountJson } from "@/src/lib/account/accountDataClient";
import {
  GUIDE_PREF_KEY, GUIDE_SCHEMA, GUIDE_STEPS, getGuidePhase, isGuideSeen, placeGuideCard, setGuidePhase, shouldShowGuide,
  type Box, type GuideSeen, type GuideTarget,
} from "./firstAnimationGuideRules";

const onPhone = () => /^(phone|tablet)$/.test(document.documentElement.getAttribute("data-device") ?? "") || window.innerWidth <= 640;
const findTarget = (target: GuideTarget): HTMLElement | null => {
  if (target === "play") return firstVisible(document.querySelectorAll('[data-tour="play"]'));
  if (target === "timeline") return firstVisible(document.querySelectorAll('[data-tour="timeline"]'));
  if (target === "eraser") return firstVisible(document.querySelectorAll('[data-workspace-tool="eraser"]'));
  if (target === "fix") return firstVisible(document.querySelectorAll('[data-tour="fix-frames"]'));   // (Nov 27) the Fix frames button
  // the AI box: the top bar's field on a computer, the bottom bar's AI tab on a phone (or the right panel's AI tab)
  return firstVisible(document.querySelectorAll(".ai-top-field")) ?? firstVisible(document.querySelectorAll('[data-pe-tab="ai"]'))
    ?? firstVisible(document.querySelectorAll(".ai-cmd"));
};
/** A check that never got an answer can't hold the "It's yours" card back for long. */
const DECIDE_TIMEOUT_MS = 5000;
let decidedThisPage = false;

export function FirstAnimationGuide({ landedEvent }: { landedEvent: string }) {
  const account = useAccountSession();
  const userId = account?.id ?? null;
  const [step, setStep] = useState<number | null>(null);
  const [rects, setRects] = useState<Box[]>([]);
  const [phone, setPhone] = useState(false);
  // (Nov 26 test) the AI window open (he reopened it to watch the progress): the guide waits until it is closed
  const [aiWindowOpen, setAiWindowOpen] = useState(false);
  const rectsRef = useRef<Box[]>([]);
  // (Dec 4) it will show: after the "It's yours" card is gone, the clip is not playing and the AI window is closed
  const [waiting, setWaiting] = useState(false);
  const revisionRef = useRef(0);
  useEffect(() => {
    if (!waiting) return;
    let calm = 0, playingSince = 0; const started = Date.now();
    const timer = window.setInterval(() => {
      // (the clip plays in a loop: once he watched about one whole play, or paused it, he has watched it)
      const playing = !!document.querySelector('[data-tour="play"][aria-label="Pause"]'); playingSince = playing ? playingSince || Date.now() : 0;
      const busy = !!document.querySelector(".ai-landed") || (playing && Date.now() - playingSince < 14_000) || !!document.querySelector('.ai-spot-scrim[data-open="true"]') || !!document.querySelector(".da-learn-bar");
      calm = busy ? 0 : calm + 1;
      if (Date.now() - started > 15 * 60_000) { window.clearInterval(timer); setWaiting(false); setGuidePhase("idle"); return; }   // (he left it open and went away: next time)
      if (calm < 3) return;
      window.clearInterval(timer); setWaiting(false);
      // remembered BEFORE it shows: a failed save = not shown (never twice), like the trial cards
      void writeAccountJson<GuideSeen>("preferences", GUIDE_PREF_KEY, { schema: GUIDE_SCHEMA, seenAt: new Date().toISOString() }, revisionRef.current)
        .then(() => { try { window.localStorage.setItem("da-mf-coach-ok", "1"); window.localStorage.removeItem("da-first-guide-again"); } catch { /* no coach then */ } setPhone(onPhone()); setStep(0); setGuidePhase("showing"); window.dispatchEvent(new Event("diamond:workflow-open")); })
        .catch(() => setGuidePhase("idle"));
    }, 400);
    return () => window.clearInterval(timer);
  }, [waiting]);

  // A landing: decide at once (the card waits), then ask the server whether this account has seen the guide.
  useEffect(() => {
    if (!userId) return;
    const onLanded = (event: Event) => {
      if (decidedThisPage || getGuidePhase() !== "idle") return;
      const landedCount = Number((event as CustomEvent<{ count?: number }>).detail?.count) || 1;
      const tourRunning = !!document.querySelector(".da-learn-bar");
      // (Dec 4, Settings "Start guided tour": the guide once more, after the next animation, whatever this account saw before)
      let again = false; try { again = window.localStorage.getItem("da-first-guide-again") === "1"; } catch { /* no storage */ }
      if (!again && !shouldShowGuide({ landedCount, seen: false, tourRunning })) return;
      setGuidePhase("checking");
      let settled = false;
      const giveUp = window.setTimeout(() => { if (!settled) { settled = true; setGuidePhase("idle"); } }, DECIDE_TIMEOUT_MS);
      void (async () => {
        try {
          const record = await readAccountJson<Partial<GuideSeen>>("preferences", GUIDE_PREF_KEY);
          if (settled) return;
          if (isGuideSeen(record?.value) && !again) { decidedThisPage = true; settled = true; setGuidePhase("idle"); return; }
          // remembered BEFORE it shows: a failed save = not shown (never twice), like the trial cards
          if (settled) return;
          settled = true;
          decidedThisPage = true;
          revisionRef.current = record?.revision ?? 0;
          setGuidePhase("waiting");
          setWaiting(true);
        } catch {
          if (!settled) { settled = true; setGuidePhase("idle"); }
        } finally {
          window.clearTimeout(giveUp);
        }
      })();
    };
    window.addEventListener(landedEvent, onLanded);
    return () => window.removeEventListener(landedEvent, onLanded);
  }, [userId, landedEvent]);

  const showing = step !== null;
  // (Dec 4, Arthur: never irritating) no waiting seconds: Got it works at once
  const close = () => { setStep(null); setRects([]); rectsRef.current = []; setGuidePhase("idle"); };
  useEffect(() => () => { if (getGuidePhase() === "showing") setGuidePhase("idle"); }, []);

  // Keep the outlines on this step's controls (they can move when panels open or the page turns).
  useEffect(() => {
    if (step === null) return;
    const targets = GUIDE_STEPS[step]?.targets;
    if (!targets) return;
    const loop = () => {
      setAiWindowOpen(!!document.querySelector('.ai-spot-scrim[data-open="true"]'));
      const next = targets.flatMap((target) => {
        const box = findTarget(target)?.getBoundingClientRect();
        return box ? [{ left: box.left, top: box.top, width: box.width, height: box.height }] : [];
      });
      const prev = rectsRef.current;
      const same = prev.length === next.length && next.every((b, i) => Math.abs(prev[i].left - b.left) <= 0.5 && Math.abs(prev[i].top - b.top) <= 0.5 && Math.abs(prev[i].width - b.width) <= 0.5 && Math.abs(prev[i].height - b.height) <= 0.5);
      if (!same) { rectsRef.current = next; setRects(next); }
    };
    loop();
    const timer = window.setInterval(loop, 120);
    return () => window.clearInterval(timer);
  }, [step]);

  useEffect(() => {
    if (!showing || aiWindowOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") event.stopPropagation(); };   // (no skip: he chooses one of the two)
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [showing, aiWindowOpen]);

  if (step === null || aiWindowOpen || typeof document === "undefined") return null;
  const current = GUIDE_STEPS[step];
  const text = phone ? current.text.phone : current.text.computer;
  const view = { width: window.innerWidth, height: window.innerHeight };
  const rings = rects.map((box) => placeGuideCard(box, view));
  const barAtTop = rings.some((r) => r.barAtTop);
  const cardWide = Math.min(340, view.width - 24), anchorLeft = Math.max(12, (view.width - cardWide) / 2);
  const overCard = (y0: number, y1: number) => rings.some(({ ring }) => ring.top < y1 && ring.top + ring.height > y0 && ring.left < anchorLeft + cardWide && ring.left + ring.width > anchorLeft);
  const anchorTop = barAtTop || (overCard(view.height - 24 - 200, view.height) && !overCard(0, 60 + 200));

  const askAi = () => { close(); findTarget("ai")?.click(); };
  const tryMultiFrame = () => { close(); window.dispatchEvent(new Event("diamond:multi-frame-on")); };
  return createPortal(
    <div data-first-animation-guide="" data-step={step + 1}>
      <style>{LEARN_CSS}</style>
      {rings.map((r, i) => <div key={i} aria-hidden="true" className="da-learn-ring" style={{ left: r.ring.left, top: r.ring.top, width: r.ring.width, height: r.ring.height, pointerEvents: "none" }} />)}
      <div role="dialog" aria-label={current.title} className="da-learn-card"
        style={anchorTop ? { left: anchorLeft, top: 60 } : { left: anchorLeft, bottom: 24 }}>
        <strong>{current.title}</strong>
        <span className="da-learn-text">{text}</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
          {/* (Dec 4, Arthur: "they can choose one... they can't skip through") two choices, no skip */}
          <button type="button" className="da-learn-primary da-learn-small" onClick={askAi}>With the AI</button>
          <button type="button" className="da-learn-primary da-learn-small" onClick={tryMultiFrame}>By hand (Multi-Frame)</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
