CREATE TABLE "pickup_prompts" (
	"student" uuid PRIMARY KEY NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"lesson" uuid NOT NULL,
	"instructor" uuid NOT NULL,
	"name" text NOT NULL,
	"pickup" jsonb NOT NULL,
	"phase" text NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pickup_prompts" ADD CONSTRAINT "pickup_prompts_student_users_id_fk" FOREIGN KEY ("student") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickup_prompts" ADD CONSTRAINT "pickup_prompts_lesson_lessons_id_fk" FOREIGN KEY ("lesson") REFERENCES "public"."lessons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pickup_prompts" ADD CONSTRAINT "pickup_prompts_instructor_users_id_fk" FOREIGN KEY ("instructor") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;