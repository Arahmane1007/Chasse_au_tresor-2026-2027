import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { appOrigin } from "@/server/access/origin";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { getProgress } from "@/server/progress/notebook";
import { getNotebook } from "@/server/teams/teams";
import { GamePage } from "../../game-ui";
import { logoutAction } from "../../jeu-actions";
import { SharedProgress } from "./shared-progress";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer" };

async function Invitation({ token }: { token: string }) {
  const origin = appOrigin(await headers());
  // Le fragment reste dans le navigateur jusqu'à l'envoi du formulaire d'invitation.
  const url = new URL("/rejoindre#" + token, origin).href;
  const qr = await QRCode.toDataURL(url, { width: 288, margin: 4 });

  return (
    <section className="game-card invitation" aria-labelledby="invitation-titre">
      <h2 id="invitation-titre">Inviter tes coéquipiers</h2>
      <p>Fais scanner ce QR depuis leur téléphone ou envoie-leur le lien.</p>
      <Image alt="QR d’invitation" src={qr} width={288} height={288} unoptimized />
      <a href={url}>Ouvrir le lien d’invitation</a>
    </section>
  );
}

export default async function Carnet({ params }: PageProps<"/carnet/[edition]">) {
  const [{ edition }, session] = await Promise.all([params, getSession()]);
  if (!session) redirect("/depart");
  if (session.role === "boss") redirect("/boss");
  if (isFinaleOfficial(session)) redirect("/finale");

  const notebook = await getNotebook(session, edition);
  if (!notebook) notFound();
  const progress = await getProgress(notebook.teamId, notebook.editionId);

  return (
    <GamePage title={notebook.teamName}>
      <SharedProgress edition={notebook.editionSlug} initial={progress}>
        {notebook.inviteToken && progress.editionStatus !== "closed" && <Invitation token={notebook.inviteToken} />}
      </SharedProgress>
      <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
    </GamePage>
  );
}
