// Release gate add-on A: layout by WINDOW width (phone < 600, floating card 600-1000, side panel
// > 1000) for every iPad size, both ways up, Split View, Slide Over and landscape phones. Was fix
// pass 7 §3's device-based tablet rule. Also: the home view is big and open, roads are never
// giant bands, the iPad is supported and the map may turn.
import { readFileSync } from "fs";
import { describe, expect, it } from "@jest/globals";
import { CARD_MAX, INSTRUCTION_MAX, layoutKind, PAGE_MAX_WIDTH, PANEL_MAX, PANEL_MIN, RIGHT_COLUMN, screenLayout, screenOrientation, sheetMargins, withPanelPadding } from "@/layout/screenLayout";
import { HOME_FOLLOW_ZOOM } from "@/map/homeMapLogic";
import { tiltForZoom } from "@/map/tiltCurve";
import { roadWidthExpression } from "@/map-v2/styles/buildStyle";
import { mapboxZoomFromGoogle } from "@/map-v2/geo";

const notch = { top: 47, bottom: 34, left: 0, right: 0 };
const landscapeNotch = { top: 0, bottom: 21, left: 47, right: 47 };
const pad = { top: 24, bottom: 20, left: 0, right: 0 };
// Window sizes in points (Apple's published iPad window sizes; Split View on a 13" in landscape).
export const WINDOWS: { name: string; w: number; h: number; insets: typeof notch; kind: "phone" | "card" | "panel" }[] = [
  { name: "iPhone SE 375×667", w: 375, h: 667, insets: { top: 20, bottom: 0, left: 0, right: 0 }, kind: "phone" },
  { name: "iPhone 16 Pro Max 440×956", w: 440, h: 956, insets: notch, kind: "phone" },
  { name: "landscape phone 852×393", w: 852, h: 393, insets: landscapeNotch, kind: "card" },
  { name: "iPad mini portrait 744×1133", w: 744, h: 1133, insets: pad, kind: "card" },
  { name: "iPad mini landscape 1133×744", w: 1133, h: 744, insets: pad, kind: "panel" },
  { name: "iPad Air 11 portrait 820×1180", w: 820, h: 1180, insets: pad, kind: "card" },
  { name: "iPad Air 11 landscape 1180×820", w: 1180, h: 820, insets: pad, kind: "panel" },
  { name: "iPad Pro 13 portrait 1032×1376", w: 1032, h: 1376, insets: pad, kind: "panel" },
  { name: "iPad Pro 13 landscape 1376×1032", w: 1376, h: 1032, insets: pad, kind: "panel" },
  { name: "Split View 1/3 (13 landscape) 438×1032", w: 438, h: 1032, insets: pad, kind: "phone" },
  { name: "Split View 1/2 (13 landscape) 683×1032", w: 683, h: 1032, insets: pad, kind: "card" },
  { name: "Split View 2/3 (13 landscape) 930×1032", w: 930, h: 1032, insets: pad, kind: "card" },
  { name: "Slide Over 320×1032", w: 320, h: 1032, insets: pad, kind: "phone" },
  { name: "Stage Manager window 1100×800", w: 1100, h: 800, insets: { top: 0, bottom: 0, left: 0, right: 0 }, kind: "panel" },
];

const overlaps = (a: { left: number; width: number }, b: { left: number; width: number }) => a.left < b.left + b.width && b.left < a.left + a.width;

describe("layout by window width", () => {
  it.each(WINDOWS)("$name -> $kind", ({ w, h, insets, kind }) => {
    const l = screenLayout(w, h, insets);
    expect(l.kind).toBe(kind);
    // Full-screen pages never stretch edge to edge.
    expect(l.pageMaxWidth).toBe(Math.min(w, PAGE_MAX_WIDTH));
    if (kind === "phone") {
      expect(l.panel).toEqual({ side: "bottom", left: 0, width: w });
      expect(sheetMargins(l)).toEqual({ marginLeft: 0, marginRight: 0 });
      expect(l.mapPaddingLeft).toBe(0);
      return;
    }
    // Inside the safe area; the sheet's margins put it exactly on the card / panel.
    expect(l.panel.left).toBeGreaterThanOrEqual(insets.left);
    const m = sheetMargins(l);
    expect(m.marginLeft + l.panel.width + m.marginRight).toBe(w);
    // Nothing reaches the right-hand control column.
    const controls = { left: w - insets.right - RIGHT_COLUMN, width: RIGHT_COLUMN };
    expect(overlaps(l.panel, controls)).toBe(false);
    expect(overlaps(l.instructionBar, controls)).toBe(false);
    expect(l.instructionBar.width).toBeLessThanOrEqual(INSTRUCTION_MAX);
    if (kind === "card") {
      expect(l.panel.side).toBe("card");
      expect(l.panel.width).toBeLessThanOrEqual(CARD_MAX);
      expect(l.instructionBar.left).toBe(l.panel.left); // top-left
      expect(l.etaBar).toEqual({ left: l.panel.left, width: l.panel.width });
      // The map is full screen: the camera doesn't keep a column clear.
      expect(l.mapPaddingLeft).toBe(0);
      expect(withPanelPadding({ top: 10, right: 0, bottom: 20, left: 0 }, l)).toEqual({ top: 10, right: 0, bottom: 20, left: 0 });
    } else {
      expect(l.panel.side).toBe("left");
      expect(l.panel.width).toBeGreaterThanOrEqual(PANEL_MIN);
      expect(l.panel.width).toBeLessThanOrEqual(PANEL_MAX);
      // Instruction bar over the map, beside the panel; ETA bar inside the panel.
      expect(overlaps(l.instructionBar, l.panel)).toBe(false);
      expect(l.instructionBar.width).toBeGreaterThan(300);
      expect(l.etaBar).toEqual({ left: l.panel.left, width: l.panel.width });
      // Most of the window is map, and the camera keeps the panel clear.
      expect(w - (l.panel.left + l.panel.width)).toBeGreaterThan(w * 0.55);
      expect(withPanelPadding({ top: 10, right: 0, bottom: 20, left: 0 }, l)).toEqual({ top: 10, right: 0, bottom: 20, left: l.panel.left + l.panel.width });
    }
  });

  it("bands: < 600 phone, 600-1000 card, > 1000 panel (window width, not device)", () => {
    expect(layoutKind(599)).toBe("phone");
    expect(layoutKind(600)).toBe("card");
    expect(layoutKind(1000)).toBe("card");
    expect(layoutKind(1001)).toBe("panel");
  });

  it("orientation: the map turns everywhere; other phone screens stay portrait; tablets turn everywhere", () => {
    expect(screenOrientation("Map", false)).toBe("all");
    expect(screenOrientation("Settings", false)).toBe("portrait_up");
    expect(screenOrientation("Settings", true)).toBe("all");
    const nav = readFileSync("src/navigation/RootNavigator.tsx", "utf8");
    expect(nav).toMatch(/name="Map" component=\{MapScreen\} options=\{\{ title: "Map", orientation: screenOrientation\("Map", IS_TABLET\) \}\}/);
    expect(nav).toMatch(/orientation: screenOrientation\("", IS_TABLET\)/);
    expect(readFileSync("App.tsx", "utf8")).not.toMatch(/lockAsync\(ScreenOrientation\.OrientationLock\.PORTRAIT_UP\)/);
    expect(readFileSync("app.config.js", "utf8")).toMatch(/supportsTablet: true/);
  });

  it("every sheet over the map takes its place from the layout", () => {
    for (const f of ["src/components/ThreeSnapBottomSheet.tsx", "src/components/SimpleBottomSheet.tsx", "src/components/RouteSelection.tsx", "src/components/TripDetailsSheet.tsx", "src/components/SearchAlongRouteSheet.tsx"]) {
      expect(readFileSync(f, "utf8")).toMatch(/const panel = useSheetPanelStyle\(\);/);
    }
    for (const f of ["src/screens/NavOptionsSheet.tsx", "src/screens/PlaceInfoSheet.tsx", "src/screens/RouteDirectionsSheet.tsx", "src/screens/SoundSheet.tsx", "src/screens/MapToolsSheet.tsx", "src/screens/MapScreen.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src).not.toMatch(/^\s*<BottomSheet(\s|>|$)/m); // gorhom's sheet only through MapSheet (JSX, not types)
    }
    expect(readFileSync("src/components/NavigationInstructionCard.tsx", "utf8")).toMatch(/left: layout\.instructionBar\.left, width: layout\.instructionBar\.width/);
    expect(readFileSync("src/components/NavBottomBar.tsx", "utf8")).toMatch(/left: layout\.etaBar\.left, width: layout\.etaBar\.width/);
    expect(readFileSync("src/screens/MapScreen.tsx", "utf8")).toMatch(/const mapPadding = withPanelPadding\(/);
  });
});

describe("a big, open view (fix pass 7 §3)", () => {
  it("home opens at zoom 16, leaning 45°", () => {
    expect(HOME_FOLLOW_ZOOM).toBe(19.5); // Waze-match 4 §1: the low driving camera at 50° / 75%
    expect(Math.round(tiltForZoom(HOME_FOLLOW_ZOOM))).toBe(50);
  });

  /** Width (px) of a road layer at a zoom, evaluating the style's exponential-1.5 interpolation. */
  const widthAt = (expr: unknown[], z: number) => {
    const stops: [number, number][] = [];
    for (let i = 3; i < expr.length; i += 2) stops.push([expr[i] as number, expr[i + 1] as number]);
    if (z <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      const [z0, v0] = stops[i - 1];
      const [z1, v1] = stops[i];
      if (z <= z1) return v0 + (v1 - v0) * ((1.5 ** (z - z0) - 1) / (1.5 ** (z1 - z0) - 1));
    }
    return stops[stops.length - 1][1];
  };
  // Root cause of the first miss: this measured at Mapbox z16, but the home view's zoom 16 is on
  // the app's (Google) scale -- Mapbox 15, where the motorway was only ~9 px.
  it("at the home view (zoom 16 = Mapbox 15) a motorway is 10-12 px including its edge, clearly wider than a street, never a giant band", () => {
    // Measured at the neighbourhood zoom (16.5, where the home view used to sit). Since
    // 2026-12-01 the home view uses the low driving camera (zoom 19 = Mapbox 18), checked below.
    const z = mapboxZoomFromGoogle(16.5);
    expect(z).toBe(15.5);
    expect(mapboxZoomFromGoogle(HOME_FOLLOW_ZOOM)).toBe(18.5);
    const motorway = widthAt(roadWidthExpression("motorway", 1, 2), z);
    const street = widthAt(roadWidthExpression("residential", 1, 2), z);
    expect(motorway).toBeGreaterThanOrEqual(10);
    expect(motorway).toBeLessThanOrEqual(12);
    expect(motorway / street).toBeGreaterThan(1.6);
    expect(widthAt(roadWidthExpression("motorway", 1, 2), 18)).toBeLessThanOrEqual(18);
  });
});
