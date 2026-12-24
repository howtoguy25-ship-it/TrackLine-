// Who other drivers may see, and when the app sends its position -- pure, so tests load it
// without Firebase. The server applies the same visibility rule (firebase/functions/presenceVisibility.js).
import type { VisibilityMode } from "@/services/settings";

/** The server's own "driving" threshold (updatePresence in firebase/functions/index.js). */
export const PRESENCE_MIN_SPEED_KMH = 15;

/**
 * Whether other drivers may see this driver's Tracky. Only "Visible to everyone" -- an old saved
 * "Friends only" hides them (there is no friends list). The server applies the same rule
 * (firebase/functions/presenceVisibility.js).
 */
export function isShownToOthers(visibility: VisibilityMode): boolean {
  return visibility === "everyone";
}

/** The driver's choice and when it was made, sent with every presence call. */
export interface VisibilityChoice {
  visibility: VisibilityMode;
  visibilitySetAt: number;
}

/**
 * Whether the once-a-minute update should go out. While moving it always does; once stopped it
 * goes out only to withdraw a Tracky that is showing -- a parked phone with the app open
 * doesn't call the server every minute for nothing.
 */
export function shouldSendPresence(args: { samples: number; recentMaxKmh: number; showing: boolean }): boolean {
  if (args.samples < 2) return false;
  return args.recentMaxKmh >= PRESENCE_MIN_SPEED_KMH || args.showing;
}
