import { expect, test, vi } from "vitest";
import { getDb } from "@/db/client";
import { courses, enrollments, lessons, notifications, users } from "@/db/schema";
import { sendDayBeforeReminders } from "./reminders";

vi.mock("server-only", () => ({}));

test("the office and scheduled job together send one reminder per lesson tomorrow in India", async () => {
  vi.stubEnv("DATABASE_URL", "");
  vi.stubEnv("PGLITE_DIR", "memory://");
  try {
    const db = await getDb();
    const [teacher, learner] = await db.insert(users).values([
      { role: "instructor", name: "Dawn", email: "dawn@local.test", passwordHash: "test" },
      { role: "student", name: "Neha", email: "neha@local.test", passwordHash: "test" },
    ]).returning();
    const [course] = await db.insert(courses).values({ name: "Car", vehicleType: "car", priceInr: 7500, lessonMinutes: 45 }).returning();
    const [enrollment] = await db.insert(enrollments).values({ studentId: learner!.id, courseId: course!.id }).returning();
    const times = ["2026-12-31T01:30Z", "2027-01-01T01:30Z", "2027-01-01T18:30Z", "2027-01-01T03:30Z"];
    await db.insert(lessons).values(times.map((time, index) => ({
      enrollmentId: enrollment!.id, instructorId: teacher!.id, startsAt: new Date(time),
      durationMinutes: 45, status: index === 3 ? "cancelled" as const : "scheduled" as const,
    })));
    const now = new Date("2026-12-30T19:00Z"); // Already 31 December in India.
    const results = await Promise.all([sendDayBeforeReminders(now), sendDayBeforeReminders(now)]);
    expect(results[0].sent + results[1].sent).toBe(1);
    const inbox = await db.select().from(notifications);
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ userId: learner!.id, kind: "lesson_reminder" });
    expect(inbox[0]!.body).toMatch(/1 Jan.*7:00/);
  } finally {
    vi.unstubAllEnvs();
  }
}, 30000);
