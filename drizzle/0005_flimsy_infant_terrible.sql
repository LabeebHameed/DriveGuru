CREATE TYPE "public"."route_shift" AS ENUM('morning', 'evening');--> statement-breakpoint
CREATE TYPE "public"."route_status" AS ENUM('planned', 'active', 'finished', 'cancelled');--> statement-breakpoint
CREATE TABLE "routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"date" text NOT NULL,
	"shift" "route_shift" NOT NULL,
	"vehicle_id" uuid NOT NULL,
	"planned_instructor_id" uuid,
	"status" "route_status" DEFAULT 'planned' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "routes_vehicle_date_shift_uq" UNIQUE("vehicle_id","date","shift")
);
--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "route_id" uuid;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "moved_from_route_id" uuid;--> statement-breakpoint
ALTER TABLE "lessons" ADD COLUMN "needs_rebooking" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_vehicle_id_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."vehicles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "routes" ADD CONSTRAINT "routes_planned_instructor_id_users_id_fk" FOREIGN KEY ("planned_instructor_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_moved_from_route_id_routes_id_fk" FOREIGN KEY ("moved_from_route_id") REFERENCES "public"."routes"("id") ON DELETE no action ON UPDATE no action;