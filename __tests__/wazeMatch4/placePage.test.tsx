// Waze-match 4 §6: the place page -- the map zoomed to the exact address (z18) with our red pin;
// the sheet: name, distance pill, address, Save / Share / More, Photos with Add photo, "Onsite
// services" chips from the place's own data, hours and rating when known, pinned View routes.
import React from "react";
import { readFileSync } from "fs";
import { describe, expect, it, jest } from "@jest/globals";
import { act, render, screen, within } from "@testing-library/react-native";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("expo-haptics", () => ({ impactAsync: () => Promise.resolve(), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock("expo-image-picker", () => ({}));
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "u1", isAnonymous: false } }) }));
jest.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ settings: { distanceUnit: "km" } }) }));
const mockInfo: { current: unknown } = { current: null };
jest.mock("@/services/places", () => ({ getPlaceInfo: () => Promise.resolve(mockInfo.current) }));
const mockParks: { current: { name: string; distanceMeters: number }[] } = { current: [] };
jest.mock("@/services/osmPlaces", () => ({
  getOsmPlaceInfo: () => Promise.resolve(null),
  isOsmPlaceId: () => false,
  searchNearbyOsmPlaces: () => Promise.resolve(mockParks.current),
}));
jest.mock("@/services/savedPlaces", () => ({
  getSavedPlaces: () => Promise.resolve({ home: null, work: null, custom: [] }),
  subscribeSavedPlaces: () => () => {},
  addCustomPlace: jest.fn(),
  removeCustomPlace: jest.fn(),
  setHomeOrWork: jest.fn(),
  pushSavedPlacesToProfile: jest.fn(() => Promise.resolve()),
}));
jest.mock("@/services/placeContributions", () => ({ getApprovedPlacePhotos: () => Promise.resolve([]), reportPlace: jest.fn(), submitPlacePhoto: jest.fn() }));

import { PlacePage, PLACE_PAGE_SHEET_FRACTION, PLACE_PAGE_ZOOM } from "@/screens/PlacePage";
import { onsiteServices, servicesFromOsmTags } from "@/services/placePageLogic";

const { googleServices } = jest.requireActual("@/services/places") as typeof import("@/services/places");

const place = { placeId: "ChIJ-food", name: "Street Food Bazaar", address: "22 Garema Cct, Kingsgrove NSW", location: { latitude: -33.94, longitude: 151.1 } };
const google = {
  ...place,
  rating: 4.4,
  userRatingsTotal: 812,
  openNow: true,
  weekdayText: ["Monday: 11:00 AM – 9:00 PM", "Tuesday: 11:00 AM – 9:00 PM", "Wednesday: 11:00 AM – 9:00 PM", "Thursday: 11:00 AM – 9:00 PM", "Friday: 11:00 AM – 10:00 PM", "Saturday: 11:00 AM – 10:00 PM", "Sunday: 11:00 AM – 9:00 PM"],
  reviews: [],
  photoUrls: ["https://example.test/p1.jpg"],
  photoAttributions: ["A driver"],
  services: { takeaway: true, dineIn: true, delivery: false, wheelchair: true },
};

async function page() {
  await render(<PlacePage place={place} origin={{ latitude: -33.93, longitude: 151.09 }} onBack={jest.fn()} onClose={jest.fn()} onViewRoutes={jest.fn()} onSeeMoreParking={jest.fn()} onPlanDrive={jest.fn()} />);
  await act(async () => {});
}

describe("the map above: the exact address, our pin", () => {
  it("zoom 18, flat, north up, in the top 40%", () => {
    expect(PLACE_PAGE_ZOOM).toBe(18);
    expect(PLACE_PAGE_SHEET_FRACTION).toBe(0.6);
    const src = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(src).toMatch(/camera\.move\("focus", \{ center: place\.location, zoom: PLACE_PAGE_ZOOM, heading: 0, pitch: 0 \}/);
    // The pin sits exactly on the address point (a view marker centred on it -- the simulator proof
    // showed the old symbol-layer pin never appeared), red with a white centre and a soft shadow.
    expect(src).toMatch(/placePin=\{placePage && !route && !pendingDestination && !isAreaPlace\(placePage\.types\) \? placePage\.location : null\}/);
    const layers = readFileSync("src/map-v2/MapboxLayers.tsx", "utf8");
    expect(layers).toMatch(/<MarkerPin coordinate=\{props\.placePin\} anchor=\{\{ x: 0\.5, y: 0\.5 \}\}>\s*<PlacePagePin \/>/);
    expect(layers).toMatch(/backgroundColor: "#E5342B"/);
  });
});

describe("the sheet", () => {
  it("name, distance pill, address; Save / Share / More; Photos with Add photo; Onsite services; hours and rating; View routes", async () => {
    mockInfo.current = google;
    mockParks.current = [{ name: "Kingsgrove car park", distanceMeters: 20 }]; // on site
    await page();
    expect(screen.getByText("Street Food Bazaar")).toBeTruthy();
    expect(screen.getByText(/km away$/)).toBeTruthy();
    expect(screen.getByText("22 Garema Cct, Kingsgrove NSW")).toBeTruthy();
    for (const t of ["Save", "Share", "More", "Photos", "Add photo", "Onsite services", "View routes"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    const chips = within(screen.getByTestId("place-services"));
    expect(chips.getByText("Takeaway")).toBeTruthy();
    expect(chips.getByText("Dine-in")).toBeTruthy();
    expect(chips.getByText("Parking")).toBeTruthy();
    expect(chips.getByText("Wheelchair access")).toBeTruthy();
    expect(chips.queryByText("Delivery")).toBeNull(); // Google said no
    expect(screen.getByText(/★ 4\.4/)).toBeTruthy();
    expect(screen.getByText(/Today /)).toBeTruthy();
  });

  it("order: tiles, Photos, Onsite services, then hours and rating", async () => {
    mockInfo.current = google;
    await page();
    const tree = JSON.stringify(screen.toJSON());
    const at = (t: string) => tree.indexOf(t);
    expect(at('"Share"')).toBeLessThan(at('"Photos"'));
    expect(at('"Photos"')).toBeLessThan(at('"Onsite services"'));
    expect(at('"Onsite services"')).toBeLessThan(at("★"));
  });

  it("nothing known: no services section at all (never guessed)", async () => {
    mockInfo.current = { ...google, services: undefined };
    mockParks.current = [{ name: "Far car park", distanceMeters: 400 }]; // nearby, not on site
    await page();
    expect(screen.queryByText("Onsite services")).toBeNull();
  });
});

describe("services come only from the provider's yes", () => {
  it("Google: takeout / dine_in / delivery / wheelchair_accessible_entrance; absent fields stay unknown", () => {
    expect(googleServices({ takeout: true, dine_in: false })).toEqual({ takeaway: true, dineIn: false });
    expect(googleServices({})).toBeUndefined();
  });
  it("OpenStreetMap tags", () => {
    expect(servicesFromOsmTags({ takeaway: "yes", delivery: "yes", wheelchair: "yes", indoor_seating: "yes" })).toEqual({ takeaway: true, delivery: true, wheelchair: true, dineIn: true });
    expect(servicesFromOsmTags({ takeaway: "only" })).toEqual({ takeaway: true, dineIn: false });
    expect(servicesFromOsmTags({ wheelchair: "limited" })).toBeUndefined();
  });
  it("chips in a fixed order; Parking only for a car park at the place itself", () => {
    expect(onsiteServices({ wheelchair: true, takeaway: true, delivery: true, dineIn: true }, { kind: "onsite", name: "x" })).toEqual(["takeaway", "dineIn", "delivery", "parking", "wheelchair"]);
    expect(onsiteServices(undefined, { kind: "nearby", name: "x", walkMinutes: 4 })).toEqual([]);
    expect(onsiteServices({ takeaway: false }, null)).toEqual([]);
  });
});
