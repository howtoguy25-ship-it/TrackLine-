// Waze-match 4 §8: the trip sheet's progress line -- start arrow on the left, destination pin on the
// right, your live position moving along it, and the real reports / closures on the road ahead
// placed where they are. Pure; tested in __tests__/wazeMatch4/tripSheet.test.tsx.

export interface ProgressEvent<K extends string = string> {
  key: string;
  kind: K;
  /** Metres from you along the route (nav/ahead). */
  aheadM: number;
}

export interface TripProgress<K extends string = string> {
  /** Where you are, 0 (start) .. 1 (destination). */
  position: number;
  /** Each event still ahead, at its own place on the line (never before you, never past the end). */
  marks: (ProgressEvent<K> & { fraction: number })[];
}

/**
 * `travelledM`: how far you've driven; `remainingM`: how far is left. Events further than the
 * destination, or behind you, aren't on the line. No distances yet: you're at the start.
 */
export function tripProgress<K extends string>(travelledM: number, remainingM: number, events: readonly ProgressEvent<K>[]): TripProgress<K> {
  const done = Math.max(0, Number.isFinite(travelledM) ? travelledM : 0);
  const left = Math.max(0, Number.isFinite(remainingM) ? remainingM : 0);
  const total = done + left;
  if (total <= 0) return { position: 0, marks: [] };
  const position = done / total;
  const marks = events
    .filter((e) => Number.isFinite(e.aheadM) && e.aheadM >= 0 && e.aheadM <= left)
    .map((e) => ({ ...e, fraction: (done + e.aheadM) / total }));
  return { position, marks };
}
