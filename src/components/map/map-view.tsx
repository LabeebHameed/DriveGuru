"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibreMap, Marker } from "maplibre-gl";
import { circlePolygon } from "@/server/geo/circle";
import { SCHOOL, type LatLng } from "@/server/geo/school";
import { cn } from "@/lib/utils";
import { mapStyle } from "./style";

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  /** Text inside a round marker (a stop number, a car's initials). */
  label?: string;
  /** Marker colour (CSS). */
  color?: string;
  /** "car" draws a top-down car with a soft halo, turned to `heading`. */
  shape?: "dot" | "pill" | "square" | "pin" | "car";
  /** Draw a white marker with a ring and text in `color` (an upcoming stop) instead of a filled one. */
  ring?: boolean;
  /** Degrees clockwise from north, for the "car" shape. */
  heading?: number;
  title?: string;
  draggable?: boolean;
};

export type MapLine = { id: string; coordinates: [number, number][]; color?: string; width?: number; dashed?: boolean; opacity?: number };

export type MapViewProps = {
  markers?: MapMarker[];
  lines?: MapLine[];
  /** Draw the 10 km service area around the school, with the school pin. */
  serviceArea?: boolean;
  onClick?: (point: LatLng) => void;
  onMarkerDrag?: (id: string, point: LatLng) => void;
  /** Zoom to fit the markers and lines (default true). */
  fit?: boolean;
  /** Re-fit only when this changes. Default: the set of marker ids and line lengths, so a moving car does not reset the view. */
  fitKey?: string;
  /** Only create the map while it is on screen (pages with many maps stay under the browser's WebGL limit). */
  lazy?: boolean;
  /** Space kept clear around the fitted markers, e.g. a larger bottom for a card floating over the map. */
  fitPadding?: number | { top: number; right: number; bottom: number; left: number };
  /** Corner for the (compact) map credit, e.g. "top-right" when a card covers the bottom. */
  attribution?: "top-left" | "top-right" | "bottom-left" | "bottom-right";
  /** Hide MapLibre's zoom buttons (small preview maps). */
  controls?: boolean;
  className?: string;
};

const CIRCLE = "service-area";

const CAR_SVG = (color: string) =>
  `<svg width="56" height="56" viewBox="-28 -28 56 56" aria-hidden="true"><circle r="26" fill="${color}" opacity=".13"/><circle r="15" fill="${color}" opacity=".12"/>` +
  `<rect x="-8" y="-14" width="16" height="28" rx="5" fill="#151515"/><rect x="-6" y="-8" width="12" height="6" rx="2" fill="#cfe3d7"/>` +
  `<rect x="-6" y="7" width="12" height="3.5" rx="1.5" fill="#6b6b66"/></svg>`;

function markerElement(m: MapMarker): HTMLElement {
  const el = document.createElement("div");
  if (m.shape === "car") {
    el.title = m.title ?? "";
    el.style.cssText = "width:56px;height:56px;pointer-events:none;";
    el.innerHTML = CAR_SVG(m.color ?? "#17603f");
    (el.firstElementChild as HTMLElement).style.transform = `rotate(${m.heading ?? 0}deg)`;
    return el;
  }
  const color = m.color ?? "#17603f";
  el.title = m.title ?? "";
  const base = m.ring
    ? `display:flex;align-items:center;justify-content:center;box-sizing:border-box;color:${color};font:600 11px Inter,system-ui,sans-serif;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35);border:2px solid ${color};`
    : `display:flex;align-items:center;justify-content:center;color:#fff;font:600 11px Inter,system-ui,sans-serif;background:${color};box-shadow:0 1px 3px rgba(0,0,0,.35);border:2px solid #fff;`;
  if (m.shape === "square") el.style.cssText = `${base}width:20px;height:20px;border-radius:5px;`;
  else if (m.shape === "pill") el.style.cssText = `${base}min-width:26px;height:22px;padding:0 6px;border-radius:11px;white-space:nowrap;`;
  else el.style.cssText = `${base}width:26px;height:26px;border-radius:50%;`;
  el.textContent = m.label ?? "";
  return el;
}

/**
 * A MapLibre map (Mapbox Streets with a token, OpenFreeMap without). Shared by the admin pages and meant
 * to be reused by the phone apps: pass markers, lines and handlers; the map keeps itself in sync.
 */
const WORKER_URL = "/maplibre/maplibre-gl-worker.mjs";

export function MapView({ markers = [], lines = [], serviceArea = false, onClick, onMarkerDrag, fit = true, lazy = false, fitKey, fitPadding = 40, attribution = "bottom-right", controls = true, className }: MapViewProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const live = useRef<Marker[]>([]);
  const [ready, setReady] = useState(0); // bumps each time a map instance finishes loading
  const [visible, setVisible] = useState(!lazy);
  const fitted = useRef<string | null>(null);
  const handlers = useRef({ onClick, onMarkerDrag });
  const withControls = useRef(controls);
  const credit = useRef(attribution);
  useEffect(() => {
    handlers.current = { onClick, onMarkerDrag };
  });

  useEffect(() => {
    if (!lazy || !box.current) return;
    const io = new IntersectionObserver(([entry]) => setVisible(entry?.isIntersecting ?? false), { rootMargin: "200px" });
    io.observe(box.current);
    return () => io.disconnect();
  }, [lazy]);

  // Create (and, when scrolled away, destroy) the map.
  useEffect(() => {
    if (!visible || !box.current) return;
    let cancelled = false;
    let created: MapLibreMap | null = null;
    void import("maplibre-gl").then((maplibre) => {
      if (cancelled || !box.current) return;
      // Served from /public (see scripts/copy-maplibre-worker.mjs); the bundler cannot find the worker itself.
      if (maplibre.getWorkerUrl() !== WORKER_URL) maplibre.setWorkerUrl(WORKER_URL);
      const instance = new maplibre.Map({
        container: box.current,
        style: mapStyle(),
        center: [SCHOOL.lng, SCHOOL.lat],
        zoom: 11,
        attributionControl: false,
      });
      created = instance;
      instance.addControl(new maplibre.AttributionControl({ compact: true }), credit.current);
      if (withControls.current) instance.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      instance.on("click", (e) => handlers.current.onClick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
      instance.on("load", () => {
        if (cancelled) return;
        // Moved credits sit next to other overlays: start them folded to the "i" button.
        if (credit.current !== "bottom-right") box.current?.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        map.current = instance;
        setReady((n) => n + 1);
      });
    });
    return () => {
      cancelled = true;
      live.current.forEach((m) => m.remove());
      live.current = [];
      created?.remove();
      map.current = null;
      fitted.current = null;
    };
  }, [visible]);

  // Service-area circle.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const data = { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [circlePolygon(SCHOOL, SCHOOL.radiusKm)] } };
    if (!serviceArea) {
      if (m.getLayer(`${CIRCLE}-line`)) m.removeLayer(`${CIRCLE}-line`);
      if (m.getLayer(`${CIRCLE}-fill`)) m.removeLayer(`${CIRCLE}-fill`);
      if (m.getSource(CIRCLE)) m.removeSource(CIRCLE);
      return;
    }
    if (!m.getSource(CIRCLE)) {
      m.addSource(CIRCLE, { type: "geojson", data });
      m.addLayer({ id: `${CIRCLE}-fill`, type: "fill", source: CIRCLE, paint: { "fill-color": "#17603f", "fill-opacity": 0.07 } });
      m.addLayer({ id: `${CIRCLE}-line`, type: "line", source: CIRCLE, paint: { "line-color": "#17603f", "line-width": 1.5, "line-dasharray": [3, 2] } });
    }
  }, [ready, serviceArea]);

  // Lines.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const wanted = new Set(lines.map((l) => l.id));
    for (const layer of m.getStyle().layers ?? []) {
      if (layer.id.startsWith("line-") && !wanted.has(layer.id.slice(5))) {
        m.removeLayer(layer.id);
        if (m.getSource(layer.id)) m.removeSource(layer.id);
      }
    }
    for (const l of lines) {
      const id = `line-${l.id}`;
      const data = { type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: l.coordinates } };
      const source = m.getSource(id);
      if (source && "setData" in source) {
        (source as unknown as { setData(d: unknown): void }).setData(data);
      } else {
        m.addSource(id, { type: "geojson", data });
        m.addLayer({
          id,
          type: "line",
          source: id,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": l.color ?? "#17603f", "line-width": l.width ?? 4, "line-opacity": l.opacity ?? 0.85, ...(l.dashed ? { "line-dasharray": [2, 2] } : {}) },
        });
      }
    }
  }, [ready, lines]);

  // Markers (rebuilt on change: there are only a few) and the viewport.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    let cancelled = false;
    void import("maplibre-gl").then((maplibre) => {
      if (cancelled) return;
      live.current.forEach((x) => x.remove());
      live.current = markers.map((mk) => {
        const marker =
          mk.shape === "pin"
            ? new maplibre.Marker({ color: mk.color ?? "#9a2f27", draggable: !!mk.draggable })
            : new maplibre.Marker({ element: markerElement(mk), draggable: !!mk.draggable });
        marker.setLngLat([mk.lng, mk.lat]).addTo(m);
        if (mk.draggable) marker.on("dragend", () => handlers.current.onMarkerDrag?.(mk.id, { lat: marker.getLngLat().lat, lng: marker.getLngLat().lng }));
        return marker;
      });
      const key = fitKey ?? `${markers.map((x) => x.id).join("|")}#${lines.map((l) => `${l.id}:${l.coordinates.length}`).join(",")}`;
      if (!fit || fitted.current === key) return;
      fitted.current = key;
      const points: [number, number][] = [...markers.map((x): [number, number] => [x.lng, x.lat]), ...lines.flatMap((l) => l.coordinates)];
      if (serviceArea) points.push(...circlePolygon(SCHOOL, SCHOOL.radiusKm).filter((_, i) => i % 24 === 0));
      if (points.length === 0) return;
      const bounds = new maplibre.LngLatBounds(points[0]!, points[0]!);
      for (const p of points) bounds.extend(p);
      m.fitBounds(bounds, { padding: fitPadding, maxZoom: 15, duration: 0 });
    });
    return () => {
      cancelled = true;
    };
    // `lines` only feeds the fit; a changing line should not rebuild the markers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, markers, fit, fitKey, serviceArea]);

  return <div ref={box} className={cn("h-72 w-full overflow-hidden rounded-2xl bg-muted ring-1 ring-foreground/10", className)} />;
}
