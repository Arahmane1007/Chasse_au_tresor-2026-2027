import type { Metadata } from "next";
import Link from "next/link";
import { mascotteReference as mascotte } from "@/app/stickers";
import { JoinForm } from "../game-forms";
import { SplitPage } from "../game-ui";

export const metadata: Metadata = { referrer: "no-referrer" };

export default function Rejoindre() {
  return (
    <SplitPage
      sticker={mascotte}
      stickerAlt="Mascotte de la hyène accueillant un coéquipier."
      coverTag="Rejoins ton équipe et partage le même carnet."
    >
      <p className="eyebrow">Invitation d’équipe</p>
      <h1>Rejoindre une équipe</h1>
      <p className="lede">Ton téléphone est en train de rejoindre le carnet partagé de ton équipe.</p>
      <JoinForm />
      <p><Link className="game-link" href="/depart">Revenir au départ</Link></p>
    </SplitPage>
  );
}
