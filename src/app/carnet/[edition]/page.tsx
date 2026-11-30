import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { getSession } from "@/server/access/sessions";
import { getNotebook } from "@/server/teams/teams";
import { GamePage } from "../../game-ui";
import { logoutAction } from "../../jeu-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer" };

const editionLabels = {
  preparation: "En préparation",
  in_progress: "En cours",
  closed: "Clôturée",
};

async function Invitation({ token }: { token: string }) {
  const requestHeaders = await headers();
  const protocol = requestHeaders.get("x-forwarded-proto") === "https" ? "https" : "http";
  const origin = process.env.APP_ORIGIN || protocol + "://" + requestHeaders.get("host");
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

  const notebook = await getNotebook(session, edition);
  if (!notebook) notFound();

  return (
    <GamePage title={notebook.teamName}>
      <p className="game-hint">{editionLabels[notebook.editionStatus]}</p>
      <section className="game-card" aria-labelledby="carnet-titre">
        <h2 id="carnet-titre">Carnet partagé</h2>
        <dl className="game-counts">
          <div><dt>Énigmes résolues</dt><dd>0</dd></div>
          <div><dt>Défis validés</dt><dd>0</dd></div>
        </dl>
        <p>Les indices et les fragments collectés par ton équipe apparaîtront ici.</p>
      </section>
      {notebook.inviteToken && notebook.editionStatus !== "closed" && <Invitation token={notebook.inviteToken} />}
      <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
    </GamePage>
  );
}
