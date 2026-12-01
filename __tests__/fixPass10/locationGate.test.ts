// Fix pass 10 §6 recording: the app sat on "Finding your real location…" for minutes with no fix
// (the simulator's watch started but no fix arrived). No endless spinner: after 20 s it explains
// and offers Try again / Location settings; a watch that errors is restarted.
import * as fs from "fs";
import * as path from "path";
import { describe, expect, it } from "@jest/globals";
import { locationGateState, SLOW_FIX_MS, WATCH_RESTART_MS } from "@/location/locationGate";

describe("location gate", () => {
  it("spinner first, then the explanation after 20 s; nothing once there's a fix", () => {
    expect(SLOW_FIX_MS).toBe(20_000);
    expect(locationGateState(false, false, 0)).toBe("finding");
    expect(locationGateState(false, false, 19_999)).toBe("finding");
    expect(locationGateState(false, false, 20_000)).toBe("slow");
    expect(locationGateState(true, false, 120_000)).toBe("none");
    expect(locationGateState(false, true, 0)).toBe("denied");
  });
  it("wiring: Try again restarts the watch and the wait; a failed watch restarts itself", () => {
    const map = fs.readFileSync(path.join(__dirname, "../../src/screens/MapScreen.tsx"), "utf8");
    const ctx = fs.readFileSync(path.join(__dirname, "../../src/context/LocationContext.tsx"), "utf8");
    expect(map).toMatch(/locationGate === "slow"/);
    expect(map).toMatch(/testID="location-gate-retry" onPress=\{retryLocationFix\}/);
    expect(map).toMatch(/setGateWaitStart\(now\);[\s\S]{0,60}requestLocationPermission\(\);/);
    expect(ctx).toMatch(/\(reason\) => \{[\s\S]*setRetryTick\(\(t\) => t \+ 1\)[\s\S]*WATCH_RESTART_MS/);
    expect(WATCH_RESTART_MS).toBe(5_000);
  });
});
