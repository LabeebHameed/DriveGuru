import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { lessons, users, vehicles } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { getTodaysLessons } from "@/features/instructor/queries";
import { formatDate, formatTime } from "@/lib/format";
import { Home } from "./home";

export const metadata = { title: "Instructor home" };

async function attendance(id: string, absent: boolean) {
  "use server";
  const { sub } = await requireRole("instructor");
  const db = await getDb();
  const today = await getTodaysLessons(sub);
  if (!today.some(row => row.id === id)) return false;
  const changed = await db.update(lessons).set({ status: absent ? "no_show" : "scheduled" })
    .where(and(eq(lessons.id, id), eq(lessons.instructorId, sub),
      eq(lessons.status, absent ? "scheduled" : "no_show"))).returning({ id: lessons.id });
  revalidatePath("/instructor");
  return changed.length === 1;
}

export default async function InstructorPage() {
  const { sub } = await requireRole("instructor");
  const db = await getDb();
  const [profile] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, sub));
  if (!profile) throw new Error("Instructor profile unavailable");
  const fleet = await db.select({ name: vehicles.name, reg: vehicles.regNumber, status: vehicles.status }).from(vehicles);
  const today = await getTodaysLessons(sub);
  return <Home profile={profile} fleet={fleet} date={formatDate(new Date())} attendance={attendance}
    lessons={today.map(l => ({ id: l.id, name: l.student, time: formatTime(l.startsAt),
      minutes: l.durationMinutes, type: l.lessonCount === null ? "Refresher" : "Regular", status: l.status }))} />;
}
