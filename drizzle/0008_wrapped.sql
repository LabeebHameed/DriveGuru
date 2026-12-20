ALTER TABLE lessons ADD COLUMN driven_km double precision CHECK (driven_km >= 0);
--> statement-breakpoint
ALTER TABLE enrollments ADD COLUMN graduation_message text;
