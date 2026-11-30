import { redirect } from "next/navigation";
import { getSession } from "@/server/access/sessions";
import { getBossDashboard } from "@/server/progress/boss";
import { GamePage } from "../game-ui";
import { logoutAction } from "../jeu-actions";
import { BossPanel } from "./boss-panel";

export const dynamic = "force-dynamic";

export default async function BossPage() {
  const session = await getSession();
  if (!session || session.role !== "boss") redirect("/depart");
  const post = await getBossDashboard(session.bossId);

  return (
    <GamePage title="Espace boss">
      {post ? <BossPanel key={post.attempt?.id ?? "idle"} post={post} /> : <p>Aucun poste attribué dans une édition en cours.</p>}
      <form action={logoutAction}><button className="game-link">Se déconnecter</button></form>
    </GamePage>
  );
}
