import { and, eq } from "drizzle-orm";
import type { PlayerPrincipal } from "../access/sessions";
import { database } from "../db";
import { editions, riddles, riddleSolutions } from "../db/schema";
import { getNotebook } from "../teams/teams";
import { isId, lockEdition, refused } from "./edition";

export async function getRiddleEditionSlug(id: string) {
  const [edition] = await database().select({ slug: editions.slug }).from(riddles)
    .innerJoin(editions, eq(editions.id, riddles.editionId)).where(eq(riddles.id, id));
  return edition?.slug;
}

export async function getRiddle(principal: PlayerPrincipal, id: string) {
  if (!isId(id)) return null;
  const [riddle] = await database().select({
    id: riddles.id,
    editionId: riddles.editionId,
    title: riddles.title,
    prompt: riddles.prompt,
    answers: riddles.answers,
    clue: riddles.clue,
    slug: editions.slug,
  }).from(riddles).innerJoin(editions, eq(editions.id, riddles.editionId)).where(eq(riddles.id, id));
  if (!riddle) return null;
  const notebook = await getNotebook(principal, riddle.slug);
  return notebook ? { riddle, notebook } : null;
}

export async function getSolvedClue(teamId: string, riddleId: string) {
  const [solution] = await database().select({ clue: riddleSolutions.clue })
    .from(riddleSolutions).where(and(eq(riddleSolutions.teamId, teamId), eq(riddleSolutions.riddleId, riddleId)));
  return solution?.clue;
}

function normalizeAnswer(answer: string) {
  return answer
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[\u2018\u2019\u02BC]/gu, "'")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("fr");
}

export async function solveRiddle(principal: PlayerPrincipal, id: string, input: string) {
  const game = await getRiddle(principal, id);
  if (!game) return refused(404, "Énigme introuvable pour ton équipe.");
  const { riddle, notebook } = game;

  return database().transaction(async (tx) => {
    const status = await lockEdition(tx, riddle.editionId);
    const [saved] = await tx.select({ clue: riddleSolutions.clue }).from(riddleSolutions)
      .where(and(eq(riddleSolutions.teamId, notebook.teamId), eq(riddleSolutions.riddleId, riddle.id)));
    if (saved) return { ok: true as const, clue: saved.clue };
    if (status !== "in_progress") return refused(409, "Cette édition n’accepte pas de nouvelle réponse.");

    const answer = normalizeAnswer(input);
    if (!answer || !riddle.answers.some((value) => normalizeAnswer(value) === answer)) {
      return refused(422, "Essaie une autre réponse.");
    }

    const [solution] = await tx.insert(riddleSolutions).values({
      editionId: riddle.editionId, teamId: notebook.teamId, riddleId: riddle.id, clue: riddle.clue,
    }).onConflictDoNothing().returning({ clue: riddleSolutions.clue });
    if (solution) return { ok: true as const, clue: solution.clue };

    const [existing] = await tx.select({ clue: riddleSolutions.clue }).from(riddleSolutions)
      .where(and(eq(riddleSolutions.teamId, notebook.teamId), eq(riddleSolutions.riddleId, riddle.id)));
    return { ok: true as const, clue: existing.clue };
  });
}
