import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { getStandings } from "@/server/standings/standings";
import { coffreCable as coffre, hyeneVictoire } from "@/app/stickers";
import { GamePage } from "../../game-ui";

export const dynamic = "force-dynamic";

export default async function Classement({ params }: PageProps<"/classement/[edition]">) {
  const [{ edition }, session] = await Promise.all([params, getSession()]);
  const official = isFinaleOfficial(session);
  const ranking = await getStandings(edition, official);
  if (!ranking) notFound();

  const closed = ranking.edition.status === "closed";
  const title = closed ? "Classement final" : official ? "Classement provisoire" : "Classement";

  return (
    <GamePage
      title={title}
      eyebrow="ESP Dakar · Chasse au trésor"
      subtitle={ranking.edition.title}
      sticker={closed ? hyeneVictoire : coffre}
      badges={
        <span className={`pill ${closed ? "pill-available" : "pill-gold"}`}>
          <span className="pill-dot" aria-hidden="true" />
          {closed ? "Classement publié" : official ? "Vue réservée au pilotage" : "En attente de clôture"}
        </span>
      }
      topbarRight={official ? <Link className="topbar-link" href="/finale">Retour au pilotage</Link> : undefined}
    >
      {ranking.rows === null ? (
        <section className="game-card card-sand">
          <h2>Résultats en attente</h2>
          <p style={{ marginBottom: 0 }}>Le classement sera visible après la clôture.</p>
        </section>
      ) : ranking.rows.length === 0 ? (
        <section className="game-card card-sand">
          <p style={{ marginBottom: 0 }}>Aucune équipe inscrite.</p>
        </section>
      ) : (
        <section className="game-card">
          <h2>Résultats des équipes</h2>
          <p className="game-hint">
            Les équipes ayant validé la finale apparaissent en tête selon l’ordre d’arrivée, suivies des autres équipes classées par total d’indices et de fragments.
          </p>
          <div className="table-wrap" tabIndex={0} role="region" aria-label="Tableau du classement">
            <table className="standings">
              <thead>
                <tr>
                  <th scope="col">Place</th>
                  <th scope="col">Équipe</th>
                  <th scope="col">Indices et fragments</th>
                </tr>
              </thead>
              <tbody>
                {ranking.rows.map((team) => (
                  <tr key={team.id}>
                    <td>{team.place}</td>
                    <th scope="row">
                      {team.name}
                      {team.arrived && <small>Arrivée validée</small>}
                    </th>
                    <td>{team.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </GamePage>
  );
}
