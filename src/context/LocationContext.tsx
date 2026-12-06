import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { WATCH_RESTART_MS } from "@/location/locationGate";
import { AppState } from "react-native";
import * as Location from "expo-location";
import { isGpsReplayActive, subscribeGpsReplay, subscribeGpsReplayActiveChange, type ReplayFix } from "@/dev/gpsReplay";
import { askPermission, answered } from "@/services/permissionQueue";
import { subscribeNavBackgroundLocation } from "@/location/navBackgroundLocation";

interface LocationContextValue {
  location: Location.LocationObject | null;
  errorMsg: string | null;
  permissionGranted: boolean;
  // Real, explicit request -- previously nothing in the app ever reacted to a denied/undetermined
  // permission at all, so a fresh install (or a real denial) silently left the map on its
  // mount-time placeholder coordinate forever with no indication it wasn't the user's real
  // location. These let a screen build a real "we need your location" prompt instead.
  //
  // null until the very first real permission check resolves (never claim a definite yes/no
  // before actually asking) -- false once denied. iOS only ever offers the native permission
  // dialog once; after a real denial, canAskAgain (from expo-location's own real
  // PermissionResponse) tells a caller whether requestPermission() below can show that dialog
  // again or whether the only real path left is the system Settings app.
  permissionDenied: boolean;
  canAskAgain: boolean;
  // Re-runs the real permission request (and starts the watch on success) -- lets a "Try again"
  // button actually retry instead of only ever asking once on mount.
  requestPermission: () => void;
}

const LocationContext = createContext<LocationContextValue>({
  location: null,
  errorMsg: null,
  permissionGranted: false,
  permissionDenied: false,
  canAskAgain: true,
  requestPermission: () => {},
});

// DIAGNOSTIC BUILD -- Sentry native, the entire ad SDK, and AsyncStorage (Firebase persistence
// + Settings load) are now ALL conclusively ruled out (build 26: everything from all three off
// simultaneously, identical crash persisted). This isolates the next unconditional-on-launch
// native surface: expo-location's requestForegroundPermissionsAsync/watchPositionAsync, run
// together with MapScreen's DIAGNOSTIC_DISABLE_MAPVIEW (see MapScreen.tsx) so this build tests
// both remaining candidates -- location and the native MapView itself -- at once, the same
// combined-isolation approach build 25 used for Sentry+ads.
const DIAGNOSTIC_DISABLE_LOCATION_WATCH = false;

export function LocationProvider({ children }: { children: React.ReactNode }) {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  // Bumped by requestPermission() below to re-run the request effect on demand (a real "Try
  // again" retry), not just once on mount.
  const [retryTick, setRetryTick] = useState(0);
  const requestPermission = useCallback(() => setRetryTick((t) => t + 1), []);
  // Real, explicit request -- dev-only GPS replay. Tracked as state (not just read once) so
  // starting/stopping a replay AFTER this provider has already mounted (the realistic case --
  // the app launches normally first) actually switches the live GPS source, not just on the
  // next app restart. __DEV__-gated: this subscription is simply never created in production.
  const [replayActive, setReplayActive] = useState(__DEV__ && isGpsReplayActive());
  // Dev GPS replay stands in for real permission (adjusted while rendering, not in an effect).
  if (__DEV__ && replayActive && (!permissionGranted || permissionDenied)) {
    setPermissionGranted(true);
    setPermissionDenied(false);
  }
  // Battery: a fix a second while the app is in front (navigation matches every second); with the
  // screen off / app in the background, every 3 s or 10 m -- still enough for the voice to call
  // the next turn, at a fraction of the drain.
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => setForeground(next === "active"));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    if (!__DEV__) return;
    return subscribeGpsReplayActiveChange(setReplayActive);
  }, []);

  // In the background, fixes come from the navigation task (navBackgroundLocation.ts): the
  // watch below gets none there on iOS. In front, the watch is the source.
  useEffect(() => {
    if (foreground) return;
    return subscribeNavBackgroundLocation((loc) => setLocation(loc));
  }, [foreground]);

  useEffect(() => {
    if (DIAGNOSTIC_DISABLE_LOCATION_WATCH) return;

    if (__DEV__ && replayActive) {
      const unsubscribe = subscribeGpsReplay((fix: ReplayFix) => setLocation(fix));
      return unsubscribe;
    }

    let subscription: Location.LocationSubscription | null = null;
    let cancelled = false;
    let restartTimer: ReturnType<typeof setTimeout> | null = null;

    (async () => {
      const { status, canAskAgain: realCanAskAgain } = await askPermission("location", () => Location.requestForegroundPermissionsAsync(), {
        decided: async () => answered(await Location.getForegroundPermissionsAsync()),
      });
      if (cancelled) return;
      if (status !== "granted") {
        setErrorMsg("Location permission is required for navigation and nearby alerts.");
        setPermissionDenied(true);
        setCanAskAgain(realCanAskAgain);
        return;
      }
      setPermissionGranted(true);
      setPermissionDenied(false);
      setErrorMsg(null);

      subscription = await Location.watchPositionAsync(
        foreground
          ? { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 3 }
          : { accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 10 },
        (loc) => setLocation(loc),
        // iOS ends the watch on any error other than "location unknown" (expo-location's
        // LocationsStreamer). Without this the app never heard of it and waited forever; now it
        // starts a fresh watch a few seconds later.
        (reason) => {
          if (cancelled) return;
          setErrorMsg(`Location stopped: ${reason}`);
          restartTimer = setTimeout(() => {
            if (!cancelled) setRetryTick((t) => t + 1);
          }, WATCH_RESTART_MS);
        }
      );
    })();

    return () => {
      cancelled = true;
      if (restartTimer) clearTimeout(restartTimer);
      subscription?.remove();
    };
  }, [replayActive, retryTick, foreground]);

  return (
    <LocationContext.Provider
      value={{ location, errorMsg, permissionGranted, permissionDenied, canAskAgain, requestPermission }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation(): LocationContextValue {
  return useContext(LocationContext);
}
