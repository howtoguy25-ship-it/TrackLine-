// Feature flags for the surface swaps (src/ui/swap-registry.ts). Read from the same dashboard
// config as FeatureKey flags (appConfig/current), but OFF by default: a flag the dashboard has
// never saved, or one without `enabled: true`, is off and the legacy component renders.
// Keep in sync with SWAP_FLAGS in firebase/functions/admin/appConfig.js.
import { bucket, type RemoteConfig } from "@/remote/appConfig";

export const SWAP_FLAGS = ["commercialMode", "roadQuality", "departureWindow", "convoyMode", "exitCameraRig", "surfaceMaterials", "funnels"] as const;
export type SwapFlag = (typeof SWAP_FLAGS)[number];

/** Is a swap flag on for this user? Missing, partial or 0% means off. */
export function isSwapOn(cfg: RemoteConfig | null, key: SwapFlag, who: { uid?: string | null; country?: string | null }): boolean {
  const f = (cfg?.flags as Record<string, { enabled?: boolean; percent?: number; countries?: string[] } | undefined> | undefined)?.[key];
  if (!f || f.enabled !== true) return false;
  if (f.countries && f.countries.length && !(who.country && f.countries.includes(who.country))) return false;
  const pct = typeof f.percent === "number" ? f.percent : 0;
  if (pct <= 0) return false;
  if (pct >= 100) return true;
  return bucket(who.uid || "anon", key) < pct;
}
