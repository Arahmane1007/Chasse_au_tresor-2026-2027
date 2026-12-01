import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type { FinaleOfficial } from "../access/sessions";
import { database } from "../db";
import { arrivals, bossAttempts, bossPosts, editions, riddles, riddleSolutions, teams } from "../db/schema";
import { lockEdition, refused, type GameTransaction } from "../progress/edition";

export function hasFinalePhrase(phrase: string | null | undefined) {
  return Boolean(phrase?.trim());
}

function finaleTeams(tx: GameTransaction, editionId: string, teamId?: string) {
  return tx.select({
    id: teams.id,
    name: teams.name,
    arrivalOrder: arrivals.arrivalOrder,
    ready: sql<boolean>`
      NOT EXISTS (
        SELECT 1 FROM ${riddles}
        WHERE ${riddles.editionId} = ${teams.editionId} AND ${riddles.requiredForFinale}
          AND NOT EXISTS (
            SELECT 1 FROM ${riddleSolutions}
            WHERE ${riddleSolutions.teamId} = ${teams.id} AND ${riddleSolutions.riddleId} = ${riddles.id}
          )
      ) AND NOT EXISTS (
        SELECT 1 FROM ${bossPosts}
        WHERE ${bossPosts.editionId} = ${teams.editionId} AND ${bossPosts.requiredForFinale}
          AND NOT EXISTS (
            SELECT 1 FROM ${bossAttempts}
            WHERE ${bossAttempts.teamId} = ${teams.id} AND ${bossAttempts.postId} = ${bossPosts.id}
              AND ${bossAttempts.status} = 'succeeded'
          )
      )
    `,
  }).from(teams).leftJoin(arrivals, eq(arrivals.teamId, teams.id)).where(and(
    eq(teams.editionId, editionId),
    teamId ? eq(teams.id, teamId) : undefined,
  ));
}

export async function getFinaleState(tx: GameTransaction, editionId: string, teamId: string, open: boolean) {
  const [team] = await finaleTeams(tx, editionId, teamId);
  if (team?.arrivalOrder) return "arrived" as const;
  if (!open) return "hidden" as const;
  return team?.ready ? "ready" as const : "locked" as const;
}

export async function getFinaleDashboard(official: FinaleOfficial) {
  return database().transaction(async (tx) => {
    const possible = await tx.select({
      id: editions.id, slug: editions.slug, title: editions.title, status: editions.status,
      finaleLocation: editions.finaleLocation,
      finalePhrase: official.role === "final_boss" ? editions.finalePhrase : sql<null>`NULL`,
    }).from(editions).where(or(eq(editions.status, "in_progress"), eq(editions.status, "closed")))
      .orderBy(
        sql`${editions.status} = 'in_progress' DESC`,
        sql`${editions.closedAt} DESC NULLS LAST`,
        desc(editions.slug),
      ).limit(1);
    const edition = possible.at(0);
    if (!edition) return null;

    const finalePhrase = hasFinalePhrase(edition.finalePhrase) ? edition.finalePhrase : null;
    const candidates = edition.status === "in_progress" && finalePhrase
      ? await finaleTeams(tx, edition.id).orderBy(asc(teams.name))
      : [];
    return {
      edition: { ...edition, finalePhrase },
      candidates: candidates.filter((team) => team.ready && !team.arrivalOrder).map(({ id, name }) => ({ id, name })),
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

const arrivalReceipt = {
  order: arrivals.arrivalOrder,
  validatedAt: arrivals.validatedAt,
};

export async function confirmArrival(official: FinaleOfficial, editionId: string, teamId: string) {
  if (official.role !== "final_boss") return refused(403, "Seul le boss final peut valider une arrivée.");

  return database().transaction(async (tx) => {
    // Le même verrou ordonne les arrivées entre elles et les sérialise avec la clôture.
    const status = await lockEdition(tx, editionId, "update");
    if (!status) return refused(404, "Édition introuvable.");

    const [saved] = await tx.select(arrivalReceipt).from(arrivals)
      .where(and(eq(arrivals.editionId, editionId), eq(arrivals.teamId, teamId)));
    if (saved) return { ok: true as const, arrival: saved };
    if (status !== "in_progress") return refused(409, "L’édition n’accepte plus d’arrivées.");

    const [edition] = await tx.select({ phrase: editions.finalePhrase })
      .from(editions).where(eq(editions.id, editionId));
    const [team] = await finaleTeams(tx, editionId, teamId);
    if (!team) return refused(404, "Équipe introuvable dans cette édition.");
    if (!hasFinalePhrase(edition?.phrase)) return refused(409, "La finale n’est pas encore configurée.");
    if (!team.ready) return refused(409, "Cette équipe n’a pas terminé les étapes requises.");

    const [arrival] = await tx.insert(arrivals).values({
      editionId, teamId, validatedBy: official.accountId,
    }).returning(arrivalReceipt);
    return { ok: true as const, arrival };
  });
}

export async function closeEdition(editionId: string) {
  return database().transaction(async (tx) => {
    const status = await lockEdition(tx, editionId, "update");
    if (!status) return refused(404, "Édition introuvable.");
    if (status === "closed") return { ok: true as const };
    if (status !== "in_progress") return refused(409, "Seule une édition en cours peut être clôturée.");

    await tx.update(editions).set({ status: "closed", closedAt: sql`clock_timestamp()` })
      .where(eq(editions.id, editionId));
    return { ok: true as const };
  });
}
