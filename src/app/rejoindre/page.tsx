import type { Metadata } from "next";
import Link from "next/link";
import { JoinForm } from "../game-forms";
import { GamePage } from "../game-ui";

export const metadata: Metadata = { referrer: "no-referrer" };

export default function Rejoindre() {
  return (
    <GamePage title="Rejoindre une équipe">
      <JoinForm />
      <p><Link href="/depart">Revenir au départ</Link></p>
    </GamePage>
  );
}
