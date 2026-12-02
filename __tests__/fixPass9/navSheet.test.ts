// Fix pass 9 §9: the nav sheet -- best-time bars from the day's min to max with three colours,
// "Best" only when it's really faster; a Directions section; no flicker when the sheet changes
// height; the report sheet only dims the map.
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it } from "@jest/globals";
import { leaveChartBars } from "@/travel/etaSheet";
import { formatArrivalClock } from "@/utils/navFormat";

const at = (m: number) => Date.UTC(2026, 11, 1, 8, m);
const preds = (mins: (number | null)[]) => mins.map((m, i) => ({ departMs: at(i * 15), durationSeconds: m == null ? null : m * 60 }));

describe("best-time bars", () => {
  it("heights run from the quickest (shortest bar) to the slowest (tallest)", () => {
    const bars = leaveChartBars(preds([30, 24, 36, 27]), 100, formatArrivalClock);
    expect(bars[1].height).toBe(30); // quickest
    expect(bars[2].height).toBe(100); // slowest
  });
  it("three colours by thirds of the day's range", () => {
    const bars = leaveChartBars(preds([24, 30, 36, 26]), 100, formatArrivalClock);
    expect(bars.map((b) => b.tone)).toEqual(["fast", "typical", "slow", "fast"]);
  });
  it("'Best' only when it beats leaving now by a minute or more", () => {
    expect(leaveChartBars(preds([30, 24, 36]), 100, formatArrivalClock).filter((b) => b.best).map((b) => b.minutes)).toEqual([24]);
    // Now is already the quickest: no Best.
    expect(leaveChartBars(preds([22, 24, 30]), 100, formatArrivalClock).some((b) => b.best)).toBe(false);
    // All the same: no Best, all one colour.
    const flat = leaveChartBars(preds([25, 25, 25]), 100, formatArrivalClock);
    expect(flat.some((b) => b.best)).toBe(false);
    expect(new Set(flat.map((b) => b.tone))).toEqual(new Set(["typical"]));
    // Under a minute quicker isn't "Best".
    expect(leaveChartBars([{ departMs: at(0), durationSeconds: 1500 }, { departMs: at(15), durationSeconds: 1480 }], 100, formatArrivalClock).some((b) => b.best)).toBe(false);
  });
});

describe("wiring", () => {
  const sheet = fs.readFileSync(path.join(__dirname, "../../src/screens/NavOptionsSheet.tsx"), "utf8");
  const map = fs.readFileSync(path.join(__dirname, "../../src/screens/MapScreen.tsx"), "utf8");
  it("no flicker: leave times load when the sheet opens, not on every height change, and bars stay up while refreshing", () => {
    expect(sheet).toMatch(/const opening = sheetIndexRef\.current < 0 && index >= 0;/);
    expect(sheet).toMatch(/if \(opening && leave\.status !== "loading"\) fetchLeaveTimes\(\);/);
    expect(sheet).toMatch(/setLeave\(\(prev\) => \(prev\.status === "done" \? prev : \{ status: "loading" \}\)\)/);
  });
  it("a folded Directions section with the next turn, opening to the turns ahead and 'All directions'", () => {
    expect(sheet).toMatch(/testID="eta-sheet-directions-toggle"/);
    expect(sheet).toMatch(/testID="eta-sheet-all-directions"/);
    expect(map).toMatch(/directions=\{navDirections\}/);
  });
  it("three bar colours from the theme", () => {
    expect(sheet).toMatch(/colors\.chartTypical/);
  });
  it("the report sheet only dims the map (the controls and pill stay mounted)", () => {
    expect(map).toMatch(/testID="report-sheet-dim"/);
    expect(map).toMatch(/const anySheetOpen = reportSheetOpen \|\| overlaySheetOpen;/);
    expect(map).toMatch(/isHomeIdle && !overlaySheetOpen && \(/);
  });
});
