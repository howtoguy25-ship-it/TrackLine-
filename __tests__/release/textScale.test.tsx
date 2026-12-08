// Release gate §2 (largest Dynamic Type, found on the simulator screenshots): map surfaces cap
// text at 1.3x so nothing overflows its box; list pages go to 2x; chips grow instead of clipping.
import React from "react";
import { describe, expect, it } from "@jest/globals";
import { readFileSync } from "fs";
import { render } from "@testing-library/react-native";
import { LIST_TEXT_SCALE, MAP_TEXT_SCALE, Text, TextInput, TextScaleCap } from "@/components/AppText";

describe("text scale caps", () => {
  it("map surfaces default to 1.3x, list pages 2x, an explicit value wins", async () => {
    const r = await render(
      <>
        <Text testID="map">Where to?</Text>
        <TextInput testID="input" />
        <TextScaleCap max={LIST_TEXT_SCALE}>
          <Text testID="list">Settings</Text>
        </TextScaleCap>
        <Text testID="own" maxFontSizeMultiplier={1}>
          88
        </Text>
      </>
    );
    expect(r.getByTestId("map").props.maxFontSizeMultiplier).toBe(MAP_TEXT_SCALE);
    expect(r.getByTestId("input").props.maxFontSizeMultiplier).toBe(MAP_TEXT_SCALE);
    expect(r.getByTestId("list").props.maxFontSizeMultiplier).toBe(2);
    expect(r.getByTestId("own").props.maxFontSizeMultiplier).toBe(1);
  });

  it("Settings pages and the Menu use the list cap", () => {
    expect(readFileSync("src/components/settings/SettingsKit.tsx", "utf8")).toMatch(/<TextScaleCap max=\{LIST_TEXT_SCALE\}>/);
    expect(readFileSync("src/screens/MainMenuScreen.tsx", "utf8")).toMatch(/<TextScaleCap max=\{LIST_TEXT_SCALE\}>/);
  });

  it("chips have a minimum height, not a fixed one", () => {
    expect(readFileSync("src/components/ui/Button.tsx", "utf8")).toMatch(/chip: \{ minHeight: CHIP_HEIGHT/);
  });

  it("no raw react-native TextInput (it would skip the cap)", () => {
    const { readdirSync, statSync } = require("fs") as typeof import("fs");
    const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(`${d}/${n}`).isDirectory() ? walk(`${d}/${n}`) : [`${d}/${n}`]));
    const raw = walk("src")
      .filter((f) => /\.tsx?$/.test(f) && !f.endsWith("AppText.tsx"))
      .filter((f) => [...readFileSync(f, "utf8").matchAll(/import \{([^}]*)\} from "react-native"/g)].some((m) => /\bTextInput\b/.test(m[1])));
    expect(raw).toEqual([]);
  });
});
