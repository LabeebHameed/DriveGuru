ALTER TABLE "licence_cases" ADD COLUMN "first_test_on" text;--> statement-breakpoint
ALTER TABLE "report_shares" ADD COLUMN "snapshot" jsonb;
--> statement-breakpoint
UPDATE "licence_cases"
SET "first_test_on" = COALESCE("test_date", to_char("updated_at" AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'))
WHERE "attempts" = 1 AND "stage" IN ('test_passed', 'dl_issued', 'test_failed');
