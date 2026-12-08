require("dotenv/config");

// @react-native-google-signin/google-signin's config plugin throws at config-evaluation time
// (failing the whole build) if given an iosUrlScheme that isn't set, so this is only included
// once a real one exists -- until then, Google Sign-In's native module still links fine (JS
// package autolinking doesn't depend on this plugin), it just isn't configured yet, so tapping
// the button fails gracefully with a caught error instead of the entire app failing to build.
// Real value comes from Firebase Console -> Project settings -> Add app -> iOS (bundle id
// com.trackline.navigate) -> download GoogleService-Info.plist -> its REVERSED_CLIENT_ID field.
const googleSigninPlugins = process.env.GOOGLE_IOS_URL_SCHEME
  ? [["@react-native-google-signin/google-signin", { iosUrlScheme: process.env.GOOGLE_IOS_URL_SCHEME }]]
  : [];

/** @type {import('@expo/config-types').ExpoConfig} */
// Which code this build (or this dev-server session) is running, shown in Settings > About so
// it can be checked on the phone. EAS sets EAS_BUILD_GIT_COMMIT_HASH on its build machines;
// anywhere else (a computer running `npx expo start`) it's read from git directly.
function gitShortHash() {
  if (process.env.EAS_BUILD_GIT_COMMIT_HASH) return process.env.EAS_BUILD_GIT_COMMIT_HASH.slice(0, 7);
  try {
    return require("child_process").execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "unknown";
  }
}
const BUILD_STAMP = { commit: gitShortHash(), builtAt: new Date().toISOString() };

// Build 202 shipped "***** (This is a sensitive env variable...)" as its Mapbox token: the EAS
// variable's VALUE had been set to the text `eas env:list` prints for a hidden value. Say so
// loudly in the build log (the app itself then shows "Map service key missing" and routes with
// Google -- see src/config/mapboxToken.ts, which applies the same rule).
const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN || process.env.MAPBOX_PUBLIC_TOKEN;
// On an EAS build machine, a missing or placeholder token FAILS the build: shipping it would
// mean a blank map on every phone. (Locally, e.g. `expo start` without the variable, the app
// still runs and shows "Map service key missing".)
{
  const { mapboxTokenProblem } = require("./scripts/mapboxTokenCheck");
  const problem = mapboxTokenProblem(MAPBOX_TOKEN);
  if (problem && process.env.EAS_BUILD) {
    throw new Error(
      `MAPBOX_PUBLIC_TOKEN is ${problem}. Set it to your Mapbox public token (pk.…) in expo.dev > Environment variables for this build's environment, then rebuild.`
    );
  }
}

// One wording for background location, used by Info.plist and the expo-location plugin (which
// would otherwise overwrite the Info.plist value with its own).
const LOCATION_ALWAYS_TEXT =
  "TrackLine uses your location in the background while you navigate, so turn-by-turn directions, voice guidance and nearby-alert warnings keep working when the screen is off or you switch apps.";

module.exports = {
  expo: {
    name: "TrackLine",
    slug: "trackline",
    // Lets a shared "drive to this place" link open the app straight onto that destination
    // (trackline://drive?... -- see src/services/driveLink.ts). Takes effect in the next build.
    scheme: "trackline",
    // The user-facing marketing version (CFBundleShortVersionString) -- separate from the
    // internal build number, which EAS auto-increments remotely on every submit
    // (eas.json's appVersionSource: "remote" + production.autoIncrement) and never lives here.
    // Bumped from 1.0.0 now that REV checks + real IAP monetization landed -- a genuine feature
    // milestone, not just an internal TestFlight build tick. Bumped again to 1.2.0 for the new
    // expo-notifications native module (Owner Dashboard broadcast push) -- a real NEW native
    // build is required for this (see that plugin's own comment below), and runtimeVersion's
    // "appVersion" policy uses this field to keep OTA updates scoped to the native binary that
    // actually has the matching native code, so this bump is what stops this update from ever
    // being offered to an existing 1.1.0 install that has no expo-notifications module compiled
    // in at all -- that would be a guaranteed crash on load, not a real fix.
    // Bumped again to 1.3.0 for the Waze-style redesign (Phases 1-5): new native modules
    // (expo-contacts, expo-calendar) need a real new native build for the same runtimeVersion
    // reason as the 1.2.0 bump above.
    version: "1.3.0",
    // "default" (was "portrait") -- a portrait-only native Info.plist blocks ANY runtime
    // rotation regardless of JS calls, no matter what expo-screen-orientation does. The app
    // itself still only ever JS-locks to portrait everywhere except the AI Detection screen
    // (see App.tsx's own lockAsync(PORTRAIT_UP) on mount, and VehicleDetectionScreen's own
    // unlockAsync while it's open) -- this just gives the native layer permission to allow
    // that one screen's rotation at all.
    orientation: "default",
    icon: "./assets/icon.png",
    userInterfaceStyle: "automatic",
    assetBundlePatterns: ["**/*"],
    // Real OTA updates via EAS Update -- lets a JS-only change (most of what this app ships day
    // to day: threshold tuning, UI fixes, copy) reach TestFlight users in seconds instead of a
    // full ~10-15 minute EAS build + App Store processing cycle, and doesn't spend a build
    // credit. "appVersion" runtimeVersion policy ties compatible updates to the `version` field
    // above -- an update only ever gets offered to a build whose native code (via that version
    // bump) is actually compatible with it, never silently applied against a mismatched native
    // build. A change to native code itself (a new native module, an Info.plist key, anything
    // outside pure JS) still needs a real EAS build either way -- OTA can only ever replace the
    // JS bundle, not the native shell around it.
    updates: {
      url: "https://u.expo.dev/dd1665d0-24fa-41ce-99d8-d94adf93788d",
    },
    runtimeVersion: {
      policy: "appVersion",
    },
    ios: {
      // Phone-only -- TrackLine is a live driving/navigation app, not something meant to run
      // on an iPad mounted somewhere, and this avoids App Store Connect requiring a whole
      // separate set of iPad screenshots for a form factor the app isn't really designed for.
      // Fix pass 7 §3: iPad is supported -- the map gets a left-panel layout there
      // (src/layout/screenLayout.ts). App Store Connect then needs iPad screenshots too.
      supportsTablet: true,
      bundleIdentifier: "com.trackline.navigate",
      // Required by @bacons/apple-targets (see the targets/liveActivity plugin below) to
      // resolve code signing for the new widget-extension target during prebuild/EAS Build.
      appleTeamId: "9C85Z8Z8BD",
      // Shared with the widget extension: the home-screen widget's drive times
      // (services/homeWidget.ts -> modules/liveActivity setWidgetSnapshot -> TrackLineHomeWidget.swift).
      // Only with TRACKLINE_APP_GROUP=1, once the group is registered with Apple (BLOCKED.md).
      ...(process.env.TRACKLINE_APP_GROUP === "1"
        ? { entitlements: { "com.apple.security.application-groups": ["group.com.trackline.navigate"] } }
        : {}),
      infoPlist: {
        // The home map's optional "Audio player" button opens the driver's music app. iOS only
        // answers "is this app installed?" for URL schemes listed here.
        LSApplicationQueriesSchemes: ["spotify", "music", "youtubemusic"],
        // Real, required Info.plist key for Live Activities -- per Apple's own docs, without
        // this on the MAIN app's Info.plist (not the widget extension's), Activity.request()
        // silently fails to start anything at all, no error surfaced anywhere.
        NSSupportsLiveActivities: true,
        NSLocationWhenInUseUsageDescription:
          "TrackLine uses your location to show your position on the map and provide turn-by-turn navigation.",
        NSLocationAlwaysAndWhenInUseUsageDescription:
          LOCATION_ALWAYS_TEXT,
        // Real, confirmed fix -- see the matching expo-audio plugin option below for why this
        // no longer says audio "is never recorded or stored" (Phase 3's "Record your own
        // voice" feature genuinely does, only when the driver explicitly starts a recording).
        NSMicrophoneUsageDescription:
          "When you turn on Siren radar, TrackLine listens for emergency vehicle sirens while you drive (checked on your phone a second at a time, never recorded or uploaded), hears your destination when you tap the microphone to search by voice, and lets you record your own voice clips for turn-by-turn directions, only when you choose to.",
        // Updated to honestly disclose the new, opt-in cloud plate-OCR path (Plate Recognizer,
        // see plateRecognizer.ts) -- when that provider is connected, a small cropped image of
        // a detected plate is sent to Plate Recognizer's own servers for reading, unlike the
        // fully on-device default. The live camera feed/video itself is still never recorded or
        // stored either way -- this doesn't change.
        NSCameraUsageDescription:
          "TrackLine uses your camera for live AI Vehicle Detection, analyzed on-device in real time. Video is never recorded or stored. A cropped image of a detected number plate may be sent to a third-party plate-recognition service when that feature is enabled.",
        // Real, explicit request (Phase 4 main menu's "Drive to friends & family via Contacts"
        // row) -- only ever reads a contact's name/address when the driver explicitly picks one
        // to navigate to, nothing synced/stored/uploaded.
        NSContactsUsageDescription:
          "TrackLine can look up a contact's address so you can get directions to them.",
        // Real, explicit request (Phase 4 main menu's calendar-events row) -- only reads event
        // titles/times/locations to show upcoming drives, never writes/modifies calendar data.
        NSCalendarsUsageDescription:
          "TrackLine can read your calendar to show upcoming events with a location, so you can plan a drive to them.",
        // audio: spoken directions over other apps and with the screen off. location: turn-by-turn
        // keeps going while navigating (location/navBackgroundLocation.ts). expo-task-manager's
        // plugin adds "fetch" itself (it needs it for the task); nothing else of ours uses it.
        UIBackgroundModes: ["audio", "location"],
        // App only uses standard HTTPS/TLS (Firebase, Google Maps, AdMob) -- no custom
        // encryption -- so it qualifies as exempt. Declaring this here answers Apple's
        // export-compliance question automatically on every build/submit instead of
        // App Store Connect prompting for it by hand each time.
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      adaptiveIcon: {
        foregroundImage: "./assets/adaptive-icon.png",
        backgroundColor: "#0B1220",
      },
      package: "com.trackline.navigate",
      permissions: [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
        "RECORD_AUDIO",
        "CAMERA",
        "FOREGROUND_SERVICE",
        "READ_CONTACTS",
        "READ_CALENDAR",
      ],
      config: {
        googleMaps: {
          apiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY,
        },
      },
    },
    plugins: [
      [
        // EAS builds this app with Xcode 27 (confirmed from the build log: the
        // macos-tahoe-26.6-xcode-27.1 image). The iOS 27 SDK requires apps to adopt the UIKit
        // scene lifecycle; on Expo SDK 57 that's opt-in through this one property (it needs
        // expo 57.0.23+). SDK 58 does it by default -- remove this when upgrading.
        "expo-build-properties",
        { ios: { enableSceneSupport: true } },
      ],
      "expo-font",
      "expo-asset",
      "expo-tracking-transparency",
      // expo-splash-screen's own plugin, not the legacy top-level `splash` config field --
      // that legacy field left Android's actual splashscreen_background color resource
      // hardcoded to white regardless of what backgroundColor was set to (confirmed by
      // inspecting the generated android/app/src/main/res/values/colors.xml), so the logo
      // always showed on a white box instead of this color. This plugin properly treats the
      // image as a centered icon over a real background color on both platforms, so the
      // transparent-cutout logo (assets/logo-transparent.png, background removed from the
      // original opaque icon.png) sits cleanly on the color with no box/seam around it.
      [
        "expo-splash-screen",
        {
          image: "./assets/logo-transparent.png",
          resizeMode: "contain",
          backgroundColor: "#0B1220",
          imageWidth: 200,
        },
      ],
      "expo-status-bar",
      [
        "expo-location",
        {
          locationAlwaysAndWhenInUsePermission:
            LOCATION_ALWAYS_TEXT,
          // Navigation keeps its fixes with the screen off (location/navBackgroundLocation.ts).
          isIosBackgroundLocationEnabled: true,
          isAndroidForegroundServiceEnabled: true,
        },
      ],
      [
        "expo-audio",
        {
          // Real, confirmed fix -- this string used to say siren audio "is never recorded or
          // stored," which became factually false the moment Phase 3's real "Record your own
          // voice" feature shipped (it genuinely does record and store a clip, locally and in
          // Firebase Storage, only when the driver explicitly starts a recording). Siren
          // listening itself is unchanged -- still real-time, on-device only, never saved.
          microphonePermission:
            "When you turn on Siren radar, TrackLine listens for emergency vehicle sirens while you drive (checked on your phone a second at a time, never recorded or uploaded), hears your destination when you tap the microphone to search by voice, and lets you record your own voice clips for turn-by-turn directions, only when you choose to.",
        },
      ],
      [
        // Place page "Add photo": picks one existing photo from the library. The picker itself
        // never opens the camera, but `false` here would DELETE the app's camera and microphone
        // texts from Info.plist -- and the app does use both (Live Vehicle Detection, sirens,
        // voice search). Apple rejects any upload missing them (builds 189-201 never reached
        // TestFlight because of this), so the same texts are passed through instead.
        "expo-image-picker",
        {
          photosPermission:
            "TrackLine lets you choose a photo to add to a place's page. Photos are reviewed before anyone else sees them.",
          cameraPermission:
            "TrackLine uses your camera for live AI Vehicle Detection, analyzed on-device in real time. Video is never recorded or stored. A cropped image of a detected number plate may be sent to a third-party plate-recognition service when that feature is enabled.",
          microphonePermission:
            "When you turn on Siren radar, TrackLine listens for emergency vehicle sirens while you drive (checked on your phone a second at a time, never recorded or uploaded), hears your destination when you tap the microphone to search by voice, and lets you record your own voice clips for turn-by-turn directions, only when you choose to.",
        },
      ],
      [
        // Voice search: tapping the microphone in "Where to?" turns what's said into the search
        // text. Speech recognition is a separate iOS permission from the microphone itself, so
        // it gets its own prompt and its own explanation. The microphone string is repeated
        // here, identical to expo-audio's above, so whichever plugin runs last writes the same.
        "expo-speech-recognition",
        {
          microphonePermission:
            "When you turn on Siren radar, TrackLine listens for emergency vehicle sirens while you drive (checked on your phone a second at a time, never recorded or uploaded), hears your destination when you tap the microphone to search by voice, and lets you record your own voice clips for turn-by-turn directions, only when you choose to.",
          speechRecognitionPermission:
            "TrackLine turns what you say into a destination search when you tap the microphone. Nothing is listened to until you tap it.",
        },
      ],
      // Switched from expo-camera to react-native-vision-camera for Live Vehicle Detection --
      // expo-camera's takePictureAsync() (a full native shutter + JPEG encode + file write on
      // every single capture) was the original cause of the detection screen freezing. The
      // JS-thread-bound tfjs capture/decode/infer cycle that replaced it turned out to be its
      // own freeze source (confirmed via Sentry perf instrumentation), so detection now runs
      // through a real Frame Processor calling a native TFLite model (react-native-fast-tflite)
      // synchronously on the camera's own worklet thread -- only box coordinates/labels/scores
      // cross back to JS. enableFrameProcessors is on for this.
      [
        "react-native-vision-camera",
        {
          cameraPermissionText:
            "TrackLine uses your camera for live AI Vehicle Detection, analyzed on-device in real time. Video is never recorded or stored.",
          enableMicrophonePermission: false,
          enableLocation: false,
          enableCodeScanner: false,
          enableFrameProcessors: true,
        },
      ],
      // On-device (Google ML Kit) text recognition for the plate-number display in Live
      // Vehicle Detection -- runs entirely on-device, no network call, no cloud API, nothing
      // stored, matching the same privacy shape as the web app's Tesseract-based plate OCR
      // (see web/src/services/plateOcr.ts). Bundled models only (ocrUseBundled) so there's no
      // separate on-first-use model download. `ocrModels: ["latin"]` -- the default (no
      // ocrModels set) bundles all five script models (Chinese/Japanese/Korean/Devanagari
      // too), which just adds app size/build weight with nothing an AU plate would ever use.
      ["rn-mlkit-ocr", { ocrModels: ["latin"], ocrUseBundled: true }],
      [
        "expo-contacts",
        {
          contactsPermission: "TrackLine can look up a contact's address so you can get directions to them.",
        },
      ],
      [
        "expo-calendar",
        {
          calendarPermission:
            "TrackLine can read your calendar to show upcoming events with a location, so you can plan a drive to them.",
        },
      ],
      // Real, confirmed Android build fix for react-native-webview (added for the place-card's
      // interactive Street View embed) -- see plugins/withAndroidWebviewGradleFix.js for the
      // actual root cause (a missing `ext.webkitVersion` Gradle property its own build.gradle
      // reads with no fallback).
      "./plugins/withAndroidWebviewGradleFix.js",
      // Real, confirmed Android build fix for react-native-google-mobile-ads -- see
      // plugins/withAndroidKotlinGradlePluginVersion.js for the actual root cause (this
      // project's unversioned root Kotlin Gradle Plugin classpath entry resolves to a compiler
      // too old to read play-services-ads 25.4.0's own newer Kotlin metadata) and the real,
      // verified-via-a-local-build fix.
      "./plugins/withAndroidKotlinGradlePluginVersion.js",
      // Waze-style redesign's map engine -- deliberately CONDITIONAL, included only once a real
      // RNMAPBOX_MAPS_DOWNLOAD_TOKEN actually exists. That token authenticates fetching Mapbox's
      // own native SDK at BUILD time (CocoaPods/Gradle) -- without it, Mapbox's own install step
      // has no way to fetch the SDK at all, which would fail EVERY build (iOS and Android,
      // including the existing Google-Maps-based app this project ships today), not just
      // degrade gracefully at runtime. Keeping this out of the plugins array entirely until a
      // real token is set is what keeps "never break existing features" true while Mapbox is
      // still being wired up -- see NOTES.md.
      //
      // No RNMapboxMapsDownloadToken plugin option passed -- confirmed via a real local prebuild
      // that this installed plugin version (10.3.17) now reads RNMAPBOX_MAPS_DOWNLOAD_TOKEN
      // directly from the environment itself and warns that passing it as a plugin option is
      // deprecated. The `process.env` check below still does real, necessary work: it's this
      // project's OWN conditional gate deciding whether the plugin entry is in the array at all.
      ...(process.env.RNMAPBOX_MAPS_DOWNLOAD_TOKEN ? ["@rnmapbox/maps"] : []),
      [
        "./modules/map3d/plugin/withMap3D.js",
        {
          androidApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY,
          iosApiKey: process.env.GOOGLE_MAPS_IOS_API_KEY,
        },
      ],
      "./modules/map3d/plugin/withGoogleMaps3DSignatureFix.js",
      // Generates the real iOS widget-extension target (targets/liveActivity) that hosts
      // TrackLine's background navigation Live Activity -- see that target's own
      // expo-target.config.js and modules/liveActivity for the real ActivityKit code this
      // wires in. No-op on Android (there's no Android build here to affect).
      "@bacons/apple-targets",
      "expo-apple-authentication",
      ...googleSigninPlugins,
      // Only uploads debug symbols/source maps during EAS builds once org/project/authToken
      // are set (from sentry.io -- Settings -> Auth Tokens for the token) -- harmless no-op
      // config without them, Sentry.init() below still works and reports crashes either way,
      // just with unsymbolicated (minified) JS stack traces until these are filled in.
      [
        "@sentry/react-native",
        {
          organization: process.env.SENTRY_ORG,
          project: process.env.SENTRY_PROJECT,
          authToken: process.env.SENTRY_AUTH_TOKEN,
        },
      ],
      // Real push notifications backing the Owner Dashboard's broadcast feature (see
      // src/services/pushNotifications.ts/deviceSession.ts) -- a genuine native module (device
      // push tokens, OS permission prompt, APNs/FCM delivery via Expo's push service), not
      // something OTA JS alone can add; a build that doesn't include this plugin has no way to
      // register for or receive a real push at all.
      [
        "expo-notifications",
        {
          icon: "./assets/icon.png",
          color: "#1D4ED8",
        },
      ],
      [
        "react-native-google-mobile-ads",
        {
          // Google's own public test App IDs as the fallback -- real Google Mobile Ads
          // account App IDs (format ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY, from
          // admob.google.com -> Apps -> App settings) override via env vars once set up.
          // Ads work out of the box with real (Google-served) test ads either way.
          androidAppId: process.env.ADMOB_ANDROID_APP_ID || "ca-app-pub-3940256099942544~3347511713",
          iosAppId: process.env.ADMOB_IOS_APP_ID || "ca-app-pub-3940256099942544~1458002511",
          userTrackingUsageDescription:
            "TrackLine shows ads to help keep the app free. Allowing tracking lets those ads be more relevant -- you can decline and the app works the same either way.",
        },
      ],
    ],
    extra: {
      // Release gate §6: which EAS profile built this, and whether real AdMob App IDs are set (no
      // values) -- a store build without real ad IDs shows no ads instead of Google's test ads.
      buildProfile: process.env.EAS_BUILD_PROFILE || "development",
      admobIosAppIdSet: !!process.env.ADMOB_IOS_APP_ID,
      admobAndroidAppIdSet: !!process.env.ADMOB_ANDROID_APP_ID,
      googlePlacesApiKey: process.env.GOOGLE_PLACES_API_KEY,
      googleDirectionsApiKey: process.env.GOOGLE_DIRECTIONS_API_KEY,
      firebaseApiKey: process.env.FIREBASE_API_KEY,
      firebaseAuthDomain: process.env.FIREBASE_AUTH_DOMAIN,
      firebaseProjectId: process.env.FIREBASE_PROJECT_ID,
      firebaseStorageBucket: process.env.FIREBASE_STORAGE_BUCKET,
      firebaseMessagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
      firebaseAppId: process.env.FIREBASE_APP_ID,
      // The Google Sign-In *iOS* OAuth client ID -- distinct from any "Web client ID" the
      // Firebase Console shows by default (that one's for the web app's signInWithPopup flow
      // and won't work here). Comes from the same GoogleService-Info.plist mentioned above
      // (its CLIENT_ID field), or Google Cloud Console -> APIs & Services -> Credentials -> an
      // OAuth 2.0 Client ID of type "iOS".
      googleIosClientId: process.env.GOOGLE_IOS_CLIENT_ID,
      // Android Google sign-in: the "Web client" OAuth ID from Firebase console > Authentication >
      // Sign-in method > Google > Web SDK configuration. Not secret.
      googleWebClientId: process.env.GOOGLE_WEB_CLIENT_ID,
      admobBannerAndroidUnitId: process.env.ADMOB_ANDROID_BANNER_UNIT_ID,
      admobBannerIosUnitId: process.env.ADMOB_IOS_BANNER_UNIT_ID,
      admobAppOpenAndroidUnitId: process.env.ADMOB_ANDROID_APP_OPEN_UNIT_ID,
      admobAppOpenIosUnitId: process.env.ADMOB_IOS_APP_OPEN_UNIT_ID,
      admobInterstitialAndroidUnitId: process.env.ADMOB_ANDROID_INTERSTITIAL_UNIT_ID,
      admobInterstitialIosUnitId: process.env.ADMOB_IOS_INTERSTITIAL_UNIT_ID,
      // Transport for NSW Open Data (opendata.transport.nsw.gov.au) -- GTFS-realtime vehicle
      // positions for NSW buses/trains/ferries/light rail. Genuinely optional: services/
      // liveVehiclePositions.ts returns an empty result with no error when this is unset, so
      // the app works fine without it (Transit mode already shows real timetable-based ETAs
      // via Google Directions either way, see the "Public transit" note in Settings).
      nswTransportApiKey: process.env.NSW_TRANSPORT_API_KEY,
      // Waze-style redesign's map engine (@rnmapbox/maps) -- genuinely optional for now, same
      // "build the feature anyway, show an honest state" treatment as every other optional key
      // here. See src/map/mapboxAvailability.ts for the real, non-fabricated "is Mapbox actually
      // usable right now" check this backs, and NOTES.md for the full story.
      // Read at runtime by the Mapbox map (src/map-v2/mapbox.ts). EXPO_PUBLIC_MAPBOX_TOKEN first;
      // MAPBOX_PUBLIC_TOKEN is the name already stored in EAS.
      mapboxPublicToken: MAPBOX_TOKEN,
      buildStamp: BUILD_STAMP,
      // Tracky auto-mood's real "Rain at location" trigger -- genuinely optional, same
      // treatment as every other key here. src/services/trackyMood.ts's own rain check returns
      // false (never fabricated) when this is unset, so auto-mood just skips that one signal.
      // OpenWeatherMap's free-tier Current Weather API is the real, documented target this is
      // written against.
      openWeatherApiKey: process.env.OPENWEATHER_API_KEY,
      sentryDsn: process.env.SENTRY_DSN,
      eas: {
        // Not a secret -- EAS project IDs are meant to live directly in config, which is
        // also the only way `eas build`/`eas submit` can reliably find it, since this file
        // being a dynamic app.config.js (not static app.json) means the EAS CLI can't write
        // to it automatically the way `eas init` normally would.
        projectId: "dd1665d0-24fa-41ce-99d8-d94adf93788d",
      },
    },
  },
};
