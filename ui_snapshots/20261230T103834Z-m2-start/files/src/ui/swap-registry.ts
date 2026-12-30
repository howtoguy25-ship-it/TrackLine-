// One entry per surface swap (UI parity rules, M1). A swap REPLACES the content of an existing
// surface in its existing layout box with its existing motion; it never adds a screen, tab, panel
// or control. Flag off = the legacy component renders and the swapped file is dead code.
//
// Lifecycle: planned -> needs-decision (the surface the spec names doesn't exist as described) ->
// legacy-copied (original copied to its legacy path, snapshot taken) -> swapped (behind its flag)
// -> restored (npm run ui:restore put the legacy back and forced the flag off locally).
//
// Plain data, no imports: scripts/ui-restore.mjs reads this file with Node's type stripping.

export type SwapStatus = "planned" | "needs-decision" | "legacy-copied" | "swapped" | "restored";

export interface SwapEntry {
  /** Stable id, used by `npm run ui:restore -- <id>`. */
  id: string;
  milestone: "M2" | "M3" | "M4" | "M5";
  feature: "commercialMode" | "roadQuality" | "departureWindow" | "convoyMode";
  /** The surface as the user sees it. */
  surface: string;
  /** The component that draws that surface today (null when no such surface exists). */
  currentPath: string | null;
  /** Where the untouched original is copied before the swap (rule 1). */
  legacyPath: string | null;
  /** The new content for the same box. Named *.swap.tsx so the motion test can find it. */
  swappedPath: string | null;
  /** Remote-config flag (src/remote/swapFlags.ts), default off. */
  flag: "commercialMode" | "roadQuality" | "departureWindow" | "convoyMode";
  /** ui_snapshots/<id>/ taken before this swap began; null until then. */
  snapshotId: string | null;
  status: SwapStatus;
  /** What was found in the app, and anything that blocks a like-for-like swap. */
  notes: string;
}

export const SWAP_REGISTRY: SwapEntry[] = [
  // ---------------- M2: Feature 4, Curbside / commercial mode ----------------
  {
    id: "commercial.vehicleProfile",
    milestone: "M2",
    feature: "commercialMode",
    surface: "Vehicle-type selector expands into a profile sheet (same rows and steppers)",
    currentPath: "src/components/VehiclePicker.tsx",
    legacyPath: "src/components/legacy/VehiclePicker.legacy.tsx",
    swappedPath: "src/components/VehiclePicker.swap.tsx",
    flag: "commercialMode",
    snapshotId: null,
    status: "needs-decision",
    notes:
      "VehiclePicker exists (private car, motorcycle, taxi). There is no stepper component in the app (src/components/ui has Segmented, Button, rows); a stepper would be a new component. Truck/van/bus are deliberately not offered today because routing can't honour height/weight; see the routing question.",
  },
  {
    id: "commercial.routeReasons",
    milestone: "M2",
    feature: "commercialMode",
    surface: "Restriction reasons in the route-detail list",
    currentPath: "src/screens/RouteDirectionsSheet.tsx",
    legacyPath: "src/screens/legacy/RouteDirectionsSheet.legacy.tsx",
    swappedPath: "src/screens/RouteDirectionsSheet.swap.tsx",
    flag: "commercialMode",
    snapshotId: null,
    status: "planned",
    notes: "The turn list sheet. Reasons would be extra rows using the existing row style.",
  },
  {
    id: "commercial.loadingZoneChip",
    milestone: "M2",
    feature: "commercialMode",
    surface: "Loading-zone timer in the existing countdown chip",
    currentPath: null,
    legacyPath: null,
    swappedPath: null,
    flag: "commercialMode",
    snapshotId: null,
    status: "needs-decision",
    notes:
      "No countdown chip exists. The only countdown is the Go now ring inside RouteSelection's button (GO_NOW_COUNTDOWN_MS). Candidates: the HomeInfoPill (bottom pill on the home map) or the ArrivedCard.",
  },
  // ---------------- M3: Feature 1, Road quality index ----------------
  {
    id: "roadQuality.layerToggle",
    milestone: "M3",
    feature: "roadQuality",
    surface: "Traffic layer toggle gains a third state (road quality heatmap)",
    currentPath: null,
    legacyPath: null,
    swappedPath: null,
    flag: "roadQuality",
    snapshotId: null,
    status: "needs-decision",
    notes:
      "There is no traffic segmented control on the map. Traffic flow is an on/off switch in Settings › Map layers (settings.showTrafficFlow, SettingsScreen 'Traffic flow'); the map's only view control is the 'Map view' row in NavOptionsSheet. One of those has to be the host.",
  },
  {
    id: "roadQuality.segmentCard",
    milestone: "M3",
    feature: "roadQuality",
    surface: "Segment detail in the existing tap-card sheet",
    currentPath: "src/screens/TrafficIncidentCard.tsx",
    legacyPath: "src/screens/legacy/TrafficIncidentCard.legacy.tsx",
    swappedPath: "src/screens/TrafficIncidentCard.swap.tsx",
    flag: "roadQuality",
    snapshotId: null,
    status: "planned",
    notes: "The card a tapped traffic incident opens on the map; same sheet and spring.",
  },
  // ---------------- M4: Feature 3, Departure window + last mile ----------------
  {
    id: "departureWindow.windowRow",
    milestone: "M4",
    feature: "departureWindow",
    surface: "'Arrive by' row becomes a departure-window row",
    currentPath: "src/screens/PlanADriveScreen.tsx",
    legacyPath: "src/screens/legacy/PlanADriveScreen.legacy.tsx",
    swappedPath: "src/screens/PlanADriveScreen.swap.tsx",
    flag: "departureWindow",
    snapshotId: null,
    status: "needs-decision",
    notes:
      "Arrive by / Leave at lives in Plan a drive (its own screen, a Segmented control plus a time list), not inside route preview. Route preview (RouteSelection) only has 'Leave later', which opens Plan a drive.",
  },
  {
    id: "departureWindow.parkingCard",
    milestone: "M4",
    feature: "departureWindow",
    surface: "Parking legality in the destination/arrival card",
    currentPath: "src/components/ArrivedCard.tsx",
    legacyPath: "src/components/legacy/ArrivedCard.legacy.tsx",
    swappedPath: "src/components/ArrivedCard.swap.tsx",
    flag: "departureWindow",
    snapshotId: null,
    status: "planned",
    notes: "The card shown on arrival (already offers a Walk button for the last stretch).",
  },
  {
    id: "departureWindow.walkHandoff",
    milestone: "M4",
    feature: "departureWindow",
    surface: "Walk handoff at 250 m using the existing mode-switch animation",
    currentPath: "src/components/ArrivedCard.tsx",
    legacyPath: "src/components/legacy/ArrivedCard.legacy.tsx",
    swappedPath: "src/components/ArrivedCard.swap.tsx",
    flag: "departureWindow",
    snapshotId: null,
    status: "needs-decision",
    notes: "No mode-switch animation exists: switching to walking is a button on ArrivedCard and a new route. A handoff can only reuse that (no motion), not an animation.",
  },
  // ---------------- M5: Feature 2, Convoy mode ----------------
  {
    id: "convoyMode.shareSheet",
    milestone: "M5",
    feature: "convoyMode",
    surface: "Share-ETA sheet becomes convoy create / join",
    currentPath: "src/screens/NavOptionsSheet.tsx",
    legacyPath: "src/screens/legacy/NavOptionsSheet.legacy.tsx",
    swappedPath: "src/screens/NavOptionsSheet.swap.tsx",
    flag: "convoyMode",
    snapshotId: null,
    status: "needs-decision",
    notes:
      "There is no share-ETA sheet or code field: Share ETA is a row in the driving options sheet that creates a live link and opens the system share sheet. A code field would be new UI.",
  },
  {
    id: "convoyMode.ribbon",
    milestone: "M5",
    feature: "convoyMode",
    surface: "Follower ribbon on the map HUD with the existing pin and gap-chip visuals",
    currentPath: "src/map-v2/layers/PresenceLayerV2.tsx",
    legacyPath: "src/map-v2/layers/legacy/PresenceLayerV2.legacy.tsx",
    swappedPath: "src/map-v2/layers/PresenceLayerV2.swap.tsx",
    flag: "convoyMode",
    snapshotId: null,
    status: "needs-decision",
    notes: "Other drivers already draw as Trackys (PresenceLayerV2). There is no gap chip in the app.",
  },
  {
    id: "convoyMode.voice",
    milestone: "M5",
    feature: "convoyMode",
    surface: "Convoy prompts ('hold left, 40 metres') in the existing banner",
    currentPath: "src/components/AheadBanner.tsx",
    legacyPath: "src/components/legacy/AheadBanner.legacy.tsx",
    swappedPath: "src/components/AheadBanner.swap.tsx",
    flag: "convoyMode",
    snapshotId: null,
    status: "planned",
    notes: "The ahead banner (icon, title, distance, spoken line). Motion from motion-tokens slide / makeRoom.",
  },
];

export function swapById(id: string): SwapEntry | undefined {
  return SWAP_REGISTRY.find((s) => s.id === id);
}
