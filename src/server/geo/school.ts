/** Where the school is and how far it serves (Kodungallur, Thrissur, Kerala). */
export const SCHOOL = { lat: 10.227, lng: 76.196, radiusKm: 10 } as const;

export type LatLng = { lat: number; lng: number };

export const isLatLng = (v: unknown): v is LatLng =>
  typeof v === "object" && v !== null && Number.isFinite((v as LatLng).lat) && Number.isFinite((v as LatLng).lng);
