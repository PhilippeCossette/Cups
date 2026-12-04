CREATE TYPE "public"."cafe_status" AS ENUM('draft', 'active', 'suspended');--> statement-breakpoint
ALTER TABLE "cafes" ADD COLUMN "status" "cafe_status" DEFAULT 'draft' NOT NULL;--> statement-breakpoint
-- Cafés that existed before self-serve signup were set up by hand and are live: keep them visible.
UPDATE "cafes" SET "status" = 'active';
