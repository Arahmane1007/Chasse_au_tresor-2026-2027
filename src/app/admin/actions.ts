"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/server/access/sessions";
import { createStaffInvitation, resendStaffInvitation } from "@/server/access/staff-invitations";
import {
  assignPost, createDraft, declined, editDraft, launchDraft, removePost, removeRiddle, resetTeamLeader, storePost, storeRiddle,
} from "@/server/edition/admin";
import { isId } from "@/server/progress/edition";
import { readEditionSlug } from "@/server/teams/teams";

export type ActionResult = { ok: boolean; message: string } | null;
type Outcome = NonNullable<ActionResult>;

function optionalText(form: FormData, key: string, max: number) {
  const value = form.get(key);
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed || null : undefined;
}

function text(form: FormData, key: string, max: number) {
  return optionalText(form, key, max) ?? null;
}

function integer(form: FormData, key: string, min: number, max: number) {
  const input = form.get(key);
  if (input === null || input === "") return null;
  if (typeof input !== "string" || !/^\d+$/.test(input)) return undefined;
  const value = Number(input);
  return value >= min && value <= max ? value : undefined;
}

async function adminCommand(task: () => Promise<Outcome>) {
  const session = await getSession();
  if (session?.role !== "admin") return declined("Cette action est réservée à l’administration.");

  try {
    const result = await task();
    revalidatePath("/admin");
    return result;
  } catch (error) {
    const leaf = error instanceof Error && error.cause ? error.cause : error;
    const constraint = leaf && typeof leaf === "object" && "constraint" in leaf ? leaf.constraint : undefined;
    if (constraint === "editions_single_in_progress") return declined("Une autre édition est déjà en cours.");
    if (constraint === "boss_posts_edition_boss_unique") return declined("Ce boss est déjà affecté à un poste dans cette édition.");
    if (constraint === "boss_posts_edition_fragment_order_unique") return declined("Cet ordre de fragment est déjà utilisé.");
    return declined("Impossible d’enregistrer cette action. Réessaie.");
  }
}

function editionFields(form: FormData) {
  const title = text(form, "title", 100);
  const finalePhrase = optionalText(form, "finalePhrase", 200);
  const finaleLocation = optionalText(form, "finaleLocation", 160);
  return title && finalePhrase !== undefined && finaleLocation !== undefined ? { title, finalePhrase, finaleLocation } : null;
}

export async function createEdition(_: ActionResult, form: FormData) {
  const session = await getSession();
  if (session?.role !== "admin") return declined("Cette action est réservée à l’administration.");
  const slug = readEditionSlug(form.get("slug"));
  const details = editionFields(form);
  if (!slug || !details) return declined("Renseigne un titre et un identifiant composé de lettres minuscules, de chiffres et de tirets.");

  const edition = await createDraft(slug, details).catch(() => null);
  if (edition === null) return declined("Impossible de créer cette édition. Réessaie.");
  if (!edition) return declined("Cet identifiant d’édition est déjà utilisé.");
  revalidatePath("/admin");
  redirect("/admin?edition=" + edition + "&tab=edition");
}

export async function updateEdition(editionId: string, _: ActionResult, form: FormData) {
  return adminCommand(async () => {
    const details = editionFields(form);
    return isId(editionId) && details ? editDraft(editionId, details) : declined("Vérifie les longueurs du titre, de la chambre et de la réponse finale.");
  });
}

export async function saveRiddle(editionId: string, riddleId: string | null, _: ActionResult, form: FormData) {
  return adminCommand(async () => {
    const title = text(form, "title", 100);
    const prompt = text(form, "prompt", 2_000);
    const answers = text(form, "answers", 4_000)?.split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    const clue = text(form, "clue", 500);
    const hideout = optionalText(form, "hideout", 240);
    const mapX = integer(form, "mapX", 0, 100);
    const mapY = integer(form, "mapY", 0, 100);
    if (!isId(editionId) || (riddleId !== null && !isId(riddleId)) || !title || !prompt || !clue || !answers?.length
      || hideout === undefined || answers.some((answer) => answer.length > 256)) {
      return declined("Vérifie le titre, l’énoncé, les réponses, l’indice et la cachette.");
    }
    if (mapX === undefined || mapY === undefined || (mapX === null) !== (mapY === null)) {
      return declined("Renseigne les deux positions entre 0 et 100.");
    }
    return storeRiddle(editionId, riddleId, { title, prompt, answers, clue, hideout, mapX, mapY, requiredForFinale: form.has("required") });
  });
}

export async function deleteRiddle(editionId: string, riddleId: string) {
  return adminCommand(async () => {
    if (!isId(editionId) || !isId(riddleId)) return declined("Énigme introuvable.");
    return removeRiddle(editionId, riddleId);
  });
}

export async function savePost(editionId: string, postId: string | null, _: ActionResult, form: FormData) {
  return adminCommand(async () => {
    const name = text(form, "name", 100);
    const challenge = text(form, "challenge", 2_000);
    const fragment = text(form, "fragment", 240);
    const location = optionalText(form, "location", 160);
    const mapX = integer(form, "mapX", 0, 100);
    const mapY = integer(form, "mapY", 0, 100);
    const fragmentOrder = integer(form, "fragmentOrder", 1, 10_000);
    const selected = form.get("bossId");
    const bossId = selected === "" || selected === null ? null : selected;
    if (!isId(editionId) || (postId !== null && !isId(postId)) || !name || !challenge || !fragment
      || location === undefined || (bossId !== null && !isId(bossId))) return declined("Vérifie le poste, son défi, le fragment et l’emplacement.");
    if (mapX === undefined || mapY === undefined || (mapX === null) !== (mapY === null) || fragmentOrder === undefined) {
      return declined("Renseigne les deux positions entre 0 et 100 et, si nécessaire, un ordre de fragment positif.");
    }
    return storePost(editionId, postId, {
      name, challenge, fragment, location, mapX, mapY, fragmentOrder, bossId, requiredForFinale: form.has("required"),
    });
  });
}

export async function deletePost(editionId: string, postId: string) {
  return adminCommand(async () => {
    if (!isId(editionId) || !isId(postId)) return declined("Poste introuvable.");
    return removePost(editionId, postId);
  });
}

export async function assignFirstPost(editionId: string, teamId: string, _: ActionResult, form: FormData) {
  return adminCommand(async () => {
    const selection = form.get("postId");
    const postId = selection === "" || selection === null ? null : selection;
    if (!isId(editionId) || !isId(teamId) || (postId !== null && !isId(postId))) return declined("Sélectionne un poste valide.");
    return assignPost(editionId, teamId, postId);
  });
}

export async function resetLeader(editionId: string, teamId: string, _: ActionResult, form: FormData) {
  return adminCommand(async () => {
    const password = form.get("password");
    if (!isId(editionId) || !isId(teamId) || typeof password !== "string" || password.length < 5 || Buffer.byteLength(password) > 256) {
      return declined("Choisis un mot de passe de 5 caractères ou plus.");
    }
    return resetTeamLeader(editionId, teamId, password);
  });
}

export async function launchEdition(editionId: string, _: ActionResult, form: FormData) {
  return adminCommand(async () => {
    if (!isId(editionId) || !form.has("confirmed")) return declined("Confirme le lancement de l’édition.");
    return launchDraft(editionId);
  });
}

export async function inviteStaff(_: ActionResult, form: FormData) {
  return adminCommand(() => createStaffInvitation(form));
}

export async function resendStaff(accountId: string) {
  return adminCommand(async () => isId(accountId) ? resendStaffInvitation(accountId) : declined("Invitation introuvable."));
}
