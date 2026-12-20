-- The slot picker can race another browser. Protect every writer, including trials and reassignments.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_instructor_no_overlap"
  EXCLUDE USING gist (
    "instructor_id" WITH =,
    tsrange("starts_at" AT TIME ZONE 'UTC', ("starts_at" AT TIME ZONE 'UTC') + "duration_minutes" * interval '1 minute', '[)') WITH &&
  ) WHERE ("status" = 'scheduled');
--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_vehicle_no_overlap"
  EXCLUDE USING gist (
    "vehicle_id" WITH =,
    tsrange("starts_at" AT TIME ZONE 'UTC', ("starts_at" AT TIME ZONE 'UTC') + "duration_minutes" * interval '1 minute', '[)') WITH &&
  ) WHERE ("status" = 'scheduled' AND "vehicle_id" IS NOT NULL);
