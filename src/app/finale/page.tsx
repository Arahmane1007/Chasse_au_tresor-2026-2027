import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { getFinaleDashboard } from "@/server/edition/finale";
import { coffreCable as coffre } from "@/app/stickers";
import { GamePage } from "../game-ui";
import { logoutAction } from "../jeu-actions";
import { FinalePanel } from "./finale-panel";

export const dynamic = "force-dynamic";

export default async function Finale() {
  const session = await getSession();
  if (!isFinaleOfficial(session)) redirect("/depart");
  const game = await getFinaleDashboard(session);

  return (
    <GamePage
      title="Pilotage de la finale"
      eyebrow={session.role === "admin" ? "Espace administrateur" : "Espace boss final"}
      subtitle={game ? game.edition.title : "Aucune édition en cours."}
      context={session.role === "admin" ? "Administration" : "Boss final"}
      sticker={coffre}
      badges={game ? (
        <span className={`pill ${game.edition.status === "in_progress" ? "pill-available" : "pill-neutral"}`}>
          <span className="pill-dot" aria-hidden="true" />
          {game.edition.status === "in_progress" ? "Chasse en cours" : game.edition.status === "closed" ? "Chasse clôturée" : "En préparation"}
        </span>
      ) : undefined}
      topbarRight={
        <>
          {session.role === "admin" && <Link className="topbar-link" href="/admin">Organiser une édition</Link>}
          <form action={logoutAction}><button className="topbar-button">Se déconnecter</button></form>
        </>
      }
    >
      {game ? (
        <>
          {(game.edition.finaleLocation || (game.edition.status === "in_progress" && game.edition.finalePhrase)) && (
            <div className="info-strip">
              {game.edition.finaleLocation && (
                <div className="info-tile">
                  <span>Chambre finale</span>
                  <strong>{game.edition.finaleLocation}</strong>
                </div>
              )}
              {game.edition.status === "in_progress" && game.edition.finalePhrase && (
                <div className="info-tile">
                  <span>Réponse attendue</span>
                  <strong>{game.edition.finalePhrase}</strong>
                </div>
              )}
            </div>
          )}

          <FinalePanel
            editionId={game.edition.id}
            accountId={session.accountId}
            open={game.edition.status === "in_progress"}
            canValidate={session.role === "final_boss" && Boolean(game.edition.finalePhrase)}
            candidates={game.candidates}
          />

          <section className="game-card card-sand">
            <div className="section-head" style={{ marginBottom: 0 }}>
              <div>
                <h2 style={{ marginBottom: "0.25rem" }}>Classement de l’édition</h2>
                <p className="game-hint" style={{ margin: 0 }}>
                  {game.edition.status === "closed"
                    ? "Le classement final est désormais visible par toutes les équipes."
                    : "Consulte l’ordre provisoire des arrivées et des collectes avant de clôturer."}
                </p>
              </div>
              <Link className="game-button game-button-secondary" href={"/classement/" + encodeURIComponent(game.edition.slug)}>
                {game.edition.status === "closed" ? "Voir le classement final" : "Voir le classement provisoire"}
              </Link>
            </div>
          </section>
        </>
      ) : (
        <section className="game-card card-sand">
          <p style={{ marginBottom: 0 }}>Aucune édition en cours.</p>
        </section>
      )}
    </GamePage>
  );
}
