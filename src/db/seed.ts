import { randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { hashPassword } from "@/server/auth/password";
import { computeInvoice, invoiceStatus, type Line } from "@/server/billing/gst";
import { SKILLS, type SkillKey } from "@/server/domain/skills";
import { addDays, daysBetween, learnerLicenceDates } from "@/server/licence/dates";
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
  practiceTests,
  reportShares,
  studentDocuments,
  users,
  vehicleServices,
  vehicles,
} from "./schema";

nextEnv.loadEnvConfig(process.cwd());

/*
 * Demo data for "FirstGear Driving School, Pune". Everything is relative to today so the
 * dashboards always have "today", "this week" and "this month" data. Re-runnable.
 * Dev-only password shared by every seeded user: "driveguru".
 */
const SEED_PASSWORD = "driveguru";
const PLACEHOLDER_FILE = "data:text/plain;base64,ZGVtbw==";

const now = new Date();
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

const db = await getDb();

// ---------------------------------------------------------------------------
// Clear everything (children first), then insert.
// ---------------------------------------------------------------------------
await db.delete(reportShares);
await db.delete(notifications);
await db.delete(lessonNotes);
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
  { name: "Meera Kulkarni", email: "meera.instructor@driveguru.test", g: "female", shift: "morning", rate: 320, car: 2 },
  { name: "Rahul Deshmukh", email: "rahul.instructor@driveguru.test", g: "male", shift: "both", rate: 350, car: 3 },
  { name: "Anita Joshi", email: "anita.instructor@driveguru.test", g: "female", shift: "evening", rate: 260, car: 4 },
  { name: "Vikram Patil", email: "vikram.instructor@driveguru.test", g: "male", shift: "morning", rate: 300, car: 5 },
  { name: "Sunita Pawar", email: "sunita.instructor@driveguru.test", g: "female", shift: "both", rate: 340, car: 7 },
  { name: "Imran Shaikh", email: "imran.instructor@driveguru.test", g: "male", shift: "evening", rate: 250, car: 8 },
  { name: "Ganesh Jadhav", email: "ganesh.instructor@driveguru.test", g: "male", shift: "morning", rate: 270, car: 9 },
  { name: "Nitin Gaikwad", email: "nitin.instructor@driveguru.test", g: "male", shift: "evening", rate: 290, car: 10 },
] as const;
const SHIFT_WINDOW = { morning: [6 * 60, 13 * 60], evening: [13 * 60, 20 * 60], both: [6 * 60, 20 * 60] } as const;
const ins = INSTRUCTORS.map((x, i) => ({ ...x, id: id(), lo: SHIFT_WINDOW[x.shift][0], hi: SHIFT_WINDOW[x.shift][1], phone: phone(100 + i) }));
const GANESH = 8; // on sick leave today

await insertAll(users, [
  { id: adminId, name: "Admin", email: "admin@driveguru.test", role: "admin", passwordHash, phone: phone(1), gender: "male" },
  ...ins.map((i) => ({
    id: i.id, name: i.name, email: i.email, role: "instructor", passwordHash, phone: i.phone, gender: i.g,
    shift: i.shift, hourlyRateInr: i.rate, address: "Pune", dateOfBirth: `${now.getFullYear() - rint(28, 45)}-0${rint(1, 9)}-1${rint(0, 9)}`,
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
  ...CAR_MODELS.map((m, i): Veh => ({ id: id(), name: `Car ${i + 1} – ${m}`, type: "car", reg: `MH12DG${1100 + i * 37}`, odo: rint(24000, 68000) })),
  ...SCOOTER_MODELS.map((m, i): Veh => ({ id: id(), name: `Scooter ${i + 1} – ${m}`, type: "two_wheeler", reg: `MH12FK${3400 + i * 41}`, odo: rint(9000, 31000) })),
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

await insertAll(vehicles, VEH.map((v, i) => ({
  id: v.id, name: v.name, type: v.type, regNumber: v.reg,
  status: i === CAR7 ? "breakdown" : i === 17 ? "in_service" : "available",
  dualControl: v.type === "car", odometerKm: v.odo,
  insuranceExpiresOn: i === 13 ? dstr(6) : i === 15 ? dstr(24) : dstr(rint(90, 320)),
  pucExpiresOn: i === 8 ? dstr(-10) : dstr(rint(20, 150)),
  fitnessExpiresOn: v.type === "car" ? dstr(rint(200, 700)) : null,
  nextServiceDueOn: i === 2 ? dstr(5) : dstr(rint(25, 70)),
  contactUserId: adminId,
})));
await insertAll(vehicleServices, serviceRows);
await insertAll(fuelLogs, fuelRows);

// Breakdowns: Car 7 is the lemon (open one today 06:15), Car 4 had a puncture.
await insertAll(breakdowns, [
  { vehicleId: veh(CAR7).id, reportedAt: at(0, 6, 15), description: "Engine overheating on Karve Road, coolant leak. Towed to garage.", repairCostInr: null, resolvedAt: null },
  { vehicleId: veh(CAR7).id, reportedAt: at(-22, 9, 40), description: "Clutch plate failure during lesson.", repairCostInr: 6200, resolvedAt: at(-20, 17) },
  { vehicleId: veh(CAR7).id, reportedAt: at(-41, 7, 5), description: "Battery dead, would not start.", repairCostInr: 3500, resolvedAt: at(-41, 12) },
  { vehicleId: veh(3).id, reportedAt: at(-14, 16, 20), description: "Flat tyre punctured near Hadapsar.", repairCostInr: 400, resolvedAt: at(-14, 18) },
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
  studentKey: string; vehIdx: number | null;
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
    createdAt: new Date(Math.min(start.getTime(), now.getTime()) - 3 * 86_400_000), studentKey: o.who, vehIdx: o.veh,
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
const AREAS: Record<string, [string, string[]]> = {
  Kothrud: ["411038", ["Karve Road", "Paud Road", "Bhusari Colony"]],
  Baner: ["411045", ["Baner Road", "Pashan Link Road", "Sus Road"]],
  Aundh: ["411007", ["ITI Road", "DP Road", "Parihar Chowk"]],
  Hadapsar: ["411028", ["Magarpatta Road", "Solapur Road", "Fursungi"]],
  "Viman Nagar": ["411014", ["Nagar Road", "Symbiosis Road", "Lunkad Gardens"]],
};
const SOCIETIES = ["Sai Residency", "Kumar Paradise", "Shreeji Heights", "Rohan Garden", "Gokul Apartments", "Silver Oak Society", "Ganesh Kunj", "Mont Vert"];

const LEARNERS: Spec[] = [
  // Two-Wheeler
  { name: "Priya Nair", g: "female", c: "TW", i: 1, a: "Baner", age: 19, lic: "la", llTest: 2, done: 2, past: [-5, -3], up: 3, fut: [0, 1, 3], td: 17.5, h: 17, pay: "H", pt: "N1", veh: 12 },
  { name: "Omkar Phadke", g: "male", c: "TW", i: 7, a: "Hadapsar", age: 24, lic: "el", llAgo: 45, done: 12, up: 0, pay: "F", xpay: "U", veh: 13 },
  { name: "Tanvi Joshi", g: "female", c: "TW", i: 4, a: "Kothrud", age: 20, lic: "d1", llAgo: 70, test: -21, done: 10, endDay: -23, floor: -40, up: 0, pay: "F", veh: 14 },
  { name: "Harsh Agarwal", g: "male", c: "TW", i: 9, a: "Viman Nagar", age: 22, lic: "tf", llAgo: 80, test: -8, done: 12, endDay: -10, up: 0, pay: "F", xpay: "H", veh: 15 },
  { name: "Sakshi Pawar", g: "female", c: "TW", i: 4, a: "Aundh", age: 17, lic: "la", llTest: 7, done: 4, up: 3, td: 15.5, pay: "H", guardian: true, docs: "partial", veh: 16, pt: "N1" },
  { name: "Rutuja Shinde", g: "female", c: "TW", i: 6, a: "Baner", age: 19, lic: "p1", llAgo: 75, test: -4, done: 10, endDay: -7, up: 0, pay: "F", guardian: true, veh: 17 },
  // Refresher
  { name: "Mahesh Rane", g: "male", c: "RF", i: 3, a: "Hadapsar", age: 41, done: 3, up: 1, fut: [0], td: 15, pay: "F", payAgo: 0, jn: 14 },
  { name: "Sunil Kamble", g: "male", c: "RF", i: 5, a: "Kothrud", age: 38, done: 2, up: 2, pay: "F", jn: 10 },
  { name: "Deepa Naik", g: "female", c: "RF", i: 2, a: "Aundh", age: 45, done: 4, up: 0, pay: "U", jn: 20, wantsF: true },
  // Car Learner
  { name: "Yasin Khan", g: "male", c: "CL", i: 0, a: "Kothrud", age: 22, lic: "la", llTest: 4, done: 5, past: [-9, -7, -5, -3, -1], up: 4, fut: [0, 2, 4, 6], td: 11.5, h: 10, pay: "HB", bal: 6, jn: 10, pt: "N2" },
  { name: "Neha Gokhale", g: "female", c: "CL", i: 0, a: "Aundh", age: 21, lic: "la", llTest: 6, done: 12, up: 4, td: 9, pay: "H", pt: "N2", weak: true, wantsF: true },
  { name: "Aditya Kulkarni", g: "male", c: "CL", i: 3, a: "Hadapsar", age: 26, lic: "p1", llAgo: 75, test: -4, done: 20, endDay: -6, up: 0, pay: "F" },
  { name: "Pooja Mehta", g: "female", c: "CL", i: 6, a: "Viman Nagar", age: 29, lic: "ex", llAgo: 168, done: 14, late: 1, up: 3, td: 8, pay: "HB", bal: 12, wantsF: true },
  { name: "Rohan Iyer", g: "male", c: "CL", i: 5, a: "Kothrud", age: 23, lic: "la", llTest: 3, done: 6, up: 3, fut: [0, 2, 4], td: 10, pay: "H", pt: "R", veh: CAR7 },
  { name: "Siddharth Bhosale", g: "male", c: "CL", i: GANESH, a: "Aundh", age: 25, lic: "li", llAgo: 20, done: 8, up: 3, fut: [0, 1, 3], td: 9, pay: "H" },
  { name: "Ishaan Chavan", g: "male", c: "CL", i: 1, a: "Baner", age: 18, lic: "tb", llAgo: 70, test: 3, done: 18, up: 2, td: 16, pay: "F", guardian: true },
  { name: "Ananya Rao", g: "female", c: "CL", i: 2, a: "Aundh", age: 27, lic: "ex", llAgo: 172, done: 16, up: 3, td: 7, pay: "H", wantsF: true },
  { name: "Karan Malhotra", g: "male", c: "CL", i: 9, a: "Viman Nagar", age: 31, lic: "la", llTest: 7, done: 7, late: 1, up: 3, td: 17, pay: "H", pt: "N1" },
  { name: "Mira Sathe", g: "female", c: "CL", i: 4, a: "Kothrud", age: 24, lic: "p2", llAgo: 80, test: -3, done: 23, endDay: -5, up: 0, pay: "F", xpay: "F", wantsF: true },
  // Car + Licence
  { name: "Vedant Gupta", g: "male", c: "CP", i: 3, a: "Kothrud", age: 28, lic: "la", llTest: 5, done: 10, late: 2, up: 3, td: 9.5, pay: "HB", bal: 0, jn: 30, pt: "R" },
  { name: "Shruti Kale", g: "female", c: "CP", i: 6, a: "Baner", age: 18, lic: "la", llTest: 1, done: 9, up: 3, td: 11, pay: "H", guardian: true, pt: "N1", wantsF: true },
  { name: "Arjun Reddy", g: "male", c: "CP", i: 7, a: "Hadapsar", age: 30, lic: "la", llTest: 6, done: 5, late: 1, up: 4, td: 14, pay: "H", pt: "R", docs: "partial" },
  { name: "Kavya Sharma", g: "female", c: "CP", i: 0, a: "Aundh", age: 25, lic: "la", llTest: 4, done: 13, ok: 1, up: 3, td: 7.5, pay: "F", pt: "R", wantsF: true },
  { name: "Nikhil Salunkhe", g: "male", c: "CP", i: 5, a: "Viman Nagar", age: 27, lic: "el", llAgo: 38, done: 11, ok: 1, up: 3, td: 8, pay: "HB", bal: 4 },
  { name: "Riya Bansal", g: "female", c: "CP", i: 4, a: "Baner", age: 22, lic: "tb", llAgo: 70, test: 5, done: 19, late: 1, up: 0, pay: "HB", bal: 2, wantsF: true },
  { name: "Yash Wagh", g: "male", c: "CP", i: 1, a: "Hadapsar", age: 20, lic: "el", llAgo: 33, done: 6, ns: 1, up: 3, td: 15, pay: "H" },
  { name: "Tejas Mane", g: "male", c: "CP", i: 9, a: "Kothrud", age: 33, lic: "tb", llAgo: 90, test: 7, done: 20, up: 0, pay: "HB", bal: 8 },
  { name: "Gauri Thakur", g: "female", c: "CP", i: 2, a: "Aundh", age: 20, lic: "dp", done: 1, past: [-1], up: 3, fut: [2, 4, 7], pay: "H", jn: 2, guardian: true, wantsF: true },
  { name: "Pranav Ghate", g: "male", c: "CP", i: 7, a: "Viman Nagar", age: 19, lic: "dc", done: 0, up: 3, fut: [2, 4, 6], pay: "H", jn: 0, guardian: true },
  { name: "Sanjana Kelkar", g: "female", c: "CP", i: 6, a: "Aundh", age: 26, lic: "d1", llAgo: 90, test: -20, done: 20, endDay: -22, floor: -48, up: 0, pay: "F", wantsF: true },
];

const GUARDIAN_FIRST = ["Suresh", "Ramesh", "Anil", "Prakash", "Sunil", "Vijay"];
const METHODS = ["upi", "cash", "card", "upi", "cash", "upi", "card"] as const;
let methodI = 0;
const nextMethod = () => METHODS[methodI++ % METHODS.length]!;

type InvSpec = { key: string; studentId: string; enrollmentId: string; issuedAt: Date; lines: Line[]; dueOn: string | null };
const invSpecs: InvSpec[] = [];

const userRows: unknown[] = [];
const enrollmentRows: unknown[] = [];
const docRows: unknown[] = [];
const caseRows: unknown[] = [];
const testRows: unknown[] = [];
const studentInfo: { name: string; id: string; jn: number; course: CourseKey; ins: number; vehIdx: number | null; firstName: string; spec: Spec; enrId: string; address: string }[] = [];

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
  const address = `${rint(2, 41)}/${rint(1, 9)}, ${pick(SOCIETIES)}, ${pick(AREAS[s.a]![1])}, ${s.a}, Pune ${AREAS[s.a]![0]}`;
  const guardianFirst = GUARDIAN_FIRST[k % GUARDIAN_FIRST.length]!;
  userRows.push({
    id: studentId, name: s.name, email: `${firstName.toLowerCase()}.student@driveguru.test`, role: "student", passwordHash,
    phone: phone(200 + k), gender: s.g, address, dateOfBirth: `${now.getFullYear() - s.age}-${pad((k * 5) % 12 + 1)}-${pad((k * 7) % 27 + 1)}`,
    ...(s.guardian ? { guardianName: `${guardianFirst} ${s.name.split(" ")[1]}`, guardianPhone: phone(300 + k), guardianEmail: `${guardianFirst.toLowerCase()}.${s.name.split(" ")[1]!.toLowerCase()}@example.com` } : {}),
  });

  const vehIdx: number | null = s.veh ?? (s.c === "TW" ? 12 + (k % 6) : I.car);
  const h0 = s.h ?? (I.shift === "morning" ? 7 + (k % 5) : I.shift === "evening" ? 15 + (k % 4) : 8 + (k % 8));
  const dur = course.lessonMinutes;
  const late = s.late ?? 0;
  const ok = s.ok ?? 0;
  const ns = s.ns ?? 0;

  // Past lessons (chronological). Cancel/no-show slots sit in the middle, never last.
  const n = s.past?.length ?? s.done + late + ok + ns;
  const days = s.past ?? genDays(n, s.endDay ?? -1, s.floor ?? -30);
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
      enr: enrId, ins: s.i, veh: kind === "simulator" ? null : vehIdx, who: studentId, day, h: h0, dur, kind, type, pickup: kind === "simulator" ? null : pickup,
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
  const futDays = s.fut ?? (s.td !== undefined ? [0, 2, 4, 6, 9].slice(0, s.up) : [1 + (k % 2), 3 + (k % 2), 5, 8, 9].slice(0, s.up));
  futDays.slice(0, s.up).forEach((day) => {
    const kind = lessonKind(counted);
    const today = day === 0;
    // Car 7 is out of action after today: later lessons move to the spare car.
    const v = vehIdx === CAR7 && day > 0 ? CAR12 : vehIdx;
    emit({
      enr: enrId, ins: s.i, veh: kind === "simulator" ? null : v, who: studentId, day, h: today && s.td !== undefined ? s.td : h0, dur, kind, type: "future",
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
    const num = (x: number) => `MH12/${String(x).padStart(7, "0")}/${now.getFullYear()}`;
    if (lic === "dp") caseRows.push({ ...base, stage: "docs_pending", notes: "Address proof and photo still to be submitted." });
    else if (lic === "dc") caseRows.push({ ...base, stage: "docs_collected", notes: "Documents received, LL application to be filed." });
    else if (lic === "la") caseRows.push({ ...base, stage: "ll_applied", testDate: dstr(s.llTest!), notes: `LL online test booked for ${dstr(s.llTest!)} (Pune RTO). Practise the mock tests before then.` });
    else {
      const llIssuedOn = dstr(-s.llAgo!);
      const dates = learnerLicenceDates(llIssuedOn);
      const common = { ...base, llNumber: num(4100000 + k * 137), llIssuedOn, llExpiresOn: dates.llExpiresOn, testEligibleFrom: dates.testEligibleFrom, testVehicleId: vehIdx !== null ? veh(vehIdx).id : null };
      if (lic === "li") caseRows.push({ ...common, stage: "ll_issued", notes: `LL issued recently. Driving test possible from ${dates.testEligibleFrom}.` });
      else if (lic === "el") caseRows.push({ ...common, stage: "ll_issued", notes: "Eligible for the driving test. Book a slot." });
      else if (lic === "ex") caseRows.push({ ...common, stage: "ll_issued", notes: `LL expires on ${dates.llExpiresOn}. Book the test or renew.` });
      else if (lic === "tb") caseRows.push({ ...common, stage: "test_booked", testDate: dstr(s.test!), notes: "Driving test booked; school car on test day." });
      else if (lic === "tf") caseRows.push({ ...common, stage: "test_failed", testDate: dstr(s.test!), attempts: 1, notes: "Failed on reverse parking. Re-test after extra practice." });
      else if (lic === "p1") caseRows.push({ ...common, stage: "test_passed", testDate: dstr(s.test!), attempts: 1, notes: "Passed on the first attempt. DL to be dispatched." });
      else if (lic === "p2") caseRows.push({ ...common, stage: "test_passed", testDate: dstr(s.test!), attempts: 2, notes: `Failed first attempt on ${dstr(s.test! - 9)}, passed the second.` });
      else caseRows.push({ ...common, stage: "dl_issued", testDate: dstr(s.test!), attempts: 1, dlNumber: `MH1220${now.getFullYear()}${String(700000 + k * 91)}`, notes: "Passed first time. DL issued." });
    }
  }

  // Practice tests (15 questions, 60% to pass).
  const patterns = { R: [7, 9, 11, 12, 13], N1: [6, 8, 10, 7], N2: [5, 10, 12] };
  if (s.pt) {
    const scores = patterns[s.pt];
    scores.forEach((score, x) => testRows.push({ id: id(), studentId, score, total: 15, takenAt: at(-(scores.length - x) * 2, 19, 10) }));
  }
});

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
// Leads (30): 6 converted (linked to recent learners), 4 trial booked, 8 contacted, 7 new, 5 lost
// ---------------------------------------------------------------------------
type LeadStatus = "new" | "contacted" | "trial_booked" | "converted" | "lost";
type Source = "call" | "walk_in" | "whatsapp" | "website" | "referral";
const leadRows: Record<string, unknown>[] = [];
const byName = (n: string) => studentInfo.find((s) => s.name === n)!;
const addLead = (o: { name: string; phoneNo?: string; source: Source; course: CourseKey; status: LeadStatus; ago: number; follow?: number | null; studentId?: string; notes?: string; lic?: boolean; femaleIns?: boolean }) => {
  const course = COURSES[o.course];
  const leadId = id();
  leadRows.push({
    id: leadId, name: o.name, phone: o.phoneNo ?? phone(400 + leadRows.length), email: leadRows.length % 3 === 0 ? `${o.name.split(" ")[0]!.toLowerCase()}@example.com` : null,
    source: o.source, vehicleType: course.vehicleType, courseId: course.id, hasLearnerLicence: o.lic ?? false,
    pickupAddress: course.includesPickup ? `${pick(AREAS[pick(Object.keys(AREAS))]![1])}, Pune` : null, preferredTime: pick(["07:00", "08:30", "10:00", "17:00", "18:30"]),
    wantsFemaleInstructor: o.femaleIns ?? false, notes: o.notes ?? null, status: o.status, followUpOn: o.follow === undefined || o.follow === null ? null : dstr(o.follow),
    studentId: o.studentId ?? null, createdAt: past(at(-o.ago, 11, rint(0, 40))),
  });
  return leadId;
};
const SRC: Source[] = ["call", "walk_in", "whatsapp", "website", "referral"];
(["Gauri Thakur", "Pranav Ghate", "Yash Wagh", "Sakshi Pawar", "Karan Malhotra", "Shruti Kale"] as const).forEach((n, x) => {
  const st = byName(n);
  const lead = addLead({ name: n, phoneNo: phone(200 + LEARNERS.findIndex((l) => l.name === n)), source: SRC[x % 5]!, course: st.course, status: "converted", ago: Math.min(44, st.jn + rint(3, 9)), studentId: st.id, notes: "Enrolled after the enquiry.", femaleIns: st.spec.g === "female" });
  // Yash and Karan had a trial lesson before joining.
  if ((n === "Yash Wagh" || n === "Karan Malhotra") && st.jn + 4 <= 30) {
    const row = emit({ enr: null, lead, ins: st.ins, veh: st.vehIdx, who: lead, day: -(st.jn + 4), h: ins[st.ins]!.shift === "evening" ? 16 : 9, dur: COURSES[st.course].lessonMinutes, kind: "trial", type: "future", course: st.course, progress: 0.1, bias: 0, weak: false });
    if (row) row.leadId = lead;
  }
});
const TRIALS = [
  { name: "Kunal Pandit", source: "call", course: "CL", ago: 6, follow: 0, ins: 3, day: 1, h: 10 },
  { name: "Ritika Deshmukh", source: "whatsapp", course: "TW", ago: 4, follow: 1, ins: 7, day: 2, h: 16 },
  { name: "Amit Wadekar", source: "walk_in", course: "CP", ago: 3, follow: 0, ins: 2, day: 3, h: 8 },
  { name: "Jyoti Sonawane", source: "website", course: "CL", ago: 8, follow: null, ins: 5, day: 1, h: 9 },
] as const;
let trialScooter = 12;
for (const t of TRIALS) {
  const lead = addLead({ name: t.name, source: t.source, course: t.course, status: "trial_booked", ago: t.ago, follow: t.follow, notes: `Trial lesson booked for ${dstr(t.day)}.` });
  const v = t.course === "TW" ? trialScooter++ : ins[t.ins]!.car;
  const row = emit({ enr: null, lead, ins: t.ins, veh: v, who: lead, day: t.day, h: t.h, dur: COURSES[t.course].lessonMinutes, kind: "trial", type: "future", course: t.course, progress: 0, bias: 0, weak: false });
  if (row) row.leadId = lead;
}
const OTHERS: { name: string; source: Source; course: CourseKey; status: LeadStatus; ago: number; follow: number | null; notes?: string }[] = [
  { name: "Rajesh Patil", source: "call", course: "CL", status: "contacted", ago: 12, follow: 0, notes: "Wants weekend slots." },
  { name: "Sneha Bapat", source: "website", course: "TW", status: "contacted", ago: 9, follow: 0 },
  { name: "Manish Dhumal", source: "whatsapp", course: "CP", status: "contacted", ago: 15, follow: -1, notes: "Asked for fee instalments." },
  { name: "Pallavi Ranade", source: "referral", course: "CL", status: "contacted", ago: 20, follow: 2, notes: "Referred by Mira." },
  { name: "Farhan Sayyed", source: "walk_in", course: "CP", status: "contacted", ago: 18, follow: -2 },
  { name: "Divya Lokhande", source: "call", course: "RF", status: "contacted", ago: 25, follow: 1, notes: "Has LL, scared of highways." },
  { name: "Akash More", source: "whatsapp", course: "TW", status: "contacted", ago: 7, follow: 3 },
  { name: "Varsha Jagtap", source: "website", course: "CL", status: "contacted", ago: 30, follow: -3 },
  { name: "Chetan Surve", source: "call", course: "CP", status: "new", ago: 0, follow: 0 },
  { name: "Isha Kadam", source: "whatsapp", course: "CL", status: "new", ago: 1, follow: 0, notes: "Prefers a female instructor." },
  { name: "Tushar Gaikwad", source: "website", course: "TW", status: "new", ago: 1, follow: 1 },
  { name: "Namrata Deo", source: "walk_in", course: "CL", status: "new", ago: 2, follow: 0 },
  { name: "Sagar Bhalerao", source: "referral", course: "CP", status: "new", ago: 2, follow: null },
  { name: "Mrunal Apte", source: "call", course: "RF", status: "new", ago: 3, follow: null },
  { name: "Hemant Kulthe", source: "whatsapp", course: "CL", status: "new", ago: 0, follow: 0 },
  { name: "Vinay Gaikwad", source: "call", course: "CL", status: "lost", ago: 40, follow: null, notes: "Joined another school." },
  { name: "Pratik Jadhav", source: "website", course: "TW", status: "lost", ago: 35, follow: null, notes: "Price too high." },
  { name: "Shweta Ingle", source: "whatsapp", course: "CP", status: "lost", ago: 44, follow: null, notes: "No response after 3 calls." },
  { name: "Dinesh Pawar", source: "walk_in", course: "CL", status: "lost", ago: 28, follow: null, notes: "Postponed to next year." },
  { name: "Komal Shetye", source: "referral", course: "TW", status: "lost", ago: 38, follow: null, notes: "Chose a competitor closer to home." },
];
for (const o of OTHERS) addLead({ ...o, lic: o.status === "contacted" && o.ago % 2 === 0, femaleIns: o.notes?.includes("female") ?? false });
await insertAll(leads, leadRows);

// ---------------------------------------------------------------------------
// Lessons, notes, fines
// ---------------------------------------------------------------------------
await insertAll(lessons, lessonRows.map((l) => ({
  id: l.id, enrollmentId: l.enrollmentId, leadId: l.leadId, instructorId: l.instructorId, vehicleId: l.vehicleId, kind: l.kind, startsAt: l.startsAt,
  durationMinutes: l.durationMinutes, status: l.status, pickupAddress: l.pickupAddress, priceInr: l.priceInr, cancelledAt: l.cancelledAt, lateCancel: l.lateCancel, createdAt: l.createdAt,
})));
await insertAll(lessonNotes, noteRows.map((n) => ({ id: id(), ...n })));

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
  N(adminId, "breakdown", "Car 7 broke down at 06:15", "Car 7 – Maruti Dzire overheated on Karve Road. Lessons today in it need another car.", 5, false, "/admin/vehicles"),
  N(adminId, "general", "Ganesh is on sick leave", "Ganesh Jadhav is off today and tomorrow. Reassign his lessons.", 6, false, "/admin/instructors"),
  N(adminId, "vehicle_due", "Car 3 service due in 5 days", "Car 3 – Tata Tiago is due for its periodic service on " + dstr(5) + ".", 30, false, "/admin/vehicles"),
  N(adminId, "licence_expiry", "2 learner's licences expire within 30 days", "Pooja Mehta and Ananya Rao need to take their test or renew.", 28, false, "/admin/students"),
  N(adminId, "payment_due", "Payments overdue", "Several half-paid learners are past their due date.", 48, true, "/admin/students?status=dues"),
  N(dawnId, "lesson_reminder", "Next lesson: Yasin Khan", "Car Learner lesson today at 11:30 in Car 1.", 2, false, "/instructor"),
  N(dawnId, "lesson_moved", "Lesson moved", "Neha Gokhale's lesson was moved to tomorrow 09:00.", 20, true),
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
console.log(`seeded: ${userRows.length} students, ${lessonRows.length} lessons, ${invoiceRows.length} invoices, ${leadRows.length} leads; unplaced=${placeFailures} clashes=${clashes} outOfShift=${outOfShift}`);
console.log(`days from today to LL expiry: ${["Pooja Mehta", "Ananya Rao"].map((n) => { const c = LEARNERS.find((l) => l.name === n)!; return daysBetween(dstr(0), addDays(dstr(-c.llAgo!), 183)); }).join(", ")}`);
console.log(`login password for every user: ${SEED_PASSWORD}`);
process.exit(0);
