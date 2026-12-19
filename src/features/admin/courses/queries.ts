import "server-only";
import { asc } from "drizzle-orm";
import { getDb } from "@/db/client";
import { courses } from "@/db/schema";

export async function listCourses() {
  const db = await getDb();
  return db.select().from(courses).orderBy(asc(courses.name));
}
