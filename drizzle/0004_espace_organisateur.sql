CREATE TYPE "public"."staff_delivery" AS ENUM('pending', 'sending', 'sent', 'failed');--> statement-breakpoint
CREATE TABLE "staff_invitations" (
	"account_id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"token_hash" text,
	"expires_at" timestamp with time zone,
	"activated_at" timestamp with time zone,
	"delivery_status" "staff_delivery" DEFAULT 'pending' NOT NULL,
	"send_started_at" timestamp with time zone,
	CONSTRAINT "staff_invitations_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "boss_posts" ALTER COLUMN "boss_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "leader_accounts" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD COLUMN "location" text;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD COLUMN "map_x" integer;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD COLUMN "map_y" integer;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD COLUMN "fragment_order" integer;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "finale_location" text;--> statement-breakpoint
ALTER TABLE "riddles" ADD COLUMN "hideout" text;--> statement-breakpoint
ALTER TABLE "teams" ADD COLUMN "first_post_id" uuid;--> statement-breakpoint
ALTER TABLE "staff_invitations" ADD CONSTRAINT "staff_invitations_account_id_leader_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."leader_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_first_post_id_edition_id_boss_posts_id_edition_id_fk" FOREIGN KEY ("first_post_id","edition_id") REFERENCES "public"."boss_posts"("id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD CONSTRAINT "boss_posts_edition_fragment_order_unique" UNIQUE("edition_id","fragment_order");--> statement-breakpoint
ALTER TABLE "boss_posts" ADD CONSTRAINT "boss_posts_valid_map_point" CHECK (
    ("boss_posts"."map_x" IS NULL AND "boss_posts"."map_y" IS NULL) OR
    ("boss_posts"."map_x" IS NOT NULL AND "boss_posts"."map_y" IS NOT NULL AND "boss_posts"."map_x" BETWEEN 0 AND 100 AND "boss_posts"."map_y" BETWEEN 0 AND 100)
  );--> statement-breakpoint
ALTER TABLE "boss_posts" ADD CONSTRAINT "boss_posts_positive_fragment_order" CHECK ("boss_posts"."fragment_order" IS NULL OR "boss_posts"."fragment_order" > 0);