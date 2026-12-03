// Fix pass 10 §1 / fix pass 9 §7: ONE default view, used by every place that puts the camera back
// "home": app start (cached spot and first fix), resume, sheet changes, Re-centre, the compass,
// closing a place page and the end of a drive. Pure; tested in __tests__/fixPass10/defaultView.test.ts.
//
// Root cause of "sometimes opens flat / zoomed out with a sideways arrow, or zoomed right in":
// those places each built their own pose -- the map mounted at zoom 17 (not 16.5); the cached
// start spot set a zoom but no tilt or heading (and never told the arrow which way the map faced);
// Re-centre always used 45° even for a driver who chose flat; the end of a drive used a fixed 45°;
// north-up lived in a screen state that was forgotten. Now they all call homeDefaultPose() with
// the driver's saved view mode.
//
// View modes (saved; Re-centre returns to the chosen one):
//   headingUp3d  the default: the map turns with you, leaning 45°, arrow ~72% down the screen
//   northUp      north at the top, flat
//   overhead2d   heading-up, flat (straight down)
import { HOME_FOLLOW_ZOOM } from "@/map/homeMapLogic";

export type ViewMode = "headingUp3d" | "northUp" | "overhead2d";

export const VIEW_MODES: readonly ViewMode[] = ["headingUp3d", "northUp", "overhead2d"];
export const VIEW_MODE_LABEL: Record<ViewMode, string> = { headingUp3d: "Heading-up 3D", northUp: "North-up", overhead2d: "Overhead 2D" };

/** The lean of the default view (Waze-match 4 §1: 50°, the driving camera's). */
export const DEFAULT_PITCH = 50;
/** Never more than this: beyond it the far edge shows sky / unloaded tiles. */
export const MAX_PITCH = 60;
/** The home zoom (Google scale). */
export const HOME_ZOOM = HOME_FOLLOW_ZOOM;
/** The real zoom limits the map allows; nothing else clamps a pinch. */
export const MIN_ZOOM = 3;
export const MAX_ZOOM = 20;

export interface ViewSettings {
  defaultMapViewStyle: "tilted3d" | "flat" | "satellite3d";
  keepNorthUp: boolean;
}

export function viewModeOf(s: ViewSettings): ViewMode {
  if (s.keepNorthUp) return "northUp";
  return s.defaultMapViewStyle === "flat" ? "overhead2d" : "headingUp3d";
}

/** The saved settings for a view mode (persisted through the normal settings store). */
export function settingsForViewMode(m: ViewMode): { defaultMapViewStyle: "tilted3d" | "flat"; keepNorthUp: boolean } {
  if (m === "northUp") return { defaultMapViewStyle: "flat", keepNorthUp: true };
  if (m === "overhead2d") return { defaultMapViewStyle: "flat", keepNorthUp: false };
  return { defaultMapViewStyle: "tilted3d", keepNorthUp: false };
}

export function viewPitch(m: ViewMode): number {
  return m === "headingUp3d" ? DEFAULT_PITCH : 0;
}

export function viewBearing(m: ViewMode, heading: number): number {
  return m === "northUp" ? 0 : ((heading % 360) + 360) % 360;
}

export function clampPitch(p: number): number {
  return Number.isFinite(p) ? Math.max(0, Math.min(MAX_PITCH, p)) : DEFAULT_PITCH;
}

export function clampZoom(z: number): number {
  return Number.isFinite(z) ? Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z)) : HOME_ZOOM;
}

export interface HomePose {
  center: { latitude: number; longitude: number };
  heading: number;
  pitch: number;
  zoom: number;
}

/** THE home view: where you are, facing your way (or north), the mode's lean, zoom 16.5. */
export function homeDefaultPose(center: { latitude: number; longitude: number }, heading: number, mode: ViewMode): HomePose {
  return { center, heading: viewBearing(mode, heading), pitch: viewPitch(mode), zoom: HOME_ZOOM };
}

/** The compass: heading-up <-> north-up (keeping 3D / 2D for heading-up as it was before). */
export function compassNextMode(current: ViewMode, lastHeadingUp: ViewMode): ViewMode {
  if (current === "northUp") return lastHeadingUp === "northUp" ? "headingUp3d" : lastHeadingUp;
  return "northUp";
}
