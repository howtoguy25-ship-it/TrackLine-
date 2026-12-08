// Ads production setup: the rules every ad goes through (ads/adPolicy.ts) and where they're
// wired. No ad in navigation, route preview, report placing or while moving; the interstitial's
// caps; the dashboard's caps clamped; consent + ATT + the setting decide personalisation; a
// production build without real IDs never shows a test ad.
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { adRequestOptions, adsConfigFrom, bannerAllowed, DEFAULT_ADS_CONFIG, interstitialAllowed } from "@/ads/adPolicy";
import { adsMode } from "@/ads/adsMode";

const banner = { mode: "live" as const, featureOn: true, adFree: false, ghost: false, cfg: DEFAULT_ADS_CONFIG, screen: "home" as const, navigating: false, routePreview: false, placingReport: false, speedKmh: 0 };
const MIN = 60_000;
const inter = { mode: "live" as const, featureOn: true, adFree: false, ghost: false, cfg: DEFAULT_ADS_CONFIG, driveStartedAtMs: 0, driveEndedAtMs: 20 * MIN, speedKmh: 0, lastShownAtMs: null, sessionNumber: 3, nowMs: 20 * MIN };

describe("banner: only home, search, place page -- never in the car's way", () => {
  it.each(["home", "search", "place"] as const)("%s: shown when stopped", (screen) => {
    expect(bannerAllowed({ ...banner, screen })).toBe(true);
  });
  it("never while navigating, previewing routes or placing a report", () => {
    expect(bannerAllowed({ ...banner, navigating: true })).toBe(false);
    expect(bannerAllowed({ ...banner, routePreview: true })).toBe(false);
    expect(bannerAllowed({ ...banner, placingReport: true })).toBe(false);
  });
  it("never moving faster than 10 km/h (unknown speed = stopped: iOS reports none when still)", () => {
    expect(bannerAllowed({ ...banner, speedKmh: 10 })).toBe(true);
    expect(bannerAllowed({ ...banner, speedKmh: 10.5 })).toBe(false);
    expect(bannerAllowed({ ...banner, speedKmh: 60 })).toBe(false);
    expect(bannerAllowed({ ...banner, speedKmh: null })).toBe(true);
  });
  it("no other screen; off build, dashboard switch off, ad-free: nothing", () => {
    expect(bannerAllowed({ ...banner, screen: null })).toBe(false);
    expect(bannerAllowed({ ...banner, mode: "off" })).toBe(false);
    expect(bannerAllowed({ ...banner, featureOn: false })).toBe(false);
    expect(bannerAllowed({ ...banner, adFree: true })).toBe(false);
    expect(bannerAllowed({ ...banner, ghost: true, cfg: { ...DEFAULT_ADS_CONFIG, adFreeInGhost: true } })).toBe(false);
    expect(bannerAllowed({ ...banner, cfg: { ...DEFAULT_ADS_CONFIG, bannerScreens: ["home"] }, screen: "place" })).toBe(false);
  });
});

describe("place page with a banner", () => {
  it("the home sheet underneath is hidden (not unmounted) while a place page is open", () => {
    const map = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(map).toMatch(/pointerEvents=\{placePage \? "none" : "box-none"\} testID="where-to-layer"/);
    expect(map).toMatch(/placePage \? \{ opacity: 0 \} : null\]\} pointerEvents="box-none">\s*<WhereToSheet/);
    expect(map).toMatch(/<PlacePage[\s\S]{0,120}bottomInset=\{bannerAreaHeight\}/);
  });
});

describe("interstitial: after a drive, stopped, capped", () => {
  it("a 20 min drive, stopped, 3rd session, none shown before: yes", () => {
    expect(interstitialAllowed(inter)).toBe(true);
  });
  it("not after a drive under 5 min", () => {
    expect(interstitialAllowed({ ...inter, driveEndedAtMs: 4 * MIN + 59_000, nowMs: 4 * MIN + 59_000 })).toBe(false);
  });
  it("not while still moving, or when the speed is unknown", () => {
    expect(interstitialAllowed({ ...inter, speedKmh: 12 })).toBe(false);
    expect(interstitialAllowed({ ...inter, speedKmh: null })).toBe(false);
  });
  it("at most one per 45 min", () => {
    expect(interstitialAllowed({ ...inter, lastShownAtMs: inter.nowMs - 44 * MIN })).toBe(false);
    expect(interstitialAllowed({ ...inter, lastShownAtMs: inter.nowMs - 45 * MIN })).toBe(true);
  });
  it("never in the first session", () => {
    expect(interstitialAllowed({ ...inter, sessionNumber: 1 })).toBe(false);
  });
  it("only after the drive: the map calls it in the drive effect's cleanup, never during navigation", () => {
    const map = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(map).toMatch(/return \(\) => \{[\s\S]{0,200}showAdAfterDrive\(startedAtMs\);/);
    expect((map.match(/maybeShowAfterDrive\(/g) ?? []).length).toBe(1);
  });
});

describe("dashboard caps (appConfig tunables.ads), clamped", () => {
  it("defaults when missing; never looser than the rules", () => {
    expect(adsConfigFrom(undefined)).toEqual(DEFAULT_ADS_CONFIG);
    const loose = adsConfigFrom({ interstitialMinGapMin: 1, interstitialMinDriveMin: 0, bannerMaxSpeedKmh: 120, interstitialMaxSpeedKmh: 50 });
    expect(loose.interstitialMinGapMin).toBe(45);
    expect(loose.interstitialMinDriveMin).toBe(5);
    expect(loose.bannerMaxSpeedKmh).toBe(10);
    expect(loose.interstitialMaxSpeedKmh).toBe(5);
    expect(adsConfigFrom({ interstitialMinGapMin: 90, bannerScreens: ["home", "nav"] })).toMatchObject({ interstitialMinGapMin: 90, bannerScreens: ["home"] });
    expect(adsConfigFrom({ rewardedEnabled: true }).rewardedEnabled).toBe(true);
  });
  it("the map reads them from remote config", () => {
    expect(readFileSync("src/screens/MapScreen.tsx", "utf8")).toMatch(/adsConfigFrom\(appConfig\.tunables\?\.ads\)/);
  });
});

describe("consent (UMP) then ATT then personalisation", () => {
  const base = { settingPersonalised: true, canRequestAds: true, consentAllowsPersonalised: true, tracking: "granted" as const, ios: true };
  it("consent says no ads: no request at all", () => {
    expect(adRequestOptions({ ...base, canRequestAds: false })).toBeNull();
  });
  it("ATT declined, consent declined personalisation, or the setting off: non-personalised", () => {
    expect(adRequestOptions({ ...base, tracking: "denied" })).toEqual({ requestNonPersonalizedAdsOnly: true });
    expect(adRequestOptions({ ...base, tracking: "undetermined" })).toEqual({ requestNonPersonalizedAdsOnly: true });
    expect(adRequestOptions({ ...base, consentAllowsPersonalised: false })).toEqual({ requestNonPersonalizedAdsOnly: true });
    expect(adRequestOptions({ ...base, settingPersonalised: false })).toEqual({ requestNonPersonalizedAdsOnly: true });
  });
  it("all allowed: personalised (Android has no ATT)", () => {
    expect(adRequestOptions(base)).toEqual({ requestNonPersonalizedAdsOnly: false });
    expect(adRequestOptions({ ...base, tracking: "unavailable", ios: false })).toEqual({ requestNonPersonalizedAdsOnly: false });
  });
  it("order: the consent form, then (only if ads are allowed) the ATT prompt, then the SDK", () => {
    const ads = readFileSync("src/services/ads.ts", "utf8");
    expect(ads).toMatch(/initPromise = gatherConsent\(\)\s*\.then\(\(\) => \(consentState\.canRequestAds \? maybeRequestTrackingPermission\(\) : undefined\)\)\s*.then\(\(\) => \{[\s\S]{0,500}mobileAds\(\)\.initialize\(\)/);
    const bar = readFileSync("src/components/BannerAdBar.tsx", "utf8");
    expect(bar).toMatch(/requestOptions=\{requestOptions\}/);
    // The banner starts consent itself (the App Open ad may be off) and shows nothing before it.
    expect(bar).toMatch(/void ensureAdsInitialized\(\);/);
    expect(bar).toMatch(/requestOptions \? \(/);
  });
});

describe("test ads only in development builds", () => {
  it("production without real IDs: off (never 'Test mode'); with real IDs: live; dev: test", () => {
    expect(adsMode({ buildProfile: "production", appIdSet: false, unitId: undefined })).toBe("off");
    expect(adsMode({ buildProfile: "production", appIdSet: true, unitId: "ca-app-pub-1/2" })).toBe("live");
    expect(adsMode({ buildProfile: "development", appIdSet: false, unitId: undefined })).toBe("test");
  });
  it("the interstitial has its own mode and unit IDs from the environment", () => {
    const env = readFileSync("src/config/env.ts", "utf8");
    expect(env).toMatch(/interstitialMode: adsMode\(/);
    expect(readFileSync("app.config.js", "utf8")).toMatch(/admobInterstitialIosUnitId: process\.env\.ADMOB_IOS_INTERSTITIAL_UNIT_ID/);
  });
});
