import { sql } from "drizzle-orm";
import { check, integer, pgEnum, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const editionStatus = pgEnum("edition_status", [
  "preparation",
  "in_progress",
  "closed",
]);

export const editions = pgTable(
  "editions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    status: editionStatus("status").notNull().default("preparation"),
  },
  (edition) => [
    uniqueIndex("editions_single_in_progress")
      .on(edition.status)
      .where(sql`${edition.status} = 'in_progress'`),
  ],
);

export const leaderAccounts = pgTable("leader_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  loginAttempts: integer("login_attempts").notNull().default(0),
  loginWindowEndsAt: timestamp("login_window_ends_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    editionId: uuid("edition_id").notNull().references(() => editions.id),
    leaderId: uuid("leader_id").notNull().references(() => leaderAccounts.id),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    inviteToken: text("invite_token").notNull().unique(),
  },
  (team) => [
    unique("teams_edition_leader_unique").on(team.editionId, team.leaderId),
    unique("teams_edition_name_unique").on(team.editionId, team.normalizedName),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    leaderId: uuid("leader_id").references(() => leaderAccounts.id, { onDelete: "cascade" }),
    teamId: uuid("team_id").references(() => teams.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (session) => [
    check("sessions_one_principal", sql`num_nonnulls(${session.leaderId}, ${session.teamId}) = 1`),
  ],
);
