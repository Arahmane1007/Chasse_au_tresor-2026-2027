import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { database } from "../db";
import { bossAttempts, bossPosts, editions, riddles, riddleSolutions } from "../db/schema";
import { getFinaleState, hasFinalePhrase } from "../edition/finale";

const activeAttempt = alias(bossAttempts, "active_attempt");
const success = alias(bossAttempts, "team_success");

export async function getProgress(teamId: string, editionId: string) {
  return database().transaction(async (tx) => {
    const [edition] = await tx.select({
      status: editions.status,
      finalePhrase: editions.finalePhrase,
    }).from(editions).where(eq(editions.id, editionId));
    const editionStatus = edition?.status ?? "closed";
    const clues = await tx.select({ id: riddles.id, title: riddles.title, clue: riddleSolutions.clue })
      .from(riddleSolutions)
      .innerJoin(riddles, eq(riddles.id, riddleSolutions.riddleId))
      .where(eq(riddleSolutions.teamId, teamId)).orderBy(asc(riddleSolutions.solvedAt), asc(riddles.id));
    const fragments = await tx.select({ id: bossAttempts.id, name: bossPosts.name, fragment: bossAttempts.fragment })
      .from(bossAttempts)
      .innerJoin(bossPosts, eq(bossPosts.id, bossAttempts.postId))
      .where(and(eq(bossAttempts.teamId, teamId), eq(bossAttempts.status, "succeeded")))
      .orderBy(asc(bossAttempts.endedAt), asc(bossAttempts.id));
    const posts = editionStatus === "in_progress"
      ? await tx.select({ id: bossPosts.id, name: bossPosts.name, challenge: bossPosts.challenge, activeTeam: activeAttempt.teamId, completed: success.id })
        .from(bossPosts)
        .leftJoin(activeAttempt, and(eq(activeAttempt.postId, bossPosts.id), eq(activeAttempt.status, "active")))
        .leftJoin(success, and(eq(success.postId, bossPosts.id), eq(success.status, "succeeded"), eq(success.teamId, teamId)))
        .where(eq(bossPosts.editionId, editionId)).orderBy(asc(bossPosts.name))
      : [];

    const finale = await getFinaleState(tx, editionId, teamId, editionStatus === "in_progress" && hasFinalePhrase(edition?.finalePhrase));
    return {
      editionStatus,
      finale,
      clues,
      fragments,
      posts: posts.map((post) => ({
        id: post.id,
        name: post.name,
        status: post.activeTeam ? "busy" as const : "available" as const,
        completed: Boolean(post.completed),
        currentChallenge: post.activeTeam === teamId ? post.challenge : null,
      })),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export type Progress = Awaited<ReturnType<typeof getProgress>>;
