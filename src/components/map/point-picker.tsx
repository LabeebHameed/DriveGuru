"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MapPinIcon } from "lucide-react";
import { haversineKm } from "@/server/geo/haversine";
import { SCHOOL, type LatLng } from "@/server/geo/school";
import { cn } from "@/lib/utils";
import { MapView, type MapMarker } from "./map-view";

/**
 * Pick a pickup point on the map. Click or drag the pin; the form posts `pickupLat`, `pickupLng` and,
 * when the point is beyond the service radius, the "Allow outside service area" tick (`outsideAreaOverride`).
 * The server checks the radius again, so this is guidance, not the rule.
 */
export function PointPicker({
  initial,
  initialOverride = false,
  latName = "pickupLat",
  lngName = "pickupLng",
  overrideName = "outsideAreaOverride",
  className,
}: {
  initial?: LatLng | null;
  initialOverride?: boolean;
  latName?: string;
  lngName?: string;
  overrideName?: string;
  className?: string;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [point, setPoint] = useState<LatLng | null>(initial ?? null);
  const [override, setOverride] = useState(initialOverride);

  // A parent form's reset (after "Add enquiry") clears the pin too.
  useEffect(() => {
    const form = root.current?.closest("form");
    const reset = () => {
      setPoint(initial ?? null);
      setOverride(initialOverride);
    };
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
  }, [initial, initialOverride]);

  const distanceKm = point ? haversineKm(SCHOOL, point) : null;
  const outside = distanceKm !== null && distanceKm > SCHOOL.radiusKm;

  const markers = useMemo<MapMarker[]>(
    () => [
      { id: "school", lat: SCHOOL.lat, lng: SCHOOL.lng, label: "S", shape: "square", color: "#17603f", title: "School" },
      ...(point ? [{ id: "pin", lat: point.lat, lng: point.lng, shape: "pin" as const, draggable: true, color: outside ? "#9a2f27" : "#17603f" }] : []),
    ],
    [point, outside],
  );

  return (
    <div ref={root} className={cn("flex flex-col gap-2", className)}>
      <input type="hidden" name={latName} value={point ? point.lat.toFixed(6) : ""} />
      <input type="hidden" name={lngName} value={point ? point.lng.toFixed(6) : ""} />
      <MapView
        serviceArea
        markers={markers}
        // Keep the view still after the first fit so dragging the pin does not zoom the map around.
        fit={!point}
        onClick={setPoint}
        onMarkerDrag={(markerId, p) => markerId === "pin" && setPoint(p)}
        className="h-64"
      />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
        <span className={cn("flex items-center gap-1.5", outside ? "text-destructive" : "text-muted-foreground")}>
          <MapPinIcon className="size-3.5" />
          {point && distanceKm !== null
            ? outside
              ? `${distanceKm.toFixed(1)} km from the school: outside the ${SCHOOL.radiusKm} km service area`
              : `${distanceKm.toFixed(1)} km from the school`
            : `Click the map to drop the pickup pin (service area: ${SCHOOL.radiusKm} km around the school)`}
        </span>
        <span className="flex items-center gap-3">
          {point ? (
            <button type="button" onClick={() => setPoint(null)} className="text-muted-foreground underline underline-offset-4 hover:text-foreground">
              Clear pin
            </button>
          ) : null}
          {outside ? (
            <label htmlFor={id} className="flex items-center gap-2 text-sm text-foreground">
              <input id={id} type="checkbox" name={overrideName} checked={override} onChange={(e) => setOverride(e.target.checked)} className="size-4 accent-primary" />
              Allow outside service area
            </label>
          ) : null}
        </span>
      </div>
    </div>
  );
}
