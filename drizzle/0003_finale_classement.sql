ALTER TYPE "public"."account_role" ADD VALUE 'final_boss';--> statement-breakpoint
ALTER TYPE "public"."account_role" ADD VALUE 'admin';--> statement-breakpoint
CREATE TABLE "arrivals" (
	"arrival_order" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "arrivals_arrival_order_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"edition_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"validated_by" uuid NOT NULL,
	"validated_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "arrivals_team_id_unique" UNIQUE("team_id")
);
--> statement-breakpoint
ALTER TABLE "boss_posts" ADD COLUMN "required_for_finale" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "finale_phrase" text;--> statement-breakpoint
ALTER TABLE "editions" ADD COLUMN "closed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "riddles" ADD COLUMN "required_for_finale" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "arrivals" ADD CONSTRAINT "arrivals_validated_by_leader_accounts_id_fk" FOREIGN KEY ("validated_by") REFERENCES "public"."leader_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrivals" ADD CONSTRAINT "arrivals_team_id_edition_id_teams_id_edition_id_fk" FOREIGN KEY ("team_id","edition_id") REFERENCES "public"."teams"("id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arrivals_edition_idx" ON "arrivals" USING btree ("edition_id","arrival_order");