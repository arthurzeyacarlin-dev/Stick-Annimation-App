// (Dec 3 night, list row 15: "words and titles are on one frame only") SHOW THESE WORDS FROM FRAME X TO Y. Words are typed on one frame; this works out on which frames the
// same words already are, and what every frame's words are afterwards. Pure: no pictures, nothing saved here.
import type { DrawingTextObject } from "./drawingText";

/** the same title on another frame: it came from the same one, says the same, or stands at the very same place */
export const sameTitle = (a: DrawingTextObject, b: DrawingTextObject): boolean => a.id === b.id || (a.text !== "" && a.text === b.text) || (Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1);
/** the frames around `at` that have it, without a gap */
export const titleRun = (words: readonly (readonly DrawingTextObject[])[], at: number, title: DrawingTextObject): [number, number] => {
  const has = (f: number) => Boolean(words[f]?.some((t) => sameTitle(t, title))); let a = at, b = at;
  while (a > 0 && has(a - 1)) a -= 1; while (b < words.length - 1 && has(b + 1)) b += 1; return [a, b];
};
/** the words of every frame afterwards (the very same list where nothing changes): on from..to the title as it is now, gone from the rest of the frames it was on */
export const titleOnFrames = (words: readonly DrawingTextObject[][], at: number, title: DrawingTextObject, from: number, to: number): DrawingTextObject[][] => {
  const [a, b] = titleRun(words, at, title);
  return words.map((list, f) => {
    const inside = f >= from && f <= to, was = f >= a && f <= b;
    if (!inside && !was) return list;
    const k = list.findIndex((t) => sameTitle(t, title)); if (!inside) return k < 0 ? list : list.filter((t) => !sameTitle(t, title));
    return k < 0 ? [...list, { ...title }] : list.flatMap((t, i) => (i === k ? [{ ...title }] : sameTitle(t, title) ? [] : [t]));
  });
};
