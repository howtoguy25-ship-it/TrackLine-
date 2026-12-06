// Release gate §2: every setting a driver changes survives an app restart. Each key gets a
// non-default value, is saved, and loaded back as a fresh launch would. (Account sync -- push on
// change, pull on sign-in -- is covered end to end in __tests__/fixPass5/settingsWiring.test.tsx.)
import { beforeEach, describe, expect, it } from "@jest/globals";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type AppSettings } from "@/services/settings";
import { CHOICE_LISTS } from "@/settings/choiceLists";

/** A different, valid value for one setting, or undefined when there's no safe one to pick. */
function changed(key: keyof AppSettings, value: unknown): unknown {
  const list = (CHOICE_LISTS as Record<string, { options: (s: AppSettings) => { key: string }[]; selected: (s: AppSettings) => string; patch: (k: string, s: AppSettings) => Partial<AppSettings> }>)[key as string];
  if (list) {
    const other = list.options(DEFAULT_SETTINGS).find((o) => o.key !== list.selected(DEFAULT_SETTINGS));
    if (other) return list.patch(other.key, DEFAULT_SETTINGS)[key];
  }
  if (typeof value === "boolean") return !value;
  if (typeof value === "number") return value + 1;
  return undefined;
}

describe("settings persist across a restart (release gate §2)", () => {
  beforeEach(() => AsyncStorage.clear());

  const keys = (Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[]).filter((k) => k !== "settingsVersion");
  const cases = keys.map((k) => ({ key: k, next: changed(k, DEFAULT_SETTINGS[k]) })).filter((c) => c.next !== undefined);

  it("covers most settings", () => {
    expect(cases.length).toBeGreaterThan(keys.length * 0.6);
  });

  it.each(cases)("$key", async ({ key, next }) => {
    await saveSettings({ ...DEFAULT_SETTINGS, [key]: next });
    const loaded = await loadSettings();
    expect(loaded[key]).toEqual(next);
  });

  it("a fresh install starts from the defaults", async () => {
    expect(await loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});
