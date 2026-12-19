CREATE TABLE "pickups" (
	"lesson" uuid PRIMARY KEY NOT NULL,
	"vehicle" uuid NOT NULL,
	"student" uuid NOT NULL,
	"confirmed" timestamp with time zone,
	"driving" timestamp with time zone,
	"finished" timestamp with time zone,
	CONSTRAINT "pickups_student_unique" UNIQUE("student")
);
--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "qr" uuid DEFAULT gen_random_uuid() NOT NULL;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "instructor" uuid;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "assigned" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "capacity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_lesson_lessons_id_fk" FOREIGN KEY ("lesson") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_vehicle_vehicles_id_fk" FOREIGN KEY ("vehicle") REFERENCES "public"."vehicles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickups" ADD CONSTRAINT "pickups_student_users_id_fk" FOREIGN KEY ("student") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_instructor_users_id_fk" FOREIGN KEY ("instructor") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_qr_unique" UNIQUE("qr");--> statement-breakpoint
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_instructor_unique" UNIQUE("instructor");--> statement-breakpoint
UPDATE vehicles SET capacity = 4 WHERE type = 'car';
