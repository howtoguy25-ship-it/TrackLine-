// Release gate add-on B: a tapped notification opens its screen -- a dashboard message's link,
// a planned-drive reminder -- with the app running or launched by the tap. (Delivery itself, in
// the foreground, background and closed, is on the phone checklist: it needs a real device.)
import { describe, expect, it, jest } from "@jest/globals";

let mockTap: ((r: unknown) => void) | null = null;
let mockLaunch: unknown = null;
jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: (fn: (r: unknown) => void) => {
    mockTap = fn;
    return { remove: () => (mockTap = null) };
  },
  getLastNotificationResponseAsync: async () => mockLaunch,
}));
jest.mock("@/services/deviceSession", () => ({ saveExpoPushToken: async () => {} }));
jest.mock("@/services/permissionQueue", () => ({ askPermission: async () => ({ status: "granted" }) }));

import { installNotificationTapRouting, notificationLink } from "@/services/pushNotifications";
import { deepLinkTarget } from "@/navigation/deepLinks";

const resp = (data: unknown) => ({ notification: { request: { content: { data } } } });

describe("notification taps", () => {
  it("links: a message's own link, planned drive -> Plan a drive, inbox -> Inbox; nothing else", () => {
    expect(notificationLink({ campaignId: "c1", deepLink: "trackline://inbox" })).toBe("trackline://inbox");
    expect(notificationLink({ kind: "plannedDrive", driveId: "d1" })).toBe("trackline://plan");
    expect(notificationLink({ deepLink: "https://evil.example" })).toBeNull();
    expect(notificationLink(undefined)).toBeNull();
    expect(deepLinkTarget("trackline://plan")).toEqual({ screen: "PlanADrive" });
    expect(deepLinkTarget("trackline://inbox")).toEqual({ screen: "Inbox" });
  });

  it("app running: the tap opens the screen", async () => {
    const open = jest.fn();
    const off = installNotificationTapRouting(open, () => true);
    mockTap!(resp({ kind: "plannedDrive", driveId: "d1" }));
    expect(open).toHaveBeenCalledWith("trackline://plan");
    off();
    expect(mockTap).toBeNull();
  });

  it("launched by the tap: waits for the navigator, then opens it", async () => {
    jest.useFakeTimers();
    mockLaunch = resp({ deepLink: "trackline://inbox" });
    let ready = false;
    const open = jest.fn();
    installNotificationTapRouting(open, () => ready);
    await Promise.resolve();
    await Promise.resolve();
    expect(open).not.toHaveBeenCalled();
    ready = true;
    jest.advanceTimersByTime(300);
    expect(open).toHaveBeenCalledWith("trackline://inbox");
    jest.useRealTimers();
  });
});
