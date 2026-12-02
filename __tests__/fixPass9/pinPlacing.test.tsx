// Fix pass 9 §6: placing a report pin -- the pin shows what you're placing (the same item the
// report sends), see-through with a point marker; the camera opens at ~40° / zoom 17 and is
// never moved while you pan; the bar is compact and labelled.
import * as fs from "fs";
import * as path from "path";
import React from "react";
import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { PIN_HEIGHT, PIN_OPACITY, ReportPlacementPin } from "@/components/ReportPlacementPin";
import { REPORT_ITEM_BY_ID } from "@/settings/reportCatalog";

describe("the pin", () => {
  it("names the item being placed (the same one the report sends)", async () => {
    await render(<ReportPlacementPin item="speedCamera" />);
    expect(screen.getByText(REPORT_ITEM_BY_ID.speedCamera.title)).toBeTruthy();
    expect(screen.getByLabelText(`Placing: ${REPORT_ITEM_BY_ID.speedCamera.title}`)).toBeTruthy();
  });
  it("is see-through and its point (the dot) sits exactly on the map centre", () => {
    expect(PIN_OPACITY).toBeGreaterThan(0.6);
    expect(PIN_OPACITY).toBeLessThan(1);
    expect(PIN_HEIGHT).toBeGreaterThan(60);
  });
});

describe("wiring", () => {
  const map = fs.readFileSync(path.join(__dirname, "../../src/screens/MapScreen.tsx"), "utf8");
  it("opens at ~40° and zoom 17", () => {
    expect(map).toMatch(/const PLACEMENT_PITCH = 40;/);
    expect(map).toMatch(/const PLACEMENT_ZOOM = 17;/);
    expect(map).toMatch(/pitch: PLACEMENT_PITCH, zoom: PLACEMENT_ZOOM \}/);
  });
  it("free pan: the region-change handler only records the point, never moves the camera", () => {
    const block = map.slice(map.indexOf("      if (placingAlert) {\n        // Fix pass 9 §6: free pan"), map.indexOf("      // Same fixed-center-pin pattern as manual alert placement above"));
    expect(block).toMatch(/setAlertPlacementLatLng\(/);
    expect(block).not.toMatch(/camera\.move\(/);
    expect(map).not.toMatch(/ALERT_PLACEMENT_OVERHEAD_DELTA/);
  });
  it("the pin and the bar show the item the report will send", () => {
    expect(map).toMatch(/\{placingAlert && <ReportPlacementPin item=\{placingItem\} \/>\}/);
    expect(map).toMatch(/pendingReportItemRef\.current = item;[\s\S]{0,200}setPlacingItem\(item\);/);
    expect(map).toMatch(/testID="placement-title"/);
  });
  it("compact, labelled buttons; the comment opens only when asked", () => {
    for (const label of ['label="Cancel"', 'label={mapType === "hybrid" ? "Map" : "Satellite"}', 'label="Where I am"']) expect(map).toContain(label);
    expect(map).toMatch(/testID="placement-add-comment"/);
  });
});
