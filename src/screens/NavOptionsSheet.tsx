import React, { forwardRef, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { StyleSheet, useWindowDimensions } from "react-native";
import { Pressable, View } from "@/components/ui/Surface";
import { SurfaceScheme } from "@/components/ui/surfaceScheme";
import { DRIVE_TILE, SURFACES, type DriveTileKind } from "@/theme/colors";
import { Text } from "@/components/AppText";
import BottomSheet, { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, spacing } from "@/theme/tokens";
import { formatArrivalClock, formatDistance, formatDurationText, type DistanceUnit } from "@/utils/navFormat";
import { LEAVE_ERROR_TEXT, LEAVE_TIMEOUT_MS, leaveChartBars, optionsSheetHeights, withTimeout, type LeavePrediction, type RouteEvent } from "@/travel/etaSheet";
import { AheadGlyph } from "@/components/art/AheadGlyph";
import { AHEAD_COLOURS } from "@/theme/colors";
import type { AheadKind } from "@/nav/ahead/aheadKinds";
import { MapSheet } from "@/components/MapSheet";
import type { DirectionsRow } from "@/nav/directionsRows";
import { DriveTile } from "@/components/ui/DriveTile";
import type { AlongCategory } from "@/places/alongRoute";
import { tripProgress } from "@/nav/tripProgress";

export interface StopsSection {
  rows: { id: string; number: number; name: string; aheadM: number; etaSeconds: number | null; first: boolean; last: boolean }[];
  onMove: (id: string, dir: -1 | 1) => void;
  onRemove: (id: string) => void;
}

export type ParkingSection =
  | { state: "loading"; near: string }
  | { state: "error"; near: string; message: string; onRetry: () => void }
  | { state: "ready"; near: string; offers: { placeId: string; name: string; toDestinationM: number }[]; onGo: (placeId: string) => void };

export interface AheadRow {
  key: string;
  kind: AheadKind;
  title: string;
  road: string | null;
  aheadM: number;
  /** Seconds to reach it at the route's own pace; null when unknown. */
  etaSeconds: number | null;
}

interface Props {
  arrivalClockText: string;
  etaText: string;
  distanceText: string;
  distanceUnit: DistanceUnit;
  /** Where the drive ends; null when the trip has no named place (a dropped pin). */
  destinationName: string | null;
  destinationAddress?: string | null;
  /** Google's road summary for this route, e.g. "M1". */
  viaText?: string;
  /** Reports and live incidents on the road still ahead, in driving order. */
  events: RouteEvent[];
  /**
   * Everything on the route ahead (nav/ahead), nearest first: icon, type, road, distance and the
   * time to reach it. Tap one: the map shows it. Replaces the events list when given.
   */
  ahead?: AheadRow[];
  onAheadPress?: (key: string) => void;
  /** Car parks near the destination, from 1 km out (nav/arrivalFlow.ts); null = not offered. */
  parking?: ParkingSection | null;
  /** The stops still to come (nav/multiStop.ts): distance, time, reorder and remove. */
  stops?: StopsSection | null;
  /** Asked once each time the sheet opens: predicted drive times for leaving now and later. */
  loadLeaveTimes: () => Promise<LeavePrediction[]>;
  /** "Show more": the full Plan a drive time list for this destination. */
  onShowMoreTimes: () => void;
  /** Header buttons: navigation settings, and the other routes. */
  onOpenSettings: () => void;
  onRoutes: () => void;
  onShareDrive: () => void;
  onReportAlert: () => void;
  /** Search along the route and add a stop (fuel, food, parking...). */
  onAddStop: () => void;
  /** Waze-match 4 §8: the "Add a stop" icons -- search along the route for that kind of place. */
  onAddStopCategory?: (category: AlongCategory) => void;
  /** Waze-match 4 §8: how far you've driven and how far is left (the progress line). */
  progress?: { travelledM: number; remainingM: number } | null;
  /** The current Sound & voice setting, shown in the settings rows ("On", "Alerts only", "Off"). */
  soundValue?: string;
  /** Settings > Sound & voice. */
  onSoundVoice: () => void;
  /** The driving view now ("3D", "2D", "North up"); the row cycles to the next one. */
  mapViewLabel: string;
  onMapView: () => void;
  /** Satellite imagery under the drive (the route stays bright purple). */
  satelliteOn?: boolean;
  onToggleSatellite?: () => void;
  /**
   * Driving an accepted faster route: go back to the route you were on (fix pass 7 §4 -- this was
   * a pill floating on the map; ending or switching routes lives here and in the banner now).
   */
  onEndSuggestedRoute?: (() => void) | null;
  /** Avoid tolls / motorways / ferries: the switches, and the route is worked out again. */
  avoidSummary: string;
  onAvoid: () => void;
  onHelp: () => void;
  onOpenDetection: () => void;
  // Satellite, 3D buildings, alerts and the nearby-place lists while driving.
  onOpenMapTools: () => void;
  onEndNavigation: () => void;
  onClose: () => void;
  onSheetChange?: (index: number) => void;
  // Advisory only, never disables the row.
  detectionBatteryLow?: boolean;
  /** Bottom of the turn instruction bar (status bar included, pt): the sheet stays 120pt under it. */
  topBarBottom?: number;
  /** The turns still to come (nav/directionsRows.ts) and the one being driven. */
  directions?: { rows: DirectionsRow[]; current: number } | null;
  /** "All directions": the full list sheet. */
  onOpenDirections?: () => void;
}

type LeaveState = { status: "idle" } | { status: "loading" } | { status: "done"; predictions: LeavePrediction[] } | { status: "failed"; reason: string };

// The ETA sheet: tap the arrival time on the bottom bar while driving. The arrival time and
// distance, where you're going and which way, what's reported on the road ahead, how long the
// drive would take if you left at the next quarter hours (Google's own predictions), the trip's
// actions, and Stop / Go now.
export const NavOptionsSheet = forwardRef<BottomSheet, Props>(function NavOptionsSheet(
  {
    arrivalClockText,
    etaText,
    distanceText,
    distanceUnit,
    destinationName,
    destinationAddress,
    viaText,
    events,
    ahead,
    onAheadPress,
    parking = null,
    stops = null,
    loadLeaveTimes,
    onShowMoreTimes,
    onOpenSettings,
    onRoutes,
    onShareDrive,
    onReportAlert,
    onAddStop,
    onAddStopCategory,
    progress = null,
    soundValue,
    onSoundVoice,
    mapViewLabel,
    onMapView,
    satelliteOn,
    onToggleSatellite,
    onEndSuggestedRoute,
    avoidSummary,
    onAvoid,
    onHelp,
    onOpenDetection,
    onOpenMapTools,
    onEndNavigation,
    onClose,
    onSheetChange,
    detectionBatteryLow,
    topBarBottom,
    directions = null,
    onOpenDirections,
  },
  ref
) {
  const insets = useSafeAreaInsets();
  const { height: screenHeight } = useWindowDimensions();
  // Half and full; full never reaches the guidance (screen - bar - 120). Content scrolls inside.
  const snapPoints = useMemo(() => {
    const { half, full } = optionsSheetHeights(screenHeight, topBarBottom ?? insets.top + 120);
    return half < full ? [half, full] : [full];
  }, [screenHeight, topBarBottom, insets.top]);
  const [leave, setLeave] = useState<LeaveState>({ status: "idle" });

  // Fix pass 9 §9 root cause of the flicker: this ran on EVERY snap change (half <-> full) and
  // always swapped the chart for a spinner first. Now it runs when the sheet opens from closed,
  // and bars already on screen stay up while they refresh (a failed refresh keeps them too).
  const fetchLeaveTimes = () => {
    setLeave((prev) => (prev.status === "done" ? prev : { status: "loading" }));
    withTimeout(loadLeaveTimes(), LEAVE_TIMEOUT_MS)
      .then((predictions) =>
        predictions.some((p) => p.durationSeconds != null)
          ? setLeave({ status: "done", predictions })
          : setLeave((prev) => (prev.status === "done" ? prev : { status: "failed", reason: "no drive times came back" }))
      )
      .catch((err: unknown) => setLeave((prev) => (prev.status === "done" ? prev : { status: "failed", reason: err instanceof Error ? err.message : "request failed" })));
  };
  const sheetIndexRef = useRef(-1);
  const [directionsOpen, setDirectionsOpen] = useState(false);
  // Waze-match 4 §8: the gear shows the drive's settings here, with their current values.
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <MapSheet
      ref={ref}
      index={-1}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      enablePanDownToClose
      onChange={(index) => {
        const opening = sheetIndexRef.current < 0 && index >= 0;
        sheetIndexRef.current = index;
        if (opening && leave.status !== "loading") fetchLeaveTimes();
        onSheetChange?.(index);
      }}
      handleIndicatorStyle={styles.handleIndicator}
      backgroundStyle={styles.sheetBackground}
    >
      <SurfaceScheme value="dark">
      <BottomSheetScrollView contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + spacing.lg }]}>
        <View style={styles.header}>
          <Button
            variant="secondary"
            icon={settingsOpen ? "close" : "settings"}
            onPress={() => setSettingsOpen((o) => !o)}
            accessibilityLabel={settingsOpen ? "Hide drive settings" : "Drive settings: sound and voice, map view, avoid, dashcam, report"}
            accessibilityState={{ selected: settingsOpen }}
            testID="eta-sheet-settings"
          />
          <View style={styles.headerText} accessible accessibilityLabel={`Arrive at ${arrivalClockText}. ${etaText}, ${distanceText} to go`}>
            <Text style={styles.arrival} testID="eta-sheet-arrival">
              {arrivalClockText}
            </Text>
            <Text style={styles.etaLine}>
              {etaText} • {distanceText}
            </Text>
          </View>
          <Button variant="secondary" icon="swap-vertical" onPress={onRoutes} accessibilityLabel="Other routes" testID="eta-sheet-routes" />
        </View>

        {settingsOpen ? (
          // The drive's settings, each with its current value (moved here from the sheet's body).
          <View style={styles.card} testID="eta-sheet-options">
            <OptionRow kind="sound" icon="volume-high" label="Sound & voice" value={soundValue} onPress={onSoundVoice} testID="eta-sheet-sound" />
            <OptionRow kind="map" icon="layers" label="Map view" value={mapViewLabel} onPress={onMapView} testID="eta-sheet-map-view" />
            {onToggleSatellite ? (
              <OptionRow kind="map" icon="earth" label="Satellite" value={satelliteOn ? "On" : "Off"} onPress={onToggleSatellite} testID="eta-sheet-satellite" />
            ) : null}
            <OptionRow kind="avoid" icon="options" label="Avoid" value={avoidSummary} onPress={onAvoid} testID="eta-sheet-avoid" />
            <OptionRow
              kind="dashcam"
              icon="videocam"
              label="Dashcam & AI detection"
              subtitle={detectionBatteryLow ? "Battery below 50%. Still works, may run slower" : undefined}
              onPress={onOpenDetection}
              testID="eta-sheet-dashcam"
            />
            <OptionRow kind="report" icon="warning" label="Report" subtitle="Police, crash, hazard, traffic" onPress={onReportAlert} testID="eta-sheet-report" />
            <OptionRow kind="help" icon="help-circle" label="Help" onPress={onHelp} testID="eta-sheet-help" />
            <OptionRow kind="map" icon="settings" label="All navigation settings" onPress={onOpenSettings} testID="eta-sheet-all-settings" last />
            <Button variant="ghost" label="Map display options" inline onPress={onOpenMapTools} accessibilityLabel="Map display: satellite, 3D buildings, alerts, places nearby" testID="eta-sheet-map" />
          </View>
        ) : null}

        {/* Where to: small grey "To <place>, <address>", then "Via ..." bold. */}
        <View style={styles.destination}>
          <Text style={styles.toLine} numberOfLines={1} testID="eta-sheet-to">
            {`To ${destinationName ?? "Dropped pin"}${destinationAddress && destinationAddress !== destinationName ? `, ${destinationAddress}` : ""}`}
          </Text>
          {viaText ? (
            <Text style={styles.viaLine} numberOfLines={2} testID="eta-sheet-via">
              {`Via ${viaText}`}
            </Text>
          ) : null}
        </View>

        <ProgressLine progress={progress} ahead={ahead ?? null} events={events} />

        {/* Add a stop: our own round gradient icons; each searches along the route for it. */}
        <View style={styles.card} testID="eta-sheet-add-stop-card">
          <Text style={styles.cardTitle}>Add a stop</Text>
          <View style={styles.stopTiles}>
            {ADD_STOP_TILES.map((t) => (
              <DriveTile
                key={t.key}
                kind={t.key}
                icon={t.icon}
                label={t.label}
                gradient
                onPress={() => (onAddStopCategory ? onAddStopCategory(t.key) : onAddStop())}
                accessibilityLabel={`Add a stop: ${t.label} along your route`}
                testID={`eta-sheet-add-${t.key}`}
              />
            ))}
            <DriveTile kind="search" icon="search" label="Search" gradient onPress={onAddStop} accessibilityLabel="Add a stop: search along your route" testID="eta-sheet-add-stop" />
          </View>
        </View>

        <View style={styles.card}>
          <OptionRow kind="share" icon="share" label="Send ETA" subtitle="Send a live arrival-time link" onPress={onShareDrive} testID="eta-sheet-share" last={!onEndSuggestedRoute} />
          {onEndSuggestedRoute ? (
            <OptionRow kind="routes" icon="return-up-back" label="Back to your original route" subtitle="End the faster route you switched to" onPress={onEndSuggestedRoute} testID="eta-sheet-end-suggested" last />
          ) : null}
        </View>

        {stops ? <StopsList section={stops} unit={distanceUnit} /> : null}

        <Text style={styles.sectionLabel}>On your route</Text>
        {ahead ? <AheadList rows={ahead} unit={distanceUnit} onPress={onAheadPress} /> : <RouteEventsBar events={events} unit={distanceUnit} />}

        {parking ? <ParkingList section={parking} unit={distanceUnit} /> : null}

        {/* Fix pass 9 §9: the turns ahead, folded away until asked for. */}
        {directions && directions.rows.length > 0 ? (
          <DirectionsSection rows={directions.rows} current={directions.current} unit={distanceUnit} open={directionsOpen} onToggle={() => setDirectionsOpen((o) => !o)} onAll={onOpenDirections} />
        ) : null}

        <Text style={styles.sectionLabel}>Find the best time to leave</Text>
        <LeaveTimesChart state={leave} onRetry={fetchLeaveTimes} />
        <Button variant="ghost" label="Show more" inline onPress={onShowMoreTimes} accessibilityLabel="Show more leave times in Plan a drive" testID="eta-sheet-more" />

        <View style={styles.actions}>
          <Button variant="destructiveConfirm" label="Stop" size="large" onPress={onEndNavigation} accessibilityLabel="Stop navigation" style={styles.actionBtn} testID="eta-sheet-stop" />
          <Button variant="primary" label="Continue" size="large" onPress={onClose} accessibilityLabel="Continue driving" style={styles.actionBtn} testID="eta-sheet-go" />
        </View>
      </BottomSheetScrollView>
      </SurfaceScheme>
    </MapSheet>
  );
});

/** Waze-match 4 §8: the "Add a stop" icons, in order (then Search). */
export const ADD_STOP_TILES: { key: AlongCategory & DriveTileKind; icon: IconName; label: string }[] = [
  { key: "parking", icon: "parking", label: "Parking" },
  { key: "fuel", icon: "gas-station", label: "Fuel" },
  { key: "food", icon: "restaurant", label: "Food" },
  { key: "hotels", icon: "bed", label: "Hotels" },
  { key: "coffee", icon: "coffee", label: "Coffee" },
  { key: "ev", icon: "flash", label: "EV" },
];

/**
 * The progress line: the start arrow, the destination pin, you on it, and the real reports and
 * closures ahead at their places (nav/tripProgress.ts). "No events on route" when there are none.
 */
function ProgressLine({ progress, ahead, events }: { progress: { travelledM: number; remainingM: number } | null; ahead: AheadRow[] | null; events: RouteEvent[] }) {
  const items = ahead
    ? ahead.map((a) => ({ key: a.key, kind: a.kind as string, aheadM: a.aheadM }))
    : events.map((e) => ({ key: e.id, kind: e.kind === "incident" ? "closure" : "hazard", aheadM: e.alongMeters }));
  const p = tripProgress(progress?.travelledM ?? 0, progress?.remainingM ?? 0, items);
  const pct = (f: number) => `${Math.max(0, Math.min(100, f * 100))}%` as const;
  return (
    <View style={styles.progressWrap} testID="eta-sheet-progress">
      <View style={styles.progressRow}>
        <Icon name="navigate" size={18} color={colors.accent} />
        <View style={styles.progressTrack}>
          <View style={[styles.progressDone, { width: pct(p.position) }]} />
          {p.marks.map((m) => {
            const c = AHEAD_COLOURS[m.kind as AheadKind] ?? AHEAD_COLOURS.roadFeature;
            return (
              <View key={m.key} style={[styles.progressMark, { left: pct(m.fraction), backgroundColor: c.fill }]} testID={`eta-sheet-progress-mark-${m.key}`}>
                {AHEAD_COLOURS[m.kind as AheadKind] ? <AheadGlyph kind={m.kind as AheadKind} size={12} color={c.glyph} /> : null}
              </View>
            );
          })}
          <View style={[styles.progressYou, { left: pct(p.position) }]} testID="eta-sheet-progress-you" />
        </View>
        <Icon name="location" size={20} color={colors.danger} />
      </View>
      {p.marks.length === 0 ? (
        <Text style={styles.quiet} testID="eta-sheet-progress-none">
          No events on route
        </Text>
      ) : null}
    </View>
  );
}

/** How many turns the folded-open section lists before "All directions". */
export const DIRECTIONS_PREVIEW = 5;

function DirectionsSection({
  rows,
  current,
  unit,
  open,
  onToggle,
  onAll,
}: {
  rows: DirectionsRow[];
  current: number;
  unit: DistanceUnit;
  open: boolean;
  onToggle: () => void;
  onAll?: () => void;
}) {
  const ahead = rows.slice(current, current + DIRECTIONS_PREVIEW);
  const next = rows[current];
  return (
    <View style={styles.card} testID="eta-sheet-directions">
      <Pressable onPress={onToggle} style={styles.directionsHeader} accessibilityRole="button" accessibilityState={{ expanded: open }} testID="eta-sheet-directions-toggle">
        <View style={{ flex: 1 }}>
          <Text style={styles.toName}>Directions</Text>
          {next ? (
            <Text style={styles.toSub} numberOfLines={1}>
              {`Next: ${next.street}${next.meters > 0 ? ` in ${formatDistance(next.meters, unit)}` : ""}`}
            </Text>
          ) : null}
        </View>
        <Icon name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.textMuted} />
      </Pressable>
      {open ? (
        <>
          {ahead.map((r) => (
            <View key={r.key} style={styles.directionsRow} testID={`eta-sheet-direction-${r.key}`}>
              <Text style={styles.directionsDist}>{r.meters > 0 ? formatDistance(r.meters, unit) : ""}</Text>
              <Text style={[styles.toName, { flex: 1 }]} numberOfLines={1}>
                {r.street}
              </Text>
            </View>
          ))}
          {onAll ? <Button variant="ghost" label="All directions" inline onPress={onAll} testID="eta-sheet-all-directions" /> : null}
        </>
      ) : null}
    </View>
  );
}

function StopsList({ section, unit }: { section: StopsSection; unit: DistanceUnit }) {
  return (
    <View testID="eta-sheet-stops">
      <Text style={styles.sectionLabel}>Stops</Text>
      {section.rows.map((r) => {
        const when = r.etaSeconds != null ? ` · in ${formatDurationText(Math.max(60, r.etaSeconds))}` : "";
        return (
          <View key={r.id} style={styles.aheadRow} testID={`eta-sheet-stop-${r.number}`}>
            <View style={styles.aheadText}>
              <Text style={styles.eventLabel} numberOfLines={1}>{`Stop ${r.number} · ${r.name}`}</Text>
              <Text style={styles.quiet} numberOfLines={1}>{`${formatDistance(r.aheadM, unit)}${when}`}</Text>
            </View>
            <Button variant="ghost" icon="chevron-up" onPress={() => section.onMove(r.id, -1)} disabled={r.first} accessibilityLabel={`Move ${r.name} earlier`} testID={`eta-sheet-stop-up-${r.number}`} />
            <Button variant="ghost" icon="chevron-down" onPress={() => section.onMove(r.id, 1)} disabled={r.last} accessibilityLabel={`Move ${r.name} later`} testID={`eta-sheet-stop-down-${r.number}`} />
            <Button variant="ghost" icon="close" onPress={() => section.onRemove(r.id)} accessibilityLabel={`Remove ${r.name}`} testID={`eta-sheet-stop-remove-${r.number}`} />
          </View>
        );
      })}
    </View>
  );
}

function ParkingList({ section, unit }: { section: ParkingSection; unit: DistanceUnit }) {
  return (
    <View testID="eta-sheet-parking">
      <Text style={styles.sectionLabel}>{`Parking near ${section.near}`}</Text>
      {section.state === "loading" ? (
        <Text style={styles.quiet} testID="eta-sheet-parking-loading">
          Looking for car parks…
        </Text>
      ) : section.state === "error" ? (
        <View>
          <Text style={styles.quiet} testID="eta-sheet-parking-error">{`Couldn't find car parks: ${section.message}`}</Text>
          <Button variant="ghost" label="Try again" inline onPress={section.onRetry} testID="eta-sheet-parking-retry" />
        </View>
      ) : section.offers.length === 0 ? (
        <Text style={styles.quiet} testID="eta-sheet-parking-none">
          No car parks mapped near there
        </Text>
      ) : (
        section.offers.map((o) => (
          <View key={o.placeId} style={styles.aheadRow}>
            <View style={styles.aheadText}>
              <Text style={styles.eventLabel} numberOfLines={1}>
                {o.name}
              </Text>
              <Text style={styles.quiet} numberOfLines={1}>{`${formatDistance(o.toDestinationM, unit)} from ${section.near}`}</Text>
            </View>
            <Button variant="secondary" label="Go" inline onPress={() => section.onGo(o.placeId)} accessibilityLabel={`Drive to ${o.name}, then walk`} testID={`eta-sheet-parking-go-${o.placeId}`} />
          </View>
        ))
      )}
    </View>
  );
}

function AheadList({ rows, unit, onPress }: { rows: AheadRow[]; unit: DistanceUnit; onPress?: (key: string) => void }) {
  if (rows.length === 0) {
    return (
      <Text style={styles.quiet} testID="eta-sheet-no-ahead">
        Nothing reported on your route
      </Text>
    );
  }
  return (
    <View testID="eta-sheet-ahead">
      {rows.map((r) => {
        const c = AHEAD_COLOURS[r.kind] ?? AHEAD_COLOURS.roadFeature;
        const when = r.etaSeconds != null ? ` · in ${formatDurationText(Math.max(60, r.etaSeconds))}` : "";
        return (
          <Pressable
            key={r.key}
            onPress={onPress ? () => onPress(r.key) : undefined}
            disabled={!onPress}
            accessibilityRole="button"
            accessibilityLabel={`${r.title}${r.road ? ` on ${r.road}` : ""}, ${formatDistance(r.aheadM, unit)}${when}. Show on the map`}
            style={styles.aheadRow}
            testID={`eta-sheet-ahead-${r.key}`}
          >
            <View style={[styles.aheadIcon, { backgroundColor: c.fill }]}>
              <AheadGlyph kind={r.kind} size={20} color={c.glyph} />
            </View>
            <View style={styles.aheadText}>
              <Text style={styles.eventLabel} numberOfLines={1}>
                {r.title}
              </Text>
              {r.road ? (
                <Text style={styles.quiet} numberOfLines={1}>
                  {r.road}
                </Text>
              ) : null}
            </View>
            <Text style={styles.eventDist}>{`${formatDistance(r.aheadM, unit)}${when}`}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function RouteEventsBar({ events, unit }: { events: RouteEvent[]; unit: DistanceUnit }) {
  if (events.length === 0) {
    return (
      <Text style={styles.quiet} testID="eta-sheet-no-events">
        Nothing reported on the road ahead
      </Text>
    );
  }
  return (
    <View testID="eta-sheet-events">
      <View style={styles.track}>
        {events.map((e) => (
          <View
            key={e.id}
            style={[styles.trackDot, { left: `${Math.min(97, e.fraction * 100)}%`, backgroundColor: e.kind === "incident" ? colors.danger : colors.warning }]}
          />
        ))}
      </View>
      {events.slice(0, 4).map((e) => (
        <View key={e.id} style={styles.eventRow} accessible accessibilityLabel={`${e.label} in ${formatDistance(e.alongMeters, unit)}`}>
          <View style={[styles.eventDot, { backgroundColor: e.kind === "incident" ? colors.danger : colors.warning }]} />
          <Text style={styles.eventLabel} numberOfLines={1}>
            {e.label}
          </Text>
          <Text style={styles.eventDist}>{formatDistance(e.alongMeters, unit)}</Text>
        </View>
      ))}
      {events.length > 4 ? <Text style={styles.quiet}>and {events.length - 4} more ahead</Text> : null}
    </View>
  );
}

const CHART_HEIGHT = 72;
const BAR_WIDTH = 24;

function LeaveTimesChart({ state, onRetry }: { state: LeaveState; onRetry: () => void }) {
  if (state.status === "idle" || state.status === "loading") {
    return (
      <View style={styles.chart} testID="eta-sheet-leave-loading" accessibilityLabel="Loading drive times">
        {Array.from({ length: 6 }, (_, i) => (
          <View key={i} style={styles.chartCol}>
            <View style={[styles.bar, styles.skeleton, { height: CHART_HEIGHT * 0.5 }]} />
            <View style={[styles.skeleton, styles.skeletonLabel]} />
          </View>
        ))}
      </View>
    );
  }
  if (state.status === "failed") {
    return (
      <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel={`${LEAVE_ERROR_TEXT} (${state.reason})`} testID="eta-sheet-leave-error">
        <Text style={styles.errorText}>{LEAVE_ERROR_TEXT}</Text>
      </Pressable>
    );
  }
  const bars = leaveChartBars(state.predictions, CHART_HEIGHT, formatArrivalClock);
  return (
    <View testID="eta-sheet-leave">
      <View style={styles.chart}>
        {bars.map((b) => (
          <View
            key={b.departMs}
            style={styles.chartCol}
            accessible
            accessibilityLabel={b.minutes == null ? `Leave ${b.label}: no prediction` : `Leave ${b.label}: ${b.minutes} min${b.best ? ", best" : ""}`}
            testID={b.best ? "eta-sheet-leave-best" : undefined}
          >
            {b.best ? (
              <View style={styles.bestTag} testID="eta-sheet-best-tag">
                <Text style={styles.bestTagText}>Best</Text>
              </View>
            ) : null}
            {b.minutes != null ? <Text style={styles.chartValue}>{b.minutes}</Text> : null}
            <View style={[styles.bar, b.minutes == null ? styles.barMissing : { backgroundColor: b.tone === "slow" ? colors.chartSlow : b.tone === "typical" ? colors.chartTypical : colors.chartFast }, { height: b.height }, b.best && styles.barBest]} />
            <Text style={[styles.chartLabel, b.best && styles.chartLabelBest]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {b.label}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.quiet}>Minutes of driving if you leave then. Predictions from Google traffic data.</Text>
    </View>
  );
}

type RowKind = "routes" | "share" | "addStop" | "report" | "sound" | "map" | "dashcam" | "avoid" | "help";
const ROW_TILE: Record<RowKind, DriveTileKind> = {
  routes: "map",
  share: "share",
  addStop: "addStop",
  report: "report",
  sound: "sound",
  map: "map",
  dashcam: "dashcam",
  avoid: "avoid",
  help: "help",
};

function OptionRow({
  kind,
  icon,
  label,
  subtitle,
  value,
  onPress,
  testID,
  last,
}: {
  kind: RowKind;
  icon: IconName;
  label: string;
  subtitle?: string;
  value?: string;
  onPress: () => void;
  testID?: string;
  last?: boolean;
}) {
  const tile = DRIVE_TILE[ROW_TILE[kind]];
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.rowPressed]}
      accessibilityRole="button"
      accessibilityLabel={[label, value, subtitle].filter(Boolean).join(". ")}
      testID={testID}
    >
      <View style={[styles.rowDisc, { backgroundColor: tile.fill }]}>
        <Icon name={icon} size={18} color={tile.glyph} />
      </View>
      <View style={styles.rowTextWrap}>
        <Text style={styles.rowLabel} numberOfLines={1}>
          {label}
        </Text>
        {subtitle ? (
          <Text style={styles.rowSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
      <Icon name="chevron-forward" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  directionsHeader: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: spacing.sm },
  directionsRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 36 },
  directionsDist: { width: 64, color: colors.textMuted, fontSize: 13, fontWeight: "700" },
  aheadRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 52 },
  aheadIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  aheadText: { flex: 1, minWidth: 0 },
  // Dark while driving, like the bottom bar it opens from (the sheet's own background isn't a
  // Surface view, so it's set here; everything inside follows SurfaceScheme dark).
  sheetBackground: { backgroundColor: SURFACES.dark.sheet, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  handleIndicator: { backgroundColor: SURFACES.dark.textFaint, width: 40 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56 },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  rowPressed: { opacity: 0.6 },
  rowDisc: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  rowTextWrap: { flex: 1 },
  rowLabel: { fontSize: 16, fontWeight: "600", color: colors.text },
  rowSubtitle: { fontSize: 13, color: colors.textMuted, marginTop: 1 },
  rowValue: { fontSize: 15, color: colors.textMuted },
  container: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  headerText: { flex: 1, alignItems: "center" },
  arrival: { fontSize: 30, fontWeight: "800", color: colors.text },
  etaLine: { fontSize: 15, color: colors.textMuted, marginTop: 2 },
  card: { backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  toRow: { flexDirection: "row", alignItems: "center", minHeight: 44, gap: spacing.md },
  toLabel: { width: 32, fontSize: 13, fontWeight: "700", color: colors.textMuted },
  toText: { flex: 1 },
  toName: { fontSize: 16, fontWeight: "700", color: colors.text },
  toSub: { fontSize: 13, color: colors.textMuted },
  // Sentence case, as written ("On your route", "Find the best time to leave").
  sectionLabel: { fontSize: 15, fontWeight: "700", color: colors.textMuted, marginTop: spacing.sm },
  quiet: { fontSize: 13, color: colors.textMuted, marginTop: 4 },
  errorText: { fontSize: 14, color: colors.danger, paddingVertical: spacing.sm },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.routePurple, marginVertical: spacing.sm, justifyContent: "center" },
  trackDot: { position: "absolute", width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.surface, marginLeft: -7 },
  eventRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32 },
  eventDot: { width: 10, height: 10, borderRadius: 5 },
  eventLabel: { flex: 1, fontSize: 15, color: colors.text },
  eventDist: { fontSize: 15, fontWeight: "700", color: colors.text },
  chart: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", height: CHART_HEIGHT + 64, gap: 6 },
  // Every column and every bar the same width.
  chartCol: { flex: 1, flexBasis: 0, alignItems: "center", justifyContent: "flex-end" },
  bar: { width: BAR_WIDTH, borderRadius: 6 },
  barBest: { borderWidth: 2, borderColor: colors.goodText },
  bestTag: { backgroundColor: colors.goodText, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1, marginBottom: 3 },
  bestTagText: { fontSize: 11, fontWeight: "800", color: "#FFFFFF" },
  barMissing: { backgroundColor: colors.border },
  skeleton: { backgroundColor: colors.surfaceMuted },
  skeletonLabel: { width: 32, height: 10, borderRadius: 4, marginTop: 6 },
  chartValue: { fontSize: 12, fontWeight: "700", color: colors.text, marginBottom: 2 },
  chartLabel: { fontSize: 12, color: colors.textMuted, marginTop: 4 },
  chartLabelBest: { color: colors.goodText, fontWeight: "700" },
  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.md },
  destination: { gap: 2, marginTop: spacing.xs },
  toLine: { fontSize: 13, color: colors.textMuted },
  viaLine: { fontSize: 17, fontWeight: "800", color: colors.text },
  cardTitle: { fontSize: 15, fontWeight: "700", color: colors.text, marginTop: spacing.sm },
  stopTiles: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.md, paddingVertical: spacing.sm },
  progressWrap: { marginTop: spacing.sm },
  progressRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 32 },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.routePurple, justifyContent: "center" },
  progressDone: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.35)" },
  progressMark: { position: "absolute", width: 20, height: 20, marginLeft: -10, borderRadius: 10, borderWidth: 2, borderColor: SURFACES.dark.sheet, alignItems: "center", justifyContent: "center" },
  progressYou: { position: "absolute", width: 16, height: 16, marginLeft: -8, borderRadius: 8, backgroundColor: "#1EC8B4", borderWidth: 3, borderColor: "#FFFFFF" },
  actionBtn: { flex: 1 },
});
