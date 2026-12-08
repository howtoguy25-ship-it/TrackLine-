// One layout for every window size, decided by the WINDOW's width (release gate add-on A), so an
// iPad in Split View or Slide Over, a Stage Manager window and a landscape phone all get the
// layout that fits the space they actually have. The map always fills the whole window.
//
//   phone   < 600 pt     sheets along the bottom, full width; instruction bar across the top
//   card    600-1000 pt  the sheet is a floating card (max 420 pt) at the bottom-left; the
//                        instruction bar is top-left, max 560 pt; the map stays full screen
//   panel   > 1000 pt    a side panel on the left (360-420 pt) holds search, routes and the trip
//                        sheet, with the ETA bar at its foot; the instruction bar sits top-left
//                        over the map beside it; controls stay on the right edge; the map camera
//                        keeps the panel clear so the route and arrow centre in what's visible
//
// Built from the window size and the safe areas (never device names). Pure; tested in
// __tests__/layout/screenLayout.test.ts.

export type LayoutKind = "phone" | "card" | "panel";

export interface Insets {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface ScreenLayout {
  kind: LayoutKind;
  width: number;
  height: number;
  landscape: boolean;
  /** Sheets: along the bottom (full width), a floating card, or the left panel. */
  panel: { side: "bottom" | "card" | "left"; left: number; width: number };
  /** The navigation instruction bar's horizontal extent. */
  instructionBar: { left: number; width: number };
  /** The ETA bar during navigation. */
  etaBar: { left: number; width: number };
  /** Space the map camera should keep clear on the left (the panel), so the arrow is centred in what's visible. */
  mapPaddingLeft: number;
  /** Readable width for full-screen pages (Settings, Menu...) so they never stretch edge to edge. */
  pageMaxWidth: number;
}

/** A window narrower than this is laid out as a phone. */
export const CARD_MIN_WIDTH = 600;
/** Wider than this gets the side panel. */
export const PANEL_MIN_WIDTH = 1000;
/** Shortest side at or above this is a tablet device (orientation rules only; layout uses the window). */
export const TABLET_MIN_SHORT_SIDE = 600;
export const CARD_MAX = 420;
export const INSTRUCTION_MAX = 560;
export const PANEL_MIN = 360;
export const PANEL_MAX = 420;
/** The gap between the panel and the window edge (and the safe area). */
export const PANEL_MARGIN = 12;
/** The right-hand control column (compass, Report, Re-centre): 64 pt plus its margin. */
export const RIGHT_COLUMN = 80;
/** Full-screen pages are at most this wide, centred. */
export const PAGE_MAX_WIDTH = 720;

export function layoutKind(width: number): LayoutKind {
  if (width < CARD_MIN_WIDTH) return "phone";
  if (width <= PANEL_MIN_WIDTH) return "card";
  return "panel";
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function screenLayout(
  width: number,
  height: number,
  insets: Insets = { top: 0, bottom: 0, left: 0, right: 0 },
  _platform: string = "ios",
  forceKind?: LayoutKind
): ScreenLayout {
  const kind = forceKind ?? layoutKind(width);
  const landscape = width > height;
  const pageMaxWidth = Math.min(width, PAGE_MAX_WIDTH);
  if (kind === "phone") {
    return {
      kind,
      width,
      height,
      landscape,
      panel: { side: "bottom", left: 0, width },
      instructionBar: { left: 0, width },
      etaBar: { left: 0, width },
      mapPaddingLeft: 0,
      pageMaxWidth,
    };
  }
  const left = insets.left + PANEL_MARGIN;
  // Room to the right of `x` before the control column.
  const roomFrom = (x: number) => Math.max(0, width - insets.right - RIGHT_COLUMN - x);
  if (kind === "card") {
    const cardWidth = Math.round(Math.min(CARD_MAX, roomFrom(left)));
    return {
      kind,
      width,
      height,
      landscape,
      panel: { side: "card", left, width: cardWidth },
      instructionBar: { left, width: Math.round(Math.min(INSTRUCTION_MAX, roomFrom(left))) },
      etaBar: { left, width: cardWidth },
      // The card covers only the bottom-left corner: the camera keeps the bottom clear (as on a
      // phone, from the sheet's height), not a whole column.
      mapPaddingLeft: 0,
      pageMaxWidth,
    };
  }
  const panelWidth = Math.round(clamp(width * 0.32, PANEL_MIN, PANEL_MAX));
  const barLeft = left + panelWidth + PANEL_MARGIN;
  return {
    kind,
    width,
    height,
    landscape,
    panel: { side: "left", left, width: panelWidth },
    instructionBar: { left: barLeft, width: Math.round(Math.min(INSTRUCTION_MAX, roomFrom(barLeft))) },
    etaBar: { left, width: panelWidth },
    mapPaddingLeft: left + panelWidth,
    pageMaxWidth,
  };
}

/** Margins that place a bottom-anchored sheet as the card or the left panel (zero on a phone). */
export function sheetMargins(l: ScreenLayout): { marginLeft: number; marginRight: number } {
  if (l.panel.side === "bottom") return { marginLeft: 0, marginRight: 0 };
  return { marginLeft: l.panel.left, marginRight: Math.max(0, l.width - l.panel.left - l.panel.width) };
}

/** Map camera padding with the left panel kept clear (unchanged on a phone or with the card). */
export function withPanelPadding<P extends { top: number; right: number; bottom: number; left: number }>(p: P, l: ScreenLayout): P {
  if (l.panel.side !== "left") return p;
  return { ...p, left: Math.max(p.left, l.mapPaddingLeft) };
}

/**
 * Which way up a screen may turn (react-native-screens' per-screen orientation, the one that
 * actually works -- RootNavigator.tsx's header explains why). The map turns everywhere (a landscape
 * phone is wide enough for the card layout); on a tablet every screen turns; other phone screens
 * stay portrait.
 */
export function screenOrientation(route: string, isTablet: boolean): "all" | "portrait_up" {
  if (isTablet) return "all";
  return route === "Map" || route === "VehicleDetection" ? "all" : "portrait_up";
}
