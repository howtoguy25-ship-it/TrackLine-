// Fix pass 8 §3: long routes in the route preview, with REAL recorded routes (Mapbox Directions:
// __tests__/fixtures/travel/fit-routes.json via scripts/record-fit-routes.mjs, and the recorded
// Bankstown -> Parramatta drive): 2 km, 20 km, 45 km and 170 km, every route of each.
//
// Root cause of "long routes still don't fit on my phone": the map's padding was only the
// <Camera padding> prop; each change (route screen opening, the sheet settling) made rnmapbox send
// its own 300 ms padding animation, and the app's moves -- without padding -- were cut short by it
// or cut it short. Mapbox leaves a cancelled animation where it got to. Now every move carries the
// padding (TrackLineMap animateCamera -> cameraStopFrom(..., mapboxPadding())).
import { readFileSync } from "fs";
import { describe, expect, it } from "@jest/globals";
import { previewEdgePadding, previewFitCamera, previewFitCoordinates, type EdgePadding } from "@/nav/previewCamera";
import { cameraStopFrom } from "@/map-v2/geo";
import type { LatLng } from "@/utils/polyline";

type Case = { label: string; start: LatLng; destination: LatLng; routes: { km: number; points: [number, number][] }[] };
const fixtures = JSON.parse(readFileSync("__tests__/fixtures/travel/fit-routes.json", "utf8")) as { cases: Record<string, Case> };
const recorded20 = JSON.parse(readFileSync("docs/fix-pass-5/recorded-route.json", "utf8")) as { line: LatLng[] };
const cases: { name: string; lines: LatLng[][]; start: LatLng; destination: LatLng }[] = [
  ...["2km", "45km", "150km"].map((k) => {
    const c = fixtures.cases[k];
    return { name: `${k} (${c.label}, ${c.routes.map((r) => r.km + " km").join(" + ")})`, lines: c.routes.map((r) => r.points.map(([latitude, longitude]) => ({ latitude, longitude }))), start: c.start, destination: c.destination };
  }),
  { name: "20km (Bankstown to Parramatta, recorded drive)", lines: [recorded20.line], start: recorded20.line[0], destination: recorded20.line[recorded20.line.length - 1] },
];

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
/** Where a point lands for a camera (centre, Google zoom, padding): Mapbox's own Web Mercator. */
function project(p: LatLng, cam: { center: LatLng; zoom: number; padding: EdgePadding }, view: { width: number; height: number }) {
  const scale = (512 * 2 ** (cam.zoom - 1)) / (2 * Math.PI);
  const cx = cam.padding.left + (view.width - cam.padding.left - cam.padding.right) / 2;
  const cy = cam.padding.top + (view.height - cam.padding.top - cam.padding.bottom) / 2;
  return { x: cx + ((p.longitude - cam.center.longitude) * Math.PI) / 180 * scale, y: cy - (mercY(p.latitude) - mercY(cam.center.latitude)) * scale };
}
const outside = (pts: LatLng[], cam: { center: LatLng; zoom: number; padding: EdgePadding }, view: { width: number; height: number }, free: EdgePadding) =>
  pts.filter((p) => {
    const s = project(p, cam, view);
    return s.x < free.left - 1 || s.x > view.width - free.right + 1 || s.y < free.top - 1 || s.y > view.height - free.bottom + 1;
  }).length;

const phones = [
  { width: 390, height: 844, topCardBottom: 47 + 8 + 117 + 8 + 36 },
  { width: 430, height: 932, topCardBottom: 59 + 8 + 117 + 8 + 36 },
];
const sheets = [263, 460]; // the route sheet down, and pulled up

describe("every coordinate of every route inside the visible area", () => {
  for (const c of cases)
    for (const ph of phones)
      for (const sheet of sheets)
        it(`${c.name} · ${ph.width}x${ph.height} · sheet ${sheet}`, () => {
          const view = { width: ph.width, height: ph.height };
          const pad = previewEdgePadding(ph.topCardBottom, sheet, ph.height);
          const pts = previewFitCoordinates(c.lines, c.start, c.destination);
          const pose = previewFitCamera(pts, view, pad)!;
          expect(pose.zoom).toBeGreaterThanOrEqual(3); // low enough for 170 km
          expect(outside(pts, { ...pose, padding: pad }, view, pad)).toBe(0);
        });
});

/**
 * Mapbox's camera as far as this matters: animates centre, zoom and padding; a new call cancels the
 * one in flight where it got to; fields not given stay as they are (padding included).
 */
class FakeMapbox {
  s: { center: LatLng; zoom: number; padding: EdgePadding };
  private a: { from: FakeMapbox["s"]; to: FakeMapbox["s"]; t0: number; dur: number } | null = null;
  constructor(s: FakeMapbox["s"]) {
    this.s = s;
  }
  now(t: number) {
    if (!this.a) return this.s;
    const k = Math.min(1, (t - this.a.t0) / this.a.dur);
    const L = (x: number, y: number) => x + (y - x) * k;
    const { from, to } = this.a;
    return {
      center: { latitude: L(from.center.latitude, to.center.latitude), longitude: L(from.center.longitude, to.center.longitude) },
      zoom: L(from.zoom, to.zoom),
      padding: { top: L(from.padding.top, to.padding.top), bottom: L(from.padding.bottom, to.padding.bottom), left: L(from.padding.left, to.padding.left), right: L(from.padding.right, to.padding.right) },
    };
  }
  set(stop: Partial<FakeMapbox["s"]>, dur: number, t: number) {
    const cur = this.now(t);
    this.s = cur;
    this.a = { from: cur, to: { ...cur, ...stop }, t0: t, dur };
  }
}

describe("the camera really ends on the fit when padding changes interrupt it", () => {
  const view = { width: 390, height: 844 };
  const c = cases.find((x) => x.name.startsWith("150km"))!;
  const pts = previewFitCoordinates(c.lines, c.start, c.destination);
  const home: EdgePadding = { top: 340, bottom: 147, left: 0, right: 0 }; // home map padding (arrow low)
  const padA = previewEdgePadding(216, 263, 844); // route screen, sheet as it opens
  const padB = previewEdgePadding(216, 300, 844); // the sheet settles a moment later
  /**
   * Route screen opens (padding A), the sheet settles (B), the top card measures again (B). The fit
   * effect re-runs 120 ms after each. Before: the <Camera padding> prop sent its own animation on
   * each change and the fits went without padding. Now: no prop; every move carries the padding.
   */
  function run(fixed: boolean) {
    const cam = new FakeMapbox({ center: c.start, zoom: 16.5, padding: home });
    const fit = (pad: EdgePadding) => {
      const pose = previewFitCamera(pts, view, pad)!;
      return fixed ? { center: pose.center, zoom: pose.zoom, padding: pad } : { center: pose.center, zoom: pose.zoom };
    };
    const propChange = (pad: EdgePadding, t: number) => {
      if (!fixed) cam.set({ padding: pad }, 300, t);
    };
    propChange(padA, 0);
    cam.set(fit(padA), 600, 120);
    propChange(padB, 380); // the sheet settled
    cam.set(fit(padB), 600, 500);
    propChange(padB, 560); // the top card measured again
    return cam.now(5000);
  }
  it("before: the fit sent without padding ends with part of the route under the sheet or card", () => {
    expect(outside(pts, run(false), view, padB)).toBeGreaterThan(0);
  });
  it("now: padding in every move -> every coordinate visible", () => {
    expect(outside(pts, run(true), view, padB)).toBe(0);
  });
  it("the map sends the current padding with every camera move", () => {
    expect(cameraStopFrom({ zoom: 9 }, 600, { paddingTop: 1, paddingRight: 2, paddingBottom: 3, paddingLeft: 4 }).padding).toEqual({ paddingTop: 1, paddingRight: 2, paddingBottom: 3, paddingLeft: 4 });
    const map = readFileSync("src/map-v2/TrackLineMap.tsx", "utf8");
    expect(map).toMatch(/setCamera\(cameraStopFrom\(camera, options\?\.duration, mapboxPadding\(\)\)\)/);
    // One writer: no declarative padding on the <Camera> to race the moves.
    const camera = map.slice(map.indexOf("<Camera"), map.indexOf("/>", map.indexOf("<Camera")));
    expect(camera).not.toMatch(/\bpadding=\{/);
    // On the home map a padding change re-sends the follow move.
    expect(readFileSync("src/screens/MapScreen.tsx", "utf8")).toMatch(/camera\.move\("follow", \{ center: at, heading: northUpRef\.current \? 0 : followHeadingRef\.current, pitch: homePitchRef\.current \}, \{ duration: 300 \}\);[\s\S]{0,160}\[mapPadding\.top, mapPadding\.bottom, mapPadding\.left, mapPadding\.right\]/);
  });
  it("traffic sits inside the selected line: same width, flat ends (no blobs)", () => {
    const src = readFileSync("src/map-v2/MapboxLayers.tsx", "utf8");
    expect(src).toMatch(/id=\{`route-traffic-\$\{i\}`\}[\s\S]{0,200}width=\{8\}\s*cap="butt"/);
    expect(src).toMatch(/id="route-selected" [^\n]*width=\{8\}/);
  });
});
