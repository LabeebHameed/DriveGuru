export type HomeStatusInput = {
  ride?: { confirmed: unknown; driving: unknown; finished: unknown } | null;
  /** The instructor has arrived and is waiting for the learner to scan the car. */
  arrived: boolean;
  /** The car and learner's lesson on the day's route, when there is one. */
  live: { carName: string; hasPosition: boolean } | null;
  hasStops: boolean;
};

export type HomeStatus = { pill: string; chip: string; tone: "ok" | "warn" | "idle" };

/** What the home map pill and car card say, from the ride, check-in and route state. */
export function homeStatus({ ride, arrived, live, hasStops }: HomeStatusInput): HomeStatus {
  if (ride?.finished) return { pill: "Lesson completed · Awaiting drop-off", chip: "Completed", tone: "ok" };
  if (ride?.driving) return { pill: "Driving lesson in progress", chip: "Driving", tone: "ok" };
  if (ride?.confirmed) return { pill: "Picked up · Waiting to drive", chip: "On board", tone: "ok" };
  if (ride) return { pill: "Awaiting instructor confirmation", chip: "Waiting", tone: "warn" };
  if (arrived) return { pill: "Your instructor has arrived", chip: "Arrived", tone: "warn" };
  if (live?.hasPosition) return { pill: `${live.carName} is on the way`, chip: "On the way", tone: "ok" };
  if (live) return { pill: `${live.carName} has not left yet`, chip: "Scheduled", tone: "idle" };
  return { pill: hasStops ? "Your pickup and drop-off" : "Set your pickup and drop-off", chip: "Scheduled", tone: "idle" };
}
