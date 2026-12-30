// M1: src/ui/motion-tokens.ts is a record of the motion the app already has. Each row ties one
// token to the exact literal in the component it was taken from; if that component changes its
// number, this fails and the token (or the component) must be put back in step.
import { describe, expect, it } from "@jest/globals";
import { readFileSync, readdirSync, statSync } from "fs";
import { join } from "path";
import { motion } from "@/ui/motion-tokens";

const src = (p: string) => readFileSync(join("src", p), "utf8");
const has = (p: string, re: RegExp) => expect({ file: p, found: re.test(src(p)) }).toEqual({ file: p, found: true });
const { duration: d, spring: s, pulse, loop, camera, travel, rnSpring } = motion;

const rows: { token: string; file: string; re: RegExp }[] = [
  { token: "duration.press", file: "components/ui/PressableScale.tsx", re: new RegExp(`PRESS_MS = ${d.press};`) },
  { token: "duration.appear", file: "components/ui/Appear.tsx", re: new RegExp(`APPEAR_MS = ${d.appear};`) },
  { token: "travel.appearRise", file: "components/ui/Appear.tsx", re: new RegExp(`APPEAR_RISE = ${travel.appearRise};`) },
  { token: "duration.toastIn/Out", file: "components/HomeMapControls.tsx", re: new RegExp(`FadeIn\\.duration\\(${d.toastIn}\\)\\} exiting=\\{FadeOut\\.duration\\(${d.toastOut}\\)`) },
  { token: "duration.toastIn/Out", file: "components/NavMapControls.tsx", re: new RegExp(`FadeIn\\.duration\\(${d.toastIn}\\)\\} exiting=\\{FadeOut\\.duration\\(${d.toastOut}\\)`) },
  { token: "duration.fade", file: "components/NavMapControls.tsx", re: new RegExp(`FadeIn\\.duration\\(${d.fade}\\)\\} exiting=\\{FadeOut\\.duration\\(${d.fade}\\)`) },
  { token: "duration.relayout", file: "components/NavMapControls.tsx", re: new RegExp(`LinearTransition\\.duration\\(${d.relayout}\\)`) },
  { token: "duration.controlFade", file: "components/HomeMapControls.tsx", re: new RegExp(`\\{ duration: ${d.controlFade} \\}`) },
  { token: "duration.crossFade", file: "components/StreetPill.tsx", re: new RegExp(`CROSS_FADE_MS = ${d.crossFade};`) },
  { token: "duration.slide", file: "components/AlertCard.tsx", re: new RegExp(`SLIDE_MS = ${d.slide};`) },
  { token: "duration.slideOut", file: "components/AlertCard.tsx", re: new RegExp(`FadeOut\\.duration\\(${d.slideOut}\\) : SlideOutUp\\.duration\\(${d.slideOut}\\)`) },
  { token: "duration.slide (ahead enter/leave)", file: "nav/ahead/aheadTiming.ts", re: new RegExp(`LEAVE_MS = ${d.slide};[\\s\\S]*ENTER_MS = ${d.slide};`) },
  { token: "duration.makeRoom", file: "components/AheadBanner.tsx", re: new RegExp(`ROOM_MS = ${d.makeRoom};`) },
  { token: "duration.spotlightIn/fade", file: "components/MapSpotlight.tsx", re: new RegExp(`FadeIn\\.duration\\(${d.spotlightIn}\\)[\\s\\S]*FadeOut\\.duration\\(${d.fade}\\)`) },
  { token: "duration.pillIn/Out", file: "components/HomeInfoPill.tsx", re: new RegExp(`SlideInDown\\.duration\\(${d.pillIn}\\)\\} exiting=\\{SlideOutDown\\.duration\\(${d.pillOut}\\)`) },
  { token: "duration.cardOut", file: "components/AlertStillHereCard.tsx", re: new RegExp(`duration: ${d.cardOut},`) },
  { token: "duration.laneFadeIn", file: "components/ExitLaneGuidance.tsx", re: new RegExp(`duration: ${d.laneFadeIn}, useNativeDriver`) },
  { token: "duration.imageFadeIn", file: "screens/PlaceInfoSheet.tsx", re: new RegExp(`duration: ${d.imageFadeIn}, useNativeDriver`) },
  { token: "duration.feedFadeIn", file: "screens/LiveCameraSheet.tsx", re: new RegExp(`duration: ${d.feedFadeIn}, useNativeDriver`) },
  { token: "duration.gaugeFade", file: "components/LiveSpeedometer.tsx", re: new RegExp(`duration: ${d.gaugeFade},`) },
  { token: "duration.loadingOut", file: "map-v2/LoadingGrid.tsx", re: new RegExp(`FadeOut\\.duration\\(${d.loadingOut}\\)`) },
  { token: "duration.styleTransition", file: "map-v2/styles/buildStyle.ts", re: new RegExp(`transition: \\{ duration: ${d.styleTransition}, delay: 0 \\}`) },
  { token: "spring.sheet", file: "components/SimpleBottomSheet.tsx", re: new RegExp(`SPRING_CONFIG = \\{ damping: ${s.sheet.damping}, stiffness: ${s.sheet.stiffness}, mass: ${s.sheet.mass} \\}`) },
  { token: "spring.sheet", file: "components/ThreeSnapBottomSheet.tsx", re: new RegExp(`SPRING_CONFIG = \\{ damping: ${s.sheet.damping}, stiffness: ${s.sheet.stiffness}, mass: ${s.sheet.mass} \\}`) },
  { token: "spring.card", file: "components/ExitLaneGuidance.tsx", re: new RegExp(`damping: ${s.card.damping}, stiffness: ${s.card.stiffness}, mass: ${s.card.mass}`) },
  { token: "spring.card", file: "components/AlertStillHereCard.tsx", re: new RegExp(`damping: ${s.card.damping},\\s*stiffness: ${s.card.stiffness},\\s*mass: ${s.card.mass},`) },
  { token: "rnSpring.banner", file: "components/AlertBanner.tsx", re: new RegExp(`bounciness: ${rnSpring.banner.bounciness},`) },
  { token: "rnSpring.banner", file: "components/NearbyAlertToast.tsx", re: new RegExp(`bounciness: ${rnSpring.banner.bounciness},`) },
  { token: "pulse.critical", file: "components/AheadBanner.tsx", re: new RegExp(`withTiming\\(${pulse.critical.peak}, \\{ duration: ${pulse.critical.upMs} \\}\\), withTiming\\(1, \\{ duration: ${pulse.critical.downMs} \\}\\)`) },
  { token: "pulse.limitChange", file: "components/LiveSpeedometer.tsx", re: new RegExp(`toValue: ${pulse.limitChange.peak}, duration: ${pulse.limitChange.upMs},[\\s\\S]*toValue: 1, duration: ${pulse.limitChange.downMs},`) },
  { token: "pulse.siren", file: "components/EmergencyVehicleBanner.tsx", re: new RegExp(`withTiming\\(${pulse.siren.peak}, \\{ duration: ${pulse.siren.upMs} \\}\\), withTiming\\(1, \\{ duration: ${pulse.siren.downMs} \\}\\)`) },
  { token: "pulse.squash", file: "components/trackys/Tracky.tsx", re: new RegExp(`withTiming\\(${pulse.squash.steps[0]}, \\{ duration: ${pulse.squash.stepMs[0]} \\}\\),\\s*withTiming\\(${pulse.squash.steps[1]}, \\{ duration: ${pulse.squash.stepMs[1]} \\}\\),\\s*withTiming\\(1, \\{ duration: ${pulse.squash.stepMs[2]} \\}\\)`) },
  { token: "loop.bob", file: "components/trackys/Tracky.tsx", re: new RegExp(`withTiming\\(${loop.bob.rise}, \\{ duration: ${loop.bob.halfMs},`) },
  { token: "loop.progressTickMs", file: "components/AheadBanner.tsx", re: new RegExp(`duration: ${loop.progressTickMs}, easing: Easing\\.linear`) },
  { token: "camera.tiltSettle", file: "map/tiltCurve.ts", re: new RegExp(`TILT_SETTLE_MS = ${camera.tiltSettle};`) },
  { token: "camera.recentre", file: "nav/offCentreHint.ts", re: new RegExp(`RECENTRE_MS = ${camera.recentre};`) },
  { token: "camera.recentre (preview fit)", file: "nav/previewCamera.ts", re: new RegExp(`PREVIEW_FIT_MS = ${camera.recentre};`) },
  { token: "camera.long (nav start)", file: "nav/navCamera.ts", re: new RegExp(`NAV_START_MS = ${camera.long};`) },
  { token: "camera.long (home reset)", file: "nav/endDrive.ts", re: new RegExp(`HOME_RESET_MS = ${camera.long};`) },
];

describe("motion tokens match the components they were taken from", () => {
  it.each(rows)("$token ↔ $file", (row) => has(row.file, row.re));

  it("the gorhom sheet spring is the library's own default (MapSheet never overrides it)", () => {
    const lib = readFileSync("node_modules/@gorhom/bottom-sheet/src/constants.ts", "utf8");
    const g = s.gorhomSheet;
    expect(lib).toMatch(new RegExp(`damping: ${g.damping},\\s*stiffness: ${g.stiffness},\\s*mass: ${g.mass},\\s*overshootClamping: true`));
    expect(lib).toMatch(new RegExp(`ANIMATION_DURATION = ${motion.duration.sheetTiming};`));
    expect(src("components/MapSheet.tsx")).not.toMatch(/animationConfigs/);
  });

  it("no swapped component (src/ui/swapped, */legacy siblings) uses a motion literal", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.swap\.tsx?$/.test(f)) files.push(p);
      }
    };
    walk("src");
    for (const f of files) {
      const text = readFileSync(f, "utf8");
      expect({ f, inline: /duration\s*[:(]\s*\d|damping:\s*\d|stiffness:\s*\d|bounciness:\s*\d|Easing\./.test(text) }).toEqual({ f, inline: false });
    }
  });

  it("pin drop: there is no existing pin motion to match", () => {
    expect(motion.pinDrop.none).toBe(true);
  });
});
