// Ads, production rules (release gate, ADS). Pure: every "may an ad show now?" answer comes from
// here, so the tests can prove no ad ever shows while navigating, previewing routes, placing a
// report or moving. The SDK calls (consent, ATT, loading) are in services/ads.ts and
// services/interstitial.ts.
//
// Placements:
//   banner        home map (under the search sheet), search results, place page. Never while
//                 navigating, previewing routes, placing a report, or moving faster than 10 km/h.
//   interstitial  only after a drive ends with the car stopped; at most one per 45 min; not
//                 after drives under 5 min; never in the first session.
//   rewarded      behind a flag (off): not built in this release.
// Every cap is set from the owner dashboard (appConfig/current tunables.ads), defaults below.
// `adFree` is the switch for a future paid tier or ad-free Ghost mode: true means no ads at all.
import type { AdsMode } from "@/ads/adsMode";

export type BannerScreen = "home" | "search" | "place";

export interface AdsConfig {
  /** Screens that may show a banner. */
  bannerScreens: BannerScreen[];
  /** Above this speed no banner shows (km/h). */
  bannerMaxSpeedKmh: number;
  interstitialEnabled: boolean;
  interstitialMinGapMin: number;
  interstitialMinDriveMin: number;
  /** "Stopped" for the interstitial (km/h). */
  interstitialMaxSpeedKmh: number;
  rewardedEnabled: boolean;
  /** Future: no ads while in Ghost mode (e.g. as a paid perk). */
  adFreeInGhost: boolean;
}

export const DEFAULT_ADS_CONFIG: AdsConfig = {
  bannerScreens: ["home", "search", "place"],
  bannerMaxSpeedKmh: 10,
  interstitialEnabled: true,
  interstitialMinGapMin: 45,
  interstitialMinDriveMin: 5,
  interstitialMaxSpeedKmh: 3,
  rewardedEnabled: false,
  adFreeInGhost: false,
};

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);

/** The dashboard's tunables.ads, checked and clamped; anything missing or wrong keeps its default. */
export function adsConfigFrom(raw: unknown): AdsConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const screens = Array.isArray(r.bannerScreens) ? (r.bannerScreens.filter((s) => s === "home" || s === "search" || s === "place") as BannerScreen[]) : DEFAULT_ADS_CONFIG.bannerScreens;
  return {
    bannerScreens: screens,
    bannerMaxSpeedKmh: num(r.bannerMaxSpeedKmh, 0, 10, DEFAULT_ADS_CONFIG.bannerMaxSpeedKmh),
    interstitialEnabled: bool(r.interstitialEnabled, DEFAULT_ADS_CONFIG.interstitialEnabled),
    interstitialMinGapMin: num(r.interstitialMinGapMin, 45, 24 * 60, DEFAULT_ADS_CONFIG.interstitialMinGapMin),
    interstitialMinDriveMin: num(r.interstitialMinDriveMin, 5, 120, DEFAULT_ADS_CONFIG.interstitialMinDriveMin),
    interstitialMaxSpeedKmh: num(r.interstitialMaxSpeedKmh, 0, 5, DEFAULT_ADS_CONFIG.interstitialMaxSpeedKmh),
    rewardedEnabled: bool(r.rewardedEnabled, DEFAULT_ADS_CONFIG.rewardedEnabled),
    adFreeInGhost: bool(r.adFreeInGhost, DEFAULT_ADS_CONFIG.adFreeInGhost),
  };
}

/** No ads at all: ads off for this build, the dashboard's "ads" switch off, or an ad-free user. */
export function adsSuppressed(o: { mode: AdsMode; featureOn: boolean; adFree: boolean; ghost: boolean; cfg: AdsConfig }): boolean {
  return o.mode === "off" || !o.featureOn || o.adFree || (o.cfg.adFreeInGhost && o.ghost);
}

export function bannerAllowed(o: {
  mode: AdsMode;
  featureOn: boolean;
  adFree: boolean;
  ghost: boolean;
  cfg: AdsConfig;
  screen: BannerScreen | null;
  navigating: boolean;
  routePreview: boolean;
  placingReport: boolean;
  speedKmh: number | null;
}): boolean {
  if (adsSuppressed(o)) return false;
  if (!o.screen || !o.cfg.bannerScreens.includes(o.screen)) return false;
  if (o.navigating || o.routePreview || o.placingReport) return false;
  // A known speed above the cap hides it. Unknown speed (iOS reports none when stationary or
  // indoors) leaves the banner up; the interstitial below needs a known stop.
  if (o.speedKmh != null && Number.isFinite(o.speedKmh) && o.speedKmh > o.cfg.bannerMaxSpeedKmh) return false;
  return true;
}

export function interstitialAllowed(o: {
  mode: AdsMode;
  featureOn: boolean;
  adFree: boolean;
  ghost: boolean;
  cfg: AdsConfig;
  driveStartedAtMs: number | null;
  driveEndedAtMs: number;
  speedKmh: number | null;
  lastShownAtMs: number | null;
  sessionNumber: number;
  nowMs: number;
}): boolean {
  if (adsSuppressed(o) || !o.cfg.interstitialEnabled) return false;
  if (o.sessionNumber <= 1) return false;
  if (o.driveStartedAtMs == null || o.driveEndedAtMs - o.driveStartedAtMs < o.cfg.interstitialMinDriveMin * 60_000) return false;
  if (o.speedKmh == null || !Number.isFinite(o.speedKmh) || o.speedKmh > o.cfg.interstitialMaxSpeedKmh) return false;
  if (o.lastShownAtMs != null && o.nowMs - o.lastShownAtMs < o.cfg.interstitialMinGapMin * 60_000) return false;
  return true;
}

export type TrackingStatus = "granted" | "denied" | "undetermined" | "unavailable";

/**
 * The ad request: null when consent doesn't allow ads at all (UMP said no); otherwise
 * personalised only if the driver's Settings > Ads personalisation is on, the consent form's
 * choices allow it, and (on iOS) they allowed tracking in the ATT prompt.
 */
export function adRequestOptions(o: { settingPersonalised: boolean; canRequestAds: boolean; consentAllowsPersonalised: boolean; tracking: TrackingStatus; ios: boolean }): { requestNonPersonalizedAdsOnly: boolean } | null {
  if (!o.canRequestAds) return null;
  const trackingOk = !o.ios || o.tracking === "granted";
  return { requestNonPersonalizedAdsOnly: !(o.settingPersonalised && o.consentAllowsPersonalised && trackingOk) };
}
