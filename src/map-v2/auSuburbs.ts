// Australian suburbs (and their postcodes, kept as data), from official ABS data (scripts/build-au-postcodes.py):
// ASGS Edition 3 (2021) Suburbs and Localities + Postal Areas, (c) Australian Bureau of
// Statistics, CC BY 4.0. A suburb has a postcode only where one postal area covers at least 80%
// of it; a suburb split between postcodes shows its name alone (never a guessed number).
import data from "@/data/auSuburbPostcodes.json";

type Row = [string, number, number, string | null, string];

export interface AuSuburb {
  name: string;
  latitude: number;
  longitude: number;
  postcode: string | null;
  state: string;
}

const rows = (data as unknown as { rows: Row[] }).rows;

export function auSuburbs(): AuSuburb[] {
  return rows.map(([name, latitude, longitude, postcode, state]) => ({ name, latitude, longitude, postcode, state }));
}

/** Waze-match 4 §3: a suburb label never runs past this many lines. */
export const SUBURB_LABEL_MAX_LINES = 2;
/** Characters a line holds before it wraps (the label's own width, ~10 ems). */
export const SUBURB_LINE_CHARS = 14;

/**
 * The name drawn on the map: no postcode (Waze-match 4 §3), no ABS bookkeeping prefix
 * ("ACT Remainder - Belconnen" -> "Belconnen"), wrapped onto at most two balanced lines.
 */
export function mapSuburbName(name: string): string {
  const clean = name.replace(/^ACT Remainder - /, "").trim();
  if (clean.length <= SUBURB_LINE_CHARS) return clean;
  const words = clean.split(/\s+/);
  if (words.length < 2) return clean;
  // The break that makes the two lines most even.
  let best = 1;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return `${words.slice(0, best).join(" ")}\n${words.slice(best).join(" ")}`;
}

let cached: GeoJSON.FeatureCollection | null = null;

/** One point per suburb, for the map's label layer (built once): the name only, no postcode. */
export function auSuburbFeatures(): GeoJSON.FeatureCollection {
  if (cached) return cached;
  cached = {
    type: "FeatureCollection",
    features: rows.map(([name, lat, lng], i) => ({
      type: "Feature",
      id: i,
      geometry: { type: "Point", coordinates: [lng, lat] },
      properties: { name: mapSuburbName(name) },
    })),
  };
  return cached;
}

/** A suburb's label text: "Punchbowl" -- never the postcode (Waze-match 4 §3). */
export function suburbLabel(s: Pick<AuSuburb, "name">): string {
  return mapSuburbName(s.name);
}
