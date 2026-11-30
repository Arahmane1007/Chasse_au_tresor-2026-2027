import { and, asc, eq, notExists } from "drizzle-orm";
import { database } from "../db";
import { bossAttempts, bossPosts, editions, teams } from "../db/schema";
import { lockEdition, refused, type GameTransaction } from "./edition";

export type Outcome = "succeeded" | "ended";

async function lockAssignedPost(tx: GameTransaction, bossId: string, postId: string) {
  const assignment = and(eq(bossPosts.id, postId), eq(bossPosts.bossId, bossId));
  const [candidate] = await tx.select({ editionId: bossPosts.editionId }).from(bossPosts).where(assignment);
  if (!candidate) return null;

  // Toujours verrouiller l’édition avant le poste, y compris pour une validation rejouée.
  const editionStatus = await lockEdition(tx, candidate.editionId);
  const [post] = await tx.select().from(bossPosts).where(and(assignment, eq(bossPosts.editionId, candidate.editionId))).for("update");
  return post ? { post, editionStatus } : null;
}

export async function getBossDashboard(bossId: string) {
  const db = database();
  const [post] = await db.select({
    id: bossPosts.id,
    editionId: bossPosts.editionId,
    name: bossPosts.name,
    challenge: bossPosts.challenge,
  }).from(bossPosts).innerJoin(editions, eq(editions.id, bossPosts.editionId))
    .where(and(eq(bossPosts.bossId, bossId), eq(editions.status, "in_progress")));
  if (!post) return null;

  const activeAttempts = await db.select({ id: bossAttempts.id, teamId: bossAttempts.teamId, teamName: teams.name })
    .from(bossAttempts).innerJoin(teams, eq(teams.id, bossAttempts.teamId))
    .where(and(eq(bossAttempts.postId, post.id), eq(bossAttempts.status, "active")));
  const choices = await db.select({ id: teams.id, name: teams.name }).from(teams)
    .where(and(
      eq(teams.editionId, post.editionId),
      notExists(db.select({ id: bossAttempts.id }).from(bossAttempts).where(and(
        eq(bossAttempts.postId, post.id), eq(bossAttempts.teamId, teams.id), eq(bossAttempts.status, "succeeded"),
      ))),
    )).orderBy(asc(teams.name));
  return { postId: post.id, name: post.name, challenge: post.challenge, attempt: activeAttempts.at(0) ?? null, choices };
}

export async function startBossAttempt(bossId: string, postId: string, teamId: string, attemptId: string) {
  return database().transaction(async (tx) => {
    const assigned = await lockAssignedPost(tx, bossId, postId);
    if (!assigned) return refused(403, "Ce poste ne t’est pas attribué.");
    const [team] = await tx.select({ id: teams.id, name: teams.name }).from(teams)
      .where(and(eq(teams.id, teamId), eq(teams.editionId, assigned.post.editionId)));
    if (!team) return refused(404, "Équipe introuvable dans cette édition.");

    const [previous] = await tx.select().from(bossAttempts).where(eq(bossAttempts.id, attemptId));
    if (previous) {
      if (previous.postId !== postId || previous.teamId !== teamId) {
        return refused(409, "Cet identifiant de tentative est déjà utilisé.");
      }
      if (previous.status !== "active") {
        return { ok: true as const, outcome: previous.status, fragment: previous.fragment };
      }
      return { ok: true as const, attempt: { id: previous.id, teamId, teamName: team.name } };
    }
    if (assigned.editionStatus !== "in_progress") return refused(409, "L’édition n’est pas en cours.");

    const [active] = await tx.select({ id: bossAttempts.id }).from(bossAttempts)
      .where(and(eq(bossAttempts.postId, postId), eq(bossAttempts.status, "active")));
    if (active) return refused(409, "Un défi est déjà en cours à ce poste. Actualise les équipes.");

    const [completed] = await tx.select({ id: bossAttempts.id }).from(bossAttempts)
      .where(and(eq(bossAttempts.postId, postId), eq(bossAttempts.teamId, teamId), eq(bossAttempts.status, "succeeded")));
    if (completed) return refused(409, "Cette équipe a déjà validé le défi.");

    const [attempt] = await tx.insert(bossAttempts).values({ id: attemptId, postId, teamId, editionId: assigned.post.editionId })
      .onConflictDoNothing({ target: bossAttempts.id })
      .returning({ id: bossAttempts.id, teamId: bossAttempts.teamId });
    if (!attempt) return refused(409, "Cet identifiant de tentative est déjà utilisé.");
    return { ok: true as const, attempt: { ...attempt, teamName: team.name } };
  });
}

export async function finishBossAttempt(bossId: string, attemptId: string, outcome: Outcome) {
  return database().transaction(async (tx) => {
    const [candidate] = await tx.select({ postId: bossAttempts.postId }).from(bossAttempts).where(eq(bossAttempts.id, attemptId));
    const assigned = candidate && await lockAssignedPost(tx, bossId, candidate.postId);
    if (!assigned) return refused(403, "Cette tentative n’est pas rattachée à ton poste.");

    const [attempt] = await tx.select().from(bossAttempts).where(eq(bossAttempts.id, attemptId));
    if (!attempt) return refused(404, "Tentative introuvable.");
    if (attempt.status === outcome) return { ok: true as const, outcome, fragment: attempt.fragment };
    if (attempt.status !== "active") return refused(409, "Cette tentative est déjà terminée.");
    if (assigned.editionStatus !== "in_progress") return refused(409, "L’édition n’est pas en cours.");

    const fragment = outcome === "succeeded" ? assigned.post.fragment : null;
    await tx.update(bossAttempts).set({ status: outcome, fragment, endedAt: new Date() }).where(eq(bossAttempts.id, attemptId));
    return { ok: true as const, outcome, fragment };
  });
}
