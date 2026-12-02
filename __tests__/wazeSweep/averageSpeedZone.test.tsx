// Waze sweep Q: "The progress bar has been removed from average speed zones in QLD aus." TrackLine
// shows your real average through an OpenStreetMap average-speed zone, the limit, and progress.
import * as fs from "fs";
import * as path from "path";
import React from "react";
import { render, screen } from "@testing-library/react-native";
import { describe, expect, it } from "@jest/globals";
import {
  AVG_MIN_SECONDS,
  FINISHED_SHOW_MS,
  LATE_ENTRY_M,
  avgZonesQuery,
  parseAvgSpeedZones,
  parseLimitKmh,
  sameAvgZoneView,
  stepAvgZone,
  zoneEntryPhrase,
  zonesOnRoute,
  type AvgZoneMemory,
  type OverpassRelationElement,
  type ZoneOnRoute,
} from "@/nav/averageSpeedZone";
import { AVG_ZONE_HEIGHT, AVG_ZONE_WIDTH, centreLane, navControlFrames, overlaps, SIDE_MARGIN } from "@/nav/navControlsLayout";
import { AverageSpeedZoneCard } from "@/components/AverageSpeedZoneCard";
import type { LatLng } from "@/utils/polyline";

// Real OSM data (fetched from Overpass, 30 Nov 2026): the Warrego Highway westbound zone (QLD),
// tagged from/to + maxspeed, and a Hume Freeway zone (VIC) tagged from/device with no limit.
const REAL: OverpassRelationElement[] = [
  {
    type: "relation",
    id: 15729086,
    tags: { average_speed: "100", enforcement: "average_speed", maxspeed: "100", name: "Warrego Highway Westbound Average Speed Zone", type: "enforcement" },
    members: [
      { type: "node", ref: 10815650523, role: "from" },
      { type: "node", ref: 10081377937, role: "to" },
    ],
  },
  { type: "node", id: 10815650523, lat: -27.5895811, lon: 152.8248169 },
  { type: "node", id: 10081377937, lat: -27.5792396, lon: 152.7402077 },
  {
    type: "relation",
    id: 12413346,
    tags: { enforcement: "average_speed", type: "enforcement" },
    members: [
      { type: "node", ref: 1987944821, role: "from" },
      { type: "node", ref: 1987944824, role: "device" },
    ],
  },
  { type: "node", id: 1987944821, lat: -37.5842681, lon: 144.9443188 },
  { type: "node", id: 1987944824, lat: -37.6345841, lon: 144.9934955 },
];

// A straight east-west road at -33.8, 10 km long; a zone from 2 km to 6 km along it, heading west->east.
const LAT = -33.8;
const M_LON = 1 / (111_195 * Math.cos((LAT * Math.PI) / 180));
const at = (m: number): LatLng => ({ latitude: LAT, longitude: 151 + m * M_LON });
const ROAD: LatLng[] = Array.from({ length: 101 }, (_, i) => at(i * 100));
const ZONE = { id: 1, name: "Test zone", start: at(2000), end: at(6000), limitKmh: 100 };

describe("parsing real OSM zones", () => {
  const zones = parseAvgSpeedZones(REAL);
  it("reads from/to zones with their limit", () => {
    const w = zones.find((z) => z.id === 15729086)!;
    expect(w.name).toBe("Warrego Highway Westbound Average Speed Zone");
    expect(w.limitKmh).toBe(100);
    expect(w.start).toEqual({ latitude: -27.5895811, longitude: 152.8248169 });
    expect(w.end).toEqual({ latitude: -27.5792396, longitude: 152.7402077 });
  });
  it("uses a device away from the start as the end; no limit tag -> null (never guessed)", () => {
    const h = zones.find((z) => z.id === 12413346)!;
    expect(h.end).toEqual({ latitude: -37.6345841, longitude: 144.9934955 });
    expect(h.limitKmh).toBeNull();
  });
  it("skips relations that aren't average speed, or have no end", () => {
    const els: OverpassRelationElement[] = [
      { type: "relation", id: 9, tags: { type: "enforcement", enforcement: "maxspeed" }, members: [{ type: "node", ref: 1, role: "from" }, { type: "node", ref: 2, role: "to" }] },
      { type: "relation", id: 10, tags: { type: "enforcement", enforcement: "average_speed" }, members: [{ type: "node", ref: 1, role: "from" }, { type: "node", ref: 3, role: "device" }] },
      { type: "node", id: 1, lat: LAT, lon: 151 },
      { type: "node", id: 2, lat: LAT, lon: 151.1 },
      { type: "node", id: 3, lat: LAT, lon: 151 + 50 * M_LON }, // the start camera itself
    ];
    expect(parseAvgSpeedZones(els)).toEqual([]);
  });
  it("parses limits, mph converted, nonsense rejected", () => {
    expect(parseLimitKmh("110")).toBe(110);
    expect(parseLimitKmh("100 km/h")).toBe(100);
    expect(parseLimitKmh("50 mph")).toBe(80);
    expect(parseLimitKmh("signals")).toBeNull();
    expect(parseLimitKmh(undefined)).toBeNull();
  });
  it("the Overpass query asks for average-speed enforcement relations and their nodes", () => {
    expect(avgZonesQuery({ south: -28, west: 152, north: -27, east: 153 })).toBe(
      '[out:json][timeout:25];rel["type"="enforcement"]["enforcement"~"average_speed"](-28,152,-27,153);out body;node(r);out skel;'
    );
  });
});

describe("zones on the route", () => {
  it("matches a zone the route drives through, in its direction", () => {
    const [z] = zonesOnRoute([ZONE], ROAD);
    expect(z.startAlongM).toBeCloseTo(2000, -1);
    expect(z.endAlongM).toBeCloseTo(6000, -1);
  });
  it("ignores the other carriageway's zone (backwards) and zones off the route", () => {
    expect(zonesOnRoute([{ ...ZONE, start: at(6000), end: at(2000) }], ROAD)).toEqual([]);
    const off = { ...ZONE, start: { latitude: LAT + 0.01, longitude: at(2000).longitude }, end: { latitude: LAT + 0.01, longitude: at(6000).longitude } };
    expect(zonesOnRoute([off], ROAD)).toEqual([]);
  });
});

describe("tracking your average through a zone", () => {
  const zones: ZoneOnRoute[] = [{ zone: ZONE, startAlongM: 2000, endAlongM: 6000 }];
  // Drive at a steady speed, one step a second.
  function drive(kmh: number, fromM: number, toM: number, opts: { posted?: number | null; zonesIn?: ZoneOnRoute[] } = {}) {
    let mem: AvgZoneMemory | null = null;
    let prev: number | null = null;
    const views = [];
    const entered = [];
    const mps = kmh / 3.6;
    for (let t = 0; fromM + t * mps <= toM; t++) {
      const along = fromM + t * mps;
      const r = stepAvgZone(mem, { zones: opts.zonesIn ?? zones, alongM: along, prevAlongM: prev, prevNowMs: t > 0 ? (t - 1) * 1000 : null, nowMs: t * 1000, postedKmh: opts.posted ?? null });
      mem = r.memory;
      prev = along;
      views.push({ t, along, view: r.view });
      if (r.entered) entered.push(t);
    }
    return { views, entered, mem };
  }

  it("starts at the zone's start, then shows the real average and progress", () => {
    const { views, entered } = drive(90, 1500, 4000);
    expect(entered).toHaveLength(1);
    const before = views.find((v) => v.along < 2000)!;
    expect(before.view).toBeNull();
    const mid = views[views.length - 1].view!;
    expect(mid.averageKmh).toBeGreaterThanOrEqual(88);
    expect(mid.averageKmh).toBeLessThanOrEqual(92);
    expect(mid.limitKmh).toBe(100);
    expect(mid.over).toBe(false);
    expect(mid.fraction).toBeGreaterThan(0.45);
    expect(mid.fraction).toBeLessThanOrEqual(0.5);
    expect(mid.remainingM).toBeCloseTo(4000 - mid.doneM, 5);
  });

  it("no average for the first seconds (GPS noise), then over the limit shows red", () => {
    const { views } = drive(120, 1990, 3000);
    const early = views.find((v) => v.view && v.t < AVG_MIN_SECONDS)!;
    expect(early.view!.averageKmh).toBeNull();
    const late = views[views.length - 1].view!;
    expect(late.averageKmh).toBeGreaterThan(100);
    expect(late.over).toBe(true);
  });

  it("first seen well inside a zone: nothing (the average can't be known)", () => {
    const { views } = drive(100, 2000 + LATE_ENTRY_M + 200, 4000);
    expect(views.every((v) => v.view === null)).toBe(true);
  });

  it("at the end: the final average stays up briefly, then goes", () => {
    const { views } = drive(100, 1900, 6500);
    const done = views.filter((v) => v.view?.finished);
    expect(done.length).toBeGreaterThan(0);
    expect(done[0].view!.averageKmh).toBeGreaterThanOrEqual(98);
    expect(done[0].view!.fraction).toBe(1);
    expect(done.length).toBeLessThanOrEqual(FINISHED_SHOW_MS / 1000 + 1);
    expect(views[views.length - 1].view).toBeNull();
  });

  it("times the start line between fixes: a steady 98 reads 98 from the first reading", () => {
    // Fixes 5 s apart, so the start line is crossed well between two of them.
    let mem: AvgZoneMemory | null = null;
    let prev: number | null = null;
    const mps = 98 / 3.6;
    const shown: number[] = [];
    for (let t = 0; t <= 200; t += 5) {
      const along = 1800 + t * mps;
      const r = stepAvgZone(mem, { zones, alongM: along, prevAlongM: prev, prevNowMs: t > 0 ? (t - 5) * 1000 : null, nowMs: t * 1000, postedKmh: null });
      mem = r.memory;
      prev = along;
      if (r.view?.averageKmh != null) shown.push(r.view.averageKmh);
    }
    expect(shown.length).toBeGreaterThan(5);
    expect(new Set(shown)).toEqual(new Set([98]));
  });

  it("no limit on the zone: the posted limit at entry is used", () => {
    const noLimit: ZoneOnRoute[] = [{ zone: { ...ZONE, limitKmh: null }, startAlongM: 2000, endAlongM: 6000 }];
    const { views } = drive(90, 1950, 3000, { posted: 110, zonesIn: noLimit });
    expect(views[views.length - 1].view!.limitKmh).toBe(110);
  });

  it("briefly off the route: keeps the last reading", () => {
    const { mem, views } = drive(90, 1950, 3000);
    const last = views[views.length - 1].view;
    const r = stepAvgZone(mem, { zones, alongM: null, prevAlongM: 3000, nowMs: 60_000, postedKmh: null });
    expect(r.view).toEqual(last);
  });

  it("the spoken line says the zone's length", () => {
    expect(zoneEntryPhrase(zones[0])).toBe("Average speed zone, 4 kilometres");
    expect(zoneEntryPhrase({ ...zones[0], endAlongM: 2000 + 12_400 })).toBe("Average speed zone, 12 kilometres");
  });

  it("a tick with nothing new doesn't redraw", () => {
    const v = drive(90, 1950, 3000).views.at(-1)!.view;
    expect(sameAvgZoneView(v, v && { ...v })).toBe(true);
    expect(sameAvgZoneView(v, null)).toBe(false);
  });
});

describe("the card", () => {
  const view = { zoneId: 1, name: null, lengthM: 4000, doneM: 1500, fraction: 0.375, remainingM: 2500, averageKmh: 97, limitKmh: 100, over: false, finished: false };
  it("shows the average, the limit, the bar and the distance to go", async () => {
    await render(<AverageSpeedZoneCard view={view} unit="km/h" />);
    expect(screen.getByTestId("avg-zone-average")).toHaveTextContent("97 km/h");
    expect(screen.getByTestId("avg-zone-limit")).toHaveTextContent("max 100");
    expect(screen.getByTestId("avg-zone-to-go")).toHaveTextContent("2.5 km to go");
    expect(screen.getByTestId("avg-zone-progress")).toHaveStyle({ width: "38%" });
  });
  it("in mph where the signs are in mph", async () => {
    await render(<AverageSpeedZoneCard view={view} unit="mph" />);
    expect(screen.getByTestId("avg-zone-average")).toHaveTextContent("60 mph");
    expect(screen.getByTestId("avg-zone-to-go")).toHaveTextContent("1.6 mi to go");
  });
  it("over the limit: red", async () => {
    await render(<AverageSpeedZoneCard view={{ ...view, averageKmh: 108, over: true }} unit="km/h" />);
    expect(screen.getByTestId("avg-zone-average")).toHaveStyle({ color: "#FF4D55" });
  });
});

describe("the card's place while driving", () => {
  it("tops the left column, as wide as the speed pair, never over another control", () => {
    for (const width of [320, 375, 390, 430]) {
      for (const extras of [false, true]) {
        const f = navControlFrames({
          width,
          height: width === 320 ? 568 : 844,
          safeTop: 47,
          safeBottom: 34,
          bottomBarHeight: 72,
          topBarHeight: 96,
          showSpeedLimit: true,
          showRecenter: true,
          showAudioPlayer: extras,
          showStreetChip: true,
          showInfoBanner: extras,
          showAvgZone: true,
        });
        expect(f.avgZone).toEqual(expect.objectContaining({ x: SIDE_MARGIN, width: AVG_ZONE_WIDTH, height: AVG_ZONE_HEIGHT }));
        expect(f.avgZone!.y + AVG_ZONE_HEIGHT).toBeLessThanOrEqual(f.speedometer!.y);
        expect(f.avgZone!.x + f.avgZone!.width).toBeLessThan(centreLane(width).right);
        expect(overlaps(f)).toEqual([]);
      }
    }
  });
});

describe("wiring", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../src/screens/MapScreen.tsx"), "utf8");
  it("zones come from OSM per route, follow the speed-camera setting, and are announced on entry", () => {
    expect(src).toMatch(/alertsWhileDriving\(settings, "speedCamera"\)/);
    expect(src).toMatch(/fetchAvgSpeedZones\(routePolyline\)/);
    expect(src).toMatch(/zonesOnRoute\(zones, routePolyline\)/);
    expect(src).toMatch(/announcePhrase\(\{ kind: "ahead", text: zoneEntryPhrase\(r\.entered\), critical: false \}\)/);
    expect(src).toMatch(/avgZone=\{avgZoneView \? \{ view: avgZoneView, unit: signUnit \} : null\}/);
  });
});
