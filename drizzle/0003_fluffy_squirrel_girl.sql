CREATE TYPE "public"."stop_status" AS ENUM('pending', 'en_route', 'boarded', 'done', 'skipped');--> statement-breakpoint
CREATE TABLE "vehicle_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"instructor_id" uuid NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"start_odometer_km" integer,
	"end_odometer_km" integer
);
--> statement-breakpoint
CREATE TABLE "vehicle_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"assignment_id" uuid NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"speed_kmh" double precision,
	"heading" double precision,
	"accuracy_m" double precision,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "home_lat" double precision;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "home_lng" double precision;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "pickup_lat" double precision;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "pickup_lng" double precision;--> statement-breakpoint
ALTER TABLE "enrollments" ADD COLUMN "outside_area_override" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "pickup_lat" double precision;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "pickup_lng" double precision;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "route_order" integer;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "stop_status" "stop_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "boarded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "dropped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "qr_secret" text;--> statement-breakpoint
UPDATE "vehicles" SET "qr_secret" = md5(random()::text || id::text) || md5(clock_timestamp()::text || random()::text);--> statement-breakpoint
ALTER TABLE "vehicles" ALTER COLUMN "qr_secret" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "pickup_lat" double precision;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "pickup_lng" double precision;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "outside_area_override" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "vehicle_assignments" ADD CONSTRAINT "vehicle_assignments_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_assignments" ADD CONSTRAINT "vehicle_assignments_instructor_id_users_id_fk" FOREIGN KEY ("instructor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_positions" ADD CONSTRAINT "vehicle_positions_assignment_id_vehicle_assignments_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."vehicle_assignments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_positions" ADD CONSTRAINT "vehicle_positions_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_assignments_open_vehicle" ON "vehicle_assignments" USING btree ("vehicle_id") WHERE "vehicle_assignments"."ended_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "vehicle_assignments_open_instructor" ON "vehicle_assignments" USING btree ("instructor_id") WHERE "vehicle_assignments"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "vehicle_positions_vehicle_recorded" ON "vehicle_positions" USING btree ("vehicle_id","recorded_at" DESC NULLS LAST);