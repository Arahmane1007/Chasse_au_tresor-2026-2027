import type { Metadata } from "next";
import { GamePage } from "../game-ui";
import { ActivationForm } from "./activation-form";

export const metadata: Metadata = { referrer: "no-referrer" };

export default function ActivationPage() {
  return (
    <GamePage title="Activer mon accès">
      <ActivationForm />
    </GamePage>
  );
}
