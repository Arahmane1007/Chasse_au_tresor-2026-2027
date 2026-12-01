import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { hashPassword } from "../access/leaders";
import { database } from "../db";
import { bossAttempts, bossPosts, editions, leaderAccounts, riddles, riddleSolutions, sessions, teams } from "../db/schema";
import { hasFinalePhrase } from "./finale";
import { lockEdition, type GameTransaction } from "../progress/edition";

export function accepted(message: string) {
  return { ok: true, message };
}

export function declined(message: string) {
  return { ok: false, message };
}

export async function getAdminOverview(editionId?: string) {
  return database().transaction(async (tx) => {
    const choices = await tx.select({
      id: editions.id, title: editions.title, slug: editions.slug, status: editions.status,
      finalePhrase: editions.finalePhrase, finaleLocation: editions.finaleLocation,
    }).from(editions).orderBy(
      sql`CASE ${editions.status} WHEN 'in_progress' THEN 0 WHEN 'preparation' THEN 1 ELSE 2 END`,
      asc(editions.title),
    );
    const edition = (editionId ? choices.find((choice) => choice.id === editionId) : undefined) ?? choices.at(0) ?? null;
    const editionChoices = choices.map(({ id, title, slug, status }) => ({ id, title, slug, status }));
    if (!edition) return { editions: editionChoices, edition, riddles: [], posts: [], teams: [] };

    const questions = await tx.select().from(riddles)
      .where(eq(riddles.editionId, edition.id)).orderBy(asc(riddles.title));
    const posts = await tx.select({
      id: bossPosts.id, name: bossPosts.name, challenge: bossPosts.challenge, fragment: bossPosts.fragment,
      bossId: bossPosts.bossId, bossName: leaderAccounts.username,
      location: bossPosts.location, mapX: bossPosts.mapX, mapY: bossPosts.mapY,
      fragmentOrder: bossPosts.fragmentOrder, requiredForFinale: bossPosts.requiredForFinale,
      busy: sql<boolean>`EXISTS (SELECT 1 FROM ${bossAttempts}
        WHERE ${bossAttempts.postId} = ${bossPosts.id} AND ${bossAttempts.status} = 'active')`,
    }).from(bossPosts).leftJoin(leaderAccounts, eq(leaderAccounts.id, bossPosts.bossId))
      .where(eq(bossPosts.editionId, edition.id)).orderBy(asc(bossPosts.name));
    const registered = await tx.select({
      id: teams.id, name: teams.name, username: leaderAccounts.username, firstPostId: teams.firstPostId,
      score: sql<number>`(
        (SELECT count(*) FROM ${riddleSolutions} WHERE ${riddleSolutions.teamId} = ${teams.id}) +
        (SELECT count(*) FROM ${bossAttempts} WHERE ${bossAttempts.teamId} = ${teams.id} AND ${bossAttempts.status} = 'succeeded')
      )::int`,
    }).from(teams).innerJoin(leaderAccounts, eq(teams.leaderId, leaderAccounts.id))
      .where(eq(teams.editionId, edition.id)).orderBy(asc(teams.name));
    return { editions: editionChoices, edition, riddles: questions, posts, teams: registered };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

type EditionDetails = Pick<typeof editions.$inferInsert, "title" | "finalePhrase" | "finaleLocation">;
type RiddleDetails = Omit<typeof riddles.$inferInsert, "id" | "editionId">;
type PostDetails = Omit<typeof bossPosts.$inferInsert, "id" | "editionId">;
type Outcome = ReturnType<typeof accepted>;

async function inPreparation(editionId: string, edit: (tx: GameTransaction) => Promise<Outcome>) {
  return database().transaction(async (tx) => {
    if (await lockEdition(tx, editionId, "update") !== "preparation") {
      return declined("La configuration se modifie pendant la préparation.");
    }
    return edit(tx);
  });
}

export async function createDraft(slug: string, details: EditionDetails) {
  const [edition] = await database().insert(editions).values({ slug, ...details })
    .onConflictDoNothing({ target: editions.slug }).returning({ id: editions.id });
  return edition?.id;
}

export function editDraft(editionId: string, details: EditionDetails) {
  return inPreparation(editionId, async (tx) => {
    await tx.update(editions).set(details).where(eq(editions.id, editionId));
    return accepted("Édition enregistrée.");
  });
}

export function storeRiddle(editionId: string, id: string | null, details: RiddleDetails) {
  return inPreparation(editionId, async (tx) => {
    if (id) {
      const [updated] = await tx.update(riddles).set(details)
        .where(and(eq(riddles.id, id), eq(riddles.editionId, editionId))).returning({ id: riddles.id });
      if (!updated) return declined("Cette énigme ne fait pas partie de l’édition.");
    } else {
      await tx.insert(riddles).values({ editionId, ...details });
    }
    return accepted("Énigme enregistrée.");
  });
}

export function removeRiddle(editionId: string, id: string) {
  return inPreparation(editionId, async (tx) => {
    const [deleted] = await tx.delete(riddles)
      .where(and(eq(riddles.id, id), eq(riddles.editionId, editionId)))
      .returning({ id: riddles.id });
    return deleted ? accepted("Énigme supprimée.") : declined("Cette énigme ne fait pas partie de l’édition.");
  });
}

export function storePost(editionId: string, id: string | null, details: PostDetails) {
  return inPreparation(editionId, async (tx) => {
    if (details.bossId) {
      const [boss] = await tx.select({ id: leaderAccounts.id }).from(leaderAccounts)
        .where(and(eq(leaderAccounts.id, details.bossId), eq(leaderAccounts.role, "boss")));
      if (!boss) return declined("Choisis un compte ayant le rôle Boss.");
    }

    if (id) {
      const [updated] = await tx.update(bossPosts).set(details)
        .where(and(eq(bossPosts.id, id), eq(bossPosts.editionId, editionId))).returning({ id: bossPosts.id });
      if (!updated) return declined("Ce poste ne fait pas partie de l’édition.");
    } else {
      await tx.insert(bossPosts).values({ editionId, ...details });
    }
    return accepted("Poste enregistré.");
  });
}

export function removePost(editionId: string, id: string) {
  return inPreparation(editionId, async (tx) => {
    await tx.update(teams).set({ firstPostId: null })
      .where(and(eq(teams.editionId, editionId), eq(teams.firstPostId, id)));
    const [deleted] = await tx.delete(bossPosts)
      .where(and(eq(bossPosts.id, id), eq(bossPosts.editionId, editionId)))
      .returning({ id: bossPosts.id });
    return deleted ? accepted("Poste supprimé.") : declined("Ce poste ne fait pas partie de l’édition.");
  });
}

export async function assignPost(editionId: string, teamId: string, postId: string | null) {
  return database().transaction(async (tx) => {
    const status = await lockEdition(tx, editionId);
    if (status !== "preparation" && status !== "in_progress") return declined("Les affectations sont fermées pour cette édition.");
    if (postId) {
      const [post] = await tx.select({ id: bossPosts.id }).from(bossPosts)
        .where(and(eq(bossPosts.id, postId), eq(bossPosts.editionId, editionId)));
      if (!post) return declined("Ce poste ne fait pas partie de l’édition.");
    }
    const [team] = await tx.update(teams).set({ firstPostId: postId })
      .where(and(eq(teams.id, teamId), eq(teams.editionId, editionId))).returning({ id: teams.id });
    return team ? accepted("Premier défi enregistré.") : declined("Cette équipe ne fait pas partie de l’édition.");
  });
}

export async function resetTeamLeader(editionId: string, teamId: string, password: string) {
  const passwordHash = await hashPassword(password);
  return database().transaction(async (tx) => {
    const [team] = await tx.select({ leaderId: teams.leaderId }).from(teams)
      .where(and(eq(teams.id, teamId), eq(teams.editionId, editionId)));
    if (!team) return declined("Cette équipe ne fait pas partie de l’édition.");

    const [leader] = await tx.update(leaderAccounts)
      .set({ passwordHash, loginAttempts: 0, loginWindowEndsAt: new Date() }).where(and(
        eq(leaderAccounts.id, team.leaderId), eq(leaderAccounts.role, "leader"),
      )).returning({ id: leaderAccounts.id });
    if (!leader) return declined("Ce compte n’a pas le rôle de chef.");
    await tx.delete(sessions).where(eq(sessions.leaderId, leader.id));
    return accepted("Mot de passe réinitialisé. Le chef doit se reconnecter.");
  });
}

export function launchDraft(editionId: string) {
  return database().transaction(async (tx) => {
    const status = await lockEdition(tx, editionId, "update");
    if (status === "in_progress") return accepted("L’édition est en cours.");
    if (status !== "preparation") return declined("Seule une édition en préparation peut être lancée.");

    const [edition] = await tx.select({
      finalePhrase: editions.finalePhrase, finaleLocation: editions.finaleLocation,
    }).from(editions).where(eq(editions.id, editionId));
    if (!hasFinalePhrase(edition?.finalePhrase) || !edition?.finaleLocation?.trim()) {
      return declined("Renseigne la réponse et la chambre de la finale avant le lancement.");
    }
    const [finalBoss] = await tx.select({ id: leaderAccounts.id }).from(leaderAccounts)
      .where(and(eq(leaderAccounts.role, "final_boss"), isNotNull(leaderAccounts.passwordHash))).limit(1);
    if (!finalBoss) return declined("Active un compte de boss final avant le lancement.");

    const posts = await tx.select({
      id: bossPosts.id, activeBoss: isNotNull(leaderAccounts.passwordHash),
    }).from(bossPosts).leftJoin(leaderAccounts, and(eq(leaderAccounts.id, bossPosts.bossId), eq(leaderAccounts.role, "boss")))
      .where(eq(bossPosts.editionId, editionId));
    if (posts.some((post) => !post.activeBoss)) {
      return declined("Chaque poste doit être affecté à un boss dont le compte est activé.");
    }
    await tx.update(editions).set({ status: "in_progress" }).where(eq(editions.id, editionId));
    return accepted("L’édition est en cours.");
  });
}
