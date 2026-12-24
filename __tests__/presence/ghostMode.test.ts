// Ghost mode regression tests. Root causes fixed:
//  1. "Friends only" sent your position like "Visible to everyone" (there is no friends list).
//  2. The server never knew your choice, so an update already on its way when you switched to
//     Ghost mode could put you back on other drivers' maps.
//  3. Visible drivers were only ever sent while on a route, so "Visible" did nothing on a
//     normal drive.
//  4. Auto-ghost silently flipped you back after every trip with no way to turn it off, while
//     the Visibility sheet promised an "auto-ghost" setting that didn't exist.
import { describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("@/services/firebase", () => ({ db: {} }));
jest.mock("firebase/firestore", () => ({ doc: () => ({}), getDoc: () => Promise.resolve({ exists: () => false }), setDoc: () => Promise.resolve() }));

import { isShownToOthers, shouldSendPresence, PRESENCE_MIN_SPEED_KMH } from "@/services/presenceRules";
import { loadSettings, DEFAULT_SETTINGS } from "@/services/settings";
import { VISIBILITY_OPTIONS } from "@/settings/choiceLists";

// The server's copy of the rule (plain Node module, no Firebase).
const server = require("../../firebase/functions/presenceVisibility.js");

const MAP = readFileSync("src/screens/MapScreen.tsx", "utf8");

describe("who can see you", () => {
  it("only Visible to everyone is shown; Ghost mode and an old Friends only are hidden (app and server agree)", () => {
    for (const mode of ["everyone", "ghost", "friendsOnly"] as const) {
      expect(isShownToOthers(mode)).toBe(server.isShownToOthers(mode));
    }
    expect(isShownToOthers("everyone")).toBe(true);
    expect(isShownToOthers("ghost")).toBe(false);
    expect(isShownToOthers("friendsOnly")).toBe(false);
  });

  it("Friends only is no longer offered anywhere, and a saved one becomes Ghost mode", async () => {
    expect(VISIBILITY_OPTIONS.map((o) => o.key)).toEqual(["everyone", "ghost"]);
    expect(readFileSync("src/screens/VisibilitySheet.tsx", "utf8")).not.toMatch(/friendsOnly/);
    await AsyncStorage.setItem("@trackline/settings", JSON.stringify({ ...DEFAULT_SETTINGS, visibility: "friendsOnly" }));
    expect((await loadSettings()).visibility).toBe("ghost");
  });

  it("new installs start in Ghost mode with auto-ghost on", () => {
    expect(DEFAULT_SETTINGS.visibility).toBe("ghost");
    expect(DEFAULT_SETTINGS.autoGhost).toBe(true);
  });
});

describe("the server keeps the newest choice", () => {
  const t = 1_000_000;
  it("a stale 'everyone' update that lands after a switch to Ghost mode is refused", () => {
    const stored = { mode: "ghost", setAt: t + 5000 };
    const late = server.incomingChoice({ visibility: "everyone", visibilitySetAt: t });
    expect(server.resolveVisibility(stored, late)).toEqual({ mode: "ghost", save: null });
  });
  it("a newer choice replaces the saved one", () => {
    const stored = { mode: "ghost", setAt: t };
    const now = server.incomingChoice({ visibility: "everyone", visibilitySetAt: t + 1 });
    expect(server.resolveVisibility(stored, now)).toEqual({ mode: "everyone", save: { mode: "everyone", setAt: t + 1 } });
  });
  it("an older app that sends no choice is held to a saved Ghost choice, and otherwise counts as visible", () => {
    expect(server.resolveVisibility({ mode: "ghost", setAt: t }, null).mode).toBe("ghost");
    expect(server.resolveVisibility(null, null).mode).toBe("everyone");
  });
  it("junk choices are ignored", () => {
    expect(server.incomingChoice({ visibility: "admin", visibilitySetAt: t })).toBeNull();
    expect(server.incomingChoice({ visibility: "ghost", visibilitySetAt: "soon" })).toBeNull();
  });
});

describe("when the app sends your position", () => {
  it("sends while moving, and once stopped only to withdraw a Tracky that's showing", () => {
    expect(shouldSendPresence({ samples: 1, recentMaxKmh: 60, showing: false })).toBe(false);
    expect(shouldSendPresence({ samples: 3, recentMaxKmh: PRESENCE_MIN_SPEED_KMH, showing: false })).toBe(true);
    expect(shouldSendPresence({ samples: 3, recentMaxKmh: 0, showing: true })).toBe(true);
    expect(shouldSendPresence({ samples: 3, recentMaxKmh: 0, showing: false })).toBe(false);
  });

  it("Visible drivers are sent on any drive, not only on a route, and the choice goes with every call", () => {
    expect(MAP).not.toMatch(/presenceRouteActive/);
    expect(MAP).toMatch(/if \(!presenceUid \|\| !shownToOthers\) return;/);
    expect(MAP).toMatch(/\.\.\.visibilityChoiceRef\.current,/);
    expect(MAP).toMatch(/callClearPresence\(visibilityChoiceRef\.current\);/);
  });
});
