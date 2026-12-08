import { Platform } from "react-native";
import mobileAds, { AdsConsent } from "react-native-google-mobile-ads";
import { adRequestOptions, type TrackingStatus } from "@/ads/adPolicy";
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from "expo-tracking-transparency";
import { Sentry } from "@/services/sentry";
import { askPermission, answered } from "@/services/permissionQueue";

// Kicks off the Google Mobile Ads SDK's own initialization exactly once, no matter how many
// call sites (App Open manager, banner, any future ad placement) ask for it -- every caller
// awaits the same in-flight/settled promise instead of re-initializing.
let initPromise: Promise<void> | null = null;

// Logged immediately before/after each native ad SDK call -- this crash class (native
// exception inside a TurboModule void method, on com.meta.react.turbomodulemanager.queue)
// happens beneath JS entirely, so a try/catch here can't catch it, but a log line right
// before the call means the NEXT crash log's last breadcrumb tells us definitively whether
// ads were the trigger.
// Ads production setup: Google's UMP consent form first (it only appears where the law asks for
// it: EU / UK), then iOS's App Tracking Transparency prompt, then the SDK. What they answered
// decides every request: no ads at all if consent says no; personalised only if consent, ATT
// and Settings > Ads personalisation all allow it (adPolicy.adRequestOptions).
let consentState: { canRequestAds: boolean; consentAllowsPersonalised: boolean; tracking: TrackingStatus } = {
  canRequestAds: false,
  consentAllowsPersonalised: false,
  tracking: "undetermined",
};
// Banners re-render when consent / ATT / the SDK are ready (useSyncExternalStore in BannerAdBar).
let adsVersion = 0;
const adsListeners = new Set<() => void>();
function adsChanged() {
  adsVersion++;
  for (const fn of adsListeners) fn();
}
export function subscribeAds(fn: () => void): () => void {
  adsListeners.add(fn);
  return () => {
    adsListeners.delete(fn);
  };
}
export const adsSnapshot = () => adsVersion;

async function gatherConsent(): Promise<void> {
  try {
    const info = await AdsConsent.gatherConsent();
    let personalised = true;
    try {
      personalised = (await AdsConsent.getUserChoices()).selectPersonalisedAds !== false;
    } catch {
      personalised = true; // outside the EU/UK there's no TCF string: personalisation follows ATT
    }
    consentState = { ...consentState, canRequestAds: !!info.canRequestAds, consentAllowsPersonalised: personalised };
  } catch (err) {
    // The consent service failing must never mean "personalised": ask for non-personalised ads.
    Sentry.logger.warn("ads: consent form unavailable", { error: String(err) });
    consentState = { ...consentState, canRequestAds: true, consentAllowsPersonalised: false };
  }
}

/** The options every ad request uses; null = consent doesn't allow ads, so don't request one. */
export function currentAdRequestOptions(settingPersonalised: boolean): { requestNonPersonalizedAdsOnly: boolean } | null {
  return adRequestOptions({ settingPersonalised, ...consentState, ios: Platform.OS === "ios" });
}

/** Settings > Privacy > Ad privacy choices: Google's form to change the consent later (EU / UK). */
export async function showAdPrivacyOptions(): Promise<void> {
  await ensureAdsInitialized();
  try {
    await AdsConsent.showPrivacyOptionsForm();
  } catch (err) {
    Sentry.logger.warn("ads: privacy options form failed", { error: String(err) });
  }
  await gatherConsent();
  adsChanged();
}

export function ensureAdsInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = gatherConsent()
      .then(() => (consentState.canRequestAds ? maybeRequestTrackingPermission() : undefined))
      .then(() => {
        if (!consentState.canRequestAds) {
          Sentry.logger.info("ads: consent doesn't allow ads; the SDK stays off");
          return undefined;
        }
        Sentry.logger.info("ads: calling mobileAds().initialize()");
        return mobileAds().initialize();
      })
      .then(() => {
        Sentry.logger.info("ads: mobileAds().initialize() resolved");
        adsChanged();
        return undefined;
      })
      .catch((err) => {
        Sentry.logger.error("ads: Google Mobile Ads SDK failed to initialize", { error: String(err) });
        console.warn("[ads] Google Mobile Ads SDK failed to initialize", err);
      });
  }
  return initPromise;
}

// Real App Tracking Transparency prompt -- this app's Info.plist already declares
// NSUserTrackingUsageDescription (via the react-native-google-mobile-ads plugin config in
// app.config.js), but declaring that string alone doesn't show the prompt; iOS requires an
// actual call to the ATT API before requesting IDFA-based (personalized) ads. Skipping this
// wasn't a hard App Review rejection, but it meant every ad silently fell back to non-
// personalized-only and left a declared-but-unused permission sitting in the app. Android has
// no ATT concept, so this is a no-op there.
async function maybeRequestTrackingPermission(): Promise<void> {
  if (Platform.OS !== "ios") return;
  try {
    Sentry.logger.info("ads: calling requestTrackingPermissionsAsync()");
    // Through the queue: last in line, never over another prompt (iOS silently drops the
    // tracking prompt if another alert is up when it's asked).
    const r = await askPermission("tracking", () => requestTrackingPermissionsAsync(), {
      decided: async () => answered(await getTrackingPermissionsAsync()),
    });
    const status = (r as { status?: string } | undefined)?.status ?? (await getTrackingPermissionsAsync()).status;
    consentState = { ...consentState, tracking: status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined" };
    Sentry.logger.info("ads: requestTrackingPermissionsAsync() resolved");
  } catch (err) {
    Sentry.logger.error("ads: tracking permission request failed", { error: String(err) });
    console.warn("[ads] tracking permission request failed", err);
  }
}
