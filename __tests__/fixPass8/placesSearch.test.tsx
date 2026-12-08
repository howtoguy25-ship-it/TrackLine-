// Fix pass 8 §1: places search along the route -- real requests (Google Places API (New) Text
// Search with the route polyline), the right request for every category and for typed text,
// distance along the road (Google's own routing leg, not as the crow flies), detour from Google's
// routing, 72pt rows with one compact Add stop pill, a place card with Add stop + Go, pins.
import React from "react";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

const mockFetch = jest.fn<(service: string, url: string, init: { headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>>();
jest.mock("@/services/netFetch", () => ({ netFetch: (...a: unknown[]) => (mockFetch as unknown as (...x: unknown[]) => unknown)(...a) }));
const mockLog = jest.fn();
jest.mock("@/services/sentry", () => ({ Sentry: { logger: { info: (...a: unknown[]) => mockLog(...a), error: (...a: unknown[]) => mockLog(...a) } } }));
jest.mock("@/config/env", () => ({ env: { googlePlacesApiKey: "AIzaTEST-KEY-123" } }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { ALONG_CATEGORIES, aheadFrom, alongPinIcon, searchAlongRoute } from "@/places/alongRoute";
import { searchNearbyNew } from "@/places/nearbyNew";
import { SearchAlongRouteSheet, ROW_HEIGHT, alongDistance } from "@/components/SearchAlongRouteSheet";
import { CHIP_HEIGHT } from "@/components/ui/Button";

const ROUTE = [
  { latitude: -33.9175, longitude: 151.0345 },
  { latitude: -33.8656, longitude: 151.0404 },
  { latitude: -33.815, longitude: 151.0036 },
];
const ORIGIN = ROUTE[0];
/** A Places (New) searchText answer in Google's documented shape (places + routingSummaries). */
const answer = (n: number) => ({
  places: Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    displayName: { text: `Place ${i}` },
    formattedAddress: `${i} Rawson St, Auburn NSW`,
    shortFormattedAddress: `${i} Rawson St`,
    location: { latitude: -33.85 - i * 0.01, longitude: 151.03 },
  })),
  routingSummaries: Array.from({ length: n }, (_, i) => ({ legs: [{ duration: `${600 + i * 60}s`, distanceMeters: 14_000 + i * 1000 }, { duration: "900s", distanceMeters: 12_000 }] })),
});
const ok = (json: unknown) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(json) });

beforeEach(() => {
  mockFetch.mockReset();
  mockLog.mockReset();
});

describe("the request each chip sends (Search Along Route)", () => {
  for (const c of ALONG_CATEGORIES)
    it(`${c.label}: textQuery "${c.query}", includedType ${c.type}, the route polyline, routing from you`, async () => {
      mockFetch.mockReturnValueOnce(ok(answer(2)));
      const r = await searchAlongRoute({ query: c.query, type: c.type, route: ROUTE, origin: ORIGIN, remainingSeconds: 1440 });
      const [, url, init] = mockFetch.mock.calls[0];
      expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
      const body = JSON.parse(init.body);
      expect(body).toMatchObject({ textQuery: c.query, includedType: c.type, routingParameters: { origin: ORIGIN, travelMode: "DRIVE" } });
      expect(typeof body.searchAlongRouteParameters.polyline.encodedPolyline).toBe("string");
      expect(init.headers["X-Goog-FieldMask"]).toMatch(/routingSummaries/);
      expect(r).toHaveLength(2);
      // Logged: endpoint, status, results -- never the key, never the position.
      const logged = JSON.stringify(mockLog.mock.calls);
      expect(logged).toMatch(/places:searchText/);
      expect(logged).toMatch(/"status":200/);
      expect(logged).not.toMatch(/AIzaTEST/);
      expect(logged).not.toMatch(/-33\.9175|151\.0345/);
    });

  it("distance is along the road from you (Google's first leg); the detour is both legs minus the drive anyway", async () => {
    mockFetch.mockReturnValueOnce(ok(answer(1)));
    const [r] = await searchAlongRoute({ query: "petrol station", type: "gas_station", route: ROUTE, origin: ORIGIN, remainingSeconds: 1440 });
    expect(r.aheadMeters).toBe(14_000); // "14 km" ahead, not the straight-line distance
    expect(alongDistance(r)).toBe(14_000);
    expect(r.detourSeconds).toBe(600 + 900 - 1440); // +1 min
    expect(aheadFrom({})).toBeNull();
  });

  it("a refused request says so (with Google's reason) and is logged as failed", async () => {
    mockFetch.mockReturnValueOnce(Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({ error: { message: "API key not valid" } }) }));
    await expect(searchAlongRoute({ query: "coffee", type: "cafe", route: ROUTE, origin: ORIGIN, remainingSeconds: 600 })).rejects.toThrow(/API key not valid/);
    expect(JSON.stringify(mockLog.mock.calls)).toMatch(/"status":403/);
  });

  it("home Food chip: Nearby Search for restaurants around you, logged", async () => {
    mockFetch.mockReturnValueOnce(ok({ places: answer(3).places }));
    const r = await searchNearbyNew("food", ORIGIN, 2000);
    const [, url, init] = mockFetch.mock.calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchNearby");
    expect(JSON.parse(init.body).includedTypes).toEqual(expect.arrayContaining(["restaurant"]));
    expect(r).toHaveLength(3);
    expect(JSON.stringify(mockLog.mock.calls)).toMatch(/searchNearby/);
  });

  it("pins use the category's icon", () => {
    expect([alongPinIcon("fuel"), alongPinIcon("food"), alongPinIcon("parking"), alongPinIcon("coffee"), alongPinIcon(null)]).toEqual(["fuel", "restaurant", "parking", "place-page", "place-page"]);
  });
});

describe("the sheet", () => {
  const props = { route: ROUTE, origin: ORIGIN, remainingSeconds: 1440, unit: "km" as const, onClose: jest.fn(), onAddStop: jest.fn(), onGo: jest.fn() };

  it("typed text ('pizza') searches after 250 ms, with no category type", async () => {
    jest.useFakeTimers();
    mockFetch.mockImplementation(() => ok(answer(2)));
    await render(<SearchAlongRouteSheet {...props} />);
    mockFetch.mockClear();
    await fireEvent.changeText(screen.getByTestId("search-along-input"), "pizza");
    await act(async () => {
      jest.advanceTimersByTime(240);
    });
    expect(mockFetch).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(20);
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0][2].body);
    expect(body.textQuery).toBe("pizza");
    expect(body.includedType).toBeUndefined();
    jest.useRealTimers();
  });

  it("72pt rows, one compact blue Add stop pill each; the row opens a card with Add stop and Go; results go up for pins", async () => {
    mockFetch.mockImplementation(() => ok(answer(2)));
    const onAddStop = jest.fn();
    const onGo = jest.fn();
    const onResults = jest.fn();
    await render(<SearchAlongRouteSheet {...props} onAddStop={onAddStop} onGo={onGo} onResults={onResults} />);
    await waitFor(() => expect(screen.getByTestId("search-along-row-p0")).toBeTruthy());
    expect(ROW_HEIGHT).toBe(72);
    expect(StyleSheet.flatten(screen.getByTestId("search-along-row-p0").props.style)).toMatchObject({ height: 72 });
    // One compact pill (the family's Chip, 36pt) in go-blue, not stacked full-size buttons.
    expect(StyleSheet.flatten(screen.getByTestId("search-along-add-p0").props.style)).toMatchObject({ minHeight: CHIP_HEIGHT });
    expect(screen.queryByTestId("search-along-go-p0")).toBeNull(); // no stacked buttons on the row
    expect(screen.getByText("14 km")).toBeTruthy();
    expect(onResults).toHaveBeenLastCalledWith(expect.arrayContaining([expect.objectContaining({ placeId: "p0" })]), "fuel");
    await fireEvent.press(screen.getByTestId("search-along-add-p0"));
    expect(onAddStop).toHaveBeenCalledWith(expect.objectContaining({ placeId: "p0" }));
    await fireEvent.press(screen.getByTestId("search-along-row-p1"));
    expect(screen.getByTestId("search-along-card-p1")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("search-along-go-p1"));
    expect(onGo).toHaveBeenCalledWith(expect.objectContaining({ placeId: "p1" }));
    await fireEvent.press(screen.getByTestId("search-along-card-add-p1"));
    expect(onAddStop).toHaveBeenLastCalledWith(expect.objectContaining({ placeId: "p1" }));
    expect(screen.getByText("Cancel")).toBeTruthy();
  });

  it("a pin tapped on the map highlights its row", async () => {
    mockFetch.mockImplementation(() => ok(answer(2)));
    const r = await render(<SearchAlongRouteSheet {...props} highlightedId={null} />);
    await waitFor(() => expect(screen.getByTestId("search-along-row-p1")).toBeTruthy());
    await r.rerender(<SearchAlongRouteSheet {...props} highlightedId="p1" />);
    const style = StyleSheet.flatten(screen.getByTestId("search-along-row-p1").props.style);
    expect(style.backgroundColor).toBeDefined();
  });
});
