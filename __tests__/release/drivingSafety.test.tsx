import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { Alert } from "react-native";
import { render, fireEvent } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { needsPassengerCheck, askIfMoving, resetPassengerCheck, MOVING_KMH, PASSENGER_CONFIRM_MS, PASSENGER_TITLE } from "@/safety/passengerCheck";
import { SafetyNoticeModal, hasAcceptedSafetyNotice, markSafetyNoticeAccepted, SAFETY_TITLE } from "@/components/SafetyNoticeModal";

const config = require("../../app.config.js");

describe("passenger check (release gate §6)", () => {
  beforeEach(() => {
    resetPassengerCheck();
    jest.restoreAllMocks();
  });

  it("only asks above walking pace", () => {
    expect(needsPassengerCheck(null, null, 0)).toBe(false);
    expect(needsPassengerCheck(0, null, 0)).toBe(false);
    expect(needsPassengerCheck(MOVING_KMH, null, 0)).toBe(false);
    expect(needsPassengerCheck(MOVING_KMH + 1, null, 0)).toBe(true);
    expect(needsPassengerCheck(NaN, null, 0)).toBe(false);
  });

  it("a passenger answer holds for 30 minutes", () => {
    expect(needsPassengerCheck(60, 1000, 1000 + PASSENGER_CONFIRM_MS)).toBe(false);
    expect(needsPassengerCheck(60, 1000, 1001 + PASSENGER_CONFIRM_MS)).toBe(true);
  });

  it("stopped: goes straight through with no question", async () => {
    const alert = jest.spyOn(Alert, "alert");
    await expect(askIfMoving(0)).resolves.toBe(true);
    expect(alert).not.toHaveBeenCalled();
  });

  it("moving + 'I'm driving' blocks; 'I'm a passenger' allows and is remembered", async () => {
    const alert = jest.spyOn(Alert, "alert");
    alert.mockImplementationOnce((title, _b, buttons) => {
      expect(title).toBe(PASSENGER_TITLE);
      buttons!.find((b) => b.text === "I'm driving")!.onPress!();
    });
    await expect(askIfMoving(50)).resolves.toBe(false);

    alert.mockImplementationOnce((_t, _b, buttons) => buttons!.find((b) => b.text === "I'm a passenger")!.onPress!());
    await expect(askIfMoving(50)).resolves.toBe(true);
    expect(alert).toHaveBeenCalledTimes(2);
    await expect(askIfMoving(80)).resolves.toBe(true);
    expect(alert).toHaveBeenCalledTimes(2);
  });

  it("dismissing the question counts as driving", async () => {
    jest.spyOn(Alert, "alert").mockImplementationOnce((_t, _b, _buttons, opts) => opts!.onDismiss!());
    await expect(askIfMoving(50)).resolves.toBe(false);
  });
});

describe("first-launch safety notice", () => {
  beforeEach(() => AsyncStorage.clear());

  it("is not accepted on a fresh install, and remembers once accepted", async () => {
    expect(await hasAcceptedSafetyNotice()).toBe(false);
    await markSafetyNoticeAccepted();
    expect(await hasAcceptedSafetyNotice()).toBe(true);
  });

  it("says it's a driving aid that comes after road rules, and accepts", async () => {
    const onAccept = jest.fn();
    const r = await render(<SafetyNoticeModal visible onAccept={onAccept} />);
    expect(r.getByText(SAFETY_TITLE)).toBeTruthy();
    expect(r.getByText(/driving aid only.*road rules/)).toBeTruthy();
    fireEvent.press(r.getByText("I understand"));
    expect(onAccept).toHaveBeenCalled();
  });
});

describe("background location wording", () => {
  it("Info.plist and the expo-location plugin say the same thing", () => {
    const cfg = typeof config === "function" ? config({ config: {} }) : config;
    const expo = cfg.expo ?? cfg;
    const plist = expo.ios.infoPlist.NSLocationAlwaysAndWhenInUseUsageDescription;
    const plugin = expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-location")[1].locationAlwaysAndWhenInUsePermission;
    expect(plugin).toBe(plist);
    expect(plist).toMatch(/while you navigate/);
  });
});

describe("first launch: one dialog at a time", () => {
  it("the vehicle picker waits for the safety notice to be accepted", () => {
    const map = require("fs").readFileSync("src/screens/MapScreen.tsx", "utf8") as string;
    expect(map).toMatch(/\{safetyNoticeDone && shouldShowVehiclePicker\(/);
    expect(map).toMatch(/const acceptSafetyNotice = useCallback\(\(\) => \{\s*setSafetyNoticeVisible\(false\);\s*setSafetyNoticeDone\(true\);/);
  });
});
