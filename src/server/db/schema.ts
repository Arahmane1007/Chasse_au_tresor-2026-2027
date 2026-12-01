import { sql } from "drizzle-orm";
import { boolean, check, foreignKey, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";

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
    finalePhrase: text("finale_phrase"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
  },
  (edition) => [
    uniqueIndex("editions_single_in_progress")
      .on(edition.status)
      .where(sql`${edition.status} = 'in_progress'`),
  ],
);

export const accountRole = pgEnum("account_role", ["leader", "boss", "final_boss", "admin"]);

export const leaderAccounts = pgTable("leader_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  role: accountRole("role").default("leader").notNull(),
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
    unique("teams_id_edition_unique").on(team.id, team.editionId),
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

export const riddles = pgTable("riddles", {
  id: uuid("id").defaultRandom().primaryKey(),
  editionId: uuid("edition_id").notNull().references(() => editions.id),
  title: text("title").notNull(),
  prompt: text("prompt").notNull(),
  answers: text("answers").array().notNull(),
  clue: text("clue").notNull(),
  requiredForFinale: boolean("required_for_finale").default(true).notNull(),
}, (riddle) => [
  unique("riddles_id_edition_unique").on(riddle.id, riddle.editionId),
]);

export const riddleSolutions = pgTable("riddle_solutions", {
  editionId: uuid("edition_id").notNull(),
  riddleId: uuid("riddle_id").notNull(),
  teamId: uuid("team_id").notNull(),
  clue: text("clue").notNull(),
  solvedAt: timestamp("solved_at", { withTimezone: true }).defaultNow().notNull(),
}, (solution) => [
  primaryKey({ columns: [solution.teamId, solution.riddleId] }),
  foreignKey({ columns: [solution.teamId, solution.editionId], foreignColumns: [teams.id, teams.editionId] }),
  foreignKey({ columns: [solution.riddleId, solution.editionId], foreignColumns: [riddles.id, riddles.editionId] }),
]);

export const bossPosts = pgTable("boss_posts", {
  id: uuid("id").defaultRandom().primaryKey(),
  editionId: uuid("edition_id").notNull().references(() => editions.id),
  bossId: uuid("boss_id").notNull().references(() => leaderAccounts.id),
  name: text("name").notNull(),
  challenge: text("challenge").notNull(),
  fragment: text("fragment").notNull(),
  requiredForFinale: boolean("required_for_finale").default(true).notNull(),
}, (post) => [
  unique("boss_posts_id_edition_unique").on(post.id, post.editionId),
  unique("boss_posts_edition_boss_unique").on(post.editionId, post.bossId),
]);

export const bossAttemptStatus = pgEnum("boss_attempt_status", ["active", "succeeded", "ended"]);

export const bossAttempts = pgTable("boss_attempts", {
  id: uuid("id").defaultRandom().primaryKey(),
  editionId: uuid("edition_id").notNull(),
  postId: uuid("post_id").notNull(),
  teamId: uuid("team_id").notNull(),
  status: bossAttemptStatus("status").default("active").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  fragment: text("fragment"),
}, (attempt) => [
  foreignKey({ columns: [attempt.postId, attempt.editionId], foreignColumns: [bossPosts.id, bossPosts.editionId] }),
  foreignKey({ columns: [attempt.teamId, attempt.editionId], foreignColumns: [teams.id, teams.editionId] }),
  uniqueIndex("boss_attempts_active_post_unique").on(attempt.postId).where(sql`${attempt.status} = 'active'`),
  uniqueIndex("boss_attempts_success_team_unique").on(attempt.postId, attempt.teamId).where(sql`${attempt.status} = 'succeeded'`),
  index("boss_attempts_team_idx").on(attempt.teamId),
  check("boss_attempts_fragment_requires_success", sql`(${attempt.status} = 'succeeded') = (${attempt.fragment} IS NOT NULL)`),
  check("boss_attempts_active_has_no_end", sql`(${attempt.status} = 'active') = (${attempt.endedAt} IS NULL)`),
]);

export const arrivals = pgTable("arrivals", {
  arrivalOrder: integer("arrival_order").primaryKey().generatedAlwaysAsIdentity(),
  editionId: uuid("edition_id").notNull(),
  teamId: uuid("team_id").notNull().unique(),
  validatedBy: uuid("validated_by").notNull().references(() => leaderAccounts.id),
  validatedAt: timestamp("validated_at", { withTimezone: true }).default(sql`clock_timestamp()`).notNull(),
}, (arrival) => [
  foreignKey({ columns: [arrival.teamId, arrival.editionId], foreignColumns: [teams.id, teams.editionId] }),
  index("arrivals_edition_idx").on(arrival.editionId, arrival.arrivalOrder),
]);
