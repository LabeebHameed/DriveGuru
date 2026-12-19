ALTER TYPE "public"."stop_status" ADD VALUE 'driving' BEFORE 'done';--> statement-breakpoint
ALTER TYPE "public"."stop_status" ADD VALUE 'driven' BEFORE 'done';--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "drive_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "drive_ended_at" timestamp with time zone;