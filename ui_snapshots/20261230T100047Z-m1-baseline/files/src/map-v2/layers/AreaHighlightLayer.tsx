import React, { useMemo } from "react";
import { loadMapbox } from "@/map-v2/mapbox";
import { LABELS_BOTTOM_LAYER } from "@/map-v2/layers/RouteLine";
import { LABEL_FONT_BOLD } from "@/map-v2/styles/buildStyle";
import { HIGHLIGHT_STYLE } from "@/map/suburbHighlight";

// Fix pass 9 §4: a picked suburb as an area -- ~15% light-blue fill, a 2 pt outline with a soft
// glow, and its name in the middle. Under the map's own labels so street names stay readable.

export interface AreaHighlight {
  feature: GeoJSON.Feature;
  name: string;
  label: [number, number];
}

export function AreaHighlightLayer({ area }: { area: AreaHighlight | null }) {
  const Mapbox = loadMapbox();
  const labelShape = useMemo(
    () => (area ? { type: "Feature", properties: { name: area.name }, geometry: { type: "Point", coordinates: area.label } } : null),
    [area]
  );
  if (!Mapbox || !area || !labelShape) return null;
  const { ShapeSource, FillLayer, LineLayer, SymbolLayer } = Mapbox;
  const s = HIGHLIGHT_STYLE;
  return (
    <>
      <ShapeSource id="area-highlight-src" shape={area.feature as never}>
        <FillLayer id="area-highlight-fill" belowLayerID={LABELS_BOTTOM_LAYER} style={{ fillColor: s.fillColor, fillOpacity: s.fillOpacity }} />
        <LineLayer
          id="area-highlight-glow"
          aboveLayerID="area-highlight-fill"
          style={{ lineColor: s.lineColor, lineWidth: s.glowWidth, lineOpacity: s.glowOpacity, lineBlur: s.glowBlur, lineJoin: "round" }}
        />
        <LineLayer id="area-highlight-edge" aboveLayerID="area-highlight-glow" style={{ lineColor: s.lineColor, lineWidth: s.lineWidth, lineJoin: "round" }} />
      </ShapeSource>
      <ShapeSource id="area-highlight-label-src" shape={labelShape as never}>
        <SymbolLayer
          id="area-highlight-label"
          style={{
            textField: ["get", "name"],
            textFont: LABEL_FONT_BOLD,
            textSize: 18,
            textColor: s.lineColor,
            textHaloColor: "#FFFFFF",
            textHaloWidth: 2,
            textAllowOverlap: true,
            textIgnorePlacement: true,
          }}
        />
      </ShapeSource>
    </>
  );
}
