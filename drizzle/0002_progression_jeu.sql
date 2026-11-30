CREATE TYPE "public"."account_role" AS ENUM('leader', 'boss');--> statement-breakpoint
CREATE TYPE "public"."boss_attempt_status" AS ENUM('active', 'succeeded', 'ended');--> statement-breakpoint
CREATE TABLE "boss_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"post_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"status" "boss_attempt_status" DEFAULT 'active' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"fragment" text,
	CONSTRAINT "boss_attempts_fragment_requires_success" CHECK (("boss_attempts"."status" = 'succeeded') = ("boss_attempts"."fragment" IS NOT NULL)),
	CONSTRAINT "boss_attempts_active_has_no_end" CHECK (("boss_attempts"."status" = 'active') = ("boss_attempts"."ended_at" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "boss_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"boss_id" uuid NOT NULL,
	"name" text NOT NULL,
	"challenge" text NOT NULL,
	"fragment" text NOT NULL,
	CONSTRAINT "boss_posts_id_edition_unique" UNIQUE("id","edition_id"),
	CONSTRAINT "boss_posts_edition_boss_unique" UNIQUE("edition_id","boss_id")
);
--> statement-breakpoint
CREATE TABLE "riddle_solutions" (
	"edition_id" uuid NOT NULL,
	"riddle_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"clue" text NOT NULL,
	"solved_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "riddle_solutions_team_id_riddle_id_pk" PRIMARY KEY("team_id","riddle_id")
);
--> statement-breakpoint
CREATE TABLE "riddles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"title" text NOT NULL,
	"prompt" text NOT NULL,
	"answers" text[] NOT NULL,
	"clue" text NOT NULL,
	CONSTRAINT "riddles_id_edition_unique" UNIQUE("id","edition_id")
);
--> statement-breakpoint
ALTER TABLE "leader_accounts" ADD COLUMN "role" "account_role" DEFAULT 'leader' NOT NULL;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_id_edition_unique" UNIQUE("id","edition_id");--> statement-breakpoint
ALTER TABLE "boss_attempts" ADD CONSTRAINT "boss_attempts_post_id_edition_id_boss_posts_id_edition_id_fk" FOREIGN KEY ("post_id","edition_id") REFERENCES "public"."boss_posts"("id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss_attempts" ADD CONSTRAINT "boss_attempts_team_id_edition_id_teams_id_edition_id_fk" FOREIGN KEY ("team_id","edition_id") REFERENCES "public"."teams"("id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD CONSTRAINT "boss_posts_edition_id_editions_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."editions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "boss_posts" ADD CONSTRAINT "boss_posts_boss_id_leader_accounts_id_fk" FOREIGN KEY ("boss_id") REFERENCES "public"."leader_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riddle_solutions" ADD CONSTRAINT "riddle_solutions_team_id_edition_id_teams_id_edition_id_fk" FOREIGN KEY ("team_id","edition_id") REFERENCES "public"."teams"("id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riddle_solutions" ADD CONSTRAINT "riddle_solutions_riddle_id_edition_id_riddles_id_edition_id_fk" FOREIGN KEY ("riddle_id","edition_id") REFERENCES "public"."riddles"("id","edition_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riddles" ADD CONSTRAINT "riddles_edition_id_editions_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."editions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "boss_attempts_active_post_unique" ON "boss_attempts" USING btree ("post_id") WHERE "boss_attempts"."status" = 'active';--> statement-breakpoint
CREATE UNIQUE INDEX "boss_attempts_success_team_unique" ON "boss_attempts" USING btree ("post_id","team_id") WHERE "boss_attempts"."status" = 'succeeded';--> statement-breakpoint
CREATE INDEX "boss_attempts_team_idx" ON "boss_attempts" USING btree ("team_id");
