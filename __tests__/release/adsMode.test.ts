// Release gate §6: never Google's test ads in a store build.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { adsMode } from "@/ads/adsMode";
import { shouldShowBanner } from "@/components/BannerAdBar";

describe("ads in each kind of build", () => {
  it("store build without real AdMob IDs: no ads at all", () => {
    expect(adsMode({ buildProfile: "production", appIdSet: false, unitId: undefined })).toBe("off");
    expect(adsMode({ buildProfile: "production", appIdSet: true, unitId: undefined })).toBe("off");
    expect(adsMode({ buildProfile: "production", appIdSet: false, unitId: "ca-app-pub-1/2" })).toBe("off");
  });
  it("real IDs: real ads; dev / preview without them: test ads", () => {
    expect(adsMode({ buildProfile: "production", appIdSet: true, unitId: "ca-app-pub-1/2" })).toBe("live");
    expect(adsMode({ buildProfile: "preview", appIdSet: false, unitId: undefined })).toBe("test");
    expect(adsMode({ buildProfile: "development", appIdSet: false, unitId: undefined })).toBe("test");
  });
  it("the banner is off then, and never while driving, choosing a route or on the place page", () => {
    expect(shouldShowBanner({ navigating: false, choosingRoute: false, placePageOpen: false, adsOff: true })).toBe(false);
    expect(shouldShowBanner({ navigating: true, choosingRoute: false, placePageOpen: false })).toBe(false);
    expect(shouldShowBanner({ navigating: false, choosingRoute: true, placePageOpen: false })).toBe(false);
    expect(shouldShowBanner({ navigating: false, choosingRoute: false, placePageOpen: false })).toBe(true);
  });
  it("wired: the banner and the App Open ad both check the mode; the build profile reaches the app", () => {
    expect(readFileSync("src/screens/MapScreen.tsx", "utf8")).toMatch(/adsOff: env\.ads\.bannerMode === "off"/);
    expect(readFileSync("App.tsx", "utf8")).toMatch(/env\.ads\.appOpenMode !== "off"/);
    const cfg = readFileSync("app.config.js", "utf8");
    expect(cfg).toMatch(/buildProfile: process\.env\.EAS_BUILD_PROFILE/);
    expect(cfg).toMatch(/admobIosAppIdSet: !!process\.env\.ADMOB_IOS_APP_ID/);
  });
});
