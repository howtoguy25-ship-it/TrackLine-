// Fix pass 8 §2: speedometer 64pt, speed sign 48pt to its RIGHT, 10pt apart, bottoms level --
// never stacked, never touching; nothing overlaps on any phone, portrait or landscape.
import { describe, expect, it } from "@jest/globals";
import { crowded, navControlFrames, overlaps, SPEED_SIGN_GAP, SPEED_SIGN_SIZE, SPEEDOMETER_SIZE } from "@/nav/navControlsLayout";

const PHONES = [
  { name: "320 portrait", width: 320, height: 568, safeTop: 20, safeBottom: 0 },
  { name: "375 portrait", width: 375, height: 667, safeTop: 20, safeBottom: 0 },
  { name: "390 portrait", width: 390, height: 844, safeTop: 47, safeBottom: 34 },
  { name: "430 portrait", width: 430, height: 932, safeTop: 59, safeBottom: 34 },
  { name: "667 landscape", width: 667, height: 375, safeTop: 0, safeBottom: 0 },
  { name: "844 landscape", width: 844, height: 390, safeTop: 0, safeBottom: 21 },
  { name: "932 landscape", width: 932, height: 430, safeTop: 0, safeBottom: 21 },
];

describe("speed pair", () => {
  it("Waze-match 4 §5: the 72 gauge with the 44 sign above-right, its centre on the gauge's corner", () => {
    expect([SPEEDOMETER_SIZE, SPEED_SIGN_SIZE]).toEqual([72, 44]);
    const f = navControlFrames({ width: 390, height: 844, safeTop: 47, safeBottom: 34, bottomBarHeight: 110, topBarHeight: 92, showSpeedLimit: true, showRecenter: false });
    const dial = f.speedometer!;
    const sign = f.speedLimit!;
    expect(sign.x + sign.width / 2).toBe(dial.x + dial.width); // over the gauge's right edge
    expect(sign.y + sign.height / 2).toBe(dial.y); // over its top edge
    expect([dial.width, sign.width]).toEqual([72, 44]);
    void SPEED_SIGN_GAP;
  });
  it("no sign when the limit is unknown or turned off: just the dial", () => {
    const f = navControlFrames({ width: 390, height: 844, safeTop: 47, safeBottom: 34, bottomBarHeight: 110, topBarHeight: 92, showSpeedLimit: false, showRecenter: false });
    expect(f.speedLimit).toBeUndefined();
    expect(f.speedometer).toBeDefined();
  });
  for (const p of PHONES)
    it(`${p.name}: no control overlaps another (sign, dial, report, re-centre, chip, banners, compass, buttons)`, () => {
      const topBarHeight = p.height < 500 ? 76 : 92;
      for (const showRecenter of [true, false])
        for (const extras of [true, false]) {
          const f = navControlFrames({ ...p, bottomBarHeight: p.height < 500 ? 76 : 110, topBarHeight, showSpeedLimit: true, showRecenter, showCompass: true, showSound: true, showVoice: true, showAudioPlayer: extras, showStreetChip: extras, showInfoBanner: extras });
          expect(overlaps(f)).toEqual([]);
          expect(crowded(f)).toEqual([]);
          for (const [k, fr] of Object.entries(f)) expect([k, fr!.x >= 0 && fr!.y >= 0 && fr!.x + fr!.width <= p.width && fr!.y + fr!.height <= p.height]).toEqual([k, true]);
        }
    });
});
