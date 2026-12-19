import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import type { LicenceRecord } from "./test-details";

// The licence migration belongs to the admin branch. Avoid querying a missing
// table on the original student schema. Only the signed-in student's row is read.
export async function getLicenceRecord(studentId: string): Promise<LicenceRecord | null> {
  const db = await getDb();
  const [schema] = await db.select({
    available: sql<boolean>`to_regclass('public.licence_cases') is not null`,
  }).from(sql`(select 1) as probe`);
  if (!schema?.available) return null;

  const [record] = await db.select({
    stage: sql<string>`c.stage`,
    issued: sql<string | null>`c.ll_issued_on`,
    expires: sql<string | null>`c.ll_expires_on`,
    eligible: sql<string | null>`c.test_eligible_from`,
    finalDate: sql<string | null>`c.test_date`,
    attempts: sql<number>`c.attempts`,
    vehicle: sql<string | null>`v.name || ' · ' || v.reg_number`,
    learnerDate: sql<string | null>`to_jsonb(c) ->> 'll_test_date'`,
  }).from(sql`public.licence_cases c left join vehicles v on v.id = c.test_vehicle_id`)
    .where(sql`c.student_id = ${studentId}`).limit(1);
  return record ?? null;
}
