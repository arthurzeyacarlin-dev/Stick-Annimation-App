// (Dec 4, Arthur: "when I play the animation, sometimes the thing itself is a bit laggy, like it teleports a little, it's still going in the
// direction it is, but it's a little up, down, left, right") THE JIGGLE. Where his drawing rides on a figure, its place is found again on
// every picture, a few pixels off each time (measured: 4 px median on the trampoline clip). Played, that is a wobble. Here each place is
// laid on a smooth curve through its neighbours (two each side, a curve, not a line, so a real swing or a fast flip keeps its shape), and
// a place the curve would move far stays where it was found (a real sudden move is never smoothed away). His own drags and his own
// picture never move. Rows: [picture, dx, dy, turn in degrees, size]; a row with size 0 is "not there" and splits the clip.

/** Savitzky-Golay, quadratic, 5 points: keeps a steady move and a steady turn exactly, takes the wobble out */
const SG = [-3, 12, 17, 12, -3].map((w) => w / 35);

export function smoothPlaces(rows: readonly (readonly number[])[], fixed: ReadonlySet<number>, far = 14): number[][] {
  const out = rows.map((r) => [...r]);
  const live = out.filter((r) => r[0] >= 0 && (r[4] ?? 0) > 0).sort((a, b) => a[0] - b[0]);
  // runs of pictures next to each other
  const runs: number[][][] = []; let run: number[][] = [];
  for (const r of live) { if (run.length && r[0] !== run[run.length - 1][0] + 1) { runs.push(run); run = []; } run.push(r); }
  if (run.length) runs.push(run);
  for (const rr of runs) {
    if (rr.length < 5) continue;
    // the turn without its jump at 180 / -180
    const turn: number[] = []; for (let k = 0; k < rr.length; k += 1) { let t = rr[k][3]; if (k) { while (t - turn[k - 1] > 180) t -= 360; while (t - turn[k - 1] < -180) t += 360; } turn.push(t); }
    const col = (c: number) => rr.map((r, k) => (c === 3 ? turn[k] : r[c]));
    const cols = [1, 2, 3, 4].map(col);
    // (first the single jumps: one picture off while the pictures each side of it agree. A real fast move goes on the next pictures too,
    // so there the two sides are far apart and nothing is changed)
    for (let k = 2; k < rr.length - 2; k += 1) {
      if (fixed.has(rr[k][0])) continue;
      const p = [0, 1].map((c) => (-cols[c][k - 2] + 4 * cols[c][k - 1] + 4 * cols[c][k + 1] - cols[c][k + 2]) / 6);
      const dev = Math.hypot(cols[0][k] - p[0], cols[1][k] - p[1]), span = Math.hypot(cols[0][k + 1] - cols[0][k - 1], cols[1][k + 1] - cols[1][k - 1]);
      if (dev > 5 && dev > 0.75 * span) { cols[0][k] = p[0]; cols[1][k] = p[1]; }
    }
    const next = cols.map((v) => v.slice());
    for (let k = 2; k < rr.length - 2; k += 1) {
      if (fixed.has(rr[k][0])) continue;
      const s = cols.map((v) => SG.reduce((a, w, j) => a + w * v[k - 2 + j], 0));
      // (a place the curve would move far is a real sudden move: it stays)
      if (Math.hypot(s[0] - cols[0][k], s[1] - cols[1][k]) > far || Math.abs(s[2] - cols[2][k]) > 20) continue;
      for (let c = 0; c < 4; c += 1) next[c][k] = s[c];
    }
    for (let k = 0; k < rr.length; k += 1) { rr[k][1] = Math.round(next[0][k]); rr[k][2] = Math.round(next[1][k]); let t = next[2][k]; while (t > 180) t -= 360; while (t <= -180) t += 360; rr[k][3] = Math.round(t * 10) / 10; rr[k][4] = Math.round(next[3][k] * 1000) / 1000; }
  }
  return out;
}
