"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useMapTheme } from "@/components/shell/driving-app";
import { LocateFixed } from "lucide-react";
import { MapView, type MapLine, type MapMarker } from "@/components/map/map-view";
import { cn } from "@/lib/utils";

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
  const theme = useMapTheme();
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
    <section aria-label="Live map" className="panel overflow-hidden md:col-start-1 md:row-span-2 md:row-start-1">
      <div className="flex min-h-14 items-center justify-between gap-2 px-4 py-1">
        <p role="status" className="flex items-center gap-2 text-sm font-semibold">
          <span className={cn("size-2 shrink-0 rounded-full",
            tone === "ok" ? "bg-primary" : tone === "warn" ? "bg-warn" : "bg-muted-foreground")} />
          {pill}
        </p>
        {!!markers.length && <button type="button" aria-label="Recentre map" onClick={() => setRecentred(n => n + 1)}
          className="grid size-11 shrink-0 place-items-center rounded-lg text-primary hover:bg-muted">
          <LocateFixed size={19} aria-hidden="true" />
        </button>}
      </div>
      {(markers.length > 0 || lines.length > 0) && <MapView key={theme} theme={theme} markers={markers}
        lines={lines.map(line => ({ ...line, color: theme === "dark" ? "#f2fca9" : "#08745e" }))}
        fitKey={fitKey + ":" + recentred} fitPadding={{ top: 48, right: 86, bottom: 50, left: 55 }}
        className="h-64 rounded-none ring-0 md:h-96" />}
      {children}
    </section>
  );
}
