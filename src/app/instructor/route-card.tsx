"use client";

import { Navigation } from "lucide-react";
import { MapView, type MapLine, type MapMarker } from "@/components/map/map-view";
import { mapsUrl, splitPath, type Point } from "@/features/instructor/route-view";
import type { RouteMapData } from "@/features/instructor/route-data";

export type StopTone = "done" | "next" | "absent";
export type MapStop = { id: string; number: number; point: Point; tone: StopTone };

const colour: Record<StopTone, string> = { done: "#17603f", next: "#151515", absent: "#9a2f27" };

/** Markers and lines for the instructor's route: numbered stops, the car, and the road line solid behind / dashed ahead. */
export function routeLayers(data: RouteMapData, stops: MapStop[], active?: string) {
  const markers: MapMarker[] = stops.map((s) => ({
    id: s.id, lng: s.point[0], lat: s.point[1], label: String(s.number), shape: "dot", color: colour[s.tone], ring: s.tone !== "done",
    title: active === s.id ? "Selected stop" : undefined,
  }));
  if (data.position) markers.push({ id: "car", lat: data.position.lat, lng: data.position.lng, shape: "car", heading: data.position.heading ?? 0 });
  const allDone = stops.length > 0 && stops.every((s) => s.tone !== "next");
  const anchor: Point | null = allDone ? null : data.position ? [data.position.lng, data.position.lat] : [...stops].reverse().find((s) => s.tone === "done")?.point ?? null;
  const lines: MapLine[] = data.paths.flatMap((path, i) => {
    const { behind, ahead } = splitPath(path, anchor);
    return [
      ...(behind.length > 1 ? [{ id: `behind-${i}`, coordinates: behind, width: 4, opacity: 0.95 }] : []),
      ...(ahead.length > 1 ? [{ id: `ahead-${i}`, coordinates: ahead, width: 4, dashed: true, opacity: 0.55 }] : []),
    ];
  });
  return { markers, lines, fitKey: stops.map((s) => s.id).join(",") + ":" + data.paths.length };
}

/** The home map card: pill label top-left, "Open in maps" to the next pickup bottom-right. No zoom buttons. */
export function RouteCard({ data, stops, label, next }: { data: RouteMapData; stops: MapStop[]; label: string; next?: Point }) {
  const { markers, lines, fitKey } = routeLayers(data, stops);
  return (
    <section className="relative mt-2.5 h-[236px] overflow-hidden rounded-[28px] border bg-muted" aria-label="Route map">
      <MapView className="absolute inset-0 h-full rounded-none ring-0" controls={false} markers={markers} lines={lines} fitKey={fitKey} />
      <div className="absolute top-2.5 left-2.5 flex h-7 items-center rounded-full bg-card px-[11px] text-[11px] font-medium shadow-sm">{label}</div>
      {next && <a href={mapsUrl(next)} target="_blank" rel="noopener" aria-label="Open in maps"
        className="absolute right-2.5 bottom-2.5 grid size-[34px] place-items-center rounded-full bg-primary text-primary-foreground"><Navigation size={14} aria-hidden="true" /></a>}
    </section>
  );
}
