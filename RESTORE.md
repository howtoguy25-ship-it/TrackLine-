# Restoring the UI

Every new feature replaces the content of an existing surface behind its own dashboard flag,
**off by default**. Three ways back, fastest first:

1. **Switch the flag off** (no build, seconds): Dashboard › App control › Feature switches.
   Off = the legacy component renders for everyone.
2. **Force one swap to legacy in the code** (next build / OTA):
   `npm run ui:restore -- <swapId>` — puts that surface's original file back from the snapshot the
   swap started from (checked by sha256) and adds the swap to `src/ui/swap-overrides.json`, so it
   renders legacy whatever the flag says.
3. **Put a whole snapshot back**: `npm run ui:restore -- <snapshotId>` restores every file in it and
   forces every swap to legacy. Add `--prune` to also delete files created after the snapshot, so
   the snapshot's folders match it exactly.

Snapshots (`npm run ui:snapshot -- <milestone-name>`) copy `src/ui`, `src/screens`,
`src/components` and `src/map-v2/layers` into `ui_snapshots/<timestamp>-<name>/` with a sha256
manifest. They're committed, so a restore works from any checkout.

## Snapshots

| Snapshot | Taken | Contents |
|---|---|---|
| `20261230T100047Z-m1-baseline` | M1, before any swap | 154 files, the UI as it is in build 243 |
| `20261230T103834Z-m2-start` | Start of M2, before M2-C | 154 files |

## Swaps

Source of truth: `src/ui/swap-registry.ts`. Nothing is swapped yet — every surface renders its
original component.

| Swap id | Milestone | Surface | Flag | Status | Undo |
|---|---|---|---|---|---|
| `commercial.vehicleProfile` | M2 | Vehicle-type selector → profile sheet | `commercialMode` | needs decision | — |
| `commercial.routeReasons` | M2 | Route-detail list (RouteDirectionsSheet) | `commercialMode` | planned | — |
| `commercial.loadingZoneChip` | M2 | Countdown chip (none exists) | `commercialMode` | needs decision | — |
| `roadQuality.layerToggle` | M3 | Traffic layer toggle (none on the map) | `roadQuality` | needs decision | — |
| `roadQuality.segmentCard` | M3 | Tap card (TrafficIncidentCard) | `roadQuality` | planned | — |
| `departureWindow.windowRow` | M4 | Arrive-by row (Plan a drive) | `departureWindow` | needs decision | — |
| `departureWindow.parkingCard` | M4 | Arrival card (ArrivedCard) | `departureWindow` | planned | — |
| `departureWindow.walkHandoff` | M4 | Walk handoff (no mode-switch animation exists) | `departureWindow` | needs decision | — |
| `convoyMode.shareSheet` | M5 | Share ETA (a row, not a sheet) | `convoyMode` | needs decision | — |
| `convoyMode.ribbon` | M5 | Map HUD (PresenceLayerV2; no gap chip exists) | `convoyMode` | needs decision | — |
| `convoyMode.voice` | M5 | Ahead banner | `convoyMode` | planned | — |

When a swap goes live its row gets its snapshot id and the exact command, e.g.
`npm run ui:restore -- roadQuality.segmentCard`.

## Flag-only features (no component swapped)

| Feature | Flag | What it changes | Undo |
|---|---|---|---|
| Exit camera rig (M2-C, `src/nav/cameraRig.ts`) | `exitCameraRig` | The driving camera's pitch / zoom / heading / side padding around exits; off = the legacy approach zoom and speed zoom | Switch `exitCameraRig` off. In code: the rig only runs where `rigOn` is true in MapScreen; with it false every legacy path runs unchanged (`__tests__/nav/cameraRigWiring.test.ts`). |
| Surface materials (M2-D, `src/map-v2/styles/materials.ts`) | `surfaceMaterials` | Worn motorway lane paint (A15+), wet road colours while raining (not in Low Power Mode). No lights, no shadows. | Switch `surfaceMaterials` off: `applyMaterials(style, null)` returns the style untouched (`__tests__/map/materials.test.ts`). |

The `funnels` flag (also off by default) is the kill switch for all funnel analytics; a feature's
own flag being off also stops its funnel.
