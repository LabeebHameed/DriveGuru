import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// A throwaway in-memory database and no server-only guard: the real booking path end to end.
vi.mock("server-only", () => ({}));
process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret";

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);
const date = (day: number) => `2026-12-${String(day).padStart(2, "0")}`;
const SOUTH = { lat: 10.2255, lng: 76.1966 };

let schema: typeof import("@/db/schema");
let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let booking: typeof import("../scheduling/booking");
let routesMod: typeof import("./routes");
let availability: typeof import("../scheduling/availability");

const ids = {} as Record<string, string>;
const course: Record<string, string> = {};
let seq = 0;

const mkUser = async (name: string, role: "instructor" | "student" | "admin") => {
  const [u] = await db.insert(schema.users).values({ name, email: `${name.toLowerCase().replace(/\W/g, "")}${seq++}@t.test`, passwordHash: "x", role }).returning();
  ids[name] = u!.id;
  return u!.id;
};
const mkVehicle = async (name: string, type: "car" | "two_wheeler" = "car", over: Partial<typeof schema.vehicles.$inferInsert> = {}) => {
  const [v] = await db.insert(schema.vehicles).values({ name, type, regNumber: `KL47${seq++}`, qrSecret: `secret-${name}`, odometerKm: 1000, ...over }).returning();
  ids[name] = v!.id;
  return v!.id;
};
const mkEnrollment = async (name: string, instructor: string, offset: number, type: "car" | "two_wheeler" = "car") => {
  const studentId = await mkUser(name, "student");
  const [e] = await db
    .insert(schema.enrollments)
    .values({ studentId, courseId: course[type]!, instructorId: ids[instructor]!, pickupAddress: `${name} house`, pickupLat: SOUTH.lat + offset, pickupLng: SOUTH.lng + offset })
    .returning();
  ids[`enr:${name}`] = e!.id;
  return e!.id;
};
const mkRoute = async (car: string, day: number, instructor: string) => {
  const [r] = await db.insert(schema.routes).values({ date: date(day), shift: "morning", vehicleId: ids[car]!, plannedInstructorId: ids[instructor]! }).returning();
  ids[`route:${car}:${day}`] = r!.id;
  return r!.id;
};
/** Three back-to-back turns from 7:00 on `car`'s morning route, picked up around `offset`. */
async function route3(car: string, day: number, instructor: string, offset: number) {
  const routeId = await mkRoute(car, day, instructor);
  for (let i = 0; i < 3; i++) {
    const name = `${car}-${day}-${i}`;
    const enrollmentId = await mkEnrollment(name, instructor, offset + i * 0.0004);
    const [l] = await db
      .insert(schema.lessons)
      .values({
        enrollmentId,
        instructorId: ids[instructor]!,
        vehicleId: ids[car]!,
        routeId,
        startsAt: at(day, 7 + Math.floor((i * 45) / 60), (i * 45) % 60),
        durationMinutes: 45,
        pickupLat: SOUTH.lat + offset + i * 0.0004,
        pickupLng: SOUTH.lng + offset + i * 0.0004,
      })
      .returning();
    ids[`lesson:${name}`] = l!.id;
  }
  return routeId;
}
const lesson = async (key: string) => (await db.select().from(schema.lessons).where(eq(schema.lessons.id, ids[key]!)))[0]!;
const inbox = async (userId: string) => (await db.select().from(schema.notifications)).filter((n) => n.userId === userId);
const book = async (name: string, startsAt: Date, over: Partial<Parameters<typeof booking.bookLesson>[0]> = {}) => booking.bookLesson({ enrollmentId: ids[`enr:${name}`]!, startsAt, ...over });
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

beforeAll(async () => {
  // Only Date is faked (PGlite keeps its real timers); "now" is early December 2026.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 1, 9));
  const client = await import("@/db/client");
  schema = await import("@/db/schema");
  booking = await import("../scheduling/booking");
  routesMod = await import("./routes");
  availability = await import("../scheduling/availability");
  db = await client.getDb();
  for (const n of ["sam", "dawn", "meera", "kiran"]) await mkUser(n, "instructor");
  const [car] = await db.insert(schema.courses).values({ name: "Car", vehicleType: "car", priceInr: 1000, lessonCount: 10, lessonMinutes: 45 }).returning();
  const [bike] = await db.insert(schema.courses).values({ name: "Scooter", vehicleType: "two_wheeler", priceInr: 1000, lessonCount: 10, lessonMinutes: 30 }).returning();
  course.car = car!.id;
  course.two_wheeler = bike!.id;
  // Two cars with a 3-learner route on the 24th (sam near the school, dawn 0.06 degrees away) and one spare car.
  await mkVehicle("P1", "car", { odometerKm: 3000 });
  await mkVehicle("P2", "car", { odometerKm: 4000 });
  await mkVehicle("P3", "car", { odometerKm: 1 });
  await route3("P1", 24, "sam", 0.002);
  await route3("P2", 24, "dawn", 0.06);
});

afterAll(() => {
  vi.useRealTimers();
});

describe("a new booking joins a route automatically", () => {
  it("joins the route whose pickups are nearest, takes its car and planned instructor", async () => {
    await mkEnrollment("near", "kiran", 0.0035);
    const r = await book("near", at(24, 9, 15));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.lesson).toMatchObject({ routeId: ids["route:P1:24"], vehicleId: ids.P1, instructorId: ids.sam, startsAt: at(24, 9, 15) });
    // The route now has four learners.
    const turns = (await db.select().from(schema.lessons)).filter((l) => l.routeId === ids["route:P1:24"]);
    expect(turns).toHaveLength(4);
  });

  it("offers the same times through availability: the full route is gone, the other route and a new route are labelled", async () => {
    await mkEnrollment("probe", "kiran", 0.0036);
    const slots = await availability.freeSlots({ date: date(24), vehicleType: "car", enrollmentId: ids["enr:probe"] });
    const joins = slots.filter((s) => s.route);
    expect(joins.map((s) => [hhmm(s.startsAt), s.route!.ridersBefore, s.vehicleId])).toEqual([["09:15", 3, ids.P2]]);
    expect(joins[0]!.label).toMatch(/joins route of 3/);
    const fresh = slots.filter((s) => s.newRoute);
    expect(fresh.length).toBeGreaterThan(0);
    expect(fresh.every((s) => s.vehicleId === ids.P3 && s.label!.endsWith("new route"))).toBe(true);
  });

  it("starts a new route on a spare running car when only a new-route time fits (it is under-filled until three learners)", async () => {
    await mkEnrollment("fresh", "meera", 0.01);
    const r = await book("fresh", at(24, 11, 0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.lesson).toMatchObject({ vehicleId: ids.P3, instructorId: ids.meera });
    const route = (await db.select().from(schema.routes)).find((x) => x.id === r.lesson.routeId)!;
    expect(route).toMatchObject({ vehicleId: ids.P3, shift: "morning", plannedInstructorId: ids.meera, status: "planned", date: date(24) });
    const [view] = await routesMod.loadRoutes(at(24, 0), { routeId: route.id });
    expect(view!.warnings.map((w) => w.kind)).toContain("under_filled");
  });

  it("refuses with the next times that fit when nothing can take the time", async () => {
    await mkEnrollment("late", "kiran", 0.0036);
    const r = await book("late", at(24, 8, 0));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toMatch(/No route can take a lesson at/);
    expect(r.next!.map((n) => hhmm(n.startsAt))).toContain("09:15");
    expect(r.next![0]!.label).toMatch(/joins route of 3/);
    expect(r.next![0]!.startsAt.getTime()).toBeGreaterThan(at(24, 8, 0).getTime());
    // Nothing was written.
    expect((await db.select().from(schema.lessons)).some((l) => l.enrollmentId === ids["enr:late"])).toBe(false);
  });

  it("the HTTP failure is a 409 carrying the next times", async () => {
    const { lessonFailure } = await import("@/app/api/_lib/http");
    const r = await book("late", at(24, 8, 0));
    if (r.ok) throw new Error("expected a refusal");
    const res = lessonFailure(r);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { nextTimes: { startsAt: string; label: string }[] };
    expect(body.nextTimes.length).toBeGreaterThan(0);
    expect(typeof body.nextTimes[0]!.startsAt).toBe("string");
  });

  it("moving a lesson places it again: it leaves its route (gap closes) and joins another", async () => {
    // "near" (4th turn on P1 at 9:15) moves to the end of P2's route.
    const near = (await db.select().from(schema.lessons)).find((l) => l.enrollmentId === ids["enr:near"])!;
    ids["lesson:near"] = near.id;
    const r = await booking.moveLesson(near.id, at(24, 9, 15), undefined, ids.P2);
    expect(r.ok).toBe(true);
    expect(await lesson("lesson:near")).toMatchObject({ routeId: ids["route:P2:24"], vehicleId: ids.P2, instructorId: ids.dawn });
  });
});

describe("scooter lessons", () => {
  it("are placed on a running scooter at the school, never on one with expired papers", async () => {
    await mkVehicle("S-old", "two_wheeler", { odometerKm: 0, insuranceExpiresOn: "2026-01-01" });
    await mkVehicle("S-ok", "two_wheeler", { odometerKm: 50 });
    await mkEnrollment("rider", "sam", 0.002, "two_wheeler");
    const r = await book("rider", at(25, 10, 0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.lesson).toMatchObject({ vehicleId: ids["S-ok"], routeId: null, instructorId: ids.sam });
  });
});

describe("cancel and no-show close the gap on a planned route", () => {
  it("removes the turn, moves later turns up, tells the learners whose time changed", async () => {
    const first = ids["lesson:P2-24-0"]!;
    const r = await booking.cancelLesson(first, "instructor");
    expect(r.ok).toBe(true);
    expect((await lesson("lesson:P2-24-1")).startsAt).toEqual(at(24, 7, 0));
    expect((await lesson("lesson:P2-24-2")).startsAt).toEqual(at(24, 7, 45));
    // The booked-in learner (moved onto the end earlier) comes up too.
    expect((await lesson("lesson:near")).startsAt).toEqual(at(24, 8, 30));
    const student = (await db.select().from(schema.enrollments)).find((e) => e.id === ids["enr:P2-24-1"])!.studentId;
    const note = (await inbox(student)).find((n) => n.kind === "lesson_moved");
    expect(note?.body).toMatch(/07:00|7:00/);
    // The learner who cancelled is not told their time changed.
    const gone = (await db.select().from(schema.enrollments)).find((e) => e.id === ids["enr:P2-24-0"])!.studentId;
    expect((await inbox(gone)).some((n) => n.kind === "lesson_moved")).toBe(false);
  });

  it("a no-show closes the gap too, and a route left empty is cancelled", async () => {
    expect((await booking.markNoShow(ids["lesson:P2-24-1"]!)).ok).toBe(true);
    expect((await lesson("lesson:P2-24-2")).startsAt).toEqual(at(24, 7, 0));
    await booking.cancelLesson(ids["lesson:P2-24-2"]!, "instructor");
    await booking.cancelLesson(ids["lesson:near"]!, "instructor");
    const route = (await db.select().from(schema.routes)).find((x) => x.id === ids["route:P2:24"])!;
    expect(route.status).toBe("cancelled");
  });

  it("does not shift an active route", async () => {
    await db.update(schema.routes).set({ status: "active" }).where(eq(schema.routes.id, ids["route:P1:24"]!));
    await booking.cancelLesson(ids["lesson:P1-24-0"]!, "instructor");
    expect((await lesson("lesson:P1-24-1")).startsAt).toEqual(at(24, 7, 45));
  });
});

describe("planned instructor on leave", () => {
  it("warns on the route card and lists instructors who are free", async () => {
    await mkVehicle("L1", "car", { odometerKm: 7 });
    await route3("L1", 28, "meera", 0.004);
    await db.insert(schema.instructorLeave).values({ instructorId: ids.meera!, fromDate: date(28), toDate: date(29) });
    const [view] = await routesMod.loadRoutes(at(28, 0), { routeId: ids["route:L1:28"] });
    const w = view!.warnings.find((x) => x.kind === "planned_instructor_on_leave");
    expect(w).toBeTruthy();
    expect(view!.freeInstructors.map((i) => i.name).sort()).toEqual(["dawn", "kiran", "sam"]);
  });

  it("no warning when the planned instructor is working", async () => {
    const [view] = await routesMod.loadRoutes(at(24, 0), { routeId: ids["route:P1:24"] });
    expect(view!.warnings.some((x) => x.kind === "planned_instructor_on_leave")).toBe(false);
  });
});
