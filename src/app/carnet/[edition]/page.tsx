import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { appOrigin } from "@/server/access/origin";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { getProgress } from "@/server/progress/notebook";
import { getNotebook } from "@/server/teams/teams";
import { hyeneCarte } from "@/app/stickers";
import { AppTopbar } from "../../game-ui";
import { logoutAction } from "../../jeu-actions";
import { QrScannerButton } from "../../qr-scanner";
import { CopyInviteButton } from "./copy-link";
import { SharedProgress } from "./shared-progress";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { referrer: "no-referrer" };

async function Invitation({ token }: { token: string }) {
  const origin = appOrigin(await headers());
  // Le fragment reste dans le navigateur jusqu'à l'envoi du formulaire d'invitation.
  const url = new URL("/rejoindre#" + token, origin).href;
  const qr = await QRCode.toDataURL(url, { width: 288, margin: 4 });

  return (
    <section className="game-card card-sand" aria-labelledby="invitation-titre">
      <h2 id="invitation-titre">Inviter tes coéquipiers</h2>
      <div className="invitation-grid">
        <div className="invitation-qr">
          <Image alt="QR d’invitation" src={qr} width={288} height={288} unoptimized />
        </div>
        <div className="stack">
          <p className="game-hint" style={{ margin: 0 }}>
            Fais scanner ce QR depuis le téléphone de tes coéquipiers ou partage-leur le lien. Ils rejoindront directement le même carnet.
          </p>
          <div className="game-actions">
            <CopyInviteButton url={url} />
            <a className="game-button game-button-secondary" href={url}>Ouvrir le lien d’invitation</a>
          </div>
        </div>
      </div>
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
    <div className="shell">
      <AppTopbar
        context="ESP Dakar · Promotion 2026–2027"
        right={<form action={logoutAction}><button className="topbar-button">Se déconnecter</button></form>}
      />
      <main className="board">
        <header className="hero" id="accueil">
          <div className="hero-copy">
            <p className="eyebrow">Accueil d’équipe</p>
            <h1>{notebook.teamName}</h1>
            <p className="hero-subtitle">
              Suis ta progression en direct, scanne les QR cachés sur le campus et collecte les fragments de phrase auprès des boss.
            </p>
          </div>
          <div className="hero-art" aria-hidden="true">
            <Image
              className="hero-sticker"
              src={hyeneCarte}
              alt=""
              sizes="(max-width: 640px) 84px, 180px"
              preload
            />
          </div>
        </header>

        <nav className="player-nav" aria-label="Navigation du parcours">
          <div className="player-nav-links">
            <a href="#accueil">Accueil</a>
            <a href="#carnet-titre">Carnet</a>
            {progress.posts.length > 0 && <a href="#plan-campus">Plan et boss</a>}
          </div>
          {progress.editionStatus !== "closed" && (
            <QrScannerButton label="Scanner un QR" variant="nav" />
          )}
        </nav>

        <div className="board-body">
          <SharedProgress edition={notebook.editionSlug} initial={progress}>
            {notebook.inviteToken && progress.editionStatus !== "closed" && <Invitation token={notebook.inviteToken} />}
          </SharedProgress>
        </div>
      </main>
    </div>
  );
}
