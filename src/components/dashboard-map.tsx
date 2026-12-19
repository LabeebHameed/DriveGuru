"use client";

import { useState } from "react";
import { CarFront, LocateFixed, MapPin, Minus, Plus, Route, School } from "lucide-react";

const places = [
  { name: "Driving school", description: "Start and finish point", x: 27, y: 70, Icon: School },
  { name: "Practice area", description: "Turns, parking and road confidence", x: 70, y: 33, Icon: MapPin },
  { name: "Training vehicle", description: "Sample vehicle position", x: 49, y: 46.2, Icon: CarFront },
] as const;

export function DashboardMap({ vehicleName }: { vehicleName?: string }) {
  const [zoomStep, setZoomStep] = useState(0);
  const [showRoute, setShowRoute] = useState(true);
  const [selected, setSelected] = useState(2);
  const place = places[selected] ?? places[2];

  return (
    <div>
      <div className="relative fleet-map-canvas w-full overflow-hidden border-y bg-[#edf1f5]">
        <div
          className="relative size-full origin-center motion-safe:transition-transform motion-safe:duration-200"
          style={{ transform: `scale(${1 + zoomStep * 0.2})` }}
        >
          <svg viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true" className="size-full">
            <rect width="800" height="420" fill="#eef2f5" />
            <g fill="#e2e8ee" stroke="#edf2f6" strokeWidth="3">
              <rect x="38" y="35" width="119" height="71" rx="12" />
              <rect x="195" y="32" width="100" height="83" rx="12" />
              <rect x="340" y="29" width="110" height="80" rx="12" />
              <rect x="39" y="153" width="119" height="93" rx="12" />
              <rect x="199" y="153" width="100" height="93" rx="12" />
              <rect x="342" y="151" width="112" height="94" rx="12" />
              <rect x="39" y="326" width="115" height="71" rx="12" />
              <rect x="258" y="325" width="171" height="69" rx="12" />
              <rect x="496" y="231" width="103" height="126" rx="12" />
              <rect x="641" y="219" width="123" height="84" rx="12" />
            </g>
            <path d="M490 18H743V103H620V171H492Z" fill="#dce8df" />
            <path d="M656 420C610 350 756 321 800 355" stroke="#d7e5f0" strokeWidth="52" fill="none" />
            <g stroke="#ffffff" strokeWidth="15" fill="none" strokeLinejoin="round">
              <path d="M0 130H800M0 277H476L621 188H800M178 0V420M320 0V277M475 0V420M621 0V420" />
              <path d="M0 309L800 75" strokeWidth="20" />
            </g>
            {showRoute && (
              <>
                <path
                  d="M216 294H178V257L560 145V139"
                  stroke="#ffffff"
                  strokeWidth="12"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M216 294H178V257L560 145V139"
                  stroke="var(--primary)"
                  strokeWidth="5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}
          </svg>

          <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-[10px] font-medium tracking-wide text-muted-foreground sm:text-xs">
            <span className="absolute top-[26%] left-[5.5%]">School Road</span>
            <span className="absolute top-[70%] left-[35%]">Central Avenue</span>
            <span className="absolute top-[12%] left-[66%]">Green Park</span>
          </div>

          {places.map(({ name, x, y, Icon }, index) => {
            const isSelected = selected === index;
            return (
              <button
                key={name}
                type="button"
                className={
                  isSelected
                    ? "absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm"
                    : "absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm hover:bg-secondary"
                }
                style={{ left: `${x}%`, top: `${y}%` }}
                aria-label={index === 2 && vehicleName ? vehicleName : name}
                aria-pressed={isSelected}
                onClick={() => setSelected(index)}
                title={name}
              >
                <Icon className="size-4" />
              </button>
            );
          })}
        </div>

        <span className="absolute bottom-3 left-3 rounded-md border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground">
          Sample map
        </span>

        <div
          className="absolute right-3 top-3 flex rounded-lg border bg-card shadow-xs"
          role="group" aria-label="Map controls"
        >
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoomStep === 3}
            onClick={() => setZoomStep(step => Math.min(3, step + 1))}
            className="grid size-10 place-items-center rounded-l-lg text-foreground hover:bg-muted disabled:opacity-40"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoomStep === 0}
            onClick={() => setZoomStep(step => Math.max(0, step - 1))}
            className="grid size-10 place-items-center border-l text-foreground hover:bg-muted disabled:opacity-40"
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Reset map view"
            onClick={() => {
              setZoomStep(0);
              setSelected(2);
            }}
            className="grid size-10 place-items-center rounded-r-lg border-l text-foreground hover:bg-muted"
          >
            <LocateFixed className="size-3.5" />
          </button>
        </div>

      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-1.5">
        <div className="flex min-w-0 items-center gap-2.5" aria-live="polite">
          <place.Icon aria-hidden className="size-4 shrink-0 text-primary"/>
          <div className="min-w-0">
            <strong className="block text-sm font-medium wrap-anywhere">{selected === 2 && vehicleName ? vehicleName : place.name}</strong>
            <p className="text-xs text-muted-foreground">{place.description}</p>
          </div>
        </div>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-secondary aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          aria-pressed={showRoute}
          onClick={() => setShowRoute(current => !current)}
        >
          <Route aria-hidden className="size-4"/>
          Sample route
        </button>
      </div>
    </div>
  );
}
