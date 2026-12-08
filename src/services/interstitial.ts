// Ads production setup: the one interstitial -- after a drive ends, car stopped, at most one per
// 45 min, not after short drives, never in the first session (rules: ads/adPolicy.ts). Loaded
// when a drive starts so it's ready at the end; never shown while navigating (the map only calls
// maybeShowAfterDrive once the drive is over).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AdEventType, InterstitialAd } from "react-native-google-mobile-ads";
import { env } from "@/config/env";
import { Sentry } from "@/services/sentry";
import { ensureAdsInitialized, currentAdRequestOptions } from "@/services/ads";
import { interstitialAllowed, type AdsConfig } from "@/ads/adPolicy";

const LAST_SHOWN_KEY = "@trackline/interstitialLastShown";
const SESSIONS_KEY = "@trackline/appSessions";

let sessionNumber = 0;
/** Counts app launches (the first session never sees an interstitial). Call once at start-up. */
export async function countSession(): Promise<number> {
  try {
    const n = Number((await AsyncStorage.getItem(SESSIONS_KEY)) ?? "0") + 1;
    await AsyncStorage.setItem(SESSIONS_KEY, String(n));
    sessionNumber = n;
  } catch {
    sessionNumber = 1;
  }
  return sessionNumber;
}

let ad: InterstitialAd | null = null;
let loaded = false;

/** Start loading one for the end of this drive (no-op when ads are off or consent says no). */
export async function prepareInterstitial(personalised: boolean): Promise<void> {
  if (env.ads.interstitialMode === "off" || ad) return;
  await ensureAdsInitialized();
  const options = currentAdRequestOptions(personalised);
  if (!options) return;
  try {
    ad = InterstitialAd.createForAdRequest(env.ads.interstitialUnitId, options);
    loaded = false;
    ad.addAdEventListener(AdEventType.LOADED, () => (loaded = true));
    ad.addAdEventListener(AdEventType.CLOSED, () => {
      ad = null;
      loaded = false;
    });
    ad.addAdEventListener(AdEventType.ERROR, (e) => {
      Sentry.logger.warn("ads: interstitial failed", { error: String(e) });
      ad = null;
      loaded = false;
    });
    ad.load();
  } catch (err) {
    Sentry.logger.warn("ads: interstitial create failed", { error: String(err) });
    ad = null;
  }
}

/** After a drive: show it only if every rule allows. Returns whether it showed. */
export async function maybeShowAfterDrive(o: { featureOn: boolean; ghost: boolean; cfg: AdsConfig; driveStartedAtMs: number | null; speedKmh: number | null; nowMs?: number }): Promise<boolean> {
  const nowMs = o.nowMs ?? Date.now();
  let lastShownAtMs: number | null = null;
  try {
    const v = await AsyncStorage.getItem(LAST_SHOWN_KEY);
    lastShownAtMs = v ? Number(v) : null;
  } catch {
    lastShownAtMs = null;
  }
  const ok = interstitialAllowed({ mode: env.ads.interstitialMode, featureOn: o.featureOn, adFree: false, ghost: o.ghost, cfg: o.cfg, driveStartedAtMs: o.driveStartedAtMs, driveEndedAtMs: nowMs, speedKmh: o.speedKmh, lastShownAtMs, sessionNumber, nowMs });
  if (!ok || !ad || !loaded) return false;
  try {
    await ad.show();
    await AsyncStorage.setItem(LAST_SHOWN_KEY, String(nowMs));
    return true;
  } catch (err) {
    Sentry.logger.warn("ads: interstitial show failed", { error: String(err) });
    return false;
  }
}
