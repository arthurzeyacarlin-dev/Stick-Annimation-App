// (Dec 4) WHERE THE ONE TIP CARD SITS: next to the button it means, on the side with room; never over that button.
// Plain logic (tested: node --test src/lib/learn/place.test.ts). It never moves or resizes the canvas: the card floats.
export type Box = { left: number; top: number; width: number; height: number };
export type View = { width: number; height: number };

/** the soft ring around the button (never off the screen) */
export function ringFor(rect: Box, view: View, pad = 6): Box {
  const left = Math.max(4, rect.left - pad), top = Math.max(4, rect.top - pad);
  return { left, top, width: Math.min(view.width - 4, rect.left + rect.width + pad) - left, height: Math.min(view.height - 4, rect.top + rect.height + pad) - top };
}

/** The card's top-left corner: below the button if it fits, else above, else to the right, else to the left, else at the
 *  bottom of the screen (a button as tall as the screen, like the canvas: the card sits inside its lower edge). */
export function placeCard(rect: Box | null, card: { width: number; height: number }, view: View, gap = 12): { left: number; top: number } {
  const margin = 12;
  const clampX = (x: number) => Math.max(margin, Math.min(x, view.width - card.width - margin));
  const clampY = (y: number) => Math.max(margin, Math.min(y, view.height - card.height - margin));
  if (!rect) return { left: clampX((view.width - card.width) / 2), top: view.height - card.height - 24 };
  const r = ringFor(rect, view);
  const midX = clampX(r.left + r.width / 2 - card.width / 2), midY = clampY(r.top + r.height / 2 - card.height / 2);
  if (r.top + r.height + gap + card.height <= view.height - margin) return { left: midX, top: r.top + r.height + gap };
  if (r.top - gap - card.height >= margin) return { left: midX, top: r.top - gap - card.height };
  if (r.left + r.width + gap + card.width <= view.width - margin) return { left: r.left + r.width + gap, top: midY };
  if (r.left - gap - card.width >= margin) return { left: r.left - gap - card.width, top: midY };
  return { left: midX, top: clampY(r.top + r.height - card.height - gap) };
}
