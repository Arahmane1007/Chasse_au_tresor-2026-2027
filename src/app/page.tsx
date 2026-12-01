import Link from "next/link";
import hyene from "../../stickers/03_hyene_carte_boussole.png";
import { SplitPage } from "./game-ui";
import { QrScannerButton } from "./qr-scanner";

export default function Home() {
  return (
    <SplitPage
      sticker={hyene}
      stickerAlt="La hyène tient une carte et une boussole."
    >
      <p className="eyebrow">Départ de la chasse</p>
      <h1>Prêts à suivre la piste&nbsp;?</h1>
      <p className="lede">
        Retrouve ton équipe, explore le campus de l’ESP Dakar et rassemble les indices de lieu et les fragments de phrase jusqu’à la finale.
      </p>
      <div className="stack">
        <Link href="/depart" className="game-button game-button-full">Entrer dans la chasse</Link>
        <Link href="/depart?mode=inscription" className="game-button game-button-secondary game-button-full">
          Créer mon compte de chef
        </Link>
        <QrScannerButton label="Scanner un QR" variant="secondary" fullWidth />
      </div>
      <p className="callout">
        <strong>Tu es coéquipier&nbsp;?</strong> Scanne le QR d’invitation de ton chef avec le bouton ci-dessus ou avec l’appareil photo de ton téléphone.
      </p>
    </SplitPage>
  );
}
