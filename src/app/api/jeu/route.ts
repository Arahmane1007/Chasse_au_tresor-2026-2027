import { appOrigin } from "@/server/access/origin";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { closeEdition, confirmArrival } from "@/server/edition/finale";
import { finishBossAttempt, startBossAttempt } from "@/server/progress/boss";
import { isId, refused } from "@/server/progress/edition";
import { getProgress } from "@/server/progress/notebook";
import { solveRiddle } from "@/server/progress/riddles";
import { getNotebook } from "@/server/teams/teams";

function gameError(status: number, error: string) {
  return send(refused(status, error), status);
}

function send(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

function sendResult(result: { ok: true } | { ok: false; status: number }) {
  return send(result, result.ok ? 200 : result.status);
}

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return gameError(401, "Connecte-toi pour ouvrir ton carnet.");
  if (session.role === "boss" || isFinaleOfficial(session)) return gameError(403, "Cet espace est réservé aux équipes.");
  const slug = new URL(request.url).searchParams.get("edition");
  if (!slug) return gameError(400, "Indique l’édition de ton carnet.");
  const notebook = await getNotebook(session, slug);
  if (!notebook) return gameError(404, "Carnet introuvable.");
  return send(await getProgress(notebook.teamId, notebook.editionId));
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== appOrigin(request.headers)) {
    return gameError(403, "Origine de la requête refusée.");
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return gameError(415, "Format de requête non pris en charge.");
  }
  const session = await getSession();
  if (!session) return gameError(401, "Connecte-toi pour jouer.");

  const command = await request.json().catch(() => null);
  if (!command || typeof command !== "object") return gameError(400, "Commande invalide.");

  if (command.action === "answer") {
    if (session.role === "boss" || isFinaleOfficial(session)) return gameError(403, "Seule une équipe peut répondre.");
    if (!isId(command.riddleId) || typeof command.answer !== "string" || command.answer.length > 256) {
      return gameError(400, "Saisis une réponse de 256 caractères au maximum.");
    }
    return sendResult(await solveRiddle(session, command.riddleId, command.answer));
  }

  if (command.action === "start" || command.action === "finish") {
    if (session.role !== "boss") return gameError(403, "Cette commande est réservée au boss du poste.");
    if (command.action === "start" && isId(command.postId) && isId(command.teamId) && isId(command.attemptId)) {
      return sendResult(await startBossAttempt(session.bossId, command.postId, command.teamId, command.attemptId));
    }
    if (command.action === "finish" && isId(command.attemptId) && (command.outcome === "succeeded" || command.outcome === "ended")) {
      return sendResult(await finishBossAttempt(session.bossId, command.attemptId, command.outcome));
    }
  }

  if (command.action === "arrive" || command.action === "close") {
    if (!isFinaleOfficial(session)) return gameError(403, "Cette commande est réservée aux responsables de la finale.");
    if (command.confirmed !== true || !isId(command.editionId)) return gameError(400, "Confirme cette action pour continuer.");
    if (command.action === "close") return sendResult(await closeEdition(command.editionId));
    if (isId(command.teamId)) return sendResult(await confirmArrival(session, command.editionId, command.teamId));
  }

  return gameError(400, "Commande invalide.");
}
