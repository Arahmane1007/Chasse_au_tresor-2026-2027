CREATE TABLE "leader_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"password_hash" text NOT NULL,
	"login_attempts" integer DEFAULT 0 NOT NULL,
	"login_window_ends_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leader_accounts_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"leader_id" uuid,
	"team_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "sessions_one_principal" CHECK (num_nonnulls("sessions"."leader_id", "sessions"."team_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"edition_id" uuid NOT NULL,
	"leader_id" uuid NOT NULL,
	"name" text NOT NULL,
	"normalized_name" text NOT NULL,
	"invite_token" text NOT NULL,
	CONSTRAINT "teams_invite_token_unique" UNIQUE("invite_token"),
	CONSTRAINT "teams_edition_leader_unique" UNIQUE("edition_id","leader_id"),
	CONSTRAINT "teams_edition_name_unique" UNIQUE("edition_id","normalized_name")
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_leader_id_leader_accounts_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."leader_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_edition_id_editions_id_fk" FOREIGN KEY ("edition_id") REFERENCES "public"."editions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teams" ADD CONSTRAINT "teams_leader_id_leader_accounts_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."leader_accounts"("id") ON DELETE no action ON UPDATE no action;