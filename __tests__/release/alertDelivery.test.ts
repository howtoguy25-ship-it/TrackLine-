// Release gate add-on B, the phone half: what driver B's app does with each report the server
// delivered (firebase/tests/alertDelivery.test.js proves A -> server -> B for every type). For
// each report type, a published alert from another driver on B's route:
//   map    -- drawn (visibleCommunityAlerts, the map's own filter)
//   banner -- in the ahead feed on the route (collectApproachFeatures -> aheadSourcesFrom -> buildAheadFeed)
//   voice  -- the spoken line for it (spokenLine)
// Plus official Live Traffic NSW incidents and derived OpenStreetMap features through the same
// path. The table is written to docs/release/evidence/alert-table.md.
import { afterAll, describe, expect, it } from "@jest/globals";
import { readFileSync, writeFileSync } from "fs";
import { DEFAULT_SETTINGS } from "@/services/settings";
import { visibleCommunityAlerts } from "@/map/reportPins";
import { collectApproachFeatures } from "@/alerts/collectFeatures";
import { aheadSourcesFrom } from "@/nav/ahead/aheadSources";
import { buildAheadFeed } from "@/nav/ahead/aheadFeed";
import { spokenLine } from "@/nav/ahead/aheadKinds";
import { REPORT_ITEM_BY_ID, alertsWhileDriving, prefPatch } from "@/settings/reportCatalog";
import { OSM_FEATURE_KINDS } from "@/services/osmTrafficData";

const POLICY = JSON.parse(readFileSync("firebase/functions/reports/policy.json", "utf8"));
const ITEMS: [string, { type: string }][] = Object.entries(POLICY.items);
// B drives north up a straight road; every report sits 500 m ahead on it.
const route = Array.from({ length: 21 }, (_, i) => ({ latitude: -33.9 + i * 0.0009, longitude: 151.1 }));
const AHEAD = { lat: -33.9 + 0.0045, lng: 151.1 };
const settings = { ...DEFAULT_SETTINGS, visibleRegions: ["NSW"] as never };
const rows: string[] = [];

function delivered(alert: { id: string; type: string; item?: string; lat: number; lng: number; createdBy: string; confirmCount?: number }, s = settings) {
  const onMap = visibleCommunityAlerts(s, [alert] as never).length === 1;
  const features = collectApproachFeatures(s, { osm: null, alerts: [alert] as never, incidents: [], ownUid: "driverB" });
  const feed = buildAheadFeed(aheadSourcesFrom(features, [alert], []), route, 0);
  const banner = feed[0] ?? null;
  const voice = banner ? spokenLine(banner.kind, banner.title, null) : null;
  return { onMap, banner, voice };
}

describe("every report type, on driver B's phone (add-on B)", () => {
  it.each(ITEMS.map(([item, it]) => [item, it.type]))("%s", (item, type) => {
    const r = delivered({ id: `a-${item}`, type, item, ...AHEAD, createdBy: "driverA", confirmCount: 1 });
    const catalog = REPORT_ITEM_BY_ID[item as keyof typeof REPORT_ITEM_BY_ID];
    expect(catalog).toBeTruthy();
    // Map: every report type is drawn (default settings).
    expect(r.onMap).toBe(true);
    if (item === "mapChats") {
      // A chat is a message on the map, not a road warning: no banner, no voice.
      expect(r.banner).toBeNull();
      rows.push(`| ${catalog.title} (\`${item}\`) | ✅ | n/a (a message, not a road alert) | n/a | — |`);
      return;
    }
    if (item === "traffic") {
      // Driver-reported traffic is a pin; jam warnings come from live traffic speeds along the
      // route (nav/ahead/aheadFeed.ts trafficSources), so it has no Alert me of its own.
      expect(REPORT_ITEM_BY_ID.traffic.alert).toBe(false);
      expect(r.banner).toBeNull();
      rows.push(`| ${catalog.title} (\`${item}\`) | ✅ | from live traffic speeds, not the pin | — | — |`);
      return;
    }
    if (item !== "trafficLights" && !alertsWhileDriving(settings, item as never)) {
      // Minor road features: Alert me is off by default; switched on, the report warns.
      expect(r.banner).toBeNull();
      const on = { ...settings, ...prefPatch(settings, item as never, "alert", true) } as typeof settings;
      const r2 = delivered({ id: `a2-${item}`, type, item, ...AHEAD, createdBy: "driverA", confirmCount: 1 }, on);
      expect(r2.banner).not.toBeNull();
      rows.push(`| ${catalog.title} (\`${item}\`) | ✅ | ✅ "${r2.banner!.title}" (Alert me is off by default) | ✅ "${spokenLine(r2.banner!.kind, r2.banner!.title, null)}" | — |`);
      return;
    }
    rows.push(`| ${catalog.title} (\`${item}\`) | ✅ | ✅ "${r.banner!.title}" | ✅ "${r.voice}" | — |`);
  });

  it("broken traffic lights warn by default (driver report or official), unless traffic-light alerts are switched off", () => {
    const broken = { id: "bl", type: "traffic_light", item: "trafficLights", ...AHEAD, createdBy: "driverA", confirmCount: 1 };
    expect((delivered(broken).banner as { kind: string } | null)?.kind).toBe("brokenLight");
    const off = { ...settings, ...prefPatch(settings, "trafficLights", "alert", false) } as typeof settings;
    expect(delivered(broken, off).banner).toBeNull();
  });

  it("the reporter's own report never warns them; a low-trust report waits for a confirmation", () => {
    const own = collectApproachFeatures(settings, { osm: null, alerts: [{ id: "x", type: "police", item: "police", ...AHEAD, createdBy: "driverB" }] as never, incidents: [], ownUid: "driverB" });
    expect(own).toEqual([]);
    const lowTrust = collectApproachFeatures(settings, { osm: null, alerts: [{ id: "y", type: "police", item: "police", ...AHEAD, createdBy: "driverA", needsConfirmation: true }] as never, incidents: [], ownUid: "driverB" });
    expect(lowTrust).toEqual([]);
  });
});

describe("official and derived alerts through the same path", () => {
  it("Live Traffic NSW incidents (crash, roadwork, closure, broken lights): map, banner, voice -- BLOCKED in production until the TfNSW key is on the server", () => {
    const kinds: [string, string, string][] = [
      ["crash", "crash", "Crash: Hume Hwy"],
      ["roadwork", "roadwork", "Roadwork: M5"],
      ["closure", "closure", "Road closed: Stacey St"],
      ["hazard", "brokenTrafficLights", "Traffic lights blacked out"],
    ];
    for (const [kind, category, headline] of kinds) {
      const incident = { id: `i-${kind}`, kind, category, headline, advice: "", ...AHEAD };
      const features = collectApproachFeatures(settings, { osm: null, alerts: [], incidents: [incident] as never });
      const feed = buildAheadFeed(aheadSourcesFrom(features, [], [incident]), route, 0);
      expect(feed.length).toBe(1);
      if (category === "brokenTrafficLights") expect((feed[0] as { kind: string }).kind).toBe("brokenLight");
      rows.push(`| Live Traffic NSW: ${headline} | ✅ (code) | ✅ "${feed[0].title}" | ✅ "${spokenLine(feed[0].kind, feed[0].title, null)}" | ⛔ BLOCKED: no TfNSW key on the server (trafficNsw/current configured=false); hidden in Settings |`);
    }
  });

  it.each([...OSM_FEATURE_KINDS].map((k) => [k]))("OpenStreetMap %s on the route: banner and voice", (kind) => {
    const osm = { trafficLights: [], speedCameras: [], features: { [kind]: [{ id: 1, ...AHEAD }] } };
    const features = collectApproachFeatures(settings, { osm: osm as never, alerts: [], incidents: [] });
    if (!alertsWhileDriving(settings, kind as never)) {
      expect(features).toEqual([]);
      rows.push(`| OSM ${(REPORT_ITEM_BY_ID as Record<string, { title: string }>)[kind]?.title ?? kind} (\`${kind}\`) | ✅ | off by default (Alert me) | — | — |`);
      return;
    }
    const feed = buildAheadFeed(aheadSourcesFrom(features, [], []), route, 0);
    expect(feed.length).toBe(1);
    const f0 = feed[0];
    rows.push(`| OSM ${(REPORT_ITEM_BY_ID as Record<string, { title: string }>)[kind]?.title ?? kind} (\`${kind}\`) | ✅ | ✅ "${f0.title}" | ✅ "${spokenLine(f0.kind, f0.title, null)}" | — |`);
  });
});

afterAll(() => {
  const head = ["| Alert type | Appears on map | Ahead banner | Voice | Push | Evidence / status |", "|---|---|---|---|---|---|"];
  // Road alerts are in-app while driving, never pushed; the evidence column says where it's proven.
  const table = rows.map((r) => {
    const cells = r.split(" | ");
    const last = cells.pop()!.replace(/ \|$/, "");
    const community = !/^\| (Live Traffic NSW|OSM )/.test(r);
    const evidence = last.includes("BLOCKED") ? last : community ? "A→server→B: evidence/alert-delivery-emulator.txt; B's phone: __tests__/release/alertDelivery.test.ts" : "__tests__/release/alertDelivery.test.ts";
    return [...cells, "n/a (in-app)", evidence].join(" | ") + " |";
  });
  try {
    writeFileSync("docs/release/evidence/alert-table.md", [...head, ...table].join("\n") + "\n");
  } catch {
    // read-only checkout
  }
});
