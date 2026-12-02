// Fix pass 9 §4: a suburb (or town / postcode area) picked from search is shown as its area, not
// as a red dot. Root cause of the dot: onPlaceChosen treated every place like a shop -- zoom 16
// on its centre point with the "place-page" pin -- so a suburb was a red dot in the middle of
// nowhere. Now an area place gets its OFFICIAL boundary (ABS ASGS 2021 Suburbs and Localities,
// services/suburbBoundary.ts) drawn as a light fill with an outline and glow, its name centred,
// and the camera fits it once. Pure; tested in __tests__/fixPass9/suburbHighlight.test.ts.

/** Google place types that are an area, not a point. */
const AREA_TYPES = new Set([
  "locality",
  "sublocality",
  "sublocality_level_1",
  "sublocality_level_2",
  "neighborhood",
  "postal_code",
  "administrative_area_level_3",
  "administrative_area_level_4",
  "colloquial_area",
]);

export function isAreaPlace(types: readonly string[] | undefined): boolean {
  return !!types && types.some((t) => AREA_TYPES.has(t));
}

/** "Punchbowl (Canterbury-Bankstown - NSW)" -> "Punchbowl". */
export function cleanSuburbName(absName: string): string {
  return absName.replace(/\s*\([^)]*\)\s*$/, "").trim();
}

export const HIGHLIGHT_STYLE = {
  /** Light blue, ~15% fill. */
  fillColor: "#3B8EF0",
  fillOpacity: 0.15,
  /** 2 pt outline. */
  lineColor: "#2F7BE0",
  lineWidth: 2,
  /** Soft glow just outside the outline. */
  glowWidth: 10,
  glowOpacity: 0.25,
  glowBlur: 6,
} as const;

/** The place page's sheet covers this share of the screen (PlacePage.PLACE_PAGE_SHEET_FRACTION). */
const PLACE_SHEET_FRACTION = 0.6;
/** Room for the place page's back / close buttons under the status bar. */
const PLACE_TOP_BUTTONS = 72;
const FIT_MARGIN = 24;

/**
 * The whole padding for fitting a suburb above the place page, used ON ITS OWN (basePadding
 * false). Root cause of the close-up in the fix pass 9 §4 recording: the fit's padding was stacked
 * on the screen's padding (which already keeps the sheet clear), leaving Mapbox too little room,
 * and it answered with a street-level close-up -- the same trap fix pass 8 found for the add-stop
 * preview. Pure; tested in __tests__/fixPass9/suburbHighlight.test.ts.
 */
export function suburbFitPadding(windowHeight: number, topInset: number): { top: number; right: number; bottom: number; left: number } {
  return {
    top: topInset + PLACE_TOP_BUTTONS,
    right: FIT_MARGIN,
    bottom: Math.round(windowHeight * PLACE_SHEET_FRACTION) + FIT_MARGIN,
    left: FIT_MARGIN,
  };
}

type Ring = number[][];
type Poly = Ring[];

function polys(geometry: GeoJSON.Geometry): Poly[] {
  if (geometry.type === "Polygon") return [geometry.coordinates as Poly];
  if (geometry.type === "MultiPolygon") return geometry.coordinates as Poly[];
  return [];
}

/** The box around the area, for a one-off camera fit. */
export function areaBounds(geometry: GeoJSON.Geometry): { ne: [number, number]; sw: [number, number] } | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of polys(geometry))
    for (const [x, y] of p[0] ?? []) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  return Number.isFinite(minX) ? { ne: [maxX, maxY], sw: [minX, minY] } : null;
}

function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
}

function ringCentroid(r: Ring): [number, number] {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
    a += f;
    cx += (r[j][0] + r[i][0]) * f;
    cy += (r[j][1] + r[i][1]) * f;
  }
  if (a === 0) return [r[0][0], r[0][1]];
  return [cx / (3 * a), cy / (3 * a)];
}

export function pointInRing([x, y]: [number, number], r: Ring): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Where the name goes: the centre of the largest part -- or, for an odd (L-shaped) suburb whose
 * centre falls outside it, the place's own point (which Google puts inside).
 */
export function labelPoint(geometry: GeoJSON.Geometry, fallback: [number, number]): [number, number] {
  const largest = polys(geometry).sort((a, b) => ringArea(b[0] ?? []) - ringArea(a[0] ?? []))[0];
  if (!largest?.[0]?.length) return fallback;
  const c = ringCentroid(largest[0]);
  return pointInRing(c, largest[0]) ? c : fallback;
}
