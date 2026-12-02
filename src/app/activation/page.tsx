import type { Metadata } from "next";
import { coffreCable as coffre } from "@/app/stickers";
import { SplitPage } from "../game-ui";
import { ActivationForm } from "./activation-form";

export const metadata: Metadata = { referrer: "no-referrer" };

export default function ActivationPage() {
  return (
    <SplitPage
      context="Personnel · ESP Dakar"
      sticker={coffre}
      stickerAlt="Coffre connecté représentant l’activation d’un accès personnel."
      coverEyebrow="Espace personnel · DGI"
      coverTag="Active ton compte pour piloter ton poste le jour J."
    >
      <p className="eyebrow">Activation du compte</p>
      <h1>Activer mon accès</h1>
      <p className="lede">Choisis ton pseudo (facultatif) et ton mot de passe personnel pour activer ton accès boss ou boss final.</p>
      <ActivationForm />
    </SplitPage>
  );
}
