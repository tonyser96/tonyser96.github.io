import "maplibre-gl/dist/maplibre-gl.css";
import "@fontsource/newsreader/400-italic.css";
import "@fontsource/newsreader/500-italic.css";
import "@fontsource/newsreader/600-italic.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/instrument-sans/400.css";
import "@fontsource/instrument-sans/500.css";
import "@fontsource/instrument-sans/600.css";
import "@fontsource/instrument-sans/700.css";
import "./styles.css";

import maplibregl from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, LngLatLike } from "maplibre-gl";
import type { Feature, FeatureCollection } from "geojson";
import { DARK, LIGHT, makeStyle } from "./style";
import { arc, esc, fmt, km, norm, pingEstimate } from "./geo";
import { geocode, loadPlaces, loadServers, refreshLoad } from "./data";
import type { Hit, Place, PlaceRow, Server } from "./types";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const KIND = ["", "region", "country", ""];
const NEAREST_COUNT = 6;

// ---------------------------------------------------------------- state
let servers: Server[] = [];
let places: PlaceRow[] = [];
let placesNorm: string[] = [];
let place: Place | null = null;
let hits: Hit[] = [];
let selected: Server | null = null;
let typeFilter = "all";
let favOnly = false;
let favs = new Set<string>();
let generated = "";
let loadStatus = "";
let mode: "system" | "light" | "dark" = "system";

try { favs = new Set(JSON.parse(localStorage.getItem("fav") ?? "[]")); } catch { /* storage unavailable */ }
try { mode = (localStorage.getItem("theme") as typeof mode) || "system"; } catch { /* storage unavailable */ }
const saveFavs = () => { try { localStorage.setItem("fav", JSON.stringify([...favs])); } catch { /* ignore */ } };

const isVisible = (s: Server) => (typeFilter === "all" || s.types.includes(typeFilter)) && (!favOnly || favs.has(s.host));

// ---------------------------------------------------------------- theme
const mq = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => mode === "dark" || (mode === "system" && mq.matches);
const palette = () => (isDark() ? DARK : LIGHT);

function applyTheme(): void {
  document.documentElement.dataset.theme = isDark() ? "dark" : "light";
  $("th").textContent = "Theme: " + mode[0].toUpperCase() + mode.slice(1);
  if (map && map.isStyleLoaded()) map.setStyle(makeStyle(palette())); // overlays re-added on style.load
}

// ---------------------------------------------------------------- map
const map = new maplibregl.Map({
  container: "map",
  style: makeStyle(palette()),
  center: [12, 28],
  zoom: 1.5,
  minZoom: 1,
  maxZoom: 10,
  dragRotate: false,
  pitchWithRotate: false,
  touchPitch: false,
  attributionControl: false,
});
map.touchZoomRotate.disableRotation();
// Attribution (OpenFreeMap, OpenMapTiles, OpenStreetMap) comes from the tile source.
map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

const pinEl = document.createElement("div");
pinEl.className = "place-pin";
pinEl.innerHTML = "<i></i><span></span>";
const pinLabel = pinEl.querySelector("span") as HTMLSpanElement;
const placeMarker = new maplibregl.Marker({ element: pinEl });

const EMPTY = { type: "FeatureCollection", features: [] } as FeatureCollection;

function addOverlays(): void {
  const p = palette();
  map.addSource("lines", { type: "geojson", data: EMPTY });
  map.addSource("phys", { type: "geojson", data: EMPTY });
  map.addSource("servers", { type: "geojson", data: EMPTY });
  const state: ExpressionSpecification = ["get", "state"];
  const dotColor: ExpressionSpecification = ["case", ["get", "dim"], p.dim, ["==", state, "match"], p.ok, p.pin];
  const dotRadius: ExpressionSpecification = ["case", ["get", "dim"], 2.6,
    ["match", state, "nearest", 8.5, "match", 8.5, "sel", 6, "near", 4.8, 3.4]];
  const font = (f: string) => [f];
  const layers: LayerSpecification[] = [
    {
      id: "lines", type: "line", source: "lines", filter: ["!", ["get", "active"]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": p.pin, "line-width": 1.6, "line-opacity": 0.4, "line-dasharray": [0.1, 2.2] },
    },
    {
      id: "line-km", type: "symbol", source: "lines", filter: ["!", ["get", "active"]],
      layout: {
        "symbol-placement": "line-center", "text-field": ["concat", ["get", "km"], " km"],
        "text-font": font("Noto Sans Italic"), "text-size": 12, "text-allow-overlap": true,
      },
      paint: { "text-color": p.pin, "text-opacity": 0.65, "text-halo-color": p.panel, "text-halo-width": 3 },
    },
    {
      id: "line-active-casing", type: "line", source: "lines", filter: ["get", "active"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": p.land, "line-width": 9, "line-opacity": 0.9 },
    },
    {
      id: "line-active", type: "line", source: "lines", filter: ["get", "active"],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": p.label, "line-width": 4 },
    },
    {
      id: "phys-line", type: "line", source: "phys", filter: ["==", ["geometry-type"], "LineString"],
      paint: { "line-color": p.warn, "line-width": 1.8, "line-dasharray": [0.1, 2.2] },
      layout: { "line-cap": "round" },
    },
    {
      id: "phys-pt", type: "circle", source: "phys", filter: ["==", ["geometry-type"], "Point"],
      paint: { "circle-radius": 5, "circle-color": p.warn, "circle-stroke-color": p.land, "circle-stroke-width": 1.5 },
    },
    {
      id: "phys-label", type: "symbol", source: "phys", filter: ["==", ["geometry-type"], "Point"],
      layout: {
        "text-field": ["concat", "physical: ", ["get", "name"]], "text-font": font("Noto Sans Italic"),
        "text-size": 12.5, "text-anchor": "left", "text-offset": [0.9, 0], "text-allow-overlap": true,
      },
      paint: { "text-color": p.warn, "text-halo-color": p.land, "text-halo-width": 2 },
    },
    {
      id: "srv-ring", type: "circle", source: "servers", filter: ["in", state, ["literal", ["match", "sel", "nearest"]]],
      paint: {
        "circle-radius": ["match", state, "nearest", 13, "match", 12, 11] as ExpressionSpecification, "circle-color": "rgba(0,0,0,0)",
        "circle-stroke-width": 1.3, "circle-stroke-color": ["case", ["==", state, "match"], p.ok, p.pin],
      },
    },
    {
      id: "srv-dot", type: "circle", source: "servers", filter: ["!", ["get", "v"]],
      paint: { "circle-radius": dotRadius, "circle-color": dotColor, "circle-stroke-color": p.land, "circle-stroke-width": 1.2 },
    },
    {
      id: "srv-dot-v", type: "circle", source: "servers", filter: ["get", "v"],
      paint: { "circle-radius": dotRadius, "circle-color": p.land, "circle-stroke-color": dotColor, "circle-stroke-width": 1.8 },
    },
    {
      id: "srv-label", type: "symbol", source: "servers", minzoom: 3.4,
      filter: ["all", ["!", ["get", "dim"]], ["==", state, "none"]],
      layout: {
        "text-field": ["get", "city"], "text-font": font("Noto Sans Italic"), "text-size": 12.5,
        "text-anchor": "left", "text-offset": [0.9, 0], "text-optional": true,
      },
      paint: { "text-color": p.label, "text-halo-color": p.land, "text-halo-width": 2 },
    },
    {
      id: "srv-label-hi", type: "symbol", source: "servers",
      filter: ["==", state, "near"],
      layout: {
        "text-field": ["get", "city"], "text-font": ["case", ["==", state, "match"], ["literal", ["Noto Sans Bold"]], ["literal", ["Noto Sans Italic"]]],
        "text-size": 14, "text-anchor": "left", "text-offset": [1, 0], "text-allow-overlap": true,
      },
      paint: {
        "text-color": ["case", ["==", state, "match"], p.ok, p.label],
        "text-halo-color": p.land, "text-halo-width": 2.2,
      },
    },
  ];
  for (const l of layers) map.addLayer(l);
  updateOverlays();
}

map.on("style.load", addOverlays);

/** The server whose line and distance are emphasised: the chosen one, else the nearest. */
function active(): Server | null {
  if (selected && hits.some((h) => h.s === selected)) return selected;
  return hits[0]?.s ?? null;
}

const kmPill = document.createElement("div");
kmPill.className = "km-pill";
const kmMarker = new maplibregl.Marker({ element: kmPill });

/** Big ringed pin plus a name label on the chosen server, so it is obvious where the line ends. */
const targetEl = document.createElement("div");
targetEl.className = "target-pin";
targetEl.innerHTML = "<i></i><span></span>";
const targetLabel = targetEl.querySelector("span") as HTMLSpanElement;
const targetMarker = new maplibregl.Marker({ element: targetEl });

function updateOverlays(): void {
  const src = (id: string) => map.getSource(id) as GeoJSONSource | undefined;
  const servSrc = src("servers");
  if (!servSrc) return;
  const act = active();
  servSrc.setData({
    type: "FeatureCollection",
    features: servers.map((s) => {
      const i = hits.findIndex((h) => h.s === s);
      let st = "none";
      if (i >= 0) st = hits[i].match ? "match" : s === act ? "nearest" : "near";
      else if (s === selected) st = "sel";
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        properties: { id: s.id, city: s.city, v: s.virtual, dim: !isVisible(s), state: st },
      };
    }),
  } as FeatureCollection);

  const lines: Feature[] = [];
  const phys: Feature[] = [];
  let pillAt: [number, number] | null = null;
  if (place) {
    hits.forEach((h, rank) => {
      if (h.match) return;
      const coords = arc(place!.lon, place!.lat, h.s.lon, h.s.lat);
      const isActive = h.s === act;
      if (isActive) {
        pillAt = coords[Math.floor(coords.length / 2)];
        kmPill.textContent = `${fmt(h.d)} km · ~${pingEstimate(h.dp)} ms`;
      }
      lines.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: coords },
        properties: { rank, km: fmt(h.d), active: isActive },
      });
    });
  }
  if (pillAt) kmMarker.setLngLat(pillAt).addTo(map); else kmMarker.remove();
  const target = place ? act : selected;
  if (target && isVisible(target)) {
    targetLabel.textContent = target.city;
    targetEl.classList.toggle("match", hits.some((h) => h.s === target && h.match));
    targetMarker.setLngLat([target.lon, target.lat]).addTo(map);
  } else targetMarker.remove();
  const showPhys = new Set<Server>(hits.map((h) => h.s));
  if (selected) showPhys.add(selected);
  for (const s of showPhys) {
    if (!s.phys || !isVisible(s)) continue;
    phys.push({ type: "Feature", geometry: { type: "LineString", coordinates: [[s.lon, s.lat], [s.phys.lon, s.phys.lat]] }, properties: {} });
    phys.push({ type: "Feature", geometry: { type: "Point", coordinates: [s.phys.lon, s.phys.lat] }, properties: { name: s.phys.name } });
  }
  src("lines")?.setData({ type: "FeatureCollection", features: lines });
  src("phys")?.setData({ type: "FeatureCollection", features: phys });
}

// ---------------------------------------------------------------- camera
function fitTo(points: [number, number][]): void {
  const b = new maplibregl.LngLatBounds(points[0], points[0]);
  points.forEach((p) => b.extend(p));
  const small = innerWidth <= 700;
  const cam = map.cameraForBounds(b, {
    padding: { top: 90, bottom: small ? 70 : 150, left: 60, right: 60 },
    maxZoom: 7,
  });
  if (cam) map.flyTo({ ...cam, duration: 1200, essential: true });
}

function fitPlace(): void {
  if (!place) return;
  const pts: [number, number][] = [[place.lon, place.lat]];
  hits.slice(0, 3).forEach((h) => {
    pts.push([h.s.lon, h.s.lat]);
    if (h.s.phys) pts.push([h.s.phys.lon, h.s.phys.lat]);
  });
  fitTo(pts);
}

// ---------------------------------------------------------------- places and search
function setPlace(p: Place): void {
  place = p;
  selected = null;
  placeMarker.setLngLat([p.lon, p.lat]).addTo(map);
  pinLabel.textContent = p.name;
  compute();
  fitPlace();
  history.replaceState(null, "", `#p=${p.lat.toFixed(4)},${p.lon.toFixed(4)},${encodeURIComponent(p.name)}`);
}

function clearPlace(): void {
  place = null;
  hits = [];
  selected = null;
  placeMarker.remove();
  ($("q") as HTMLInputElement).value = "";
  $("x").style.display = "none";
  history.replaceState(null, "", location.pathname);
  render();
  map.flyTo({ center: [12, 28], zoom: 1.5, duration: 900 });
}

function compute(): void {
  if (!place) return;
  const p = place;
  const all: Hit[] = servers
    .filter(isVisible)
    .map((s) => {
      const d = km(p.lat, p.lon, s.lat, s.lon);
      return { s, d, dp: s.phys ? km(p.lat, p.lon, s.phys.lat, s.phys.lon) : d, match: d < 25 && p.kind === 0 };
    })
    .sort((a, b) => a.d - b.d);
  hits = all.slice(0, NEAREST_COUNT);
  // If every result is virtual, add a 7th entry: the nearest server that is physically there.
  if (hits.length && hits.every((h) => h.s.virtual)) {
    const phys = all.slice(NEAREST_COUNT).find((h) => !h.s.virtual);
    if (phys) hits.push({ ...phys, extra: true });
  }
  pinLabel.style.display = hits[0]?.match ? "none" : "";
  render();
}

function refresh(): void {
  if (place) { compute(); fitPlace(); } else render();
}

let suggestions: PlaceRow[] = [];
let sel = 0;
let placesPromise: Promise<void> | null = null;

function ensurePlaces(): Promise<void> {
  placesPromise ??= loadPlaces().then((rows) => {
    places = rows;
    placesNorm = rows.map((r) => norm(r[0]));
    if (($("q") as HTMLInputElement).value) suggest();
  }).catch(() => { placesPromise = null; });
  return placesPromise;
}

function suggest(): void {
  const raw = ($("q") as HTMLInputElement).value.trim();
  const v = norm(raw);
  $("x").style.display = raw ? "block" : "none";
  if (!v) { $("sg").style.display = "none"; suggestions = []; return; }
  const top: [number, number][] = [];
  const sp = " " + v;
  for (let i = 0; i < placesNorm.length; i++) {
    const n = placesNorm[i];
    let score: number;
    if (n.startsWith(v)) score = 1e10 + places[i][5];
    else if (n.includes(sp)) score = places[i][5];
    else continue;
    if (top.length < 7 || score > top[top.length - 1][0]) {
      top.push([score, i]);
      top.sort((a, b) => b[0] - a[0]);
      if (top.length > 7) top.pop();
    }
  }
  suggestions = top.map((t) => places[t[1]]);
  sel = 0;
  const rows = suggestions.map((c, i) =>
    `<div data-i="${i}" class="${i ? "" : "on"}"><span>${esc(c[0])}</span><small>${KIND[c[4]] ? KIND[c[4]] + " · " : ""}${esc(c[1])}</small></div>`);
  if (raw.length >= 2) {
    rows.push(`<div class="web ${suggestions.length ? "" : "on"}" data-i="${suggestions.length}"><span>Search more places for “${esc(raw)}”</span></div>`);
  }
  $("sg").innerHTML = rows.join("");
  $("sg").style.display = rows.length ? "block" : "none";
}

function pick(c: PlaceRow): void {
  ($("q") as HTMLInputElement).value = c[0];
  $("sg").style.display = "none";
  $("x").style.display = "block";
  ($("q") as HTMLInputElement).blur();
  setPlace({ name: c[0], lat: c[2], lon: c[3], kind: c[4] });
}

async function webSearch(): Promise<void> {
  const q = ($("q") as HTMLInputElement).value.trim();
  if (!q) return;
  $("sg").innerHTML = '<div class="web"><span>Searching…</span></div>';
  try {
    const r = await geocode(q);
    $("sg").style.display = "none";
    if (!r) { $("status").textContent = `No place found for “${q}”.`; $("sheet").classList.add("open"); return; }
    ($("q") as HTMLInputElement).value = r.name;
    ($("q") as HTMLInputElement).blur();
    setPlace({ name: r.name, lat: r.lat, lon: r.lon, kind: 3 });
  } catch {
    $("sg").style.display = "none";
    $("status").textContent = "The place lookup service could not be reached.";
  }
}

function setSel(i: number): void {
  const n = $("sg").children.length;
  sel = (i + n) % n;
  [...$("sg").children].forEach((d, k) => d.classList.toggle("on", k === sel));
}

const qEl = $("q") as HTMLInputElement;
qEl.addEventListener("focus", () => void ensurePlaces());
qEl.addEventListener("input", () => { void ensurePlaces(); suggest(); });
qEl.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    if ($("sg").children.length) setSel(sel + (e.key === "ArrowDown" ? 1 : -1));
  } else if (e.key === "Enter") {
    if (sel < suggestions.length && suggestions[sel]) pick(suggestions[sel]);
    else void webSearch();
  } else if (e.key === "Escape") clearPlace();
});
$("sg").addEventListener("mousedown", (e) => {
  const d = (e.target as HTMLElement).closest<HTMLElement>("[data-i]");
  if (!d) return;
  e.preventDefault();
  const i = +d.dataset.i!;
  if (i < suggestions.length) pick(suggestions[i]); else void webSearch();
});
$("x").addEventListener("click", clearPlace);
addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== qEl) { e.preventDefault(); qEl.focus(); }
});

// ---------------------------------------------------------------- map interaction
map.on("click", (e) => {
  $("menu").classList.remove("open");
  const f = map.queryRenderedFeatures(
    [[e.point.x - 9, e.point.y - 9], [e.point.x + 9, e.point.y + 9]], { layers: ["srv-dot", "srv-dot-v"] },
  ).find((x) => !x.properties?.dim);
  if (f) { focusServer(servers[f.properties!.id as number]); return; }
  const lon = ((e.lngLat.lng + 540) % 360) - 180;
  qEl.value = `Dropped pin (${e.lngLat.lat.toFixed(1)}, ${lon.toFixed(1)})`;
  $("x").style.display = "block";
  $("sg").style.display = "none";
  setPlace({ name: "Dropped pin", lat: e.lngLat.lat, lon, kind: 3 });
});
map.on("mousemove", (e) => {
  const f = map.queryRenderedFeatures(
    [[e.point.x - 9, e.point.y - 9], [e.point.x + 9, e.point.y + 9]], { layers: ["srv-dot", "srv-dot-v"] },
  ).some((x) => !x.properties?.dim);
  map.getCanvas().style.cursor = f ? "pointer" : "";
});
$("zi").addEventListener("click", () => map.zoomIn());
$("zo").addEventListener("click", () => map.zoomOut());

function focusServer(s: Server): void {
  selected = s;
  const sc = $("list").scrollTop;
  render();
  $("list").scrollTop = sc;
  if (place) {
    const pts: [number, number][] = [[place.lon, place.lat], [s.lon, s.lat]];
    if (s.phys) pts.push([s.phys.lon, s.phys.lat]);
    fitTo(pts);
  } else if (s.phys) fitTo([[s.lon, s.lat], [s.phys.lon, s.phys.lat]]);
  else map.flyTo({ center: [s.lon, s.lat] as LngLatLike, zoom: Math.max(map.getZoom(), 4.6), duration: 900 });
}

// ---------------------------------------------------------------- typed search hints
/** Neutral example searches: tech hubs, internet hubs and well-known landmarks. [label, lat, lon] */
const HINTS: [string, number, number][] = [
  ["Silicon Valley", 37.39, -122.08], ["Redmond, Washington", 47.674, -122.121], ["Cupertino", 37.323, -122.032],
  ["Bangalore", 12.97, 77.59], ["Tallinn", 59.437, 24.754], ["Netflix HQ, Los Gatos", 37.236, -121.962],
  ["Spotify HQ, Stockholm", 59.333, 18.065], ["Ashburn, the data center capital", 39.044, -77.487],
  ["Frankfurt, a major internet hub", 50.111, 8.682], ["Amsterdam", 52.368, 4.904],
  ["Eiffel Tower", 48.858, 2.295], ["Statue of Liberty", 40.689, -74.044], ["Sydney Opera House", -33.857, 151.215],
  ["Machu Picchu", -13.163, -72.545], ["Mount Fuji", 35.361, 138.727], ["Taj Mahal", 27.175, 78.042],
  ["Colosseum, Rome", 41.89, 12.492], ["Big Ben", 51.501, -0.125], ["Golden Gate Bridge", 37.82, -122.478],
  ["Table Mountain", -33.963, 18.41], ["Christ the Redeemer", -22.952, -43.211], ["Niagara Falls", 43.096, -79.038],
  ["Santorini", 36.393, 25.462], ["Northern lights in Tromsø", 69.649, 18.955], ["Uluru", -25.344, 131.037],
  ["Angkor Wat", 13.413, 103.867], ["Mount Kilimanjaro", -3.067, 37.356], ["Blue Lagoon, Iceland", 63.88, -22.45],
  ["Burj Khalifa", 25.197, 55.274], ["Banff National Park", 51.178, -115.571],
];
const DEFAULT_HINT = "Search above, or click the map to drop a pin";
let hintIndex = -1;
let hintText = "";

function hintHtml(): string {
  return hintIndex >= 0
    ? `<button class="hint" data-hint="${hintIndex}">Try: ${esc(hintText)}<i class="caret"></i></button>`
    : esc(DEFAULT_HINT);
}

function paintHint(): void {
  const box = document.getElementById("hintbox");
  if (box) box.innerHTML = hintHtml();
}

function runHints(): void {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  void (async () => {
    await wait(3500);
    let last = -1;
    for (;;) {
      if (place || document.hidden || document.activeElement === qEl) { await wait(2000); continue; }
      let i = Math.floor(Math.random() * HINTS.length);
      if (i === last) i = (i + 1) % HINTS.length;
      last = i;
      hintIndex = i;
      for (let n = 1; n <= HINTS[i][0].length; n++) { hintText = HINTS[i][0].slice(0, n); paintHint(); await wait(55); }
      await wait(4000);
      for (let n = HINTS[i][0].length - 1; n >= 0; n--) { hintText = HINTS[i][0].slice(0, n); paintHint(); await wait(25); }
      hintIndex = -1; hintText = "";
      paintHint();
      await wait(6000 + Math.random() * 6000);
    }
  })();
}

// ---------------------------------------------------------------- strip and list
const dotColor = (l: number) => (l < 40 ? "var(--ok)" : l < 65 ? "var(--warn)" : "var(--bad)");
const vtag = (s: Server) => (s.virtual ? '<span class="vt">VIRTUAL</span>' : "");

function chip(h: Hit, i: number): string {
  const s = h.s;
  const label = h.extra ? "Nearest physical server" : `${i + 1}${i ? "" : " · nearest"}`;
  return `<div class="chip r${i}${h.extra ? " extra" : ""}${h.match ? " match" : ""}${s === active() ? " active" : ""}" data-k="${s.id}"><small>${label}</small>` +
    `<b>${esc(s.city)}${vtag(s)}</b>` +
    `<div class="d">${h.match ? "In this city" : `${fmt(h.d)} km · ~${pingEstimate(h.dp)} ms`}</div>` +
    (s.phys ? `<div class="ph">Physically in ${esc(s.phys.name)} · ${fmt(h.dp)} km</div>` : "") + "</div>";
}

function row(s: Server, i?: number, h?: Hit): string {
  const fav = favs.has(s.host);
  const host = s.host.replace(".prod.surfshark.com", "");
  const right = h
    ? (h.match ? "in this city" : `${fmt(h.d)} km<small>~${pingEstimate(h.dp)} ms</small>`)
    : `<span class="dot" style="background:${dotColor(s.load)}"></span>${s.load}%`;
  return `<div class="item${h?.match ? " match" : ""}${s === selected ? " sel" : ""}" data-k="${s.id}">` +
    `<span class="rank">${i === undefined ? "" : i + 1}</span>` +
    `<div class="nm"><b>${esc(s.city)}, ${esc(s.cc)}</b>${vtag(s)}${h?.extra ? '<span class="vt phys">NEAREST PHYSICAL</span>' : ""}` +
    `<span class="h">${esc(host)}${s.staticCount ? ` · ${s.staticCount} static IPs` : ""}</span>` +
    (s.phys ? `<span class="ph">Physically in ${esc(s.phys.name)}${h ? ` · ${fmt(h.dp)} km` : ""}</span>` : "") + "</div>" +
    `<span><button class="ib" data-h="${esc(s.host)}">Copy</button>` +
    `<button class="ib${fav ? " fav" : ""}" data-f="${esc(s.host)}" title="Favorite" aria-label="Favorite">${fav ? "★" : "☆"}</button></span>` +
    `<div class="d">${right}</div></div>`;
}

function render(): void {
  $("fv").textContent = (favOnly ? "★" : "☆") + " Favorites only" + (favs.size ? ` (${favs.size})` : "");
  const visible = servers.filter(isVisible);
  if (!servers.length) {
    $("strip").innerHTML = '<div class="chip"><small>Loading</small><b>Server locations…</b></div>';
  } else if (place) {
    const shown = hits.map((h, i) => ({ h, i })).filter(({ h, i }) => i < 3 || h.extra);
    $("strip").className = "strip" + (hits.some((h) => h.extra) ? " hx" : "");
    $("strip").innerHTML = shown.map(({ h, i }) => chip(h, i)).join("") +
      `<div class="chip more" data-act="all"><small>+${hits.length - shown.length} more</small><b>See all</b></div>`;
  } else {
    $("strip").className = "strip";
    $("strip").innerHTML = `<div class="chip" data-act="all"><small>Browse</small><b>All locations (${visible.length})</b>` +
      `<div class="d" id="hintbox">${hintHtml()}</div></div>`;
  }
  if (place) {
    $("tt").textContent = "Nearest to " + place.name;
    $("list").innerHTML = hits.length ? hits.map((h, i) => row(h.s, i, h)).join("") : '<div class="empty">No servers match this filter.</div>';
  } else {
    const l = [...visible].sort((a, b) => a.country.localeCompare(b.country) || a.city.localeCompare(b.city));
    $("tt").textContent = `All locations (${l.length})`;
    $("list").innerHTML = l.length ? l.map((s) => row(s)).join("") : '<div class="empty">No favorites yet. Hover a location and press ☆.</div>';
  }
  $("status").textContent = loadStatus;
  updateOverlays();
}

$("strip").addEventListener("click", (e) => {
  const hintBtn = (e.target as HTMLElement).closest<HTMLElement>(".hint");
  if (hintBtn) {
    const h = HINTS[+hintBtn.dataset.hint!];
    qEl.value = h[0];
    $("x").style.display = "block";
    setPlace({ name: h[0], lat: h[1], lon: h[2], kind: 3 });
    return;
  }
  const c = (e.target as HTMLElement).closest<HTMLElement>(".chip");
  if (!c) return;
  if (c.dataset.act === "all") $("sheet").classList.add("open");
  else if (c.dataset.k) focusServer(servers[+c.dataset.k]);
});
$("sc").addEventListener("click", () => $("sheet").classList.remove("open"));
$("list").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest("button");
  if (b?.dataset.h) {
    navigator.clipboard?.writeText(b.dataset.h).catch(() => undefined);
    b.textContent = "Copied";
    setTimeout(() => (b.textContent = "Copy"), 900);
    return;
  }
  if (b?.dataset.f) {
    const h = b.dataset.f;
    if (favs.has(h)) favs.delete(h); else favs.add(h);
    saveFavs();
    const sc = $("list").scrollTop;
    refresh();
    $("list").scrollTop = sc;
    return;
  }
  const it = (e.target as HTMLElement).closest<HTMLElement>(".item");
  if (it?.dataset.k) focusServer(servers[+it.dataset.k]);
});

// ---------------------------------------------------------------- menu
$("mb").addEventListener("click", () => $("menu").classList.toggle("open"));
$("seg").addEventListener("click", (e) => {
  const t = (e.target as HTMLElement).dataset.t;
  if (!t) return;
  typeFilter = t;
  [...$("seg").children].forEach((b) => b.classList.toggle("on", (b as HTMLElement).dataset.t === t));
  refresh();
});
$("fv").addEventListener("click", () => { favOnly = !favOnly; $("fv").classList.toggle("on", favOnly); refresh(); });
$("share").addEventListener("click", () => {
  navigator.clipboard?.writeText(location.href).then(() => {
    $("share").textContent = "Link copied";
    setTimeout(() => ($("share").textContent = "Copy share link"), 1200);
  }).catch(() => undefined);
});
$("th").addEventListener("click", () => {
  mode = ({ system: "light", light: "dark", dark: "system" } as const)[mode];
  try { localStorage.setItem("theme", mode); } catch { /* ignore */ }
  applyTheme();
});
mq.addEventListener("change", () => { if (mode === "system") applyTheme(); });

// ---------------------------------------------------------------- boot
applyTheme();
render();

async function boot(): Promise<void> {
  const data = await loadServers();
  servers = data.servers;
  generated = data.generated;
  loadStatus = `Load: saved copy from ${generated.slice(0, 10)}`;
  render();

  const m = /^#p=(-?[\d.]+),(-?[\d.]+),(.*)$/.exec(location.hash);
  if (m) {
    const name = decodeURIComponent(m[3]);
    qEl.value = name;
    $("x").style.display = "block";
    setPlace({ name, lat: +m[1], lon: +m[2], kind: 3 });
  }

  const n = await refreshLoad(servers);
  if (n) {
    loadStatus = `Load: live, ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    render();
  }
}
void boot();
runHints();
