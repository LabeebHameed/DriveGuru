import "server-only";
import { and, asc, desc, eq, ilike, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { courses, leads, lessons, users, vehicles } from "@/db/schema";
import { followUpBucket, isOpen, type LeadSource, type LeadStatus } from "./logic";

export type LeadFilters = { status?: string; source?: string; q?: string };

const escapeLike = (term: string) => term.replace(/[\\%_]/g, (c) => `\\${c}`);

export async function listLeads(filters: LeadFilters) {
  const db = await getDb();
  const term = filters.q?.trim();
  const like = term ? `%${escapeLike(term)}%` : null;
  return db
    .select({ lead: leads, courseName: courses.name })
    .from(leads)
    .leftJoin(courses, eq(leads.courseId, courses.id))
    .where(
      and(
        filters.status ? eq(leads.status, filters.status as LeadStatus) : undefined,
        filters.source ? eq(leads.source, filters.source as LeadSource) : undefined,
        like ? or(ilike(leads.name, like), ilike(leads.phone, like), ilike(leads.email, like)) : undefined,
      ),
    )
    .orderBy(desc(leads.createdAt));
}

/** Open leads whose follow-up date is today or earlier. */
export async function followUpsDue(today: string) {
  const db = await getDb();
  const rows = await db.select().from(leads).orderBy(asc(leads.followUpOn));
  return rows.flatMap((l) => {
    const bucket = followUpBucket(l, today);
    return bucket ? [{ lead: l, bucket }] : [];
  });
}

export async function getLead(id: string) {
  const db = await getDb();
  const [row] = await db.select({ lead: leads, courseName: courses.name }).from(leads).leftJoin(courses, eq(leads.courseId, courses.id)).where(eq(leads.id, id));
  if (!row) return null;
  const instructor = alias(users, "instructor");
  const trials = await db
    .select({ lesson: lessons, instructorName: instructor.name, vehicleName: vehicles.name })
    .from(lessons)
    .innerJoin(instructor, eq(lessons.instructorId, instructor.id))
    .leftJoin(vehicles, eq(lessons.vehicleId, vehicles.id))
    .where(and(eq(lessons.leadId, id), eq(lessons.kind, "trial")))
    .orderBy(desc(lessons.startsAt));
  return { ...row, trials, open: isOpen(row.lead.status) };
}
