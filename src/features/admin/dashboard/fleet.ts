import { position, school, street, unitsPerKm } from "./geography";

import { pointOnRoad, type RoadRoutes } from "./road-routes";

export const statuses = ["All", "Active", "Idle", "Maintenance", "Offline"] as const;
export type Status = typeof statuses[number];

type Vehicle = {
  id: string;
  plate: string;
  type: string;
  model: string;
  status: Exclude<Status, "All">;
  instructor: string;
  student: string;
  lesson: string;
  location: string;
  speed: number;
  minutes: number;
  road: ReturnType<typeof street>;
};

export const lessonDuration = 45;

const fleet: Vehicle[] = [
  { id: "DG-048", plate: "KL 07 AX 4821", type: "Hatchback", model: "Maruti Swift", status: "Active",
    instructor: "Dawn Thomas", student: "Priya Menon", lesson: "City driving", location: "Palarivattom",
    speed: 36, minutes: 18, road: street(-1, 2, false, true) },
  { id: "DG-012", plate: "KL 07 BM 6712", type: "Sedan", model: "Honda City", status: "Active",
    instructor: "Meera Nair", student: "Yasin Ali", lesson: "Lane changes", location: "Edappally",
    speed: 48, minutes: 31, road: street(0, -2, true) },
  { id: "DG-023", plate: "KL 07 CL 3223", type: "SUV", model: "Hyundai Venue", status: "Active",
    instructor: "Rahul Raj", student: "Omkar Patil", lesson: "Hill start", location: "Kakkanad",
    speed: 26, minutes: 12, road: street(2, -1, true) },
  { id: "DG-059", plate: "KL 07 DC 1659", type: "Hatchback", model: "Hyundai i20", status: "Active",
    instructor: "Anita Roy", student: "Neha Kapoor", lesson: "Parallel parking", location: "Kaloor",
    speed: 12, minutes: 24, road: street(-2, 1) },
  { id: "DG-081", plate: "KL 07 ES 2681", type: "Sedan", model: "Maruti Dzire", status: "Active",
    instructor: "Vikram Das", student: "Rohan Shah", lesson: "Highway driving", location: "Vyttila",
    speed: 56, minutes: 9, road: street(1, 2, false, true) },
  { id: "DG-035", plate: "KL 07 AB 2135", type: "Hatchback", model: "Tata Tiago", status: "Idle",
    instructor: "Sam Jose", student: "", lesson: "", location: "Marine Drive",
    speed: 0, minutes: 0, road: street(-2, -1) },
  { id: "DG-064", plate: "KL 07 CF 3364", type: "SUV", model: "Tata Nexon", status: "Maintenance",
    instructor: "", student: "", lesson: "", location: "Service centre",
    speed: 0, minutes: 0, road: street(1, -2) },
  { id: "DG-077", plate: "KL 07 BH 1577", type: "Hatchback", model: "Maruti Swift", status: "Offline",
    instructor: "", student: "", lesson: "", location: "Thrippunithura",
    speed: 0, minutes: 0, road: street(2, 1) },
];

export const fleetSize = fleet.length;
export const periods = ["Today", "Last 7 days", "Last 30 days"] as const;
export const completedLessons = [16, 125, 513];
export const lessonVehicles = fleet.filter(v => v.status === "Active" && v.lesson);
export const instructors = [...new Set(lessonVehicles.map(v => v.instructor))];
export const students = [...new Set(lessonVehicles.map(v => v.student))];
export const vehicleTypes = [...new Set(fleet.map(v => v.type))];

export function snapshot(elapsedSeconds: number, routes?: RoadRoutes) {
  return fleet.flatMap((vehicle, index) => {
    const route = routes?.[vehicle.id];
    if (routes && !route) return [];
    const moving = vehicle.status === "Active";
    const phase = elapsedSeconds / 9 + index;
    const travel = moving
      ? (vehicle.speed * elapsedSeconds + 72 * (Math.cos(index) - Math.cos(phase))) * unitsPerKm / 3600
      : 0;
    const mockPhase = elapsedSeconds / 57 + index;
    const mockProgress = moving ? .5 + .38 * Math.sin(mockPhase) : .5;
    const mockBackwards = moving && Math.cos(mockPhase) < 0;
    const point = route
      ? pointOnRoad(route, travel + (moving ? route.length * .25 : 0))
      : position(vehicle.road, mockProgress);
    const distance = Math.hypot(point.x - school.x, point.y - school.y) / unitsPerKm;
    const minutes = moving ? vehicle.minutes - Math.floor(elapsedSeconds / 60) : 0;
    return [{
      ...vehicle, ...point, minutes, distance,
      angle: point.angle + (!route && mockBackwards ? 180 : 0),
      routeLine: route?.points ?? vehicle.road,
    }];
  });
}
export type Reading = ReturnType<typeof snapshot>[number];

export function lessonTime(minutes: number) {
  if (minutes === 0) return "Ending now";
  return minutes < 0 ? `${-minutes} min over` : `${minutes} min left`;
}

export function alertFor(vehicle: Reading) {
  if (vehicle.status === "Offline") return "Signal lost · Last known position";
  if (vehicle.status === "Maintenance") return "In service · No lessons available";
  if (vehicle.distance > 10) return "Outside the 10 km school radius";
  if (vehicle.status !== "Active") return null;
  if (vehicle.minutes < 0) return "Lesson running over · Check with instructor";
  if (vehicle.minutes <= 10) return "Lesson ending · Return to school";
  return null;
}
