// Release gate §4/§6: turn-by-turn keeps going with the screen locked or another app open.
//
// Root cause: the app's only location source was expo-location's watchPositionAsync, whose iOS
// provider always sets allowsBackgroundLocationUpdates = false (BaseLocationProvider.swift). So
// the moment the phone locked mid-drive iOS stopped sending fixes and guidance froze, while
// Info.plist still declared the "location" background mode for it. Only the task-based
// startLocationUpdatesAsync turns background updates on (EXLocationTaskConsumer.m), and it
// needs only the "While Using" permission when the driver starts it -- starting navigation --
// with iOS's blue location indicator showing. It runs only while a route is active.
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import type { LocationObject } from "expo-location";

export const NAV_LOCATION_TASK = "trackline-nav-location";

type Listener = (loc: LocationObject) => void;
const listeners = new Set<Listener>();

/** Fixes from the background task (latest last). The location provider listens while in the background. */
export function subscribeNavBackgroundLocation(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The task body, exported for tests. Hands each new fix to the listeners, oldest first. */
export function handleNavLocationTask({ data, error }: { data?: unknown; error?: unknown }): void {
  if (error || !data) return;
  const locations = (data as { locations?: LocationObject[] }).locations ?? [];
  for (const loc of [...locations].sort((a, b) => a.timestamp - b.timestamp)) {
    for (const fn of listeners) fn(loc);
  }
}

// Defined at load (TaskManager requires it at the top level); App.tsx imports this file early.
try {
  if (!TaskManager.isTaskDefined(NAV_LOCATION_TASK)) {
    TaskManager.defineTask(NAV_LOCATION_TASK, async (body) => handleNavLocationTask(body as { data?: unknown; error?: unknown }));
  }
} catch {
  // No task manager (tests, web): the foreground watch still works.
}

export const NAV_LOCATION_OPTIONS: Location.LocationTaskOptions = {
  accuracy: Location.Accuracy.BestForNavigation,
  activityType: Location.ActivityType.AutomotiveNavigation,
  pausesUpdatesAutomatically: false,
  showsBackgroundLocationIndicator: true,
  distanceInterval: 5,
  timeInterval: 1000,
  foregroundService: {
    notificationTitle: "TrackLine is navigating",
    notificationBody: "Directions continue with the screen off.",
  },
};

/** Start background fixes for a drive. Never throws: without it the drive still works on screen. */
export async function startNavBackgroundLocation(): Promise<boolean> {
  try {
    if (!(await TaskManager.isAvailableAsync())) return false;
    if (await Location.hasStartedLocationUpdatesAsync(NAV_LOCATION_TASK)) return true;
    await Location.startLocationUpdatesAsync(NAV_LOCATION_TASK, NAV_LOCATION_OPTIONS);
    return true;
  } catch (err) {
    console.warn("[location] background updates for navigation unavailable", err);
    return false;
  }
}

/** Stop them when the drive ends. */
export async function stopNavBackgroundLocation(): Promise<void> {
  try {
    if (await Location.hasStartedLocationUpdatesAsync(NAV_LOCATION_TASK)) await Location.stopLocationUpdatesAsync(NAV_LOCATION_TASK);
  } catch {
    // Already stopped.
  }
}
