// Release gate §3/§6: the paid REV check is only offered once it can actually be bought.
import { describe, expect, it, jest } from "@jest/globals";
import { readFileSync } from "fs";
jest.mock("@/services/vehicleCheck", () => ({ getVehicleCheckInfo: async () => ({ available: false }) }));
jest.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: null }) }));
import { vehicleCheckAvailable } from "@/hooks/useVehicleCheckAvailable";

const base = { flagOn: true, onSale: false, owner: false, dev: false };

describe("vehicle check gate", () => {
  it("hidden for drivers until it's on sale", () => {
    expect(vehicleCheckAvailable(base)).toBe(false);
    expect(vehicleCheckAvailable({ ...base, onSale: true })).toBe(true);
  });
  it("the owner and dev builds can test it before sale", () => {
    expect(vehicleCheckAvailable({ ...base, owner: true })).toBe(true);
    expect(vehicleCheckAvailable({ ...base, dev: true })).toBe(true);
  });
  it("the dashboard flag off hides it for everyone", () => {
    expect(vehicleCheckAvailable({ flagOn: false, onSale: true, owner: true, dev: true })).toBe(false);
  });
  it("every screen that starts a check uses the gate", () => {
    for (const f of ["src/screens/MainMenuScreen.tsx", "src/screens/VehicleDetectionScreen.tsx", "src/screens/VehicleHistoryScreen.tsx"]) {
      expect(readFileSync(f, "utf8")).toMatch(/useVehicleCheckAvailable\(\)/);
    }
  });
});

describe("no debug pages in the store app (release gate §6)", () => {
  it("Diagnostics is owner/dev only: the row and the settings search", () => {
    const { searchSettings } = require("@/settings/settingsIndex");
    expect(searchSettings("diagnostics").map((e: { title: string }) => e.title)).not.toContain("Diagnostics");
    expect(searchSettings("diagnostics", undefined, { owner: true }).map((e: { title: string }) => e.title)).toContain("Diagnostics");
    expect(readFileSync("src/screens/SettingsScreen.tsx", "utf8")).toMatch(/isOwner \|\| __DEV__ \? \(\s*<SettingsRow icon="construct"[^>]*title="Diagnostics"/);
  });
  it("the touch debugger only switches on in development builds", () => {
    expect(readFileSync("src/debug/touchDebug.ts", "utf8")).toMatch(/enabled = __DEV__ && on/);
  });
});
