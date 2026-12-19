import { redirect } from "next/navigation";
import { fleetFor } from "@/features/fleet/store";
import { and, eq, notExists } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { lessons, users, pickups } from "@/db/schema";
import { requireRole } from "@/server/auth/session";
import { schoolBounds } from "@/features/student/report";
import { getRouteLessons, getTodaysLessons } from "@/features/instructor/queries";
import { startTime } from "@/features/student/schedule";
import { getRouteMapData } from "@/features/instructor/route-data";
import { getMyPapers } from "@/features/instructor/papers-query";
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
      notExists(db.select().from(pickups).where(eq(pickups.lesson,id))), eq(lessons.status, absent ? "scheduled" : "no_show"))).returning({ id: lessons.id });
  revalidatePath("/instructor");
  return changed.length === 1;
}

export default async function InstructorPage() {
  const { sub } = await requireRole("instructor");
  const db = await getDb();
  const [profile] = await db.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, sub));
  if (!profile) redirect("/login");
  const fleet = await fleetFor(sub);
  const now = new Date();
  const today = await getRouteLessons(sub, now);
  const upcoming = await getRouteLessons(sub, schoolBounds(now).end);
  const [todayMap, tomorrowMap, papers] = await Promise.all([
    getRouteMapData(sub, now), getRouteMapData(sub, schoolBounds(now).end), getMyPapers(sub, now),
  ]);
  const formatDate = (day: Date) => day.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  return <Home map={{ today: todayMap, tomorrow: tomorrowMap }} papers={papers} tomorrow={upcoming.filter(l => l.status === "scheduled").map(l => ({
    id: l.id, name: l.student, stops: l.stops, time: startTime(l.startsAt),
  }))} profile={profile} fleet={fleet} date={formatDate(now)} tomorrowDate={formatDate(schoolBounds(now).end)} attendance={attendance}
    lessons={today.map(l => ({ id: l.id, stops:l.stops, name: l.student, time: startTime(l.startsAt), vehicleType: l.vehicleType,
      minutes: l.durationMinutes, type: l.lessonCount === null ? "Refresher" : "Regular", status: l.status, noted: l.noted }))} />;
}
