import { CarFront, MapPin, ArrowUpRight } from "lucide-react";
import type { Pickup } from "@/features/student/check-in";

// Web Mercator coordinates in tile units at zoom zero.
function project([lon, lat]: [number, number]) {
  const radians = Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI / 180;
  return [(lon + 180) / 360, (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2] as const;
}

export function RouteMap({ label, route }: Pickup) {
  const coordinates = route.map(project);
  const xs = coordinates.map(([x]) => x);
  const ys = coordinates.map(([, y]) => y);
  const west = Math.min(...xs), north = Math.min(...ys);
  const width = Math.max(...xs) - west, height = Math.max(...ys) - north;
  const zoom = Math.max(0, Math.min(18, Math.floor(Math.log2(Math.min(300 / width, 160 / height) / 256))));
  const scale = 256 * 2 ** zoom;
  const left = (west + width / 2) * scale - 200;
  const top = (north + height / 2) * scale - 140;
  const points = coordinates.map(([x, y]) => [x * scale - left, y * scale - top] as const);
  const [x, y] = points[0]!;
  const [endX, endY] = points.at(-1)!;
  const [lon, lat] = route.at(-1)!;
  const tiles = [];
  for (let i = Math.floor(left / 256); i * 256 < left + 400; i++) {
    for (let j = Math.floor(top / 256); j * 256 < top + 280; j++) {
      if (i < 0 || j < 0 || i >= 2 ** zoom || j >= 2 ** zoom) continue;
      tiles.push(<image key={i + "-" + j} width="256.5" height="256.5"
        x={i * 256 - left} y={j * 256 - top}
        href={`https://tile.openstreetmap.org/${zoom}/${i}/${j}.png`} />);
    }
  }
  return (
    <div className="overflow-hidden self-center rounded-2xl bg-accent-tint text-primary">
      <div className="relative">
        <svg viewBox="0 0 400 280" className="block w-full" role="img" aria-label={`Pickup route to ${label}`}>
          {tiles}
          <g fill="none" strokeLinejoin="round" strokeLinecap="round">
            <polyline points={points.join(" ")} stroke="white" strokeWidth="10" />
            <polyline points={points.join(" ")} stroke="currentColor" strokeWidth="5" />
          </g>
          <circle cx={x} cy={y} r="19" fill="currentColor" stroke="white" strokeWidth="3" />
          <CarFront x={x-11} y={y-11} size={22} color="white" />
          <MapPin x={endX-20} y={endY-39} size={40} fill="#bc3f21" color="white" />
        </svg>
        <a className="absolute right-0 bottom-0 bg-white/95 px-1.5 text-[11px] text-black"
          href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
      </div>
      <a className="flex items-center gap-3 p-3 text-sm"
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`}>
        <MapPin size={20} />
        <span><span className="block text-xs">Pickup point</span><strong>{label}</strong></span>
        <ArrowUpRight className="ml-auto" size={18} />
      </a>
    </div>
  );
}
