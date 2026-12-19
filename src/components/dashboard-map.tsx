"use client";

import { useId, useState } from "react";
import { CarFront, LocateFixed, MapPin, Minus, Plus, Route, School } from "lucide-react";

const places = [
  { name: "Driving school", description: "Start and finish point", x: 27, y: 70, Icon: School },
  { name: "Practice area", description: "Turns, parking and road confidence", x: 70, y: 33, Icon: MapPin },
  { name: "Training vehicle", description: "Sample vehicle position", x: 49, y: 46.2, Icon: CarFront },
] as const;

export function DashboardMap({ vehicleName }: { vehicleName?: string }) {
  const titleId = useId();
  const [zoom, setZoom] = useState(1);
  const [showRoute, setShowRoute] = useState(true);
  const [selected, setSelected] = useState(2);
  const place = places[selected] ?? places[2];

  return (
    <section className="flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card" aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-4 border-b border-border/80 px-5 py-3.5">
        <div>
          <h3 id={titleId} className="text-sm font-medium tracking-[-0.01em] text-foreground">
            Training map
          </h3>
          <p className="text-xs text-muted-foreground">Sample route &amp; practice area</p>
        </div>
        <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
          Sample locations
        </span>
      </div>

      <div className="relative aspect-[800/420] min-h-56 w-full overflow-hidden bg-muted/40">
        <div
          className="relative size-full origin-center transition-transform duration-200"
          style={{ transform: `scale(${zoom})` }}
        >
          <svg viewBox="0 0 800 420" preserveAspectRatio="none" aria-hidden="true" className="size-full">
            <rect width="800" height="420" fill="#f4f4f1" />
            <g fill="#e8e8e2" stroke="#eeeeea" strokeWidth="3">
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
            <path d="M490 18H743V103H620V171H492Z" fill="#dce6dc" />
            <path d="M656 420C610 350 756 321 800 355" stroke="#d4e2e6" strokeWidth="52" fill="none" />
            <g stroke="#ffffff" strokeWidth="19" fill="none" strokeLinejoin="round">
              <path d="M0 130H800M0 277H476L621 188H800M178 0V420M320 0V277M475 0V420M621 0V420" />
              <path d="M0 309L800 75" strokeWidth="24" />
            </g>
            <g fill="#7c7d74" fontSize="11" fontFamily="sans-serif" letterSpacing="2">
              <text x="44" y="124">SCHOOL ROAD</text>
              <text x="280" y="300">CENTRAL AVENUE</text>
              <text x="525" y="65" fill="#5e7261">GREEN PARK</text>
              <text x="660" y="264">EAST SIDE</text>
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
                  stroke="#0f766e"
                  strokeWidth="5"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}
          </svg>

          {places.map(({ name, x, y, Icon }, index) => {
            const isSelected = selected === index;
            return (
              <button
                key={name}
                type="button"
                className={
                  isSelected
                    ? "absolute grid size-10 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground shadow-md transition-transform hover:scale-105"
                    : "absolute grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-border bg-card text-foreground shadow-sm transition-transform hover:scale-105"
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

        <button
          type="button"
          className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-xs backdrop-blur-sm transition-colors hover:bg-muted"
          aria-pressed={showRoute}
          onClick={() => setShowRoute(!showRoute)}
        >
          <Route className="size-3.5" />
          {showRoute ? "Hide route" : "Show route"}
        </button>

        <div
          className="absolute right-3 bottom-3 flex flex-col overflow-hidden rounded-lg border border-border bg-card/95 shadow-xs backdrop-blur-sm"
          aria-label="Map controls"
        >
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 1.6}
            onClick={() => setZoom(Math.min(1.6, zoom + 0.2))}
            className="grid size-8 place-items-center text-foreground transition-colors hover:bg-muted disabled:opacity-40"
          >
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom <= 1}
            onClick={() => setZoom(Math.max(1, zoom - 0.2))}
            className="grid size-8 place-items-center border-t border-border text-foreground transition-colors hover:bg-muted disabled:opacity-40"
          >
            <Minus className="size-4" />
          </button>
          <button
            type="button"
            aria-label="Reset map view"
            onClick={() => {
              setZoom(1);
              setSelected(2);
            }}
            className="grid size-8 place-items-center border-t border-border text-foreground transition-colors hover:bg-muted"
          >
            <LocateFixed className="size-3.5" />
          </button>
        </div>

        <span className="sr-only">Illustrative map with sample locations</span>
      </div>

      <div className="flex items-center gap-3 border-t border-border/80 bg-card px-5 py-3" aria-live="polite">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          <place.Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block truncate text-sm font-medium text-foreground">
            {selected === 2 && vehicleName ? vehicleName : place.name}
          </strong>
          <p className="truncate text-xs text-muted-foreground">{place.description}</p>
        </div>
      </div>
    </section>
  );
}
