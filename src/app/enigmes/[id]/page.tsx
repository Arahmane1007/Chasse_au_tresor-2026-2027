import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { isId } from "@/server/progress/edition";
import { getRiddle, getRiddleEditionSlug, getSolvedClue } from "@/server/progress/riddles";
import { GamePage } from "../../game-ui";
import { RiddleForm } from "./riddle-form";

export const dynamic = "force-dynamic";

export default async function Riddle({ params }: PageProps<"/enigmes/[id]">) {
  const [{ id }, session] = await Promise.all([params, getSession()]);
  if (!isId(id)) notFound();
  if (!session) {
    const edition = await getRiddleEditionSlug(id);
    if (!edition) notFound();
    redirect("/depart?" + new URLSearchParams({ edition, qr: id }).toString());
  }
  if (session.role === "boss") redirect("/boss");
  if (isFinaleOfficial(session)) redirect("/finale");
  const game = await getRiddle(session, id);
  if (!game) notFound();
  const clue = await getSolvedClue(game.notebook.teamId, id);
  const notebookPath = "/carnet/" + encodeURIComponent(game.notebook.editionSlug);

  return (
    <GamePage title={game.riddle.title}>
      {clue ? (
        <section className="game-card"><h2>Indice obtenu</h2><p>{clue}</p></section>
      ) : game.notebook.editionStatus === "in_progress" ? (
        <>
          <p>{game.riddle.prompt}</p>
          <RiddleForm riddleId={id} />
        </>
      ) : (
        <p>{game.notebook.editionStatus === "preparation" ? "Cette énigme s’ouvrira au lancement." : "Cette édition est clôturée."}</p>
      )}
      <Link href={notebookPath}>Retour au carnet</Link>
    </GamePage>
  );
}
