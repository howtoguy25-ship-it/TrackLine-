// Waze-match 4 §4: route time bubbles smaller and cleaner, and never over the suburb labels,
// shields, the flag, the user dot or each other -- they slide along the route, or an alternative's
// bubble hides when there's no room. Tested against label collision boxes (the real Sydney suburbs
// the route preview draws) and the invisible footprint that makes Mapbox hide shields under them.
import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("@/services/firebase", () => ({ db: {}, functions: {} }));

import carJson from "../fixtures/travel/bankstown-parramatta.json";
import { parseMapboxResponse } from "@/services/mapboxDirections";
import { detailedRoutePolyline } from "@/services/directions";
import { boundsOf, previewEdgePadding, previewFitCoordinates, projectFitted } from "@/nav/previewCamera";
import {
  BLOCKER_IMAGE_PT,
  BUBBLE_TAIL,
  BUBBLE_TYPE,
  bubbleBlockers,
  bubbleBody,
  drawnLabelRects,
  labelBox,
  layoutRouteBubbles,
  lineHitsRect,
  rectsOverlap,
  suburbLabelObstacles,
  timeDifferenceText,
  type Obstacle,
  type Rect,
} from "@/map/bubbleLayout";
import { RouteTimeBubble } from "@/components/RouteSelection";
import { BUBBLE_BLOCKER_STYLE } from "@/map-v2/MapboxLayers";
import type { LatLng } from "@/utils/polyline";

const viewport = { width: 390, height: 844 };
const FLAG = { x0: -11, x1: 33, y0: -50, y1: 2 };
const DOT = { x0: -22, x1: 22, y0: -22, y1: 22 };
const car = detailedRoutePolyline(parseMapboxResponse(carJson)[0]);
const bend = (dLat: number) => car.map((p, i) => ({ latitude: p.latitude + dLat * Math.sin((Math.PI * i) / (car.length - 1)), longitude: p.longitude }));

function scene(lines: LatLng[][], selected: number, extra: Obstacle[] = []) {
  const start = lines[0][0];
  const end = lines[0][lines[0].length - 1];
  const padding = previewEdgePadding(216, 263);
  const fitPoints = previewFitCoordinates(lines, start, end);
  const fb = boundsOf(fitPoints)!;
  const labels = suburbLabelObstacles({ minLat: fb.south, maxLat: fb.north, minLng: fb.west, maxLng: fb.east });
  const obstacles: Obstacle[] = [{ at: end, box: FLAG }, { at: start, box: DOT }, ...labels, ...extra];
  const routes = lines.map((line, i) => ({ line, text: i === selected ? "9 min" : "+1 min", compactText: i === selected ? "9 min" : "+1 min" }));
  const placed = layoutRouteBubbles(routes, selected, fitPoints, viewport, padding, obstacles);
  const project = (p: LatLng) => projectFitted([p], fb, viewport, padding)[0];
  // What's on screen to avoid: the flag, the dot, the extra boxes, and the labels Mapbox draws.
  const boxes: Rect[] = [
    ...obstacles
      .filter((o) => !o.label)
      .map((o) => {
        const p = project(o.at);
        return { x0: p.x + o.box.x0, x1: p.x + o.box.x1, y0: p.y + o.box.y0, y1: p.y + o.box.y1 };
      }),
    ...drawnLabelRects(obstacles, fitPoints, viewport, padding),
  ];
  const screenLines = lines.map((l) => projectFitted(l, fb, viewport, padding));
  return { placed, boxes, labels, screenLines };
}

describe("smaller, cleaner bubbles", () => {
  it("alternatives: a compact white pill, 14-15 pt bold with ~8 pt padding, \"+1 min\" / \"Same\"", () => {
    expect(BUBBLE_TYPE.alternative.font).toBeGreaterThanOrEqual(14);
    expect(BUBBLE_TYPE.alternative.font).toBeLessThanOrEqual(15);
    expect(BUBBLE_TYPE.alternative.padH).toBe(8);
    expect(timeDifferenceText(600, 600)).toBe("Same");
    expect(timeDifferenceText(660, 600)).toBe("+1 min");
    expect(bubbleBody("+1 min", "alternative")).toEqual({ width: 66, height: 27 });
    expect(bubbleBody("Same", "alternative").height).toBeLessThan(34); // was 34
  });
  it("selected: purple, two lines \"9 min\" / \"Best\" at 16 pt; a small tail", async () => {
    expect(BUBBLE_TYPE.selected).toMatchObject({ font: 16, lines: 2 });
    expect(bubbleBody("9 min", "selected").height).toBeLessThan(52); // was 52
    expect(BUBBLE_TAIL).toBe(6);
    await render(<RouteTimeBubble timeText="9 min" tag="Best" selected={true} />);
    expect(screen.getByTestId("route-bubble-selected")).toBeTruthy();
    expect(screen.getByText("9 min")).toBeTruthy();
    expect(screen.getByText("Best")).toBeTruthy();
    await render(<RouteTimeBubble timeText="Same" tag={null} selected={false} />);
    expect(screen.getByTestId("route-bubble")).toBeTruthy();
  });
});

describe("collision rules, with the real suburb label boxes", () => {
  it("label boxes are the real labels: no postcode, one or two lines", () => {
    const b = labelBox("Punchbowl", 15);
    expect(b.x1 - b.x0).toBeGreaterThan(80);
    const two = labelBox("Fitzgerald River\nNational Park", 15);
    expect(two.y1 - two.y0).toBeGreaterThan(b.y1 - b.y0);
  });

  const sets: [string, LatLng[][]][] = [
    ["one route", [car]],
    ["three routes", [car, bend(0.01), bend(-0.012)]],
  ];
  for (const [name, lines] of sets) {
    for (const selected of [0, lines.length - 1]) {
      it(`${name}, selected ${selected}: Sydney suburb labels are on screen, and no bubble covers one, the flag, the dot, a line or another bubble`, () => {
        const { placed, boxes, labels, screenLines } = scene(lines, selected);
        expect(labels.length).toBeGreaterThan(5); // the Bankstown -> Parramatta preview has real labels in view
        expect(placed[selected]).not.toBeNull();
        const rects = placed.flatMap((p) => (p ? [p.rect] : []));
        for (let a = 0; a < rects.length; a++) {
          for (const o of boxes) expect(rectsOverlap(rects[a], o, 2)).toBe(false);
          for (const l of screenLines) expect(lineHitsRect(l, rects[a])).toBe(false);
          for (let b = a + 1; b < rects.length; b++) expect(rectsOverlap(rects[a], rects[b])).toBe(false);
        }
      });
    }
  }

  it("crowded: an alternative with no room has no bubble (its line stays); the selected one always shows", () => {
    // A wall of label boxes over the whole map.
    const lines = [car, bend(0.01)];
    const wall: Obstacle[] = [];
    const fb = boundsOf(previewFitCoordinates(lines, car[0], car[car.length - 1]))!;
    for (let la = fb.south - 0.02; la <= fb.north + 0.02; la += 0.004)
      for (let lo = fb.west - 0.02; lo <= fb.east + 0.02; lo += 0.004) wall.push({ at: { latitude: la, longitude: lo }, box: { x0: -60, x1: 60, y0: -20, y1: 20 } });
    const { placed } = scene(lines, 0, wall);
    expect(placed[0]).not.toBeNull();
    expect(placed[1]).toBeNull();
  });

  it("it slides along the route: with its first spot blocked it lands elsewhere on its own line", () => {
    const lines = [car, bend(0.012)];
    const first = scene(lines, 0).placed[1]!;
    const blocked = scene(lines, 0, [{ at: first.anchor, box: { x0: -90, x1: 90, y0: -60, y1: 60 } }]).placed[1];
    expect(blocked).not.toBeNull();
    expect(blocked!.anchor).not.toEqual(first.anchor);
    const near = Math.min(...lines[1].map((q) => Math.hypot(q.latitude - blocked!.anchor.latitude, q.longitude - blocked!.anchor.longitude)));
    expect(near).toBeLessThan(0.002);
  });
});

describe("shields and labels under a bubble are hidden by the map itself", () => {
  it("the footprint squares cover the bubble body exactly, in Mapbox icon units", () => {
    const box = { x0: -33, x1: 33, y0: -33, y1: -6 }; // a 66 x 27 alternative above its tail tip
    const sq = bubbleBlockers({ latitude: -33.9, longitude: 151 }, box);
    expect(sq.length).toBe(Math.ceil(66 / 27));
    for (const s of sq) {
      const side = s.size * BLOCKER_IMAGE_PT;
      const cx = s.offset[0] * s.size;
      const cy = s.offset[1] * s.size;
      expect(cx - side / 2).toBeGreaterThanOrEqual(box.x0 - 0.1);
      expect(cx + side / 2).toBeLessThanOrEqual(box.x1 + 0.1);
      expect(cy).toBeCloseTo((box.y0 + box.y1) / 2, 1);
    }
    // Together they span the full width.
    const xs = sq.flatMap((s) => [s.offset[0] * s.size - (s.size * BLOCKER_IMAGE_PT) / 2, s.offset[0] * s.size + (s.size * BLOCKER_IMAGE_PT) / 2]);
    expect(Math.min(...xs)).toBeCloseTo(box.x0, 1);
    expect(Math.max(...xs)).toBeCloseTo(box.x1, 1);
  });
  it("the layer always draws (allow overlap) but takes its space (no ignore-placement), invisibly", () => {
    expect(BUBBLE_BLOCKER_STYLE).toMatchObject({ iconAllowOverlap: true, iconIgnorePlacement: false, iconOpacity: 0 });
  });
});
