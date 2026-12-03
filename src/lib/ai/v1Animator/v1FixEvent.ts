// (Arthur + dad, Nov 27) One way for any button in the app (the "It's yours" card, the guide, the edit card) to open Fix frames,
// optionally on a range of frames (1 = the first frame of the timeline). The AI panel's controller listens and opens the room.
export const FIX_FRAMES_EVENT = "diamond:fix-frames";
export type FixFramesRequest = { fromFrame?: number; toFrame?: number };

export function openFixFrames(range: FixFramesRequest = {}) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<FixFramesRequest>(FIX_FRAMES_EVENT, { detail: range }));
}

// (Arthur, Nov 28: "once they're taught once, they're not told again. Otherwise go into settings and open the guide again")
// what this browser remembers about the fix-by-hand teaching (V1FixBar.tsx), and the one way to forget it (Settings)
export const FIX_COACH_KEY = "diamond.fix.coach.v1";   // the teaching card was seen
export const FIX_TOLD_KEY = "diamond.fix.told.v1";     // how many times the bar explained "the AI keeps it" in full
export function showFixGuideAgain() {
  try { window.localStorage.removeItem(FIX_COACH_KEY); window.localStorage.removeItem(FIX_TOLD_KEY); } catch { /* a blocked store: nothing to forget */ }
}
