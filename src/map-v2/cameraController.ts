// THE camera owner (permanent fix §2-4). Every camera move in the app goes through here, tagged
// with where it comes from; the state decides whether it's allowed. Root cause of "the map fights
// my zoom": ~40 separate places moved the camera, each checking (or forgetting) its own flag --
// e.g. the home 3D effect re-zoomed to 18.5 on every GPS fix, ignoring a pinch. Now:
//   FOLLOW        home map follows you
//   FREE          you moved the map -- NOTHING moves it automatically (no follow, fit, timer)
//   ROUTE_PREVIEW the route choice: fitted to all routes, never follows your position
//   OVERVIEW      the whole route while driving
//   NAV_FOLLOW    driving: facing the road ahead
// Any gesture -> FREE. Only Recentre (or starting / ending navigation, entering preview) leaves
// FREE. eslint.config.js forbids animateCamera / fitToCoordinates / animateToRegion / setCamera
// outside this file and TrackLineMap. Pure core; tested in __tests__/map/cameraController.test.ts.
import type { CameraLike, LatLng, Region } from "@/map-v2/geo";
import { homeDefaultPose, type ViewMode } from "@/map/viewMode";
import { navFollowPose } from "@/nav/navCamera";

/**
 * Waze-match 4 §1: every path back to "the" view -- app launch, resume, Go now, Re-centre, the
 * end of a drive, closing a sheet / place page, picking a view -- calls CameraController.default().
 * Before, each built its own pose (home ones homeDefaultPose, driving ones navFollowPose with its
 * own flat flag), so the two drifted (45° / 72% vs the arrow above the pill at ~81%).
 */
export type DefaultReason = "launch" | "resume" | "follow" | "goNow" | "recentre" | "endNav" | "sheetClose" | "viewChange";

/** What the default view needs to know, read at the moment it's applied. */
export interface DefaultContext {
  /** Where you are (the steady point at home, the live fix while driving); null = no fix yet. */
  at: LatLng | null;
  /** The way you face: the home heading, or the road's bearing while driving. */
  heading: number;
  viewMode: ViewMode;
  speedKmh: number | null;
  screenHeight: number;
}

/**
 * THE default pose. Heading-up, 50° lean, the speed band's 400-600 m of road ahead while driving
 * (400 m stopped / at home); the arrow's 75% comes from the map padding. North-up and flat follow
 * the driver's saved view mode.
 */
export function defaultCameraPose(ctx: DefaultContext & { at: LatLng }, navigating: boolean): CameraLike {
  if (navigating) {
    const flat = ctx.viewMode !== "headingUp3d";
    return navFollowPose(ctx.at, ctx.viewMode === "northUp" ? 0 : ctx.heading, ctx.speedKmh, flat, ctx.screenHeight);
  }
  return homeDefaultPose(ctx.at, ctx.heading, ctx.viewMode);
}

/** Paths that only re-apply the view while you're still following (never undo a pan). */
const FOLLOW_ONLY: ReadonlySet<DefaultReason> = new Set(["launch", "resume", "follow"]);

export type CameraMode = "FOLLOW" | "FREE" | "ROUTE_PREVIEW" | "OVERVIEW" | "NAV_FOLLOW";

/**
 * follow      the home map keeping you in view (FOLLOW only)
 * navFollow   chase camera, speed zoom, turn close-ups (NAV_FOLLOW only)
 * previewFit  fitting the routes in preview (ROUTE_PREVIEW only)
 * overview    the whole-route view while driving (OVERVIEW only)
 * focus       you asked to look at something (a pin, a place, a search result): always allowed, and
 *             the camera then stays FREE where you looked
 * autoFocus   the app showing what you just opened (nearby results): only from FOLLOW (then FREE),
 *             never once you've moved the map yourself
 * recentre    the Recentre button: back to FOLLOW / NAV_FOLLOW
 * transition  starting / ending navigation or preview: the caller sets the state first
 */
export type MoveSource = "follow" | "navFollow" | "previewFit" | "overview" | "focus" | "autoFocus" | "recentre" | "transition";

export function allowed(mode: CameraMode, source: MoveSource): boolean {
  switch (source) {
    case "follow":
    case "autoFocus":
      return mode === "FOLLOW";
    case "navFollow":
      return mode === "NAV_FOLLOW";
    case "previewFit":
      return mode === "ROUTE_PREVIEW";
    case "overview":
      return mode === "OVERVIEW";
    default:
      return true;
  }
}

/** Navigation: optional auto-recentre after 15 s of no touch, only while moving over 10 km/h. */
export const AUTO_RECENTRE_IDLE_MS = 15_000;
export const AUTO_RECENTRE_MIN_KMH = 10;

export function shouldAutoRecentre(o: { mode: CameraMode; navigating: boolean; settingOn: boolean; speedKmh: number | null; idleMs: number }): boolean {
  return o.mode === "FREE" && o.navigating && o.settingOn && (o.speedKmh ?? 0) > AUTO_RECENTRE_MIN_KMH && o.idleMs >= AUTO_RECENTRE_IDLE_MS;
}

export interface CameraTarget {
  animateCamera(camera: Partial<CameraLike>, options?: { duration?: number }): void;
  animateToRegion(region: Region, duration?: number): void;
  fitToCoordinates(coords: LatLng[], options?: { edgePadding?: Partial<{ top: number; right: number; bottom: number; left: number }>; animated?: boolean; basePadding?: boolean }): void;
}

export class CameraController {
  private mode: CameraMode = "FOLLOW";
  private navigating = false;
  private lastTouchMs = 0;
  private gestureCount = 0;
  private listeners = new Set<(m: CameraMode) => void>();
  private defaultContext: (() => DefaultContext) | null = null;
  /** M2-C exit camera rig: replaces the driving default pose while its flag is on (null = use the default). */
  private navPoseOverride: ((ctx: DefaultContext & { at: LatLng }) => CameraLike | null) | null = null;
  /** The last default view applied, and why (tests and diagnostics). */
  lastDefault: { reason: DefaultReason; pose: CameraLike } | null = null;
  /** `target`: the map's ref (read at move time, so it's fine before the map mounts). */
  constructor(private readonly target: { readonly current: CameraTarget | null }) {}

  get state(): CameraMode {
    return this.mode;
  }

  get isNavigating(): boolean {
    return this.navigating;
  }

  onChange(l: (m: CameraMode) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private set(m: CameraMode, nowMs = Date.now()) {
    if (m === this.mode) return;
    // Entering FREE counts as a touch for the idle clock (a gesture, or a button that showed
    // you something): the navigation auto-recentre waits 15 s from here.
    if (m === "FREE") this.lastTouchMs = Math.max(this.lastTouchMs, nowMs);
    this.mode = m;
    this.listeners.forEach((l) => l(m));
  }

  /** Explicit transitions (start/end navigation, enter/leave preview, overview on/off). */
  setMode(m: CameraMode, navigating = this.navigating): void {
    this.navigating = navigating;
    this.set(m);
  }

  /** Any user gesture on the map: pinch, pan, rotate, tilt, double-tap. */
  gesture(nowMs = Date.now()): void {
    this.lastTouchMs = nowMs;
    this.gestureCount += 1;
    this.set("FREE", nowMs);
  }

  /** How many gestures so far: lets a temporary view (the alert card) tell if you moved the map. */
  get gestures(): number {
    return this.gestureCount;
  }

  /** Time since the map was last touched (for the navigation auto-recentre). */
  idleMs(nowMs = Date.now()): number {
    return nowMs - this.lastTouchMs;
  }

  /** The Recentre button: back to following (driving or not). */
  recentre(): CameraMode {
    this.set(this.navigating ? "NAV_FOLLOW" : "FOLLOW");
    return this.mode;
  }

  private gate(source: MoveSource): CameraTarget | null {
    if (!allowed(this.mode, source)) return null;
    if ((source === "focus" || source === "autoFocus") && (this.mode === "FOLLOW" || this.mode === "NAV_FOLLOW")) this.set("FREE");
    return this.target.current;
  }

  /** The screen tells the controller where "the default view" is (refs read at apply time). */
  setDefaultContext(fn: () => DefaultContext): void {
    this.defaultContext = fn;
  }

  setNavPoseOverride(fn: ((ctx: DefaultContext & { at: LatLng }) => CameraLike | null) | null): void {
    this.navPoseOverride = fn;
  }

  /**
   * THE default view. Launch / resume / follow re-apply it only while following (a pan stays
   * put); every other reason is a request to see it, so it also returns to following
   * (NAV_FOLLOW while driving). `over` replaces parts of the context (Go now's start bearing).
   * Returns the pose applied, or null (no fix, or refused because you'd moved the map).
   */
  default(reason: DefaultReason, opts: { duration?: number; over?: Partial<DefaultContext> } = {}): CameraLike | null {
    const base = this.defaultContext?.();
    if (!base) return null;
    const ctx = { ...base, ...opts.over };
    if (!ctx.at) return null;
    const followOnly = FOLLOW_ONLY.has(reason);
    if (!followOnly) this.set(this.navigating ? "NAV_FOLLOW" : "FOLLOW");
    const withAt = { ...ctx, at: ctx.at };
    const pose = (this.navigating && this.navPoseOverride?.(withAt)) || defaultCameraPose(withAt, this.navigating);
    const source: MoveSource = followOnly ? (this.navigating ? "navFollow" : "follow") : "transition";
    if (!this.move(source, pose, { duration: opts.duration ?? 600 })) return null;
    this.lastDefault = { reason, pose };
    return pose;
  }

  /** Moves the camera if `source` is allowed now. Returns whether it moved. */
  move(source: MoveSource, camera: Partial<CameraLike>, options?: { duration?: number }): boolean {
    const t = this.gate(source);
    if (!t) return false;
    t.animateCamera(camera, options);
    return true;
  }

  fit(source: MoveSource, coords: LatLng[], options?: Parameters<CameraTarget["fitToCoordinates"]>[1]): boolean {
    const t = this.gate(source);
    if (!t || coords.length === 0) return false;
    t.fitToCoordinates(coords, options);
    return true;
  }

  region(source: MoveSource, region: Region, duration?: number): boolean {
    const t = this.gate(source);
    if (!t) return false;
    t.animateToRegion(region, duration);
    return true;
  }
}
