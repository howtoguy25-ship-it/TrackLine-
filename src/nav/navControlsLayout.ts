// Where every floating control sits while driving, in one place, so they can't overlap again:
//   top-left:     Compass (52), under the top instruction bar
//   top-right:    Audio player (52), Sound (52), Voice command (52), a column under the bar
//   bottom-left:  speed limit sign (56, on top) → 12 gap → speedometer (84), above the bottom bar
//   bottom-right: Report (56), above the bar; in FREE (after panning) Re-centre (a round 56 button,
//                 fix pass 7 §4) right above Report, in the same column -- its space is kept free
//                 even before it shows, so nothing jumps, and it is never near the speedometer
//   centre:       the street chip just above the bar, and the info banner ("Hazard reported
//                 ahead · 800 m") above that, between the two bottom columns
// The re-centre button used to sit bottom-LEFT above the bar, exactly where the speedometer is.
// Pure, tested on 320 / 375 / 390 / 430 pt widths (__tests__/nav/navControls.test.tsx).
import { NAV_ARROW_FRACTION } from "@/nav/navCamera";

export const CONTROL_GAP = 12;
export const SIDE_MARGIN = 16;
// Fix pass 8 §2: a smaller, neater pair, side by side: the dial 64, the sign 48 to its right,
// 10 apart, bottoms level (they used to be 84 and 56, the sign stacked on top).
export const SPEED_SIGN_SIZE = 48;
export const SPEEDOMETER_SIZE = 64;
export const SPEED_SIGN_GAP = 10;
/** The street chip needs this much room between the bottom columns, else it rides above them. */
export const MIN_CHIP_LANE = 80;
/** The info banner ("Hazard ahead · 800 m") needs this much, else it rides above the speed pair. */
export const MIN_INFO_LANE = 110;
export const REPORT_SIZE = 56;
export const RECENTER_SIZE = 52;
/** Re-centre: a round button above Report in the right column (fix pass 7 §4). */
export const RECENTER_BUTTON = 56;
export const SOUND_SIZE = 52;
export const COMPASS_SIZE = 52;
export const STREET_CHIP_HEIGHT = 28;
export const INFO_BANNER_HEIGHT = 44;
/** The ahead-alert banner (under the turn instruction): 12pt side margins, its usual height, how far it slides down. */
export const AHEAD_BANNER_MARGIN = 12;
export const AHEAD_BANNER_HEIGHT = 88;
export const AHEAD_BANNER_SLIDE = 12;
/** Waze sweep Q: the average-speed zone card, above the speed pair, exactly as wide as it. */
export const AVG_ZONE_WIDTH = SPEEDOMETER_SIZE + SPEED_SIGN_GAP + SPEED_SIGN_SIZE;
export const AVG_ZONE_HEIGHT = 82;

/** How far the top controls (compass, sound, voice) move down to make room for a banner of this height. */
export function aheadRoom(bannerHeight: number): number {
  return bannerHeight + CONTROL_GAP;
}

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface NavLayoutInput {
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  /** The bottom ETA bar's measured height (without the safe area). */
  bottomBarHeight: number;
  /** The top instruction bar's measured height (without the safe area). */
  topBarHeight: number;
  showSpeedLimit: boolean;
  showRecenter: boolean;
  showCompass?: boolean;
  showAudioPlayer?: boolean;
  showSound?: boolean;
  showVoice?: boolean;
  showStreetChip?: boolean;
  showInfoBanner?: boolean;
  /** Inside an average-speed zone: its card, at the top of the left column. */
  showAvgZone?: boolean;
  /**
   * The ahead-alert banner (above the bottom bar, full width minus 12): the bottom controls first
   * rise by `raiseBy` (0 up to the banner's height + 12), and only once they're all the way up does
   * the banner slide in (`aheadBanner.progress` 0..1, the last 12pt of travel + fade). So nothing
   * overlaps at any frame of the animation (checked frame by frame in the tests).
   */
  raiseBy?: number;
  /** The ahead banner under the turn instruction: the top controls move down by this (its height + 12). */
  dropBy?: number;
  aheadBanner?: { height: number; progress: number } | null;
}

export type NavControl =
  | "speedLimit"
  | "speedometer"
  | "report"
  | "recenter"
  | "compass"
  | "audioPlayer"
  | "sound"
  | "voice"
  | "streetChip"
  | "infoBanner"
  | "avgZone"
  | "aheadBanner"
  | "bottomBar"
  | "topBar";

/** Distance from the screen bottom to the bottom edge of the lowest floating controls. */
export function controlsBottom(safeBottom: number, bottomBarHeight: number): number {
  return safeBottom + bottomBarHeight + CONTROL_GAP;
}

/** The space between the bottom-left and bottom-right columns (street chip, info banner). */
export function centreLane(width: number): { left: number; right: number } {
  const left = SIDE_MARGIN + SPEEDOMETER_SIZE + CONTROL_GAP;
  const right = width - SIDE_MARGIN - REPORT_SIZE - CONTROL_GAP;
  return { left, right };
}

/** Top of the top-right / top-left columns: 12 below the safe area + the top bar + 12. */
export function topColumnTop(safeTop: number, topBarHeight: number): number {
  return safeTop + topBarHeight + CONTROL_GAP * 2;
}

export function navControlFrames(i: NavLayoutInput): Partial<Record<NavControl, Frame>> {
  const base = i.height - controlsBottom(i.safeBottom, i.bottomBarHeight) - (i.raiseBy ?? 0);
  const out: Partial<Record<NavControl, Frame>> = {};
  if (i.aheadBanner && i.aheadBanner.progress > 0) {
    // Just under the turn instruction; slides down its last 12pt as it fades in.
    const p = Math.min(1, i.aheadBanner.progress);
    out.aheadBanner = {
      x: AHEAD_BANNER_MARGIN,
      y: i.safeTop + i.topBarHeight + CONTROL_GAP - (1 - p) * AHEAD_BANNER_SLIDE,
      width: i.width - AHEAD_BANNER_MARGIN * 2,
      height: i.aheadBanner.height,
    };
  }
  out.bottomBar = { x: 0, y: i.height - i.safeBottom - i.bottomBarHeight, width: i.width, height: i.bottomBarHeight + i.safeBottom };
  out.topBar = { x: 0, y: 0, width: i.width, height: i.safeTop + i.topBarHeight };
  // The left column stays put: Re-centre lives in the right column now.
  const leftBase = base;
  out.speedometer = { x: SIDE_MARGIN, y: leftBase - SPEEDOMETER_SIZE, width: SPEEDOMETER_SIZE, height: SPEEDOMETER_SIZE };
  const top = topColumnTop(i.safeTop, i.topBarHeight) + (i.dropBy ?? 0);
  const compassWanted = i.showCompass !== false;
  // Fix pass 8 §2: the sign always sits to the RIGHT of the dial, 10 apart, bottoms level.
  const signBeside = !!i.showSpeedLimit;
  if (i.showSpeedLimit) out.speedLimit = { x: SIDE_MARGIN + SPEEDOMETER_SIZE + SPEED_SIGN_GAP, y: leftBase - SPEED_SIGN_SIZE, width: SPEED_SIGN_SIZE, height: SPEED_SIGN_SIZE };
  out.report = { x: i.width - SIDE_MARGIN - REPORT_SIZE, y: base - REPORT_SIZE, width: REPORT_SIZE, height: REPORT_SIZE };
  const recenterY = base - REPORT_SIZE - CONTROL_GAP - RECENTER_BUTTON;
  if (i.showRecenter) out.recenter = { x: i.width - SIDE_MARGIN - RECENTER_BUTTON, y: recenterY, width: RECENTER_BUTTON, height: RECENTER_BUTTON };
  // The left column's highest point (the dial; the sign beside it is lower).
  const lane = centreLane(i.width);
  if (signBeside) lane.left = SIDE_MARGIN + SPEEDOMETER_SIZE + SPEED_SIGN_GAP + SPEED_SIGN_SIZE + CONTROL_GAP;
  // On a narrow phone the gap left between the speed pair and Report is too small for the street
  // chip: it rides above the speed pair instead, across to Report's column.
  const laneWidth = lane.right - lane.left;
  const chipAbove = i.width > 0 && laneWidth < MIN_CHIP_LANE;
  // Above the speed pair, from the left edge across to Report's column (narrow phones only).
  const infoAbove = !!i.showInfoBanner && (chipAbove || laneWidth < MIN_INFO_LANE);
  let aboveY = out.speedometer.y;
  if (chipAbove && i.showStreetChip) aboveY -= CONTROL_GAP + STREET_CHIP_HEIGHT;
  if (infoAbove) aboveY -= CONTROL_GAP + INFO_BANNER_HEIGHT;
  // The average-speed zone card tops the left column (no wider than the speed pair, so it never
  // reaches into the centre lane where the chip and banner sit).
  if (i.showAvgZone) {
    aboveY -= CONTROL_GAP + AVG_ZONE_HEIGHT;
    out.avgZone = { x: SIDE_MARGIN, y: aboveY, width: AVG_ZONE_WIDTH, height: AVG_ZONE_HEIGHT };
  }
  const leftTop = aboveY;
  // The compass keeps its place unless a raised column leaves no room (a 4-inch phone with a
  // banner up): then it steps aside until the banner has gone.
  if (compassWanted && top + COMPASS_SIZE + CONTROL_GAP <= leftTop) out.compass = { x: SIDE_MARGIN, y: top, width: COMPASS_SIZE, height: COMPASS_SIZE };
  // Top-right column, top to bottom: audio player, sound, voice command (each only when shown).
  // On a short phone they don't all fit above the space Re-centre needs (kept free even before
  // it shows, so nothing jumps), so the rest continue down the left column under the compass.
  const rightLimit = recenterY - CONTROL_GAP;
  const leftLimit = leftTop - CONTROL_GAP;
  let yRight = top;
  let yLeft = out.compass ? top + COMPASS_SIZE + CONTROL_GAP : top;
  const right = i.width - SIDE_MARGIN - SOUND_SIZE;
  for (const key of ["audioPlayer", "sound", "voice"] as const) {
    const shown = key === "audioPlayer" ? i.showAudioPlayer : key === "sound" ? i.showSound !== false : i.showVoice;
    if (!shown) continue;
    if (yRight + SOUND_SIZE <= rightLimit) {
      out[key] = { x: right, y: yRight, width: SOUND_SIZE, height: SOUND_SIZE };
      yRight += SOUND_SIZE + CONTROL_GAP;
    } else if (yLeft + SOUND_SIZE <= leftLimit) {
      out[key] = { x: SIDE_MARGIN, y: yLeft, width: SOUND_SIZE, height: SOUND_SIZE };
      yLeft += SOUND_SIZE + CONTROL_GAP;
    }
    // Neither fits (not possible on any phone we support; checked in the tests): left out.
  }
  const chipLeft = chipAbove ? SIDE_MARGIN : lane.left;
  const chipBottom = chipAbove ? out.speedometer.y - CONTROL_GAP : base;
  if (i.showStreetChip) out.streetChip = { x: chipLeft, y: chipBottom - STREET_CHIP_HEIGHT, width: lane.right - chipLeft, height: STREET_CHIP_HEIGHT };
  if (i.showInfoBanner) {
    // In the lane: above the chip. Above the speed pair: over the chip if it's up there too.
    const infoLeft = infoAbove ? SIDE_MARGIN : lane.left;
    const bannerBottom = infoAbove
      ? (chipAbove && i.showStreetChip ? chipBottom - STREET_CHIP_HEIGHT : out.speedometer.y) - CONTROL_GAP
      : i.showStreetChip
        ? chipBottom - STREET_CHIP_HEIGHT - CONTROL_GAP
        : chipBottom;
    out.infoBanner = { x: infoLeft, y: bannerBottom - INFO_BANNER_HEIGHT, width: lane.right - infoLeft, height: INFO_BANNER_HEIGHT };
  }
  return out;
}

export function intersects(a: Frame, b: Frame): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Every pair of controls that overlap (should always be empty). */
export function overlaps(frames: Partial<Record<NavControl, Frame>>): string[] {
  const entries = Object.entries(frames) as [NavControl, Frame][];
  const bad: string[] = [];
  for (let a = 0; a < entries.length; a++) {
    for (let b = a + 1; b < entries.length; b++) {
      if (intersects(entries[a][1], entries[b][1])) bad.push(`${entries[a][0]} × ${entries[b][0]}`);
    }
  }
  return bad;
}

/** Pairs closer than the 12pt gap (touching controls count as crowded too). */
export function crowded(frames: Partial<Record<NavControl, Frame>>, gap = CONTROL_GAP): string[] {
  // The speed pair is one unit, 10pt apart by design (fix pass 8 §2); every other pair needs `gap`.
  const pairGap = (a: NavControl, b: NavControl) => ((a === "speedometer" && b === "speedLimit") || (a === "speedLimit" && b === "speedometer") ? Math.min(gap, SPEED_SIGN_GAP) : gap);
  const growBy = (f: Frame, g: number): Frame => ({ x: f.x - g / 2 + 0.5, y: f.y - g / 2 + 0.5, width: f.width + g - 1, height: f.height + g - 1 });
  const entries = (Object.entries(frames) as [NavControl, Frame][]).filter(([k]) => k !== "bottomBar" && k !== "topBar");
  const bad: string[] = [];
  for (let a = 0; a < entries.length; a++) {
    for (let b = a + 1; b < entries.length; b++) {
      const g = pairGap(entries[a][0], entries[b][0]);
      if (intersects(growBy(entries[a][1], g), growBy(entries[b][1], g))) bad.push(`${entries[a][0]} × ${entries[b][0]}`);
    }
  }
  return bad;
}

/** Re-centre's offset above the bottom bar's top edge, for NavBottomBar (sits over Report). */
export const RECENTER_ABOVE_BAR = CONTROL_GAP + REPORT_SIZE + CONTROL_GAP;

/**
 * Top status badges while driving ("Rerouting…", the ride chip, the transit wait): between the
 * compass column on the left and the sound column on the right, never on top of either (fix pass 7
 * §4 -- they used to start 12 pt from the left edge, right over the compass).
 */
export function topBadgeLane(width: number): { left: number; maxWidth: number } {
  const left = SIDE_MARGIN + COMPASS_SIZE + CONTROL_GAP;
  return { left, maxWidth: Math.max(120, width - left - (SIDE_MARGIN + SOUND_SIZE + CONTROL_GAP)) };
}

/** Half the driving arrow's height (assets/map/user-arrow is 44 pt square). */
export const ARROW_HALF = 22;

/**
 * Fix pass 7 §5: where the exit-gate question card sits (distance from the screen bottom to its
 * bottom edge). It is full width, so it goes above BOTH bottom columns at their tallest (speed
 * sign over speedometer; Re-centre over Report), and above the driving arrow (centred at
 * NAV_ARROW_FRACTION of the map height), 12 pt clear of each. Root cause found in the proof
 * render: it was placed above one control height only, so it covered the speed sign and
 * Re-centre, and on an 844 pt phone its bottom edge (y 592) clipped the arrow (586-630).
 */
export function exitCardBottom(i: { windowHeight: number; safeBottom: number; bottomBarHeight: number; reservedBottom?: number }): number {
  // The speed pair, plus the street chip when a narrow phone puts it above them.
  const leftColumn = SPEEDOMETER_SIZE + CONTROL_GAP + STREET_CHIP_HEIGHT;
  const rightColumn = REPORT_SIZE + CONTROL_GAP + RECENTER_BUTTON;
  const aboveControls = controlsBottom(i.safeBottom, i.bottomBarHeight) + Math.max(leftColumn, rightColumn) + CONTROL_GAP;
  const mapHeight = i.windowHeight - (i.reservedBottom ?? 0);
  const arrowTop = NAV_ARROW_FRACTION * mapHeight - ARROW_HALF;
  return Math.max(aboveControls, Math.ceil(i.windowHeight - arrowTop + CONTROL_GAP));
}

/** The exit card's height: 12 + a two-line question (40) + 8 + buttons (44) + 12, rounded up. */
export const EXIT_CARD_HEIGHT = 120;

/**
 * The exit card's full placement: its bottom (exitCardBottom) and its right inset. On a short phone
 * (667 pt) there isn't 120 pt between the bottom columns and a full top-right column (music
 * player, sound, voice), so there the card stops short of that column instead of covering it.
 */
export function exitCardPlacement(i: { windowHeight: number; safeTop: number; safeBottom: number; topBarHeight: number; bottomBarHeight: number; reservedBottom?: number }): { bottom: number; right: number } {
  const bottom = exitCardBottom(i);
  const cardTop = i.windowHeight - bottom - EXIT_CARD_HEIGHT;
  const rightColumnBottom = topColumnTop(i.safeTop, i.topBarHeight) + 3 * SOUND_SIZE + 2 * CONTROL_GAP;
  return { bottom, right: cardTop < rightColumnBottom + CONTROL_GAP ? SIDE_MARGIN + SOUND_SIZE + CONTROL_GAP : EXIT_CARD_SIDE };
}
/** The card's normal side margin (theme spacing.md). */
export const EXIT_CARD_SIDE = 12;
