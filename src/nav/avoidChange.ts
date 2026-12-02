// Fix pass 9 §5: an Avoid switch really changes the route -- and says what happened. Pure;
// tested in __tests__/fixPass9/avoid.test.ts (with recorded Google Routes API responses).
//
// What was wrong (the providers were fine: Google's routeModifiers and Mapbox's `exclude` both
// move Parramatta -> CBD off the M4 onto Victoria Rd, recorded in __tests__/fixtures):
//   * while driving, `(await getRouteChoices(...))[0]` was set as the route even when no route
//     came back -- `setRoute(undefined)` -- instead of keeping the drive;
//   * nothing said "Updating route…" or whether the route actually changed, so a switch whose
//     route was already the best (or had no alternative) looked like it did nothing;
//   * with no route that satisfies the Avoid settings, the preview went empty;
//   * the travel-mode fallback for Drive asked for routes with no Avoid settings at all.
import { ROUTE_AVOID_LABELS, type RouteAvoidKey } from "@/map/routeChoices";

export const AVOID_UPDATING = "Updating route…";

/** Just enough of a route to compare two of them. */
export interface AvoidRoute {
  distanceMeters: number;
  durationSeconds: number;
  tollEstimate?: { hasToll: boolean } | null;
}

export interface AvoidOutcome<R> {
  /** The route to drive / show now (the old one when nothing came back). */
  route: R | null;
  changed: boolean;
  message: string;
}

/** Same road path (the providers re-encode polylines, so compare length and time). */
export function sameRoute(a: AvoidRoute, b: AvoidRoute): boolean {
  return Math.abs(a.distanceMeters - b.distanceMeters) < 30 && Math.abs(a.durationSeconds - b.durationSeconds) < 30;
}

export function avoidChangeOutcome<R extends AvoidRoute>(prev: R | null, fresh: readonly R[], key: RouteAvoidKey, on: boolean): AvoidOutcome<R> {
  const what = ROUTE_AVOID_LABELS[key].toLowerCase();
  const next = fresh[0] ?? null;
  if (!next) {
    return { route: prev, changed: false, message: on ? `No route avoids ${what} from here, so your route is unchanged.` : "Couldn't find a new route, so your route is unchanged." };
  }
  if (on && key === "tolls" && next.tollEstimate?.hasToll) {
    return { route: next, changed: !prev || !sameRoute(prev, next), message: "No toll-free route here: this one still has a toll." };
  }
  if (prev && sameRoute(prev, next)) {
    return { route: next, changed: false, message: on ? `Your route already avoids ${what}.` : `Same route: it's still the best way with ${what} allowed.` };
  }
  return { route: next, changed: true, message: on ? `Route updated to avoid ${what}.` : `Route updated: ${what} allowed again.` };
}
