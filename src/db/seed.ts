import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import nextEnv from "@next/env";
import { hashPassword } from "@/server/auth/password";
import { computeInvoice, invoiceStatus, type Line } from "@/server/billing/gst";
import { SKILLS, type SkillKey } from "@/server/domain/skills";
import { SCHOOL, type LatLng } from "@/server/geo/school";
import { isInServiceArea } from "@/server/geo/service-area";
import { addDays, daysBetween, learnerLicenceDates } from "@/server/licence/dates";
import { newQrSecret } from "@/server/routing/qr";
import { pickupOrder } from "@/server/routing/order";
import { MAX_RIDERS, MIN_STOPS } from "@/server/routing/route";
import { rerouteVehicle } from "@/server/routing/reroute";
import { isRunning } from "@/server/routing/running";
import { getDb } from "./client";
import {
  breakdowns,
  courses,
  enrollments,
  fines,
  fuelLogs,
  instructorLeave,
  instructorPayouts,
  invoiceItems,
  invoices,
  leads,
  lessonNotes,
  lessons,
  licenceCases,
  notifications,
  payments,
  pickups,
  practiceTests,
  practiceTestBookings,
  reportShares,
  reports,
  routes,
  studentDocuments,
  users,
  vehicleAssignments,
  vehiclePositions,
  vehicleServices,
  vehicles,
} from "./schema";

nextEnv.loadEnvConfig(process.cwd());

/*
 * Demo data for "FirstGear Driving School, Kodungallur" (Thrissur, Kerala). Everything is relative to today so the
 * dashboards always have "today", "this week" and "this month" data. Re-runnable.
 * Dev-only password shared by every seeded user: "driveguru".
 */
const SEED_PASSWORD = "driveguru";
const PLACEHOLDER_FILE = "data:text/plain;base64,ZGVtbw==";

// SEED_NOW (an ISO time) lets you seed as if it were another time of day; the demo is built around "now".
const now = process.env.SEED_NOW ? new Date(process.env.SEED_NOW) : new Date();
const pad = (n: number) => String(n).padStart(2, "0");

/** A date `days` from today at hh:mm local time. */
function at(days: number, hour: number, minute = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d;
}
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** YYYY-MM-DD for today +/- days. */
const dstr = (days: number) => ymd(at(days, 12));
/** Never in the future (for created/issued/paid timestamps). */
const past = (d: Date) => (d > now ? new Date(now.getTime() - 20 * 60_000) : d);

// Small deterministic RNG so reseeding gives the same demo every time.
let seedState = 20261219;
function rnd(): number {
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rint = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]!;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const phone = (n: number) => `+91 9${String(100000000 + ((n * 7654321) % 899999999)).padStart(9, "0")}`;
const id = (): string => randomUUID();

/** Kodungallur and its neighbourhood. Every locality lies inside the 10 km service radius. */
const AREAS: Record<string, { pin: string; lat: number; lng: number; roads: string[] }> = {
  "Kodungallur town": { pin: "680664", lat: 10.2252, lng: 76.1948, roads: ["Market Road", "Temple Road", "Court Road"] },
  Sringapuram: { pin: "680664", lat: 10.23, lng: 76.19, roads: ["Cheraman Road", "Sringapuram Junction", "Palace Road"] },
  Lokamaleswaram: { pin: "680664", lat: 10.233, lng: 76.201, roads: ["Temple Road", "Bypass Road", "Lokamaleswaram Junction"] },
  Kottappuram: { pin: "680667", lat: 10.208, lng: 76.215, roads: ["Fort Road", "Kottappuram Market Road", "Church Road"] },
  Methala: { pin: "680669", lat: 10.205, lng: 76.201, roads: ["Methala Junction", "Mosque Road", "Panchayat Road"] },
  Pullut: { pin: "680663", lat: 10.244, lng: 76.215, roads: ["Pullut Bridge Road", "NH 66 Service Road", "Temple Road"] },
  Edavilangu: { pin: "680671", lat: 10.245, lng: 76.172, roads: ["Edavilangu Road", "School Road", "Beach Road"] },
  Eriyad: { pin: "680666", lat: 10.2, lng: 76.16, roads: ["Eriyad Beach Road", "Mosque Road", "Market Road"] },
  Azhikode: { pin: "680666", lat: 10.187, lng: 76.165, roads: ["Azhikode Beach Road", "Muziris Road", "Church Road"] },
  Moothakunnam: { pin: "683516", lat: 10.176, lng: 76.208, roads: ["Ferry Road", "Moothakunnam Road", "Temple Road"] },
  Vellangallur: { pin: "680662", lat: 10.295, lng: 76.213, roads: ["Vellangallur Junction", "Market Road", "Canal Road"] },
  Puthenchira: { pin: "680682", lat: 10.27, lng: 76.245, roads: ["Puthenchira Road", "Church Road", "School Road"] },
  Mathilakam: { pin: "680685", lat: 10.292, lng: 76.165, roads: ["Mathilakam Road", "Temple Road", "Library Road"] },
  Mala: { pin: "680732", lat: 10.24, lng: 76.27, roads: ["Mala Market Road", "Church Road", "Kuzhur Road"] },
};
const AREA_NAMES = Object.keys(AREAS);
/** Walking round the school by bearing: neighbours in this list are neighbours on the map. */
const AREA_LOOP = [...AREA_NAMES].sort((a, b) => bearing(AREAS[a]!) - bearing(AREAS[b]!));
function bearing(p: LatLng): number {
  return Math.atan2(p.lng - SCHOOL.lng, p.lat - SCHOOL.lat);
}
const HOUSES = ["Kizhakkedath", "Puthenveettil", "Thekkedath", "Vadakkeveettil", "Pulikkal", "Kalarickal", "Chirayil", "Padinjarakkara", "Mannam", "Kunnathu", "Elavumkal", "Maliyekkal", "Ayyappath", "Cheruvathur", "Thottungal", "Madathil"];

// Own small RNG for map jitter so the rest of the demo data does not move when the map code changes.
let jitterState = 4711;
function jr(): number {
  jitterState = (jitterState + 0x6d2b79f5) | 0;
  let t = Math.imul(jitterState ^ (jitterState >>> 15), 1 | jitterState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** A point within ~300 m (each axis) of the locality centre. */
function jitter(area: string): LatLng {
  const c = AREAS[area]!;
  const dLat = ((jr() * 2 - 1) * 0.3) / 111.32;
  const dLng = ((jr() * 2 - 1) * 0.3) / (111.32 * Math.cos((c.lat * Math.PI) / 180));
  return { lat: Math.round((c.lat + dLat) * 1e6) / 1e6, lng: Math.round((c.lng + dLng) * 1e6) / 1e6 };
}
type Loc = { area: string; address: string; lat: number; lng: number };
/** A Kerala-style address and a pin inside the given locality. */
function locate(area: string): Loc {
  const a = AREAS[area]!;
  const p = jitter(area);
  const house = HOUSES[Math.floor(jr() * HOUSES.length)]!;
  const road = a.roads[Math.floor(jr() * a.roads.length)]!;
  return { area, address: `${house} House, ${road}, ${area} P.O., Thrissur ${a.pin}`, ...p };
}
/** Every in-area pin the seed writes goes through here: the seed refuses to produce a point outside 10 km. */
const pinsChecked: LatLng[] = [];
function inArea<T extends LatLng>(p: T, what: string): T {
  const r = isInServiceArea(p);
  if (!r.ok) throw new Error(`Seed point for ${what} is ${r.distanceKm.toFixed(1)} km from the school (limit ${SCHOOL.radiusKm} km)`);
  pinsChecked.push(p);
  return p;
}

const db = await getDb();

// ---------------------------------------------------------------------------
// Clear everything (children first), then insert.
// ---------------------------------------------------------------------------
await db.delete(pickups);
await db.delete(reports);
await db.delete(vehiclePositions);
await db.delete(vehicleAssignments);
await db.delete(reportShares);
await db.delete(notifications);
await db.delete(lessonNotes);
await db.delete(practiceTestBookings);
await db.delete(practiceTests);
await db.delete(fines);
await db.delete(payments);
await db.delete(invoiceItems);
await db.delete(invoices);
await db.delete(instructorPayouts);
await db.delete(studentDocuments);
await db.delete(licenceCases);
await db.delete(breakdowns);
await db.delete(fuelLogs);
await db.delete(vehicleServices);
await db.delete(lessons);
await db.delete(routes);
await db.delete(enrollments);
await db.delete(leads);
await db.delete(instructorLeave);
await db.delete(vehicles);
await db.delete(courses);
await db.delete(users);

async function insertAll(table: Parameters<typeof db.insert>[0], rows: unknown[]) {
  for (let i = 0; i < rows.length; i += 100) {
    await db.insert(table).values(rows.slice(i, i + 100) as never);
  }
}

const passwordHash = await hashPassword(SEED_PASSWORD);

// ---------------------------------------------------------------------------
// Courses
// ---------------------------------------------------------------------------
type CourseKey = "TW" | "CL" | "CP" | "RF";
const COURSES: Record<CourseKey, {
  id: string; name: string; vehicleType: "two_wheeler" | "car"; priceInr: number; lessonCount: number | null; lessonMinutes: number;
  description: string; simulatorSessions: number; includesPickup: boolean; includesTheory: boolean; includesLicence: boolean; govtFeeInr: number;
}> = {
  TW: { id: id(), name: "Two-Wheeler", vehicleType: "two_wheeler", priceInr: 3500, lessonCount: 10, lessonMinutes: 30, description: "10 half-hour scooter lessons with theory classes.", simulatorSessions: 0, includesPickup: false, includesTheory: true, includesLicence: false, govtFeeInr: 0 },
  CL: { id: id(), name: "Car Learner", vehicleType: "car", priceInr: 7500, lessonCount: 20, lessonMinutes: 45, description: "20 lessons in a dual-control car, pickup from home, theory and 4 simulator sessions.", simulatorSessions: 4, includesPickup: true, includesTheory: true, includesLicence: false, govtFeeInr: 0 },
  CP: { id: id(), name: "Car + Licence", vehicleType: "car", priceInr: 10500, lessonCount: 20, lessonMinutes: 45, description: "Car Learner plus full licence help: RTO paperwork, test booking and our car on test day. Government fees extra.", simulatorSessions: 4, includesPickup: true, includesTheory: true, includesLicence: true, govtFeeInr: 1350 },
  RF: { id: id(), name: "Refresher", vehicleType: "car", priceInr: 700, lessonCount: null, lessonMinutes: 60, description: "Pay-per-lesson refresher for licence holders who want confidence back.", simulatorSessions: 0, includesPickup: false, includesTheory: false, includesLicence: false, govtFeeInr: 0 },
};
await insertAll(courses, Object.values(COURSES).map((c) => ({ ...c, extraLessonPriceInr: 450 })));
const EXTRA_PRICE = 450;

// ---------------------------------------------------------------------------
// Users: admin + 10 instructors
// ---------------------------------------------------------------------------
const adminId = id();
const INSTRUCTORS = [
  { name: "Dawn", email: "dawn.instructor@driveguru.test", g: "female", shift: "morning", rate: 300, car: 0 },
  { name: "Sam", email: "sam.instructor@driveguru.test", g: "male", shift: "evening", rate: 280, car: 1 },
  { name: "Meera Menon", email: "meera.instructor@driveguru.test", g: "female", shift: "morning", rate: 320, car: 2 },
  { name: "Rahul Pillai", email: "rahul.instructor@driveguru.test", g: "male", shift: "both", rate: 350, car: 3 },
  { name: "Anita Varghese", email: "anita.instructor@driveguru.test", g: "female", shift: "evening", rate: 260, car: 4 },
  { name: "Vikram Nair", email: "vikram.instructor@driveguru.test", g: "male", shift: "morning", rate: 300, car: 5 },
  { name: "Sunita Kurup", email: "sunita.instructor@driveguru.test", g: "female", shift: "both", rate: 340, car: 7 },
  { name: "Imran Koya", email: "imran.instructor@driveguru.test", g: "male", shift: "evening", rate: 250, car: 8 },
  { name: "Ganesh Iyer", email: "ganesh.instructor@driveguru.test", g: "male", shift: "morning", rate: 270, car: 9 },
  { name: "Nitin Mathew", email: "nitin.instructor@driveguru.test", g: "male", shift: "evening", rate: 290, car: 10 },
] as const;
const SHIFT_WINDOW = { morning: [6 * 60, 13 * 60], evening: [13 * 60, 20 * 60], both: [6 * 60, 20 * 60] } as const;
const ins = INSTRUCTORS.map((x, i) => ({ ...x, id: id(), lo: SHIFT_WINDOW[x.shift][0], hi: SHIFT_WINDOW[x.shift][1], phone: phone(100 + i) }));
const GANESH = 8; // on sick leave today

await insertAll(users, [
  { id: adminId, name: "Admin", email: "admin@driveguru.test", role: "admin", passwordHash, phone: phone(1), gender: "male" },
  ...ins.map((i, ii) => ({
    id: i.id, name: i.name, email: i.email, role: "instructor", passwordHash, phone: i.phone, gender: i.g,
    shift: i.shift, hourlyRateInr: i.rate, address: `${AREA_NAMES[ii % AREA_NAMES.length]}, Kodungallur`, dateOfBirth: `${now.getFullYear() - rint(28, 45)}-0${rint(1, 9)}-1${rint(0, 9)}`,
  })),
]);

// ---------------------------------------------------------------------------
// Vehicles: 12 dual-control cars (idx 0-11), 6 scooters (idx 12-17)
// ---------------------------------------------------------------------------
const CAR_MODELS = ["Maruti Swift", "Hyundai i10", "Tata Tiago", "Maruti Alto K10", "Maruti Baleno", "Hyundai Grand i10", "Maruti Dzire", "Renault Kwid", "Maruti WagonR", "Hyundai Santro", "Tata Altroz", "Honda Amaze"];
const SCOOTER_MODELS = ["Honda Activa 125", "Honda Activa 6G", "TVS Jupiter", "Suzuki Access 125", "Honda Dio", "Hero Pleasure+"];
const CAR7 = 6; // broken down today
const CAR12 = 11; // spare car for lessons moved off Car 7
type Veh = { id: string; name: string; type: "car" | "two_wheeler"; reg: string; odo: number };
const VEH: Veh[] = [
  ...CAR_MODELS.map((m, i): Veh => ({ id: id(), name: `Car ${i + 1} – ${m}`, type: "car", reg: `KL47D${1100 + i * 37}`, odo: rint(24000, 68000) })),
  ...SCOOTER_MODELS.map((m, i): Veh => ({ id: id(), name: `Scooter ${i + 1} – ${m}`, type: "two_wheeler", reg: `KL47F${3400 + i * 41}`, odo: rint(9000, 31000) })),
];
const veh = (i: number) => VEH[i]!;

const lastService = new Map<number, string>();
const serviceRows: unknown[] = [];
const fuelRows: unknown[] = [];
VEH.forEach((v, i) => {
  const isCar = v.type === "car";
  // Regular service: Car 3 is due in 5 days (last done 85 days ago on a 90-day cycle).
  const svcAgo = i === 2 ? 85 : rint(20, 58);
  lastService.set(i, dstr(-svcAgo));
  serviceRows.push({ id: id(), vehicleId: v.id, servicedOn: dstr(-svcAgo), costInr: isCar ? rint(2200, 4500) : rint(900, 1600), odometerKm: v.odo - svcAgo * rint(12, 30), notes: "Periodic service: oil, filters, brake check" });
  if (i % 4 === 1) serviceRows.push({ id: id(), vehicleId: v.id, servicedOn: dstr(-rint(10, 50)), costInr: rint(1200, 5200), odometerKm: v.odo - rint(100, 600), notes: pick(["Tyre replacement", "Clutch cable adjusted", "Battery replaced", "AC / wiper repair"]) });
  const perFill = isCar ? 650 : 220;
  [-58, -46, -33, -20, -8].forEach((d, k) => {
    const litres = isCar ? rint(24, 34) : rint(4, 6);
    fuelRows.push({ id: id(), vehicleId: v.id, filledOn: dstr(d + rint(-2, 2)), litres, costInr: litres * rint(103, 106), odometerKm: v.odo - (4 - k) * perFill - rint(0, 40) });
  });
});

const vehicleRows = VEH.map((v, i) => ({
  id: v.id, name: v.name, type: v.type, regNumber: v.reg,
  status: i === CAR7 ? "breakdown" : i === 17 ? "in_service" : "available",
  dualControl: v.type === "car", odometerKm: v.odo,
  insuranceExpiresOn: i === 13 ? dstr(6) : i === 15 ? dstr(24) : dstr(rint(90, 320)),
  pucExpiresOn: i === 8 ? dstr(-10) : dstr(rint(20, 150)),
  fitnessExpiresOn: v.type === "car" ? dstr(rint(200, 700)) : null,
  nextServiceDueOn: i === 2 ? dstr(5) : dstr(rint(25, 70)),
  contactUserId: adminId,
  qrSecret: newQrSecret(),
  // Columns of the student / instructor apps (kept in step with ours): a car seats the instructor and 4 learners' turns on a route, a scooter 1.
  qr: randomUUID(),
  capacity: v.type === "car" ? 4 : 1,
}));
for (const r of vehicleRows as Record<string, unknown>[]) {
  r.insuranceUntil = r.insuranceExpiresOn;
  r.pollutionUntil = r.pucExpiresOn;
  r.registrationUntil = r.fitnessExpiresOn ?? r.insuranceExpiresOn;
}
await insertAll(vehicles, vehicleRows);
await insertAll(vehicleServices, serviceRows);
await insertAll(fuelLogs, fuelRows);

// Breakdowns: Car 7 is the lemon (open one today 06:15), Car 4 had a puncture.
await insertAll(breakdowns, [
  { vehicleId: veh(CAR7).id, reportedAt: at(0, 6, 15), description: "Engine overheating on the NH 66 bypass, coolant leak. Towed to garage.", repairCostInr: null, resolvedAt: null },
  { vehicleId: veh(CAR7).id, reportedAt: at(-22, 9, 40), description: "Clutch plate failure during lesson.", repairCostInr: 6200, resolvedAt: at(-20, 17) },
  { vehicleId: veh(CAR7).id, reportedAt: at(-41, 7, 5), description: "Battery dead, would not start.", repairCostInr: 3500, resolvedAt: at(-41, 12) },
  { vehicleId: veh(3).id, reportedAt: at(-14, 16, 20), description: "Flat tyre punctured near Kottappuram.", repairCostInr: 400, resolvedAt: at(-14, 18) },
].map((b, k) => ({ id: id(), reportedById: k === 0 ? ins[5]!.id : ins[k % 4]!.id, ...b })));

// ---------------------------------------------------------------------------
// Scheduling: occupancy map guarantees no instructor / vehicle / learner overlaps
// ---------------------------------------------------------------------------
const occ = new Map<string, [number, number][]>();
const busy = (key: string, a: number, b: number) => (occ.get(key) ?? []).some(([s, e]) => a < e && b > s);
const mark = (key: string, a: number, b: number) => {
  const list = occ.get(key) ?? [];
  list.push([a, b]);
  occ.set(key, list);
};

// Instructor leave: Ganesh is sick today and tomorrow (his lessons stay scheduled so the admin can reassign).
const LEAVES = [
  { instructor: GANESH, from: 0, to: 1, reason: "Sick leave (fever)", block: false },
  { instructor: 6, from: -15, to: -13, reason: "Family function", block: true },
  { instructor: 3, from: 8, to: 9, reason: "Personal leave", block: true },
];
for (const l of LEAVES) {
  if (l.block) mark(`i:${ins[l.instructor]!.id}`, at(l.from, 0).getTime(), at(l.to, 23, 59).getTime());
}
await insertAll(instructorLeave, LEAVES.map((l) => ({ id: id(), instructorId: ins[l.instructor]!.id, fromDate: dstr(l.from), toDate: dstr(l.to), reason: l.reason })));

const DELTAS = [0, 15, -15, 30, -30, 45, -45, 60, -60, 90, -90, 120, -120, 150, -150, 180, -180, 240, -240];
type Place = { ins: number; veh: number | null; who: string; day: number; h: number; dur: number };
/** Finds the nearest free slot inside the instructor's shift; books it. */
function place(p: Place): Date | null {
  const I = ins[p.ins]!;
  const base = Math.round(p.h * 60);
  for (const d of DELTAS) {
    const s = base + d;
    const e = s + p.dur;
    if (s < I.lo || e > I.hi) continue;
    const start = at(p.day, 0, s);
    const a = start.getTime();
    const b = a + p.dur * 60_000;
    const keys = [`i:${I.id}`, `l:${p.who}`, ...(p.veh !== null ? [`v:${veh(p.veh).id}`] : [])];
    if (keys.some((k) => busy(k, a, b))) continue;
    for (const k of keys) mark(k, a, b);
    return start;
  }
  return null;
}

type LessonKind = "trial" | "course" | "extra" | "refresher" | "simulator" | "theory" | "test_day";
type LessonRow = {
  id: string; enrollmentId: string | null; leadId: string | null; instructorId: string; vehicleId: string | null; kind: LessonKind;
  startsAt: Date; durationMinutes: number; status: "scheduled" | "completed" | "cancelled" | "no_show"; pickupAddress: string | null;
  priceInr: number | null; cancelledAt: Date | null; lateCancel: boolean; createdAt: Date;
  studentKey: string; vehIdx: number | null; routeId: string | null;
  pickupLat: number | null; pickupLng: number | null;
  stopStatus: "pending" | "en_route" | "boarded" | "driving" | "driven" | "done" | "skipped"; boardedAt: Date | null;
  driveStartedAt: Date | null; driveEndedAt: Date | null; droppedAt: Date | null;
};
const lessonRows: LessonRow[] = [];
const noteRows: { lessonId: string; instructorId: string; skills: Record<string, number>; overall: number; remarks: string }[] = [];
let placeFailures = 0;

const CAR_POOL: SkillKey[] = ["steering", "clutch_control", "braking", "gear_change", "hill_start", "reverse_parking", "parallel_parking", "traffic_signals", "lane_discipline", "highway"];
const TW_POOL: SkillKey[] = ["balance", "braking", "steering", "traffic_signals", "lane_discipline"];
const REMARKS: Record<number, string[]> = {
  1: ["Very nervous today, repeat the basics next lesson.", "Needs a lot more practice before busy roads."],
  2: ["Needs more practice, confidence is low.", "Struggled with the basics, keep at it."],
  3: ["Steady progress, work on smoothness.", "Okay session, mirrors need more checking."],
  4: ["Good control today.", "Handled traffic well, ready for busier roads."],
  5: ["Excellent lesson, test ready.", "Confident and smooth throughout."],
};
let noteCounter = 0;
function makeNote(lessonId: string, instructorId: string, kind: LessonKind, course: CourseKey | null, progress: number, bias: number, weak: boolean) {
  const sim = kind === "simulator";
  const pool = sim ? (["traffic_signals", "braking", "lane_discipline"] as SkillKey[]) : course === "TW" ? TW_POOL : CAR_POOL;
  const count = sim ? 3 : 4;
  const keys: SkillKey[] = [];
  if (weak && !sim) keys.push("reverse_parking", "hill_start");
  for (let k = 0; keys.length < count; k++) {
    const s = pool[(noteCounter * 2 + k) % pool.length]!;
    if (!keys.includes(s)) keys.push(s);
  }
  noteCounter++;
  const skills: Record<string, number> = {};
  for (const k of keys) {
    const base = weak && (k === "reverse_parking" || k === "hill_start") ? 1 + (rnd() < 0.35 ? 1 : 0) : Math.round(1.8 + 2.6 * progress + bias + (rnd() - 0.5) * 1.2);
    skills[k] = clamp(base, 1, 5);
  }
  const vals = Object.values(skills);
  const overall = clamp(Math.round(vals.reduce((a, b) => a + b, 0) / vals.length), 1, 5);
  const remarks = weak && !sim ? "Still struggling with reverse parking and hill start; practise in the empty lot." : pick(REMARKS[overall]!);
  if (!sim) Object.assign(skills, {
    confidence: overall, decision_making: clamp(overall - 1, 1, 5),
    independence: clamp(overall + (noteCounter % 3) - 1, 1, 5),
    consistency: clamp(overall + 1, 1, 5), awareness: clamp(overall + (noteCounter % 2), 1, 5),
  });
  noteRows.push({ lessonId, instructorId, skills, overall, remarks });
  void SKILLS; // skill keys come from the shared SKILLS map
}

type LessonType = "done" | "late" | "ok" | "ns" | "future";
function emit(o: {
  enr: string | null; lead?: string | null; ins: number; veh: number | null; who: string; day: number; h: number; dur: number; kind: LessonKind;
  type: LessonType; price?: number | null; pickup?: string | null; course: CourseKey | null; progress: number; bias: number; weak: boolean;
}): LessonRow | null {
  const start = place({ ins: o.ins, veh: o.veh, who: o.who, day: o.day, h: o.h, dur: o.dur });
  if (!start) {
    placeFailures++;
    return null;
  }
  const end = new Date(start.getTime() + o.dur * 60_000);
  let status: LessonRow["status"] = end <= now ? "completed" : "scheduled";
  let cancelledAt: Date | null = null;
  let lateCancel = false;
  if (o.type === "late") {
    status = "cancelled"; lateCancel = true; cancelledAt = new Date(start.getTime() - 90 * 60_000);
  } else if (o.type === "ok") {
    status = "cancelled"; cancelledAt = new Date(start.getTime() - 26 * 3_600_000);
  } else if (o.type === "ns") {
    status = "no_show";
  } else if (o.ins === GANESH && o.day >= 0 && o.day <= 1) {
    status = "scheduled"; // sick today and tomorrow: still on the roster until the admin reassigns
  }
  const row: LessonRow = {
    id: id(), enrollmentId: o.enr, leadId: o.lead ?? null, instructorId: ins[o.ins]!.id, vehicleId: o.veh !== null ? veh(o.veh).id : null, kind: o.kind,
    startsAt: start, durationMinutes: o.dur, status, pickupAddress: o.pickup ?? null, priceInr: o.price ?? null, cancelledAt, lateCancel,
    createdAt: new Date(Math.min(start.getTime(), now.getTime()) - 3 * 86_400_000), studentKey: o.who, vehIdx: o.veh, routeId: null,
    pickupLat: null, pickupLng: null, stopStatus: "pending", boardedAt: null, driveStartedAt: null, driveEndedAt: null, droppedAt: null,
  };
  lessonRows.push(row);
  if (status === "completed") makeNote(row.id, row.instructorId, o.kind, o.course, o.progress, o.bias, o.weak);
  return row;
}

// ---------------------------------------------------------------------------
// Learners
// ---------------------------------------------------------------------------
type Lic = "dp" | "dc" | "la" | "li" | "el" | "ex" | "tb" | "tf" | "p1" | "p2" | "d1";
type Pay = "F" | "H" | "HB" | "U";
type Spec = {
  name: string; g: "female" | "male"; c: CourseKey; i: number; a: string; age: number;
  lic?: Lic; llTest?: number; llAgo?: number; test?: number;
  done: number; late?: number; ok?: number; ns?: number; up: number;
  past?: number[]; fut?: number[]; td?: number; h?: number; endDay?: number; floor?: number; jn?: number;
  pay: Pay; bal?: number; payAgo?: number; xpay?: Pay; pt?: "R" | "N1" | "N2";
  veh?: number; guardian?: boolean; weak?: boolean; docs?: "partial"; wantsF?: boolean;
};
const LEARNERS: Spec[] = [
  // Two-Wheeler
  { name: "Priya Nair", g: "female", c: "TW", i: 1, a: "Sringapuram", age: 19, lic: "la", llTest: 2, done: 2, past: [-5, -3], up: 3, fut: [0, 1, 3], td: 17.5, h: 17, pay: "H", pt: "N1", veh: 12 },
  { name: "Omkar Panicker", g: "male", c: "TW", i: 7, a: "Kottappuram", age: 24, lic: "el", llAgo: 45, done: 12, up: 0, pay: "F", xpay: "U", veh: 13 },
  { name: "Anjana Menon", g: "female", c: "TW", i: 4, a: "Kodungallur town", age: 20, lic: "d1", llAgo: 70, test: -21, done: 10, endDay: -23, floor: -40, up: 0, pay: "F", veh: 14 },
  { name: "Harikrishnan Nambiar", g: "male", c: "TW", i: 9, a: "Methala", age: 22, lic: "tf", llAgo: 80, test: -8, done: 12, endDay: -10, up: 0, pay: "F", xpay: "H", veh: 15 },
  { name: "Sreelakshmi Pillai", g: "female", c: "TW", i: 4, a: "Lokamaleswaram", age: 17, lic: "la", llTest: 7, done: 4, up: 3, td: 15.5, pay: "H", guardian: true, docs: "partial", veh: 16, pt: "N1" },
  { name: "Revathy Warrier", g: "female", c: "TW", i: 6, a: "Sringapuram", age: 19, lic: "p1", llAgo: 75, test: -4, done: 10, endDay: -7, up: 0, pay: "F", guardian: true, veh: 17 },
  // Refresher
  { name: "Mahesh Kurup", g: "male", c: "RF", i: 3, a: "Kottappuram", age: 41, done: 3, up: 1, fut: [0], td: 15, pay: "F", payAgo: 0, jn: 14 },
  { name: "Sunil Thomas", g: "male", c: "RF", i: 5, a: "Kodungallur town", age: 38, done: 2, up: 2, pay: "F", jn: 10 },
  { name: "Deepa Varghese", g: "female", c: "RF", i: 2, a: "Lokamaleswaram", age: 45, done: 4, up: 0, pay: "U", jn: 20, wantsF: true },
  // Car Learner
  { name: "Yasin Khan", g: "male", c: "CL", i: 0, a: "Kodungallur town", age: 22, lic: "la", llTest: 4, done: 5, past: [-9, -7, -5, -3, -1], up: 4, fut: [0, 2, 4, 6], td: 11.5, h: 10, pay: "HB", bal: 6, jn: 10, pt: "N2" },
  { name: "Neha Krishnan", g: "female", c: "CL", i: 0, a: "Lokamaleswaram", age: 21, lic: "la", llTest: 6, done: 12, up: 4, td: 9, pay: "H", pt: "N2", weak: true, wantsF: true },
  { name: "Adithyan Menon", g: "male", c: "CL", i: 0, a: "Kottappuram", age: 26, lic: "p1", llAgo: 75, test: -4, done: 20, endDay: -6, up: 0, pay: "F" },
  { name: "Pooja Mathew", g: "female", c: "CL", i: 2, a: "Methala", age: 29, lic: "ex", llAgo: 168, done: 14, late: 1, up: 3, td: 8, pay: "HB", bal: 12, wantsF: true },
  { name: "Rohan Iyer", g: "male", c: "CL", i: 8, a: "Kodungallur town", age: 23, lic: "la", llTest: 3, done: 6, up: 3, fut: [0, 2, 4], td: 10, pay: "H", pt: "R", veh: CAR7 },
  { name: "Sidharth Nair", g: "male", c: "CL", i: GANESH, a: "Lokamaleswaram", age: 25, lic: "li", llAgo: 20, done: 8, up: 3, fut: [0, 1, 3], td: 9, pay: "H" },
  { name: "Ishaan Kurian", g: "male", c: "CL", i: 1, a: "Sringapuram", age: 18, lic: "tb", llAgo: 70, test: 3, done: 18, up: 2, td: 16, pay: "F", guardian: true },
  { name: "Ananya Menon", g: "female", c: "CL", i: 2, a: "Lokamaleswaram", age: 27, lic: "ex", llAgo: 172, done: 16, up: 3, td: 7, pay: "H", wantsF: true },
  { name: "Karthik Varma", g: "male", c: "CL", i: 1, a: "Methala", age: 31, lic: "la", llTest: 7, done: 7, late: 1, up: 3, td: 17, pay: "H", pt: "N1" },
  { name: "Mira Pillai", g: "female", c: "CL", i: 4, a: "Kodungallur town", age: 24, lic: "p2", llAgo: 80, test: -3, done: 23, endDay: -5, up: 0, pay: "F", xpay: "F", wantsF: true },
  // Car + Licence
  { name: "Vishnu Prasad", g: "male", c: "CP", i: 9, a: "Kodungallur town", age: 28, lic: "la", llTest: 5, done: 10, late: 2, up: 3, td: 9.5, pay: "HB", bal: 0, jn: 30, pt: "R" },
  { name: "Shruthi Menon", g: "female", c: "CP", i: 2, a: "Sringapuram", age: 18, lic: "la", llTest: 1, done: 9, up: 3, td: 11, pay: "H", guardian: true, pt: "N1", wantsF: true },
  { name: "Arjun Nambiar", g: "male", c: "CP", i: 9, a: "Kottappuram", age: 30, lic: "la", llTest: 6, done: 5, late: 1, up: 4, td: 14, pay: "H", pt: "R", docs: "partial" },
  { name: "Kavya Warrier", g: "female", c: "CP", i: 0, a: "Lokamaleswaram", age: 25, lic: "la", llTest: 4, done: 13, ok: 1, up: 3, td: 7.5, pay: "F", pt: "R", wantsF: true },
  { name: "Nikhil Joseph", g: "male", c: "CP", i: 9, a: "Methala", age: 27, lic: "el", llAgo: 38, done: 11, ok: 1, up: 3, td: 8, pay: "HB", bal: 4 },
  { name: "Riya Thomas", g: "female", c: "CP", i: 9, a: "Sringapuram", age: 22, lic: "tb", llAgo: 70, test: 5, done: 19, late: 1, up: 3, pay: "HB", bal: 2 },
  { name: "Yadhu Krishnan", g: "male", c: "CP", i: 1, a: "Kottappuram", age: 20, lic: "el", llAgo: 33, done: 6, ns: 1, up: 3, td: 15, pay: "H" },
  { name: "Thejus Mathew", g: "male", c: "CP", i: 4, a: "Kodungallur town", age: 33, lic: "tb", llAgo: 90, test: 7, done: 20, up: 0, pay: "HB", bal: 8 },
  { name: "Gouri Nair", g: "female", c: "CP", i: 2, a: "Lokamaleswaram", age: 20, lic: "dp", done: 1, past: [-1], up: 3, fut: [2, 4, 7], pay: "H", jn: 2, guardian: true, wantsF: true },
  { name: "Pranav Kurup", g: "male", c: "CP", i: 8, a: "Methala", age: 19, lic: "dc", done: 0, up: 3, fut: [2, 4, 6], pay: "H", jn: 0, guardian: true },
  { name: "Sanjana Das", g: "female", c: "CP", i: 4, a: "Lokamaleswaram", age: 26, lic: "d1", llAgo: 90, test: -20, done: 20, endDay: -22, floor: -48, up: 0, pay: "F", wantsF: true },
];

const GUARDIAN_FIRST = ["Suresh", "Ramesh", "Anil", "Prakash", "Sunil", "Vijay"];
const METHODS = ["upi", "cash", "card", "upi", "cash", "upi", "card"] as const;
let methodI = 0;
const nextMethod = () => METHODS[methodI++ % METHODS.length]!;

type InvSpec = { key: string; studentId: string; enrollmentId: string; issuedAt: Date; lines: Line[]; dueOn: string | null };
const invSpecs: InvSpec[] = [];

const userRows: Record<string, unknown>[] = [];
const enrollmentRows: Record<string, unknown>[] = [];
const docRows: unknown[] = [];
const caseRows: unknown[] = [];
const testRows: unknown[] = [];
const locs = new Map<string, Loc>();
const studentInfo: { name: string; id: string; jn: number; course: CourseKey; ins: number; vehIdx: number | null; firstName: string; spec: Spec; enrId: string; address: string }[] = [];

// Today's two cars out. Whichever shift is on now gets them: the first route is mid-way through its turns
// (two learners driven, one driving, one boarded), the second has just left the school. Their lessons are timed
// around "now" so the demo makes sense whenever the seed is run; outside working hours the statuses are set anyway.
const nowMin = now.getHours() * 60 + now.getMinutes();
const eveningNow = nowMin >= 13 * 60;
const HERO1 = eveningNow ? 9 : 2; // Nitin / Meera: 4 learners
const HERO2 = eveningNow ? 1 : 0; // Sam / Dawn: 3 learners
const floor5m = Math.floor(nowMin / 5) * 5;
const routeBase = new Map<number, number>(); // minute of day at which an instructor's first turn starts
const fitsShift = (start: number, turns: number, i: number) => start >= ins[i]!.lo + 35 && start + turns * 45 <= ins[i]!.hi;
if (fitsShift(floor5m - 100, 4, HERO1)) routeBase.set(HERO1, floor5m - 100); // the third turn began ten minutes ago
if (fitsShift(floor5m + 25, 3, HERO2)) routeBase.set(HERO2, floor5m + 25); // the car left the school a few minutes ago

const genDays = (n: number, endDay: number, floor: number): number[] => {
  const window: number[] = [];
  for (let d = endDay; d >= floor; d--) window.push(d);
  const len = Math.min(window.length, Math.max(n * 3, n));
  const D = window.slice(0, len);
  if (n >= D.length) return D.slice().reverse().slice(-n);
  const out: number[] = [];
  for (let j = 0; j < n; j++) out.push(D[Math.round((j * (D.length - 1)) / Math.max(n - 1, 1))]!);
  return Array.from(new Set(out)).reverse();
};

LEARNERS.forEach((s, k) => {
  const course = COURSES[s.c];
  const studentId = id();
  const enrId = id();
  const firstName = s.name.split(" ")[0]!;
  const I = ins[s.i]!;
  // Half the learners live where the table says; the rest are spread over the other localities. The route
  // pass below moves the ones with a pickup today so each instructor's morning follows the map.
  const loc = locate(k % 2 === 0 ? s.a : AREA_LOOP[(k * 3) % AREA_LOOP.length]!);
  const address = loc.address;
  locs.set(studentId, loc);
  const guardianFirst = GUARDIAN_FIRST[k % GUARDIAN_FIRST.length]!;
  userRows.push({
    id: studentId, name: s.name, email: `${firstName.toLowerCase()}.student@driveguru.test`, role: "student", passwordHash,
    phone: phone(200 + k), gender: s.g, address, dateOfBirth: `${now.getFullYear() - s.age}-${pad((k * 5) % 12 + 1)}-${pad((k * 7) % 27 + 1)}`,
    ...(s.guardian ? { guardianName: `${guardianFirst} ${s.name.split(" ")[1]}`, guardianPhone: phone(300 + k), guardianEmail: `${firstName.toLowerCase()}.parent@driveguru.test` } : {}),
  });

  const vehIdx: number | null = s.veh ?? (s.c === "TW" ? 12 + (k % 6) : I.car);
  // Learners with a pickup follow one rota per instructor: a lesson on every other day, one turn after the other
  // (back to back, 45 minutes each), so each route day carries the instructor's whole round (see routeDay below).
  const rota = course.includesPickup ? LEARNERS.filter((x) => x.i === s.i && COURSES[x.c].includesPickup).indexOf(s) : -1;
  const h0 = rota >= 0 ? ((routeBase.get(s.i) ?? (I.shift === "evening" ? 14 * 60 : 7 * 60)) + rota * 45) / 60 : s.h ?? (I.shift === "morning" ? 7 + (k % 5) : I.shift === "evening" ? 15 + (k % 4) : 8 + (k % 8));
  const dur = course.lessonMinutes;
  const late = s.late ?? 0;
  const ok = s.ok ?? 0;
  const ns = s.ns ?? 0;

  // Past lessons (chronological). Cancel/no-show slots sit in the middle, never last.
  const n = s.past?.length ?? s.done + late + ok + ns;
  const usedDays = new Set<number>();
  /** Pickup learners only have lessons on route days (even offsets from today); simulator sessions go on the days in between. */
  const routeDay = (d: number, sim = false): number => {
    if (rota < 0) return d;
    let t = d % 2 === 0 ? d : d - 1;
    if (sim) return t + 1;
    while (usedDays.has(t)) t += d > 0 ? 2 : -2;
    usedDays.add(t);
    return t;
  };
  const rawDays = s.past ?? genDays(n, s.endDay ?? -1, s.floor ?? -30);
  const days = rota < 0 ? rawDays : rawDays.map((d) => Math.min(-2, d)).map((d) => routeDay(d)).sort((a, b) => a - b);
  const types: LessonType[] = days.map(() => "done");
  const specials: LessonType[] = [...Array(late).fill("late"), ...Array(ok).fill("ok"), ...Array(ns).fill("ns")];
  specials.forEach((t, x) => {
    const slot = Math.min(1 + x * 2, days.length - 2);
    if (slot >= 0) types[slot] = t;
  });
  const jn = s.jn ?? (days.length ? Math.abs(days[0]!) + 3 : 3);
  const bias = (rnd() - 0.5) * 0.8;
  const total = course.lessonCount ?? 20;

  let counted = 0;
  const extraDays: Date[] = [];
  let extraCount = 0;
  let refresherCount = 0;
  let lastPast: Date | null = null;
  const pickup = course.includesPickup ? address : null;
  const lessonKind = (c: number): LessonKind =>
    s.c === "RF" ? "refresher" : course.lessonCount !== null && c >= course.lessonCount ? "extra" : s.c !== "TW" && c % 5 === 2 ? "simulator" : "course";

  days.forEach((day, j) => {
    const type = types[j]!;
    const counts = type === "done" || type === "late";
    const kind = lessonKind(counted);
    const row = emit({
      enr: enrId, ins: s.i, veh: kind === "simulator" ? null : vehIdx, who: studentId, day: kind === "simulator" ? routeDay(day, true) : day, h: h0, dur, kind, type, pickup: kind === "simulator" ? null : pickup,
      price: kind === "extra" ? EXTRA_PRICE : kind === "refresher" ? course.priceInr : null, course: s.c, progress: counted / total, bias, weak: !!s.weak,
    });
    if (counts) counted++;
    if (row && type === "done") {
      lastPast = row.startsAt;
      if (kind === "extra") { extraCount++; extraDays.push(row.startsAt); }
      if (kind === "refresher") refresherCount++;
    }
  });

  // Upcoming lessons.
  const futDays = rota >= 0 ? [0, 2, 4, 6, 8] : s.fut ?? (s.td !== undefined ? [0, 2, 4, 6, 9].slice(0, s.up) : [1 + (k % 2), 3 + (k % 2), 5, 8, 9].slice(0, s.up));
  futDays.slice(0, s.up).forEach((day0) => {
    // Today's lesson is a drive (a simulator session would take the learner off the route).
    const kind0 = lessonKind(counted);
    const kind: LessonKind = rota >= 0 && day0 === 0 && kind0 === "simulator" ? "course" : kind0;
    const day = kind === "simulator" ? routeDay(day0, true) : day0;
    const today = day === 0;
    // Car 7 is out of action after today: later lessons move to the spare car.
    const v = vehIdx === CAR7 && day > 0 ? CAR12 : vehIdx;
    emit({
      enr: enrId, ins: s.i, veh: kind === "simulator" ? null : v, who: studentId, day, h: today && s.td !== undefined && rota < 0 ? s.td : h0, dur, kind, type: "future",
      pickup: kind === "simulator" ? null : pickup, price: kind === "extra" ? EXTRA_PRICE : kind === "refresher" ? course.priceInr : null, course: s.c, progress: 0, bias: 0, weak: false,
    });
    counted++;
  });

  // Driving test day lesson in the school car for learners with a test booked.
  if (s.lic === "tb" && s.test !== undefined && vehIdx !== null) {
    emit({ enr: enrId, ins: s.i, veh: vehIdx, who: studentId, day: s.test, h: I.shift === "evening" ? 14 : 9, dur: 60, kind: "test_day", type: "future", course: s.c, progress: 0, bias: 0, weak: false });
  }

  const completedEnrollment = s.lic === "p1" || s.lic === "p2" || s.lic === "d1";
  const createdAt = past(at(-jn, 9, 30));
  enrollmentRows.push({
    id: enrId, studentId, courseId: course.id, status: completedEnrollment ? "completed" : "active", instructorId: I.id, vehicleId: vehIdx !== null ? veh(vehIdx).id : null,
    pickupAddress: pickup, preferredTime: `${pad(Math.floor(h0))}:${pad(Math.round((h0 % 1) * 60))}`, wantsFemaleInstructor: !!s.wantsF || I.g === "female" && s.g === "female" && k % 2 === 0,
    signedName: s.lic === "dp" ? null : s.name, signedAt: s.lic === "dp" ? null : createdAt, createdAt,
  });
  studentInfo.push({ name: s.name, id: studentId, jn, course: s.c, ins: s.i, vehIdx, firstName, spec: s, enrId, address });

  // Invoices: course fee (+ RTO fee for Car + Licence), extra lessons, refresher lessons.
  const dueOn = s.pay === "F" ? null : dstr(-jn + (s.pay === "U" ? 7 : 14));
  if (s.c === "RF") {
    if (refresherCount > 0) {
      invSpecs.push({ key: `${k}:rf`, studentId, enrollmentId: enrId, issuedAt: past((lastPast as Date | null) ?? createdAt), dueOn, lines: [{ description: "Refresher lessons (60 min)", category: "refresher", quantity: refresherCount, unitPriceInr: course.priceInr }] });
    }
  } else {
    const lines: Line[] = [{ description: `${course.name} course: ${course.lessonCount} lessons of ${course.lessonMinutes} min`, category: "course_fee", quantity: 1, unitPriceInr: course.priceInr }];
    if (course.govtFeeInr) lines.push({ description: "Government (RTO) fees", category: "govt_fee", quantity: 1, unitPriceInr: course.govtFeeInr });
    invSpecs.push({ key: `${k}:course`, studentId, enrollmentId: enrId, issuedAt: createdAt, dueOn, lines });
  }
  if (extraCount > 0) {
    const issued = past(extraDays[extraDays.length - 1]!);
    invSpecs.push({ key: `${k}:extra`, studentId, enrollmentId: enrId, issuedAt: issued, dueOn: dstr(Math.min(-1, daysBetween(dstr(0), ymd(issued)) + 7)), lines: [{ description: "Extra lessons beyond course", category: "extra_lesson", quantity: extraCount, unitPriceInr: EXTRA_PRICE }] });
  }

  // Documents.
  const fileFor = (type: string, verified: boolean) => ({ id: id(), studentId, type, fileUrl: PLACEHOLDER_FILE, fileName: `${type}-${firstName.toLowerCase()}.txt`, verified, uploadedAt: createdAt });
  const lic = s.lic;
  let docTypes: string[];
  let verified = true;
  if (!lic) docTypes = ["id_proof", "photo"];
  else if (lic === "dp") { docTypes = ["id_proof"]; verified = false; }
  else if (lic === "dc") { docTypes = ["id_proof", "address_proof", "photo"]; verified = false; }
  else if (lic === "la") docTypes = s.docs === "partial" ? ["id_proof", "photo"] : ["id_proof", "address_proof", "photo", "medical_certificate"];
  else docTypes = ["id_proof", "address_proof", "photo", "medical_certificate", "learner_licence"];
  for (const t of docTypes) docRows.push(fileFor(t, verified));

  // Licence case.
  if (lic) {
    const base = { id: id(), studentId, updatedAt: past(at(-1, 11)) };
    const num = (x: number) => `KL47/${String(x).padStart(7, "0")}/${now.getFullYear()}`;
    if (lic === "dp") caseRows.push({ ...base, stage: "docs_pending", notes: "Address proof and photo still to be submitted." });
    else if (lic === "dc") caseRows.push({ ...base, stage: "docs_collected", notes: "Documents received, LL application to be filed." });
    else if (lic === "la") caseRows.push({ ...base, stage: "ll_applied", testDate: dstr(s.llTest!), notes: `LL online test booked for ${dstr(s.llTest!)} (Kodungallur Sub RTO). Practise the mock tests before then.` });
    else {
      const llIssuedOn = dstr(-s.llAgo!);
      const dates = learnerLicenceDates(llIssuedOn);
      const common = { ...base, llNumber: num(4100000 + k * 137), llIssuedOn, llExpiresOn: dates.llExpiresOn, testEligibleFrom: dates.testEligibleFrom, testVehicleId: vehIdx !== null ? veh(vehIdx).id : null };
      if (lic === "li") caseRows.push({ ...common, stage: "ll_issued", notes: `LL issued recently. Driving test possible from ${dates.testEligibleFrom}.` });
      else if (lic === "el") caseRows.push({ ...common, stage: "ll_issued", notes: "Eligible for the driving test. Book a slot." });
      else if (lic === "ex") caseRows.push({ ...common, stage: "ll_issued", notes: `LL expires on ${dates.llExpiresOn}. Book the test or renew.` });
      else if (lic === "tb") caseRows.push({ ...common, stage: "test_booked", testDate: dstr(s.test!), notes: "Driving test booked; school car on test day." });
      else if (lic === "tf") caseRows.push({ ...common, stage: "test_failed", testDate: dstr(s.test!), firstTestOn: dstr(s.test!), attempts: 1, notes: "Failed on reverse parking. Re-test after extra practice." });
      else if (lic === "p1") caseRows.push({ ...common, stage: "test_passed", testDate: dstr(s.test!), firstTestOn: dstr(s.test!), attempts: 1, notes: "Passed on the first attempt. DL to be dispatched." });
      else if (lic === "p2") caseRows.push({ ...common, stage: "test_passed", testDate: dstr(s.test!), firstTestOn: dstr(s.test! - 9), attempts: 2, notes: `Failed first attempt on ${dstr(s.test! - 9)}, passed the second.` });
      else caseRows.push({ ...common, stage: "dl_issued", testDate: dstr(s.test!), firstTestOn: dstr(s.test!), attempts: 1, dlNumber: `KL4720${now.getFullYear()}${String(700000 + k * 91)}`, notes: "Passed first time. DL issued." });
    }
  }

  // Practice tests (15 questions, 60% to pass).
  const patterns = { R: [7, 9, 11, 12, 13], N1: [6, 8, 10, 7], N2: [5, 10, 12] };
  if (s.pt) {
    const scores = patterns[s.pt];
    scores.forEach((score, x) => testRows.push({ id: id(), studentId, score, total: 15, takenAt: at(-(scores.length - x) * 2, 19, 10) }));
  }
});

// ---------------------------------------------------------------------------
// Pickup points and routes. Learners with a pickup walk once round the school in the order of their
// instructor's rota, so every route is a believable loop on the map. Then every point is written to the user,
// enrolment and lessons (and checked against the 10 km radius), and routes that would be too thin are dropped.
// ---------------------------------------------------------------------------
const MAX_STOPS = MAX_RIDERS;
const minutes = (n: number) => n * 60_000;
const roadPickup = (l: LessonRow) => l.pickupAddress !== null && l.kind !== "simulator" && l.kind !== "theory" && l.status !== "cancelled";
const todayKey = ymd(at(0, 12));
const shiftKey = (d: Date) => (d.getHours() < 13 ? "morning" : "evening");
LEARNERS.map((spec, k) => ({ spec, k }))
  .filter(({ spec }) => COURSES[spec.c].includesPickup)
  .sort((x, y) => x.spec.i - y.spec.i || x.k - y.k)
  .forEach(({ k }, c) => locs.set(studentInfo[k]!.id, locate(AREA_LOOP[c % AREA_LOOP.length]!)));
for (const u of userRows) {
  const loc = locs.get(u.id as string)!;
  u.address = loc.address;
  u.homeLat = inArea({ lat: loc.lat, lng: loc.lng }, `${u.name as string} (home)`).lat;
  u.homeLng = loc.lng;
}
for (const e of enrollmentRows) {
  if (!e.pickupAddress) continue;
  const loc = locs.get(e.studentId as string)!;
  e.pickupAddress = loc.address;
  e.pickupLat = loc.lat;
  e.pickupLng = loc.lng;
  e.outsideAreaOverride = false;
}
for (const l of lessonRows) {
  const loc = locs.get(l.studentKey);
  if (!loc || !l.pickupAddress) continue;
  l.pickupAddress = loc.address;
  l.pickupLat = inArea({ lat: loc.lat, lng: loc.lng }, "a lesson pickup").lat;
  l.pickupLng = loc.lng;
}
for (const info of studentInfo) info.address = locs.get(info.id)!.address;

// A route (one instructor, one shift, one day) carries 3 to 6 learners. A day with fewer is not a route: those
// learners come to the school that day (no pickup on the lesson). More than 6 would be split by the admin; the seed trims.
const dayRoutes = () => {
  const groups = new Map<string, LessonRow[]>();
  for (const l of lessonRows) {
    if (!roadPickup(l)) continue;
    const key = `${ymd(l.startsAt)}|${l.instructorId}|${shiftKey(l.startsAt)}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  for (const g of groups.values()) g.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  return groups;
};
for (const group of dayRoutes().values()) {
  const drop = group.length < MIN_STOPS ? group : group.slice(MAX_STOPS);
  for (const l of drop) Object.assign(l, { pickupAddress: null, pickupLat: null, pickupLng: null });
}

// One car per route, and the turns strictly back to back (each starts when the one before ends). The nudges of the
// scheduler leave small gaps, so each route is re-timed from its first turn (or back from its last); a route that
// cannot be re-timed without a clash is not a route (its learners come to the school).
const insIdx = (l: LessonRow) => ins.findIndex((i) => i.id === l.instructorId);
const BLOCKED = LEAVES.filter((l) => l.block).map((l) => ({ id: ins[l.instructor]!.id, from: at(l.from, 0).getTime(), to: at(l.to, 23, 59).getTime() }));
const carOf = (g: LessonRow[]) => (ymd(g[0]!.startsAt) === todayKey && g[0]!.instructorId === ins[GANESH]!.id ? CAR7 : ins[insIdx(g[0]!)]!.car);
const retime = (g: LessonRow[], startMs: number): boolean => {
  const I = ins[insIdx(g[0]!)]!;
  const own = new Set(g);
  const key = shiftKey(g[0]!.startsAt);
  let t = startMs;
  for (const l of g) {
    const s = t;
    const e = t + minutes(l.durationMinutes);
    const m = new Date(s).getHours() * 60 + new Date(s).getMinutes();
    if (m < I.lo || m + l.durationMinutes > I.hi || shiftKey(new Date(s)) !== key) return false;
    if (key === "morning" && m + l.durationMinutes > 13 * 60) return false;
    if (BLOCKED.some((b) => b.id === l.instructorId && s < b.to && b.from < e)) return false;
    if (lessonRows.some((o) => !own.has(o) && (o.instructorId === l.instructorId || (l.vehicleId !== null && o.vehicleId === l.vehicleId) || o.studentKey === l.studentKey) && s < o.startsAt.getTime() + minutes(o.durationMinutes) && o.startsAt.getTime() < e)) return false;
    t = e;
  }
  return true;
};
for (const g of dayRoutes().values()) {
  const carIdx = carOf(g);
  for (const l of g) Object.assign(l, { vehicleId: veh(carIdx).id, vehIdx: carIdx });
  const total = g.reduce((sum, l) => sum + minutes(l.durationMinutes), 0);
  const first = g[0]!.startsAt.getTime();
  const tight = g.every((l, i) => i === 0 || l.startsAt.getTime() === g[i - 1]!.startsAt.getTime() + minutes(g[i - 1]!.durationMinutes));
  const anchor = tight ? first : [first, g.at(-1)!.startsAt.getTime() + minutes(g.at(-1)!.durationMinutes) - total].find((a) => retime(g, a));
  if (anchor === undefined) {
    for (const l of g) Object.assign(l, { pickupAddress: null, pickupLat: null, pickupLng: null });
    continue;
  }
  let t = anchor;
  for (const l of g) {
    l.startsAt = new Date(t);
    t += minutes(l.durationMinutes);
    const a = l.startsAt.getTime();
    for (const k of [`i:${l.instructorId}`, `l:${l.studentKey}`, `v:${l.vehicleId}`]) mark(k, a, t);
    // A shifted turn can cross "now": keep status and notes in step.
    if (l.status === "completed" && t > now.getTime()) {
      l.status = "scheduled";
      const n = noteRows.findIndex((x) => x.lessonId === l.id);
      if (n >= 0) noteRows.splice(n, 1);
    } else if (l.status === "scheduled" && t <= now.getTime() && !(l.instructorId === ins[GANESH]!.id && ymd(l.startsAt) <= ymd(at(1, 0)) && ymd(l.startsAt) >= todayKey)) {
      l.status = "completed";
      makeNote(l.id, l.instructorId, l.kind, "CL", 0.5, 0, false);
    }
  }
}
const todayGroups = new Map([...dayRoutes()].filter(([key]) => key.startsWith(todayKey)));

// Payment plans per course invoice.
const payPlan = new Map<string, { ago: number; amount: number }[]>();
LEARNERS.forEach((s, k) => {
  const info = studentInfo[k]!;
  const course = COURSES[s.c];
  const lessonsDone = (inv: InvSpec) => computeInvoice(inv.lines).totalInr + (inv.key ? 0 : 0);
  void lessonsDone;
  const plan = (key: string, mode: Pay, total: number, ago: number, bal?: number) => {
    if (mode === "F") payPlan.set(key, [{ ago, amount: total }]);
    else if (mode === "H") payPlan.set(key, [{ ago, amount: Math.round(total / 2) }]);
    else if (mode === "HB") payPlan.set(key, [{ ago, amount: Math.round(total / 2) }, { ago: Math.min(bal ?? 0, ago), amount: total - Math.round(total / 2) }]);
    else payPlan.set(key, []);
  };
  for (const inv of invSpecs.filter((x) => x.studentId === info.id)) {
    const total = computeInvoice(inv.lines).totalInr;
    const issuedAgo = Math.max(0, daysBetween(ymd(inv.issuedAt), dstr(0)));
    if (inv.key.endsWith(":course") || inv.key.endsWith(":rf")) plan(inv.key, s.pay, total, s.payAgo ?? issuedAgo, s.bal);
    else plan(inv.key, s.xpay ?? "F", total, issuedAgo, 0);
  }
  void course;
});

// Number invoices chronologically, then build rows.
invSpecs.sort((a, b) => a.issuedAt.getTime() - b.issuedAt.getTime());
const invoiceRows: unknown[] = [];
const itemRows: unknown[] = [];
const paymentRows: unknown[] = [];
invSpecs.forEach((spec, idx) => {
  const invId = id();
  const c = computeInvoice(spec.lines);
  const plan = payPlan.get(spec.key) ?? [];
  const paid = plan.reduce((sum, p) => sum + p.amount, 0);
  invoiceRows.push({
    id: invId, number: `INV-${spec.issuedAt.getFullYear()}-${String(idx + 1).padStart(4, "0")}`, studentId: spec.studentId, enrollmentId: spec.enrollmentId,
    issuedAt: spec.issuedAt, subtotalInr: c.subtotalInr, gstRatePct: c.gstRatePct, gstInr: c.gstInr, govtFeeInr: c.govtFeeInr, totalInr: c.totalInr,
    status: invoiceStatus(c.totalInr, paid), dueOn: paid >= c.totalInr ? null : spec.dueOn,
  });
  for (const it of c.items) {
    itemRows.push({ id: id(), invoiceId: invId, description: it.description, category: it.category, quantity: it.quantity, unitPriceInr: it.unitPriceInr, amountInr: it.amountInr, gstApplicable: it.gstApplicable });
  }
  plan.forEach((p, x) => {
    const method = nextMethod();
    const ref = method === "upi" ? `UPI${rint(100000000, 999999999)}` : method === "card" ? `CARD ****${rint(1000, 9999)}` : null;
    paymentRows.push({ id: id(), invoiceId: invId, studentId: spec.studentId, amountInr: p.amount, method, reference: ref, paidAt: past(at(-p.ago, 10 + ((idx + x) % 8), 20 + x)) });
  });
});

await insertAll(users, userRows);
await insertAll(enrollments, enrollmentRows);
await insertAll(studentDocuments, docRows);
await insertAll(licenceCases, caseRows);
await insertAll(practiceTests, testRows);
await insertAll(invoices, invoiceRows);
await insertAll(invoiceItems, itemRows);
await insertAll(payments, paymentRows);

// ---------------------------------------------------------------------------
// Leads (32): 6 converted (linked to recent learners), 4 trial booked, 8 contacted, 9 new (2 outside the service area), 5 lost
// ---------------------------------------------------------------------------
type LeadStatus = "new" | "contacted" | "trial_booked" | "converted" | "lost";
type Source = "call" | "walk_in" | "whatsapp" | "website" | "referral";
const leadRows: Record<string, unknown>[] = [];
const byName = (n: string) => studentInfo.find((s) => s.name === n)!;
/** Enquiries from beyond the 10 km radius: the admin form refuses these unless "Allow outside service area" is ticked. */
const OUTSIDE = {
  irinjalakuda: { address: "Near the bus stand, Irinjalakuda, Thrissur 680121", lat: 10.3407, lng: 76.2146 },
  chalakudy: { address: "Pottah Junction, Chalakudy, Thrissur 680307", lat: 10.3077, lng: 76.3326 },
} as const;
const outsideLeadIds = new Set<string>();
const addLead = (o: { name: string; phoneNo?: string; source: Source; course: CourseKey; status: LeadStatus; ago: number; follow?: number | null; studentId?: string; notes?: string; lic?: boolean; femaleIns?: boolean; outside?: keyof typeof OUTSIDE }) => {
  const course = COURSES[o.course];
  const leadId = id();
  // Where they want to be picked up: their learner's home when converted, a far-away address for the refusal demo, else a random locality.
  const place = o.outside
    ? OUTSIDE[o.outside]
    : course.includesPickup
      ? (o.studentId ? locs.get(o.studentId)! : locate(AREA_NAMES[Math.floor(jr() * AREA_NAMES.length)]!))
      : null;
  if (o.outside) outsideLeadIds.add(leadId);
  else if (place) inArea(place, `enquiry ${o.name}`);
  leadRows.push({
    id: leadId, name: o.name, phone: o.phoneNo ?? phone(400 + leadRows.length), email: leadRows.length % 3 === 0 ? `${o.name.split(" ")[0]!.toLowerCase()}@example.com` : null,
    source: o.source, vehicleType: course.vehicleType, courseId: course.id, hasLearnerLicence: o.lic ?? false,
    pickupAddress: place ? place.address : null, pickupLat: place ? place.lat : null, pickupLng: place ? place.lng : null, outsideAreaOverride: false, preferredTime: pick(["07:00", "08:30", "10:00", "17:00", "18:30"]),
    wantsFemaleInstructor: o.femaleIns ?? false, notes: o.notes ?? null, status: o.status, followUpOn: o.follow === undefined || o.follow === null ? null : dstr(o.follow),
    studentId: o.studentId ?? null, createdAt: past(at(-o.ago, 11, rint(0, 40))),
  });
  return leadId;
};
const SRC: Source[] = ["call", "walk_in", "whatsapp", "website", "referral"];
(["Gouri Nair", "Pranav Kurup", "Yadhu Krishnan", "Sreelakshmi Pillai", "Karthik Varma", "Shruthi Menon"] as const).forEach((n, x) => {
  const st = byName(n);
  const lead = addLead({ name: n, phoneNo: phone(200 + LEARNERS.findIndex((l) => l.name === n)), source: SRC[x % 5]!, course: st.course, status: "converted", ago: Math.min(44, st.jn + rint(3, 9)), studentId: st.id, notes: "Enrolled after the enquiry.", femaleIns: st.spec.g === "female" });
  // Yash and Karan had a trial lesson before joining.
  if ((n === "Yadhu Krishnan" || n === "Karthik Varma") && st.jn + 4 <= 30) {
    const row = emit({ enr: null, lead, ins: st.ins, veh: st.vehIdx, who: lead, day: -(st.jn + 4), h: ins[st.ins]!.shift === "evening" ? 16 : 9, dur: COURSES[st.course].lessonMinutes, kind: "trial", type: "future", course: st.course, progress: 0.1, bias: 0, weak: false });
    if (row) row.leadId = lead;
  }
});
const TRIALS = [
  { name: "Kiran Das", source: "call", course: "CL", ago: 6, follow: 0, ins: 3, day: 1, h: 10 },
  { name: "Ridhima Nair", source: "whatsapp", course: "TW", ago: 4, follow: 1, ins: 7, day: 2, h: 16 },
  { name: "Amal Jose", source: "walk_in", course: "CP", ago: 3, follow: 0, ins: 2, day: 3, h: 8 },
  { name: "Jyothi Lal", source: "website", course: "CL", ago: 8, follow: null, ins: 5, day: 1, h: 9 },
] as const;
let trialScooter = 12;
for (const t of TRIALS) {
  const lead = addLead({ name: t.name, source: t.source, course: t.course, status: "trial_booked", ago: t.ago, follow: t.follow, notes: `Trial lesson booked for ${dstr(t.day)}.` });
  const v = t.course === "TW" ? trialScooter++ : ins[t.ins]!.car;
  const row = emit({ enr: null, lead, ins: t.ins, veh: v, who: lead, day: t.day, h: t.h, dur: COURSES[t.course].lessonMinutes, kind: "trial", type: "future", course: t.course, progress: 0, bias: 0, weak: false });
  if (row) row.leadId = lead;
}
const OTHERS: { name: string; source: Source; course: CourseKey; status: LeadStatus; ago: number; follow: number | null; notes?: string; outside?: keyof typeof OUTSIDE }[] = [
  { name: "Rajesh Kumar", source: "call", course: "CL", status: "contacted", ago: 12, follow: 0, notes: "Wants weekend slots." },
  { name: "Sneha Mohan", source: "website", course: "TW", status: "contacted", ago: 9, follow: 0 },
  { name: "Manoj Pillai", source: "whatsapp", course: "CP", status: "contacted", ago: 15, follow: -1, notes: "Asked for fee instalments." },
  { name: "Parvathy Menon", source: "referral", course: "CL", status: "contacted", ago: 20, follow: 2, notes: "Referred by Mira." },
  { name: "Faisal Koya", source: "walk_in", course: "CP", status: "contacted", ago: 18, follow: -2 },
  { name: "Divya Unni", source: "call", course: "RF", status: "contacted", ago: 25, follow: 1, notes: "Has LL, scared of highways." },
  { name: "Akhil Raj", source: "whatsapp", course: "TW", status: "contacted", ago: 7, follow: 3 },
  { name: "Varsha Sasi", source: "website", course: "CL", status: "contacted", ago: 30, follow: -3 },
  { name: "Chandran Nair", source: "call", course: "CP", status: "new", ago: 0, follow: 0 },
  { name: "Ishani Gopal", source: "whatsapp", course: "CL", status: "new", ago: 1, follow: 0, notes: "Prefers a female instructor." },
  { name: "Thomas Paul", source: "website", course: "TW", status: "new", ago: 1, follow: 1 },
  { name: "Nimisha Das", source: "walk_in", course: "CL", status: "new", ago: 2, follow: 0 },
  { name: "Sajeev Kumar", source: "referral", course: "CP", status: "new", ago: 2, follow: null },
  { name: "Mrudula Rajan", source: "call", course: "RF", status: "new", ago: 3, follow: null },
  { name: "Hari Prasad", source: "whatsapp", course: "CL", status: "new", ago: 0, follow: 0 },
  { name: "Jithin Raj", source: "website", course: "CL", status: "new", ago: 1, follow: 0, notes: "Lives in Irinjalakuda, about 13 km away.", outside: "irinjalakuda" },
  { name: "Remya Chandran", source: "call", course: "CP", status: "new", ago: 2, follow: 1, notes: "Chalakudy, about 16 km away. Asked if we can pick up there.", outside: "chalakudy" },
  { name: "Vinod Kumar", source: "call", course: "CL", status: "lost", ago: 40, follow: null, notes: "Joined another school." },
  { name: "Pradeep Das", source: "website", course: "TW", status: "lost", ago: 35, follow: null, notes: "Price too high." },
  { name: "Swathi Raj", source: "whatsapp", course: "CP", status: "lost", ago: 44, follow: null, notes: "No response after 3 calls." },
  { name: "Dinesh Babu", source: "walk_in", course: "CL", status: "lost", ago: 28, follow: null, notes: "Postponed to next year." },
  { name: "Keerthi Suresh", source: "referral", course: "TW", status: "lost", ago: 38, follow: null, notes: "Chose a competitor closer to home." },
];
for (const o of OTHERS) addLead({ ...o, lic: o.status === "contacted" && o.ago % 2 === 0, femaleIns: o.notes?.includes("female") ?? false });
await insertAll(leads, leadRows);

// ---------------------------------------------------------------------------
// Route state. Every route is school -> pickups -> back-to-back driving turns -> drops -> school, so each
// finished turn carries the minutes actually driven (mostly 43 to 47, a couple short to show the warning).
// Today: two cars are out, one route mid-way through its turns and one that has just left the school.
// ---------------------------------------------------------------------------
type Route = { instructorIdx: number; lessons: LessonRow[] };
const insOf = (l: LessonRow) => ins.findIndex((i) => i.id === l.instructorId);
const routesToday: Route[] = [...todayGroups.values()].map((g) => ({ instructorIdx: insOf(g[0]!), lessons: g }));
const routeOf = (idx: number) => routesToday.find((r) => r.instructorIdx === idx);
const hero1 = routeOf(HERO1);
const hero2 = routeOf(HERO2);
if (!hero1 || !hero2) throw new Error("Seed needs a route today for each car that is out");
const heroLessons = new Set([...hero1.lessons, ...hero2.lessons]);

/** One learner's drive turn is over and they are home. Times are offsets from the booked turn. */
function finishTurn(l: LessonRow, rank: { pickup: number; drop: number; of: number }, route: LessonRow[], opts: { driveMin: number; late?: number }) {
  const first = route[0]!;
  const last = route.at(-1)!;
  const lastEnd = last.startsAt.getTime() + minutes(last.durationMinutes);
  const startedAt = new Date(l.startsAt.getTime() + minutes(opts.late ?? 0));
  Object.assign(l, {
    stopStatus: "done",
    boardedAt: new Date(first.startsAt.getTime() - minutes((rank.of - rank.pickup) * 7)),
    driveStartedAt: startedAt,
    driveEndedAt: new Date(startedAt.getTime() + minutes(opts.driveMin)),
    droppedAt: new Date(Math.min(lastEnd + minutes((rank.drop + 1) * 7), now.getTime())),
  });
}

/** Past routes and today's routes that are not one of the cars out. */
const pastShort = new Set<string>(); // lessons that end short on purpose
let routeNo = 0;
for (const group of [...dayRoutes().values()].sort((a, b) => a[0]!.startsAt.getTime() - b[0]!.startsAt.getTime())) {
  if (group.some((l) => heroLessons.has(l))) continue;
  routeNo++;
  const pickups = pickupOrder(group);
  const drops = [...group.keys()].reverse(); // close enough for drop ranks in the log
  group.forEach((l, i) => {
    if (l.status === "no_show") {
      l.stopStatus = "skipped";
    } else if (l.status === "completed") {
      // Two routes in the past end one turn short (the second learner drives 36 or 38 minutes).
      const short = i === 1 && ymd(l.startsAt) !== todayKey && (routeNo === 4 || routeNo === 9);
      if (short) pastShort.add(l.id);
      const driveMin = short ? (routeNo === 4 ? 36 : 38) : 43 + Math.floor(jr() * 5);
      finishTurn(l, { pickup: pickups.indexOf(i), drop: drops.indexOf(i), of: group.length }, group, { driveMin, late: Math.floor(jr() * 3) });
    }
  });
}

// Today's first car: two learners driven, one driving, one boarded (the last turn).
const settleTimes = (route: Route, drivingIdx: number) => {
  const drivingLesson = route.lessons[drivingIdx]!;
  // The turns are back to back; the one at the wheel began within the last 45 minutes.
  const began = drivingLesson.startsAt <= now && now.getTime() < drivingLesson.startsAt.getTime() + minutes(drivingLesson.durationMinutes) ? drivingLesson.startsAt : new Date(floor5m * 60_000 + startOfToday - minutes(10));
  return (k: number) => new Date(began.getTime() - minutes((drivingIdx - k) * 45));
};
const startOfToday = at(0, 0).getTime();
const markDone = (l: LessonRow) => {
  if (l.status !== "completed") {
    l.status = "completed";
    makeNote(l.id, l.instructorId, l.kind, "CL", 0.5, 0, false);
  }
};
const markOpen = (l: LessonRow) => {
  if (l.status !== "scheduled") {
    l.status = "scheduled";
    const at = noteRows.findIndex((n) => n.lessonId === l.id);
    if (at >= 0) noteRows.splice(at, 1);
  }
};
{
  const lessonsOf = hero1.lessons;
  const n = lessonsOf.length;
  const drivingIdx = n - 2;
  const turnStart = settleTimes(hero1, drivingIdx);
  const pickedUp = new Date(turnStart(0).getTime() - minutes(15));
  lessonsOf.forEach((l, k) => {
    if (k < drivingIdx) {
      markDone(l);
      const startedAt = new Date(turnStart(k).getTime() + minutes(k));
      Object.assign(l, { stopStatus: "driven", boardedAt: pickedUp, driveStartedAt: startedAt, driveEndedAt: new Date(startedAt.getTime() + minutes(k === 0 ? 44 : 46)) });
    } else if (k === drivingIdx) {
      markOpen(l);
      Object.assign(l, { stopStatus: "driving", boardedAt: pickedUp, driveStartedAt: turnStart(k) });
    } else {
      markOpen(l);
      Object.assign(l, { stopStatus: "boarded", boardedAt: pickedUp });
    }
  });
}
// The second car has just left the school: the nearest learner is next, the others are waiting.
{
  const order = pickupOrder(hero2.lessons);
  hero2.lessons.forEach((l) => markOpen(l));
  hero2.lessons[order[0]!]!.stopStatus = "en_route";
}
// Every other route today: turns that are over are done, the rest are still to come.
for (const r of routesToday) {
  if (r === hero1 || r === hero2) continue;
  r.lessons.forEach((l) => {
    if (l.status === "completed") finishTurn(l, { pickup: r.lessons.indexOf(l), drop: r.lessons.indexOf(l), of: r.lessons.length }, r.lessons, { driveMin: 43 + Math.floor(jr() * 5) });
    else if (l.status === "no_show") l.stopStatus = "skipped";
  });
}

const checkouts: Route[] = [hero1, hero2];
const assignmentRows: Record<string, unknown>[] = [];
const positionRows: Record<string, unknown>[] = [];
const odoOf = (vehIdx: number) => veh(vehIdx).odo;
const lerp = (a: LatLng, b: LatLng, t: number): LatLng => ({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t });
const pointOf = (l: LessonRow): LatLng => ({ lat: l.pickupLat!, lng: l.pickupLng! });

checkouts.forEach((r, n) => {
  const vehIdx = r.lessons[0]!.vehIdx!;
  const assignmentId = id();
  const onRoute = n === 0;
  // First car: leaves 45 minutes before its first turn and is out driving. Second car: left the school 12 minutes ago.
  const startedAt = new Date(onRoute ? Math.min(now.getTime() - minutes(120), r.lessons[0]!.driveStartedAt!.getTime() - minutes(30)) : now.getTime() - minutes(12));
  assignmentRows.push({ id: assignmentId, vehicleId: veh(vehIdx).id, instructorId: ins[r.instructorIdx]!.id, startedAt, endedAt: null, startOdometerKm: odoOf(vehIdx), endOdometerKm: null });

  // Mid-route the car drives about near the last learner's home; the other one is on its way to the first pickup.
  const target = onRoute ? r.lessons.at(-1)! : r.lessons[pickupOrder(r.lessons)[0]!]!;
  const from: LatLng = onRoute ? pointOf(r.lessons[0]!) : { lat: SCHOOL.lat, lng: SCHOOL.lng };
  const fixes = 8;
  for (let f = 0; f < fixes; f++) {
    const progress = onRoute ? Math.min(1, (f + 1) / 5) : ((f + 1) / fixes) * 0.7;
    const here = lerp(from, pointOf(target), progress);
    const noise = () => (jr() - 0.5) * 0.0004;
    const p = { lat: here.lat + noise(), lng: here.lng + noise() };
    inArea(p, "a car position");
    positionRows.push({
      id: id(), assignmentId, vehicleId: veh(vehIdx).id, lat: Math.round(p.lat * 1e6) / 1e6, lng: Math.round(p.lng * 1e6) / 1e6,
      speedKmh: onRoute && f >= 4 ? 8 : 18 + Math.round(jr() * 14), heading: Math.round((bearing(pointOf(target)) * 180) / Math.PI + 360) % 360,
      accuracyM: 6 + Math.round(jr() * 8), recordedAt: new Date(now.getTime() - 20_000 - (fixes - 1 - f) * 60_000),
    });
  }
});
// Past check-outs so the vehicle page has a history.
for (const [x, r] of checkouts.entries()) {
  const vehIdx = r.lessons[0]!.vehIdx!;
  let odo = odoOf(vehIdx);
  for (const daysAgo of [1, 2, 3]) {
    const driven = 38 + rint(0, 30);
    assignmentRows.push({
      id: id(), vehicleId: veh(vehIdx).id, instructorId: ins[r.instructorIdx]!.id, startedAt: at(-daysAgo, x === 0 === !eveningNow ? 6 : 13, 50), endedAt: at(-daysAgo, x === 0 === !eveningNow ? 13 : 20, 5),
      startOdometerKm: odo - driven, endOdometerKm: odo,
    });
    odo -= driven;
  }
}

// Route sizes over every seeded day: all of them must be 3 or 4 learners (instructor plus four seats).
const finalRoutes = [...dayRoutes().values()];
const sizes = finalRoutes.map((g) => g.length);
const minStops = Math.min(...sizes);
const maxStops = Math.max(...sizes);
if (minStops < MIN_STOPS || maxStops > MAX_STOPS) throw new Error(`Seed routes must have ${MIN_STOPS} to ${MAX_STOPS} learners, got ${minStops} to ${maxStops}`);
if (routesToday.length !== finalRoutes.filter((g) => ymd(g[0]!.startsAt) === todayKey).length) throw new Error("Seed's routes for today do not match the final lessons");
for (const g of finalRoutes) {
  // Turns run strictly back to back: each starts the moment the one before ends (no gap, no overlap), all in one car.
  g.slice(1).forEach((l, i) => {
    if (l.startsAt.getTime() !== g[i]!.startsAt.getTime() + minutes(g[i]!.durationMinutes)) throw new Error(`Seed turns on a route are not back to back (${l.startsAt.toISOString()})`);
  });
  if (new Set(g.map((l) => l.vehicleId)).size !== 1) throw new Error("Seed route has more than one car");
}
const turnLogs = lessonRows.filter((l) => l.driveEndedAt && l.driveStartedAt).map((l) => Math.round((l.driveEndedAt!.getTime() - l.driveStartedAt!.getTime()) / 60_000));
console.log(`routes: ${finalRoutes.length} over ${new Set(finalRoutes.map((g) => ymd(g[0]!.startsAt))).size} days, ${minStops} to ${maxStops} learners each (today: ${routesToday.length}, ${routesToday.map((r) => r.lessons.length).join("/")})`);
console.log(`drive logs: ${turnLogs.length} finished turns, ${Math.min(...turnLogs)} to ${Math.max(...turnLogs)} min, ${turnLogs.filter((m) => m < 40).length} short (${pastShort.size} on purpose)`);
console.log(`in progress today: ${ins[hero1.instructorIdx]!.name}'s route ${hero1.lessons.map((l) => `${studentInfo.find((x) => x.id === l.studentKey)?.firstName}=${l.stopStatus}`).join(", ")}; ${ins[hero2.instructorIdx]!.name}'s route ${hero2.lessons.map((l) => `${studentInfo.find((x) => x.id === l.studentKey)?.firstName}=${l.stopStatus}`).join(", ")}`);

// Every pin in the demo is inside the radius (the two far enquiries are the only exceptions).
for (const l of lessonRows) if (l.pickupLat !== null) inArea({ lat: l.pickupLat, lng: l.pickupLng! }, "a lesson");
for (const e of enrollmentRows) if (e.pickupLat != null) inArea({ lat: e.pickupLat as number, lng: e.pickupLng as number }, "an enrolment");
for (const l of leadRows) if (l.pickupLat != null && !outsideLeadIds.has(l.id as string)) inArea({ lat: l.pickupLat as number, lng: l.pickupLng as number }, "an enquiry");

// ---------------------------------------------------------------------------
// Route rows (one per car, date and shift) and the link from each turn
// ---------------------------------------------------------------------------
const heroTurns = new Set([...hero1.lessons, ...hero2.lessons]);
const routeKeys = new Set<string>();
const routeRowsOut = finalRoutes.map((g) => {
  const rid = id();
  const key = `${g[0]!.vehicleId}|${ymd(g[0]!.startsAt)}|${shiftKey(g[0]!.startsAt)}`;
  if (routeKeys.has(key)) throw new Error(`Two seed routes share a car, day and shift: ${key}`);
  routeKeys.add(key);
  for (const l of g) l.routeId = rid;
  const status = g.some((l) => heroTurns.has(l)) ? "active" : g.every((l) => l.stopStatus === "done" || l.stopStatus === "skipped") ? "finished" : "planned";
  return { id: rid, date: ymd(g[0]!.startsAt), shift: shiftKey(g[0]!.startsAt), vehicleId: g[0]!.vehicleId!, plannedInstructorId: g[0]!.instructorId, status, createdAt: new Date(Math.min(g[0]!.startsAt.getTime(), now.getTime()) - 86_400_000) };
});
await insertAll(routes, routeRowsOut);

// Scooter classes: the learner comes to the school. Every scooter learner with a lesson ahead has a running scooter.
const scooterToday = lessonRows.filter((l) => l.vehIdx !== null && veh(l.vehIdx).type === "two_wheeler" && l.status !== "cancelled" && ymd(l.startsAt) === todayKey && l.kind !== "simulator" && l.kind !== "theory");
if (scooterToday.length < 2) throw new Error("Seed needs scooter classes today");
for (const l of lessonRows) {
  const learner = studentInfo.find((x) => x.id === l.studentKey);
  const wantsScooter = learner?.course === "TW" || (l.vehIdx !== null && veh(l.vehIdx).type === "two_wheeler");
  if (!wantsScooter || l.status !== "scheduled" || l.startsAt < now || l.kind === "simulator" || l.kind === "theory") continue;
  const row = l.vehIdx !== null ? vehicleRows[l.vehIdx] : undefined;
  if (!row || veh(l.vehIdx!).type !== "two_wheeler" || !isRunning(row as Parameters<typeof isRunning>[0], ymd(l.startsAt))) throw new Error(`A scooter lesson has no running scooter (${learner?.name ?? l.studentKey})`);
}

// ---------------------------------------------------------------------------
// Lessons, notes, fines
// ---------------------------------------------------------------------------
/** The student/instructor apps' stop for a routed lesson: pickup = drop = the learner's pin ([lng, lat]), labelled with the locality. */
const stopsOf = (l: LessonRow) => ({
  label: AREA_NAMES.find((a) => (l.pickupAddress ?? "").includes(a)) ?? l.pickupAddress ?? "Pickup",
  pickup: [l.pickupLng!, l.pickupLat!] as [number, number],
  drop: [l.pickupLng!, l.pickupLat!] as [number, number],
});
await insertAll(lessons, lessonRows.map((l) => ({
  id: l.id, enrollmentId: l.enrollmentId, leadId: l.leadId, instructorId: l.instructorId, vehicleId: l.vehicleId, kind: l.kind, startsAt: l.startsAt,
  durationMinutes: l.durationMinutes, status: l.status, pickupAddress: l.pickupAddress, pickupLat: l.pickupLat, pickupLng: l.pickupLng, routeId: l.routeId,
  stops: l.routeId && l.pickupLat !== null ? stopsOf(l) : null,
  stopStatus: l.stopStatus, boardedAt: l.boardedAt, driveStartedAt: l.driveStartedAt, driveEndedAt: l.driveEndedAt, droppedAt: l.droppedAt, priceInr: l.priceInr, cancelledAt: l.cancelledAt, lateCancel: l.lateCancel, createdAt: l.createdAt,
})));
await insertAll(lessonNotes, noteRows.map((n) => ({ id: id(), ...n })));
await insertAll(vehicleAssignments, assignmentRows);
// The instructor app's "car I have out" columns mirror the open assignments.
for (const a of assignmentRows.filter((r) => r.endedAt === null)) {
  await db.update(vehicles).set({ instructor: a.instructorId as string, assigned: a.startedAt as Date }).where(eq(vehicles.id, a.vehicleId as string));
}
await insertAll(vehiclePositions, positionRows);

const yasin = byName("Yasin Khan");
const tracedLesson = lessonRows.filter((l) => l.studentKey === yasin.id && l.status === "completed" && l.vehicleId).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())[2];
await insertAll(fines, [
  tracedLesson
    ? { id: id(), vehicleId: tracedLesson.vehicleId!, occurredAt: new Date(tracedLesson.startsAt.getTime() + 25 * 60_000), amountInr: 1000, reason: "Signal jumping (e-challan)", lessonId: tracedLesson.id, instructorId: tracedLesson.instructorId, studentId: yasin.id, status: "unpaid" }
    : null,
  { id: id(), vehicleId: veh(3).id, occurredAt: at(-9, 21, 40), amountInr: 2000, reason: "Over-speeding on the expressway (e-challan, no lesson at that time)", status: "unpaid" },
  { id: id(), vehicleId: veh(14).id, occurredAt: at(-20, 18, 5), amountInr: 500, reason: "Parked in no-parking zone", status: "paid" },
].filter(Boolean));

// ---------------------------------------------------------------------------
// Instructor payouts for last month
// ---------------------------------------------------------------------------
const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
const PAYOUT_MINUTES = [5400, 4920, 6300, 7080, 4500];
await insertAll(instructorPayouts, PAYOUT_MINUTES.map((minutes, i) => ({
  id: id(), instructorId: ins[i]!.id, periodStart: ymd(lastMonthStart), periodEnd: ymd(lastMonthEnd), minutesTaught: minutes, hourlyRateInr: ins[i]!.rate,
  amountInr: Math.round((minutes / 60) * ins[i]!.rate), paidAt: i < 4 ? at(-now.getDate() + 2 + i, 12) : null,
})));

// ---------------------------------------------------------------------------
// Notifications and a share link
// ---------------------------------------------------------------------------
const dawnId = ins[0]!.id;
const samId = ins[1]!.id;
const priya = byName("Priya Nair");
const N = (userId: string, kind: string, title: string, body: string, hoursAgo: number, read: boolean, href: string | null = null) => ({
  id: id(), userId, kind, title, body, href, readAt: read ? new Date(now.getTime() - (hoursAgo - 1) * 3_600_000) : null, createdAt: new Date(now.getTime() - hoursAgo * 3_600_000),
});
await insertAll(notifications, [
  N(adminId, "breakdown", "Car 7 broke down at 06:15", "Car 7 – Maruti Dzire overheated on the NH 66 bypass. Lessons today in it need another car.", 5, false, "/admin/vehicles"),
  N(adminId, "general", "Ganesh is on sick leave", "Ganesh Iyer is off today and tomorrow. Reassign his lessons.", 6, false, "/admin/instructors"),
  N(adminId, "vehicle_due", "Car 3 service due in 5 days", "Car 3 – Tata Tiago is due for its periodic service on " + dstr(5) + ".", 30, false, "/admin/vehicles"),
  N(adminId, "licence_expiry", "2 learner's licences expire within 30 days", "Pooja Mathew and Ananya Menon need to take their test or renew.", 28, false, "/admin/students"),
  N(adminId, "payment_due", "Payments overdue", "Several half-paid learners are past their due date.", 48, true, "/admin/students?status=dues"),
  N(dawnId, "lesson_reminder", "Next lesson: Yasin Khan", "Car Learner lesson today at 11:30 in Car 1.", 2, false, "/instructor"),
  N(dawnId, "lesson_moved", "Lesson moved", "Neha Krishnan's lesson was moved to tomorrow 09:00.", 20, true),
  N(dawnId, "general", "November payout processed", "Your payout for last month has been paid.", 120, true),
  N(samId, "lesson_reminder", "Next lesson: Priya Nair", "Two-Wheeler lesson today at 17:30.", 2, false, "/instructor"),
  N(samId, "lesson_cancelled", "Late cancellation", "A learner cancelled a lesson less than 3 hours before it started.", 26, false),
  N(samId, "general", "November payout processed", "Your payout for last month has been paid.", 120, true),
  N(yasin.id, "lesson_reminder", "Lesson today", "Your driving lesson with Dawn is today at 11:30.", 3, false, "/student"),
  N(yasin.id, "general", "LL online test coming up", `Your learner's licence online test is on ${dstr(4)}. Take a few practice tests first.`, 24, false, "/student/practice"),
  N(yasin.id, "course_offer", "Refer a friend", "Refer a friend to FirstGear and both of you get a free lesson.", 96, true),
  N(priya.id, "lesson_reminder", "Lesson today", "Your scooter lesson with Sam is today at 17:30.", 3, false, "/student"),
  N(priya.id, "payment_due", "Balance due", "The balance on your Two-Wheeler invoice is pending.", 36, false, "/student/billing"),
  N(priya.id, "review_request", "How were your lessons?", "Tell us how your lessons with Sam are going.", 100, true),
]);
await insertAll(reportShares, [
  { id: id(), token: "demo-today-share", range: "today", createdById: adminId, expiresAt: at(7, 12) },
  { id: id(), token: "demo-week-share", range: "week", createdById: adminId, expiresAt: at(7, 12) },
]);

// ---------------------------------------------------------------------------
// Demo logins of the student / instructor apps (PR #1's demo-students.ts and demo-refresher.ts), on Kodungallur data.
// An email that already exists above is left alone (neha.student and rohan.student are scenario learners here).
// ---------------------------------------------------------------------------
{
  const clId = COURSES.CL.id;
  const demoLearners: [string, string][] = [
    ["Anu Rao", ""], ["Arjun Shah", "Sringapuram"], ["Neha Patil", "Kodungallur town"], ["Kabir Joshi", "Lokamaleswaram"], ["Meera Nair", "Methala"],
    ["Rohan Das", "Kottappuram"], ["Sara Khan", "Pullut"], ["Aditya Roy", "Edavilangu"], ["Isha Jain", "Eriyad"], ["Vivek Menon", "Azhikode"],
  ];
  const existing = new Set((await db.select({ email: users.email }).from(users)).map((u) => u.email));
  const added: unknown[] = [];
  let slot = 0;
  for (const [name, area] of demoLearners) {
    const email = `${name.split(" ")[0]!.toLowerCase()}.student@driveguru.test`;
    if (existing.has(email)) continue;
    const a = area ? AREAS[area]! : null;
    const pin = a ? inArea({ lat: a.lat + (slot % 3) * 0.0012, lng: a.lng + (slot % 4) * 0.0010 }, `${name} (demo)`) : null;
    const [u] = await db.insert(users).values({ name, email, role: "student", passwordHash, phone: phone(300 + slot) }).returning();
    const [e] = await db.insert(enrollments).values({
      studentId: u!.id, courseId: clId, instructorId: ins[1]!.id,
      pickupAddress: pin ? `${area}, Kodungallur` : null, pickupLat: pin?.lat ?? null, pickupLng: pin?.lng ?? null,
    }).returning();
    // Tomorrow, on Sam's evening shift, in the first free quarter hour from 14:00.
    const start = place({ ins: 1, veh: null, who: email, day: 1, h: 14 + slot * 0.75, dur: 45 });
    if (start) {
      const [l] = await db.insert(lessons).values({
        enrollmentId: e!.id, instructorId: ins[1]!.id, durationMinutes: 45, startsAt: start,
        pickupAddress: pin ? `${area}, Kodungallur` : null, pickupLat: pin?.lat ?? null, pickupLng: pin?.lng ?? null,
        stops: pin ? { label: area, pickup: [pin.lng, pin.lat], drop: [pin.lng, pin.lat] } : null,
      }).returning();
      added.push({ ...l, vehIdx: null, studentKey: u!.id });
    }
    slot++;
  }
  // Riya: a pay-per-lesson refresher learner with one lesson tomorrow with Dawn.
  if (!existing.has("refresher.student@driveguru.test")) {
    const [u] = await db.insert(users).values({ name: "Riya", email: "refresher.student@driveguru.test", role: "student", passwordHash, phone: phone(399) }).returning();
    const a = AREAS["Kodungallur town"]!;
    const pin = inArea({ lat: a.lat, lng: a.lng }, "Riya (demo)");
    const [e] = await db.insert(enrollments).values({ studentId: u!.id, courseId: COURSES.RF.id, instructorId: ins[0]!.id, pickupAddress: "Kodungallur town", pickupLat: pin.lat, pickupLng: pin.lng }).returning();
    const start = place({ ins: 0, veh: null, who: "riya", day: 1, h: 9, dur: 60 });
    if (start) {
      const [l] = await db.insert(lessons).values({
        enrollmentId: e!.id, instructorId: ins[0]!.id, durationMinutes: 60, startsAt: start, kind: "refresher",
        pickupAddress: "Kodungallur town", pickupLat: pin.lat, pickupLng: pin.lng, stops: { label: "Kodungallur town", pickup: [pin.lng, pin.lat], drop: [pin.lng, pin.lat] },
      }).returning();
      added.push({ ...l, vehIdx: null, studentKey: u!.id });
    }
  }
  lessonRows.push(...(added as LessonRow[]));
}

// ---------------------------------------------------------------------------
// Self-check the schedule before finishing.
// ---------------------------------------------------------------------------
const insById = new Map(ins.map((i) => [i.id, i]));
let clashes = 0;
let outOfShift = 0;
const grouped = new Map<string, LessonRow[]>();
for (const l of lessonRows) {
  for (const key of [`i:${l.instructorId}`, ...(l.vehicleId ? [`v:${l.vehicleId}`] : [])]) grouped.set(key, [...(grouped.get(key) ?? []), l]);
  const I = insById.get(l.instructorId)!;
  const m = l.startsAt.getHours() * 60 + l.startsAt.getMinutes();
  if (m < I.lo || m + l.durationMinutes > I.hi) outOfShift++;
}
for (const list of grouped.values()) {
  list.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  for (let i = 1; i < list.length; i++) {
    if (list[i]!.startsAt.getTime() < list[i - 1]!.startsAt.getTime() + list[i - 1]!.durationMinutes * 60_000) clashes++;
  }
}
// ---------------------------------------------------------------------------
// Car 7 broke down at 06:15 with Ganesh's route on it. Re-plan it with the real planner, so the demo shows a moved
// route (a cancelled route under "Moved", the learners on a spare car) and the notifications that go with it.
// ---------------------------------------------------------------------------
{
  const car7 = veh(CAR7);
  const onCar7 = (await db.select().from(routes)).filter((r) => r.vehicleId === car7.id && r.status !== "cancelled");
  if (!onCar7.length) throw new Error("Seed needs a route on Car 7");
  const inboxBefore = (await db.select().from(notifications)).length;
  const re = await rerouteVehicle(car7.id, at(0, 6, 15));
  if (re.routesMoved < 1 || re.lessonsMoved < 1) throw new Error(`Seed re-plan moved nothing: ${JSON.stringify(re)}`);
  const allRoutes = await db.select().from(routes);
  const cancelled = allRoutes.filter((r) => r.status === "cancelled");
  const moved = (await db.select().from(lessons)).filter((l) => cancelled.some((r) => r.id === l.movedFromRouteId));
  const carName = (vid: string | null) => VEH.find((v) => v.id === vid)?.name.split(" – ")[0] ?? "no car";
  const inboxAfter = (await db.select().from(notifications)).length;
  console.log(`re-plan of ${car7.name.split(" – ")[0]} (broken down 06:15): ${re.routesMoved} route moved, ${re.lessonsMoved} lessons to ${[...new Set(moved.map((l) => carName(l.vehicleId)))].join(", ") || "-"}, ${re.needsRebooking} need a new slot, ${inboxAfter - inboxBefore} notifications sent`);
}
const scooterSummary = [...new Set(scooterToday.map((l) => `${veh(l.vehIdx!).name.split(" – ")[0]} ${l.startsAt.getHours()}:${pad(l.startsAt.getMinutes())}`))].join(", ");
console.log(`scooter classes today: ${scooterToday.length} (${scooterSummary}); every upcoming scooter lesson is on a running scooter`);
console.log(`route rows: ${routeRowsOut.length} (${routeRowsOut.filter((r) => r.status === "active").length} active), turns strictly back to back, one car per route`);
console.log(`routes today: ${routesToday.length}; cars out: ${checkouts.map((c) => `${ins[c.instructorIdx]!.name} in ${veh(c.lessons[0]!.vehIdx!).name}`).join(", ") || "none"}; ${pinsChecked.length} pins checked (max ${SCHOOL.radiusKm} km)`);
console.log(`seeded: ${userRows.length} students, ${lessonRows.length} lessons, ${invoiceRows.length} invoices, ${leadRows.length} leads; unplaced=${placeFailures} clashes=${clashes} outOfShift=${outOfShift}`);
console.log(`days from today to LL expiry: ${["Pooja Mathew", "Ananya Menon"].map((n) => { const c = LEARNERS.find((l) => l.name === n)!; return daysBetween(dstr(0), addDays(dstr(-c.llAgo!), 183)); }).join(", ")}`);
console.log(`login password for every user: ${SEED_PASSWORD}`);
process.exit(0);
