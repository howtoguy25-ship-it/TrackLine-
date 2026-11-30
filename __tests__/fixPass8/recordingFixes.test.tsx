// Bugs the simulator recording showed (fix pass 8 proof run, EAS workflow 01a22a8a).
import React from "react";
import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react-native";
import { bannerHiddenOffset, AlertBanner } from "@/components/AlertBanner";

jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));

describe("red strip across the top of every screen", () => {
  // The banner starts at safe-area top + 12 (59 pt on a 16 Plus) and is ~68 pt tall.
  const top = 59;
  const height = 68;
  it("the old fixed 120 pt slide left its bottom 7 pt on screen", () => {
    expect(top - 120 + height).toBe(7);
  });
  it("now it slides its own top + height (and the shadow) off screen", () => {
    expect(top + bannerHiddenOffset(top, height) + height).toBeLessThan(0);
    expect(top + bannerHiddenOffset(top, 140) + 140).toBeLessThan(0);
  });
  it("hidden = not drawn at all", async () => {
    await render(<AlertBanner visible={false} message="Emergency vehicle nearby" onDismiss={() => {}} />);
    expect(screen.queryByTestId("alert-banner")).toBeNull();
    await render(<AlertBanner visible message="Emergency vehicle nearby" onDismiss={() => {}} />);
    expect(screen.getByTestId("alert-banner")).toBeTruthy();
  });
});
