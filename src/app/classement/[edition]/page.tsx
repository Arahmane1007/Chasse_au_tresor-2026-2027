import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { getStandings } from "@/server/standings/standings";
import { GamePage } from "../../game-ui";

export const dynamic = "force-dynamic";

export default async function Classement({ params }: PageProps<"/classement/[edition]">) {
  const [{ edition }, session] = await Promise.all([params, getSession()]);
  const official = isFinaleOfficial(session);
  const ranking = await getStandings(edition, official);
  if (!ranking) notFound();

  const title = ranking.edition.status === "closed" ? "Classement final" : official ? "Classement provisoire" : "Classement";
  return (
    <GamePage title={title}>
      <p>{ranking.edition.title}</p>
      {ranking.rows === null ? <p>Le classement sera visible après la clôture.</p>
        : ranking.rows.length === 0 ? <p>Aucune équipe inscrite.</p>
          : (
            <table className="standings">
              <thead><tr><th scope="col">Place</th><th scope="col">Équipe</th><th scope="col">Indices et fragments</th></tr></thead>
              <tbody>{ranking.rows.map((team) => (
                <tr key={team.id}>
                  <td>{team.place}</td>
                  <th scope="row">{team.name}{team.arrived && <small>Arrivée validée</small>}</th>
                  <td>{team.score}</td>
                </tr>
              ))}</tbody>
            </table>
          )}
      {official && <p><Link href="/finale">Retour au pilotage</Link></p>}
    </GamePage>
  );
}
