// The full-screen gate shown until the first real GPS fix (MapScreen). Fix pass 10 §6 recording:
// with no fix it used to spin forever -- no explanation, no way out. Now after SLOW_FIX_MS it says
// why and offers Try again (restarts the location watch) and Location settings. Never a guessed
// position. Tested in __tests__/fixPass10/locationGate.test.ts.
export const SLOW_FIX_MS = 20_000;

export type LocationGate = "none" | "denied" | "finding" | "slow";

export function locationGateState(hasFix: boolean, permissionDenied: boolean, waitedMs: number): LocationGate {
  if (hasFix) return "none";
  if (permissionDenied) return "denied";
  return waitedMs >= SLOW_FIX_MS ? "slow" : "finding";
}

/** Restart delay after the location watch reports an error (it stops itself on iOS). */
export const WATCH_RESTART_MS = 5_000;
