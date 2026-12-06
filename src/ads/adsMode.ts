// Release gate §6: no test ads in a store build. Google's test ad units served "Test mode" banners
// in any build without real AdMob IDs -- and the production EAS environment has none yet -- so a
// store build would have shipped test ads. Now:
//   live  real AdMob App ID and unit IDs are set: real ads (any build)
//   test  development / preview builds without real IDs: Google's test ads, for checking layouts
//   off   a production (store) build without real IDs: no ads at all, no ad space, no App Open ad
// Pure; tested in __tests__/release/adsMode.test.ts.

export type AdsMode = "live" | "test" | "off";

export function adsMode(o: { buildProfile: string | null | undefined; appIdSet: boolean; unitId: string | null | undefined }): AdsMode {
  if (o.appIdSet && o.unitId) return "live";
  return o.buildProfile === "production" ? "off" : "test";
}
