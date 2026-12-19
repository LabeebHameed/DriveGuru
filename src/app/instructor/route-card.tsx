"use client";

import { useState } from "react";
import { LocateFixed, Navigation } from "lucide-react";
import { MapView, type MapLine, type MapMarker } from "@/components/map/map-view";
import { mapsUrl, splitPath, type Point } from "@/features/instructor/route-view";
import type { RouteMapData } from "@/features/instructor/route-data";

export type StopTone = "done" | "next" | "absent";
export type MapStop = { id: string; number: number; point: Point; tone: StopTone };

const colour: Record<StopTone, string> = { done: "#17603f", next: "#151515", absent: "#9a2f27" };

/** Markers and lines for the instructor's route: numbered stops, the car, and the road line solid behind / dashed ahead. */
export function routeLayers(data: RouteMapData, stops: MapStop[], active?: string, dark = false) {
  const markers: MapMarker[] = stops.map((s) => ({
    id: s.id, lng: s.point[0], lat: s.point[1], label: String(s.number), shape: "dot", color: active === s.id ? "#08745e" : colour[s.tone], ring: s.tone !== "done" && active !== s.id,
    title: active === s.id ? "Selected stop" : undefined,
  }));
  if (data.position) markers.push({ id: "car", lat: data.position.lat, lng: data.position.lng, shape: "car", heading: data.position.heading ?? 0 });
  const allDone = stops.length > 0 && stops.every((s) => s.tone !== "next");
  const anchor: Point | null = allDone ? null : data.position ? [data.position.lng, data.position.lat] : [...stops].reverse().find((s) => s.tone === "done")?.point ?? null;
  const color = dark ? "#f2fca9" : "#08745e";
  const lines: MapLine[] = data.paths.flatMap((path, i) => {
    const { behind, ahead } = splitPath(path, anchor);
    return [
      ...(behind.length > 1 ? [{ id: `behind-${i}`, coordinates: behind, color, width: 5, dashed: data.estimated }] : []),
      ...(ahead.length > 1 ? [{ id: `ahead-${i}`, coordinates: ahead, color, width: 5, dashed: true, opacity: 0.95 }] : []),
    ];
  });
  return { markers, lines, fitKey: stops.map(s => s.id + ":" + s.point).join("|") + ":" + data.paths.length };
}

export function RouteCard({ data, stops, label, next, selected, dark }: {
  data: RouteMapData; stops: MapStop[]; label: string; next?: Point; selected?: string; dark: boolean;
}) {
  const [fitRequest, refit] = useState(0);
  const { markers, lines, fitKey } = routeLayers(data, stops, selected, dark);
  const theme = dark ? "dark" : "light";
  return <section className="route-map" aria-label="Route map">
    <div className="route-canvas">
      {markers.length || lines.length ? <>
        <MapView key={theme} theme={theme} className="h-full rounded-none ring-0"
          markers={markers} lines={lines} fitKey={fitKey} fitRequest={fitRequest}
          fitPadding={{ top: 68, right: 78, bottom: 60, left: 46 }} />
        <button className="route-fit" aria-label="Fit route" title="Fit route" onClick={() => refit(n => n + 1)}>
          <LocateFixed size={18}/>
        </button>
      </> : <p className="grid h-full place-items-center text-sm text-muted-foreground">No stops mapped</p>}
      <span className="route-label">{label}</span>
    </div>
    <footer>
      <div className="grid gap-1">
        {data.estimated && <span>Estimated route</span>}
        {data.position && <span>Last position · {new Date(data.position.recordedAt).toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
        })} IST</span>}
      </div>
      {next && <a href={mapsUrl(next)} target="_blank" rel="noopener">
        <Navigation size={15} />Navigate
      </a>}
    </footer>
  </section>;
}
