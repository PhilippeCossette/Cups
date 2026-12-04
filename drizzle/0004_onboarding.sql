ALTER TABLE "cafes" ADD COLUMN "info" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "cafes" ADD COLUMN "onboarded_at" timestamp with time zone;--> statement-breakpoint
-- Cafés that already exist were set up by hand: they don't need the setup wizard.
UPDATE "cafes" SET "onboarded_at" = now();
