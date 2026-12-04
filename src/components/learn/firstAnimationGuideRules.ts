// Dad, Nov 26 14:54 ("Yes, build it"), after his live walkthrough: "after they create their first video, there should be a guide
// that says, hey, check your video... if you need to make edits, this is how you do it... if you want to add on to the scene,
// then you can do so and make it longer". The rules of the 3-step guide that shows ONCE per account, right after its first AI
// animation lands. Plain logic only (no React), so it can be tested on its own:
//   node --test src/components/learn/firstAnimationGuideRules.test.ts
//
// Every sentence was checked against the real app (Nov 26):
//  - an edit sends only his words + the canvas + the timeline sheet (v1AnimatorController "turn"): no frame selection exists;
//    the AI picks the steps to change (v1AnimatorCore edit ops);
//  - "then he bows" = the "append" edit: a new step added at the END (v1AnimatorCore "append", v1EditSizeNov2 test);
//  - every new animation and every edit waits on a card with its price until Animate is pressed (gate: true in
//    v1AnimatorServer). The AI's written answer itself costs its real cost (usually a credit or two), so the words say
//    "before anything is animated", not "before anything costs";
//  - drawing by hand never uses credits (the "drawing" credit kind is the AI's drawing help, not the pencil);
//  - (dad, 15:01: an extra nunchuck handle on ~5 frames was a 60-credit remake, erasing it by hand was free) the tools are
//    named "Eraser" and "Pencil" (DrawingToolBar: data-workspace-tool="eraser" / "brush", the left bar on a computer, the
//    Tools tray on a phone); clicking a frame on the timeline shows it to draw on (the guided tour says the same).

/** Remembered in the account's preferences on the server (so another phone or browser never shows it again). */
export const GUIDE_PREF_KEY = "first-animation-guide";
// (Arthur + dad, Nov 27) v2 = the guide with Fix frames. The old step 3 sent people to the Eraser on the AI layer, which the next AI
// change put back; an account that saw only v1 sees v2 once (still within its first animations in that browser).
// (Arthur, Dec 4) v3 = ONE short card, AFTER the "It's yours" card and after he watched: the two ways on. An account that saw v2 has
// seen this already: it is not shown again.
export const GUIDE_SCHEMA = "first-animation-guide/v3";
export type GuideSeen = { schema: typeof GUIDE_SCHEMA | "first-animation-guide/v2"; seenAt: string };

/** Only within the first 3 animations seen in this browser (the same window as the "It's yours" card), so a long-time user
 *  on a new device isn't walked through basics after their 50th animation. */
export const GUIDE_MAX_LANDED = 3;

export type GuideTarget = "play" | "ai" | "timeline" | "eraser" | "fix";
/** `targets`: the controls outlined (the card sits by the first). */
/** `must`: something he HAS to know (Arthur, Nov 28): the card glows blue and Next / Skip wait 5 seconds. */
export type GuideStep = { title: string; text: { computer: string; phone: string }; targets: readonly GuideTarget[]; must?: boolean };

// (Arthur, Dec 4: "good job, you've made your animation. Now, if you want to change your animation or make it longer, you go up to the
// same AI animator you were just with. If you would like to change it manually by changing a few frames and it affects 100 or 1,000
// frames, use Multi-Frame. Multi-Frame will teach you how to use the tool, step by step." Easy, fast, helpful, never irritating:
// one card, no waiting, nothing blocked behind it.)
export const GUIDE_STEPS: readonly GuideStep[] = [
  {
    title: "Nice, your animation is ready!",
    text: {
      computer: "Want to change it or make it longer? Tell the AI, the same way you made it. Want to change it by hand? Change one frame with Multi-Frame and it does the same on every other frame. It shows you how, step by step.",
      phone: "Want to change it or make it longer? Tap AI and tell it, the same way you made it. Want to change it by hand? Change one frame with Multi-Frame and it does the same on every other frame. It shows you how, step by step.",
    },
    targets: ["ai", "fix"],
  },
];

/** Should this landing open the guide? `landedCount` = this browser's landing count; `seen` = the account's preference. */
export function shouldShowGuide(input: { landedCount: number; seen: boolean; tourRunning: boolean }): boolean {
  return !input.seen && !input.tourRunning && input.landedCount >= 1 && input.landedCount <= GUIDE_MAX_LANDED;
}

export const isGuideSeen = (value: unknown): boolean =>
  Boolean(value && typeof value === "object" && /^first-animation-guide\/v[23]$/.test(String((value as Partial<GuideSeen>).schema)));

// ---- where the card sits next to the outlined control (the same rule as the guided tour, LearnMode.tsx)
export type Box = { left: number; top: number; width: number; height: number };
export const GUIDE_CARD_HEIGHT = 170;
export const GUIDE_BAR_SPACE = 76;   // the bottom bar (progress + Skip / Next)
export const GUIDE_CARD_WIDTH = 340;

/** The outline around the control (never off screen) and the card: below it when there is room, else above, else inside.
 *  (Nov 26, phone test) a control in the bar's own place (the phone's bottom tab bar: the AI tab) would be covered by the
 *  Skip / Next bar, so the bar moves to the top of the screen for that step (`barAtTop`). */
export function placeGuideCard(rect: Box, view: { width: number; height: number }, pad = 6) {
  const left = Math.max(4, rect.left - pad), top = Math.max(4, rect.top - pad);
  const ring: Box = { left, top, width: Math.min(view.width - 4, rect.left + rect.width + pad) - left, height: Math.min(view.height - 4, rect.top + rect.height + pad) - top };
  const barAtTop = ring.top + ring.height > view.height - GUIDE_BAR_SPACE;
  const topSpace = barAtTop ? GUIDE_BAR_SPACE : 0, bottomSpace = barAtTop ? 0 : GUIDE_BAR_SPACE;
  const roomBelow = view.height - bottomSpace - (ring.top + ring.height), roomAbove = ring.top - topSpace;
  const place: "below" | "above" | "inside" = roomBelow >= GUIDE_CARD_HEIGHT && roomBelow >= roomAbove ? "below" : roomAbove >= GUIDE_CARD_HEIGHT ? "above" : roomBelow >= GUIDE_CARD_HEIGHT ? "below" : "inside";
  const cardWidth = Math.min(GUIDE_CARD_WIDTH, view.width - 24);
  const cardLeft = Math.max(12, Math.min(rect.left + rect.width / 2 - cardWidth / 2, view.width - cardWidth - 12));
  const cardTop = place === "below" ? ring.top + ring.height + 14 : place === "inside" ? Math.max(12 + topSpace, Math.min(ring.top + ring.height - GUIDE_CARD_HEIGHT + 8, view.height - bottomSpace - GUIDE_CARD_HEIGHT)) : undefined;
  const cardBottom = place === "above" ? Math.max(view.height - ring.top + 14, bottomSpace + 8) : undefined;
  const tipLeft = Math.min(Math.max(rect.left + rect.width / 2 - cardLeft, 20), cardWidth - 20) - 7;
  return { ring, place, cardLeft, cardTop, cardBottom, tipLeft, barAtTop };
}

// ---- who goes first: while the guide is deciding or showing, the "It's yours" card (and its testimonial ask) waits
/** (Dec 4) waiting = it will show, after the "It's yours" card is gone and he watched: the card shows meanwhile */
export type GuidePhase = "idle" | "checking" | "waiting" | "showing";
let phase: GuidePhase = "idle";
const listeners = new Set<() => void>();
export const getGuidePhase = () => phase;
export function setGuidePhase(next: GuidePhase) {
  if (phase === next) return;
  phase = next;
  for (const listener of listeners) listener();
}
export function subscribeGuidePhase(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
