import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { lessons, users, vehicles } from "@/db/schema";

test("the database guards the instructor and car across concurrent bookings and moves", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("PGLITE_DIR", "memory://");
  try {
    const db = await getDb();
    const [a, b] = await db.insert(users).values(["A", "B"].map(name => ({
      role: "instructor" as const, name, email: name + "@local.test", passwordHash: "test",
    }))).returning();
    const [car, spare] = await db.insert(vehicles).values(["A", "B"].map(name => ({
      name, type: "car" as const, regNumber: name,
    }))).returning();
    const book = (instructorId: string, vehicleId: string, minute: number) =>
      db.insert(lessons).values({
        instructorId, vehicleId, startsAt: new Date(Date.UTC(2026, 11, 21, 2, minute)), durationMinutes: 45,
      }).onConflictDoNothing().returning();
    const wins = (await Promise.all([book(a!.id, car!.id, 0), book(a!.id, car!.id, 0)])).flat();
    expect(wins).toHaveLength(1);
    expect(await book(a!.id, spare!.id, 44)).toHaveLength(0);
    expect(await book(b!.id, car!.id, 44)).toHaveLength(0);
    const [next] = await book(a!.id, car!.id, 45);
    expect(next).toBeDefined();
    await expect(db.update(lessons).set({ startsAt: wins[0]!.startsAt }).where(eq(lessons.id, next!.id)))
      .rejects.toMatchObject({ cause: { code: "23P01" } });
    await db.update(lessons).set({ status: "cancelled" }).where(eq(lessons.id, wins[0]!.id));
    expect(await book(a!.id, car!.id, 0)).toHaveLength(1);
  } finally {
    vi.unstubAllEnvs();
  }
}, 30000);
