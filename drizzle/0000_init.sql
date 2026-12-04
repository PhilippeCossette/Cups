CREATE TYPE "public"."count_type" AS ENUM('any_purchase', 'category', 'item');--> statement-breakpoint
CREATE TYPE "public"."stamp_event_type" AS ENUM('earn', 'redeem', 'adjust');--> statement-breakpoint
CREATE TYPE "public"."stamp_source" AS ENUM('square', 'staff', 'qr_link', 'system');--> statement-breakpoint
CREATE TABLE "cafes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"logo_url" text,
	"stamp_url" text,
	"theme_pack" text DEFAULT 'cozy' NOT NULL,
	"theme" jsonb NOT NULL,
	"layout" jsonb DEFAULT '[{"type":"hero"},{"type":"punchcard"}]'::jsonb NOT NULL,
	"copy" jsonb NOT NULL,
	"features" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cafes_organization_id_unique" UNIQUE("organization_id"),
	CONSTRAINT "cafes_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "member_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cafe_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"rewards_available" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "member_progress_count_non_negative" CHECK ("member_progress"."count" >= 0),
	CONSTRAINT "member_progress_rewards_non_negative" CHECK ("member_progress"."rewards_available" >= 0)
);
--> statement-breakpoint
CREATE TABLE "members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cafe_id" uuid NOT NULL,
	"phone" text NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "members_id_cafe_uq" UNIQUE("id","cafe_id")
);
--> statement-breakpoint
CREATE TABLE "reward_programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cafe_id" uuid NOT NULL,
	"name" text NOT NULL,
	"count_type" "count_type" DEFAULT 'any_purchase' NOT NULL,
	"count_ref" text,
	"needed" integer NOT NULL,
	"reward" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reward_programs_id_cafe_uq" UNIQUE("id","cafe_id"),
	CONSTRAINT "reward_programs_needed_positive" CHECK ("reward_programs"."needed" > 0),
	CONSTRAINT "reward_programs_count_ref_required" CHECK ("reward_programs"."count_type" = 'any_purchase' OR "reward_programs"."count_ref" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "stamp_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cafe_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"program_id" uuid NOT NULL,
	"type" "stamp_event_type" NOT NULL,
	"amount" integer NOT NULL,
	"source" "stamp_source" NOT NULL,
	"square_payment_id" text,
	"note" text,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stamp_events_amount_non_zero" CHECK ("stamp_events"."amount" <> 0)
);
--> statement-breakpoint
ALTER TABLE "member_progress" ADD CONSTRAINT "member_progress_cafe_id_cafes_id_fk" FOREIGN KEY ("cafe_id") REFERENCES "public"."cafes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_progress" ADD CONSTRAINT "member_progress_member_same_cafe_fk" FOREIGN KEY ("member_id","cafe_id") REFERENCES "public"."members"("id","cafe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_progress" ADD CONSTRAINT "member_progress_program_same_cafe_fk" FOREIGN KEY ("program_id","cafe_id") REFERENCES "public"."reward_programs"("id","cafe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "members" ADD CONSTRAINT "members_cafe_id_cafes_id_fk" FOREIGN KEY ("cafe_id") REFERENCES "public"."cafes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reward_programs" ADD CONSTRAINT "reward_programs_cafe_id_cafes_id_fk" FOREIGN KEY ("cafe_id") REFERENCES "public"."cafes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stamp_events" ADD CONSTRAINT "stamp_events_cafe_id_cafes_id_fk" FOREIGN KEY ("cafe_id") REFERENCES "public"."cafes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stamp_events" ADD CONSTRAINT "stamp_events_member_same_cafe_fk" FOREIGN KEY ("member_id","cafe_id") REFERENCES "public"."members"("id","cafe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stamp_events" ADD CONSTRAINT "stamp_events_program_same_cafe_fk" FOREIGN KEY ("program_id","cafe_id") REFERENCES "public"."reward_programs"("id","cafe_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "member_progress_member_program_uq" ON "member_progress" USING btree ("member_id","program_id");--> statement-breakpoint
CREATE INDEX "member_progress_cafe_idx" ON "member_progress" USING btree ("cafe_id");--> statement-breakpoint
CREATE UNIQUE INDEX "members_cafe_phone_uq" ON "members" USING btree ("cafe_id","phone");--> statement-breakpoint
CREATE INDEX "reward_programs_cafe_idx" ON "reward_programs" USING btree ("cafe_id");--> statement-breakpoint
CREATE INDEX "stamp_events_cafe_member_idx" ON "stamp_events" USING btree ("cafe_id","member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stamp_events_payment_program_uq" ON "stamp_events" USING btree ("cafe_id","square_payment_id","program_id");