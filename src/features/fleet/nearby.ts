export function nearPickup([lon, lat]: [number, number], coords: Pick<GeolocationCoordinates, "longitude" | "latitude" | "accuracy">) {
  const radians = Math.PI / 180;
  const north = (coords.latitude - lat) * radians;
  const east = (coords.longitude - lon) * radians * Math.cos(lat * radians);
  return coords.accuracy <= 100 && Math.hypot(north, east) * 6371000 <= 300;
}
