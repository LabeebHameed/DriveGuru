/** Pure helpers for the instructor's route map and lists. Points are [lng, lat]. */
export type Point = [number, number];

/** Splits a road line at the vertex nearest `anchor`: solid behind, dashed ahead. No anchor = all behind. */
export function splitPath(path: Point[], anchor: Point | null): { behind: Point[]; ahead: Point[] } {
  if (!anchor || path.length < 2) return { behind: path, ahead: [] };
  let best = 0;
  let distance = Infinity;
  path.forEach(([x, y], i) => {
    const d = (x - anchor[0]) ** 2 + (y - anchor[1]) ** 2;
    if (d < distance) { distance = d; best = i; }
  });
  return { behind: path.slice(0, best + 1), ahead: path.slice(best) };
}

/** Google Maps directions to a point (opens the maps app on a phone). */
export function mapsUrl([lng, lat]: Point) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

/** 270 -> "4 h 30 m", 45 -> "45 m", 120 -> "2 h". */
export function hoursMinutes(minutes: number) {
  const total = Math.max(0, Math.round(minutes));
  const h = Math.floor(total / 60), m = total % 60;
  return [h ? `${h} h` : "", m || !h ? `${m} m` : ""].filter(Boolean).join(" ");
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts.at(-1)![0]! : "")).toUpperCase() || "?";
}
