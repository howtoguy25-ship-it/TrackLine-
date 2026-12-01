// Fix pass 9 §4: the official boundary of the suburb at a point -- ABS ASGS Edition 3 (2021)
// Suburbs and Localities, from the ABS's own ArcGIS service (the same source as the suburb
// names and postcodes on the map, src/data/auSuburbPostcodes.json; (c) ABS, CC BY 4.0).
// Australia only; anywhere else (or no answer) there's simply no highlight -- never a guessed
// shape. Remembered per suburb for the session.
import { cleanSuburbName } from "@/map/suburbHighlight";

export const ABS_SAL_QUERY_URL = "https://geo.abs.gov.au/arcgis/rest/services/ASGS2021/SAL/MapServer/0/query";
const TIMEOUT_MS = 8000;

export interface SuburbArea {
  code: string;
  name: string;
  feature: GeoJSON.Feature;
}

export function suburbQueryUrl(lat: number, lng: number): string {
  const q = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "sal_name_2021,sal_code_2021",
    returnGeometry: "true",
    outSR: "4326",
    geometryPrecision: "5",
    // ~20 m simplification: plenty for an outline on a phone, a fraction of the download.
    maxAllowableOffset: "0.0002",
    f: "geojson",
  });
  return `${ABS_SAL_QUERY_URL}?${q.toString()}`;
}

/** The first polygon feature in an ABS answer, as a SuburbArea (null when there isn't one). */
export function parseSuburbAnswer(json: unknown): SuburbArea | null {
  const f = (json as { features?: GeoJSON.Feature[] } | null)?.features?.[0];
  const g = f?.geometry;
  if (!f || !g || (g.type !== "Polygon" && g.type !== "MultiPolygon")) return null;
  const props = (f.properties ?? {}) as Record<string, unknown>;
  const raw = typeof props.sal_name_2021 === "string" ? props.sal_name_2021 : "";
  const name = cleanSuburbName(raw);
  if (!name) return null;
  return { code: String(props.sal_code_2021 ?? name), name, feature: { type: "Feature", geometry: g, properties: { name } } };
}

const cache = new Map<string, SuburbArea | null>();

export async function fetchSuburbArea(lat: number, lng: number, fetchImpl: typeof fetch = fetch): Promise<SuburbArea | null> {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (cache.has(key)) return cache.get(key) ?? null;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetchImpl(suburbQueryUrl(lat, lng), { signal: ctrl.signal });
    if (!res.ok) return null;
    const area = parseSuburbAnswer(await res.json());
    cache.set(key, area);
    return area;
  } catch {
    return null; // no highlight; the place page still works
  } finally {
    clearTimeout(t);
  }
}
