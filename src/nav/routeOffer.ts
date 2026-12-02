// When a "faster route" offer may appear. Pure.
//
// Waze sweep: "I was supposed to change freeways and was in the correct position to do it. It
// changed my directions just before I was going to get over" (replica/fixes.md). TrackLine never
// switches the chosen route by itself (an offer needs a tap), but an offer popping up while the
// driver lines up for a turn or exit is the same distraction at the worst moment. So offers
// wait until the manoeuvre is done: only while the approach machine (nav/approach.ts) is
// "normal" -- not approaching, confirming or handling a missed turn.
import type { ApproachPhase } from "@/nav/approach";

export function routeOfferAllowed(phase: ApproachPhase): boolean {
  return phase === "normal";
}
