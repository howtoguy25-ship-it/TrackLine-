import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { applyMaterials, type SurfaceMaterials } from "@/map-v2/styles/materials";
import { AutoTilt, TILT_SETTLE_MS, tiltWritePolicy } from "@/map/tiltCurve";
import { clampPitch, clampZoom } from "@/map/viewMode";

import { nearestRoadName } from "@/map/roadNameFromMap";
import type { StreetFixInfo } from "@/map/streetMatch";
import { useLatest } from "@/hooks/useLatest";
import { BADGE_CANDIDATE_LAYER_ID, RANKED_BADGE_LAYER_ID, withRankedBadges } from "@/map/poiBadges";
import { candidateFromFeature, rankBadges, rankedBadgeCollection, type BadgeCandidate } from "@/map/poiRanking";
import { cachedPopularity, loadPopularity } from "@/services/poiPopularity";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { CameraStop, MapView as MapboxMapView } from "@rnmapbox/maps";
import { PREVIEW_FIT_MS, PREVIEW_HEADING, PREVIEW_PITCH } from "@/nav/previewCamera";
import { loadMapbox, mapboxUnavailableReason } from "@/map-v2/mapbox";
import { recordMapStyle } from "@/diagnostics/diagnostics";
import { INK, RED_SOFT, RED_TEXT, TRAFFIC, WHITE } from "@/theme/colors";
import { GestureTracker } from "@/map-v2/gestures";
import { LoadingGrid } from "@/map-v2/LoadingGrid";
import {
  BUILDING_EXTRUSION_MIN_PITCH,
  buildingExtrusionPaint,
  ROAD_DRAW_ORDER,
  ROAD_SCALES,
  SATELLITE_LABEL_PALETTE,
  SHIELD_IMAGE,
  SHIELD_PLATES,
  SHIELD_PLATE_COLOURS,
  THEME_PALETTES,
  AU_SUBURB_LAYER_ID,
  AU_SUBURB_MIN_ZOOM,
  auSuburbLabelStyle,
  buildStyle,
  mapboxNameField,
  LABEL_FONT,
  type LabelLanguage,
  type ThemeKey,
} from "@/map-v2/styles/buildStyle";
import trackLineLight from "@/map-v2/styles/trackline-light.json";
import { auSuburbFeatures } from "@/map-v2/auSuburbs";
import trackLineDark from "@/map-v2/styles/trackline-dark.json";
import trackLineSatellite from "@/map-v2/styles/trackline-satellite-streets.json";
import {
  boundsOfPoints,
  boundsOfRegion,
  cameraStopFrom,
  fromPosition,
  toPosition,
  googleZoomFromMapbox,
  regionFromBounds,
  type CameraLike,
  type LatLng,
  type Region,
  mapboxZoomFromGoogle,
} from "@/map-v2/geo";

/** Fix pass 10 §4: after a finger lifts, the app leaves the camera alone this long. */
export const GESTURE_QUIET_MS = 1000;
/** Wall clock for the gesture timing (only ever read from camera events and timers, never in render). */
const clockMs = () => Date.now();

// The app's map, drawn by Mapbox. Everything on it (routes, pins, the car) is a child layer from
// src/map-v2/layers. Its ref offers the same camera calls the map screen has always used --
// animateCamera, animateToRegion, fitToCoordinates, getCamera, with zoom levels on the scale the
// screen was tuned on (see geo.ts MAPBOX_ZOOM_OFFSET) -- so the navigation logic didn't change.

export interface EdgePadding {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MapHandle {
  animateCamera(camera: Partial<CameraLike>, options?: { duration?: number }): void;
  animateToRegion(region: Region, duration?: number): void;
  /** basePadding false: only edgePadding, not the screen's own padding (see fitPadding). */
  fitToCoordinates(coords: LatLng[], options?: { edgePadding?: Partial<EdgePadding>; animated?: boolean; basePadding?: boolean }): void;
  getCamera(): Promise<CameraLike>;
  /** The name of the road drawn under this point (the map's own tiles), or null. */
  /** Fix pass 10 §3: with the fix's heading / speed / accuracy and the street shown now. */
  roadNameAt(coordinate: LatLng, fix?: StreetFixInfo, currentName?: string | null): Promise<string | null>;
}

export interface PoiPress {
  name: string;
  coordinate: LatLng;
}

interface Props {
  theme: ThemeKey;
  /** Settings > Map appearance > Map labels. */
  labelLanguage?: LabelLanguage;
  roadThickness: keyof typeof ROAD_SCALES;
  satellite: boolean;
  /** Fades the base map while routes are being chosen. */
  dimmed: boolean;
  /** M2-D surface materials (worn lane paint, wet roads); null / missing = none (flag off). */
  materials?: SurfaceMaterials | null;
  show3DBuildings: boolean;
  /** A route is drawn (preview or driving): raised buildings get more see-through (§6). */
  routeShown?: boolean;
  showTraffic: boolean;
  /** Space covered by the app's cards and sheets; the camera centres in what's left. */
  padding: EdgePadding;
  initialCenter: LatLng;
  /** On the Google zoom scale (see geo.ts). */
  initialZoom: number;
  /** The lean the map opens at (fix pass 8: the home view opened flat and stayed flat). */
  initialPitch?: number;
  onRegionChangeComplete?: (region: Region, details: { isGesture: boolean }) => void;
  /** Once when the driver starts moving the map by hand. */
  onPanDrag?: () => void;
  onPress?: (coordinate: LatLng) => void;
  /** A tap on a named place drawn on the map itself (shops, parks...). */
  onPoiPress?: (poi: PoiPress) => void;
  onMapReady?: () => void;
  /** The driver's position, for the badges' "nearby" boost. */
  driver?: LatLng | null;
  /** Brand / popular-place badges (owner dashboard can switch them off). Default on. */
  badges?: boolean;
  /**
   * Map look 2: lean the map by zoom (map/tiltCurve.ts) -- live while the driver pinches, eased
   * in when the map comes to rest. Home map only; off while driving, previewing or placing.
   */
  autoTilt?: boolean;
  /** Bump to forget a hand-set tilt (Re-centre). */
  autoTiltResetKey?: number;
  children?: React.ReactNode;
}


/** The one Camera method this file uses (the package doesn't export its ref type). */
interface CameraRef {
  setCamera(stop: CameraStop): void;
}

export function styleFor(theme: ThemeKey, roadThickness: keyof typeof ROAD_SCALES, satellite: boolean, dimmed: boolean, labels: LabelLanguage = "local", locale: string | null = deviceLocale(), materials: SurfaceMaterials | null = null): string {
  const local = labels === "local";
  const labelOpt = local ? undefined : { mode: labels, field: mapboxNameField(locale) };
  // Brand / popular-place badges are ranked and drawn by the app (map/poiRanking.ts), so every
  // style gets the invisible candidate layer in place of the native badge layers.
  // M2-D surface materials (styles/materials.ts) apply last; null (flag off) leaves the style as is.
  const out = (style: unknown) => JSON.stringify(withRankedBadges(applyMaterials(style as { layers: { id: string; type: string }[] }, materials)));
  if (satellite) return out(local ? trackLineSatellite : buildStyle(SATELLITE_LABEL_PALETTE, { satellite: true, labels: labelOpt }));
  const scale = ROAD_SCALES[roadThickness] ?? 1;
  if (local && !dimmed && scale === 1 && (theme === "light" || theme === "normal")) return out(trackLineLight);
  if (local && !dimmed && scale === 1 && theme === "dark") return out(trackLineDark);
  const palette = THEME_PALETTES[theme] ?? SATELLITE_LABEL_PALETTE;
  return out(buildStyle(palette, { roadScale: scale, dimmed, labels: labelOpt }));
}

/** The phone's language ("en-AU"), for "My app language" labels. */
function deviceLocale(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || null;
  } catch {
    return null;
  }
}

export const TrackLineMap = forwardRef<MapHandle, Props>(function TrackLineMap(props, ref) {
  const Mapbox = loadMapbox();
  const mapRef = useRef<MapboxMapView | null>(null);
  const cameraRef = useRef<CameraRef | null>(null);
  const lastCamera = useRef<CameraLike>({ center: props.initialCenter, heading: 0, pitch: props.initialPitch ?? 0, zoom: props.initialZoom });
  const gestures = useRef(new GestureTracker());
  const [raised, setRaised] = useState(false);
  const paddingRef = useLatest(props.padding);
  // Why the map isn't drawing, shown over it instead of a blank grey screen.
  const [loadError, setLoadError] = useState<string | null>(null);
  // Startup §1: the loading grid covers the map until it has drawn its first frame.
  const [firstFrame, setFirstFrame] = useState(false);
  const unavailable = Mapbox ? null : mapboxUnavailableReason() ?? "Map engine failed to start";
  useEffect(() => {
    if (unavailable) {
      recordMapStyle(false, unavailable);
      console.warn(`[map] not shown: ${unavailable}`);
    }
  }, [unavailable]);
  const onMapLoadingError = useCallback((payload?: { error?: string; type?: string }) => {
    const text = mapLoadErrorText(payload);
    if (!text) return;
    console.warn(`[map] loading error (${payload?.type ?? "unknown"}): ${payload?.error ?? ""}`);
    recordMapStyle(false, `${text}${payload?.error ? ` — ${payload.error.slice(0, 120)}` : ""}`);
    setLoadError(text);
  }, []);
  const onStyleLoaded = useCallback(() => {
    recordMapStyle(true);
    setLoadError(null);
  }, []);

  const materialsKey = props.materials ? `${props.materials.tier}|${props.materials.wornMarkings}|${props.materials.wet}` : "off";
  const styleJSON = useMemo(
    () => styleFor(props.theme, props.roadThickness, props.satellite, props.dimmed, props.labelLanguage ?? "local", deviceLocale(), props.materials ?? null),
    // Keyed on the materials' values, not the object, so an unchanged state never reloads the style.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.theme, props.roadThickness, props.satellite, props.dimmed, props.labelLanguage, materialsKey]
  );

  // Fix pass 8 (simulator recording: "Add this stop?" showed an empty street at close zoom): while
  // driving, the screen's padding pushes the arrow low (~370 pt on top plus the bottom bar). A fit
  // that adds its own padding on top of that left ~100 pt for a 50 km route, and Mapbox answered
  // with a nonsense close-up. Fits shown over the drive use only their own padding.
  const fitPadding = (p?: Partial<EdgePadding>) => ({
    paddingTop: p?.top ?? 0,
    paddingRight: p?.right ?? 0,
    paddingBottom: p?.bottom ?? 0,
    paddingLeft: p?.left ?? 0,
  });
  const mapboxPadding = (extra?: Partial<EdgePadding>) => {
    const p = paddingRef.current;
    return {
      paddingTop: p.top + (extra?.top ?? 0),
      paddingRight: p.right + (extra?.right ?? 0),
      paddingBottom: p.bottom + (extra?.bottom ?? 0),
      paddingLeft: p.left + (extra?.left ?? 0),
    };
  };

  useImperativeHandle(ref, () => ({
    animateCamera(camera, options) {
      // Fix pass 8 §3 root cause (long routes not fitting, again): the padding was only the
      // <Camera padding> prop. Every time it changed (route screen opening, the sheet changing
      // height) rnmapbox sent its own 300 ms padding animation, and the app's moves -- sent
      // without padding -- cancelled it or were cancelled by it mid-flight. Mapbox leaves a
      // cancelled animation where it got to: padding half-way, zoom part-way. A short route
      // barely changes zoom, so it looked fine; a 45-150 km fit (zoom ~16 -> ~9) was left zoomed in
      // on the middle. Now every move carries the current padding, so whichever call lands last
      // sets padding, centre and zoom together.
      // Fix pass 9 §7: never past 60° (beyond it the far edge shows sky / unloaded tiles).
      const safe = {
        ...camera,
        ...(typeof camera.pitch === "number" ? { pitch: clampPitch(camera.pitch) } : {}),
        ...(typeof camera.zoom === "number" ? { zoom: clampZoom(camera.zoom) } : {}),
      };
      cameraRef.current?.setCamera(cameraStopFrom(safe, options?.duration, mapboxPadding()));
    },
    animateToRegion(region, duration = 500) {
      const { ne, sw } = boundsOfRegion(region);
      cameraRef.current?.setCamera({
        bounds: { ne, sw },
        padding: mapboxPadding(),
        heading: 0,
        pitch: 0,
        animationDuration: duration,
        animationMode: duration > 0 ? "easeTo" : "none",
      });
    },
    fitToCoordinates(coords, options) {
      const bounds = boundsOfPoints(coords);
      if (!bounds) return;
      cameraRef.current?.setCamera({
        bounds,
        padding: options?.basePadding === false ? fitPadding(options.edgePadding) : mapboxPadding(options?.edgePadding),
        // A fit is always flat and north-up (route preview, results): no buildings in the way.
        heading: PREVIEW_HEADING,
        pitch: PREVIEW_PITCH,
        animationDuration: options?.animated === false ? 0 : PREVIEW_FIT_MS,
        animationMode: options?.animated === false ? "none" : "easeTo",
      });
    },
    getCamera() {
      return Promise.resolve(lastCamera.current);
    },
    async roadNameAt(coordinate, fix, currentName) {
      const map = mapRef.current;
      if (!map) return null;
      try {
        const [x, y] = await map.getPointInView(toPosition(coordinate));
        const r = 40; // pt around the point
        const fc = await map.queryRenderedFeaturesInRect([y - r, x - r, y + r, x + r], [], ROAD_DRAW_ORDER.map((cls) => `road-${cls}`));
        const field = ((props.labelLanguage ?? "local") === "local" ? null : mapboxNameField(deviceLocale())) ?? "name";
        return nearestRoadName((fc?.features ?? []) as never, coordinate, field, fix, currentName ?? null);
      } catch {
        return null; // style still loading
      }
    },
  }));

  type CameraState = {
    properties: { center: number[]; zoom: number; heading: number; pitch: number; bounds: { ne: number[]; sw: number[] } };
    gestures?: { isGestureActive?: boolean };
  };
  // Map look 2: lean by zoom. Live only during the driver's own pinch (never during the app's own
  // camera animations, which it would cut short), eased in once the map is at rest.
  const autoTilt = useRef(new AutoTilt());
  const autoTiltOn = useLatest(!!props.autoTilt);
  useEffect(() => {
    autoTilt.current.reset();
  }, [props.autoTiltResetKey, props.autoTilt]);
  // Fix pass 10 §4 root cause (zoom "twitching" / a "barrier" mid-pinch): this used to set the
  // pitch live DURING the pinch (every 60 ms, animationDuration 0). Every native camera call
  // interrupts the gesture and kills its momentum, so the zoom stuttered and stopped short. Now
  // the map is never touched while a finger is down, nor for 1 s after (momentum finishes); the
  // lean is then eased in once.
  const lastGestureAtMs = useRef(0);
  const tiltTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastState = useRef<CameraState | null>(null);
  const applyAutoTilt = (state: CameraState, atRest: boolean) => {
    if (!autoTiltOn.current) return;
    const gesture = !!state.gestures?.isGestureActive;
    const now = clockMs();
    const policy = tiltWritePolicy({ gesture, atRest, nowMs: now, lastGestureAtMs: lastGestureAtMs.current, quietMs: GESTURE_QUIET_MS });
    if (policy === "watch") {
      lastGestureAtMs.current = now;
      // Watch the gesture (to notice a two-finger tilt by hand) without moving anything.
      autoTilt.current.frame({ zoom: googleZoomFromMapbox(state.properties.zoom), pitch: state.properties.pitch, gesture: true, timeMs: now });
      return;
    }
    if (policy === "skip") return;
    const wait = GESTURE_QUIET_MS - (now - lastGestureAtMs.current);
    if (policy === "wait") {
      lastState.current = state;
      if (tiltTimer.current) clearTimeout(tiltTimer.current);
      tiltTimer.current = setTimeout(() => {
        tiltTimer.current = null;
        if (lastState.current) applyAutoTilt(lastState.current, true);
      }, wait + 20);
      return;
    }
    const pitch = autoTilt.current.frame({ zoom: googleZoomFromMapbox(state.properties.zoom), pitch: state.properties.pitch, gesture: false, timeMs: now });
    if (pitch == null) return;
    cameraRef.current?.setCamera({ pitch: clampPitch(pitch), animationDuration: TILT_SETTLE_MS, animationMode: "easeTo" });
  };
  const remember = (state: CameraState) => {
    const { center, zoom, heading, pitch } = state.properties;
    applyAutoTilt(state, false);
    lastCamera.current = { center: fromPosition(center), zoom: googleZoomFromMapbox(zoom), heading, pitch };
    const shouldRaise = props.show3DBuildings && pitch > BUILDING_EXTRUSION_MIN_PITCH;
    if (shouldRaise !== raised) setRaised(shouldRaise);
  };

  const onUserCameraChanged = useCallback(
    (event: { nativeEvent: { properties?: { isUserInteraction?: boolean } } }) => {
      if (gestures.current.cameraChanged(!!event.nativeEvent.properties?.isUserInteraction)) props.onPanDrag?.();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [props.onPanDrag]
  );

  // ---- brand / popular-place badges, ranked (map/poiRanking.ts) ----
  const window = useWindowDimensions();
  const [rankedBadges, setRankedBadges] = useState<ReturnType<typeof rankedBadgeCollection>>(() => rankedBadgeCollection([]));
  const rankSeq = useRef(0);
  const driverRef = useLatest(props.driver ?? null);
  const nameField = ((props.labelLanguage ?? "local") === "local" ? null : mapboxNameField(deviceLocale())) ?? "name";
  const rankBadgesNow = async (zoom: number) => {
    const seq = ++rankSeq.current;
    const map = mapRef.current;
    if (!map || zoom < 13 || props.badges === false) {
      setRankedBadges(rankedBadgeCollection([]));
      return;
    }
    try {
      const fc = await map.queryRenderedFeaturesInRect([], [], [BADGE_CANDIDATE_LAYER_ID]);
      const features = (fc?.features ?? []).slice(0, 120);
      const candidates: BadgeCandidate[] = [];
      for (const f of features) {
        const coords = (f.geometry as { coordinates?: number[] })?.coordinates;
        if (!coords) continue;
        const pt = await map.getPointInView(coords as [number, number]);
        const c = candidateFromFeature(f as never, [pt[0], pt[1]], nameField);
        if (c) candidates.push(c);
      }
      if (seq !== rankSeq.current) return;
      const rank = () =>
        rankBadges(candidates, {
          zoom,
          driver: driverRef.current,
          popularity: cachedPopularity(),
          screen: { width: window.width, height: window.height },
        });
      setRankedBadges(rankedBadgeCollection(rank()));
      // Real popularity arrives a moment later; re-rank when it does.
      if (await loadPopularity(candidates.map((c) => ({ key: c.key, name: c.name, lat: c.lat, lng: c.lng })))) {
        if (seq === rankSeq.current) setRankedBadges(rankedBadgeCollection(rank()));
      }
    } catch {
      // Query not available (e.g. style still loading): keep what's shown.
    }
  };

  const onMapIdle = (state: CameraState) => {
    remember(state);
    applyAutoTilt(state, true);
    rankBadgesNow(state.properties.zoom);
    const region = regionFromBounds(state.properties.bounds.ne, state.properties.bounds.sw);
    props.onRegionChangeComplete?.(region, { isGesture: gestures.current.idle() });
  };

  const onPress = async (feature: { geometry: { coordinates: number[] }; properties: { screenPointX: number; screenPointY: number } }) => {
    const coordinate = fromPosition(feature.geometry.coordinates);
    props.onPress?.(coordinate);
    if (!props.onPoiPress || !mapRef.current) return;
    try {
      const hit = await mapRef.current.queryRenderedFeaturesAtPoint(
        [feature.properties.screenPointX, feature.properties.screenPointY],
        [],
        ["poi-labels", RANKED_BADGE_LAYER_ID]
      );
      const poi = hit?.features?.[0];
      const name = poi?.properties?.name_en ?? poi?.properties?.name;
      if (poi && typeof name === "string" && poi.geometry.type === "Point") {
        props.onPoiPress({ name, coordinate: fromPosition(poi.geometry.coordinates as number[]) });
      }
    } catch {
      // Nothing under the tap.
    }
  };

  if (!Mapbox)
    return (
      <View style={[StyleSheet.absoluteFill, styles.unavailable]} testID="map-unavailable">
        <MapErrorBanner text={unavailable ?? "Map engine failed to start"} />
      </View>
    );
  const { MapView, Camera, Images, Image, FillExtrusionLayer, VectorSource, LineLayer, CameraGestureObserver, ShapeSource, SymbolLayer } = Mapbox;
  const labelPalette = props.satellite ? SATELLITE_LABEL_PALETTE : (THEME_PALETTES[props.theme] ?? SATELLITE_LABEL_PALETTE);

  return (
    <>
    <MapView
      ref={(r) => {
        mapRef.current = r;
      }}
      style={StyleSheet.absoluteFill}
      styleJSON={styleJSON}
      compassEnabled={false}
      scaleBarEnabled={false}
      logoPosition={{ bottom: 8, left: 8 }}
      attributionPosition={{ bottom: 8, right: 8 }}
      pitchEnabled
      rotateEnabled
      onMapIdle={onMapIdle as never}
      onCameraChanged={remember as never}
      onPress={onPress as never}
      onDidFinishLoadingMap={() => {
        setFirstFrame(true);
        props.onMapReady?.();
      }}
      onDidFinishRenderingFrameFully={() => setFirstFrame(true)}
      onDidFinishLoadingStyle={onStyleLoaded}
      onMapLoadingError={onMapLoadingError as never}
    >
      <CameraGestureObserver onCameraChanged={onUserCameraChanged as never} />
      <Camera
        ref={(r) => {
          cameraRef.current = r;
        }}
        defaultSettings={{
          centerCoordinate: [props.initialCenter.longitude, props.initialCenter.latitude],
          zoomLevel: mapboxZoomFromGoogle(props.initialZoom),
          // Tilted from the very first frame, so no later move has to win a race to lean it.
          pitch: props.initialPitch ?? 0,
        }}
        // No declarative `padding` here (fix pass 8 §3): it made rnmapbox send its own padding
        // animation on every change, racing the app's camera moves -- whichever was cut short was
        // left half-way. The padding travels with every move instead (animateCamera / fits).
        animationDuration={300}
        // No Camera zoom-level bounds here (fix pass 10 §6 recording): on iOS they call
        // setCameraBounds, and with them the simulator map never moved again -- no tilt, no
        // gestures, no follow (the fix pass 8 build, same steps, moved normally). Mapbox's own
        // limits already cover z3-z20; the app's camera calls clamp zoom (clampZoom) instead.
      />
      {/* Australian suburb names (official ABS data, no postcodes), zoom 11-15. */}
      <ShapeSource id="au-suburbs" shape={auSuburbFeatures()}>
        <SymbolLayer
          id={AU_SUBURB_LAYER_ID}
          minZoomLevel={AU_SUBURB_MIN_ZOOM}
          maxZoomLevel={16}
          belowLayerID="road-label-motorway"
          style={auSuburbLabelStyle(labelPalette) as never}
        />
      </ShapeSource>
      <Images>
        {/* Highway-shield plates, one per colour; the style picks one from each road's own shield
            type and stretches it around the route number. */}
        {SHIELD_PLATES.map((plate) => (
          <Image key={plate} name={`${SHIELD_IMAGE}-${plate}`} stretchX={[[6, 14]]} stretchY={[[6, 14]]}>
            <View style={[styles.shield, { backgroundColor: SHIELD_PLATE_COLOURS[plate], borderColor: plate === "white" ? "#1A1A1A" : "#FFFFFF" }]} />
          </Image>
        ))}
      </Images>
      {raised && (
        <FillExtrusionLayer
          id="buildings-3d"
          sourceID="composite"
          sourceLayerID="building"
          belowLayerID="road-label-service"
          filter={["==", ["get", "extrude"], "true"]}
          minZoomLevel={16}
          maxZoomLevel={22}
          // Only when 3D buildings are switched on, and then low, soft and see-through (more so
          // with a route drawn) so the route is never hidden behind a tower (permanent fix §6).
          style={buildingExtrusionPaint(props.theme === "dark" || props.satellite, !!props.routeShown) as never}
        />
      )}
      {/* Brand / popular-place badges: the ranked top ones, drawn by us (at most ~12 a screen). */}
      <ShapeSource id="ranked-badges-src" shape={rankedBadges as never}>
        <SymbolLayer
          id={RANKED_BADGE_LAYER_ID}
          minZoomLevel={13}
          style={{
            iconImage: ["get", "icon"],
            iconAnchor: "bottom",
            iconAllowOverlap: true,
            symbolSortKey: ["get", "rank"],
            textField: ["get", "name"],
            textFont: LABEL_FONT,
            textSize: 12,
            textMaxWidth: 9,
            textAnchor: "left",
            textOffset: [1.3, -1.5],
            textOptional: true,
            textColor: labelPalette.streetLabel,
            textHaloColor: labelPalette.labelHalo,
            textHaloWidth: 1.4,
          }}
        />
      </ShapeSource>
      {props.showTraffic && (
        <VectorSource id="traffic" url="mapbox://mapbox.mapbox-traffic-v1">
          <LineLayer
            id="traffic-lines"
            sourceLayerID="traffic"
            belowLayerID="road-label-service"
            filter={["match", ["get", "congestion"], ["moderate", "heavy", "severe"], true, false]}
            style={{
              lineColor: ["match", ["get", "congestion"], "moderate", TRAFFIC.slow, "heavy", TRAFFIC.heavy, "severe", TRAFFIC.standstill, "rgba(0,0,0,0)"],
              // Thin lines along the road, not a fill over it (map polish §4).
              lineWidth: TRAFFIC_LINE_WIDTH as never,
              lineCap: "round",
              lineJoin: "round",
            }}
          />
        </VectorSource>
      )}
      {props.children}
      {loadError ? <MapErrorBanner text={loadError} /> : null}
    </MapView>
    {!firstFrame && !loadError ? <LoadingGrid dark={props.theme === "dark" || props.satellite} /> : null}
    </>
  );
});

/** Live traffic line width by zoom: thin (1-4.5 px), so the road and its name still read. */
export const TRAFFIC_LINE_WIDTH = ["interpolate", ["exponential", 1.5], ["zoom"], 10, 1, 14, 2, 18, 4.5];

/**
 * Which Mapbox loading errors mean the map can't draw, and in what words. A 401 anywhere (style,
 * sprite, tiles) is the key; style/sprite/source failures mean nothing will draw. A single tile
 * that fails for another reason (a blip) isn't worth a banner.
 */
export function mapLoadErrorText(payload?: { error?: string; type?: string }): string | null {
  const err = payload?.error ?? "";
  if (/\b401\b|unauthori[sz]ed|invalid token|access token/i.test(err)) return "Map service rejected the key";
  if (/\b403\b|forbidden/i.test(err)) return "Map service rejected the key (it isn't allowed for this app)";
  if (/offline|not connected|network connection|internet/i.test(err)) return "No internet — the map can't load";
  if (payload?.type === "tile") return null;
  return `Map couldn't load${payload?.type ? ` (${payload.type})` : ""}`;
}

export function MapErrorBanner({ text }: { text: string }) {
  return (
    <View pointerEvents="none" style={styles.bannerWrap}>
      <View style={styles.banner} accessibilityRole="alert" testID="map-error-banner">
        <Text style={styles.bannerTitle}>{"Map can't load"}</Text>
        <Text style={styles.bannerText}>{text}</Text>
        <Text style={styles.bannerHint}>Routes still work. Close and reopen TrackLine to try loading the map again.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  unavailable: { backgroundColor: "#F7F8F7" },
  bannerWrap: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", padding: 24 },
  banner: { backgroundColor: WHITE, borderRadius: 16, borderWidth: 2, borderColor: RED_SOFT, padding: 16, maxWidth: 340, gap: 4 },
  bannerTitle: { color: RED_TEXT, fontSize: 17, fontWeight: "700" },
  bannerText: { color: INK, fontSize: 15, fontWeight: "600" },
  bannerHint: { color: INK, fontSize: 13 },
  shield: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5 },
});
