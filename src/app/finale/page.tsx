import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { getFinaleDashboard } from "@/server/edition/finale";
import { GamePage } from "../game-ui";
import { logoutAction } from "../jeu-actions";
import { FinalePanel } from "./finale-panel";

export const dynamic = "force-dynamic";

export default async function Finale() {
  const session = await getSession();
  if (!isFinaleOfficial(session)) redirect("/depart");
  const game = await getFinaleDashboard(session);

  return (
    <GamePage title="Pilotage de la finale">
      {session.role === "admin" && <p><Link href="/admin">Organiser une édition</Link></p>}
      {game ? (
        <>
          <p>{game.edition.title}</p>
          {game.edition.finaleLocation && <p>Chambre finale <strong>{game.edition.finaleLocation}</strong></p>}
          {game.edition.status === "in_progress" && game.edition.finalePhrase && (
            <p>Réponse attendue <strong>{game.edition.finalePhrase}</strong></p>
          )}
          <FinalePanel
            editionId={game.edition.id}
            accountId={session.accountId}
            open={game.edition.status === "in_progress"}
            canValidate={session.role === "final_boss" && Boolean(game.edition.finalePhrase)}
            candidates={game.candidates}
          />
          <p><Link href={"/classement/" + encodeURIComponent(game.edition.slug)}>
            {game.edition.status === "closed" ? "Voir le classement final" : "Voir le classement provisoire"}
          </Link></p>
        </>
      ) : <p>Aucune édition en cours.</p>}
      <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
    </GamePage>
  );
}
