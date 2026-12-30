import React, { useEffect, useRef, useState } from "react";
import { FlatList, Keyboard, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { Pressable, View } from "@/components/ui/Surface";
import { SurfaceScheme } from "@/components/ui/surfaceScheme";
import { DriveTile } from "@/components/ui/DriveTile";
import type { IconName } from "@/components/ui/Icon";
import { DRIVE_TILE } from "@/theme/colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, TextInput } from "@/components/AppText";
import { Button, Chip } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { ALONG_CATEGORIES, detourText, searchAlongRoute, type AlongCategory, type AlongResult } from "@/places/alongRoute";
import { AUTOCOMPLETE_DEBOUNCE_MS } from "@/services/searchRanking";
import { placesErrorText } from "@/services/routingErrors";
import { formatDistance } from "@/utils/navFormat";
import type { LatLng } from "@/utils/polyline";
import { colors, radius, spacing } from "@/theme/tokens";
import { useSheetPanelStyle } from "@/layout/LayoutContext";

// Search along route, while driving (the round Search button on the bottom bar): Fuel, Food,
// Parking, Coffee, EV or a typed search, for places on the road still ahead, sorted by the extra
// time a stop adds, each with "+3 min" and Add stop. It is only mounted while open, so once closed
// nothing of it is left over the map catching touches (the old in-drive search replaced the
// whole driving UI, and its only way out was a small grey ⓧ, so it felt stuck).
// Looks like the rest of the driving UI: a dark sheet, the categories as big round coloured
// tiles, and each result with its category disc, the extra time in bold and the distance.

const CATEGORY_ICON: Record<AlongCategory, IconName> = {
  fuel: "gas-station",
  food: "restaurant",
  parking: "parking",
  coffee: "coffee",
  ev: "flash",
  toilets: "toilet",
  hotels: "bed",
};

interface Props {
  route: LatLng[];
  origin: LatLng | null;
  remainingSeconds: number;
  unit: "km" | "miles";
  onAddStop: (r: AlongResult) => void;
  /** Go straight there instead (it becomes the destination). */
  onGo: (r: AlongResult) => void;
  onClose: () => void;
  /** Fix pass 8 §1: the current results (for their pins along the route on the map). */
  onResults?: (results: AlongResult[], category: AlongCategory | null) => void;
  /** A pin tapped on the map: that row is highlighted and scrolled to. */
  highlightedId?: string | null;
  /** Waze-match 4 §8: open on this category (from the trip sheet's Add a stop); null = type a search. */
  initialCategory?: AlongCategory | null;
}

/** Distance shown on a row: along the road from you when Google gave it, else straight-line. */
export function alongDistance(r: AlongResult): number {
  return r.aheadMeters ?? r.distanceMeters;
}

type State = { status: "loading" } | { status: "ok"; results: AlongResult[] } | { status: "error"; message: string };

export function SearchAlongRouteSheet({ route, origin, remainingSeconds, unit, onAddStop, onGo, onClose, onResults, highlightedId, initialCategory = "fuel" }: Props) {
  const insets = useSafeAreaInsets();
  const panel = useSheetPanelStyle();
  const { height } = useWindowDimensions();
  const [category, setCategory] = useState<AlongCategory | null>(initialCategory);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<State>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  // The place card (tap a row): the full details with Add stop and Go.
  const [picked, setPicked] = useState<AlongResult | null>(null);
  const listRef = useRef<FlatList<AlongResult>>(null);
  const q = query.trim();
  const cat = ALONG_CATEGORIES.find((c) => c.key === category) ?? null;
  const ask = q.length >= 2 ? { query: q, type: undefined } : cat ? { query: cat.query, type: cat.type } : null;
  const key = ask ? `${ask.query}|${ask.type ?? ""}|${retry}` : "";

  useEffect(() => {
    if (!ask || !origin || route.length < 2) return;
    let cancelled = false;
    const t = setTimeout(
      () => {
        setState({ status: "loading" });
        searchAlongRoute({ query: ask.query, type: ask.type, route, origin, remainingSeconds })
          .then((results) => !cancelled && setState({ status: "ok", results }))
          .catch((err) => !cancelled && setState({ status: "error", message: placesErrorText("places along your route", err) }));
      },
      q.length >= 2 ? AUTOCOMPLETE_DEBOUNCE_MS : 0
    );
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on what's being searched
  }, [key]);
  // The results go up for their pins on the map (and are cleared on a new search / error).
  const results = state.status === "ok" ? state.results : null;
  useEffect(() => {
    onResults?.(results ?? [], q.length >= 2 ? null : category);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reported when the results change
  }, [results]);
  // A pin tapped on the map: scroll its row into view.
  useEffect(() => {
    if (!highlightedId || !results) return;
    const i = results.findIndex((r) => r.placeId === highlightedId);
    if (i >= 0) listRef.current?.scrollToIndex({ index: i, viewPosition: 0.3, animated: true });
  }, [highlightedId, results]);

  return (
    <SurfaceScheme value="dark">
    <View style={[styles.sheet, { height: height * 0.62, paddingBottom: insets.bottom + spacing.sm }, panel]} testID="search-along-route">
      <View style={styles.grabber} />
      <View style={styles.header}>
        <View style={styles.searchRow}>
          <Icon name="search" size={20} color={colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search along your route"
            placeholderTextColor={colors.textFaint}
            style={styles.input}
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
            accessibilityLabel="Search along your route"
            autoFocus={initialCategory === null}
            testID="search-along-input"
          />
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cancel search and go back to navigation" hitSlop={12} style={styles.cancel} testID="search-along-close">
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tiles} style={styles.tilesScroll} keyboardShouldPersistTaps="handled">
        {ALONG_CATEGORIES.map((c) => (
          <DriveTile
            key={c.key}
            kind={c.key}
            icon={CATEGORY_ICON[c.key]}
            label={c.label}
            selected={category === c.key && q.length < 2}
            onPress={() => {
              setQuery("");
              setPicked(null);
              setCategory(c.key);
            }}
            testID={`search-along-${c.key}`}
          />
        ))}
      </ScrollView>
      {!origin ? (
        <Text style={styles.note}>Waiting for your location.</Text>
      ) : !ask ? (
        // Nothing asked yet (opened on Search): a prompt, never a spinner with nothing behind it.
        <Text style={styles.note} testID="search-along-prompt">
          Type what you&apos;re looking for, or pick one above.
        </Text>
      ) : state.status === "loading" ? (
        <View testID="search-along-loading">
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.skeleton} />
          ))}
        </View>
      ) : state.status === "error" ? (
        <Pressable onPress={() => setRetry((r) => r + 1)} accessibilityRole="button" testID="search-along-error">
          <Text style={styles.error}>{state.message}</Text>
        </Pressable>
      ) : state.results.length === 0 ? (
        <Text style={styles.note}>Nothing found along your route. Try another search.</Text>
      ) : picked ? (
        // The place card: everything about it, and the two choices.
        <View style={styles.card} testID={`search-along-card-${picked.placeId}`}>
          <Text style={styles.cardName} numberOfLines={2}>
            {picked.name}
          </Text>
          <Text style={styles.address} numberOfLines={2}>
            {picked.address}
          </Text>
          <Text style={styles.cardMeta}>
            {[detourText(picked.detourSeconds), `${formatDistance(alongDistance(picked), unit)} away`, picked.openNow === true ? "Open now" : picked.openNow === false ? "Closed now" : null, picked.rating != null ? `★ ${picked.rating.toFixed(1)}` : null]
              .filter(Boolean)
              .join(" · ")}
          </Text>
          <View style={styles.cardButtons}>
            <Button variant="secondary" label="Add stop" onPress={() => onAddStop(picked)} accessibilityLabel={`Add ${picked.name} as a stop`} style={styles.flex} testID={`search-along-card-add-${picked.placeId}`} />
            <Button variant="primary" label="Go" onPress={() => onGo(picked)} accessibilityLabel={`Go to ${picked.name} instead`} style={styles.flex} testID={`search-along-go-${picked.placeId}`} />
          </View>
          <Pressable onPress={() => setPicked(null)} accessibilityRole="button" hitSlop={8} testID="search-along-card-back">
            <Text style={styles.backLink}>Back to results</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={state.results}
          keyExtractor={(r) => r.placeId}
          keyboardShouldPersistTaps="handled"
          getItemLayout={(_, index) => ({ length: ROW_HEIGHT + StyleSheet.hairlineWidth, offset: (ROW_HEIGHT + StyleSheet.hairlineWidth) * index, index })}
          onScrollToIndexFailed={() => {}}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          renderItem={({ item }) => {
            const disc = DRIVE_TILE[q.length < 2 && category ? category : "addStop"];
            const extra = detourText(item.detourSeconds);
            return (
              <Pressable
                onPress={() => setPicked(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.name}, ${extra ?? ""} ${formatDistance(alongDistance(item), unit)}. Opens details`}
                style={[styles.row, item.placeId === highlightedId && styles.rowHighlighted]}
                testID={`search-along-row-${item.placeId}`}
              >
                <View style={[styles.disc, { backgroundColor: disc.fill }]}>
                  <Icon name={q.length < 2 && category ? CATEGORY_ICON[category] : "location"} size={18} color={disc.glyph} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.address} numberOfLines={1}>
                    {item.address}
                  </Text>
                </View>
                <View style={styles.right}>
                  {extra ? <Text style={styles.detour}>{extra}</Text> : null}
                  <Text style={styles.address}>{formatDistance(alongDistance(item), unit)}</Text>
                </View>
                <Chip label="Add stop" tone="action" onPress={() => onAddStop(item)} accessibilityLabel={`Add ${item.name} as a stop`} testID={`search-along-add-${item.placeId}`} />
              </Pressable>
            );
          }}
        />
      )}
    </View>
    </SurfaceScheme>
  );
}

/** Fix pass 8 §1: 72pt rows. */
export const ROW_HEIGHT = 72;

const styles = StyleSheet.create({
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  flex: { flex: 1 },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: colors.surfaceMuted, marginBottom: spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  searchRow: { flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceMuted, borderRadius: radius.pill, paddingHorizontal: spacing.md, minHeight: 48 },
  tiles: { gap: spacing.md, paddingVertical: spacing.sm, paddingRight: spacing.lg },
  // Fix pass 8 (recording): with the results list below taking the rest (flex 1), the tile row
  // shrank and cut the bottom of its labels ("Parkina").
  tilesScroll: { flexGrow: 0, flexShrink: 0 },
  disc: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  right: { alignItems: "flex-end", minWidth: 56 },
  cancel: { minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.xs },
  cancelText: { fontSize: 16, fontWeight: "700", color: colors.text },
  rowHighlighted: { backgroundColor: colors.surfaceMuted },
  card: { paddingVertical: spacing.md, gap: spacing.sm },
  cardName: { fontSize: 20, fontWeight: "800", color: colors.text },
  cardMeta: { fontSize: 15, fontWeight: "600", color: colors.text },
  cardButtons: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  backLink: { fontSize: 15, fontWeight: "600", color: colors.textMuted, textAlign: "center", paddingVertical: spacing.sm },
  input: { flex: 1, fontSize: 16, color: colors.text },
  note: { fontSize: 15, color: colors.textMuted, paddingVertical: spacing.lg, textAlign: "center" },
  error: { fontSize: 15, color: colors.danger, paddingVertical: spacing.lg, textAlign: "center" },
  skeleton: { height: 60, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, marginBottom: spacing.sm },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, height: ROW_HEIGHT },
  name: { fontSize: 16, fontWeight: "700", color: colors.text },
  address: { fontSize: 13, color: colors.textMuted },
  detour: { fontSize: 15, fontWeight: "800", color: colors.text },
});
