"use client";

import { useMemo } from "react";
import { MapView, type MapLine, type MapMarker } from "@/components/map/map-view";
import { SCHOOL } from "@/server/geo/school";
import { STOP_COLOR, STOP_LABEL, type StopStatus } from "./status";

export type RouteMapStop = { id: string; order: number; lat: number; lng: number; status: StopStatus; title: string };

/** One route on a map: the school, numbered stops coloured by status, the road path and the car (when it is out). */
export function RouteMap({
  stops,
  path,
  estimated,
  car,
}: {
  stops: RouteMapStop[];
  path: [number, number][];
  estimated: boolean;
  car: { lat: number; lng: number; label: string; title: string } | null;
}) {
  const markers = useMemo<MapMarker[]>(
    () => [
      { id: "school", lat: SCHOOL.lat, lng: SCHOOL.lng, label: "S", shape: "square", color: "#17603f", title: "School" },
      ...stops.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, label: String(s.order), color: STOP_COLOR[s.status], title: `${s.order}. ${s.title} (${STOP_LABEL[s.status]})` })),
      ...(car ? [{ id: "car", lat: car.lat, lng: car.lng, label: car.label, shape: "pill" as const, color: "#151515", title: car.title }] : []),
    ],
    [stops, car],
  );
  const lines = useMemo<MapLine[]>(() => (path.length >= 2 ? [{ id: "road", coordinates: path, dashed: estimated }] : []), [path, estimated]);
  return <MapView lazy markers={markers} lines={lines} className="h-64" />;
}
