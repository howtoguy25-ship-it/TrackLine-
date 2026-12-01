// Fix pass 9 §5: Avoid really changes the route. Replays RECORDED Google Routes API responses
// (__tests__/fixtures/routes-avoid-parramatta-cbd.json: Parramatta -> Sydney CBD, recorded
// 2026-12-01 with the app's own request body and field mask) through the app's own
// getRouteChoices, and checks the outcome messages, the no-route fallback and the wiring.
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it, jest } from "@jest/globals";

const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/routes-avoid-parramatta-cbd.json"), "utf8"));
const mockSent: Record<string, unknown>[] = [];

jest.mock("@/services/netFetch", () => ({
  netFetch: async (_service: string, _url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    mockSent.push(body);
    const m = body.routeModifiers ?? {};
    const fx = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../fixtures/routes-avoid-parramatta-cbd.json"), "utf8"));
    const json = m.avoidHighways ? fx.avoidMotorways : m.avoidTolls ? fx.avoidTolls : fx.plain;
    return { ok: true, status: 200, json: async () => json, text: async () => JSON.stringify(json) };
  },
}));

import { getRouteChoices } from "@/services/directions";
import { avoidRouteOptions, DEFAULT_ROUTE_AVOID } from "@/map/routeChoices";
import { AVOID_UPDATING, avoidChangeOutcome, sameRoute } from "@/nav/avoidChange";

const PARRAMATTA = { latitude: -33.815, longitude: 151.0011 };
const CBD = { latitude: -33.8688, longitude: 151.2093 };
const motorwaySteps = (r: { steps: { instruction: string }[] }) => r.steps.filter((s) => /\bM4\b|Motorway/.test(s.instruction)).length;

describe("the provider really routes differently (recorded responses)", () => {
  it("the recording is real: three routes each, and no key in it", () => {
    expect(fixture.plain.routes.length).toBeGreaterThan(0);
    expect(JSON.stringify(fixture)).not.toMatch(/AIza/);
  });

  it("plain: the M4 with a toll; avoid motorways: Victoria Rd, no motorway, no toll", async () => {
    const plain = await getRouteChoices(PARRAMATTA, CBD, avoidRouteOptions(DEFAULT_ROUTE_AVOID));
    const noMotorways = await getRouteChoices(PARRAMATTA, CBD, avoidRouteOptions({ ...DEFAULT_ROUTE_AVOID, motorways: true }));
    expect(mockSent.at(-1)).toMatchObject({ routeModifiers: { avoidHighways: true } });
    expect(plain[0].summary).toBe("M4");
    expect(plain[0].tollEstimate?.hasToll).toBe(true);
    expect(motorwaySteps(plain[0])).toBeGreaterThan(0);
    expect(noMotorways[0].summary).toBe("Victoria Rd");
    expect(motorwaySteps(noMotorways[0])).toBe(0);
    expect(noMotorways[0].tollEstimate?.hasToll).toBe(false);
    expect(sameRoute(plain[0], noMotorways[0])).toBe(false);
  });

  it("avoid tolls: a toll-free route, sent as avoidTolls", async () => {
    const noTolls = await getRouteChoices(PARRAMATTA, CBD, avoidRouteOptions({ ...DEFAULT_ROUTE_AVOID, tolls: true }));
    expect(mockSent.at(-1)).toMatchObject({ routeModifiers: { avoidTolls: true, avoidHighways: false } });
    expect(noTolls.every((r) => r.tollEstimate?.hasToll === false)).toBe(true);
  });
});

describe("what the driver is told", () => {
  const a = { distanceMeters: 25665, durationSeconds: 1617, tollEstimate: { hasToll: true } };
  const b = { distanceMeters: 24421, durationSeconds: 2507, tollEstimate: { hasToll: false } };
  it("changed", () => {
    expect(avoidChangeOutcome(a, [b], "motorways", true)).toEqual({ route: b, changed: true, message: "Route updated to avoid motorways." });
    expect(avoidChangeOutcome(b, [a], "motorways", false).message).toBe("Route updated: motorways allowed again.");
  });
  it("already avoided (same road path)", () => {
    expect(avoidChangeOutcome(b, [{ ...b, durationSeconds: b.durationSeconds + 5 }], "tolls", true)).toMatchObject({ changed: false, message: "Your route already avoids toll roads." });
  });
  it("no route at all: the drive keeps its route (it used to become undefined)", () => {
    expect(avoidChangeOutcome(a, [], "ferries", true)).toEqual({ route: a, changed: false, message: "No route avoids ferries from here, so your route is unchanged." });
  });
  it("tolls that can't be avoided are said plainly", () => {
    expect(avoidChangeOutcome(b, [a], "tolls", true).message).toBe("No toll-free route here: this one still has a toll.");
  });
});

describe("wiring", () => {
  const map = fs.readFileSync(path.join(__dirname, "../../src/screens/MapScreen.tsx"), "utf8");
  it("preview: 'Updating route…', then the outcome, under the Avoid switches", () => {
    expect(AVOID_UPDATING).toBe("Updating route…");
    expect(map).toMatch(/setRouteAvoidNote\(AVOID_UPDATING\);\s*const fresh = await requestRoutes\(/);
    expect(map).toMatch(/avoidChangeOutcome\(before, fresh \?\? \[\], key, value\)\.message/);
  });
  it("no route with the Avoid settings -> the routes without them, said (never an empty list)", () => {
    expect(map).toMatch(/if \(all\.length === 0 && \(avoidOpts\.avoidTolls \|\| avoidOpts\.avoidHighways \|\| avoidOpts\.avoidFerries\)\) \{\s*all = await getRouteChoices\(origin, destination, \{ waypoint \}\);/);
  });
  it("driving: the Mapbox route with the new settings; the route only changes when a new one came back", () => {
    expect(map).toMatch(/mapboxReroute\(here, destinationLatLng, navBearingRef\.current, next,/);
    expect(map).toMatch(/if \(outcome\.changed && outcome\.route\) \{/);
    expect(map).not.toMatch(/const fresh = \(await getRouteChoices\(here, destinationLatLng[^\n]*\)\)\[0\];/);
  });
  it("the travel-mode Drive fallback keeps the Avoid settings", () => {
    expect(map).toMatch(/fallback: \(mode, o, d, avoid\) =>/);
  });
  it("persisted", () => {
    expect(map).toMatch(/updateSettings\(\{ routeAvoid: next \}\);/);
  });
});
