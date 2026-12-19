import type { StyleSpecification } from "maplibre-gl";

/** OpenFreeMap "liberty": a free vector style, no key needed. */
const OPEN_FREE_MAP = "https://tiles.openfreemap.org/styles/liberty";

/**
 * Mapbox Streets when `NEXT_PUBLIC_MAPBOX_TOKEN` is set, otherwise OpenFreeMap.
 * Streets is served as Mapbox's raster tiles, which MapLibre can draw without any Mapbox SDK.
 */
export function mapStyle(token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN, theme?: "light" | "dark"): string | StyleSpecification {
  if (!token) return OPEN_FREE_MAP;
  const style = theme ? theme + "-v11" : "streets-v12";
  return {
    version: 8,
    sources: {
      streets: {
        type: "raster",
        tiles: [`https://api.mapbox.com/styles/v1/mapbox/${style}/tiles/256/{z}/{x}/{y}@2x?access_token=${token}`],
        tileSize: 256,
        attribution: "&copy; Mapbox &copy; OpenStreetMap",
        maxzoom: 22,
      },
    },
    layers: [{ id: "streets", type: "raster", source: "streets" }],
  };
}
