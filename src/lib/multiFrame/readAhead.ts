// (Dec 9 night, Arthur: "improve speed to multi-frame") THE SAME READER, A PICTURE OR TWO AHEAD.
// The line follower and the line-end rules walk the clip picture by picture and waited for each picture to be read from the disk before
// they looked at it - a sixth of an erase's time was waiting. While picture k is being worked on, the next ones in the direction of travel
// are already being read. Nothing else changes: every picture is read the same way and the answers are the same, bit for bit. At most a
// handful of pictures are held at a time (a few megabytes), never the clip.
export function readAhead<T>(read: (i: number) => Promise<T>, count: number, ahead = 2): (i: number) => Promise<T> {
  const pre = new Map<number, Promise<T>>(); let last = -1;
  return (i: number) => {
    const dir = last < 0 || i === last ? 0 : i > last ? 1 : -1; last = i;
    const p = pre.get(i) ?? read(i); pre.delete(i);
    if (dir) for (let s = 1; s <= ahead; s += 1) { const k = i + s * dir; if (k < 0 || k >= count || pre.has(k)) continue; const q = read(k); q.catch(() => undefined); pre.set(k, q); }
    if (pre.size > ahead + 2) for (const k of [...pre.keys()]) if ((k - i) * dir <= 0 || Math.abs(k - i) > ahead) pre.delete(k);
    return p;
  };
}

/** the same reader for several walkers at once: a picture one of them has just read (or is reading) is not read again for the next one.
 *  Only the last `keep` pictures are held (a few megabytes). The pictures are only looked at, never written on. */
export function sharedReads<T>(read: (i: number) => Promise<T>, keep = 12): (i: number) => Promise<T> {
  const held = new Map<number, Promise<T>>();
  return (i: number) => { const had = held.get(i); if (had) { held.delete(i); held.set(i, had); return had; }
    const p = read(i); p.catch(() => { if (held.get(i) === p) held.delete(i); }); held.set(i, p);
    if (held.size > keep) for (const k of held.keys()) { held.delete(k); if (held.size <= keep) break; }
    return p; };
}
