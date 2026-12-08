import { AreaHighlightLayer, type AreaHighlight } from "@/map-v2/layers/AreaHighlightLayer";
import type { HeadingTurret } from "@/nav/headingTurret";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/AppText";
import { RouteTimeBubble } from "@/components/RouteSelection";
import { RoundaboutIcon } from "@/components/icons/RoundaboutIcon";
import { markerAnchorFor, type BlockerPoint, type BubbleSide } from "@/map/bubbleLayout";
import type { TurnArrow } from "@/nav/turnArrow";
import { RouteLine } from "@/map-v2/layers/RouteLine";
import { loadMapbox } from "@/map-v2/mapbox";
import { PinLayer } from "@/map-v2/layers/PinLayer";
import { MarkerPin } from "@/map-v2/layers/MarkerPin";
import { SchoolZoneLayer, type SchoolZoneDrawing } from "@/map-v2/layers/SchoolZoneLayer";
import { MapIcons, type IconExtras } from "@/map-v2/layers/MapIcons";
import { UserArrow } from "@/map-v2/layers/UserArrow";
import { PresenceLayerV2, presenceIconName } from "@/map-v2/layers/PresenceLayerV2";
import { type LatLng } from "@/map-v2/geo";
import { iconsUsed, splitPinsByLayer, type MapPin } from "@/map-v2/pins";
import { BADGE_CATEGORIES, badgeIconName } from "@/map/poiBadges";
import type { PresenceDoc } from "@/services/presence";
import type { MapMarkerStyleKey } from "@/utils/mapMarkerStyles";
import { colors, radius, shadow, spacing } from "@/theme/tokens";
import { AHEAD_COLOURS, GREEN, LAVENDER, PURPLE_BRIGHT, TRAFFIC } from "@/theme/colors";
import { CALLOUT_TAIL, calloutAnchor, type CalloutSide } from "@/nav/turnCallout";

// Everything drawn on the Mapbox map, from plain data the map screen already works out: the
// route being driven (travelled part faded, turn callouts, the turn arrow), route choices
// (purple/lavender lines, traffic, time bubbles, start and finish), the driver, other drivers,
// and every icon pin. MapScreen owns the state and the handlers; this only draws.

const DEFAULT_ROUTE_PURPLE = colors.routePurple;
const DEFAULT_ROUTE_PURPLE_CASING = colors.routePurpleCasing;
/** The live route is wider than in the preview so it reads at a glance while driving. */
export const NAV_ROUTE_WIDTH = 11;
const DEFAULT_ROUTE_ALT = colors.routeAlt;
// Traffic on a route: slow amber, heavy red (free-flowing stretches aren't coloured). A faster
// route on offer is "good" green.
const TRAFFIC_SLOW = TRAFFIC.slow;
const TRAFFIC_JAM = TRAFFIC.heavy;
const SUGGESTION_GREEN = GREEN;

export interface RouteSelectionDrawing {
  drawn: { index: number; line: LatLng[] }[];
  selectedIndex: number;
  selectedLine: LatLng[] | null;
  trafficStretches: { coordinates: LatLng[]; speed: "SLOW" | "TRAFFIC_JAM" }[];
  bubbles: { index: number; coordinate: LatLng; timeText: string; tag: string | null; selected: boolean; key: string; side: BubbleSide; compact: boolean }[];
  /** Waze-match 4 §4: the bubbles' footprints, so the map hides shields / labels under them. */
  blockers?: BlockerPoint[];
  start: LatLng | null;
  destination: LatLng | null;
  onSelect: (index: number) => void;
}

export interface UserDrawing {
  coordinate: LatLng;
  /** null = no heading yet (the arrow keeps its last direction). */
  heading: number | null;
  accuracyMeters: number | null;
  deviceHeading: number | null;
  navigating: boolean;
  markerStyle: MapMarkerStyleKey;
  ghost: boolean;
  /** The fix's own timestamp (orders fixes for the arrow's easing). */
  fixTimeMs?: number;
  /** Off a drive: the heading turret (startup §4) turns the arrow. */
  turret?: HeadingTurret | null;
}

interface Props {
  /** The route colours of the current style (map styles add-on: brighter on dark and satellite). */
  routeColours?: { route: string; routeCasing: string; routeAlt: string };
  /** The full route being driven (for the faded travelled part) and what's left of it. */
  navRoute: LatLng[] | null;
  remaining: LatLng[];
  /** Waze-match 4 §7: the white arrow on the road at the next turn (nav/turnArrow.ts). */
  turnArrow?: TurnArrow | null;
  onRoutePress?: () => void;
  /** `roundabout`: our roundabout picture beside the street (fix pass 5 §6). */
  turnCallouts: { key: string; coordinate: LatLng; text: string; side?: CalloutSide; roundabout?: { exit: number | null; angle: number; drivingSide: "left" | "right" } | null }[];
  /** The next turn point, for the arrow drawn on the route. */
  nextTurn: LatLng | null;
  stopPreview: LatLng[] | null;
  trafficSuggestion: { line: LatLng[]; etaText: string; labelPoint: LatLng | null } | null;
  user: UserDrawing | null;
  presences: PresenceDoc[];
  presenceCellSize: number;
  onSelectPresence: (p: PresenceDoc) => void;
  onPresenceCluster: (lat: number, lng: number) => void;
  selection: RouteSelectionDrawing | null;
  /** While driving, the Routes button's other ways there: line, "+2 min" bubble, tap to switch. */
  navAlternatives?: { key: string; line: LatLng[]; label: string; onPress: () => void }[];
  /** The destination while navigating. */
  arrival: LatLng | null;
  /**
   * Waze-match 4 §6: the place page's red pin, exactly on the address. A view marker like the
   * route bubbles (the simulator proof showed the symbol-layer version never appeared).
   */
  placePin?: LatLng | null;
  pins: MapPin[];
  onPinPress: (pinId: string) => void;
  selectedComment: { coordinate: LatLng; text: string } | null;
  /** During the approach view: the road through the manoeuvre, the road taken, and the label. */
  manoeuvre?: { through: LatLng[]; exitSide: LatLng[]; callout: { coordinate: LatLng; text: string } | null } | null;
  /** While driving: live traffic on the route still ahead (slow amber, stopped red, over its length). */
  navTraffic?: { coordinates: LatLng[]; speed: "SLOW" | "TRAFFIC_JAM" }[];
  /** Closed stretches on the route (nav/closures.ts), drawn in the closure colour over it. */
  closedStretches?: LatLng[][];
  /** Official school zones nearby (Settings > Road features > School zones > Show on map). */
  schoolZones?: SchoolZoneDrawing[];
  /** Fix pass 9 §4: a picked suburb, drawn as its area. */
  areaHighlight?: AreaHighlight | null;
}

const FIXED_ICONS = [
  "blank",
  "bubble-blocker",
  "turn-arrow-head",
  // The brand & popular-place badges the base style draws (map/poiBadges.ts).
  ...BADGE_CATEGORIES.map(badgeIconName),
  "flag",
  "start",
  "alert-cluster",
  "traffic-light-cluster",
  "speed-camera-cluster",
  "fuel-cluster",
  "restaurant-cluster",
  "hotel-cluster",
  "presence-cluster",
];

export function MapboxLayers(props: Props) {
  const ROUTE_PURPLE = props.routeColours?.route ?? DEFAULT_ROUTE_PURPLE;
  const ROUTE_PURPLE_CASING = props.routeColours?.routeCasing ?? DEFAULT_ROUTE_PURPLE_CASING;
  const ROUTE_ALT = props.routeColours?.routeAlt ?? DEFAULT_ROUTE_ALT;
  const { user, selection } = props;
  // The default is our bundled arrow (UserArrow); a chosen vehicle badge is drawn by MapIcons.
  const markerIcon = user && user.markerStyle !== "default" ? `car-arrow:${user.markerStyle}` : null;

  const iconNames = useMemo(
    () => Array.from(new Set([...FIXED_ICONS, ...(markerIcon ? [markerIcon] : []), ...iconsUsed(props.pins), ...props.presences.map(presenceIconName)])),
    [markerIcon, props.pins, props.presences]
  );
  const extras = useMemo<IconExtras>(
    () => ({
      trackyLooks: Object.fromEntries(props.presences.map((p) => [p.uid, { customization: p.look, mood: p.mood }])),
    }),
    [props.presences]
  );


  const start = selection?.start ?? null;
  const finish = selection?.destination ?? null;
  const arrival = props.arrival;
  const pinLayers = useMemo(() => splitPinsByLayer(props.pins), [props.pins]);
  const destinationPins = useMemo<MapPin[]>(() => {
    const out: MapPin[] = [];
    if (start) out.push({ id: "route-start", coordinate: start, icon: "start", priority: 50 });
    if (finish) out.push({ id: "route-flag", coordinate: finish, icon: "flag", anchor: "bottom", priority: 51 });
    if (arrival) out.push({ id: "arrival-flag", coordinate: arrival, icon: "flag", anchor: "bottom", priority: 51 });
    return out;
  }, [start, finish, arrival]);

  return (
    <>
      <MapIcons names={iconNames} extras={extras} />

      {/* Navigation: ONE purple line with one dark casing, from the arrow onwards (the part
          already driven isn't drawn; it used to sit under the white-cased line ahead and look
          doubled). Wider than in the preview. */}
      {(props.navAlternatives ?? []).map((a) => (
        <RouteLine key={a.key} id={`nav-${a.key}`} coordinates={a.line} color={ROUTE_ALT} width={7} hitbox={44} onPress={a.onPress} />
      ))}
      {props.remaining.length > 1 && (
        <RouteLine
          id="nav-route"
          coordinates={props.remaining}
          color={ROUTE_PURPLE}
          width={NAV_ROUTE_WIDTH}
          casingColor={ROUTE_PURPLE_CASING}
          casingWidth={NAV_ROUTE_WIDTH + 4}
          onPress={props.onRoutePress}
        />
      )}
      {props.remaining.length > 1 && props.turnArrow ? <TurnArrowLayer arrow={props.turnArrow} /> : null}
      {props.remaining.length > 1 &&
        (props.navTraffic ?? []).map((t, i) =>
          t.coordinates.length > 1 ? (
            <RouteLine
              key={`nav-traffic-${i}`}
              id={`nav-traffic-${i}`}
              coordinates={t.coordinates}
              color={t.speed === "TRAFFIC_JAM" ? TRAFFIC_JAM : TRAFFIC_SLOW}
              width={NAV_ROUTE_WIDTH - 3}
              cap="butt"
              aboveLayerID="nav-route-line"
            />
          ) : null
        )}
      {props.remaining.length > 1 &&
        (props.closedStretches ?? []).map((line, i) =>
          line.length > 1 ? (
            <RouteLine key={`nav-closed-${i}`} id={`nav-closed-${i}`} coordinates={line} color={AHEAD_COLOURS.closure.fill} width={NAV_ROUTE_WIDTH} casingColor="#FFFFFF" casingWidth={NAV_ROUTE_WIDTH + 4} aboveLayerID="nav-route-line" />
          ) : null
        )}
      {/* Fix pass 7 §4: no white turn-arrow stripe on the route any more -- one solid purple line
          with one darker casing. The turn is shown by the callout and the instruction bar. */}
      {props.schoolZones && props.schoolZones.length > 0 && <SchoolZoneLayer zones={props.schoolZones} />}
      <AreaHighlightLayer area={props.areaHighlight ?? null} />
      {/* Approach view: a soft glow on the road being taken, and the route through the split
          wider and brighter on top of the normal route. */}
      {props.manoeuvre && props.manoeuvre.exitSide.length > 1 && (
        <RouteLine id="manoeuvre-glow" coordinates={props.manoeuvre.exitSide} color={LAVENDER} width={26} opacity={0.4} />
      )}
      {props.manoeuvre && props.manoeuvre.through.length > 1 && (
        <RouteLine
          id="manoeuvre-through"
          coordinates={props.manoeuvre.through}
          color={PURPLE_BRIGHT}
          width={12}
          casingColor={ROUTE_PURPLE_CASING}
          casingWidth={16}
          aboveLayerID="nav-route-line"
        />
      )}
      {props.stopPreview && <RouteLine id="stop-preview" coordinates={props.stopPreview} color={SUGGESTION_GREEN} width={7} />}
      {props.trafficSuggestion && (
        <RouteLine id="traffic-suggestion" coordinates={props.trafficSuggestion.line} color={SUGGESTION_GREEN} width={7} />
      )}

      {/* Route choices: alternatives lavender and tappable, the selected one purple on top of
          them with its slow and jammed stretches over it. */}
      {selection?.drawn
        .filter((d) => d.index !== selection.selectedIndex)
        .map((d) => (
          <RouteLine key={`alt-${d.index}`} id={`route-alt-${d.index}`} coordinates={d.line} color={ROUTE_ALT} width={6} hitbox={44} onPress={() => selection.onSelect(d.index)} />
        ))}
      {selection?.selectedLine && (
        <RouteLine id="route-selected" coordinates={selection.selectedLine} color={ROUTE_PURPLE} width={8} casingColor={ROUTE_PURPLE_CASING} casingWidth={12} />
      )}
      {selection?.trafficStretches.map((s, i) => (
        <RouteLine
          key={`traffic-${i}`}
          id={`route-traffic-${i}`}
          coordinates={s.coordinates}
          color={s.speed === "TRAFFIC_JAM" ? TRAFFIC_JAM : TRAFFIC_SLOW}
          width={8}
          cap="butt"
          aboveLayerID="route-selected-line"
        />
      ))}

      <PinLayer id="pins" pins={pinLayers.base} onPress={props.onPinPress} />
      <PinLayer id="route-ends" pins={destinationPins} />
      <PresenceLayerV2
        presences={props.presences}
        cellSizeDegrees={props.presenceCellSize}
        onSelect={props.onSelectPresence}
        onClusterPress={props.onPresenceCluster}
      />
      {/* Cameras and police above the Trackys, so another driver never hides one. */}
      <PinLayer id="pins-top" pins={pinLayers.top} onPress={props.onPinPress} />

      {user && (
        <UserArrow coordinate={user.coordinate} heading={user.heading} accuracyMeters={user.accuracyMeters} markerIcon={markerIcon} fixTimeMs={user.fixTimeMs} turret={user.turret} />
      )}

      {/* The few things that are text: callouts, bubbles, a report's comment. */}
      {/* Street callouts beside the turn, on its outside, with a tail to the corner
          (nav/turnCallout.ts); POI labels are hidden while one shows so they never collide. */}
      {props.turnCallouts.length > 0 ? <HidePoiLabels /> : null}
      {props.turnCallouts.map((c) => {
        const side = c.side ?? "right";
        const tail = <View style={[styles.calloutTail, side === "left" ? styles.calloutTailRight : styles.calloutTailLeft]} />;
        return (
          <MarkerPin key={c.key} coordinate={c.coordinate} anchor={calloutAnchor(side)}>
            <View style={styles.calloutRow} testID={`turn-callout-${side}`}>
              {side === "right" ? tail : null}
              <View style={[styles.turnCallout, c.roundabout ? styles.turnCalloutWithIcon : null]}>
                {c.roundabout ? <RoundaboutIcon size={22} color="#FFFFFF" dim="rgba(255,255,255,0.4)" exit={c.roundabout.exit} angle={c.roundabout.angle} drivingSide={c.roundabout.drivingSide} /> : null}
                <Text style={styles.turnCalloutText} numberOfLines={1}>
                  {c.text}
                </Text>
              </View>
              {side === "left" ? tail : null}
            </View>
          </MarkerPin>
        );
      })}
      {(props.navAlternatives ?? []).map((a) => {
        const at = a.line[Math.floor(a.line.length / 2)];
        return at ? (
          <MarkerPin key={`nav-alt-bubble-${a.key}`} coordinate={at} anchor={{ x: 0.5, y: 1 }} onPress={a.onPress}>
            <RouteTimeBubble timeText={a.label} tag={null} selected={false} />
          </MarkerPin>
        ) : null;
      })}
      {selection?.bubbles.map((b) => (
        <MarkerPin key={`bubble-${b.key}-${b.selected ? "on" : "off"}-${b.side}`} coordinate={b.coordinate} anchor={markerAnchorFor(b.side)} onPress={() => selection.onSelect(b.index)}>
          <RouteTimeBubble timeText={b.timeText} tag={b.tag} selected={b.selected} side={b.side} compact={b.compact} />
        </MarkerPin>
      ))}
      {props.trafficSuggestion?.labelPoint && (
        <MarkerPin coordinate={props.trafficSuggestion.labelPoint}>
          <View style={styles.suggestionPill}>
            <Text style={styles.suggestionText}>{props.trafficSuggestion.etaText}</Text>
          </View>
        </MarkerPin>
      )}
      {props.manoeuvre?.callout && (
        <MarkerPin coordinate={props.manoeuvre.callout.coordinate} anchor={{ x: 0.5, y: 1.25 }}>
          <View style={styles.manoeuvreCallout} testID="manoeuvre-callout">
            <Text style={styles.manoeuvreCalloutText} numberOfLines={1}>
              {props.manoeuvre.callout.text}
            </Text>
          </View>
        </MarkerPin>
      )}
      {props.selectedComment && (
        <MarkerPin coordinate={props.selectedComment.coordinate} anchor={{ x: 0.5, y: 0 }}>
          <View style={styles.comment}>
            <Text style={styles.commentText} numberOfLines={2}>
              {props.selectedComment.text}
            </Text>
          </View>
        </MarkerPin>
      )}
      {selection?.blockers?.length ? <BubbleBlockerLayer blockers={selection.blockers} /> : null}
      {props.placePin ? (
        <MarkerPin coordinate={props.placePin} anchor={{ x: 0.5, y: 0.5 }}>
          <PlacePagePin />
        </MarkerPin>
      ) : null}
      {/* Fix pass 7 §4: no Tracky at your own position, ever. A spooky Tracky used to be drawn
          beside the arrow in ghost mode -- and ghost is the default visibility, so every new
          driver saw "their own Tracky" next to the arrow. Your visibility shows in the Menu. */}
    </>
  );
}

/**
 * Waze-match 4 §4: invisible squares over each route bubble, on top of every label layer. Always
 * drawn (icon-allow-overlap) but taking their space (no icon-ignore-placement), so Mapbox's own
 * placement hides any shield, suburb or street label that would sit under a bubble.
 */
export const BUBBLE_BLOCKER_LAYER_ID = "route-bubble-blockers";
export const BUBBLE_BLOCKER_STYLE = {
  iconImage: "bubble-blocker",
  iconSize: ["get", "size"],
  iconOffset: ["get", "offset"],
  iconAllowOverlap: true,
  iconIgnorePlacement: false,
  iconOpacity: 0,
  iconPitchAlignment: "viewport",
  iconRotationAlignment: "viewport",
  symbolZOrder: "source",
} as const;

function BubbleBlockerLayer({ blockers }: { blockers: BlockerPoint[] }) {
  const Mapbox = loadMapbox();
  const shape = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: blockers.map((b, i) => ({
        type: "Feature" as const,
        id: i,
        geometry: { type: "Point" as const, coordinates: [b.coordinate.longitude, b.coordinate.latitude] },
        properties: { size: b.size, offset: b.offset },
      })),
    }),
    [blockers]
  );
  if (!Mapbox) return null;
  return (
    <Mapbox.ShapeSource id="route-bubble-blockers-src" shape={shape as never}>
      <Mapbox.SymbolLayer id={BUBBLE_BLOCKER_LAYER_ID} style={BUBBLE_BLOCKER_STYLE as never} />
    </Mapbox.ShapeSource>
  );
}

/** Waze-match 4 §6: our red pin, white centre, soft shadow; centred on the address point. */
export function PlacePagePin() {
  return (
    <View style={styles.placePinBox} testID="place-page-pin" pointerEvents="none">
      <View style={styles.placePin}>
        <View style={styles.placePinDot} />
      </View>
    </View>
  );
}

/** Waze-match 4 §7: the turn arrow -- a white shaft (dark edge) over the route, and its head. */
export const TURN_ARROW_STYLE = { shaft: "#FFFFFF", edge: "#2A0F63", width: 7, edgeWidth: 10 } as const;
export const TURN_ARROW_HEAD_STYLE = {
  iconImage: "turn-arrow-head",
  iconRotate: ["get", "bearing"],
  iconRotationAlignment: "map",
  iconPitchAlignment: "map",
  iconAnchor: "bottom",
  iconAllowOverlap: true,
  iconIgnorePlacement: true,
} as const;

function TurnArrowLayer({ arrow }: { arrow: TurnArrow }) {
  const Mapbox = loadMapbox();
  const head = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [{ type: "Feature" as const, id: 0, geometry: { type: "Point" as const, coordinates: [arrow.head.longitude, arrow.head.latitude] }, properties: { bearing: arrow.bearing } }],
    }),
    [arrow]
  );
  if (!Mapbox) return null;
  return (
    <>
      <RouteLine id="turn-arrow" coordinates={arrow.shaft} color={TURN_ARROW_STYLE.shaft} width={TURN_ARROW_STYLE.width} casingColor={TURN_ARROW_STYLE.edge} casingWidth={TURN_ARROW_STYLE.edgeWidth} aboveLayerID="nav-route-line" />
      <Mapbox.ShapeSource id="turn-arrow-head-src" shape={head as never}>
        <Mapbox.SymbolLayer id="turn-arrow-head" style={TURN_ARROW_HEAD_STYLE as never} />
      </Mapbox.ShapeSource>
    </>
  );
}

/** Turns the style's own POI labels off while mounted (rnmapbox `existing` layer override). */
function HidePoiLabels() {
  const Mapbox = loadMapbox();
  if (!Mapbox) return null;
  return <Mapbox.SymbolLayer id="poi-labels" existing style={{ visibility: "none" }} />;
}

const styles = StyleSheet.create({
  // The box is symmetric around the pin, so the marker's centre is the pin's centre.
  placePinBox: { width: 52, height: 52, alignItems: "center", justifyContent: "center" },
  placePin: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#E5342B",
    borderWidth: 3,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    // The app's one soft shadow (theme/tokens).
    ...shadow.medium,
  },
  placePinDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#FFFFFF" },
  turnCallout: {
    maxWidth: 160,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: "#3B0764",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    ...shadow.medium,
  },
  calloutRow: { flexDirection: "row", alignItems: "center" },
  // A small diamond half-hidden under the pill: reads as a tail pointing at the turn.
  calloutTail: { width: CALLOUT_TAIL * 1.4, height: CALLOUT_TAIL * 1.4, backgroundColor: "#3B0764", transform: [{ rotate: "45deg" }] },
  calloutTailLeft: { marginRight: -CALLOUT_TAIL * 0.7 },
  calloutTailRight: { marginLeft: -CALLOUT_TAIL * 0.7 },
  turnCalloutWithIcon: { flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 4 },
  turnCalloutText: { fontSize: 12, fontWeight: "700", color: "#FFFFFF", flexShrink: 1 },
  suggestionPill: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: SUGGESTION_GREEN,
  },
  suggestionText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  comment: {
    marginTop: 4,
    maxWidth: 180,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: "rgba(31,33,37,0.78)",
  },
  commentText: { fontSize: 12, color: "#FFFFFF" },
  manoeuvreCallout: {
    maxWidth: 200,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "#3B0764",
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    ...shadow.medium,
  },
  manoeuvreCalloutText: { fontSize: 16, fontWeight: "700", color: "#FFFFFF" },
});
