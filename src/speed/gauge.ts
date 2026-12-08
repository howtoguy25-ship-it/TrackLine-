// Waze-match 4 §5: the speedometer gauge (our own design, Waze-style layout). A dark round dial
// with a tick ring around ~270° (a small tick every 5 km/h, a longer one every 20), a coloured arc
// that fills with the current speed -- teal, amber near the limit, red past the warning threshold
// -- and the big number with a small "km/h". Pure geometry and colours; drawn by LiveSpeedometer.

export const GAUGE_SIZE = 72;
/** The ring's sweep: 270°, open at the bottom, from 135° (lower left) clockwise to 45°. */
export const GAUGE_SWEEP_DEG = 270;
export const GAUGE_START_DEG = 135;
/** Top of the scale, in the unit shown (the arc stays full beyond it). */
export const GAUGE_MAX = { "km/h": 140, mph: 90 } as const;
export const TICK_MINOR = 5;
export const TICK_MAJOR = 20;

export const GAUGE_COLOURS = {
  dial: "#1C1D20",
  track: "rgba(255,255,255,0.16)",
  tick: "rgba(255,255,255,0.38)",
  tickMajor: "rgba(255,255,255,0.75)",
  teal: "#1EC8B4",
  amber: "#FFB020",
  red: "#FF4D55",
} as const;

/** Within this many (shown units) under the limit, the arc turns amber. */
export const NEAR_LIMIT = 5;

export type GaugeTone = "teal" | "amber" | "red";

/**
 * Teal normally; amber from NEAR_LIMIT under the limit up to the warning threshold over it; red at
 * or past the threshold (the same rule as the chime). No limit known: always teal.
 */
export function gaugeTone(speed: number, limit: number | null, thresholdOver: number): GaugeTone {
  if (limit == null) return "teal";
  const over = speed - limit;
  if (over >= thresholdOver) return "red";
  if (over >= -NEAR_LIMIT) return "amber";
  return "teal";
}

/** How much of the ring the arc fills, 0..1. */
export function gaugeFraction(speed: number, unit: "km/h" | "mph" = "km/h"): number {
  if (!Number.isFinite(speed) || speed <= 0) return 0;
  return Math.min(1, speed / GAUGE_MAX[unit]);
}

const rad = (deg: number) => (deg * Math.PI) / 180;
/** A point at `deg` (clockwise from +x, SVG y down) on a circle of radius r around (c, c). */
export function polar(c: number, r: number, deg: number): { x: number; y: number } {
  return { x: c + r * Math.cos(rad(deg)), y: c + r * Math.sin(rad(deg)) };
}

export interface Tick {
  value: number;
  deg: number;
  major: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The tick ring: one tick per TICK_MINOR up to the scale's top, longer every TICK_MAJOR. */
export function gaugeTicks(size = GAUGE_SIZE, unit: "km/h" | "mph" = "km/h"): Tick[] {
  const c = size / 2;
  const outer = c - 6;
  const max = GAUGE_MAX[unit];
  const out: Tick[] = [];
  for (let v = 0; v <= max; v += TICK_MINOR) {
    const major = v % TICK_MAJOR === 0;
    const deg = GAUGE_START_DEG + (GAUGE_SWEEP_DEG * v) / max;
    const a = polar(c, outer, deg);
    const b = polar(c, outer - (major ? 6 : 3), deg);
    out.push({ value: v, deg, major, x1: round(a.x), y1: round(a.y), x2: round(b.x), y2: round(b.y) });
  }
  return out;
}

/** The arc's radius: just outside the ticks, inside the dial's edge. */
export function arcRadius(size = GAUGE_SIZE): number {
  return size / 2 - 3;
}

/** SVG path for the arc from the start of the scale to `fraction` of the sweep ("" when empty). */
export function gaugeArcPath(fraction: number, size = GAUGE_SIZE): string {
  const f = Math.max(0, Math.min(1, fraction));
  if (f <= 0) return "";
  const c = size / 2;
  const r = arcRadius(size);
  const end = GAUGE_START_DEG + GAUGE_SWEEP_DEG * f;
  const a = polar(c, r, GAUGE_START_DEG);
  const b = polar(c, r, end);
  const large = GAUGE_SWEEP_DEG * f > 180 ? 1 : 0;
  return `M ${round(a.x)} ${round(a.y)} A ${r} ${r} 0 ${large} 1 ${round(b.x)} ${round(b.y)}`;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
