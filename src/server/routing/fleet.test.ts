import { beforeAll, describe, expect, it, vi } from "vitest";

// A throwaway in-memory database and no server-only guard: this drives the real queries end to end.
vi.mock("server-only", () => ({}));
process.env.PGLITE_DIR = "memory://";
process.env.SESSION_SECRET = "test-secret";

const NOW = new Date(2026, 11, 21, 9, 0);
const at = (h: number, m = 0) => new Date(2026, 11, 21, h, m);

type Fleet = typeof import("./fleet");
type Routes = typeof import("./routes");
let fleet: Fleet;
let routes: Routes;
let schema: typeof import("@/db/schema");
let db: Awaited<ReturnType<typeof import("@/db/client").getDb>>;
let sign: (vehicleId: string, secret: string) => string;

const ids = {} as Record<string, string>;
const secrets = {} as Record<string, string>;

beforeAll(async () => {
  const client = await import("@/db/client");
  schema = await import("@/db/schema");
  fleet = await import("./fleet");
  routes = await import("./routes");
  const qr = await import("./qr");
  sign = (vehicleId, secret) => qr.signVehicleQr(vehicleId, secret, "test-secret");
  db = await client.getDb();

  const mkUser = async (name: string, role: "instructor" | "student") => {
    const [u] = await db.insert(schema.users).values({ name, email: `${name.toLowerCase()}@t.test`, passwordHash: "x", role, phone: "9000000000" }).returning();
    return u!.id;
  };
  ids.dawn = await mkUser("Dawn", "instructor");
  ids.sam = await mkUser("Sam", "instructor");
  ids.asha = await mkUser("Asha", "student");
  ids.ravi = await mkUser("Ravi", "student");

  const [course] = await db.insert(schema.courses).values({ name: "Car", vehicleType: "car", priceInr: 1000, lessonCount: 10, lessonMinutes: 45 }).returning();
  const mkCar = async (name: string, reg: string, over: Partial<typeof schema.vehicles.$inferInsert> = {}) => {
    const secret = `secret-${name}`;
    const [v] = await db.insert(schema.vehicles).values({ name, type: "car", regNumber: reg, qrSecret: secret, odometerKm: 1000, ...over }).returning();
    secrets[name] = secret;
    return v!.id;
  };
  ids.car1 = await mkCar("Car 1", "KL47A1", { insuranceExpiresOn: "2026-12-01" });
  ids.car2 = await mkCar("Car 2", "KL47A2");
  ids.broken = await mkCar("Car 3", "KL47A3", { status: "breakdown" });

  const mkEnrollment = async (studentId: string) => {
    const [e] = await db.insert(schema.enrollments).values({ studentId, courseId: course!.id, instructorId: ids.dawn }).returning();
    return e!.id;
  };
  const enrAsha = await mkEnrollment(ids.asha);
  const enrRavi = await mkEnrollment(ids.ravi);
  // Car 1's morning route is planned for Sam; Dawn scans the QR and takes it over.
  const [route] = await db.insert(schema.routes).values({ date: "2026-12-21", shift: "morning", vehicleId: ids.car1!, plannedInstructorId: ids.sam! }).returning();
  ids.route = route!.id;
  const mkLesson = async (enrollmentId: string, startsAt: Date, over: Partial<typeof schema.lessons.$inferInsert> = {}) => {
    const [l] = await db
      .insert(schema.lessons)
      .values({ enrollmentId, instructorId: ids.sam!, vehicleId: ids.car1!, routeId: ids.route!, startsAt, durationMinutes: 45, pickupLat: 10.23, pickupLng: 76.2, ...over })
      .returning();
    return l!.id;
  };
  ids.lessonAsha = await mkLesson(enrAsha, at(9, 0));
  ids.lessonRavi = await mkLesson(enrRavi, at(10, 0), { pickupLat: 10.24, pickupLng: 76.21 });
});

describe("checkout", () => {
  it("rejects a bad signature", async () => {
    const r = await fleet.checkoutVehicle({ instructorId: ids.dawn!, vehicleId: ids.car1!, sig: "nope", now: NOW });
    expect(r).toMatchObject({ ok: false, status: 403 });
  });

  it("refuses a car that is broken down", async () => {
    const r = await fleet.checkoutVehicle({ instructorId: ids.dawn!, vehicleId: ids.broken!, sig: sign(ids.broken!, secrets["Car 3"]!), now: NOW });
    expect(r).toMatchObject({ ok: false, status: 409 });
  });

  it("takes the car out, warns about expired papers and sets the first stop en route", async () => {
    const r = await fleet.checkoutVehicle({ instructorId: ids.dawn!, vehicleId: ids.car1!, sig: sign(ids.car1!, secrets["Car 1"]!), now: NOW });
    expect(r).toMatchObject({ ok: true, created: true });
    if (!r.ok) return;
    expect(r.assignment.startOdometerKm).toBe(1000);
    // Scanning the QR takes the car's route: it goes active and its turns are now Dawn's.
    expect(r.routeId).toBe(ids.route);
    const [row] = (await db.select().from(schema.routes)).filter((x) => x.id === ids.route);
    expect(row!.status).toBe("active");
    const turns = (await db.select().from(schema.lessons)).filter((l) => l.routeId === ids.route);
    expect(turns.map((l) => l.instructorId)).toEqual([ids.dawn, ids.dawn]);
    expect(r.warnings[0]).toMatch(/Insurance/);
    const status = async (id: string) => (await db.select().from(schema.lessons).then((rows) => rows.find((l) => l.id === id)))!.stopStatus;
    expect(await status(ids.lessonAsha!)).toBe("en_route");
    expect(await status(ids.lessonRavi!)).toBe("pending");
  });

  it("is idempotent for the same instructor, and refuses another instructor on the same car", async () => {
    const again = await fleet.checkoutVehicle({ instructorId: ids.dawn!, vehicleId: ids.car1!, sig: sign(ids.car1!, secrets["Car 1"]!), now: NOW });
    expect(again).toMatchObject({ ok: true, created: false });
    const other = await fleet.checkoutVehicle({ instructorId: ids.sam!, vehicleId: ids.car1!, sig: sign(ids.car1!, secrets["Car 1"]!), now: NOW });
    expect(other).toMatchObject({ ok: false, status: 409 });
  });

  it("refuses an instructor who already has another car out", async () => {
    const r = await fleet.checkoutVehicle({ instructorId: ids.dawn!, vehicleId: ids.car2!, sig: sign(ids.car2!, secrets["Car 2"]!), now: NOW });
    expect(r).toMatchObject({ ok: false, status: 409 });
  });
});

describe("position and live fleet", () => {
  it("needs an open assignment", async () => {
    expect(await fleet.recordPosition(ids.sam!, { lat: 10.2, lng: 76.2 }, NOW)).toMatchObject({ ok: false, status: 409 });
  });

  it("stores fixes and reports the latest on the live map", async () => {
    await fleet.recordPosition(ids.dawn!, { lat: 10.22, lng: 76.19, recordedAt: at(8, 58) }, NOW);
    await fleet.recordPosition(ids.dawn!, { lat: 10.23, lng: 76.2, speedKmh: 20, recordedAt: new Date(NOW.getTime() + 3_600_000) }, NOW); // future clock is clamped
    const live = await fleet.fleetLive(NOW);
    expect(live).toHaveLength(1);
    expect(live[0]!.vehicle.name).toBe("Car 1");
    expect(live[0]!.position).toMatchObject({ lat: 10.23, lng: 76.2 });
    expect(live[0]!.position!.recordedAt.getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(live[0]!.trail).toHaveLength(2);
    expect(live[0]!.currentStop).toMatchObject({ learner: "Asha", stopStatus: "en_route" });
  });
});

describe("routes", () => {
  it("builds the day's route with the assigned car, ETAs and no network", async () => {
    const directions = vi.fn().mockResolvedValue({ legs: [{ distanceKm: 1, durationMin: 4 }, { distanceKm: 2, durationMin: 6 }, { distanceKm: 3, durationMin: 8 }], path: [[76.196, 10.227], [76.2, 10.23], [76.21, 10.24], [76.196, 10.227]], estimated: false });
    const result = await routes.loadRoutes(at(0), { directions, now: NOW });
    expect(result).toHaveLength(1);
    const r = result[0]!;
    expect(r.instructor!.name).toBe("Dawn");
    expect(r.plannedInstructorId).toBe(ids.sam);
    expect(r.status).toBe("active");
    expect(r.shift).toBe("morning");
    expect(r.stops.map((s) => s.studentName)).toEqual(["Asha", "Ravi"]);
    expect(r.car).toMatchObject({ name: "Car 1", source: "assignment" });
    expect(r.etas.map((e) => e.lessonId)).toEqual([ids.lessonAsha, ids.lessonRavi]);
    expect(r.etas[0]).toMatchObject({ pickupEtaAt: expect.any(Date), driveTurnAt: expect.any(Date) });
    expect(r.position).toMatchObject({ lat: 10.23 });
    // Two learners on this demo route, and Car 1's insurance has expired (so the car is not "running").
    expect(r.warnings.map((w) => w.kind)).toEqual(["vehicle_not_running", "under_filled"]);
    expect(r.car).toMatchObject({ running: false, notRunningReason: "Insurance expired" });
    // The route is a loop: the car leaves the school ahead of the first lesson and is due back after the last.
    expect(r.departAt!.getTime()).toBeLessThanOrEqual(r.stops[0]!.startsAt.getTime());
    expect(r.returnAt!.getTime()).toBeGreaterThan(new Date(r.stops.at(-1)!.startsAt.getTime() + r.stops.at(-1)!.durationMinutes * 60_000).getTime() - 1);
    expect(r.returnLeg).toEqual({ distanceKm: 3, durationMin: 8 });
    // Two directions calls: school -> pickups, and last turn's point -> drops -> school.
    expect(directions).toHaveBeenCalledTimes(2);
    expect(directions.mock.calls[0]![0]).toHaveLength(3);
    expect(directions.mock.calls[1]![0]).toHaveLength(4);
    expect(r.pickupOrder).toEqual([0, 1]); // Asha's home is nearer the school
    expect(r.dropOrder).toEqual([1, 0]); // from Ravi's (the last turn), Ravi's own home first
  });
});

describe("boarding", () => {
  it("refuses a learner whose lesson is not on this car", async () => {
    const r = await fleet.boardLesson({ studentId: ids.asha!, vehicleId: ids.car2!, sig: sign(ids.car2!, secrets["Car 2"]!), now: NOW });
    expect(r).toMatchObject({ ok: false, status: 409, error: "This isn't your car. Yours today is Car 1 (KL47A1)." });
  });

  it("rejects a bad signature and a learner with no lesson due", async () => {
    expect(await fleet.boardLesson({ studentId: ids.asha!, vehicleId: ids.car1!, sig: "bad", now: NOW })).toMatchObject({ ok: false, status: 403 });
    expect(await fleet.boardLesson({ studentId: ids.asha!, vehicleId: ids.car1!, sig: sign(ids.car1!, secrets["Car 1"]!), now: at(15) })).toMatchObject({ ok: false, status: 409 });
  });

  it("boards the learner on the right car", async () => {
    const r = await fleet.boardLesson({ studentId: ids.asha!, vehicleId: ids.car1!, sig: sign(ids.car1!, secrets["Car 1"]!), now: NOW });
    expect(r).toMatchObject({ ok: true, lessonId: ids.lessonAsha });
    const [l] = (await db.select().from(schema.lessons)).filter((x) => x.id === ids.lessonAsha);
    expect(l).toMatchObject({ stopStatus: "boarded", vehicleId: ids.car1, instructorId: ids.dawn });
    expect(l!.boardedAt).toEqual(NOW);
    // The car now heads for the next learner to collect.
    expect((await db.select().from(schema.lessons)).find((x) => x.id === ids.lessonRavi)!.stopStatus).toBe("en_route");
  });
});

describe("drive turns and drop", () => {
  const status = async (id: string) => (await db.select().from(schema.lessons)).find((l) => l.id === id)!;

  it("will not start a drive for someone who has not boarded, or someone else's lesson", async () => {
    expect(await fleet.startDrive({ instructorId: ids.dawn!, lessonId: ids.lessonRavi!, now: NOW })).toMatchObject({ ok: false, status: 409 });
    expect(await fleet.startDrive({ instructorId: ids.sam!, lessonId: ids.lessonAsha!, now: NOW })).toMatchObject({ ok: false, status: 404 });
  });

  it("starts the first turn; a second learner cannot drive at the same time", async () => {
    expect(await fleet.startDrive({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(9, 0) })).toMatchObject({ ok: true });
    expect(await status(ids.lessonAsha!)).toMatchObject({ stopStatus: "driving", driveStartedAt: at(9, 0) });
    // Ravi boards (scans the QR just before his turn) but Asha is at the wheel.
    expect(await fleet.boardLesson({ studentId: ids.ravi!, vehicleId: ids.car1!, sig: sign(ids.car1!, secrets["Car 1"]!), now: at(9, 30) })).toMatchObject({ ok: true });
    const clash = await fleet.startDrive({ instructorId: ids.dawn!, lessonId: ids.lessonRavi!, now: at(9, 30) });
    expect(clash).toMatchObject({ ok: false, status: 409 });
    expect(clash.ok ? "" : clash.error).toMatch(/Asha is at the wheel/);
    // Starting Asha's turn again is harmless.
    expect(await fleet.startDrive({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(9, 31) })).toMatchObject({ ok: true });
    expect((await status(ids.lessonAsha!)).driveStartedAt).toEqual(at(9, 0));
  });

  it("will not drop a learner who is driving, nor end a turn that has not started", async () => {
    expect(await fleet.dropLesson({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(9, 40) })).toMatchObject({ ok: false, status: 409 });
    expect(await fleet.endDrive({ instructorId: ids.dawn!, lessonId: ids.lessonRavi!, now: at(9, 40) })).toMatchObject({ ok: false, status: 409 });
  });

  it("ends the turn: driven, lesson completed through the normal path, actual minutes returned", async () => {
    const r = await fleet.endDrive({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(9, 43) });
    expect(r).toMatchObject({ ok: true, driveMinutes: { planned: 45, actual: 43 } });
    expect(await status(ids.lessonAsha!)).toMatchObject({ stopStatus: "driven", status: "completed", driveEndedAt: at(9, 43) });
    expect(await fleet.endDrive({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(9, 44) })).toMatchObject({ ok: false, status: 409 });
    // Now Ravi can take the wheel.
    expect(await fleet.startDrive({ instructorId: ids.dawn!, lessonId: ids.lessonRavi!, now: at(9, 43) })).toMatchObject({ ok: true });
    expect(await fleet.endDrive({ instructorId: ids.dawn!, lessonId: ids.lessonRavi!, now: at(10, 28) })).toMatchObject({ ok: true, driveMinutes: { planned: 45, actual: 45 } });
  });

  it("drops each learner home once their drive is over", async () => {
    expect((await fleet.dropLesson({ instructorId: ids.dawn!, lessonId: ids.lessonRavi!, now: at(10, 40) })).ok).toBe(true);
    expect((await fleet.dropLesson({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(10, 50) })).ok).toBe(true);
    const asha = await status(ids.lessonAsha!);
    expect(asha).toMatchObject({ stopStatus: "done", status: "completed" });
    expect(asha.droppedAt).toEqual(at(10, 50));
    expect((await fleet.dropLesson({ instructorId: ids.dawn!, lessonId: ids.lessonAsha!, now: at(10, 51) })).ok).toBe(true); // harmless twice
    // The last learner home finishes the route.
    expect((await db.select().from(schema.routes)).find((r) => r.id === ids.route)!.status).toBe("finished");
  });

  it("checks in with an odometer reading", async () => {
    expect(await fleet.checkinVehicle({ instructorId: ids.dawn!, odometerKm: 900, now: at(12) })).toMatchObject({ ok: false, status: 400 });
    const r = await fleet.checkinVehicle({ instructorId: ids.dawn!, odometerKm: 1042, now: at(12) });
    expect(r).toMatchObject({ ok: true });
    if (r.ok) expect(r.assignment).toMatchObject({ endOdometerKm: 1042, endedAt: at(12) });
    const [car] = (await db.select().from(schema.vehicles)).filter((v) => v.id === ids.car1);
    expect(car!.odometerKm).toBe(1042);
    expect(await fleet.checkinVehicle({ instructorId: ids.dawn!, now: at(12) })).toMatchObject({ ok: false, status: 409 });
    expect(await fleet.fleetLive(NOW)).toEqual([]);
  });
});

describe("rotating the QR secret", () => {
  it("kills old stickers", async () => {
    const old = sign(ids.car2!, secrets["Car 2"]!);
    expect(await fleet.checkoutVehicle({ instructorId: ids.sam!, vehicleId: ids.car2!, sig: old, now: NOW })).toMatchObject({ ok: true });
    await fleet.checkinVehicle({ instructorId: ids.sam!, now: NOW });
    await fleet.rotateQrSecret(ids.car2!);
    expect(await fleet.checkoutVehicle({ instructorId: ids.sam!, vehicleId: ids.car2!, sig: old, now: NOW })).toMatchObject({ ok: false, status: 403 });
  });
});
