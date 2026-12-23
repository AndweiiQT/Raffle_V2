/**
 * Raffle timeline: how many ships should still be alive t seconds into the battle. The engine follows it (see
 * `schedule` in engine.ts), so the show always runs at normal speed. It depends only on the number of entrants, so
 * it is deterministic and never affects who wins.
 *
 * Defaults (tuned for 250-300 entrants), in seconds:
 *   1. First 10 s: about 70 eliminated (a quarter of the field for smaller crowds).
 *   2. Then about 12.5 eliminated per second until the top 10 remain.
 *   3. Top 10 down to the top 3: about 6 s.
 *   4. The final three: about 5 s.
 */
export const PACE = {
  openingKills: 70,     // eliminated in the opening phase...
  openingSeconds: 10,   // ...over this many seconds
  openingMaxShare: 0.25, // ...but never more than this share of the field (small crowds)
  killsPerSecond: 12.5, // elimination rate from the end of the opening until the top 10 (at the reference crowd)
  referenceCrowd: 250,  // crowds smaller than this get proportionally gentler rates, so the show stays about the same length
  topN: 10,
  topSeconds: 6,        // top 10 -> top 3
  finalN: 3,
  finalSeconds: 5,      // top 3 -> winner
};

/** Corner points [seconds, ships alive] of the schedule for n entrants. */
export function timeline(n: number): [number, number][] {
  const P = PACE;
  const pts: [number, number][] = [[0, n]];
  let t = 0, a = n;
  if (n > P.topN) {
    const kills = Math.min(P.openingKills, Math.round(n * P.openingMaxShare));
    t += (kills / P.openingKills) * P.openingSeconds; a = n - kills; pts.push([t, a]);
    if (a > P.topN) { t += (a - P.topN) / (P.killsPerSecond * Math.min(1, n / P.referenceCrowd)); a = P.topN; pts.push([t, a]); }
  }
  if (a > P.finalN) {
    t += Math.max(2, (P.topSeconds * (a - P.finalN)) / (P.topN - P.finalN)); a = P.finalN; pts.push([t, a]);
  }
  t += P.finalSeconds; pts.push([t, 1]);
  return pts;
}

/** Ships that should still be alive t seconds into the battle. */
export function targetAlive(pts: [number, number][], t: number): number {
  for (let i = 1; i < pts.length; i++) {
    if (t <= pts[i][0]) {
      const [t0, a0] = pts[i - 1], [t1, a1] = pts[i];
      return a0 + ((a1 - a0) * (t - t0)) / (t1 - t0);
    }
  }
  return 1;
}
