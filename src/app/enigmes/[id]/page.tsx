import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { isId } from "@/server/progress/edition";
import { getRiddle, getRiddleEditionSlug, getSolvedClue } from "@/server/progress/riddles";
import { AppTopbar } from "../../game-ui";
import { RiddleStage } from "./riddle-form";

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
    <div className="shell">
      <AppTopbar
        context={game.notebook.teamName}
        right={<Link className="topbar-link" href={notebookPath}>Carnet</Link>}
      />
      <RiddleStage
        riddleId={id}
        title={game.riddle.title}
        prompt={game.riddle.prompt}
        editionStatus={game.notebook.editionStatus}
        initialClue={clue ?? undefined}
        notebookPath={notebookPath}
      />
    </div>
  );
}
