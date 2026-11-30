import { sql } from "drizzle-orm";
import { pgEnum, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";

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
