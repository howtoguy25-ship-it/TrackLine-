// Fix pass 8 §4 regression: on launch the arrow sat off-centre (and the map at an odd angle) until
// you dragged the map. Root cause: the heading-up timer sent `{ heading }` alone every 100 ms while
// the compass settled; each Mapbox camera call cancels the one in flight, so it cut the 500 ms
// follow glide short, and with no position the camera stayed wherever the glide stopped. Parked,
// the position is locked, so nothing re-centred. Now every heading move carries the position.
import { readFileSync } from "fs";
import { describe, expect, it } from "@jest/globals";
import { HOME_FOLLOW_ZOOM, homeHeadingMove, homePitch } from "@/map/homeMapLogic";
import { tiltForZoom } from "@/map/tiltCurve";

type P = { latitude: number; longitude: number };
/** Mapbox's camera, as far as this matters: easeTo from where it is now; a new call cancels the
 *  one in flight (the camera stays where that one had got to); fields not given stay as they are. */
class FakeMapboxCamera {
  center: P;
  heading = 0;
  private anim: { from: P; to: P; start: number; dur: number } | null = null;
  constructor(start: P) {
    this.center = start;
  }
  at(t: number): P {
    if (!this.anim) return this.center;
    const k = Math.min(1, (t - this.anim.start) / this.anim.dur);
    const { from, to } = this.anim;
    return { latitude: from.latitude + (to.latitude - from.latitude) * k, longitude: from.longitude + (to.longitude - from.longitude) * k };
  }
  setCamera(stop: { center?: P; heading?: number }, dur: number, t: number) {
    this.center = this.at(t); // the move in flight is cancelled where it got to
    this.anim = null;
    if (stop.heading != null) this.heading = stop.heading;
    if (stop.center) this.anim = { from: this.center, to: stop.center, start: t, dur };
  }
}

const metres = (a: P, b: P) => Math.hypot((a.latitude - b.latitude) * 111_195, (a.longitude - b.longitude) * 111_195 * Math.cos((a.latitude * Math.PI) / 180));
const cached = { latitude: -33.9268, longitude: 151.0915 }; // where the app opened (last session)
const arrow = { latitude: -33.9262, longitude: 151.0921 }; // the locked position, ~85 m away

/** Launch: follow glide to the arrow (500 ms); the compass settles, so a heading move every 100 ms for 2 s. */
function launch(headingMove: (h: number) => { center?: P; heading: number }) {
  const cam = new FakeMapboxCamera(cached);
  cam.setCamera({ center: arrow, heading: 0 }, 500, 0);
  for (let t = 100, h = 0; t <= 2000; t += 100, h += 3) cam.setCamera(headingMove(h), 100, t);
  return cam.at(5000);
}

describe("home camera: centred on the arrow after launch", () => {
  it("the old heading-only moves left the camera tens of metres off the arrow", () => {
    const off = metres(launch((h) => ({ heading: h })), arrow);
    expect(off).toBeGreaterThan(40);
  });
  it("with the position in every heading move, it ends exactly on the arrow", () => {
    expect(metres(launch((h) => homeHeadingMove(arrow, h)), arrow)).toBeLessThan(0.01);
    expect(homeHeadingMove(null, 12)).toEqual({ heading: 12 });
  });
  it("the map screen's heading-up timer uses it", () => {
    const src = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(src).toMatch(/camera\.move\("follow", homeHeadingMove\(calmLatLngRef\.current, h, homePitchRef\.current\), \{ duration: 100 \}\)/);
    expect(src).not.toMatch(/camera\.move\("follow", \{ heading: h \}/);
  });
  it("home view: zoom 19.5 (the low driving camera), leaning 50°", () => {
    expect(HOME_FOLLOW_ZOOM).toBe(19.5);
    expect(Math.round(tiltForZoom(HOME_FOLLOW_ZOOM))).toBe(50);
  });
});

// Seen in the simulator recording (fix pass 8 proof run): the home map stayed flat. The 45° lean was
// a one-shot 600 ms move on map-ready; the heading timer (every 100 ms) and the padding re-centre
// cut it short within its first frames, and with no pitch in them the camera stayed at the few
// degrees it had reached. Now every home follow move carries the lean.
class FakePitch {
  pitch = 0;
  private anim: { from: number; to: number; start: number; dur: number } | null = null;
  at(t: number) {
    if (!this.anim) return this.pitch;
    const k = Math.min(1, (t - this.anim.start) / this.anim.dur);
    return this.anim.from + (this.anim.to - this.anim.from) * k;
  }
  setCamera(stop: { pitch?: number }, dur: number, t: number) {
    this.pitch = this.at(t);
    this.anim = null;
    if (stop.pitch != null) this.anim = { from: this.pitch, to: stop.pitch, start: t, dur };
  }
}
function tiltOnLaunch(move: (h: number) => { pitch?: number }) {
  const cam = new FakePitch();
  cam.setCamera({ pitch: 45 }, 600, 0); // the one-shot idle tilt
  for (let t = 100, h = 0; t <= 2000; t += 100, h += 3) cam.setCamera(move(h), 100, t);
  return cam.at(5000);
}

describe("home camera: leaning 45° after launch, not flat", () => {
  it("moves without the lean left the map almost flat (what the recording showed)", () => {
    expect(tiltOnLaunch((h) => homeHeadingMove(arrow, h))).toBeLessThan(10);
  });
  it("with the lean in every move it ends at 45°", () => {
    expect(tiltOnLaunch((h) => homeHeadingMove(arrow, h, homePitch(false, 45)))).toBeCloseTo(45, 5);
    expect(homePitch(true, 45)).toBe(0);
  });
  it("every home follow move on the map screen carries homePitchRef", () => {
    const src = readFileSync("src/screens/MapScreen.tsx", "utf8");
    // Fix pass 10 §1: the calm-position follow is the whole default pose (lean included).
    // Waze-match 4 §1: the follow effect re-applies THE default view (pitch from the view mode).
    expect(src).toMatch(/const pose = camera\.default\("follow", \{ duration: 500, over: \{ at \} \}\);/);
    expect(src).toMatch(/heading: northUpRef\.current \? 0 : followHeadingRef\.current, pitch: homePitchRef\.current \}, \{ duration: 300 \}/);
  });
});

describe("the map opens already leaning (third recording: still flat after the follow-move fix)", () => {
  it("TrackLineMap starts the camera at the given pitch, and the home screen gives it 45° (0 for flat)", () => {
    const map = readFileSync("src/map-v2/TrackLineMap.tsx", "utf8");
    expect(map).toMatch(/defaultSettings=\{\{[\s\S]{0,300}pitch: props\.initialPitch \?\? 0,/);
    const screen = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(screen).toMatch(/initialPitch=\{viewPitch\(viewMode\)\}/);
  });
  it("the one-shot tilt only counts as done if the camera took it", () => {
    const screen = readFileSync("src/screens/MapScreen.tsx", "utf8");
    expect(screen).toMatch(/idlePitchAppliedRef\.current = camera\.move\("follow", \{ pitch: homePitchRef\.current \}, \{ duration: 600 \}\);/);
  });
});
