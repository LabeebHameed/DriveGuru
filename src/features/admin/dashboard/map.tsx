import { ThemeContext } from "@/components/shell/admin-theme";
import { memo, useContext, useEffect, useMemo, useImperativeHandle, useRef, useState, type CSSProperties, type PointerEvent, type Ref } from "react";
import {
  IconCurrentLocation as LocateFixed,
  IconMapPin as MapPin,
  IconMinus as Minus,
  IconMouse as Mouse,
  IconPlus as Plus,
  IconMaximize as Scan,
  IconZoomIn as ZoomIn
} from "@tabler/icons-react";
import { paintCity, radius, school, unitsPerKm, type Point } from "./geography";
import { lessonTime, type Reading } from "./fleet";
import { Car, Compass, Instruments } from "./instruments";
import type { RoadRoutes } from "./road-routes";
import { MapboxBasemap } from "./mapbox-basemap";


type View = Point & { zoom: number; follow?: string; autoZoom?: boolean; fit?: boolean; schoolView?: boolean };
type Drag = { origin: Point; view: View; box: boolean };
type Props = {
  ref: Ref<{ center: (target: Reading) => void; fit: (fleet?: Reading[]) => void }>;
  vehicles: Reading[];
  routes?: RoadRoutes;
  basemapReady: boolean;
  setBasemapReady: (ready: boolean) => void;
  routesLoading: boolean;
  retryRoutes?: () => void;
  clearFilters: () => void;
  restoreFleet: () => void;
  selected?: Reading;
  showRadius: boolean;
  showTrail: boolean;
  showCard: boolean;
  select: (vehicle: Reading) => void;
};

// Zoom is pixels per local map unit. A unit is 1/30 km.
const maxFollowZoom = 24;
const maxZoom = 210;
function clampZoom(value: number) {
  return Math.min(maxZoom, Math.max(.15, value));
}

// Keep road geometry stable while the camera moves. Only the SVG viewport changes.
const RouteLine = memo(function RouteLine({ points, active, selected }: {
  points: Point[]; active: boolean; selected: boolean;
}) {
  return <polyline data-selected={selected} data-active={active} vectorEffect="non-scaling-stroke"
    points={points.map(p => `${p.x},${p.y}`).join(" ")} />;
});

export function FleetMap({ ref, vehicles, routes, basemapReady, setBasemapReady, routesLoading, retryRoutes, clearFilters, restoreFleet, selected, showRadius, showTrail, showCard, select }: Props) {
  const useBasemap = !!routes;
  const { dark } = useContext(ThemeContext);
  const canvas = useRef<HTMLCanvasElement>(null);
  const animation = useRef(0);
  const drag = useRef<Drag | null>(null);
  const [size, setSize] = useState({ width: 1200, height: 600 });
  const [position, setView] = useState<View>(() => ({ ...school, zoom: maxFollowZoom, autoZoom: true, follow: selected?.id, fit: !selected }));
  const [box, setBox] = useState<{ start: Point; end: Point }>();
  const [boxMode, setBoxMode] = useState(false);
  const [basemapFailed, setBasemapFailed] = useState(false);
  const [basemapAttempt, setBasemapAttempt] = useState(0);
  const { width, height } = size;
  // Keep the camera centred on the usable area beside the floating card.
  const inset = showCard && selected && width >= 820 ? Math.min(405, width * .34) : 0;
  const usable = width - inset;
  const mid = (width + inset) / 2;
  const carWidth = width < 600 ? 54 : 64;
  const hitSize = carWidth;
  const schoolZoom = Math.min(usable, height) / (radius * 2 + 68);
  function bounds(fleet: Reading[]): View {
    if (!fleet.length) return { ...school, zoom: schoolZoom };
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    for (const vehicle of fleet) {
      for (const point of vehicle.routeLine) {
        left = Math.min(left, point.x);
        right = Math.max(right, point.x);
        top = Math.min(top, point.y);
        bottom = Math.max(bottom, point.y);
      }
    }
    const padRight = width < 600 ? 0 : 64;
    const padBottom = width < 760 ? 48 : 0;
    const zoom = clampZoom(Math.min(
      (usable - 86 - padRight) / Math.max(1, right - left),
      (height - 86 - padBottom) / Math.max(1, bottom - top),
    ));
    return {
      x: (left + right + padRight / zoom) / 2,
      y: (top + bottom - padBottom / zoom) / 2,
      zoom,
    };
  }

  function followZoom(vehicle: Reading) {
    if (!basemapReady) return 3.5;
    // Allow room for a nearby marker and the floating map controls.
    const halfWidth = Math.max(1, usable / 2 - carWidth);
    const halfHeight = Math.max(1, height / 2 - carWidth - 32);
    let nearbyZoom = 0;
    for (const other of vehicles) {
      if (other.id === vehicle.id) continue;
      const separation = Math.max(
        Math.abs(other.x - vehicle.x) / halfWidth,
        Math.abs(other.y - vehicle.y) / halfHeight,
      );
      nearbyZoom = Math.max(nearbyZoom, 1 / separation);
    }
    return nearbyZoom ? clampZoom(Math.min(maxFollowZoom, nearbyZoom)) : maxFollowZoom;
  }

  const following = selected && position.follow === selected.id ? selected : undefined;
  const view: View = following
    ? { x: following.x, y: following.y, zoom: position.autoZoom ? followZoom(following) : position.zoom, follow: following.id }
    : position.fit ? bounds(vehicles)
    : position.schoolView || position.follow ? { ...school, zoom: schoolZoom }
    : position;
  const scale = view.zoom;
  const { x, y } = view;
  const camera = useMemo(() => ({ x: x - inset / (2 * scale), y }), [inset, scale, x, y]);

  function fly(target: View) {
    cancelAnimationFrame(animation.current);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setView(target);
      return;
    }
    const start = performance.now();
    function frame(now: number) {
      const elapsed = Math.max(0, now - start);
      const t = 1 - (1 - Math.min(1, elapsed / 650)) ** 3;
      // Interpolate in screen space so a large zoom never overshoots the car.
      const zoom = view.zoom * (target.zoom / view.zoom) ** t;
      const weight = view.zoom * (1 - t) / (view.zoom * (1 - t) + target.zoom * t);
      setView(t === 1 ? target : {
        x: target.x + (view.x - target.x) * weight,
        y: target.y + (view.y - target.y) * weight,
        zoom,
      });
      if (t < 1) animation.current = requestAnimationFrame(frame);
    }
    animation.current = requestAnimationFrame(frame);
  }

  useImperativeHandle(ref, () => ({
    center: vehicle => fly({
      x: vehicle.x, y: vehicle.y, follow: vehicle.id, autoZoom: true,
      zoom: followZoom(vehicle),
    }),
    fit: (fleet = vehicles) => fly({ ...bounds(fleet), fit: true }),
  }));

  useEffect(() => {
    const surface = canvas.current!;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width && height) setSize({ width, height });
    });
    observer.observe(surface);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(animation.current);
    };
  }, []);

  useEffect(() => {
    const surface = canvas.current!;
    if (useBasemap && basemapReady) return;
    const pixelRatio = Math.min(devicePixelRatio, 2);
    if (surface.width !== Math.round(width * pixelRatio) || surface.height !== Math.round(height * pixelRatio)) {
      surface.width = Math.round(width * pixelRatio);
      surface.height = Math.round(height * pixelRatio);
    }
    const ctx = surface.getContext("2d")!;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.translate(width / 2, height / 2);
    ctx.scale(scale, scale);
    ctx.translate(-camera.x, -camera.y);
    paintCity(ctx, camera, width / scale, height / scale, dark);
  }, [width, height, camera, scale, basemapReady, useBasemap, dark]);

  useEffect(() => {
    const surface = canvas.current!;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      cancelAnimationFrame(animation.current);
      const zoom = clampZoom(scale * Math.exp(-event.deltaY * .0016));
      const factor = 1 / scale - 1 / zoom;
      setView(following ? { x, y, zoom, follow: following.id } : {
        x: x + (event.offsetX - mid) * factor,
        y: y + (event.offsetY - height / 2) * factor,
        zoom,
      });
    }
    surface.addEventListener("wheel", wheel, { passive: false });
    return () => surface.removeEventListener("wheel", wheel);
  }, [mid, height, scale, x, y, following]);

  const screen = (point: Point) => ({
    left: mid + (point.x - view.x) * scale,
    top: height / 2 + (point.y - view.y) * scale,
  });
  const reset = () => fly({ ...school, zoom: schoolZoom, schoolView: true });
  const zoomBy = (factor: number) => {
    const zoom = clampZoom(view.zoom * factor);
    if (following) setView({ ...view, zoom });
    else fly({ ...view, zoom });
  };
  function pointer(event: PointerEvent<HTMLElement>, surface: HTMLCanvasElement) {
    const bounds = surface.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
  function startDrag(event: PointerEvent<HTMLElement>, surface: HTMLCanvasElement) {
    if (event.button !== 0) return;
    cancelAnimationFrame(animation.current);
    surface.setPointerCapture(event.pointerId);
    drag.current = { origin: pointer(event, surface), view, box: event.shiftKey || boxMode };
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const state = drag.current;
    if (!state) return;
    const end = pointer(event, event.currentTarget);
    if (state.box) {
      setBox({ start: state.origin, end });
      return;
    }
    setView({
      x: state.view.x + (state.origin.x - end.x) / scale,
      y: state.view.y + (state.origin.y - end.y) / scale,
      zoom: state.view.zoom,
    });
  }
  function release(event: PointerEvent<HTMLCanvasElement>) {
    const state = drag.current;
    drag.current = null;
    if (!state?.box) return;
    const end = pointer(event, event.currentTarget);
    const { origin } = state;
    const w = Math.abs(origin.x - end.x);
    const h = Math.abs(origin.y - end.y);
    if (Math.min(w, h) > 6) {
      fly({
        x: view.x + (origin.x + end.x - 2 * mid) / (2 * scale),
        y: view.y + (origin.y + end.y - height) / (2 * scale),
        zoom: clampZoom(view.zoom * Math.min(usable / w, height / h)),
      });
    }
    setBox(undefined);
    setBoxMode(false);
  }

  const groups: { location: ReturnType<typeof screen>; vehicles: Reading[] }[] = [];
  const focused = showCard ? selected : undefined;
  const ordered = focused
    ? [focused, ...vehicles.filter(vehicle => vehicle.id !== focused.id)]
    : vehicles;
  for (const vehicle of ordered) {
    const location = screen(vehicle);
    if (location.left < hitSize / 2 || location.left > width - hitSize / 2
      || location.top < hitSize / 2 || location.top > height - hitSize / 2) continue;
    const group = groups.find(candidate => Math.hypot(candidate.location.left - location.left, candidate.location.top - location.top) < carWidth * .75);
    if (group) group.vehicles.push(vehicle);
    else groups.push({ location, vehicles: [vehicle] });
  }

  const trails = focused ? [focused] : vehicles;
  const routeIds = showTrail ? trails.map(v => v.id).join(",") : "";
  const distance = [5, 2, 1, .5, .2, .1, .05, .02, .01].find(km => unitsPerKm * scale * km <= 110) ?? .01;
  return (
    <section className="fleet-map" data-box={boxMode} aria-label="Fleet map"
      onPointerDownCapture={event => {
        if (event.shiftKey && event.target instanceof Element
          && event.target.closest(".fleet-marker, .fleet-school") && canvas.current) {
          event.preventDefault();
          startDrag(event, canvas.current);
        }
      }}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        drag.current = null;
        setBox(undefined);
        setBoxMode(false);
      }}>
      <div className="fleet-map-surface" style={{ "--car-width": `${carWidth}px`, "--marker-hit": `${hitSize}px` } as CSSProperties}>
        {routes && <MapboxBasemap routes={routes} routeIds={routeIds} focused={focused?.id} dark={dark} key={basemapAttempt} onFailure={setBasemapFailed} center={camera} scale={scale} width={width} height={height} ready={basemapReady} onReady={setBasemapReady} />}
        <canvas className="fleet-map-input" ref={canvas} tabIndex={0} aria-label="Pan with arrows, zoom with plus or minus, reset with Home"
          style={{ cursor: boxMode ? "crosshair" : undefined }}
          onKeyDown={event => {
            const delta = 64 / scale;
            const moves: Record<string, Point> = {
              ArrowLeft: { x: -delta, y: 0 }, ArrowRight: { x: delta, y: 0 },
              ArrowUp: { x: 0, y: -delta }, ArrowDown: { x: 0, y: delta },
            };
            const moveBy = moves[event.key];
            if (moveBy) {
              event.preventDefault();
              const { x, y } = moveBy;
              fly({ x: view.x + x, y: view.y + y, zoom: scale });
            }
            if (event.key === "+" || event.key === "=") zoomBy(1.4);
            if (event.key === "-") zoomBy(1 / 1.4);
            if (event.key === "Home") { event.preventDefault(); reset(); }
          }}
          onPointerDown={event => startDrag(event, event.currentTarget)}
          onPointerMove={move} onPointerUp={release}
          onPointerCancel={() => { drag.current = null; setBox(undefined); }}
        />
        {showRadius && <div className="fleet-radius" style={{ ...screen(school), width: radius * 2 * scale }} />}
        {showTrail && !basemapReady && (
          <svg className="fleet-trail" data-close={scale > 5}
            viewBox={`${camera.x - width / (2 * scale)} ${camera.y - height / (2 * scale)} ${width / scale} ${height / scale}`}
            width={width} height={height} aria-hidden="true">
            {trails.map(vehicle => (
              <RouteLine key={vehicle.id} points={vehicle.routeLine} active={vehicle.status === "Active"}
                selected={vehicle.id === selected?.id} />
            ))}
          </svg>
        )}
        <button className="fleet-school" style={screen(school)} aria-label="Center on DriveGuru school"
          onClick={reset}>
          <MapPin size={17} aria-hidden /><span>DriveGuru{showRadius && " · 10 km"}</span>
        </button>
        {groups.map(({ location, vehicles: members }) => {
          const vehicle = members[0]!;
          const count = members.length;
          const preview = vehicle.lesson
            ? `${vehicle.lesson} · ${lessonTime(vehicle.minutes)}`
            : vehicle.location;
          const label = `${vehicle.id} · ${vehicle.status} · ${preview}`;
          return (
            <button key={vehicle.id} type="button" className="fleet-marker" data-state={vehicle.status}
              aria-label={count > 1 ? `${label} · ${count} nearby vehicles` : label}
              aria-pressed={showCard && selected?.id === vehicle.id} style={location}
              data-preview-below={location.top < 96}
              onClick={() => select(vehicle)}>
              <div style={{ transform: `rotate(${vehicle.angle.toFixed(2)}deg)` }}><Car type={vehicle.type} /></div>
              {count > 1 && <b className="fleet-marker-count">{count}</b>}
              <span>{vehicle.id} · {vehicle.status}<br />{preview}</span>
            </button>
          );
        })}
        {box && <div className="fleet-zoom-box" style={{
          left: Math.min(box.start.x, box.end.x), top: Math.min(box.start.y, box.end.y),
          width: Math.abs(box.start.x - box.end.x), height: Math.abs(box.start.y - box.end.y),
        }} />}
        {focused && <div className="fleet-follow" role="status">
          {following ? `Following ${following.id}` : <button onClick={() => select(focused)}>Follow {focused.id}</button>}
          <button onClick={restoreFleet}>Fit fleet</button>
        </div>}
        {showCard && selected && <Compass angle={selected.angle} />}
        {!vehicles.length && (
          <div className="fleet-empty">
            <p role="status">No vehicles match these filters</p>
            <button onClick={clearFilters}>Clear filters</button>
          </div>
        )}
        <div className="fleet-controls">
          <button title="Zoom out" onClick={() => zoomBy(1 / 1.4)} disabled={view.zoom <= .15}><Minus /></button>
          <button title="Zoom in" onClick={() => zoomBy(1.4)} disabled={view.zoom >= maxZoom}><Plus /></button>
          <button title="Reset to school" onClick={reset}><LocateFixed /></button>
          <button title="Drag to zoom" aria-pressed={boxMode} onClick={() => setBoxMode(!boxMode)}><ZoomIn /></button>
          <button title="Fit fleet" onClick={restoreFleet}><Scan /></button>
        </div>
        <footer>
          <div><Mouse size={14} />Scroll to zoom <span>·</span> Drag to pan <span>·</span> Shift + drag to zoom</div>
          <div><i style={{ width: unitsPerKm * scale * distance }} />{distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance} km`}</div>
          <div className="fleet-map-status">
            {useBasemap && basemapFailed ? (
              <button onClick={() => {
                setBasemapReady(false);
                setBasemapFailed(false);
                setBasemapAttempt(attempt => attempt + 1);
              }}>Retry Mapbox</button>
            ) : <span>{useBasemap && basemapReady ? "Kochi, India" : "Illustrated map"}</span>}
            {showTrail && !routesLoading && basemapReady && focused && !routes?.[focused.id] && <span>Road route unavailable for {focused.id}</span>}
            {routesLoading && <span>Loading road routes…</span>}
            {retryRoutes && <button onClick={retryRoutes}>Retry road routes</button>}
          </div>
        </footer>
      </div>
      {selected && showCard && (
        <div className="fleet-detail-pane">
          <Instruments key={selected.id} vehicle={selected} onClose={restoreFleet} />
        </div>
      )}
    </section>
  );
}
