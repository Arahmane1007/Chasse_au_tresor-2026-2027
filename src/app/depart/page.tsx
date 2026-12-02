import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isFinaleOfficial } from "@/server/access/sessions";
import { isId } from "@/server/progress/edition";
import { getNotebook, getRegistrationEdition, readEditionSlug } from "@/server/teams/teams";
import { hyeneCarte as hyene } from "@/app/stickers";
import { ChefForm, TeamForm } from "../game-forms";
import { SplitPage } from "../game-ui";
import { logoutAction } from "../jeu-actions";
import { QrScannerButton } from "../qr-scanner";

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
  const inscriptionUrl = "/depart?" + query.toString();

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
        <SplitPage
          sticker={hyene}
          stickerAlt="Le Bouki tient une carte et une boussole."
          topbarRight={<form action={logoutAction}><button className="topbar-button">Se déconnecter</button></form>}
        >
          <p className="eyebrow">Étape 2 · Nom d’équipe</p>
          <h1>Créer ton équipe</h1>
          <p className="lede">Choisis le nom que les organisateurs et les boss utiliseront pendant la chasse.</p>
          <TeamForm qr={qr} edition={edition.slug} />
        </SplitPage>
      );
    }

    return (
      <SplitPage
        sticker={hyene}
        stickerAlt="Le Bouki tient une carte et une boussole."
        topbarRight={<form action={logoutAction}><button className="topbar-button">Se déconnecter</button></form>}
      >
        <p className="eyebrow">Inscriptions</p>
        <h1>Départ de la chasse</h1>
        <p className="lede">Les inscriptions sont fermées.</p>
      </SplitPage>
    );
  }

  const wantsRegistration = params.mode === "inscription";
  if (wantsRegistration && !edition) {
    return (
      <SplitPage
        sticker={hyene}
        stickerAlt="Le Bouki tient une carte et une boussole."
      >
        <p className="eyebrow">Inscription chef</p>
        <h1>Inscriptions non ouvertes</h1>
        <p className="lede">
          Aucune édition n’est actuellement ouverte aux inscriptions depuis cette adresse.
        </p>
        <p className="game-warning" style={{ marginBottom: "1.25rem" }}>
          Si plusieurs éditions sont en préparation, scanne le <strong>QR de départ</strong> de ton édition. Si aucune édition n’existe encore, connecte-toi en administrateur pour la créer dans <strong>/admin</strong>.
        </p>
        <div className="stack">
          <Link className="game-button game-button-full" href={login}>Aller à la connexion</Link>
          <QrScannerButton label="Scanner un QR" variant="secondary" fullWidth />
        </div>
      </SplitPage>
    );
  }

  const registration = wantsRegistration && Boolean(edition);
  return (
    <SplitPage
      sticker={hyene}
      stickerAlt="Le Bouki tient une carte et une boussole."
    >
      <p className="eyebrow">{registration ? "Étape 1 · Inscription chef" : "Accès à la chasse"}</p>
      <h1>{registration ? "Créer ton compte de chef" : "Connexion à la chasse"}</h1>
      {selected && edition && <p className="pill pill-gold" style={{ marginBottom: "0.75rem" }}>{edition.title}</p>}
      <p className="lede">
        {registration
          ? "Crée un nouveau compte de chef d’équipe. À l’étape suivante, tu choisiras le nom de ton équipe et recevras le QR pour tes coéquipiers."
          : "Connecte-toi avec un compte existant (chef d’équipe, boss, boss final ou administrateur)."}
      </p>
      {edition && (
        <nav className="mode-switch" aria-label="Mode d’accès">
          <Link href={login} aria-current={!registration ? "page" : undefined}>Connexion</Link>
          <Link href={inscriptionUrl} aria-current={registration ? "page" : undefined}>Inscription chef</Link>
        </nav>
      )}
      <ChefForm key={String(registration)} registration={registration} qr={qr} edition={selected} />
      {registration ? (
        <p><Link className="game-link" href={login}>J’ai déjà un compte</Link></p>
      ) : (
        <>
          <div className="game-actions" style={{ marginBottom: "0.5rem" }}>
            {edition && <Link className="game-link" href={inscriptionUrl}>Créer un compte de chef</Link>}
            <QrScannerButton label="Scanner un QR" variant="secondary" />
          </div>
          <p className="callout">
            <strong>Tu es coéquipier&nbsp;?</strong> Ouvre le lien ou scanne le QR donné par ton chef.
          </p>
        </>
      )}
    </SplitPage>
  );
}
