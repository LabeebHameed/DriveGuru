CREATE TABLE "vehicle_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vehicle" uuid NOT NULL,
	"author" uuid NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"kind" text NOT NULL,
	"note" text NOT NULL,
	"amount_paise" integer,
	"receipt" text,
	"mime" text,
	"bill" text,
	"repair" text
);
--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "registration_until" date;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "insurance_until" date;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "pollution_until" date;--> statement-breakpoint
ALTER TABLE "vehicle_reports" ADD CONSTRAINT "vehicle_reports_vehicle_vehicles_id_fk" FOREIGN KEY ("vehicle") REFERENCES "public"."vehicles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicle_reports" ADD CONSTRAINT "vehicle_reports_author_users_id_fk" FOREIGN KEY ("author") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;