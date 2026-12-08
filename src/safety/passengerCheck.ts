// Release gate §6 (driving safety): typing a search or filing a report while the car is moving is
// for passengers. Above walking pace, the app asks once -- "I'm a passenger" lets it through for the
// next 30 minutes, "I'm driving" stops it (voice search and Stop / Report-when-stopped stay open).
// The rule is pure (needsPassengerCheck); askIfMoving shows the question.
import { Alert } from "react-native";

/** Faster than this (km/h) counts as moving. */
export const MOVING_KMH = 10;
/** A "passenger" answer holds this long. */
export const PASSENGER_CONFIRM_MS = 30 * 60_000;

export const PASSENGER_TITLE = "Are you a passenger?";
export const PASSENGER_BODY = "For safety, typing and reporting are for passengers, or once you've stopped. Voice search works hands-free.";

export function needsPassengerCheck(speedKmh: number | null | undefined, confirmedAtMs: number | null, nowMs: number): boolean {
  if (speedKmh == null || !Number.isFinite(speedKmh) || speedKmh <= MOVING_KMH) return false;
  return confirmedAtMs == null || nowMs - confirmedAtMs > PASSENGER_CONFIRM_MS;
}

let confirmedAt: number | null = null;

/** For tests. */
export function resetPassengerCheck(): void {
  confirmedAt = null;
}

/**
 * Resolves true when it's fine to go on: not moving, a recent "passenger" answer, or the answer
 * now. False when the driver says they're driving.
 */
export function askIfMoving(speedKmh: number | null | undefined, nowMs = Date.now()): Promise<boolean> {
  if (!needsPassengerCheck(speedKmh, confirmedAt, nowMs)) return Promise.resolve(true);
  return new Promise((resolve) => {
    Alert.alert(
      PASSENGER_TITLE,
      PASSENGER_BODY,
      [
        { text: "I'm driving", style: "cancel", onPress: () => resolve(false) },
        {
          text: "I'm a passenger",
          onPress: () => {
            confirmedAt = Date.now();
            resolve(true);
          },
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}
