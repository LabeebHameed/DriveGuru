/** Stop status look, shared by the stop list, the map markers and the live panel. */
export type StopStatus = "pending" | "en_route" | "boarded" | "driving" | "driven" | "done" | "skipped";

export const STOP_LABEL: Record<StopStatus, string> = {
  pending: "Waiting",
  en_route: "En route",
  boarded: "Picked up",
  driving: "At the wheel",
  driven: "Driven",
  done: "Done",
  skipped: "Skipped",
};

/** Marker colours from the DriveGuru palette: grey waiting, green en route, amber picked up, black at the wheel, mid green driven, soft green done, red skipped. */
export const STOP_COLOR: Record<StopStatus, string> = {
  pending: "#6b6b66",
  en_route: "#17603f",
  boarded: "#b7791f",
  driving: "#151515",
  driven: "#5f9b7b",
  done: "#8fbfa4",
  skipped: "#9a2f27",
};

export const SHIFT_LABEL = { morning: "Morning", evening: "Evening" } as const;
