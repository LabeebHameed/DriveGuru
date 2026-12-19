import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

// A throwaway in-memory database and no server-only guard: the real write paths end to end.
vi.mock("server-only", () => ({}));
process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret";

/** IST wall-clock time on 2027-01-`day`. */
const ist = (day: number, h: number, m = 0) => new Date(`2027-01-${String(day).padStart(2, "0")}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00+05:30`);
const SOUTH = { lat: 10.2255, lng: 76.1966 };

let schema: typeof import("@/db/schema");
let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let booking: typeof import("../scheduling/booking");
let place: typeof import("./place-lesson");
let fleet: typeof import("./fleet");
let sign: (vehicleId: string, secret: string) => string;

const ids = {} as Record<string, string>;
const course: Record<string, string> = {};
let seq = 0;

const mkUser = async (name: string, role: "instructor" | "student", gender?: "female" | "male") => {
  const [u] = await db.insert(schema.users).values({ name, email: `${name.toLowerCase()}${seq++}@t.test`, passwordHash: "x", role, gender: gender ?? null }).returning();
  ids[name] = u!.id;
  return u!.id;
};
const mkVehicle = async (name: string, type: "car" | "two_wheeler") => {
  const [v] = await db.insert(schema.vehicles).values({ name, type, regNumber: `KL47${seq++}`, qrSecret: `secret-${name}`, odometerKm: 1000 }).returning();
  ids[name] = v!.id;
  return v!.id;
};
const mkEnrollment = async (name: string, type: "car" | "two_wheeler", instructor: string, wantsFemale: boolean, pickup = false) => {
  const studentId = await mkUser(name, "student");
  const [e] = await db
    .insert(schema.enrollments)
    .values({
      studentId,
      courseId: course[type]!,
      instructorId: ids[instructor]!,
      wantsFemaleInstructor: wantsFemale,
      ...(pickup ? { pickupAddress: `${name} house`, pickupLat: SOUTH.lat + seq * 0.0003, pickupLng: SOUTH.lng + seq * 0.0003 } : {}),
    })
    .returning();
  ids[`enr:${name}`] = e!.id;
  return e!.id;
};
/** An unrelated lesson that keeps an instructor busy. */
const block = (instructor: string, startsAt: Date, minutes = 45) =>
  db.insert(schema.lessons).values({ instructorId: ids[instructor]!, startsAt, durationMinutes: minutes, kind: "theory" });

beforeAll(async () => {
  const client = await import("@/db/client");
  schema = await import("@/db/schema");
  booking = await import("../scheduling/booking");
  place = await import("./place-lesson");
  fleet = await import("./fleet");
  const qr = await import("./qr");
  sign = (vehicleId, secret) => qr.signVehicleQr(vehicleId, secret, "test-secret");
  db = await client.getDb();
  await mkUser("Mike", "instructor", "male");
  await mkUser("Fiona", "instructor", "female");
  await mkUser("Gina", "instructor", "female");
  const [car] = await db.insert(schema.courses).values({ name: "Car", vehicleType: "car", priceInr: 1000, lessonCount: 10, lessonMinutes: 45 }).returning();
  const [bike] = await db.insert(schema.courses).values({ name: "Scooter", vehicleType: "two_wheeler", priceInr: 1000, lessonCount: 10, lessonMinutes: 30 }).returning();
  course.car = car!.id;
  course.two_wheeler = bike!.id;
  await mkVehicle("Scoot1", "two_wheeler");
  await mkVehicle("Car1", "car");
  await mkVehicle("Car2", "car");
  await mkVehicle("Car3", "car");
});

describe("a learner who asked for a woman instructor", () => {
  it("scooter class: a woman instructor is chosen even when the learner's own instructor is a man", async () => {
    const enrollmentId = await mkEnrollment("lia", "two_wheeler", "Mike", true);
    const r = await booking.bookLesson({ enrollmentId, startsAt: ist(11, 10) });
    expect(r.ok).toBe(true);
    if (r.ok) expect([ids.Fiona, ids.Gina]).toContain(r.lesson.instructorId);
  });

  it("scooter class: no woman free means an error, never a man", async () => {
    await block("Fiona", ist(11, 11));
    await block("Gina", ist(11, 11));
    const enrollmentId = await mkEnrollment("liv", "two_wheeler", "Mike", true);
    const r = await booking.bookLesson({ enrollmentId, startsAt: ist(11, 11) });
    expect(r).toMatchObject({ ok: false, error: "No woman instructor is free at that time." });
    // Without the request the same time goes to the learner's own (male) instructor.
    const plain = await mkEnrollment("pat", "two_wheeler", "Mike", false);
    const ok = await booking.bookLesson({ enrollmentId: plain, startsAt: ist(11, 11) });
    expect(ok.ok && ok.lesson.instructorId).toBe(ids.Mike);
  });

  it("an explicit instructor choice by the admin still wins", async () => {
    const enrollmentId = await mkEnrollment("lea", "two_wheeler", "Mike", true);
    const r = await booking.bookLesson({ enrollmentId, instructorId: ids.Mike, startsAt: ist(11, 14) });
    expect(r.ok && r.lesson.instructorId).toBe(ids.Mike);
  });

  it("car lesson with a pickup joins/starts a route with a woman instructor", async () => {
    const enrollmentId = await mkEnrollment("cara", "car", "Mike", true, true);
    const r = await booking.bookLesson({ enrollmentId, startsAt: ist(12, 9) });
    expect(r.ok ? "" : r.error).toBe("");
    if (r.ok) expect([ids.Fiona, ids.Gina]).toContain(r.lesson.instructorId);
  });

  it("car lesson with a pickup: no woman free at that time means an error", async () => {
    await block("Fiona", ist(12, 15));
    await block("Gina", ist(12, 15));
    const enrollmentId = await mkEnrollment("carb", "car", "Mike", true, true);
    const r = await booking.bookLesson({ enrollmentId, startsAt: ist(12, 15) });
    expect(r.ok).toBe(false);
    expect(r.ok ? "" : r.error).toMatch(/woman instructor/);
  });

  it("moveLesson without an explicit instructor keeps to a woman instructor", async () => {
    const enrollmentId = await mkEnrollment("lee", "two_wheeler", "Mike", true);
    // Booked with the admin's (male) choice, then moved without naming anyone: it goes to a woman.
    const booked = await booking.bookLesson({ enrollmentId, instructorId: ids.Mike, startsAt: ist(13, 8) });
    expect(booked.ok).toBe(true);
    if (!booked.ok) return;
    const moved = await booking.moveLesson(booked.lesson.id, ist(13, 9));
    expect(moved.ok).toBe(true);
    if (moved.ok) expect([ids.Fiona, ids.Gina]).toContain(moved.lesson.instructorId);
  });
});

describe("closeGap", () => {
  const mkRoute = async (car: string, day: number, instructor: string) => {
    const [r] = await db.insert(schema.routes).values({ date: `2027-01-${String(day).padStart(2, "0")}`, shift: "morning", vehicleId: ids[car]!, plannedInstructorId: ids[instructor]! }).returning();
    return r!.id;
  };
  const turns = async (car: string, routeId: string, day: number, instructor: string, tag: string) => {
    const out: string[] = [];
    for (let i = 0; i < 3; i++) {
      const enrollmentId = await mkEnrollment(`${tag}${i}`, "car", instructor, false, true);
      const [l] = await db
        .insert(schema.lessons)
        .values({ enrollmentId, instructorId: ids[instructor]!, vehicleId: ids[car]!, routeId, startsAt: ist(day, 7 + Math.floor((i * 45) / 60), (i * 45) % 60), durationMinutes: 45 })
        .returning();
      out.push(l!.id);
    }
    return out;
  };
  const startOf = async (id: string) => (await db.select().from(schema.lessons).where(eq(schema.lessons.id, id)))[0]!.startsAt;
  const NOW = new Date("2027-01-01T00:00:00Z");

  it("pulls later turns earlier when nothing clashes", async () => {
    const routeId = await mkRoute("Car1", 18, "Fiona");
    const [a, b, c] = await turns("Car1", routeId, 18, "Fiona", "gapa");
    await db.update(schema.lessons).set({ status: "cancelled" }).where(eq(schema.lessons.id, a!));
    await place.closeGap(routeId, { id: a!, startsAt: ist(18, 7), durationMinutes: 45 }, NOW);
    expect(await startOf(b!)).toEqual(ist(18, 7));
    expect(await startOf(c!)).toEqual(ist(18, 7, 45));
  });

  it("skips a move that would double-book the instructor (and the turns that depend on it)", async () => {
    const routeId = await mkRoute("Car2", 19, "Gina");
    const [a, b, c] = await turns("Car2", routeId, 19, "Gina", "gapb");
    await db.update(schema.lessons).set({ status: "cancelled" }).where(eq(schema.lessons.id, a!));
    // Gina took another lesson in the freed 7:00 slot before the gap was closed.
    await block("Gina", ist(19, 7));
    await place.closeGap(routeId, { id: a!, startsAt: ist(19, 7), durationMinutes: 45 }, NOW);
    expect(await startOf(b!)).toEqual(ist(19, 7, 45));
    expect(await startOf(c!)).toEqual(ist(19, 8, 30));
  });

  it("skips a move that would double-book the car", async () => {
    const routeId = await mkRoute("Car3", 20, "Fiona");
    const [a, b] = await turns("Car3", routeId, 20, "Fiona", "gapc");
    await db.update(schema.lessons).set({ status: "cancelled" }).where(eq(schema.lessons.id, a!));
    // Another instructor's lesson was put on the same car in the freed slot.
    await db.insert(schema.lessons).values({ instructorId: ids.Mike!, vehicleId: ids.Car3!, startsAt: ist(20, 7), durationMinutes: 45, kind: "theory" });
    await place.closeGap(routeId, { id: a!, startsAt: ist(20, 7), durationMinutes: 45 }, NOW);
    expect(await startOf(b!)).toEqual(ist(20, 7, 45));
  });
});

describe("car checkout only takes over the turns the scanner is free for", () => {
  it("leaves a turn with its instructor (and warns) when the scanner is on leave that day", async () => {
    await mkVehicle("Car4", "car");
    const [r] = await db.insert(schema.routes).values({ date: "2027-01-25", shift: "morning", vehicleId: ids.Car4!, plannedInstructorId: ids.Fiona! }).returning();
    const enrollmentId = await mkEnrollment("chk", "car", "Fiona", false, true);
    const [l] = await db
      .insert(schema.lessons)
      .values({ enrollmentId, instructorId: ids.Fiona!, vehicleId: ids.Car4!, routeId: r!.id, startsAt: ist(25, 7), durationMinutes: 45 })
      .returning();
    await db.insert(schema.instructorLeave).values({ instructorId: ids.Gina!, fromDate: "2027-01-25", toDate: "2027-01-25" });
    const res = await fleet.checkoutVehicle({ instructorId: ids.Gina!, vehicleId: ids.Car4!, sig: sign(ids.Car4!, "secret-Car4"), now: ist(25, 6, 30) });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.warnings.join(" ")).toMatch(/stays with its instructor/);
    expect((await db.select().from(schema.lessons).where(eq(schema.lessons.id, l!.id)))[0]!.instructorId).toBe(ids.Fiona);
  });
});
