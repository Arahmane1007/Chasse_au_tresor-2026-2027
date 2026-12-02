import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { database } from "../db";
import { bossAttempts, bossPosts, editions, leaderAccounts, riddles, riddleSolutions, teams } from "../db/schema";
import { getFinaleState, hasFinalePhrase } from "../edition/finale";

const activeAttempt = alias(bossAttempts, "active_attempt");
const success = alias(bossAttempts, "team_success");

export async function getProgress(teamId: string, editionId: string) {
  return database().transaction(async (tx) => {
    const [edition] = await tx.select({
      status: editions.status,
      finalePhrase: editions.finalePhrase,
      firstPostId: teams.firstPostId,
    }).from(editions).innerJoin(teams, and(eq(teams.editionId, editions.id), eq(teams.id, teamId)))
      .where(eq(editions.id, editionId));
    const editionStatus = edition?.status ?? "closed";
    const clues = await tx.select({ id: riddles.id, title: riddles.title, clue: riddleSolutions.clue })
      .from(riddleSolutions)
      .innerJoin(riddles, eq(riddles.id, riddleSolutions.riddleId))
      .where(eq(riddleSolutions.teamId, teamId)).orderBy(asc(riddleSolutions.solvedAt), asc(riddles.id));
    const fragments = await tx.select({ id: bossAttempts.id, name: bossPosts.name, fragment: bossAttempts.fragment })
      .from(bossAttempts)
      .innerJoin(bossPosts, eq(bossPosts.id, bossAttempts.postId))
      .where(and(eq(bossAttempts.teamId, teamId), eq(bossAttempts.status, "succeeded")))
      .orderBy(sql`${bossPosts.fragmentOrder} ASC NULLS LAST`, asc(bossAttempts.endedAt), asc(bossAttempts.id));
    const posts = editionStatus === "in_progress"
      ? await tx.select({
        id: bossPosts.id, name: bossPosts.name, challenge: bossPosts.challenge, location: bossPosts.location,
        mapX: bossPosts.mapX, mapY: bossPosts.mapY, activeTeam: activeAttempt.teamId, completed: success.id,
        bossName: leaderAccounts.username,
      })
        .from(bossPosts)
        .leftJoin(leaderAccounts, eq(leaderAccounts.id, bossPosts.bossId))
        .leftJoin(activeAttempt, and(eq(activeAttempt.postId, bossPosts.id), eq(activeAttempt.status, "active")))
        .leftJoin(success, and(eq(success.postId, bossPosts.id), eq(success.status, "succeeded"), eq(success.teamId, teamId)))
        .where(eq(bossPosts.editionId, editionId)).orderBy(asc(bossPosts.name))
      : [];
    const qrPins = editionStatus === "in_progress"
      ? await tx.select({
        id: riddles.id,
        mapX: riddles.mapX,
        mapY: riddles.mapY,
        solved: sql<boolean>`${riddleSolutions.riddleId} IS NOT NULL`,
      })
        .from(riddles)
        .leftJoin(riddleSolutions, and(eq(riddleSolutions.riddleId, riddles.id), eq(riddleSolutions.teamId, teamId)))
        .where(and(eq(riddles.editionId, editionId), isNotNull(riddles.mapX), isNotNull(riddles.mapY)))
        .orderBy(asc(riddles.title), asc(riddles.id))
      : [];
    const [totals] = await tx.select({
      riddles: sql<number>`(select count(*)::int from ${riddles} where ${riddles.editionId} = ${editionId})`,
      posts: sql<number>`(select count(*)::int from ${bossPosts} where ${bossPosts.editionId} = ${editionId})`,
    }).from(editions).where(eq(editions.id, editionId));

    const finale = await getFinaleState(tx, editionId, teamId, editionStatus === "in_progress" && hasFinalePhrase(edition?.finalePhrase));
    return {
      editionStatus,
      finale,
      clues,
      fragments,
      qrPins,
      totalRiddles: totals?.riddles ?? clues.length,
      totalPosts: totals?.posts ?? posts.length,
      firstPostId: editionStatus === "in_progress" ? edition.firstPostId : null,
      posts: posts.map((post) => ({
        id: post.id,
        name: post.name,
        bossName: post.bossName,
        location: post.location,
        mapX: post.mapX,
        mapY: post.mapY,
        status: post.activeTeam ? "busy" as const : "available" as const,
        completed: Boolean(post.completed),
        currentChallenge: post.activeTeam === teamId ? post.challenge : null,
      })),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export type Progress = Awaited<ReturnType<typeof getProgress>>;
