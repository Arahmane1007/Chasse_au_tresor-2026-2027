CREATE TYPE "public"."edition_status" AS ENUM('preparation', 'in_progress', 'closed');--> statement-breakpoint
CREATE TABLE "editions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"status" "edition_status" DEFAULT 'preparation' NOT NULL,
	CONSTRAINT "editions_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE UNIQUE INDEX "editions_single_in_progress" ON "editions" USING btree ("status") WHERE "editions"."status" = 'in_progress';