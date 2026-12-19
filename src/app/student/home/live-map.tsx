"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LocateFixed } from "lucide-react";
import { MapView, type MapLine, type MapMarker } from "@/components/map/map-view";
import { cn } from "@/lib/utils";

/**
 * The home map card: a MapLibre map with a status pill and a recenter button; the floating car card comes in as
 * children. While the car is out the page refreshes every few seconds to pull its newest GPS fix.
 */
export function LiveMap({ markers, lines, pill, tone, fitKey, refreshMs, children }: {
  markers: MapMarker[];
  lines: MapLine[];
  pill: string;
  tone: "ok" | "warn" | "idle";
  /** Changes when the set of things on the map changes; recentring bumps it too. */
  fitKey: string;
  refreshMs: number | null;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [recentred, setRecentred] = useState(0);

  useEffect(() => {
    if (!refreshMs) return;
    const timer = setInterval(() => {
      if (!document.hidden) startTransition(() => router.refresh());
    }, refreshMs);
    return () => clearInterval(timer);
  }, [refreshMs, router]);

  return (
    <section aria-label="Live map" className="relative h-96 overflow-hidden rounded-[28px] border bg-muted">
      <MapView markers={markers} lines={lines} controls={false} fit fitKey={`${fitKey}:${recentred}`} fitPadding={{ top: 56, right: 40, bottom: 150, left: 40 }} attribution="top-right"
        className="h-full rounded-none ring-0" />
      <p role="status" className="absolute top-3 left-3 flex h-[30px] max-w-[70%] items-center gap-2 rounded-full bg-card px-3 text-xs font-medium shadow-sm">
        <span className={cn("size-[7px] shrink-0 rounded-full",
          tone === "ok" ? "bg-primary shadow-[0_0_0_3px_var(--accent-tint)]" : tone === "warn" ? "bg-warn shadow-[0_0_0_3px_var(--warn-tint)]" : "bg-muted-foreground")} />
        <span className="truncate">{pill}</span>
      </p>
      <button type="button" aria-label="Recentre map" onClick={() => setRecentred(n => n + 1)}
        className="absolute top-12 right-3 grid size-9 place-items-center rounded-full bg-card text-primary shadow-sm">
        <LocateFixed size={16} aria-hidden="true" />
      </button>
      {children}
    </section>
  );
}
