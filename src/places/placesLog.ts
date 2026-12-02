// Fix pass 8 §1: every Google Places request is logged -- endpoint, field mask, what was asked
// (category types, text, how many route points), the HTTP status and how many places came back --
// so "Food does nothing" can be traced on a real phone (Settings › About › Diagnostics and the
// Sentry log). Never the API key, and never the driver's position.
import { Sentry } from "@/services/sentry";

export interface PlacesRequestLog {
  endpoint: string;
  fieldMask: string;
  kind: "nearby" | "text" | "alongRoute";
  types?: string[];
  query?: string;
  routePoints?: number;
  status: number | "network-error";
  results?: number;
  error?: string;
}

const recent: PlacesRequestLog[] = [];

export function logPlacesRequest(entry: PlacesRequestLog): void {
  recent.unshift(entry);
  recent.length = Math.min(recent.length, 20);
  const line = { ...entry, fieldMask: entry.fieldMask.split(",").length + " fields" };
  try {
    if (typeof entry.status === "number" && entry.status < 400) Sentry.logger.info("places: request", line);
    else Sentry.logger.error("places: request failed", line);
  } catch {
    // Logging must never break a search.
  }
}

/** The last 20 requests, newest first (Diagnostics). */
export function recentPlacesRequests(): readonly PlacesRequestLog[] {
  return recent;
}
