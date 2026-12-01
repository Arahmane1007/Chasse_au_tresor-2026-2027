import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { PlayerPrincipal } from "../access/sessions";
import { database } from "../db";
import { editions, teams } from "../db/schema";

const openEdition = ne(editions.status, "closed");
const invitePattern = /^[A-Za-z0-9_-]{43}$/;

export function readEditionSlug(value: unknown) {
  return typeof value === "string" && /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(value) ? value : undefined;
}

export async function getRegistrationEdition(slug?: string) {
  const candidates = await database()
    .select()
    .from(editions)
    .where(and(openEdition, slug ? eq(editions.slug, slug) : undefined))
    .orderBy(desc(editions.status), asc(editions.slug))
    .limit(2);
  const edition = candidates[0];
  return edition?.status === "in_progress" || candidates.length === 1 ? edition : null;
}

export function readTeamName(form: FormData) {
  const input = form.get("teamName");
  if (typeof input !== "string") return null;
  const name = input.normalize("NFKC").trim().replace(/\s+/gu, " ");
  return name.length >= 3 && name.length <= 48 && !/[\p{Cc}\p{Cf}]/u.test(name) ? name : null;
}

export async function createTeam(leaderId: string, editionId: string, name: string) {
  return database().transaction(async (tx) => {
    const [edition] = await tx
      .select({ id: editions.id })
      .from(editions)
      .where(and(eq(editions.id, editionId), openEdition))
      .for("share");
    if (!edition) return "closed";

    const [created] = await tx.insert(teams).values({
      leaderId,
      editionId,
      name,
      normalizedName: name.toLocaleLowerCase("fr"),
      inviteToken: randomBytes(32).toString("base64url"),
    }).onConflictDoNothing().returning({ id: teams.id });
    if (created) return "created";

    const [existing] = await tx.select({ id: teams.id }).from(teams)
      .where(and(eq(teams.editionId, editionId), eq(teams.leaderId, leaderId)));
    return existing ? "existing" : "duplicate_name";
  });
}

export async function getNotebook(principal: PlayerPrincipal, editionSlug?: string) {
  const member = principal.role === "member";
  const [notebook] = await database()
    .select({
      teamId: teams.id,
      teamName: teams.name,
      editionId: editions.id,
      editionSlug: editions.slug,
      editionTitle: editions.title,
      editionStatus: editions.status,
      inviteToken: member ? sql<null>`NULL` : teams.inviteToken,
    })
    .from(teams)
    .innerJoin(editions, eq(editions.id, teams.editionId))
    .where(and(
      member ? eq(teams.id, principal.teamId) : eq(teams.leaderId, principal.leaderId),
      editionSlug ? eq(editions.slug, editionSlug) : undefined,
    ))
    .orderBy(desc(editions.status), asc(editions.slug))
    .limit(1);
  return notebook ?? null;
}

export async function getJoinableTeam(token: string) {
  if (!invitePattern.test(token)) return null;
  const [team] = await database()
    .select({ id: teams.id, editionSlug: editions.slug })
    .from(teams)
    .innerJoin(editions, eq(editions.id, teams.editionId))
    .where(and(eq(teams.inviteToken, token), openEdition))
    .limit(1);
  return team ?? null;
}
