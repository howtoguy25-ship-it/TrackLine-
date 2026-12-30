// M2-D surface materials, approximated on our own style (decided 30 Dec: not Mapbox Standard).
// Behind the `surfaceMaterials` flag; off = the style is untouched. Pure: TrackLineMap runs the
// finished style JSON through applyMaterials().
//
// What Mapbox can and can't do here (checked against @rnmapbox/maps 10.3 / Maps SDK v11):
// - Line and fill layers have no material: no roughness, specular, normal maps, reflectivity,
//   blend modes or masks. So "PBR asphalt" can't exist; wet roads are approximated by a darker
//   road surface (wet asphalt reads darker), worn paint by breaking each lane dash with small
//   wear gaps and softening its edge, at the specified 0.9 opacity.
// - Painted exit-lane arrows aren't in Mapbox's street data; the app's turn arrow is a navigation
//   overlay and stays crisp. The only road paint we draw is the motorway lane dashes.
// - Shadows come only from a directional light on 3D models / extrusions. There are no gantry
//   data or models, and the arrow is a flat icon, so nothing would cast: no light and no shadow
//   pass are added. Adding lights would also re-light every 2D layer (route, pins, labels) unless
//   each one set an emissive strength, so they stay out until there's a caster.
import { PURPLE, contrastRatio, darken } from "@/theme/colors";

export type MaterialTier = "full" | "reduced";

export interface SurfaceMaterials {
  tier: MaterialTier;
  /** Worn lane paint (full tier only; reduced keeps the plain dashes: "unlit markings"). */
  wornMarkings: boolean;
  /** Wet roads (off in Low Power Mode). */
  wet: boolean;
  /** Always false: no casters exist (see above). */
  shadows: false;
}

/**
 * A15 or newer = full. iPhone14,x is the iPhone 13 family and SE 3 (A15); iPad14,x the iPad mini 6
 * (A15) and later; iPad13,4+ are M1 iPads. Anything else, Android included, is reduced.
 */
export function materialTier(modelId: string | null | undefined, os: string): MaterialTier {
  if (os !== "ios" || !modelId) return "reduced";
  const m = /^(iPhone|iPad)(\d+),(\d+)$/.exec(modelId);
  if (!m) return "reduced";
  const major = Number(m[2]);
  const minor = Number(m[3]);
  if (m[1] === "iPhone") return major >= 14 ? "full" : "reduced";
  return major >= 14 || (major === 13 && minor >= 4) ? "full" : "reduced";
}

/** What to draw, or null when the flag is off. Low Power Mode turns wet roads (and shadows) off. */
export function surfaceMaterials(o: { on: boolean; tier: MaterialTier; lowPowerMode: boolean; raining: boolean }): SurfaceMaterials | null {
  if (!o.on) return null;
  return { tier: o.tier, wornMarkings: o.tier === "full", wet: o.raining && !o.lowPowerMode, shadows: false };
}

/** Each 3-on / 3-off lane dash, broken by two small wear gaps (same 6-unit period as before). */
export const WORN_LANE_DASH = [1.3, 0.25, 0.9, 0.2, 0.35, 3];
export const WORN_LANE_BLUR = 0.4;
export const MARKING_OPACITY = 0.9;
/** The most a wet road surface changes (darker, or lighter as a sheen). */
export const WET_DARKEN = 0.14;
/** The route line's colour: wet roads must never make it harder to see. */
export const ROUTE_COLOUR = PURPLE;
/** Graphics minimum (WCAG 1.4.11). */
export const ROUTE_MIN_CONTRAST = 3;

/** Mix a #RRGGBB colour toward white. */
export function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * amount));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * A road's wet colour: darker (wet asphalt) by as much as WET_DARKEN allows while the route keeps
 * at least 3:1 against it -- or, when the route is already under 3:1 on the dry road (dark
 * themes), never less than it had. Where no darkening passes, a lighter sheen that doesn't lower
 * the route's contrast; where neither does, the dry colour.
 */
export function wetRoadColour(dry: string, route = ROUTE_COLOUR, paint: string[] = []): string {
  const dryContrast = contrastRatio(route, dry);
  const floor = Math.min(ROUTE_MIN_CONTRAST, dryContrast);
  // Paint drawn on this road (motorway lane dashes) must stay at least as visible as when dry.
  const paintOk = (c: string) => paint.every((m) => contrastRatio(m, c) >= contrastRatio(m, dry) - 1e-9);
  for (let a = WET_DARKEN; a > 0.005; a -= 0.01) {
    const c = darken(dry, a);
    if (contrastRatio(route, c) >= floor && paintOk(c)) return c;
  }
  for (let a = WET_DARKEN; a > 0.005; a -= 0.01) {
    const c = lighten(dry, a);
    if (contrastRatio(route, c) >= dryContrast && paintOk(c)) return c;
  }
  return dry;
}

type Layer = { id: string; type: string; paint?: Record<string, unknown> };
type Style = { layers: Layer[] } & Record<string, unknown>;

const ROAD_FILL = /^road-(motorway|trunk|primary|secondary|tertiary|street|minor|service|residential|link)\b/;
const isRoadFill = (l: Layer) => l.type === "line" && ROAD_FILL.test(l.id) && !l.id.startsWith("road-casing") && l.id !== "road-motorway-lanes";

/** The style with the materials applied. Never mutates `style`. */
export function applyMaterials<S extends Style>(style: S, m: SurfaceMaterials | null): S {
  if (!m) return style;
  const laneColour = style.layers.find((l) => l.id === "road-motorway-lanes")?.paint?.["line-color"];
  const lanePaint = typeof laneColour === "string" && /^#[0-9a-fA-F]{6}$/.test(laneColour) ? [laneColour] : [];
  const layers = style.layers.map((l) => {
    if (l.id === "road-motorway-lanes" && m.wornMarkings) {
      const paint = { ...(l.paint ?? {}) };
      paint["line-dasharray"] = WORN_LANE_DASH;
      paint["line-blur"] = WORN_LANE_BLUR;
      paint["line-opacity"] = withMaxOpacity(paint["line-opacity"], MARKING_OPACITY);
      return { ...l, paint };
    }
    if (m.wet && isRoadFill(l) && typeof l.paint?.["line-color"] === "string" && /^#[0-9a-fA-F]{6}$/.test(l.paint["line-color"] as string)) {
      return { ...l, paint: { ...l.paint, "line-color": wetRoadColour(l.paint["line-color"] as string, ROUTE_COLOUR, l.id === "road-motorway" ? lanePaint : []) } };
    }
    return l;
  });
  return { ...style, layers };
}

/** Keep the layer's fade-in, capped at `max` (the lane layer fades in over half a zoom). */
function withMaxOpacity(current: unknown, max: number): unknown {
  if (Array.isArray(current) && current[0] === "interpolate") {
    return current.map((v, i) => (i >= 3 && i % 2 === 0 && typeof v === "number" ? Math.min(v, max) : v));
  }
  return typeof current === "number" ? Math.min(current, max) : max;
}

/** The road fill colours of a style (for contrast checks). */
export function roadFillColours(style: Style): string[] {
  return style.layers.filter(isRoadFill).map((l) => l.paint?.["line-color"]).filter((c): c is string => typeof c === "string");
}

export function worstContrast(colour: string, against: string[]): number {
  return against.reduce((min, c) => Math.min(min, contrastRatio(colour, c)), Infinity);
}
