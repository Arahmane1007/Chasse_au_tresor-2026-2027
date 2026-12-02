"use server";

import { redirect, RedirectType } from "next/navigation";
import { authenticateAccount, readCredentials, readLoginCredentials, registerLeader } from "@/server/access/leaders";
import { endSession, getSession, isFinaleOfficial, startSession, type Principal } from "@/server/access/sessions";
import { isId } from "@/server/progress/edition";
import { createTeam, getJoinableTeam, getNotebook, getRegistrationEdition, readEditionSlug, readTeamName } from "@/server/teams/teams";

export type ActionResult = { error: string; username?: string } | null;

function departurePath(form: FormData) {
  const query = new URLSearchParams();
  const edition = readEditionSlug(form.get("edition"));
  const qr = form.get("qr");
  if (edition) query.set("edition", edition);
  if (isId(qr)) query.set("qr", qr);
  return query.size ? "/depart?" + query.toString() : "/depart";
}

export async function loginAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (await getSession()) redirect(departurePath(form));
  const credentials = readLoginCredentials(form);
  const account = credentials?.password
    ? await authenticateAccount(credentials.identifier, credentials.password)
    : undefined;
  if (!account) {
    const rawIdentifier = form.get("pseudo");
    const isEmail = credentials?.kind === "email" || (typeof rawIdentifier === "string" && rawIdentifier.includes("@"));
    return {
      error: isEmail ? "Adresse e-mail ou mot de passe incorrect." : "Pseudo ou mot de passe incorrect.",
      username: credentials?.identifier,
    };
  }
  const principal: Principal = account.role === "leader" ? { role: "leader", leaderId: account.id }
    : account.role === "boss" ? { role: "boss", bossId: account.id }
      : { role: account.role, accountId: account.id };
  if (!await startSession(principal, account.passwordHash)) {
    return { error: "Les identifiants ont changé. Réessaie avec le mot de passe actuel.", username: credentials?.identifier };
  }
  redirect(account.role === "boss" ? "/boss" : account.role === "leader" ? departurePath(form) : "/finale");
}

export async function registerAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  if (await getSession()) redirect(departurePath(form));
  if (!await getRegistrationEdition(readEditionSlug(form.get("edition")))) return { error: "Les inscriptions sont fermées." };
  const credentials = readCredentials(form);
  if (!credentials || credentials.password.length < 5) {
    return { error: "Saisis un pseudo de 3 à 32 caractères et un mot de passe d’au moins 5 caractères." };
  }
  const leaderId = await registerLeader(credentials.username, credentials.password);
  if (!leaderId) return { error: "Ce pseudo est déjà utilisé. Essaie de te connecter ou choisis un autre pseudo." };
  await startSession({ role: "leader", leaderId });
  redirect(departurePath(form));
}

export async function createTeamAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const session = await getSession();
  if (!session) redirect("/depart");
  if (session.role !== "leader") return { error: "Seul un chef peut créer une équipe." };

  const edition = await getRegistrationEdition(readEditionSlug(form.get("edition")));
  if (!edition) return { error: "Les inscriptions sont fermées." };
  const name = readTeamName(form);
  if (!name) return { error: "Saisis un nom d’équipe de 3 à 48 caractères." };

  // Une erreur Drizzle peut contenir les paramètres SQL, dont le jeton d’invitation.
  const result = await createTeam(session.leaderId, edition.id, name).catch(() => "unavailable" as const);
  if (result === "unavailable") return { error: "Impossible de créer l’équipe pour le moment. Réessaie." };
  if (result === "closed") return { error: "Les inscriptions sont fermées." };
  if (result === "duplicate_name") return { error: "Ce nom d’équipe est déjà utilisé." };
  const qr = form.get("qr");
  redirect(isId(qr) ? "/enigmes/" + qr : "/carnet/" + encodeURIComponent(edition.slug));
}

export async function joinTeamAction(_: ActionResult, form: FormData): Promise<ActionResult> {
  const token = form.get("token");
  const team = typeof token === "string" ? await getJoinableTeam(token).catch(() => undefined) : null;
  if (team === undefined) return { error: "Impossible de vérifier l’invitation. Rouvre le lien pour réessayer." };
  if (!team) return { error: "Invitation introuvable ou fermée. Demande le QR actuel au chef de l’équipe." };

  const session = await getSession();
  if (session) {
    const currentTeam = session.role === "boss" || isFinaleOfficial(session) ? null : await getNotebook(session, team.editionSlug);
    if (currentTeam?.teamId !== team.id) {
      return { error: "Tu es déjà connecté. Déconnecte-toi avant de rejoindre cette équipe." };
    }
  } else {
    await startSession({ role: "member", teamId: team.id });
  }
  redirect("/carnet/" + encodeURIComponent(team.editionSlug), RedirectType.replace);
}

export async function logoutAction() {
  await endSession();
  redirect("/depart");
}
