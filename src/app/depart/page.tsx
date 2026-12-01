import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { isId } from "@/server/progress/edition";
import { getNotebook, getRegistrationEdition, readEditionSlug } from "@/server/teams/teams";
import { ChefForm, TeamForm } from "../game-forms";
import { GamePage } from "../game-ui";
import { logoutAction } from "../jeu-actions";

export const dynamic = "force-dynamic";

export default async function Depart({ searchParams }: PageProps<"/depart">) {
  const params = await searchParams;
  const selected = readEditionSlug(params.edition);
  const [edition, session] = await Promise.all([getRegistrationEdition(selected), getSession()]);
  const qr = isId(params.qr) ? params.qr : undefined;
  const query = new URLSearchParams();
  if (selected) query.set("edition", selected);
  if (qr) query.set("qr", qr);
  const login = query.size ? "/depart?" + query.toString() : "/depart";
  query.set("mode", "inscription");
  if (session?.role === "boss") redirect("/boss");
  if (isFinaleOfficial(session)) redirect("/finale");

  if (session) {
    const notebook = await getNotebook(
      session,
      session.role === "leader" ? selected ?? edition?.slug : undefined,
    );
    if (notebook) redirect(qr ? "/enigmes/" + qr : "/carnet/" + encodeURIComponent(notebook.editionSlug));

    if (edition && session.role === "leader") {
      return (
        <GamePage title="Créer ton équipe">
          <p>Choisis le nom que les organisateurs utiliseront pendant la chasse.</p>
          <TeamForm qr={qr} edition={edition.slug} />
          <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
        </GamePage>
      );
    }

    return (
      <GamePage title="Départ de la chasse">
        <p>Les inscriptions sont fermées.</p>
        <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
      </GamePage>
    );
  }

  const registration = params.mode === "inscription" && Boolean(edition);
  return (
    <GamePage title={registration ? "Créer ton compte de chef" : "Connexion à la chasse"}>
      {selected && edition && <p>{edition.title}</p>}
      <ChefForm key={String(registration)} registration={registration} qr={qr} edition={selected} />
      {registration ? (
        <p><Link href={login}>J’ai déjà un compte</Link></p>
      ) : (
        <>
          {edition && <p><Link href={"/depart?" + query.toString()}>Créer un compte de chef</Link></p>}
          <p className="game-hint">Tu es coéquipier ? Ouvre le lien ou scanne le QR donné par ton chef.</p>
        </>
      )}
    </GamePage>
  );
}
