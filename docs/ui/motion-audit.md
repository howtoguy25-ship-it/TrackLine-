# Motion token audit (M1)

Scope: every animation call in `src/` (Reanimated `withTiming/withSpring/withDelay/withRepeat/
withSequence`, layout `entering/exiting` presets, React Native `Animated.timing/spring`, Mapbox
camera `animationDuration`, style transitions) plus the bottom-sheet library defaults. **129
motion lines in 29 files.** Every value is now a named token in `src/ui/motion-tokens.ts`;
`__tests__/ui/motionTokens.test.ts` ties each token to the literal in the file it came from (39
rows), so a component that drifts fails the suite.

No component was changed by this audit. Existing components keep their literals; only swapped
components (`*.swap.tsx`) must import from the tokens, and the test refuses a motion literal in any
`*.swap.tsx`.

## What the app actually uses

| Group | Token | Value | Where |
|---|---|---|---|
| Press | `duration.press` + `easing.press` | 120 ms, out-quad | PressableScale |
| Appear | `duration.appear`, `travel.appearRise`, `easing.enter` | 180 ms, 8 pt rise, out-cubic | Appear |
| Toasts | `duration.toastIn` / `toastOut` | 150 / 250 ms fade | HomeMapControls, NavMapControls |
| Control fade | `duration.fade`, `controlFade`, `spotlightIn` | 200, 220, 220 ms | NavMapControls, HomeMapControls, MapSpotlight |
| Re-layout | `duration.relayout` | 160 ms linear transition | NavMapControls |
| Top cards | `duration.slide` / `slideOut` | 220 in / 200 out | AlertCard, ahead banner (aheadTiming) |
| Ahead banner | `duration.makeRoom`, `slide`, `easing.enter/exit`, `pulse.critical` | 160 + 220 ms, ×1.15 pulse 160/200 | AheadBanner |
| Pills | `duration.pillIn` / `pillOut` | 280 / 240 ms slide | HomeInfoPill |
| Street name | `duration.crossFade` | 200 ms | StreetPill |
| Card drop-in | `spring.card` | damping 16, stiffness 180, mass 0.9 | AlertStillHereCard, ExitLaneGuidance |
| Card out | `duration.cardOut` + `easing.exit` | 220 ms in-cubic | AlertStillHereCard |
| Banner drop-in | `rnSpring.banner` | RN spring, bounciness 6 | AlertBanner, NearbyAlertToast |
| App's own sheets | `spring.sheet` | damping 32, stiffness 300, mass 0.9 | SimpleBottomSheet, ThreeSnapBottomSheet |
| Map sheets (gorhom) | `spring.gorhomSheet` / `sheetDrag.gorhomTiming` | library default: damping 500, stiffness 1000, mass 3, overshoot clamped (iOS); 250 ms out-exp (Android) | MapSheet (never overridden) |
| Pulses | `pulse.limitChange`, `pulse.siren`, `pulse.squash` | ×1.08 120/180; ×1.12 450/450 loop; 1.18→0.9→1 at 90/90/140 | LiveSpeedometer, EmergencyVehicleBanner, Tracky |
| Loops | `loop.bob`, `loop.progressTickMs` | −4 pt, 1 s each way, in-out-sine; 900 ms linear | Tracky, AheadBanner |
| Fades | `imageFadeIn`, `feedFadeIn`, `gaugeFade`, `loadingOut`, `laneFadeIn` | 280, 250, 350, 250, 260 ms | PlaceInfoSheet, LiveCameraSheet, LiveSpeedometer, LoadingGrid, ExitLaneGuidance |
| Map style | `duration.styleTransition` | 300 ms | buildStyle |
| Camera | `camera.*` | 0, 100, 300, 400, 450, 500, 600, 700, 1200 ms | MapScreen, map-v2, nav/* |

## Findings

1. **No pin drop or pin bounce exists.** Map pins are Mapbox symbol layers drawn with no motion
   (`PinLayer`, `MarkerPin`). Rule 5 ("a pin still drops and bounces") has nothing to match, and rule
   2 forbids inventing one. `pinDrop.none` records this; any swap that wants a pin drop is blocked
   until a pin motion is approved.
2. **Three sheet behaviours, not one.** The map's sheets are gorhom BottomSheet on library defaults
   (critically damped, overshoot clamped — no visible spring on iOS); the app's own
   SimpleBottomSheet / ThreeSnapBottomSheet use a softer spring (32/300/0.9). "The sheet springs"
   means different things depending on which sheet a swap replaces; each swap must use the token of
   the sheet it replaces.
3. **Two animation systems.** Most motion is Reanimated; AlertBanner, NearbyAlertToast,
   AlertStillHereCard, ExitLaneGuidance, LiveSpeedometer, PlaceInfoSheet and LiveCameraSheet use
   React Native `Animated`. `rnSpring.banner` (bounciness 6) has no exact Reanimated equivalent; a
   swap of those surfaces must stay on RN `Animated`.
4. **23 distinct durations** (0–1200 ms), many one-offs (90, 100, 140, 240, 260, 350, 700, 900).
   They're recorded as they are, not rounded — "same motion" means the same numbers.
5. **Reduce Motion** is honoured in Appear, PressableScale, Tracky, EmergencyVehicleBanner,
   LiveSpeedometer, the Tracky presence layer and MapScreen's camera (`hooks/useReduceMotion.ts`),
   and not in the banners, cards or sheets. Swaps must do at least what the
   component they replace does.

## Added since the audit

- `camera.recover` = 3000 ms (M2-C exit camera rig). Specified for the rig, not taken from an
  existing component. Mapbox camera moves ease rather than spring, so it's an eased 3 s move.
