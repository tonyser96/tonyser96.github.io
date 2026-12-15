import type { ExpressionSpecification, StyleSpecification, LayerSpecification } from "maplibre-gl";

export interface Palette {
  land: string; ocean: string; border: string; label: string; muted: string;
  pin: string; dim: string; ok: string; warn: string; panel: string;
}

export const LIGHT: Palette = {
  land: "#f1ead7", ocean: "#dfe6dd", border: "#8f7f66", label: "#2a2118", muted: "#8a7a62",
  pin: "#2a2118", dim: "#c2b79f", ok: "#2d7a37", warn: "#b8741a", panel: "#f8f3e6",
};
export const DARK: Palette = {
  land: "#232620", ocean: "#141a17", border: "#5a5d50", label: "#d8d0bb", muted: "#9a9480",
  pin: "#efe6d0", dim: "#4a4d42", ok: "#7bd88a", warn: "#e0a24a", panel: "#1c201c",
};

const NAME: ExpressionSpecification = ["coalesce", ["get", "name_en"], ["get", "name"]];

/**
 * Minimal OpenFreeMap (OpenMapTiles schema) style: land, water, country borders,
 * country names and major city names. No roads, buildings or landuse.
 */
export function makeStyle(p: Palette): StyleSpecification {
  const layers: LayerSpecification[] = [
    { id: "background", type: "background", paint: { "background-color": p.land } },
    {
      id: "water", type: "fill", source: "openmaptiles", "source-layer": "water",
      filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: { "fill-color": p.ocean },
    },
    {
      id: "boundary-state", type: "line", source: "openmaptiles", "source-layer": "boundary", minzoom: 4,
      filter: ["all", [">=", ["get", "admin_level"], 3], ["<=", ["get", "admin_level"], 4],
        ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1]],
      paint: { "line-color": p.border, "line-opacity": 0.45, "line-dasharray": [2, 2], "line-width": 0.8 },
    },
    {
      id: "boundary-country", type: "line", source: "openmaptiles", "source-layer": "boundary",
      filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": p.border,
        "line-opacity": ["interpolate", ["linear"], ["zoom"], 0, 0.5, 4, 0.9],
        "line-width": ["interpolate", ["linear"], ["zoom"], 1, 0.6, 5, 1.2, 10, 2.4],
      },
    },
    {
      id: "label-country", type: "symbol", source: "openmaptiles", "source-layer": "place", maxzoom: 7,
      filter: ["==", ["get", "class"], "country"],
      layout: {
        "text-field": NAME, "text-font": ["Noto Sans Regular"], "text-transform": "uppercase",
        "text-letter-spacing": 0.14, "text-max-width": 6,
        "text-size": ["interpolate", ["linear"], ["zoom"], 1, 8, 4, 12, 6, 14],
      },
      paint: { "text-color": p.muted, "text-halo-color": p.land, "text-halo-width": 1.2 },
    },
    {
      id: "label-city", type: "symbol", source: "openmaptiles", "source-layer": "place", minzoom: 3.5,
      filter: ["==", ["get", "class"], "city"],
      layout: {
        "text-field": NAME, "text-font": ["Noto Sans Regular"], "text-max-width": 8,
        "symbol-sort-key": ["coalesce", ["get", "rank"], 99],
        "text-size": ["interpolate", ["linear"], ["zoom"], 4, 10, 8, 13, 12, 16],
      },
      paint: { "text-color": p.label, "text-opacity": 0.75, "text-halo-color": p.land, "text-halo-width": 1.4 },
    },
  ];
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    sources: { openmaptiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" } },
    layers,
  };
}
