import { eq, sql } from "drizzle-orm";
import { database } from "../db";
import { editions } from "../db/schema";

type Standing = {
  id: string;
  name: string;
  place: number;
  score: number;
  arrived: boolean;
};

export async function getStandings(slug: string, canPreview: boolean) {
  return database().transaction(async (tx) => {
    const [edition] = await tx.select({
      id: editions.id, title: editions.title, status: editions.status,
    }).from(editions).where(eq(editions.slug, slug));
    if (!edition) return null;
    if (edition.status !== "closed" && !canPreview) return { edition, rows: null };

    const result = await tx.execute<Standing>(sql`
      WITH earned AS (
        SELECT team_id FROM riddle_solutions WHERE edition_id = ${edition.id}
        UNION ALL
        SELECT team_id FROM boss_attempts WHERE edition_id = ${edition.id} AND status = 'succeeded'
      ), scores AS (
        SELECT team_id, count(*)::int AS score FROM earned GROUP BY team_id
      ), ranked AS (
        SELECT teams.id, teams.name, arrivals.arrival_order, COALESCE(scores.score, 0) AS score
        FROM teams
        LEFT JOIN arrivals ON arrivals.team_id = teams.id
        LEFT JOIN scores ON scores.team_id = teams.id
        WHERE teams.edition_id = ${edition.id}
      )
      SELECT id, name, score, arrival_order IS NOT NULL AS arrived,
        (rank() OVER (ORDER BY arrival_order NULLS LAST, score DESC))::int AS place
      FROM ranked
      ORDER BY place, lower(name), id
    `);
    return { edition, rows: result.rows };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
