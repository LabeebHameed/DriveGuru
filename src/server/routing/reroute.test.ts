import { beforeAll, describe, expect, it, vi } from "vitest";

// A throwaway in-memory database and no server-only guard: the real wrapper end to end.
vi.mock("server-only", () => ({}));
process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret";

const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m);
const date = (day: number) => `2026-12-${String(day).padStart(2, "0")}`;

let schema: typeof import("@/db/schema");
let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let reroute: typeof import("./reroute");
let fleet: typeof import("./fleet");
let routesMod: typeof import("./routes");
let sign: (vehicleId: string, secret: string) => string;

const ids = {} as Record<string, string>;
let seq = 0;

const mkUser = async (name: string, role: "instructor" | "student" | "admin") => {
  const [u] = await db.insert(schema.users).values({ name, email: `${name.toLowerCase().replace(/\W/g, "")}${seq++}@t.test`, passwordHash: "x", role }).returning();
  return u!.id;
};
const mkVehicle = async (name: string, over: Partial<typeof schema.vehicles.$inferInsert> = {}) => {
  const [v] = await db.insert(schema.vehicles).values({ name, type: "car", regNumber: `KL47${seq++}`, qrSecret: `secret-${name}`, odometerKm: 1000, ...over }).returning();
  ids[name] = v!.id;
  return v!.id;
};
const course: Record<string, string> = {};
const mkLearner = async (name: string, type: "car" | "two_wheeler" = "car") => {
  const studentId = await mkUser(name, "student");
  ids[name] = studentId;
  const [e] = await db.insert(schema.enrollments).values({ studentId, courseId: course[type]!, instructorId: ids.sam! }).returning();
  return e!.id;
};
const mkLesson = async (learner: string, startsAt: Date, over: Partial<typeof schema.lessons.$inferInsert> = {}, type: "car" | "two_wheeler" = "car") => {
  const enrollmentId = await mkLearner(learner, type);
  const [l] = await db
    .insert(schema.lessons)
    .values({ enrollmentId, instructorId: ids.sam!, startsAt, durationMinutes: 45, pickupLat: 10.2255 + seq * 0.0005, pickupLng: 76.1966 + seq * 0.0005, ...over })
    .returning();
  ids[`lesson:${learner}`] = l!.id;
  return l!.id;
};
const mkRoute = async (vehicleName: string, day: number, over: Partial<typeof schema.routes.$inferInsert> = {}) => {
  const [r] = await db.insert(schema.routes).values({ date: date(day), shift: "morning", vehicleId: ids[vehicleName]!, plannedInstructorId: ids.sam!, ...over }).returning();
  ids[`route:${vehicleName}:${day}`] = r!.id;
  return r!.id;
};
/** Three back-to-back 7:00 turns on `vehicleName`'s route of `day`. */
async function route3(vehicleName: string, day: number, learners: string[], instructor = "sam", status: "planned" | "active" = "planned") {
  const routeId = await mkRoute(vehicleName, day, { plannedInstructorId: ids[instructor]!, status });
  for (const [i, l] of learners.entries()) {
    await mkLesson(l, at(day, 7 + Math.floor((i * 45) / 60), (i * 45) % 60), { routeId, vehicleId: ids[vehicleName]!, instructorId: ids[instructor]! });
  }
  return routeId;
}
const lessonRow = async (learner: string) => (await db.select().from(schema.lessons)).find((l) => l.id === ids[`lesson:${learner}`])!;
const inbox = async (userId: string) => (await db.select().from(schema.notifications)).filter((n) => n.userId === userId);

beforeAll(async () => {
  const client = await import("@/db/client");
  schema = await import("@/db/schema");
  reroute = await import("./reroute");
  fleet = await import("./fleet");
  routesMod = await import("./routes");
  const qr = await import("./qr");
  sign = (vehicleId, secret) => qr.signVehicleQr(vehicleId, secret, "test-secret");
  db = await client.getDb();
  for (const [i, n] of ["sam", "dawn", "meera"].entries()) ids[n] = await mkUser(n + i, "instructor");
  ids.admin = await mkUser("Admin", "admin");
  const [car] = await db.insert(schema.courses).values({ name: "Car", vehicleType: "car", priceInr: 1000, lessonCount: 10, lessonMinutes: 45 }).returning();
  const [bike] = await db.insert(schema.courses).values({ name: "Scooter", vehicleType: "two_wheeler", priceInr: 1000, lessonCount: 10, lessonMinutes: 30 }).returning();
  course.car = car!.id;
  course.two_wheeler = bike!.id;
});

describe("checkout takes the car's route", () => {
  it("refuses with 409 when the scanner has another lesson at the same time, and creates no assignment", async () => {
    await mkVehicle("QA");
    await route3("QA", 10, ["qa1", "qa2", "qa3"]);
    // Dawn already teaches someone else at 7:30 (another car, not on this route).
    await mkLesson("other", at(10, 7, 30), { instructorId: ids.dawn!, vehicleId: null });
    const r = await fleet.checkoutVehicle({ instructorId: ids.dawn!, vehicleId: ids.QA!, sig: sign(ids.QA!, "secret-QA"), now: at(10, 6, 30) });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok ? "" : r.error).toMatch(/clashes/);
    expect(await fleet.openAssignmentOfInstructor(ids.dawn!)).toBeNull();
    expect((await db.select().from(schema.routes)).find((x) => x.id === ids["route:QA:10"])!.status).toBe("planned");
  });

  it("takes the planned instructor's route when someone else scans: route active, turns reassigned, ETAs for the scanner's car", async () => {
    const r = await fleet.checkoutVehicle({ instructorId: ids.meera!, vehicleId: ids.QA!, sig: sign(ids.QA!, "secret-QA"), now: at(10, 6, 30) });
    expect(r).toMatchObject({ ok: true, created: true, routeId: ids["route:QA:10"] });
    for (const l of ["qa1", "qa2", "qa3"]) expect((await lessonRow(l)).instructorId).toBe(ids.meera);
    expect((await lessonRow("qa1")).stopStatus).toBe("en_route");
    const [view] = await routesMod.loadRoutes(at(10, 0), { vehicleId: ids.QA!, shift: "morning", now: at(10, 6, 30) });
    expect(view).toMatchObject({ status: "active", plannedInstructorId: ids.sam, instructor: { name: "meera2" }, car: { source: "assignment" } });
    // Another shift of the same car has no route.
    expect(await routesMod.loadRoutes(at(10, 0), { vehicleId: ids.QA!, shift: "evening" })).toEqual([]);
  });

  it("a car with no route this shift checks out with routeId null", async () => {
    await fleet.checkinVehicle({ instructorId: ids.meera!, now: at(10, 12) });
    await mkVehicle("QB");
    const r = await fleet.checkoutVehicle({ instructorId: ids.meera!, vehicleId: ids.QB!, sig: sign(ids.QB!, "secret-QB"), now: at(10, 6, 30) });
    expect(r).toMatchObject({ ok: true, routeId: null });
    await fleet.checkinVehicle({ instructorId: ids.meera!, now: at(10, 12) });
  });
});

describe("rerouteVehicle: a car breaks down", () => {
  it("moves the whole route to the spare car (not one with expired papers), cancels the original and notifies", async () => {
    await mkVehicle("A", { odometerKm: 5000 });
    await mkVehicle("Aspare", { odometerKm: 1 });
    await mkVehicle("Aexpired", { odometerKm: 0, insuranceExpiresOn: "2026-01-01" });
    await route3("A", 22, ["a1", "a2", "a3"]);
    await db.update(schema.vehicles).set({ status: "breakdown" }).where((await import("drizzle-orm")).eq(schema.vehicles.id, ids.A!));
    const res = await reroute.rerouteVehicle(ids.A!, at(22, 5));
    expect(res).toMatchObject({ routesMoved: 1, lessonsMoved: 3, needsRebooking: 0, activeLeft: 0 });

    const routes = await db.select().from(schema.routes);
    const old = routes.find((r) => r.id === ids["route:A:22"])!;
    expect(old.status).toBe("cancelled");
    const fresh = routes.find((r) => r.vehicleId === ids.Aspare && r.date === date(22))!;
    expect(fresh).toMatchObject({ status: "planned", shift: "morning", plannedInstructorId: ids.sam });
    for (const l of ["a1", "a2", "a3"]) {
      expect(await lessonRow(l)).toMatchObject({ routeId: fresh.id, vehicleId: ids.Aspare, movedFromRouteId: old.id, needsRebooking: false });
    }
    // Times are unchanged and still back to back.
    expect((await lessonRow("a2")).startsAt).toEqual(at(22, 7, 45));

    const learner = await inbox(ids.a1!);
    expect(learner).toHaveLength(1);
    expect(learner[0]!.title).toMatch(/^Your car today is now Aspare – KL47\d+, pickup ~\d\d:\d\d$/);
    expect((await inbox(ids.sam!)).some((n) => /Aspare/.test(n.title))).toBe(true);
    expect((await inbox(ids.admin!)).some((n) => n.kind === "breakdown" && /re-planned/.test(n.title))).toBe(true);

    // The admin page lists the cancelled route under "Moved", with where each learner went.
    const moved = await routesMod.loadMovedRoutes(at(22, 0));
    expect(moved).toHaveLength(1);
    expect(moved[0]!.lessons.map((l) => [l.learner, l.carName])).toEqual([["a1", "Aspare"], ["a2", "Aspare"], ["a3", "Aspare"]]);
    // The new route is what the day's list shows; the cancelled one is not a route.
    expect((await routesMod.loadRoutes(at(22, 0))).map((r) => r.car?.name)).toEqual(["Aspare"]);
  });

  it("leaves an active route on the broken car alone and tells the admin", async () => {
    await mkVehicle("B");
    await route3("B", 25, ["b1", "b2", "b3"], "sam", "active");
    await db.update(schema.vehicles).set({ status: "breakdown" }).where((await import("drizzle-orm")).eq(schema.vehicles.id, ids.B!));
    const before = (await inbox(ids.admin!)).length;
    const res = await reroute.rerouteVehicle(ids.B!, at(25, 5));
    expect(res).toMatchObject({ routesMoved: 0, lessonsMoved: 0, activeLeft: 1 });
    expect((await db.select().from(schema.routes)).find((r) => r.id === ids["route:B:25"])!.status).toBe("active");
    expect((await lessonRow("b1")).vehicleId).toBe(ids.B);
    expect((await inbox(ids.admin!)).length).toBe(before + 1);
  });
});

describe("rerouteVehicle: a scooter stops running", () => {
  it("moves its classes to a spare scooter at the same time, else needs a new slot", async () => {
    const { eq } = await import("drizzle-orm");
    await mkVehicle("S1", { type: "two_wheeler", odometerKm: 100 });
    await mkVehicle("S2", { type: "two_wheeler", odometerKm: 200 });
    await mkVehicle("Sx", { type: "two_wheeler", odometerKm: 1, insuranceExpiresOn: "2026-01-01" });
    const cls = (learner: string, h: number, m: number, scooter: string, instructorId = ids.dawn!) =>
      mkLesson(learner, at(26, h, m), { vehicleId: ids[scooter]!, durationMinutes: 30, pickupLat: null, pickupLng: null, instructorId }, "two_wheeler");
    await cls("sc1", 9, 0, "S1");
    await cls("sc2", 9, 30, "S1");
    await cls("sc3", 10, 0, "S1");
    // S2 is busy at 10:00, so the third class has nowhere to go.
    await cls("scBusy", 10, 0, "S2", ids.meera!);
    await db.update(schema.vehicles).set({ status: "breakdown" }).where(eq(schema.vehicles.id, ids.S1!));
    const res = await reroute.rerouteVehicle(ids.S1!, at(26, 5));
    expect(res).toMatchObject({ routesMoved: 0, lessonsMoved: 2, needsRebooking: 1 });
    expect(await lessonRow("sc1")).toMatchObject({ vehicleId: ids.S2, startsAt: at(26, 9, 0), instructorId: ids.dawn, routeId: null });
    expect(await lessonRow("sc2")).toMatchObject({ vehicleId: ids.S2, startsAt: at(26, 9, 30) });
    expect(await lessonRow("sc3")).toMatchObject({ vehicleId: null, needsRebooking: true });
    expect((await inbox(ids.sc1!))[0]!.title).toMatch(/Your scooter class is now on S2/);
    expect((await inbox(ids.sc3!))[0]!.title).toBe("Your lesson needs a new slot");
    const wait = await routesMod.loadNeedsRebooking();
    expect(wait.map((w) => w.learner)).toEqual(["sc3"]);
  });

  it("the admin page groups scooter classes by shift and scooter", async () => {
    const groups = await routesMod.loadScooterClasses(at(26, 0));
    const names = groups.map((g) => [g.shift, g.vehicle?.name, g.classes.map((c) => c.learner)]);
    // The class nobody could take shows as waiting for a scooter.
    expect(names).toEqual([
      ["morning", "S2", ["sc1", "sc2", "scBusy"]],
      ["morning", undefined, ["sc3"]],
    ]);
    expect(groups[0]!.vehicle).toMatchObject({ running: true });
  });
});

describe("rerouteVehicle: no spare car", () => {
  it("splits the learners into other routes with free seats, back to back, under the target's instructor", async () => {
    const { eq, ne } = await import("drizzle-orm");
    await mkVehicle("E");
    await mkVehicle("F");
    await mkVehicle("G");
    await route3("E", 23, ["e1", "e2", "e3"], "sam");
    await route3("F", 23, ["f1", "f2", "f3"], "dawn");
    await route3("G", 23, ["g1", "g2"], "meera");
    // No other car is free: everything else is in service.
    await db.update(schema.vehicles).set({ status: "in_service" }).where(ne(schema.vehicles.id, ids.E!));
    await db.update(schema.vehicles).set({ status: "available" }).where((await import("drizzle-orm")).inArray(schema.vehicles.id, [ids.F!, ids.G!]));
    await db.update(schema.vehicles).set({ status: "breakdown" }).where(eq(schema.vehicles.id, ids.E!));

    const res = await reroute.rerouteVehicle(ids.E!, at(23, 5));
    expect(res).toMatchObject({ routesMoved: 1, lessonsMoved: 3, needsRebooking: 0 });
    const turns = (await db.select().from(schema.lessons)).filter((l) => ["e1", "e2", "e3"].some((n) => l.id === ids[`lesson:${n}`]));
    for (const t of turns) expect([ids["route:F:23"], ids["route:G:23"]]).toContain(t.routeId);
    // Each target route stays within four riders and its turns stay back to back with no overlap.
    for (const rid of [ids["route:F:23"], ids["route:G:23"]]) {
      const mine = (await db.select().from(schema.lessons)).filter((l) => l.routeId === rid).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
      expect(mine.length).toBeLessThanOrEqual(4);
      mine.slice(1).forEach((l, i) => expect(l.startsAt.getTime()).toBe(mine[i]!.startsAt.getTime() + mine[i]!.durationMinutes * 60_000));
      expect(new Set(mine.map((l) => l.instructorId)).size).toBe(1);
    }
    expect((await db.select().from(schema.routes)).find((r) => r.id === ids["route:E:23"])!.status).toBe("cancelled");
    // A moved learner is told the new car and a pickup time.
    const e1 = await inbox(ids.e1!);
    expect(e1[0]!.title).toMatch(/Your car today is now [FG] – KL47\d+, pickup ~/);
  });

  it("flags the lesson needs_rebooking when nothing can take it, and tells the learner and the admin", async () => {
    const { eq, inArray } = await import("drizzle-orm");
    await mkVehicle("H");
    await route3("H", 24, ["h1", "h2", "h3"]);
    await db.update(schema.vehicles).set({ status: "in_service" }).where(inArray(schema.vehicles.id, [ids.F!, ids.G!]));
    await db.update(schema.vehicles).set({ status: "breakdown" }).where(eq(schema.vehicles.id, ids.H!));
    const before = (await inbox(ids.admin!)).length;
    const res = await reroute.rerouteVehicle(ids.H!, at(24, 5));
    expect(res).toMatchObject({ routesMoved: 1, lessonsMoved: 0, needsRebooking: 3 });
    expect(await lessonRow("h1")).toMatchObject({ routeId: null, vehicleId: null, needsRebooking: true, movedFromRouteId: ids["route:H:24"] });
    expect((await inbox(ids.h2!))[0]!.title).toBe("Your lesson needs a new slot");
    expect((await inbox(ids.admin!)).length).toBe(before + 1);
    expect((await routesMod.loadNeedsRebooking()).map((w) => w.learner).sort()).toEqual(["h1", "h2", "h3", "sc3"]);
    const moved = await routesMod.loadMovedRoutes(at(24, 0));
    expect(moved[0]!.lessons.every((l) => l.needsRebooking)).toBe(true);
  });
});

describe("vehicle_not_running warning", () => {
  it("is an error-level warning on a route whose car is not running", async () => {
    // Route H's car is broken, but its route is cancelled; build a fresh planned route on a broken car.
    await mkVehicle("W");
    await route3("W", 27, ["w1", "w2", "w3"]);
    await db.update(schema.vehicles).set({ status: "breakdown" }).where((await import("drizzle-orm")).eq(schema.vehicles.id, ids.W!));
    const [r] = await routesMod.loadRoutes(at(27, 0), { directions: async (pts) => ({ legs: pts.slice(1).map(() => ({ distanceKm: 1, durationMin: 3 })), path: [], estimated: true }) });
    expect(r!.car).toMatchObject({ running: false, notRunningReason: "broken down" });
    expect(r!.warnings[0]).toMatchObject({ kind: "vehicle_not_running", level: "error" });
  });
});
