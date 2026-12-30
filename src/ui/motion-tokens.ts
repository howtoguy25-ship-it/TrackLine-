// Every motion value the app already uses, named by the job it does. Collected by the M1 audit
// (docs/ui/motion-audit.md) from the components listed next to each token -- nothing here is new.
// Swapped components (src/ui/swap-registry.ts) import their motion from this file only: no inline
// numbers, no new curves, no new durations. Existing components still hold their own literals;
// __tests__/ui/motionTokens.test.ts fails if one of them drifts away from its token.
//
// Durations are milliseconds. Springs are Reanimated (withSpring) configs unless marked RN, which
// are React Native Animated.spring configs.
import { Easing } from "react-native-reanimated";

export const duration = {
  /** Button press-in / press-out scale (the press-scale wrapper in components/ui). */
  press: 120,
  /** Things arriving: fade + 8pt rise (components/ui/Appear.tsx). */
  appear: 180,
  /** Small toast in (HomeMapControls, NavMapControls compass toast). */
  toastIn: 150,
  /** Small toast out (HomeMapControls, NavMapControls compass toast). */
  toastOut: 250,
  /** Plain fade of a map control in or out (NavMapControls recenter, MapSpotlight out). */
  fade: 200,
  /** Street name cross-fade (StreetPill). */
  crossFade: 200,
  /** Alert card slides down from the top (AlertCard), ahead banner enter/leave (nav/ahead/aheadTiming.ts). */
  slide: 220,
  /** Alert card leaves (AlertCard exiting). */
  slideOut: 200,
  /** Ahead banner makes room before it shows (AheadBanner ROOM_MS). */
  makeRoom: 160,
  /** Nav controls re-layout when one appears or goes (NavMapControls LinearTransition). */
  relayout: 160,
  /** Recenter button fades with the camera state (HomeMapControls). */
  controlFade: 220,
  /** Spotlight ring appears (MapSpotlight entering). */
  spotlightIn: 220,
  /** Home info pill slides up / down (HomeInfoPill). */
  pillIn: 280,
  pillOut: 240,
  /** Card leaves by sliding up (AlertStillHereCard exit). */
  cardOut: 220,
  /** Lane guidance fades in under its spring (ExitLaneGuidance). */
  laneFadeIn: 260,
  /** An image fades in once loaded (PlaceInfoSheet), a camera feed fades in (LiveCameraSheet). */
  imageFadeIn: 280,
  feedFadeIn: 250,
  /** Speedometer fades its explainer (LiveSpeedometer). */
  gaugeFade: 350,
  /** Map loading grid fades out (LoadingGrid). */
  loadingOut: 250,
  /** Bottom sheet settle on Android, gorhom default (@gorhom/bottom-sheet constants). */
  sheetTiming: 250,
  /** Mapbox style property transitions (map-v2/styles/buildStyle.ts). */
  styleTransition: 300,
} as const;

/** Attention pulses: scale to `peak`, then back to 1. */
export const pulse = {
  /** Critical ahead-banner icon (AheadBanner). */
  critical: { peak: 1.15, upMs: 160, downMs: 200 },
  /** Speed limit bump when the limit changes (LiveSpeedometer). */
  limitChange: { peak: 1.08, upMs: 120, downMs: 180 },
  /** Emergency vehicle icon, repeating (EmergencyVehicleBanner). */
  siren: { peak: 1.12, upMs: 450, downMs: 450 },
  /** Tracky tap squash (trackys/Tracky.tsx): up, under, settle. */
  squash: { steps: [1.18, 0.9, 1] as const, stepMs: [90, 90, 140] as const },
} as const;

/** Slow loops. */
export const loop = {
  /** Tracky idle bob (trackys/Tracky.tsx): 4pt up and back, 1s each way. */
  bob: { rise: -4, halfMs: 1000 },
  /** Ahead banner distance bar ticks (AheadBanner progress). */
  progressTickMs: 900,
} as const;

export const easing = {
  /** Arrivals: Appear, ahead banner enter. */
  enter: Easing.out(Easing.cubic),
  /** Departures: ahead banner leave, AlertStillHereCard exit. */
  exit: Easing.in(Easing.cubic),
  /** Press feedback (the press-scale wrapper in components/ui). */
  press: Easing.out(Easing.quad),
  /** Idle loops (Tracky bob). */
  idle: Easing.inOut(Easing.sin),
  /** Progress and countdowns (AheadBanner bar, RouteSelection Go now ring). */
  linear: Easing.linear,
  /** Bottom sheet timing on Android, gorhom default. */
  sheet: Easing.out(Easing.exp),
} as const;

export const spring = {
  /** The app's own drag sheets: SimpleBottomSheet, ThreeSnapBottomSheet. */
  sheet: { damping: 32, stiffness: 300, mass: 0.9 },
  /** Cards that drop in from the top: AlertStillHereCard, ExitLaneGuidance. */
  card: { damping: 16, stiffness: 180, mass: 0.9 },
  /** gorhom BottomSheet (MapSheet) on iOS: the library default, never overridden in the app. */
  gorhomSheet: { damping: 500, stiffness: 1000, mass: 3, overshootClamping: true, restDisplacementThreshold: 10, restSpeedThreshold: 10 },
} as const;

/** React Native Animated.spring configs (not Reanimated). */
export const rnSpring = {
  /** Top banners and toasts slide down with a small bounce: AlertBanner, NearbyAlertToast. */
  banner: { bounciness: 6 },
} as const;

/** Distances that are part of a motion, in points. */
export const travel = {
  /** Appear's rise (components/ui/Appear.tsx APPEAR_RISE). */
  appearRise: 8,
} as const;

/** Bottom-sheet drag behaviour. The gorhom sheet (MapSheet) uses library defaults throughout. */
export const sheetDrag = {
  spring: spring.sheet,
  gorhomSpring: spring.gorhomSheet,
  gorhomTiming: { duration: duration.sheetTiming, easing: easing.sheet },
} as const;

/** Map camera moves (MapScreen / map-v2). */
export const camera = {
  /** Instant jump (launch from cache, end of drive without animation). */
  instant: 0,
  /** Heading nudge while following (MapScreen homeHeadingMove). */
  headingNudge: 100,
  /** Short reframes: resume, follow re-centre, placement, route-pick transitions. */
  transition: 300,
  /** Pitch / view toggles (2D ↔ 3D, placement tilt). */
  tilt: 400,
  /** Tilt settles after a pinch (map/tiltCurve.ts TILT_SETTLE_MS). */
  tiltSettle: 450,
  /** Focus on a place, alert, or saved pin at a fixed zoom. */
  focus: 500,
  /** Recentre, route preview fit, alert card camera, 3D pitch-in (nav/offCentreHint RECENTRE_MS, nav/previewCamera PREVIEW_FIT_MS). */
  recentre: 600,
  /** Speed-based zoom while driving. */
  speedZoom: 700,
  /** Start navigation, return home after a drive (nav/navCamera NAV_START_MS, nav/endDrive HOME_RESET_MS). */
  long: 1200,
  /**
   * Exit camera rig recover (M2-C): back to cruise over 3 s. The one motion value NOT taken from an
   * existing component -- it was specified for the rig. Mapbox camera moves ease (they can't
   * spring), so this is an eased move, not a spring.
   */
  recover: 3000,
} as const;

/**
 * Pin drop. The audit found NO pin-drop or pin-bounce animation anywhere in the app: map pins are
 * Mapbox symbol layers drawn without motion (map-v2/layers/PinLayer.tsx, MarkerPin.tsx). Nothing
 * may invent one under rule 2; a swap that needs a "drop and bounce" has nothing to match and must
 * use `none` (appear with the layer) until a pin motion is defined and approved.
 */
export const pinDrop = { none: true } as const;

export const motion = { duration, pulse, loop, easing, spring, rnSpring, travel, sheetDrag, camera, pinDrop } as const;
export default motion;
