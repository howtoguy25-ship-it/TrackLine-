// The one place a surface chooses between its legacy component and its swap. Both receive the
// exact same props (rule 4). The legacy component is always imported, so it always compiles and
// is what renders when the flag is off, when the swap was restored (swap-overrides.json, written
// by `npm run ui:restore`), or when the swap throws while rendering.
import React, { Component, type ComponentType, type ReactNode } from "react";
import { useAppConfig } from "@/remote/useAppConfig";
import { useAuth } from "@/context/AuthContext";
import { deviceRegion } from "@/schoolZones/regions";
import { isSwapOn, type SwapFlag } from "@/remote/swapFlags";
import { swapById } from "@/ui/swap-registry";
import overrides from "@/ui/swap-overrides.json";

/** Has this swap been restored to legacy locally (npm run ui:restore)? Pure. */
export function isForcedLegacy(swapId: string, forced: readonly string[] = overrides.forcedLegacy): boolean {
  return forced.includes(swapId);
}

/** Which side should render. Pure, for tests. */
export function swapSide(args: { swapId: string; flagOn: boolean; forced?: readonly string[] }): "legacy" | "swapped" {
  if (isForcedLegacy(args.swapId, args.forced)) return "legacy";
  const entry = swapById(args.swapId);
  if (!entry || entry.status !== "swapped") return "legacy";
  return args.flagOn ? "swapped" : "legacy";
}

export function useSwapFlag(flag: SwapFlag): boolean {
  const cfg = useAppConfig();
  const { user } = useAuth();
  return isSwapOn(cfg, flag, { uid: user?.uid ?? null, country: deviceRegion() });
}

class SwapBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function SwapGate<P extends object>({ swapId, flag, legacy: Legacy, swapped: Swapped, props }: { swapId: string; flag: SwapFlag; legacy: ComponentType<P>; swapped: ComponentType<P>; props: P }) {
  const flagOn = useSwapFlag(flag);
  const legacy = <Legacy {...props} />;
  if (swapSide({ swapId, flagOn }) === "legacy") return legacy;
  return (
    <SwapBoundary fallback={legacy}>
      <Swapped {...props} />
    </SwapBoundary>
  );
}
